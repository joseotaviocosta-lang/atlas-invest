/* eslint-disable no-console */
/**
 * APP-23D-BUILD-01 — desktop runtime packaging with mandatory provenance.
 *
 * This script is safe to invoke directly (`pnpm desktop:package-runtime`): it
 * refuses to bundle from stale generated output. The canonical pilot build is
 * `pnpm build:pilot`.
 *
 * Hard guarantees:
 *  - `packages/database/dist` is verified fresh (content fingerprint) BEFORE
 *    esbuild runs, because `@atlas/database` is consumed through `dist`.
 *  - the packaged runtime manifest records the full provenance chain;
 *  - packaging fails closed if any link does not match.
 */
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import {
  apiBundleSourceRecipe,
  appSourceRecipes,
  fingerprintOutputTree,
  fingerprintRecipes,
  gitState,
  migrationCount,
  prismaState,
  PROVENANCE_SCHEMA_VERSION,
  readPackageProvenance,
  sha256,
  sha256File,
  toolchainInfo,
} from './lib/build-provenance';
import { formatFailures, formatTable, verifyPackaged, verifyWorkspace } from './lib/build-provenance-verify';

const rootDir = path.resolve(__dirname, '..');
const runtimeDir = path.resolve(rootDir, 'apps/atlas-app/runtime');
const apiRuntimeDir = path.resolve(runtimeDir, 'api');
const nodeModulesTarget = path.resolve(apiRuntimeDir, 'node_modules');

const tauriConfPath = path.join(rootDir, 'apps/atlas-app/src-tauri/tauri.conf.json');
const cargoTomlPath = path.join(rootDir, 'apps/atlas-app/src-tauri/Cargo.toml');
const tauriVersion = JSON.parse(fs.readFileSync(tauriConfPath, 'utf-8')).version as string;
const cargoToml = fs.readFileSync(cargoTomlPath, 'utf-8');
const monitorVersionMatch = cargoToml.match(/^version\s*=\s*"([^"]+)"/m);
const monitorVersion = monitorVersionMatch?.[1] ?? '0.1.0';
const gitSha = execSync('git rev-parse --short=12 HEAD', { cwd: rootDir, encoding: 'utf-8' }).trim() || 'unknown';
const atlasBuildId = process.env.ATLAS_BUILD_ID?.trim() || `${tauriVersion}+${gitSha}`;

console.log(`=== Packaging Atlas Desktop Standalone Runtime (buildId=${atlasBuildId}) ===`);

// 0. Fail closed on stale generated input. `@atlas/database` is the only
//    workspace consumed through generated JavaScript (`main: ./dist/index.js`).
{
  const result = verifyWorkspace({ rootDir });
  if (!result.ok) {
    console.error('[provenance] refusing to package from stale generated output.');
    console.error(formatFailures(result));
    console.error('\nRun: pnpm build:packages');
    process.exit(2);
  }
  console.log('[provenance] workspace generated outputs are fresh');
}

// 1. Build API bundle.cjs & news-monitor.cjs
console.log('[1/5] Building production API bundle...');
execSync('npx tsx scripts/build-api-bundle.ts', { cwd: rootDir, stdio: 'inherit' });

// 2. Ensure runtime directories exist
if (!fs.existsSync(runtimeDir)) fs.mkdirSync(runtimeDir, { recursive: true });
if (!fs.existsSync(apiRuntimeDir)) fs.mkdirSync(apiRuntimeDir, { recursive: true });
if (fs.existsSync(nodeModulesTarget)) fs.rmSync(nodeModulesTarget, { recursive: true, force: true });
fs.mkdirSync(nodeModulesTarget, { recursive: true });

// 3. Copy node.exe from system
const nodeSource = process.execPath;
const nodeTarget = path.join(runtimeDir, 'node.exe');
console.log(`[2/5] Copying private Node runtime: ${nodeSource} -> ${nodeTarget}`);
fs.copyFileSync(nodeSource, nodeTarget);

// 4. Copy API bundle & background news monitor bundle + binary
const bundleSource = path.join(rootDir, 'apps/api/dist/bundle.cjs');
const bundleTarget = path.join(apiRuntimeDir, 'bundle.cjs');
console.log(`[3/5] Copying bundle: ${bundleSource} -> ${bundleTarget}`);
fs.copyFileSync(bundleSource, bundleTarget);

