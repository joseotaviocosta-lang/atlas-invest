import { describe, it, expect } from 'vitest';
import { Currency, Money, Quantity } from '@atlas/domain';
import {
  buildTransferCostPreview,
  PreviewPositionState,
  PreviewQuote,
} from '../../apps/api/src/application/performance/performance-transfer-cost-preview';
import {
  deriveTransferEvidence,
  TransferCostEvidenceInput,
  TransferEvidenceRecord,
} from '../../apps/api/src/application/performance/performance-transfer-evidence';
import {
  computeReconstructionEvidenceFingerprint,
  evaluateTransferCostPersistencePolicy,
  evaluateTransferCostReconstructionConfirmation,
  ExistingTransferCostReconstruction,
  OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY,
  OWNER_DECLARATION_COST_POLICY_VERSION,
  planHistoricalAcquisitionReconstructionEvent,
  SELECTED_TRANSFER_COST_POLICY_ID,
  TRANSFER_COST_POLICY_CATALOG,
} from '../../apps/api/src/application/performance/performance-transfer-cost-policy';

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ACCOUNT_ID = '00000000-0000-4000-8000-000000000005';
const LEDGER_FINGERPRINT = 'f'.repeat(64);

interface Spec {
  ticker: string;
  assetId: string;
  transactionId: string;
  quantity: string;
  sold: string;
  evidence: Array<{ id: string; quantity: string; unitCost: string }>;
  total: string;
}

const SPECS: Spec[] = [
  {
    ticker: 'ITSA4',
    assetId: '45fdffad-c00e-4ee0-a35f-447cac367a9d',
    transactionId: 'a994483b-f884-4d17-86cf-4e9b58b2038e',
    quantity: '1200.54',
    sold: '200',
    evidence: [
      { id: 'it-1', quantity: '1000', unitCost: '8.08' },
      { id: 'it-2', quantity: '0.54', unitCost: '8.08' },
      { id: 'it-3', quantity: '200', unitCost: '8.08' },
    ],
    total: '9700.3632',
  },
  {
    ticker: 'JHSF3',
    assetId: '531dfa89-6af2-4b82-b58a-c40846293e21',
    transactionId: '04dd37d7-d41a-46c5-800b-314a4a690bbb',
    quantity: '600',
    sold: '200',
    evidence: [
      { id: 'jh-1', quantity: '400', unitCost: '7.48' },
      { id: 'jh-2', quantity: '200', unitCost: '7.48' },
    ],
    total: '4488',
  },
  {
    ticker: 'SAPR4',
    assetId: 'b7b2c97c-d98d-46c0-a8a7-f612e9afec6e',
    transactionId: 'aa9fae27-92e3-4503-a0af-bd900843d396',
    quantity: '3300',
    sold: '800',
    evidence: [
      { id: 'sp-1', quantity: '2500', unitCost: '3.47' },
      { id: 'sp-2', quantity: '800', unitCost: '3.47' },
    ],
    total: '11451',
  },
];

function evidenceOf(spec: Spec): TransferCostEvidenceInput[] {
  return spec.evidence.map((row) => ({
    id: row.id,
    evidenceType: 'BROKERAGE_NOTE',
    source: 'MANUAL_CONFIRMED',
    quantityCovered: row.quantity,
    unitCost: row.unitCost,
    totalCost: Money.from(row.unitCost, 'BRL' as Currency)
      .multiply(Quantity.from(row.quantity))
      .amount,
    currency: 'BRL',
    acquisitionDate: '2018-10-10',
    evidenceDate: null,
    status: 'VERIFIED',
    sourceReference: 'app',
    notes: null,
    version: 2,
    confirmedBy: 'owner',
    confirmedAt: '2026-11-18T13:40:31.972Z',
    supersedesId: null,
  }));
}

