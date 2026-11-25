/* eslint-disable no-console */
/**
 * APP-23D-R3B-R2 — read-only owner-declared cost policy probe.
 *
 * Proves, against the installed pilot runtime:
 *  - the preview exposes the policy with persistence hard-disabled;
 *  - OWNER_DECLARATION_ONLY is never promoted;
 *  - the future confirmation route is NOT exposed (404);
 *  - unauthenticated access is 401 and cross-portfolio access is 404;
 *  - the owner financial baseline is unchanged.
 */
import { PrismaClient } from '@prisma/client';

const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const HEADERS = {
  'Content-Type': 'application/json',
  'x-atlas-client': 'desktop-local',
};
const GAPS = [
  { ticker: 'ITSA4', gapId: 'evg_3e4ae2299545c8e8', expectedCost: '9700.3632' },
  { ticker: 'JHSF3', gapId: 'evg_18dd36c3338af58a', expectedCost: '4488' },
  { ticker: 'SAPR4', gapId: 'evg_9eaacd8823145051', expectedCost: '11451' },
];

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});

interface PreviewData {
  asset: { ticker: string };
  evidence: {
    strength: string;
    internalStatus: string;
    documentaryStatus: string;
    coveragePercent: string;
    declaredTotalCost: string;
  };
  policy: {
    policyVersion: string;
    selectedPolicyId: string;
    evaluatedPolicyIds: string[];
    persistenceEligibility: string;
    evidenceStrength: string;
    documentaryStatus: string;
    documentaryPromotionAllowed: boolean;
    persistenceEnabled: boolean;
    disabledReason: string;
    fiscalReviewRequired: boolean;
    confirmationIsTwoStep: boolean;
    preCheckedByDefault: boolean;
    requiredAcknowledgements: Array<{ key: string; text: string }>;
    gapTransition: { current: string; afterOperationalApplication: string; documentary: string };
    confidence: {
      afterOperationalApplication: {
        costCalculation: { status: string; documented: boolean; basis: string };
        documentary: { status: string };
        taxEvidence: { status: string };
        performance: { twrStatus: string; transferCostComponent: string };
      };
    };
  };
  expectedLedgerFingerprint: string;
  expectedEvidenceFingerprint: string;
  persistenceAllowed: boolean;
  previewState: string;
}

async function ownerBaseline(): Promise<Record<string, number>> {
  const totalTxs = await prisma.transaction.count();
  const portTxs = await prisma.transaction.count({ where: { portfolioId: PORTFOLIO_ID } });
  const brlTxs = await prisma.transaction.count({
    where: { portfolioId: PORTFOLIO_ID, currency: 'BRL' },
  });
  const usdTxs = await prisma.transaction.count({
    where: { portfolioId: PORTFOLIO_ID, currency: 'USD' },
  });
  const fxCount = await prisma.fxEvent.count();
  const assetsCount = await prisma.asset.count();
  const mig: Array<{ count: bigint }> = await prisma.$queryRaw`
    SELECT count(*) FROM _prisma_migrations WHERE rolled_back_at IS NULL`;
  const costEvidence = await prisma.costBasisEvidenceRecord.count();
  const marketQuotes = await prisma.marketQuoteRecord.count();
  const benchmarkObservations = await prisma.benchmarkObservationRecord.count();
  return {
    transactions: totalTxs,
    portfolioTransactions: portTxs,
    brlTransactions: brlTxs,
    usdTransactions: usdTxs,
    fxEvents: fxCount,
    assets: assetsCount,
    migrations: Number(mig[0]?.count ?? 0),
    costBasisEvidence: costEvidence,
    marketQuotes,
    benchmarkObservations,
  };
}

