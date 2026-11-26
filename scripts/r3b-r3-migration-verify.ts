/* eslint-disable no-console */
/**
 * APP-23D-R3B-R3 — migration 53 verification.
 *
 * Creates two disposable PostgreSQL databases on the canonical test cluster:
 *  1. FRESH: applies the full chain 1..53 from scratch.
 *  2. UPGRADE: applies 1..52, asserts the reconstruction tables are absent,
 *     then applies migration 53 and asserts the schema is materialized without
 *     touching pre-existing tables.
 *
 * The owner database is never touched. Test cluster: atlas_test @ 5433.
 */
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaClient } from '@prisma/client';

const rootDir = path.resolve(__dirname, '..');
const testUrl =
  process.env.DATABASE_TEST_URL ??
  'postgresql://atlas:atlas@127.0.0.1:5433/atlas_test?schema=public';
const parsed = new URL(testUrl);
const adminUrl = `${parsed.protocol}//${parsed.username}:${parsed.password}@${parsed.hostname}:${parsed.port}/postgres?schema=public`;
const migrationsDir = path.join(rootDir, 'packages/database/prisma/migrations');
const schemaFile = path.join(rootDir, 'packages/database/prisma/schema.prisma');

function dbUrl(name: string): string {
  return `${parsed.protocol}//${parsed.username}:${parsed.password}@${parsed.hostname}:${parsed.port}/${name}?schema=public`;
}

function migrations(includeNewest: boolean): string[] {
  return fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^\d/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .filter((name) => includeNewest || !name.includes('transfer_cost_reconstructions'));
}

function preparePrismaDir(dir: string, includeNewest: boolean): string {
  const prismaDir = path.join(dir, 'prisma');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(prismaDir, 'migrations'), { recursive: true });
  fs.copyFileSync(schemaFile, path.join(prismaDir, 'schema.prisma'));
  for (const name of migrations(includeNewest)) {
    fs.cpSync(path.join(migrationsDir, name), path.join(prismaDir, 'migrations', name), {
      recursive: true,
    });
  }
  return path.join(prismaDir, 'schema.prisma');
}

function deploy(schemaPath: string, url: string): void {
  execFileSync(
    'pnpm',
    ['--filter', '@atlas/database', 'exec', 'prisma', 'migrate', 'deploy', '--schema', schemaPath],
    { cwd: rootDir, env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe', shell: true },
  );
}

async function createDatabase(name: string): Promise<void> {
  const admin = new PrismaClient({ datasources: { db: { url: adminUrl } } });
  try {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  } finally {
    await admin.$disconnect();
  }
}

async function dropDatabase(name: string): Promise<void> {
  const admin = new PrismaClient({ datasources: { db: { url: adminUrl } } });
  try {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  } finally {
    await admin.$disconnect();
  }
}

async function inspect(url: string): Promise<{
  migrations: number;
  reconstructionTable: boolean;
  lotsTable: boolean;
  partialIndex: boolean;
  transactionsTable: boolean;
  fxEventsTable: boolean;
}> {
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    const [{ count }] = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
      `SELECT count(*) FROM _prisma_migrations WHERE rolled_back_at IS NULL`,
    );
    const [{ table }] = await prisma.$queryRawUnsafe<Array<{ table: string | null }>>(
      `SELECT to_regclass('public.transfer_cost_reconstructions')::text AS table`,
    );
    const [{ table: lots }] = await prisma.$queryRawUnsafe<Array<{ table: string | null }>>(
      `SELECT to_regclass('public.transfer_cost_reconstruction_lots')::text AS table`,
    );
    const indexes = await prisma.$queryRawUnsafe<Array<{ indexname: string }>>(
      `SELECT indexname FROM pg_indexes WHERE tablename = 'transfer_cost_reconstructions'`,
    );
    const [{ table: transactions }] = await prisma.$queryRawUnsafe<Array<{ table: string | null }>>(
      `SELECT to_regclass('public.transactions')::text AS table`,
    );
    const [{ table: fxEvents }] = await prisma.$queryRawUnsafe<Array<{ table: string | null }>>(
      `SELECT to_regclass('public.fx_events')::text AS table`,
    );
    return {
      migrations: Number(count),
      reconstructionTable: table !== null,
      lotsTable: lots !== null,
      partialIndex: indexes.some(
        (row) => row.indexname === 'transfer_cost_reconstruction_active_source_uniq',
      ),
      transactionsTable: transactions !== null,
      fxEventsTable: fxEvents !== null,
    };
  } finally {
    await prisma.$disconnect();
  }
}

async function main(): Promise<void> {
  const suffix = Date.now().toString(36);
  const freshDb = `atlas_r3b_r3_fresh_${suffix}`;
  const upgradeDb = `atlas_r3b_r3_upgrade_${suffix}`;
  const tempRoot = path.join(rootDir, '.tmp-r3b-r3-migrations');

  try {
    // FRESH 1..53
    await createDatabase(freshDb);
    const freshSchema = preparePrismaDir(path.join(tempRoot, 'fresh'), true);
    deploy(freshSchema, dbUrl(freshDb));
    const fresh = await inspect(dbUrl(freshDb));

    // UPGRADE 1..52 then 53
    await createDatabase(upgradeDb);
    const upgradeSchema = preparePrismaDir(path.join(tempRoot, 'upgrade'), false);
    deploy(upgradeSchema, dbUrl(upgradeDb));
    const beforeUpgrade = await inspect(dbUrl(upgradeDb));
    preparePrismaDir(path.join(tempRoot, 'upgrade'), true);
    deploy(upgradeSchema, dbUrl(upgradeDb));
    const afterUpgrade = await inspect(dbUrl(upgradeDb));

    const result = { fresh, beforeUpgrade, afterUpgrade };
    console.log(JSON.stringify(result, null, 2));

    const ok =
      fresh.migrations === 53 &&
      fresh.reconstructionTable &&
      fresh.lotsTable &&
      fresh.partialIndex &&
      beforeUpgrade.migrations === 52 &&
      !beforeUpgrade.reconstructionTable &&
      !beforeUpgrade.lotsTable &&
      afterUpgrade.migrations === 53 &&
      afterUpgrade.reconstructionTable &&
      afterUpgrade.lotsTable &&
      afterUpgrade.partialIndex &&
      afterUpgrade.transactionsTable &&
      afterUpgrade.fxEventsTable;

    if (!ok) throw new Error('Migration verification invariants failed');
    console.log('R3B_R3_MIGRATION_VERIFY_OK');
  } finally {
    await dropDatabase(freshDb).catch(() => undefined);
    await dropDatabase(upgradeDb).catch(() => undefined);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
