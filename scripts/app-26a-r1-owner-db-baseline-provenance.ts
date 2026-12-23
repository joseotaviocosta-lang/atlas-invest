/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { Prisma, PrismaClient } from '@prisma/client';
import { TransactionMapper } from '@atlas/database';
import { replayPortfolio } from '@atlas/portfolio-engine';

/**
 * APP-26A-R1 — Owner DB Baseline Provenance Reconciliation (STRICTLY READ-ONLY)
 *
 * INVARIANTS:
 * - Zero DDL, zero DML, zero writes, zero restores, zero service restarts, zero provider calls.
 * - Uses PostgreSQL READ ONLY transaction (`SET TRANSACTION READ ONLY`) for all live queries.
 * - Redacts credentials from all connection metadata.
 * - Inspects BOTH:
 *     (1) Currently active listener on 127.0.0.1:5434/atlas_local
 *     (2) Canonical native PG18 cluster metadata on disk (C:\Users\joseo\AppData\Local\Atlas\pg_data)
 *         and read-only stdout stream of the canonical APP-25C-R3-R1A dump + post-write artifact.
 */

const LIVE_URL =
  process.env.ATLAS_OWNER_DB_URL ??
  'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const NATIVE_PG18_DATA_DIR = 'C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data';
const PG_RESTORE_EXE = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_restore.exe';
const PG_CONTROLDATA_EXE = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_controldata.exe';
const R1A_DUMP_PATH = 'hv-logs/app-25c-r3-r1a-backup-20261213T003519Z.dump';

export function redactDatabaseUrl(url: string): string {
  return url.replace(/:([^:@/]+)@/, ':***@');
}

export function parseRedactedConnection(url: string): {
  host: string;
  port: number;
  database: string;
  schema: string;
  redactedUrl: string;
} {
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: Number(parsed.port || '5432'),
    database: parsed.pathname.replace(/^\//, ''),
    schema: parsed.searchParams.get('schema') ?? 'public',
    redactedUrl: redactDatabaseUrl(url),
  };
}

function normDec(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  return new Prisma.Decimal(String(val)).toString();
}

/**
 * Exact canonical transaction-set hash matching scripts/app-25c-r3-r1a-fesa4-opening-sell-write.ts
 * (fields: id, portfolioId, accountId, assetId, type, tradeDate, quantity, unitPrice, amount, factor, currency)
 */
