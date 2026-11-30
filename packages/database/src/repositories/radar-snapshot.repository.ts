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
  listRecentByAssets(
    portfolioId: string,
    assetIds: readonly string[],
    before: Date,
    take?: number,
  ): Promise<Map<string, RadarSnapshotRow>>;
  /**
   * APP-24B-R3 — latest two snapshots per asset in one query (window function).
   * Never one query per asset; used by the screener delta read model.
   */
  listLatestPairsByAssets(
    portfolioId: string,
    assetIds: readonly string[],
    before: Date,
  ): Promise<Map<string, { latest: RadarSnapshotRow; previous: RadarSnapshotRow | null }>>;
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

  async listRecentByAssets(
    portfolioId: string,
    assetIds: readonly string[],
    before: Date,
    take = 400,
  ): Promise<Map<string, RadarSnapshotRow>> {
    if (assetIds.length === 0) return new Map();
    const rows = await this.prisma.radarSnapshotRecord.findMany({
      where: { portfolioId, assetId: { in: [...assetIds] }, analyzedAt: { lt: before } },
      orderBy: { analyzedAt: 'desc' },
      take,
    });
    const latest = new Map<string, RadarSnapshotRow>();
    for (const row of rows) {
      if (!latest.has(row.assetId)) {
        latest.set(row.assetId, {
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
        });
      }
    }
    return latest;
  }

  async listLatestPairsByAssets(
    portfolioId: string,
    assetIds: readonly string[],
    before: Date,
  ): Promise<Map<string, { latest: RadarSnapshotRow; previous: RadarSnapshotRow | null }>> {
    if (assetIds.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        portfolio_id: string;
        asset_id: string;
        analyzed_at: Date;
        score: Prisma.Decimal;
        confidence: string;
        scope: string;
        market_score: Prisma.Decimal | null;
        rank_position: number | null;
        model_version: string;
        factors: unknown;
      }>
    >(
      Prisma.sql`
        SELECT ranked.id, ranked.portfolio_id, ranked.asset_id, ranked.analyzed_at,
               ranked.score, ranked.confidence, ranked.scope, ranked.market_score,
               ranked.rank_position, ranked.model_version, ranked.factors
        FROM (
          SELECT rs.*, ROW_NUMBER() OVER (PARTITION BY rs.asset_id ORDER BY rs.analyzed_at DESC) AS rn
          FROM radar_snapshots rs
          WHERE rs.portfolio_id = ${portfolioId}::uuid
            AND rs.asset_id IN (${Prisma.join(assetIds.map((id) => Prisma.sql`${id}::uuid`))})
            AND rs.analyzed_at < ${before}
        ) ranked
        WHERE ranked.rn <= 2
        ORDER BY ranked.asset_id ASC, ranked.analyzed_at DESC
      `,
    );
    const pairs = new Map<
      string,
      { latest: RadarSnapshotRow; previous: RadarSnapshotRow | null }
    >();
    for (const row of rows) {
      const mapped: RadarSnapshotRow = {
        id: row.id,
        portfolioId: row.portfolio_id,
        assetId: row.asset_id,
        analyzedAt: row.analyzed_at.toISOString(),
        score: row.score.toString(),
        confidence: row.confidence,
        scope: row.scope,
        marketScore: row.market_score ? row.market_score.toString() : null,
        rankPosition: row.rank_position,
        modelVersion: row.model_version,
        factors: (row.factors as Record<string, unknown> | null) ?? null,
      };
      const existing = pairs.get(mapped.assetId);
      if (!existing) pairs.set(mapped.assetId, { latest: mapped, previous: null });
      else if (!existing.previous) existing.previous = mapped;
    }
    return pairs;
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
