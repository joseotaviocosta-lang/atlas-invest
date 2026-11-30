import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { DailyBriefing } from '../../apps/atlas-app/src/features/briefing/DailyBriefing';
import {
  buildDailyChanges,
  newsPriority,
  selectBriefingNews,
  selectExternalDiscoveries,
  selectHighlights,
} from '../../apps/atlas-app/src/features/briefing/briefing-model';
import * as portfolioHooks from '../../apps/atlas-app/src/features/portfolio/hooks';
import * as radarHook from '../../apps/atlas-app/src/features/portfolio/useOpportunityRadar';
import * as newsHook from '../../apps/atlas-app/src/features/portfolio/usePortfolioNews';
import * as provider from '../../apps/atlas-app/src/providers/PortfolioProvider';
import * as assetHooks from '../../apps/atlas-app/src/features/assets/hooks';
import * as attentionApi from '../../apps/atlas-app/src/features/attention/api';
import * as briefingHooks from '../../apps/atlas-app/src/features/briefing/hooks';
import { DEFAULT_BRIEFING_PREFERENCES } from '../../apps/atlas-app/src/features/briefing/types';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';

const components = {
  portfolioFit: 70,
  valuation: 80,
  momentum: 60,
  priceOpportunity: 75,
  news: null,
  outlook: null,
};

const owned = {
  ticker: 'ITSA4',
  name: 'Itaúsa',
  assetId: 'asset-itsa4',
  assetType: 'STOCK',
  currentPrice: '13.05',
  dailyChangePercent: 1,
  portfolioWeight: 5,
  portfolioQuantity: '1000.54',
  marketValue: '13057',
  score: 82,
  marketScore: 71,
  confidence: 'HIGH',
  components,
  positives: [],
  risks: [],
  news: [],
  dataFreshness: 'FRESH',
  dataProvenance: {
    sources: ['brapi'],
    coveragePercent: 80,
    knownDimensionsCount: 4,
    totalDimensionsCount: 6,
  },
  updatedAt: '2026-11-28T12:00:00.000Z',
};
const external = {
  ...owned,
  ticker: 'BBDC4',
  name: 'Bradesco',
  assetId: 'asset-bbdc4',
  portfolioWeight: 0,
  portfolioQuantity: '0',
  marketValue: '0',
  score: 88,
  marketScore: 88,
  confidence: 'MEDIUM',
  source: 'EXTERNAL',
  sector: 'Finance',
  subsector: 'Banks',
  coverageState: 'SUFFICIENT_FOR_RADAR',
  quoteDate: '2026-11-28',
};

const news = (overrides: Record<string, unknown>) => ({
  id: 'n',
  canonicalEventId: 'c',
  headline: 'ITSA4 sobe no pregão',
  summary: 'Itaúsa avança.',
  publishedAt: new Date().toISOString(),
  importance: 3,
  sentiment: 'POSITIVE',
  sentimentScore: 1,
  sentimentMethod: 'lexicon',
  eventType: 'NEWS',
  assets: ['ITSA4'],
  primaryTickers: ['ITSA4'],
  secondaryTickers: [],
  sources: [{ name: 'InfoMoney', url: 'https://example.com' }],
  provider: 'test',
  sourceType: 'NEWS',
  official: false,
  freshness: 'RECENT',
  decayWeight: 1,
  ...overrides,
});

describe('APP-24E — briefing priority', () => {
  const context = {
    ownedTickers: new Set(['ITSA4']),
    watchTickers: new Set(['BBDC4']),
    radarTickers: new Set(['ITSA4', 'BBDC4']),
    now: new Date(),
  };

  it('prioriza PRIMARY de ativo da carteira acima de menção genérica', () => {
    const ownedPrimary = news({
      canonicalEventId: 'a',
      primaryTickers: ['ITSA4'],
      assets: ['ITSA4'],
    });
    const mentioned = news({
      canonicalEventId: 'b',
      primaryTickers: ['XP'],
      assets: ['XP'],
      headline: 'Exportações sobem',
    });
    expect(newsPriority(ownedPrimary, context)).toBeGreaterThan(newsPriority(mentioned, context));
    expect(newsPriority(mentioned, context)).toBe(0);
  });

  it('watchlist aparece com prioridade alta', () => {
    const watch = news({
      canonicalEventId: 'w',
      headline: 'BBDC4 sobe 2%',
      primaryTickers: ['BBDC4'],
      assets: ['BBDC4'],
    });
    const radar = news({
      canonicalEventId: 'r',
      headline: 'ABEV3 recua 1%',
      primaryTickers: ['ABEV3'],
      assets: ['ABEV3'],
    });
    expect(newsPriority(watch, context)).toBeGreaterThan(newsPriority(radar, context));
  });

  it('seleciona destaques e externos por marketScore', () => {
    expect(selectHighlights([owned, external] as never)[0]!.assetId).toBe('asset-bbdc4');
    expect(selectExternalDiscoveries([owned, external] as never)).toHaveLength(1);
  });

  it('detecta mudanças reais e não inventa atividade', () => {
    const items = selectBriefingNews([news({})] as never, context);
    expect(
      buildDailyChanges({
        news: items,
        ownedTickers: context.ownedTickers,
        stalePositions: 0,
        externalLimited: false,
        now: context.now,
      }),
    ).toHaveLength(1);
    expect(
      buildDailyChanges({
        news: [],
        ownedTickers: context.ownedTickers,
        stalePositions: 0,
        externalLimited: false,
        now: context.now,
      }),
    ).toHaveLength(0);
  });
});

