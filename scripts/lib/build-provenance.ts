/* eslint-disable no-console */
/**
 * APP-23D-BUILD-01 — build provenance & generated-artifact freshness.
 *
 * Why this module exists
 * ---------------------
 * The R3 pilot artifact was packaged from a stale `packages/database/dist`:
 * `@atlas/database` is the only workspace whose `main` points at generated
 * JavaScript (`./dist/index.js`), and `scripts/package-desktop-runtime.ts`
 * invoked esbuild directly without building that package first. The committed
 * source already contained `evidenceRecordId`, the packaged bundle still
 * contained the old `a.id` tie-break.
 *
 * This module makes that class of defect impossible to ship:
 *
 *   source fingerprint -> package output fingerprint
 *                      -> API bundle fingerprint
 *                      -> runtime manifest fingerprint
 *                      -> installer fingerprint
 *                      -> installed runtime fingerprint
 *
 * Freshness is decided by CONTENT, never by mtime (§10, §93). All hashing is
 * SHA-256 (§94) over deterministic, path-sorted inputs with line endings
 * normalised so a CRLF checkout cannot produce a false mismatch (§95, §96).
 */
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';

export const PROVENANCE_SCHEMA_VERSION = 1;
export const PROVENANCE_SIDECAR = '.atlas-build-provenance.json';

/** Text extensions whose line endings are normalised before hashing. */
const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.prisma',
  '.sql',
  '.md',
  '.yml',
  '.yaml',
  '.css',
  '.html',
]);

const ALWAYS_EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  '.turbo',
  '.next',
  '.expo',
  'coverage',
  'test-results',
  '.git',
]);

const ALWAYS_EXCLUDED_FILES = new Set([
  '.env',
  '.env.local',
  'tsconfig.tsbuildinfo',
]);

export interface ToolchainInfo {
  node: string;
  pnpm: string;
  rustc: string | null;
  cargo: string | null;
  tauriCli: string | null;
  platform: string;
  arch: string;
}

export interface PackageProvenance {
  schemaVersion: number;
  packageName: string;
  packageVersion: string;
  sourceFingerprint: string;
  sourceFileCount: number;
  outputFingerprint: string;
  outputFileCount: number;
  generatedAt: string;
  buildId: string | null;
  gitCommit: string;
  gitDirty: boolean;
  toolchain: ToolchainInfo;
}

export interface BuildFailure {
  code:
    | 'STALE_GENERATED_ARTIFACT'
    | 'COMMIT_MISMATCH'
    | 'MISSING_ARTIFACT'
    | 'BUNDLE_MISMATCH'
    | 'INSTALLED_RUNTIME_MISMATCH'
    | 'MIGRATION_METADATA_MISMATCH'
    | 'FRONTEND_BUILD_MISMATCH'
    | 'DIRTY_WORKTREE';
  layer: string;
  expected: string;
  actual: string;
  message: string;
  fix?: string;
}

export interface ProvenanceCheck {
  layer: string;
  expected: string;
  actual: string;
  status: 'PASS' | 'FAIL' | 'SKIP';
  detail?: string;
}

export interface ProvenanceResult {
  ok: boolean;
  scope: string;
  checks: ProvenanceCheck[];
  failures: BuildFailure[];
}

const EXIT_CODES: Record<BuildFailure['code'], number> = {
  STALE_GENERATED_ARTIFACT: 2,
  DIRTY_WORKTREE: 3,
  COMMIT_MISMATCH: 3,
  MISSING_ARTIFACT: 4,
  BUNDLE_MISMATCH: 5,
  FRONTEND_BUILD_MISMATCH: 5,
  INSTALLED_RUNTIME_MISMATCH: 6,
  MIGRATION_METADATA_MISMATCH: 7,
};

