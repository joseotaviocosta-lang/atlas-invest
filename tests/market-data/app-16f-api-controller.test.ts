import { describe, it, expect, vi, beforeEach } from 'vitest';

// APP-22E-R2 test hardening (§64: zero live-network dependence).
// The radar use-case previously reached the real BRAPI API from this suite,
// making refresh/cache assertions flaky under rate limiting. The mock below
// reproduces the exact pre-existing fixture semantics deterministically:
// PETR4 has full intel (history + fundamentals + news) and qualifies,
// HGLG11 has no intel and stays LOW.
vi.mock(
  '../../apps/api/src/application/portfolios/opportunity-radar/brapi-intelligence.fetcher',
  () => {
    const closes = Array.from({ length: 63 }, (_, i) => ({
      date: 1762204800000 + i * 86400000,
      close: 38 + Math.sin(i / 6) * 2 + i * 0.02,
    }));
    return {
      fetchBrapiAssetIntelligence: vi.fn().mockImplementation((params: { ticker?: string }) => {
        if (params?.ticker === 'PETR4') {
          return Promise.resolve({
            priceEarnings: 4.2,
            priceToBook: 0.85,
            dividendYield: 9.5,
            returnOnEquity: 21.0,
            debtToEquity: 0.4,
            fiftyTwoWeekHigh: 42.0,
            fiftyTwoWeekLow: 34.0,
            fiiSegment: null,
            fiiPriceToBook: null,
            fiiDividendYield: null,
            historicalPrices: closes,
            news: [
              {
                id: 'mock-news-petr4',
                headline: 'PETR4 aprova dividendos extraordinários após lucro recorde',
                source: 'InfoMoney',
                publishedAt: new Date().toISOString(),
                sentiment: 'POSITIVE',
                relevance: 0.9,
              },
            ],
            analystConsensus: 'BUY',
            dividendEvent: null,
            recentPaidDividends: [],
          });
        }
        return Promise.resolve({
          news: [],
          recentPaidDividends: [],
        });
      }),
    };
  },
);

import { PortfolioOpportunityRadarController } from '../../apps/api/src/modules/portfolios/portfolio-opportunity-radar.controller';
import { GetOpportunityRadarUseCase } from '../../apps/api/src/application/portfolios/opportunity-radar/get-opportunity-radar.use-case';
import { OpportunityRadarCacheService } from '../../apps/api/src/application/portfolios/opportunity-radar/opportunity-radar-cache.service';
import { OPPORTUNITY_MODEL_VERSION } from '@atlas/market-data';
import { NotFoundException } from '@nestjs/common';

