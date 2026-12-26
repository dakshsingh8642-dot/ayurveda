import express from 'express';
import fs from 'fs';
import path from 'path';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import './paths.ts';
import { initDatabase, isDatabaseReady, db, DATA_DIR } from './db.ts';
import { apiRouter } from './routes.ts';

let dbInitPromise: Promise<void> | null = null;
let dbInitError: Error | null = null;

function ensureDbInit(): Promise<void> {
  if (!dbInitPromise) {
    dbInitError = null;
    dbInitPromise = initDatabase().catch((err) => {
      dbInitError = err instanceof Error ? err : new Error(String(err));
      console.error('Database initialization failed:', dbInitError);
      dbInitPromise = null;
      throw dbInitError;
    });
  }
  return dbInitPromise;
}

export function createApiApp() {
  // Kick off database initialization immediately without blocking app.listen()
  void ensureDbInit().catch(() => {
    // Logged in ensureDbInit; surfaced cleanly by waitForDb and /api/health
  });

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false
    })
  );

  const uploadsDir = path.join(DATA_DIR, 'uploads');
  try {
    fs.mkdirSync(uploadsDir, { recursive: true });
  } catch (err: any) {
    console.error(`Warning: Could not create uploads directory at "${uploadsDir}":`, err?.message || err);
  }
  app.use('/uploads', express.static(uploadsDir, { maxAge: '30d' }));

  app.use(express.json({ limit: '6mb' }));

  const getClientIp = (req: express.Request) => {
    try {
      const realIp = req.headers['x-real-ip'];
      const fwd = req.headers['x-forwarded-for'];
      let rawIp =
        (typeof realIp === 'string' && realIp.trim()) ||
        (typeof fwd === 'string' && fwd.split(',')[0].trim()) ||
        req.ip ||
        '127.0.0.1';
      // Strip IPv4 :port if forwarded by reverse proxy (e.g. "203.0.113.10:54321")
      if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(rawIp)) {
        rawIp = rawIp.split(':')[0];
      }
      return ipKeyGenerator(rawIp);
    } catch {
      return '127.0.0.1';
    }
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

  const getBaseUrl = (req: express.Request) =>
    (process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

  app.get('/robots.txt', (req, res) => {
    const baseUrl = getBaseUrl(req);
    res.type('text/plain');
    res.send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`);
  });

  const waitForDb: express.RequestHandler = async (_req, res, next) => {
    if (isDatabaseReady()) {
      next();
      return;
    }
    try {
      await ensureDbInit();
      next();
    } catch {
      res.status(503).json({ error: 'Database is still initializing. Please try again shortly.' });
    }
  };

  app.get('/sitemap.xml', waitForDb, (req, res) => {
    const baseUrl = getBaseUrl(req);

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
    if (!isDatabaseReady()) {
      if (dbInitError) {
        res.status(503).json({ ok: false, status: 'db_error', error: dbInitError.message });
        return;
      }
      res.status(200).json({ ok: true, status: 'initializing', timestamp: new Date().toISOString() });
      return;
    }
    try {
      db.prepare('SELECT 1').get();
      res.json({ ok: true, status: 'healthy', timestamp: new Date().toISOString() });
    } catch {
      res.status(500).json({ ok: false, status: 'unhealthy' });
    }
  });

  app.use('/api', waitForDb, apiRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      console.error('Unhandled Express error:', err?.message || err);
      if (res.headersSent) return;
      res.status(500).json({ error: 'Internal server error.' });
    }
  );

  return app;
}