const monitorBundleSource = path.join(rootDir, 'apps/api/dist/news-monitor.cjs');
const monitorBundleTarget = path.join(apiRuntimeDir, 'news-monitor.cjs');
console.log(`Copying background monitor bundle: ${monitorBundleSource} -> ${monitorBundleTarget}`);
fs.copyFileSync(monitorBundleSource, monitorBundleTarget);

console.log('Building atlas-news-monitor.exe (cargo)...');
execSync('cargo build --release --bin atlas-news-monitor --manifest-path apps/atlas-app/src-tauri/Cargo.toml', {
  cwd: rootDir,
  env: { ...process.env, ATLAS_BUILD_ID: atlasBuildId },
  stdio: 'inherit',
});
const monitorExeSource = path.join(rootDir, 'apps/atlas-app/src-tauri/target/release/atlas-news-monitor.exe');
const monitorExeTarget = path.join(runtimeDir, 'atlas-news-monitor.exe');
console.log(`Copying background monitor binary: ${monitorExeSource} -> ${monitorExeTarget}`);
fs.copyFileSync(monitorExeSource, monitorExeTarget);

// 5. Write runtime-manifest.json with the full provenance chain
console.log('[4/5] Writing runtime manifest with provenance chain...');
const schemaExpectedMigrations = migrationCount(rootDir);
const git = gitState(rootDir);
const databaseSidecar = readPackageProvenance(rootDir, 'packages/database');
const databaseOutput = fingerprintOutputTree(rootDir, 'packages/database/dist');
const apiSource = fingerprintRecipes(rootDir, apiBundleSourceRecipe(rootDir));
const appSource = fingerprintRecipes(rootDir, appSourceRecipes(rootDir));
const prisma = prismaState(rootDir);
const prismaClientDir = prisma.generatedClientPath
  ? path.resolve(prisma.generatedClientPath, '../../.prisma/client')
  : null;
const prismaClientFingerprint = prismaClientDir
  ? (() => {
      const files: string[] = [];
      const stack: string[] = [prismaClientDir];
      while (stack.length > 0) {
        const dir = stack.pop() as string;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) stack.push(full);
          else files.push(full);
        }
      }
      const hash = crypto.createHash('sha256');
      for (const rel of files.sort()) {
        hash.update(path.basename(rel));
        hash.update('\0');
        hash.update(sha256(fs.readFileSync(rel)));
        hash.update('\n');
      }
      return hash.digest('hex');
    })()
  : null;

const apiBundleSha256 = sha256File(bundleTarget);
const newsMonitorSha256 = sha256File(monitorBundleTarget);

// HV04-R1: the frontend embeddable identity, written before the Vite build so
// the loaded bundle can prove which source state it came from.
const frontendIdentity = {
  buildId: atlasBuildId,
  gitCommit: git.commit,
  gitDirty: git.dirty,
  frontendSourceFingerprint: appSource.fingerprint,
  frontendSourceFileCount: appSource.count,
  schemaExpectedMigrations,
  generatedAt: new Date().toISOString(),
};
const frontendIdentityPath = path.join(runtimeDir, 'frontend-identity.json');
fs.writeFileSync(frontendIdentityPath, `${JSON.stringify(frontendIdentity, null, 2)}\n`, 'utf-8');
console.log(`Generated frontend identity: ${frontendIdentityPath}`);

