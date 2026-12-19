import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

function resolveAppRoot(): string {
  const startDir = path.dirname(fileURLToPath(import.meta.url));
  let current = startDir;

  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(current, 'package.json'))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return process.cwd();
}

export const APP_ROOT = resolveAppRoot();

// Load .env from project root even if Hostinger/Passenger starts from a different working directory
const rootEnvPath = path.join(APP_ROOT, '.env');
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else {
  dotenv.config();
}
