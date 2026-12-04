import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RadarRoute } from '../../apps/atlas-app/src/routes/RadarRoute';
import * as radarHook from '../../apps/atlas-app/src/features/portfolio/useOpportunityRadar';
import * as portfolioHooks from '../../apps/atlas-app/src/features/portfolio/hooks';
import * as portfolioProvider from '../../apps/atlas-app/src/providers/PortfolioProvider';
import * as assetHooks from '../../apps/atlas-app/src/features/assets/hooks';
import {
  collapseNewsEvents,
  hasToken,
  normalizeNewsUrl,
  relationForEvent,
  relevantNewsForAsset,
} from '../../apps/atlas-app/src/features/assets/news-model';
import type { PortfolioNewsEventDto } from '../../apps/atlas-app/src/features/portfolio/types';

/**
 * APP-24A-R1 — Radar clarity + news dedup/relevance.
 */

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';

const news = (overrides: Record<string, unknown> = {}): PortfolioNewsEventDto =>
  ({
    id: 'evt-1',
    canonicalEventId: 'canon-1',
    headline: 'Banco do Brasil (BBAS3) dispara 11% e B3 (B3SA3) salta 11,7%',
    summary: 'Bancos e bolsa operam em alta.',
    publishedAt: '2026-11-27T10:00:00.000Z',
    importance: 3,
    sentiment: 'POSITIVE',
    sentimentScore: 0.5,
    sentimentMethod: 'lexicon',
    eventType: 'MARKET',
    assets: ['BBAS3', 'B3SA3'],
    primaryTickers: ['BBAS3', 'B3SA3'],
    secondaryTickers: [],
    sources: [{ name: 'InfoMoney', url: 'https://example.com/news/bbas3' }],
    provider: 'test',
    sourceType: 'NEWS',
    official: false,
    freshness: 'RECENT',
    decayWeight: 0.9,
    ...overrides,
  }) as PortfolioNewsEventDto;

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
  dataFreshness: 'STALE',
  dataProvenance: { sources: ['brapi'], coveragePercent: 80, knownDimensionsCount: 4, totalDimensionsCount: 6 },
  updatedAt: '2026-11-27T12:00:00.000Z',
  ...overrides,
});

