import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaMarketQuoteRepository } from '@atlas/database';
import { LocalDate } from '@atlas/domain';
import { getTestPrismaClient, cleanDatabase, seedBaseFixtures } from './setup';

/**
 * APP-24B-R3 — one batched quote range read for the screener universe.
 * Read-only; no transaction/lot/position writes.
 */
describe('APP-24B-R3: batched market quote ranges', () => {
  const prisma = getTestPrismaClient();
  const repository = new PrismaMarketQuoteRepository(prisma);
  let assetA: string;
  let assetB: string;

  beforeAll(async () => {
    await cleanDatabase();
    await seedBaseFixtures();
    assetA = randomUUID();
    assetB = randomUUID();
    await prisma.asset.createMany({
      data: [
        {
          id: assetA,
          ticker: 'QUOT3',
          name: 'Quote Three',
          type: 'STOCK',
          currency: 'BRL',
          exchange: 'BVMF',
        },
        {
          id: assetB,
          ticker: 'QUOT4',
          name: 'Quote Four',
          type: 'STOCK',
          currency: 'BRL',
          exchange: 'BVMF',
        },
      ],
    });
    await prisma.marketQuoteRecord.createMany({
      data: [
        {
          assetId: assetA,
          tradingDate: new Date('2026-11-28T00:00:00.000Z'),
          currency: 'BRL',
          close: new Prisma.Decimal('10.50'),
          provider: 'BRAPI',
          providerSymbol: 'QUOT3',
        },
        {
          assetId: assetA,
          tradingDate: new Date('2026-11-29T00:00:00.000Z'),
          currency: 'BRL',
          close: new Prisma.Decimal('10.75'),
          provider: 'BRAPI',
          providerSymbol: 'QUOT3',
        },
        {
          assetId: assetB,
          tradingDate: new Date('2026-11-29T00:00:00.000Z'),
          currency: 'BRL',
          close: new Prisma.Decimal('20.25'),
          provider: 'BRAPI',
          providerSymbol: 'QUOT4',
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('groups ranges by asset in one query with ascending dates', async () => {
    const ranges = await repository.findRangesByAssets(
      [assetA, assetB],
      LocalDate.from('2026-11-27'),
      LocalDate.from('2026-11-30'),
    );
    expect(ranges.get(assetA)?.map((row) => row.close)).toEqual(['10.5', '10.75']);
    expect(ranges.get(assetB)?.map((row) => row.close)).toEqual(['20.25']);
    expect(ranges.get(assetA)?.map((row) => row.tradingDate.toString())).toEqual([
      '2026-11-28',
      '2026-11-29',
    ]);
  });

  it('returns an empty map for an empty universe', async () => {
    const ranges = await repository.findRangesByAssets(
      [],
      LocalDate.from('2026-11-27'),
      LocalDate.from('2026-11-30'),
    );
    expect(ranges.size).toBe(0);
  });

  it('does not write financial state', async () => {
    expect(await prisma.transaction.count()).toBe(0);
    expect(await prisma.transferCostReconstructionRecord.count()).toBe(0);
    expect(await prisma.transferCostReconstructionLotRecord.count()).toBe(0);
    expect(await prisma.annualOpeningPositionInputRecord.count()).toBe(0);
  });
});
