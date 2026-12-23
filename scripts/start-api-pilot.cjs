/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * APP-25A-A-R1 — local pilot API launcher.
 *
 * The pilot runtime must execute the esbuild `bundle.cjs` built from current
 * source, not the tsc `dist/main.js` entrypoint. Running the stale main.js
 * entrypoint was the APP-25C-R1-HV01 failure mode: it predated the verified
 * cost-evidence overlay and served COST_INCOMPLETE for ITSA4/JHSF3/SAPR4.
 *
 * The bundle keeps `@prisma/client` external; make the workspace node_modules
 * resolvable before loading it. This launcher is local tooling only.
 */
const path = require('path');
const Module = require('module');

// APP-26H-R3 §36 — explicit DATABASE_URL gate: when ATLAS_EXPECTED_DATABASE is
// set, refuse to boot against any other database (prevents silent atlas_dev
// targeting from the repo .env during critical operations).
if (process.env.ATLAS_EXPECTED_DATABASE) {
  const raw = process.env.DATABASE_URL || '';
  let actual = '';
  try {
    actual = decodeURIComponent(new URL(raw).pathname.replace(/^\//, ''));
  } catch {
    actual = '';
  }
  if (actual !== process.env.ATLAS_EXPECTED_DATABASE) {
    console.error(
      `ATLAS_EXPECTED_DATABASE=${process.env.ATLAS_EXPECTED_DATABASE} but DATABASE_URL targets "${actual || '(unparseable)'}". Refusing to start.`,
    );
    process.exit(1);
  }
}

const rootDir = path.resolve(__dirname, '..');
process.env.NODE_PATH = [
  path.join(rootDir, 'packages', 'database', 'node_modules'),
  path.join(rootDir, 'apps', 'api', 'node_modules'),
  path.join(rootDir, 'node_modules'),
].join(path.delimiter);
Module._initPaths();

require(path.join(rootDir, 'apps', 'api', 'dist', 'bundle.cjs'));