const radarResponse = (items: ReturnType<typeof radarItem>[]) => ({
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

describe('APP-24A-R1 — news deduplication', () => {
  it('collapses the same URL with different tracking parameters', () => {
    const a = news({ id: 'a', canonicalEventId: 'a', sources: [{ name: 'A', url: 'https://x.com/a?utm_source=zap' }] });
    const b = news({ id: 'b', canonicalEventId: 'b', sources: [{ name: 'B', url: 'https://x.com/a?utm_medium=email&utm_source=zap' }] });
    expect(normalizeNewsUrl('https://www.X.com/a/?utm_source=zap')).toBe('https://x.com/a');
    expect(collapseNewsEvents([a, b])).toHaveLength(1);
  });

  it('collapses the same article fetched for two tickers and unions their assets', () => {
    const forBbas3 = news({
      id: 'a',
      canonicalEventId: 'a',
      primaryTickers: ['BBAS3'],
      secondaryTickers: [],
      assets: ['BBAS3'],
    });
    const forB3 = news({
      id: 'b',
      canonicalEventId: 'b',
      primaryTickers: ['B3SA3'],
      secondaryTickers: [],
      assets: ['B3SA3'],
    });
    const collapsed = collapseNewsEvents([forBbas3, forB3]);
    expect(collapsed).toHaveLength(1);
    expect(collapsed[0]!.primaryTickers).toEqual(expect.arrayContaining(['BBAS3', 'B3SA3']));
  });

  it('collapses identical titles from mirrored URLs inside the same time bucket', () => {
    const a = news({ id: 'a', canonicalEventId: 'a', sources: [{ name: 'A', url: 'https://a.com/x' }] });
    const b = news({
      id: 'b',
      canonicalEventId: 'b',
      sources: [{ name: 'B', url: 'https://b.com/copy' }],
      publishedAt: '2026-11-27T10:30:00.000Z',
    });
    expect(collapseNewsEvents([a, b])).toHaveLength(1);
  });

  it('never merges identical titles published more than 12h apart', () => {
    const a = news({ id: 'a', canonicalEventId: 'a', sources: [{ name: 'A', url: 'https://a.com/x' }] });
    const b = news({
      id: 'b',
      canonicalEventId: 'b',
      sources: [{ name: 'B', url: 'https://b.com/y' }],
      publishedAt: '2026-11-28T10:00:00.000Z',
    });
    expect(collapseNewsEvents([a, b])).toHaveLength(2);
  });

  it('does not lose sources when collapsing', () => {
    const a = news({ id: 'a', canonicalEventId: 'a', sources: [{ name: 'A', url: 'https://a.com/x' }] });
    const b = news({ id: 'b', canonicalEventId: 'b', sources: [{ name: 'B', url: 'https://a.com/x' }] });
    const collapsed = collapseNewsEvents([a, b]);
    expect(collapsed).toHaveLength(1);
    expect(collapsed[0]!.sources.map((source) => source.name)).toEqual(expect.arrayContaining(['A', 'B']));
  });
});

describe('APP-24A-R1 — asset relation', () => {
  it('classifies a single-asset headline as PRIMARY', () => {
    const event = news({
      headline: 'ITSA4 anuncia dividendos',
      primaryTickers: ['ITSA4'],
      secondaryTickers: [],
      assets: ['ITSA4'],
    });
    expect(relationForEvent(event, 'ITSA4')).toBe('PRIMARY');
  });

  it('classifies both assets of a multi-asset headline as PRIMARY', () => {
    const event = news();
    expect(relationForEvent(event, 'BBAS3')).toBe('PRIMARY');
    expect(relationForEvent(event, 'B3SA3')).toBe('PRIMARY');
  });

  it('classifies a summary-only association as RELATED', () => {
    const event = news({
      headline: 'Bancos fecham em alta',
      summary: 'BBAS3 liderou os ganhos do setor.',
      primaryTickers: ['BBAS3'],
      secondaryTickers: [],
      assets: ['BBAS3'],
    });
    expect(relationForEvent(event, 'BBAS3')).toBe('RELATED');
  });

  it('classifies a ticker that only appears in the metadata as MENTIONED', () => {
    const event = news({
      headline: 'Bancos fecham em alta',
      summary: 'O Ibovespa subiu 1%.',
      primaryTickers: ['BBAS3'],
      secondaryTickers: [],
      assets: ['BBAS3'],
    });
    expect(relationForEvent(event, 'BBAS3')).toBe('MENTIONED');
  });

  it('never matches a short ticker inside an unrelated word', () => {
    expect(hasToken('Exportações crescem 5% no mês', 'XP')).toBe(false);
    const event = news({
      headline: 'Exportações crescem 5% no mês',
      summary: 'Setor externo surpreende.',
      primaryTickers: ['XP'],
      secondaryTickers: [],
      assets: ['XP'],
    });
    expect(relationForEvent(event, 'XP')).toBe('MENTIONED');
  });

  it('recognises a controlled issuer alias', () => {
    const event = news({
      headline: 'Banco do Brasil supera expectativas',
      primaryTickers: ['BBAS3'],
      secondaryTickers: [],
      assets: ['BBAS3'],
    });
    expect(relationForEvent(event, 'BBAS3')).toBe('PRIMARY');
  });

  it('excludes MENTIONED events from the asset hub list', () => {
    const primary = news({ id: 'p', canonicalEventId: 'p', headline: 'ITSA4 sobe 2%', primaryTickers: ['ITSA4'], secondaryTickers: [], assets: ['ITSA4'] });
    const mentioned = news({ id: 'm', canonicalEventId: 'm', headline: 'Bancos em alta', primaryTickers: ['ITSA4'], secondaryTickers: [], assets: ['ITSA4'] });
    const result = relevantNewsForAsset([primary, mentioned], 'ITSA4');
    expect(result).toHaveLength(1);
    expect(result[0]!.event.canonicalEventId).toBe('p');
    expect(result[0]!.relation).toBe('PRIMARY');
  });
});

describe('APP-24A-R1 — Radar controls and discovery', () => {
  const ownership = new Set(['asset-itsa4']);
  beforeEach(() => {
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
    vi.spyOn(portfolioProvider, 'usePortfolio').mockReturnValue({
      selectedPortfolioId: PORTFOLIO_ID,
    } as never);
    vi.spyOn(portfolioHooks, 'usePortfolioValuation').mockReturnValue({
      data: {
        data: {
          positions: [
            {
              assetId: 'asset-itsa4',
              ticker: 'ITSA4',
              quantity: '1000.54',
              currency: 'BRL',
            },
          ],
        },
      },
      isLoading: false,
      isStale: false,
      refetch: vi.fn(),
    } as never);
    vi.spyOn(radarHook, 'useOpportunityRadar').mockReturnValue({
      radar: radarResponse([
        radarItem(),
        radarItem({
          ticker: 'PETR4',
          name: 'Petrobras',
          assetId: 'asset-petr4',
          score: 90,
          confidence: 'HIGH',
          dataFreshness: 'FRESH',
        }),
      ]),
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
      refresh: vi.fn(),
      isRefreshing: false,
    } as never);
  });
  afterEach(() => vi.restoreAllMocks());

  const renderRadar = (entry = '/radar') =>
    renderToString(
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/radar" element={<RadarRoute />} />
        </Routes>
      </MemoryRouter>,
    );

  it('renders dark-theme controls instead of native white selects', () => {
    const html = renderRadar();
    expect(html).toContain('color-scheme:dark');
    expect(html).toContain('aria-label="Filtrar Radar"');
    expect(html).toContain('Fora da carteira');
  });

  it('supports the outside-portfolio scope with URL persistence', () => {
    const html = renderRadar('/radar?scope=UNOWNED&sort=SCORE&q=petr');
    expect(html).toContain('radar-card-PETR4');
    expect(html).not.toContain('radar-card-ITSA4');
    expect(html).toContain('Destaques fora da sua carteira');
  });

  it('keeps the compact card hierarchy and canonical link', () => {
    const html = renderRadar();
    expect(html).toContain('Por que apareceu');
    expect(html).toContain('Valuation 80');
    expect(html).toContain('Ver ativo');
    expect(html).toContain('href="/assets/asset-itsa4?portfolioId=');
    expect(html).not.toContain('Fatores favoráveis');
  });

  it('labels stale quotes without implying the analysis is stale', () => {
    const html = renderRadar();
    expect(html).toContain('Cotação defasada');
    expect(html).not.toContain('Dados desatualizados');
  });
});
