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

// The installed pilot uses persisted EOD quotes (zero network I/O on reads).
// The repository .env sets MARKET_DATA_PROVIDER=BRAPI (live quotes), which the
// historical provider would otherwise fall back to; force the persisted
// historical provider so local verification matches the desktop runtime.
process.env.HISTORICAL_MARKET_DATA_PROVIDER =
  process.env.HISTORICAL_MARKET_DATA_PROVIDER ?? 'PERSISTED';

void import('../apps/api/src/main');
