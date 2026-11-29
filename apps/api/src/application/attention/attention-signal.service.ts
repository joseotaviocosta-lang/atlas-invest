import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import type {
  AttentionPreferences,
  AttentionSignalInput,
  AttentionSignalRow,
  IAssetRepository,
  IAttentionPreferenceRepository,
  IAttentionSignalRepository,
  IWatchlistRepository,
  RadarSnapshotRow,
} from '@atlas/database';
import {
  ASSET_REPOSITORY,
  ATTENTION_PREFERENCE_REPOSITORY,
  ATTENTION_SIGNAL_REPOSITORY,
  WATCHLIST_REPOSITORY,
} from '../../database/tokens';

/**
 * APP-24D — attention signal generation rules (server-side, deterministic).
 *
 * Signals describe changes, never recommendations. They are generated from
 * persisted snapshots/news on explicit analysis; opening Today or the bell
 * never generates or calls providers.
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

/** Pure rules for score delta + highlight transitions (model-version aware). */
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

/** Pure rules for PRIMARY news signals (per canonical event + asset). */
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

@Injectable()
export class AttentionSignalService {
  constructor(
    @Optional()
    @Inject(ATTENTION_SIGNAL_REPOSITORY)
    private readonly repository?: IAttentionSignalRepository,
    @Optional()
    @Inject(ATTENTION_PREFERENCE_REPOSITORY)
    private readonly preferences?: IAttentionPreferenceRepository,
    @Optional()
    @Inject(WATCHLIST_REPOSITORY)
    private readonly watchlist?: IWatchlistRepository,
    @Optional()
    @Inject(ASSET_REPOSITORY)
    private readonly assets?: IAssetRepository,
  ) {}

  async getPreferences(userId: string): Promise<AttentionPreferences> {
    return this.preferences
      ? this.preferences.get(userId)
      : {
          scoreChangeEnabled: true,
          highlightEnabled: true,
          importantNewsEnabled: true,
          externalDiscoveryEnabled: true,
          watchlistPriorityEnabled: true,
          scoreSensitivity: 'STANDARD',
        };
  }

  async updatePreferences(userId: string, prefs: AttentionPreferences): Promise<AttentionPreferences> {
    if (!this.preferences) return prefs;
    return this.preferences.upsert(userId, prefs);
  }

  async muteAsset(userId: string, assetId: string): Promise<void> {
    if (this.assets) {
      const asset = await this.assets.findById(assetId);
      if (!asset) {
        throw new NotFoundException({ message: 'Asset not found', code: 'ATTENTION.ASSET_NOT_FOUND' });
      }
    }
    if (this.preferences) await this.preferences.mute(userId, assetId);
  }

  async unmuteAsset(userId: string, assetId: string): Promise<void> {
    if (this.preferences) await this.preferences.unmute(userId, assetId);
  }

  async listMutedAssetIds(userId: string): Promise<string[]> {
    return this.preferences ? this.preferences.listMutedAssetIds(userId) : [];
  }

  async sensitivityThreshold(userId: string): Promise<number> {
    const prefs = await this.getPreferences(userId);
    return prefs.scoreSensitivity === 'CONSERVATIVE'
      ? 10
      : prefs.scoreSensitivity === 'SENSITIVE'
        ? 3
        : 5;
  }

  buildInputs(params: {
    userId: string;
    portfolioId: string;
    analyzedAt: Date;
    modelVersion: string;
    items: readonly RadarLikeItem[];
    previousByAsset: ReadonlyMap<string, RadarSnapshotRow>;
    scope: 'OWNED' | 'EXTERNAL';
    scoreThreshold?: number;
  }): AttentionSignalInput[] {
    const inputs: AttentionSignalInput[] = [];
    const analysisKey = params.analyzedAt.toISOString();
    for (const item of params.items) {
      const previous = params.previousByAsset.get(item.assetId);
      for (const signal of scoreSignalsFor(item, previous, params.modelVersion, params.scoreThreshold)) {
        inputs.push({
          userId: params.userId,
          portfolioId: params.portfolioId,
          assetId: item.assetId,
          type: signal.type,
          severity: signal.severity,
          title: signal.title.slice(0, 300),
          summary: signal.summary.slice(0, 600),
          sourceType: 'RADAR_SNAPSHOT',
          sourceEventId: analysisKey,
          dedupKey: `${signal.type}:${item.assetId}:${analysisKey}`.slice(0, 200),
          occurredAt: params.analyzedAt,
          modelVersion: params.modelVersion,
          metadata: { delta: signal.delta ?? null, scope: params.scope },
        });
      }
      for (const news of newsSignalsFor(item)) {
        inputs.push({
          userId: params.userId,
          portfolioId: params.portfolioId,
          assetId: item.assetId,
          type: 'IMPORTANT_NEWS',
          severity: params.scope === 'OWNED' ? 'ATTENTION' : 'INFO',
          title: news.title.slice(0, 300),
          summary: news.summary,
          sourceType: 'NEWS',
          sourceEventId: news.canonicalEventId,
          dedupKey: `news:${news.canonicalEventId}:${item.assetId}`.slice(0, 200),
          occurredAt: params.analyzedAt,
          modelVersion: params.modelVersion,
          metadata: { canonicalEventId: news.canonicalEventId, scope: params.scope },
        });
      }
      if (params.scope === 'EXTERNAL' && !previous) {
        inputs.push({
          userId: params.userId,
          portfolioId: params.portfolioId,
          assetId: item.assetId,
          type: 'EXTERNAL_DISCOVERY',
          severity: 'ATTENTION',
          title: `Novo ativo externo elegível no Radar: ${item.ticker}`,
          summary: `${item.name} entrou na cobertura elegível do Radar.`,
          sourceType: 'MARKET_INSTRUMENT',
          sourceEventId: item.assetId,
          dedupKey: `external:${item.assetId}`.slice(0, 200),
          occurredAt: params.analyzedAt,
          modelVersion: params.modelVersion,
          metadata: { scope: 'EXTERNAL' },
        });
      }
    }
    return inputs;
  }

