import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import {
  isSafeExternalUrl,
  openExternalUrlSafe,
} from '../../apps/atlas-app/src/lib/openExternalUrl';
import { RadarSection } from '../../apps/atlas-app/src/features/portfolio/components/RadarSection';
import { OpportunityRadarSection } from '../../apps/atlas-app/src/features/portfolio/components/OpportunityRadarSection';
import { DailyNewsDigestSection } from '../../apps/atlas-app/src/features/portfolio/components/DailyNewsDigestSection';
import type {
  OpportunityRadarResponseDto,
  PortfolioNewsInboxResponseDto,
} from '../../apps/atlas-app/src/features/portfolio/types';

const portfolioId = '00000000-0000-4000-8000-000000000002';

function seedClients() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
}

describe('APP-22E: safe external links (PILOT-002)', () => {
  const realWindow = (globalThis as Record<string, unknown>).window;

  afterEach(() => {
    if (realWindow === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = realWindow;
    vi.unstubAllGlobals();
  });

  it('accepts only http(s) URLs and rejects dangerous schemes', () => {
    expect(isSafeExternalUrl('https://www.rad.cvm.gov.br/doc1.pdf')).toBe(true);
    expect(isSafeExternalUrl('http://example.com/doc')).toBe(true);
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeExternalUrl('file:///etc/passwd')).toBe(false);
    expect(isSafeExternalUrl('data:text/html,<h1>x</h1>')).toBe(false);
    expect(isSafeExternalUrl('')).toBe(false);
    expect(isSafeExternalUrl(null)).toBe(false);
    expect(isSafeExternalUrl(undefined)).toBe(false);
    expect(isSafeExternalUrl('nota-url')).toBe(false);
    expect(isSafeExternalUrl('https://')).toBe(false);
    expect(isSafeExternalUrl('https://user:pass@host.com/')).toBe(false);
  });

  it('opens valid https links via window.open (browser runtime)', async () => {
    const opened: string[] = [];
    (globalThis as Record<string, unknown>).window = {
      open: (url: string) => {
        opened.push(url);
        return { closed: false };
      },
    };
    const result = await openExternalUrlSafe('https://www.rad.cvm.gov.br/doc1.pdf');
    expect(result).toEqual({ opened: true, via: 'window-open' });
    expect(opened).toEqual(['https://www.rad.cvm.gov.br/doc1.pdf']);
  });

  it('never fails silently: blocked popup returns OPEN_FAILED for user feedback', async () => {
    (globalThis as Record<string, unknown>).window = {
      open: () => null, // Tauri WebView without opener plugin behaves like this
    };
    const result = await openExternalUrlSafe('https://www.rad.cvm.gov.br/doc1.pdf');
    expect(result).toEqual({ opened: false, reason: 'OPEN_FAILED' });
  });

  it('never throws and never opens invalid URLs', async () => {
    const openSpy = vi.fn();
    (globalThis as Record<string, unknown>).window = { open: openSpy };
    const result = await openExternalUrlSafe('javascript:alert(1)');
    expect(result).toEqual({ opened: false, reason: 'INVALID_URL' });
    expect(openSpy).not.toHaveBeenCalled();
  });
});

