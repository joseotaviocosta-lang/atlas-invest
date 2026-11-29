import { Prisma, PrismaClient } from '@prisma/client';

/**
 * APP-24D — attention signals (append-only events with interaction state).
 * Never touches financial tables.
 */

export interface AttentionSignalInput {
  userId: string;
  portfolioId: string | null;
  assetId: string | null;
  type: string;
  severity: string;
  title: string;
  summary: string;
  sourceType: string;
  sourceEventId: string;
  dedupKey: string;
  occurredAt: Date;
  modelVersion: string | null;
  metadata: Record<string, unknown> | null;
}

export interface AttentionSignalRow {
  id: string;
  userId: string;
  portfolioId: string | null;
  assetId: string | null;
  type: string;
  severity: string;
  title: string;
  summary: string;
  sourceType: string;
  sourceEventId: string;
  occurredAt: string;
  createdAt: string;
  seenAt: string | null;
  dismissedAt: string | null;
  modelVersion: string | null;
  metadata: Record<string, unknown> | null;
}

export interface AttentionSignalQuery {
  userId: string;
  portfolioId?: string;
  unread?: boolean;
  assetId?: string;
  type?: string;
  excludeAssetIds?: readonly string[];
  excludeTypes?: readonly string[];
  limit?: number;
}

export interface IAttentionSignalRepository {
  appendMany(inputs: readonly AttentionSignalInput[]): Promise<number>;
  list(query: AttentionSignalQuery): Promise<AttentionSignalRow[]>;
  countUnread(
    userId: string,
    options?: { portfolioId?: string; excludeAssetIds?: readonly string[]; excludeTypes?: readonly string[] },
  ): Promise<number>;
  markSeen(id: string, userId: string, at: Date): Promise<boolean>;
  dismiss(id: string, userId: string, at: Date): Promise<boolean>;
  listRecentForAssets(
    portfolioId: string,
    assetIds: readonly string[],
    before: Date,
    take?: number,
  ): Promise<Map<string, AttentionSignalRow>>;
}

export class AttentionSignalRepository implements IAttentionSignalRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private map(row: {
    id: string;
    userId: string;
    portfolioId: string | null;
    assetId: string | null;
    type: string;
    severity: string;
    title: string;
    summary: string;
    sourceType: string;
    sourceEventId: string;
    occurredAt: Date;
    createdAt: Date;
    seenAt: Date | null;
    dismissedAt: Date | null;
    modelVersion: string | null;
    metadata: Prisma.JsonValue | null;
  }): AttentionSignalRow {
    return {
      id: row.id,
      userId: row.userId,
      portfolioId: row.portfolioId,
      assetId: row.assetId,
      type: row.type,
      severity: row.severity,
      title: row.title,
      summary: row.summary,
      sourceType: row.sourceType,
      sourceEventId: row.sourceEventId,
      occurredAt: row.occurredAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
      seenAt: row.seenAt ? row.seenAt.toISOString() : null,
      dismissedAt: row.dismissedAt ? row.dismissedAt.toISOString() : null,
      modelVersion: row.modelVersion,
      metadata: (row.metadata as Record<string, unknown> | null) ?? null,
    };
  }

  async appendMany(inputs: readonly AttentionSignalInput[]): Promise<number> {
    if (inputs.length === 0) return 0;
    const result = await this.prisma.attentionSignalRecord.createMany({
      data: inputs.map((input) => ({
        userId: input.userId,
        portfolioId: input.portfolioId,
        assetId: input.assetId,
        type: input.type,
        severity: input.severity,
        title: input.title,
        summary: input.summary,
        sourceType: input.sourceType,
        sourceEventId: input.sourceEventId,
        dedupKey: input.dedupKey,
        occurredAt: input.occurredAt,
        modelVersion: input.modelVersion,
        metadata: input.metadata ? (input.metadata as Prisma.InputJsonValue) : Prisma.DbNull,
      })),
      skipDuplicates: true,
    });
    return result.count;
  }

  async list(query: AttentionSignalQuery): Promise<AttentionSignalRow[]> {
    const rows = await this.prisma.attentionSignalRecord.findMany({
      where: {
        userId: query.userId,
        ...(query.portfolioId ? { portfolioId: query.portfolioId } : {}),
        ...(query.assetId ? { assetId: query.assetId } : {}),
        ...(query.type ? { type: query.type } : {}),
        ...(query.excludeAssetIds && query.excludeAssetIds.length > 0
          ? { assetId: { notIn: [...query.excludeAssetIds] } }
          : {}),
        ...(query.excludeTypes && query.excludeTypes.length > 0
          ? { type: { notIn: [...query.excludeTypes] } }
          : {}),
        ...(query.unread ? { seenAt: null, dismissedAt: null } : {}),
        dismissedAt: null,
      },
      orderBy: { occurredAt: 'desc' },
      take: Math.min(Math.max(query.limit ?? 50, 1), 100),
    });
    return rows.map((row) => this.map(row));
  }

  async countUnread(
    userId: string,
    options: { portfolioId?: string; excludeAssetIds?: readonly string[]; excludeTypes?: readonly string[] } = {},
  ): Promise<number> {
    return this.prisma.attentionSignalRecord.count({
      where: {
        userId,
        seenAt: null,
        dismissedAt: null,
        ...(options.portfolioId ? { portfolioId: options.portfolioId } : {}),
        ...(options.excludeAssetIds && options.excludeAssetIds.length > 0
          ? { assetId: { notIn: [...options.excludeAssetIds] } }
          : {}),
        ...(options.excludeTypes && options.excludeTypes.length > 0
          ? { type: { notIn: [...options.excludeTypes] } }
          : {}),
      },
    });
  }

  async markSeen(id: string, userId: string, at: Date): Promise<boolean> {
    const result = await this.prisma.attentionSignalRecord.updateMany({
      where: { id, userId, seenAt: null },
      data: { seenAt: at },
    });
    return result.count > 0;
  }

  async dismiss(id: string, userId: string, at: Date): Promise<boolean> {
    const result = await this.prisma.attentionSignalRecord.updateMany({
      where: { id, userId },
      data: { dismissedAt: at },
    });
    return result.count > 0;
  }

  async listRecentForAssets(
    portfolioId: string,
    assetIds: readonly string[],
    before: Date,
    take = 400,
  ): Promise<Map<string, AttentionSignalRow>> {
    if (assetIds.length === 0) return new Map();
    const rows = await this.prisma.attentionSignalRecord.findMany({
      where: {
        portfolioId,
        assetId: { in: [...assetIds] },
        occurredAt: { lt: before },
        dismissedAt: null,
      },
      orderBy: { occurredAt: 'desc' },
      take,
    });
    const latest = new Map<string, AttentionSignalRow>();
    for (const row of rows) {
      const mapped = this.map(row);
      if (mapped.assetId && !latest.has(mapped.assetId)) latest.set(mapped.assetId, mapped);
    }
    return latest;
  }
}