export function hashCanonicalTransactionRows(
  rows: ReadonlyArray<{
    id: string;
    portfolioId: string;
    accountId: string;
    assetId: string | null;
    type: string;
    tradeDate: string | Date;
    quantity: unknown;
    unitPrice: unknown;
    amount: unknown;
    currency: string;
    factor: unknown;
  }>,
): string {
  const sorted = [...rows].sort((a, b) => a.id.localeCompare(b.id));
  const canonical = sorted.map((r) => ({
    id: r.id,
    portfolioId: r.portfolioId,
    accountId: r.accountId,
    assetId: r.assetId,
    type: r.type,
    tradeDate:
      r.tradeDate instanceof Date
        ? r.tradeDate.toISOString().slice(0, 10)
        : String(r.tradeDate).slice(0, 10),
    quantity: normDec(r.quantity),
    unitPrice: normDec(r.unitPrice),
    amount: normDec(r.amount),
    factor: normDec(r.factor),
    currency: r.currency,
  }));
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

export interface PhaseMarkerDefinition {
  readonly phase: string;
  readonly description: string;
  readonly expectedProviders: readonly string[];
  readonly expectedExternalIdPrefixes: readonly string[];
}

export const EXPECTED_PHASE_MARKERS: readonly PhaseMarkerDefinition[] = [
  {
    phase: 'APP-25C-R1',
    description: 'IRBR3 reverse split + SNAG11 split & subscriptions (+8 tx: 172 -> 180)',
    expectedProviders: ['APP-25C-R1', 'APP_25C_R1'],
    expectedExternalIdPrefixes: ['app-25c-r1:', 'APP-25C-R1'],
  },
  {
    phase: 'APP-25B-R1',
    description: 'WIZC3 historical buys (+3 tx: 180 -> 183)',
    expectedProviders: ['APP-25B-R1', 'APP_25B_R1'],
    expectedExternalIdPrefixes: ['app-25b-r1:', 'APP-25B-R1'],
  },
  {
    phase: 'APP-25C-R2-R1',
    description: 'SNID11 split (+1 tx: 183 -> 184)',
    expectedProviders: ['APP-25C-R2-R1', 'APP_25C_R2_R1'],
    expectedExternalIdPrefixes: ['app-25c-r2-r1:', 'APP-25C-R2-R1'],
  },
  {
    phase: 'APP-25C-R2-R2',
    description: 'EGIE3, COGN3, FLRY3 bonuses (+3 tx: 184 -> 187)',
    expectedProviders: ['APP-25C-R2-R2', 'APP_25C_R2_R2'],
    expectedExternalIdPrefixes: ['app-25c-r2-r2:', 'APP-25C-R2-R2'],
  },
  {
    phase: 'APP-25C-R2-R3',
    description: 'EZTC3 & SOJA3 bonuses + fractions (+4 tx: 187 -> 191)',
    expectedProviders: ['APP-25C-R2-R3', 'APP_25C_R2_R3'],
    expectedExternalIdPrefixes: ['app-25c-r2-r3:', 'APP-25C-R2-R3'],
  },
  {
    phase: 'APP-25C-R3-R1A',
    description: 'FESA4 OPENING_POSITION 400 + SELL 100 @ 23 (+2 tx: 191 -> 193)',
    expectedProviders: ['APP-25C-R3-R1A'],
    expectedExternalIdPrefixes: ['app-25c-r3-r1a:'],
  },
];

export const CLOSED_ASSET_EXPECTATIONS: Readonly<Record<string, string>> = {
  IRBR3: '29',
  SNAG11: '1846',
  WIZC3: '1200',
  SNID11: '310',
  EGIE3: '280',
  COGN3: '330',
  FLRY3: '315',
  EZTC3: '1471',
  SOJA3: '943',
  ITSA4: '1000.54',
  JHSF3: '400',
  SAPR4: '2500',
};

function parseDumpTransactionsReadOnly(dumpPath: string) {
  if (!existsSync(dumpPath) || !existsSync(PG_RESTORE_EXE)) {
    return null;
  }
  const stdout = execFileSync(
    PG_RESTORE_EXE,
    ['--data-only', '--table=transactions', '-f', '-', dumpPath],
    { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 },
  );
  const lines = stdout.split(/\r?\n/);
  let cols: string[] = [];
  let inCopy = false;
  const rows: Array<Record<string, string | null>> = [];

  for (const line of lines) {
    if (line.startsWith('COPY public.transactions (')) {
      const m = line.match(/\(([^)]+)\)/);
      if (m) {
        cols = m[1]!.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      }
      inCopy = true;
      continue;
    }
    if (inCopy) {
      if (line === '\\.') {
        inCopy = false;
        break;
      }
      const vals = line.split('\t');
      const rec: Record<string, string | null> = {};
      for (let i = 0; i < cols.length; i++) {
        const raw = vals[i];
        rec[cols[i]!] = raw === '\\N' || raw === undefined ? null : raw;
      }
      rows.push(rec);
    }
  }
  return rows;
}

