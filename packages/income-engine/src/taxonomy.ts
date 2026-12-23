import { Money, type Currency } from '@atlas/domain';

/**
 * APP-26H-R2 — Canonical asset taxonomy contract (pure, deterministic).
 * Dimensions are independent: economic (analytical) class, regulatory
 * category, legal nature, strategy and fiscal classification are NEVER
 * collapsed into one string. Proposals are separate from applied
 * classification; no transition in this module persists anything.
 */
export type TaxonomyDimension =
  | 'ECONOMIC_CLASS'
  | 'REGULATORY_CATEGORY'
  | 'LEGAL_NATURE'
  | 'STRATEGY'
  | 'FISCAL_CLASSIFICATION';

export type TaxonomyQuality =
  | 'LEGACY_CLASSIFICATION'
  | 'AUTHORITATIVE_CONFIRMED'
  | 'CONFIRMED_WITH_LIMITATIONS'
  | 'PROPOSED'
  | 'CONFLICTING_EVIDENCE'
  | 'INSUFFICIENT_EVIDENCE';

export type TaxonomyReviewStatus =
  | 'DISCOVERED'
  | 'EVIDENCE_COLLECTED'
  | 'PROPOSED'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'APPLIED'
  | 'SUPERSEDED';

export interface TaxonomyEvidenceRef {
  readonly sourceId: string;
  readonly sourceType: string;
  readonly entity: string;
  readonly url: string;
  readonly title: string;
  readonly accessedAt: string; // YYYY-MM-DD
  readonly fieldProven: string;
  readonly excerpt: string;
  readonly limitation: string | null;
}

export interface TaxonomyProposal {
  readonly assetId: string;
  readonly ticker: string;
  readonly dimension: TaxonomyDimension;
  readonly appliedValue: string;
  readonly proposedValue: string;
  readonly quality: TaxonomyQuality;
  readonly reviewStatus: TaxonomyReviewStatus;
  /** ISO date when the proposed classification is proven effective; null when unknown (never invented). */
  readonly effectiveFrom: string | null;
  readonly evidenceRefs: readonly TaxonomyEvidenceRef[];
  readonly rationale: string;
}

const TRANSITIONS: Record<TaxonomyReviewStatus, readonly TaxonomyReviewStatus[]> = {
  DISCOVERED: ['EVIDENCE_COLLECTED', 'SUPERSEDED'],
  EVIDENCE_COLLECTED: ['PROPOSED', 'SUPERSEDED'],
  PROPOSED: ['PENDING_REVIEW', 'REJECTED', 'SUPERSEDED'],
  PENDING_REVIEW: ['APPROVED', 'REJECTED', 'SUPERSEDED'],
  APPROVED: ['APPLIED', 'SUPERSEDED'],
  REJECTED: ['SUPERSEDED'],
  APPLIED: ['SUPERSEDED'],
  SUPERSEDED: [],
};

/** Pure review-workflow transition. Same-state is idempotent; illegal moves throw. */
export function transitionTaxonomyProposal(
  proposal: TaxonomyProposal,
  next: TaxonomyReviewStatus,
): TaxonomyProposal {
  if (proposal.reviewStatus === next) return proposal;
  if (!TRANSITIONS[proposal.reviewStatus].includes(next)) {
    throw new Error(
      `Illegal taxonomy proposal transition ${proposal.reviewStatus} -> ${next} for ${proposal.ticker}/${proposal.dimension}`,
    );
  }
  return Object.freeze({ ...proposal, reviewStatus: next });
}

export type TaxonomyViewMode =
  | 'APPLIED'
  | 'PROPOSED_PREVIEW'
  | 'HISTORICAL_AS_OF'
  | 'CURRENT_CLASSIFICATION_HISTORICAL_GROUPING';

/**
 * APP-26H-R2-HV01/HV11 — canonical view resolver. Preview modes never mutate
 * applied classification. HISTORICAL_AS_OF only uses the proposal when its
 * proven effectiveFrom is <= reference; unknown vigência falls back to the
 * applied (legacy) value — never invented retroactivity.
 */
export function resolveClassificationForView(input: {
  readonly assetId: string;
  readonly appliedValue: string;
  readonly proposedValue: string | null;
  readonly effectiveFrom: string | null;
  readonly referenceDate: string;
  readonly mode: TaxonomyViewMode;
}): { readonly value: string; readonly source: 'APPLIED' | 'PROPOSED' | 'LEGACY_FALLBACK' } {
  void input.assetId;
  switch (input.mode) {
    case 'APPLIED':
      return { value: input.appliedValue, source: 'APPLIED' };
    case 'PROPOSED_PREVIEW':
    case 'CURRENT_CLASSIFICATION_HISTORICAL_GROUPING':
      return input.proposedValue
        ? { value: input.proposedValue, source: 'PROPOSED' }
        : { value: input.appliedValue, source: 'LEGACY_FALLBACK' };
    case 'HISTORICAL_AS_OF':
      return input.proposedValue && input.effectiveFrom !== null && input.effectiveFrom <= input.referenceDate
        ? { value: input.proposedValue, source: 'PROPOSED' }
        : { value: input.appliedValue, source: 'LEGACY_FALLBACK' };
  }
}

/**
 * APP-26H-R2-HV01/HV12-HV13 — chosen persistence shape (Alternative C-lite):
 * versioned classification records keyed by (assetId, dimension); exactly one
 * ACTIVE record per key; supersession preserves history. The in-memory store
 * below is the contract reference implementation exercised in scratch tests;
 * the SQL equivalent is prepared as an artifact (no Owner migration).
 */
