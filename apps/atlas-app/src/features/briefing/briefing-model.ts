import type { OpportunityRadarItemDto, PortfolioNewsEventDto } from '../portfolio/types';
import type { BriefingFocus, BriefingNewsPriority } from './types';
import { collapseNewsEvents, relationForEvent } from '../assets/news-model';

/**
 * APP-24E — daily briefing priority (pure, deterministic).
 *
 * Organizes attention; it is not an investment score and never touches money.
 * Thresholds reuse existing signals (Radar confidence, news relation, 24h).
 */

export const BRIEFING_NEWS_LIMIT = 7;
export const BRIEFING_HIGHLIGHT_LIMIT = 5;
export const BRIEFING_EXTERNAL_LIMIT = 3;

const OWNED_PRIMARY = 100;
const WATCH_PRIMARY = 90;
const RADAR_PRIMARY = 80;
const OWNED_RELATED = 70;
const WATCH_RELATED = 60;
const OTHER = 30;

export interface BriefingContext {
  ownedTickers: ReadonlySet<string>;
  watchTickers: ReadonlySet<string>;
  radarTickers: ReadonlySet<string>;
  now: Date;
}

export function isRecent(publishedAt: string, now: Date, hours = 24): boolean {
  const timestamp = Date.parse(publishedAt);
  if (!Number.isFinite(timestamp)) return false;
  return now.getTime() - timestamp <= hours * 60 * 60 * 1000;
}

export function newsPriority(
  event: PortfolioNewsEventDto,
  context: BriefingContext,
  priorityMode: BriefingNewsPriority = 'BALANCED',
): number {
  const ownedPrimary =
    priorityMode === 'WATCHLIST' ? 90 : priorityMode === 'OWNED' ? 110 : OWNED_PRIMARY;
  const watchPrimary = priorityMode === 'WATCHLIST' ? 110 : WATCH_PRIMARY;
  const ownedRelated =
    priorityMode === 'WATCHLIST' ? 60 : priorityMode === 'OWNED' ? 75 : OWNED_RELATED;
  const watchRelated = priorityMode === 'WATCHLIST' ? 75 : WATCH_RELATED;
  let best = 0;
  const consider = (ticker: string, relation: 'PRIMARY' | 'RELATED' | null): void => {
    if (relation == null) return;
    const upper = ticker.toUpperCase();
    if (relation === 'PRIMARY') {
      if (context.ownedTickers.has(upper)) best = Math.max(best, ownedPrimary);
      else if (context.watchTickers.has(upper)) best = Math.max(best, watchPrimary);
      else if (context.radarTickers.has(upper)) best = Math.max(best, RADAR_PRIMARY);
      else best = Math.max(best, OTHER);
    } else {
      if (context.ownedTickers.has(upper)) best = Math.max(best, ownedRelated);
      else if (context.watchTickers.has(upper) || context.radarTickers.has(upper)) {
        best = Math.max(best, watchRelated);
      } else best = Math.max(best, OTHER - 5);
    }
  };

  const tickers = new Set([
    ...(event.primaryTickers ?? []),
    ...(event.secondaryTickers ?? []),
    ...(event.assets ?? []),
  ]);
  for (const ticker of tickers) {
    const relation = relationForEvent(event, ticker);
    if (relation === 'MENTIONED') continue;
    consider(ticker, relation);
  }
  return best;
}

export interface BriefingNewsItem {
  event: PortfolioNewsEventDto;
  priority: number;
  relation: 'PRIMARY' | 'RELATED';
  ticker: string | null;
}