describe('APP-22E: Radar subtabs, news badge and honest empty states', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = seedClients();
  });

  afterEach(() => {
    queryClient.clear();
  });

  const radarBase: OpportunityRadarResponseDto = {
    portfolioId,
    analysisDate: '2026-11-10',
    updatedAt: '2026-11-10T09:00:00.000Z',
    modelVersion: 'opportunity-v2.3.1',
    totalEligible: 2,
    totalRanked: 0,
    items: [],
    fiiItems: [],
    overallCoveragePercent: 40,
    allEvaluatedItems: [],
    lowConfidenceItems: [],
    disclaimer: 'Radar informativo.',
  };

  const newsBase: PortfolioNewsInboxResponseDto = {
    events: [],
    totalEvents: 1,
    byAssetCount: { PETR4: 1 },
    metrics: {
      breakingCount: 0,
      recentCount: 1,
      officialCount: 1,
      highImportanceCount: 1,
      totalAuditedAssets: 36,
      assetsWithNews: 1,
      assetsWithoutNews: 35,
      providerStatus: {
        brapiNewsAvailable: false,
        brapiNewsStatus: 'BRAPI_NEWS_PRO_UNAVAILABLE',
        officialStatus: 'OFFICIAL_PROVIDER_AVAILABLE',
        fallbackActive: true,
        providersUsed: ['CVM / B3 Regulatório Oficial'],
      },
    },
    digest: {
      date: '2026-11-11',
      totalEvents: 1,
      materialEventsCount: 1,
      criticalCount: 0,
      highCount: 1,
      mediumCount: 0,
      routineCount: 0,
      affectedAssetsCount: 1,
      affectedAssets: ['PETR4'],
      newEventsCount: 3,
      newMaterialEventsCount: 2,
      updatedEventsCount: 1,
      seenEventsCount: 0,
      items: [
        {
          id: 'digest_e1',
          canonicalEventId: 'e1',
          ticker: 'PETR4',
          assets: ['PETR4'],
          headline: 'PETROBRAS: Fato Relevante',
          summary: 'Resumo',
          eventType: 'FACT_RELEVANT',
          materiality: 'HIGH',
          materialityScore: 80,
          materialityReason: 'Fato relevante oficial',
          sentiment: 'POSITIVE',
          sentimentScore: 0.8,
          official: true,
          publishedAt: '2026-11-11T10:00:00.000Z',
          sourceName: 'CVM',
          canonicalUrl: 'https://www.rad.cvm.gov.br/doc1.pdf',
          sourcesCount: 1,
          sources: [{ name: 'CVM', url: 'https://www.rad.cvm.gov.br/doc1.pdf' }],
          state: 'NEW',
          isNew: true,
        },
      ],
    },
    newsState: {
      initialized: true,
      initializedAt: '2026-11-10T09:00:00.000Z',
      lastRefreshedAt: '2026-11-11T10:00:00.000Z',
      alertsInitializedAt: null,
      newEventsCount: 3,
      newMaterialEventsCount: 2,
      updatedEventsCount: 1,
      seenEventsCount: 0,
    },
    asOf: '2026-11-11T12:00:00.000Z',
  };

  it('renders Oportunidades default with Notícias badge showing unseen count', () => {
    queryClient.setQueryData(['opportunity-radar', portfolioId], { data: radarBase });
    queryClient.setQueryData(['portfolio-news', portfolioId], { data: newsBase });

    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <RadarSection portfolioId={portfolioId} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(html).toContain('Oportunidades');
    expect(html).toContain('Notícias');
    expect(html).toContain('radar-subtab-oportunidades');
    expect(html).toContain('radar-subtab-noticias');
    // 3 new + 1 updated = 4 unseen
    expect(html).toContain('radar-news-badge');
    expect(html).toContain('>4<');
  });

  it('digest exposes simple Todas/Não vistas/Alta relevância filters', () => {
    queryClient.setQueryData(['portfolio-news', portfolioId], { data: newsBase });

    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DailyNewsDigestSection portfolioId={portfolioId} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(html).toContain('Todas (1)');
    expect(html).toContain('Não vistas (4)');
    expect(html).toContain('Alta relevância (2)');
  });

  it('shows stale banner when every evaluated quote is desatualizada', () => {
    queryClient.setQueryData(['opportunity-radar', portfolioId], {
      data: {
        ...radarBase,
        totalEligible: 1,
        items: [],
        allEvaluatedItems: [
          {
            ticker: 'PETR4',
            name: 'Petrobras',
            assetId: 'a1',
            assetType: 'STOCK',
            currentPrice: '38.00',
            dailyChangePercent: null,
            portfolioWeight: 5,
            portfolioQuantity: '100',
            marketValue: '3800',
            score: 40,
            confidence: 'LOW',
            components: {
              portfolioFit: 60,
              valuation: null,
              momentum: null,
              priceOpportunity: null,
              news: null,
              outlook: null,
            },
            positives: [],
            risks: [],
            news: [],
            dataFreshness: 'STALE',
            updatedAt: '2026-11-10T09:00:00.000Z',
          },
        ],
      },
    });

    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <OpportunityRadarSection portfolioId={portfolioId} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(html).toContain('radar-stale-banner');
    expect(html).toContain('Dados desatualizados (D-1)');
    // State B copy (data exists, nothing above the floor)
    expect(html).toContain('Nenhuma oportunidade acima do critério hoje');
  });
});
