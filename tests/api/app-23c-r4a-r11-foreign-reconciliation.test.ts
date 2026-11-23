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

describe('API Integration: Foreign Documentary Reconciliation & Gap Tracking (APP-23C-R4A-R11)', () => {
  let app: INestApplication;
  let portfolioId: string;
  let userId: string;
  let authToken: string;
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
    portfolioId = fixtures.portfolioId;
    userId = fixtures.userId;
    const session = await createAuthenticatedUserSession(userId);
    authToken = session.token;
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/imports/reconciliation/foreign`)
      .expect(401);

    expect(res.body.statusCode).toBe(401);
  });

  it('enforces anti-enumeration boundary (returns 404 for another users portfolio)', async () => {
    // Create second user
    const otherUser = await prisma.user.create({
      data: {
        name: 'Other Investor',
        email: 'other@example.com',
        passwordHash: 'dummy-hash',
      },
    });
    const otherSession = await createAuthenticatedUserSession(otherUser.id);

    // Other user attempts to access original user's portfolio reconciliation
    const res = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/imports/reconciliation/foreign`)
      .set('Authorization', `Bearer ${otherSession.token}`)
      .expect(404);

    expect(res.body.statusCode).toBe(404);
  });

  it('returns foreign documentary reconciliation structure with zero ledger writes', async () => {
    const txCountBefore = await prisma.transaction.count();

    const res = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/imports/reconciliation/foreign`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    const txCountAfter = await prisma.transaction.count();
    expect(txCountAfter).toBe(txCountBefore); // Strict zero write

    expect(res.body.data).toBeDefined();
    const rec = res.body.data;
    expect(rec.account).toBeDefined();
    expect(rec.asOfDate).toBeDefined();
    expect(rec.summary).toBeDefined();
    expect(Array.isArray(rec.items)).toBe(true);
  });
});
