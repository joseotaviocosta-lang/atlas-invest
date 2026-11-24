import { describe, it, expect } from 'vitest';
import {
  createAssetId,
  createPortfolioId,
  createAccountId,
  createTransactionId,
  LocalDate,
  Quantity,
  Money,
} from '@atlas/domain';
import { GetForeignPerformanceUseCase } from '../../apps/api/src/application/performance/get-foreign-performance.use-case';
import type {
  IPortfolioRepository,
  ITransactionRepository,
  IAssetRepository,
  IAccountRepository,
  IMarketQuoteRepository,
} from '@atlas/database';
import { GetForeignReconciliationUseCase } from '../../apps/api/src/application/imports/get-foreign-reconciliation.use-case';

describe('PROJECT ATLAS — APP-23C-R4A-R14: Foreign Performance & Native-Currency Return Analytics', () => {
  const portfolioId = createPortfolioId('00000000-0000-4000-8000-000000000002');
  const userId = 'user-owner-uuid';
  const accountId = createAccountId('73c72bd0-8e77-4e59-803d-930a6fc69b09');

  const assetSTNE = { id: createAssetId(), ticker: 'STNE', name: 'StoneCo Ltd.', exchange: 'NASDAQ', currency: 'USD', type: 'STOCK' };
  const assetBRKB = { id: createAssetId(), ticker: 'BRKB', name: 'Berkshire Hathaway Inc. Class B', exchange: 'NYSE', currency: 'USD', type: 'STOCK' };
  const assetCRM = { id: createAssetId(), ticker: 'CRM', name: 'Salesforce, Inc.', exchange: 'NYSE', currency: 'USD', type: 'STOCK' };
  const assetJNJ = { id: createAssetId(), ticker: 'JNJ', name: 'Johnson & Johnson', exchange: 'NYSE', currency: 'USD', type: 'STOCK' };
  const assetGOOGL = { id: createAssetId(), ticker: 'GOOGL', name: 'Alphabet Inc. Class A', exchange: 'NASDAQ', currency: 'USD', type: 'STOCK' };
  const assetXP = { id: createAssetId(), ticker: 'XP', name: 'XP Inc. Class A', exchange: 'NASDAQ', currency: 'USD', type: 'STOCK' };
  const assetDIS = { id: createAssetId(), ticker: 'DIS', name: 'The Walt Disney Company', exchange: 'NYSE', currency: 'USD', type: 'STOCK' };

  const foreignAssets = [assetSTNE, assetBRKB, assetCRM, assetJNJ, assetGOOGL, assetXP, assetDIS];

  // Canonical transactions matching the 12 USD foreign transactions
  const canonicalTransactions = [
    // XP (14 @ 38.50, 0.0854 @ 38.50 + 1.5 fee)
    {
      id: createTransactionId('f3f745ad-7063-4da6-b9bf-ae2f63a978bd'),
      portfolioId,
      accountId,
      assetId: assetXP.id,
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2021-01-08'),
      settlementDate: LocalDate.from('2021-01-12'),
      quantity: Quantity.from('14'),
      unitPrice: Money.from('38.5', 'USD'),
      fees: Money.from('0', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2021-01-08T12:00:00Z'),
    },
    {
      id: createTransactionId('46332318-b5b8-4300-9436-8b1fb4230469'),
      portfolioId,
      accountId,
      assetId: assetXP.id,
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2021-01-08'),
      settlementDate: LocalDate.from('2021-01-12'),
      quantity: Quantity.from('0.0854'),
      unitPrice: Money.from('38.5', 'USD'),
      fees: Money.from('1.5', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2021-01-08T12:01:00Z'),
    },
    // BRKB
    {
      id: createTransactionId('0c76f192-5e89-4e5a-9dcd-0de2810681d0'),
      portfolioId,
      accountId,
      assetId: assetBRKB.id,
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2021-01-13'),
      settlementDate: LocalDate.from('2021-01-15'),
      quantity: Quantity.from('0.9432'),
      unitPrice: Money.from('232.09', 'USD'),
      fees: Money.from('1.5', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2021-01-13T12:00:00Z'),
    },
    // CRM
    {
      id: createTransactionId('b54edc63-be9c-41ae-9ad8-4a66f0bdeba0'),
      portfolioId,
      accountId,
      assetId: assetCRM.id,
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2021-01-13'),
      settlementDate: LocalDate.from('2021-01-15'),
      quantity: Quantity.from('0.9173'),
      unitPrice: Money.from('216.94', 'USD'),
      fees: Money.from('1.5', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2021-01-13T12:01:00Z'),
    },
    // JNJ
    {
      id: createTransactionId('d10c63b5-e57c-409d-9b52-96014fe00d5b'),
      portfolioId,
      accountId,
      assetId: assetJNJ.id,
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2021-01-13'),
      settlementDate: LocalDate.from('2021-01-15'),
      quantity: Quantity.from('1'),
      unitPrice: Money.from('157.12', 'USD'),
      fees: Money.from('0', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2021-01-13T12:02:00Z'),
    },
    {
      id: createTransactionId('1ae5d7e5-77db-47b5-874d-dc54bf35483e'),
      portfolioId,
      accountId,
      assetId: assetJNJ.id,
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2021-01-13'),
      settlementDate: LocalDate.from('2021-01-15'),
      quantity: Quantity.from('0.2664'),
      unitPrice: Money.from('157.12', 'USD'),
      fees: Money.from('1.5', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2021-01-13T12:03:00Z'),
    },
    // STNE (2 buys)
    {
      id: createTransactionId('4769e814-e4a7-443c-80af-278ea8051a2d'),
      portfolioId,
      accountId,
      assetId: assetSTNE.id,
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2021-05-11'),
      settlementDate: LocalDate.from('2021-05-13'),
      quantity: Quantity.from('2.59735'),
      unitPrice: Money.from('60.2537', 'USD'),
      fees: Money.from('1.5', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2021-05-11T12:00:00Z'),
    },
    // GOOGL (BUY 0.06251 @ 2417.24 + 1.5 fee)
    {
      id: createTransactionId('bf79c447-48bc-4e42-8540-b17670058e6d'),
      portfolioId,
      accountId,
      assetId: assetGOOGL.id,
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2021-06-08'),
      settlementDate: LocalDate.from('2021-06-10'),
      quantity: Quantity.from('0.06251'),
      unitPrice: Money.from('2417.24', 'USD'),
      fees: Money.from('1.5', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2021-06-08T12:00:00Z'),
    },
    // DIS
    {
      id: createTransactionId('54abd8f6-0dfa-49f8-af9a-81b151cc512e'),
      portfolioId,
      accountId,
      assetId: assetDIS.id,
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2021-06-24'),
      settlementDate: LocalDate.from('2021-06-28'),
      quantity: Quantity.from('0.56561'),
      unitPrice: Money.from('176.7999', 'USD'),
      fees: Money.from('1', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2021-06-24T12:00:00Z'),
    },
    // GOOGL SPLIT 20:1
    {
      id: createTransactionId('9e5398b6-3d24-4f5b-9a0d-7c78db1335a8'),
      portfolioId,
      accountId,
      assetId: assetGOOGL.id,
      type: 'SPLIT' as const,
      tradeDate: LocalDate.from('2022-07-18'),
      factor: Quantity.from('20'),
      currency: 'USD' as const,
      source: 'MANUAL' as const,
      createdAt: new Date('2022-07-18T12:00:00Z'),
    },
    // STNE BUY 2
    {
      id: createTransactionId('df9ca324-7d19-412f-ba9b-efe71dcfae63'),
      portfolioId,
      accountId,
      assetId: assetSTNE.id,
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2026-08-14'),
      settlementDate: LocalDate.from('2026-08-17'),
      quantity: Quantity.from('2.53778'),
      unitPrice: Money.from('9.5477', 'USD'),
      fees: Money.from('0', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2026-08-14T12:00:00Z'),
    },
    // CRM DIVIDEND (gross 0.40, withholding 0.12, net 0.28)
    {
      id: createTransactionId('dbfbbeb1-dd5d-48c9-ae9b-b53b191eb3cd'),
      portfolioId,
      accountId,
      assetId: assetCRM.id,
      type: 'DIVIDEND' as const,
      tradeDate: LocalDate.from('2026-09-10'),
      amount: Money.from('0.40', 'USD'),
      taxes: Money.from('0.12', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      provider: 'AVENUE',
      notes: 'Importado de Stmt_20261031.pdf (linha 1) — Net: 0.28 USD | Retenção: 0.12 USD (FOREIGN_WITHHOLDING)',
      createdAt: new Date('2026-09-10T12:00:00Z'),
    },
  ];

  // Mock repositories setup
  const mockPortfolioRepo: Partial<IPortfolioRepository> = {
    findById: async (id: string) => {
      if (id === portfolioId) {
        return {
          id: portfolioId,
          userId,
          name: 'Principal',
          baseCurrency: 'BRL',
          type: 'PERSONAL',
          status: 'ACTIVE',
          createdAt: new Date(),
          updatedAt: new Date(),
        } as never;
      }
      return null;
    },
  };

  const mockTransactionRepo: Partial<ITransactionRepository> = {
    findByPortfolioId: async () => canonicalTransactions as never,
  };

  const mockAssetRepo: Partial<IAssetRepository> = {
    findByIds: async (ids) => {
      const idStrings = ids.map(String);
      return foreignAssets.filter((a) => idStrings.includes(String(a.id))) as never;
    },
  };

  const mockAccountRepo: Partial<IAccountRepository> = {
    findByPortfolioId: async () => [
      {
        id: accountId,
        portfolioId,
        name: 'Avenue Securities LLC',
        currency: 'USD',
        status: 'ACTIVE',
      } as never,
    ],
  };

  // Mock Quotes Map
  const quotesMap = new Map<string, { close: string; currency: string; provider: string; tradingDate: LocalDate; lastFetchedAt: Date }>([
    [String(assetSTNE.id), { close: '12.50', currency: 'USD', provider: 'YAHOO', tradingDate: LocalDate.from('2026-11-20'), lastFetchedAt: new Date() }],
    [String(assetBRKB.id), { close: '450.00', currency: 'USD', provider: 'YAHOO', tradingDate: LocalDate.from('2026-11-20'), lastFetchedAt: new Date() }],
    [String(assetCRM.id), { close: '320.00', currency: 'USD', provider: 'YAHOO', tradingDate: LocalDate.from('2026-11-20'), lastFetchedAt: new Date() }],
    [String(assetJNJ.id), { close: '160.00', currency: 'USD', provider: 'YAHOO', tradingDate: LocalDate.from('2026-11-20'), lastFetchedAt: new Date() }],
    [String(assetGOOGL.id), { close: '180.00', currency: 'USD', provider: 'YAHOO', tradingDate: LocalDate.from('2026-11-20'), lastFetchedAt: new Date() }],
    [String(assetXP.id), { close: '18.00', currency: 'USD', provider: 'YAHOO', tradingDate: LocalDate.from('2026-11-20'), lastFetchedAt: new Date() }],
    [String(assetDIS.id), { close: '115.00', currency: 'USD', provider: 'YAHOO', tradingDate: LocalDate.from('2026-11-20'), lastFetchedAt: new Date() }],
  ]);

  const mockMarketQuoteRepo: Partial<IMarketQuoteRepository> = {
    findLatestByAssets: async (ids) => {
      const result = new Map();
      for (const id of ids) {
        if (quotesMap.has(id)) {
          result.set(id, quotesMap.get(id));
        }
      }
      return result as never;
    },
  };

  const mockReconciliationUseCase: Partial<GetForeignReconciliationUseCase> = {
    execute: async () => ({
      account: {
        id: accountId,
        name: 'Avenue Securities LLC',
        label: 'Conta Internacional (Avenue)',
        currency: 'USD',
        status: 'RESOLVED',
      },
      asOfDate: '2026-10-31',
      summary: {
        totalStatementPositions: 7,
        matched: 5,
        quantityMismatch: 2,
        statementOnly: 0,
        ledgerOnly: 0,
        unresolvedAssets: 0,
      },
      items: [
        {
          assetId: String(assetXP.id),
          ticker: 'XP',
          deltaQuantity: '9.2600',
          status: 'QUANTITY_MISMATCH',
          documentaryStatus: 'PARTIALLY_RECONSTRUCTED',
          documentaryMessage: 'Reconstrução parcial: custódia no extrato é 23.3454, mas o ledger possui apenas 14.0854 (faltam 9.2600).',
        },
        {
          assetId: String(assetDIS.id),
          ticker: 'DIS',
          deltaQuantity: '1.29000',
          status: 'QUANTITY_MISMATCH',
          documentaryStatus: 'PARTIALLY_RECONSTRUCTED',
          documentaryMessage: 'Reconstrução parcial: custódia no extrato é 1.85561, mas o ledger possui apenas 0.56561 (faltam 1.29000).',
        },
        {
          assetId: String(assetGOOGL.id),
          ticker: 'GOOGL',
          deltaQuantity: '0.0000',
          status: 'MATCHED',
          documentaryStatus: 'RECONCILED',
          documentaryMessage: 'Posição integralmente reconciliada.',
        },
        {
          assetId: String(assetCRM.id),
          ticker: 'CRM',
          deltaQuantity: '0.0000',
          status: 'MATCHED',
          documentaryStatus: 'RECONCILED',
          documentaryMessage: 'Posição integralmente reconciliada.',
        },
        {
          assetId: String(assetBRKB.id),
          ticker: 'BRKB',
          deltaQuantity: '0.0000',
          status: 'MATCHED',
          documentaryStatus: 'RECONCILED',
          documentaryMessage: 'Posição integralmente reconciliada.',
        },
        {
          assetId: String(assetJNJ.id),
          ticker: 'JNJ',
          deltaQuantity: '0.0000',
          status: 'MATCHED',
          documentaryStatus: 'RECONCILED',
          documentaryMessage: 'Posição integralmente reconciliada.',
        },
        {
          assetId: String(assetSTNE.id),
          ticker: 'STNE',
          deltaQuantity: '0.0000',
          status: 'MATCHED',
          documentaryStatus: 'RECONCILED',
          documentaryMessage: 'Posição integralmente reconciliada.',
        },
      ],
    } as never),
  };

  const createUseCase = (overrides?: {
    txRepo?: Partial<ITransactionRepository>;
    quoteRepo?: Partial<IMarketQuoteRepository>;
    recUseCase?: Partial<GetForeignReconciliationUseCase>;
  }) => {
    return new GetForeignPerformanceUseCase(
      mockPortfolioRepo as IPortfolioRepository,
      (overrides?.txRepo ?? mockTransactionRepo) as ITransactionRepository,
      mockAssetRepo as IAssetRepository,
      mockAccountRepo as IAccountRepository,
      (overrides?.quoteRepo ?? mockMarketQuoteRepo) as IMarketQuoteRepository,
      (overrides?.recUseCase ?? mockReconciliationUseCase) as GetForeignReconciliationUseCase,
    );
  };

  // -------------------------------------------------------------------------
  // Section 61: TEST — GOOGL SPLIT
  // -------------------------------------------------------------------------
  it('Section 61: GOOGL split 20:1 adjusts quantity and unit cost but creates ZERO income and ZERO realized gain', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    const googl = result.positions.find((p) => p.ticker === 'GOOGL');
    expect(googl).toBeDefined();
    expect(googl!.quantity).toBe('1.2502');
    expect(googl!.costBasis).toBe('152.6016724');
    expect(googl!.grossIncome).toBe('0');
    expect(googl!.foreignWithholding).toBe('0');
    expect(googl!.netIncome).toBe('0');
    expect(googl!.realizedGainLoss).toBe('0.00');
    expect(googl!.hasCorporateAction).toBe(true);
    expect(googl!.corporateActionSummary).toContain('Split');

    // Corporate actions list contains the split
    expect(result.corporateActions).toHaveLength(1);
    expect(result.corporateActions[0].ticker).toBe('GOOGL');
    expect(result.corporateActions[0].type).toBe('SPLIT');
    expect(result.corporateActions[0].ratio).toBe('20:1');
  });

  // -------------------------------------------------------------------------
  // Section 62: TEST — CRM DIVIDEND
  // -------------------------------------------------------------------------
  it('Section 62: CRM dividend isolates gross 0.40, withholding 0.12, and net 0.28 USD', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    const crm = result.positions.find((p) => p.ticker === 'CRM');
    expect(crm).toBeDefined();
    expect(crm!.grossIncome).toBe('0.4');
    expect(crm!.foreignWithholding).toBe('0.12');
    expect(crm!.netIncome).toBe('0.28');

    // In totals
    expect(result.totals.grossIncome).toBe('0.4');
    expect(result.totals.foreignWithholding).toBe('0.12');
    expect(result.totals.netIncome).toBe('0.28');
  });

  // -------------------------------------------------------------------------
  // Section 63: TEST — QUANTITY IMMUTABILITY FROM DIVIDEND
  // -------------------------------------------------------------------------
  it('Section 63: CRM dividend does NOT alter position custody quantity', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    const crm = result.positions.find((p) => p.ticker === 'CRM');
    expect(crm).toBeDefined();
    expect(crm!.quantity).toBe('0.9173'); // strictly BUY quantity, unaltered by cash dividend
  });

  // -------------------------------------------------------------------------
  // Section 64: TEST — XP PARTIAL CONFIDENCE
  // -------------------------------------------------------------------------
  it('Section 64: XP is marked PARTIAL confidence with documentary gap of 9.2600', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    const xp = result.positions.find((p) => p.ticker === 'XP');
    expect(xp).toBeDefined();
    expect(xp!.confidence).toBe('PARTIAL');
    expect(xp!.documentaryGap).toBe('Faltam 9.2600');
    expect(xp!.quantity).toBe('14.0854');
    expect(xp!.costBasis).toBe('543.7879');
  });

  // -------------------------------------------------------------------------
  // Section 65: TEST — DIS PARTIAL CONFIDENCE
  // -------------------------------------------------------------------------
  it('Section 65: DIS is marked PARTIAL confidence with documentary gap of 1.29000', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    const dis = result.positions.find((p) => p.ticker === 'DIS');
    expect(dis).toBeDefined();
    expect(dis!.confidence).toBe('PARTIAL');
    expect(dis!.documentaryGap).toBe('Faltam 1.29000');
    expect(dis!.quantity).toBe('0.56561');
    expect(dis!.costBasis).toBe('100.999791439');
  });

  // -------------------------------------------------------------------------
  // Section 66: TEST — MARKET VALUE CALCULATION (Decimal exact)
  // -------------------------------------------------------------------------
  it('Section 66: calculates market value Decimal exact (quantity * price)', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    // GOOGL: 1.2502 * 180.00 = 225.036
    const googl = result.positions.find((p) => p.ticker === 'GOOGL');
    expect(googl!.marketValue).toBe('225.036');

    // JNJ: 1.2664 * 160.00 = 202.624
    const jnj = result.positions.find((p) => p.ticker === 'JNJ');
    expect(jnj!.marketValue).toBe('202.624');
  });

  // -------------------------------------------------------------------------
  // Section 67: TEST — UNREALIZED P/L (Decimal exact)
  // -------------------------------------------------------------------------
  it('Section 67: calculates unrealized gain/loss as marketValue - costBasis without float error', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    const googl = result.positions.find((p) => p.ticker === 'GOOGL');
    // 225.036 - 152.6016724 = 72.4343276
    expect(googl!.unrealizedGainLoss).toBe('72.4343276');

    // % = 72.4343276 / 152.6016724 * 100 = 47.46627376...
    expect(Number(googl!.unrealizedGainLossPercent)).toBeGreaterThan(47);
  });

  // -------------------------------------------------------------------------
  // Section 68: TEST — TOTAL INCOME AGGREGATION
  // -------------------------------------------------------------------------
  it('Section 68: only aggregates actual income transactions into income totals', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    // Only CRM has dividend
    expect(result.totals.grossIncome).toBe('0.4');
    expect(result.totals.foreignWithholding).toBe('0.12');
    expect(result.totals.netIncome).toBe('0.28');

    // STNE has 0 income
    const stne = result.positions.find((p) => p.ticker === 'STNE');
    expect(stne!.grossIncome).toBe('0');
    expect(stne!.netIncome).toBe('0');
  });

  // -------------------------------------------------------------------------
  // Section 69: TEST — FOREIGN WITHHOLDING ISOLATION
  // -------------------------------------------------------------------------
  it('Section 69: foreign withholding is segregated and never labeled as IRRF or DARF', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    expect(result.totals.foreignWithholding).toBe('0.12');
    expect(result.confidence.taxDisclaimer).toContain('Tributação internacional não aplicável');
    expect(result.confidence.taxDisclaimer).not.toContain('DARF');
  });

  // -------------------------------------------------------------------------
  // Section 70: TEST — NO BRAZILIAN TAX CONTAMINATION
  // -------------------------------------------------------------------------
  it('Section 70: operates strictly in USD without BRL conversion or domestic tax apuração', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    expect(result.currency).toBe('USD');
    for (const pos of result.positions) {
      expect(pos.currency).toBe('USD');
    }
  });

  // -------------------------------------------------------------------------
  // Section 71: TEST — ZERO FX EVENTS BOUNDARY
  // -------------------------------------------------------------------------
  it('Section 71: executes successfully with zero FX events in database', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    expect(result.positions).toHaveLength(7);
    expect(result.totals.costBasis).toBe('1601.00239164');
  });

  // -------------------------------------------------------------------------
  // Section 72: TEST — QUOTE PROVIDER PROVENANCE (Yahoo Finance for US)
  // -------------------------------------------------------------------------
  it('Section 72: preserves Yahoo Finance quote provenance for US exchange assets', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    for (const pos of result.positions) {
      expect(pos.quoteSource).toBe('Yahoo Finance');
    }
  });

  // -------------------------------------------------------------------------
  // Section 73: TEST — MARKET DATA FAILURE HANDLING
  // -------------------------------------------------------------------------
  it('Section 73: handles quote unavailability honestly without zeroing positions', async () => {
    const emptyQuotesRepo: Partial<IMarketQuoteRepository> = {
      findLatestByAssets: async () => new Map(),
    };
    const useCase = createUseCase({ quoteRepo: emptyQuotesRepo });
    const result = await useCase.execute({ portfolioId, userId });

    expect(result.positions).toHaveLength(7);
    for (const pos of result.positions) {
      expect(pos.quoteStatus).toBe('UNAVAILABLE');
      expect(pos.currentPrice).toBeNull();
      expect(pos.marketValue).toBeNull();
      expect(pos.unrealizedGainLoss).toBeNull();
      // But cost and quantity remain preserved!
      expect(pos.quantity).not.toBe('0');
      expect(pos.costBasis).not.toBe('0');
    }
  });

  // -------------------------------------------------------------------------
  // Section 74: TEST — PORTFOLIO PERFORMANCE STATUS = PARTIAL
  // -------------------------------------------------------------------------
  it('Section 74: marks overall portfolio performance confidence as PARTIAL due to XP and DIS', async () => {
    const useCase = createUseCase();
    const result = await useCase.execute({ portfolioId, userId });

    expect(result.confidence.status).toBe('PARTIAL');
    expect(result.confidence.positionsCount).toBe(7);
    expect(result.confidence.completeCount).toBe(5);
    expect(result.confidence.partialCount).toBe(2);
    expect(result.confidence.warning).toContain('XP e DIS');
  });

  // -------------------------------------------------------------------------
  // Section 75: TEST — COMPLETE RECONCILIATION FIXTURE
  // -------------------------------------------------------------------------
  it('Section 75: elevates portfolio performance confidence to COMPLETE when all positions are reconciled', async () => {
    const allReconciledUseCase: Partial<GetForeignReconciliationUseCase> = {
      execute: async () => ({
        account: { id: accountId, name: 'Avenue', label: 'Avenue', currency: 'USD', status: 'RESOLVED' },
        asOfDate: '2026-10-31',
        summary: { totalStatementPositions: 7, matched: 7, quantityMismatch: 0, statementOnly: 0, ledgerOnly: 0, unresolvedAssets: 0 },
        items: foreignAssets.map((a) => ({
          assetId: String(a.id),
          ticker: a.ticker,
          deltaQuantity: '0.0000',
          status: 'MATCHED',
          documentaryStatus: 'RECONCILED',
          documentaryMessage: 'Reconciliado',
        })),
      } as never),
    };

    const useCase = createUseCase({ recUseCase: allReconciledUseCase });
    const result = await useCase.execute({ portfolioId, userId });

    expect(result.confidence.status).toBe('COMPLETE');
    expect(result.confidence.completeCount).toBe(7);
    expect(result.confidence.partialCount).toBe(0);
    expect(result.confidence.warning).toContain('integralmente documentado');
  });
});
