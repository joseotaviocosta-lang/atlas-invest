import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'crypto';
import { RadarSnapshotRepository } from '@atlas/database';
import { getTestPrismaClient, cleanDatabase, seedBaseFixtures } from './setup';

/**
 * APP-24B-R3 — latest two snapshots per asset in one window query.
 * Read-only projection; zero financial writes.
 */
describe('APP-24B-R3: radar snapshot latest pairs', () => {
  const prisma = getTestPrismaClient();
  const repository = new RadarSnapshotRepository(prisma);
  let portfolioId: string;
  let assetA: string;
  let assetB: string;

  beforeAll(async () => {
    await cleanDatabase();
    const base = await seedBaseFixtures();
    portfolioId = base.portfolioId;
    assetA = randomUUID();
    assetB = randomUUID();
    await prisma.asset.createMany({
      data: [
        {
          id: assetA,
          ticker: 'PAIR3',
          name: 'Pair Three',
          type: 'STOCK',
          currency: 'BRL',
          exchange: 'BVMF',
        },
        {
          id: assetB,
          ticker: 'ONLY3',
          name: 'Only One',
          type: 'STOCK',
          currency: 'BRL',
          exchange: 'BVMF',
        },
      ],
    });
    const snapshot = (
      assetId: string,
      analyzedAt: string,
      marketScore: string,
      modelVersion = 'external-market-v1',
    ) => ({
      portfolioId,
      assetId,
      analyzedAt: new Date(analyzedAt),
      score: marketScore,
      confidence: 'MEDIUM',
      scope: 'EXTERNAL' as const,
      marketScore,
      rankPosition: 1,
      modelVersion,
      factors: null,
    });
    await repository.appendMany([
      snapshot(assetA, '2026-11-28T12:00:00.000Z', '50.00'),
      snapshot(assetA, '2026-11-29T12:00:00.000Z', '56.90'),
      snapshot(assetA, '2026-11-30T12:00:00.000Z', '63.80'),
      snapshot(assetB, '2026-11-30T12:00:00.000Z', '40.00'),
    ]);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns the latest two snapshots per asset and no previous for a single snapshot', async () => {
    const pairs = await repository.listLatestPairsByAssets(
      portfolioId,
      [assetA, assetB],
      new Date('2026-12-01T00:00:00.000Z'),
    );
    expect(pairs.get(assetA)?.latest.marketScore).toBe('63.8');
    expect(pairs.get(assetA)?.previous?.marketScore).toBe('56.9');
    expect(pairs.get(assetB)?.latest.marketScore).toBe('40');
    expect(pairs.get(assetB)?.previous).toBeNull();
  });

  it('excludes snapshots at or after the cutoff', async () => {
    const pairs = await repository.listLatestPairsByAssets(
      portfolioId,
      [assetA],
      new Date('2026-11-30T00:00:00.000Z'),
    );
    expect(pairs.get(assetA)?.latest.marketScore).toBe('56.9');
    expect(pairs.get(assetA)?.previous?.marketScore).toBe('50');
  });

  it('does not write transactions, reconstructions, lots or opening positions', async () => {
    expect(await prisma.transaction.count()).toBe(0);
    expect(await prisma.transferCostReconstructionRecord.count()).toBe(0);
    expect(await prisma.transferCostReconstructionLotRecord.count()).toBe(0);
    expect(await prisma.annualOpeningPositionInputRecord.count()).toBe(0);
  });
});
