import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'crypto';
import { MarketInstrumentRepository } from '@atlas/database';
import { getTestPrismaClient, cleanDatabase, seedBaseFixtures } from './setup';

/**
 * APP-24C — market instrument catalog persistence (migration 56).
 * Catalog entries are metadata over `assets`; never positions or ledger rows.
 */
describe('APP-24C: market instrument catalog', () => {
  const prisma = getTestPrismaClient();
  const repository = new MarketInstrumentRepository(prisma);

  const instrument = (overrides: Record<string, unknown> = {}) => ({
    ticker: `EXT${Math.floor(Math.random() * 9000 + 1000)}`,
    exchange: 'BVMF',
    assetType: 'STOCK',
    name: 'External test asset',
    currency: 'BRL',
    sector: 'Finance',
    subsector: 'Banks',
    status: 'ACTIVE',
    coverageState: 'SUFFICIENT_FOR_RADAR',
    historyDays: 61,
    lastQuoteDate: '2026-11-27',
    source: 'BRAPI',
    sourceVersion: 'quote-list-v1',
    seenAt: new Date('2026-11-27T12:00:00.000Z'),
    ...overrides,
  });

  beforeAll(async () => {
    await cleanDatabase();
    await seedBaseFixtures();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('inserts an instrument and its asset without touching the ledger', async () => {
    const before = {
      transactions: await prisma.transaction.count(),
      reconstructions: await prisma.transferCostReconstructionRecord.count(),
      lots: await prisma.transferCostReconstructionLotRecord.count(),
    };
    const input = instrument();
    const { assetId, inserted } = await repository.upsertInstrument(input);
    expect(inserted).toBe(true);
    const row = await repository.findByAssetId(assetId);
    expect(row?.ticker).toBe(input.ticker);
    expect(row?.sector).toBe('Finance');
    expect(row?.coverageState).toBe('SUFFICIENT_FOR_RADAR');
    expect(row?.latestQuote).toBeNull();

    expect(await prisma.transaction.count()).toBe(before.transactions);
    expect(await prisma.transferCostReconstructionRecord.count()).toBe(before.reconstructions);
    expect(await prisma.transferCostReconstructionLotRecord.count()).toBe(before.lots);
  });

  it('is idempotent and updates metadata without duplicating the asset', async () => {
    const input = instrument();
    await repository.upsertInstrument(input);
    const again = await repository.upsertInstrument({
      ...input,
      sector: 'Utilities',
      coverageState: 'PARTIAL',
      historyDays: 10,
    });
    expect(again.inserted).toBe(false);
    expect(await prisma.marketInstrumentRecord.count({ where: { ticker: input.ticker } })).toBe(1);
    expect(await prisma.asset.count({ where: { ticker: input.ticker } })).toBe(1);
    const row = await repository.findByAssetId(again.assetId);
    expect(row?.sector).toBe('Utilities');
    expect(row?.coverageState).toBe('PARTIAL');
  });

  it('supports the same ticker on a different exchange', async () => {
    const ticker = `DUP${Math.floor(Math.random() * 9000 + 1000)}`;
    const a = await repository.upsertInstrument(instrument({ ticker, exchange: 'BVMF' }));
    const b = await repository.upsertInstrument(instrument({ ticker, exchange: 'NYSE' }));
    expect(a.assetId).not.toBe(b.assetId);
    expect(await prisma.marketInstrumentRecord.count({ where: { ticker } })).toBe(2);
  });

  it('records quotes idempotently', async () => {
    const { assetId } = await repository.upsertInstrument(instrument());
    const quote = {
      assetId,
      tradingDate: '2026-11-27',
      close: '12.34',
      provider: 'BRAPI',
      providerSymbol: 'EXT',
    };
    expect(await repository.recordQuotes([quote])).toBe(1);
    expect(await repository.recordQuotes([quote])).toBe(0);
    const detail = await repository.findByAssetId(assetId);
    expect(detail?.latestQuote?.close).toBe('12.34');
  });

  it('appends an ingestion run and reports the summary', async () => {
    const startedAt = new Date('2026-11-27T12:00:00.000Z');
    const run = await repository.appendRun({
      source: 'BRAPI',
      mode: 'LIVE',
      requestedLimit: 20,
      discovered: 20,
      requested: 20,
      insertedAssets: 3,
      updatedAssets: 17,
      quotesWritten: 1220,
      skipped: 0,
      failed: 0,
      providerCalls: 4,
      durationMs: 8000,
      startedAt,
      completedAt: new Date('2026-11-27T12:00:08.000Z'),
      errorSummary: null,
    });
    expect(run.mode).toBe('LIVE');
    const summary = await repository.summary();
    expect(summary.cataloged).toBeGreaterThanOrEqual(4);
    expect(summary.eligibleForRadar).toBeGreaterThanOrEqual(1);
    expect(summary.lastRun?.id).toBe(run.id);
    expect(summary.byAssetType.STOCK).toBeGreaterThanOrEqual(4);
  });

  it('rejects an invalid status at the database level', async () => {
    await expect(
      repository.upsertInstrument(instrument({ status: 'MAYBE' })),
    ).rejects.toThrow();
  });
});