export function exitCodeFor(failures: BuildFailure[]): number {
  if (failures.length === 0) return 0;
  // Most specific / most severe first, deterministic.
  const order: Array<BuildFailure['code']> = [
    'DIRTY_WORKTREE',
    'COMMIT_MISMATCH',
    'MISSING_ARTIFACT',
    'STALE_GENERATED_ARTIFACT',
    'BUNDLE_MISMATCH',
    'FRONTEND_BUILD_MISMATCH',
    'INSTALLED_RUNTIME_MISMATCH',
    'MIGRATION_METADATA_MISMATCH',
  ];
  for (const code of order) {
    if (failures.some((f) => f.code === code)) return EXIT_CODES[code];
  }
  return 1;
}

// ---------------------------------------------------------------------------
// Hashing primitives
// ---------------------------------------------------------------------------

export function sha256(input: Buffer | string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function sha256File(filePath: string): string {
  return sha256(fs.readFileSync(filePath));
}

/** Normalise CRLF -> LF for text files so a Windows checkout is stable. */
export function normalisedBytes(filePath: string): Buffer {
  const raw = fs.readFileSync(filePath);
  if (!TEXT_EXTENSIONS.has(path.extname(filePath).toLowerCase())) return raw;
  return Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
}

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

/**
 * Deterministic file list: relative POSIX paths, lexicographically sorted.
 * Symlinks are hashed through their resolved content (§97).
 */
export function listFiles(rootDir: string, options: { excludeDirs?: string[] } = {}): string[] {
  const excluded = new Set([...ALWAYS_EXCLUDED_DIRS, ...(options.excludeDirs ?? [])]);
  const out: string[] = [];
  const stack: string[] = [rootDir];
  while (stack.length > 0) {
    const dir = stack.pop() as string;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (excluded.has(entry.name)) continue;
        stack.push(full);
        continue;
      }
      if (ALWAYS_EXCLUDED_FILES.has(entry.name)) continue;
      if (entry.name.endsWith('.log')) continue;
      if (entry.name === PROVENANCE_SIDECAR) continue;
      out.push(toPosix(path.relative(rootDir, full)));
    }
  }
  return out.sort();
}

/** Content fingerprint of an explicit, already-relative file set. */
export function fingerprintFiles(rootDir: string, files: string[]): { fingerprint: string; count: number } {
  const hash = crypto.createHash('sha256');
  const sorted = [...files].sort();
  for (const rel of sorted) {
    const full = path.join(rootDir, rel);
    hash.update(toPosix(rel));
    hash.update('\0');
    hash.update(sha256(normalisedBytes(full)));
    hash.update('\n');
  }
  return { fingerprint: hash.digest('hex'), count: sorted.length };
}

export interface SourceRecipe {
  /** Workspace directory, relative to the repo root. */
  dir: string;
  /** Directories whose contents are build inputs. */
  includeDirs?: string[];
  /** Individual files that are build inputs. */
  includeFiles?: string[];
}

/**
 * Source fingerprint for a workspace package. `dist`, `node_modules`, build
 * caches, logs and the provenance sidecar itself are never inputs.
 */
export function fingerprintPackageSource(
  rootDir: string,
  recipe: SourceRecipe,
): { fingerprint: string; count: number } {
  const abs = path.join(rootDir, recipe.dir);
  const files: string[] = [];
  for (const dir of recipe.includeDirs ?? []) {
    const full = path.join(abs, dir);
    if (!fs.existsSync(full)) continue;
    for (const rel of listFiles(full, { excludeDirs: [dir] })) {
      files.push(toPosix(path.join(recipe.dir, dir, rel)));
    }
  }
  for (const file of recipe.includeFiles ?? []) {
    const full = path.join(abs, file);
    if (fs.existsSync(full)) files.push(toPosix(path.join(recipe.dir, file)));
  }
  return fingerprintFiles(rootDir, [...new Set(files)]);
}

/** Output fingerprint for a generated directory (dist). */
export function fingerprintOutputTree(
  rootDir: string,
  dir: string,
): { fingerprint: string; count: number } {
  const abs = path.join(rootDir, dir);
  if (!fs.existsSync(abs)) return { fingerprint: '', count: 0 };
  const files = listFiles(abs).map((rel) => toPosix(path.join(dir, rel)));
  return fingerprintFiles(rootDir, files);
}

