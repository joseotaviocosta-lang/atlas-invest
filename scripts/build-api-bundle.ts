/* eslint-disable no-console */
import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

const rootDir = path.resolve(__dirname, '..');
const tauriConfPath = path.join(rootDir, 'apps/atlas-app/src-tauri/tauri.conf.json');
const tauriVersion = JSON.parse(fs.readFileSync(tauriConfPath, 'utf-8')).version as string;
const gitSha = execSync('git rev-parse --short=12 HEAD', { cwd: rootDir, encoding: 'utf-8' }).trim() || 'unknown';
const atlasBuildId = process.env.ATLAS_BUILD_ID?.trim() || `${tauriVersion}+${gitSha}`;

const esbuildExe = path.resolve(
  __dirname,
  '../node_modules/.pnpm/@esbuild+win32-x64@0.25.12/node_modules/@esbuild/win32-x64/esbuild.exe'
);

const entryPoint = path.resolve(__dirname, '../apps/api/src/main.ts');
const monitorEntryPoint = path.resolve(__dirname, '../apps/api/src/background-news-monitor.ts');
const outDir = path.resolve(__dirname, '../apps/api/dist');
const outFile = path.join(outDir, 'bundle.cjs');
const monitorOutFile = path.join(outDir, 'news-monitor.cjs');

console.log(`Building Project Atlas API production bundle (buildId=${atlasBuildId})...`);

const externals = [
  '@prisma/client',
  'argon2',
  '@nestjs/microservices',
  '@nestjs/websockets',
  '@nestjs/websockets/socket-module',
  'class-transformer',
  'class-validator',
  'fastify',
  'point-of-view',
  'fsevents',
];

const externalArgs = externals.map((ext) => `--external:${ext}`).join(' ');
const defineBuildId = `--define:globalThis.__ATLAS_BUILD_ID__=${JSON.stringify(JSON.stringify(atlasBuildId))}`;
const defineBundleVer = `--define:globalThis.__ATLAS_BUNDLE_VERSION__=${JSON.stringify(JSON.stringify(tauriVersion))}`;

const cmd = `"${esbuildExe}" "${entryPoint}" --bundle --platform=node --target=node20 --format=cjs "--outfile=${outFile}" ${externalArgs} --banner:js="const import_meta_url = require('url').pathToFileURL(__filename).href;" --define:import.meta.url=import_meta_url --sourcemap`;
const monitorCmd = `"${esbuildExe}" "${monitorEntryPoint}" --bundle --platform=node --target=node20 --format=cjs "--outfile=${monitorOutFile}" ${externalArgs} --banner:js="const import_meta_url = require('url').pathToFileURL(__filename).href;" --define:import.meta.url=import_meta_url ${defineBuildId} ${defineBundleVer} --sourcemap`;

try {
  const output = execSync(cmd, { encoding: 'utf-8', stdio: 'pipe' });
  console.log(output);
  console.log(`Success! API production bundle generated at: ${outFile}`);

  // APP-25A-A-R1: the pilot API entrypoint must contain the effective cost
  // read-model overlay. A bundle built from a stale/partial source tree must
  // fail closed instead of silently serving COST_INCOMPLETE for assets whose
  // verified cost is already available.
  const bundleContent = fs.readFileSync(outFile, 'utf8');
  const overlayMarkers = [
    'buildCostEvidenceReconstructions',
    'PORTFOLIO_COST_EVIDENCE_OVERLAY_V1',
  ];
  const missingMarkers = overlayMarkers.filter((marker) => !bundleContent.includes(marker));
  if (missingMarkers.length > 0) {
    throw new Error(
      `APP-25A-A-R1 build guard failed: API bundle is missing [${missingMarkers.join(', ')}]. ` +
        'The pilot must not ship without the verified cost-evidence read-model overlay.',
    );
  }
  console.log('APP-25A-A-R1 cost-evidence overlay guard: PASS');

  const monitorOutput = execSync(monitorCmd, { encoding: 'utf-8', stdio: 'pipe' });
  console.log(monitorOutput);
  console.log(`Success! Background news monitor bundle generated at: ${monitorOutFile}`);
} catch (err: unknown) {
  const failure = err as { stdout?: string; message?: string };
  console.error('Build error:', failure.stdout || failure.message);
  process.exit(1);
}
