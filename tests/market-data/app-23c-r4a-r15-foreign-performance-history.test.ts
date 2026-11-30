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
import { GetForeignPerformanceHistoryUseCase } from '../../apps/api/src/application/performance/get-foreign-performance-history.use-case';
import type {
  IPortfolioRepository,
  ITransactionRepository,
  IAssetRepository,
  IAccountRepository,
  IMarketQuoteRepository,
} from '@atlas/database';
import { GetForeignReconciliationUseCase } from '../../apps/api/src/application/imports/get-foreign-reconciliation.use-case';

describe('PROJECT ATLAS — APP-23C-R4A-R15: Foreign Performance History & Period Analytics', () => {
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
    // XP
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
    // STNE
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
    // GOOGL BUY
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
      id: createTransactionId('ae628b03-d343-4b6b-80a2-25316ca914df'),
      portfolioId,
      accountId,
      assetId: assetDIS.id,
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2021-06-24'),
      settlementDate: LocalDate.from('2021-06-28'),
      quantity: Quantity.from('0.56561'),
      unitPrice: Money.from('176.7999', 'USD'),
      fees: Money.from('1.5', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2021-06-24T12:00:00Z'),
    },
    // GOOGL SPLIT 20:1
    {
      id: createTransactionId('fa13ceb5-4a25-4c27-b50a-a1b2c3d4e5f6'),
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
    // STNE (2nd buy)
    {
      id: createTransactionId('7c36a44d-5c5f-4a0b-9df0-7d8487b22a01'),
      portfolioId,
      accountId,
      assetId: assetSTNE.id,
      type: 'BUY' as const,
      tradeDate: LocalDate.from('2026-08-14'),
      settlementDate: LocalDate.from('2026-08-18'),
      quantity: Quantity.from('2.53778'),
      unitPrice: Money.from('9.5477', 'USD'),
      fees: Money.from('0', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2026-08-14T12:00:00Z'),
    },
    // CRM DIVIDEND
    {
      id: createTransactionId('8b209d73-c157-4b53-936e-d286f91f3d32'),
      portfolioId,
      accountId,
      assetId: assetCRM.id,
      type: 'DIVIDEND' as const,
      tradeDate: LocalDate.from('2026-09-10'),
      amount: Money.from('0.40', 'USD'),
      taxes: Money.from('0.12', 'USD'),
      currency: 'USD' as const,
      source: 'CSV' as const,
      createdAt: new Date('2026-09-10T12:00:00Z'),
    },
  ];

  function createMockRepositories() {
    const portfolioRepo: IPortfolioRepository = {
      findById: async (id: string) =>
        id === portfolioId ? ({ id: portfolioId, userId, name: 'Owner Portfolio' } as any) : null,
    } as any;

    const txRepo: ITransactionRepository = {
      findByPortfolioId: async () => canonicalTransactions as any,
    } as any;

    const assetRepo: IAssetRepository = {
      findByIds: async (ids: any[]) =>
        foreignAssets.filter((a) => ids.some((id) => String(id) === a.id)) as any,
    } as any;

    const accountRepo: IAccountRepository = {
      findByPortfolioId: async () => [
        {
          id: accountId,
          portfolioId,
          name: 'Avenue Securities',
          currency: 'USD',
        } as any,
      ],
    } as any;

    const quoteRepo: IMarketQuoteRepository = {
      findLatestByAssets: async () => {
        const map = new Map<string, any>();
        map.set(assetSTNE.id, { close: '7.39', currency: 'USD', provider: 'BRAPI', tradingDate: LocalDate.from('2026-11-23') });
        map.set(assetCRM.id, { close: '185.135', currency: 'USD', provider: 'BRAPI', tradingDate: LocalDate.from('2026-11-23') });
        map.set(assetXP.id, { close: '13.54', currency: 'USD', provider: 'BRAPI', tradingDate: LocalDate.from('2026-11-23') });
        map.set(assetJNJ.id, { close: '270.485', currency: 'USD', provider: 'BRAPI', tradingDate: LocalDate.from('2026-11-23') });
        map.set(assetGOOGL.id, { close: '284.112', currency: 'USD', provider: 'BRAPI', tradingDate: LocalDate.from('2026-11-23') });
        map.set(assetDIS.id, { close: '119.44', currency: 'USD', provider: 'BRAPI', tradingDate: LocalDate.from('2026-11-23') });
        map.set(assetBRKB.id, { close: '450.00', currency: 'USD', provider: 'YAHOO', tradingDate: LocalDate.from('2026-11-23') });
        return map;
      },
      findLatest: async () => null,
      findByAssetDate: async () => null,
      findRange: async () => [],
      findRangesByAssets: async () => new Map(),
    } as any;

    const mockReconciliationUseCase = {
      execute: async () => ({
        items: [
          { ticker: 'XP', status: 'QUANTITY_MISMATCH', documentaryStatus: 'PARTIALLY_RECONSTRUCTED', deltaQuantity: '9.2600' },
          { ticker: 'DIS', status: 'QUANTITY_MISMATCH', documentaryStatus: 'PARTIALLY_RECONSTRUCTED', deltaQuantity: '1.29000' },
          { ticker: 'GOOGL', status: 'MATCHED', documentaryStatus: 'RECONCILED' },
          { ticker: 'CRM', status: 'MATCHED', documentaryStatus: 'RECONCILED' },
          { ticker: 'JNJ', status: 'MATCHED', documentaryStatus: 'RECONCILED' },
          { ticker: 'BRKB', status: 'MATCHED', documentaryStatus: 'RECONCILED' },
          { ticker: 'STNE', status: 'MATCHED', documentaryStatus: 'RECONCILED' },
        ],
      }),
    } as unknown as GetForeignReconciliationUseCase;

    const useCase = new GetForeignPerformanceHistoryUseCase(
      portfolioRepo,
      txRepo,
      assetRepo,
      accountRepo,
      quoteRepo,
      mockReconciliationUseCase,
    );

    return { useCase, portfolioRepo, txRepo, quoteRepo };
  }

  it('1. Computes INCEPTION performance period correctly', async () => {
    const { useCase } = createMockRepositories();
    const result = await useCase.execute({
      portfolioId,
      userId,
      period: 'INCEPTION',
    });

    expect(result.period).toBe('INCEPTION');
    expect(result.currency).toBe('USD');
    expect(result.startDate).toBe('2021-01-08');
    expect(result.totals.startingMarketValue).toBe('0.00');
    // All 10 BUYs occur in period
    expect(Number(result.totals.netContributions)).toBeGreaterThan(1600);
    // Realized PnL is strictly 0.00
    expect(result.totals.realizedGainLoss).toBe('0.00');
    // Net income includes CRM dividend
    expect(result.totals.grossIncome).toBe('0.40');
    expect(result.totals.foreignWithholding).toBe('0.12');
    expect(result.totals.netIncome).toBe('0.28');
    // Known Result = (End - Start - Contrib) + NetIncome
    const expectedKnownResult = (
      Number(result.totals.endingMarketValue) -
      Number(result.totals.startingMarketValue) -
      Number(result.totals.netContributions) +
      Number(result.totals.netIncome)
    ).toFixed(2);
    expect(Number(result.totals.knownResult)).toBeCloseTo(Number(expectedKnownResult), 1);
  });

  it('2. Computes YTD performance period correctly (starting custody carried over, STNE buy & CRM div in period)', async () => {
    const { useCase } = createMockRepositories();
    const result = await useCase.execute({
      portfolioId,
      userId,
      period: 'YTD',
    });

    expect(result.period).toBe('YTD');
    expect(result.startDate).toMatch(/^2026-01-01/);
    // In 2026, only STNE buy ($24.23) happened
    expect(result.totals.netContributions).toBe('24.23');
    // CRM dividend occurred in Sept 2026
    expect(result.totals.grossIncome).toBe('0.40');
    expect(result.totals.foreignWithholding).toBe('0.12');
    expect(result.totals.netIncome).toBe('0.28');
    // Starting market value must be positive (held assets before 2026)
    expect(Number(result.totals.startingMarketValue)).toBeGreaterThan(0);
    // Events in period must be exactly 2: BUY STNE and DIVIDEND CRM
    expect(result.events.length).toBe(2);
    expect(result.events[0].type).toBe('BUY');
    expect(result.events[0].ticker).toBe('STNE');
    expect(result.events[1].type).toBe('DIVIDEND');
    expect(result.events[1].ticker).toBe('CRM');
  });

  it('3. Computes 1Y performance period correctly', async () => {
    const { useCase } = createMockRepositories();
    const result = await useCase.execute({
      portfolioId,
      userId,
      period: '1Y',
    });

    expect(result.period).toBe('1Y');
    expect(Number(result.totals.startingMarketValue)).toBeGreaterThan(0);
  });

  it('4. Computes CUSTOM period correctly and validates date range', async () => {
    const { useCase } = createMockRepositories();
    const result = await useCase.execute({
      portfolioId,
      userId,
      period: 'CUSTOM',
      from: '2026-08-01',
      to: '2026-10-01',
    });

    expect(result.period).toBe('CUSTOM');
    expect(result.startDate).toBe('2026-08-01');
    expect(result.endDate).toBe('2026-10-01');
    expect(result.events.length).toBe(2);

    // Invalid CUSTOM range: from > to throws 400
    await expect(
      useCase.execute({
        portfolioId,
        userId,
        period: 'CUSTOM',
        from: '2026-10-01',
        to: '2026-08-01',
      }),
    ).rejects.toThrow('Start date cannot be after end date');

    // Missing from or to throws 400
    await expect(
      useCase.execute({
        portfolioId,
        userId,
        period: 'CUSTOM',
        from: '2026-10-01',
      }),
    ).rejects.toThrow('Both "from" and "to" query parameters are required');
  });

  it('5. Enforces GOOGL stock split 20:1 financial neutrality', async () => {
    const { useCase } = createMockRepositories();
    const result = await useCase.execute({
      portfolioId,
      userId,
      period: 'INCEPTION',
    });

    const splitEvent = result.events.find((e) => e.type === 'SPLIT' && e.ticker === 'GOOGL');
    expect(splitEvent).toBeDefined();
    expect(splitEvent?.splitRatio).toBe('20:1');
    expect(splitEvent?.impact).toBe('NEUTRAL_ADJUSTMENT');
    expect(splitEvent?.notes).toContain('Neutro no caixa e retorno financeiro');
    // Split must NOT have gross, withholding or net amounts
    expect(splitEvent?.grossAmount).toBeNull();
    expect(splitEvent?.netAmount).toBeNull();
  });

  it('6. Propagates documentary confidence (PARTIAL for XP and DIS) and notes exact gaps', async () => {
    const { useCase } = createMockRepositories();
    const result = await useCase.execute({
      portfolioId,
      userId,
      period: 'INCEPTION',
    });

    expect(result.confidence.status).toBe('PARTIAL');
    expect(result.confidence.partialCount).toBe(2);
    expect(result.confidence.completeCount).toBe(5);
    expect(result.confidence.partialAssets).toContain('XP (Faltam 9.2600)');
    expect(result.confidence.partialAssets).toContain('DIS (Faltam 1.29000)');
    expect(result.confidence.warning).toContain('histórico documental parcial');
  });

  it('7. Enforces TWR / XIRR methodology decisions and primary metric label', async () => {
    const { useCase } = createMockRepositories();
    const result = await useCase.execute({
      portfolioId,
      userId,
      period: 'INCEPTION',
    });

    expect(result.methodology.primaryMetricLabel).toBe('Resultado conhecido no período');
    expect(result.methodology.twrStatus).toBe('PARTIALLY_SUPPORTED');
    expect(result.methodology.xirrStatus).toBe('PARTIALLY_SUPPORTED');
    expect(result.methodology.twrReason).toContain('Devido a gaps documentais históricos em XP e DIS');
  });

  it('8. Verifies timeline events structure and canonical chronological ordering', async () => {
    const { useCase } = createMockRepositories();
    const result = await useCase.execute({
      portfolioId,
      userId,
      period: 'INCEPTION',
    });

    expect(result.events.length).toBe(12);
    // Earliest must be XP BUY on 2021-01-08
    expect(result.events[0].date).toBe('2021-01-08');
    expect(result.events[0].type).toBe('BUY');
    expect(result.events[0].ticker).toBe('XP');
    // Latest must be CRM DIVIDEND on 2026-09-10
    expect(result.events[11].date).toBe('2026-09-10');
    expect(result.events[11].type).toBe('DIVIDEND');
    expect(result.events[11].ticker).toBe('CRM');
  });

  it('9. Returns empty read model when no foreign transactions exist', async () => {
    const { useCase, txRepo } = createMockRepositories();
    (txRepo as any).findByPortfolioId = async () => [];

    const result = await useCase.execute({
      portfolioId,
      userId,
      period: 'INCEPTION',
    });

    expect(result.totals.startingMarketValue).toBe('0.00');
    expect(result.totals.endingMarketValue).toBe('0.00');
    expect(result.events.length).toBe(0);
  });

  it('10. Throws NotFoundException for unauthorized or nonexistent portfolio', async () => {
    const { useCase } = createMockRepositories();
    await expect(
      useCase.execute({
        portfolioId: 'nonexistent-uuid',
        userId,
      }),
    ).rejects.toThrow('not found');
  });
});
