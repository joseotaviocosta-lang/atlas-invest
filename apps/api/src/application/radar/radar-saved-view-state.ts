import { z } from 'zod';

/**
 * APP-24B-R4 — canonical saved Radar view state.
 *
 * This schema is the server-side authority for what a saved view may persist.
 * It mirrors the filters/sorts already supported by the Radar screeners and
 * deliberately excludes results, tickers, scores, quotes, positions and any
 * financial or provider-derived fact.
 */

export const SAVED_VIEW_STATE_SCHEMA_VERSION = 1;
export const SAVED_VIEW_NAME_MAX_LENGTH = 60;

export const SCREENER_SCOPES = ['ALL', 'OWNED', 'UNOWNED', 'HIGHLIGHTS', 'WATCHING'] as const;
export const SCREENER_SORTS = [
  'MARKET_SCORE_DESC',
  'MARKET_SCORE_ASC',
  'MOMENTUM_DESC',
  'RELATIVE_PRICE_DESC',
  'CONFIDENCE_DESC',
  'RECENT_CHANGE_DESC',
  'DAILY_CHANGE_DESC',
  'TICKER_ASC',
] as const;
export const SCREENER_CONFIDENCES = ['ALL', 'HIGH', 'MEDIUM', 'LOW', 'INSUFFICIENT_DATA'] as const;
export const SCREENER_FRESHNESSES = ['ALL', 'FRESH', 'STALE', 'UNKNOWN'] as const;
export const SCREENER_RECENT_CHANGES = [
  'ALL',
  'WITH_HISTORY',
  'UP',
  'DOWN',
  'INSUFFICIENT',
] as const;
export const SCREENER_PEERS = ['ALL', 'WITH', 'WITHOUT'] as const;

export const savedViewStateSchema = z
  .object({
    query: z.string().trim().max(80),
    scope: z.enum(SCREENER_SCOPES),
    sort: z.enum(SCREENER_SORTS),
    sector: z.string().trim().max(120),
    confidence: z.enum(SCREENER_CONFIDENCES),
    minMarketScore: z.number().finite().min(0).max(100).nullable(),
    highlightOnly: z.boolean(),
    freshness: z.enum(SCREENER_FRESHNESSES),
    recentChange: z.enum(SCREENER_RECENT_CHANGES),
    hasPeers: z.enum(SCREENER_PEERS),
  })
  .strict();

export type SavedViewState = z.infer<typeof savedViewStateSchema>;

export const savedViewNameSchema = z
  .string()
  .trim()
  .min(1, 'O nome da view é obrigatório.')
  .max(
    SAVED_VIEW_NAME_MAX_LENGTH,
    `O nome da view deve ter no máximo ${SAVED_VIEW_NAME_MAX_LENGTH} caracteres.`,
  );

export function normalizeSavedViewName(name: string): string {
  return savedViewNameSchema.parse(name).normalize('NFC').toLowerCase();
}

export function canonicalizeSavedViewState(input: unknown): SavedViewState {
  return savedViewStateSchema.parse(input);
}

/** Deterministic key for semantic equality, independent of JSON key order. */
export function savedViewStateKey(state: SavedViewState): string {
  return JSON.stringify([
    state.query.trim(),
    state.scope,
    state.sort,
    state.sector.trim(),
    state.confidence,
    state.minMarketScore,
    state.highlightOnly,
    state.freshness,
    state.recentChange,
    state.hasPeers,
  ]);
}
