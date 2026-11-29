import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import {
  createTestApp,
  closeTestApp,
  cleanDatabase,
  seedBaseFixtures,
  getTestPrismaClient,
  createAuthenticatedUserSession,
} from './setup';
import { MarketDataConfigService } from '../../apps/api/src/market-data/market-data-config.service';
import { MarketIngestionService } from '../../apps/api/src/modules/market-catalog/market-ingestion.service';

/**
 * APP-24C-HOTFIX-01 — market catalog HTTP path on the real test database.
 *
 * Catches the esbuild DI defect (controller without @Inject) and proves:
 * empty summary 200, provider auth propagation, bounded ingestion persistence,
 * idempotency and zero financial writes. Provider calls are stubbed.
 */

const TOKEN = 'test-brapi-token';
process.env.MARKET_INGESTION_COOLDOWN_MS = '0';

function fakeBrapi() {
  const headers: Array<string | null> = [];
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    headers.push((init?.headers as Record<string, string> | undefined)?.Authorization ?? null);
    if (url.includes('/quote/list')) {
      return new Response(
        JSON.stringify({
          stocks: [
            {
              stock: 'EXT3',
              name: 'External Three',
              close: 10,
              sector: 'Finance',
              subsector: 'Banks',
            },
            {
              stock: 'EXT4',
              name: 'External Four',
              close: 20,
              sector: 'Utilities',
              subsector: 'Power',
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (url.includes('/quote/')) {
      const symbols = decodeURIComponent(url.split('/quote/')[1]!.split('?')[0]!).split(',');
      const results = symbols.map((symbol) => ({
        symbol,
        regularMarketPrice: 12.5,
        historicalDataPrice: Array.from({ length: 61 }, (_, index) => ({
          date: Math.floor(new Date('2026-09-01T00:00:00.000Z').getTime() / 1000) + index * 86400,
          close: 10 + index * 0.05,
        })),
      }));
      return new Response(JSON.stringify({ results }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response('not found', { status: 404 });
  });
  return { fetchImpl, headers };
}

describe('API: APP-24C-HOTFIX-01 market catalog (test DB only)', () => {
  let app: INestApplication;
  let userId: string;
  let token: string;
  const prisma = getTestPrismaClient();
  const brapi = fakeBrapi();

  beforeAll(async () => {
    vi.spyOn(MarketDataConfigService.prototype, 'getToken').mockReturnValue(TOKEN);
    vi.stubGlobal('fetch', brapi.fetchImpl);
    app = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await cleanDatabase();
    const fixtures = await seedBaseFixtures();
    userId = fixtures.userId;
    const session = await createAuthenticatedUserSession(userId);
    token = session.token;
    brapi.headers.length = 0;
    brapi.fetchImpl.mockClear();
  });

  it('serves an empty summary as 200 zeros (catches the DI defect)', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/market-instruments/summary')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(response.body.data).toMatchObject({
      cataloged: 0,
      withQuote: 0,
      eligibleForRadar: 0,
      sectorCoveragePercent: 0,
      lastRun: null,
    });
  });

  it('ingests with the configured token and persists catalog + quotes', async () => {
    const before = {
      transactions: await prisma.transaction.count(),
      reconstructions: await prisma.transferCostReconstructionRecord.count(),
      lots: await prisma.transferCostReconstructionLotRecord.count(),
      openingPositions: await prisma.annualOpeningPositionInputRecord.count(),
    };

    const response = await request(app.getHttpServer())
      .post('/api/v1/market-ingestion/refresh')
      .set('Authorization', `Bearer ${token}`)
      .send({ limit: 2 })
      .expect(200);

    expect(response.body.data).toMatchObject({
      mode: 'LIVE',
      discovered: 2,
      requested: 2,
      insertedAssets: 2,
      updatedAssets: 0,
      failed: 0,
    });
    expect(response.body.data.providerCalls).toBeLessThanOrEqual(6);
    expect(brapi.headers.every((header) => header === `Bearer ${TOKEN}`)).toBe(true);

    const instruments = await prisma.marketInstrumentRecord.findMany();
    expect(instruments).toHaveLength(2);
    expect(instruments[0]!.coverageState).toBe('SUFFICIENT_FOR_RADAR');
    expect(instruments[0]!.sector).toBeTruthy();
    expect(await prisma.marketQuoteRecord.count()).toBeGreaterThan(0);

    const summary = await request(app.getHttpServer())
      .get('/api/v1/market-instruments/summary')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(summary.body.data.cataloged).toBe(2);
    expect(summary.body.data.withQuote).toBe(2);
    expect(summary.body.data.eligibleForRadar).toBe(2);
    // APP-24C-R2: peer utility is separate from sector metadata completeness.
    expect(summary.body.data.sectorsTotal).toBe(2);
    expect(summary.body.data.sectorsWithPeers).toBe(0);
    expect(summary.body.data.neverAttempted).toBe(0);

    expect(await prisma.transaction.count()).toBe(before.transactions);
    expect(await prisma.transferCostReconstructionRecord.count()).toBe(before.reconstructions);
    expect(await prisma.transferCostReconstructionLotRecord.count()).toBe(before.lots);
    // APP-24C-R2 §86-§88: catalog coverage never creates a position/holding.
    expect(await prisma.annualOpeningPositionInputRecord.count()).toBe(before.openingPositions);
  });

  it('is idempotent across two runs', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/market-ingestion/refresh')
      .set('Authorization', `Bearer ${token}`)
      .send({ limit: 2 })
      .expect(200);
    const second = await request(app.getHttpServer())
      .post('/api/v1/market-ingestion/refresh')
      .set('Authorization', `Bearer ${token}`)
      .send({ limit: 2 })
      .expect(200);
    expect(second.body.data.insertedAssets).toBe(0);
    expect(second.body.data.skippedFresh).toBe(2);
    expect(second.body.data.providerCalls).toBe(1);
    expect(await prisma.marketInstrumentRecord.count()).toBe(2);
  });

  it('persists partial batches and records SYMBOL_NOT_RETURNED', async () => {
    const service = app.get(MarketIngestionService);
    brapi.fetchImpl.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes('/quote/list')) {
        return new Response(
          JSON.stringify({
            stocks: [
              { stock: 'AAA3', name: 'AAA', sector: 'Finance' },
              { stock: 'BBB3', name: 'BBB', sector: 'Finance' },
              { stock: 'CCC3', name: 'CCC', sector: 'Finance' },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      const symbols = decodeURIComponent(url.split('/quote/')[1]!.split('?')[0]!).split(',');
      const results = symbols
        .filter((symbol) => symbol !== 'CCC3')
        .map((symbol) => ({
          symbol,
          regularMarketPrice: 10,
          historicalDataPrice: Array.from({ length: 61 }, (_, index) => ({
            date: Math.floor(new Date('2026-09-01T00:00:00.000Z').getTime() / 1000) + index * 86400,
            close: 10 + index * 0.01,
          })),
        }));
      return new Response(JSON.stringify({ results }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    const result = await service.refresh({ limit: 3 });
    expect(result.insertedAssets).toBe(2);
    expect(result.failed).toBe(1);
    expect(result.failureReasons.SYMBOL_NOT_RETURNED).toBe(1);
    expect(result.outcomes.find((outcome) => outcome.symbol === 'CCC3')?.reason).toBe(
      'SYMBOL_NOT_RETURNED',
    );
    expect(await prisma.marketInstrumentRecord.count()).toBe(3);
  });

  it('falls back to single-symbol calls when the provider refuses batches', async () => {
    const service = app.get(MarketIngestionService);
    brapi.fetchImpl.mockImplementation(async (url: string) => {
      if (url.includes('/quote/list')) {
        return new Response(
          JSON.stringify({
            stocks: [
              { stock: 'AAA3', name: 'AAA', sector: 'Finance' },
              { stock: 'BBB3', name: 'BBB', sector: 'Finance' },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      const symbols = decodeURIComponent(url.split('/quote/')[1]!.split('?')[0]!).split(',');
      if (symbols.length > 1) return new Response('unauthorized', { status: 401 });
      return new Response(
        JSON.stringify({
          results: [
            {
              symbol: symbols[0],
              regularMarketPrice: 10,
              historicalDataPrice: Array.from({ length: 61 }, (_, index) => ({
                date:
                  Math.floor(new Date('2026-09-01T00:00:00.000Z').getTime() / 1000) + index * 86400,
                close: 10 + index * 0.01,
              })),
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });
    const result = await service.refresh({ limit: 2 });
    expect(result.batchMode).toBe('SINGLE');
    expect(result.capability).toBe('SINGLE_ONLY');
    expect(result.insertedAssets).toBe(2);
    expect(result.providerCalls).toBeLessThanOrEqual(6);
    expect(result.failed).toBe(0);
  });

  it('maps a provider 401 on the list call to a typed auth error', async () => {
    const previous = brapi.fetchImpl.getMockImplementation();
    brapi.fetchImpl.mockImplementation(async () => new Response('unauthorized', { status: 401 }));
    try {
      const service = app.get(MarketIngestionService);
      await expect(service.refresh({ limit: 2 })).rejects.toMatchObject({ status: 422 });
      try {
        await service.refresh({ limit: 2 });
      } catch (error) {
        const response = (error as { getResponse(): { code?: string } }).getResponse();
        expect(response.code).toBe('MARKET_INGESTION.PROVIDER_UNAUTHORIZED');
      }
    } finally {
      if (previous) brapi.fetchImpl.mockImplementation(previous);
    }
  });
});