export function selectBriefingNews(
  events: readonly PortfolioNewsEventDto[] | undefined,
  context: BriefingContext,
  options?: { limit?: number; newsPriority?: BriefingNewsPriority },
): BriefingNewsItem[] {
  const collapsed = collapseNewsEvents(events);
  const items: BriefingNewsItem[] = [];
  for (const event of collapsed) {
    const priority = newsPriority(event, context, options?.newsPriority ?? 'BALANCED');
    if (priority <= 0) continue;
    const tickers = [
      ...new Set([...(event.primaryTickers ?? []), ...(event.secondaryTickers ?? [])]),
    ];
    let relation: 'PRIMARY' | 'RELATED' = 'RELATED';
    let ticker: string | null = tickers[0] ?? null;
    for (const candidate of tickers) {
      if (relationForEvent(event, candidate) === 'PRIMARY') {
        relation = 'PRIMARY';
        ticker = candidate;
        break;
      }
    }
    items.push({ event, priority, relation, ticker });
  }
  return items
    .sort(
      (a, b) =>
        b.priority - a.priority ||
        Date.parse(b.event.publishedAt) - Date.parse(a.event.publishedAt),
    )
    .slice(0, options?.limit ?? BRIEFING_NEWS_LIMIT);
}

function isExternalItem(item: OpportunityRadarItemDto): boolean {
  return (item as { source?: string }).source === 'EXTERNAL';
}

function watchRank(
  item: OpportunityRadarItemDto,
  options: {
    watchlistPriority?: boolean;
    watchTickers?: ReadonlySet<string>;
  },
): number {
  if (!options.watchlistPriority || !options.watchTickers) return 1;
  return options.watchTickers.has(item.ticker.toUpperCase()) ? 0 : 1;
}

export function selectHighlights(
  items: readonly OpportunityRadarItemDto[],
  options: {
    limit?: number;
    focus?: BriefingFocus;
    watchlistPriority?: boolean;
    ownedTickers?: ReadonlySet<string>;
    watchTickers?: ReadonlySet<string>;
  } = {},
): OpportunityRadarItemDto[] {
  const focusRank = (item: OpportunityRadarItemDto): number => {
    if (options.focus === 'OWNED' && options.ownedTickers) {
      return options.ownedTickers.has(item.ticker.toUpperCase()) ? 0 : 1;
    }
    if (options.focus === 'DISCOVERY') return isExternalItem(item) ? 0 : 1;
    return 0;
  };
  return [...items]
    .filter((item) => item.confidence !== 'INSUFFICIENT_DATA')
    .sort(
      (a, b) =>
        focusRank(a) - focusRank(b) ||
        watchRank(a, options) - watchRank(b, options) ||
        (b.marketScore ?? b.score) - (a.marketScore ?? a.score) ||
        a.ticker.localeCompare(b.ticker),
    )
    .slice(0, options.limit ?? BRIEFING_HIGHLIGHT_LIMIT);
}

export function selectExternalDiscoveries(
  items: readonly OpportunityRadarItemDto[],
  options: {
    limit?: number;
    watchlistPriority?: boolean;
    watchTickers?: ReadonlySet<string>;
  } = {},
): OpportunityRadarItemDto[] {
  return [...items]
    .filter(isExternalItem)
    .sort(
      (a, b) =>
        watchRank(a, options) - watchRank(b, options) ||
        (b.marketScore ?? b.score) - (a.marketScore ?? a.score) ||
        a.ticker.localeCompare(b.ticker),
    )
    .slice(0, options.limit ?? BRIEFING_EXTERNAL_LIMIT);
}

export interface BriefingChange {
  id: string;
  label: string;
}

export function buildDailyChanges(params: {
  news: readonly BriefingNewsItem[];
  ownedTickers: ReadonlySet<string>;
  stalePositions: number;
  externalLimited: boolean;
  now: Date;
}): BriefingChange[] {
  const changes: BriefingChange[] = [];
  const recentOwnedPrimary = params.news.filter(
    (item) =>
      item.relation === 'PRIMARY' &&
      item.ticker != null &&
      params.ownedTickers.has(item.ticker.toUpperCase()) &&
      isRecent(item.event.publishedAt, params.now),
  );
  if (recentOwnedPrimary.length > 0) {
    changes.push({
      id: 'news-owned',
      label: `${recentOwnedPrimary.length} notícia(s) principal(is) sobre ativos da carteira nas últimas 24h.`,
    });
  }
  if (params.externalLimited) {
    changes.push({
      id: 'external-limited',
      label: 'Cobertura externa ainda limitada pelo provedor.',
    });
  }
  return changes;
}