export interface TaxonomyRecord {
  readonly assetId: string;
  readonly dimension: TaxonomyDimension;
  readonly value: string;
  readonly state: 'ACTIVE' | 'SUPERSEDED';
  readonly effectiveFrom: string | null;
  readonly fingerprint: string;
}

export type TaxonomyApplyOutcome = 'APPLIED' | 'IDEMPOTENT' | 'CONFLICT';

export class InMemoryTaxonomyStore {
  private records: TaxonomyRecord[] = [];

  apply(record: TaxonomyRecord): TaxonomyApplyOutcome {
    const active = this.records.find(
      (r) => r.assetId === record.assetId && r.dimension === record.dimension && r.state === 'ACTIVE',
    );
    if (active) {
      if (active.value === record.value && active.fingerprint === record.fingerprint) return 'IDEMPOTENT';
      return 'CONFLICT';
    }
    this.records.push({ ...record, state: 'ACTIVE' });
    return 'APPLIED';
  }

  applySuperseding(record: TaxonomyRecord): TaxonomyApplyOutcome {
    const idx = this.records.findIndex(
      (r) => r.assetId === record.assetId && r.dimension === record.dimension && r.state === 'ACTIVE',
    );
    if (idx >= 0) {
      const active = this.records[idx]!;
      if (active.value === record.value && active.fingerprint === record.fingerprint) return 'IDEMPOTENT';
      this.records[idx] = { ...active, state: 'SUPERSEDED' };
    }
    this.records.push({ ...record, state: 'ACTIVE' });
    return 'APPLIED';
  }

  list(assetId?: string): readonly TaxonomyRecord[] {
    return this.records.filter((r) => !assetId || r.assetId === assetId);
  }

  snapshot(): readonly TaxonomyRecord[] {
    return this.records.map((r) => ({ ...r }));
  }

  restore(snapshot: readonly TaxonomyRecord[]): void {
    this.records = snapshot.map((r) => ({ ...r }));
  }
}

export interface TaxonomyGuardIdentity {
  readonly database: string;
  readonly clusterId: string;
  readonly authorized: boolean;
  readonly scope: string;
}

/**
 * Positive-identity write guard for taxonomy application. Owner (atlas_local)
 * is always refused; scratch requires exact database + cluster + authorization.
 */
export function assertTaxonomyScratchWriteAllowed(identity: TaxonomyGuardIdentity): void {
  if (identity.database === 'atlas_local') throw new Error('Taxonomy write refused on Owner database');
  if (identity.database !== 'atlas_r2_scratch') throw new Error('Taxonomy write refused: not the positive scratch database');
  if (identity.clusterId !== '7705050434893272804') throw new Error('Taxonomy write refused: cluster mismatch');
  if (!identity.authorized) throw new Error('Taxonomy write refused: authorization absent');
  if (identity.scope !== 'taxonomy-scratch') throw new Error('Taxonomy write refused: dimension/scope not authorized');
}

export interface TaxonomyPreviewItem {
  readonly assetId: string;
  readonly ticker: string;
  readonly currency: string;
  readonly appliedClass: string;
  readonly proposedClass: string | null;
  readonly receivedNet: string;
  readonly marketValue: string | null;
}

export interface TaxonomyClassBucket {
  readonly currency: string;
  readonly assetClass: string;
  readonly receivedNetTotal: string;
  readonly marketValueTotal: string | null;
  readonly assetCount: number;
}

function sumDecimal(values: readonly string[], currency: string): string {
  const cur = currency.toUpperCase() as Currency;
  return values.reduce((acc, v) => Money.from(acc, cur).add(Money.from(v, cur)).amount, '0');
}

/**
 * Groups received income and market value by applied class vs simulated
 * proposed class. Segregated by currency (never summed across currencies).
 * Pure presentation of server-provided amounts — computes only grouping sums
 * of canonical decimal strings (no financial re-derivation).
 */
export function buildTaxonomyPreview(
  items: readonly TaxonomyPreviewItem[],
): {
  readonly applied: readonly TaxonomyClassBucket[];
  readonly preview: readonly TaxonomyClassBucket[];
} {
  const group = (pick: (i: TaxonomyPreviewItem) => string): TaxonomyClassBucket[] => {
    const buckets = new Map<string, { received: string[]; market: string[]; count: number }>();
    for (const item of items) {
      const cls = pick(item);
      const key = `${item.currency}::${cls}`;
      const b = buckets.get(key) ?? { received: [], market: [], count: 0 };
      b.received.push(item.receivedNet);
      if (item.marketValue !== null) b.market.push(item.marketValue);
      b.count += 1;
      buckets.set(key, b);
    }
    return [...buckets.entries()]
      .map(([key, b]) => {
        const sep = key.indexOf('::');
        return Object.freeze({
          currency: key.slice(0, sep),
          assetClass: key.slice(sep + 2),
          receivedNetTotal: b.received.length ? sumDecimal(b.received, key.slice(0, sep)) : '0',
          marketValueTotal: b.market.length ? sumDecimal(b.market, key.slice(0, sep)) : null,
          assetCount: b.count,
        });
      })
      .sort((x, y) => (x.currency < y.currency ? -1 : x.currency > y.currency ? 1 : x.assetClass < y.assetClass ? -1 : x.assetClass > y.assetClass ? 1 : 0));
  };
  return Object.freeze({
    applied: Object.freeze(group((i) => i.appliedClass)),
    preview: Object.freeze(group((i) => i.proposedClass ?? i.appliedClass)),
  });
}