/** Compose several source recipes into one deterministic fingerprint. */
export function fingerprintRecipes(
  rootDir: string,
  recipes: SourceRecipe[],
): { fingerprint: string; count: number } {
  const files = new Set<string>();
  for (const recipe of recipes) {
    const abs = path.join(rootDir, recipe.dir);
    for (const dir of recipe.includeDirs ?? []) {
      const full = path.join(abs, dir);
      if (!fs.existsSync(full)) continue;
      for (const rel of listFiles(full, { excludeDirs: [dir] })) {
        files.add(toPosix(path.join(recipe.dir, dir, rel)));
      }
    }
    for (const file of recipe.includeFiles ?? []) {
      const full = path.join(abs, file);
      if (fs.existsSync(full)) files.add(toPosix(path.join(recipe.dir, file)));
    }
  }
  return fingerprintFiles(rootDir, [...files]);
}

export function appSourceRecipes(rootDir: string): SourceRecipe[] {
  const uiDirs = fs.existsSync(path.join(rootDir, 'packages/ui/src'))
    ? [{ dir: 'packages/ui', includeDirs: ['src'] }]
    : [];
  return [
    {
      dir: 'apps/atlas-app',
      includeDirs: ['src'],
      includeFiles: ['index.html', 'package.json', 'tsconfig.json', 'tsconfig.node.json'],
    },
    ...uiDirs,
  ];
}


// ---------------------------------------------------------------------------
// Git / migrations / toolchain
// ---------------------------------------------------------------------------

export interface GitState {
  commit: string;
  dirty: boolean;
  dirtyFiles: string[];
}

/**
 * Files whose changes can alter the packaged artifact.
 *
 * Tracked modifications under apps/packages/scripts (and root build config)
 * always count. Untracked files only count when they land inside a compiled
 * input tree: a stray audit script in `scripts/` cannot change the bundle,
 * but a new file inside a package or app source directory can.
 */
export function relevantDirtyFiles(rootDir: string): string[] {
  const output = execFileSync('git', ['status', '--porcelain'], { cwd: rootDir, encoding: 'utf8' });
  const lines = output.split('\n').filter((line) => line.trim().length > 0);
  const untrackedInputPrefixes = [
    'packages/',
    'apps/api/src/',
    'apps/atlas-app/src/',
    'apps/atlas-app/src-tauri/',
  ];
  const relevant = lines.filter((line) => {
    const status = line.slice(0, 2);
    const file = line.slice(3).trim().replace(/^"|"$/g, '');
    if (status === '??') {
      return untrackedInputPrefixes.some((prefix) => file.startsWith(prefix));
    }
    return (
      file.startsWith('apps/') ||
      file.startsWith('packages/') ||
      file.startsWith('scripts/') ||
      /^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|turbo\.json)$/.test(file)
    );
  });
  return relevant.map((line) => line.slice(3).trim()).sort();
}

export function gitState(rootDir: string): GitState {
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: rootDir, encoding: 'utf8' }).trim();
  const dirtyFiles = relevantDirtyFiles(rootDir);
  return { commit, dirty: dirtyFiles.length > 0, dirtyFiles };
}

/**
 * True when `ancestor` is contained in `descendant`'s history.
 *
 * A financial artifact is built at commit X and then documented at commit X+1.
 * Requiring equality with HEAD would invalidate a perfectly traceable artifact
 * on every documentation commit. Ancestry plus the content fingerprints of the
 * build inputs is the correct invariant; `requireCommit` keeps the strict
 * equality check for the build itself.
 */
