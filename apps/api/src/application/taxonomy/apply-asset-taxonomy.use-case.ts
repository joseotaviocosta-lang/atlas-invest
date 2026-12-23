import { createHash } from 'node:crypto';
import { Inject, Injectable, ForbiddenException, BadRequestException } from '@nestjs/common';
import type { IAssetTaxonomyClassificationRepository } from '@atlas/database';
import { ASSET_TAXONOMY_CLASSIFICATION_REPOSITORY } from '../../database/tokens';

export interface TaxonomyManifestProposal {
  readonly assetId: string;
  readonly ticker: string;
  readonly dimension: string;
  readonly value: string;
  readonly effectiveFrom: string | null;
}

export interface TaxonomyManifest {
  readonly proposals: readonly TaxonomyManifestProposal[];
}

export function computeTaxonomyManifestSha256(manifest: TaxonomyManifest): string {
  const canonical = [...manifest.proposals]
    .map((p) => `${p.assetId}|${p.dimension}|${p.value}|${p.effectiveFrom ?? ''}`)
    .sort()
    .join('\n');
  return createHash('sha256').update(canonical).digest('hex');
}

export function taxonomyRecordFingerprint(
  proposal: TaxonomyManifestProposal,
  manifestSha256: string,
): string {
  return createHash('sha256')
    .update(`${proposal.assetId}|${proposal.dimension}|${proposal.value}|${proposal.effectiveFrom ?? ''}|${manifestSha256}`)
    .digest('hex')
    .slice(0, 64);
}

/**
 * APP-26H-R2-R1 — controlled nominal taxonomy application service.
 * NOT exposed via HTTP in R1-A. Fail-closed positive-identity guard:
 * env authorization + database + cluster + schema + manifest hash + scope.
 * assets.type (fiscal identity) is never touched.
 */
@Injectable()
export class ApplyAssetTaxonomyUseCase {
  constructor(
    @Inject(ASSET_TAXONOMY_CLASSIFICATION_REPOSITORY)
    private readonly taxonomyRepo: IAssetTaxonomyClassificationRepository,
  ) {}

  async execute(params: {
    readonly manifest: TaxonomyManifest;
    readonly manifestSha256: string;
    readonly expectedDatabase: string;
    readonly expectedClusterId: string;
    readonly expectedSchemaVersion: number;
  }): Promise<{
    readonly outcomes: readonly { assetId: string; dimension: string; outcome: string }[];
    readonly manifestSha256: string;
  }> {
    if (process.env.ATLAS_TAXONOMY_WRITE_AUTHORIZED !== 'true') {
      throw new ForbiddenException({
        message: 'Aplicação de taxonomia não autorizada neste ambiente.',
        code: 'TAXONOMY.WRITE_NOT_AUTHORIZED',
      });
    }
    const computed = computeTaxonomyManifestSha256(params.manifest);
    if (computed !== params.manifestSha256) {
      throw new BadRequestException({
        message: 'Manifesto taxonômico divergente do hash autorizado.',
        code: 'TAXONOMY.MANIFEST_MISMATCH',
      });
    }
    const identity = await this.taxonomyRepo.getIdentity();
    if (identity.database !== params.expectedDatabase) {
      throw new ForbiddenException({
        message: `Banco divergente do autorizado: ${identity.database}`,
        code: 'TAXONOMY.DATABASE_MISMATCH',
      });
    }
    if (identity.clusterId !== params.expectedClusterId) {
      throw new ForbiddenException({
        message: 'Cluster divergente do autorizado.',
        code: 'TAXONOMY.CLUSTER_MISMATCH',
      });
    }
    if (identity.schemaVersion !== params.expectedSchemaVersion) {
      throw new ForbiddenException({
        message: `Schema divergente do esperado: ${identity.schemaVersion}`,
        code: 'TAXONOMY.SCHEMA_MISMATCH',
      });
    }
    const records = params.manifest.proposals.map((p) => ({
      assetId: p.assetId,
      dimension: p.dimension,
      value: p.value,
      effectiveFrom: p.effectiveFrom,
      fingerprint: taxonomyRecordFingerprint(p, computed),
    }));
    const outcomes = await this.taxonomyRepo.applyManifestSuperseding(records);
    return { outcomes, manifestSha256: computed };
  }
}
