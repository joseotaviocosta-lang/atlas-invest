import { describe, it, expect, afterAll } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import {
  appSourceRecipes,
  fingerprintOutputTree,
  fingerprintPackageSource,
  fingerprintRecipes,
  normalisedSchemaHash,
  sha256,
  sha256File,
  writePackageProvenance,
  CRITICAL_GENERATED_PACKAGES,
} from '../../scripts/lib/build-provenance';
import {
  exitCodeFor,
} from '../../scripts/lib/build-provenance';
import {
  verifyInstalled,
  verifyInstaller,
  verifyPackaged,
  verifyWorkspace,
} from '../../scripts/lib/build-provenance-verify';

const REPO_ROOT = path.resolve(__dirname, '../..');
const TMP_ROOT = path.join(REPO_ROOT, '.tmp-build-provenance');
const DATABASE_RECIPE = CRITICAL_GENERATED_PACKAGES[0].recipe;

function write(root: string, rel: string, content: string): void {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

function git(root: string, command: string): string {
  return execSync(`git ${command}`, { cwd: root, encoding: 'utf8' });
}

function shortSha(root: string): string {
  return git(root, 'rev-parse --short=12 HEAD').trim();
}

const SCHEMA = [
  'datasource db {',
  '  provider = "postgresql"',
  '  url      = env("DATABASE_URL")',
  '}',
  '',
  'model Asset {',
  '  id String @id',
  '}',
  '',
].join('\n');

interface Fixture {
  dir: string;
}

function makeFixture(name: string, options: { migrations?: number } = {}): Fixture {
  const dir = path.join(TMP_ROOT, name);
  fs.rmSync(dir, { recursive: true, force: true });

  write(dir, 'package.json', JSON.stringify({ name: 'atlas-fixture-root', private: true }, null, 2));
  write(
    dir,
    'packages/database/package.json',
    JSON.stringify({ name: '@atlas/database', version: '0.1.0', main: './dist/index.js' }, null, 2),
  );
  write(dir, 'packages/database/tsconfig.json', JSON.stringify({ compilerOptions: {} }, null, 2));
  write(dir, 'packages/database/src/index.ts', "export const model = 'v1';\n");
  write(dir, 'packages/database/prisma/schema.prisma', SCHEMA);
  const migrations = options.migrations ?? 2;
  for (let i = 1; i <= migrations; i += 1) {
    write(
      dir,
      `packages/database/prisma/migrations/2026010100000${i}_fixture/migration.sql`,
      `-- migration ${i}\n`,
    );
  }
  write(dir, 'packages/database/dist/index.js', "'use strict';\nmodule.exports = {};\n");
  write(dir, 'packages/database/dist/index.d.ts', 'export {};\n');

  // Generated output is ignored by git, exactly like the real repository.
  write(dir, '.gitignore', 'dist/\nnode_modules/\n.tmp-*/\n');

  // Offline Prisma "generated client" fixture.
  write(dir, '.prisma-client/schema.prisma', SCHEMA);

  // Frontend + Tauri metadata required by packaged/installer scopes.
  write(
    dir,
    'apps/atlas-app/src-tauri/tauri.conf.json',
    JSON.stringify({ version: '0.4.0' }, null, 2),
  );
  write(dir, 'apps/atlas-app/src/main.tsx', 'export const app = 1;\n');
  write(dir, 'packages/ui/src/index.ts', 'export const ui = 1;\n');

  git(dir, 'init -q');
  git(dir, 'config user.email "provenance@atlas.local"');
  git(dir, 'config user.name "Atlas Provenance"');
  git(dir, 'add -A');
  git(dir, 'commit -q -m "fixture init"');

  writePackageProvenance({
    rootDir: dir,
    packageDir: 'packages/database',
    packageName: '@atlas/database',
    packageVersion: '0.1.0',
  });

  return { dir };
}

function buildIdOf(dir: string): string {
  return `0.4.0+${shortSha(dir)}`;
}

function writePackagedManifest(
  dir: string,
  overrides: Record<string, unknown> = {},
): { runtimeDir: string; manifestPath: string } {
  const runtimeDir = path.join(dir, 'runtime');
  const bundle = "'use strict';\n// api bundle\n";
  write(dir, 'apps/api/dist/bundle.cjs', bundle);
  write(runtimeDir, 'api/bundle.cjs', bundle);
  write(runtimeDir, 'news-monitor.cjs', '// monitor\n');
  write(runtimeDir, 'node.exe', 'node-binary\n');
  write(runtimeDir, 'atlas-news-monitor.exe', 'monitor-binary\n');

  const sidecar = JSON.parse(
    fs.readFileSync(path.join(dir, 'packages/database/dist/.atlas-build-provenance.json'), 'utf8'),
  ) as Record<string, unknown>;
  const output = fingerprintOutputTree(dir, 'packages/database/dist');
  const migrationCount = fs
    .readdirSync(path.join(dir, 'packages/database/prisma/migrations'), { withFileTypes: true })
    .filter((e) => e.isDirectory()).length;

  const appSource = fingerprintRecipes(dir, appSourceRecipes(dir));
  const frontendIdentity = {
    buildId: buildIdOf(dir),
    gitCommit: git(dir, 'rev-parse HEAD').trim(),
    gitDirty: false,
    frontendSourceFingerprint: appSource.fingerprint,
    frontendSourceFileCount: appSource.count,
    schemaExpectedMigrations: migrationCount,
    generatedAt: '2026-01-01T00:00:00.000Z',
  };

  const manifest = {
    schemaVersion: 1,
    atlasVersion: '0.4.0',
    monitorVersion: '0.4.0',
    apiBundleVersion: '0.4.0',
    schemaExpectedMigrations: migrationCount,
    buildId: buildIdOf(dir),
    gitCommit: git(dir, 'rev-parse HEAD').trim(),
    gitDirty: false,
    gitDirtyFiles: [],
    builtAt: '2026-01-01T00:00:00.000Z',
    toolchain: { node: 'fixture', pnpm: 'fixture', rustc: null, cargo: null, tauriCli: null, platform: 'test', arch: 'x64' },
    packages: {
      'packages/database': {
        sourceFingerprint: sidecar.sourceFingerprint,
        sourceFileCount: sidecar.sourceFileCount,
        outputFingerprint: output.fingerprint,
        outputFileCount: output.count,
      },
      '@atlas/api-bundle': {
        sourceFingerprint: 'f'.repeat(64),
        sourceFileCount: 1,
        outputFingerprint: sha256(bundle),
        outputFileCount: Buffer.byteLength(bundle),
      },
      '@atlas/app': {
        sourceFingerprint: appSource.fingerprint,
        sourceFileCount: appSource.count,
        outputFingerprint: null,
        outputFileCount: null,
      },
    },
    artifacts: {
      apiBundleSha256: sha256(bundle),
      apiBundleBytes: Buffer.byteLength(bundle),
      newsMonitorBundleSha256: sha256('// monitor\n'),
      monitorExeSha256: sha256('monitor-binary\n'),
      nodeExeSha256: sha256('node-binary\n'),
      prismaSchemaSha256: normalisedSchemaHash(SCHEMA),
      prismaClientSha256: 'c'.repeat(64),
    },
    files: {
      monitorExeSha256: sha256('monitor-binary\n'),
      newsMonitorBundleSha256: sha256('// monitor\n'),
      nodeExeSha256: sha256('node-binary\n'),
    },
    frontend: (overrides.frontend as Record<string, unknown> | undefined) ?? frontendIdentity,
    ...overrides,
  };
  const manifestPath = path.join(runtimeDir, 'runtime-manifest.json');
  write(
    runtimeDir,
    'frontend-identity.json',
    `${JSON.stringify((overrides.frontend as Record<string, unknown> | undefined) ?? frontendIdentity, null, 2)}\n`,
  );
  write(runtimeDir, 'runtime-manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);
  return { runtimeDir, manifestPath };
}

function prismaOverride(dir: string): string {
  return path.join(dir, '.prisma-client');
}

afterAll(() => {
  fs.rmSync(TMP_ROOT, { recursive: true, force: true });
});

describe('APP-23D-BUILD-01 — workspace freshness', () => {
  it('passes on a clean, fresh generated package', () => {
    const { dir } = makeFixture('clean-workspace');
    const result = verifyWorkspace({
      rootDir: dir,
      requireClean: true,
      requireCommit: true,
      prismaClientDirOverride: prismaOverride(dir),
    });
    expect(result.failures).toEqual([]);
    expect(result.ok).toBe(true);
    expect(exitCodeFor(result.failures)).toBe(0);
  });

  it('detects a stale database dist after a source change (§75)', () => {
    const { dir } = makeFixture('stale-database-dist');
    write(dir, 'packages/database/src/index.ts', "export const model = 'v2';\n");
    git(dir, 'add -A');
    git(dir, 'commit -q -m "source change after dist"');

    const result = verifyWorkspace({
      rootDir: dir,
      prismaClientDirOverride: prismaOverride(dir),
    });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.code === 'STALE_GENERATED_ARTIFACT')).toBe(true);
    expect(exitCodeFor(result.failures)).toBe(2);
    expect(result.failures[0].message).toContain('packages/database');
    expect(result.failures[0].fix).toContain('build:packages');
  });

  it('detects a missing generated artifact (§76)', () => {
    const { dir } = makeFixture('missing-dist');
    fs.rmSync(path.join(dir, 'packages/database/dist'), { recursive: true, force: true });

    const result = verifyWorkspace({
      rootDir: dir,
      prismaClientDirOverride: prismaOverride(dir),
    });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.code === 'MISSING_ARTIFACT')).toBe(true);
    expect(exitCodeFor(result.failures)).toBe(4);
  });

  it('detects a modified dist that no longer matches its recorded output (§77)', () => {
    const { dir } = makeFixture('modified-dist');
    write(dir, 'packages/database/dist/index.js', "'use strict';\nmodule.exports = { tampered: true };\n");

    const result = verifyWorkspace({
      rootDir: dir,
      prismaClientDirOverride: prismaOverride(dir),
    });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.code === 'STALE_GENERATED_ARTIFACT' && f.layer.endsWith('.output'))).toBe(
      true,
    );
  });

  it('detects a different commit than the one that produced dist (§78)', () => {
    const { dir } = makeFixture('wrong-commit');
    write(dir, 'docs/notes.md', 'unrelated\n');
    git(dir, 'add -A');
    git(dir, 'commit -q -m "next commit"');

    const result = verifyWorkspace({
      rootDir: dir,
      requireCommit: true,
      prismaClientDirOverride: prismaOverride(dir),
    });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.code === 'COMMIT_MISMATCH')).toBe(true);
    expect(exitCodeFor(result.failures)).toBe(3);
  });

  it('fails a dirty worktree when cleanliness is required (§42)', () => {
    const { dir } = makeFixture('dirty-tree');
    write(dir, 'packages/database/src/index.ts', "export const model = 'dirty';\n");

    const result = verifyWorkspace({
      rootDir: dir,
      requireClean: true,
      prismaClientDirOverride: prismaOverride(dir),
    });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.code === 'DIRTY_WORKTREE')).toBe(true);
    expect(exitCodeFor(result.failures)).toBe(3);
  });

  it('detects a Prisma client generated from a different schema (§23)', () => {
    const { dir } = makeFixture('stale-prisma');
    write(dir, '.prisma-client/schema.prisma', `${SCHEMA}\nmodel Extra {\n  id String @id\n}\n`);

    const result = verifyWorkspace({
      rootDir: dir,
      prismaClientDirOverride: prismaOverride(dir),
    });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.layer === 'prisma.schema')).toBe(true);
  });
});

