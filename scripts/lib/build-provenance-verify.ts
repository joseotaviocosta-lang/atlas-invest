/**
 * APP-23D-BUILD-01 — provenance verification (fail-closed).
 *
 * Scopes:
 *   workspace  — generated packages + Prisma client are fresh vs their sources
 *   packaged   — the packaged runtime matches the workspace and its manifest
 *   installer  — the NSIS artifact matches the packaged runtime + frontend
 *   installed  — the installed runtime matches the packaged artifacts
 *
 * The verifier NEVER repairs anything: it reports and exits non-zero. The
 * canonical build command is responsible for rebuilding before verification.
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  apiBundleSourceRecipe,
  appSourceRecipes,
  BuildFailure,
  CRITICAL_GENERATED_PACKAGES,
  commitRelation,
  fingerprintOutputTree,
  fingerprintPackageSource,
  fingerprintRecipes,
  gitState,
  migrationCount,
  prismaState,
  PROVENANCE_SCHEMA_VERSION,
  ProvenanceCheck,
  ProvenanceResult,
  readPackageProvenance,
  sha256,
  sha256File,
  ToolchainInfo,
} from './build-provenance';

export interface ManifestPackageEntry {
  sourceFingerprint: string;
  sourceFileCount: number;
  outputFingerprint: string | null;
  outputFileCount: number | null;
}

export interface ManifestFrontendIdentity {
  buildId: string;
  gitCommit: string;
  gitDirty: boolean;
  frontendSourceFingerprint: string;
  frontendSourceFileCount: number;
  schemaExpectedMigrations: number;
  generatedAt: string;
}

export interface RuntimeManifestV2 {
  schemaVersion: number;
  atlasVersion: string;
  monitorVersion: string;
  apiBundleVersion: string;
  schemaExpectedMigrations: number;
  buildId: string;
  gitCommit: string;
  gitDirty: boolean;
  gitDirtyFiles: string[];
  builtAt: string;
  toolchain: ToolchainInfo;
  frontend?: ManifestFrontendIdentity;
  packages: Record<string, ManifestPackageEntry>;
  artifacts: {
    apiBundleSha256: string;
    apiBundleBytes: number;
    newsMonitorBundleSha256: string;
    monitorExeSha256: string;
    nodeExeSha256: string;
    prismaSchemaSha256: string;
    prismaClientSha256: string | null;
  };
  /** Kept for backward compatibility with the R3 consumer. */
  files: {
    monitorExeSha256: string;
    newsMonitorBundleSha256: string;
    nodeExeSha256: string;
  };
}

export interface InstallerProvenance {
  schemaVersion: number;
  buildId: string;
  gitCommit: string;
  gitDirty: boolean;
  builtAt: string;
  installer: { path: string; bytes: number; sha256: string };
  executable: { path: string; bytes: number; sha256: string };
  runtimeManifestSha256: string;
  apiBundleSha256: string;
  frontend: { distFingerprint: string; fileCount: number };
  frontendFiles: Array<{ path: string; sha256: string; bytes: number }>;
  toolchain: ToolchainInfo;
}

function check(
  result: ProvenanceResult,
  layer: string,
  expected: string,
  actual: string,
  pass: boolean,
  detail?: string,
): void {
  result.checks.push({
    layer,
    expected,
    actual,
    status: pass ? 'PASS' : 'FAIL',
    ...(detail ? { detail } : {}),
  });
  if (!pass) result.ok = false;
}

function fail(result: ProvenanceResult, failure: BuildFailure): void {
  result.failures.push(failure);
  result.ok = false;
}

function short(value: string | null | undefined): string {
  if (!value) return '—';
  return value.length > 16 ? `${value.slice(0, 16)}…` : value;
}

function tauriVersion(rootDir: string): string {
  const conf = readJson<{ version: string }>(
    path.join(rootDir, 'apps/atlas-app/src-tauri/tauri.conf.json'),
  );
  return conf?.version ?? 'unknown';
}

export function readJson<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Workspace scope
// ---------------------------------------------------------------------------

export interface WorkspaceVerifyOptions {
  rootDir: string;
  requireClean?: boolean;
  requireCommit?: boolean;
  /** Fixtures only: explicit Prisma generated-client directory (null = absent). */
  prismaClientDirOverride?: string | null;
}

