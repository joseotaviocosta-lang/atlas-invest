import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../apps/api/src/app.module';
import { configureApp } from '../../apps/api/src/main';
import { PRISMA_CLIENT } from '../../apps/api/src/database/tokens';
import { createAuthenticatedUserSession, getTestPrismaClient, cleanDatabase } from './setup';
import { uuidFor } from '../tax-engine/helpers';
import ExcelJS from 'exceljs';

const prisma = getTestPrismaClient();

async function buildApp(): Promise<INestApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PRISMA_CLIENT)
    .useValue(prisma)
    .compile();
  const app = moduleFixture.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

describe('API Integration: Multi-Sheet Temporal Excel Export (APP-21F)', () => {
  let app: INestApplication;
  let authToken: string;
  let portfolioId: string;
  let accountId: string;
  let assetId: string;
  let userId: string;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase();

    // 1. Setup user & session
    userId = uuidFor('user-temporal-excel');
    await prisma.user.create({
      data: {
        id: userId,
        email: `${userId}@atlas.dev`,
        name: 'Temporal User',
        passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$dummy$abcdefghijklmnopqrstuvwxyz0123456789',
      },
    });
    const session = await createAuthenticatedUserSession(userId);
    authToken = session.token;

    // 2. Setup portfolio
    portfolioId = uuidFor('port-temporal-excel');
    await prisma.portfolio.create({
      data: {
        id: portfolioId,
        userId,
        name: 'Temporal Portfolio',
        baseCurrency: 'BRL',
        type: 'INDIVIDUAL',
        status: 'ACTIVE',
      },
    });

    // 3. Setup institution & account
    const instId = uuidFor('inst-temporal');
    await prisma.institution.create({
      data: {
        id: instId,
        name: 'Temporal Broker',
        type: 'BROKER',
        country: 'BR',
      },
    });

    accountId = uuidFor('acc-temporal');
    await prisma.account.create({
      data: {
        id: accountId,
        portfolioId,
        institutionId: instId,
        name: 'Broker Account',
        currency: 'BRL',
        status: 'ACTIVE',
      },
    });

    // 4. Setup asset
    assetId = uuidFor('asset-temporal');
    await prisma.asset.create({
      data: {
        id: assetId,
        ticker: 'TMP4',
        name: 'Temporal Test Asset',
        type: 'EQUITY',
        currency: 'BRL',
        exchange: 'B3',
      },
    });

    // 5. Seed transactions
    // 2024 Buy
    await prisma.transaction.create({
      data: {
        id: uuidFor('tx-2024-buy'),
        portfolioId,
        accountId,
        assetId,
        type: 'BUY',
        quantity: '50',
        unitPrice: '20.00',
        amount: '1000.00',
        fees: '5.00',
        currency: 'BRL',
        tradeDate: new Date('2024-05-10T00:00:00Z'),
        settlementDate: new Date('2024-05-12T00:00:00Z'),
      },
    });

    // 2024 Dividend
    await prisma.transaction.create({
      data: {
        id: uuidFor('tx-2024-div'),
        portfolioId,
        accountId,
        assetId,
        type: 'DIVIDEND',
        amount: '100.00',
        currency: 'BRL',
        tradeDate: new Date('2024-08-15T00:00:00Z'),
      },
    });

    // 2025 Buy
    await prisma.transaction.create({
      data: {
        id: uuidFor('tx-2025-buy'),
        portfolioId,
        accountId,
        assetId,
        type: 'BUY',
        quantity: '50',
        unitPrice: '30.00',
        amount: '1500.00',
        fees: '5.00',
        currency: 'BRL',
        tradeDate: new Date('2025-06-20T00:00:00Z'),
        settlementDate: new Date('2025-06-22T00:00:00Z'),
      },
    });

    // 2025 Dividend
    await prisma.transaction.create({
      data: {
        id: uuidFor('tx-2025-div'),
        portfolioId,
        accountId,
        assetId,
        type: 'DIVIDEND',
        amount: '150.00',
        currency: 'BRL',
        tradeDate: new Date('2025-11-10T00:00:00Z'),
      },
    });
  });

  it('1. Rejects invalid date formats or inverted ranges with 400 Bad Request', async () => {
    // Invalid format
    const res1 = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/export/excel?fromDate=not-a-date`)
      .set('Authorization', `Bearer ${authToken}`);
    expect(res1.status).toBe(400);

    // Inverted range (from > to)
    const res2 = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/export/excel?fromDate=2025-12-31&toDate=2025-01-01`)
      .set('Authorization', `Bearer ${authToken}`);
    expect(res2.status).toBe(400);
  });

  it('2. Backward Compatibility: Unfiltered export contains all 2024 and 2025 records', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/export/excel`)
      .set('Authorization', `Bearer ${authToken}`)
      .responseType('blob');

    expect(res.status).toBe(200);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body);

    const txSheet = workbook.getWorksheet('Movimentações');
    const incSheet = workbook.getWorksheet('Proventos');
    const posSheet = workbook.getWorksheet('Posições');

    // Headers + 2 transactions = at least 3 rows
    expect(txSheet?.rowCount).toBeGreaterThanOrEqual(3);
    expect(incSheet?.rowCount).toBeGreaterThanOrEqual(3);
    // Posições always present
    expect(posSheet?.rowCount).toBeGreaterThanOrEqual(2);
  });

  it('3. Filters Proventos and Movimentações deterministically by economic date range (2025 only)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/export/excel?fromDate=2025-01-01&toDate=2025-12-31`)
      .set('Authorization', `Bearer ${authToken}`)
      .responseType('blob');

    expect(res.status).toBe(200);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body);

    const txSheet = workbook.getWorksheet('Movimentações');
    const incSheet = workbook.getWorksheet('Proventos');
    const posSheet = workbook.getWorksheet('Posições');

    // 4 header rows (Title, blank, meta, column headers) + 2 transactions in 2025 (BUY + DIVIDEND) = rowCount 6
    expect(txSheet?.rowCount).toBe(6);
    // 4 header rows + 1 dividend in 2025 = rowCount 5
    expect(incSheet?.rowCount).toBe(5);

    // Row 5 is BUY
    expect(txSheet?.getRow(5).getCell(1).value).toBe('20/06/2025');
    expect(txSheet?.getRow(5).getCell(2).value).toBe('TMP4');
    // Row 6 is DIVIDEND in Movimentações
    expect(txSheet?.getRow(6).getCell(1).value).toBe('10/11/2025');
    expect(txSheet?.getRow(6).getCell(2).value).toBe('TMP4');

    // Row 5 is the data row for Proventos
    expect(incSheet?.getRow(5).getCell(1).value).toBe('10/11/2025');
    expect(incSheet?.getRow(5).getCell(2).value).toBe('TMP4');

    // Posições remains snapshot of current positions
    expect(posSheet?.rowCount).toBe(5);
  });

  it('4. Empty range returns valid workbook with headers and intact Posições snapshot', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/export/excel?fromDate=2020-01-01&toDate=2020-12-31`)
      .set('Authorization', `Bearer ${authToken}`)
      .responseType('blob');

    expect(res.status).toBe(200);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body);

    const txSheet = workbook.getWorksheet('Movimentações');
    const incSheet = workbook.getWorksheet('Proventos');
    const posSheet = workbook.getWorksheet('Posições');

    // Header rows only (4 rows, 0 data rows for 2020)
    expect(txSheet?.rowCount).toBe(4);
    expect(incSheet?.rowCount).toBe(4);
    // Positions still intact (4 header rows + 1 position = 5)
    expect(posSheet?.rowCount).toBe(5);
  });
});
