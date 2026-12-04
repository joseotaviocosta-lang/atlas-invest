import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  createTestApp,
  closeTestApp,
  cleanDatabase,
  seedBaseFixtures,
  getTestPrismaClient,
  createAuthenticatedUserSession,
} from './setup';

/**
 * APP-24B-R4 — saved Radar views over the real HTTP + PostgreSQL path.
 *
 * The feature persists criteria only: no provider calls, no Radar snapshots,
 * no attention signals, no positions and no financial mutations.
 */

const FINANCE_STATE = {
  query: '',
  scope: 'UNOWNED',
  sort: 'RELATIVE_PRICE_DESC',
  sector: 'Finance',
  confidence: 'ALL',
  minMarketScore: 80,
  highlightOnly: false,
  freshness: 'ALL',
  recentChange: 'ALL',
  hasPeers: 'ALL',
} as const;

const MOMENTUM_STATE = {
  ...FINANCE_STATE,
  sector: '',
  minMarketScore: null,
  sort: 'MOMENTUM_DESC',
} as const;

describe('API: saved Radar views (test DB only)', () => {
  let app: INestApplication;
  let userId: string;
  let otherUserId: string;
  let token: string;
  let otherToken: string;
  const prisma = getTestPrismaClient();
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
      data: {
        id: otherUserId,
        email: `other-${otherUserId}@atlas.local`,
        name: 'Other',
        passwordHash: 'x',
      },
    });
    token = (await createAuthenticatedUserSession(userId)).token;
    otherToken = (await createAuthenticatedUserSession(otherUserId)).token;
    fetchSpy.mockClear();
  });

  const list = (bearer = token) =>
    request(app.getHttpServer())
      .get('/api/v1/radar/views')
      .set('Authorization', `Bearer ${bearer}`);

  const create = (body: Record<string, unknown>, bearer = token) =>
    request(app.getHttpServer())
      .post('/api/v1/radar/views')
      .set('Authorization', `Bearer ${bearer}`)
      .send(body);

  const update = (id: string, body: Record<string, unknown>, bearer = token) =>
    request(app.getHttpServer())
      .put(`/api/v1/radar/views/${id}`)
      .set('Authorization', `Bearer ${bearer}`)
      .send(body);

  const remove = (id: string, bearer = token) =>
    request(app.getHttpServer())
      .delete(`/api/v1/radar/views/${id}`)
      .set('Authorization', `Bearer ${bearer}`);

  it('requires authentication', async () => {
    await request(app.getHttpServer()).get('/api/v1/radar/views').expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/radar/views')
      .send({ name: 'Finance', state: FINANCE_STATE })
      .expect(401);
  });

  it('creates a view with the real screener state and lists it', async () => {
    const created = await create({ name: 'Finance >=80', state: FINANCE_STATE }).expect(201);
    expect(created.body.data).toMatchObject({
      name: 'Finance >=80',
      schemaVersion: 1,
      state: FINANCE_STATE,
    });
    expect(created.body.data).not.toHaveProperty('userId');
    expect(created.body.data).not.toHaveProperty('normalizedName');

    const listed = await list().expect(200);
    expect(listed.body.data).toHaveLength(1);
    expect(listed.body.data[0]).toMatchObject({ name: 'Finance >=80', state: FINANCE_STATE });
    expect(await prisma.radarSavedViewRecord.count()).toBe(1);
  });

  it('rejects userId in the body and unknown screener fields', async () => {
    await create({ name: 'Finance', state: FINANCE_STATE, userId }).expect(400);
    await create({ name: 'Finance', state: { ...FINANCE_STATE, tickers: ['PETR4'] } }).expect(400);
    await create({ name: 'Finance', state: { ...FINANCE_STATE, scope: 'EVERYTHING' } }).expect(400);
    await create({ name: '   ', state: FINANCE_STATE }).expect(400);
    await create({ name: 'x'.repeat(61), state: FINANCE_STATE }).expect(400);
    expect(await prisma.radarSavedViewRecord.count()).toBe(0);
  });

  it('enforces unique names per user case-insensitively', async () => {
    await create({ name: 'Finance >=80', state: FINANCE_STATE }).expect(201);

    const duplicate = await create({ name: 'finance >=80', state: MOMENTUM_STATE }).expect(409);
    expect(duplicate.body.code).toBe('RADAR.SAVED_VIEW_NAME_CONFLICT');

    const padded = await create({ name: '  FINANCE >=80  ', state: MOMENTUM_STATE }).expect(409);
    expect(padded.body.code).toBe('RADAR.SAVED_VIEW_NAME_CONFLICT');
    expect(await prisma.radarSavedViewRecord.count()).toBe(1);
  });

  it('renames idempotently and only changes state on explicit update', async () => {
    const created = await create({ name: 'Finance >=80', state: FINANCE_STATE }).expect(201);
    const id = created.body.data.id as string;

    const sameName = await update(id, { name: 'Finance >=80' }).expect(200);
    expect(sameName.body.data.name).toBe('Finance >=80');
    expect(sameName.body.data.updatedAt).toBe(created.body.data.updatedAt);
    expect(sameName.body.data.state).toEqual(FINANCE_STATE);

    const sameState = await update(id, { state: FINANCE_STATE }).expect(200);
    expect(sameState.body.data.updatedAt).toBe(created.body.data.updatedAt);
    expect(sameState.body.data.state).toEqual(FINANCE_STATE);

    const changed = await update(id, { name: 'Finance top', state: MOMENTUM_STATE }).expect(200);
    expect(changed.body.data.name).toBe('Finance top');
    expect(changed.body.data.state).toEqual(MOMENTUM_STATE);
    expect(changed.body.data.updatedAt).not.toBe(created.body.data.updatedAt);
    expect(await prisma.radarSavedViewRecord.count()).toBe(1);

    const listed = await list().expect(200);
    expect(listed.body.data[0].state).toEqual(MOMENTUM_STATE);
  });

  it('isolates views between users and returns 404 for foreign resources', async () => {
    const created = await create({ name: 'Finance >=80', state: FINANCE_STATE }).expect(201);
    const id = created.body.data.id as string;

    const otherList = await list(otherToken).expect(200);
    expect(otherList.body.data).toEqual([]);

    const foreignUpdate = await update(id, { name: 'Stolen' }, otherToken).expect(404);
    expect(foreignUpdate.body.code).toBe('RADAR.SAVED_VIEW_NOT_FOUND');
    const foreignDelete = await remove(id, otherToken).expect(404);
    expect(foreignDelete.body.code).toBe('RADAR.SAVED_VIEW_NOT_FOUND');

    const ownerList = await list().expect(200);
    expect(ownerList.body.data).toHaveLength(1);
    expect(ownerList.body.data[0].name).toBe('Finance >=80');
  });

  it('deletes only the target view and keeps everything else intact', async () => {
    const first = await create({ name: 'Finance >=80', state: FINANCE_STATE }).expect(201);
    const second = await create({ name: 'Momentum externo', state: MOMENTUM_STATE }).expect(201);

    const deleted = await remove(first.body.data.id as string).expect(200);
    expect(deleted.body.data).toEqual({ deleted: true });
    await remove(second.body.data.id as string).expect(200);
    await remove(second.body.data.id as string).expect(404);

    expect(await prisma.radarSavedViewRecord.count()).toBe(0);
  });

  it('orders views by updated_at DESC and name ASC', async () => {
    const first = await create({ name: 'A view', state: FINANCE_STATE }).expect(201);
    await new Promise((resolve) => setTimeout(resolve, 10));
    await create({ name: 'B view', state: MOMENTUM_STATE }).expect(201);
    expect((await list()).body.data.map((view: { name: string }) => view.name)).toEqual([
      'B view',
      'A view',
    ]);

    await new Promise((resolve) => setTimeout(resolve, 10));
    await update(first.body.data.id as string, { name: 'A view renamed' }).expect(200);
    expect((await list()).body.data.map((view: { name: string }) => view.name)).toEqual([
      'A view renamed',
      'B view',
    ]);
  });

  it('enforces the per-user limit with a clear conflict', async () => {
    for (let index = 0; index < 20; index += 1) {
      await create({ name: `view-${index}`, state: FINANCE_STATE }).expect(201);
    }
    const overflow = await create({ name: 'view-21', state: FINANCE_STATE }).expect(409);
    expect(overflow.body.code).toBe('RADAR.SAVED_VIEW_LIMIT_REACHED');
    expect(await prisma.radarSavedViewRecord.count()).toBe(20);
  });

  it('fails closed for an unsupported persisted schema version', async () => {
    const created = await create({ name: 'Finance >=80', state: FINANCE_STATE }).expect(201);
    await prisma.radarSavedViewRecord.update({
      where: { id: created.body.data.id as string },
      data: { schemaVersion: 2 },
    });
    const response = await list().expect(500);
    expect(response.body.code).toBe('RADAR.SAVED_VIEW_SCHEMA_UNSUPPORTED');
  });

  it('never calls the provider and never mutates snapshots, signals or financial data', async () => {
    const snapshotsBefore = await prisma.radarSnapshotRecord.count();
    const signalsBefore = await prisma.attentionSignalRecord.count();
    const transactionsBefore = await prisma.transaction.count();
    const portfoliosBefore = await prisma.portfolio.count();

    const created = await create({ name: 'Finance >=80', state: FINANCE_STATE }).expect(201);
    const id = created.body.data.id as string;
    await update(id, { name: 'Finance top', state: MOMENTUM_STATE }).expect(200);
    await list().expect(200);
    await remove(id).expect(200);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await prisma.radarSnapshotRecord.count()).toBe(snapshotsBefore);
    expect(await prisma.attentionSignalRecord.count()).toBe(signalsBefore);
    expect(await prisma.transaction.count()).toBe(transactionsBefore);
    expect(await prisma.portfolio.count()).toBe(portfoliosBefore);
    expect(await prisma.radarSavedViewRecord.count()).toBe(0);
  });
});
