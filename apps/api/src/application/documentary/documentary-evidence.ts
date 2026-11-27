/**
 * APP-23D-R3B-R3A-R3 — documentary evidence domain (pure).
 *
 * Separates three permanently distinct facts:
 *   1. the financial reconstruction was applied from the owner's declaration;
 *   2. a document was attached;
 *   3. a human reviewer accepted (or rejected) that document for specific fields.
 *
 * Nothing here touches cost, quantity, replay or tax.
 */

export const DOCUMENTARY_POLICY_VERSION = 'DOCUMENTARY_EVIDENCE_POLICY_V1';
export const DOCUMENTARY_ORIGIN_STRENGTH = 'OWNER_DECLARATION_ONLY';

export const DOCUMENT_TYPES = [
  'BROKER_STATEMENT',
  'TRADE_CONFIRMATION',
  'CUSTODY_TRANSFER_CONFIRMATION',
  'POSITION_STATEMENT',
  'COST_BASIS_STATEMENT',
  'OTHER_PRIMARY_DOCUMENT',
  'OTHER_SUPPORTING_DOCUMENT',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const REVIEW_OUTCOMES = [
  'ACCEPTED_AS_PRIMARY',
  'ACCEPTED_AS_SUPPORTING',
  'REJECTED',
  'SUPERSEDED',
  'CONFLICT_REQUIRES_REVIEW',
] as const;
export type ReviewOutcome = (typeof REVIEW_OUTCOMES)[number];

export const COVERAGE_FIELDS = [
  'quantity',
  'acquisition_date',
  'total_cost',
  'unit_cost',
  'institution',
  'custody_transfer',
] as const;
export type CoverageField = (typeof COVERAGE_FIELDS)[number];

export const COVERAGE_RESULTS = ['MATCH', 'MISMATCH', 'NOT_PRESENT', 'NOT_REVIEWED'] as const;
export type CoverageResult = (typeof COVERAGE_RESULTS)[number];

export type FieldCoverage = Record<CoverageField, CoverageResult>;

export type DocumentaryState =
  | 'NO_PRIMARY_DOCUMENT'
  | 'PRIMARY_DOCUMENT_UPLOADED'
  | 'PRIMARY_DOCUMENT_UNDER_REVIEW'
  | 'PRIMARY_DOCUMENT_ACCEPTED'
  | 'PRIMARY_DOCUMENT_REJECTED'
  | 'SUPPORTING_DOCUMENT_ONLY'
  | 'DOCUMENT_CONFLICT_REQUIRES_REVIEW';

export interface ArtifactLike {
  id: string;
  status: string;
  documentType: string;
  uploadedAt: string;
}

export interface ReviewLike {
  artifactId: string;
  newStatus: string;
  fieldCoverage: Record<string, string> | null;
  conflictDetected: boolean;
  reviewedAt: string;
}

export interface CoverageEvaluation {
  hasMismatch: boolean;
  mismatchFields: CoverageField[];
  primaryComplete: boolean;
  missingPrimaryFields: CoverageField[];
  hasAnyMatch: boolean;
}

/** Fields required for a document to be accepted as the *primary* proof. */
export function requiredPrimaryFields(coverage: Partial<FieldCoverage>): CoverageField[] {
  const required: CoverageField[] = ['quantity', 'acquisition_date'];
  if (coverage.total_cost !== 'MATCH' && coverage.unit_cost !== 'MATCH') required.push('total_cost');
  return required;
}

export function evaluateCoverage(coverage: Partial<FieldCoverage>): CoverageEvaluation {
  const mismatchFields = COVERAGE_FIELDS.filter((field) => coverage[field] === 'MISMATCH');
  const required = requiredPrimaryFields(coverage);
  const missingPrimaryFields = required.filter((field) => coverage[field] !== 'MATCH');
  return {
    hasMismatch: mismatchFields.length > 0,
    mismatchFields,
    // A mismatch anywhere blocks primary acceptance, even if another cost
    // field happens to match (fail closed, never "best of two").
    primaryComplete: missingPrimaryFields.length === 0 && mismatchFields.length === 0,
    missingPrimaryFields,
    hasAnyMatch: COVERAGE_FIELDS.some((field) => coverage[field] === 'MATCH'),
  };
}

/** Latest review per artifact (append-only stream, ordered by reviewedAt). */
export function latestReviewsByArtifact(reviews: readonly ReviewLike[]): Map<string, ReviewLike> {
  const latest = new Map<string, ReviewLike>();
  for (const review of reviews) {
    const current = latest.get(review.artifactId);
    if (!current || review.reviewedAt >= current.reviewedAt) latest.set(review.artifactId, review);
  }
  return latest;
}

export interface DocumentaryDerivation {
  state: DocumentaryState;
  originEvidenceStrength: string;
  currentEvidenceStrength: string;
  primaryDocumentAccepted: boolean;
  hasConflict: boolean;
  coverage: FieldCoverage;
  artifactCount: number;
  reviewedCount: number;
}

const EMPTY_COVERAGE: FieldCoverage = {
  quantity: 'NOT_PRESENT',
  acquisition_date: 'NOT_PRESENT',
  total_cost: 'NOT_PRESENT',
  unit_cost: 'NOT_PRESENT',
  institution: 'NOT_PRESENT',
  custody_transfer: 'NOT_PRESENT',
};

/** Canonical current documentary state, derived exclusively from events. */
export function deriveDocumentaryState(
  artifacts: readonly ArtifactLike[],
  reviews: readonly ReviewLike[],
): DocumentaryDerivation {
  const active = artifacts.filter((artifact) => artifact.status !== 'VOIDED');
  const latest = latestReviewsByArtifact(reviews);

  const coverage: FieldCoverage = { ...EMPTY_COVERAGE };
  let primaryAccepted = false;
  let supportingAccepted = false;
  let conflict = false;
  let rejected = false;
  let pending = false;

  for (const artifact of active) {
    const review = latest.get(artifact.id);
    if (!review) {
      pending = true;
      continue;
    }
    if (review.conflictDetected || review.newStatus === 'CONFLICT_REQUIRES_REVIEW') {
      conflict = true;
      continue;
    }
    if (review.newStatus === 'REJECTED' || review.newStatus === 'SUPERSEDED') {
      rejected = true;
      continue;
    }
    if (review.newStatus === 'ACCEPTED_AS_PRIMARY') {
      primaryAccepted = true;
    }
    if (review.newStatus === 'ACCEPTED_AS_SUPPORTING') {
      supportingAccepted = true;
    }
    const fields = (review.fieldCoverage ?? {}) as Record<string, string>;
    for (const field of COVERAGE_FIELDS) {
      if (fields[field] === 'MATCH') coverage[field] = 'MATCH';
    }
  }

  let state: DocumentaryState;
  if (conflict) state = 'DOCUMENT_CONFLICT_REQUIRES_REVIEW';
  else if (primaryAccepted) state = 'PRIMARY_DOCUMENT_ACCEPTED';
  else if (supportingAccepted) state = 'SUPPORTING_DOCUMENT_ONLY';
  else if (pending) state = 'PRIMARY_DOCUMENT_UPLOADED';
  else if (rejected) state = 'PRIMARY_DOCUMENT_REJECTED';
  else state = 'NO_PRIMARY_DOCUMENT';

  return {
    state,
    originEvidenceStrength: DOCUMENTARY_ORIGIN_STRENGTH,
    currentEvidenceStrength: primaryAccepted
      ? 'OWNER_DECLARATION_PLUS_PRIMARY_DOCUMENT'
      : DOCUMENTARY_ORIGIN_STRENGTH,
    primaryDocumentAccepted: primaryAccepted,
    hasConflict: conflict,
    coverage,
    artifactCount: active.length,
    reviewedCount: active.filter((artifact) => latest.has(artifact.id)).length,
  };
}
