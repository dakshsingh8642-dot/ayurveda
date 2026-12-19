import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createApiApp } from './src/server/app.ts';
import { db } from './src/server/db.ts';

async function startServer() {
  const app = createApiApp();
  const isDevEntry = process.argv[1]?.endsWith('server.ts') && process.env.NODE_ENV !== 'production';

  if (isDevEntry) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '365d',
        immutable: true
      })
    );
    app.use(
      '/src/assets',
      express.static(path.join(distDir, 'src', 'assets'), {
        maxAge: '30d'
      })
    );
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const rawPort = process.env.PORT?.trim();
  const listenTarget: number | string = rawPort ? (/^\d+$/.test(rawPort) ? Number(rawPort) : rawPort) : 3000;
  const onListening = () => {
    console.log(`Dakshayurveda full-stack server running on ${typeof listenTarget === 'number' ? `port ${listenTarget}` : listenTarget}`);
  };
  const server =
    typeof listenTarget === 'number'
      ? app.listen(listenTarget, '0.0.0.0', onListening)
      : app.listen(listenTarget, onListening);

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down Dakshayurveda server gracefully...`);
    server.close(() => {
      try {
        db.close();
      } catch {
        // Ignore if already closed
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start Dakshayurveda server:', err);
  process.exit(1);
});