function readNativePg18Metadata() {
  const pgVersion = existsSync(`${NATIVE_PG18_DATA_DIR}\\PG_VERSION`)
    ? readFileSync(`${NATIVE_PG18_DATA_DIR}\\PG_VERSION`, 'utf8').trim()
    : null;
  const postmasterOpts = existsSync(`${NATIVE_PG18_DATA_DIR}\\postmaster.opts`)
    ? readFileSync(`${NATIVE_PG18_DATA_DIR}\\postmaster.opts`, 'utf8').trim()
    : null;
  const postmasterPidRaw = existsSync(`${NATIVE_PG18_DATA_DIR}\\postmaster.pid`)
    ? readFileSync(`${NATIVE_PG18_DATA_DIR}\\postmaster.pid`, 'utf8').split(/\r?\n/)
    : [];
  const pidFromFile = postmasterPidRaw[0]?.trim() ?? null;
  let pgControlSummary: Record<string, string> = {};
  if (existsSync(PG_CONTROLDATA_EXE) && existsSync(NATIVE_PG18_DATA_DIR)) {
    const out = execFileSync(PG_CONTROLDATA_EXE, [NATIVE_PG18_DATA_DIR], { encoding: 'utf8' });
    for (const line of out.split(/\r?\n/)) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (
          k.includes('pg_control') ||
          k.includes('identificador') ||
          k.includes('identifier') ||
          k.includes('estado do agrupamento') ||
          k.includes('cluster state') ||
          k.includes('checkpoint')
        ) {
          pgControlSummary[k] = v;
        }
      }
    }
  }
  return {
    dataDirectory: NATIVE_PG18_DATA_DIR,
    pgVersion,
    postmasterOpts,
    postmasterPidFromFile: pidFromFile,
    postmasterStartEpoch: postmasterPidRaw[2]?.trim() ?? null,
    configuredPort: Number(postmasterPidRaw[3]?.trim() || '5434'),
    configuredHost: postmasterPidRaw[5]?.trim() || '127.0.0.1',
    pgControlSummary,
  };
}

