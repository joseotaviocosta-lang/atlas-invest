/* eslint-disable no-console */
/**
 * APP-23D-BUILD-01 — canonical pilot build entry point.
 *
 *   pnpm build:pilot
 *
 * Order (fail-closed at every step):
 *   1. dirty-tree policy
 *   2. safe clean of generated package output (packages/database/dist only)
 *   3. prisma generate (offline)
 *   4. packages/database build (+ provenance sidecar)
 *   5. workspace provenance verification
 *   6. API bundle + desktop runtime packaging (+ packaged verification)
 *   7. Tauri build (frontend + NSIS installer)
 *   8. installer provenance companion
 *   9. installer verification
 *
 * Never touches: databases, backups, private samples, release/ (official stable).
 */
import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import {
  expectedBuildId,
  fingerprintOutputTree,
  gitState,
  migrationCount,
  PROVENANCE_SCHEMA_VERSION,
  sha256File,
  toolchainInfo,
  writeJsonAtomic,
} from './lib/build-provenance';
import {
  formatFailures,
  formatTable,
  InstallerProvenance,
  verifyInstaller,
  verifyWorkspace,
} from './lib/build-provenance-verify';

const rootDir = path.resolve(__dirname, '..');
const allowDirty = process.env.ATLAS_ALLOW_DIRTY === '1';
const tauriConf = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'apps/atlas-app/src-tauri/tauri.conf.json'), 'utf8'),
) as { version: string };
const runtimeDir = path.join(rootDir, 'apps/atlas-app/runtime');
const installerDir = path.join(rootDir, 'apps/atlas-app/src-tauri/target/release/bundle/nsis');
const installerPath = path.join(installerDir, `Atlas_${tauriConf.version}_x64-setup.exe`);
const executablePath = path.join(rootDir, 'apps/atlas-app/src-tauri/target/release/atlas-app.exe');
const companionPath = path.join(installerDir, 'installer-provenance.json');

const timings: Array<{ step: string; ms: number }> = [];

function step<T>(label: string, fn: () => T): T {
  const started = Date.now();
  console.log(`\n=== ${label} ===`);
  const value = fn();
  const ms = Date.now() - started;
  timings.push({ step: label, ms });
  console.log(`[timing] ${label}: ${(ms / 1000).toFixed(1)}s`);
  return value;
}

function run(command: string): void {
  execSync(command, { cwd: rootDir, stdio: 'inherit' });
}

// ---------------------------------------------------------------------------
// 1. Dirty-tree policy (§18)
// ---------------------------------------------------------------------------
const git = gitState(rootDir);
if (git.dirty) {
  if (!allowDirty) {
    console.error('✖ Working tree is dirty. A financial pilot build must be traceable.');
    console.error('  Modified build-relevant files:');
    for (const file of git.dirtyFiles.slice(0, 40)) console.error(`    ${file}`);
    if (git.dirtyFiles.length > 40) console.error(`    … and ${git.dirtyFiles.length - 40} more`);
    console.error('\nCommit the changes, or set ATLAS_ALLOW_DIRTY=1 for a non-release build.');
    process.exit(3);
  }
  console.warn(`⚠ ATLAS_ALLOW_DIRTY=1 — building with ${git.dirtyFiles.length} dirty file(s).`);
  console.warn('  This build MUST NOT be released as a financial pilot.');
}

const buildId = process.env.ATLAS_BUILD_ID?.trim() || expectedBuildId(rootDir);
console.log(`Build ID: ${buildId}`);
console.log(`Commit:   ${git.commit}${git.dirty ? ' (dirty)' : ''}`);
console.log(`Migrations expected: ${migrationCount(rootDir)}`);

// ---------------------------------------------------------------------------
// 2. Safe clean (generated artifacts only)
// ---------------------------------------------------------------------------
step('clean generated package output', () => {
  const databaseDist = path.join(rootDir, 'packages/database/dist');
  if (fs.existsSync(databaseDist)) fs.rmSync(databaseDist, { recursive: true, force: true });
  console.log(`removed ${path.relative(rootDir, databaseDist)}`);
});

// ---------------------------------------------------------------------------
// 3. Prisma client (offline, deterministic)
// ---------------------------------------------------------------------------
step('prisma generate', () => run('pnpm --filter @atlas/database generate'));

// ---------------------------------------------------------------------------
// 4. Internal packages consumed as generated JS
// ---------------------------------------------------------------------------
step('build packages/database (+ provenance sidecar)', () =>
  run('pnpm --filter @atlas/database build'),
);

