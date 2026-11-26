/* eslint-disable no-console */
/**
 * APP-23D-BUILD-01 — writes the provenance sidecar next to a generated dist.
 *
 * Usage: tsx scripts/write-package-provenance.ts packages/database
 * Called automatically by `pnpm build:database` / `pnpm build:packages`.
 */
import * as fs from 'fs';
import * as path from 'path';
import { writePackageProvenance } from './lib/build-provenance';

const rootDir = path.resolve(__dirname, '..');
const packageDir = process.argv[2];

if (!packageDir) {
  console.error('Usage: tsx scripts/write-package-provenance.ts <package-dir>');
  process.exit(1);
}

const pkgJsonPath = path.join(rootDir, packageDir, 'package.json');
if (!fs.existsSync(pkgJsonPath)) {
  console.error(`Package not found: ${packageDir}`);
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8')) as { name: string; version: string };

if (!fs.existsSync(path.join(rootDir, packageDir, 'dist'))) {
  console.error(
    `No dist output for ${packageDir}. Build the package first: pnpm build:packages`,
  );
  process.exit(4);
}

const provenance = writePackageProvenance({
  rootDir,
  packageDir,
  packageName: pkg.name,
  packageVersion: pkg.version,
  buildId: process.env.ATLAS_BUILD_ID?.trim() || null,
});

console.log(
  `[provenance] ${packageDir} source=${provenance.sourceFingerprint.slice(0, 16)}… ` +
    `output=${provenance.outputFingerprint.slice(0, 16)}… files=${provenance.sourceFileCount}/${provenance.outputFileCount}`,
);
