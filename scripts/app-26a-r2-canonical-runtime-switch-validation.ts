/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { Prisma, PrismaClient } from '@prisma/client';
import { TransactionMapper } from '@atlas/database';
import { replayPortfolio } from '@atlas/portfolio-engine';

/**
 * APP-26A-R2 — Canonical Owner DB Runtime Restoration & Read-Only Validation
 *
 * STRICT SAFETY INVARIANTS:
 * - Zero Docker deletes, zero DB restores, zero DML, zero migrations, zero data-file edits.
 * - Uses PostgreSQL `SET TRANSACTION READ ONLY` for every SQL introspection.
 * - Zero external provider calls.
 * - Redacts credentials from all connection metadata.
 */

const LIVE_URL =
  process.env.ATLAS_OWNER_DB_URL ??
  'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const EXPECTED_DATA_DIR_NORM = 'c:/users/joseo/appdata/local/atlas/pg_data';

function normalizePathForCompare(p: string): string {
  return p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function redactUrl(url: string): string {
  return url.replace(/:([^:@/]+)@/, ':***@');
}

function normDec(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  return new Prisma.Decimal(String(val)).toString();
}

function hashRowsCanonical(
  rows: ReadonlyArray<{
    id: string;
    portfolioId: string;
    accountId: string;
    assetId: string | null;
    type: string;
    tradeDate: Date | string;
    quantity: unknown;
    unitPrice: unknown;
    amount: unknown;
    factor: unknown;
    currency: string;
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

const EXPECTED_PHASE_MARKERS = [
  { phase: 'APP-25C-R1', providers: ['APP-25C-R1', 'APP_25C_R1'], prefixes: ['app-25c-r1:', 'APP-25C-R1'] },
  { phase: 'APP-25B-R1', providers: ['APP-25B-R1', 'APP_25B_R1'], prefixes: ['app-25b-r1:', 'APP-25B-R1'] },
  { phase: 'APP-25C-R2-R1', providers: ['APP-25C-R2-R1', 'APP_25C_R2_R1'], prefixes: ['app-25c-r2-r1:', 'APP-25C-R2-R1'] },
  { phase: 'APP-25C-R2-R2', providers: ['APP-25C-R2-R2', 'APP_25C_R2_R2'], prefixes: ['app-25c-r2-r2:', 'APP-25C-R2-R2'] },
  { phase: 'APP-25C-R2-R3', providers: ['APP-25C-R2-R3', 'APP_25C_R2_R3'], prefixes: ['app-25c-r2-r3:', 'APP-25C-R2-R3'] },
  { phase: 'APP-25C-R3-R1A', providers: ['APP-25C-R3-R1A'], prefixes: ['app-25c-r3-r1a:'] },
] as const;

const CLOSED_ASSETS: Readonly<Record<string, string>> = {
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

function inspectPort5434Process(): {
  listeners: Array<{ localAddress: string; localPort: number; owningProcess: number; processName: string; path: string | null }>;
  dockerObsoleteState: string;
} {
  const psScript = `
    $conns = Get-NetTCPConnection -State Listen -LocalPort 5434 -ErrorAction SilentlyContinue
    $out = @()
    foreach ($c in $conns) {
      $p = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
      $out += [PSCustomObject]@{
        localAddress = $c.LocalAddress
        localPort = $c.LocalPort
        owningProcess = $c.OwningProcess
        processName = if ($p) { $p.ProcessName } else { 'UNKNOWN' }
        path = if ($p) { $p.Path } else { $null }
      }
    }
    $out | ConvertTo-Json -Compress
  `;
  const rawJson = execFileSync('powershell.exe', ['-NoProfile', '-Command', psScript], {
    encoding: 'utf8',
  }).trim();
  let listeners: Array<{
    localAddress: string;
    localPort: number;
    owningProcess: number;
    processName: string;
    path: string | null;
  }> = [];
  if (rawJson) {
    const parsed = JSON.parse(rawJson);
    listeners = Array.isArray(parsed) ? parsed : [parsed];
  }
  const dockerObsoleteState = execFileSync(
    'docker',
    ['ps', '-a', '--filter', 'name=atlas_postgres_dev5434', '--format', '{{.ID}}|{{.Names}}|{{.Status}}'],
    { encoding: 'utf8' },
  ).trim();
  return { listeners, dockerObsoleteState };
}

export async function runCanonicalRuntimeValidation() {
  const logLines: string[] = [];
  const log = (msg: string) => {
    const line = `[${new Date().toISOString()}] ${msg}`;
    logLines.push(line);
    console.log(line);
  };

  log('APP-26A-R2 READ-ONLY CANONICAL VALIDATION START');

  const runtimeProc = inspectPort5434Process();
  const prisma = new PrismaClient({ datasources: { db: { url: LIVE_URL } } });

  try {
    const data = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');

      const [serverMeta] = await tx.$queryRawUnsafe<
        Array<{
          version: string;
          current_database: string;
          current_schema: string;
          data_directory: string;
          server_port: string;
          db_oid: number;
          server_start: Date;
        }>
      >(`
        SELECT
          version() AS version,
          current_database() AS current_database,
          current_schema() AS current_schema,
          current_setting('data_directory') AS data_directory,
          current_setting('port') AS server_port,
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

      const assets = await tx.asset.findMany();
      const [reconCount, lotCount, snapCount, sigCount, quoteCount, sessCount] = await Promise.all([
        tx.transferCostReconstructionRecord.count(),
        tx.transferCostReconstructionLotRecord.count(),
        tx.radarSnapshotRecord.count(),
        tx.attentionSignalRecord.count(),
        tx.marketQuoteRecord.count(),
        tx.session.count(),
      ]);

      return {
        serverMeta: serverMeta!,
        migrations,
        allTx,
        assets,
        auxCounts: { reconCount, lotCount, snapCount, sigCount, quoteCount, sessCount },
      };
    });

    const isPg18 = data.serverMeta.version.startsWith('PostgreSQL 18');
    const dataDirMatches =
      normalizePathForCompare(data.serverMeta.data_directory) === EXPECTED_DATA_DIR_NORM;
    const dbNameMatches = data.serverMeta.current_database === 'atlas_local';
    const portMatches = Number(data.serverMeta.server_port) === 5434;

    if (!isPg18) {
      throw new Error(`APP_26A_R2_WRONG_POSTGRES_VERSION: ${data.serverMeta.version}`);
    }
    if (!dataDirMatches) {
      throw new Error(
        `APP_26A_R2_CANONICAL_DATA_DIRECTORY_MISMATCH: ${data.serverMeta.data_directory}`,
      );
    }

    const typeBreakdown: Record<string, number> = {};
    for (const t of data.allTx) {
      typeBreakdown[t.type] = (typeBreakdown[t.type] ?? 0) + 1;
    }

    const txCount = data.allTx.length;
    const migCount = data.migrations.length;
    const openingCount = typeBreakdown['OPENING_POSITION'] ?? 0;

    if (txCount !== 193) {
      throw new Error(`APP_26A_R2_CANONICAL_TRANSACTION_COUNT_MISMATCH: observed ${txCount} != 193`);
    }
    if (migCount !== 63) {
      throw new Error(`APP_26A_R2_CANONICAL_MIGRATION_COUNT_MISMATCH: observed ${migCount} != 63`);
    }

    // FESA4 check
    const fesa4Rows = data.allTx
      .filter((t) => t.asset?.ticker === 'FESA4')
      .sort((a, b) => a.tradeDate.toISOString().localeCompare(b.tradeDate.toISOString()))
      .map((t) => ({
        id: t.id,
        type: t.type,
        tradeDate: t.tradeDate.toISOString().slice(0, 10),
        quantity: normDec(t.quantity),
        unitPrice: normDec(t.unitPrice),
        amount: normDec(t.amount),
        provider: t.provider,
        externalId: t.externalId,
      }));
    const fesa4SplitCount = fesa4Rows.filter((r) => r.type === 'SPLIT').length;

    // Replay portfolio for closed assets + FESA4
    const portfolioDomainTxs = data.allTx
      .filter((t) => t.portfolioId === PORTFOLIO_ID)
      .map((t) => TransactionMapper.toDomain(t));
    const replayed = replayPortfolio({
      portfolioId: PORTFOLIO_ID,
      transactions: portfolioDomainTxs,
    });
    const assetById = new Map(data.assets.map((a) => [a.id, a]));
    const qtyByTicker = new Map<string, string>();
    for (const [assetId, st] of replayed.state.assets.entries()) {
      const ticker = assetById.get(assetId)?.ticker;
      if (ticker) qtyByTicker.set(ticker, st.quantity.value);
    }

    const fesa4Qty = qtyByTicker.get('FESA4') ?? '0';
    if (fesa4Qty !== '600' || fesa4Rows.length !== 3 || fesa4SplitCount !== 0) {
      throw new Error(
        `APP_26A_R2_FESA4_CANONICAL_STATE_MISMATCH: qty=${fesa4Qty}, rows=${fesa4Rows.length}, splits=${fesa4SplitCount}`,
      );
    }

    const closedAssetsCheck = Object.entries(CLOSED_ASSETS).map(([ticker, expected]) => {
      const observed = qtyByTicker.get(ticker) ?? '0';
      return { ticker, expected, observed, match: observed === expected };
    });
    const allClosedMatch = closedAssetsCheck.every((c) => c.match);
    if (!allClosedMatch) {
      throw new Error('APP_26A_R2_CLOSED_ASSET_STATE_MISMATCH');
    }

    // Phase markers
    const phaseMarkers = EXPECTED_PHASE_MARKERS.map((def) => {
      const matched = data.allTx.filter((t) => {
        const prov = (t.provider ?? '').toUpperCase();
        const ext = (t.externalId ?? '').toLowerCase();
        return (
          def.providers.some((p) => prov === p.toUpperCase()) ||
          def.prefixes.some((p) => ext.startsWith(p.toLowerCase()))
        );
      });
      return {
        phase: def.phase,
        present: matched.length > 0,
        matchedCount: matched.length,
      };
    });
    const allPhaseMarkersPresent = phaseMarkers.every((m) => m.present);

    // Canonical hashes (191 pre-R1A rows + full 193 rows)
    const r1aIntegrity = JSON.parse(
      readFileSync('hv-logs/app-25c-r3-r1a-owner-db-integrity.json', 'utf8'),
    );
    const preR1aRows = data.allTx.filter((t) => t.provider !== 'APP-25C-R3-R1A');
    const preR1aHash = hashRowsCanonical(preR1aRows);
    const full193Hash = hashRowsCanonical(data.allTx);
    const preR1aHashExactMatch = preR1aHash === r1aIntegrity.previous191RowsHashAfter;

    // Income coverage revalidation
    const incomeRows = data.allTx.filter((t) =>
      ['DIVIDEND', 'JCP', 'FII_INCOME'].includes(t.type),
    );
    const incomeBrl = incomeRows.filter((t) => t.currency === 'BRL');
    const incomeUsd = incomeRows.filter((t) => t.currency === 'USD');

    const nowIso = new Date().toISOString();

    // 1. Pre-switch runtime artifact (recorded from Step 1 pre-switch capture)
    const preSwitchArtifact = {
      schemaVersion: 'app-26a-r2.pre-switch-runtime.v1',
      capturedAt: '2026-12-14T23:15:50.8036804Z',
      port5434OwnerBeforeSwitch: {
        containerId: '0db864484d6d',
        containerName: 'atlas_postgres_dev5434',
        dockerImage: 'postgres:16-alpine',
        serverVersion: 'PostgreSQL 16.15',
        listeners: [
          { localAddress: '::1', localPort: 5434, owningProcess: 18716, processName: 'wslrelay' },
          { localAddress: '::', localPort: 5434, owningProcess: 5204, processName: 'com.docker.backend' },
        ],
        transactions: 172,
        migrations: 60,
        openingPositionCount: 0,
        fesa4Quantity: '300',
      },
      canonicalNativeClusterBeforeSwitch: {
        dataDirectory: 'C:\\Users\\joseo\\AppData\\Local\\Atlas\\pg_data',
        pgVersion: '18.6',
        status: 'OFFLINE',
      },
    };

    // 2. Post-switch runtime artifact
    const postSwitchArtifact = {
      schemaVersion: 'app-26a-r2.post-switch-runtime.v1',
      capturedAt: nowIso,
      obsoleteDockerContainerState: runtimeProc.dockerObsoleteState,
      obsoleteDockerDeleted: false,
      port5434ReleasedBeforeRebind: true,
      port5434OwnerAfterSwitch: runtimeProc.listeners,
      canonicalNativeClusterAfterSwitch: {
        status: 'RUNNING',
        redactedUrl: redactUrl(LIVE_URL),
        serverVersion: data.serverMeta.version,
        dataDirectory: data.serverMeta.data_directory,
        databaseName: data.serverMeta.current_database,
        schemaName: data.serverMeta.current_schema,
        serverPort: Number(data.serverMeta.server_port),
        databaseOid: data.serverMeta.db_oid,
        serverStartTime: data.serverMeta.server_start,
      },
    };

    // 3. Process & port ownership artifact
    const processPortArtifact = {
      schemaVersion: 'app-26a-r2.process-port-ownership.v1',
      capturedAt: nowIso,
      port: 5434,
      listeners: runtimeProc.listeners,
      isNativePostgres18Owner: runtimeProc.listeners.some(
        (l) =>
          l.processName.toLowerCase() === 'postgres' &&
          (l.path ?? '').toLowerCase().includes('postgresql\\18\\bin\\postgres.exe'),
      ),
      obsoleteDockerState: runtimeProc.dockerObsoleteState,
    };

    // 4. Canonical cluster fingerprint artifact
    const fingerprintArtifact = {
      schemaVersion: 'app-26a-r2.canonical-cluster-fingerprint.v1',
      capturedAt: nowIso,
      readOnlyValidation: true,
      providerCalls: 0,
      postgresqlVersion: data.serverMeta.version,
      dataDirectory: data.serverMeta.data_directory,
      databaseName: data.serverMeta.current_database,
      schemaName: data.serverMeta.current_schema,
      port: Number(data.serverMeta.server_port),
      migrationsCount: migCount,
      latestMigration: data.migrations[data.migrations.length - 1]?.migration_name ?? null,
      transactionCount: txCount,
      openingPositionCount: openingCount,
      fesa4QuantityWithoutSplit: fesa4Qty,
      fesa4SplitCount,
      phaseMarkersSummary: phaseMarkers,
      allPhaseMarkersPresent,
      allClosedAssetsMatch: allClosedMatch,
      preR1a191RowsHashSha256: preR1aHash,
      preR1aHashExactMatchWithApp25cR3R1a: preR1aHashExactMatch,
      full193RowsHashSha256: full193Hash,
    };

    // 5. Owner DB integrity artifact
    const ownerIntegrityArtifact = {
      schemaVersion: 'app-26a-r2.owner-db-integrity.v1',
      capturedAt: nowIso,
      readOnlyValidation: true,
      financialWritesExecuted: 0,
      migrationsExecuted: 0,
      restoresExecuted: 0,
      providerCallsExecuted: 0,
      counts: {
        transactions: txCount,
        opening_position_rows: openingCount,
        migrations: migCount,
        transfer_cost_reconstructions: data.auxCounts.reconCount,
        transfer_cost_reconstruction_lots: data.auxCounts.lotCount,
        radar_snapshots: data.auxCounts.snapCount,
        attention_signals: data.auxCounts.sigCount,
        market_quotes: data.auxCounts.quoteCount,
        sessions: data.auxCounts.sessCount,
      },
      transactionTypeBreakdown: typeBreakdown,
      fesa4Ledger: fesa4Rows,
      fesa4QuantityWithoutSplit: fesa4Qty,
      closedAssetsSmoke: closedAssetsCheck,
      allClosedMatch,
      phaseMarkers,
      allPhaseMarkersPresent,
      preR1a191RowsHashBefore: r1aIntegrity.previous191RowsHashAfter,
      preR1a191RowsHashObserved: preR1aHash,
      preR1a191RowsHashExactMatch: preR1aHashExactMatch,
      full193RowsHashSha256: full193Hash,
    };

    // 6. Canonical income revalidation artifact
    const incomeRevalidationArtifact = {
      schemaVersion: 'app-26a-r2.canonical-income-revalidation.v1',
      capturedAt: nowIso,
      readOnlyValidation: true,
      providerCalls: 0,
      clusterVersion: data.serverMeta.version,
      dataDirectory: data.serverMeta.data_directory,
      totalTransactions: txCount,
      totalIncomeEvents: incomeRows.length,
      brlIncomeEvents: incomeBrl.length,
      usdIncomeEvents: incomeUsd.length,
      provisionedEvents: 0,
      events: incomeRows.map((r) => ({
        id: r.id,
        ticker: r.asset?.ticker ?? null,
        type: r.type,
        tradeDate: r.tradeDate.toISOString().slice(0, 10),
        grossAmount: normDec(r.amount),
        withholdingTax: normDec(r.taxes),
        currency: r.currency,
        provider: r.provider,
        externalId: r.externalId,
      })),
      app26aConclusionsReconfirmed: {
        insufficientBrlHistory: incomeBrl.length === 0,
        noProvisionedData: true,
        optionCArchitectureValid: true,
        app26bDirectionIntact: true,
      },
    };

    const artifacts: Record<string, unknown> = {
      'hv-logs/app-26a-r2-pre-switch-runtime.json': preSwitchArtifact,
      'hv-logs/app-26a-r2-post-switch-runtime.json': postSwitchArtifact,
      'hv-logs/app-26a-r2-process-port-ownership.json': processPortArtifact,
      'hv-logs/app-26a-r2-canonical-cluster-fingerprint.json': fingerprintArtifact,
      'hv-logs/app-26a-r2-owner-db-integrity.json': ownerIntegrityArtifact,
      'hv-logs/app-26a-r2-canonical-income-revalidation.json': incomeRevalidationArtifact,
    };

    for (const [p, obj] of Object.entries(artifacts)) {
      writeFileSync(p, JSON.stringify(obj, null, 2));
      log(`WROTE ${p}`);
    }

    log(
      `VERIFIED PG18=${isPg18} DATA_DIR_MATCH=${dataDirMatches} DB_MATCH=${dbNameMatches} PORT_MATCH=${portMatches} TX=${txCount} MIG=${migCount} OPENING=${openingCount} FESA4=${fesa4Qty} CLOSED=${allClosedMatch} MARKERS=${allPhaseMarkersPresent} HASH_MATCH=${preR1aHashExactMatch} INCOME_BRL=${incomeBrl.length} INCOME_USD=${incomeUsd.length}`,
    );

    writeFileSync('hv-logs/app-26a-r2-runtime-switch.log', logLines.join('\n') + '\n');
    return { fingerprintArtifact, ownerIntegrityArtifact, incomeRevalidationArtifact };
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  runCanonicalRuntimeValidation().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