export function isAncestorCommit(rootDir: string, ancestor: string, descendant: string): boolean {
  if (!ancestor || !descendant) return false;
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', ancestor, descendant], {
      cwd: rootDir,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

export type CommitRelation = 'exact' | 'ancestor' | 'divergent';

export function commitRelation(
  rootDir: string,
  builtCommit: string,
  options: { requireExact?: boolean } = {},
): CommitRelation {
  const head = gitState(rootDir).commit;
  if (builtCommit === head) return 'exact';
  if (!options.requireExact && isAncestorCommit(rootDir, builtCommit, head)) return 'ancestor';
  return 'divergent';
}

export function expectedBuildId(rootDir: string): string {
  const tauriConf = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'apps/atlas-app/src-tauri/tauri.conf.json'), 'utf8'),
  ) as { version: string };
  const short = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], {
    cwd: rootDir,
    encoding: 'utf8',
  }).trim();
  return `${tauriConf.version}+${short}`;
}

export function migrationCount(rootDir: string): number {
  const dir = path.join(rootDir, 'packages/database/prisma/migrations');
  if (!fs.existsSync(dir)) return 0;
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).length;
}

function tryVersion(command: string, args: string[]): string | null {
  try {
    return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .trim()
      .split('\n')[0];
  } catch {
    return null;
  }
}

function readTauriCliVersion(rootDir: string): string | null {
  const pnpmDir = path.join(rootDir, 'node_modules/.pnpm');
  if (!fs.existsSync(pnpmDir)) return null;
  const match = fs
    .readdirSync(pnpmDir)
    .find((entry) => entry.startsWith('@tauri-apps+cli@'));
  if (!match) return null;
  const version = match.slice('@tauri-apps+cli@'.length).split('_')[0];
  return version ? `@tauri-apps/cli ${version}` : null;
}

let cachedToolchain: ToolchainInfo | null = null;

export function toolchainInfo(rootDir: string = process.cwd()): ToolchainInfo {
  if (cachedToolchain) return cachedToolchain;
  const userAgent = process.env.npm_config_user_agent ?? '';
  const pnpmFromAgent = /pnpm\/([^\s;]+)/.exec(userAgent)?.[1] ?? null;
  cachedToolchain = {
    node: process.version,
    pnpm:
      pnpmFromAgent ??
      tryVersion('pnpm', ['--version']) ??
      (process.platform === 'win32' ? tryVersion('cmd', ['/c', 'pnpm', '--version']) : null) ??
      'unknown',
    rustc: tryVersion('rustc', ['--version']),
    cargo: tryVersion('cargo', ['--version']),
    tauriCli: readTauriCliVersion(rootDir),
    platform: process.platform,
    arch: process.arch,
  };
  return cachedToolchain;
}

// ---------------------------------------------------------------------------
// Package recipes
// ---------------------------------------------------------------------------

/**
 * Packages whose `main`/`types` point at generated output and are therefore
 * consumable while stale. Everything else in this repo is consumed as source
 * by esbuild/vite and cannot go stale.
 */
export const CRITICAL_GENERATED_PACKAGES: Array<{
  dir: string;
  output: string;
  recipe: SourceRecipe;
}> = [
  {
    dir: 'packages/database',
    output: 'packages/database/dist',
    recipe: {
      dir: 'packages/database',
      includeDirs: ['src', 'prisma'],
      includeFiles: ['package.json', 'tsconfig.json'],
    },
  },
];

/** Bundle inputs for the API bundle (source-consumed workspaces included). */
export function apiBundleSourceRecipe(rootDir: string): SourceRecipe[] {
  const packageDirs = fs
    .readdirSync(path.join(rootDir, 'packages'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => `packages/${entry.name}/src`);
  return [
    { dir: 'apps/api', includeDirs: ['src'], includeFiles: ['package.json', 'tsconfig.json', 'tsconfig.build.json'] },
    ...packageDirs.map((dir) => ({ dir, includeDirs: ['.'] })),
  ];
}

// ---------------------------------------------------------------------------
// Sidecar read/write
// ---------------------------------------------------------------------------

export function provenancePath(rootDir: string, packageDir: string): string {
  return path.join(rootDir, packageDir, 'dist', PROVENANCE_SIDECAR);
}

export function readPackageProvenance(
  rootDir: string,
  packageDir: string,
): PackageProvenance | null {
  const file = provenancePath(rootDir, packageDir);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as PackageProvenance;
  } catch {
    return null;
  }
}

