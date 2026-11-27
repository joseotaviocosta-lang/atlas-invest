import { describe, it, expect } from 'vitest';
import {
  deriveDocumentaryState,
  evaluateCoverage,
  requiredPrimaryFields,
  latestReviewsByArtifact,
} from '../../apps/api/src/application/documentary/documentary-evidence';

/**
 * APP-23D-R3B-R3A-R3 — documentary evidence domain.
 * Attaching/reviewing documents is a separate dimension from the financial
 * reconstruction: origin stays owner-declaration, current coverage can improve.
 */

const artifact = (id: string, status = 'UPLOADED') => ({
  id,
  status,
  documentType: 'BROKER_STATEMENT',
  uploadedAt: '2026-11-26T22:00:00.000Z',
});

const review = (artifactId: string, newStatus: string, fields: Record<string, string> = {}, extra = {}) => ({
  artifactId,
  newStatus,
  fieldCoverage: fields,
  conflictDetected: false,
  reviewedAt: '2026-11-26T22:10:00.000Z',
  ...extra,
});

const FULL = {
  quantity: 'MATCH',
  acquisition_date: 'MATCH',
  total_cost: 'MATCH',
  unit_cost: 'MATCH',
  institution: 'MATCH',
  custody_transfer: 'MATCH',
};

describe('R3 — field coverage evaluation', () => {
  it('requires quantity, acquisition date and cost for primary acceptance', () => {
    expect(requiredPrimaryFields({ quantity: 'MATCH', acquisition_date: 'MATCH', total_cost: 'MATCH' })).toEqual([
      'quantity',
      'acquisition_date',
    ]);
    expect(requiredPrimaryFields({ quantity: 'MATCH', acquisition_date: 'MATCH', total_cost: 'NOT_PRESENT' })).toEqual([
      'quantity',
      'acquisition_date',
      'total_cost',
    ]);
  });

  it('accepts unit cost as cost coverage', () => {
    const evaluation = evaluateCoverage({
      quantity: 'MATCH',
      acquisition_date: 'MATCH',
      unit_cost: 'MATCH',
    });
    expect(evaluation.primaryComplete).toBe(true);
  });

  it('flags any mismatch as a conflict', () => {
    const evaluation = evaluateCoverage({ ...FULL, total_cost: 'MISMATCH' });
    expect(evaluation.hasMismatch).toBe(true);
    expect(evaluation.mismatchFields).toEqual(['total_cost']);
    expect(evaluation.primaryComplete).toBe(false);
  });

  it('reports partial coverage without claiming completeness', () => {
    const evaluation = evaluateCoverage({ quantity: 'MATCH', acquisition_date: 'MATCH' });
    expect(evaluation.primaryComplete).toBe(false);
    expect(evaluation.missingPrimaryFields).toEqual(['total_cost']);
    expect(evaluation.hasAnyMatch).toBe(true);
  });
});

describe('R3 — documentary state derivation', () => {
  it('starts at NO_PRIMARY_DOCUMENT', () => {
    const result = deriveDocumentaryState([], []);
    expect(result.state).toBe('NO_PRIMARY_DOCUMENT');
    expect(result.originEvidenceStrength).toBe('OWNER_DECLARATION_ONLY');
    expect(result.currentEvidenceStrength).toBe('OWNER_DECLARATION_ONLY');
  });

  it('moves to PRIMARY_DOCUMENT_UPLOADED after upload without verification (§14)', () => {
    const result = deriveDocumentaryState([artifact('a1')], []);
    expect(result.state).toBe('PRIMARY_DOCUMENT_UPLOADED');
    expect(result.primaryDocumentAccepted).toBe(false);
    expect(result.currentEvidenceStrength).toBe('OWNER_DECLARATION_ONLY');
  });

  it('reaches PRIMARY_DOCUMENT_ACCEPTED only after a human review event', () => {
    const result = deriveDocumentaryState([artifact('a1')], [review('a1', 'ACCEPTED_AS_PRIMARY', FULL)]);
    expect(result.state).toBe('PRIMARY_DOCUMENT_ACCEPTED');
    expect(result.primaryDocumentAccepted).toBe(true);
    expect(result.currentEvidenceStrength).toBe('OWNER_DECLARATION_PLUS_PRIMARY_DOCUMENT');
    // Origin is never rewritten.
    expect(result.originEvidenceStrength).toBe('OWNER_DECLARATION_ONLY');
    expect(result.coverage.total_cost).toBe('MATCH');
  });

  it('keeps the origin while only supporting evidence is accepted', () => {
    const result = deriveDocumentaryState(
      [artifact('a1')],
      [review('a1', 'ACCEPTED_AS_SUPPORTING', { quantity: 'MATCH' })],
    );
    expect(result.state).toBe('SUPPORTING_DOCUMENT_ONLY');
    expect(result.currentEvidenceStrength).toBe('OWNER_DECLARATION_ONLY');
    expect(result.coverage.quantity).toBe('MATCH');
    expect(result.coverage.total_cost).toBe('NOT_PRESENT');
  });

  it('surfaces a document conflict as a distinct fail-closed state', () => {
    const result = deriveDocumentaryState(
      [artifact('a1')],
      [review('a1', 'CONFLICT_REQUIRES_REVIEW', { total_cost: 'MISMATCH' }, { conflictDetected: true })],
    );
    expect(result.state).toBe('DOCUMENT_CONFLICT_REQUIRES_REVIEW');
    expect(result.hasConflict).toBe(true);
    expect(result.primaryDocumentAccepted).toBe(false);
    expect(result.currentEvidenceStrength).toBe('OWNER_DECLARATION_ONLY');
  });

  it('treats a rejected document as rejected, never as accepted', () => {
    const result = deriveDocumentaryState([artifact('a1')], [review('a1', 'REJECTED', {})]);
    expect(result.state).toBe('PRIMARY_DOCUMENT_REJECTED');
    expect(result.primaryDocumentAccepted).toBe(false);
  });

  it('uses the latest review per artifact (append-only history)', () => {
    const reviews = [
      review('a1', 'REJECTED', {}, { reviewedAt: '2026-11-26T22:10:00.000Z' }),
      review('a1', 'ACCEPTED_AS_PRIMARY', FULL, { reviewedAt: '2026-11-26T22:20:00.000Z' }),
    ];
    const latest = latestReviewsByArtifact(reviews);
    expect(latest.get('a1')?.newStatus).toBe('ACCEPTED_AS_PRIMARY');
    expect(deriveDocumentaryState([artifact('a1')], reviews).state).toBe('PRIMARY_DOCUMENT_ACCEPTED');
  });

  it('ignores voided artifacts', () => {
    const result = deriveDocumentaryState(
      [artifact('a1', 'VOIDED')],
      [review('a1', 'ACCEPTED_AS_PRIMARY', FULL)],
    );
    expect(result.state).toBe('NO_PRIMARY_DOCUMENT');
  });

  it('keeps a pending artifact visible alongside an accepted one', () => {
    const result = deriveDocumentaryState(
      [artifact('a1'), artifact('a2')],
      [review('a1', 'ACCEPTED_AS_PRIMARY', FULL)],
    );
    expect(result.state).toBe('PRIMARY_DOCUMENT_ACCEPTED');
    expect(result.artifactCount).toBe(2);
    expect(result.reviewedCount).toBe(1);
  });
});
