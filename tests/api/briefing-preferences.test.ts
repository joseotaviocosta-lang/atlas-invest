import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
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

/**
 * APP-24E-R2 — briefing preferences HTTP path on the real test database.
 * Settings only; no scores, signals or financial writes.
 */

const DEFAULTS = {
  density: 'STANDARD',
  focus: 'BALANCED',
  watchlistPriorityEnabled: true,
  newsPriority: 'BALANCED',
  showExternalDiscoveries: true,
  showImportantNews: true,
  showWatching: true,
};

const CUSTOM = {
  density: 'COMPACT',
  focus: 'DISCOVERY',
  watchlistPriorityEnabled: false,
  newsPriority: 'WATCHLIST',
  showExternalDiscoveries: false,
  showImportantNews: true,
  showWatching: false,
};

describe('API: APP-24E-R2 briefing preferences (test DB only)', () => {
  let app: INestApplication;
  let userId: string;
  let token: string;
  const prisma = getTestPrismaClient();

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp();
  });

  beforeEach(async () => {
    await cleanDatabase();
    const fixtures = await seedBaseFixtures();
    userId = fixtures.userId;
    const session = await createAuthenticatedUserSession(userId);
    token = session.token;
  });

  it('returns Today defaults when the user has no preference row', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/briefing/preferences')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(response.body.data).toMatchObject({ ...DEFAULTS, userId });
    expect(await prisma.briefingPreferenceRecord.count()).toBe(0);
  });

  it('persists the full preference set and returns it on GET', async () => {
    const before = {
      transactions: await prisma.transaction.count(),
      reconstructions: await prisma.transferCostReconstructionRecord.count(),
      lots: await prisma.transferCostReconstructionLotRecord.count(),
      openings: await prisma.annualOpeningPositionInputRecord.count(),
    };

    const put = await request(app.getHttpServer())
      .put('/api/v1/briefing/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send(CUSTOM)
      .expect(200);
    expect(put.body.data).toMatchObject({ ...CUSTOM, userId });

    const get = await request(app.getHttpServer())
      .get('/api/v1/briefing/preferences')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(get.body.data).toMatchObject(CUSTOM);
    expect(await prisma.briefingPreferenceRecord.count()).toBe(1);

    expect(await prisma.transaction.count()).toBe(before.transactions);
    expect(await prisma.transferCostReconstructionRecord.count()).toBe(before.reconstructions);
    expect(await prisma.transferCostReconstructionLotRecord.count()).toBe(before.lots);
    expect(await prisma.annualOpeningPositionInputRecord.count()).toBe(before.openings);
  });

  it('is idempotent on the same semantic payload', async () => {
    await request(app.getHttpServer())
      .put('/api/v1/briefing/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send(CUSTOM)
      .expect(200);
    const second = await request(app.getHttpServer())
      .put('/api/v1/briefing/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send(CUSTOM)
      .expect(200);
    expect(second.body.data).toMatchObject(CUSTOM);
    expect(await prisma.briefingPreferenceRecord.count()).toBe(1);
  });

  it('rejects invalid enums and client-provided userId', async () => {
    await request(app.getHttpServer())
      .put('/api/v1/briefing/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...DEFAULTS, density: 'HUGE' })
      .expect(400);

    await request(app.getHttpServer())
      .put('/api/v1/briefing/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...DEFAULTS, userId })
      .expect(400);

    expect(await prisma.briefingPreferenceRecord.count()).toBe(0);
  });
});