function recordOf(
  spec: Spec,
  overrides: Partial<Parameters<typeof deriveTransferEvidence>[0]> = {},
): TransferEvidenceRecord {
  return deriveTransferEvidence({
    transactionId: spec.transactionId,
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_ID,
    accountName: 'Custódia Principal',
    institutionId: '00000000-0000-4000-8000-000000000004',
    institutionName: 'B3 / Corretora Principal',
    institutionType: 'BROKER',
    assetId: spec.assetId,
    ticker: spec.ticker,
    assetName: spec.ticker,
    assetType: 'STOCK',
    exchange: 'BVMF',
    currency: 'BRL' as Currency,
    tradeDate: '2025-12-31',
    settlementDate: null,
    quantity: spec.quantity,
    source: 'B3',
    provider: 'B3',
    externalId: null,
    notes: 'relatorio-consolidado-anual-2025.xlsx',
    createdAt: '2026-11-06T17:39:02.394Z',
    currentAccountQuantity: Quantity.from(spec.quantity).subtract(Quantity.from(spec.sold)).value,
    currentPortfolioQuantity: Quantity.from(spec.quantity).subtract(Quantity.from(spec.sold)).value,
    currentTotalCost: null,
    currentAverageCost: null,
    currentCostBasisStatus: 'INCOMPLETE',
    totalAcquisitionQuantity: spec.quantity,
    transferAcquisitionSharePercent: '100',
    appliedTransferStatus: 'UNMATCHED_IN',
    appliedTransferCarriedCost: null,
    appliedTransferCostBasisStatus: 'INCOMPLETE',
    priorBrokerReference: null,
    evidence: evidenceOf(spec),
    impactedMetrics: ['TWR', 'SERIES', 'INITIAL_POSITION', 'COST'],
    affectedPresets: ['1M', '3M', '6M', 'YTD', '1Y', 'INCEPTION'],
    ...overrides,
  });
}

function policyOf(spec: Spec, record = recordOf(spec)) {
  return evaluateTransferCostPersistencePolicy({
    record,
    verifiedEvidence: record.evidence.verifiedRecords,
    soldAfterTransfer: [
      {
        transactionId: 'sell-1',
        tradeDate: '2026-10-08',
        quantity: spec.sold,
      },
    ],
    remainingGapCodes: [
      'MISSING_EXTERNAL_CASH_FLOWS',
      'CORPORATE_ACTION_GAP',
      'MISSING_QUOTE_HISTORY',
      'UNKNOWN_OPENING_CAPITAL',
    ],
    twrStatus: 'PARTIAL',
  });
}

function impactOf(spec: Spec) {
  const total = Money.from(spec.total, 'BRL' as Currency);
  const unit = total.divide(Quantity.from(spec.quantity));
  const consumed = unit.multiply(Quantity.from(spec.sold));
  return {
    declaredHistoricalCost: total.amount,
    projectedCostConsumedBySales: consumed.amount,
    projectedRemainingCost: total.subtract(consumed).amount,
    soldAfterTransferQuantity: spec.sold,
    currentQuantity: Quantity.from(spec.quantity).subtract(Quantity.from(spec.sold)).value,
  };
}

const ITSA4 = SPECS[0]!;

describe('APP-23D-R3B-R2: policy decision matrix', () => {
  it('evaluates all four policies and selects exactly one', () => {
    expect(TRANSFER_COST_POLICY_CATALOG.map((item) => item.id)).toEqual(['A', 'B', 'C', 'D']);
    expect(TRANSFER_COST_POLICY_CATALOG.filter((item) => item.selected)).toHaveLength(1);
    expect(SELECTED_TRANSFER_COST_POLICY_ID).toBe('C');
    expect(TRANSFER_COST_POLICY_CATALOG.find((item) => item.selected)?.id).toBe('C');
  });

  it('exposes the selected policy contract exhaustively and fail-closed', () => {
    const policy = policyOf(ITSA4);
    expect(policy.policyVersion).toBe(OWNER_DECLARATION_COST_POLICY_VERSION);
    expect(policy.selectedPolicyId).toBe('C');
    expect(policy.evaluatedPolicyIds).toEqual(['A', 'B', 'C', 'D']);
    expect(policy.persistenceEligibility).toBe('ELIGIBLE_CONDITIONAL');
    expect(policy.blockers).toEqual([]);
    expect(policy.documentaryPromotionAllowed).toBe(false);
    expect(policy.primaryDocumentRequiredForDocumentedStatus).toBe(true);
    expect(policy.confirmationStrength).toBe('CHECKBOX_AND_SECOND_STEP');
    expect(policy.confirmationIsTwoStep).toBe(true);
    expect(policy.preCheckedByDefault).toBe(false);
    expect(policy.fiscalReviewRequired).toBe(true);
    expect(policy.persistenceEnabled).toBe(false);
    expect(policy.disabledReason).toBe('OWNER_WRITE_DISABLED_PHASE_R3B_R2');
    expect(policy.requiredAcknowledgements.length).toBeGreaterThanOrEqual(3);
  });

  it('accepts the three real owner cases under the conditional policy', () => {
    for (const spec of SPECS) {
      const policy = policyOf(spec);
      expect(policy.persistenceEligibility, spec.ticker).toBe('ELIGIBLE_CONDITIONAL');
      expect(policy.blockers, spec.ticker).toEqual([]);
      expect(policy.eligibilityReasons).toContain('COVERAGE_IS_100_PERCENT');
    }
  });
});