describe('APP-16F: Opportunity Radar Controller & Use Case', () => {
  let controller: PortfolioOpportunityRadarController;
  let useCase: GetOpportunityRadarUseCase;
  let cache: OpportunityRadarCacheService;

  let mockPortfolioRepo: any;
  let mockAssetRepo: any;
  let mockIntelligenceRepo: any;
  let mockValuationUseCase: any;
  let mockStrategyUseCase: any;
  let mockConfigService: any;

  const portfolioId = '00000000-0000-4000-8000-000000000002';
  const userId = '00000000-0000-4000-8000-000000000001';
  const principal = { userId, sessionId: 'sess-1' } as any;

  beforeEach(() => {
    cache = new OpportunityRadarCacheService();

    mockPortfolioRepo = {
      findById: vi.fn().mockImplementation((id: string) => {
        if (id === portfolioId) {
          return Promise.resolve({ id: portfolioId, userId, name: 'Carteira Principal' });
        }
        return Promise.resolve(null);
      }),
    };

    mockAssetRepo = {
      findById: vi.fn().mockImplementation((id: string) => {
        if (id === 'asset-petr4') return Promise.resolve({ id, ticker: 'PETR4', name: 'Petrobras PN', type: 'STOCK' });
        if (id === 'asset-hglg11') return Promise.resolve({ id, ticker: 'HGLG11', name: 'CSHG Logística', type: 'FII' });
        return Promise.resolve(null);
      }),
      // APP-22E batch metadata path (single findByIds instead of N findById).
      findByIds: vi.fn().mockImplementation((ids: readonly string[]) => {
        const all = [
          { id: 'asset-petr4', ticker: 'PETR4', name: 'Petrobras PN', type: 'STOCK' },
          { id: 'asset-hglg11', ticker: 'HGLG11', name: 'CSHG Logística', type: 'FII' },
        ];
        return Promise.resolve(all.filter((a) => (ids as readonly string[]).includes(a.id)));
      }),
    };

    mockIntelligenceRepo = {
      list: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'news-1',
            headline: 'Fato relevante divulgado ao mercado',
            sourceProvider: 'B3',
            publishedAt: new Date(),
            canonicalUrl: 'https://b3.com.br/news-1',
          },
        ],
        hasMore: false,
      }),
    };

    mockValuationUseCase = {
      execute: vi.fn().mockResolvedValue({
        portfolioId,
        positions: [
          {
            assetId: 'asset-petr4',
            ticker: 'PETR4',
            assetType: 'STOCK',
            quantity: '100',
            currency: 'BRL',
            status: 'VALUED',
            marketValue: { amount: '4000.00', currency: 'BRL' },
            quote: { price: '40.00', asOf: '2026-11-09' },
            quoteFreshness: 'FRESH',
          },
          {
            assetId: 'asset-hglg11',
            ticker: 'HGLG11',
            assetType: 'FII',
            quantity: '50',
            currency: 'BRL',
            status: 'VALUED',
            marketValue: { amount: '8000.00', currency: 'BRL' },
            quote: { price: '160.00', asOf: '2026-11-09' },
            quoteFreshness: 'FRESH',
          },
        ],
      }),
    };

    mockStrategyUseCase = {
      getStrategy: vi.fn().mockResolvedValue({
        portfolioId,
        targets: [
          { category: 'STOCK', targetBp: 5000 },
          { category: 'FII', targetBp: 5000 },
        ],
      }),
    };

    mockConfigService = {
      getStatus: vi.fn().mockReturnValue({
        provider: 'BRAPI',
        authenticated: true,
        source: 'ENVIRONMENT',
        status: 'CONFIGURED',
      }),
      getToken: vi.fn().mockReturnValue(undefined),
    };

    const mockNewsPipelineService = {
      getPortfolioNews: vi.fn().mockResolvedValue({
        events: [],
        totalEvents: 0,
        byAssetCount: {},
        metrics: {
          breakingCount: 0,
          recentCount: 0,
          officialCount: 0,
          highImportanceCount: 0,
          totalAuditedAssets: 2,
          assetsWithNews: 0,
          assetsWithoutNews: 2,
          providerStatus: {
            brapiNewsAvailable: false,
            brapiNewsStatus: 'BRAPI_NEWS_PRO_UNAVAILABLE',
            fallbackActive: true,
            providersUsed: ['Google News RSS (Agregador)'],
          },
        },
        asOf: '2026-11-10T12:00:00.000Z',
      }),
      clearCache: vi.fn(),
    };

    useCase = new GetOpportunityRadarUseCase(
      mockPortfolioRepo,
      mockAssetRepo,
      mockIntelligenceRepo,
      mockValuationUseCase,
      mockStrategyUseCase,
      cache,
      mockConfigService,
      mockNewsPipelineService as any,
    );

    controller = new PortfolioOpportunityRadarController(useCase);
  });

  // 1. GET /api/v1/portfolios/:portfolioId/opportunity-radar returns 200 with contract
  it('1. GET /api/v1/portfolios/:portfolioId/opportunity-radar returns data conforming to explainability contract', async () => {
    const res = await controller.getOpportunityRadar(portfolioId, principal);
    expect(res).toHaveProperty('data');
    const { data } = res;
    expect(data.portfolioId).toBe(portfolioId);
    expect(data.modelVersion).toBe(OPPORTUNITY_MODEL_VERSION);
    expect(data.totalEligible).toBe(2);
    expect(data.totalRanked).toBe(1);
    expect(data.items.length).toBe(1);
    expect(data.lowConfidenceItems?.length).toBe(1);
    expect(data.disclaimer).toContain('Radar informativo');

    const item = data.items[0];
    expect(item).toHaveProperty('ticker');
    expect(item).toHaveProperty('score');
    expect(item.score).toBeGreaterThanOrEqual(0);
    expect(item.score).toBeLessThanOrEqual(100);
    expect(item).toHaveProperty('confidence');
    expect(item).toHaveProperty('components');
    expect(item.positives.length).toBeGreaterThanOrEqual(1);
    expect(item.risks.length).toBeGreaterThanOrEqual(1);
  });

  // 2. Cache behavior
  it('2. subsequent GET calls return cached response without re-executing valuation', async () => {
    const res1 = await controller.getOpportunityRadar(portfolioId, principal);
    expect(mockValuationUseCase.execute).toHaveBeenCalledTimes(1);

    const res2 = await controller.getOpportunityRadar(portfolioId, principal);
    expect(mockValuationUseCase.execute).toHaveBeenCalledTimes(1); // Not called again!
    expect(res2.data.updatedAt).toBe(res1.data.updatedAt);
  });

  // 3. POST /refresh forces recalculation
  it('3. POST /refresh invalidates cache and triggers new evaluation', async () => {
    await controller.getOpportunityRadar(portfolioId, principal);
    expect(mockValuationUseCase.execute).toHaveBeenCalledTimes(1);

    const refreshRes = await controller.refreshOpportunityRadar(portfolioId, principal);
    expect(mockValuationUseCase.execute).toHaveBeenCalledTimes(2); // Called again!
    expect(refreshRes.data.items.length).toBe(1);
    expect(refreshRes.data.lowConfidenceItems?.length).toBe(1);
  });

  // 4. Anti-enumeration: returns 404 for portfolio belonging to another user
  it('4. accessing non-owned portfolio throws NotFoundException (404 anti-enumeration)', async () => {
    const otherUser = { userId: 'attacker-id', sessionId: 'sess-2' } as any;

    await expect(controller.getOpportunityRadar(portfolioId, otherUser)).rejects.toThrow(NotFoundException);
    await expect(controller.refreshOpportunityRadar(portfolioId, otherUser)).rejects.toThrow(NotFoundException);
  });

  // 5. Inexistent portfolio returns 404
  it('5. non-existent portfolioId throws NotFoundException', async () => {
    await expect(
      controller.getOpportunityRadar('00000000-0000-4000-8000-999999999999', principal),
    ).rejects.toThrow(NotFoundException);
  });

  // 6. GET news endpoint
  it('6. GET /api/v1/portfolios/:portfolioId/opportunity-radar/news returns portfolio news inbox', async () => {
    const res = await controller.getPortfolioNews(portfolioId, principal);
    expect(res).toHaveProperty('data');
    expect(res.data).toHaveProperty('metrics');
    expect(res.data.metrics.providerStatus.brapiNewsStatus).toBe('BRAPI_NEWS_PRO_UNAVAILABLE');
  });
});
