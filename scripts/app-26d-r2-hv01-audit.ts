/* eslint-disable no-console */
// APP-26D-R2 owner read-only audit: temporal + financial breakdown of real candidates.
import { readFileSync, writeFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import {
  AssetRepository,
  IncomeEventObservationRepository,
  IncomeEventRevisionRepository,
  IncomeProviderSyncRunRepository,
  TransactionMapper,
  TransactionRepository,
} from '@atlas/database';
import {
  buildAssistedCandidate,
  buildFinancialImpactBreakdown,
  buildPreviewSnapshot,
  computePreviewFingerprint,
  projectCanonicalIncomeEvents,
  runProviderReconciliationDryRun,
  type IncomeEventRevisionInput,
  type NormalizedProviderIncomeObservation,
} from '@atlas/income-engine';
import { RunIncomeProviderDryRunUseCase } from '../apps/api/src/application/portfolios/run-income-provider-dry-run.use-case';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const REF_DATE = process.argv[2] ?? '2026-12-18';

function ownerUrl(): string {
  const line = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.+)$/m)?.[1] ?? '';
  return line.trim().replace(/^["']|["']$/g, '').replace('/atlas_dev', '/atlas_local');
}

async function main() {
  const prisma = new PrismaClient({ datasources: { db: { url: ownerUrl() } } });
  try {
    const accounts = await prisma.account.findMany({ where: { portfolioId: PORTFOLIO_ID }, select: { id: true, currency: true } });
    const accountId = (accounts.find((a) => a.currency === 'BRL') ?? accounts[0])!.id;
    const revRepo = new IncomeEventRevisionRepository(prisma);
    const txRepo = new TransactionRepository(prisma);
    const assetRepo = new AssetRepository(prisma);
    const obsRepo = new IncomeEventObservationRepository(prisma);
    const revisions = await revRepo.findByPortfolioId(PORTFOLIO_ID);
    const ledgerTxs = await txRepo.findByPortfolioId(PORTFOLIO_ID);
    const allAssetIds = [...new Set([...revisions.map((r) => r.assetId), ...ledgerTxs.flatMap((t) => ('assetId' in t && t.assetId ? [String(t.assetId)] : []))])];
    const assets = await assetRepo.findByIds(allAssetIds);
    const assetIdByTicker = new Map(assets.map((a) => [a.ticker.toUpperCase(), String(a.id)]));
    const tickerByAssetId = new Map(assets.map((a) => [String(a.id), a.ticker]));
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
    const storedObs = await obsRepo.findByPortfolioId(PORTFOLIO_ID);
    const observations: NormalizedProviderIncomeObservation[] = storedObs.map((o: any) => ({
      provider: o.provider,
      providerEventId: o.providerEventId ?? null,
      providerSourceType: o.providerSourceType,
      sourceAuthorityTier: o.sourceAuthorityTier,
      adapterVersion: o.adapterVersion,
      observedAt: o.observedAt instanceof Date ? o.observedAt.toISOString() : String(o.observedAt),
      rawPayloadHash: o.rawPayloadHash,
      observationFingerprint: o.observationFingerprint,
      ticker: o.ticker,
      normalizedIncomeType: o.normalizedIncomeType,
      rawLabel: String((o.normalizedPayload as any)?.rawLabel ?? o.normalizedIncomeType),
      observationStatus: 'CONFIRMED',
      currency: o.currency,
      declaredDate: o.declaredDate,
      recordDate: o.recordDate,
      exDate: o.exDate,
      paymentDate: o.paymentDate,
      rawRate: o.rawRate != null ? String(o.rawRate) : null,
      grossAmount: o.grossAmount != null ? String(o.grossAmount) : null,
      withholdingTax: o.withholdingTax != null ? String(o.withholdingTax) : null,
      normalizedPayload: o.normalizedPayload ?? {},
    }));
    const dry = runProviderReconciliationDryRun({
      provider: 'brapi.dev', portfolioId: PORTFOLIO_ID, accountId, referenceDate: REF_DATE,
      assetIdByTicker, ledgerTransactions: ledgerTxs, existingCanonicalEvents: canonical,
      fetchResult: { observations, partialFailure: false, errors: [], requestMetrics: [] },
    });
    const obsByFp = new Map(observations.map((o) => [o.observationFingerprint, o]));
    const candidates = dry.items.map((item) => {
      const o = obsByFp.get(item.observationFingerprint)!;
      return buildAssistedCandidate({
        item, portfolioId: PORTFOLIO_ID, observationStatus: 'CONFIRMED',
        declaredDate: o.declaredDate, recordDate: o.recordDate, paymentDate: o.paymentDate, referenceDate: REF_DATE,
      });
    });
    const breakdown = buildFinancialImpactBreakdown(candidates, dry.items);
    const syncRepo = new IncomeProviderSyncRunRepository(prisma);
    void syncRepo;
    const components = dry.items.map((item) => {
      const o = obsByFp.get(item.observationFingerprint)!;
      const c = candidates.find((x) => x.observationFingerprint === item.observationFingerprint)!;
      const preview = buildPreviewSnapshot({ candidate: c, referenceDate: REF_DATE });
      return {
        candidateId: c.candidateId,
        previewFingerprint: computePreviewFingerprint(preview),
        incomeType: o.normalizedIncomeType,
        sourceProvider: o.provider,
        sourceAuthorityTier: o.sourceAuthorityTier,
        ticker: item.ticker, observationFingerprint: item.observationFingerprint,
        proposedIdentityKey: item.proposedIdentityKey, matchedIdentityKey: item.matchedIdentityKey,
        declaredDate: o.declaredDate, recordDate: o.recordDate, paymentDate: o.paymentDate,
        rawRate: o.rawRate, eligibleQuantity: item.eligibleQuantity,
        grossAmount: item.proposedGrossAmount, netAmount: item.proposedNetAmount,
        legacyReceivableDeltaNet: item.receivableDeltaNet,
        economicOutcome: item.outcome, temporalClassification: c.temporalClassification,
        approvable: c.approvable, blockingReasons: c.blockingReasons,
        proposedCanonicalStatus: c.proposedCanonicalStatus,
      };
    });
    const audit = {
      schemaVersion: 'app-26d-r2.previous-delta-audit.v1', generatedAt: new Date().toISOString(),
      referenceDate: REF_DATE,
      legacyProjectedDeltaNet: dry.projectedReceivableDeltaNet,
      note: 'Legacy projectedReceivableDeltaNet summed net amounts of all NEW candidates as PAYABLE/ENTITLED regardless of paymentDate vs referenceDate (provider-reconciliation.ts proposedStatus). Past-due unconfirmed events were therefore labeled receivable. R2 decomposition below supersedes semantics; legacy total preserved for reconciliation.',
      breakdown, counts: dry.counts,
      byTemporal: candidates.reduce((m: any, c) => { m[c.temporalClassification] = (m[c.temporalClassification] || 0) + 1; return m; }, {}),
      byOutcome: dry.items.reduce((m: any, i) => { m[i.outcome] = (m[i.outcome] || 0) + 1; return m; }, {}),
      approvableCount: candidates.filter((c) => c.approvable).length,
      components,
    };
    writeFileSync('hv-logs/app-26d-r2-hv01-financial-semantics-replay.json', JSON.stringify(audit, null, 2));
    writeFileSync('hv-logs/app-26d-r2-hv01-temporal-classification.json', JSON.stringify({
      schemaVersion: 'app-26d-r2.temporal.v1', generatedAt: audit.generatedAt, referenceDate: REF_DATE,
      byTemporal: audit.byTemporal, breakdown, components: components.map((c) => ({
        ticker: c.ticker, recordDate: c.recordDate, paymentDate: c.paymentDate,
        temporalClassification: c.temporalClassification, economicOutcome: c.economicOutcome, approvable: c.approvable,
      })),
    }, null, 2));
    console.log(`AUDIT ref=${REF_DATE} legacyDelta=${dry.projectedReceivableDeltaNet}`);
    console.log(`BREAKDOWN ${JSON.stringify(breakdown)}`);
    console.log(`BY_TEMPORAL ${JSON.stringify(audit.byTemporal)} APPROVABLE=${audit.approvableCount}/${candidates.length}`);
    void RunIncomeProviderDryRunUseCase;
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => { console.error('R2_AUDIT_ERROR', e instanceof Error ? e.message : String(e)); process.exit(1); });
