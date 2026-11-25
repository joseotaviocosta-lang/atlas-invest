/* eslint-disable no-console */
/**
 * Local read-only API launcher for verification.
 *
 * Loads the repository .env (JWT/pepper settings) and forces the owner
 * database `atlas_local` on port 5434. This script only starts the existing
 * API process; it performs no writes by itself.
 */
import 'reflect-metadata';
import path from 'node:path';

try {
  process.loadEnvFile(path.resolve(process.cwd(), '.env'));
} catch {
  // .env is optional for this launcher
}

process.env.DATABASE_URL =
  process.env.ATLAS_LOCAL_DATABASE_URL ??
  'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';

void import('../apps/api/src/main');
