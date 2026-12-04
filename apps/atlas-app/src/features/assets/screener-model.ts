import type {
  LatestRadarChangeDto,
  OpportunityRadarItemDto,
  OpportunityRadarResponseDto,
} from '../portfolio/types';
import type { RadarScope } from './view-model';
import { isRadarHighlight } from './view-model';

/**
 * APP-24B-R3 — pure screener projection over the Radar read model.
 *
 * No provider calls, no financial math, no new scores. This module only
 * filters, sorts and labels facts already produced by the engines. Market
 * ranking always uses marketScore; the owned composed score and portfolioFit
 * are never used as a cross-universe comparator.
 */

export type ScreenerSort =
  | 'MARKET_SCORE_DESC'
  | 'MARKET_SCORE_ASC'
  | 'MOMENTUM_DESC'
  | 'RELATIVE_PRICE_DESC'
  | 'CONFIDENCE_DESC'
  | 'RECENT_CHANGE_DESC'
  | 'DAILY_CHANGE_DESC'
  | 'TICKER_ASC';

export type ScreenerConfidence = 'ALL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INSUFFICIENT_DATA';
export type ScreenerFreshness = 'ALL' | 'FRESH' | 'STALE' | 'UNKNOWN';
export type ScreenerRecentChange = 'ALL' | 'WITH_HISTORY' | 'UP' | 'DOWN' | 'INSUFFICIENT';
export type ScreenerPeers = 'ALL' | 'WITH' | 'WITHOUT';

export interface ScreenerState {
  query: string;
  scope: RadarScope;
  sort: ScreenerSort;
  sector: string;
  confidence: ScreenerConfidence;
  minMarketScore: number | null;
  highlightOnly: boolean;
  freshness: ScreenerFreshness;
  recentChange: ScreenerRecentChange;
  hasPeers: ScreenerPeers;
}

export type ScreenerItem = OpportunityRadarItemDto & {
  sector?: string | null;
  source?: string;
};

export interface ScreenerContext {
  ownedAssetIds: ReadonlySet<string>;
  watchedAssetIds: ReadonlySet<string>;
  sectorByAssetId: ReadonlyMap<string, string | null>;
  sectorEligibleCounts: ReadonlyMap<string, number>;
  latestChanges?: Readonly<Record<string, LatestRadarChangeDto>>;
}

export const DEFAULT_SCREENER_STATE: ScreenerState = {
  query: '',
  scope: 'ALL',
  sort: 'MARKET_SCORE_DESC',
  sector: '',
  confidence: 'ALL',
  minMarketScore: null,
  highlightOnly: false,
  freshness: 'ALL',
  recentChange: 'ALL',
  hasPeers: 'ALL',
};

export const SCREENER_SORTS: Array<{ value: ScreenerSort; label: string }> = [
  { value: 'MARKET_SCORE_DESC', label: 'Maior score de mercado' },
  { value: 'MARKET_SCORE_ASC', label: 'Menor score de mercado' },
  { value: 'MOMENTUM_DESC', label: 'Maior momentum' },
  { value: 'RELATIVE_PRICE_DESC', label: 'Preço relativo mais favorável' },
  { value: 'CONFIDENCE_DESC', label: 'Maior confiança' },
  { value: 'RECENT_CHANGE_DESC', label: 'Maior variação de score' },
  { value: 'DAILY_CHANGE_DESC', label: 'Maior variação do dia' },
  { value: 'TICKER_ASC', label: 'Ticker (A–Z)' },
];

export const SCREENER_SCOPES: Array<{ value: RadarScope; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'OWNED', label: 'Na carteira' },
  { value: 'UNOWNED', label: 'Fora da carteira' },
  { value: 'HIGHLIGHTS', label: 'Destaques' },
  { value: 'WATCHING', label: 'Acompanhando' },
];

export type ScreenerPresetId = 'TOP_SCORE' | 'MOMENTUM' | 'RECENT_CHANGE' | 'WATCHING' | 'EXTERNAL';

export interface ScreenerPreset {
  id: ScreenerPresetId;
  label: string;
  patch: Partial<ScreenerState>;
}