const manifest = {
  schemaVersion: PROVENANCE_SCHEMA_VERSION,
  atlasVersion: tauriVersion,
  monitorVersion,
  apiBundleVersion: tauriVersion,
  schemaExpectedMigrations,
  buildId: atlasBuildId,
  gitCommit: git.commit,
  gitDirty: git.dirty,
  gitDirtyFiles: git.dirtyFiles.slice(0, 50),
  builtAt: new Date().toISOString(),
  toolchain: toolchainInfo(rootDir),
  frontend: frontendIdentity,
  packages: {
    'packages/database': {
      sourceFingerprint: databaseSidecar?.sourceFingerprint ?? '',
      sourceFileCount: databaseSidecar?.sourceFileCount ?? 0,
      outputFingerprint: databaseOutput.fingerprint,
      outputFileCount: databaseOutput.count,
    },
    '@atlas/api-bundle': {
      sourceFingerprint: apiSource.fingerprint,
      sourceFileCount: apiSource.count,
      outputFingerprint: apiBundleSha256,
      outputFileCount: fs.statSync(bundleTarget).size,
    },
    '@atlas/app': {
      sourceFingerprint: appSource.fingerprint,
      sourceFileCount: appSource.count,
      outputFingerprint: null,
      outputFileCount: null,
    },
  },
  artifacts: {
    apiBundleSha256,
    apiBundleBytes: fs.statSync(bundleTarget).size,
    newsMonitorBundleSha256: newsMonitorSha256,
    monitorExeSha256: sha256File(monitorExeTarget),
    nodeExeSha256: sha256File(nodeTarget),
    prismaSchemaSha256: prisma.schemaSha256,
    prismaClientSha256: prismaClientFingerprint,
  },
  // Legacy shape consumed by earlier phases.
  files: {
    monitorExeSha256: sha256File(monitorExeTarget),
    newsMonitorBundleSha256: newsMonitorSha256,
    nodeExeSha256: sha256File(nodeTarget),
  },
};
const manifestPath = path.join(runtimeDir, 'runtime-manifest.json');
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf-8');
console.log(`Generated runtime manifest: ${manifestPath}`);

// 6. Copy required native runtime packages (@prisma/client, .prisma, argon2)
console.log('[5/5] Copying native runtime node_modules...');

const prismaResolved = require.resolve('@prisma/client', {
  paths: [path.join(rootDir, 'packages/database'), rootDir],
});
const prismaClientSrc = path.dirname(prismaResolved);
const prismaClientDest = path.join(nodeModulesTarget, '@prisma/client');
console.log(`Copying @prisma/client: ${prismaClientSrc} -> ${prismaClientDest}`);
fs.cpSync(prismaClientSrc, prismaClientDest, { recursive: true, dereference: true });

const dotPrismaSrc = path.resolve(prismaClientSrc, '../../.prisma');
const dotPrismaDest = path.join(nodeModulesTarget, '.prisma');
console.log(`Copying .prisma: ${dotPrismaSrc} -> ${dotPrismaDest}`);
fs.cpSync(dotPrismaSrc, dotPrismaDest, { recursive: true, dereference: true });

const argon2Resolved = require.resolve('argon2', { paths: [path.join(rootDir, 'apps/api'), rootDir] });
const argon2Src = path.dirname(argon2Resolved);
const argon2Parent = path.resolve(argon2Src, '..');
const argon2Dest = path.join(nodeModulesTarget, 'argon2');
console.log(`Copying argon2: ${argon2Src} -> ${argon2Dest}`);
fs.cpSync(argon2Src, argon2Dest, { recursive: true, dereference: true });

const phcSrc = path.join(argon2Parent, '@phc');
const phcDest = path.join(nodeModulesTarget, '@phc');
if (fs.existsSync(phcSrc)) {
  console.log(`Copying @phc: ${phcSrc} -> ${phcDest}`);
  fs.cpSync(phcSrc, phcDest, { recursive: true, dereference: true });
}

const gypSrc = path.join(argon2Parent, 'node-gyp-build');
const gypDest = path.join(nodeModulesTarget, 'node-gyp-build');
if (fs.existsSync(gypSrc)) {
  console.log(`Copying node-gyp-build: ${gypSrc} -> ${gypDest}`);
  fs.cpSync(gypSrc, gypDest, { recursive: true, dereference: true });
}

// 7. Verify the packaged runtime before anyone can ship it.
{
  const result = verifyPackaged({ rootDir, runtimeDir });
  console.log('');
  console.log(formatTable(result));
  if (!result.ok) {
    console.error(formatFailures(result));
    console.error('\n[provenance] packaged runtime failed verification.');
    process.exit(2);
  }
  console.log('[provenance] packaged runtime verified');
}

console.log('=== Desktop Standalone Runtime Packaged Successfully! ===');
console.log(`Runtime Directory: ${runtimeDir}`);
console.log(`Build ID: ${atlasBuildId}`);
