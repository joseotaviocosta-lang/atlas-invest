import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AttentionSignalRepository } from '@atlas/database';
import {
  createTestApp,
  closeTestApp,
  cleanDatabase,
  seedBaseFixtures,
  getTestPrismaClient,
  createAuthenticatedUserSession,
} from './setup';

/** APP-24D-R1-HARDENING — preferences/mute/seen/dismiss over the real HTTP path. */
describe('API: attention preferences (test DB only)', () => {
  let app: INestApplication;
  let userId: string;
  let otherUserId: string;
  let token: string;
  let otherToken: string;
  let assetId: string;
  const prisma = getTestPrismaClient();
  const signals = new AttentionSignalRepository(prisma);
  const fetchSpy = vi.fn();

  beforeAll(async () => {
    vi.stubGlobal('fetch', fetchSpy);
    app = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp();
    vi.unstubAllGlobals();
  });

  beforeEach(async () => {
    await cleanDatabase();
    const fixtures = await seedBaseFixtures();
    userId = fixtures.userId;
    otherUserId = randomUUID();
    await prisma.user.create({
      data: { id: otherUserId, email: `other-${otherUserId}@atlas.local`, name: 'Other', passwordHash: 'x' },
    });
    token = (await createAuthenticatedUserSession(userId)).token;
    otherToken = (await createAuthenticatedUserSession(otherUserId)).token;
    assetId = randomUUID();
    await prisma.asset.create({
      data: { id: assetId, ticker: 'BBDC4', name: 'Bradesco', type: 'STOCK', currency: 'BRL', exchange: 'BVMF' },
    });
    fetchSpy.mockClear();
  });

  const getPrefs = (bearer = token) =>
    request(app.getHttpServer())
      .get('/api/v1/attention-signals/preferences')
      .set('Authorization', `Bearer ${bearer}`);

  const putPrefs = (body: Record<string, unknown>, bearer = token) =>
    request(app.getHttpServer())
      .put('/api/v1/attention-signals/preferences')
      .set('Authorization', `Bearer ${bearer}`)
      .send(body);

  const validPrefs = {
    scoreChangeEnabled: true,
    highlightEnabled: true,
    importantNewsEnabled: true,
    externalDiscoveryEnabled: false,
    watchlistPriorityEnabled: true,
    scoreSensitivity: 'CONSERVATIVE',
  };

  it('returns defaults without writing a row', async () => {
    const response = await getPrefs().expect(200);
    expect(response.body.data).toMatchObject({
      scoreChangeEnabled: true,
      highlightEnabled: true,
      importantNewsEnabled: true,
      externalDiscoveryEnabled: true,
      watchlistPriorityEnabled: true,
      scoreSensitivity: 'STANDARD',
      mutedAssetIds: [],
    });
    expect(await prisma.attentionPreferenceRecord.count()).toBe(0);
  });

  it('persists preferences idempotently', async () => {
    await putPrefs(validPrefs).expect(200);
    const second = await putPrefs(validPrefs).expect(200);
    expect(second.body.data.scoreSensitivity).toBe('CONSERVATIVE');
    expect(second.body.data.externalDiscoveryEnabled).toBe(false);
    expect(await prisma.attentionPreferenceRecord.count()).toBe(1);
    expect((await getPrefs().expect(200)).body.data.externalDiscoveryEnabled).toBe(false);
  });

  it('rejects invalid sensitivity and unknown fields', async () => {
    await putPrefs({ ...validPrefs, scoreSensitivity: 'EXTREME' }).expect(400);
    await putPrefs({ ...validPrefs, unexpected: true }).expect(400);
  });

  it('requires authentication', async () => {
    await request(app.getHttpServer()).get('/api/v1/attention-signals/preferences').expect(401);
    await request(app.getHttpServer())
      .put('/api/v1/attention-signals/preferences')
      .send(validPrefs)
      .expect(401);
  });

  it('isolates preferences between users', async () => {
    await putPrefs(validPrefs).expect(200);
    const other = await getPrefs(otherToken).expect(200);
    expect(other.body.data.externalDiscoveryEnabled).toBe(true);
    expect(other.body.data.scoreSensitivity).toBe('STANDARD');
  });

  it('mutes and unmutes idempotently, rejecting unknown assets', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/attention-signals/preferences/mute/${assetId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/attention-signals/preferences/mute/${assetId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(await prisma.attentionAssetMuteRecord.count()).toBe(1);
    expect((await getPrefs().expect(200)).body.data.mutedAssetIds).toContain(assetId);

    await request(app.getHttpServer())
      .delete(`/api/v1/attention-signals/preferences/mute/${assetId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/api/v1/attention-signals/preferences/mute/${assetId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(await prisma.attentionAssetMuteRecord.count()).toBe(0);

    await request(app.getHttpServer())
      .post(`/api/v1/attention-signals/preferences/mute/${randomUUID()}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  it('filters muted assets and disabled types from delivery without deleting history', async () => {
    const before = await prisma.transaction.count();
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
      {
        userId,
        portfolioId: null,
        assetId: null,
        type: 'EXTERNAL_DISCOVERY',
        severity: 'ATTENTION',
        title: 'Novo ativo externo',
        summary: 'x',
        sourceType: 'MARKET_INSTRUMENT',
        sourceEventId: 'e2',
        dedupKey: 'external:e2',
        occurredAt: new Date(),
        modelVersion: '1.0.0',
        metadata: null,
      },
    ]);

    const unread = await request(app.getHttpServer())
      .get('/api/v1/attention-signals?unread=true')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(unread.body.data).toHaveLength(2);

    await request(app.getHttpServer())
      .post(`/api/v1/attention-signals/preferences/mute/${assetId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    await putPrefs({ ...validPrefs, externalDiscoveryEnabled: false }).expect(200);

    const filtered = await request(app.getHttpServer())
      .get('/api/v1/attention-signals?unread=true')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(filtered.body.data).toHaveLength(0);

    const count = await request(app.getHttpServer())
      .get('/api/v1/attention-signals/count')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(count.body.data.unread).toBe(0);

    // history preserved
    expect(await prisma.attentionSignalRecord.count()).toBe(2);
    expect(await prisma.transaction.count()).toBe(before);
  });

  it('marks seen and dismisses, preserving the rows and enforcing scope', async () => {
    await signals.appendMany([
      {
        userId,
        portfolioId: null,
        assetId,
        type: 'IMPORTANT_NEWS',
        severity: 'ATTENTION',
        title: 'Notícia',
        summary: 'x',
        sourceType: 'NEWS',
        sourceEventId: 'n1',
        dedupKey: 'news:n1',
        occurredAt: new Date(),
        modelVersion: '1.0.0',
        metadata: null,
      },
      {
        userId,
        portfolioId: null,
        assetId: null,
        type: 'RADAR_LEFT_HIGHLIGHT',
        severity: 'INFO',
        title: 'Saiu do destaque',
        summary: 'x',
        sourceType: 'RADAR_SNAPSHOT',
        sourceEventId: 'e3',
        dedupKey: 'leave:e3',
        occurredAt: new Date(),
        modelVersion: '1.0.0',
        metadata: null,
      },
    ]);
    const rows = await prisma.attentionSignalRecord.findMany({ orderBy: { createdAt: 'asc' } });
    const [first, second] = rows;

    await request(app.getHttpServer())
      .post(`/api/v1/attention-signals/${first!.id}/seen`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const seen = await prisma.attentionSignalRecord.findUnique({ where: { id: first!.id } });
    expect(seen?.seenAt).not.toBeNull();

    await request(app.getHttpServer())
      .post(`/api/v1/attention-signals/${second!.id}/dismiss`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const dismissed = await prisma.attentionSignalRecord.findUnique({ where: { id: second!.id } });
    expect(dismissed?.dismissedAt).not.toBeNull();
    expect(await prisma.attentionSignalRecord.count()).toBe(2);

    // foreign user cannot mutate
    await request(app.getHttpServer())
      .post(`/api/v1/attention-signals/${first!.id}/seen`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);
    await request(app.getHttpServer())
      .post(`/api/v1/attention-signals/${second!.id}/dismiss`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);
  });

  it('keeps dedup identity for identical source events', async () => {
    const input = {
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
    };
    expect(await signals.appendMany([input])).toBe(1);
    expect(await signals.appendMany([input])).toBe(0);
    expect(await prisma.attentionSignalRecord.count()).toBe(1);
  });

  it('never calls providers or writes financial rows', async () => {
    await getPrefs().expect(200);
    await putPrefs(validPrefs).expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/attention-signals/preferences/mute/${assetId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await prisma.transaction.count()).toBe(0);
    expect(await prisma.transferCostReconstructionRecord.count()).toBe(0);
    expect(await prisma.transferCostReconstructionLotRecord.count()).toBe(0);
  });
});
