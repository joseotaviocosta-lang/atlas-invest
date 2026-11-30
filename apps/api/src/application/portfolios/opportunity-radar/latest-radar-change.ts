import type { RadarSnapshotRow } from '@atlas/database';

/**
 * APP-24B-R3 — pure latest market-score delta for the Radar screeners.
 *
 * The delta is computed from the latest two persisted snapshots of the same
 * asset. It only exists when both snapshots share the same model version and
 * both carry a marketScore. No history, incompatible models or a missing
 * market score never become zero.
 */

export type LatestRadarChangeReason =
  'INSUFFICIENT_HISTORY' | 'MODEL_VERSION_MISMATCH' | 'MISSING_MARKET_SCORE';

export interface LatestRadarChange {
  deltaPoints: number | null;
  direction: 'UP' | 'DOWN' | 'FLAT' | null;
  hasComparableHistory: boolean;
  reason: LatestRadarChangeReason | null;
  latestAnalyzedAt: string | null;
  previousAnalyzedAt: string | null;
  modelVersion: string | null;
}

export function computeLatestMarketScoreChange(
  latest: RadarSnapshotRow | null | undefined,
  previous: RadarSnapshotRow | null | undefined,
): LatestRadarChange {
  if (!latest || !previous) {
    return {
      deltaPoints: null,
      direction: null,
      hasComparableHistory: false,
      reason: 'INSUFFICIENT_HISTORY',
      latestAnalyzedAt: latest?.analyzedAt ?? null,
      previousAnalyzedAt: previous?.analyzedAt ?? null,
      modelVersion: latest?.modelVersion ?? null,
    };
  }

  if (latest.modelVersion !== previous.modelVersion) {
    return {
      deltaPoints: null,
      direction: null,
      hasComparableHistory: false,
      reason: 'MODEL_VERSION_MISMATCH',
      latestAnalyzedAt: latest.analyzedAt,
      previousAnalyzedAt: previous.analyzedAt,
      modelVersion: latest.modelVersion,
    };
  }

  const latestScore = latest.marketScore == null ? null : Number(latest.marketScore);
  const previousScore = previous.marketScore == null ? null : Number(previous.marketScore);
  if (latestScore == null || previousScore == null) {
    return {
      deltaPoints: null,
      direction: null,
      hasComparableHistory: false,
      reason: 'MISSING_MARKET_SCORE',
      latestAnalyzedAt: latest.analyzedAt,
      previousAnalyzedAt: previous.analyzedAt,
      modelVersion: latest.modelVersion,
    };
  }

  const deltaPoints = Math.round((latestScore - previousScore) * 100) / 100;
  return {
    deltaPoints,
    direction: deltaPoints > 0 ? 'UP' : deltaPoints < 0 ? 'DOWN' : 'FLAT',
    hasComparableHistory: true,
    reason: null,
    latestAnalyzedAt: latest.analyzedAt,
    previousAnalyzedAt: previous.analyzedAt,
    modelVersion: latest.modelVersion,
  };
}
