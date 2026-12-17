# Hosting Dakshayurveda on Hostinger

Your application is configured for **Hostinger Node.js Web App (hPanel)** and **Hostinger VPS**.

## Option 1: Hostinger Business / Cloud Hosting (hPanel Node.js Web App)
1. Upload this repository to GitHub (or zip the project excluding `node_modules/`, `dist/`, `dist-server/`, and `data/`).
2. In Hostinger **hPanel -> Websites -> Add Website -> Node.js Web App**:
   - **Node.js version**: `22.x`
   - **Build command**: `npm run build`
   - **Start command**: `npm start` (runs `node dist-server/server.js`)
   - **Root directory**: `.`
3. Add **Environment Variables** in hPanel:
   - `NODE_ENV=production`
   - `APP_URL=https://yourdomain.com`
   - `JWT_SECRET=<your-long-random-secret>`
   - `ADMIN_BOOTSTRAP_PASSCODE=<your-admin-passcode>`
   - `DATA_DIR=/home/<your-hostinger-user>/dakshayurveda-data` *(recommended so SQLite database & product uploads survive redeployments)*
   - *(Optional)* `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` (or add later in Admin -> Payment Gateway).
4. Deploy. Health check is available at `/api/health`.

## Option 2: Hostinger VPS (Ubuntu + PM2 + Nginx)
1. Install Node.js 22 (`nvm install 22`) and PM2 (`npm i -g pm2`).
2. Clone the repo, copy `.env.example` to `.env`, and fill in `JWT_SECRET`, `APP_URL`, and `ADMIN_BOOTSTRAP_PASSCODE`.
3. Run:
   ```bash
   npm install
   npm run build
   pm2 start ecosystem.config.cjs
   pm2 save
   ```
4. Point Nginx reverse proxy on port `80`/`443` to `http://127.0.0.1:3000` (with `client_max_body_size 10M;` for admin product photo uploads).
