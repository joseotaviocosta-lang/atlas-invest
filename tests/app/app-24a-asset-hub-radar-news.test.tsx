import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RadarRoute } from '../../apps/atlas-app/src/routes/RadarRoute';
import { NewsRoute } from '../../apps/atlas-app/src/routes/NewsRoute';
import { AssetHubRoute } from '../../apps/atlas-app/src/routes/AssetHubRoute';
import * as radarHook from '../../apps/atlas-app/src/features/portfolio/useOpportunityRadar';
import * as newsHook from '../../apps/atlas-app/src/features/portfolio/usePortfolioNews';
import * as portfolioHooks from '../../apps/atlas-app/src/features/portfolio/hooks';
import * as portfolioProvider from '../../apps/atlas-app/src/providers/PortfolioProvider';
import * as assetHooks from '../../apps/atlas-app/src/features/assets/hooks';
import {
  allRankedRadarItems,
  assetHubHref,
  filterRadarItems,
  newsForAsset,
  newsForTickers,
  radarItemForAsset,
  sortRadarItems,
} from '../../apps/atlas-app/src/features/assets/view-model';

/**
 * APP-24A — Asset Hub, Radar discoverability and asset news.
 *
 * Rendering is SSR-only; hooks are spied, so no network or Tauri is touched.
 */

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';

const radarItem = (overrides: Record<string, unknown> = {}) => ({
  ticker: 'ITSA4',
  name: 'Itaúsa',
  assetId: 'asset-itsa4',
  assetType: 'STOCK',
  currentPrice: '13.05',
  dailyChangePercent: 1.2,
  portfolioWeight: 5,
  portfolioQuantity: '1000.54',
  marketValue: '13057.047',
  score: 82.4,
  confidence: 'HIGH',
  components: {
    portfolioFit: 70,
    valuation: 80,
    momentum: 60,
    priceOpportunity: 75,
    news: null,
    outlook: null,
  },
  positives: ['Preço abaixo da faixa histórica usada pelo modelo'],
  risks: ['Concentração setorial'],
  news: [],
  dataFreshness: 'FRESH',
  dataProvenance: {
    sources: ['brapi'],
    coveragePercent: 80,
    knownDimensionsCount: 4,
    totalDimensionsCount: 6,
  },
  updatedAt: '2026-11-27T12:00:00.000Z',
  ...overrides,
});

const radarResponse = (items = [radarItem()]) => ({
  portfolioId: PORTFOLIO_ID,
  analysisDate: '2026-11-27',
  updatedAt: '2026-11-27T12:00:00.000Z',
  modelVersion: '1',
  totalEligible: 10,
  totalRanked: items.length,
  items,
  stockItems: items,
  fiiItems: [],
  overallCoveragePercent: 80,
  disclaimer: 'Análise informativa, não é recomendação.',
});

const position = (overrides: Record<string, unknown> = {}) => ({
  assetId: 'asset-itsa4',
  accountId: null,
  ticker: 'ITSA4',
  assetType: 'STOCK',
  quantity: '1000.54',
  currency: 'BRL',
  totalCost: { amount: '8084.3632', currency: 'BRL' },
  averageCost: { amount: '8.08', currency: 'BRL' },
  costBasisStatus: 'KNOWN',
  quote: {
    assetId: 'asset-itsa4',
    price: '13.05',
    currency: 'BRL',
    asOf: '2026-11-27T12:00:00.000Z',
    receivedAt: '2026-11-27T12:00:01.000Z',
    source: 'brapi',
    status: 'OK',
    freshness: 'FRESH',
    providerSymbol: 'ITSA4',
  },
  marketValue: { amount: '13057.047', currency: 'BRL' },
  unrealizedGainLoss: { amount: '4972.6838', currency: 'BRL' },
  unrealizedGainLossPercent: '61.51',
  status: 'VALUED',
  quoteFreshness: 'FRESH',
  quoteStatus: 'OK',
  ...overrides,
});

