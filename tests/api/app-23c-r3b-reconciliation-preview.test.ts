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

describe('API Integration: Avenue Statement Read-Only Reconciliation Diagnostics (APP-23C-R3B)', () => {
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

    // 3. Asset STNE on NASDAQ
    const stneAsset = await prisma.asset.create({
      data: {
        ticker: 'STNE',
        name: 'StoneCo Ltd. Class A Common Shares',
        type: 'STOCK',
        currency: 'USD',
        exchange: 'NASDAQ',
      },
    });

    // 4. Asset CRM on NYSE
    const crmAsset = await prisma.asset.create({
      data: {
        ticker: 'CRM',
        name: 'Salesforce, Inc. Common Stock',
        type: 'STOCK',
        currency: 'USD',
        exchange: 'NYSE',
      },
    });

    // 5. STNE BUY transaction on 2026-08-14 (quantity 2.53778)
    const stneTx = await prisma.transaction.create({
      data: {
        portfolioId,
        accountId: acc.id,
        assetId: stneAsset.id,
        type: 'BUY',
        tradeDate: new Date('2026-08-14T00:00:00.000Z'),
        settlementDate: new Date('2026-08-17T00:00:00.000Z'),
        quantity: '2.53778',
        unitPrice: '9.55',
        currency: 'USD',
        externalId: 'AVENUE-CONF-025847080-AVA0817',
      },
    });

    // 6. CRM DIVIDEND transaction on 2026-09-10 (quantity null, gross 0.40, withholding 0.12, net 0.28)
    const crmDivTx = await prisma.transaction.create({
      data: {
        portfolioId,
        accountId: acc.id,
        assetId: crmAsset.id,
        type: 'DIVIDEND',
        tradeDate: new Date('2026-09-10T00:00:00.000Z'),
        settlementDate: new Date('2026-09-10T00:00:00.000Z'),
        quantity: null,
        unitPrice: null,
        amount: '0.40',
        taxes: '0.12',
        currency: 'USD',
        externalId: 'AVENUE-DIV-012345678-2026-09-10-CRM',
      },
    });

    return { inst, acc, stneAsset, crmAsset, stneTx, crmDivTx };
  }

  it('produces pure read-only reconciliation diagnostics comparing statement snapshot against ledger state', async () => {
    const { acc } = await seedAvenueStructuralSetup();

    const txCountBefore = await prisma.transaction.count();
    expect(txCountBefore).toBe(2);

    const res = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/imports/preview`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        sourceType: 'AVENUE_PDF',
        fileName: 'Stmt_20261031.pdf',
        content: base64Statement,
      });

    expect(res.status).toBe(200);
    const preview = res.body.data;

    // Zero writes check
    const txCountAfter = await prisma.transaction.count();
    expect(txCountAfter).toBe(txCountBefore);

    // Avenue Statement metadata is present (Layer 1)
    expect(preview.avenueStatement).toBeDefined();
    expect(preview.avenueStatement.positions).toHaveLength(3);
    expect(preview.avenueStatement.cashSnapshots).toHaveLength(3);

    // Avenue Statement reconciliation diagnostics (Layer 2)
    const recon = preview.avenueReconciliation;
    expect(recon).toBeDefined();
    expect(recon.asOfDate).toBe('2026-10-31');
    expect(recon.account.status).toBe('RESOLVED');
    expect(recon.account.label).toBe('012345678');
    expect(recon.account.accountId).toBe(acc.id);

    // Summary checks
    expect(recon.summary.totalStatementPositions).toBe(3);
    expect(recon.summary.matched).toBe(0);
    expect(recon.summary.quantityMismatch).toBe(1); // STNE
    expect(recon.summary.statementOnly).toBe(1); // CRM (dividend only, 0 custody)
    expect(recon.summary.unresolvedAssets).toBe(1); // XP (uncataloged)

    // Position diagnostics
    const stneItem = recon.items.find((i: any) => i.ticker === 'STNE');
    expect(stneItem).toBeDefined();
    expect(stneItem.statementQuantity).toBe('5.13513');
    expect(stneItem.ledgerQuantity).toBe('2.53778');
    expect(stneItem.deltaQuantity).toBe('2.59735');
    expect(stneItem.status).toBe('QUANTITY_MISMATCH');
    expect(stneItem.reason).toBe('HISTORICAL_ACTIVITY_MISSING');

    const crmItem = recon.items.find((i: any) => i.ticker === 'CRM');
    expect(crmItem).toBeDefined();
    expect(crmItem.statementQuantity).toBe('0.9173');
    expect(crmItem.ledgerQuantity).toBe('0');
    expect(crmItem.deltaQuantity).toBe('0.9173');
    expect(crmItem.status).toBe('STATEMENT_POSITION_ONLY');
    expect(crmItem.reason).toBe('NO_LEDGER_HISTORY');

    const xpItem = recon.items.find((i: any) => i.ticker === 'XP');
    expect(xpItem).toBeDefined();
    expect(xpItem.status).toBe('ASSET_UNRESOLVED');
    expect(xpItem.reason).toBe('ASSET_NOT_MAPPED');
    expect(xpItem.ledgerQuantity).toBeNull();

    // Cash diagnostics
    expect(recon.cash.statementTotalCash).toBe('1.67');
    expect(recon.cash.status).toBe('CASH_HISTORY_INCOMPLETE');
    expect(recon.cash.reason).toBe('LEDGER_CASH_UNAVAILABLE');
    expect(recon.cash.ledgerCash).toBeNull();
    expect(recon.cash.components).toHaveLength(3);

    // Candidate rows (Layer 3)
    expect(preview.candidates).toHaveLength(1);
    expect(preview.candidates[0].ticker).toBe('CRM');
    expect(preview.candidates[0].operation).toBe('DIVIDEND');
    expect(preview.candidates[0].status).toBe('NEEDS_REVIEW');
    expect(preview.candidates[0].duplicate).toBe('PROBABLE_DUPLICATE');
  });
});