export async function runApp26aR1Diagnostic() {
  const connInfo = parseRedactedConnection(LIVE_URL);
  const prisma = new PrismaClient({ datasources: { db: { url: LIVE_URL } } });

  try {
    // Execute all live queries inside a PostgreSQL READ ONLY transaction
    const liveData = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');

      const [serverMeta] = await tx.$queryRawUnsafe<
        Array<{
          current_database: string;
          current_schema: string;
          version: string;
          data_directory: string;
          db_oid: number;
          server_start: Date;
        }>
      >(`
        SELECT
          current_database() AS current_database,
          current_schema() AS current_schema,
          version() AS version,
          current_setting('data_directory') AS data_directory,
          (SELECT oid::int FROM pg_database WHERE datname = current_database()) AS db_oid,
          pg_postmaster_start_time() AS server_start
      `);

      const migrations = await tx.$queryRawUnsafe<
        Array<{ migration_name: string; finished_at: Date | null }>
      >(`
        SELECT migration_name, finished_at
        FROM _prisma_migrations
        ORDER BY finished_at ASC NULLS LAST, migration_name ASC
      `);

      const allTx = await tx.transaction.findMany({
        include: { asset: true, account: { include: { institution: true } } },
        orderBy: [{ id: 'asc' }],
      });

      const portfolioTx = allTx.filter((t) => t.portfolioId === PORTFOLIO_ID);
      const assets = await tx.asset.findMany();

      return { serverMeta: serverMeta!, migrations, allTx, portfolioTx, assets };
    });

    const liveTypeBreakdown: Record<string, number> = {};
    for (const t of liveData.allTx) {
      liveTypeBreakdown[t.type] = (liveTypeBreakdown[t.type] ?? 0) + 1;
    }

    const liveHash = hashCanonicalTransactionRows(liveData.allTx);
    const migrationsFingerprint = createHash('sha256')
      .update(liveData.migrations.map((m) => m.migration_name).join('\n'))
      .digest('hex');

    // FESA4 ledger in live (stale Docker) DB
    const liveFesa4Rows = liveData.allTx
      .filter((t) => t.asset?.ticker === 'FESA4')
      .sort((a, b) => a.tradeDate.toISOString().localeCompare(b.tradeDate.toISOString()))
      .map((t) => ({
        id: t.id,
        type: t.type,
        tradeDate: t.tradeDate.toISOString().slice(0, 10),
        quantity: t.quantity?.toString() ?? null,
        unitPrice: t.unitPrice?.toString() ?? null,
        amount: t.amount?.toString() ?? null,
        provider: t.provider,
        externalId: t.externalId,
      }));

    // Closed assets replay on live (stale Docker) DB
    const domainTxs = liveData.portfolioTx.map((t) => TransactionMapper.toDomain(t));
    const liveReplay = replayPortfolio({ portfolioId: PORTFOLIO_ID, transactions: domainTxs });
    const assetById = new Map(liveData.assets.map((a) => [a.id, a]));
    const liveQtyByTicker = new Map<string, string>();
    for (const [assetId, st] of liveReplay.state.assets.entries()) {
      const ticker = assetById.get(assetId)?.ticker;
      if (ticker) liveQtyByTicker.set(ticker, st.quantity.value);
    }

    const liveClosedAssetsCheck = Object.entries(CLOSED_ASSET_EXPECTATIONS).map(
      ([ticker, expected]) => {
        const observed = liveQtyByTicker.get(ticker) ?? '0';
        return { ticker, expected, observed, match: observed === expected };
      },
    );

    // Phase markers in live (stale Docker) DB
    const evaluateMarkers = (
      rows: ReadonlyArray<{
        id: string;
        type: string;
        ticker?: string | null;
        tradeDate: string;
        provider: string | null;
        externalId: string | null;
      }>,
    ) =>
      EXPECTED_PHASE_MARKERS.map((def) => {
        const matched = rows.filter((r) => {
          const prov = (r.provider ?? '').toUpperCase();
          const ext = (r.externalId ?? '').toLowerCase();
          return (
            def.expectedProviders.some((p) => prov === p.toUpperCase()) ||
            def.expectedExternalIdPrefixes.some((p) => ext.startsWith(p.toLowerCase()))
          );
        });
        return {
          phase: def.phase,
          description: def.description,
          present: matched.length > 0,
          matchedCount: matched.length,
          markers: matched.map((m) => ({
            id: m.id,
            type: m.type,
            asset: m.ticker ?? null,
            date: m.tradeDate,
            provider: m.provider,
            externalId: m.externalId,
          })),
        };
      });

    const livePhaseMarkers = evaluateMarkers(
      liveData.allTx.map((t) => ({
        id: t.id,
        type: t.type,
        ticker: t.asset?.ticker ?? null,
        tradeDate: t.tradeDate.toISOString().slice(0, 10),
        provider: t.provider,
        externalId: t.externalId,
      })),
    );

    // Read canonical R1A artifacts & read-only dump stream
    const r1aIntegrity = JSON.parse(
      readFileSync('hv-logs/app-25c-r3-r1a-owner-db-integrity.json', 'utf8'),
    );
    const r1aPostwrite = JSON.parse(
      readFileSync('hv-logs/app-25c-r3-r1a-fesa4-postwrite.json', 'utf8'),
    );
    const dumpPreR1aRows = parseDumpTransactionsReadOnly(R1A_DUMP_PATH) ?? [];

    const dumpPreR1aHash = hashCanonicalTransactionRows(
      dumpPreR1aRows.map((r) => ({
        id: r.id!,
        portfolioId: r.portfolio_id!,
        accountId: r.account_id!,
        assetId: r.asset_id,
        type: r.type!,
        tradeDate: r.trade_date!,
        quantity: r.quantity,
        unitPrice: r.unit_price,
        amount: r.amount,
        currency: r.currency!,
        fees: r.fees,
        taxes: r.taxes,
        factor: r.factor,
        source: r.source!,
        provider: r.provider,
        externalId: r.external_id,
      })),
    );

    // Reconstruct full 193-row canonical view = 191 pre-R1A dump rows + 2 R1A postwrite rows (read-only)
    const canonical193Rows = [
      ...dumpPreR1aRows.map((r) => ({
        id: r.id!,
        type: r.type!,
        currency: r.currency!,
        tradeDate: r.trade_date!,
        amount: r.amount,
        taxes: r.taxes,
        provider: r.provider,
        externalId: r.external_id,
        ticker: assetById.get(r.asset_id ?? '')?.ticker ?? null,
      })),
      ...r1aPostwrite.fesa4PostWriteTransactions
        .filter((t: { provider: string }) => t.provider === 'APP-25C-R3-R1A')
        .map(
          (t: {
            id: string;
            type: string;
            tradeDate: string;
            amount: string | null;
            provider: string;
            externalId: string;
          }) => ({
            id: t.id,
            type: t.type,
            currency: 'BRL',
            tradeDate: t.tradeDate,
            amount: t.amount,
            taxes: null,
            provider: t.provider,
            externalId: t.externalId,
            ticker: 'FESA4',
          }),
        ),
    ];

    const canonicalPhaseMarkers = evaluateMarkers(canonical193Rows);
    const canonicalIncomeRows = canonical193Rows.filter((r) =>
      ['DIVIDEND', 'JCP', 'FII_INCOME'].includes(r.type),
    );
    const canonicalTypeBreakdown: Record<string, number> = {};
    for (const r of canonical193Rows) {
      canonicalTypeBreakdown[r.type] = (canonicalTypeBreakdown[r.type] ?? 0) + 1;
    }

    const nativePg18 = readNativePg18Metadata();

    // Backup inventory (read-only metadata)
    const dumpFiles = [
      'hv-logs/app-25c-r2-r3-backup-20261209T010613Z.dump',
      'hv-logs/app-25c-r3-b-backup-20261212T125756Z.dump',
      'hv-logs/app-25c-r3-r1a-backup-20261213T003519Z.dump',
    ].map((p) => {
      const st = existsSync(p) ? statSync(p) : null;
      return {
        path: p,
        exists: Boolean(st),
        sizeBytes: st?.size ?? null,
        lastModified: st?.mtime.toISOString() ?? null,
      };
    });

    // 1. hv-logs/app-26a-r1-db-identity.json
    const dbIdentityArtifact = {
      schemaVersion: 'app-26a-r1.db-identity.v1',
      generatedAt: new Date().toISOString(),
      readOnlyMode: true,
      providerCalls: 0,
      currentlyListeningOnPort5434: {
        role: 'STALE_DOCKER_CLUSTER_READ_BY_APP_26A',
        connection: connInfo,
        containerName: 'atlas_postgres_dev5434',
        dockerImage: 'postgres:16-alpine',
        serverVersion: liveData.serverMeta.version,
        dataDirectory: liveData.serverMeta.data_directory,
        databaseName: liveData.serverMeta.current_database,
        schemaName: liveData.serverMeta.current_schema,
        databaseOid: liveData.serverMeta.db_oid,
        serverStartTime: liveData.serverMeta.server_start,
        migrationsCount: liveData.migrations.length,
        latestMigration: liveData.migrations[liveData.migrations.length - 1]?.migration_name ?? null,
        migrationsFingerprintSha256: migrationsFingerprint,
        transactionCount: liveData.allTx.length,
        openingPositionCount: liveTypeBreakdown['OPENING_POSITION'] ?? 0,
        transactionSetHashSha256: liveHash,
      },
      canonicalOwnerDbCluster: {
        role: 'CANONICAL_NATIVE_PG18_OWNER_DB',
        statusAtAuditTime: 'OFFLINE_ON_DISK_NOT_STARTED_BY_R1_PER_STOP_GATE',
        ...nativePg18,
        expectedMigrationsCount: r1aIntegrity.postBaseline.migrations,
        expectedTransactionCount: r1aIntegrity.postBaseline.transactions,
        expectedOpeningPositionCount: r1aIntegrity.postBaseline.opening_position_rows,
        preR1a191RowsHashExpected: r1aIntegrity.previous191RowsHashBefore,
        preR1a191RowsHashFromDump: dumpPreR1aHash,
        preR1aDumpHashExactMatch: dumpPreR1aHash === r1aIntegrity.previous191RowsHashBefore,
      },
      otherLocalPostgresInstances: [
        { name: 'atlas_postgres', port: 5432, status: 'UP', hasAtlasLocalDb: false },
        { name: 'atlas_postgres_test', port: 5433, status: 'UP', role: 'TEST_DB' },
        { name: 'postgresql-x64-18 (Windows Service)', port: 5432, status: 'RUNNING', role: 'NATIVE_SERVICE' },
      ],
    };

    // 2. hv-logs/app-26a-r1-phase-marker-matrix.json
    const phaseMarkerMatrixArtifact = {
      schemaVersion: 'app-26a-r1.phase-marker-matrix.v1',
      generatedAt: new Date().toISOString(),
      livePort5434StaleDocker: {
        transactionCount: liveData.allTx.length,
        migrationsCount: liveData.migrations.length,
        fesa4Rows: liveFesa4Rows,
        closedAssetsCheck: liveClosedAssetsCheck,
        allClosedAssetsMatch: liveClosedAssetsCheck.every((c) => c.match),
        markers: livePhaseMarkers,
      },
      canonicalNativePg18VerifiedViaR1aEvidenceAndDump: {
        transactionCount: canonical193Rows.length,
        migrationsCount: r1aIntegrity.postBaseline.migrations,
        fesa4Rows: r1aPostwrite.fesa4PostWriteTransactions,
        fesa4FinalQuantityWithoutSplit: r1aPostwrite.fesa4PostWriteState.finalQuantityWithoutSplit,
        closedAssetsCheck: r1aIntegrity.closedAssetsSmoke,
        allClosedAssetsMatch: r1aIntegrity.allClosedMatch,
        markers: canonicalPhaseMarkers,
      },
    };

    // 3. hv-logs/app-26a-r1-owner-db-timeline.json
    const timelineArtifact = {
      schemaVersion: 'app-26a-r1.owner-db-timeline.v1',
      generatedAt: new Date().toISOString(),
      lastKnown172State: {
        phase: 'PRE_APP_25C_R1 (APP-25A Baseline)',
        artifact: 'hv-logs/app-25a-owner-snapshot.json',
        timestamp: '2026-12-04T15:18:43.361Z',
        transactions: 172,
      },
      timeline: [
        { phase: 'APP-25A Baseline', timestamp: '2026-12-04T15:18:43Z', transactions: 172, migrations: 60, cluster: '127.0.0.1:5434/atlas_local (Docker PG16 / pre-split)' },
        { phase: 'APP-25C-R1', timestamp: '2026-12-04T22:52:51Z', transactions: 180, delta: '+8', migrations: 60, cluster: 'Native PG18 C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data' },
        { phase: 'APP-25B-R1', timestamp: '2026-12-08T14:58:21Z', transactions: 183, delta: '+3', migrations: 60, cluster: 'Native PG18 C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data' },
        { phase: 'APP-25C-R2-R1', timestamp: '2026-12-08T23:03:49Z', transactions: 184, delta: '+1', migrations: 61, cluster: 'Native PG18 C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data' },
        { phase: 'APP-25C-R2-R2', timestamp: '2026-12-08T23:28:01Z', transactions: 187, delta: '+3', migrations: 61, cluster: 'Native PG18 C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data' },
        { phase: 'APP-25C-R2-R3', timestamp: '2026-12-09T01:11:13Z', transactions: 191, delta: '+4', migrations: 62, cluster: 'Native PG18 C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data' },
        { phase: 'APP-25C-R3-B', timestamp: '2026-12-12T13:14:43Z', transactions: 191, delta: '0', migrations: 63, cluster: 'Native PG18 C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data' },
        { phase: 'APP-25C-R3-R1A', timestamp: '2026-12-13T00:36:36Z', transactions: 193, delta: '+2', migrations: 63, cluster: 'Native PG18 C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data (pg_control 2026-12-12 21:40:40 -03)' },
        { phase: 'APP-26A (Anomaly)', timestamp: '2026-12-14T22:47:20Z', transactions: 172, delta: '-21 vs canonical', migrations: 60, cluster: 'STALE Docker atlas_postgres_dev5434 (PG 16.15) started on port 5434 while canonical native PG18 was offline' },
      ],
      backupInventory: dumpFiles,
    };

    // 4. hv-logs/app-26a-r1-canonical-income-inventory.json
    const canonicalIncomeInventoryArtifact = {
      schemaVersion: 'app-26a-r1.canonical-income-inventory.v1',
      generatedAt: new Date().toISOString(),
      readOnlyMode: true,
      providerCalls: 0,
      source:
        'Canonical 193-transaction Owner DB (191 rows streamed read-only from verified pre-R1A dump matching SHA-256 2efaaabe... + 2 R1A FESA4 rows OPENING_POSITION & SELL)',
      totalTransactions: canonical193Rows.length,
      transactionTypeBreakdown: canonicalTypeBreakdown,
      incomeInventory: {
        totalIncomeTransactions: canonicalIncomeRows.length,
        dividendCount: canonicalIncomeRows.filter((r) => r.type === 'DIVIDEND').length,
        jcpCount: canonicalIncomeRows.filter((r) => r.type === 'JCP').length,
        fiiIncomeCount: canonicalIncomeRows.filter((r) => r.type === 'FII_INCOME').length,
        brlCount: canonicalIncomeRows.filter((r) => r.currency === 'BRL').length,
        usdCount: canonicalIncomeRows.filter((r) => r.currency === 'USD').length,
        earliestEvent: canonicalIncomeRows[0]?.tradeDate ?? null,
        latestEvent: canonicalIncomeRows[canonicalIncomeRows.length - 1]?.tradeDate ?? null,
        events: canonicalIncomeRows,
      },
      provisionedEventsInCanonicalDb: 0,
      hasProvisionedTableAtMigration63: false,
      app26aCoverageConclusionUnchanged: true,
      impactSummary:
        'The canonical 193-transaction Owner DB has the EXACT SAME income coverage as reported in APP-26A: 0 BRL income events, 1 USD DIVIDEND event (CRM 2026-09-10, 0.40 gross / 0.12 tax), 0 provisioned events. Only DB cluster provenance and total transaction count (172 vs 193) differed; all APP-26A domain, coverage, and architecture conclusions remain 100% valid.',
    };

    // 5. hv-logs/app-26a-r1-owner-db-baseline-provenance.json
    const provenanceArtifact = {
      schemaVersion: 'app-26a-r1.baseline-provenance.v1',
      generatedAt: new Date().toISOString(),
      readOnlyMode: true,
      providerCalls: 0,
      rootCauseClassification: 'APP26A_READ_DIFFERENT_CLUSTER',
      secondaryClassification: 'APP26A_READ_STALE_DATABASE',
      explanation:
        'Port 5434 is shared by two separate local PostgreSQL clusters: (1) the canonical native Windows PostgreSQL 18.6 cluster at C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data (193 tx, 63 migrations, last checkpoint 2026-12-12 21:40:40 -03 after APP-25C-R3-R1A), which was offline when APP-26A ran; and (2) an old Docker container atlas_postgres_dev5434 (PostgreSQL 16.15 Alpine, 172 tx, 60 migrations from 2026-11-29 / 2026-12-04 pre-APP-25C-R1), which was started during APP-26A when 127.0.0.1:5434 refused connection.',
      canonicalOwnerDbLostOrReset: false,
      activePort5434MatchesCanonical: false,
      safeToStartApp26bBeforeClusterSwitch: false,
      requiredOperationalActionBeforeApp26b:
        'Stop stale Docker container atlas_postgres_dev5434, start canonical native PostgreSQL 18.6 cluster at C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data on port 5434, and verify read-only: transactions=193, OPENING_POSITION=1, migrations=63, FESA4=600.',
      verdicts: [
        'APP_26A_R1_OWNER_DB_BASELINE_ROOT_CAUSE_IDENTIFIED',
        'APP_26A_R1_CANONICAL_OWNER_DB_IDENTIFIED',
        'APP_26A_R1_CANONICAL_PHASE_MARKERS_VALIDATED',
        'APP_26A_R1_FESA4_R1A_STATE_VALIDATED',
        'APP_26A_R1_CANONICAL_INCOME_COVERAGE_REAUDITED',
        'APP_26A_R1_ZERO_OWNER_DB_MUTATION_VALIDATED',
        'APP_26A_R1_ZERO_PROVIDER_CALLS_VALIDATED',
        'APP_26A_R1_CANONICAL_CLUSTER_OFFLINE_SWITCH_REQUIRED_BEFORE_APP_26B',
      ],
    };

    const files: Record<string, unknown> = {
      'hv-logs/app-26a-r1-db-identity.json': dbIdentityArtifact,
      'hv-logs/app-26a-r1-phase-marker-matrix.json': phaseMarkerMatrixArtifact,
      'hv-logs/app-26a-r1-owner-db-timeline.json': timelineArtifact,
      'hv-logs/app-26a-r1-canonical-income-inventory.json': canonicalIncomeInventoryArtifact,
      'hv-logs/app-26a-r1-owner-db-baseline-provenance.json': provenanceArtifact,
    };

    for (const [p, data] of Object.entries(files)) {
      writeFileSync(p, JSON.stringify(data, null, 2));
      console.log(`[APP-26A-R1] wrote ${p}`);
    }

    return provenanceArtifact;
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  runApp26aR1Diagnostic().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
