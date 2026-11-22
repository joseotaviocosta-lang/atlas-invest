import * as fs from 'node:fs';
import * as path from 'node:path';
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

const FIXTURES_DIR = path.resolve(__dirname, '../import-engine/fixtures/avenue');

describe('API Integration: Avenue Single-Event Confirmation & Safety Gating (APP-23C-R2A)', () => {
  let app: INestApplication;
  let portfolioId: string;
  let authToken: string;
  const prisma = getTestPrismaClient();

  const confirmationContent = fs.readFileSync(
    path.join(FIXTURES_DIR, 'trade-confirmation.txt'),
    'utf8',
  );
  const statementContent = fs.readFileSync(
    path.join(FIXTURES_DIR, 'monthly-statement.txt'),
    'utf8',
  );

  const base64Confirmation = Buffer.from(confirmationContent, 'utf8').toString('base64');
  const base64Statement = Buffer.from(statementContent, 'utf8').toString('base64');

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
    const session = await createAuthenticatedUserSession(fixtures.userId);
    authToken = session.token;
  });

  it('rejects batch confirmation for AVENUE_PDF when selectedRowNumber is omitted', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        sourceType: 'AVENUE_PDF',
        fileName: 'Confirm_20261021.pdf',
        content: base64Confirmation,
        decisions: [{ rowNumber: 1, action: 'import' }],
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('seleção unitária');
  });

  it('rejects confirmation of Avenue investment statement layout (snapshots / dividends)', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        sourceType: 'AVENUE_PDF',
        fileName: 'Stmt_20261031.pdf',
        content: base64Statement,
        selectedRowNumber: 1,
        decisions: [{ rowNumber: 1, action: 'import' }],
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('extratos Avenue');
  });

  it('rejects confirmation when Avenue account is not resolved (NEEDS_REVIEW)', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        sourceType: 'AVENUE_PDF',
        fileName: 'Confirm_20261021.pdf',
        content: base64Confirmation,
        selectedRowNumber: 1,
        decisions: [{ rowNumber: 1, action: 'import' }],
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('conta de custódia Avenue não foi resolvida');
  });

  it('previews with trade confirmation metadata and confirms exactly ONE single event when READY', async () => {
    // 1. Setup Avenue Institution
    const avenueInstitution = await prisma.institution.create({
      data: {
        name: 'Avenue Securities LLC',
        type: 'BROKER',
        country: 'US',
      },
    });

    // 2. Setup Avenue Account in USD
    const avenueAccount = await prisma.account.create({
      data: {
        portfolioId,
        institutionId: avenueInstitution.id,
        name: 'Avenue Securities - Conta Investimento USD',
        currency: 'USD',
        status: 'ACTIVE',
      },
    });

    // 3. Setup STNE Asset on NASDAQ
    const stneAsset = await prisma.asset.create({
      data: {
        ticker: 'STNE',
        name: 'StoneCo Ltd. Class A',
        exchange: 'NASDAQ',
        currency: 'USD',
        type: 'STOCK',
      },
    });

    // 4. Preview the confirmation PDF
    const previewRes = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/imports/preview`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        sourceType: 'AVENUE_PDF',
        fileName: 'Confirm_20261021.pdf',
        content: base64Confirmation,
      });

    expect(previewRes.status).toBe(200);
    const previewData = previewRes.body.data;
    expect(previewData.detectedLayout).toBe('AVENUE_TRADE_CONFIRMATION');
    expect(previewData.candidates).toHaveLength(1);

    const cand = previewData.candidates[0];
    expect(cand.status).toBe('READY');
    expect(cand.assetId).toBe(stneAsset.id);
    expect(cand.accountId).toBe(avenueAccount.id);
    expect(cand.exchange).toBe('NASDAQ');
    expect(cand.cusip).toBe('G85158106');
    expect(cand.tradeNumber).toBe('AVA0817');
    expect(cand.settlementDate).toBe('2026-08-17');
    expect(cand.principal).toBe('24.23');

    // Count transactions before
    const countBefore = await prisma.transaction.count({
      where: { portfolioId },
    });

    // 5. Confirm single event (selectedRowNumber: 1)
    const confirmRes = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        sourceType: 'AVENUE_PDF',
        fileName: 'Confirm_20261021.pdf',
        content: base64Confirmation,
        selectedRowNumber: 1,
        decisions: [{ rowNumber: 1, action: 'import' }],
      });

    expect(confirmRes.status).toBe(201);
    const receipt = confirmRes.body.data;
    expect(receipt.created).toBe(1);
    expect(receipt.transactionIds).toHaveLength(1);
    expect(receipt.source).toBe('AVENUE_PDF');
    expect(receipt.sourceRowNumber).toBe(1);
    expect(receipt.sourceEventIdentity).toBe('AVA0817');

    // Count transactions after: exactly 1 new transaction created
    const countAfter = await prisma.transaction.count({
      where: { portfolioId },
    });
    expect(countAfter).toBe(countBefore + 1);

    // Verify persisted transaction
    const createdTx = await prisma.transaction.findUnique({
      where: { id: receipt.transactionIds[0] },
    });
    expect(createdTx).toBeDefined();
    expect(createdTx?.type).toBe('BUY');
    expect(createdTx?.assetId).toBe(stneAsset.id);
    expect(createdTx?.accountId).toBe(avenueAccount.id);
    expect(createdTx?.quantity.toString()).toBe('2.53778');
    expect(createdTx?.unitPrice?.toString()).toBe('9.5477');
    expect(createdTx?.currency).toBe('USD');
    expect(createdTx?.externalId).toBe('AVA0817');
    expect(createdTx?.tradeDate.toISOString().substring(0, 10)).toBe('2026-08-14');
  });

  it('rejects duplicate confirmation if already persisted in ledger', async () => {
    // Setup Avenue Institution, Account and Asset
    const inst = await prisma.institution.create({
      data: { name: 'Avenue Securities LLC', type: 'BROKER', country: 'US' },
    });
    const acc = await prisma.account.create({
      data: { portfolioId, institutionId: inst.id, name: 'Avenue USD', currency: 'USD', status: 'ACTIVE' },
    });
    const asset = await prisma.asset.create({
      data: { ticker: 'STNE', name: 'StoneCo Ltd.', exchange: 'NASDAQ', currency: 'USD', type: 'STOCK' },
    });

    // Confirm once
    const firstConfirm = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        sourceType: 'AVENUE_PDF',
        fileName: 'Confirm_20261021.pdf',
        content: base64Confirmation,
        selectedRowNumber: 1,
        decisions: [{ rowNumber: 1, action: 'import' }],
      });
    expect(firstConfirm.status).toBe(201);

    // Second confirm of the same event must be rejected
    const secondConfirm = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        sourceType: 'AVENUE_PDF',
        fileName: 'Confirm_20261021.pdf',
        content: base64Confirmation,
        selectedRowNumber: 1,
        decisions: [{ rowNumber: 1, action: 'import' }],
      });

    expect(secondConfirm.status).toBe(400);
    expect(secondConfirm.body.message).toContain('duplicatas');
  });
});