describe('APP-23D-BUILD-01 — packaged runtime', () => {
  it('passes when the runtime matches the workspace', () => {
    const { dir } = makeFixture('packaged-clean');
    const { runtimeDir } = writePackagedManifest(dir);

    const result = verifyPackaged({ rootDir: dir, runtimeDir });
    expect(result.failures).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('detects a bundle mismatch (§80)', () => {
    const { dir } = makeFixture('packaged-bundle');
    const { runtimeDir } = writePackagedManifest(dir);
    write(runtimeDir, 'api/bundle.cjs', "'use strict';\n// different bundle\n");

    const result = verifyPackaged({ rootDir: dir, runtimeDir });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.code === 'BUNDLE_MISMATCH')).toBe(true);
    expect(exitCodeFor(result.failures)).toBe(5);
  });

  it('detects a frontend identity built from a different build (§42)', () => {
    const { dir } = makeFixture('frontend-mismatch');
    const appSource = fingerprintRecipes(dir, appSourceRecipes(dir));
    const { runtimeDir } = writePackagedManifest(dir, {
      frontend: {
        buildId: '0.4.0+deadbeef',
        gitCommit: git(dir, 'rev-parse HEAD').trim(),
        gitDirty: false,
        frontendSourceFingerprint: appSource.fingerprint,
        frontendSourceFileCount: appSource.count,
        schemaExpectedMigrations: 2,
        generatedAt: '2026-01-01T00:00:00.000Z',
      },
    });

    const result = verifyPackaged({ rootDir: dir, runtimeDir });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.code === 'FRONTEND_BUILD_MISMATCH')).toBe(true);
    expect(exitCodeFor(result.failures)).toBe(5);
  });

  it('detects a wrong migration count in the manifest (§43)', () => {
    const { dir } = makeFixture('packaged-migrations');
    const { runtimeDir } = writePackagedManifest(dir, { schemaExpectedMigrations: 1 });

    const result = verifyPackaged({ rootDir: dir, runtimeDir });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.code === 'MIGRATION_METADATA_MISMATCH')).toBe(true);
    expect(exitCodeFor(result.failures)).toBe(7);
  });

  it('detects a runtime bundled against a different database output (§44)', () => {
    const { dir } = makeFixture('packaged-stale-package');
    const { runtimeDir } = writePackagedManifest(dir);
    // Rebuild the package after packaging: dist now diverges from the bundle.
    write(dir, 'packages/database/src/index.ts', "export const model = 'v3';\n");
    writePackageProvenance({
      rootDir: dir,
      packageDir: 'packages/database',
      packageName: '@atlas/database',
      packageVersion: '0.1.0',
    });

    const result = verifyPackaged({ rootDir: dir, runtimeDir });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.code === 'STALE_GENERATED_ARTIFACT')).toBe(true);
  });
});

