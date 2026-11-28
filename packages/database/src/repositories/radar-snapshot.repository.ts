import { Prisma, PrismaClient } from '@prisma/client';

/**
 * APP-24B — append-only Radar signal snapshots.
 *
 * Written only on an explicit analysis (manual Radar refresh), never on read.
 * No financial meaning: a snapshot records what the explainability engine
 * produced at that moment, with its model version.
 */

export interface RadarSnapshotInput {
  portfolioId: string;
  assetId: string;
  analyzedAt: Date;
  score: string;
  confidence: string;
  scope: 'OWNED' | 'EXTERNAL';
  marketScore: string | null;
  rankPosition: number | null;
  modelVersion: string;
  factors: Record<string, unknown> | null;
}

export interface RadarSnapshotRow {
  id: string;
  portfolioId: string;
  assetId: string;
  analyzedAt: string;
  score: string;
  confidence: string;
  scope: string;
  marketScore: string | null;
  rankPosition: number | null;
  modelVersion: string;
  factors: Record<string, unknown> | null;
}

export interface IRadarSnapshotRepository {
  appendMany(inputs: readonly RadarSnapshotInput[]): Promise<number>;
  listForAsset(portfolioId: string, assetId: string, limit: number): Promise<RadarSnapshotRow[]>;
}

export class RadarSnapshotRepository implements IRadarSnapshotRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async appendMany(inputs: readonly RadarSnapshotInput[]): Promise<number> {
    if (inputs.length === 0) return 0;
    const result = await this.prisma.radarSnapshotRecord.createMany({
      data: inputs.map((input) => ({
        portfolioId: input.portfolioId,
        assetId: input.assetId,
        analyzedAt: input.analyzedAt,
        score: new Prisma.Decimal(input.score),
        confidence: input.confidence,
        scope: input.scope,
        marketScore: input.marketScore ? new Prisma.Decimal(input.marketScore) : null,
        rankPosition: input.rankPosition,
        modelVersion: input.modelVersion,
        factors: input.factors ? (input.factors as Prisma.InputJsonValue) : Prisma.DbNull,
      })),
      skipDuplicates: true,
    });
    return result.count;
  }

  async listForAsset(
    portfolioId: string,
    assetId: string,
    limit: number,
  ): Promise<RadarSnapshotRow[]> {
    const rows = await this.prisma.radarSnapshotRecord.findMany({
      where: { portfolioId, assetId },
      orderBy: { analyzedAt: 'desc' },
      take: limit,
    });
    return rows
      .map((row) => ({
        id: row.id,
        portfolioId: row.portfolioId,
        assetId: row.assetId,
        analyzedAt: row.analyzedAt.toISOString(),
        score: row.score.toString(),
        confidence: row.confidence,
        scope: row.scope,
        marketScore: row.marketScore ? row.marketScore.toString() : null,
        rankPosition: row.rankPosition,
        modelVersion: row.modelVersion,
        factors: (row.factors as Record<string, unknown> | null) ?? null,
      }))
      .reverse();
  }
}
