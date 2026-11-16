import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import {
  createTestApp,
  closeTestApp,
  cleanDatabase,
  seedBaseFixtures,
  createAuthenticatedUserSession,
} from './setup';

describe('API Integration: Annual IRPF Support Report (APP-20E)', () => {
  let app: INestApplication;
  let userToken: string;
  let otherUserToken: string;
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
    userId = fixtures.userId;
    const auth = await createAuthenticatedUserSession(userId);
    userToken = auth.token;

    // Create a second user for cross-tenant / anti-enumeration verification
    const prisma = (await import('../database/setup')).getTestPrismaClient();
    const otherUser = await prisma.user.create({
      data: {
        id: '55555555-5555-4555-8555-555555555555',
        email: 'other-fiscal-user@atlas.dev',
        name: 'Other Fiscal User',
        passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$dummyhash$abcdefghijklmnopqrstuvwxyz0123456789',
      },
    });
    const otherAuth = await createAuthenticatedUserSession(otherUser.id);
    otherUserToken = otherAuth.token;
  });

  it('rejects unauthenticated request with 401 Unauthorized', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/fiscal/annual/2025/reporting');
    expect(res.status).toBe(401);
  });

  it('rejects invalid or out-of-range calendar years with 400 Bad Request', async () => {
    const resLow = await request(app.getHttpServer())
      .get('/api/v1/fiscal/annual/1899/reporting')
      .set('Authorization', `Bearer ${userToken}`);
    expect(resLow.status).toBe(400);

    const resHigh = await request(app.getHttpServer())
      .get('/api/v1/fiscal/annual/2101/reporting')
      .set('Authorization', `Bearer ${userToken}`);
    expect(resHigh.status).toBe(400);

    const resString = await request(app.getHttpServer())
      .get('/api/v1/fiscal/annual/invalid-year/reporting')
      .set('Authorization', `Bearer ${userToken}`);
    expect(resString.status).toBe(400);
  });

  it('returns 200 with structured authoritative report for empty portfolio', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/fiscal/annual/2025/reporting')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();

    const data = res.body.data;
    expect(data.calendarYear).toBe(2025);
    expect(data.declarationExercise).toBe(2026);
    expect(data.disclaimer).toContain('Documento de suporte e conferência');
    expect(data.disclaimer).toContain('Não substitui');
    expect(Array.isArray(data.sections)).toBe(true);

    // Verifies canonical sections structure
    const sectionNames = data.sections.map((s: { section: string }) => s.section);
    expect(sectionNames).toContain('BENS_E_DIREITOS');
    expect(sectionNames).toContain('RENDIMENTOS_ISENTOS');
    expect(sectionNames).toContain('RENDIMENTOS_EXCLUSIVOS');
    expect(sectionNames).toContain('RENDA_VARIAVEL_MENSAL');
  });

  it('maintains strict user isolation and does not leak cross-user fiscal packages', async () => {
    // Calling as otherUserToken produces a clean package scoped to otherUser
    const res = await request(app.getHttpServer())
      .get('/api/v1/fiscal/annual/2025/reporting')
      .set('Authorization', `Bearer ${otherUserToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.taxSubjectId).toBe('55555555-5555-4555-8555-555555555555');
  });
});
