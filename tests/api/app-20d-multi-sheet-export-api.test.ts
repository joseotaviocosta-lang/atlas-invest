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

describe('API Integration: Multi-Sheet Excel Export (APP-20D)', () => {
  let app: INestApplication;
  let userToken: string;
  let otherUserToken: string;
  let portfolioId: string;
  let otherPortfolioId: string;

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

    // Create a second user and session for cross-tenant / anti-enumeration verification
    const prisma = (await import('../database/setup')).getTestPrismaClient();
    const otherUser = await prisma.user.create({
      data: {
        id: '55555555-5555-4555-8555-555555555555',
        email: 'other-user@atlas.dev',
        name: 'Other User',
        passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$dummyhash$abcdefghijklmnopqrstuvwxyz0123456789',
      },
    });
    const otherAuth = await createAuthenticatedUserSession(otherUser.id);
    otherUserToken = otherAuth.token;
  });

  it('rejects unauthenticated request with 401 Unauthorized', async () => {
    const res = await request(app.getHttpServer()).get(
      `/api/v1/portfolios/${portfolioId}/export/excel`
    );

    expect(res.status).toBe(401);
  });

  it('returns 404 for non-existent portfolio or unauthorized portfolio (anti-enumeration invariant)', async () => {
    const unknownId = '99999999-9999-4999-8999-999999999999';
    const resUnknown = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${unknownId}/export/excel`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(resUnknown.status).toBe(404);

    // Other user attempting to access portfolioId must get 404, never 403
    const resForbidden = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/export/excel`)
      .set('Authorization', `Bearer ${otherUserToken}`);

    expect(resForbidden.status).toBe(404);
  });

  it('returns 200 with Excel binary containing exactly 3 sheets: Posições, Proventos, and Movimentações', async () => {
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
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.body).toBeDefined();

    // Verify binary integrity using ExcelJS
    const workbook = new ExcelJS.Workbook();
    const buffer = Buffer.isBuffer(res.body) ? res.body : Buffer.from(res.body);
    await workbook.xlsx.load(buffer);

    // Must have exactly 3 worksheets
    expect(workbook.worksheets.length).toBe(3);
    const sheetNames = workbook.worksheets.map((ws) => ws.name);
    expect(sheetNames).toEqual(['Posições', 'Proventos', 'Movimentações']);

    // Sheet 1: Posições
    const posSheet = workbook.getWorksheet('Posições');
    expect(posSheet).toBeDefined();
    const titlePos = posSheet?.getCell('A1').value;
    expect(String(titlePos)).toContain('Atlas Invest — Posições Consolidadas (Test Portfolio)');
    const posRow4 = posSheet?.getRow(4);
    expect(posRow4?.getCell(1).value).toBe('Ticker');
    expect(posRow4?.getCell(2).value).toBe('Ativo');
    expect(posRow4?.getCell(4).value).toBe('Quantidade');

    // Sheet 2: Proventos
    const provSheet = workbook.getWorksheet('Proventos');
    expect(provSheet).toBeDefined();
    const titleProv = provSheet?.getCell('A1').value;
    expect(String(titleProv)).toContain('Atlas Invest — Proventos Recebidos (Test Portfolio)');
    const provRow4 = provSheet?.getRow(4);
    expect(provRow4?.getCell(1).value).toBe('Data');
    expect(provRow4?.getCell(2).value).toBe('Ticker');
    expect(provRow4?.getCell(3).value).toBe('Tipo de Provento');
    expect(String(provRow4?.getCell(6).value)).toContain('Valor Líquido');

    // Sheet 3: Movimentações
    const movSheet = workbook.getWorksheet('Movimentações');
    expect(movSheet).toBeDefined();
    const titleMov = movSheet?.getCell('A1').value;
    expect(String(titleMov)).toContain('Atlas Invest — Extrato de Movimentações (Test Portfolio)');
    const movRow4 = movSheet?.getRow(4);
    expect(movRow4?.getCell(1).value).toBe('Data do Negócio');
    expect(movRow4?.getCell(2).value).toBe('Ticker');
    expect(movRow4?.getCell(3).value).toBe('Operação');
    expect(String(movRow4?.getCell(6).value)).toContain('Valor Total');
  });
});
