// Hostinger LiteSpeed (lsnode) & Passenger compatible CommonJS bootstrap.
// Works whether invoked via `require('./app.cjs')` or `node app.cjs`.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { pathToFileURL } = require('url');

const entryPath = path.join(__dirname, 'dist-server', 'server.js');
const errorLogPath = path.join(__dirname, 'startup-error.log');

function recordError(label, err) {
  const detail = err && err.stack ? err.stack : String(err);
  const line = `[${new Date().toISOString()}] ${label}\n${detail}\n\n`;
  console.error(line);
  try {
    fs.appendFileSync(errorLogPath, line);
  } catch {
    // Ignore log file write errors on read-only paths
  }
}

process.on('uncaughtException', (err) => {
  recordError('Uncaught exception', err);
});

process.on('unhandledRejection', (reason) => {
  recordError('Unhandled rejection', reason);
});

function startFallbackServer(code) {
  const rawPort = process.env.PORT && process.env.PORT.trim();
  const listenTarget = rawPort ? (/^\d+$/.test(rawPort) ? Number(rawPort) : rawPort) : 3000;
  const server = http.createServer((_req, res) => {
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
      `<!doctype html><html><body style="font-family:sans-serif;padding:40px;color:#17221B">` +
        `<h1>Dakshayurveda startup error (${code})</h1>` +
        `<p>Check <code>stderr.log</code> or <code>startup-error.log</code> in your Hostinger Node.js app folder for details.</p>` +
        `</body></html>`
    );
  });
  server.on('error', (listenErr) => {
    recordError('Fallback server failed to listen', listenErr);
  });
  server.listen(listenTarget, () => {
    console.error(`Fallback diagnostic server listening (${code}) on ${listenTarget}`);
  });
}

(async () => {
  if (!fs.existsSync(entryPath)) {
    recordError('Missing build output', new Error(`Expected ${entryPath}. Run "npm run build" before starting.`));
    startFallbackServer('MISSING_BUILD');
    return;
  }

  try {
    globalThis.__DAKSH_BOOT_VIA_APP_CJS__ = true;
    const mod = await import(pathToFileURL(entryPath).href);
    if (typeof mod.startServer === 'function') {
      await mod.startServer();
    }
  } catch (err) {
    recordError('Failed to start dist-server/server.js', err);
    const code = err && typeof err.code === 'string' ? err.code : 'STARTUP_FAILED';
    startFallbackServer(code);
  }
})();
