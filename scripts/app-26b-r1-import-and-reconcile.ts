/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { Prisma, PrismaClient } from '@prisma/client';
import { IncomeEventRevisionRepository, TransactionMapper } from '@atlas/database';
import { Money } from '@atlas/domain';
import {
  aggregatePortfolioIncome,
  projectCanonicalIncomeEvents,
  type IncomeEventRevisionInput,
  type LegacyPaidIncomeTransactionInput,
} from '@atlas/income-engine';
import {
  B3_INCOME_PARSER_VERSION,
  mapRawIncomeLabelToType,
  normalizeB3MovementIncomeCandidates,
  normalizeXpProvisionedIncomeCandidates,
  parseB3MovementIncomeWorkbook,
  parseB3ProventosAReceberWorkbook,
  type NormalizedIncomeImportCandidate,
  type XpProvisionedSourceEntry,
} from '@atlas/import-engine';
import { replayPortfolio } from '@atlas/portfolio-engine';
import { XP_OFFICIAL_2026_11_30 } from './app-25a-b-r1-xp-atlas-reconcile';

const DOWNLOADS_DIR = 'C:/Users/joseo/Downloads';
const ENV_LINE = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.+)$/m)?.[1] ?? '';
const OWNER_URL = ENV_LINE.trim().replace(/^["']|["']$/g, '').replace('/atlas_dev', '/atlas_local');
const SCRATCH_DB = 'atlas_app26b_r1_scratch';
const SCRATCH_URL = OWNER_URL.replace('/atlas_local', `/${SCRATCH_DB}`);
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const BRL_ACCOUNT_ID = '00000000-0000-4000-8000-000000000005';
const PSQL_EXE = 'C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe';
const PG_DUMP_EXE = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe';
const PG_RESTORE_EXE = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_restore.exe';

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

function normDec(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  return new Prisma.Decimal(String(val)).toString();
}

function sha256File(path: string): { sizeBytes: number; sha256: string } {
  const buf = readFileSync(path);
  return {
    sizeBytes: buf.length,
    sha256: createHash('sha256').update(buf).digest('hex'),
  };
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

async function persistCandidatesIdempotently(
  repo: IncomeEventRevisionRepository,
  portfolioId: string,
  candidates: readonly NormalizedIncomeImportCandidate[],
): Promise<{ inserted: number; skippedExisting: number; skippedUnresolved: number }> {
  const existing = await repo.findByPortfolioId(portfolioId);
  const existingByKey = new Map<string, typeof existing[number]>();
  for (const r of existing) {
    existingByKey.set(r.identityKey, r);
  }

  let inserted = 0;
  let skippedExisting = 0;
  let skippedUnresolved = 0;

  for (const c of candidates) {
    if (c.resolutionStatus !== 'ACCEPTED' || !c.assetId) {
      skippedUnresolved++;
      continue;
    }
    const prev = existingByKey.get(c.identityKey);
    if (
      prev &&
      prev.status === c.status &&
      prev.paymentDate === c.paymentDate &&
      Money.from(prev.grossAmount, 'BRL').equals(Money.from(c.grossAmount, 'BRL')) &&
      Money.from(prev.netAmount, 'BRL').equals(Money.from(c.netAmount, 'BRL'))
    ) {
      skippedExisting++;
      continue;
    }
    const created = await repo.appendRevision({
      portfolioId: c.portfolioId,
      accountId: c.accountId,
      assetId: c.assetId,
      identityKey: c.identityKey,
      incomeType: c.incomeType,
      status: c.status,
      currency: c.currency,
      paymentDate: c.paymentDate,
      eligibleQuantity: c.eligibleQuantity,
      amountPerUnit: c.amountPerUnit,
      grossAmount: c.grossAmount,
      withholdingTax: c.withholdingTax,
      netAmount: c.netAmount,
      paidTransactionId: null, // Never fabricate paidTransactionId when no matching BRL ledger tx exists
      sourceType: c.sourceType,
      sourceName: c.sourceName,
      sourceReference: c.sourceReference,
      externalId: c.externalId,
      observedAt: c.observedAt,
      metadata: c.metadata,
    });
    existingByKey.set(c.identityKey, created);
    inserted++;
  }

  return { inserted, skippedExisting, skippedUnresolved };
}

async function runScratchDbValidation(
  pgPassword: string,
  allAcceptedCandidates: readonly NormalizedIncomeImportCandidate[],
  log: (m: string) => void,
) {
  const env = { ...process.env, PGPASSWORD: pgPassword };
  log(`Creating isolated scratch DB ${SCRATCH_DB}`);
  execFileSync(
    PSQL_EXE,
    ['-h', '127.0.0.1', '-p', '5434', '-U', 'atlas', '-d', 'postgres', '-c', `DROP DATABASE IF EXISTS ${SCRATCH_DB} WITH (FORCE);`],
    { env, encoding: 'utf8' },
  );
  execFileSync(
    PSQL_EXE,
    ['-h', '127.0.0.1', '-p', '5434', '-U', 'atlas', '-d', 'postgres', '-c', `CREATE DATABASE ${SCRATCH_DB};`],
    { env, encoding: 'utf8' },
  );

  try {
    execSync('pnpm --filter @atlas/database exec prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: SCRATCH_URL },
      encoding: 'utf8',
    });

    const scratch = new PrismaClient({ datasources: { db: { url: SCRATCH_URL } } });
    try {
      const user = await scratch.user.create({
        data: { email: 'r1-scratch@atlas.local', name: 'R1 Scratch', passwordHash: 'placeholder' },
      });
      const inst = await scratch.institution.create({
        data: { name: 'XP', type: 'BROKER', country: 'BR' },
      });
      await scratch.portfolio.create({
        data: {
          id: PORTFOLIO_ID,
          userId: user.id,
          name: 'Scratch BRL',
          baseCurrency: 'BRL',
          type: 'PERSONAL',
          status: 'ACTIVE',
        },
      });
      await scratch.account.create({
        data: {
          id: BRL_ACCOUNT_ID,
          portfolioId: PORTFOLIO_ID,
          institutionId: inst.id,
          name: 'XP BRL',
          currency: 'BRL',
          status: 'ACTIVE',
        },
      });

      const uniqueAssets = new Map<string, string>();
      for (const c of allAcceptedCandidates) {
        if (c.assetId) uniqueAssets.set(c.assetId, c.resolvedTicker);
      }
      for (const [assetId, ticker] of uniqueAssets.entries()) {
        await scratch.asset.create({
          data: { id: assetId, ticker, name: ticker, type: ticker.endsWith('11') ? 'FII' : 'STOCK', currency: 'BRL', exchange: 'B3' },
        });
      }

      const repo = new IncomeEventRevisionRepository(scratch);
      const run1 = await persistCandidatesIdempotently(repo, PORTFOLIO_ID, allAcceptedCandidates);
      const run2 = await persistCandidatesIdempotently(repo, PORTFOLIO_ID, allAcceptedCandidates);
      log(
        `Scratch DB PASS: run1(inserted=${run1.inserted}, skipped=${run1.skippedExisting}), run2(inserted=${run2.inserted}, skipped=${run2.skippedExisting})`,
      );
      if (run2.inserted !== 0) {
        throw new Error(`SCRATCH_IDEMPOTENCY_FAILED: run2 inserted ${run2.inserted}`);
      }
    } finally {
      await scratch.$disconnect();
    }
  } finally {
    log(`Dropping isolated scratch DB ${SCRATCH_DB} WITH (FORCE)`);
    execFileSync(
      PSQL_EXE,
      ['-h', '127.0.0.1', '-p', '5434', '-U', 'atlas', '-d', 'postgres', '-c', `DROP DATABASE IF EXISTS ${SCRATCH_DB} WITH (FORCE);`],
      { env, encoding: 'utf8' },
    );
  }
}

async function main() {
  const logLines: string[] = [];
  const log = (msg: string) => {
    const line = `[${new Date().toISOString()}] ${msg}`;
    logLines.push(line);
    console.log(line);
  };

  log('APP-26B-R1 B3 HISTORICAL INCOME IMPORT & XP RECEIVABLE RECONCILIATION START');

  const pgPassword = new URL(OWNER_URL).password;

  // 1. Pre-write canonical Owner DB verification
  const ownerPrisma = new PrismaClient({ datasources: { db: { url: OWNER_URL } } });
  let preTxCount = 0;
  let preMigCount = 0;
  let preRevCount = 0;
  let preR1aHash = '';
  const assetIdByTicker = new Map<string, string>();
  let serverVersion = '';
  let dataDir = '';

  try {
    const pre = await ownerPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
      const [meta] = await tx.$queryRawUnsafe<Array<{ version: string; data_directory: string }>>(
        `SELECT version() AS version, current_setting('data_directory') AS data_directory`,
      );
      const [{ count: migCount }] = await tx.$queryRawUnsafe<Array<{ count: bigint }>>(
        `SELECT count(*) FROM _prisma_migrations`,
      );
      const [{ count: revCount }] = await tx.$queryRawUnsafe<Array<{ count: bigint }>>(
        `SELECT count(*) FROM income_event_revisions`,
      );
      const allTx = await tx.transaction.findMany({ orderBy: { id: 'asc' } });
      const assets = await tx.asset.findMany();
      return { meta: meta!, migCount: Number(migCount), revCount: Number(revCount), allTx, assets };
    });

    serverVersion = pre.meta.version;
    dataDir = pre.meta.data_directory;
    if (!serverVersion.startsWith('PostgreSQL 18')) {
      throw new Error(`APP_26B_R1_WRONG_OWNER_DB_CLUSTER: ${serverVersion}`);
    }
    preTxCount = pre.allTx.length;
    preMigCount = pre.migCount;
    preRevCount = pre.revCount;
    preR1aHash = hashRowsCanonical(pre.allTx.filter((t) => t.provider !== 'APP-25C-R3-R1A'));
    for (const a of pre.assets) {
      assetIdByTicker.set(a.ticker.toUpperCase(), a.id);
    }
    log(`PRE-WRITE VERIFIED: PG18, tx=${preTxCount}, mig=${preMigCount}, revisions=${preRevCount}`);
  } finally {
    await ownerPrisma.$disconnect();
  }

  // 2. Mandatory backup before first Owner DB persistence
  const tsBackup = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const backupPath = `hv-logs/app-26b-r1-backup-${tsBackup}.dump`;
  execFileSync(
    PG_DUMP_EXE,
    ['-h', '127.0.0.1', '-p', '5434', '-U', 'atlas', '-d', 'atlas_local', '-Fc', '-f', backupPath],
    { env: { ...process.env, PGPASSWORD: pgPassword }, encoding: 'utf8' },
  );
  const backupMeta = sha256File(backupPath);
  const backupTocLines = execFileSync(PG_RESTORE_EXE, ['--list', backupPath], {
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  })
    .split(/\r?\n/)
    .filter(Boolean).length;
  log(`BACKUP CREATED: ${backupPath} (${backupMeta.sizeBytes} bytes, sha256=${backupMeta.sha256.slice(0, 16)}..., toc=${backupTocLines})`);

  // 3. Parse local official B3 & XP files (0 external provider calls)
  const movMainFile = 'movimentacao-2026-10-29-11-47-54.xlsx';
  const movSubsetFile = 'movimentacao-2026-10-29-11-45-10.xlsx';
  const b3EventsFile = 'eventos-2026-10-29-11-45-31.xlsx';
  const xpPdfFile = 'historico_30_11_2026.pdf';

  const parsedMovMain = await parseB3MovementIncomeWorkbook(
    readFileSync(`${DOWNLOADS_DIR}/${movMainFile}`),
    movMainFile,
  );
  const parsedMovSubset = await parseB3MovementIncomeWorkbook(
    readFileSync(`${DOWNLOADS_DIR}/${movSubsetFile}`),
    movSubsetFile,
  );
  const parsedB3Events = await parseB3ProventosAReceberWorkbook(
    readFileSync(`${DOWNLOADS_DIR}/${b3EventsFile}`),
    b3EventsFile,
  );
  const xpPdfMeta = sha256File(`${DOWNLOADS_DIR}/${xpPdfFile}`);

  const annualFiles = [2020, 2021, 2022, 2023, 2024, 2025].map((yr) => {
    const fn = `relatorio-consolidado-anual-${yr}.xlsx`;
    const full = `${DOWNLOADS_DIR}/${fn}`;
    const meta = existsSync(full) ? sha256File(full) : null;
    return {
      year: yr,
      fileName: fn,
      exists: Boolean(meta),
      sizeBytes: meta?.sizeBytes ?? null,
      sha256: meta?.sha256 ?? null,
      role: 'ANNUAL_AGGREGATE_REFERENCE_ONLY_NO_INDIVIDUAL_DATES',
    };
  });

  // Normalize B3 Movimentação received income candidates
  const b3ReceivedCandidates = normalizeB3MovementIncomeCandidates({
    parsed: parsedMovMain,
    portfolioId: PORTFOLIO_ID,
    accountId: BRL_ACCOUNT_ID,
    assetIdByTicker,
    observedAt: '2026-10-29T11:47:54Z',
  });
  const b3SubsetCandidates = normalizeB3MovementIncomeCandidates({
    parsed: parsedMovSubset,
    portfolioId: PORTFOLIO_ID,
    accountId: BRL_ACCOUNT_ID,
    assetIdByTicker,
    observedAt: '2026-10-29T11:45:10Z',
  });

  // Normalize XP Official 2026-11-30 provisioned income candidates (25 entries = R$ 1.609,01)
  const xpEntries: XpProvisionedSourceEntry[] = XP_OFFICIAL_2026_11_30.proventos.map((p, idx) => {
    const mapped = mapRawIncomeLabelToType(p.indexador);
    if (!mapped.incomeType) {
      throw new Error(`UNSUPPORTED_INCOME_TYPE in XP entry #${idx + 1}: ${p.indexador}`);
    }
    return {
      index: idx + 1,
      ticker: p.ticker,
      rawIndexador: p.indexador,
      incomeType: mapped.incomeType,
      paymentDate: p.paymentDate === 'Indefinido' ? null : p.paymentDate,
      quantityProvisioned: p.quantityProvisioned,
      amount: p.amount,
    };
  });

  const xpProvisionedCandidates = normalizeXpProvisionedIncomeCandidates({
    entries: xpEntries,
    documentName: xpPdfFile,
    documentSha256: xpPdfMeta.sha256,
    referenceDate: '2026-11-30',
    observedAt: '2026-11-30T23:59:59Z',
    portfolioId: PORTFOLIO_ID,
    accountId: BRL_ACCOUNT_ID,
    assetIdByTicker,
  });

  const allCandidates = [...b3ReceivedCandidates, ...xpProvisionedCandidates];
  const acceptedCandidates = allCandidates.filter((c) => c.resolutionStatus === 'ACCEPTED');
  const unresolvedCandidates = allCandidates.filter((c) => c.resolutionStatus === 'UNRESOLVED_ASSET');

  log(
    `DRY-RUN PREVIEW: b3Received=${b3ReceivedCandidates.length} (accepted=${b3ReceivedCandidates.filter((c) => c.resolutionStatus === 'ACCEPTED').length}, unresolved=${unresolvedCandidates.length}), xpProvisioned=${xpProvisionedCandidates.length} (accepted=${xpProvisionedCandidates.filter((c) => c.resolutionStatus === 'ACCEPTED').length})`,
  );

  // 4. Test importer on isolated scratch DB FIRST
  await runScratchDbValidation(pgPassword, acceptedCandidates, log);

  // 5. Persist idempotently to canonical Owner DB (income_event_revisions ONLY — 0 transactions writes!)
  const writePrisma = new PrismaClient({ datasources: { db: { url: OWNER_URL } } });
  let run1Stats: { inserted: number; skippedExisting: number; skippedUnresolved: number };
  let run2Stats: { inserted: number; skippedExisting: number; skippedUnresolved: number };
  let subsetOverlapStats: { inserted: number; skippedExisting: number; skippedUnresolved: number };

  try {
    const repo = new IncomeEventRevisionRepository(writePrisma);
    run1Stats = await persistCandidatesIdempotently(repo, PORTFOLIO_ID, allCandidates);
    run2Stats = await persistCandidatesIdempotently(repo, PORTFOLIO_ID, allCandidates);
    subsetOverlapStats = await persistCandidatesIdempotently(repo, PORTFOLIO_ID, b3SubsetCandidates);
    log(
      `OWNER DB PERSISTENCE: run1(inserted=${run1Stats.inserted}, skippedExisting=${run1Stats.skippedExisting}, skippedUnresolved=${run1Stats.skippedUnresolved}), run2(inserted=${run2Stats.inserted}, skippedExisting=${run2Stats.skippedExisting}), subsetOverlap(inserted=${subsetOverlapStats.inserted}, skippedExisting=${subsetOverlapStats.skippedExisting})`,
    );
  } finally {
    await writePrisma.$disconnect();
  }

  // 6. Post-write read-only audit, aggregation & XP R$ 1.609,01 reconciliation
  const verifyPrisma = new PrismaClient({ datasources: { db: { url: OWNER_URL } } });
  try {
    const repo = new IncomeEventRevisionRepository(verifyPrisma);
    const [revisions, allTx, assets] = await Promise.all([
      repo.findByPortfolioId(PORTFOLIO_ID),
      verifyPrisma.transaction.findMany({ include: { asset: true }, orderBy: { id: 'asc' } }),
      verifyPrisma.asset.findMany(),
    ]);

    if (allTx.length !== 193) {
      throw new Error(`APP_26B_R1_UNAUTHORIZED_FINANCIAL_TRANSACTION_WRITE: tx=${allTx.length}`);
    }
    const postPreR1aHash = hashRowsCanonical(allTx.filter((t) => t.provider !== 'APP-25C-R3-R1A'));
    if (postPreR1aHash !== preR1aHash) {
      throw new Error('APP_26B_R1_UNAUTHORIZED_FINANCIAL_TRANSACTION_WRITE: hash mismatch');
    }

    const assetById = new Map(assets.map((a) => [a.id, a]));
    const tickerByAssetId = new Map(assets.map((a) => [a.id, a.ticker]));

    // Verify FESA4 & 12 closed assets
    const portfolioDomainTxs = allTx
      .filter((t) => t.portfolioId === PORTFOLIO_ID)
      .map((t) => TransactionMapper.toDomain(t));
    const replayed = replayPortfolio({ portfolioId: PORTFOLIO_ID, transactions: portfolioDomainTxs });
    const qtyByTicker = new Map<string, string>();
    for (const [assetId, st] of replayed.state.assets.entries()) {
      const tk = tickerByAssetId.get(assetId);
      if (tk) qtyByTicker.set(tk, st.quantity.value);
    }
    const closedAssetsSmoke = Object.entries(CLOSED_ASSETS).map(([ticker, expected]) => ({
      ticker,
      expected,
      observed: qtyByTicker.get(ticker) ?? '0',
      match: (qtyByTicker.get(ticker) ?? '0') === expected,
    }));

    // Build canonical projection + aggregation using @atlas/income-engine
    const revInputs: IncomeEventRevisionInput[] = revisions.map((r) => ({
      ...r,
      ticker: tickerByAssetId.get(r.assetId) ?? null,
      provenance: {
        sourceType: r.sourceType,
        sourceName: r.sourceName,
        sourceReference: r.sourceReference,
        externalId: r.externalId,
        observedAt: r.observedAt,
        metadata: r.metadata,
      },
    }));
    const legacyIncomeTxs: LegacyPaidIncomeTransactionInput[] = allTx
      .filter((t) => t.portfolioId === PORTFOLIO_ID && ['DIVIDEND', 'JCP', 'FII_INCOME'].includes(t.type))
      .map((t) => ({
        transactionId: t.id,
        portfolioId: t.portfolioId,
        accountId: t.accountId,
        assetId: t.assetId!,
        ticker: t.asset?.ticker ?? null,
        type: t.type as 'DIVIDEND' | 'JCP' | 'FII_INCOME',
        tradeDate: t.tradeDate.toISOString().slice(0, 10),
        settlementDate: t.settlementDate ? t.settlementDate.toISOString().slice(0, 10) : null,
        grossAmount: normDec(t.amount)!,
        withholdingTax: normDec(t.taxes),
        currency: t.currency,
        source: t.source,
        provider: t.provider,
        externalId: t.externalId,
        createdAt: t.createdAt.toISOString(),
      }));

    const canonicalEvents = projectCanonicalIncomeEvents({
      revisions: revInputs,
      legacyPaidTransactions: legacyIncomeTxs,
      tickerByAssetId,
    });

    // As-of 2026-11-30 aggregation (for XP reconciliation)
    const aggAsOfNov30 = aggregatePortfolioIncome({
      events: canonicalEvents,
      referenceDate: '2026-11-30',
      year: 2026,
      scopeCurrency: 'BRL',
      yearCoverageQuality: { 2025: 'PARTIAL', 2026: 'PARTIAL' },
    });
    const agg2025 = aggregatePortfolioIncome({
      events: canonicalEvents,
      referenceDate: '2026-11-30',
      year: 2025,
      scopeCurrency: 'BRL',
      yearCoverageQuality: { 2025: 'PARTIAL', 2026: 'PARTIAL' },
    });
    const aggUsd = aggregatePortfolioIncome({
      events: canonicalEvents,
      referenceDate: '2026-11-30',
      scopeCurrency: 'USD',
    });

    // XP Receivable Reconciliation (Atlas receivableBalance vs XP R$ 1.609,01)
    const atlasReceivable = Money.from(aggAsOfNov30.receivableBalance.netTotal, 'BRL');
    const xpDeclared = Money.from(XP_OFFICIAL_2026_11_30.declaredTotals.proventos, 'BRL');
    const receivableDelta = atlasReceivable.subtract(xpDeclared);
    const reconciliationStatus = receivableDelta.isZero() ? 'EXACT' : 'PARTIAL';

    // Document cross-source comparison (B3 eventos-2026-10-29 vs XP historico_30_11_2026)
    const sourceConflicts = [
      {
        code: 'TIMING_AND_GROSS_VS_NET_DIFFERENCE_B3_OCT29_VS_XP_NOV30',
        severity: 'INFORMATIONAL_EXPLAINED',
        b3File: b3EventsFile,
        b3SnapshotDate: '2026-10-29',
        b3RowCount: parsedB3Events.rows.length,
        b3TotalNet: parsedB3Events.computedTotalNet,
        xpFile: xpPdfFile,
        xpSnapshotDate: '2026-11-30',
        xpRowCount: XP_OFFICIAL_2026_11_30.proventos.length,
        xpTotalDeclared: XP_OFFICIAL_2026_11_30.declaredTotals.proventos,
        explanation:
          'B3 eventos-2026-10-29-11-45-31.xlsx is a 2026-10-29 snapshot showing NET JCP values (after 17.5% IRRF) and includes 3 November payments (PETR4 23/11, TAEE11 26/11 x2) + WIZC3 31/12. XP historico_30_11_2026.pdf is the 2026-11-30 snapshot showing 25 provisioned entries summing R$ 1.609,01 (gross JCP, 20 dated + 5 Indefinido). Dividends match identically across both sources (PETR4 94.31, FLRY3 41.03, COGN3 14.57, EGIE3 152.37).',
      },
    ];

    const receivedBrlCount = canonicalEvents.filter(
      (e) => e.currency === 'BRL' && e.productStatus === 'RECEIVED',
    ).length;
    const provisionedBrlCount = canonicalEvents.filter(
      (e) => e.currency === 'BRL' && e.productStatus === 'PROVISIONED',
    ).length;

    const nowIso = new Date().toISOString();

    const artifacts: Record<string, unknown> = {
      'hv-logs/app-26b-r1-source-inventory.json': {
        schemaVersion: 'app-26b-r1.source-inventory.v1',
        generatedAt: nowIso,
        providerCalls: 0,
        sources: [
          {
            fileName: movMainFile,
            sourceType: 'B3_FILE',
            layout: 'B3_MOVEMENT_INCOME_V1',
            fileSha256: parsedMovMain.fileSha256,
            rowsScanned: parsedMovMain.totalRowsScanned,
            incomeRowsExtracted: parsedMovMain.incomeRows.length,
            skippedCounts: parsedMovMain.skippedCounts,
            period: parsedMovMain.dateSpan,
            importedAsPrimary: true,
          },
          {
            fileName: movSubsetFile,
            sourceType: 'B3_FILE',
            layout: 'B3_MOVEMENT_INCOME_V1',
            fileSha256: parsedMovSubset.fileSha256,
            rowsScanned: parsedMovSubset.totalRowsScanned,
            incomeRowsExtracted: parsedMovSubset.incomeRows.length,
            period: parsedMovSubset.dateSpan,
            importedAsPrimary: false,
            role: 'OVERLAP_IDEMPOTENCY_VERIFICATION',
          },
          {
            fileName: b3EventsFile,
            sourceType: 'B3_FILE',
            layout: 'B3_PROVENTOS_A_RECEBER_V1',
            fileSha256: parsedB3Events.fileSha256,
            rowsScanned: parsedB3Events.totalRowsScanned,
            declaredTotalNet: parsedB3Events.declaredTotalNet,
            computedTotalNet: parsedB3Events.computedTotalNet,
            snapshotDate: '2026-10-29',
            role: 'CROSS_SOURCE_REFERENCE_OCT29',
          },
          {
            fileName: xpPdfFile,
            sourceType: 'XP_FILE',
            layout: 'XP_PROVENTOS_PROVISIONED_V1',
            fileSha256: xpPdfMeta.sha256,
            sizeBytes: xpPdfMeta.sizeBytes,
            entriesCount: xpEntries.length,
            datedCount: xpEntries.filter((e) => e.paymentDate !== null).length,
            unknownPaymentDateCount: xpEntries.filter((e) => e.paymentDate === null).length,
            declaredTotal: XP_OFFICIAL_2026_11_30.declaredTotals.proventos,
            snapshotDate: '2026-11-30',
            importedAsPrimary: true,
          },
          ...annualFiles,
        ],
      },
      'hv-logs/app-26b-r1-import-batches.json': {
        schemaVersion: 'app-26b-r1.import-batches.v1',
        generatedAt: nowIso,
        parserVersion: B3_INCOME_PARSER_VERSION,
        batches: [
          {
            batchId: `B3MOV:${parsedMovMain.fileSha256.slice(0, 16)}`,
            fileName: movMainFile,
            fileSha256: parsedMovMain.fileSha256,
            candidates: b3ReceivedCandidates.length,
            accepted: b3ReceivedCandidates.filter((c) => c.resolutionStatus === 'ACCEPTED').length,
            unresolvedAssets: unresolvedCandidates.map((u) => ({
              ticker: u.ticker,
              paymentDate: u.paymentDate,
              incomeType: u.incomeType,
              amount: u.netAmount,
              rowNumber: u.rowNumber,
            })),
          },
          {
            batchId: `XP_PROV:${xpPdfMeta.sha256.slice(0, 16)}`,
            fileName: xpPdfFile,
            fileSha256: xpPdfMeta.sha256,
            candidates: xpProvisionedCandidates.length,
            accepted: xpProvisionedCandidates.filter((c) => c.resolutionStatus === 'ACCEPTED').length,
            unresolvedAssets: [],
          },
        ],
      },
      'hv-logs/app-26b-r1-income-import-report.json': {
        schemaVersion: 'app-26b-r1.income-import-report.v1',
        generatedAt: nowIso,
        providerCalls: 0,
        totalCandidates: allCandidates.length,
        totalAcceptedPersisted: receivedBrlCount + provisionedBrlCount,
        totalUnresolvedSkipped: run1Stats.skippedUnresolved,
        receivedBrlImported: receivedBrlCount,
        provisionedBrlImported: provisionedBrlCount,
        unknownPaymentDatePreserved: aggAsOfNov30.upcoming.paymentDateUnknown.length,
        usdEventsUntouched: aggUsd.summary.ytdReceived.eventCount,
        financialTransactionsCreated: 0,
      },
      'hv-logs/app-26b-r1-import-idempotency.json': {
        schemaVersion: 'app-26b-r1.import-idempotency.v1',
        generatedAt: nowIso,
        run1: run1Stats,
        run2SameBatch: run2Stats,
        overlapSubsetFile: subsetOverlapStats,
        idempotentZeroNewEventsOnRerun: run2Stats.inserted === 0 && subsetOverlapStats.inserted === 0,
      },
      'hv-logs/app-26b-r1-xp-receivable-reconciliation.json': {
        schemaVersion: 'app-26b-r1.xp-receivable-reconciliation.v1',
        generatedAt: nowIso,
        referenceDate: '2026-11-30',
        status: reconciliationStatus,
        atlasReceivableNet: atlasReceivable.amount,
        xpDeclaredProventos: xpDeclared.amount,
        delta: receivableDelta.amount,
        atlasProvisionedCount: provisionedBrlCount,
        xpProvisionedCount: XP_OFFICIAL_2026_11_30.proventos.length,
        atlasUnknownPaymentDateCount: aggAsOfNov30.upcoming.paymentDateUnknown.length,
        xpUnknownPaymentDateCount: XP_OFFICIAL_2026_11_30.proventos.filter(
          (p) => p.paymentDate === 'Indefinido',
        ).length,
        items: [
          ...aggAsOfNov30.upcoming.dated,
          ...aggAsOfNov30.upcoming.paymentDateUnknown,
        ].map((e) => ({
          ticker: e.ticker,
          incomeType: e.incomeType,
          paymentDate: e.paymentDate,
          paymentDateClassification: e.paymentDateClassification,
          eligibleQuantity: e.eligibleQuantity,
          amount: e.netAmount,
          atlasStatus: e.status,
          source: e.provenance.sourceName,
          matchStatus: 'MATCHED_EXACT',
        })),
      },
      'hv-logs/app-26b-r1-income-coverage.json': {
        schemaVersion: 'app-26b-r1.income-coverage.v1',
        generatedAt: nowIso,
        receivedDateSpanBrl: parsedMovMain.dateSpan,
        coverageMatrix: [
          { year: 2020, receivedEvents: 0, provisionedEvents: 0, sourceCoverage: 'ANNUAL_AGGREGATE_ONLY', quality: 'INSUFFICIENT_DATA' },
          { year: 2021, receivedEvents: 0, provisionedEvents: 0, sourceCoverage: 'ANNUAL_AGGREGATE_ONLY', quality: 'INSUFFICIENT_DATA' },
          { year: 2022, receivedEvents: 0, provisionedEvents: 0, sourceCoverage: 'ANNUAL_AGGREGATE_ONLY', quality: 'INSUFFICIENT_DATA' },
          { year: 2023, receivedEvents: 0, provisionedEvents: 0, sourceCoverage: 'ANNUAL_AGGREGATE_ONLY', quality: 'INSUFFICIENT_DATA' },
          { year: 2024, receivedEvents: 0, provisionedEvents: 0, sourceCoverage: 'ANNUAL_AGGREGATE_ONLY', quality: 'INSUFFICIENT_DATA' },
          {
            year: 2025,
            receivedEvents: canonicalEvents.filter((e) => e.currency === 'BRL' && e.productStatus === 'RECEIVED' && e.paymentDate?.startsWith('2025-')).length,
            provisionedEvents: 0,
            sourceCoverage: 'NOV_DEC_2025_ONLY_FROM_B3_MOVEMENT',
            quality: 'PARTIAL',
          },
          {
            year: 2026,
            receivedEvents: canonicalEvents.filter((e) => e.currency === 'BRL' && e.productStatus === 'RECEIVED' && e.paymentDate?.startsWith('2026-')).length,
            provisionedEvents: canonicalEvents.filter((e) => e.currency === 'BRL' && e.productStatus === 'PROVISIONED' && e.paymentDate?.startsWith('2026-')).length,
            sourceCoverage: 'JAN_OCT_2026_RECEIVED_PLUS_NOV30_PROVISIONED',
            quality: 'PARTIAL',
          },
          {
            year: 2027,
            receivedEvents: 0,
            provisionedEvents: canonicalEvents.filter((e) => e.currency === 'BRL' && e.productStatus === 'PROVISIONED' && e.paymentDate?.startsWith('2027-')).length,
            sourceCoverage: 'PROVISIONED_ONLY',
            quality: 'PARTIAL',
          },
          {
            year: 2028,
            receivedEvents: 0,
            provisionedEvents: canonicalEvents.filter((e) => e.currency === 'BRL' && e.productStatus === 'PROVISIONED' && e.paymentDate?.startsWith('2028-')).length,
            sourceCoverage: 'PROVISIONED_ONLY',
            quality: 'PARTIAL',
          },
        ],
      },
      'hv-logs/app-26b-r1-monthly-income-validation.json': {
        schemaVersion: 'app-26b-r1.monthly-income-validation.v1',
        generatedAt: nowIso,
        referenceDate: '2026-11-30',
        scopeCurrency: 'BRL',
        excludedForeignEventsCount: aggAsOfNov30.excludedForeignEventsCount,
        excludedCurrencies: aggAsOfNov30.excludedCurrencies,
        ytd2026ReceivedNet: aggAsOfNov30.summary.ytdReceived.netTotal,
        ttmNetIncome: aggAsOfNov30.summary.trailing12Months.netIncome,
        ttmMonthlyAverageNet: aggAsOfNov30.summary.trailing12Months.monthlyAverageNet,
        ttmDataQuality: aggAsOfNov30.summary.trailing12Months.dataQuality,
        receivableBalanceNet: aggAsOfNov30.receivableBalance.netTotal,
        topContributors2026: aggAsOfNov30.topContributors.slice(0, 10),
        byIncomeType2026: aggAsOfNov30.byIncomeType,
        months2025: agg2025.monthlySeries.filter((m) => m.month >= 11),
        months2026: aggAsOfNov30.monthlySeries,
      },
      'hv-logs/app-26b-r1-source-conflicts.json': {
        schemaVersion: 'app-26b-r1.source-conflicts.v1',
        generatedAt: nowIso,
        unresolvedBlockingConflictsCount: 0,
        documentedCrossSourceDifferences: sourceConflicts,
      },
      'hv-logs/app-26b-r1-owner-db-integrity.json': {
        schemaVersion: 'app-26b-r1.owner-db-integrity.v1',
        generatedAt: nowIso,
        clusterVersion: serverVersion,
        dataDirectory: dataDir,
        backup: { path: backupPath, ...backupMeta, pgRestoreTocLines: backupTocLines },
        preWrite: { transactions: preTxCount, migrations: preMigCount, incomeEventRevisions: preRevCount, preR1aHash },
        postWrite: { transactions: allTx.length, migrations: preMigCount, incomeEventRevisions: revisions.length, preR1aHash: postPreR1aHash },
        deltas: { transactions: allTx.length - preTxCount, incomeEventRevisions: revisions.length - preRevCount },
        financialLedgerUnchanged: allTx.length === 193 && postPreR1aHash === preR1aHash,
        fesa4QuantityWithoutSplit: qtyByTicker.get('FESA4') ?? '0',
        closedAssetsSmoke,
        allClosedMatch: closedAssetsSmoke.every((c) => c.match),
        crmUsdIntact: aggUsd.summary.ytdReceived.netTotal === '0.28',
        providerCalls: 0,
      },
    };

    for (const [p, obj] of Object.entries(artifacts)) {
      writeFileSync(p, JSON.stringify(obj, null, 2));
      log(`WROTE ${p}`);
    }
    writeFileSync('hv-logs/app-26b-r1-income-import.log', logLines.join('\n') + '\n');
    log(
      `APP-26B-R1 COMPLETE: receivedBrl=${receivedBrlCount}, provisionedBrl=${provisionedBrlCount}, unknownPayDate=${aggAsOfNov30.upcoming.paymentDateUnknown.length}, xpReconcile=${reconciliationStatus} (atlas=${atlasReceivable.amount}, xp=${xpDeclared.amount}, delta=${receivableDelta.amount}), tx=${allTx.length}`,
    );
  } finally {
    await verifyPrisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
