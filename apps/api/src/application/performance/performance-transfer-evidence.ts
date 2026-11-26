/**
 * APP-23D-R3B â€” domestic TRANSFER_IN evidence & cost reconstruction discovery.
 *
 * Pure, deterministic derivation. It never creates, infers or persists a cost or
 * acquisition date. It only classifies the evidence that already exists and the
 * evidence that is still missing.
 */
import { Money, Quantity, Currency } from '@atlas/domain';
import { computePerformanceGapFingerprint } from './performance-evidence-gap';

export const TRANSFER_EVIDENCE_READINESSES = [
  'NOT_READY',
  'PARTIAL_EVIDENCE',
  'READY_FOR_PREVIEW',
  'READY_FOR_HUMAN_CONFIRMATION',
] as const;
export type TransferEvidenceReadiness = (typeof TRANSFER_EVIDENCE_READINESSES)[number];

export const TRANSFER_EVIDENCE_STRENGTHS = [
  'PRIMARY',
  'SUPPORTING',
  'OWNER_DECLARATION_ONLY',
  'INSUFFICIENT',
] as const;
export type TransferEvidenceStrength = (typeof TRANSFER_EVIDENCE_STRENGTHS)[number];

export const TRANSFER_EVIDENCE_STATUSES = [
  'VERIFIED',
  'REVIEW_REQUIRED',
  'REJECTED',
  'DRAFT',
] as const;
export type TransferEvidenceStatus = (typeof TRANSFER_EVIDENCE_STATUSES)[number];

export interface TransferCostEvidenceInput {
  id: string;
  evidenceType: string;
  source: string;
  quantityCovered: string;
  unitCost: string | null;
  totalCost: string | null;
  currency: string;
  acquisitionDate: string;
  evidenceDate: string | null;
  status: string;
  sourceReference: string;
  notes: string | null;
  version: number;
  confirmedBy: string | null;
  confirmedAt: string | null;
  supersedesId: string | null;
}

export interface TransferEvidenceInput {
  transactionId: string;
  portfolioId: string;
  accountId: string;
  accountName: string;
  institutionId: string;
  institutionName: string;
  institutionType: string;
  assetId: string;
  ticker: string;
  assetName: string;
  assetType: string;
  exchange: string;
  currency: Currency;
  tradeDate: string;
  settlementDate: string | null;
  quantity: string;
  source: string;
  provider: string | null;
  externalId: string | null;
  notes: string | null;
  createdAt: string;
  currentAccountQuantity: string | null;
  currentPortfolioQuantity: string | null;
  currentTotalCost: string | null;
  currentAverageCost: string | null;
  currentCostBasisStatus: string | null;
  totalAcquisitionQuantity: string;
  transferAcquisitionSharePercent: string | null;
  appliedTransferStatus: string | null;
  appliedTransferCarriedCost: string | null;
  appliedTransferCostBasisStatus: string | null;
  /** Optional future field: proven prior-broker reference from a document. */
  priorBrokerReference?: { name: string; sourceReference: string } | null;
  /** APP-23D-R3B-R3 — persisted owner-declared cost reconstruction, if any. */
  reconstruction?: TransferReconstructionSummary | null;
  evidence: readonly TransferCostEvidenceInput[];
  impactedMetrics: readonly string[];
  affectedPresets: readonly string[];
}

export interface TransferReconstructionSummary {
  eventId: string;
  appliedCost: string;
  appliedUnitCost: string;
  acquisitionDate: string;
  evidenceStrength: string;
  documentaryStatus: string;
  policyVersion: string;
  recordedAt: string;
}

export interface TransferEvidenceItem {
  type: string;
  labelKey: string;
  detail?: string;
}

export interface TransferChecklistItem {
  key: string;
  labelKey: string;
  status: 'PRESENT' | 'PARTIAL' | 'MISSING';
  detail?: string;
}

