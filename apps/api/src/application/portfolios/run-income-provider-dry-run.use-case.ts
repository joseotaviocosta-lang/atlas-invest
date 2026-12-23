import type {
  IAssetRepository,
  IIncomeEventObservationRepository,
  IIncomeEventRevisionRepository,
  IIncomeProviderSyncRunRepository,
  ITransactionRepository,
} from '@atlas/database';
import {
  projectCanonicalIncomeEvents,
  runProviderReconciliationDryRun,
  type IConfirmedIncomeProviderAdapter,
  type IncomeEventRevisionInput,
  type ProviderReconciliationDryRunResult,
} from '@atlas/income-engine';

export interface RunIncomeProviderDryRunInput {
  readonly portfolioId: string;
  readonly accountId: string;
  readonly referenceDate: string; // YYYY-MM-DD
  readonly stockTickers: readonly string[];
  readonly fiiTickers: readonly string[];
  readonly startDate?: string;
  readonly anomalyDeltaThresholdBrl?: string;
}

export interface RunIncomeProviderDryRunOutput {
  readonly syncRunId: string;
  readonly mode: 'DRY_RUN';
  readonly observationsInserted: number;
  readonly observationsDeduped: number;
  readonly canonicalRevisionsWritten: 0;
  readonly dryRun: ProviderReconciliationDryRunResult;
}

/**
 * APP-26D-R1 — Controlled Provider Dry-Run Use Case (DRY-RUN ONLY).
 *
 * Strictly persists ONLY:
 * - `income_provider_sync_runs` audit row
 * - append-only deduped `income_event_observations` rows
 *
 * NEVER writes to `income_event_revisions` or `transactions`.
 */
export class RunIncomeProviderDryRunUseCase {
  constructor(
    private readonly adapter: IConfirmedIncomeProviderAdapter,
    private readonly syncRunRepo: IIncomeProviderSyncRunRepository,
    private readonly observationRepo: IIncomeEventObservationRepository,
    private readonly revisionRepo: IIncomeEventRevisionRepository,
    private readonly transactionRepo: ITransactionRepository,
    private readonly assetRepo: IAssetRepository,
  ) {}

