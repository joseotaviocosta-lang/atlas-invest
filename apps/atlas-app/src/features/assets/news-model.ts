import type { PortfolioNewsEventDto } from '../portfolio/types';

/**
 * APP-24A-R1 — news canonicalization and asset relevance (pure, client-side).
 *
 * Two real defects are corrected here without rewriting the news engine:
 *
 * 1. Duplicates: the engine clusters articles per ticker, so the same article
 *    fetched for BBAS3 and B3SA3 becomes two canonical events. The projection
 *    collapses events by canonical URL, then by normalized title + time bucket,
 *    unioning their tickers (no data is deleted).
 *
 * 2. False relations: the engine classifies PRIMARY with `includes()` on the
 *    first half of the headline, so short tickers like `XP` match inside words
 *    such as "exportação". Relevance is re-derived with strict word boundaries
 *    and a small controlled alias table.
 */

export type NewsRelation = 'PRIMARY' | 'RELATED' | 'MENTIONED';

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'gclid',
  'fbclid',
  'msclkid',
  'ref',
  'referrer',
  'source',
  'cid',
  'srsltid',
]);

const TITLE_BUCKET_MS = 12 * 60 * 60 * 1000;

/** Controlled issuer aliases: only used for tickers already attached to the event. */
const ISSUER_ALIASES: Record<string, readonly string[]> = {
  BBAS3: ['banco do brasil', 'bb'],
  B3SA3: ['b3'],
  PETR3: ['petrobras'],
  PETR4: ['petrobras'],
  ITSA4: ['itausa', 'itau'],
  ITUB4: ['itau unibanco'],
  VALE3: ['vale'],
  XP: ['xp inc', 'xp investimentos'],
};

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strict token match: `XP` never matches "exportação" and `B3` never matches
 * "B3SA3" (which is a different token and is matched on its own).
 */
export function hasToken(text: string, token: string): boolean {
  const normalized = normalizeText(text);
  const needle = normalizeText(token);
  if (needle.length === 0) return false;
  let index = normalized.indexOf(needle);
  while (index >= 0) {
    const before = index === 0 ? '' : normalized[index - 1]!;
    const after = normalized[index + needle.length] ?? '';
    const boundaryBefore = before === '' || !/[a-z0-9]/.test(before);
    const boundaryAfter = after === '' || !/[a-z0-9]/.test(after);
    if (boundaryBefore && boundaryAfter) return true;
    index = normalized.indexOf(needle, index + 1);
  }
  return false;
}