export function writeJsonAtomic(filePath: string, value: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, filePath);
}

export function writePackageProvenance(options: {
  rootDir: string;
  packageDir: string;
  packageName: string;
  packageVersion: string;
  buildId?: string | null;
}): PackageProvenance {
  const recipe = CRITICAL_GENERATED_PACKAGES.find((p) => p.dir === options.packageDir);
  if (!recipe) throw new Error(`Unknown critical package: ${options.packageDir}`);
  const source = fingerprintPackageSource(options.rootDir, recipe.recipe);
  const output = fingerprintOutputTree(options.rootDir, recipe.output);
  const git = gitState(options.rootDir);
  const value: PackageProvenance = {
    schemaVersion: PROVENANCE_SCHEMA_VERSION,
    packageName: options.packageName,
    packageVersion: options.packageVersion,
    sourceFingerprint: source.fingerprint,
    sourceFileCount: source.count,
    outputFingerprint: output.fingerprint,
    outputFileCount: output.count,
    generatedAt: new Date().toISOString(),
    buildId: options.buildId ?? null,
    gitCommit: git.commit,
    gitDirty: git.dirty,
    toolchain: toolchainInfo(options.rootDir),
  };
  writeJsonAtomic(provenancePath(options.rootDir, options.packageDir), value);
  return value;
}

// ---------------------------------------------------------------------------
// Prisma generated client
// ---------------------------------------------------------------------------

export interface PrismaState {
  schemaSha256: string;
  generatedSchemaSha256: string | null;
  generatedClientPath: string | null;
}

/**
 * Semantic hash of a Prisma schema: line endings, indentation and alignment
 * padding are ignored, content/comments are preserved. Prisma stores a
 * *formatted* copy of the schema next to the generated client, so a raw byte
 * comparison produces false mismatches (§96).
 */
export function normalisedSchemaHash(text: string): string {
  const normalised = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .filter((line) => line.length > 0)
    .join('\n');
  return sha256(normalised);
}

/**
 * Prisma writes a copy of the schema next to the generated client. Comparing
 * that copy with the source schema is an offline, content-based freshness
 * signal (§23, §98).
 *
 * `clientDirOverride` exists for isolated provenance fixtures only; production
 * calls always resolve the real generated client.
 */
export function prismaState(
  rootDir: string,
  options: { clientDirOverride?: string | null } = {},
): PrismaState {
  const schemaPath = path.join(rootDir, 'packages/database/prisma/schema.prisma');
  const schemaSha256 = normalisedSchemaHash(fs.readFileSync(schemaPath, 'utf8'));
  let generatedClientPath: string | null = null;
  let generatedSchemaSha256: string | null = null;

  if (options.clientDirOverride !== undefined) {
    if (options.clientDirOverride) {
      const candidate = path.join(options.clientDirOverride, 'schema.prisma');
      if (fs.existsSync(candidate)) {
        generatedClientPath = options.clientDirOverride;
        generatedSchemaSha256 = normalisedSchemaHash(fs.readFileSync(candidate, 'utf8'));
      }
    }
    return { schemaSha256, generatedSchemaSha256, generatedClientPath };
  }

  try {
    const resolved = require.resolve('@prisma/client', {
      paths: [path.join(rootDir, 'packages/database'), rootDir],
    });
    generatedClientPath = path.dirname(resolved);
    const candidate = path.resolve(generatedClientPath, '../../.prisma/client/schema.prisma');
    if (fs.existsSync(candidate)) {
      generatedSchemaSha256 = normalisedSchemaHash(fs.readFileSync(candidate, 'utf8'));
    }
  } catch {
    generatedClientPath = null;
  }
  return { schemaSha256, generatedSchemaSha256, generatedClientPath };
}
