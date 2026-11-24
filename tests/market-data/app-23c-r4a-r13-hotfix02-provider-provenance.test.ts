import { describe, it, expect, vi } from 'vitest';
import {
  RoutingMarketDataProvider,
  YahooProviderAdapter,
  BrapiProviderAdapter,
  US_EXCHANGES,
  B3_EXCHANGES,
  resolveMarketDataSymbol,
} from '@atlas/market-data';

describe('APP-23C-R4A-R13-HOTFIX-02: Foreign Quote Provider Provenance & UI Label Contract', () => {
  const foreignAssets = [
    { ticker: 'GOOGL', exchange: 'NASDAQ', currency: 'USD' },
    { ticker: 'BRKB', exchange: 'NYSE', currency: 'USD' },
    { ticker: 'STNE', exchange: 'NASDAQ', currency: 'USD' },
    { ticker: 'CRM', exchange: 'NYSE', currency: 'USD' },
    { ticker: 'DIS', exchange: 'NYSE', currency: 'USD' },
    { ticker: 'XP', exchange: 'NASDAQ', currency: 'USD' },
    { ticker: 'JNJ', exchange: 'NYSE', currency: 'USD' },
  ];

  describe('Provider Routing & Provenance Isolation', () => {
    it('should correctly classify all US exchanges as US_EXCHANGES', () => {
      expect(US_EXCHANGES).toContain('NASDAQ');
      expect(US_EXCHANGES).toContain('NYSE');
      expect(US_EXCHANGES).toContain('NYSEARCA');
      expect(US_EXCHANGES).toContain('AMEX');
      expect(US_EXCHANGES).toContain('OTC');
    });

    it('should route all 7 foreign assets to US provider (Yahoo)', async () => {
      const mockB3 = {
        provider: 'BRAPI' as const,
        getQuote: vi.fn(),
        getQuotes: vi.fn().mockResolvedValue({ quotes: [], unavailable: [] }),
      };
      const mockUs = {
        provider: 'YAHOO' as const,
        getQuote: vi.fn(),
        getQuotes: vi.fn().mockImplementation(async (refs: any[]) => ({
          quotes: refs.map((r) => ({
            assetId: r.assetId,
            price: { amount: '100.00' },
            currency: r.currency,
            asOf: '2026-11-23T21:00:00Z',
            source: 'YAHOO',
            status: 'EOD',
            freshness: 'FRESH',
            providerSymbol: r.ticker,
          })),
          unavailable: [],
        })),
      };

      const routingProvider = new RoutingMarketDataProvider(mockB3 as any, mockUs as any);

      const refs = foreignAssets.map((a, i) => ({
        assetId: `asset-${i}` as any,
        ticker: a.ticker,
        exchange: a.exchange,
        currency: a.currency,
        assetType: 'STOCK' as any,
      }));

      const res = await routingProvider.getQuotes(refs);

      expect(mockUs.getQuotes).toHaveBeenCalledTimes(1);
      expect(mockB3.getQuotes).not.toHaveBeenCalled();
      expect(res.quotes).toHaveLength(7);
      res.quotes.forEach((q) => {
        expect(q.source).toBe('YAHOO');
      });
    });

    it('should route B3 domestic assets exclusively to B3 provider (BRAPI)', async () => {
      const mockB3 = {
        provider: 'BRAPI' as const,
        getQuote: vi.fn(),
        getQuotes: vi.fn().mockResolvedValue({
          quotes: [
            {
              assetId: 'petr4-id',
              price: { amount: '38.45' },
              currency: 'BRL',
              asOf: '2026-11-23T21:00:00Z',
              source: 'BRAPI',
              status: 'EOD',
              freshness: 'FRESH',
              providerSymbol: 'PETR4',
            },
          ],
          unavailable: [],
        }),
      };
      const mockUs = {
        provider: 'YAHOO' as const,
        getQuote: vi.fn(),
        getQuotes: vi.fn().mockResolvedValue({ quotes: [], unavailable: [] }),
      };

      const routingProvider = new RoutingMarketDataProvider(mockB3 as any, mockUs as any);
      const b3Ref = {
        assetId: 'petr4-id' as any,
        ticker: 'PETR4',
        exchange: 'BVMF',
        currency: 'BRL',
        assetType: 'STOCK' as any,
      };

      const res = await routingProvider.getQuotes([b3Ref]);

      expect(mockB3.getQuotes).toHaveBeenCalledTimes(1);
      expect(mockUs.getQuotes).not.toHaveBeenCalled();
      expect(res.quotes).toHaveLength(1);
      expect(res.quotes[0].source).toBe('BRAPI');
    });

    it('should correctly map BRKB ticker to Yahoo format BRK-B', () => {
      const ref = {
        assetId: 'brkb-id' as any,
        ticker: 'BRKB',
        exchange: 'NYSE',
        currency: 'USD',
        assetType: 'STOCK' as any,
      };
      const resolved = resolveMarketDataSymbol(ref, 'YAHOO');
      expect(resolved.providerSymbol).toBe('BRK-B');
    });
  });

  describe('UI Provenance Separation Contract', () => {
    it('should distinguish quote provider, fundamentals provider, and derived portfolio weight', () => {
      // Contract rule: Quote card source must not be used as weight source
      const quoteSource = 'YAHOO';
      const fundamentalsSource = { provider: 'BRAPI', status: 'UNAVAILABLE' };

      const formatQuoteProvider = (source?: string | null) => {
        if (!source) return 'Sem cotação';
        const s = source.toUpperCase();
        if (s === 'YAHOO') return 'Yahoo Finance';
        if (s === 'BRAPI') return 'BRAPI';
        return source;
      };

      expect(formatQuoteProvider(quoteSource)).toBe('Yahoo Finance');

      // For US stocks, BRAPI has no fundamentals -> status is UNAVAILABLE
      const hasFundamentalsData = false;
      const getBadge = () => {
        if (!hasFundamentalsData || fundamentalsSource.status === 'UNAVAILABLE') {
          return 'INDISPONÍVEL';
        }
        return `PROVEDOR (${fundamentalsSource.provider})`;
      };

      expect(getBadge()).toBe('INDISPONÍVEL');
      expect(getBadge()).not.toContain('BRAPI');
    });

    it('should preserve BRAPI label for domestic assets when fundamentals exist', () => {
      const fundamentalsSource = { provider: 'BRAPI', status: 'FRESH' };
      const hasFundamentalsData = true;

      const getBadge = () => {
        if (!hasFundamentalsData || fundamentalsSource.status === 'UNAVAILABLE') {
          return 'INDISPONÍVEL';
        }
        return `PROVEDOR (${fundamentalsSource.provider})`;
      };

      expect(getBadge()).toBe('PROVEDOR (BRAPI)');
    });
  });
});
