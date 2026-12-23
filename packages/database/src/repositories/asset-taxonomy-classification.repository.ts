import { PrismaClient } from '@prisma/client';
import {
  AssetTaxonomyApplyRecord,
  AssetTaxonomyClassificationRow,
  AssetTaxonomyApplyOutcome,
  IAssetTaxonomyClassificationRepository,
} from './interfaces';

/**
 * APP-26H-R2-R1 — Prisma repository for versioned analytical taxonomy
 * classifications. applyManifest executes supersede+insert for the whole
 * manifest in ONE transaction; a conflict (different ACTIVE value) aborts
 * the entire manifest without partial writes.
 */
export class PrismaAssetTaxonomyClassificationRepository implements IAssetTaxonomyClassificationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private mapRow(row: {
    id: string;
    assetId: string;
    dimension: string;
    value: string;
    state: string;
    effectiveFrom: Date | null;
    fingerprint: string;
    supersedesId: string | null;
    createdAt: Date;
  }): AssetTaxonomyClassificationRow {
    return {
      id: row.id,
      assetId: row.assetId,
      dimension: row.dimension,
      value: row.value,
      state: row.state,
      effectiveFrom: row.effectiveFrom
        ? `${row.effectiveFrom.getUTCFullYear()}-${String(row.effectiveFrom.getUTCMonth() + 1).padStart(2, '0')}-${String(row.effectiveFrom.getUTCDate()).padStart(2, '0')}`
        : null,
      fingerprint: row.fingerprint,
      supersedesId: row.supersedesId,
      createdAt: row.createdAt,
    };
  }

  async getIdentity(): Promise<{ database: string; clusterId: string; schemaVersion: number }> {
    const dbRows = await this.prisma.$queryRawUnsafe<{ database: string }[]>(
      'select current_database() as database',
    );
    const clusterRows = await this.prisma.$queryRawUnsafe<{ system_identifier: string }[]>(
      'select system_identifier::text as system_identifier from pg_control_system()',
    );
    const migRows = await this.prisma.$queryRawUnsafe<{ count: bigint }[]>(
      'select count(*)::bigint as count from _prisma_migrations where finished_at is not null',
    );
    return {
      database: dbRows[0]?.database ?? '',
      clusterId: clusterRows[0]?.system_identifier ?? '',
      schemaVersion: Number(migRows[0]?.count ?? 0),
    };
  }

  async findActive(assetIds: readonly string[], dimension?: string): Promise<AssetTaxonomyClassificationRow[]> {
    if (assetIds.length === 0) return [];
    const rows = await this.prisma.assetTaxonomyClassificationRecord.findMany({
      where: { assetId: { in: [...assetIds] }, state: 'ACTIVE', ...(dimension ? { dimension } : {}) },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => this.mapRow(r));
  }

  async listByAsset(assetId: string): Promise<AssetTaxonomyClassificationRow[]> {
    const rows = await this.prisma.assetTaxonomyClassificationRecord.findMany({
      where: { assetId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => this.mapRow(r));
  }

  async applyManifest(
    records: readonly AssetTaxonomyApplyRecord[],
  ): Promise<{ assetId: string; dimension: string; outcome: AssetTaxonomyApplyOutcome }[]> {
    return this.prisma.$transaction(async (tx) => {
      const outcomes: { assetId: string; dimension: string; outcome: AssetTaxonomyApplyOutcome }[] = [];
      for (const rec of records) {
        const active = await tx.assetTaxonomyClassificationRecord.findFirst({
          where: { assetId: rec.assetId, dimension: rec.dimension, state: 'ACTIVE' },
        });
        if (active) {
          if (active.value === rec.value && active.fingerprint === rec.fingerprint) {
            outcomes.push({ assetId: rec.assetId, dimension: rec.dimension, outcome: 'IDEMPOTENT' });
            continue;
          }
          throw new Error(
            `TAXONOMY_CONFLICT:${rec.assetId}:${rec.dimension}:active=${active.value}:requested=${rec.value}`,
          );
        }
        await tx.assetTaxonomyClassificationRecord.create({
          data: {
            assetId: rec.assetId,
            dimension: rec.dimension,
            value: rec.value,
            state: 'ACTIVE',
            effectiveFrom: rec.effectiveFrom ? new Date(`${rec.effectiveFrom}T00:00:00Z`) : null,
            fingerprint: rec.fingerprint,
          },
        });
        outcomes.push({ assetId: rec.assetId, dimension: rec.dimension, outcome: 'APPLIED' });
      }
      return outcomes;
    });
  }

  /**
   * Superseding variant used by the controlled-application service: marks the
   * current ACTIVE as SUPERSEDED and inserts the new ACTIVE in the same
   * transaction, preserving history. Same value+fingerprint stays IDEMPOTENT.
   */
  async applyManifestSuperseding(
    records: readonly AssetTaxonomyApplyRecord[],
  ): Promise<{ assetId: string; dimension: string; outcome: AssetTaxonomyApplyOutcome }[]> {
    return this.prisma.$transaction(async (tx) => {
      const outcomes: { assetId: string; dimension: string; outcome: AssetTaxonomyApplyOutcome }[] = [];
      for (const rec of records) {
        const active = await tx.assetTaxonomyClassificationRecord.findFirst({
          where: { assetId: rec.assetId, dimension: rec.dimension, state: 'ACTIVE' },
        });
        if (active && active.value === rec.value && active.fingerprint === rec.fingerprint) {
          outcomes.push({ assetId: rec.assetId, dimension: rec.dimension, outcome: 'IDEMPOTENT' });
          continue;
        }
        if (active) {
          await tx.assetTaxonomyClassificationRecord.update({
            where: { id: active.id },
            data: { state: 'SUPERSEDED' },
          });
        }
        await tx.assetTaxonomyClassificationRecord.create({
          data: {
            assetId: rec.assetId,
            dimension: rec.dimension,
            value: rec.value,
            state: 'ACTIVE',
            effectiveFrom: rec.effectiveFrom ? new Date(`${rec.effectiveFrom}T00:00:00Z`) : null,
            fingerprint: rec.fingerprint,
            supersedesId: active?.id ?? null,
          },
        });
        outcomes.push({ assetId: rec.assetId, dimension: rec.dimension, outcome: 'APPLIED' });
      }
      return outcomes;
    });
  }
}
