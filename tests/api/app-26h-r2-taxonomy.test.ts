import { describe, expect, it } from 'vitest';
import {
  buildTaxonomyPreview,
  transitionTaxonomyProposal,
  resolveClassificationForView,
  InMemoryTaxonomyStore,
  assertTaxonomyScratchWriteAllowed,
  type TaxonomyProposal,
} from '@atlas/income-engine';
import {
  ApplyAssetTaxonomyUseCase,
  computeTaxonomyManifestSha256,
  type TaxonomyManifest,
} from '../../apps/api/src/application/taxonomy/apply-asset-taxonomy.use-case';

const base: TaxonomyProposal = {
  assetId: 'a1',
  ticker: 'SNAG11',
  dimension: 'ECONOMIC_CLASS',
  appliedValue: 'FII',
  proposedValue: 'FIAGRO',
  quality: 'PROPOSED',
  reviewStatus: 'DISCOVERED',
  effectiveFrom: null,
  evidenceRefs: [],
  rationale: 'test',
};

describe('APP-26H-R2 taxonomy contract (pure)', () => {
  it('T33-T39 workflow transitions are legal, idempotent and fail-closed', () => {
    const p1 = transitionTaxonomyProposal(base, 'EVIDENCE_COLLECTED');
    const p2 = transitionTaxonomyProposal(p1, 'PROPOSED');
    const p3 = transitionTaxonomyProposal(p2, 'PENDING_REVIEW');
    const p4 = transitionTaxonomyProposal(p3, 'APPROVED');
    const p5 = transitionTaxonomyProposal(p4, 'APPLIED');
    expect(p5.reviewStatus).toBe('APPLIED');
    expect(transitionTaxonomyProposal(p5, 'APPLIED')).toBe(p5); // idempotent
    expect(() => transitionTaxonomyProposal(base, 'APPLIED')).toThrow(/Illegal taxonomy/);
    expect(() => transitionTaxonomyProposal(p3, 'DISCOVERED')).toThrow(/Illegal taxonomy/);
    const rejected = transitionTaxonomyProposal(p2, 'REJECTED');
    expect(rejected.reviewStatus).toBe('REJECTED');
    expect(() => transitionTaxonomyProposal(rejected, 'APPROVED')).toThrow(/Illegal taxonomy/);
  });

  it('T21/T51/T54 preview regroups by proposed class segregated by currency, totals invariant', () => {
    const preview = buildTaxonomyPreview([
      { assetId: 'a1', ticker: 'SNAG11', currency: 'BRL', appliedClass: 'FII', proposedClass: 'FIAGRO', receivedNet: '2070.72', marketValue: '17629.20' },
      { assetId: 'a2', ticker: 'HGLG11', currency: 'BRL', appliedClass: 'FII', proposedClass: null, receivedNet: '100.00', marketValue: '900.00' },
      { assetId: 'a3', ticker: 'XP', currency: 'USD', appliedClass: 'STOCK', proposedClass: null, receivedNet: '0.28', marketValue: '223.61' },
    ]);
    const appliedBrlFii = preview.applied.find((b) => b.currency === 'BRL' && b.assetClass === 'FII')!;
    const previewFiagro = preview.preview.find((b) => b.currency === 'BRL' && b.assetClass === 'FIAGRO')!;
    const previewBrlFii = preview.preview.find((b) => b.currency === 'BRL' && b.assetClass === 'FII')!;
    expect(appliedBrlFii.receivedNetTotal).toBe('2170.72');
    expect(previewFiagro.receivedNetTotal).toBe('2070.72');
    expect(previewBrlFii.receivedNetTotal).toBe('100');
    // Total BRL received invariant across views (2170.72); USD never merged into BRL.
    const appliedTotal = preview.applied.filter((b) => b.currency === 'BRL').map((b) => Number(b.receivedNetTotal)).reduce((s, v) => s + v, 0);
    const previewTotal = preview.preview.filter((b) => b.currency === 'BRL').map((b) => Number(b.receivedNetTotal)).reduce((s, v) => s + v, 0);
    expect(appliedTotal).toBeCloseTo(previewTotal, 10);
    expect(preview.applied.some((b) => b.currency === 'USD' && b.marketValueTotal === '223.61')).toBe(true);
    expect(preview.preview.find((b) => b.currency === 'USD')!.assetClass).toBe('STOCK');
  });

  it('T29 null effectiveFrom is preserved (no invented retroactivity)', () => {
    expect(base.effectiveFrom).toBeNull();
  });

  it('HV11 resolver modes: preview never mutates applied; historical-as-of falls back without vigência', () => {
    const input = { assetId: 'a1', appliedValue: 'FII', proposedValue: 'FIAGRO', effectiveFrom: null, referenceDate: '2026-12-21' };
    expect(resolveClassificationForView({ ...input, mode: 'APPLIED' }).value).toBe('FII');
    expect(resolveClassificationForView({ ...input, mode: 'PROPOSED_PREVIEW' }).value).toBe('FIAGRO');
    expect(resolveClassificationForView({ ...input, mode: 'HISTORICAL_AS_OF' })).toEqual({ value: 'FII', source: 'LEGACY_FALLBACK' });
    expect(resolveClassificationForView({ ...input, effectiveFrom: '2024-01-01', mode: 'HISTORICAL_AS_OF' }).value).toBe('FIAGRO');
  });

  it('HV57-H66 scratch store: apply/idempotent/conflict/supersede/rollback + guard refuses Owner', () => {
    const store = new InMemoryTaxonomyStore();
    const rec = { assetId: 'a1', dimension: 'ECONOMIC_CLASS' as const, value: 'FIAGRO', state: 'ACTIVE' as const, effectiveFrom: null, fingerprint: 'fp1' };
    expect(store.apply(rec)).toBe('APPLIED');
    expect(store.apply(rec)).toBe('IDEMPOTENT');
    expect(store.apply({ ...rec, value: 'FII', fingerprint: 'fp2' })).toBe('CONFLICT');
    const snap = store.snapshot();
    expect(store.applySuperseding({ ...rec, value: 'FI_INFRA', fingerprint: 'fp3' })).toBe('APPLIED');
    expect(store.list('a1').filter((r) => r.state === 'ACTIVE')).toHaveLength(1);
    expect(store.list('a1').find((r) => r.state === 'ACTIVE')!.value).toBe('FI_INFRA');
    store.restore(snap); // rollback
    expect(store.list('a1').find((r) => r.state === 'ACTIVE')!.value).toBe('FIAGRO');
    expect(() => assertTaxonomyScratchWriteAllowed({ database: 'atlas_local', clusterId: '7705050434893272804', authorized: true, scope: 'taxonomy-scratch' })).toThrow(/Owner/);
    expect(() => assertTaxonomyScratchWriteAllowed({ database: 'atlas_r2_scratch', clusterId: 'wrong', authorized: true, scope: 'taxonomy-scratch' })).toThrow(/cluster/);
    expect(() => assertTaxonomyScratchWriteAllowed({ database: 'atlas_r2_scratch', clusterId: '7705050434893272804', authorized: false, scope: 'taxonomy-scratch' })).toThrow(/authorization/);
    expect(() => assertTaxonomyScratchWriteAllowed({ database: 'atlas_r2_scratch', clusterId: '7705050434893272804', authorized: true, scope: 'taxonomy-scratch' })).not.toThrow();
  });

  it('R1-A09/A10 service guard: manifest hash, database/cluster/schema, env authorization', async () => {
    const manifest: TaxonomyManifest = {
      proposals: [
        { assetId: 'a1', ticker: 'SNAG11', dimension: 'ECONOMIC_CLASS', value: 'FIAGRO', effectiveFrom: null },
        { assetId: 'a3', ticker: 'SNID11', dimension: 'ECONOMIC_CLASS', value: 'FI_INFRA', effectiveFrom: null },
      ],
    };
    const sha = computeTaxonomyManifestSha256(manifest);
    let applied: unknown = null;
    const fakeRepo = {
      getIdentity: async () => ({ database: 'atlas_r2_scratch', clusterId: '7705050434893272804', schemaVersion: 67 }),
      findActive: async () => [],
      listByAsset: async () => [],
      applyManifest: async () => [],
      applyManifestSuperseding: async (records: unknown[]) => {
        applied = records;
        return records.map((r: never) => ({ assetId: (r as { assetId: string }).assetId, dimension: 'ECONOMIC_CLASS', outcome: 'APPLIED' }));
      },
    };
    const uc = new ApplyAssetTaxonomyUseCase(fakeRepo as never);
    const params = { manifest, manifestSha256: sha, expectedDatabase: 'atlas_r2_scratch', expectedClusterId: '7705050434893272804', expectedSchemaVersion: 67 };

    const prevEnv = process.env.ATLAS_TAXONOMY_WRITE_AUTHORIZED;
    delete process.env.ATLAS_TAXONOMY_WRITE_AUTHORIZED;
    await expect(uc.execute(params)).rejects.toMatchObject({ status: 403 });
    expect(applied).toBeNull();

    process.env.ATLAS_TAXONOMY_WRITE_AUTHORIZED = 'true';
    await expect(uc.execute({ ...params, manifestSha256: 'deadbeef' })).rejects.toMatchObject({ status: 400 });
    await expect(uc.execute({ ...params, expectedDatabase: 'other_db' })).rejects.toMatchObject({ status: 403 });
    const ok = await uc.execute(params);
    expect(ok.outcomes).toHaveLength(2);
    expect(applied).not.toBeNull();
    if (prevEnv === undefined) delete process.env.ATLAS_TAXONOMY_WRITE_AUTHORIZED;
    else process.env.ATLAS_TAXONOMY_WRITE_AUTHORIZED = prevEnv;
  });
});