async function main(): Promise<void> {
  const before = await ownerBaseline();
  console.log('BASELINE_BEFORE', JSON.stringify(before));

  const previews: unknown[] = [];
  for (const gap of GAPS) {
    const started = Date.now();
    const response = await fetch(
      `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/transfer-evidence/${gap.gapId}/preview`,
      { method: 'POST', headers: HEADERS, body: '{}' },
    );
    const elapsed = Date.now() - started;
    const body = (await response.json()) as { data?: PreviewData; code?: string; message?: string };
    if (response.status !== 200 || !body.data) {
      throw new Error(`preview ${gap.ticker} failed: ${response.status} ${body.code ?? body.message}`);
    }
    const data = body.data;
    const assertions = {
      httpStatus: response.status,
      elapsedMs: elapsed,
      strength: data.evidence.strength,
      internalStatus: data.evidence.internalStatus,
      documentaryStatus: data.evidence.documentaryStatus,
      coveragePercent: data.evidence.coveragePercent,
      declaredTotalCost: data.evidence.declaredTotalCost,
      expectedCostMatches: data.evidence.declaredTotalCost === gap.expectedCost,
      policyVersion: data.policy.policyVersion,
      selectedPolicyId: data.policy.selectedPolicyId,
      evaluatedPolicies: data.policy.evaluatedPolicyIds.join(','),
      eligibility: data.policy.persistenceEligibility,
      policyStrength: data.policy.evidenceStrength,
      policyDocumentary: data.policy.documentaryStatus,
      promotionAllowed: data.policy.documentaryPromotionAllowed,
      persistenceEnabled: data.policy.persistenceEnabled,
      disabledReason: data.policy.disabledReason,
      fiscalReviewRequired: data.policy.fiscalReviewRequired,
      confirmationIsTwoStep: data.policy.confirmationIsTwoStep,
      preCheckedByDefault: data.policy.preCheckedByDefault,
      acknowledgementCount: data.policy.requiredAcknowledgements.length,
      gapCurrent: data.policy.gapTransition.current,
      gapOperational: data.policy.gapTransition.afterOperationalApplication,
      gapDocumentary: data.policy.gapTransition.documentary,
      operationalCostStatus: data.policy.confidence.afterOperationalApplication.costCalculation.status,
      operationalDocumented:
        data.policy.confidence.afterOperationalApplication.costCalculation.documented,
      operationalBasis: data.policy.confidence.afterOperationalApplication.costCalculation.basis,
      documentaryAfter: data.policy.confidence.afterOperationalApplication.documentary.status,
      taxEvidenceAfter: data.policy.confidence.afterOperationalApplication.taxEvidence.status,
      twrAfter: data.policy.confidence.afterOperationalApplication.performance.twrStatus,
      transferComponentAfter:
        data.policy.confidence.afterOperationalApplication.performance.transferCostComponent,
      expectedLedgerFingerprint: data.expectedLedgerFingerprint,
      expectedEvidenceFingerprint: data.expectedEvidenceFingerprint,
      persistenceAllowed: data.persistenceAllowed,
      previewState: data.previewState,
    };
    console.log('PREVIEW', gap.ticker, JSON.stringify(assertions));
    if (
      assertions.strength !== 'OWNER_DECLARATION_ONLY' ||
      assertions.policyStrength !== 'OWNER_DECLARATION_ONLY' ||
      assertions.promotionAllowed !== false ||
      assertions.persistenceEnabled !== false ||
      assertions.preCheckedByDefault !== false ||
      assertions.fiscalReviewRequired !== true ||
      assertions.eligibility !== 'ELIGIBLE_CONDITIONAL' ||
      assertions.operationalDocumented !== false ||
      assertions.twrAfter !== 'PARTIAL' ||
      assertions.documentaryAfter !== 'INCOMPLETE' ||
      assertions.policyVersion !== 'OWNER_DECLARATION_COST_POLICY_V1'
    ) {
      throw new Error(`policy contract violation for ${gap.ticker}`);
    }
    previews.push({ ticker: gap.ticker, ...assertions });
  }

  // The future confirmation route must NOT be exposed in R3B-R2.
  const confirmResponse = await fetch(
    `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/transfer-evidence/${GAPS[0]!.gapId}/confirm`,
    { method: 'POST', headers: HEADERS, body: '{}' },
  );
  const confirmStatus = confirmResponse.status;
  if (confirmStatus !== 404) {
    throw new Error(`confirmation route unexpectedly exposed: ${confirmStatus}`);
  }

  // Unauthenticated preview must be 401.
  const unauthenticated = await fetch(
    `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/transfer-evidence/${GAPS[0]!.gapId}/preview`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
  );

  // Cross-portfolio / unknown asset must be 404 (anti-enumeration).
  const randomPortfolio = await fetch(
    `${API_BASE}/api/v1/portfolios/11111111-1111-4111-8111-111111111111/performance/transfer-evidence/${GAPS[0]!.gapId}/preview`,
    { method: 'POST', headers: HEADERS, body: '{}' },
  );
  const unknownGap = await fetch(
    `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/transfer-evidence/evg_0000000000000000/preview`,
    { method: 'POST', headers: HEADERS, body: '{}' },
  );

  const after = await ownerBaseline();
  console.log('BASELINE_AFTER', JSON.stringify(after));
  const unchanged = Object.keys(before).every(
    (key) =>
      key === 'marketQuotes' ||
      before[key as keyof typeof before] === after[key as keyof typeof after],
  );

  console.log(
    JSON.stringify(
      {
        previews,
        confirmRouteStatus: confirmStatus,
        unauthenticatedStatus: unauthenticated.status,
        randomPortfolioStatus: randomPortfolio.status,
        unknownGapStatus: unknownGap.status,
        ownerBaselineUnchanged: unchanged,
        before,
        after,
      },
      null,
      2,
    ),
  );

  if (
    !unchanged ||
    unauthenticated.status !== 401 ||
    randomPortfolio.status !== 404 ||
    unknownGap.status !== 404
  ) {
    throw new Error('R3B-R2 policy probe failed invariant checks');
  }
  console.log('R3B_R2_POLICY_PROBE_OK');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
