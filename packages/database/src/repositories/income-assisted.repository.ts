import { PrismaClient, Prisma, IncomeCandidateDecisionRecord } from '@prisma/client';
import { LocalDate } from '@atlas/domain';
import { DateConverter } from '../mappers/date-converter';
import { DecimalConverter } from '../mappers/decimal-converter';
import type { AppendIncomeEventRevisionInput, IncomeEventRevisionEntity } from './income-event-revision.repository';

export interface AssistedCandidateRow {
  readonly id: string;
  readonly portfolioId: string;
  readonly candidateId: string;
  readonly observationFingerprint: string;
  readonly ticker: string;
  readonly candidateType: string;
  readonly temporalClassification: string;
  readonly proposedCanonicalStatus: string | null;
  readonly economicIdentityKey: string | null;
  readonly approvable: boolean;
  readonly blockingReasons: readonly string[];
  readonly previewFingerprint: string;
  readonly evaluationVersion: string;
  readonly snapshotJson: Readonly<Record<string, unknown>>;
}

export interface UpsertAssistedCandidateInput {
  readonly portfolioId: string;
  readonly candidateId: string;
  readonly observationFingerprint: string;
  readonly ticker: string;
  readonly candidateType: string;
  readonly temporalClassification: string;
  readonly proposedCanonicalStatus: string | null;
  readonly economicIdentityKey: string | null;
  readonly approvable: boolean;
  readonly blockingReasons: readonly string[];
  readonly previewFingerprint: string;
  readonly evaluationVersion: string;
  readonly snapshotJson: Readonly<Record<string, unknown>>;
}

export interface CreateDecisionInput {
  readonly portfolioId: string;
  readonly candidateId: string;
  readonly decision: 'APPROVED' | 'REJECTED';
  readonly actorUserId: string;
  readonly snapshotFingerprint: string | null;
  readonly reason: string | null;
  readonly idempotencyKey: string;
}

export class AssistedDecisionConflictError extends Error {
  readonly code = 'ASSISTED_DECISION_IDEMPOTENCY_CONFLICT';
  constructor(message: string) {
    super(message);
    this.name = 'AssistedDecisionConflictError';
  }
}

export type CommitApplicationResult =
  | { readonly outcome: 'APPLIED'; readonly revision: IncomeEventRevisionEntity; readonly applicationId: string; readonly idempotentReplay: boolean }
  | { readonly outcome: 'ALREADY_APPLIED'; readonly applicationId: string; readonly revisionId: string; readonly revisionNumber: number }
  | { readonly outcome: 'STALE'; readonly reason: string }
  | { readonly outcome: 'TARGET_DENIED'; readonly reason: string }
  | { readonly outcome: 'DUPLICATE_IDENTITY'; readonly reason: string };

export interface VerifiedDatabaseIdentity {
  readonly database: string;
  readonly clusterId: string;
  readonly schema66Present: boolean;
}

function toDateOrNull(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  return DateConverter.toPersistence(LocalDate.from(iso)) ?? null;
}

