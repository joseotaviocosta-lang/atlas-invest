import { PrismaClient } from '@prisma/client';

/**
 * APP-24D-R1 — attention preferences + per-asset mutes.
 * Preferences affect delivery/visibility; they never delete signal history.
 */

export type ScoreSensitivity = 'CONSERVATIVE' | 'STANDARD' | 'SENSITIVE';

export interface AttentionPreferences {
  scoreChangeEnabled: boolean;
  highlightEnabled: boolean;
  importantNewsEnabled: boolean;
  externalDiscoveryEnabled: boolean;
  watchlistPriorityEnabled: boolean;
  scoreSensitivity: ScoreSensitivity;
}

export const DEFAULT_ATTENTION_PREFERENCES: AttentionPreferences = {
  scoreChangeEnabled: true,
  highlightEnabled: true,
  importantNewsEnabled: true,
  externalDiscoveryEnabled: true,
  watchlistPriorityEnabled: true,
  scoreSensitivity: 'STANDARD',
};

export interface IAttentionPreferenceRepository {
  get(userId: string): Promise<AttentionPreferences>;
  upsert(userId: string, preferences: AttentionPreferences): Promise<AttentionPreferences>;
  listMutedAssetIds(userId: string): Promise<string[]>;
  mute(userId: string, assetId: string): Promise<void>;
  unmute(userId: string, assetId: string): Promise<boolean>;
}

export class AttentionPreferenceRepository implements IAttentionPreferenceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async get(userId: string): Promise<AttentionPreferences> {
    const row = await this.prisma.attentionPreferenceRecord.findUnique({ where: { userId } });
    if (!row) return { ...DEFAULT_ATTENTION_PREFERENCES };
    return {
      scoreChangeEnabled: row.scoreChangeEnabled,
      highlightEnabled: row.highlightEnabled,
      importantNewsEnabled: row.importantNewsEnabled,
      externalDiscoveryEnabled: row.externalDiscoveryEnabled,
      watchlistPriorityEnabled: row.watchlistPriorityEnabled,
      scoreSensitivity: row.scoreSensitivity as ScoreSensitivity,
    };
  }

  async upsert(userId: string, preferences: AttentionPreferences): Promise<AttentionPreferences> {
    const row = await this.prisma.attentionPreferenceRecord.upsert({
      where: { userId },
      create: { userId, ...preferences },
      update: { ...preferences },
    });
    return {
      scoreChangeEnabled: row.scoreChangeEnabled,
      highlightEnabled: row.highlightEnabled,
      importantNewsEnabled: row.importantNewsEnabled,
      externalDiscoveryEnabled: row.externalDiscoveryEnabled,
      watchlistPriorityEnabled: row.watchlistPriorityEnabled,
      scoreSensitivity: row.scoreSensitivity as ScoreSensitivity,
    };
  }

  async listMutedAssetIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.attentionAssetMuteRecord.findMany({
      where: { userId },
      select: { assetId: true },
    });
    return rows.map((row) => row.assetId);
  }

  async mute(userId: string, assetId: string): Promise<void> {
    await this.prisma.attentionAssetMuteRecord.upsert({
      where: { userId_assetId: { userId, assetId } },
      create: { userId, assetId },
      update: {},
    });
  }

  async unmute(userId: string, assetId: string): Promise<boolean> {
    const result = await this.prisma.attentionAssetMuteRecord.deleteMany({
      where: { userId, assetId },
    });
    return result.count > 0;
  }
}
