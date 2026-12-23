import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EntityNotFoundError,
  AssistedDecisionConflictError,
  type IAssetRepository,
  type IIncomeEventObservationRepository,
  type IIncomeProviderSyncRunRepository,
  type IPortfolioRepository,
  type ITransactionRepository,
  type IncomeAssistedRepository,
  type IncomeEventRevisionRepository,
} from '@atlas/database';
import {
  buildAssistedCandidate,
  buildFinancialImpactBreakdown,
  buildPreviewSnapshot,
  computePreviewFingerprint,
  projectCanonicalIncomeEvents,
  runProviderReconciliationDryRun,
  type AssistedCandidate,
  type FinancialImpactBreakdown,
  type IncomeEventRevisionInput,
  type NormalizedProviderIncomeObservation,
  type ProviderReconciliationItem,
} from '@atlas/income-engine';
import {
  ACCOUNT_REPOSITORY,
  ASSET_REPOSITORY,
  INCOME_ASSISTED_REPOSITORY,
  INCOME_EVENT_OBSERVATION_REPOSITORY,
  INCOME_EVENT_REVISION_REPOSITORY,
  INCOME_PROVIDER_SYNC_RUN_REPOSITORY,
  PORTFOLIO_REPOSITORY,
  TRANSACTION_REPOSITORY,
} from '../../database/tokens';

export interface AssistedCandidateView extends AssistedCandidate {
  readonly incomeType: 'DIVIDEND' | 'JCP' | 'FII_INCOME' | 'OTHER_INCOME';
  readonly assetId: string | null;
  readonly declaredDate: string | null;
  readonly recordDate: string | null;
  readonly paymentDate: string | null;
  readonly rawRate: string | null;
  readonly sourceProvider: string;
  readonly sourceAuthorityTier: number;
  readonly previewFingerprint: string;
  readonly preview: ReturnType<typeof buildPreviewSnapshot>;
  readonly applicationStatus: string | null;
  readonly latestDecision: string | null;
}

export interface ProviderCoverageView {
  readonly status: string;
  readonly requestedCount: number;
  readonly succeededTickers: readonly string[];
  readonly failedTickers: readonly { ticker: string; code: string; semantics: string }[];
  readonly semantics: string;
}

