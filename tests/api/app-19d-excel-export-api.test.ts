import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  createTestApp,
  closeTestApp,
  cleanDatabase,
  seedBaseFixtures,
  createAuthenticatedUserSession,
} from './setup';

describe('API Integration: GET /api/v1/portfolios/:portfolioId/export/excel (APP-19D)', () => {
  let app: INestApplication;
  let userToken: string;
  let portfolioId: string;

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
    const auth = await createAuthenticatedUserSession(fixtures.userId);
    userToken = auth.token;
  });

  it('rejects unauthenticated request with 401 Unauthorized', async () => {
    const res = await request(app.getHttpServer()).get(
      `/api/v1/portfolios/${portfolioId}/export/excel`
    );

    expect(res.status).toBe(401);
  });

  it('returns 404 for non-existent portfolio or unauthorized portfolio (anti-enumeration invariant)', async () => {
    const unknownId = '99999999-9999-4999-8999-999999999999';
    const res = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${unknownId}/export/excel`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(404);
  });

  it('returns 200 with Excel binary, proper Content-Type and Content-Disposition headers', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/export/excel`)
      .set('Authorization', `Bearer ${userToken}`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    expect(res.headers['content-disposition']).toMatch(
      /attachment; filename="Atlas_Posicoes_Test_Portfolio_\d{4}-\d{2}-\d{2}\.xlsx"/
    );
    expect(res.body).toBeDefined();

    // Verify binary integrity using ExcelJS
    const workbook = new ExcelJS.Workbook();
    const buffer = Buffer.isBuffer(res.body) ? res.body : Buffer.from(res.body);
    await workbook.xlsx.load(buffer);

    const worksheet = workbook.getWorksheet('Posições');
    expect(worksheet).toBeDefined();

    // Verify row 1 title block
    const title = worksheet?.getCell('A1').value;
    expect(String(title)).toContain('Atlas Invest — Posições Consolidadas (Test Portfolio)');

    // Verify row 4 headers
    const row4 = worksheet?.getRow(4);
    expect(row4?.getCell(1).value).toBe('Ticker');
    expect(row4?.getCell(2).value).toBe('Ativo');
    expect(row4?.getCell(4).value).toBe('Quantidade');
  });
});