/** Presets are only filter/sort combinations — never a parallel engine. */
export const SCREENER_PRESETS: ScreenerPreset[] = [
  { id: 'TOP_SCORE', label: 'Maior score', patch: { sort: 'MARKET_SCORE_DESC' } },
  { id: 'MOMENTUM', label: 'Momentum', patch: { sort: 'MOMENTUM_DESC' } },
  {
    id: 'RECENT_CHANGE',
    label: 'Mudanças recentes',
    patch: { sort: 'RECENT_CHANGE_DESC', recentChange: 'WITH_HISTORY' },
  },
  {
    id: 'WATCHING',
    label: 'Acompanhando',
    patch: { scope: 'WATCHING', sort: 'MARKET_SCORE_DESC' },
  },
  {
    id: 'EXTERNAL',
    label: 'Fora da carteira',
    patch: { scope: 'UNOWNED', sort: 'MARKET_SCORE_DESC' },
  },
];

const SORT_VALUES = new Set<ScreenerSort>(SCREENER_SORTS.map((sort) => sort.value));
const SCOPE_VALUES = new Set<RadarScope>(SCREENER_SCOPES.map((scope) => scope.value));
const CONFIDENCE_VALUES = new Set<ScreenerConfidence>([
  'ALL',
  'HIGH',
  'MEDIUM',
  'LOW',
  'INSUFFICIENT_DATA',
]);
const FRESHNESS_VALUES = new Set<ScreenerFreshness>(['ALL', 'FRESH', 'STALE', 'UNKNOWN']);
const RECENT_VALUES = new Set<ScreenerRecentChange>([
  'ALL',
  'WITH_HISTORY',
  'UP',
  'DOWN',
  'INSUFFICIENT',
]);
const PEER_VALUES = new Set<ScreenerPeers>(['ALL', 'WITH', 'WITHOUT']);

const LEGACY_SORT_MAP: Record<string, ScreenerSort> = {
  SCORE: 'MARKET_SCORE_DESC',
  TICKER: 'TICKER_ASC',
  CHANGE: 'DAILY_CHANGE_DESC',
};

function parseSort(value: string | null): ScreenerSort {
  if (!value) return DEFAULT_SCREENER_STATE.sort;
  const normalized = LEGACY_SORT_MAP[value] ?? (value as ScreenerSort);
  return SORT_VALUES.has(normalized) ? normalized : DEFAULT_SCREENER_STATE.sort;
}

function parseNumber(value: string | null): number | null {
  if (value == null || value.trim().length === 0) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.min(100, Math.max(0, parsed));
}

export function parseScreenerState(params: URLSearchParams): ScreenerState {
  const scope = params.get('scope');
  const confidence = params.get('confidence');
  const freshness = params.get('freshness');
  const recent = params.get('recent');
  const peers = params.get('peers');
  return {
    query: (params.get('q') ?? '').slice(0, 80),
    scope: SCOPE_VALUES.has(scope as RadarScope) ? (scope as RadarScope) : 'ALL',
    sort: parseSort(params.get('sort')),
    sector: (params.get('sector') ?? '').slice(0, 120),
    confidence: CONFIDENCE_VALUES.has(confidence as ScreenerConfidence)
      ? (confidence as ScreenerConfidence)
      : 'ALL',
    minMarketScore: parseNumber(params.get('minScore')),
    highlightOnly: params.get('highlight') === '1' || params.get('highlight') === 'true',
    freshness: FRESHNESS_VALUES.has(freshness as ScreenerFreshness)
      ? (freshness as ScreenerFreshness)
      : 'ALL',
    recentChange: RECENT_VALUES.has(recent as ScreenerRecentChange)
      ? (recent as ScreenerRecentChange)
      : 'ALL',
    hasPeers: PEER_VALUES.has(peers as ScreenerPeers) ? (peers as ScreenerPeers) : 'ALL',
  };
}

const FILTER_KEYS = [
  'q',
  'scope',
  'sort',
  'sector',
  'confidence',
  'minScore',
  'highlight',
  'freshness',
  'recent',
  'peers',
] as const;