const valuation = (positions = [position()]) => ({
  data: {
    portfolioId: PORTFOLIO_ID,
    asOf: null,
    engineVersion: '1.0.0-rc.1',
    valuationVersion: '0.1.0',
    positions,
    totalsByCurrency: {},
    completeness: 'COMPLETE',
    summary: {
      totalPositions: positions.length,
      valuedPositions: positions.length,
      unvaluedPositions: 0,
      unavailablePositions: 0,
      incompleteCostPositions: 0,
      stalePositions: 0,
      mismatchPositions: 0,
      valuationCoveragePercent: '100',
    },
  },
});

const newsEvent = (overrides: Record<string, unknown> = {}) => ({
  id: 'evt-1',
  canonicalEventId: 'canon-1',
  headline: 'Itaúsa reporta resultado trimestral',
  summary: 'Companhia divulgou o resultado do período.',
  publishedAt: '2026-11-27T10:00:00.000Z',
  importance: 3,
  sentiment: 'POSITIVE',
  sentimentScore: 0.5,
  sentimentMethod: 'lexicon',
  eventType: 'EARNINGS',
  assets: ['ITSA4'],
  primaryTickers: ['ITSA4'],
  secondaryTickers: [],
  sources: [{ name: 'InfoMoney', url: 'https://example.com/news' }],
  provider: 'test',
  sourceType: 'NEWS',
  official: false,
  freshness: 'RECENT',
  decayWeight: 0.9,
  ...overrides,
});

const newsResponse = (events = [newsEvent()]) => ({
  data: {
    events,
    totalEvents: events.length,
    byAssetCount: { ITSA4: events.length },
    metrics: { totalEvents: events.length, newEventsCount: 1, updatedEventsCount: 0 },
    asOf: '2026-11-27T12:00:00.000Z',
  },
});

function mockRadar(overrides: Partial<ReturnType<typeof radarHook.useOpportunityRadar>> = {}) {
  return vi.spyOn(radarHook, 'useOpportunityRadar').mockReturnValue({
    radar: radarResponse() as never,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    refresh: vi.fn(),
    isRefreshing: false,
    ...overrides,
  } as never);
}

function mockNews(overrides: Record<string, unknown> = {}) {
  return vi.spyOn(newsHook, 'usePortfolioNews').mockReturnValue({
    data: newsResponse() as never,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    isFetching: false,
    ...overrides,
  } as never);
}

function mockValuation(data: unknown = valuation()) {
  return vi.spyOn(portfolioHooks, 'usePortfolioValuation').mockReturnValue({
    data,
    isLoading: false,
    isStale: false,
    refetch: vi.fn(),
  } as never);
}

const render = (ui: React.ReactElement, path = '/radar') =>
  renderToString(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/radar" element={ui} />
        <Route path="/news" element={ui} />
        <Route path="/assets/:assetId" element={ui} />
      </Routes>
    </MemoryRouter>,
  );


