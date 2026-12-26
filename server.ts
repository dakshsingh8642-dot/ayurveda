import express from 'express';
import fs from 'fs';
import path from 'path';
import { APP_ROOT } from './src/server/paths.ts';
import { createApiApp } from './src/server/app.ts';
import { db } from './src/server/db.ts';

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception in Dakshayurveda server:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection in Dakshayurveda server:', reason);
});

let serverStarted = false;

export async function startServer() {
  if (serverStarted) return;
  serverStarted = true;

  const app = createApiApp();
  const isDevEntry = Boolean(process.argv[1]?.endsWith('server.ts')) && process.env.NODE_ENV !== 'production';

  if (isDevEntry) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(APP_ROOT, 'dist');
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

  // Bind synchronously without awaiting DB init so Hostinger's 3-second listen() watchdog always succeeds
  const server = app.listen(listenTarget, () => {
    console.log(
      `Dakshayurveda full-stack server running on ${
        typeof listenTarget === 'number' ? `port ${listenTarget}` : listenTarget
      } (root: ${APP_ROOT})`
    );
  });

  await new Promise<void>((resolve, reject) => {
    if (server.listening) {
      resolve();
      return;
    }
    server.once('listening', () => resolve());
    server.once('error', (err) => {
      serverStarted = false;
      reject(err);
    });
  });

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

  return server;
}

// Always auto-start unless app.cjs is explicitly orchestrating startup.
// This ensures Hostinger's Express runner works whether Entry file is app.cjs OR dist-server/server.js.
if (!(globalThis as any).__DAKSH_BOOT_VIA_APP_CJS__) {
  startServer().catch((err) => {
    console.error('Failed to start Dakshayurveda server:', err);
    process.exit(1);
  });
}