describe('APP-23D-BUILD-01 — commit relation', () => {
  it('accepts an artifact built at an ancestor commit (documentation commits do not invalidate it)', () => {
    const { dir } = makeFixture('ancestor-commit');
    const { runtimeDir } = writePackagedManifest(dir);
    write(dir, 'docs/report.md', 'phase report\n');
    git(dir, 'add -A');
    git(dir, 'commit -q -m "docs after build"');

    const relaxed = verifyPackaged({ rootDir: dir, runtimeDir });
    expect(relaxed.failures).toEqual([]);
    expect(relaxed.ok).toBe(true);

    const strict = verifyPackaged({ rootDir: dir, runtimeDir, requireExactCommit: true });
    expect(strict.ok).toBe(false);
    expect(strict.failures.some((f) => f.code === 'COMMIT_MISMATCH')).toBe(true);
  });

  it('rejects an artifact whose commit is not in the current history', () => {
    const { dir } = makeFixture('divergent-commit');
    const { runtimeDir } = writePackagedManifest(dir);
    git(dir, 'checkout --orphan divergent -q');
    git(dir, 'add -A');
    git(dir, 'commit -q -m "divergent history"');

    const result = verifyPackaged({ rootDir: dir, runtimeDir });
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.code === 'COMMIT_MISMATCH')).toBe(true);
  });
});