function mockAssetHooksOnce(): void {
  vi.spyOn(assetHooks, 'useWatchlist').mockReturnValue({ data: { data: [] }, isLoading: false } as never);
  vi.spyOn(assetHooks, 'useToggleWatchlist').mockReturnValue({ mutate: vi.fn() } as never);
    vi.spyOn(assetHooks, 'useMarketCatalogSummary').mockReturnValue({
      data: {
        data: {
          cataloged: 12,
          withQuote: 12,
          eligibleForRadar: 9,
          byAssetType: { STOCK: 12 },
          sectorCoveragePercent: 100,
          lastRun: null,
        },
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    vi.spyOn(assetHooks, 'useRefreshMarketUniverse').mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
    vi.spyOn(assetHooks, 'useMarketInstrument').mockReturnValue({ data: { data: null }, isLoading: false } as never);
    vi.spyOn(assetHooks, 'useMarketInstruments').mockReturnValue({ data: { data: [] }, isLoading: false } as never);
  vi.spyOn(assetHooks, 'useRadarHistory').mockReturnValue({
    data: {
      data: {
        assetId: 'asset-itsa4',
        points: [],
        current: null,
        previous: null,
        deltaPoints: null,
        direction: null,
        sufficientHistory: false,
        modelVersion: null,
      },
    },
    isLoading: false,
    isError: false,
  } as never);
  vi.spyOn(assetHooks, 'useSavedRadarViews').mockReturnValue({
    data: { data: [] },
    isLoading: false,
  } as never);
  vi.spyOn(assetHooks, 'useCreateSavedRadarView').mockReturnValue({
    mutateAsync: vi.fn(),
    isPending: false,
  } as never);
  vi.spyOn(assetHooks, 'useUpdateSavedRadarView').mockReturnValue({
    mutateAsync: vi.fn(),
    isPending: false,
  } as never);
  vi.spyOn(assetHooks, 'useDeleteSavedRadarView').mockReturnValue({
    mutateAsync: vi.fn(),
    isPending: false,
  } as never);
}

describe('APP-24A — Asset Hub view model', () => {
  it('links by assetId and never by guesswork', () => {
    expect(assetHubHref('asset-1', 'p1')).toBe('/assets/asset-1?portfolioId=p1');
    expect(assetHubHref('asset-1')).toBe('/assets/asset-1');
  });

  it('de-duplicates radar buckets by assetId', () => {
    const item = radarItem();
    expect(allRankedRadarItems(radarResponse([item]) as never)).toHaveLength(1);
  });

  it('filters by scope, query and highlights', () => {
    const owned = new Set(['asset-itsa4']);
    const items = [radarItem(), radarItem({ assetId: 'asset-petr4', ticker: 'PETR4', name: 'Petrobras', confidence: 'LOW' })];
    expect(filterRadarItems(items as never, { query: '', scope: 'OWNED', sort: 'SCORE' }, owned)).toHaveLength(1);
    expect(filterRadarItems(items as never, { query: '', scope: 'UNOWNED', sort: 'SCORE' }, owned)).toHaveLength(1);
    expect(filterRadarItems(items as never, { query: 'petr', scope: 'ALL', sort: 'SCORE' }, owned)).toHaveLength(1);
    expect(filterRadarItems(items as never, { query: '', scope: 'HIGHLIGHTS', sort: 'SCORE' }, owned)).toHaveLength(1);
  });

  it('sorts by score, ticker and change', () => {
    const a = radarItem({ score: 60, ticker: 'A' });
    const b = radarItem({ score: 90, ticker: 'B', dailyChangePercent: -2 });
    expect(sortRadarItems([a, b] as never, 'SCORE')[0]!.ticker).toBe('B');
    expect(sortRadarItems([b, a] as never, 'TICKER')[0]!.ticker).toBe('A');
    expect(sortRadarItems([a, b] as never, 'CHANGE')[0]!.ticker).toBe('A');
  });

  it('finds radar items by assetId first, then exact ticker', () => {
    const radar = radarResponse() as never;
    expect(radarItemForAsset(radar, 'asset-itsa4')?.ticker).toBe('ITSA4');
    expect(radarItemForAsset(radar, 'unknown', 'itsa4')?.ticker).toBe('ITSA4');
  });

  it('matches news by exact ticker token only', () => {
    expect(newsForAsset([newsEvent()] as never, 'ITSA4')).toHaveLength(1);
    expect(
      newsForAsset([newsEvent({ primaryTickers: ['ITSA4X'], assets: ['ITSA4X'] })] as never, 'ITSA4'),
    ).toHaveLength(0);
    expect(newsForTickers([newsEvent()] as never, new Set(['ITSA4']))).toHaveLength(1);
  });
});

describe('APP-24A — Radar page', () => {
  beforeEach(() => {
    mockAssetHooksOnce();
    vi.spyOn(assetHooks, 'useWatchlist').mockReturnValue({ data: { data: [] }, isLoading: false } as never);
    vi.spyOn(assetHooks, 'useToggleWatchlist').mockReturnValue({ mutate: vi.fn() } as never);
    vi.spyOn(assetHooks, 'useRadarHistory').mockReturnValue({
      data: {
        data: {
          assetId: 'asset-itsa4',
          points: [],
          current: null,
          previous: null,
          deltaPoints: null,
          direction: null,
          sufficientHistory: false,
          modelVersion: null,
        },
      },
      isLoading: false,
      isError: false,
    } as never);
    vi.spyOn(portfolioProvider, 'usePortfolio').mockReturnValue({
      selectedPortfolioId: PORTFOLIO_ID,
    } as never);
    mockValuation();
  });
  afterEach(() => vi.restoreAllMocks());

  it('renders opportunities with explainability and a canonical asset link', () => {
    mockRadar();
    const html = render(<RadarRoute />);
    expect(html).toContain('Radar de oportunidades');
    expect(html).toContain('ITSA4');
    expect(html).toContain('Score');
    expect(html).toContain('82.4');
    expect(html).toContain('Por que apareceu');
    expect(html).toContain('Preço abaixo da faixa histórica');
    expect(html).toContain('href="/assets/asset-itsa4?portfolioId=');
    expect(html).toContain('Ver ativo');
  });

  it('separates empty and error states', () => {
    mockRadar({ radar: null, isError: true });
    const errorHtml = render(<RadarRoute />);
    expect(errorHtml).toContain('Radar de oportunidades');
    expect(errorHtml).toContain('Não foi possível carregar a análise do Radar.');
  });
});

describe('APP-24A — Asset Hub', () => {
  beforeEach(() => {
    mockAssetHooksOnce();
    vi.spyOn(portfolioProvider, 'usePortfolio').mockReturnValue({
      selectedPortfolioId: PORTFOLIO_ID,
    } as never);
    vi.spyOn(portfolioHooks, 'usePortfolioValuation').mockReturnValue({
      data: valuation() as never,
      isLoading: false,
      isStale: false,
      refetch: vi.fn(),
    } as never);
    mockRadar();
    mockNews();
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows identity, position, radar reasons and asset news', () => {
    const html = render(<AssetHubRoute />, '/assets/asset-itsa4');
    expect(html).toContain('data-testid="asset-hub"');
    expect(html).toContain('ITSA4');
    expect(html).toContain('Itaúsa');
    expect(html).toContain('Na carteira');
    expect(html).toContain('1.000,54');
    expect(html).toContain('Radar — por que este ativo aparece?');
    expect(html).toContain('Preço abaixo da faixa histórica');
    expect(html).toContain('Itaúsa reporta resultado trimestral');
  });

  it('keeps the page usable when news fails but radar works', () => {
    mockNews({ data: undefined, isError: true });
    const html = render(<AssetHubRoute />, '/assets/asset-itsa4');
    expect(html).toContain('Não foi possível carregar as notícias.');
    expect(html).toContain('Radar — por que este ativo aparece?');
    expect(html).toContain('Minha posição');
  });

  it('keeps the page usable when radar fails but news works', () => {
    mockRadar({ radar: null, isError: true });
    const html = render(<AssetHubRoute />, '/assets/asset-itsa4');
    expect(html).toContain('Não foi possível carregar a análise do Radar.');
    expect(html).toContain('Itaúsa reporta resultado trimestral');
  });

  it('shows the unowned message and the empty-news state', () => {
    vi.spyOn(portfolioHooks, 'usePortfolioValuation').mockReturnValue({
      data: valuation([]) as never,
      isLoading: false,
      isStale: false,
      refetch: vi.fn(),
    } as never);
    mockRadar({ radar: null });
    mockNews({ data: newsResponse([]) as never });
    const html = render(<AssetHubRoute />, '/assets/asset-itsa4');
    expect(html).toContain('Você não possui este ativo na carteira atual.');
    expect(html).toContain('Nenhuma notícia recente encontrada para este ativo.');
  });
});

describe('APP-24A — News page', () => {
  beforeEach(() => {
    mockAssetHooksOnce();
    vi.spyOn(portfolioProvider, 'usePortfolio').mockReturnValue({
      selectedPortfolioId: PORTFOLIO_ID,
    } as never);
    mockValuation();
    mockRadar();
  });
  afterEach(() => vi.restoreAllMocks());

  it('renders tabs, news and clickable asset chips to the Asset Hub', () => {
    mockNews();
    const html = render(<NewsRoute />, '/news');
    expect(html).toContain('Notícias');
    expect(html).toContain('Mercado');
    expect(html).toContain('Minha carteira');
    expect(html).toContain('Radar');
    expect(html).toContain('Itaúsa reporta resultado trimestral');
    expect(html).toContain('href="/assets/asset-itsa4?portfolioId=');
  });
});