export class IncomeAssistedRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * APP-26D-R2-R1 — Positive target identity probe on the live connection.
   * No caching: every call re-queries current_database() + cluster identity,
   * so reconnects/pool changes cannot reuse a stale authorization.
   */
  async probeDatabaseIdentity(): Promise<VerifiedDatabaseIdentity> {
    const rows = await this.prisma.$queryRaw<Array<{ database: string; cluster_id: string; schema66_count: bigint }>>`
      SELECT current_database() AS database,
             (SELECT system_identifier FROM pg_control_system())::text AS cluster_id,
             (SELECT COUNT(*) FROM information_schema.tables
               WHERE table_schema = 'public'
                 AND table_name IN ('income_assisted_candidates','income_candidate_decisions','income_candidate_applications')) AS schema66_count`;
    const row = rows[0];
    if (!row) throw new Error('IDENTITY_QUERY_FAILED: empty probe result');
    return Object.freeze({
      database: String(row.database),
      clusterId: String(row.cluster_id),
      schema66Present: Number(row.schema66_count) === 3,
    });
  }

  async upsertCandidate(input: UpsertAssistedCandidateInput): Promise<AssistedCandidateRow> {
    const row = await this.prisma.incomeAssistedCandidateRecord.upsert({
      where: {
        portfolioId_observationFingerprint_evaluationVersion: {
          portfolioId: input.portfolioId,
          observationFingerprint: input.observationFingerprint,
          evaluationVersion: input.evaluationVersion,
        },
      },
      create: {
        portfolioId: input.portfolioId,
        candidateId: input.candidateId,
        observationFingerprint: input.observationFingerprint,
        ticker: input.ticker,
        candidateType: input.candidateType,
        temporalClassification: input.temporalClassification,
        proposedCanonicalStatus: input.proposedCanonicalStatus,
        economicIdentityKey: input.economicIdentityKey,
        approvable: input.approvable,
        blockingReasons: input.blockingReasons as unknown as Prisma.InputJsonValue,
        previewFingerprint: input.previewFingerprint,
        evaluationVersion: input.evaluationVersion,
        snapshotJson: input.snapshotJson as Prisma.InputJsonValue,
      },
      update: {
        candidateId: input.candidateId,
        ticker: input.ticker,
        candidateType: input.candidateType,
        temporalClassification: input.temporalClassification,
        proposedCanonicalStatus: input.proposedCanonicalStatus,
        economicIdentityKey: input.economicIdentityKey,
        approvable: input.approvable,
        blockingReasons: input.blockingReasons as unknown as Prisma.InputJsonValue,
        previewFingerprint: input.previewFingerprint,
        snapshotJson: input.snapshotJson as Prisma.InputJsonValue,
      },
    });
    return this.mapCandidate(row);
  }

  async findCandidate(portfolioId: string, candidateId: string): Promise<AssistedCandidateRow | null> {
    const row = await this.prisma.incomeAssistedCandidateRecord.findFirst({
      where: { portfolioId, candidateId },
    });
    return row ? this.mapCandidate(row) : null;
  }

  async findApplicationByIdempotencyKey(
    portfolioId: string,
    idempotencyKey: string,
  ): Promise<{ id: string; candidateId: string; revisionId: string; revisionNumber: number } | null> {
    const row = await this.prisma.incomeCandidateApplicationRecord.findFirst({
      where: { portfolioId, idempotencyKey },
    });
    return row
      ? { id: row.id, candidateId: row.candidateId, revisionId: row.revisionId, revisionNumber: row.revisionNumber }
      : null;
  }

  async findApplicationByCandidate(
    portfolioId: string,
    candidateId: string,
  ): Promise<{ id: string; revisionId: string; revisionNumber: number; idempotencyKey: string } | null> {
    const row = await this.prisma.incomeCandidateApplicationRecord.findFirst({
      where: { portfolioId, candidateId },
    });
    return row ? { id: row.id, revisionId: row.revisionId, revisionNumber: row.revisionNumber, idempotencyKey: row.idempotencyKey } : null;
  }

  async findDecisionByIdempotencyKey(
    portfolioId: string,
    idempotencyKey: string,
  ): Promise<IncomeCandidateDecisionRecord | null> {
    return this.prisma.incomeCandidateDecisionRecord.findFirst({
      where: { portfolioId, idempotencyKey },
    });
  }

  async findDecisionById(
    portfolioId: string,
    decisionId: string,
  ): Promise<IncomeCandidateDecisionRecord | null> {
    return this.prisma.incomeCandidateDecisionRecord.findFirst({
      where: { portfolioId, id: decisionId },
    });
  }

  async createDecision(
    input: CreateDecisionInput,
  ): Promise<{ decision: IncomeCandidateDecisionRecord; created: boolean }> {
    const existing = await this.findDecisionByIdempotencyKey(input.portfolioId, input.idempotencyKey);
    if (existing) {
      const same =
        existing.candidateId === input.candidateId &&
        existing.decision === input.decision &&
        (existing.snapshotFingerprint ?? null) === (input.snapshotFingerprint ?? null);
      if (!same) {
        throw new AssistedDecisionConflictError(
          'Idempotency key already used for a different decision payload.',
        );
      }
      return { decision: existing, created: false };
    }
    try {
      const decision = await this.prisma.incomeCandidateDecisionRecord.create({
        data: {
          portfolioId: input.portfolioId,
          candidateId: input.candidateId,
          decision: input.decision,
          actorUserId: input.actorUserId,
          snapshotFingerprint: input.snapshotFingerprint,
          reason: input.reason,
          idempotencyKey: input.idempotencyKey,
        },
      });
      return { decision, created: true };
    } catch (e) {
      // Concurrent same-key insert: unique constraint is the barrier.
      const raced = await this.findDecisionByIdempotencyKey(input.portfolioId, input.idempotencyKey);
      if (raced && raced.candidateId === input.candidateId && raced.decision === input.decision) {
        return { decision: raced, created: false };
      }
      throw e;
    }
  }

  /**
   * Atomic guarded application: revision + application row in ONE transaction.
   * Locks the candidate row (SELECT ... FOR UPDATE); unique constraints on
   * (portfolio, candidate) and (portfolio, idempotencyKey) are the final barrier.
   */
  async commitApplication(input: {
    readonly portfolioId: string;
    readonly candidateId: string;
    readonly candidateRowId: string;
    readonly decisionId: string;
    readonly idempotencyKey: string;
    readonly expectedFingerprint: string;
    readonly expectedDatabase: string;
    readonly expectedClusterId: string;
    readonly revision: AppendIncomeEventRevisionInput;
    readonly allowExistingIdentity: boolean; // true for REVISION_REQUIRED appends
  }): Promise<CommitApplicationResult> {
    return this.prisma.$transaction(async (tx) => {
      // APP-26D-R2-R1 — transactional target revalidation on THIS connection:
      // the transaction that writes must itself prove it is attached to the
      // positively-authorized scratch database/cluster. Mismatch = zero writes.
      const identity = await tx.$queryRaw<Array<{ database: string; cluster_id: string }>>`
        SELECT current_database() AS database,
               (SELECT system_identifier FROM pg_control_system())::text AS cluster_id`;
      const actual = identity[0];
      if (
        !actual ||
        String(actual.database) !== input.expectedDatabase ||
        String(actual.database) === 'atlas_local' ||
        String(actual.cluster_id) !== input.expectedClusterId
      ) {
        return { outcome: 'TARGET_DENIED', reason: 'Transactional target identity mismatch; write denied.' };
      }
      const locked = await tx.$queryRaw<Array<{ id: string; preview_fingerprint: string; approvable: boolean }>>`
        SELECT id, preview_fingerprint, approvable FROM income_assisted_candidates
        WHERE portfolio_id = ${input.portfolioId}::uuid AND candidate_id = ${input.candidateId}
        FOR UPDATE`;
      if (locked.length === 0) return { outcome: 'STALE', reason: 'Candidate row not found under lock.' };
      if (locked[0]!.preview_fingerprint !== input.expectedFingerprint) {
        return { outcome: 'STALE', reason: 'Preview fingerprint changed since approval (stale preview).' };
      }
      if (!locked[0]!.approvable) return { outcome: 'STALE', reason: 'Candidate is no longer approvable.' };

      const existingApp = await tx.incomeCandidateApplicationRecord.findFirst({
        where: { portfolioId: input.portfolioId, candidateId: input.candidateId },
      });
      if (existingApp) {
        return {
          outcome: 'ALREADY_APPLIED',
          applicationId: existingApp.id,
          revisionId: existingApp.revisionId,
          revisionNumber: existingApp.revisionNumber,
        };
      }

      const identityKey = input.revision.identityKey;
      const existingRevisions = await tx.incomeEventRevisionRecord.findMany({
        where: { portfolioId: input.portfolioId, identityKey },
        select: { revisionNumber: true },
      });
      if (existingRevisions.length > 0 && !input.allowExistingIdentity) {
        return {
          outcome: 'DUPLICATE_IDENTITY',
          reason: `Canonical identity ${identityKey} already exists; refusing duplicate economic event.`,
        };
      }
      const revisionNumber = existingRevisions.reduce((m, r) => Math.max(m, r.revisionNumber), 0) + 1;

      const revision = await tx.incomeEventRevisionRecord.create({
        data: {
          portfolioId: input.revision.portfolioId,
          accountId: input.revision.accountId,
          assetId: input.revision.assetId,
          identityKey,
          revisionNumber,
          incomeType: input.revision.incomeType,
          status: input.revision.status,
          currency: input.revision.currency,
          declaredDate: toDateOrNull(input.revision.declaredDate),
          recordDate: toDateOrNull(input.revision.recordDate),
          exDate: toDateOrNull(input.revision.exDate),
          paymentDate: toDateOrNull(input.revision.paymentDate),
          eligibleQuantity: DecimalConverter.toPersistence(input.revision.eligibleQuantity ?? undefined),
          amountPerUnit: DecimalConverter.toPersistence(input.revision.amountPerUnit ?? undefined),
          grossAmount: DecimalConverter.toPersistence(input.revision.grossAmount)!,
          withholdingTax: DecimalConverter.toPersistence(input.revision.withholdingTax ?? undefined),
          netAmount: DecimalConverter.toPersistence(input.revision.netAmount)!,
          paidTransactionId: null,
          sourceType: input.revision.sourceType,
          sourceName: input.revision.sourceName,
          sourceReference: input.revision.sourceReference ?? null,
          externalId: input.revision.externalId ?? null,
          observedAt:
            input.revision.observedAt instanceof Date
              ? input.revision.observedAt
              : new Date(input.revision.observedAt),
          metadata:
            input.revision.metadata != null
              ? (input.revision.metadata as Prisma.InputJsonValue)
              : Prisma.JsonNull,
        },
      });

      const application = await tx.incomeCandidateApplicationRecord.create({
        data: {
          portfolioId: input.portfolioId,
          candidateId: input.candidateId,
          candidateRowId: input.candidateRowId,
          decisionId: input.decisionId,
          idempotencyKey: input.idempotencyKey,
          appliedIdentityKey: identityKey,
          revisionId: revision.id,
          revisionNumber,
          snapshotFingerprint: input.expectedFingerprint,
          status: 'APPLIED',
        },
      });

      const entity = Object.freeze({
        id: revision.id,
        portfolioId: revision.portfolioId,
        accountId: revision.accountId,
        assetId: revision.assetId,
        identityKey: revision.identityKey,
        revisionNumber: revision.revisionNumber,
        incomeType: revision.incomeType as IncomeEventRevisionEntity['incomeType'],
        status: revision.status as IncomeEventRevisionEntity['status'],
        currency: revision.currency,
        declaredDate: null,
        recordDate: null,
        exDate: null,
        paymentDate: null,
        eligibleQuantity: DecimalConverter.toCanonicalString(revision.eligibleQuantity) ?? null,
        amountPerUnit: DecimalConverter.toCanonicalString(revision.amountPerUnit) ?? null,
        grossAmount: DecimalConverter.toCanonicalString(revision.grossAmount)!,
        withholdingTax: DecimalConverter.toCanonicalString(revision.withholdingTax) ?? null,
        netAmount: DecimalConverter.toCanonicalString(revision.netAmount)!,
        paidTransactionId: null,
        sourceType: revision.sourceType as IncomeEventRevisionEntity['sourceType'],
        sourceName: revision.sourceName,
        sourceReference: revision.sourceReference ?? null,
        externalId: revision.externalId ?? null,
        observedAt: revision.observedAt.toISOString(),
        metadata: null,
        createdAt: revision.createdAt.toISOString(),
      }) as IncomeEventRevisionEntity;

      return {
        outcome: 'APPLIED',
        revision: entity,
        applicationId: application.id,
        idempotentReplay: false,
      };
    });
  }

  private mapCandidate(row: {
    id: string; portfolioId: string; candidateId: string; observationFingerprint: string; ticker: string;
    candidateType: string; temporalClassification: string; proposedCanonicalStatus: string | null;
    economicIdentityKey: string | null; approvable: boolean; blockingReasons: Prisma.JsonValue;
    previewFingerprint: string; evaluationVersion: string; snapshotJson: Prisma.JsonValue;
  }): AssistedCandidateRow {
    return Object.freeze({
      id: row.id,
      portfolioId: row.portfolioId,
      candidateId: row.candidateId,
      observationFingerprint: row.observationFingerprint,
      ticker: row.ticker,
      candidateType: row.candidateType,
      temporalClassification: row.temporalClassification,
      proposedCanonicalStatus: row.proposedCanonicalStatus,
      economicIdentityKey: row.economicIdentityKey,
      approvable: row.approvable,
      blockingReasons: Object.freeze(
        Array.isArray(row.blockingReasons) ? row.blockingReasons.map(String) : [],
      ),
      previewFingerprint: row.previewFingerprint,
      evaluationVersion: row.evaluationVersion,
      snapshotJson: (row.snapshotJson ?? {}) as Readonly<Record<string, unknown>>,
    });
  }
}
