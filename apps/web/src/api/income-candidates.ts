/**
 * APP-26D-R2 — Assisted income candidates API layer (Web).
 * Zero financial math: renders server strings verbatim via @atlas/ui formatters.
 * Write operations are gated server-side (ASSISTED_WRITE_DISABLED on Owner);
 * this layer never invents values and never enables writes client-side.
 */
import { apiClient } from './client';

export interface AssistedCandidateDto {
  readonly candidateId: string;
  readonly ticker: string;
  readonly candidateType: string;
  readonly temporalClassification: string;
  readonly proposedCanonicalStatus: string | null;
  readonly incomeType: string;
  readonly declaredDate: string | null;
  readonly recordDate: string | null;
  readonly paymentDate: string | null;
  readonly rawRate: string | null;
  readonly eligibleQuantity: string | null;
  readonly grossAmount: string | null;
  readonly netAmount: string | null;
  readonly currency: string;
  readonly approvable: boolean;
  readonly blockingReasons: readonly string[];
  readonly sourceProvider: string;
  readonly sourceAuthorityTier: number;
  readonly previewFingerprint: string;
  readonly economicIdentityKey: string | null;
  readonly applicationStatus: string | null;
}

export interface AssistedCandidatesResponse {
  readonly referenceDate: string;
  readonly writeEnabled: boolean;
  readonly writeMode: string;
  readonly coverage: {
    readonly status: string;
    readonly requestedCount: number;
    readonly succeededTickers: readonly string[];
    readonly failedTickers: readonly { ticker: string; code: string; semantics: string }[];
    readonly semantics: string;
  };
  readonly breakdown: {
    readonly currency: string;
    readonly entitledReceivableNet: string;
    readonly futureRecordAnnouncedNet: string;
    readonly pastDueUnconfirmedNet: string;
    readonly confirmedReceivedNet: string;
    readonly revisionNetDelta: string;
    readonly blockedConflictNet: string;
    readonly counts: {
      readonly approvableNew: number;
      readonly approvableRevision: number;
      readonly blocked: number;
      readonly futureRecordDate: number;
      readonly pastDueUnconfirmed: number;
      readonly entitled: number;
      readonly confirmedReceived: number;
    };
  };
  readonly candidates: readonly AssistedCandidateDto[];
}

export async function fetchAssistedCandidates(portfolioId: string): Promise<AssistedCandidatesResponse> {
  const res = await apiClient.get<{ data: AssistedCandidatesResponse }>(
    `/api/v1/portfolios/${portfolioId}/income-candidates`,
  );
  return res.data;
}

export async function approveCandidate(
  portfolioId: string,
  candidateId: string,
  snapshotFingerprint: string,
  idempotencyKey: string,
): Promise<{ decisionId: string }> {
  const res = await apiClient.post<{ data: { decisionId: string } }>(
    `/api/v1/portfolios/${portfolioId}/income-candidates/${candidateId}/approve`,
    { snapshotFingerprint, idempotencyKey },
  );
  return res.data;
}

export async function rejectCandidate(
  portfolioId: string,
  candidateId: string,
  idempotencyKey: string,
): Promise<{ decisionId: string }> {
  const res = await apiClient.post<{ data: { decisionId: string } }>(
    `/api/v1/portfolios/${portfolioId}/income-candidates/${candidateId}/reject`,
    { idempotencyKey },
  );
  return res.data;
}

export async function applyCandidate(
  portfolioId: string,
  candidateId: string,
  approvalId: string,
  idempotencyKey: string,
): Promise<{ outcome: string }> {
  const res = await apiClient.post<{ data: { outcome: string } }>(
    `/api/v1/portfolios/${portfolioId}/income-candidates/${candidateId}/apply`,
    { approvalId, idempotencyKey },
  );
  return res.data;
}
