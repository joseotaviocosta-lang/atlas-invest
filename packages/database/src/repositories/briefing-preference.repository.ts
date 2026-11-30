import { PrismaClient } from '@prisma/client';

/**
 * APP-24E-R2 — per-user briefing presentation preferences.
 *
 * This is a mutable settings row, never a source of truth for financial facts.
 * Missing rows resolve to the exact Today defaults, so existing users keep the
 * current briefing without a backfill.
 */

export type BriefingDensity = 'COMPACT' | 'STANDARD' | 'DETAILED';
export type BriefingFocus = 'BALANCED' | 'OWNED' | 'DISCOVERY';
export type BriefingNewsPriority = 'BALANCED' | 'OWNED' | 'WATCHLIST';

export interface BriefingPreferencesRow {
  userId: string;
  density: BriefingDensity;
  focus: BriefingFocus;
  watchlistPriorityEnabled: boolean;
  newsPriority: BriefingNewsPriority;
  showExternalDiscoveries: boolean;
  showImportantNews: boolean;
  showWatching: boolean;
  updatedAt: string | null;
}

export type BriefingPreferencesInput = Partial<
  Pick<
    BriefingPreferencesRow,
    | 'density'
    | 'focus'
    | 'watchlistPriorityEnabled'
    | 'newsPriority'
    | 'showExternalDiscoveries'
    | 'showImportantNews'
    | 'showWatching'
  >
>;

export const DEFAULT_BRIEFING_PREFERENCES: Omit<BriefingPreferencesRow, 'userId' | 'updatedAt'> = {
  density: 'STANDARD',
  focus: 'BALANCED',
  watchlistPriorityEnabled: true,
  newsPriority: 'BALANCED',
  showExternalDiscoveries: true,
  showImportantNews: true,
  showWatching: true,
};

export interface IBriefingPreferenceRepository {
  get(userId: string): Promise<BriefingPreferencesRow>;
  save(userId: string, input: BriefingPreferencesInput): Promise<BriefingPreferencesRow>;
}

export class BriefingPreferenceRepository implements IBriefingPreferenceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private mapRow(row: {
    userId: string;
    density: string;
    focus: string;
    watchlistPriorityEnabled: boolean;
    newsPriority: string;
    showExternalDiscoveries: boolean;
    showImportantNews: boolean;
    showWatching: boolean;
    updatedAt: Date;
  }): BriefingPreferencesRow {
    return {
      userId: row.userId,
      density: row.density as BriefingDensity,
      focus: row.focus as BriefingFocus,
      watchlistPriorityEnabled: row.watchlistPriorityEnabled,
      newsPriority: row.newsPriority as BriefingNewsPriority,
      showExternalDiscoveries: row.showExternalDiscoveries,
      showImportantNews: row.showImportantNews,
      showWatching: row.showWatching,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async get(userId: string): Promise<BriefingPreferencesRow> {
    const row = await this.prisma.briefingPreferenceRecord.findUnique({ where: { userId } });
    if (!row) {
      return { userId, ...DEFAULT_BRIEFING_PREFERENCES, updatedAt: null };
    }
    return this.mapRow(row);
  }

  async save(userId: string, input: BriefingPreferencesInput): Promise<BriefingPreferencesRow> {
    const data = {
      ...(input.density !== undefined ? { density: input.density } : {}),
      ...(input.focus !== undefined ? { focus: input.focus } : {}),
      ...(input.watchlistPriorityEnabled !== undefined
        ? { watchlistPriorityEnabled: input.watchlistPriorityEnabled }
        : {}),
      ...(input.newsPriority !== undefined ? { newsPriority: input.newsPriority } : {}),
      ...(input.showExternalDiscoveries !== undefined
        ? { showExternalDiscoveries: input.showExternalDiscoveries }
        : {}),
      ...(input.showImportantNews !== undefined
        ? { showImportantNews: input.showImportantNews }
        : {}),
      ...(input.showWatching !== undefined ? { showWatching: input.showWatching } : {}),
    };
    const row = await this.prisma.briefingPreferenceRecord.upsert({
      where: { userId },
      create: { userId, ...DEFAULT_BRIEFING_PREFERENCES, ...data },
      update: data,
    });
    return this.mapRow(row);
  }
}
