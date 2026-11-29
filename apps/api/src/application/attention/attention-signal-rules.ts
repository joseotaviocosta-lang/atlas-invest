import type { RadarSnapshotRow } from '@atlas/database';

/**
 * APP-24D-R1 — pure attention rules (no Nest, no DB, no I/O).
 * Extracted so thresholds/transitions can be unit-tested without wiring.
 */

export const SCORE_CHANGE_THRESHOLD = 5;
export const SCORE_HIGH_ATTENTION_THRESHOLD = 10;

export interface RadarLikeItem {
  assetId: string;
  ticker: string;
  name: string;
  confidence: string;
  marketScore?: number | null;
  score: number;
  effectiveNewsEvents?: Array<{
    canonicalEventId: string;
    headline: string;
    primaryTickers?: string[];
    assets?: string[];
    sources?: Array<{ name: string }>;
  }>;
}

export interface ScoreSignal {
  type: 'RADAR_SCORE_CHANGE' | 'RADAR_ENTERED_HIGHLIGHT' | 'RADAR_LEFT_HIGHLIGHT';
  severity: 'INFO' | 'ATTENTION' | 'HIGH_ATTENTION';
  title: string;
  summary: string;
  delta?: number;
}

/** Score delta (absolute threshold) + highlight transitions, model-version aware. */
export function scoreSignalsFor(
  item: RadarLikeItem,
  previous: RadarSnapshotRow | undefined,
  modelVersion: string,
  threshold = SCORE_CHANGE_THRESHOLD,
): ScoreSignal[] {
  if (!previous || previous.modelVersion !== modelVersion) return [];
  const signals: ScoreSignal[] = [];
  const currentScore = item.marketScore;
  const previousScore = previous.marketScore == null ? null : Number(previous.marketScore);
  if (currentScore != null && previousScore != null) {
    const delta = Math.round((currentScore - previousScore) * 10) / 10;
    if (Math.abs(delta) >= threshold) {
      const direction = delta > 0 ? 'subiu' : 'caiu';
      signals.push({
        type: 'RADAR_SCORE_CHANGE',
        severity:
          Math.abs(delta) >= SCORE_HIGH_ATTENTION_THRESHOLD ? 'HIGH_ATTENTION' : 'ATTENTION',
        title: `${item.ticker} ${direction} ${Math.abs(delta).toFixed(1)} pontos no score de mercado`,
        summary: `Score de mercado ${previousScore.toFixed(1)} → ${currentScore.toFixed(1)} entre as duas últimas análises.`,
        delta,
      });
    }
  }
  const currentHighlight = item.confidence === 'HIGH';
  const previousHighlight = previous.confidence === 'HIGH';
  if (currentHighlight && !previousHighlight) {
    signals.push({
      type: 'RADAR_ENTERED_HIGHLIGHT',
      severity: 'ATTENTION',
      title: `${item.ticker} entrou em destaque no Radar`,
      summary: 'O ativo passou a confiança alta na análise mais recente.',
    });
  }
  if (!currentHighlight && previousHighlight) {
    signals.push({
      type: 'RADAR_LEFT_HIGHLIGHT',
      severity: 'INFO',
      title: `${item.ticker} saiu do destaque no Radar`,
      summary: 'O ativo deixou a confiança alta na análise mais recente.',
    });
  }
  return signals;
}

/** PRIMARY news per canonical event + asset (one signal per fact). */
export function newsSignalsFor(
  item: RadarLikeItem,
): Array<{ canonicalEventId: string; headline: string; title: string; summary: string }> {
  const events = item.effectiveNewsEvents ?? [];
  return events
    .filter((event) => event.canonicalEventId && event.headline)
    .filter(
      (event) =>
        (event.primaryTickers ?? []).some(
          (ticker) => ticker.toUpperCase() === item.ticker.toUpperCase(),
        ) ||
        (event.assets ?? []).some((ticker) => ticker.toUpperCase() === item.ticker.toUpperCase()),
    )
    .slice(0, 1)
    .map((event) => ({
      canonicalEventId: event.canonicalEventId,
      headline: event.headline,
      title: `Notícia principal sobre ${item.ticker}`,
      summary: event.headline.slice(0, 200),
    }));
}

/** Watchlist raises displayed attention for the same fact (no duplicate type). */
export function applyWatchlistPriority<T extends { assetId: string | null; severity: string }>(
  rows: readonly T[],
  watchedAssetIds: ReadonlySet<string>,
  enabled: boolean,
): T[] {
  if (!enabled || watchedAssetIds.size === 0) return [...rows];
  return rows.map((row) =>
    row.assetId && watchedAssetIds.has(row.assetId) && row.severity === 'ATTENTION'
      ? { ...row, severity: 'HIGH_ATTENTION' }
      : row,
  );
}
