import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { calculateMarketScore } from '../../packages/market-data/src/opportunity-radar/market-score';
import { sortRadarItems } from '../../apps/atlas-app/src/features/assets/view-model';
import { RadarRoute } from '../../apps/atlas-app/src/routes/RadarRoute';
import { AssetHubRoute } from '../../apps/atlas-app/src/routes/AssetHubRoute';
import * as radarHook from '../../apps/atlas-app/src/features/portfolio/useOpportunityRadar';
import * as newsHook from '../../apps/atlas-app/src/features/portfolio/usePortfolioNews';
import * as portfolioHooks from '../../apps/atlas-app/src/features/portfolio/hooks';
import * as portfolioProvider from '../../apps/atlas-app/src/providers/PortfolioProvider';
import * as assetHooks from '../../apps/atlas-app/src/features/assets/hooks';

/**
 * APP-24B-R1 — external universe, marketScore separation and sector peers.
 */

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';

const components = {
  portfolioFit: 70,
  valuation: 80,
  momentum: 60,
  priceOpportunity: 75,
  news: null,
  outlook: null,
};

const ownedItem = {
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
  components,
  positives: ['Preço abaixo da faixa'],
  risks: ['Concentração'],
  news: [],
  dataFreshness: 'FRESH',
  dataProvenance: { sources: ['brapi'], coveragePercent: 80, knownDimensionsCount: 4, totalDimensionsCount: 6 },
  updatedAt: '2026-11-28T12:00:00.000Z',
};

const externalItem = {
  ...ownedItem,
  ticker: 'EXT3',
  name: 'External Three',
  assetId: 'asset-ext3',
  portfolioWeight: 0,
  portfolioQuantity: '0',
  marketValue: '0',
  score: 71.4,
  marketScore: 71.4,
  confidence: 'MEDIUM',
  positives: [],
  risks: [],
  portfolioFit: null,
  source: 'EXTERNAL',
  sector: 'Finance',
  subsector: 'Banks',
  coverageState: 'SUFFICIENT_FOR_RADAR',
  quoteDate: '2026-11-28',
};

