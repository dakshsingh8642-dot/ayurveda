# Deploying Dakshayurveda on Netlify

Your project is configured for Netlify with:
- **`netlify.toml`**: Builds the React/Vite frontend to `dist/`, deploys Express API routes as a Netlify Function (`netlify/functions/api.ts`), and configures SPA routing + `/api/*`, `/uploads/*`, `/robots.txt`, and `/sitemap.xml` redirects.
- **Native module config**: `external_node_modules = ["better-sqlite3"]` tells Netlify to include `better-sqlite3` in the serverless bundle.

## Deployment Steps
1. Push this repository to GitHub, GitLab, or Bitbucket (or deploy via `npx netlify-cli deploy --build --prod`).
2. In Netlify: **Add new site -> Import an existing project** (build command `npm run build`, publish directory `dist`, functions directory `netlify/functions` are read automatically from `netlify.toml`).
3. Set these **Environment Variables** in **Site configuration -> Environment variables**:
   - `JWT_SECRET`: A long random secret string (keeps customer/admin login sessions valid across serverless requests).
   - `ADMIN_BOOTSTRAP_PASSCODE` *(recommended)*: Secret passcode to claim or access `/admin`.
   - `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` *(optional)*: Live or Test Razorpay keys (leave blank to run in Test Mode simulation, or configure later inside Admin).
4. **Important Database Note**: On Netlify serverless functions, the local SQLite database runs in `/tmp/dakshayurveda-data/dakshayurveda.db` (ephemeral across cold starts). For permanent production persistence of orders, customers, and products on serverless hosting, connect an external database (e.g., PostgreSQL/Neon or Turso/libSQL) or deploy the single-container `npm start` server on a persistent host.