function todayCivil(): string {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

/**
 * APP-26D-R2-R1 — Positive scratch target identity (centralized, fail-closed).
 *
 * Authorization requires ALL of:
 * 1. ATLAS_ASSISTED_INCOME_WRITE === 'true' (exact; no truthy coercion)
 * 2. ATLAS_ASSISTED_WRITE_SCRATCH_DB explicitly configured (exact-match name,
 *    never 'atlas_local', never inferred from the live connection)
 * 3. ATLAS_ASSISTED_WRITE_SCRATCH_CLUSTER_ID explicitly configured
 *    (PostgreSQL system_identifier of the authorized cluster)
 * 4. Actual identity probed from the live connection on every operation:
 *    current_database() === configured scratch DB && not Owner
 *    && pg_control_system().system_identifier === configured cluster id
 * 5. Migration #66 schema present (3 tables) — checked, never auto-applied
 * Apply additionally revalidates (4) inside the writing transaction.
 * Any absence/failure/divergence => DENY (403 ASSISTED_WRITE_DISABLED).
 * Reads never require the gate; candidate materialization only occurs when
 * the write authorization positively succeeds.
 */
export type AssistedWriteDenialReason =
  | 'WRITE_FLAG_DISABLED'
  | 'SCRATCH_TARGET_NOT_CONFIGURED'
  | 'INVALID_SCRATCH_CONFIGURATION'
  | 'OWNER_TARGET_FORBIDDEN'
  | 'DATABASE_IDENTITY_MISMATCH'
  | 'CLUSTER_IDENTITY_MISMATCH'
  | 'ENVIRONMENT_IDENTITY_UNVERIFIED'
  | 'SCHEMA_INCOMPATIBLE'
  | 'IDENTITY_QUERY_FAILED';

export interface AssistedWriteConfig {
  readonly flag: string | undefined;
  readonly scratchDb: string | undefined;
  readonly clusterId: string | undefined;
}

export interface ActualDatabaseIdentity {
  readonly database: string;
  readonly clusterId: string;
  readonly schema66Present: boolean;
}

export type AssistedWriteAuthorization =
  | { readonly allowed: true; readonly verifiedTarget: { database: string; clusterId: string } }
  | { readonly allowed: false; readonly reason: AssistedWriteDenialReason };

const SCRATCH_DB_PATTERN = /^[a-z_][a-z0-9_]{0,62}$/;
const CLUSTER_ID_PATTERN = /^[0-9]{1,25}$/;

export function parseAssistedWriteConfig(env: Record<string, string | undefined>): AssistedWriteConfig {
  return Object.freeze({
    flag: env.ATLAS_ASSISTED_INCOME_WRITE,
    scratchDb: env.ATLAS_ASSISTED_WRITE_SCRATCH_DB,
    clusterId: env.ATLAS_ASSISTED_WRITE_SCRATCH_CLUSTER_ID,
  });
}

export function evaluateAssistedWriteAuthorization(
  config: AssistedWriteConfig,
  actual: ActualDatabaseIdentity | null,
): AssistedWriteAuthorization {
  if (config.flag !== 'true') return { allowed: false, reason: 'WRITE_FLAG_DISABLED' };
  if (config.scratchDb === undefined || config.scratchDb === '') {
    return { allowed: false, reason: 'SCRATCH_TARGET_NOT_CONFIGURED' };
  }
  if (!SCRATCH_DB_PATTERN.test(config.scratchDb)) {
    return { allowed: false, reason: 'INVALID_SCRATCH_CONFIGURATION' };
  }
  if (config.scratchDb === 'atlas_local') return { allowed: false, reason: 'OWNER_TARGET_FORBIDDEN' };
  if (config.clusterId === undefined || config.clusterId === '') {
    return { allowed: false, reason: 'ENVIRONMENT_IDENTITY_UNVERIFIED' };
  }
  if (!CLUSTER_ID_PATTERN.test(config.clusterId)) {
    return { allowed: false, reason: 'INVALID_SCRATCH_CONFIGURATION' };
  }
  if (actual === null) return { allowed: false, reason: 'IDENTITY_QUERY_FAILED' };
  if (actual.database === 'atlas_local') return { allowed: false, reason: 'OWNER_TARGET_FORBIDDEN' };
  if (actual.database !== config.scratchDb) return { allowed: false, reason: 'DATABASE_IDENTITY_MISMATCH' };
  if (actual.clusterId !== config.clusterId) return { allowed: false, reason: 'CLUSTER_IDENTITY_MISMATCH' };
  if (!actual.schema66Present) return { allowed: false, reason: 'SCHEMA_INCOMPATIBLE' };
  return { allowed: true, verifiedTarget: { database: actual.database, clusterId: actual.clusterId } };
}
@Injectable()
export class AssistedIncomeCandidatesUseCase {
  constructor(
    @Inject(PORTFOLIO_REPOSITORY) private readonly portfolios: IPortfolioRepository,
    @Inject(TRANSACTION_REPOSITORY) private readonly transactions: ITransactionRepository,
    @Inject(INCOME_EVENT_REVISION_REPOSITORY)
    private readonly incomeRevisions: IncomeEventRevisionRepository,
    @Inject(ASSET_REPOSITORY) private readonly assets: IAssetRepository,
    @Inject(INCOME_EVENT_OBSERVATION_REPOSITORY)
    private readonly observations: IIncomeEventObservationRepository,
    @Inject(INCOME_PROVIDER_SYNC_RUN_REPOSITORY)
    private readonly syncRuns: IIncomeProviderSyncRunRepository,
    @Inject(INCOME_ASSISTED_REPOSITORY)
    private readonly assisted: IncomeAssistedRepository,
    @Inject(ACCOUNT_REPOSITORY)
    private readonly accountsRepo: { findByPortfolioId(portfolioId: string): Promise<readonly any[]> },
  ) {}

  /**
   * Centralized positive authorization. Probes the live connection on every
   * call (no caching across reconnects/target changes). Config-only failures
   * deny without touching the database identity probe.
   */
  async authorizeWrite(): Promise<AssistedWriteAuthorization> {
    const config = parseAssistedWriteConfig(process.env);
    // Syntactic pre-checks that do not need the connection:
    const precheck = evaluateAssistedWriteAuthorization(config, null);
    if (!precheck.allowed && precheck.reason !== 'IDENTITY_QUERY_FAILED') return precheck;
    let actual: ActualDatabaseIdentity | null = null;
    try {
      actual = await this.assisted.probeDatabaseIdentity();
    } catch {
      return { allowed: false, reason: 'IDENTITY_QUERY_FAILED' };
    }
    return evaluateAssistedWriteAuthorization(config, actual);
  }

  private async assertWriteAuthorized(): Promise<AssistedWriteAuthorization & { allowed: true }> {
    const auth = await this.authorizeWrite();
    if (!auth.allowed) {
      throw new ForbiddenException({
        code: 'ASSISTED_WRITE_DISABLED',
        message:
          'Modo de revisão. Incorporação de proventos ainda não habilitada neste ambiente (ASSISTED_WRITE_DISABLED).',
      });
    }
    return auth;
  }

  private async assertOwnership(portfolioId: string, userId: string): Promise<void> {
    const portfolio = userId
      ? await this.portfolios.findByIdAndUserId(portfolioId, userId)
      : await this.portfolios.findById(portfolioId);
    if (!portfolio) throw new EntityNotFoundError('Portfolio', portfolioId);
  }

  private async evaluate(
    portfolioId: string,
    userId: string,
    referenceDate: string,
    materialize = false,
  ): Promise<{
    candidates: AssistedCandidateView[];
    items: readonly ProviderReconciliationItem[];
    breakdown: FinancialImpactBreakdown;
    coverage: ProviderCoverageView;
    accountId: string;
    assetIdByTicker: Map<string, string>;
    persisted: boolean;
  }> {
    await this.assertOwnership(portfolioId, userId);
    const [revisions, ledger] = await Promise.all([
      this.incomeRevisions.findByPortfolioId(portfolioId),
      this.transactions.findByPortfolioId(portfolioId),
    ]);
    const assetIds = [
      ...new Set([
        ...revisions.map((r) => r.assetId),
        ...ledger.flatMap((t) => ('assetId' in t && t.assetId ? [String(t.assetId)] : [])),
      ]),
    ];
    const assetMetas = assetIds.length > 0 ? await this.assets.findByIds(assetIds) : [];
    const tickerByAssetId = new Map(assetMetas.map((a) => [String(a.id), a.ticker]));
    const assetIdByTicker = new Map(assetMetas.map((a) => [a.ticker.toUpperCase(), String(a.id)]));

    const portfolioAccounts = await this.accountsRepo.findByPortfolioId(portfolioId);
    const brlAccount = portfolioAccounts.find((a) => String((a as any).currency) === 'BRL') ?? portfolioAccounts[0];
    const accountId =
      revisions[0]?.accountId ??
      (brlAccount ? String((brlAccount as any).id) : '');

    const revInputs: IncomeEventRevisionInput[] = revisions.map((r) => ({
      id: r.id, portfolioId: r.portfolioId, accountId: r.accountId, assetId: r.assetId,
      ticker: tickerByAssetId.get(r.assetId) ?? null, identityKey: r.identityKey, revisionNumber: r.revisionNumber,
      incomeType: r.incomeType, status: r.status, currency: r.currency, declaredDate: r.declaredDate,
      recordDate: r.recordDate, exDate: r.exDate, paymentDate: r.paymentDate, eligibleQuantity: r.eligibleQuantity,
      amountPerUnit: r.amountPerUnit, grossAmount: r.grossAmount, withholdingTax: r.withholdingTax,
      netAmount: r.netAmount, paidTransactionId: r.paidTransactionId,
      provenance: { sourceType: r.sourceType, sourceName: r.sourceName, sourceReference: r.sourceReference, externalId: r.externalId, observedAt: r.observedAt, metadata: r.metadata },
      createdAt: r.createdAt,
    }));
    const canonical = projectCanonicalIncomeEvents({ revisions: revInputs });
    const stored = await this.observations.findByPortfolioId(portfolioId);
    const normObs: NormalizedProviderIncomeObservation[] = stored.map((o) => ({
      provider: o.provider,
      providerEventId: o.providerEventId ?? null,
      providerSourceType: o.providerSourceType as NormalizedProviderIncomeObservation['providerSourceType'],
      sourceAuthorityTier: o.sourceAuthorityTier,
      adapterVersion: o.adapterVersion,
      observedAt: o.observedAt,
      rawPayloadHash: o.rawPayloadHash,
      observationFingerprint: o.observationFingerprint,
      ticker: o.ticker,
      normalizedIncomeType: o.normalizedIncomeType as NormalizedProviderIncomeObservation['normalizedIncomeType'],
      rawLabel: String((o.normalizedPayload as any)?.rawLabel ?? o.normalizedIncomeType),
      observationStatus: 'CONFIRMED',
      currency: o.currency,
      declaredDate: o.declaredDate,
      recordDate: o.recordDate,
      exDate: o.exDate,
      paymentDate: o.paymentDate,
      rawRate: o.rawRate,
      grossAmount: o.grossAmount,
      withholdingTax: o.withholdingTax,
      normalizedPayload: o.normalizedPayload ?? {},
    }));
    const dry = runProviderReconciliationDryRun({
      provider: 'brapi.dev',
      portfolioId,
      accountId,
      referenceDate,
      assetIdByTicker,
      ledgerTransactions: ledger,
      existingCanonicalEvents: canonical,
      fetchResult: { observations: normObs, partialFailure: false, errors: [], requestMetrics: [] },
    });
    const obsByFp = new Map(normObs.map((o) => [o.observationFingerprint, o]));
    const rawCandidates = dry.items.map((item) => {
      const o = obsByFp.get(item.observationFingerprint)!;
      return buildAssistedCandidate({
        item, portfolioId, observationStatus: 'CONFIRMED',
        declaredDate: o.declaredDate, recordDate: o.recordDate, paymentDate: o.paymentDate, referenceDate,
      });
    });
    const breakdown = buildFinancialImpactBreakdown(rawCandidates, dry.items);

    // Coverage from latest sync run (explicit failures, never zero-events).
    const recent = await this.syncRuns.findRecentByPortfolio(portfolioId, 1);
    const latest = recent[0];
    const requested = latest?.requestedAssets ?? [];
    const failedTickers = parseFailedTickers(latest?.errorSummary ?? null);
    const coverage: ProviderCoverageView = {
      status: latest ? latest.status : 'NEVER_QUERIED',
      requestedCount: requested.length,
      succeededTickers: requested.filter((t) => !failedTickers.includes(t)),
      failedTickers: failedTickers.map((t) => ({
        ticker: t,
        code: 'PROVIDER_SYMBOL_REJECTED',
        semantics: 'coverage unavailable (not zero events); commercial cause UNKNOWN',
      })),
      semantics:
        'Provider query coverage only. Distinct from canonical income completeness and from individual settlement coverage.',
    };

    // Materialize candidates ONLY when the positive write authorization
    // succeeded (R2-R1 §19: read-only paths must not persist silently).
    // When not authorized, candidates are derived in memory (schema-65 safe).
    let persisted = materialize;
    const views: AssistedCandidateView[] = [];
    for (let i = 0; i < rawCandidates.length; i++) {
      const c = rawCandidates[i]!;
      const item = dry.items[i]!;
      const o = obsByFp.get(item.observationFingerprint)!;
      const preview = buildPreviewSnapshot({ candidate: c, referenceDate });
      const fp = computePreviewFingerprint(preview);
      let applicationStatus: string | null = null;
      let latestDecision: string | null = null;
      if (persisted) {
        try {
          await this.assisted.upsertCandidate({
            portfolioId,
            candidateId: c.candidateId,
            observationFingerprint: c.observationFingerprint,
            ticker: c.ticker,
            candidateType: c.candidateType,
            temporalClassification: c.temporalClassification,
            proposedCanonicalStatus: c.proposedCanonicalStatus,
            economicIdentityKey: c.economicIdentityKey,
            approvable: c.approvable,
            blockingReasons: c.blockingReasons,
            previewFingerprint: fp,
            evaluationVersion: c.evaluationVersion,
            snapshotJson: preview as unknown as Record<string, unknown>,
          });
          const app = await this.assisted.findApplicationByCandidate(portfolioId, c.candidateId);
          applicationStatus = app ? 'APPLIED' : null;
        } catch (e: any) {
          if (e?.code === 'P2021' || /does not exist/i.test(String(e?.message ?? ''))) {
            persisted = false;
          } else {
            throw e;
          }
        }
      }
      views.push({
        ...c,
        incomeType: (['DIVIDEND', 'JCP', 'FII_INCOME'].includes(String(o.normalizedIncomeType))
          ? o.normalizedIncomeType
          : 'OTHER_INCOME') as AssistedCandidateView['incomeType'],
        assetId: assetIdByTicker.get(c.ticker.toUpperCase()) ?? null,
        declaredDate: o.declaredDate,
        recordDate: o.recordDate,
        paymentDate: o.paymentDate,
        rawRate: o.rawRate,
        sourceProvider: o.provider,
        sourceAuthorityTier: o.sourceAuthorityTier,
        previewFingerprint: fp,
        preview,
        applicationStatus,
        latestDecision,
      });
    }

    return { candidates: views, items: dry.items, breakdown, coverage, accountId, assetIdByTicker, persisted };
  }

  async listCandidates(input: { portfolioId: string; userId: string; referenceDate?: string }) {
    const referenceDate = input.referenceDate ?? todayCivil();
    const auth = await this.authorizeWrite();
    const r = await this.evaluate(input.portfolioId, input.userId, referenceDate, auth.allowed);
    return {
      referenceDate,
      writeEnabled: auth.allowed,
      writeMode: auth.allowed ? 'ASSISTED_WRITE_ENABLED_SCRATCH' : 'ASSISTED_WRITE_DISABLED',
      candidatesPersisted: r.persisted,
      coverage: r.coverage,
      breakdown: r.breakdown,
      candidates: r.candidates,
    };
  }

  async getCandidate(input: { portfolioId: string; userId: string; candidateId: string; referenceDate?: string }) {
    const referenceDate = input.referenceDate ?? todayCivil();
    const auth = await this.authorizeWrite();
    const r = await this.evaluate(input.portfolioId, input.userId, referenceDate, false);
    const found = r.candidates.find((c) => c.candidateId === input.candidateId);
    if (!found) throw new NotFoundException({ code: 'ASSISTED_CANDIDATE_NOT_FOUND', message: 'Candidate not found.' });
    return { referenceDate, writeEnabled: auth.allowed, candidate: found, breakdown: r.breakdown, coverage: r.coverage };
  }

  async approve(input: {
    portfolioId: string; userId: string; candidateId: string;
    snapshotFingerprint: string; reason?: string; idempotencyKey: string;
  }) {
    await this.assertWriteAuthorized();
    const referenceDate = todayCivil();
    const r = await this.evaluate(input.portfolioId, input.userId, referenceDate, true);
    const cand = r.candidates.find((c) => c.candidateId === input.candidateId);
    if (!cand) throw new NotFoundException({ code: 'ASSISTED_CANDIDATE_NOT_FOUND', message: 'Candidate not found.' });
    if (!cand.approvable) {
      throw new ConflictException({ code: 'CANDIDATE_BLOCKED', message: `Candidate blocked: ${cand.blockingReasons.join('; ')}` });
    }
    if (cand.previewFingerprint !== input.snapshotFingerprint) {
      throw new ConflictException({ code: 'STALE_PREVIEW', message: 'Snapshot fingerprint mismatch; new preview required.' });
    }
    try {
      const { decision, created } = await this.assisted.createDecision({
        portfolioId: input.portfolioId,
        candidateId: input.candidateId,
        decision: 'APPROVED',
        actorUserId: input.userId,
        snapshotFingerprint: input.snapshotFingerprint,
        reason: input.reason ?? null,
        idempotencyKey: input.idempotencyKey,
      });
      return { decisionId: decision.id, created, candidateId: input.candidateId, decision: decision.decision };
    } catch (e) {
      if (e instanceof AssistedDecisionConflictError) {
        throw new ConflictException({ code: 'ASSISTED_DECISION_IDEMPOTENCY_CONFLICT', message: e.message });
      }
      throw e;
    }
  }

  async reject(input: {
    portfolioId: string; userId: string; candidateId: string;
    reason?: string; idempotencyKey: string;
  }) {
    await this.assertWriteAuthorized();
    const r = await this.evaluate(input.portfolioId, input.userId, todayCivil(), true);
    const cand = r.candidates.find((c) => c.candidateId === input.candidateId);
    if (!cand) throw new NotFoundException({ code: 'ASSISTED_CANDIDATE_NOT_FOUND', message: 'Candidate not found.' });
    try {
      const { decision, created } = await this.assisted.createDecision({
        portfolioId: input.portfolioId,
        candidateId: input.candidateId,
        decision: 'REJECTED',
        actorUserId: input.userId,
        snapshotFingerprint: cand.previewFingerprint,
        reason: input.reason ?? null,
        idempotencyKey: input.idempotencyKey,
      });
      return { decisionId: decision.id, created, candidateId: input.candidateId, decision: decision.decision };
    } catch (e) {
      if (e instanceof AssistedDecisionConflictError) {
        throw new ConflictException({ code: 'ASSISTED_DECISION_IDEMPOTENCY_CONFLICT', message: e.message });
      }
      throw e;
    }
  }

  async apply(input: {
    portfolioId: string; userId: string; candidateId: string; approvalId: string; idempotencyKey: string;
  }) {
    const auth = await this.assertWriteAuthorized();
    // Idempotent replay BEFORE re-evaluation: same key (or same candidate already
    // applied) returns the existing material result without re-deriving candidates.
    await this.assertOwnership(input.portfolioId, input.userId);
    const byKey = await this.assisted.findApplicationByIdempotencyKey(input.portfolioId, input.idempotencyKey);
    if (byKey) {
      return { outcome: 'ALREADY_APPLIED' as const, applicationId: byKey.id, revisionId: byKey.revisionId, revisionNumber: byKey.revisionNumber, idempotentReplay: true };
    }
    const byCandidate = await this.assisted.findApplicationByCandidate(input.portfolioId, input.candidateId);
    if (byCandidate) {
      return { outcome: 'ALREADY_APPLIED' as const, applicationId: byCandidate.id, revisionId: byCandidate.revisionId, revisionNumber: byCandidate.revisionNumber, idempotentReplay: true };
    }
    const referenceDate = todayCivil();
    const r = await this.evaluate(input.portfolioId, input.userId, referenceDate, true);
    const cand = r.candidates.find((c) => c.candidateId === input.candidateId);
    if (!cand) throw new NotFoundException({ code: 'ASSISTED_CANDIDATE_NOT_FOUND', message: 'Candidate not found.' });
    if (!cand.approvable) {
      throw new ConflictException({ code: 'CANDIDATE_BLOCKED', message: `Candidate blocked: ${cand.blockingReasons.join('; ')}` });
    }
    const row = await this.assisted.findCandidate(input.portfolioId, input.candidateId);
    if (!row) throw new ConflictException({ code: 'STALE_PREVIEW', message: 'Candidate snapshot not persisted; re-preview required.' });
    // Approval must exist, belong to this portfolio/candidate, and bind the exact current snapshot.
    const approved = await this.assisted.findDecisionById(input.portfolioId, input.approvalId);
    if (
      !approved ||
      approved.decision !== 'APPROVED' ||
      approved.candidateId !== input.candidateId ||
      approved.snapshotFingerprint !== cand.previewFingerprint
    ) {
      throw new ConflictException({ code: 'APPROVAL_REQUIRED', message: 'Explicit approval bound to the current snapshot is required before apply.' });
    }
    const item = r.items.find((i) => i.observationFingerprint === cand.observationFingerprint)!;
    const identityKey = cand.proposedIdentityKey ?? cand.economicIdentityKey;
    if (!identityKey || !cand.assetId || !cand.proposedCanonicalStatus) {
      throw new ConflictException({ code: 'CANDIDATE_BLOCKED', message: 'Missing identity/asset/status for canonical append.' });
    }
    const result = await this.assisted.commitApplication({
      portfolioId: input.portfolioId,
      candidateId: input.candidateId,
      candidateRowId: row.id,
      decisionId: approved.id,
      idempotencyKey: input.idempotencyKey,
      expectedFingerprint: cand.previewFingerprint,
      expectedDatabase: auth.verifiedTarget.database,
      expectedClusterId: auth.verifiedTarget.clusterId,
      allowExistingIdentity: cand.candidateType === 'REVISION_REQUIRED',
      revision: {
        portfolioId: input.portfolioId,
        accountId: r.accountId,
        assetId: cand.assetId,
        identityKey,
        incomeType: cand.incomeType,
        status: cand.proposedCanonicalStatus,
        currency: 'BRL',
        declaredDate: cand.declaredDate,
        recordDate: cand.recordDate,
        paymentDate: cand.paymentDate,
        eligibleQuantity: cand.eligibleQuantity,
        amountPerUnit: cand.rawRate,
        grossAmount: cand.grossAmount ?? '0',
        withholdingTax: item.proposedWithholdingTax ?? null,
        netAmount: cand.netAmount ?? '0',
        paidTransactionId: null,
        sourceType: 'PROVIDER',
        sourceName: cand.sourceProvider,
        sourceReference: cand.observationFingerprint,
        externalId: item.providerEventId ?? null,
        observedAt: new Date(),
        metadata: {
          assistedCandidateId: cand.candidateId,
          decisionId: approved.id,
          snapshotFingerprint: cand.previewFingerprint,
          temporalClassification: cand.temporalClassification,
          evaluationVersion: cand.evaluationVersion,
        },
      },
    });
    if (result.outcome === 'TARGET_DENIED') {
      throw new ForbiddenException({ code: 'ASSISTED_WRITE_DISABLED', message: result.reason });
    }
    if (result.outcome === 'STALE' || result.outcome === 'DUPLICATE_IDENTITY') {
      throw new ConflictException({ code: result.outcome, message: result.reason });
    }
    return result;
  }

}

function parseFailedTickers(errorSummary: string | null): string[] {
  if (!errorSummary) return [];
  const out: string[] = [];
  const re = /rejected symbol ([A-Z0-9.]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(errorSummary)) !== null) out.push(m[1]!);
  return [...new Set(out)];
}