describe('APP-23D-R3B-R2: owner declaration never becomes documentary proof', () => {
  it('keeps evidence strength OWNER_DECLARATION_ONLY and primary document absent', () => {
    const policy = policyOf(ITSA4);
    expect(policy.evidenceStrength).toBe('OWNER_DECLARATION_ONLY');
    expect(policy.internalRecordStatus).toBe('VERIFIED');
    expect(policy.documentaryStatus).toBe('PRIMARY_DOCUMENT_ABSENT');
    expect(policy.documentaryPromotionAllowed).toBe(false);
  });

  it('separates internal record status from documentary strength in the preview response', () => {
    const record = recordOf(ITSA4);
    const policy = policyOf(ITSA4, record);
    const saleBase = {
      transactionId: 'b5097c50-7040-4b9f-963a-543b9ed4164b',
      tradeDate: '2026-10-08',
      quantity: '200',
      unitPrice: '16.10',
    };
    const before: PreviewPositionState = {
      quantity: Quantity.from(ITSA4.quantity).subtract(Quantity.from(ITSA4.sold)).value,
      totalCost: null,
      averageCost: null,
      costBasisStatus: 'INCOMPLETE',
      appliedTransferStatus: 'UNMATCHED_IN',
      carriedCost: null,
      realizedDisposals: [
        {
          ...saleBase,
          status: 'INCOMPLETE',
          costBasisRemoved: null,
          realizedGainLoss: null,
          realizedReturnPercentage: null,
        },
      ],
    };
    const projected: PreviewPositionState = {
      ...before,
      totalCost: '8084.3632',
      averageCost: '8.08',
      costBasisStatus: 'KNOWN',
      appliedTransferStatus: 'MATCHED',
      carriedCost: ITSA4.total,
      realizedDisposals: [
        {
          ...saleBase,
          status: 'KNOWN',
          costBasisRemoved: '1616',
          realizedGainLoss: '1604',
          realizedReturnPercentage: '99.25742574257425742574257425742574257426',
        },
      ],
    };
    const quote: PreviewQuote = {
      assetId: ITSA4.assetId,
      price: '13.05',
      currency: 'BRL',
      asOf: '2026-11-25',
      receivedAt: '2026-11-25T17:38:49.388Z',
      source: 'BRAPI',
      status: 'EOD',
      freshness: 'FRESH',
      providerSymbol: ITSA4.ticker,
    };
    const response = buildTransferCostPreview({
      generatedAt: '2026-11-25T18:00:00.000Z',
      record,
      verifiedEvidence: record.evidence.verifiedRecords,
      before,
      projected,
      valuationBefore: {
        assetId: ITSA4.assetId,
        ticker: ITSA4.ticker,
        quantity: before.quantity,
        currency: 'BRL' as Currency,
        totalCost: null,
        averageCost: null,
        marketValue: { amount: '13057.047', currency: 'BRL' },
        unrealizedGainLoss: null,
        unrealizedGainLossPercent: null,
        status: 'COST_INCOMPLETE',
        messages: [],
      } as never,
      valuationAfter: {
        assetId: ITSA4.assetId,
        ticker: ITSA4.ticker,
        quantity: projected.quantity,
        currency: 'BRL' as Currency,
        totalCost: '8084.3632',
        averageCost: '8.08',
        marketValue: { amount: '13057.047', currency: 'BRL' },
        unrealizedGainLoss: { amount: '4972.6838', currency: 'BRL' },
        unrealizedGainLossPercent: '61.51',
        status: 'VALUED',
        messages: [],
      } as never,
      quote,
      gaps: [],
      expectedLedgerFingerprint: LEDGER_FINGERPRINT,
    });
    expect(response.evidence.strength).toBe('OWNER_DECLARATION_ONLY');
    expect(response.evidence.internalStatus).toBe('VERIFIED');
    expect(response.evidence.documentaryStatus).toBe('PRIMARY_DOCUMENT_ABSENT');
    expect(response.policy.persistenceEnabled).toBe(false);
    expect(response.policy.documentaryPromotionAllowed).toBe(false);
    expect(response.expectedEvidenceFingerprint).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('APP-23D-R3B-R2: gap transition and confidence dimensions', () => {
  it('resolves only the operational transfer-cost component', () => {
    const policy = policyOf(ITSA4);
    expect(policy.gapTransition.current).toBe('EVIDENCE_PENDING');
    expect(policy.gapTransition.afterOperationalApplication).toBe('OWNER_DECLARATION_APPLIED');
    expect(policy.gapTransition.documentary).toBe('DOCUMENTARY_EVIDENCE_PENDING');
    expect(policy.gapTransition.terminalDocumented).toBe('DOCUMENTED');
    expect(policy.gapTransition.rejected).toBe('REJECTED');
    expect(policy.gapTransition.operationalGapCloses).toBe(true);
    expect(policy.gapTransition.documentaryGapCloses).toBe(false);
  });

  it('keeps TWR partial and the documentary gap visible after operational application', () => {
    const policy = policyOf(ITSA4);
    expect(policy.confidence.before.performance.twrStatus).toBe('PARTIAL');
    expect(policy.confidence.afterOperationalApplication.performance.twrStatus).toBe('PARTIAL');
    expect(policy.confidence.afterOperationalApplication.performance.documentaryGapRemains).toBe(true);
    expect(policy.confidence.afterOperationalApplication.documentary.status).toBe('INCOMPLETE');
    expect(policy.confidence.afterOperationalApplication.costCalculation.status).toBe('COMPLETE');
    expect(policy.confidence.afterOperationalApplication.costCalculation.documented).toBe(false);
    expect(policy.confidence.afterOperationalApplication.costCalculation.basis).toBe(
      'OWNER_DECLARATION',
    );
    expect(policy.confidence.afterOperationalApplication.taxEvidence.status).toBe(
      'OWNER_DECLARATION_ONLY',
    );
    expect(policy.confidence.afterOperationalApplication.performance.externalFlowGapRemains).toBe(
      true,
    );
  });
});

describe('APP-23D-R3B-R2: reconstruction event provenance', () => {
  it('carries every required provenance field and preserves multiple lots', () => {
    const record = recordOf(ITSA4);
    const policy = policyOf(ITSA4, record);
    const evidenceFingerprint = computeReconstructionEvidenceFingerprint({
      verifiedEvidence: record.evidence.verifiedRecords,
      documentaryStatus: policy.documentaryStatus,
      evidenceStrength: policy.evidenceStrength,
    });
    const event = planHistoricalAcquisitionReconstructionEvent({
      record,
      verifiedEvidence: record.evidence.verifiedRecords,
      policy,
      impact: impactOf(ITSA4),
      principalId: 'principal-owner',
      confirmedAt: '2026-11-25T21:00:00.000Z',
      evidenceFingerprint,
    });

    expect(event.eventType).toBe('HISTORICAL_ACQUISITION_RECONSTRUCTION_EVENT');
    expect(event.sourceTransferTransactionId).toBe(ITSA4.transactionId);
    expect(event.assetId).toBe(ITSA4.assetId);
    expect(event.quantityCovered).toBe(ITSA4.quantity);
    expect(event.declaredHistoricalCost).toBe('9700.3632');
    expect(event.currency).toBe('BRL');
    expect(event.evidenceStrength).toBe('OWNER_DECLARATION_ONLY');
    expect(event.documentaryStatus).toBe('PRIMARY_DOCUMENT_ABSENT');
    expect(event.evidenceRecordIds).toEqual(['it-1', 'it-2', 'it-3']);
    expect(event.evidenceFingerprint).toBe(evidenceFingerprint);
    expect(event.humanActor.principalId).toBe('principal-owner');
    expect(event.humanActor.acknowledgementKey).toBe(OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY);
    expect(event.confirmedAt).toBe('2026-11-25T21:00:00.000Z');
    expect(event.sourceType).toBe('OWNER_DECLARATION_CONFIRMED');
    expect(event.reason).toBe('OWNER_DECLARED_HISTORICAL_COST_WITHOUT_PRIMARY_DOCUMENT');
    expect(event.policyVersion).toBe(OWNER_DECLARATION_COST_POLICY_VERSION);
    expect(event.sourceLot.lots).toHaveLength(3);
    expect(event.sourceLot.lots.map((lot) => lot.quantity)).toEqual(['1000', '0.54', '200']);
  });

  it('keeps effective financial date separate from custody and recording dates', () => {
    const record = recordOf(ITSA4);
    const policy = policyOf(ITSA4, record);
    const fingerprint = computeReconstructionEvidenceFingerprint({
      verifiedEvidence: record.evidence.verifiedRecords,
      documentaryStatus: policy.documentaryStatus,
      evidenceStrength: policy.evidenceStrength,
    });
    const event = planHistoricalAcquisitionReconstructionEvent({
      record,
      verifiedEvidence: record.evidence.verifiedRecords,
      policy,
      impact: impactOf(ITSA4),
      principalId: 'principal-owner',
      confirmedAt: '2026-11-25T21:00:00.000Z',
      evidenceFingerprint: fingerprint,
    });
    expect(event.bitemporal.effectiveFinancialDate).toBe('2018-10-10');
    expect(event.bitemporal.effectiveCustodyDate).toBe('2025-12-31');
    expect(event.bitemporal.systemRecordedAt).toBe('2026-11-25T21:00:00.000Z');
    expect(event.bitemporal.appliedAt).toBe('CUSTODY_DATE_BOUNDARY');
    expect(event.bitemporal.ledgerOrderKey).toContain('2025-12-31::');
    expect(event.sourceLot.originCustody).toBe('EXTERNAL_UNTRACKED_ACCOUNT');
    expect(event.sourceLot.destinationAccountCustodyOnAcquisitionDate).toBe(false);
  });

  it('never pretends a new trade happened and never mutates the original transfer', () => {
    const record = recordOf(ITSA4);
    const frozen = JSON.stringify(record);
    const policy = policyOf(ITSA4, record);
    const fingerprint = computeReconstructionEvidenceFingerprint({
      verifiedEvidence: record.evidence.verifiedRecords,
      documentaryStatus: policy.documentaryStatus,
      evidenceStrength: policy.evidenceStrength,
    });
    const event = planHistoricalAcquisitionReconstructionEvent({
      record,
      verifiedEvidence: record.evidence.verifiedRecords,
      policy,
      impact: impactOf(ITSA4),
      principalId: 'principal-owner',
      confirmedAt: '2026-11-25T21:00:00.000Z',
      evidenceFingerprint: fingerprint,
    });
    expect(event.immutability).toEqual({
      appendOnly: true,
      originalTransferMutated: false,
      createsCashMovement: false,
      changesQuantity: false,
      changesMarketValue: false,
      createsNewTrade: false,
      newTransactionTypeAdded: false,
    });
    expect(JSON.stringify(record)).toBe(frozen);
  });

  it('keeps the prior institution unknown instead of inventing a broker', () => {
    const record = recordOf(ITSA4);
    const policy = policyOf(ITSA4, record);
    const fingerprint = computeReconstructionEvidenceFingerprint({
      verifiedEvidence: record.evidence.verifiedRecords,
      documentaryStatus: policy.documentaryStatus,
      evidenceStrength: policy.evidenceStrength,
    });
    const event = planHistoricalAcquisitionReconstructionEvent({
      record,
      verifiedEvidence: record.evidence.verifiedRecords,
      policy,
      impact: impactOf(ITSA4),
      principalId: 'principal-owner',
      confirmedAt: '2026-11-25T21:00:00.000Z',
      evidenceFingerprint: fingerprint,
    });
    expect(event.sourceLot.priorInstitution.status).toBe('UNKNOWN');
    expect(event.sourceLot.priorInstitution.name).toBeNull();
    expect(event.sourceLot.priorInstitution.accountReference).toBeNull();
    expect(JSON.stringify(event)).not.toContain('XP INVESTIMENTOS');
    expect(event.destinationInstitutionName).toBe('B3 / Corretora Principal');
  });

  it('records the sold quantity audit and the realized-result recalculation flag', () => {
    const record = recordOf(ITSA4);
    const policy = policyOf(ITSA4, record);
    const impact = impactOf(ITSA4);
    const fingerprint = computeReconstructionEvidenceFingerprint({
      verifiedEvidence: record.evidence.verifiedRecords,
      documentaryStatus: policy.documentaryStatus,
      evidenceStrength: policy.evidenceStrength,
    });
    const event = planHistoricalAcquisitionReconstructionEvent({
      record,
      verifiedEvidence: record.evidence.verifiedRecords,
      policy,
      impact,
      principalId: 'principal-owner',
      confirmedAt: '2026-11-25T21:00:00.000Z',
      evidenceFingerprint: fingerprint,
    });
    expect(event.soldQuantityAudit.subsequentSoldQuantity).toBe('200');
    expect(event.soldQuantityAudit.remainingQuantity).toBe('1000.54');
    expect(event.soldQuantityAudit.costConsumedBySales).toBe('1616');
    expect(event.soldQuantityAudit.remainingCost).toBe('8084.3632');
    expect(event.soldQuantityAudit.historicalRealizedResultRecalculationRequired).toBe(true);
    expect(event.taxConsequences.fiscalReviewRequired).toBe(true);
    expect(event.taxConsequences.automaticTaxRewriteForbidden).toBe(true);
    expect(event.taxConsequences.reasonCodes).toContain(
      'HISTORICAL_REALIZED_RESULT_RECALCULATION_REQUIRED',
    );
  });
});

describe('APP-23D-R3B-R2: confirmation write harness (in-memory only)', () => {
  function harness(
    overrides: Partial<Parameters<typeof evaluateTransferCostReconstructionConfirmation>[0]> = {},
  ) {
    const record = recordOf(ITSA4);
    const policy = policyOf(ITSA4, record);
    const evidenceFingerprint = computeReconstructionEvidenceFingerprint({
      verifiedEvidence: record.evidence.verifiedRecords,
      documentaryStatus: policy.documentaryStatus,
      evidenceStrength: policy.evidenceStrength,
    });
    return evaluateTransferCostReconstructionConfirmation({
      request: {
        portfolioId: PORTFOLIO_ID,
        gapId: record.gapId,
        expectedLedgerFingerprint: LEDGER_FINGERPRINT,
        expectedEvidenceFingerprint: evidenceFingerprint,
        acknowledgement: true,
        acknowledgementKey: OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY,
        policyVersion: OWNER_DECLARATION_COST_POLICY_VERSION,
      },
      record,
      verifiedEvidence: record.evidence.verifiedRecords,
      policy,
      currentLedgerFingerprint: LEDGER_FINGERPRINT,
      impact: impactOf(ITSA4),
      existingReconstructions: [],
      principalId: 'principal-owner',
      confirmedAt: '2026-11-25T21:00:00.000Z',
      ...overrides,
    });
  }

  it('is eligible with a full audit event and no persistence side effect', () => {
    const result = harness();
    expect(result.outcome).toBe('ELIGIBLE');
    expect(result.httpStatus).toBe(200);
    expect(result.event?.evidenceStrength).toBe('OWNER_DECLARATION_ONLY');
    expect(result.event?.policyVersion).toBe(OWNER_DECLARATION_COST_POLICY_VERSION);
  });

  it('requires explicit acknowledgement (never pre-checked)', () => {
    const result = harness({
      request: {
        portfolioId: PORTFOLIO_ID,
        gapId: recordOf(ITSA4).gapId,
        expectedLedgerFingerprint: LEDGER_FINGERPRINT,
        expectedEvidenceFingerprint: computeReconstructionEvidenceFingerprint({
          verifiedEvidence: recordOf(ITSA4).evidence.verifiedRecords,
          documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
          evidenceStrength: 'OWNER_DECLARATION_ONLY',
        }),
        acknowledgement: false,
        acknowledgementKey: OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY,
        policyVersion: OWNER_DECLARATION_COST_POLICY_VERSION,
      },
    });
    expect(result.outcome).toBe('ACKNOWLEDGEMENT_REQUIRED');
    expect(result.httpStatus).toBe(400);
    expect(result.code).toBe('TRANSFER_RECONSTRUCTION.ACKNOWLEDGEMENT_REQUIRED');
    expect(result.event).toBeNull();
  });

  it('rejects a stale preview with 409 STALE_PREVIEW', () => {
    const result = harness({ currentLedgerFingerprint: 'a'.repeat(64) });
    expect(result.outcome).toBe('STALE_PREVIEW');
    expect(result.httpStatus).toBe(409);
    expect(result.code).toBe('TRANSFER_RECONSTRUCTION.STALE_PREVIEW');
  });

  it('rejects changed evidence with 409 EVIDENCE_CHANGED', () => {
    const result = harness({
      verifiedEvidence: recordOf(ITSA4).evidence.verifiedRecords.map((row, index) =>
        index === 0 ? { ...row, totalCost: '9999' } : row,
      ),
    });
    expect(result.outcome).toBe('EVIDENCE_CHANGED');
    expect(result.httpStatus).toBe(409);
  });

  it('rejects a mismatched policy version with 409', () => {
    const result = harness({
      request: {
        portfolioId: PORTFOLIO_ID,
        gapId: recordOf(ITSA4).gapId,
        expectedLedgerFingerprint: LEDGER_FINGERPRINT,
        expectedEvidenceFingerprint: 'x',
        acknowledgement: true,
        acknowledgementKey: OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY,
        policyVersion: 'OWNER_DECLARATION_COST_POLICY_V0',
      },
    });
    expect(result.outcome).toBe('POLICY_VERSION_MISMATCH');
    expect(result.httpStatus).toBe(409);
  });

  it('returns an idempotent exact duplicate (200) for identical repeated confirmation', () => {
    const record = recordOf(ITSA4);
    const policy = policyOf(ITSA4, record);
    const evidenceFingerprint = computeReconstructionEvidenceFingerprint({
      verifiedEvidence: record.evidence.verifiedRecords,
      documentaryStatus: policy.documentaryStatus,
      evidenceStrength: policy.evidenceStrength,
    });
    const existing: ExistingTransferCostReconstruction = {
      eventId: 'tcr_existing',
      sourceTransferTransactionId: ITSA4.transactionId,
      appliedCost: '9700.3632',
      appliedAcquisitionDate: '2018-10-10',
      policyVersion: OWNER_DECLARATION_COST_POLICY_VERSION,
      evidenceFingerprint,
      status: 'ACTIVE',
    };
    const result = harness({ existingReconstructions: [existing] });
    expect(result.outcome).toBe('EXACT_DUPLICATE');
    expect(result.httpStatus).toBe(200);
    expect(result.duplicateOf).toBe('tcr_existing');
    expect(result.event).toBeNull();
  });

  it('rejects a conflicting reconstruction with 409', () => {
    const existing: ExistingTransferCostReconstruction = {
      eventId: 'tcr_existing',
      sourceTransferTransactionId: ITSA4.transactionId,
      appliedCost: '8000',
      appliedAcquisitionDate: '2018-10-10',
      policyVersion: OWNER_DECLARATION_COST_POLICY_VERSION,
      evidenceFingerprint: 'b'.repeat(64),
      status: 'ACTIVE',
    };
    const result = harness({ existingReconstructions: [existing] });
    expect(result.outcome).toBe('CONFLICTING_RECONSTRUCTION');
    expect(result.httpStatus).toBe(409);
    expect(result.code).toBe('TRANSFER_RECONSTRUCTION.CONFLICTING_RECONSTRUCTION');
  });

  it('rejects coverage above the transferred quantity with 422', () => {
    const record = recordOf({
      ...ITSA4,
      evidence: [...ITSA4.evidence, { id: 'it-extra', quantity: '1', unitCost: '8.08' }],
    });
    const policy = policyOf(ITSA4, record);
    const result = harness({
      record,
      verifiedEvidence: record.evidence.verifiedRecords,
      policy,
      request: {
        portfolioId: PORTFOLIO_ID,
        gapId: record.gapId,
        expectedLedgerFingerprint: LEDGER_FINGERPRINT,
        expectedEvidenceFingerprint: computeReconstructionEvidenceFingerprint({
          verifiedEvidence: record.evidence.verifiedRecords,
          documentaryStatus: policy.documentaryStatus,
          evidenceStrength: policy.evidenceStrength,
        }),
        acknowledgement: true,
        acknowledgementKey: OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY,
        policyVersion: OWNER_DECLARATION_COST_POLICY_VERSION,
      },
    });
    expect(result.outcome).toBe('QUANTITY_EXCEEDS_TRANSFER');
    expect(result.httpStatus).toBe(422);
  });

  it('rejects incomplete coverage with 422', () => {
    const record = recordOf({
      ...ITSA4,
      evidence: [{ id: 'partial', quantity: '1000', unitCost: '8.08' }],
    });
    const policy = policyOf(ITSA4, record);
    const result = harness({
      record,
      verifiedEvidence: record.evidence.verifiedRecords,
      policy,
      request: {
        portfolioId: PORTFOLIO_ID,
        gapId: record.gapId,
        expectedLedgerFingerprint: LEDGER_FINGERPRINT,
        expectedEvidenceFingerprint: computeReconstructionEvidenceFingerprint({
          verifiedEvidence: record.evidence.verifiedRecords,
          documentaryStatus: policy.documentaryStatus,
          evidenceStrength: policy.evidenceStrength,
        }),
        acknowledgement: true,
        acknowledgementKey: OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY,
        policyVersion: OWNER_DECLARATION_COST_POLICY_VERSION,
      },
    });
    expect(result.outcome).toBe('COVERAGE_INCOMPLETE');
    expect(result.httpStatus).toBe(422);
  });

  it('rejects inconsistent custody quantities (sold + current != transfer)', () => {
    const result = harness({
      impact: { ...impactOf(ITSA4), currentQuantity: '999' },
    });
    expect(result.outcome).toBe('CUSTODY_QUANTITY_INCONSISTENT');
    expect(result.httpStatus).toBe(422);
  });

  it('rejects ineligible policies with 422 and their blockers', () => {
    const ineligibleRecord = recordOf(ITSA4, {
      evidence: evidenceOf(ITSA4).map((row) => ({ ...row, currency: 'USD' })),
    });
    const policy = policyOf(ITSA4, ineligibleRecord);
    expect(policy.persistenceEligibility).toBe('NOT_ELIGIBLE');
    expect(policy.blockers).toContain('EVIDENCE_CURRENCY_MISMATCH');
    const result = harness({
      record: ineligibleRecord,
      verifiedEvidence: ineligibleRecord.evidence.verifiedRecords,
      policy,
      request: {
        portfolioId: PORTFOLIO_ID,
        gapId: ineligibleRecord.gapId,
        expectedLedgerFingerprint: LEDGER_FINGERPRINT,
        expectedEvidenceFingerprint: computeReconstructionEvidenceFingerprint({
          verifiedEvidence: ineligibleRecord.evidence.verifiedRecords,
          documentaryStatus: policy.documentaryStatus,
          evidenceStrength: policy.evidenceStrength,
        }),
        acknowledgement: true,
        acknowledgementKey: OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY,
        policyVersion: OWNER_DECLARATION_COST_POLICY_VERSION,
      },
    });
    expect(result.outcome).toBe('NOT_ELIGIBLE');
    expect(result.httpStatus).toBe(422);
  });
});

describe('APP-23D-R3B-R2: no persistence in this phase', () => {
  it('never enables persistence and never promotes documentary status', () => {
    for (const spec of SPECS) {
      const policy = policyOf(spec);
      expect(policy.persistenceEnabled).toBe(false);
      expect(policy.documentaryPromotionAllowed).toBe(false);
      expect(policy.evidenceStrength).toBe('OWNER_DECLARATION_ONLY');
      expect(policy.documentaryStatus).toBe('PRIMARY_DOCUMENT_ABSENT');
      expect(policy.confidence.afterOperationalApplication.documentary.status).toBe('INCOMPLETE');
    }
  });
});