const radarResponse = (external = [externalItem]) => ({
  portfolioId: PORTFOLIO_ID,
  analysisDate: '2026-11-28',
  updatedAt: '2026-11-28T12:00:00.000Z',
  modelVersion: '1.0.0',
  totalEligible: 1,
  totalRanked: 1,
  items: [ownedItem],
  stockItems: [ownedItem],
  fiiItems: [],
  externalItems: external,
  externalCoverage: { eligible: external.length, analyzed: external.length, limited: true },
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

const catalogEntry = (overrides: Record<string, unknown> = {}) => ({
  assetId: 'asset-ext3',
  ticker: 'EXT3',
  name: 'External Three',
  exchange: 'BVMF',
  assetType: 'STOCK',
  currency: 'BRL',
  sector: 'Finance',
  subsector: 'Banks',
  status: 'ACTIVE',
  coverageState: 'SUFFICIENT_FOR_RADAR',
  historyDays: 62,
  lastQuoteDate: '2026-11-28',
  source: 'BRAPI',
  sourceVersion: 'quote-list-v1',
  latestQuote: { close: '10.5', date: '2026-11-28', provider: 'BRAPI' },
  ...overrides,
});

function mockAll(options: { external?: typeof externalItem[]; catalog?: ReturnType<typeof catalogEntry>[] } = {}) {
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
    radar: radarResponse(options.external ?? [externalItem]) as never,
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
  vi.spyOn(assetHooks, 'useWatchlist').mockReturnValue({ data: { data: [] }, isLoading: false } as never);
  vi.spyOn(assetHooks, 'useToggleWatchlist').mockReturnValue({ mutate: vi.fn() } as never);
  vi.spyOn(assetHooks, 'useRadarHistory').mockReturnValue({
    data: {
      data: {
        assetId: 'asset-ext3',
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
  vi.spyOn(assetHooks, 'useMarketCatalogSummary').mockReturnValue({
    data: {
      data: {
        cataloged: 1,
        withQuote: 1,
        eligibleForRadar: 1,
        byAssetType: { STOCK: 1 },
        sectorCoveragePercent: 100,
        lastRun: null,
      },
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as never);
  vi.spyOn(assetHooks, 'useRefreshMarketUniverse').mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.spyOn(assetHooks, 'useMarketInstrument').mockReturnValue({
    data: { data: catalogEntry() },
    isLoading: false,
  } as never);
  vi.spyOn(assetHooks, 'useMarketInstruments').mockReturnValue({
    data: {
      data:
        options.catalog ??
        [
          catalogEntry(),
          catalogEntry({ assetId: 'asset-ext4', ticker: 'EXT4', name: 'External Four', subsector: 'Insurance' }),
          catalogEntry({ assetId: 'asset-ext5', ticker: 'EXT5', name: 'External Five', subsector: 'Asset Management' }),
        ],
    },
    isLoading: false,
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

describe('APP-24B-R1 — marketScore', () => {
  it('normalizes only market factors (no portfolioFit)', () => {
    const score = calculateMarketScore(components as never);
    // (80*0.2 + 60*0.2 + 75*0.15) / 0.55 = 39.25 / 0.55 = 71.36...
    expect(score).toBe(71.4);
  });

  it('returns null when no market factor is known', () => {
    expect(
      calculateMarketScore({ portfolioFit: 90, valuation: null, momentum: null, priceOpportunity: null, news: null, outlook: null } as never),
    ).toBeNull();
  });
});

describe('APP-24B-R1 — comparability', () => {
  it('portfolioFit isolation: changing portfolioFit never changes marketScore', () => {
    const withLowFit = calculateMarketScore({ ...components, portfolioFit: 5 } as never);
    const withHighFit = calculateMarketScore({ ...components, portfolioFit: 95 } as never);
    expect(withLowFit).toBe(withHighFit);
  });

  it('cross-universe sort uses marketScore when present', () => {
    const owned = { ...ownedItem, marketScore: 40, score: 90 };
    const external = { ...externalItem, marketScore: 80, score: 80 };
    const sorted = sortRadarItems([owned, external] as never, 'SCORE');
    expect(sorted[0]!.assetId).toBe('asset-ext3');
  });
});

describe('APP-24B-R1 — external Radar UI', () => {
  afterEach(() => vi.restoreAllMocks());

  const renderRadar = () =>
    renderToString(
      <MemoryRouter initialEntries={['/radar?scope=UNOWNED']}>
        <Routes><Route path="/radar" element={<RadarRoute />} /></Routes>
      </MemoryRouter>,
    );

  it('shows external assets in the outside-portfolio filter with market score', () => {
    mockAll();
    const html = renderRadar();
    expect(html).toContain('radar-card-EXT3');
    expect(html).toContain('Score de mercado');
    expect(html).toContain('Fora da carteira');
    expect(html).toContain('Contexto de carteira indisponível');
    expect(html).toContain('href="/assets/asset-ext3');
    expect(html).toContain('Destaques fora da sua carteira');
  });

  it('keeps a functional empty state when no external asset is eligible', () => {
    mockAll({ external: [] });
    const html = renderRadar();
    expect(html).toContain('radar-page');
    expect(html).not.toContain('radar-card-EXT3');
  });
});

describe('APP-24B-R1 — sector peers', () => {
  afterEach(() => vi.restoreAllMocks());

  const renderHub = () =>
    renderToString(
      <MemoryRouter initialEntries={['/assets/asset-ext3']}>
        <Routes><Route path="/assets/:assetId" element={<AssetHubRoute />} /></Routes>
      </MemoryRouter>,
    );

  it('lists real same-sector peers from the catalog', () => {
    mockAll();
    const html = renderHub();
    expect(html).toContain('Pares do setor');
    expect(html).toContain('href="/assets/asset-ext4');
    expect(html).toContain('EXT4');
    expect(html).toContain('Você não possui este ativo na carteira atual.');
  });

  it('says there are no enough peers instead of inventing one', () => {
    mockAll({ catalog: [catalogEntry()] });
    const html = renderHub();
    expect(html).toContain('Sem pares suficientes neste setor');
  });
});