export function screenerStateToParams(
  state: ScreenerState,
  base?: URLSearchParams,
): URLSearchParams {
  const params = new URLSearchParams(base);
  for (const key of FILTER_KEYS) params.delete(key);
  if (state.query.trim()) params.set('q', state.query.trim());
  if (state.scope !== 'ALL') params.set('scope', state.scope);
  if (state.sort !== DEFAULT_SCREENER_STATE.sort) params.set('sort', state.sort);
  if (state.sector.trim()) params.set('sector', state.sector.trim());
  if (state.confidence !== 'ALL') params.set('confidence', state.confidence);
  if (state.minMarketScore != null) params.set('minScore', String(state.minMarketScore));
  if (state.highlightOnly) params.set('highlight', '1');
  if (state.freshness !== 'ALL') params.set('freshness', state.freshness);
  if (state.recentChange !== 'ALL') params.set('recent', state.recentChange);
  if (state.hasPeers !== 'ALL') params.set('peers', state.hasPeers);
  return params;
}

export function isScreenerActive(state: ScreenerState): boolean {
  return (
    state.query.trim().length > 0 ||
    state.scope !== DEFAULT_SCREENER_STATE.scope ||
    state.sort !== DEFAULT_SCREENER_STATE.sort ||
    state.sector.trim().length > 0 ||
    state.confidence !== 'ALL' ||
    state.minMarketScore != null ||
    state.highlightOnly ||
    state.freshness !== 'ALL' ||
    state.recentChange !== 'ALL' ||
    state.hasPeers !== 'ALL'
  );
}

/**
 * APP-24B-R4 — canonical semantic form of a screener state.
 *
 * Saved views and the active/dirty detection must compare criteria, not raw
 * URL strings or implicit defaults. The URL round-trip is the canonical form:
 * defaults are omitted, whitespace is trimmed and values are validated.
 */
export function canonicalScreenerState(state: ScreenerState): ScreenerState {
  return parseScreenerState(screenerStateToParams(state));
}

/** Payload persisted by the saved-view API. Criteria only, never results. */
export function screenerStateToSavedViewState(state: ScreenerState): ScreenerState {
  return canonicalScreenerState(state);
}

/** Safe read-side projection from a persisted payload into screener state. */
export function savedViewStateToScreenerState(state: ScreenerState): ScreenerState {
  return canonicalScreenerState(state);
}

export function screenerStatesEquivalent(a: ScreenerState, b: ScreenerState): boolean {
  const left = canonicalScreenerState(a);
  const right = canonicalScreenerState(b);
  return (
    left.query === right.query &&
    left.scope === right.scope &&
    left.sort === right.sort &&
    left.sector === right.sector &&
    left.confidence === right.confidence &&
    left.minMarketScore === right.minMarketScore &&
    left.highlightOnly === right.highlightOnly &&
    left.freshness === right.freshness &&
    left.recentChange === right.recentChange &&
    left.hasPeers === right.hasPeers
  );
}

export interface SavedViewCriteriaLike {
  id: string;
  name: string;
  state: ScreenerState;
}

/** Active view = current criteria semantically equal to the saved criteria. */
export function findActiveSavedViewId(
  views: readonly SavedViewCriteriaLike[],
  state: ScreenerState,
): string | null {
  return views.find((view) => screenerStatesEquivalent(view.state, state))?.id ?? null;
}

/**
 * Dirty state = a view was explicitly applied in this session, it still exists,
 * and the current criteria no longer match it. Filters never mutate the view.
 */
export function isSavedViewDirty(
  view: SavedViewCriteriaLike | null | undefined,
  state: ScreenerState,
): boolean {
  if (!view) return false;
  return !screenerStatesEquivalent(view.state, state);
}

export function applyScreenerPreset(id: ScreenerPresetId): ScreenerState {
  const preset = SCREENER_PRESETS.find((entry) => entry.id === id);
  return { ...DEFAULT_SCREENER_STATE, ...(preset?.patch ?? {}) };
}

/**
 * APP-24B-R3-HOTFIX-01 — active state is semantic, never exact full-state
 * equality. An advanced filter refines a preset; it must not make the preset
 * look disabled while its essential criterion is still active.
 *
 * The preset dimensions are independent: scope presets (Fora da carteira /
 * Acompanhando), sort presets (Maior score / Momentum) and the recent-change
 * preset may be active at the same time.
 */
