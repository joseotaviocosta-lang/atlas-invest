/* eslint-disable no-console */
/**
 * APP-23D-BUILD-01 — canonical provenance verifier.
 *
 * Usage:
 *   npx tsx scripts/verify-build-provenance.ts [--scope=workspace|packaged|installer|installed|all]
 *                                              [--json] [--require-clean] [--require-commit]
 *                                              [--runtime=<dir>] [--installed=<dir>]
 *                                              [--installer=<file>] [--companion=<file>]
 *
 * Exit codes:
 *   0 provenance valid
 *   1 unexpected error
 *   2 stale generated artifact
 *   3 source/commit mismatch (including dirty worktree when required)
 *   4 missing artifact
 *   5 bundle mismatch
 *   6 installed runtime mismatch
 *   7 migration metadata mismatch
 *
 * The verifier never repairs. The canonical build command rebuilds first.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { exitCodeFor, gitState, ProvenanceResult } from './lib/build-provenance';
import {
  formatFailures,
  formatTable,
  verifyInstalled,
  verifyInstaller,
  verifyPackaged,
  verifyWorkspace,
} from './lib/build-provenance-verify';

type Scope = 'workspace' | 'packaged' | 'installer' | 'installed' | 'all';

const rootDir = path.resolve(__dirname, '..');

function arg(name: string): string | null {
  const prefix = `--${name}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}

function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

const scope = (arg('scope') ?? 'workspace') as Scope;
const scopeIds: Scope[] = scope === 'all' ? ['workspace', 'packaged', 'installer', 'installed'] : [scope];
const json = flag('json');
const requireClean = flag('require-clean');
const requireCommit = flag('require-commit');

const tauriConf = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'apps/atlas-app/src-tauri/tauri.conf.json'), 'utf8'),
) as { version: string };

const runtimeDir = path.resolve(rootDir, arg('runtime') ?? 'apps/atlas-app/runtime');
const installerDir = path.join(rootDir, 'apps/atlas-app/src-tauri/target/release/bundle/nsis');
const installerPath = path.resolve(
  rootDir,
  arg('installer') ?? path.join(installerDir, `Atlas_${tauriConf.version}_x64-setup.exe`),
);
const companionPath = path.resolve(rootDir, arg('companion') ?? path.join(installerDir, 'installer-provenance.json'));
const installedRuntimeDir = path.resolve(
  arg('installed') ??
    path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData/Local'), 'Atlas', '_up_', 'runtime'),
);

const results: ProvenanceResult[] = [];

for (const current of scopeIds) {
  if (current === 'workspace') {
    results.push(verifyWorkspace({ rootDir, requireClean, requireCommit }));
  } else if (current === 'packaged') {
    results.push(verifyPackaged({ rootDir, runtimeDir, requireClean }));
  } else if (current === 'installer') {
    results.push(
      verifyInstaller({ rootDir, runtimeDir, installerPath, companionPath }),
    );
  } else if (current === 'installed') {
    results.push(
      verifyInstalled({
        rootDir,
        runtimeDir,
        installedRuntimeDir,
        companionPath,
      }),
    );
  }
}

const failures = results.flatMap((r) => r.failures);
const ok = failures.length === 0;

if (json) {
  const git = gitState(rootDir);
  console.log(
    JSON.stringify(
      {
        ok,
        scope,
        commit: git.commit,
        dirty: git.dirty,
        results,
        failures,
      },
      null,
      2,
    ),
  );
} else {
  for (const result of results) {
    console.log(formatTable(result));
    console.log('');
  }
  if (ok) {
    console.log(`✅ BUILD PROVENANCE OK (${scope})`);
  } else {
    console.error(formatFailures({ ok, scope, checks: [], failures }));
    console.error(`\n❌ BUILD PROVENANCE FAILED (${scope}) — ${failures.length} issue(s)`);
  }
}

process.exit(ok ? 0 : exitCodeFor(failures));