  private async deliveryFilters(userId: string): Promise<{
    excludeAssetIds: string[];
    excludeTypes: string[];
    watchedAssetIds: Set<string>;
    prefs: AttentionPreferences;
  }> {
    const prefs = await this.getPreferences(userId);
    const muted = this.preferences ? await this.preferences.listMutedAssetIds(userId) : [];
    const watched = this.watchlist
      ? new Set((await this.watchlist.listByUser(userId)).map((item) => item.assetId))
      : new Set<string>();
    const excludeTypes: string[] = [];
    if (!prefs.scoreChangeEnabled) excludeTypes.push('RADAR_SCORE_CHANGE');
    if (!prefs.highlightEnabled) {
      excludeTypes.push('RADAR_ENTERED_HIGHLIGHT', 'RADAR_LEFT_HIGHLIGHT');
    }
    if (!prefs.importantNewsEnabled) excludeTypes.push('IMPORTANT_NEWS');
    if (!prefs.externalDiscoveryEnabled) excludeTypes.push('EXTERNAL_DISCOVERY');
    return { excludeAssetIds: muted, excludeTypes, watchedAssetIds: watched, prefs };
  }

  async list(params: {
    userId: string;
    portfolioId?: string;
    unread?: boolean;
    assetId?: string;
    type?: string;
    limit?: number;
  }): Promise<AttentionSignalRow[]> {
    if (!this.repository) return [];
    const filters = await this.deliveryFilters(params.userId);
    const rows = await this.repository.list({
      ...params,
      excludeAssetIds: filters.excludeAssetIds,
      excludeTypes: filters.excludeTypes,
    });
    if (!filters.prefs.watchlistPriorityEnabled || filters.watchedAssetIds.size === 0) return rows;
    return rows.map((row) =>
      row.assetId && filters.watchedAssetIds.has(row.assetId)
        ? { ...row, severity: row.severity === 'ATTENTION' ? 'HIGH_ATTENTION' : row.severity }
        : row,
    );
  }

  async countUnread(userId: string, portfolioId?: string): Promise<number> {
    if (!this.repository) return 0;
    const filters = await this.deliveryFilters(userId);
    return this.repository.countUnread(userId, {
      portfolioId,
      excludeAssetIds: filters.excludeAssetIds,
      excludeTypes: filters.excludeTypes,
    });
  }

  async markSeen(id: string, userId: string): Promise<void> {
    if (!this.repository) throw new NotFoundException({ message: 'Signal not found', code: 'ATTENTION.NOT_FOUND' });
    const ok = await this.repository.markSeen(id, userId, new Date());
    if (!ok) {
      // Already seen is idempotent success; a foreign/missing id is 404.
      const existing = await this.repository.list({ userId, limit: 100 });
      if (!existing.some((row) => row.id === id)) {
        throw new NotFoundException({ message: 'Signal not found', code: 'ATTENTION.NOT_FOUND' });
      }
    }
  }

  async dismiss(id: string, userId: string): Promise<void> {
    if (!this.repository) throw new NotFoundException({ message: 'Signal not found', code: 'ATTENTION.NOT_FOUND' });
    const ok = await this.repository.dismiss(id, userId, new Date());
    if (!ok) {
      throw new NotFoundException({ message: 'Signal not found', code: 'ATTENTION.NOT_FOUND' });
    }
  }

  async persist(inputs: readonly AttentionSignalInput[]): Promise<number> {
    if (!this.repository || inputs.length === 0) return 0;
    try {
      return await this.repository.appendMany(inputs);
    } catch {
      return 0; // fail-open: alerts never break analysis
    }
  }
}
