import type {
  BriefingDensity,
  BriefingFocus,
  BriefingNewsPriority,
  BriefingPreferencesDto,
} from './types';
import { DEFAULT_BRIEFING_PREFERENCES } from './types';

/**
 * APP-24E-R2 — pure briefing personalization projection.
 *
 * Input: settings + already-loaded Today read-model arrays.
 * Output: section order, item limits and presentation flags. Facts, scores,
 * signals, portfolio state and financial data are never mutated.
 */

export type BriefingSectionId = 'highlights' | 'external' | 'news' | 'watching';

export interface BriefingLimits {
  changes: number;
  highlights: number;
  external: number;
  news: number;
  watching: number;
}

export interface BriefingVisibility {
  changes: true;
  highlights: true;
  external: boolean;
  news: boolean;
  watching: boolean;
  quality: true;
}

export interface BriefingPersonalization {
  density: BriefingDensity;
  focus: BriefingFocus;
  newsPriority: BriefingNewsPriority;
  watchlistPriority: boolean;
  limits: BriefingLimits;
  show: BriefingVisibility;
  sectionOrder: BriefingSectionId[];
  ownedFirst: boolean;
  discoveryFirst: boolean;
}

const DENSITY_LIMITS: Record<BriefingDensity, BriefingLimits> = {
  COMPACT: { changes: 3, highlights: 3, external: 2, news: 4, watching: 3 },
  STANDARD: {
    changes: 5,
    highlights: 5,
    external: 3,
    news: 7,
    watching: Number.MAX_SAFE_INTEGER,
  },
  DETAILED: { changes: 8, highlights: 8, external: 5, news: 10, watching: 10 },
};

const SECTION_ORDER: Record<BriefingFocus, BriefingSectionId[]> = {
  BALANCED: ['highlights', 'external', 'news', 'watching'],
  OWNED: ['highlights', 'news', 'watching', 'external'],
  DISCOVERY: ['external', 'highlights', 'watching', 'news'],
};

const DENSITIES = new Set<BriefingDensity>(['COMPACT', 'STANDARD', 'DETAILED']);
const FOCUSES = new Set<BriefingFocus>(['BALANCED', 'OWNED', 'DISCOVERY']);
const NEWS_PRIORITIES = new Set<BriefingNewsPriority>(['BALANCED', 'OWNED', 'WATCHLIST']);

function safeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function resolveBriefingPersonalization(
  preferences?: Partial<BriefingPreferencesDto> | null,
): BriefingPersonalization {
  const density = DENSITIES.has(preferences?.density as BriefingDensity)
    ? (preferences?.density as BriefingDensity)
    : DEFAULT_BRIEFING_PREFERENCES.density;
  const focus = FOCUSES.has(preferences?.focus as BriefingFocus)
    ? (preferences?.focus as BriefingFocus)
    : DEFAULT_BRIEFING_PREFERENCES.focus;
  const newsPriority = NEWS_PRIORITIES.has(preferences?.newsPriority as BriefingNewsPriority)
    ? (preferences?.newsPriority as BriefingNewsPriority)
    : DEFAULT_BRIEFING_PREFERENCES.newsPriority;

  const show: BriefingVisibility = {
    changes: true,
    highlights: true,
    external: safeBoolean(
      preferences?.showExternalDiscoveries,
      DEFAULT_BRIEFING_PREFERENCES.showExternalDiscoveries,
    ),
    news: safeBoolean(
      preferences?.showImportantNews,
      DEFAULT_BRIEFING_PREFERENCES.showImportantNews,
    ),
    watching: safeBoolean(preferences?.showWatching, DEFAULT_BRIEFING_PREFERENCES.showWatching),
    quality: true,
  };

  return {
    density,
    focus,
    newsPriority,
    watchlistPriority: safeBoolean(
      preferences?.watchlistPriorityEnabled,
      DEFAULT_BRIEFING_PREFERENCES.watchlistPriorityEnabled,
    ),
    limits: DENSITY_LIMITS[density],
    show,
    sectionOrder: SECTION_ORDER[focus].filter((section) => show[section]),
    ownedFirst: focus === 'OWNED',
    discoveryFirst: focus === 'DISCOVERY',
  };
}

export function limitBriefingItems<T>(items: readonly T[], limit: number): T[] {
  if (!Number.isFinite(limit) || limit >= Number.MAX_SAFE_INTEGER) return [...items];
  return items.slice(0, Math.max(0, limit));
}

export interface BriefingChangeItem {
  id: string;
  label: string;
}

/**
 * Concatenates already-delivered attention signals with editorial changes.
 * It never fetches or resurrects a signal: the attention service has already
 * applied type/mute preferences before this helper sees the list.
 */
export function mergeBriefingChanges(
  attention: readonly BriefingChangeItem[],
  editorial: readonly BriefingChangeItem[],
  limit: number,
): BriefingChangeItem[] {
  const seen = new Set<string>();
  const merged: BriefingChangeItem[] = [];
  for (const item of [...attention, ...editorial]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
    if (merged.length >= limit) break;
  }
  return merged;
}