describe('APP-23D-BUILD-01 — installer & installed runtime', () => {
  it('passes installer verification against a matching companion', () => {
    const { dir } = makeFixture('installer-clean');
    const { runtimeDir, manifestPath } = writePackagedManifest(dir);
    write(dir, 'apps/atlas-app/dist/index.html', '<html></html>\n');
    write(dir, 'apps/atlas-app/dist/assets/app.js', 'console.log(1);\n');

    const installerPath = path.join(dir, 'Atlas_0.4.0_x64-setup.exe');
    fs.writeFileSync(installerPath, Buffer.from('installer-bytes'));
    const exePath = path.join(dir, 'atlas-app.exe');
    fs.writeFileSync(exePath, Buffer.from('exe-bytes'));
    const frontend = fingerprintOutputTree(dir, 'apps/atlas-app/dist');

    const companionPath = path.join(dir, 'installer-provenance.json');
    write(
      dir,
      'installer-provenance.json',
      JSON.stringify({
        schemaVersion: 1,
        buildId: buildIdOf(dir),
        gitCommit: git(dir, 'rev-parse HEAD').trim(),
        gitDirty: false,
        builtAt: '2026-01-01T00:00:00.000Z',
        installer: {
          path: 'Atlas_0.4.0_x64-setup.exe',
          bytes: fs.statSync(installerPath).size,
          sha256: sha256File(installerPath),
        },
        executable: { path: 'atlas-app.exe', bytes: fs.statSync(exePath).size, sha256: sha256File(exePath) },
        runtimeManifestSha256: sha256File(manifestPath),
        apiBundleSha256: sha256File(path.join(runtimeDir, 'api', 'bundle.cjs')),
        frontend: { distFingerprint: frontend.fingerprint, fileCount: frontend.count },
        frontendFiles: [],
        toolchain: { node: 'fixture', pnpm: 'fixture', rustc: null, cargo: null, tauriCli: null, platform: 'test', arch: 'x64' },
      }),
    );

    const result = verifyInstaller({ rootDir: dir, runtimeDir, installerPath, companionPath });
    expect(result.failures).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('passes installed verification and detects a tampered installed bundle (§45)', () => {
    const { dir } = makeFixture('installed-runtime');
    const { runtimeDir } = writePackagedManifest(dir);
    const installedDir = path.join(dir, 'installed-runtime');
    fs.cpSync(runtimeDir, installedDir, { recursive: true });

    const pass = verifyInstalled({ rootDir: dir, runtimeDir, installedRuntimeDir: installedDir });
    expect(pass.failures).toEqual([]);
    expect(pass.ok).toBe(true);

    write(installedDir, 'api/bundle.cjs', "'use strict';\n// tampered install\n");
    const fail = verifyInstalled({ rootDir: dir, runtimeDir, installedRuntimeDir: installedDir });
    expect(fail.ok).toBe(false);
    expect(fail.failures.some((f) => f.code === 'INSTALLED_RUNTIME_MISMATCH')).toBe(true);
    expect(fail.failures.some((f) => f.code === 'BUNDLE_MISMATCH')).toBe(false);
    expect(exitCodeFor(fail.failures)).toBe(6);
  });
});

describe('APP-23D-BUILD-01 — determinism & exit codes', () => {
  it('produces identical fingerprints across two builds of identical source (§83)', () => {
    const { dir } = makeFixture('double-build');
    const first = fingerprintPackageSource(dir, DATABASE_RECIPE);
    const firstOutput = fingerprintOutputTree(dir, 'packages/database/dist');

    writePackageProvenance({
      rootDir: dir,
      packageDir: 'packages/database',
      packageName: '@atlas/database',
      packageVersion: '0.1.0',
    });

    const second = fingerprintPackageSource(dir, DATABASE_RECIPE);
    const secondOutput = fingerprintOutputTree(dir, 'packages/database/dist');

    expect(second.fingerprint).toBe(first.fingerprint);
    expect(secondOutput.fingerprint).toBe(firstOutput.fingerprint);
  });

  it('is insensitive to CRLF line endings (§96)', () => {
    const { dir } = makeFixture('line-endings');
    const before = fingerprintPackageSource(dir, DATABASE_RECIPE).fingerprint;
    const sourceFile = path.join(dir, 'packages/database/src/index.ts');
    const content = fs.readFileSync(sourceFile, 'utf8');
    fs.writeFileSync(sourceFile, content.replace(/\n/g, '\r\n'), 'utf8');
    const after = fingerprintPackageSource(dir, DATABASE_RECIPE).fingerprint;
    expect(after).toBe(before);
  });

  it('maps failure classes to stable exit codes', () => {
    expect(exitCodeFor([])).toBe(0);
    expect(exitCodeFor([{ code: 'STALE_GENERATED_ARTIFACT' } as never])).toBe(2);
    expect(exitCodeFor([{ code: 'COMMIT_MISMATCH' } as never])).toBe(3);
    expect(exitCodeFor([{ code: 'MISSING_ARTIFACT' } as never])).toBe(4);
    expect(exitCodeFor([{ code: 'BUNDLE_MISMATCH' } as never])).toBe(5);
    expect(exitCodeFor([{ code: 'INSTALLED_RUNTIME_MISMATCH' } as never])).toBe(6);
    expect(exitCodeFor([{ code: 'MIGRATION_METADATA_MISMATCH' } as never])).toBe(7);
  });
});
