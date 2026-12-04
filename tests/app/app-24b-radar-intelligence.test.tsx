import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RadarRoute } from '../../apps/atlas-app/src/routes/RadarRoute';
import { AssetHubRoute } from '../../apps/atlas-app/src/routes/AssetHubRoute';
import * as radarHook from '../../apps/atlas-app/src/features/portfolio/useOpportunityRadar';
import * as newsHook from '../../apps/atlas-app/src/features/portfolio/usePortfolioNews';
import * as portfolioHooks from '../../apps/atlas-app/src/features/portfolio/hooks';
import * as portfolioProvider from '../../apps/atlas-app/src/providers/PortfolioProvider';
import * as assetHooks from '../../apps/atlas-app/src/features/assets/hooks';

/**
 * APP-24B — watchlist, signal history and class comparison.
 * Read-only: no financial write endpoint is reachable from these screens.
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
  components: { portfolioFit: 70, valuation: 80, momentum: 60, priceOpportunity: 75, news: null, outlook: null },
  positives: ['Preço abaixo da faixa histórica usada pelo modelo'],
  risks: ['Concentração setorial'],
  news: [],
  dataFreshness: 'FRESH',
  dataProvenance: { sources: ['brapi'], coveragePercent: 80, knownDimensionsCount: 4, totalDimensionsCount: 6 },
  updatedAt: '2026-11-27T12:00:00.000Z',
  ...overrides,
});

const radar = (items: ReturnType<typeof radarItem>[] = [radarItem(), radarItem({ ticker: 'PETR4', name: 'Petrobras', assetId: 'asset-petr4', score: 74.5 })]) => ({
  portfolioId: PORTFOLIO_ID,
  analysisDate: '2026-11-27',
  updatedAt: '2026-11-27T12:00:00.000Z',
  modelVersion: '1.0.0',
  totalEligible: items.length,
  totalRanked: items.length,
  items,
  stockItems: items,
  fiiItems: [],
  overallCoveragePercent: 80,
  disclaimer: 'Análise informativa.',
});

const valuation = () => ({
  data: {
    portfolioId: PORTFOLIO_ID,
    positions: [
      { assetId: 'asset-itsa4', ticker: 'ITSA4', assetType: 'STOCK', quantity: '1000.54', currency: 'BRL', costBasisStatus: 'KNOWN' },
    ],
  },
});

const history = (sufficient: boolean) => ({
  data: sufficient
    ? {
        assetId: 'asset-itsa4',
        points: [
          { analyzedAt: '2026-11-25T12:00:00.000Z', score: 74, confidence: 'HIGH', rankPosition: 2, modelVersion: '1.0.0' },
          { analyzedAt: '2026-11-27T12:00:00.000Z', score: 82.4, confidence: 'HIGH', rankPosition: 1, modelVersion: '1.0.0' },
        ],
        current: { analyzedAt: '2026-11-27T12:00:00.000Z', score: 82.4, confidence: 'HIGH', rankPosition: 1 },
        previous: { analyzedAt: '2026-11-25T12:00:00.000Z', score: 74, confidence: 'HIGH', rankPosition: 2 },
        deltaPoints: 8.4,
        direction: 'UP',
        sufficientHistory: true,
        modelVersion: '1.0.0',
      }
    : {
        assetId: 'asset-itsa4',
        points: [],
        current: null,
        previous: null,
        deltaPoints: null,
        direction: null,
        sufficientHistory: false,
        modelVersion: null,
      },
});

function mockAll(options: { watched?: boolean; sufficientHistory?: boolean } = {}) {
  vi.spyOn(portfolioProvider, 'usePortfolio').mockReturnValue({
    selectedPortfolioId: PORTFOLIO_ID,
  } as never);
  vi.spyOn(portfolioHooks, 'usePortfolioValuation').mockReturnValue({
    data: valuation() as never,
    isLoading: false,
    isStale: false,
    refetch: vi.fn(),
  } as never);
  vi.spyOn(radarHook, 'useOpportunityRadar').mockReturnValue({
    radar: radar() as never,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    refresh: vi.fn(),
    isRefreshing: false,
  } as never);
  vi.spyOn(newsHook, 'usePortfolioNews').mockReturnValue({
    data: { data: { events: [], totalEvents: 0, byAssetCount: {}, asOf: null } } as never,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    isFetching: false,
  } as never);
  vi.spyOn(assetHooks, 'useWatchlist').mockReturnValue({
    data: {
      data: options.watched
        ? [{ id: 'w1', assetId: 'asset-itsa4', ticker: 'ITSA4', name: 'Itaúsa', type: 'STOCK', currency: 'BRL', exchange: 'BVMF', addedAt: '2026-11-27T12:00:00.000Z', quote: null, quoteFreshness: 'UNVALUED' }]
        : [],
    },
    isLoading: false,
  } as never);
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
    data: history(Boolean(options.sufficientHistory)) as never,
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

describe('APP-24B — watchlist and signal history', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows the watched badge and toggles without touching positions', () => {
    mockAll({ watched: true });
    const html = renderToString(
      <MemoryRouter initialEntries={['/radar']}>
        <Routes><Route path="/radar" element={<RadarRoute />} /></Routes>
      </MemoryRouter>,
    );
    expect(html).toContain('Acompanhando');
    expect(html).toContain('data-testid="watch-toggle-ITSA4"');
    expect(html).toContain('★');
  });

  it('filters the radar to watched assets only', () => {
    mockAll({ watched: true });
    const html = renderToString(
      <MemoryRouter initialEntries={['/radar?scope=WATCHING']}>
        <Routes><Route path="/radar" element={<RadarRoute />} /></Routes>
      </MemoryRouter>,
    );
    expect(html).toContain('radar-card-ITSA4');
    expect(html).not.toContain('radar-card-PETR4');
    expect(html).toContain('Acompanhando</option>');
  });

  it('renders the insufficient-history state', () => {
    mockAll({ sufficientHistory: false });
    const html = renderToString(
      <MemoryRouter initialEntries={['/assets/asset-itsa4']}>
        <Routes><Route path="/assets/:assetId" element={<AssetHubRoute />} /></Routes>
      </MemoryRouter>,
    );
    expect(html).toContain('Evolução do Radar');
    expect(html).toContain('Histórico insuficiente');
  });

  it('renders the score delta only when real history exists', () => {
    mockAll({ sufficientHistory: true });
    const html = renderToString(
      <MemoryRouter initialEntries={['/assets/asset-itsa4']}>
        <Routes><Route path="/assets/:assetId" element={<AssetHubRoute />} /></Routes>
      </MemoryRouter>,
    );
    expect(html).toContain('desde a análise anterior');
    expect(html).toContain('polyline');
    expect(html).toContain('8.4');
    expect(html).not.toContain('Histórico insuficiente');
  });

  it('shows class comparison with navigable peers (not a sector claim)', () => {
    mockAll();
    const html = renderToString(
      <MemoryRouter initialEntries={['/assets/asset-itsa4']}>
        <Routes><Route path="/assets/:assetId" element={<AssetHubRoute />} /></Routes>
      </MemoryRouter>,
    );
    expect(html).toContain('Comparação por classe');
    expect(html).toContain('Não é um par setorial');
    expect(html).toContain('href="/assets/asset-petr4?portfolioId=');
  });

  it('reflects the watchlist state on the asset hub', () => {
    mockAll({ watched: true });
    const html = renderToString(
      <MemoryRouter initialEntries={['/assets/asset-itsa4']}>
        <Routes><Route path="/assets/:assetId" element={<AssetHubRoute />} /></Routes>
      </MemoryRouter>,
    );
    expect(html).toContain('★ Acompanhando');
    expect(html).toContain('data-testid="asset-watch-toggle"');
  });
});