export interface TransferEvidenceRecord {
  gapId: string;
  traceIds: string[];
  transactionId: string;
  portfolioId: string;
  accountId: string;
  accountName: string;
  institutionId: string;
  institutionName: string;
  institutionType: string;
  asset: {
    id: string;
    ticker: string;
    name: string;
    type: string;
    exchange: string;
    currency: string;
  };
  type: 'TRANSFER_IN';
  tradeDate: string;
  settlementDate: string | null;
  currency: string;
  quantity: string;
  source: string;
  provider: string | null;
  externalId: string | null;
  notes: string | null;
  createdAt: string;
  currentPosition: {
    accountQuantity: string | null;
    portfolioQuantity: string | null;
    totalCost: string | null;
    averageCost: string | null;
    costBasisStatus: string | null;
  };
  quantityProvenance: {
    transferQuantity: string;
    totalAcquisitionQuantity: string;
    transferAcquisitionSharePercent: string | null;
    fullyTransferOriginated: boolean;
  };
  appliedTransfer: {
    status: string | null;
    carriedCost: string | null;
    costBasisStatus: string | null;
  };
  evidence: {
    verifiedRecords: TransferCostEvidenceInput[];
    historyRecords: TransferCostEvidenceInput[];
    coveredQuantity: string;
    coveragePercent: string;
    totalHistoricalCost: string | null;
    unitCosts: string[];
    acquisitionDates: string[];
    strength: TransferEvidenceStrength;
  };
  evidencePresent: TransferEvidenceItem[];
  evidenceMissing: TransferEvidenceItem[];
  checklist: TransferChecklistItem[];
  readiness: TransferEvidenceReadiness;
  impactedMetrics: string[];
  affectedPresets: string[];
  taxImpactSummary: {
    status: 'UNKNOWN' | 'POTENTIALLY_MATERIAL' | 'NOT_APPLICABLE';
    detailKey: string;
  };
  reconstruction: TransferReconstructionSummary | null;
  previewDesign: {
    contract: 'TRANSFER_IN_COST_PREVIEW_V1';
    writeReady: false;
    blockers: string[];
    noteKey: string;
  };
}

export interface TransferEvidenceSummary {
  total: number;
  readyForPreview: number;
  readyForHumanConfirmation: number;
  partialEvidence: number;
  notReady: number;
  primaryDocumentMissing: number;
}

export interface TransferEvidenceResult {
  summary: TransferEvidenceSummary;
  records: TransferEvidenceRecord[];
}

const PRIMARY_EVIDENCE_TYPES = new Set([
  'BROKERAGE_NOTE',
  'TRADE_CONFIRMATION',
  'BROKER_STATEMENT',
  'ANNUAL_TAX_STATEMENT',
  'OFFICIAL_POSITION_REPORT',
]);

function sumQuantity(values: readonly string[]): Quantity {
  return values.reduce((acc, value) => acc.add(Quantity.from(value)), Quantity.from('0'));
}

function unique(values: readonly string[]): string[] {
  return Array.from(new Set(values));
}

function strengthOf(verified: readonly TransferCostEvidenceInput[]): TransferEvidenceStrength {
  if (verified.length === 0) return 'INSUFFICIENT';
  const imported = verified.filter((item) => item.source !== 'MANUAL_CONFIRMED');
  if (imported.length === 0) return 'OWNER_DECLARATION_ONLY';
  if (imported.some((item) => PRIMARY_EVIDENCE_TYPES.has(item.evidenceType))) return 'PRIMARY';
  return 'SUPPORTING';
}

function totalCostOf(
  verified: readonly TransferCostEvidenceInput[],
  currency: Currency,
): string | null {
  if (verified.length === 0) return null;
  let total = Money.zero(currency);
  for (const item of verified) {
    if (item.totalCost !== null) {
      total = total.add(Money.from(item.totalCost, currency));
      continue;
    }
    if (item.unitCost !== null) {
      const derived = Quantity.from(item.unitCost).multiply(Quantity.from(item.quantityCovered));
      total = total.add(Money.from(derived.value, currency));
      continue;
    }
    return null;
  }
  return total.amount;
}

