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

describe('API Integration: GET /api/v1/market/assets/:ticker/fundamentals (APP-19C)', () => {
  let app: INestApplication;
  let userToken: string;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp();
  });

  beforeEach(async () => {
    await cleanDatabase();
    const fixtures = await seedBaseFixtures();
    const auth = await createAuthenticatedUserSession(fixtures.userId);
    userToken = auth.token;
  });

  it('rejects invalid ticker with 400 Bad Request and VALIDATION.INVALID_INPUT', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/market/assets/INVALID;DROP/fundamentals')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION.INVALID_INPUT');
  });

  it('returns canonical fundamentals structure for a valid ticker', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/market/assets/PETR4/fundamentals')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.ticker).toBe('PETR4');
    expect(res.body.data.fundamentals).toBeDefined();
    expect(res.body.data.fundamentals.ticker).toBe('PETR4');
    expect(res.body.data.source).toBeDefined();
    expect(res.body.data.source.provider).toBe('BRAPI');
    expect(['FRESH', 'CACHED', 'STALE', 'UNAVAILABLE']).toContain(res.body.data.source.status);
    expect(res.body.data.source.asOf).toBeDefined();
  });

  it('returns 200 with honest fallback (all nulls) for unknown ticker without crashing', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/market/assets/ZZZZ99/fundamentals')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.ticker).toBe('ZZZZ99');
    expect(res.body.data.fundamentals.priceEarnings).toBeNull();
    expect(res.body.data.fundamentals.priceToBook).toBeNull();
    expect(res.body.data.fundamentals.dividendYield).toBeNull();
    expect(res.body.data.fundamentals.returnOnEquity).toBeNull();
    expect(res.body.data.fundamentals.marketCap).toBeNull();
  });

  it('ensures no token or credential leaks into response payload', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/market/assets/VALE3/fundamentals')
      .set('Authorization', `Bearer ${userToken}`);

    const raw = JSON.stringify(res.body);
    expect(raw).not.toMatch(/bearer/i);
    expect(raw).not.toMatch(/api_key/i);
    expect(raw).not.toMatch(/password/i);
  });
});
