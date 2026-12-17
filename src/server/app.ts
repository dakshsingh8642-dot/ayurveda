import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { initDatabase, db, DATA_DIR } from './db.ts';
import { apiRouter } from './routes.ts';

let initialized = false;

export function createApiApp() {
  if (!initialized) {
    initDatabase();
    initialized = true;
  }

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false
    })
  );

  // Normalize Netlify Functions base path so Express routes match cleanly
  app.use((req, _res, next) => {
    if (req.url.startsWith('/.netlify/functions/api')) {
      req.url = req.url.replace(/^\/\.netlify\/functions\/api/, '/api') || '/api';
    }
    next();
  });

  const uploadsDir = path.join(DATA_DIR, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use(['/uploads', '/api/uploads'], express.static(uploadsDir));

  app.use(express.json({ limit: '6mb' }));

  const getClientIp = (req: express.Request) => {
    const nfIp = req.headers['x-nf-client-connection-ip'];
    const realIp = req.headers['x-real-ip'];
    const fwd = req.headers['x-forwarded-for'];
    const rawIp =
      (typeof nfIp === 'string' && nfIp.trim()) ||
      (typeof realIp === 'string' && realIp.trim()) ||
      (typeof fwd === 'string' && fwd.split(',')[0].trim()) ||
      req.ip ||
      '127.0.0.1';
    return ipKeyGenerator(rawIp);
  };

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: getClientIp,
    validate: { ip: false, keyGeneratorIpFallback: false }
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    keyGenerator: getClientIp,
    validate: { ip: false, keyGeneratorIpFallback: false },
    message: { error: 'Too many authentication attempts. Please try again in a few minutes.' }
  });

  app.use('/api/auth', authLimiter);
  app.use('/api', apiLimiter);

  app.get(['/robots.txt', '/api/robots.txt'], (req, res) => {
    const baseUrl =
      process.env.URL?.trim() ||
      process.env.APP_URL?.trim() ||
      `${req.protocol}://${req.get('host')}`;
    res.type('text/plain');
    res.send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`);
  });

  app.get(['/sitemap.xml', '/api/sitemap.xml'], (req, res) => {
    const baseUrl = (
      process.env.URL?.trim() ||
      process.env.APP_URL?.trim() ||
      `${req.protocol}://${req.get('host')}`
    ).replace(/\/$/, '');

    const products = db.prepare('SELECT slug, created_at FROM products WHERE is_active = 1').all() as {
      slug: string;
      created_at: string;
    }[];
    const categories = db.prepare('SELECT slug FROM categories').all() as { slug: string }[];
    const blogs = db.prepare('SELECT slug, published_at FROM blog_posts WHERE is_published = 1').all() as {
      slug: string;
      published_at: string;
    }[];

    const staticPaths = [
      '/',
      '/shop',
      '/categories',
      '/about',
      '/contact',
      '/blog',
      '/faq',
      '/track-order',
      '/privacy-policy',
      '/terms',
      '/refund-policy',
      '/shipping-policy'
    ];

    const urls = [
      ...staticPaths.map((p) => `<url><loc>${baseUrl}${p}</loc><changefreq>weekly</changefreq></url>`),
      ...categories.map((c) => `<url><loc>${baseUrl}/categories/${c.slug}</loc><changefreq>weekly</changefreq></url>`),
      ...products.map((p) => `<url><loc>${baseUrl}/product/${p.slug}</loc><changefreq>daily</changefreq></url>`),
      ...blogs.map((b) => `<url><loc>${baseUrl}/blog/${b.slug}</loc><changefreq>monthly</changefreq></url>`)
    ];

    res.type('application/xml');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join(
        '\n'
      )}\n</urlset>`
    );
  });

  app.get('/api/health', (_req, res) => {
    try {
      db.prepare('SELECT 1').get();
      res.json({ ok: true, status: 'healthy', timestamp: new Date().toISOString() });
    } catch {
      res.status(500).json({ ok: false, status: 'unhealthy' });
    }
  });

  app.use('/api', apiRouter);

  return app;
}