export function normalizeNewsUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl) return '';
  try {
    const url = new URL(rawUrl);
    url.hash = '';
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, '');
    const kept: Array<[string, string]> = [];
    url.searchParams.forEach((value, key) => {
      if (!TRACKING_PARAMS.has(key.toLowerCase())) kept.push([key, value]);
    });
    url.search = '';
    for (const [key, value] of kept.sort(([a], [b]) => a.localeCompare(b))) {
      url.searchParams.append(key, value);
    }
    let pathname = url.pathname.replace(/\/+$/, '');
    if (pathname === '') pathname = '/';
    return `${url.protocol}//${url.hostname}${pathname}${url.search}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export function newsTitleKey(headline: string): string {
  return normalizeText(headline)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function publicationBucket(event: PortfolioNewsEventDto): number {
  const timestamp = Date.parse(event.publishedAt);
  if (!Number.isFinite(timestamp)) return 0;
  return Math.floor(timestamp / TITLE_BUCKET_MS);
}

function canonicalUrlOf(event: PortfolioNewsEventDto): string {
  const urls = (event.sources ?? []).map((source) => normalizeNewsUrl(source.url)).filter(Boolean);
  return urls.length > 0 ? urls.sort((a, b) => a.localeCompare(b))[0]! : '';
}

function mergeEvents(
  target: PortfolioNewsEventDto,
  incoming: PortfolioNewsEventDto,
): PortfolioNewsEventDto {
  const primary = [...new Set([...(target.primaryTickers ?? []), ...(incoming.primaryTickers ?? [])])];
  const secondary = [
    ...new Set([...(target.secondaryTickers ?? []), ...(incoming.secondaryTickers ?? [])]),
  ].filter((ticker) => !primary.includes(ticker));
  const assets = [
    ...new Set([...(target.assets ?? []), ...(incoming.assets ?? []), ...primary, ...secondary]),
  ];
  const sources = [...(target.sources ?? [])];
  for (const source of incoming.sources ?? []) {
    if (!sources.some((candidate) => candidate.url === source.url && candidate.name === source.name)) {
      sources.push(source);
    }
  }
  const publishedAt =
    Date.parse(incoming.publishedAt) < Date.parse(target.publishedAt)
      ? incoming.publishedAt
      : target.publishedAt;
  return {
    ...target,
    primaryTickers: primary,
    secondaryTickers: secondary,
    assets,
    sources,
    publishedAt,
    summary: target.summary || incoming.summary,
    importance: Math.max(target.importance ?? 0, incoming.importance ?? 0) as PortfolioNewsEventDto['importance'],
    updatedAt:
      (incoming.updatedAt ?? '') > (target.updatedAt ?? '') ? incoming.updatedAt : target.updatedAt,
  };
}

/**
 * Non-destructive collapse:
 *   pass 1 — canonical URL
 *   pass 2 — normalized title + 12h bucket (catches provider mirrors with different URLs)
 */
export function collapseNewsEvents(
  events: readonly PortfolioNewsEventDto[] | undefined,
): PortfolioNewsEventDto[] {
  if (!events || events.length === 0) return [];

  const byUrl = new Map<string, PortfolioNewsEventDto>();
  const withoutUrl: PortfolioNewsEventDto[] = [];

  for (const event of events) {
    const url = canonicalUrlOf(event);
    if (!url) {
      withoutUrl.push({ ...event });
      continue;
    }
    const existing = byUrl.get(url);
    if (existing) byUrl.set(url, mergeEvents(existing, event));
    else byUrl.set(url, { ...event });
  }

  const byTitle = new Map<string, PortfolioNewsEventDto>();
  for (const event of [...byUrl.values(), ...withoutUrl]) {
    const key = `${newsTitleKey(event.headline)}|${publicationBucket(event)}`;
    const existing = byTitle.get(key);
    if (existing) byTitle.set(key, mergeEvents(existing, event));
    else byTitle.set(key, event);
  }

  return [...byTitle.values()].sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
  );
}

function eventContainsTicker(event: PortfolioNewsEventDto, ticker: string): boolean {
  const upper = ticker.trim().toUpperCase();
  if (upper.length === 0) return false;
  const all = [
    ...(event.primaryTickers ?? []),
    ...(event.secondaryTickers ?? []),
    ...(event.assets ?? []),
  ];
  return all.some((value) => value.trim().toUpperCase() === upper);
}

function aliasIn(text: string, ticker: string): boolean {
  const aliases = ISSUER_ALIASES[ticker.toUpperCase()] ?? [];
  return aliases.some((alias) => hasToken(text, alias));
}

/**
 * Relation derived from the article text, never from a substring:
 *   headline token/alias  -> PRIMARY
 *   summary token/alias   -> RELATED
 *   only in ticker arrays -> MENTIONED
 */
export function relationForEvent(
  event: PortfolioNewsEventDto,
  ticker: string,
): NewsRelation | null {
  if (!eventContainsTicker(event, ticker)) return null;
  const headline = event.headline ?? '';
  const summary = event.summary ?? '';
  if (hasToken(headline, ticker) || aliasIn(headline, ticker)) return 'PRIMARY';
  if (hasToken(summary, ticker) || aliasIn(summary, ticker)) return 'RELATED';
  return 'MENTIONED';
}

export interface RelevantNewsItem {
  event: PortfolioNewsEventDto;
  relation: NewsRelation;
}

/** Asset Hub default: PRIMARY + RELATED only (MENTIONED lives on the general page). */
export function relevantNewsForAsset(
  events: readonly PortfolioNewsEventDto[] | undefined,
  ticker: string | null | undefined,
  options: { includeMentioned?: boolean } = {},
): RelevantNewsItem[] {
  if (!ticker) return [];
  const results: RelevantNewsItem[] = [];
  for (const event of collapseNewsEvents(events)) {
    const relation = relationForEvent(event, ticker);
    if (!relation) continue;
    if (relation === 'MENTIONED' && !options.includeMentioned) continue;
    results.push({ event, relation });
  }
  return results;
}

export function relevantNewsForTickers(
  events: readonly PortfolioNewsEventDto[] | undefined,
  tickers: ReadonlySet<string>,
): RelevantNewsItem[] {
  if (tickers.size === 0) return [];
  const results: RelevantNewsItem[] = [];
  for (const event of collapseNewsEvents(events)) {
    let best: NewsRelation | null = null;
    for (const ticker of tickers) {
      const relation = relationForEvent(event, ticker);
      if (relation === 'PRIMARY') {
        best = 'PRIMARY';
        break;
      }
      if (relation === 'RELATED') best = 'RELATED';
    }
    if (best) results.push({ event, relation: best });
  }
  return results;
}
