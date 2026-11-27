import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'crypto';
import { RadarSnapshotRepository } from '@atlas/database';
import { getTestPrismaClient, cleanDatabase, seedBaseFixtures } from './setup';

/**
 * APP-24B — Radar snapshot persistence (migration 55).
 * Append-only, idempotent per minute, zero financial writes.
 */
describe('APP-24B: radar snapshots', () => {
  const prisma = getTestPrismaClient();
  const repository = new RadarSnapshotRepository(prisma);

  let portfolioId: string;
  let assetId: string;

  const input = (overrides: Record<string, unknown> = {}) => ({
    portfolioId,
    assetId,
    analyzedAt: new Date('2026-11-27T12:00:00.000Z'),
    score: '82.40',
    confidence: 'HIGH',
    rankPosition: 1,
    modelVersion: '1.0.0',
    factors: { valuation: 80, momentum: 60 },
    ...overrides,
  });

  beforeAll(async () => {
    await cleanDatabase();
    const base = await seedBaseFixtures();
    portfolioId = base.portfolioId;
    assetId = randomUUID();
    await prisma.asset.create({
      data: {
        id: assetId,
        ticker: `RAD${Math.floor(Math.random() * 9000 + 1000)}`,
        name: 'Radar snapshot asset',
        type: 'STOCK',
        currency: 'BRL',
        exchange: 'BVMF',
      },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('appends snapshots without touching financial tables', async () => {
    const before = {
      transactions: await prisma.transaction.count(),
      reconstructions: await prisma.transferCostReconstructionRecord.count(),
      lots: await prisma.transferCostReconstructionLotRecord.count(),
    };
    const inserted = await repository.appendMany([
      input({ rankPosition: 2, score: '70.00', analyzedAt: new Date('2026-11-25T12:00:00.000Z') }),
      input(),
    ]);
    expect(inserted).toBe(2);
    expect(await prisma.radarSnapshotRecord.count()).toBe(2);
    expect(await prisma.transaction.count()).toBe(before.transactions);
    expect(await prisma.transferCostReconstructionRecord.count()).toBe(before.reconstructions);
    expect(await prisma.transferCostReconstructionLotRecord.count()).toBe(before.lots);
  });

  it('is idempotent for the same portfolio/asset/analyzedAt', async () => {
    const inserted = await repository.appendMany([input()]);
    expect(inserted).toBe(0);
    expect(await prisma.radarSnapshotRecord.count()).toBe(2);
  });

  it('appends new analyses and keeps model version + factors', async () => {
    await repository.appendMany([
      input({
        analyzedAt: new Date('2026-11-26T12:00:00.000Z'),
        score: '78.10',
        confidence: 'MEDIUM',
        rankPosition: 3,
        modelVersion: '1.0.1',
      }),
    ]);
    const rows = await repository.listForAsset(portfolioId, assetId, 10);
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.score)).toEqual(['70', '78.1', '82.4']);
    expect(rows[1]!.modelVersion).toBe('1.0.1');
    expect(rows[1]!.confidence).toBe('MEDIUM');
    expect(rows[1]!.factors).toMatchObject({ valuation: 80 });
  });

  it('never rewrites an existing snapshot', async () => {
    await repository.appendMany([
      input({ score: '99.99', analyzedAt: new Date('2026-11-25T12:00:00.000Z') }),
    ]);
    const rows = await repository.listForAsset(portfolioId, assetId, 10);
    expect(rows[0]!.score).toBe('70');
  });

  it('rejects an invalid confidence at the database level', async () => {
    await expect(
      repository.appendMany([
        input({ analyzedAt: new Date('2026-11-24T12:00:00.000Z'), confidence: 'CERTAIN' }),
      ]),
    ).rejects.toThrow();
  });
});
