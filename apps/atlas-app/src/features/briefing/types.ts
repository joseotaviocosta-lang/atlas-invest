export type BriefingDensity = 'COMPACT' | 'STANDARD' | 'DETAILED';
export type BriefingFocus = 'BALANCED' | 'OWNED' | 'DISCOVERY';
export type BriefingNewsPriority = 'BALANCED' | 'OWNED' | 'WATCHLIST';

export interface BriefingPreferencesDto {
  userId?: string;
  density: BriefingDensity;
  focus: BriefingFocus;
  watchlistPriorityEnabled: boolean;
  newsPriority: BriefingNewsPriority;
  showExternalDiscoveries: boolean;
  showImportantNews: boolean;
  showWatching: boolean;
  updatedAt?: string | null;
}

export const DEFAULT_BRIEFING_PREFERENCES: BriefingPreferencesDto = {
  density: 'STANDARD',
  focus: 'BALANCED',
  watchlistPriorityEnabled: true,
  newsPriority: 'BALANCED',
  showExternalDiscoveries: true,
  showImportantNews: true,
  showWatching: true,
  updatedAt: null,
};