function mockAll(
  options: {
    radarError?: boolean;
    externalItems?: unknown[];
    newsError?: boolean;
    prefs?: Record<string, unknown>;
  } = {},
) {
  vi.spyOn(provider, 'usePortfolio').mockReturnValue({
    selectedPortfolioId: PORTFOLIO_ID,
  } as never);
  vi.spyOn(portfolioHooks, 'usePortfolioValuation').mockReturnValue({
    data: {
      data: {
        positions: [
          { assetId: 'asset-itsa4', ticker: 'ITSA4', quantity: '1000.54', currency: 'BRL' },
        ],
        totalsByCurrency: { BRL: { marketValue: { amount: '13057.05', currency: 'BRL' } } },
        summary: { stalePositions: 0 },
      },
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as never);
  vi.spyOn(radarHook, 'useOpportunityRadar').mockReturnValue({
    radar: options.radarError
      ? null
      : {
          portfolioId: PORTFOLIO_ID,
          analysisDate: '2026-11-28',
          updatedAt: '2026-11-28T12:00:00.000Z',
          modelVersion: '1',
          totalEligible: 1,
          totalRanked: 2,
          items: [owned],
          stockItems: [owned],
          fiiItems: [],
          externalItems: options.externalItems ?? [external],
          externalCoverage: { eligible: 1, analyzed: 1, limited: true },
          overallCoveragePercent: 80,
          disclaimer: 'x',
        },
    isLoading: false,
    isError: Boolean(options.radarError),
    error: null,
    refetch: vi.fn(),
    refresh: vi.fn(),
    isRefreshing: false,
  } as never);
  vi.spyOn(newsHook, 'usePortfolioNews').mockReturnValue({
    data: options.newsError
      ? undefined
      : { data: { events: [news({})], totalEvents: 1, byAssetCount: {}, asOf: null } },
    isLoading: false,
    isError: Boolean(options.newsError),
    refetch: vi.fn(),
    isFetching: false,
  } as never);
  vi.spyOn(assetHooks, 'useWatchlist').mockReturnValue({
    data: { data: [] },
    refetch: vi.fn(),
  } as never);
  vi.spyOn(attentionApi, 'useAttentionSignals').mockReturnValue({ data: { data: [] } } as never);
  vi.spyOn(briefingHooks, 'useBriefingPreferences').mockReturnValue({
    data: { data: { ...DEFAULT_BRIEFING_PREFERENCES, ...(options.prefs ?? {}) } },
  } as never);
  vi.spyOn(assetHooks, 'useToggleWatchlist').mockReturnValue({ mutate: vi.fn() } as never);
  vi.spyOn(assetHooks, 'useMarketCatalogSummary').mockReturnValue({
    data: {
      data: {
        cataloged: 11,
        withQuote: 5,
        eligibleForRadar: 5,
        byAssetType: { STOCK: 11 },
        sectorCoveragePercent: 100,
        pending: 6,
        retryable: 0,
        lastRun: null,
      },
    },
    refetch: vi.fn(),
  } as never);
}

const render = () =>
  renderToString(
    <MemoryRouter>
      <DailyBriefing />
    </MemoryRouter>,
  );

describe('APP-24E — briefing UI', () => {
  afterEach(() => vi.restoreAllMocks());

  it('renderiza resumo, destaques, externos e notícias', () => {
    mockAll();
    const html = render();
    expect(html).toContain('Resumo do dia');
    expect(html).toContain('O que mudou nas últimas 24 horas');
    expect(html).toContain('Radar — destaques');
    expect(html).toContain('BBDC4');
    expect(html).toContain('Fora da carteira');
    expect(html).toContain('Notícias importantes');
    expect(html).toContain('Cobertura externa ainda limitada');
  });

  it('mantém notícias quando o Radar falha', () => {
    mockAll({ radarError: true });
    const html = render();
    expect(html).toContain('Análise do Radar indisponível.');
    expect(html).toContain('Notícias importantes');
  });

  it('mantém o restante quando notícias falham', () => {
    mockAll({ newsError: true });
    const html = render();
    expect(html).toContain('Não foi possível carregar notícias.');
    expect(html).toContain('Radar — destaques');
  });

  it('estado honesto com zero externos', () => {
    mockAll({ externalItems: [] });
    const html = render();
    expect(html).toContain('Nenhum ativo externo elegível no momento.');
  });

  it('omite bloco opcional descobertas quando desativado', () => {
    mockAll({ prefs: { showExternalDiscoveries: false } });
    const html = render();
    expect(html).not.toContain('Descobertas fora da sua carteira');
    expect(html).toContain('Radar — destaques');
  });

  it('omite notícias quando desativado e mantém o restante', () => {
    mockAll({ prefs: { showImportantNews: false } });
    const html = render();
    expect(html).not.toContain('Notícias importantes');
    expect(html).toContain('Radar — destaques');
  });
});
