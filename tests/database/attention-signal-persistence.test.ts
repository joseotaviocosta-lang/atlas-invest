import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'crypto';
import { AttentionSignalRepository } from '@atlas/database';
import { getTestPrismaClient, cleanDatabase, seedBaseFixtures } from './setup';

/** APP-24D — attention signal persistence, idempotency and interaction state. */
describe('APP-24D: attention signals', () => {
  const prisma = getTestPrismaClient();
  const repository = new AttentionSignalRepository(prisma);
  let userId: string;
  let portfolioId: string;
  let assetId: string;

  const input = (overrides: Record<string, unknown> = {}) => ({
    userId,
    portfolioId,
    assetId,
    type: 'RADAR_SCORE_CHANGE',
    severity: 'ATTENTION',
    title: 'BBDC4 subiu 7 pontos no score de mercado',
    summary: 'Score 71 → 78.',
    sourceType: 'RADAR_SNAPSHOT',
    sourceEventId: '2026-11-28T12:00:00.000Z',
    dedupKey: `score:${assetId}:2026-11-28T12:00:00.000Z`,
    occurredAt: new Date('2026-11-28T12:00:00.000Z'),
    modelVersion: '1.0.0',
    metadata: { delta: 7 },
    ...overrides,
  });

  beforeAll(async () => {
    await cleanDatabase();
    const base = await seedBaseFixtures();
    userId = base.userId;
    portfolioId = base.portfolioId;
    assetId = randomUUID();
    await prisma.asset.create({
      data: { id: assetId, ticker: 'BBDC4', name: 'Bradesco', type: 'STOCK', currency: 'BRL', exchange: 'BVMF' },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('appends signals and is idempotent by dedup key', async () => {
    const before = await prisma.transaction.count();
    expect(await repository.appendMany([input()])).toBe(1);
    expect(await repository.appendMany([input()])).toBe(0);
    expect(await repository.countUnread(userId)).toBe(1);
    expect(await prisma.transaction.count()).toBe(before);
  });

  it('marks seen and keeps the row', async () => {
    const rows = await repository.list({ userId });
    expect(await repository.markSeen(rows[0]!.id, userId, new Date())).toBe(true);
    expect(await repository.countUnread(userId)).toBe(0);
    expect(await repository.list({ userId })).toHaveLength(1);
  });

  it('dismisses without deleting history', async () => {
    const rows = await repository.list({ userId });
    expect(await repository.dismiss(rows[0]!.id, userId, new Date())).toBe(true);
    expect(await repository.list({ userId })).toHaveLength(0);
    expect(await prisma.attentionSignalRecord.count()).toBe(1);
  });

  it('does not let another user see or mutate the signal', async () => {
    const foreign = randomUUID();
    await prisma.user.create({
      data: { id: foreign, email: `foreign-${foreign}@atlas.local`, name: 'Foreign', passwordHash: 'x' },
    });
    expect(await repository.list({ userId: foreign })).toHaveLength(0);
    const rows = await prisma.attentionSignalRecord.findMany();
    expect(await repository.markSeen(rows[0]!.id, foreign, new Date())).toBe(false);
    expect(await repository.dismiss(rows[0]!.id, foreign, new Date())).toBe(false);
  });
});