export function verifyWorkspace(options: WorkspaceVerifyOptions): ProvenanceResult {
  const { rootDir } = options;
  const result: ProvenanceResult = { ok: true, scope: 'workspace', checks: [], failures: [] };
  const git = gitState(rootDir);

  if (options.requireClean) {
    check(result, 'git.clean', 'clean', git.dirty ? `dirty (${git.dirtyFiles.length} files)` : 'clean', !git.dirty);
    if (git.dirty) {
      fail(result, {
        code: 'DIRTY_WORKTREE',
        layer: 'git.clean',
        expected: 'clean',
        actual: git.dirtyFiles.join(', ').slice(0, 400),
        message:
          'Working tree has uncommitted changes that can alter the packaged artifact. Commit them (or set ATLAS_ALLOW_DIRTY=1 for a non-release build) before packaging.',
        fix: 'git status --porcelain',
      });
    }
  }

  for (const pkg of CRITICAL_GENERATED_PACKAGES) {
    const sidecar = readPackageProvenance(rootDir, pkg.dir);
    const label = `package:${pkg.dir}`;

    if (!sidecar) {
      check(result, label, 'provenance sidecar', 'missing', false);
      fail(result, {
        code: 'MISSING_ARTIFACT',
        layer: label,
        expected: `${pkg.output}/.atlas-build-provenance.json`,
        actual: 'missing',
        message: `Generated output for ${pkg.dir} has no provenance sidecar. Run the canonical build: pnpm build:packages`,
        fix: `pnpm build:packages`,
      });
      continue;
    }

    const source = fingerprintPackageSource(rootDir, pkg.recipe);
    check(
      result,
      `${label}.source`,
      short(sidecar.sourceFingerprint),
      short(source.fingerprint),
      sidecar.sourceFingerprint === source.fingerprint,
    );
    if (sidecar.sourceFingerprint !== source.fingerprint) {
      fail(result, {
        code: 'STALE_GENERATED_ARTIFACT',
        layer: `${label}.source`,
        expected: sidecar.sourceFingerprint,
        actual: source.fingerprint,
        message: `${pkg.dir}/dist is stale relative to ${pkg.dir}: source changed after the last package build.`,
        fix: 'pnpm build:packages',
      });
    }

    const output = fingerprintOutputTree(rootDir, pkg.output);
    check(
      result,
      `${label}.output`,
      short(sidecar.outputFingerprint),
      short(output.fingerprint),
      sidecar.outputFingerprint === output.fingerprint,
    );
    if (sidecar.outputFingerprint !== output.fingerprint) {
      fail(result, {
        code: 'STALE_GENERATED_ARTIFACT',
        layer: `${label}.output`,
        expected: sidecar.outputFingerprint,
        actual: output.fingerprint,
        message: `${pkg.output} does not match the fingerprint recorded when it was generated (partial or modified build).`,
        fix: 'pnpm build:packages',
      });
    }

    if (options.requireCommit) {
      check(
        result,
        `${label}.commit`,
        short(git.commit),
        short(sidecar.gitCommit),
        git.commit === sidecar.gitCommit,
      );
      if (git.commit !== sidecar.gitCommit) {
        fail(result, {
          code: 'COMMIT_MISMATCH',
          layer: `${label}.commit`,
          expected: git.commit,
          actual: sidecar.gitCommit,
          message: `${pkg.dir}/dist was built at a different commit than HEAD.`,
          fix: 'pnpm build:packages',
        });
      }
    }
  }

  const prisma = prismaState(rootDir, { clientDirOverride: options.prismaClientDirOverride });
  check(
    result,
    'prisma.schema',
    short(prisma.schemaSha256),
    short(prisma.generatedSchemaSha256),
    prisma.generatedSchemaSha256 === prisma.schemaSha256,
  );
  if (!prisma.generatedSchemaSha256) {
    fail(result, {
      code: 'MISSING_ARTIFACT',
      layer: 'prisma.schema',
      expected: prisma.schemaSha256,
      actual: 'generated client not found',
      message: 'Prisma client is not generated. Run: pnpm --filter @atlas/database generate',
      fix: 'pnpm --filter @atlas/database generate',
    });
  } else if (prisma.generatedSchemaSha256 !== prisma.schemaSha256) {
    fail(result, {
      code: 'STALE_GENERATED_ARTIFACT',
      layer: 'prisma.schema',
      expected: prisma.schemaSha256,
      actual: prisma.generatedSchemaSha256,
      message:
        'Prisma client was generated from a different schema than packages/database/prisma/schema.prisma.',
      fix: 'pnpm --filter @atlas/database generate && pnpm build:packages',
    });
  }

  return result;
}

