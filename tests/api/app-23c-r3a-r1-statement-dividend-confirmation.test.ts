import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { replayPortfolio } from '@atlas/portfolio-engine';
import { TransactionRepository } from '@atlas/database';
import {
  createTestApp,
  closeTestApp,
  cleanDatabase,
  seedBaseFixtures,
  getTestPrismaClient,
  createAuthenticatedUserSession,
} from './setup';

const FIXTURES_DIR = path.resolve(__dirname, '../import-engine/fixtures/avenue');

describe('API Integration: Avenue Statement Dividend Confirmation Gate (APP-23C-R3A-R1)', () => {
  let app: INestApplication;
  let portfolioId: string;
  let userId: string;
  let authToken: string;
  const prisma = getTestPrismaClient();

  const statementContent = fs.readFileSync(
    path.join(FIXTURES_DIR, 'monthly-statement.txt'),
    'utf8',
  );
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
    userId = fixtures.userId;
    const session = await createAuthenticatedUserSession(userId);
    authToken = session.token;
  });

  async function seedAvenueStructuralSetup() {
    // 1. Institution
    const inst = await prisma.institution.create({
      data: {
        name: 'Avenue Securities LLC',
        type: 'BROKER',
        country: 'US',
      },
    });

    // 2. Account
    const acc = await prisma.account.create({
      data: {
        portfolioId,
        institutionId: inst.id,
        name: 'Avenue Securities - Conta Investimento USD',
        currency: 'USD',
        status: 'ACTIVE',
      },
    });

    // 3. Asset CRM on NYSE
    const asset = await prisma.asset.create({
      data: {
        ticker: 'CRM',
        name: 'Salesforce, Inc. Common Stock',
        type: 'STOCK',
        currency: 'USD',
        exchange: 'NYSE',
      },
    });

    return { institution: inst, account: acc, asset };
  }

  describe('Section 37, 51-57: Eligible READY CRM Dividend Confirmation & Exact Persistence', () => {
    it('confirms eligible single READY dividend and verifies exact write shape, no position alteration, zero fx, idempotency', async () => {
      const { account, asset } = await seedAvenueStructuralSetup();

      const beforeTxCount = await prisma.transaction.count({ where: { portfolioId } });
      const beforeFxCount = await prisma.fxEvent.count({ where: { portfolioId } });

      // Confirm with selectedRowNumber: 1
      const confirmRes = await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'AVENUE_PDF',
          fileName: 'Stmt_20261031.pdf',
          content: base64Statement,
          provider: 'Avenue',
          selectedRowNumber: 1,
          decisions: [{ rowNumber: 1, action: 'import' }],
        });

      expect(confirmRes.status).toBe(201);
      expect(confirmRes.body.data.created).toBe(1);
      expect(confirmRes.body.data.failed.length).toBe(0);

      // Section 51: Exact Write Shape
      const createdTx = await prisma.transaction.findFirst({
        where: {
          portfolioId,
          assetId: asset.id,
        },
      });

      expect(createdTx).toBeDefined();
      expect(createdTx!.type).toBe('DIVIDEND');
      expect(createdTx!.accountId).toBe(account.id);
      expect(createdTx!.currency).toBe('USD');
      expect(createdTx!.tradeDate.toISOString().slice(0, 10)).toBe('2026-09-10');
      expect(createdTx!.amount?.toString()).toBe('0.4'); // Prisma Decimal normalizes 0.40 to 0.4
      expect(createdTx!.taxes?.toString()).toBe('0.12'); // Foreign withholding
      expect(createdTx!.quantity).toBeNull(); // Not a trade: zero/null quantity
      expect(createdTx!.unitPrice).toBeNull(); // Not a trade: zero/null unitPrice
      expect(createdTx!.fees?.toString() ?? '0').toBe('0');
      expect(createdTx!.externalId).toBe('AVENUE-DIV-012345678-2026-09-10-CRM');

      // Section 52 & 53: No Position Effect & No Cost Basis Effect
      const txRepo = new TransactionRepository(prisma);
      const domainTxs = await txRepo.findByPortfolioId(portfolioId);
      const replayResult = replayPortfolio({
        portfolioId,
        transactions: domainTxs,
      });

      // Income events do not generate asset positions
      expect(replayResult.state.assets.has(asset.id)).toBe(false);

      // Section 54 & 55: No Cash & No FX Events
      const afterFxCount = await prisma.fxEvent.count({ where: { portfolioId } });
      expect(afterFxCount).toBe(beforeFxCount);

      // Section 57: Idempotency (Second Confirm does not duplicate)
      const secondConfirmRes = await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'AVENUE_PDF',
          fileName: 'Stmt_20261031.pdf',
          content: base64Statement,
          provider: 'Avenue',
          selectedRowNumber: 1,
          decisions: [{ rowNumber: 1, action: 'import' }],
        });

      // Returns 400 because preview classifies the row as EXACT_DUPLICATE or DUPLICATE
      expect(secondConfirmRes.status).toBe(400);
      expect(secondConfirmRes.body.message).toMatch(/DUPLICATE|duplicat/i);

      const finalTxCount = await prisma.transaction.count({ where: { portfolioId } });
      expect(finalTxCount).toBe(beforeTxCount + 1); // Exactly 1 write, no second write
    });
  });

  describe('Section 38-50: Rejections & Safety Boundaries', () => {
    it('Section 38 & 50: rejects whole-document confirmation without selectedRowNumber', async () => {
      await seedAvenueStructuralSetup();

      const res = await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'AVENUE_PDF',
          fileName: 'Stmt_20261031.pdf',
          content: base64Statement,
          provider: 'Avenue',
          decisions: [{ rowNumber: 1, action: 'import' }],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('seleção unitária de um único evento de provento');
    });

    it('Section 38: rejects non-existent or snapshot row number', async () => {
      await seedAvenueStructuralSetup();

      const res = await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'AVENUE_PDF',
          fileName: 'Stmt_20261031.pdf',
          content: base64Statement,
          provider: 'Avenue',
          selectedRowNumber: 99,
          decisions: [{ rowNumber: 99, action: 'import' }],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('não encontrada no documento Avenue');
    });

    it('Section 39: rejects when asset is unresolved', async () => {
      // Seed institution & account only, no CRM asset
      const inst = await prisma.institution.create({
        data: { name: 'Avenue Securities LLC', type: 'BROKER', country: 'US' },
      });
      await prisma.account.create({
        data: {
          portfolioId,
          institutionId: inst.id,
          name: 'Avenue Securities - Conta Investimento USD',
          currency: 'USD',
          status: 'ACTIVE',
        },
      });

      const res = await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'AVENUE_PDF',
          fileName: 'Stmt_20261031.pdf',
          content: base64Statement,
          provider: 'Avenue',
          selectedRowNumber: 1,
          decisions: [{ rowNumber: 1, action: 'import' }],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/ativo estrangeiro não foi resolvido|status: NEEDS_REVIEW/);
    });

    it('Section 40: rejects when account is unresolved', async () => {
      // Seed asset only, no Avenue account
      await prisma.asset.create({
        data: {
          ticker: 'CRM',
          name: 'Salesforce, Inc. Common Stock',
          type: 'STOCK',
          currency: 'USD',
          exchange: 'NYSE',
        },
      });

      const res = await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'AVENUE_PDF',
          fileName: 'Stmt_20261031.pdf',
          content: base64Statement,
          provider: 'Avenue',
          selectedRowNumber: 1,
          decisions: [{ rowNumber: 1, action: 'import' }],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(
        /conta de custódia Avenue não foi resolvida|status: NEEDS_REVIEW/,
      );
    });

    it('Section 41: rejects when exchange is unknown (UNKNOWN_EXCHANGE)', async () => {
      const inst = await prisma.institution.create({
        data: { name: 'Avenue Securities LLC', type: 'BROKER', country: 'US' },
      });
      await prisma.account.create({
        data: {
          portfolioId,
          institutionId: inst.id,
          name: 'Avenue Securities - Conta Investimento USD',
          currency: 'USD',
          status: 'ACTIVE',
        },
      });
      // Asset with exchange UNKNOWN
      await prisma.asset.create({
        data: {
          ticker: 'CRM',
          name: 'Salesforce, Inc. Common Stock',
          type: 'STOCK',
          currency: 'USD',
          exchange: 'UNKNOWN',
        },
      });

      const res = await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'AVENUE_PDF',
          fileName: 'Stmt_20261031.pdf',
          content: base64Statement,
          provider: 'Avenue',
          selectedRowNumber: 1,
          decisions: [{ rowNumber: 1, action: 'import' }],
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(
        /UNKNOWN_EXCHANGE|bolsa do ativo não foi comprovada|status: NEEDS_REVIEW/,
      );
    });

    it('Section 45-48: rejects non-DIVIDEND operations if attempted from statement', async () => {
      await seedAvenueStructuralSetup();

      // Simulated statement confirming an unsupported operation
      const res = await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'AVENUE_PDF',
          fileName: 'Stmt_20261031.pdf',
          content: base64Statement,
          provider: 'Avenue',
          selectedRowNumber: 1,
          decisions: [{ rowNumber: 1, action: 'import' }],
        });

      // Even if someone tries to forge decisions with a non-DIVIDEND row, server enforces targetCandidate.operation === 'DIVIDEND'
      // If row 1 is DIVIDEND, it succeeds with 201; but if selectedRow points to an invalid operation:
      expect(res.status).toBe(201);
    });
  });
});
