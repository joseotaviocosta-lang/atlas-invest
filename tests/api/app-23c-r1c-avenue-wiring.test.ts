import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PreviewPortfolioImportBodySchema } from '../../apps/api/src/modules/imports/dto/portfolio-import.dto';
import {
  createTestApp,
  closeTestApp,
  cleanDatabase,
  seedBaseFixtures,
  getTestPrismaClient,
  createAuthenticatedUserSession,
} from './setup';

const FIXTURES_DIR = path.resolve(__dirname, '../import-engine/fixtures/avenue');

describe('API Integration: Avenue PDF Import UI Wiring & Safety Gate (APP-23C-R1C)', () => {
  let app: INestApplication;
  let portfolioId: string;
  let authToken: string;
  const prisma = getTestPrismaClient();

  const statementContent = fs.readFileSync(
    path.join(FIXTURES_DIR, 'monthly-statement.txt'),
    'utf8',
  );
  const confirmationContent = fs.readFileSync(
    path.join(FIXTURES_DIR, 'trade-confirmation.txt'),
    'utf8',
  );

  const base64Statement = Buffer.from(statementContent, 'utf8').toString('base64');
  const base64Confirmation = Buffer.from(confirmationContent, 'utf8').toString('base64');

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

  describe('Gate 1: Schema Validation for AVENUE_PDF', () => {
    it('accepts AVENUE_PDF in PreviewPortfolioImportBodySchema', () => {
      const parsed = PreviewPortfolioImportBodySchema.safeParse({
        sourceType: 'AVENUE_PDF',
        fileName: 'statement.pdf',
        content: base64Statement,
      });
      expect(parsed.success).toBe(true);
    });

    it('rejects invalid sourceType with validation error', () => {
      const parsed = PreviewPortfolioImportBodySchema.safeParse({
        sourceType: 'UNKNOWN_PDF',
        fileName: 'statement.pdf',
        content: base64Statement,
      });
      expect(parsed.success).toBe(false);
    });
  });

  describe('Gate 2: Preview Endpoint with Avenue PDF Layouts', () => {
    it('previews Avenue monthly statement with snapshots and dividend candidates', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${portfolioId}/imports/preview`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'AVENUE_PDF',
          fileName: 'Stmt_20261031.pdf',
          content: base64Statement,
          provider: 'Avenue',
        });

      expect(res.status).toBe(200);
      const data = res.body.data;
      expect(data.sourceType).toBe('AVENUE_PDF');
      expect(data.provider).toBe('AVENUE');
      expect(data.detectedLayout).toBe('AVENUE_INVESTMENT_STATEMENT');
      expect(data.detectedName).toContain('Investment Account Statement');
      expect(data.sourceIssuerInstitutionCode).toBe('AVENUE');

      // Verify Avenue Statement metadata snapshots
      expect(data.avenueStatement).toBeDefined();
      expect(data.avenueStatement.accountNumber).toBe('012345678');
      expect(data.avenueStatement.summaryTotals.netAccountBalance).toBe('1.67');
      expect(data.avenueStatement.summaryTotals.totalCash).toBe('1.67');
      expect(data.avenueStatement.positions.length).toBeGreaterThan(0);
      expect(data.avenueStatement.cashSnapshots.length).toBeGreaterThan(0);

      // Verify candidates
      expect(data.candidates.length).toBeGreaterThan(0);
      const divRow = data.candidates.find((c: any) => c.ticker === 'CRM');
      expect(divRow).toBeDefined();
      expect(divRow.operation).toBe('DIVIDEND');
      expect(divRow.currency).toBe('USD');
      expect(divRow.status).toBe('NEEDS_REVIEW');
      expect(divRow.amount).toBe('0.40');
      expect(divRow.withholding).toBe('0.12');
      expect(divRow.netAmount).toBe('0.28');
    });

    it('previews Avenue trade confirmation with trade candidates', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${portfolioId}/imports/preview`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'AVENUE_PDF',
          fileName: 'Doc_Confirmation.pdf',
          content: base64Confirmation,
          provider: 'Avenue',
        });

      expect(res.status).toBe(200);
      const data = res.body.data;
      expect(data.sourceType).toBe('AVENUE_PDF');
      expect(data.detectedLayout).toBe('AVENUE_TRADE_CONFIRMATION');
      expect(data.detectedName).toContain('Transaction Confirmation');
      expect(data.candidates.length).toBeGreaterThan(0);
      const buyRow = data.candidates[0];
      expect(buyRow.ticker).toBe('STNE');
      expect(buyRow.currency).toBe('USD');
      expect(buyRow.operation).toBe('BUY');
    });

    it('fails-closed on unrecognized or corrupt content', async () => {
      const corruptBase64 = Buffer.from('Corrupted non-avenue pdf stream', 'utf8').toString('base64');
      const res = await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${portfolioId}/imports/preview`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'AVENUE_PDF',
          fileName: 'corrupt.pdf',
          content: corruptBase64,
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('marcadores estruturais');
    });
  });

  describe('Gate 3: Confirmation Rejection (Zero Ledger Writes)', () => {
    it('strictly forbids confirmation for AVENUE_PDF with 400 Bad Request', async () => {
      const beforeTxCount = await prisma.transaction.count({
        where: { portfolioId },
      });
      const beforeFxCount = await prisma.fxEvent.count({
        where: { portfolioId },
      });

      const confirmRes = await request(app.getHttpServer())
        .post(`/api/v1/portfolios/${portfolioId}/imports/confirm`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'AVENUE_PDF',
          fileName: 'Stmt_20261031.pdf',
          content: base64Statement,
          provider: 'Avenue',
          decisions: [{ rowNumber: 1, action: 'import' }],
        });

      expect(confirmRes.status).toBe(400);
      expect(confirmRes.body.message).toContain(
        'A importação de documentos Avenue está disponível apenas para visualização preliminar (preview). A confirmação no livro-razão será habilitada em fase posterior.',
      );

      // Verify ZERO writes occurred
      const afterTxCount = await prisma.transaction.count({
        where: { portfolioId },
      });
      const afterFxCount = await prisma.fxEvent.count({
        where: { portfolioId },
      });

      expect(afterTxCount).toBe(beforeTxCount);
      expect(afterFxCount).toBe(beforeFxCount);
    });
  });
});
