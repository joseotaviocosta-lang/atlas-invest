import { describe, it, expect } from 'vitest';
import {
  resolveMarketDataSymbol,
  YahooProviderAdapter,
  RoutingMarketDataProvider,
  InMemoryMarketDataProvider,
  buildMarketQuoteCacheKey,
  MarketDataError,
  createMarketQuote,
} from '@atlas/market-data';
import { createAssetId, Money, Quantity, Percentage } from '@atlas/domain';
import { valuePortfolio, PositionValuationInput } from '@atlas/valuation-engine';

describe('PROJECT ATLAS — APP-23C-R4A-R13: Foreign Market Data & Quote Coverage', () => {
  // -------------------------------------------------------------------------
  // Section 56: TEST — GOOGL (Class A, USD, no GOOG collision)
  // -------------------------------------------------------------------------
  it('Section 56: resolves GOOGL to GOOGL without GOOG (Class C) collision', () => {
    const assetId = createAssetId();
    const symbol = resolveMarketDataSymbol(
      {
        assetId,
        ticker: 'GOOGL',
        exchange: 'NASDAQ',
        currency: 'USD',
        assetType: 'STOCK',
      },
      'YAHOO',
    );
    expect(symbol.providerSymbol).toBe('GOOGL');
    expect(symbol.providerSymbol).not.toBe('GOOG');
    expect(symbol.provider).toBe('YAHOO');
  });

  // -------------------------------------------------------------------------
  // Section 57: TEST — BRKB (Provider symbol mapping to BRK-B)
  // -------------------------------------------------------------------------
  it('Section 57: maps canonical ticker BRKB to provider-specific symbol BRK-B for Yahoo', () => {
    const assetId = createAssetId();
    const symbol = resolveMarketDataSymbol(
      {
        assetId,
        ticker: 'BRKB',
        exchange: 'NYSE',
        currency: 'USD',
        assetType: 'STOCK',
      },
      'YAHOO',
    );
    expect(symbol.providerSymbol).toBe('BRK-B');
    expect(symbol.assetId).toBe(assetId);

    // Also support canonical alias BRK.B
    const symbolDot = resolveMarketDataSymbol(
      {
        assetId,
        ticker: 'BRK.B',
        exchange: 'NYSE',
        currency: 'USD',
        assetType: 'STOCK',
      },
      'YAHOO',
    );
    expect(symbolDot.providerSymbol).toBe('BRK-B');
  });

  // -------------------------------------------------------------------------
  // Section 58-62: TEST — Foreign Routing for XP, DIS, CRM, JNJ, STNE
  // -------------------------------------------------------------------------
  it('Section 58-62: routes foreign US tickers correctly preserving exact ticker identities', () => {
    const assets = [
      { ticker: 'XP', exchange: 'NASDAQ', expected: 'XP' },
      { ticker: 'DIS', exchange: 'NYSE', expected: 'DIS' },
      { ticker: 'CRM', exchange: 'NYSE', expected: 'CRM' },
      { ticker: 'JNJ', exchange: 'NYSE', expected: 'JNJ' },
      { ticker: 'STNE', exchange: 'NASDAQ', expected: 'STNE' },
    ];

    for (const item of assets) {
      const symbol = resolveMarketDataSymbol(
        {
          assetId: createAssetId(),
          ticker: item.ticker,
          exchange: item.exchange,
          currency: 'USD',
          assetType: 'STOCK',
        },
        'YAHOO',
      );
      expect(symbol.providerSymbol).toBe(item.expected);
    }
  });

  // -------------------------------------------------------------------------
  // Section 63: TEST — Currency Mismatch
  // -------------------------------------------------------------------------
  it('Section 63: rejects or flags quote when quote currency mismatches asset catalog currency', async () => {
    const fakeFetch: typeof fetch = async () => {
      return new Response(
        JSON.stringify({
          chart: {
            result: [
              {
                meta: {
                  symbol: 'GOOGL',
                  currency: 'EUR', // Mismatched currency (EUR instead of USD)
                  regularMarketPrice: 282.1,
                  regularMarketTime: 1795467601,
                },
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const adapter = new YahooProviderAdapter({ fetchFn: fakeFetch });
    const assetId = createAssetId();
    const result = await adapter.getQuotes([
      {
        assetId,
        ticker: 'GOOGL',
        exchange: 'NASDAQ',
        currency: 'USD',
        assetType: 'STOCK',
      },
    ]);

    expect(result.quotes.length).toBe(0);
    expect(result.unavailable.length).toBe(1);
    expect(result.unavailable[0].code).toBe('MARKET_DATA.INVALID_RESPONSE');
  });

  // -------------------------------------------------------------------------
  // Section 64: TEST — Domestic Collision Prevention
  // -------------------------------------------------------------------------
  it('Section 64: ensures foreign ticker does not collide with domestic B3 assets', () => {
    const assetIdB3 = createAssetId();
    const assetIdUS = createAssetId();

    const symB3 = resolveMarketDataSymbol(
      {
        assetId: assetIdB3,
        ticker: 'XP',
        exchange: 'B3',
        currency: 'BRL',
        assetType: 'STOCK',
      },
      'YAHOO',
    );

    const symUS = resolveMarketDataSymbol(
      {
        assetId: assetIdUS,
        ticker: 'XP',
        exchange: 'NASDAQ',
        currency: 'USD',
        assetType: 'STOCK',
      },
      'YAHOO',
    );

    expect(symB3.providerSymbol).toBe('XP.SA');
    expect(symUS.providerSymbol).toBe('XP');
    expect(symB3.providerSymbol).not.toBe(symUS.providerSymbol);
  });

  // -------------------------------------------------------------------------
  // Section 65: TEST — Cache Identity
  // -------------------------------------------------------------------------
  it('Section 65: produces distinct deterministic cache keys for distinct providers and symbols', () => {
    const keyYahooUS = buildMarketQuoteCacheKey('YAHOO', 'XP');
    const keyYahooB3 = buildMarketQuoteCacheKey('YAHOO', 'XP.SA');
    const keyBrapi = buildMarketQuoteCacheKey('BRAPI', 'XP');

    expect(keyYahooUS).toBe('YAHOO::XP');
    expect(keyYahooB3).toBe('YAHOO::XP.SA');
    expect(keyBrapi).toBe('BRAPI::XP');
    expect(keyYahooUS).not.toBe(keyYahooB3);
    expect(keyYahooUS).not.toBe(keyBrapi);
  });

  // -------------------------------------------------------------------------
  // Routing Provider Integration Test
  // -------------------------------------------------------------------------
  it('routes B3 to B3 provider and US to Yahoo provider seamlessly', async () => {
    const b3Provider = new InMemoryMarketDataProvider();
    const assetB3Id = createAssetId();
    b3Provider.seed({
      assetId: assetB3Id,
      providerSymbol: 'PETR4',
      price: '41.30',
      currency: 'BRL',
      status: 'EOD',
    });

    const fakeYahooFetch: typeof fetch = async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('GOOGL')) {
        return new Response(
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
      }
      return new Response(JSON.stringify({ chart: { error: 'Not found' } }), { status: 404 });
    };

    const yahooProvider = new YahooProviderAdapter({ fetchFn: fakeYahooFetch });
    const router = new RoutingMarketDataProvider(b3Provider, yahooProvider);

    const assetUSId = createAssetId();
    const batch = await router.getQuotes([
      { assetId: assetB3Id, ticker: 'PETR4', exchange: 'B3', currency: 'BRL', assetType: 'STOCK' },
      { assetId: assetUSId, ticker: 'GOOGL', exchange: 'NASDAQ', currency: 'USD', assetType: 'STOCK' },
    ]);

    expect(batch.quotes.length).toBe(2);
    const b3Quote = batch.quotes.find((q) => q.assetId === assetB3Id);
    const usQuote = batch.quotes.find((q) => q.assetId === assetUSId);

    expect(b3Quote?.currency).toBe('BRL');
    expect(b3Quote?.price.amount).toBe('41.3');
    expect(usQuote?.currency).toBe('USD');
    expect(usQuote?.price.amount).toBe('282.1');
    expect(usQuote?.source).toBe('YAHOO');
  });

  // -------------------------------------------------------------------------
  // Section 68-69: TEST — Market Value and Unrealized P/L (Decimal-exact)
  // -------------------------------------------------------------------------
  it('Section 68-69: computes market value and unrealized P/L with exact Decimal precision in USD', () => {
    const assetId = createAssetId();
    // GOOGL post-split custody: 1.2502 shares, cost = 152.6016724 USD
    const posInput: PositionValuationInput = {
      assetId,
      accountId: null,
      ticker: 'GOOGL',
      assetType: 'STOCK',
      quantity: '1.2502',
      currency: 'USD',
      totalCost: '152.6016724',
      averageCost: '122.061808030715085586',
      costBasisStatus: 'KNOWN',
    };

    const quotes = new Map();
    quotes.set(assetId, {
      assetId,
      price: '282.10',
      currency: 'USD',
      asOf: '2026-11-23T21:00:01.000Z',
      receivedAt: '2026-11-23T21:05:00.000Z',
      source: 'YAHOO',
      status: 'EOD',
      freshness: 'FRESH',
      providerSymbol: 'GOOGL',
    });

    const valuation = valuePortfolio({
      portfolioId: 'test-portfolio',
      positions: [posInput],
      accountPositions: new Map(),
      quotes,
      reportingCurrency: 'BRL', // base portfolio currency
    });

    const posVal = valuation.positions[0];
    expect(posVal.status).toBe('VALUED');
    // Expected Market Value = 1.2502 × 282.10 = 352.68142 USD
    expect(posVal.marketValue?.amount).toBe('352.68142');
    expect(posVal.marketValue?.currency).toBe('USD');

    // Expected Unrealized = 352.68142 - 152.6016724 = 200.0797476 USD
    expect(posVal.unrealizedGainLoss?.amount).toBe('200.0797476');
    expect(posVal.unrealizedGainLoss?.currency).toBe('USD');

    // Expected Gain Percent = (200.0797476 / 152.6016724) * 100 ≈ 131.1124204...%
    expect(Number(posVal.unrealizedGainLossPercent)).toBeGreaterThan(131);
    expect(Number(posVal.unrealizedGainLossPercent)).toBeLessThan(132);

    // Invariant: Native USD totals kept separate from BRL headline
    expect(valuation.totalsByCurrency['USD']).toBeDefined();
    expect(valuation.totalsByCurrency['USD'].marketValue.amount).toBe('352.68142');
    expect(valuation.totalsByCurrency['USD'].knownCost.amount).toBe('152.6016724');
    expect(valuation.totalsByCurrency['USD'].unrealizedGainLoss?.amount).toBe('200.0797476');
  });

  // -------------------------------------------------------------------------
  // Section 70: TEST — Foreign Subtotal & Multi-Currency Isolation
  // -------------------------------------------------------------------------
  it('Section 70: preserves multi-currency isolation when no FX conversion rate is provided', () => {
    const assetB3 = createAssetId();
    const assetUS = createAssetId();

    const positions: PositionValuationInput[] = [
      {
        assetId: assetB3,
        accountId: null,
        ticker: 'PETR4',
        assetType: 'STOCK',
        quantity: '100',
        currency: 'BRL',
        totalCost: '3000.00',
        averageCost: '30.00',
        costBasisStatus: 'KNOWN',
      },
      {
        assetId: assetUS,
        accountId: null,
        ticker: 'GOOGL',
        assetType: 'STOCK',
        quantity: '1.2502',
        currency: 'USD',
        totalCost: '152.6016724',
        averageCost: '122.06',
        costBasisStatus: 'KNOWN',
      },
    ];

    const quotes = new Map();
    quotes.set(assetB3, {
      assetId: assetB3,
      price: '40.00',
      currency: 'BRL',
      asOf: '2026-11-23T21:00:00.000Z',
      receivedAt: '2026-11-23T21:00:00.000Z',
      source: 'BRAPI',
      status: 'EOD',
      freshness: 'FRESH',
      providerSymbol: 'PETR4',
    });
    quotes.set(assetUS, {
      assetId: assetUS,
      price: '282.10',
      currency: 'USD',
      asOf: '2026-11-23T21:00:00.000Z',
      receivedAt: '2026-11-23T21:00:00.000Z',
      source: 'YAHOO',
      status: 'EOD',
      freshness: 'FRESH',
      providerSymbol: 'GOOGL',
    });

    const valuation = valuePortfolio({
      portfolioId: 'multi-cur-portfolio',
      positions,
      accountPositions: new Map(),
      quotes,
      reportingCurrency: 'BRL',
      // Zero FX rates provided
    });

    // BRL total should only include BRL positions (100 × 40 = 4000 BRL)
    expect(valuation.totalsByCurrency['BRL'].marketValue.amount).toBe('4000');
    // USD total is kept isolated in its native currency
    expect(valuation.totalsByCurrency['USD'].marketValue.amount).toBe('352.68142');

    // Headline translated summary is marked PARTIAL and does NOT pollute BRL total with USD sum
    if (valuation.translatedSummary) {
      expect(valuation.translatedSummary.totalMarketValue.amount).toBe('4000');
    }
  });

  // -------------------------------------------------------------------------
  // Section 66-67: TEST — Honest UNAVAILABLE and STALE status handling
  // -------------------------------------------------------------------------
  it('Section 66-67: marks missing quote as QUOTE_UNAVAILABLE and stale quote as QUOTE_STALE honestly', () => {
    const assetId = createAssetId();
    const posInput: PositionValuationInput = {
      assetId,
      accountId: null,
      ticker: 'UNQUOTED',
      assetType: 'STOCK',
      quantity: '10',
      currency: 'USD',
      totalCost: '100.00',
      averageCost: '10.00',
      costBasisStatus: 'KNOWN',
    };

    // No quote in map
    const valUnavail = valuePortfolio({
      portfolioId: 'test-p',
      positions: [posInput],
      accountPositions: new Map(),
      quotes: new Map(),
      reportingCurrency: 'BRL',
    });

    expect(valUnavail.positions[0].status).toBe('QUOTE_UNAVAILABLE');
    expect(valUnavail.positions[0].marketValue).toBeNull();

    // Stale quote
    const staleQuotes = new Map();
    staleQuotes.set(assetId, {
      assetId,
      price: '15.00',
      currency: 'USD',
      asOf: '2026-11-20T21:00:00.000Z',
      receivedAt: '2026-11-20T21:00:00.000Z',
      source: 'YAHOO',
      status: 'STALE',
      freshness: 'STALE',
      providerSymbol: 'UNQUOTED',
    });

    const valStale = valuePortfolio({
      portfolioId: 'test-p',
      positions: [posInput],
      accountPositions: new Map(),
      quotes: staleQuotes,
      reportingCurrency: 'BRL',
    });

    expect(valStale.positions[0].status).toBe('QUOTE_STALE');
    expect(valStale.positions[0].marketValue?.amount).toBe('150');
  });
});
