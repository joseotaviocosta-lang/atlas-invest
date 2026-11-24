import { describe, it, expect } from 'vitest';
import {
  resolveMarketDataSymbol,
  YahooProviderAdapter,
  RoutingMarketDataProvider,
  InMemoryMarketDataProvider,
  createMarketQuote,
} from '@atlas/market-data';
import { createAssetId, Money, Quantity, LocalDate, TransactionType } from '@atlas/domain';
import { PortfolioReplayEngine } from '@atlas/portfolio-engine';
import { valuePortfolio, PositionValuationInput, ValuationQuote } from '@atlas/valuation-engine';

describe('PROJECT ATLAS — APP-23C-R4A-R13-HOTFIX-01: Canonical Position Source of Truth & Market Data Contract', () => {
  // Canonical holdings and costs established from replay
  const CANONICAL_HOLDINGS = {
    GOOGL: { qty: '1.2502', cost: '152.6016724' },
    DIS: { qty: '0.56561', cost: '100.999791439' },
    XP: { qty: '14.0854', cost: '543.7879' },
    STNE: { qty: '5.13513', cost: '182.229909801' },
    CRM: { qty: '0.9173', cost: '200.499062' },
    JNJ: { qty: '1.2664', cost: '200.476768' },
    BRKB: { qty: '0.9432', cost: '220.407288' },
  };

  // Section 45 & 54: Market Data Never Supplies Holding Quantity
  it('Section 45 & 54: Market data provider returns only quote data, NEVER quantity or ownership', async () => {
    const fakeFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          chart: {
            result: [
              {
                meta: {
                  symbol: 'GOOGL',
                  currency: 'USD',
                  regularMarketPrice: 282.1,
                  regularMarketTime: 1795467601,
                },
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const adapter = new YahooProviderAdapter({ fetchFn: fakeFetch });
    const assetId = createAssetId();
    const batch = await adapter.getQuotes([
      { assetId, ticker: 'GOOGL', exchange: 'NASDAQ', currency: 'USD', assetType: 'STOCK' },
    ]);

    expect(batch.quotes.length).toBe(1);
    const quote = batch.quotes[0];

    // Quote contains price, currency, source, timestamp
    expect(quote.price.amount).toBe('282.1');
    expect(quote.currency).toBe('USD');
    expect(quote.source).toBe('YAHOO');

    // Quote NEVER contains quantity, holdings, or totalCost
    expect((quote as any).quantity).toBeUndefined();
    expect((quote as any).totalCost).toBeUndefined();
    expect((quote as any).averageCost).toBeUndefined();
  });

  // Section 46-52: Exact Canonical Quantities in Valuation
  it('Section 46: STNE uses exact canonical quantity 5.13513 (not 14.0)', () => {
    const assetId = createAssetId();
    const pos: PositionValuationInput = {
      assetId,
      accountId: null,
      ticker: 'STNE',
      assetType: 'STOCK',
      quantity: CANONICAL_HOLDINGS.STNE.qty,
      currency: 'USD',
      totalCost: CANONICAL_HOLDINGS.STNE.cost,
      averageCost: '35.486912658686',
      costBasisStatus: 'KNOWN',
    };

    const quotes = new Map<string, ValuationQuote>();
    quotes.set(assetId, {
      assetId,
      price: '7.39',
      currency: 'USD',
      asOf: '2026-11-23T21:00:00Z',
      receivedAt: '2026-11-23T21:00:00Z',
      source: 'YAHOO',
      status: 'EOD',
      freshness: 'FRESH',
    });

    const val = valuePortfolio({
      portfolioId: 'p-1',
      positions: [pos],
      accountPositions: new Map(),
      quotes,
    });

    // 5.13513 × 7.39 = 37.9486107 USD
    expect(val.positions[0].quantity).toBe('5.13513');
    expect(val.positions[0].marketValue?.amount).toBe('37.9486107');
    // Unrealized: 37.9486107 - 182.229909801 = -144.281299101
    expect(val.positions[0].unrealizedGainLoss?.amount).toBe('-144.281299101');
  });

  it('Section 47: BRKB uses exact canonical quantity 0.9432 (not 0.7667)', () => {
    const assetId = createAssetId();
    const pos: PositionValuationInput = {
      assetId,
      accountId: null,
      ticker: 'BRKB',
      assetType: 'STOCK',
      quantity: CANONICAL_HOLDINGS.BRKB.qty,
      currency: 'USD',
      totalCost: CANONICAL_HOLDINGS.BRKB.cost,
      averageCost: '233.6803307888',
      costBasisStatus: 'KNOWN',
    };

    const quotes = new Map<string, ValuationQuote>();
    quotes.set(assetId, {
      assetId,
      price: '572.36',
      currency: 'USD',
      asOf: '2026-11-23T21:00:00Z',
      receivedAt: '2026-11-23T21:00:00Z',
      source: 'YAHOO',
      status: 'EOD',
      freshness: 'FRESH',
    });

    const val = valuePortfolio({
      portfolioId: 'p-1',
      positions: [pos],
      accountPositions: new Map(),
      quotes,
    });

    // 0.9432 × 572.36 = 539.849952 USD
    expect(val.positions[0].quantity).toBe('0.9432');
    expect(val.positions[0].marketValue?.amount).toBe('539.849952');
    // Unrealized: 539.849952 - 220.407288 = 319.442664
    expect(val.positions[0].unrealizedGainLoss?.amount).toBe('319.442664');
  });

  it('Section 48: CRM uses exact canonical quantity 0.9173 (not 1.0)', () => {
    const assetId = createAssetId();
    const pos: PositionValuationInput = {
      assetId,
      accountId: null,
      ticker: 'CRM',
      assetType: 'STOCK',
      quantity: CANONICAL_HOLDINGS.CRM.qty,
      currency: 'USD',
      totalCost: CANONICAL_HOLDINGS.CRM.cost,
      averageCost: '218.5752338384',
      costBasisStatus: 'KNOWN',
    };

    const quotes = new Map<string, ValuationQuote>();
    quotes.set(assetId, {
      assetId,
      price: '185.46',
      currency: 'USD',
      asOf: '2026-11-23T21:00:00Z',
      receivedAt: '2026-11-23T21:00:00Z',
      source: 'YAHOO',
      status: 'EOD',
      freshness: 'FRESH',
    });

    const val = valuePortfolio({
      portfolioId: 'p-1',
      positions: [pos],
      accountPositions: new Map(),
      quotes,
    });

    // 0.9173 × 185.46 = 170.122458 USD
    expect(val.positions[0].quantity).toBe('0.9173');
    expect(val.positions[0].marketValue?.amount).toBe('170.122458');
    // Unrealized: 170.122458 - 200.499062 = -30.376604
    expect(val.positions[0].unrealizedGainLoss?.amount).toBe('-30.376604');
  });

  it('Section 49: JNJ uses exact canonical quantity 1.2664 (not 1.34114)', () => {
    const assetId = createAssetId();
    const pos: PositionValuationInput = {
      assetId,
      accountId: null,
      ticker: 'JNJ',
      assetType: 'STOCK',
      quantity: CANONICAL_HOLDINGS.JNJ.qty,
      currency: 'USD',
      totalCost: CANONICAL_HOLDINGS.JNJ.cost,
      averageCost: '158.3044598862',
      costBasisStatus: 'KNOWN',
    };

    const quotes = new Map<string, ValuationQuote>();
    quotes.set(assetId, {
      assetId,
      price: '270.05',
      currency: 'USD',
      asOf: '2026-11-23T21:00:00Z',
      receivedAt: '2026-11-23T21:00:00Z',
      source: 'YAHOO',
      status: 'EOD',
      freshness: 'FRESH',
    });

    const val = valuePortfolio({
      portfolioId: 'p-1',
      positions: [pos],
      accountPositions: new Map(),
      quotes,
    });

    // 1.2664 × 270.05 = 341.99132 USD
    expect(val.positions[0].quantity).toBe('1.2664');
    expect(val.positions[0].marketValue?.amount).toBe('341.99132');
    // Unrealized: 341.99132 - 200.476768 = 141.514552
    expect(val.positions[0].unrealizedGainLoss?.amount).toBe('141.514552');
  });

  it('Section 50: GOOGL uses post-split canonical quantity 1.2502 with carried cost 152.6016724 USD', () => {
    const assetId = createAssetId();
    const pos: PositionValuationInput = {
      assetId,
      accountId: null,
      ticker: 'GOOGL',
      assetType: 'STOCK',
      quantity: CANONICAL_HOLDINGS.GOOGL.qty,
      currency: 'USD',
      totalCost: CANONICAL_HOLDINGS.GOOGL.cost,
      averageCost: '122.0618080307',
      costBasisStatus: 'KNOWN',
    };

    const quotes = new Map<string, ValuationQuote>();
    quotes.set(assetId, {
      assetId,
      price: '282.10',
      currency: 'USD',
      asOf: '2026-11-23T21:00:00Z',
      receivedAt: '2026-11-23T21:00:00Z',
      source: 'YAHOO',
      status: 'EOD',
      freshness: 'FRESH',
    });

    const val = valuePortfolio({
      portfolioId: 'p-1',
      positions: [pos],
      accountPositions: new Map(),
      quotes,
    });

    // 1.2502 × 282.10 = 352.68142 USD
    expect(val.positions[0].quantity).toBe('1.2502');
    expect(val.positions[0].marketValue?.amount).toBe('352.68142');
    // Unrealized: 352.68142 - 152.6016724 = 200.0797476
    expect(val.positions[0].unrealizedGainLoss?.amount).toBe('200.0797476');
  });

  it('Section 51-52: XP (14.0854) and DIS (0.56561) use exact documented ledger custody', () => {
    const assetXP = createAssetId();
    const assetDIS = createAssetId();

    const positions: PositionValuationInput[] = [
      {
        assetId: assetXP,
        accountId: null,
        ticker: 'XP',
        assetType: 'STOCK',
        quantity: CANONICAL_HOLDINGS.XP.qty,
        currency: 'USD',
        totalCost: CANONICAL_HOLDINGS.XP.cost,
        averageCost: '38.6064932483',
        costBasisStatus: 'KNOWN',
      },
      {
        assetId: assetDIS,
        accountId: null,
        ticker: 'DIS',
        assetType: 'STOCK',
        quantity: CANONICAL_HOLDINGS.DIS.qty,
        currency: 'USD',
        totalCost: CANONICAL_HOLDINGS.DIS.cost,
        averageCost: '178.5679026873',
        costBasisStatus: 'KNOWN',
      },
    ];

    const quotes = new Map<string, ValuationQuote>();
    quotes.set(assetXP, {
      assetId: assetXP,
      price: '13.56',
      currency: 'USD',
      asOf: '2026-11-23T21:00:00Z',
      receivedAt: '2026-11-23T21:00:00Z',
      source: 'YAHOO',
      status: 'EOD',
      freshness: 'FRESH',
    });
    quotes.set(assetDIS, {
      assetId: assetDIS,
      price: '120.27',
      currency: 'USD',
      asOf: '2026-11-23T21:00:00Z',
      receivedAt: '2026-11-23T21:00:00Z',
      source: 'YAHOO',
      status: 'EOD',
      freshness: 'FRESH',
    });

    const val = valuePortfolio({
      portfolioId: 'p-1',
      positions,
      accountPositions: new Map(),
      quotes,
    });

    // Find by ticker
    const xpPos = val.positions.find((p) => p.ticker === 'XP');
    const disPos = val.positions.find((p) => p.ticker === 'DIS');

    // XP: 14.0854 × 13.56 = 190.998024 USD
    expect(xpPos?.quantity).toBe('14.0854');
    expect(xpPos?.marketValue?.amount).toBe('190.998024');

    // DIS: 0.56561 × 120.27 = 68.0259147 USD
    expect(disPos?.quantity).toBe('0.56561');
    expect(disPos?.marketValue?.amount).toBe('68.0259147');
  });

  // Section 53: Dividend does not change share quantity
  it('Section 53: CRM cash dividend does not alter share quantity or create phantom shares', () => {
    const replayEngine = new PortfolioReplayEngine();
    const assetId = createAssetId();
    const portfolioId = '00000000-0000-4000-8000-000000000002';
    const accountId = '00000000-0000-4000-8000-000000000005';

    const txs: any[] = [
      {
        id: '4769e814-e4a7-443c-80af-278ea8051a2d',
        portfolioId,
        accountId,
        assetId,
        type: 'BUY',
        tradeDate: LocalDate.from('2021-01-13'),
        settlementDate: LocalDate.from('2021-01-15'),
        quantity: Quantity.from('0.9173'),
        unitPrice: Money.from('216.94', 'USD'),
        totalGrossAmount: Money.from('198.999062', 'USD'),
        netAmount: Money.from('200.499062', 'USD'),
        fees: Money.from('1.50', 'USD'),
        currency: 'USD',
        createdAt: new Date('2021-01-13T10:00:00Z'),
      },
      {
        id: 'dbfbbeb1-dd5d-48c9-ae9b-b53b191eb3cd',
        portfolioId,
        accountId,
        assetId,
        type: 'DIVIDEND',
        amount: Money.from('0.40', 'USD'),
        tradeDate: LocalDate.from('2026-09-10'),
        settlementDate: LocalDate.from('2026-09-10'),
        quantity: null, // Cash dividend has NO share quantity
        unitPrice: null,
        totalGrossAmount: Money.from('0.40', 'USD'),
        netAmount: Money.from('0.40', 'USD'),
        fees: Money.from('0.00', 'USD'),
        currency: 'USD',
        createdAt: new Date('2026-09-10T10:00:00Z'),
      },
    ];

    const result = replayEngine.replay({ portfolioId, transactions: txs });
    const assetState = result.state.assets.get(assetId);

    // Share quantity remains strictly 0.9173
    expect(assetState?.quantity.value).toBe('0.9173');
    // Total acquisition cost remains carried at 200.499062 USD
    expect(assetState?.totalCost.amount).toBe('200.499062');
  });

  // Section 55: Cost never from provider
  it('Section 55: Valuation cost basis comes strictly from ledger replay, never from provider', () => {
    const assetId = createAssetId();
    const pos: PositionValuationInput = {
      assetId,
      accountId: null,
      ticker: 'GOOGL',
      assetType: 'STOCK',
      quantity: '1.2502',
      currency: 'USD',
      totalCost: '152.6016724', // from ledger
      averageCost: '122.06',
      costBasisStatus: 'KNOWN',
    };

    const quotes = new Map<string, ValuationQuote>();
    quotes.set(assetId, {
      assetId,
      price: '282.10',
      currency: 'USD',
      asOf: '2026-11-23T21:00:00Z',
      receivedAt: '2026-11-23T21:00:00Z',
      source: 'YAHOO',
      status: 'EOD',
      freshness: 'FRESH',
    });

    const val = valuePortfolio({
      portfolioId: 'p-1',
      positions: [pos],
      accountPositions: new Map(),
      quotes,
    });

    expect(val.positions[0].totalCost?.amount).toBe('152.6016724');
  });

  // Section 56-57: Replay with Split recalculates market value from current quantity
  it('Section 56-57: Pre-split vs post-split corporate action recomputes market value with current replay quantity', () => {
    const assetId = createAssetId();
    const quotePrice = '282.10';

    const quotes = new Map<string, ValuationQuote>();
    quotes.set(assetId, {
      assetId,
      price: quotePrice,
      currency: 'USD',
      asOf: '2026-11-23T21:00:00Z',
      receivedAt: '2026-11-23T21:00:00Z',
      source: 'YAHOO',
      status: 'EOD',
      freshness: 'FRESH',
    });

    // Case A: Pre-split (0.06251)
    const valPreSplit = valuePortfolio({
      portfolioId: 'p-1',
      positions: [
        {
          assetId,
          accountId: null,
          ticker: 'GOOGL',
          assetType: 'STOCK',
          quantity: '0.06251',
          currency: 'USD',
          totalCost: '152.6016724',
          averageCost: '2441.236160614',
          costBasisStatus: 'KNOWN',
        },
      ],
      accountPositions: new Map(),
      quotes,
    });
    // 0.06251 × 282.10 = 17.634071 USD
    expect(valPreSplit.positions[0].marketValue?.amount).toBe('17.634071');

    // Case B: Post-split (1.2502)
    const valPostSplit = valuePortfolio({
      portfolioId: 'p-1',
      positions: [
        {
          assetId,
          accountId: null,
          ticker: 'GOOGL',
          assetType: 'STOCK',
          quantity: '1.2502',
          currency: 'USD',
          totalCost: '152.6016724',
          averageCost: '122.0618080307',
          costBasisStatus: 'KNOWN',
        },
      ],
      accountPositions: new Map(),
      quotes,
    });
    // 1.2502 × 282.10 = 352.68142 USD
    expect(valPostSplit.positions[0].marketValue?.amount).toBe('352.68142');
    expect(valPostSplit.positions[0].quantity).toBe('1.2502');
  });

  // Section 58: Full 7-asset canonical foreign valuation matrix
  it('Section 58: Computes exact full 7-asset foreign portfolio valuation with zero floats', () => {
    const assetGOOGL = createAssetId();
    const assetDIS = createAssetId();
    const assetXP = createAssetId();
    const assetSTNE = createAssetId();
    const assetCRM = createAssetId();
    const assetJNJ = createAssetId();
    const assetBRKB = createAssetId();

    const positions: PositionValuationInput[] = [
      {
        assetId: assetSTNE,
        accountId: null,
        ticker: 'STNE',
        assetType: 'STOCK',
        quantity: CANONICAL_HOLDINGS.STNE.qty,
        currency: 'USD',
        totalCost: CANONICAL_HOLDINGS.STNE.cost,
        averageCost: '35.486912658686',
        costBasisStatus: 'KNOWN',
      },
      {
        assetId: assetCRM,
        accountId: null,
        ticker: 'CRM',
        assetType: 'STOCK',
        quantity: CANONICAL_HOLDINGS.CRM.qty,
        currency: 'USD',
        totalCost: CANONICAL_HOLDINGS.CRM.cost,
        averageCost: '218.5752338384',
        costBasisStatus: 'KNOWN',
      },
      {
        assetId: assetBRKB,
        accountId: null,
        ticker: 'BRKB',
        assetType: 'STOCK',
        quantity: CANONICAL_HOLDINGS.BRKB.qty,
        currency: 'USD',
        totalCost: CANONICAL_HOLDINGS.BRKB.cost,
        averageCost: '233.6803307888',
        costBasisStatus: 'KNOWN',
      },
      {
        assetId: assetGOOGL,
        accountId: null,
        ticker: 'GOOGL',
        assetType: 'STOCK',
        quantity: CANONICAL_HOLDINGS.GOOGL.qty,
        currency: 'USD',
        totalCost: CANONICAL_HOLDINGS.GOOGL.cost,
        averageCost: '122.0618080307',
        costBasisStatus: 'KNOWN',
      },
      {
        assetId: assetDIS,
        accountId: null,
        ticker: 'DIS',
        assetType: 'STOCK',
        quantity: CANONICAL_HOLDINGS.DIS.qty,
        currency: 'USD',
        totalCost: CANONICAL_HOLDINGS.DIS.cost,
        averageCost: '178.5679026873',
        costBasisStatus: 'KNOWN',
      },
      {
        assetId: assetXP,
        accountId: null,
        ticker: 'XP',
        assetType: 'STOCK',
        quantity: CANONICAL_HOLDINGS.XP.qty,
        currency: 'USD',
        totalCost: CANONICAL_HOLDINGS.XP.cost,
        averageCost: '38.6064932483',
        costBasisStatus: 'KNOWN',
      },
      {
        assetId: assetJNJ,
        accountId: null,
        ticker: 'JNJ',
        assetType: 'STOCK',
        quantity: CANONICAL_HOLDINGS.JNJ.qty,
        currency: 'USD',
        totalCost: CANONICAL_HOLDINGS.JNJ.cost,
        averageCost: '158.3044598862',
        costBasisStatus: 'KNOWN',
      },
    ];

    const quotes = new Map<string, ValuationQuote>();
    const quotesData = [
      { id: assetSTNE, px: '7.39' },
      { id: assetCRM, px: '185.46' },
      { id: assetBRKB, px: '572.36' },
      { id: assetGOOGL, px: '282.10' },
      { id: assetDIS, px: '120.27' },
      { id: assetXP, px: '13.56' },
      { id: assetJNJ, px: '270.05' },
    ];

    for (const q of quotesData) {
      quotes.set(q.id, {
        assetId: q.id,
        price: q.px,
        currency: 'USD',
        asOf: '2026-11-23T21:00:00Z',
        receivedAt: '2026-11-23T21:00:00Z',
        source: 'YAHOO',
        status: 'EOD',
        freshness: 'FRESH',
      });
    }

    const val = valuePortfolio({
      portfolioId: 'p-foreign-7',
      positions,
      accountPositions: new Map(),
      quotes,
      reportingCurrency: 'BRL',
    });

    const usdTotals = val.totalsByCurrency['USD'];
    expect(usdTotals).toBeDefined();

    // Total Market Value = 1,701.6176994 USD
    expect(usdTotals.marketValue.amount).toBe('1701.6176994');
    // Total Cost Basis = 1,601.00239164 USD
    expect(usdTotals.knownCost.amount).toBe('1601.00239164');
    // Total Unrealized Gain/Loss = 100.61530776 USD
    expect(usdTotals.unrealizedGainLoss?.amount).toBe('100.61530776');
    // Total Valued Count = 7 of 7
    expect(usdTotals.valuedPositionsCount).toBe(7);
    expect(usdTotals.unvaluedPositionsCount).toBe(0);
  });
});
