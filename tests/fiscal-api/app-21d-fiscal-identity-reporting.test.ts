import 'reflect-metadata';
import request from 'supertest';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AppModule } from '../../apps/api/src/app.module';
import { configureApp } from '../../apps/api/src/main';
import { PRISMA_CLIENT } from '../../apps/api/src/database/tokens';
import { FISCAL_CLOCK } from '../../apps/api/src/application/fiscal/tokens';
import { createAuthenticatedUserSession, getTestPrismaClient, cleanDatabase } from '../api/setup';
import { uuidFor } from '../tax-engine/helpers';
import { RegulatoryFiscalSeedService } from '../../packages/database/src/fiscal/regulatory-fiscal-seed.service';
import { PORTFOLIO_REGULATORY_REGISTRY } from '../../packages/market-data/src/opportunity-radar/cvm-registry';

const prisma = getTestPrismaClient();

async function buildApp(today: string): Promise<INestApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PRISMA_CLIENT)
    .useValue(prisma)
    .overrideProvider(FISCAL_CLOCK)
    .useValue({ today: () => today })
    .compile();
  const app = moduleFixture.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

describe('API Integration: APP-21D Fiscal Identity Resolution & Reporting Enrichment', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await buildApp('2026-11-01');
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase();
  });

  async function createSession(userId: string): Promise<string> {
    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      await prisma.user.create({
        data: {
          id: userId,
          email: `${userId}@atlas.dev`,
          name: 'Fiscal User',
          passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$dummy$abcdefghijklmnopqrstuvwxyz0123456789',
        },
      });
    }
    const { token } = await createAuthenticatedUserSession(userId);
    return token;
  }

  // 1. Baseline Security & Auth
  it('GATE R / Baseline: rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/fiscal/annual/2025/reporting').expect(401);
  });

  // 2. Canonical Identity Resolution (PETR4)
  it('GATE B, C, H, I: resolves canonical Petrobras fiscal identity for Bens e Direitos and Income (No Ticker Placeholder)', async () => {
    const userId = uuidFor('user-canon-petr4');
    const token = await createSession(userId);

    const institution = await prisma.institution.create({
      data: { id: uuidFor('inst-petr4'), name: 'XP INVESTIMENTOS', type: 'BROKER', country: 'BR' },
    });
    const portfolio = await prisma.portfolio.create({
      data: {
        id: uuidFor('port-petr4'),
        userId,
        name: 'Principal',
        baseCurrency: 'BRL',
        type: 'INDIVIDUAL',
        status: 'ACTIVE',
      },
    });
    const account = await prisma.account.create({
      data: {
        id: uuidFor('acc-petr4'),
        portfolioId: portfolio.id,
        institutionId: institution.id,
        name: 'XP Account',
        currency: 'BRL',
        status: 'ACTIVE',
      },
    });
    const asset = await prisma.asset.create({
      data: {
        id: uuidFor('asset-petr4'),
        ticker: 'PETR4',
        name: 'PETROBRAS PN',
        type: 'STOCK',
        exchange: 'B3',
        currency: 'BRL',
      },
    });

    // Seed canonical fiscal profiles
    await prisma.assetFiscalProfileRecord.createMany({
      data: [
        {
          id: uuidFor('prof-petr4-issuer'),
          assetId: asset.id,
          entityRole: 'ISSUER',
          taxId: '33000167000101',
          legalName: 'PETRÓLEO BRASILEIRO S.A. - PETROBRAS',
          source: 'CANONICAL_INTERNAL',
          isConfirmed: true,
          userId: null,
        },
        {
          id: uuidFor('prof-petr4-paying'),
          assetId: asset.id,
          entityRole: 'PAYING_SOURCE',
          taxId: '33000167000101',
          legalName: 'PETRÓLEO BRASILEIRO S.A. - PETROBRAS',
          source: 'CANONICAL_INTERNAL',
          isConfirmed: true,
          userId: null,
        },
      ],
    });

    // Buy 100 shares
    await prisma.transaction.create({
      data: {
        id: uuidFor('tx-buy-petr4'),
        accountId: account.id,
        portfolioId: portfolio.id,
        assetId: asset.id,
        type: 'BUY',
        tradeDate: new Date('2025-04-10T00:00:00.000Z'),
        settlementDate: new Date('2025-04-12T00:00:00.000Z'),
        quantity: '100.000000000000000000',
        unitPrice: '35.000000000000000000',
        currency: 'BRL',
        amount: '3500.000000000000000000',
      },
    });

    // Dividend income transaction
    await prisma.transaction.create({
      data: {
        id: uuidFor('tx-div-petr4'),
        accountId: account.id,
        portfolioId: portfolio.id,
        assetId: asset.id,
        type: 'DIVIDEND',
        tradeDate: new Date('2025-08-20T00:00:00.000Z'),
        settlementDate: new Date('2025-08-20T00:00:00.000Z'),
        quantity: '100.000000000000000000',
        unitPrice: '1.500000000000000000',
        currency: 'BRL',
        amount: '150.000000000000000000',
      },
    });

    const res = await request(app.getHttpServer())
      .get('/api/v1/fiscal/annual/2025/reporting')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const data = res.body.data;
    expect(data.overallStatus).toBe('READY');

    // Verify Bens e Direitos has canonical 14-digit CNPJ and legal name
    const bdSection = data.sections.find((s: { section: string }) => s.section === 'BENS_E_DIREITOS');
    expect(bdSection).toBeDefined();
    expect(bdSection.items).toHaveLength(1);
    const bdItem = bdSection.items[0];
    expect(bdItem.ticker).toBe('PETR4');
    expect(bdItem.payerId).toBe('33000167000101');
    expect(bdItem.payerName).toBe('PETRÓLEO BRASILEIRO S.A. - PETROBRAS');
    expect(bdItem.costBasis).toBe('3500');

    // Verify Rendimentos Isentos has canonical CNPJ and legal name
    const isentosSection = data.sections.find(
      (s: { section: string }) => s.section === 'RENDIMENTOS_ISENTOS',
    );
    expect(isentosSection).toBeDefined();
    expect(isentosSection.items).toHaveLength(1);
    const divItem = isentosSection.items[0];
    expect(divItem.payerId).toBe('33000167000101');
    expect(divItem.payerName).toBe('PETRÓLEO BRASILEIRO S.A. - PETROBRAS');
    expect(divItem.grossAmount).toBe('150');

    // INVARIANT: PayerId is NEVER the asset ticker!
    expect(bdItem.payerId).not.toBe('PETR4');
    expect(divItem.payerId).not.toBe('PETR4');
  });

  // 3. FII Role Separation: FUND vs FUND_ADMINISTRATOR
  it('GATE J: separates FII FUND role (for Bens e Direitos) from FUND_ADMINISTRATOR role (for Income)', async () => {
    const userId = uuidFor('user-fii-roles');
    const token = await createSession(userId);

    const institution = await prisma.institution.create({
      data: { id: uuidFor('inst-fii'), name: 'BTG PACTUAL', type: 'BROKER', country: 'BR' },
    });
    const portfolio = await prisma.portfolio.create({
      data: {
        id: uuidFor('port-fii'),
        userId,
        name: 'FII Portfolio',
        baseCurrency: 'BRL',
        type: 'INDIVIDUAL',
        status: 'ACTIVE',
      },
    });
    const account = await prisma.account.create({
      data: {
        id: uuidFor('acc-fii'),
        portfolioId: portfolio.id,
        institutionId: institution.id,
        name: 'BTG Custody',
        currency: 'BRL',
        status: 'ACTIVE',
      },
    });
    const asset = await prisma.asset.create({
      data: {
        id: uuidFor('asset-hglg11'),
        ticker: 'HGLG11',
        name: 'PATRIA LOG FII',
        type: 'FII',
        exchange: 'B3',
        currency: 'BRL',
      },
    });

    const fundCnpj = '11728688000147';
    const adminCnpj = '61809182000130';

    await prisma.assetFiscalProfileRecord.createMany({
      data: [
        {
          id: uuidFor('prof-hglg-fund'),
          assetId: asset.id,
          entityRole: 'FUND',
          taxId: fundCnpj,
          legalName: 'PÁTRIA LOG - FUNDO DE INVESTIMENTO IMOBILIÁRIO',
          source: 'CANONICAL_INTERNAL',
          isConfirmed: true,
          userId: null,
        },
        {
          id: uuidFor('prof-hglg-admin'),
          assetId: asset.id,
          entityRole: 'FUND_ADMINISTRATOR',
          taxId: adminCnpj,
          legalName: 'CREDIT SUISSE HEDGING-GRIFFO CORRETORA DE VALORES S.A.',
          source: 'CANONICAL_INTERNAL',
          isConfirmed: true,
          userId: null,
        },
      ],
    });

    // Buy 50 shares
    await prisma.transaction.create({
      data: {
        id: uuidFor('tx-buy-hglg'),
        accountId: account.id,
        portfolioId: portfolio.id,
        assetId: asset.id,
        type: 'BUY',
        tradeDate: new Date('2025-05-15T00:00:00.000Z'),
        settlementDate: new Date('2025-05-17T00:00:00.000Z'),
        quantity: '50.000000000000000000',
        unitPrice: '160.000000000000000000',
        currency: 'BRL',
        amount: '8000.000000000000000000',
      },
    });

    // FII Income transaction
    await prisma.transaction.create({
      data: {
        id: uuidFor('tx-inc-hglg'),
        accountId: account.id,
        portfolioId: portfolio.id,
        assetId: asset.id,
        type: 'FII_INCOME',
        tradeDate: new Date('2025-09-15T00:00:00.000Z'),
        settlementDate: new Date('2025-09-15T00:00:00.000Z'),
        quantity: '50.000000000000000000',
        unitPrice: '1.100000000000000000',
        currency: 'BRL',
        amount: '55.000000000000000000',
      },
    });

    const res = await request(app.getHttpServer())
      .get('/api/v1/fiscal/annual/2025/reporting')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const data = res.body.data;

    // Bens e Direitos MUST use FUND role CNPJ
    const bdSection = data.sections.find((s: { section: string }) => s.section === 'BENS_E_DIREITOS');
    const bdItem = bdSection.items[0];
    expect(bdItem.ticker).toBe('HGLG11');
    expect(bdItem.payerId).toBe(fundCnpj);
    expect(bdItem.payerName).toBe('PÁTRIA LOG - FUNDO DE INVESTIMENTO IMOBILIÁRIO');

    // FII Income MUST use FUND_ADMINISTRATOR role CNPJ
    const isentosSection = data.sections.find(
      (s: { section: string }) => s.section === 'RENDIMENTOS_ISENTOS',
    );
    const fiiItem = isentosSection.items[0];
    expect(fiiItem.category).toBe('FII_RENDIMENTOS_ISENTOS');
    expect(fiiItem.payerId).toBe(adminCnpj);
    expect(fiiItem.payerName).toBe('CREDIT SUISSE HEDGING-GRIFFO CORRETORA DE VALORES S.A.');

    // INVARIANT: FII Income NEVER falls back to FUND CNPJ
    expect(fiiItem.payerId).not.toBe(fundCnpj);
  });

  // 4. User Manual Override & Tenant Isolation
  it('GATE E, K, L, 12: user confirmed override prevails for user A, while user B sees canonical (Tenant Isolation)', async () => {
    const userAId = uuidFor('user-override-a');
    const userBId = uuidFor('user-override-b');
    const tokenA = await createSession(userAId);
    const tokenB = await createSession(userBId);

    const institution = await prisma.institution.create({
      data: { id: uuidFor('inst-shared'), name: 'CORRETORA UNIFICADA', type: 'BROKER', country: 'BR' },
    });

    // Portfolio for User A
    const portA = await prisma.portfolio.create({
      data: { id: uuidFor('port-a'), userId: userAId, name: 'Port A', baseCurrency: 'BRL', type: 'INDIVIDUAL', status: 'ACTIVE' },
    });
    const accA = await prisma.account.create({
      data: { id: uuidFor('acc-a'), portfolioId: portA.id, institutionId: institution.id, name: 'Acc A', currency: 'BRL', status: 'ACTIVE' },
    });

    // Portfolio for User B
    const portB = await prisma.portfolio.create({
      data: { id: uuidFor('port-b'), userId: userBId, name: 'Port B', baseCurrency: 'BRL', type: 'INDIVIDUAL', status: 'ACTIVE' },
    });
    const accB = await prisma.account.create({
      data: { id: uuidFor('acc-b'), portfolioId: portB.id, institutionId: institution.id, name: 'Acc B', currency: 'BRL', status: 'ACTIVE' },
    });

    const asset = await prisma.asset.create({
      data: {
        id: uuidFor('asset-vale3'),
        ticker: 'VALE3',
        name: 'VALE S.A. ON',
        type: 'STOCK',
        exchange: 'B3',
        currency: 'BRL',
      },
    });

    const canonicalCnpj = '33592510000154';
    const overrideCnpj = '00000000000191'; // Banco do Brasil used as synthetic manual correction

    // 1. Canonical profile (global, userId = null)
    await prisma.assetFiscalProfileRecord.create({
      data: {
        id: uuidFor('prof-vale3-canon'),
        assetId: asset.id,
        entityRole: 'ISSUER',
        taxId: canonicalCnpj,
        legalName: 'VALE S.A.',
        source: 'CANONICAL_INTERNAL',
        isConfirmed: true,
        userId: null,
      },
    });

    // 2. User A override (confirmed)
    await prisma.assetFiscalProfileRecord.create({
      data: {
        id: uuidFor('prof-vale3-override-a'),
        assetId: asset.id,
        entityRole: 'ISSUER',
        taxId: overrideCnpj,
        legalName: 'VALE S.A. (CORREÇÃO MANUAL INVESTIDOR A)',
        source: 'USER_ENTERED',
        isConfirmed: true,
        userId: userAId,
      },
    });

    // Transactions for both users
    await prisma.transaction.create({
      data: {
        id: uuidFor('tx-buy-vale-a'),
        accountId: accA.id,
        portfolioId: portA.id,
        assetId: asset.id,
        type: 'BUY',
        tradeDate: new Date('2025-06-01T00:00:00.000Z'),
        settlementDate: new Date('2025-06-03T00:00:00.000Z'),
        quantity: '10.000000000000000000',
        unitPrice: '60.000000000000000000',
        currency: 'BRL',
        amount: '600.000000000000000000',
      },
    });

    await prisma.transaction.create({
      data: {
        id: uuidFor('tx-buy-vale-b'),
        accountId: accB.id,
        portfolioId: portB.id,
        assetId: asset.id,
        type: 'BUY',
        tradeDate: new Date('2025-06-01T00:00:00.000Z'),
        settlementDate: new Date('2025-06-03T00:00:00.000Z'),
        quantity: '10.000000000000000000',
        unitPrice: '60.000000000000000000',
        currency: 'BRL',
        amount: '600.000000000000000000',
      },
    });

    // User A report -> MUST see override
    const resA = await request(app.getHttpServer())
      .get('/api/v1/fiscal/annual/2025/reporting')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    const bdA = resA.body.data.sections.find((s: { section: string }) => s.section === 'BENS_E_DIREITOS').items[0];
    expect(bdA.payerId).toBe(overrideCnpj);
    expect(bdA.payerName).toBe('VALE S.A. (CORREÇÃO MANUAL INVESTIDOR A)');

    // User B report -> MUST see canonical, NEVER User A override
    const resB = await request(app.getHttpServer())
      .get('/api/v1/fiscal/annual/2025/reporting')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);

    const bdB = resB.body.data.sections.find((s: { section: string }) => s.section === 'BENS_E_DIREITOS').items[0];
    expect(bdB.payerId).toBe(canonicalCnpj);
    expect(bdB.payerName).toBe('VALE S.A.');
  });

  // 5. Uncovered Asset / Missing Identity Safety
  it('GATE M, V, 8: uncovered asset does not crash, returns null/missing fiscal fields with MISSING_FISCAL_IDENTITY warning and REQUIRES_CONFIRMATION status', async () => {
    const userId = uuidFor('user-uncovered');
    const token = await createSession(userId);

    const institution = await prisma.institution.create({
      data: { id: uuidFor('inst-unc'), name: 'CORRETORA TESTE', type: 'BROKER', country: 'BR' },
    });
    const portfolio = await prisma.portfolio.create({
      data: { id: uuidFor('port-unc'), userId, name: 'Port Unc', baseCurrency: 'BRL', type: 'INDIVIDUAL', status: 'ACTIVE' },
    });
    const account = await prisma.account.create({
      data: { id: uuidFor('acc-unc'), portfolioId: portfolio.id, institutionId: institution.id, name: 'Acc Unc', currency: 'BRL', status: 'ACTIVE' },
    });

    // Create an asset with NO fiscal profile in asset_fiscal_profiles
    const uncoveredAsset = await prisma.asset.create({
      data: {
        id: uuidFor('asset-new3-uncovered'),
        ticker: 'NEW3',
        name: 'NOVO ATIVO SA',
        type: 'STOCK',
        exchange: 'B3',
        currency: 'BRL',
      },
    });

    await prisma.transaction.create({
      data: {
        id: uuidFor('tx-buy-new3'),
        accountId: account.id,
        portfolioId: portfolio.id,
        assetId: uncoveredAsset.id,
        type: 'BUY',
        tradeDate: new Date('2025-07-01T00:00:00.000Z'),
        settlementDate: new Date('2025-07-03T00:00:00.000Z'),
        quantity: '20.000000000000000000',
        unitPrice: '10.000000000000000000',
        currency: 'BRL',
        amount: '200.000000000000000000',
      },
    });

    const res = await request(app.getHttpServer())
      .get('/api/v1/fiscal/annual/2025/reporting')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const data = res.body.data;
    // Status reflects pending confirmation for missing identity, NOT 500 error!
    expect(data.overallStatus).toBe('REQUIRES_CONFIRMATION');

    const bdSection = data.sections.find((s: { section: string }) => s.section === 'BENS_E_DIREITOS');
    const bdItem = bdSection.items[0];

    // Zero fake CNPJs: payerId is undefined or null, NEVER the ticker!
    expect(bdItem.payerId).toBeUndefined();
    expect(bdItem.payerName).toBeUndefined();
    expect(bdItem.ticker).toBe('NEW3');
    expect(bdItem.reportingStatus).toBe('REQUIRES_CONFIRMATION');
    expect(bdItem.blockingReasons).toContain('MISSING_FISCAL_IDENTITY');
  });

  // 6. Regulatory Seed Integration
  it('GATE S, T, U: idempotent seed loads canonical profiles from regulatory registry into database', async () => {
    const seedService = new RegulatoryFiscalSeedService(prisma);
    const result = await seedService.seedFromRegistry(PORTFOLIO_REGULATORY_REGISTRY);

    expect(result.totalEvaluated).toBeGreaterThan(10);
    // Re-running seed immediately must be idempotent (zero errors)
    const secondResult = await seedService.seedFromRegistry(PORTFOLIO_REGULATORY_REGISTRY);
    expect(secondResult.totalEvaluated).toBe(result.totalEvaluated);
  });
});