export function isPresetActive(id: ScreenerPresetId, state: ScreenerState): boolean {
  switch (id) {
    case 'TOP_SCORE':
      return state.sort === 'MARKET_SCORE_DESC';
    case 'MOMENTUM':
      return state.sort === 'MOMENTUM_DESC';
    case 'RECENT_CHANGE':
      return state.recentChange !== 'ALL' || state.sort === 'RECENT_CHANGE_DESC';
    case 'WATCHING':
      return state.scope === 'WATCHING';
    case 'EXTERNAL':
      return state.scope === 'UNOWNED';
    default:
      return false;
  }
}

export function getActivePresetIds(state: ScreenerState): ScreenerPresetId[] {
  return SCREENER_PRESETS.filter((preset) => isPresetActive(preset.id, state)).map(
    (preset) => preset.id,
  );
}

export interface SectorCatalogRow {
  assetId?: string;
  sector: string | null;
  coverageState: string;
}

export function buildSectorEligibleCounts(
  rows: readonly SectorCatalogRow[] | undefined,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows ?? []) {
    if (row.coverageState !== 'SUFFICIENT_FOR_RADAR') continue;
    const sector = row.sector?.trim();
    if (!sector) continue;
    counts.set(sector, (counts.get(sector) ?? 0) + 1);
  }
  return counts;
}

export function buildSectorByAssetId(
  rows: readonly SectorCatalogRow[] | undefined,
): Map<string, string | null> {
  const map = new Map<string, string | null>();
  for (const row of rows ?? []) {
    if (!row.assetId) continue;
    map.set(row.assetId, row.sector?.trim() || null);
  }
  return map;
}

function externalUniverse(radar: OpportunityRadarResponseDto | null | undefined): ScreenerItem[] {
  if (!radar) return [];
  return (radar.externalUniverse ?? radar.externalItems ?? []) as ScreenerItem[];
}

/** All owned evaluated items plus every scored eligible external item. */
export function allScreenerItems(
  radar: OpportunityRadarResponseDto | null | undefined,
): ScreenerItem[] {
  if (!radar) return [];
  const seen = new Set<string>();
  const result: ScreenerItem[] = [];
  const ownedBuckets = [
    radar.allEvaluatedItems,
    radar.items,
    radar.stockItems,
    radar.fiiItems,
    radar.lowConfidenceItems,
  ];
  for (const bucket of ownedBuckets) {
    for (const item of bucket ?? []) {
      const key = item.assetId || item.ticker;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(item as ScreenerItem);
    }
  }
  for (const item of externalUniverse(radar)) {
    const key = item.assetId || item.ticker;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item as ScreenerItem);
  }
  return result;
}

export function screenerItemSector(item: ScreenerItem, ctx: ScreenerContext): string | null {
  return (item.sector ?? ctx.sectorByAssetId.get(item.assetId) ?? null)?.trim() || null;
}

export function screenerItemMarketScore(item: ScreenerItem): number | null {
  return typeof item.marketScore === 'number' && Number.isFinite(item.marketScore)
    ? item.marketScore
    : null;
}

