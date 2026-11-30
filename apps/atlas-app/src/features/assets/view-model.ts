import type {
  OpportunityRadarItemDto,
  OpportunityRadarResponseDto,
  PortfolioNewsEventDto,
  PortfolioValuationData,
  PositionValuationDto,
} from '../portfolio/types';

/**
 * APP-24A — Asset Hub / Radar / News pure projection helpers.
 *
 * No financial math: this module only selects, filters and labels data that
 * the canonical engines already produced.
 */

export type RadarScope = 'ALL' | 'OWNED' | 'UNOWNED' | 'HIGHLIGHTS' | 'WATCHING';
export type RadarSort = 'SCORE' | 'TICKER' | 'CHANGE';

export interface RadarFilterState {
  query: string;
  scope: RadarScope;
  sort: RadarSort;
}

/** Union of every ranked bucket, de-duplicated by assetId (never by ticker). */
export function allRankedRadarItems(
  radar: OpportunityRadarResponseDto | null | undefined,
): OpportunityRadarItemDto[] {
  if (!radar) return [];
  const seen = new Set<string>();
  const result: OpportunityRadarItemDto[] = [];
  for (const item of [
    ...(radar.items ?? []),
    ...(radar.stockItems ?? []),
    ...(radar.fiiItems ?? []),
    ...(radar.externalItems ?? []),
  ]) {
    const key = item.assetId || item.ticker;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

/**
 * "Destaque" reuses the engine's own confidence signal (HIGH). It is not a new
 * score threshold invented by the UI.
 */
export function isRadarHighlight(item: OpportunityRadarItemDto): boolean {
  return item.confidence === 'HIGH';
}

export function filterRadarItems(
  items: readonly OpportunityRadarItemDto[],
  filters: RadarFilterState,
  ownedAssetIds: ReadonlySet<string>,
  watchedAssetIds?: ReadonlySet<string>,
): OpportunityRadarItemDto[] {
  const query = filters.query.trim().toLowerCase();
  return items.filter((item) => {
    if (filters.scope === 'OWNED' && !ownedAssetIds.has(item.assetId)) return false;
    if (filters.scope === 'UNOWNED' && ownedAssetIds.has(item.assetId)) return false;
    if (filters.scope === 'HIGHLIGHTS' && !isRadarHighlight(item)) return false;
    if (filters.scope === 'WATCHING' && !(watchedAssetIds ?? new Set<string>()).has(item.assetId)) {
      return false;
    }
    if (query.length === 0) return true;
    return (
      item.ticker.toLowerCase().includes(query) || item.name.toLowerCase().includes(query)
    );
  });
}

export function sortRadarItems(
  items: readonly OpportunityRadarItemDto[],
  sort: RadarSort,
): OpportunityRadarItemDto[] {
  const copy = [...items];
  if (sort === 'TICKER') return copy.sort((a, b) => a.ticker.localeCompare(b.ticker));
  if (sort === 'CHANGE') {
    return copy.sort((a, b) => (b.dailyChangePercent ?? -Infinity) - (a.dailyChangePercent ?? -Infinity));
  }
  const comparable = (item: OpportunityRadarItemDto): number =>
    typeof item.marketScore === 'number' ? item.marketScore : item.score;
  return copy.sort((a, b) => comparable(b) - comparable(a) || a.ticker.localeCompare(b.ticker));
}

export function radarItemForAsset(
  radar: OpportunityRadarResponseDto | null | undefined,
  assetId: string | null | undefined,
  ticker: string | null | undefined,
): OpportunityRadarItemDto | null {
  if (!radar) return null;
  const candidates = [
    ...(radar.items ?? []),
    ...(radar.stockItems ?? []),
    ...(radar.fiiItems ?? []),
    ...(radar.allEvaluatedItems ?? []),
    ...(radar.externalItems ?? []),
  ];
  if (assetId) {
    const byId = candidates.find((item) => item.assetId === assetId);
    if (byId) return byId;
  }
  if (ticker) {
    const upper = ticker.toUpperCase();
    return candidates.find((item) => item.ticker.toUpperCase() === upper) ?? null;
  }
  return null;
}

export function positionForAsset(
  valuation: PortfolioValuationData | null | undefined,
  assetId: string | null | undefined,
): PositionValuationDto | null {
  if (!valuation || !assetId) return null;
  return valuation.positions.find((position) => position.assetId === assetId) ?? null;
}

export function ownedAssetIds(valuation: PortfolioValuationData | null | undefined): Set<string> {
  return new Set((valuation?.positions ?? []).map((position) => position.assetId));
}

/**
 * Exact-token matching only (no substring regex): a short ticker inside an
 * unrelated word must never link a document to an asset.
 */
export function newsMatchesTicker(event: PortfolioNewsEventDto, ticker: string): boolean {
  const upper = ticker.trim().toUpperCase();
  if (upper.length === 0) return false;
  const exact = (values: readonly string[] | undefined): boolean =>
    (values ?? []).some((value) => value.trim().toUpperCase() === upper);
  return exact(event.primaryTickers) || exact(event.secondaryTickers) || exact(event.assets);
}

export function newsForAsset(
  events: readonly PortfolioNewsEventDto[] | undefined,
  ticker: string | null | undefined,
): PortfolioNewsEventDto[] {
  if (!ticker) return [];
  return (events ?? [])
    .filter((event) => newsMatchesTicker(event, ticker))
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

export function newsForTickers(
  events: readonly PortfolioNewsEventDto[] | undefined,
  tickers: ReadonlySet<string>,
): PortfolioNewsEventDto[] {
  if (tickers.size === 0) return [];
  return (events ?? [])
    .filter((event) =>
      [...tickers].some((ticker) => newsMatchesTicker(event, ticker)),
    )
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

export interface RadarSummary {
  analyzed: number;
  ranked: number;
  highlights: number;
  coveragePercent: number | null;
  updatedAt: string | null;
  hasData: boolean;
}

export function summarizeRadar(
  radar: OpportunityRadarResponseDto | null | undefined,
): RadarSummary {
  if (!radar) {
    return { analyzed: 0, ranked: 0, highlights: 0, coveragePercent: null, updatedAt: null, hasData: false };
  }
  const items = allRankedRadarItems(radar);
  const external = radar.externalUniverse ?? radar.externalItems ?? [];
  const seen = new Set<string>();
  const forSummary = [...items, ...external].filter((item) => {
    const key = item.assetId || item.ticker;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    analyzed: (radar.totalEligible ?? items.length) + external.length,
    ranked: (radar.totalRanked ?? items.length) + external.length,
    highlights: forSummary.filter(isRadarHighlight).length,
    coveragePercent: radar.overallCoveragePercent ?? null,
    updatedAt: radar.updatedAt ?? null,
    hasData: items.length > 0 || external.length > 0,
  };
}

/** Human-readable explanation components that the engine actually computed. */
export const RADAR_COMPONENT_LABELS: Array<{
  key: keyof OpportunityRadarItemDto['components'];
  label: string;
}> = [
  { key: 'portfolioFit', label: 'Aderência à carteira' },
  { key: 'valuation', label: 'Valuation' },
  { key: 'momentum', label: 'Momentum' },
  { key: 'priceOpportunity', label: 'Preço relativo' },
  { key: 'news', label: 'Notícias' },
  { key: 'outlook', label: 'Perspectivas' },
  { key: 'dividendCalendarFit', label: 'Calendário de dividendos' },
];

export function explainRadarItem(item: OpportunityRadarItemDto): Array<{ label: string; value: number }> {
  const result: Array<{ label: string; value: number }> = [];
  for (const { key, label } of RADAR_COMPONENT_LABELS) {
    const value = item.components?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) result.push({ label, value });
  }
  return result;
}

export function radarConfidenceLabel(confidence: OpportunityRadarItemDto['confidence']): string {
  switch (confidence) {
    case 'HIGH':
      return 'Confiança alta';
    case 'MEDIUM':
      return 'Confiança média';
    case 'LOW':
      return 'Confiança baixa';
    default:
      return 'Dados insuficientes';
  }
}

export function assetHubHref(assetId: string, portfolioId?: string | null): string {
  const base = `/assets/${encodeURIComponent(assetId)}`;
  return portfolioId ? `${base}?portfolioId=${encodeURIComponent(portfolioId)}` : base;
}