  async execute(input: RunIncomeProviderDryRunInput): Promise<RunIncomeProviderDryRunOutput> {
    const requestedAssets = [...input.stockTickers, ...input.fiiTickers];
    const startedAt = new Date();

    const syncRun = await this.syncRunRepo.create({
      portfolioId: input.portfolioId,
      provider: this.adapter.providerName,
      mode: 'DRY_RUN',
      startedAt,
      requestedAssets,
    });

    const fetchResult = await this.adapter.fetchConfirmedIncomeEvents({
      stockTickers: input.stockTickers,
      fiiTickers: input.fiiTickers,
      startDate: input.startDate,
    });

    const [revisions, ledgerTxs] = await Promise.all([
      this.revisionRepo.findByPortfolioId(input.portfolioId),
      this.transactionRepo.findByPortfolioId(input.portfolioId),
    ]);

    const allAssetIds = [
      ...new Set([
        ...revisions.map((r) => r.assetId),
        // R1B typecheck hardening: cash-movement transactions carry no assetId
        ...ledgerTxs.flatMap((t) => ('assetId' in t && t.assetId ? [String(t.assetId)] : [])),
      ]),
    ];
    const assets = allAssetIds.length > 0 ? await this.assetRepo.findByIds(allAssetIds) : [];
    const assetIdByTicker = new Map(assets.map((a) => [a.ticker.toUpperCase(), String(a.id)]));
    const tickerByAssetId = new Map(assets.map((a) => [String(a.id), a.ticker]));

    let observationsInserted = 0;
    let observationsDeduped = 0;

    for (const obs of fetchResult.observations) {
      const res = await this.observationRepo.appendIfAbsent({
        portfolioId: input.portfolioId,
        syncRunId: syncRun.id,
        observationFingerprint: obs.observationFingerprint,
        provider: obs.provider,
        providerEventId: obs.providerEventId,
        providerSourceType: obs.providerSourceType,
        sourceAuthorityTier: obs.sourceAuthorityTier,
        ticker: obs.ticker,
        assetId: assetIdByTicker.get(obs.ticker.toUpperCase()) ?? null,
        normalizedIncomeType: obs.normalizedIncomeType,
        currency: obs.currency,
        declaredDate: obs.declaredDate,
        recordDate: obs.recordDate,
        exDate: obs.exDate,
        paymentDate: obs.paymentDate,
        rawRate: obs.rawRate,
        grossAmount: obs.grossAmount,
        withholdingTax: obs.withholdingTax,
        rawPayloadHash: obs.rawPayloadHash,
        adapterVersion: obs.adapterVersion,
        observedAt: new Date(obs.observedAt),
        normalizedPayload: obs.normalizedPayload,
      });
      if (res.created) observationsInserted += 1;
      else observationsDeduped += 1;
    }

    const revInputs: IncomeEventRevisionInput[] = revisions.map((r) => ({
      id: r.id,
      portfolioId: r.portfolioId,
      accountId: r.accountId,
      assetId: r.assetId,
      ticker: tickerByAssetId.get(r.assetId) ?? null,
      identityKey: r.identityKey,
      revisionNumber: r.revisionNumber,
      incomeType: r.incomeType,
      status: r.status,
      currency: r.currency,
      declaredDate: r.declaredDate,
      recordDate: r.recordDate,
      exDate: r.exDate,
      paymentDate: r.paymentDate,
      eligibleQuantity: r.eligibleQuantity,
      amountPerUnit: r.amountPerUnit,
      grossAmount: r.grossAmount,
      withholdingTax: r.withholdingTax,
      netAmount: r.netAmount,
      paidTransactionId: r.paidTransactionId,
      provenance: {
        sourceType: r.sourceType,
        sourceName: r.sourceName,
        sourceReference: r.sourceReference,
        externalId: r.externalId,
        observedAt: r.observedAt,
        metadata: r.metadata,
      },
      createdAt: r.createdAt,
    }));

    const existingCanonicalEvents = projectCanonicalIncomeEvents({ revisions: revInputs });

    const dryRun = runProviderReconciliationDryRun({
      provider: this.adapter.providerName,
      portfolioId: input.portfolioId,
      accountId: input.accountId,
      referenceDate: input.referenceDate,
      assetIdByTicker,
      ledgerTransactions: ledgerTxs,
      existingCanonicalEvents,
      fetchResult,
      anomalyDeltaThresholdBrl: input.anomalyDeltaThresholdBrl,
    });

    await this.syncRunRepo.markFinished({
      id: syncRun.id,
      status: dryRun.status,
      finishedAt: new Date(),
      fetchedCount: dryRun.counts.fetched,
      normalizedCount: dryRun.counts.normalized,
      matchedCount: dryRun.counts.matched,
      newCandidateCount: dryRun.counts.newCandidates,
      revisionCandidateCount: dryRun.counts.revisionCandidates,
      noEntitlementCount: dryRun.counts.noEntitlement,
      ambiguousCount: dryRun.counts.ambiguous,
      conflictCount: dryRun.counts.conflicts,
      unresolvedCount: dryRun.counts.unresolved,
      rejectedCount: dryRun.counts.rejected,
      projectedReceivableDelta: dryRun.projectedReceivableDeltaNet,
      anomalyFlags: dryRun.anomalyFlags,
      errorSummary:
        fetchResult.errors.length > 0
          ? fetchResult.errors.map((e) => `${e.code}: ${e.message}`).join('; ')
          : null,
    });

    return {
      syncRunId: syncRun.id,
      mode: 'DRY_RUN',
      observationsInserted,
      observationsDeduped,
      canonicalRevisionsWritten: 0,
      dryRun,
    };
  }
}