function readinessOf(input: {
  transferQuantity: Quantity;
  coveredQuantity: Quantity;
  hasCost: boolean;
  hasDates: boolean;
  strength: TransferEvidenceStrength;
}): TransferEvidenceReadiness {
  if (input.coveredQuantity.isZero() || input.strength === 'INSUFFICIENT') return 'NOT_READY';
  const fullCoverage = input.coveredQuantity.compare(input.transferQuantity) >= 0;
  if (!fullCoverage || !input.hasCost || !input.hasDates) return 'PARTIAL_EVIDENCE';
  if (input.strength === 'PRIMARY' || input.strength === 'SUPPORTING') return 'READY_FOR_PREVIEW';
  return 'READY_FOR_HUMAN_CONFIRMATION';
}

export function deriveTransferEvidence(input: TransferEvidenceInput): TransferEvidenceRecord {
  const transferQuantity = Quantity.from(input.quantity);
  const verified = input.evidence.filter((item) => item.status === 'VERIFIED');
  const coveredQuantity = sumQuantity(verified.map((item) => item.quantityCovered));
  const coveragePercent = transferQuantity.isZero()
    ? '0'
    : coveredQuantity.divide(transferQuantity).multiply(Quantity.from('100')).value;
  const totalHistoricalCost = totalCostOf(verified, input.currency);
  const unitCosts = unique(
    verified.map((item) => item.unitCost).filter((value): value is string => Boolean(value)),
  );
  const acquisitionDates = unique(verified.map((item) => item.acquisitionDate));
  const strength = strengthOf(verified);
  const hasCost = totalHistoricalCost !== null;
  const hasDates = acquisitionDates.length > 0;
  const fullCoverage = coveredQuantity.compare(transferQuantity) >= 0;
  const readiness = readinessOf({
    transferQuantity,
    coveredQuantity,
    hasCost,
    hasDates,
    strength,
  });

  const gapId = computePerformanceGapFingerprint({
    code: 'TRANSFER_IN_COST_INCOMPLETE',
    scope: 'ASSET',
    affectedAssetIds: [input.assetId],
    evidenceFromDate: input.tradeDate,
    evidenceToDate: input.tradeDate,
  });
  const openingGapId = computePerformanceGapFingerprint({
    code: 'INCOMPLETE_OPENING_POSITION_HISTORY',
    scope: 'ASSET',
    affectedAssetIds: [input.assetId],
    evidenceFromDate: input.tradeDate,
    evidenceToDate: input.tradeDate,
  });

  const hasPriorBroker = Boolean(input.priorBrokerReference?.name);
  const hasPrimaryDocument = strength === 'PRIMARY';
  const hasSupportingDocument = strength === 'PRIMARY' || strength === 'SUPPORTING';

  const evidencePresent: TransferEvidenceItem[] = [
    {
      type: 'TRANSFER_RECORD',
      labelKey: 'EVIDENCE.TRANSFER_RECORD',
      detail: `${input.quantity} cotas em ${input.tradeDate} Â· ${input.institutionName}`,
    },
  ];
  if (input.notes?.toLowerCase().includes('relatorio-consolidado')) {
    evidencePresent.push({
      type: 'POSITION_REPORT',
      labelKey: 'EVIDENCE.POSITION_REPORT',
      detail: 'RelatÃ³rio consolidado anual importado (posiÃ§Ã£o; sem custo de aquisiÃ§Ã£o).',
    });
  }
  if (verified.length > 0) {
    evidencePresent.push({
      type: 'COST_BASIS_EVIDENCE',
      labelKey: 'EVIDENCE.COST_BASIS_EVIDENCE',
      detail: `${verified.length} registro(s) VERIFIED Â· ${coveredQuantity.value} cotas Â· custo ${
        totalHistoricalCost ?? 'indefinido'
      } ${input.currency}`,
    });
  }

  const evidenceMissing: TransferEvidenceItem[] = [];
  if (!hasPrimaryDocument) {
    evidenceMissing.push({
      type: 'PRIMARY_BROKER_DOCUMENT',
      labelKey: 'EVIDENCE.PRIMARY_BROKER_DOCUMENT',
      detail: 'Nota de corretagem / confirmaÃ§Ã£o de negociaÃ§Ã£o original.',
    });
  }
  if (!hasPriorBroker) {
    evidenceMissing.push({
      type: 'PRIOR_BROKER_STATEMENT',
      labelKey: 'EVIDENCE.PRIOR_BROKER_STATEMENT',
      detail: 'Extrato de custÃ³dia ou posiÃ§Ã£o da corretora anterior.',
    });
  }
  if (!input.appliedTransferStatus || input.appliedTransferStatus === 'UNMATCHED_IN') {
    evidenceMissing.push({
      type: 'CUSTODY_TRANSFER_STATEMENT',
      labelKey: 'EVIDENCE.CUSTODY_TRANSFER_STATEMENT',
      detail: 'Comprovante da transferÃªncia com instituiÃ§Ã£o de origem.',
    });
  }
  if (strength === 'OWNER_DECLARATION_ONLY') {
    evidenceMissing.push({
      type: 'PRIMARY_COST_DOCUMENT',
      labelKey: 'EVIDENCE.PRIMARY_COST_DOCUMENT',
      detail: 'Documento primÃ¡rio que comprove o custo e a data original.',
    });
  }

  const checklist: TransferChecklistItem[] = [
    {
      key: 'originalQuantity',
      labelKey: 'TRANSFER_CHECKLIST.ORIGINAL_QUANTITY',
      status: transferQuantity.isZero() ? 'MISSING' : fullCoverage ? 'PRESENT' : 'PARTIAL',
      detail: `TransferÃªncia ${input.quantity}; evidÃªncia cobre ${coveredQuantity.value}.`,
    },
    {
      key: 'originalAcquisitionDate',
      labelKey: 'TRANSFER_CHECKLIST.ORIGINAL_ACQUISITION_DATE',
      status: !hasDates ? 'MISSING' : fullCoverage ? 'PRESENT' : 'PARTIAL',
      detail: acquisitionDates.length > 0 ? acquisitionDates.join(', ') : undefined,
    },
    {
      key: 'historicalCost',
      labelKey: 'TRANSFER_CHECKLIST.HISTORICAL_COST',
      status: !hasCost ? 'MISSING' : fullCoverage ? 'PRESENT' : 'PARTIAL',
      detail:
        totalHistoricalCost !== null
          ? `${totalHistoricalCost} ${input.currency} (${unitCosts.join(', ') || 'custo unitÃ¡rio'})`
          : undefined,
    },
    {
      key: 'priorBroker',
      labelKey: 'TRANSFER_CHECKLIST.PRIOR_BROKER',
      status: hasPriorBroker ? 'PRESENT' : 'MISSING',
      detail: input.priorBrokerReference?.name,
    },
    {
      key: 'supportingDocument',
      labelKey: 'TRANSFER_CHECKLIST.SUPPORTING_DOCUMENT',
      status: hasPrimaryDocument ? 'PRESENT' : hasSupportingDocument ? 'PARTIAL' : 'MISSING',
      detail: hasPrimaryDocument
        ? input.priorBrokerReference?.sourceReference
        : 'EvidÃªncia confirmada manualmente; documento primÃ¡rio nÃ£o localizado.',
    },
  ];

  const blockers: string[] = ['HUMAN_CONFIRMATION_REQUIRED'];
  if (!hasPrimaryDocument) blockers.push('PRIMARY_DOCUMENT_MISSING');
  if (!hasPriorBroker) blockers.push('PRIOR_BROKER_UNKNOWN');
  if (readiness === 'NOT_READY' || readiness === 'PARTIAL_EVIDENCE') {
    blockers.push('COST_EVIDENCE_INCOMPLETE');
  }

  return {
    gapId,
    traceIds: [gapId, openingGapId],
    transactionId: input.transactionId,
    portfolioId: input.portfolioId,
    accountId: input.accountId,
    accountName: input.accountName,
    institutionId: input.institutionId,
    institutionName: input.institutionName,
    institutionType: input.institutionType,
    asset: {
      id: input.assetId,
      ticker: input.ticker,
      name: input.assetName,
      type: input.assetType,
      exchange: input.exchange,
      currency: input.currency,
    },
    type: 'TRANSFER_IN',
    tradeDate: input.tradeDate,
    settlementDate: input.settlementDate,
    currency: input.currency,
    quantity: input.quantity,
    source: input.source,
    provider: input.provider,
    externalId: input.externalId,
    notes: input.notes,
    createdAt: input.createdAt,
    currentPosition: {
      accountQuantity: input.currentAccountQuantity,
      portfolioQuantity: input.currentPortfolioQuantity,
      totalCost: input.currentTotalCost,
      averageCost: input.currentAverageCost,
      costBasisStatus: input.currentCostBasisStatus,
    },
    quantityProvenance: {
      transferQuantity: transferQuantity.value,
      totalAcquisitionQuantity: input.totalAcquisitionQuantity,
      transferAcquisitionSharePercent: input.transferAcquisitionSharePercent,
      fullyTransferOriginated:
        input.transferAcquisitionSharePercent === '100' ||
        Quantity.from(input.totalAcquisitionQuantity).compare(transferQuantity) === 0,
    },
    appliedTransfer: {
      status: input.appliedTransferStatus,
      carriedCost: input.appliedTransferCarriedCost,
      costBasisStatus: input.appliedTransferCostBasisStatus,
    },
    evidence: {
      verifiedRecords: [...verified],
      historyRecords: [...input.evidence],
      coveredQuantity: coveredQuantity.value,
      coveragePercent,
      totalHistoricalCost,
      unitCosts,
      acquisitionDates,
      strength,
    },
    evidencePresent,
    evidenceMissing,
    checklist,
    readiness,
    impactedMetrics: [...input.impactedMetrics],
    affectedPresets: [...input.affectedPresets],
    taxImpactSummary: {
      status:
        readiness === 'NOT_READY'
          ? 'UNKNOWN'
          : readiness === 'PARTIAL_EVIDENCE'
            ? 'UNKNOWN'
            : 'POTENTIALLY_MATERIAL',
      detailKey: 'TAX_IMPACT.TRANSFER_COST_AFFECTS_FUTURE_CAPITAL_GAIN',
    },
    reconstruction: input.reconstruction ?? null,
    previewDesign: {
      contract: 'TRANSFER_IN_COST_PREVIEW_V1',
      writeReady: false,
      blockers,
      noteKey: 'TRANSFER_PREVIEW.NO_WRITE_IN_DISCOVERY',
    },
  };
}

export function summarizeTransferEvidence(
  records: readonly TransferEvidenceRecord[],
): TransferEvidenceSummary {
  return {
    total: records.length,
    readyForPreview: records.filter((record) => record.readiness === 'READY_FOR_PREVIEW').length,
    readyForHumanConfirmation: records.filter(
      (record) => record.readiness === 'READY_FOR_HUMAN_CONFIRMATION',
    ).length,
    partialEvidence: records.filter((record) => record.readiness === 'PARTIAL_EVIDENCE').length,
    notReady: records.filter((record) => record.readiness === 'NOT_READY').length,
    primaryDocumentMissing: records.filter(
      (record) => record.evidence.strength !== 'PRIMARY',
    ).length,
  };
}

