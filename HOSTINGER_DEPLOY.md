# Hosting Dakshayurveda on Hostinger

This project is fully configured for **Hostinger** (no Netlify or serverless files remain). Because Dakshayurveda includes an Express backend API, Razorpay server-side verification, admin authentication, image uploads, and SQLite database, deploy it using **Hostinger Node.js Web App** or **Hostinger VPS**.

## Option 1: Hostinger Business / Cloud Hosting (hPanel Node.js Web App)
1. Push this project to GitHub (or upload a ZIP excluding `node_modules/`, `dist/`, `dist-server/`, and `data/`).
2. In Hostinger **hPanel -> Websites -> Add Website -> Node.js Web App**:
   - **Node.js version**: `22.x`
   - **Build command**: `npm run build`
   - **Start command**: `npm start` (runs `node app.cjs`, a LiteSpeed/Passenger-compatible CommonJS wrapper)
   - **Application startup / Entry file**: `app.cjs`
   - **Root directory**: `.`
3. Add **Environment Variables** in hPanel:
   - `NODE_ENV=production`
   - `APP_URL=https://yourdomain.com`
   - `JWT_SECRET=<long-random-secret>` *(required so logins persist across restarts)*
   - `ADMIN_BOOTSTRAP_PASSCODE=<your-admin-passcode>`
   - `DATA_DIR=/home/<your-hostinger-user>/dakshayurveda-data` *(recommended so your SQLite database & product uploads survive redeployments)*
   - *(Optional)* `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` *(or set them later in Admin -> Payment Gateway)*
4. Deploy. Verify the live backend at `https://yourdomain.com/api/health`.

## Option 2: Hostinger VPS (Ubuntu + PM2 + Nginx)
1. Install Node.js 22 (`nvm install 22`) and PM2 (`npm i -g pm2`).
2. Upload/clone the repository, copy `.env.example` to `.env`, and set `APP_URL`, `JWT_SECRET`, `ADMIN_BOOTSTRAP_PASSCODE`, and `DATA_DIR`.
3. Install, build, and start with PM2:
   ```bash
   npm install
   npm run build
   pm2 start ecosystem.config.cjs
   pm2 save
   ```
4. Example Nginx reverse proxy config (allows 10 MB uploads for admin product photos):
   ```nginx
   server {
     listen 80;
     server_name yourdomain.com www.yourdomain.com;
     client_max_body_size 10M;

     location / {
       proxy_pass http://127.0.0.1:3000;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection 'upgrade';
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_cache_bypass $http_upgrade;
     }
   }
   ```
   Then enable HTTPS with `certbot --nginx -d yourdomain.com -d www.yourdomain.com`.

## Useful Commands
- `npm run dev` — local development server on port 3000
- `npm run build` — builds frontend (`dist/`) and production server (`dist-server/server.js`)
- `npm start` — starts compiled production server via `app.cjs`
- `npm run lint` — TypeScript check (`tsc --noEmit`)

## Database Driver Compatibility
Dakshayurveda uses **`sql.js` (`sql-asm-memory-growth.js`)** — pure JavaScript SQLite with **zero** native C++ `.node` binaries, **zero** `node-gyp` builds, and **zero** WebAssembly virtual-memory reservation (reducing virtual memory from ~22 GB to ~1 GB so Hostinger CloudLinux LVE limits won't kill the process).

## Fixing 503 Service Unavailable on Hostinger
If Hostinger still shows LiteSpeed's default **503 Service Unavailable** page, open **hPanel -> Manage Site -> Runtime Logs** (or File Manager -> `domains/yourdomain.com/hbuilds/current/nodejs/stderr.log` and `startup-error.log`):
1. **Redeploy with latest files**: make sure the updated `app.cjs`, `package.json`, and `src/server/db.ts` (without `better-sqlite3`) are pushed and rebuilt on Hostinger.
2. **Entry file**: Set startup file to **`app.cjs`** (avoids `ERR_REQUIRE_ESM` on LiteSpeed `lsnode`).
3. **Node.js version must be `22.x`** (`vite` and modern tooling require Node 22+).
4. **Build before starting**: confirm Hostinger ran `npm run build` so `dist/` and `dist-server/server.js` exist.
5. **Never upload `node_modules/` from Windows/Mac**: let Hostinger run `npm install` on Linux.
6. **If the default LiteSpeed 503 page persists** (instead of the `Dakshayurveda startup error` page), paste the latest lines from `stderr.log` and your hPanel Node.js configuration (`Entry file`, `Build command`, `Start command`, `Node version`).