// ---------------------------------------------------------------------------
// 5. Workspace provenance
// ---------------------------------------------------------------------------
step('verify workspace provenance', () => {
  const result = verifyWorkspace({ rootDir, requireClean: !allowDirty, requireCommit: true });
  console.log(formatTable(result));
  if (!result.ok) {
    console.error(formatFailures(result));
    process.exit(2);
  }
});

// ---------------------------------------------------------------------------
// 6. API bundle + runtime packaging
// ---------------------------------------------------------------------------
step('package desktop runtime', () => run('pnpm desktop:package-runtime'));

// ---------------------------------------------------------------------------
// 7. Tauri build (frontend + installer)
// ---------------------------------------------------------------------------
step('tauri build (frontend + NSIS installer)', () => {
  if (fs.existsSync(installerPath)) fs.rmSync(installerPath, { force: true });
  run('pnpm --filter @atlas/app tauri:build');
});

// ---------------------------------------------------------------------------
// 8. Installer provenance companion
// ---------------------------------------------------------------------------
step('write installer provenance', () => {
  if (!fs.existsSync(installerPath)) {
    console.error(`✖ Installer not produced: ${installerPath}`);
    process.exit(4);
  }
  if (!fs.existsSync(executablePath)) {
    console.error(`✖ Packaged executable not found: ${executablePath}`);
    process.exit(4);
  }
  const runtimeManifestPath = path.join(runtimeDir, 'runtime-manifest.json');
  const runtimeManifest = JSON.parse(fs.readFileSync(runtimeManifestPath, 'utf8')) as {
    artifacts: { apiBundleSha256: string };
  };
  const frontend = fingerprintOutputTree(rootDir, 'apps/atlas-app/dist');
  const distRoot = path.join(rootDir, 'apps/atlas-app/dist');
  const frontendFiles: InstallerProvenance['frontendFiles'] = [];
  const stack: string[] = [distRoot];
  while (stack.length > 0) {
    const dir = stack.pop() as string;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else {
        frontendFiles.push({
          path: path.relative(distRoot, full).split(path.sep).join('/'),
          sha256: sha256File(full),
          bytes: fs.statSync(full).size,
        });
      }
    }
  }
  frontendFiles.sort((a, b) => a.path.localeCompare(b.path));

  const companion: InstallerProvenance = {
    schemaVersion: PROVENANCE_SCHEMA_VERSION,
    buildId,
    gitCommit: git.commit,
    gitDirty: git.dirty,
    builtAt: new Date().toISOString(),
    installer: {
      path: path.relative(rootDir, installerPath).split(path.sep).join('/'),
      bytes: fs.statSync(installerPath).size,
      sha256: sha256File(installerPath),
    },
    executable: {
      path: path.relative(rootDir, executablePath).split(path.sep).join('/'),
      bytes: fs.statSync(executablePath).size,
      sha256: sha256File(executablePath),
    },
    runtimeManifestSha256: sha256File(runtimeManifestPath),
    apiBundleSha256: runtimeManifest.artifacts.apiBundleSha256,
    frontend: { distFingerprint: frontend.fingerprint, fileCount: frontend.count },
    frontendFiles,
    toolchain: toolchainInfo(rootDir),
  };
  writeJsonAtomic(companionPath, companion);
  console.log(`installer: ${companion.installer.sha256} (${companion.installer.bytes} B)`);
  console.log(`companion: ${path.relative(rootDir, companionPath)}`);
});

// ---------------------------------------------------------------------------
// 9. Installer verification
// ---------------------------------------------------------------------------
step('verify installer provenance', () => {
  const result = verifyInstaller({
    rootDir,
    runtimeDir,
    installerPath,
    companionPath,
  });
  console.log(formatTable(result));
  if (!result.ok) {
    console.error(formatFailures(result));
    process.exit(5);
  }
});

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
const totalMs = timings.reduce((acc, t) => acc + t.ms, 0);
console.log('\n=== BUILD PILOT COMPLETE ===');
for (const t of timings) console.log(`  ${t.step.padEnd(52)} ${(t.ms / 1000).toFixed(1)}s`);
console.log(`  ${'TOTAL'.padEnd(52)} ${(totalMs / 1000).toFixed(1)}s`);
console.log(`\nInstaller: ${installerPath}`);
console.log('Next: install the pilot, then run `npx tsx scripts/verify-build-provenance.ts --scope=installed`.');
