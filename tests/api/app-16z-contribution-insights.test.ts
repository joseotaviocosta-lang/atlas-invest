import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import {
  createTestApp,
  closeTestApp,
  cleanDatabase,
  seedBaseFixtures,
  createAuthenticatedUserSession,
  getTestPrismaClient,
} from './setup';

describe('API Integration: APP-16Z Historical Contribution Insights & Goal Consistency', () => {
  let app: INestApplication;
  let userToken: string;
  let portfolioId: string;
  let accountId: string;
  let userId: string;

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
    accountId = fixtures.accountId;
    userId = fixtures.userId;
    const auth = await createAuthenticatedUserSession(userId);
    userToken = auth.token;
  });

  it('Anti-enumeration: 404 for missing portfolio or other user portfolio', async () => {
    const fakeId = randomUUID();
    await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${fakeId}/contribution-insights`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(404);

    // Another user's portfolio
    const prisma = getTestPrismaClient();
    const otherUserId = randomUUID();
    await prisma.user.create({
      data: {
        id: otherUserId,
        email: 'other-user-16z@atlas.dev',
        name: 'Other User 16Z',
        passwordHash: 'dummy_hash_16z',
      },
    });
    const otherUser = await createAuthenticatedUserSession(otherUserId);
    await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/contribution-insights`)
      .set('Authorization', `Bearer ${otherUser.token}`)
      .expect(404);
  });

  it('Validation: 400 for invalid range (from after to, or exceeding 60 months)', async () => {
    // from after to
    await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/contribution-insights?from=2026-11&to=2025-01`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(400);

    // range > 60 months
    await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/contribution-insights?from=2020-01&to=2026-11`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(400);
  });

  it('Canonical response contract and composition routes equality', async () => {
    const prisma = getTestPrismaClient();

    // Goal for 2026
    await prisma.portfolioContributionGoal.create({
      data: {
        id: randomUUID(),
        portfolioId,
        amount: '2000.00',
        currency: 'BRL',
        effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
        effectiveTo: null,
      },
    });

    // Plan for 2026-01
    const planId = randomUUID();
    await prisma.portfolioContributionPlan.create({
      data: {
        id: planId,
        portfolioId,
        name: 'Plano Janeiro 2026',
        plannedDate: new Date('2026-01-15T00:00:00.000Z'),
        currency: 'BRL',
        status: 'COMPLETED',
        completedAt: new Date('2026-01-20T10:00:00.000Z'),
        items: {
          create: [
            {
              id: randomUUID(),
              category: 'AÇÕES',
              amount: '2000.00',
            },
          ],
        },
      },
    });

    // Direct endpoint: /api/v1/portfolios/:id/contribution-insights
    const res1 = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/contribution-insights?from=2026-01&to=2026-06`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    // Composition route: /api/v1/portfolios/:id/monthly-progress/insights
    const res2 = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/monthly-progress/insights?from=2026-01&to=2026-06`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    expect(res1.body.data).toEqual(res2.body.data);

    const insights = res1.body.data;
    expect(insights.portfolioId).toBe(portfolioId);
    expect(insights.period.monthsInRange).toBe(6);
    expect(insights.goalCoverage.monthsWithGoal).toBe(6);
    expect(insights.goalCoverage.coveragePercent).toBe(100.0);
    expect(insights.planCoverage.monthsWithPlan).toBe(1);
    expect(insights.planCompletion.plansCreated).toBe(1);
    expect(insights.planCompletion.plansCompleted).toBe(1);
    expect(insights.planCompletion.plansClosedInSameMonth).toBe(1);
    expect(insights.executionDistribution.totalPlansEvaluated).toBe(1);
    expect(insights.streaks).toBeDefined();
    expect(insights.safeCopy.behavioralScoringNote).toContain('não constitui nota de disciplina');
    expect(insights.dataQuality.historicalValuationAvailable).toBe(false);
    expect(insights.dataQuality.historicalTargetsAvailable).toBe(false);
    expect(insights.modelVersion).toBe('opportunity-v2.3.1');
  });

  it('Candidates handling: open plans vs completed plans in API', async () => {
    const prisma = getTestPrismaClient();

    // 1. Open plan with candidate link
    const openPlanId = randomUUID();
    await prisma.portfolioContributionPlan.create({
      data: {
        id: openPlanId,
        portfolioId,
        name: 'Plano Aberto',
        plannedDate: new Date('2026-02-10T00:00:00.000Z'),
        currency: 'BRL',
        status: 'PLANNED',
        items: {
          create: [{ id: randomUUID(), category: 'AÇÕES', amount: '1000.00' }],
        },
      },
    });

    const asset = await prisma.asset.create({
      data: {
        id: randomUUID(),
        ticker: 'ITSA4',
        name: 'Itausa PN',
        type: 'STOCK',
        currency: 'BRL',
        exchange: 'B3',
      },
    });
    const txCandId = randomUUID();
    await prisma.transaction.create({
      data: {
        id: txCandId,
        portfolioId,
        accountId,
        assetId: asset.id,
        type: 'BUY',
        tradeDate: new Date('2026-02-12T00:00:00.000Z'),
        settlementDate: new Date('2026-02-14T00:00:00.000Z'),
        amount: '1000.00',
        currency: 'BRL',
        quantity: '10',
        unitPrice: '100.00',
      },
    });

    const res = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/contribution-insights?from=2026-01&to=2026-03`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    const insights = res.body.data;
    expect(insights.candidateReview.openPlansWithCandidates).toBe(1);
    expect(insights.candidateReview.completedPlansWithCandidates).toBe(0);

    const openCandInsight = insights.insights.find(
      (i: any) => i.code === 'OPEN_PLAN_CANDIDATES',
    );
    expect(openCandInsight).toBeDefined();
    expect(openCandInsight.severity).toBe('ATTENTION');
  });

  it('Zero mutations: Database tables remain completely untouched', async () => {
    const prisma = getTestPrismaClient();

    const planCountBefore = await prisma.portfolioContributionPlan.count();
    const linkCountBefore = await prisma.contributionPlanTransactionLink.count();
    const txCountBefore = await prisma.transaction.count();
    const goalCountBefore = await prisma.portfolioContributionGoal.count();

    await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/contribution-insights`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    const planCountAfter = await prisma.portfolioContributionPlan.count();
    const linkCountAfter = await prisma.contributionPlanTransactionLink.count();
    const txCountAfter = await prisma.transaction.count();
    const goalCountAfter = await prisma.portfolioContributionGoal.count();

    expect(planCountAfter).toBe(planCountBefore);
    expect(linkCountAfter).toBe(linkCountBefore);
    expect(txCountAfter).toBe(txCountBefore);
    expect(goalCountAfter).toBe(goalCountBefore);
  });
});
