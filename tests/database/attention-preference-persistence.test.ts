import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'crypto';
import { AttentionPreferenceRepository, AttentionSignalRepository } from '@atlas/database';
import { getTestPrismaClient, cleanDatabase, seedBaseFixtures } from './setup';

/** APP-24D-R1 — preferences, mutes and history preservation. */
describe('APP-24D-R1: attention preferences', () => {
  const prisma = getTestPrismaClient();
  const preferences = new AttentionPreferenceRepository(prisma);
  const signals = new AttentionSignalRepository(prisma);
  let userId: string;
  let foreignUserId: string;
  let assetId: string;

  beforeAll(async () => {
    await cleanDatabase();
    const base = await seedBaseFixtures();
    userId = base.userId;
    foreignUserId = randomUUID();
    await prisma.user.create({
      data: { id: foreignUserId, email: `foreign-${foreignUserId}@atlas.local`, name: 'Foreign', passwordHash: 'x' },
    });
    assetId = randomUUID();
    await prisma.asset.create({
      data: { id: assetId, ticker: 'BBDC4', name: 'Bradesco', type: 'STOCK', currency: 'BRL', exchange: 'BVMF' },
    });
  });

  afterAll(async () => pxDisconnect());
  async function pxDisconnect(): Promise<void> {
    await prisma.$disconnect();
  }

  it('returns v1 defaults without writing a row', async () => {
    const prefs = await preferences.get(userId);
    expect(prefs).toMatchObject({
      scoreChangeEnabled: true,
      highlightEnabled: true,
      importantNewsEnabled: true,
      externalDiscoveryEnabled: true,
      watchlistPriorityEnabled: true,
      scoreSensitivity: 'STANDARD',
    });
    expect(await prisma.attentionPreferenceRecord.count()).toBe(0);
  });

  it('persists preferences idempotently per user', async () => {
    const updated = await preferences.upsert(userId, {
      scoreChangeEnabled: false,
      highlightEnabled: true,
      importantNewsEnabled: true,
      externalDiscoveryEnabled: false,
      watchlistPriorityEnabled: true,
      scoreSensitivity: 'CONSERVATIVE',
    });
    expect(updated.scoreChangeEnabled).toBe(false);
    expect(updated.scoreSensitivity).toBe('CONSERVATIVE');
    expect(await prisma.attentionPreferenceRecord.count()).toBe(1);

    const foreign = await preferences.get(foreignUserId);
    expect(foreign.scoreChangeEnabled).toBe(true);
    expect(foreign.scoreSensitivity).toBe('STANDARD');
  });

  it('mutes and unmutes without touching signal history', async () => {
    await signals.appendMany([
      {
        userId,
        portfolioId: null,
        assetId,
        type: 'RADAR_SCORE_CHANGE',
        severity: 'ATTENTION',
        title: 'BBDC4 subiu 7 pontos',
        summary: 'x',
        sourceType: 'RADAR_SNAPSHOT',
        sourceEventId: 'e1',
        dedupKey: `score:${assetId}:e1`,
        occurredAt: new Date(),
        modelVersion: '1.0.0',
        metadata: null,
      },
    ]);
    await preferences.mute(userId, assetId);
    expect(await preferences.listMutedAssetIds(userId)).toEqual([assetId]);
    // history remains
    expect(await prisma.attentionSignalRecord.count()).toBe(1);

    expect(await preferences.unmute(userId, assetId)).toBe(true);
    expect(await preferences.listMutedAssetIds(userId)).toEqual([]);
    expect(await prisma.attentionSignalRecord.count()).toBe(1);
  });

  it('keeps mutes isolated per user', async () => {
    await preferences.mute(userId, assetId);
    expect(await preferences.listMutedAssetIds(foreignUserId)).toEqual([]);
  });
});