function componentValue(item: ScreenerItem, key: 'momentum' | 'priceOpportunity'): number | null {
  const value = item.components?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function latestChange(item: ScreenerItem, ctx: ScreenerContext): LatestRadarChangeDto | null {
  return ctx.latestChanges?.[item.assetId] ?? null;
}

export function filterScreenerItems(
  items: readonly ScreenerItem[],
  state: ScreenerState,
  ctx: ScreenerContext,
): ScreenerItem[] {
  const query = state.query.trim().toLowerCase();
  return items.filter((item) => {
    if (state.scope === 'OWNED' && !ctx.ownedAssetIds.has(item.assetId)) return false;
    if (state.scope === 'UNOWNED' && ctx.ownedAssetIds.has(item.assetId)) return false;
    if (state.scope === 'HIGHLIGHTS' && !isRadarHighlight(item)) return false;
    if (state.scope === 'WATCHING' && !ctx.watchedAssetIds.has(item.assetId)) return false;

    const sector = screenerItemSector(item, ctx);
    if (state.sector && sector !== state.sector) return false;
    if (state.confidence !== 'ALL' && item.confidence !== state.confidence) return false;

    if (state.minMarketScore != null) {
      const score = screenerItemMarketScore(item);
      if (score == null || score < state.minMarketScore) return false;
    }
    if (state.highlightOnly && !isRadarHighlight(item)) return false;
    if (state.freshness !== 'ALL' && item.dataFreshness !== state.freshness) return false;

    if (state.recentChange !== 'ALL') {
      const change = latestChange(item, ctx);
      const comparable = change?.hasComparableHistory === true;
      if (state.recentChange === 'WITH_HISTORY' && !comparable) return false;
      if (state.recentChange === 'UP' && (!comparable || (change?.deltaPoints ?? 0) <= 0)) {
        return false;
      }
      if (state.recentChange === 'DOWN' && (!comparable || (change?.deltaPoints ?? 0) >= 0)) {
        return false;
      }
      if (state.recentChange === 'INSUFFICIENT' && comparable) return false;
    }

    if (state.hasPeers !== 'ALL') {
      const count = sector ? (ctx.sectorEligibleCounts.get(sector) ?? 0) : 0;
      if (state.hasPeers === 'WITH' && count < 2) return false;
      if (state.hasPeers === 'WITHOUT' && count >= 2) return false;
    }

    if (query.length === 0) return true;
    return item.ticker.toLowerCase().includes(query) || item.name.toLowerCase().includes(query);
  });
}

function compareDesc(a: number | null, b: number | null): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return b - a;
}

function compareAscNullsLast(a: number | null, b: number | null): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return a - b;
}

const CONFIDENCE_RANK: Record<ScreenerItem['confidence'], number> = {
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  INSUFFICIENT_DATA: 1,
};

export function sortScreenerItems(
  items: readonly ScreenerItem[],
  sort: ScreenerSort,
  ctx: ScreenerContext,
): ScreenerItem[] {
  const copy = [...items];
  const ticker = (a: ScreenerItem, b: ScreenerItem): number => a.ticker.localeCompare(b.ticker);
  switch (sort) {
    case 'TICKER_ASC':
      return copy.sort(ticker);
    case 'MARKET_SCORE_DESC':
      return copy.sort(
        (a, b) =>
          compareDesc(screenerItemMarketScore(a), screenerItemMarketScore(b)) || ticker(a, b),
      );
    case 'MARKET_SCORE_ASC':
      return copy.sort(
        (a, b) =>
          compareAscNullsLast(screenerItemMarketScore(a), screenerItemMarketScore(b)) ||
          ticker(a, b),
      );
    case 'MOMENTUM_DESC':
      return copy.sort(
        (a, b) =>
          compareDesc(componentValue(a, 'momentum'), componentValue(b, 'momentum')) || ticker(a, b),
      );
    case 'RELATIVE_PRICE_DESC':
      return copy.sort(
        (a, b) =>
          compareDesc(
            componentValue(a, 'priceOpportunity'),
            componentValue(b, 'priceOpportunity'),
          ) || ticker(a, b),
      );
    case 'CONFIDENCE_DESC':
      return copy.sort(
        (a, b) =>
          CONFIDENCE_RANK[b.confidence] - CONFIDENCE_RANK[a.confidence] ||
          compareDesc(screenerItemMarketScore(a), screenerItemMarketScore(b)) ||
          ticker(a, b),
      );
    case 'RECENT_CHANGE_DESC':
      return copy.sort(
        (a, b) =>
          compareDesc(
            latestChange(a, ctx)?.deltaPoints ?? null,
            latestChange(b, ctx)?.deltaPoints ?? null,
          ) || ticker(a, b),
      );
    case 'DAILY_CHANGE_DESC':
      return copy.sort(
        (a, b) => compareDesc(a.dailyChangePercent, b.dailyChangePercent) || ticker(a, b),
      );
    default:
      return copy.sort(ticker);
  }
}