// ---------------------------------------------------------------------------
// Packaged scope
// ---------------------------------------------------------------------------

export interface PackagedVerifyOptions {
  rootDir: string;
  runtimeDir: string;
  requireClean?: boolean;
  /** Strict commit equality (used by the build itself). */
  requireExactCommit?: boolean;
}

export function readRuntimeManifest(runtimeDir: string): RuntimeManifestV2 | null {
  return readJson<RuntimeManifestV2>(path.join(runtimeDir, 'runtime-manifest.json'));
}

export function verifyPackaged(options: PackagedVerifyOptions): ProvenanceResult {
  const { rootDir, runtimeDir } = options;
  const result: ProvenanceResult = { ok: true, scope: 'packaged', checks: [], failures: [] };
  const manifest = readRuntimeManifest(runtimeDir);
  const git = gitState(rootDir);

  if (!manifest) {
    check(result, 'runtime.manifest', 'present', 'missing', false);
    fail(result, {
      code: 'MISSING_ARTIFACT',
      layer: 'runtime.manifest',
      expected: path.join(runtimeDir, 'runtime-manifest.json'),
      actual: 'missing',
      message: 'Runtime manifest is missing. Run the canonical build: pnpm build:pilot',
      fix: 'pnpm build:pilot',
    });
    return result;
  }

  const relation = commitRelation(rootDir, manifest.gitCommit, {
    requireExact: options.requireExactCommit,
  });
  check(
    result,
    'manifest.commit',
    options.requireExactCommit ? short(git.commit) : 'HEAD or ancestor',
    `${short(manifest.gitCommit)} (${relation})`,
    relation !== 'divergent',
    relation === 'ancestor'
      ? 'built at an ancestor commit; build inputs are verified by content fingerprint'
      : undefined,
  );
  if (relation === 'divergent') {
    fail(result, {
      code: 'COMMIT_MISMATCH',
      layer: 'manifest.commit',
      expected: git.commit,
      actual: manifest.gitCommit,
      message:
        'Packaged runtime was produced from a commit that is not in the current history.',
      fix: 'pnpm build:pilot',
    });
  }

  const expectedMigrations = migrationCount(rootDir);
  check(
    result,
    'manifest.migrations',
    String(expectedMigrations),
    String(manifest.schemaExpectedMigrations),
    manifest.schemaExpectedMigrations === expectedMigrations,
  );
  if (manifest.schemaExpectedMigrations !== expectedMigrations) {
    fail(result, {
      code: 'MIGRATION_METADATA_MISMATCH',
      layer: 'manifest.migrations',
      expected: String(expectedMigrations),
      actual: String(manifest.schemaExpectedMigrations),
      message: 'Runtime manifest migration count does not match the repository migration set.',
      fix: 'pnpm build:pilot',
    });
  }

  const bundlePath = path.join(runtimeDir, 'api', 'bundle.cjs');
  const bundleSha = fs.existsSync(bundlePath) ? sha256File(bundlePath) : '';
  check(
    result,
    'runtime.apiBundle',
    short(manifest.artifacts?.apiBundleSha256),
    short(bundleSha),
    Boolean(bundleSha) && bundleSha === manifest.artifacts?.apiBundleSha256,
  );
  if (bundleSha !== manifest.artifacts?.apiBundleSha256) {
    fail(result, {
      code: 'BUNDLE_MISMATCH',
      layer: 'runtime.apiBundle',
      expected: manifest.artifacts?.apiBundleSha256 ?? '—',
      actual: bundleSha || 'missing',
      message: 'Packaged API bundle does not match the hash recorded in the runtime manifest.',
      fix: 'pnpm build:pilot',
    });
  }

  const packagedBundlePath = path.join(rootDir, 'apps/api/dist/bundle.cjs');
  const packagedBundleSha = fs.existsSync(packagedBundlePath) ? sha256File(packagedBundlePath) : '';
  check(
    result,
    'api.distBundle',
    short(manifest.artifacts?.apiBundleSha256),
    short(packagedBundleSha),
    Boolean(packagedBundleSha) && packagedBundleSha === manifest.artifacts?.apiBundleSha256,
  );
  if (packagedBundleSha !== manifest.artifacts?.apiBundleSha256) {
    fail(result, {
      code: 'BUNDLE_MISMATCH',
      layer: 'api.distBundle',
      expected: manifest.artifacts?.apiBundleSha256 ?? '—',
      actual: packagedBundleSha || 'missing',
      message: 'apps/api/dist/bundle.cjs changed after the runtime was packaged.',
      fix: 'pnpm build:pilot',
    });
  }

  // Workspace freshness at packaging time (content-based).
  for (const pkg of CRITICAL_GENERATED_PACKAGES) {
    const entry = manifest.packages?.[pkg.dir];
    const sidecar = readPackageProvenance(rootDir, pkg.dir);
    const label = `manifest.package:${pkg.dir}`;
    if (!entry || !sidecar) {
      check(result, label, 'recorded', 'missing', false);
      fail(result, {
        code: 'MISSING_ARTIFACT',
        layer: label,
        expected: 'manifest entry + sidecar',
        actual: 'missing',
        message: `Runtime manifest has no provenance entry for ${pkg.dir}.`,
        fix: 'pnpm build:pilot',
      });
      continue;
    }
    check(
      result,
      `${label}.source`,
      short(entry.sourceFingerprint),
      short(sidecar.sourceFingerprint),
      entry.sourceFingerprint === sidecar.sourceFingerprint,
    );
    if (entry.sourceFingerprint !== sidecar.sourceFingerprint) {
      fail(result, {
        code: 'STALE_GENERATED_ARTIFACT',
        layer: `${label}.source`,
        expected: entry.sourceFingerprint,
        actual: sidecar.sourceFingerprint,
        message: `${pkg.dir} was rebuilt after packaging: the bundle may embed superseded output.`,
        fix: 'pnpm build:pilot',
      });
    }
    const output = fingerprintOutputTree(rootDir, pkg.output);
    check(
      result,
      `${label}.output`,
      short(entry.outputFingerprint ?? ''),
      short(output.fingerprint),
      entry.outputFingerprint === output.fingerprint,
    );
    if (entry.outputFingerprint !== output.fingerprint) {
      fail(result, {
        code: 'STALE_GENERATED_ARTIFACT',
        layer: `${label}.output`,
        expected: entry.outputFingerprint ?? '—',
        actual: output.fingerprint,
        message: `${pkg.output} no longer matches what the packaged bundle was built against.`,
        fix: 'pnpm build:pilot',
      });
    }
  }

  const prisma = prismaState(rootDir);
  check(
    result,
    'manifest.prismaSchema',
    short(manifest.artifacts?.prismaSchemaSha256),
    short(prisma.schemaSha256),
    manifest.artifacts?.prismaSchemaSha256 === prisma.schemaSha256,
  );
  if (manifest.artifacts?.prismaSchemaSha256 !== prisma.schemaSha256) {
    fail(result, {
      code: 'STALE_GENERATED_ARTIFACT',
      layer: 'manifest.prismaSchema',
      expected: manifest.artifacts?.prismaSchemaSha256 ?? '—',
      actual: prisma.schemaSha256,
      message: 'Prisma schema changed after the runtime was packaged.',
      fix: 'pnpm build:pilot',
    });
  }

  const expectedBuildIdForManifest = `${tauriVersion(rootDir)}+${manifest.gitCommit.slice(0, 12)}`;
  check(
    result,
    'manifest.buildId',
    expectedBuildIdForManifest,
    manifest.buildId,
    manifest.buildId === expectedBuildIdForManifest,
  );
  if (manifest.buildId !== expectedBuildIdForManifest) {
    fail(result, {
      code: 'COMMIT_MISMATCH',
      layer: 'manifest.buildId',
      expected: expectedBuildIdForManifest,
      actual: manifest.buildId,
      message: 'Runtime buildId does not derive from the commit recorded in the manifest.',
      fix: 'pnpm build:pilot',
    });
  }

  // HV04-R1 — the frontend must prove its own identity, not inherit the API's.
  const frontendIdentityPath = path.join(runtimeDir, 'frontend-identity.json');
  const frontendIdentity = readJson<ManifestFrontendIdentity>(frontendIdentityPath);
  if (!frontendIdentity) {
    check(result, 'runtime.frontendIdentity', 'present', 'missing', false);
    fail(result, {
      code: 'MISSING_ARTIFACT',
      layer: 'runtime.frontendIdentity',
      expected: frontendIdentityPath,
      actual: 'missing',
      message: 'Packaged runtime has no frontend-identity.json. Run the canonical build: pnpm build:pilot',
      fix: 'pnpm build:pilot',
    });
  } else {
    check(
      result,
      'runtime.frontendIdentity.buildId',
      manifest.buildId,
      frontendIdentity.buildId,
      frontendIdentity.buildId === manifest.buildId,
    );
    if (frontendIdentity.buildId !== manifest.buildId) {
      fail(result, {
        code: 'FRONTEND_BUILD_MISMATCH',
        layer: 'runtime.frontendIdentity.buildId',
        expected: manifest.buildId,
        actual: frontendIdentity.buildId,
        message: 'Frontend identity was built from a different build than the runtime manifest.',
        fix: 'pnpm build:pilot',
      });
    }

    check(
      result,
      'runtime.frontendIdentity.commit',
      short(manifest.gitCommit),
      short(frontendIdentity.gitCommit),
      frontendIdentity.gitCommit === manifest.gitCommit,
    );
    if (frontendIdentity.gitCommit !== manifest.gitCommit) {
      fail(result, {
        code: 'FRONTEND_BUILD_MISMATCH',
        layer: 'runtime.frontendIdentity.commit',
        expected: manifest.gitCommit,
        actual: frontendIdentity.gitCommit,
        message: 'Frontend identity commit differs from the runtime manifest commit.',
        fix: 'pnpm build:pilot',
      });
    }

    const appSource = fingerprintRecipes(rootDir, appSourceRecipes(rootDir));
    check(
      result,
      'runtime.frontendIdentity.source',
      short(frontendIdentity.frontendSourceFingerprint),
      short(appSource.fingerprint),
      frontendIdentity.frontendSourceFingerprint === appSource.fingerprint,
    );
    if (frontendIdentity.frontendSourceFingerprint !== appSource.fingerprint) {
      fail(result, {
        code: 'FRONTEND_BUILD_MISMATCH',
        layer: 'runtime.frontendIdentity.source',
        expected: frontendIdentity.frontendSourceFingerprint,
        actual: appSource.fingerprint,
        message: 'Frontend source changed after the identity was packaged.',
        fix: 'pnpm build:pilot',
      });
    }

    const manifestAppSource = manifest.packages?.['@atlas/app']?.sourceFingerprint;
    check(
      result,
      'manifest.frontend.source',
      short(manifestAppSource ?? ''),
      short(frontendIdentity.frontendSourceFingerprint),
      Boolean(manifestAppSource) && manifestAppSource === frontendIdentity.frontendSourceFingerprint,
    );
    if (!manifestAppSource || manifestAppSource !== frontendIdentity.frontendSourceFingerprint) {
      fail(result, {
        code: 'FRONTEND_BUILD_MISMATCH',
        layer: 'manifest.frontend.source',
        expected: manifestAppSource ?? 'missing',
        actual: frontendIdentity.frontendSourceFingerprint,
        message: 'Frontend identity fingerprint does not match the manifest package entry.',
        fix: 'pnpm build:pilot',
      });
    }
  }

  if (options.requireClean) {
    check(result, 'git.clean', 'clean', git.dirty ? 'dirty' : 'clean', !git.dirty);
    if (git.dirty) {
      fail(result, {
        code: 'DIRTY_WORKTREE',
        layer: 'git.clean',
        expected: 'clean',
        actual: git.dirtyFiles.join(', ').slice(0, 400),
        message: 'Release packaging requires a clean working tree.',
        fix: 'git status --porcelain',
      });
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Installer scope
// ---------------------------------------------------------------------------

export function readInstallerProvenance(filePath: string): InstallerProvenance | null {
  return readJson<InstallerProvenance>(filePath);
}

export interface InstallerVerifyOptions {
  rootDir: string;
  runtimeDir: string;
  installerPath: string;
  companionPath: string;
  requireExactCommit?: boolean;
}

export function verifyInstaller(options: InstallerVerifyOptions): ProvenanceResult {
  const { rootDir, runtimeDir, installerPath, companionPath } = options;
  const result: ProvenanceResult = { ok: true, scope: 'installer', checks: [], failures: [] };
  const companion = readInstallerProvenance(companionPath);

  if (!companion) {
    check(result, 'installer.companion', 'present', 'missing', false);
    fail(result, {
      code: 'MISSING_ARTIFACT',
      layer: 'installer.companion',
      expected: companionPath,
      actual: 'missing',
      message: 'Installer provenance companion is missing. Run the canonical build: pnpm build:pilot',
      fix: 'pnpm build:pilot',
    });
    return result;
  }
  if (!fs.existsSync(installerPath)) {
    check(result, 'installer.file', 'present', 'missing', false);
    fail(result, {
      code: 'MISSING_ARTIFACT',
      layer: 'installer.file',
      expected: installerPath,
      actual: 'missing',
      message: 'Installer artifact is missing.',
      fix: 'pnpm build:pilot',
    });
    return result;
  }

  const installerSha = sha256File(installerPath);
  const installerBytes = fs.statSync(installerPath).size;
  check(
    result,
    'installer.sha256',
    short(companion.installer.sha256),
    short(installerSha),
    installerSha === companion.installer.sha256,
  );
  if (installerSha !== companion.installer.sha256 || installerBytes !== companion.installer.bytes) {
    fail(result, {
      code: 'BUNDLE_MISMATCH',
      layer: 'installer.sha256',
      expected: `${companion.installer.sha256} (${companion.installer.bytes} B)`,
      actual: `${installerSha} (${installerBytes} B)`,
      message: 'Installer artifact does not match the provenance companion.',
      fix: 'pnpm build:pilot',
    });
  }

  const runtimeManifestPath = path.join(runtimeDir, 'runtime-manifest.json');
  const runtimeManifestSha = fs.existsSync(runtimeManifestPath) ? sha256File(runtimeManifestPath) : '';
  check(
    result,
    'installer.runtimeManifest',
    short(companion.runtimeManifestSha256),
    short(runtimeManifestSha),
    runtimeManifestSha === companion.runtimeManifestSha256,
  );
  if (runtimeManifestSha !== companion.runtimeManifestSha256) {
    fail(result, {
      code: 'BUNDLE_MISMATCH',
      layer: 'installer.runtimeManifest',
      expected: companion.runtimeManifestSha256,
      actual: runtimeManifestSha || 'missing',
      message: 'Runtime manifest changed after the installer was produced.',
      fix: 'pnpm build:pilot',
    });
  }

  const distFingerprint = fingerprintOutputTree(rootDir, 'apps/atlas-app/dist');
  check(
    result,
    'installer.frontend',
    short(companion.frontend.distFingerprint),
    short(distFingerprint.fingerprint),
    distFingerprint.fingerprint === companion.frontend.distFingerprint,
  );
  if (distFingerprint.fingerprint !== companion.frontend.distFingerprint) {
    fail(result, {
      code: 'STALE_GENERATED_ARTIFACT',
      layer: 'installer.frontend',
      expected: companion.frontend.distFingerprint,
      actual: distFingerprint.fingerprint,
      message: 'Frontend dist no longer matches the frontend embedded in the installer.',
      fix: 'pnpm build:pilot',
    });
  }

  const installerBuildId = `${tauriVersion(rootDir)}+${companion.gitCommit.slice(0, 12)}`;
  check(
    result,
    'installer.buildId',
    installerBuildId,
    companion.buildId,
    companion.buildId === installerBuildId,
  );
  if (companion.buildId !== installerBuildId) {
    fail(result, {
      code: 'COMMIT_MISMATCH',
      layer: 'installer.buildId',
      expected: installerBuildId,
      actual: companion.buildId,
      message: 'Installer buildId does not derive from the commit recorded in the companion.',
      fix: 'pnpm build:pilot',
    });
  }

  const installerRelation = commitRelation(rootDir, companion.gitCommit, {
    requireExact: options.requireExactCommit,
  });
  check(
    result,
    'installer.commit',
    options.requireExactCommit ? short(gitState(rootDir).commit) : 'HEAD or ancestor',
    `${short(companion.gitCommit)} (${installerRelation})`,
    installerRelation !== 'divergent',
  );
  if (installerRelation === 'divergent') {
    fail(result, {
      code: 'COMMIT_MISMATCH',
      layer: 'installer.commit',
      expected: gitState(rootDir).commit,
      actual: companion.gitCommit,
      message: 'Installer was produced from a commit that is not in the current history.',
      fix: 'pnpm build:pilot',
    });
  }

  return result;
}

// ---------------------------------------------------------------------------
// Installed scope
// ---------------------------------------------------------------------------

export interface InstalledVerifyOptions {
  rootDir: string;
  runtimeDir: string;
  installedRuntimeDir: string;
  companionPath?: string;
  installedExecutablePath?: string;
  requireExactCommit?: boolean;
}

export function verifyInstalled(options: InstalledVerifyOptions): ProvenanceResult {
  const { rootDir, runtimeDir, installedRuntimeDir } = options;
  const result: ProvenanceResult = { ok: true, scope: 'installed', checks: [], failures: [] };
  const packaged = readRuntimeManifest(runtimeDir);
  const installed = readRuntimeManifest(installedRuntimeDir);

  if (!packaged) {
    check(result, 'installed.sourceManifest', 'present', 'missing', false);
    fail(result, {
      code: 'MISSING_ARTIFACT',
      layer: 'installed.sourceManifest',
      expected: path.join(runtimeDir, 'runtime-manifest.json'),
      actual: 'missing',
      message: 'Packaged runtime manifest is missing.',
      fix: 'pnpm build:pilot',
    });
    return result;
  }
  if (!installed) {
    check(result, 'installed.manifest', 'present', 'missing', false);
    fail(result, {
      code: 'INSTALLED_RUNTIME_MISMATCH',
      layer: 'installed.manifest',
      expected: 'runtime-manifest.json',
      actual: 'missing',
      message: 'Installed runtime has no manifest. Reinstall the pilot.',
      fix: 'Atlas_0.4.0_x64-setup.exe /S',
    });
    return result;
  }

  const packagedManifestSha = sha256File(path.join(runtimeDir, 'runtime-manifest.json'));
  const installedManifestSha = sha256File(path.join(installedRuntimeDir, 'runtime-manifest.json'));
  check(
    result,
    'installed.manifestSha',
    short(packagedManifestSha),
    short(installedManifestSha),
    packagedManifestSha === installedManifestSha,
  );
  if (packagedManifestSha !== installedManifestSha) {
    fail(result, {
      code: 'INSTALLED_RUNTIME_MISMATCH',
      layer: 'installed.manifestSha',
      expected: packagedManifestSha,
      actual: installedManifestSha,
      message: 'Installed runtime manifest differs from the packaged one.',
      fix: 'Reinstall the pilot from the freshly built installer.',
    });
  }

  const installedBundle = path.join(installedRuntimeDir, 'api', 'bundle.cjs');
  const installedBundleSha = fs.existsSync(installedBundle) ? sha256File(installedBundle) : '';
  check(
    result,
    'installed.apiBundle',
    short(packaged.artifacts.apiBundleSha256),
    short(installedBundleSha),
    installedBundleSha === packaged.artifacts.apiBundleSha256,
  );
  if (installedBundleSha !== packaged.artifacts.apiBundleSha256) {
    fail(result, {
      code: 'INSTALLED_RUNTIME_MISMATCH',
      layer: 'installed.apiBundle',
      expected: packaged.artifacts.apiBundleSha256,
      actual: installedBundleSha || 'missing',
      message: 'Installed API bundle does not match the packaged artifact.',
      fix: 'Reinstall the pilot from the freshly built installer.',
    });
  }

  const installedBuildId = `${tauriVersion(rootDir)}+${installed.gitCommit.slice(0, 12)}`;
  check(
    result,
    'installed.buildId',
    installedBuildId,
    installed.buildId,
    installed.buildId === installedBuildId,
  );
  if (installed.buildId !== installedBuildId) {
    fail(result, {
      code: 'INSTALLED_RUNTIME_MISMATCH',
      layer: 'installed.buildId',
      expected: installedBuildId,
      actual: installed.buildId,
      message: 'Installed runtime buildId does not match HEAD.',
      fix: 'Reinstall the pilot from the freshly built installer.',
    });
  }

  const installedRelation = commitRelation(rootDir, installed.gitCommit, {
    requireExact: options.requireExactCommit,
  });
  check(
    result,
    'installed.commit',
    options.requireExactCommit ? short(gitState(rootDir).commit) : 'HEAD or ancestor',
    `${short(installed.gitCommit)} (${installedRelation})`,
    installedRelation !== 'divergent',
  );
  if (installedRelation === 'divergent') {
    fail(result, {
      code: 'INSTALLED_RUNTIME_MISMATCH',
      layer: 'installed.commit',
      expected: gitState(rootDir).commit,
      actual: installed.gitCommit,
      message: 'Installed runtime was produced from a commit that is not in the current history.',
      fix: 'Reinstall the pilot from the freshly built installer.',
    });
  }

  const expectedMigrations = migrationCount(rootDir);
  check(
    result,
    'installed.migrations',
    String(expectedMigrations),
    String(installed.schemaExpectedMigrations),
    installed.schemaExpectedMigrations === expectedMigrations,
  );
  if (installed.schemaExpectedMigrations !== expectedMigrations) {
    fail(result, {
      code: 'MIGRATION_METADATA_MISMATCH',
      layer: 'installed.migrations',
      expected: String(expectedMigrations),
      actual: String(installed.schemaExpectedMigrations),
      message: 'Installed runtime expects a different migration count than the repository.',
      fix: 'pnpm build:pilot && reinstall',
    });
  }

  const installedFrontend = readJson<ManifestFrontendIdentity>(
    path.join(installedRuntimeDir, 'frontend-identity.json'),
  );
  if (!installedFrontend) {
    check(result, 'installed.frontendIdentity', 'present', 'missing', false);
    fail(result, {
      code: 'INSTALLED_RUNTIME_MISMATCH',
      layer: 'installed.frontendIdentity',
      expected: 'frontend-identity.json',
      actual: 'missing',
      message: 'Installed runtime has no frontend identity file.',
      fix: 'Reinstall the pilot from the freshly built installer.',
    });
  } else {
    check(
      result,
      'installed.frontendIdentity',
      short(packaged.frontend?.frontendSourceFingerprint ?? ''),
      short(installedFrontend.frontendSourceFingerprint),
      Boolean(packaged.frontend) &&
        installedFrontend.frontendSourceFingerprint === packaged.frontend?.frontendSourceFingerprint,
    );
    if (!packaged.frontend || installedFrontend.frontendSourceFingerprint !== packaged.frontend.frontendSourceFingerprint) {
      fail(result, {
        code: 'FRONTEND_BUILD_MISMATCH',
        layer: 'installed.frontendIdentity',
        expected: packaged.frontend?.frontendSourceFingerprint ?? 'missing',
        actual: installedFrontend.frontendSourceFingerprint,
        message: 'Installed frontend identity differs from the packaged manifest.',
        fix: 'Reinstall the pilot from the freshly built installer.',
      });
    }
  }

  if (options.companionPath) {
    const companion = readInstallerProvenance(options.companionPath);
    if (companion) {
      check(
        result,
        'installed.companionBuildId',
        companion.buildId,
        installed.buildId,
        companion.buildId === installed.buildId,
      );
      if (companion.buildId !== installed.buildId) {
        fail(result, {
          code: 'INSTALLED_RUNTIME_MISMATCH',
          layer: 'installed.companionBuildId',
          expected: companion.buildId,
          actual: installed.buildId,
          message: 'Installed runtime buildId differs from the installer provenance companion.',
          fix: 'Reinstall the pilot from the freshly built installer.',
        });
      }
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

export function formatTable(result: ProvenanceResult): string {
  const rows = result.checks.map(
    (c) => `| ${c.layer} | ${c.expected} | ${c.actual} | ${c.status} |`,
  );
  return [
    `Scope: ${result.scope}`,
    '',
    '| Layer | Expected | Actual | Status |',
    '|---|---|---|---|',
    ...rows,
  ].join('\n');
}

export function formatFailures(result: ProvenanceResult): string {
  if (result.failures.length === 0) return '';
  return result.failures
    .map((f) => `✖ [${f.code}] ${f.layer}\n    ${f.message}${f.fix ? `\n    Fix: ${f.fix}` : ''}`)
    .join('\n');
}

export { PROVENANCE_SCHEMA_VERSION };
