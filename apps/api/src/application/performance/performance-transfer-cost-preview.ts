import { createHash } from 'node:crypto';
import {
  Currency,
  Money,
  Quantity,
  Transaction,
  TransactionFactory,
  TransferTransaction,
} from '@atlas/domain';
import type { PositionValuation } from '@atlas/valuation-engine';
import {
  PerformanceEvidenceGap,
  PerformanceEvidencePreset,
} from './performance-evidence-gap';
import {
  TransferCostEvidenceInput,
  TransferEvidenceRecord,
} from './performance-transfer-evidence';
import {
  computeReconstructionEvidenceFingerprint,
  evaluateTransferCostPersistencePolicy,
  TransferCostPersistencePolicy,
} from './performance-transfer-cost-policy';

/**
 * APP-23D-R3B-R1 — zero-write transfer cost reconstruction preview.
 *
 * This module is pure/deterministic. It materializes a projected ledger in
 * memory only, reusing the canonical transfer-pair/cost-carry semantics. It
 * never mutates the original ledger, evidence, quotes or confidence state.
 */

export const TRANSFER_COST_PREVIEW_MODEL_VERSION = '1';
export const TRANSFER_COST_PREVIEW_PRESETS: PerformanceEvidencePreset[] = [
  '1M',
  '3M',
  '6M',
  'YTD',
  '1Y',
  'INCEPTION',
];

export class TransferCostPreviewFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'TransferCostPreviewFailure';
  }
}

export interface PreviewRealizedDisposal {
  transactionId: string;
  tradeDate: string;
  quantity: string;
  unitPrice: string;
  status: string;
  costBasisRemoved: string | null;
  realizedGainLoss: string | null;
  realizedReturnPercentage: string | null;
}

export interface PreviewPositionState {
  quantity: string;
  totalCost: string | null;
  averageCost: string | null;
  costBasisStatus: 'KNOWN' | 'INCOMPLETE';
  appliedTransferStatus: string | null;
  carriedCost: string | null;
  realizedDisposals: PreviewRealizedDisposal[];
}

export interface PreviewQuote {
  assetId: string;
  price: string;
  currency: string;
  asOf: string;
  receivedAt: string;
  source: string;
  status: string;
  freshness: string;
  providerSymbol: string;
}

export interface BuildProjectedLedgerInput {
  portfolioId: string;
  transfer: TransferTransaction;
  evidence: readonly TransferCostEvidenceInput[];
  transactions: readonly Transaction[];
}

export interface BuildProjectedLedgerResult {
  transactions: Transaction[];
  originAccountId: string;
  transferGroupId: string;
  projectedTransfer: TransferTransaction;
  syntheticBuyIds: string[];
  syntheticOutId: string;
}

export interface ComputePreviewFingerprintInput {
  portfolioId: string;
  gapId: string;
  assetId: string;
  transferId: string;
  transactions: readonly Transaction[];
  evidence: readonly TransferCostEvidenceInput[];
  before: PreviewPositionState;
  quote: PreviewQuote | null;
  gaps: readonly PerformanceEvidenceGap[];
}

export interface BuildTransferCostPreviewInput {
  generatedAt: string;
  record: TransferEvidenceRecord;
  verifiedEvidence: readonly TransferCostEvidenceInput[];
  before: PreviewPositionState;
  projected: PreviewPositionState;
  valuationBefore: PositionValuation;
  valuationAfter: PositionValuation;
  quote: PreviewQuote | null;
  gaps: readonly PerformanceEvidenceGap[];
  expectedLedgerFingerprint: string;
}

export interface PreviewMoney {
  amount: string;
  currency: string;
}

export interface PreviewEvidenceRecord {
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
  version: number;
  confirmedAt: string | null;
}

export interface PreviewRemainingGap {
  id: string;
  code: string;
  severity: string;
  affectedTickers: string[];
  affectedPresets: string[];
}

export interface PreviewPresetImpact {
  preset: PerformanceEvidencePreset;
  beforeGapCount: number;
  resolvedGapCount: number;
  remainingGapCount: number;
  transferGapRemoved: boolean;
  projectedOverall: 'PARTIAL' | 'COMPLETE' | 'UNCHANGED';
  remainingGapCodes: string[];
}

export interface PreviewConfidenceImpact {
  before: {
    twr: string;
    opening: string;
    series: string;
    costAsset: string;
    costPortfolio: string;
  };
  projected: {
    twr: string;
    opening: string;
    series: string;
    costAsset: string;
    costPortfolio: string;
  };
  transferGapResolvable: boolean;
  resolvedGapIds: string[];
  remainingGapIds: string[];
  remainingGapCount: number;
  remainingGapCodes: string[];
  remainingGaps: PreviewRemainingGap[];
  presetImpact: PreviewPresetImpact[];
  gapStatusBefore: string;
  gapStatusAfter: string;
  falseComplete: false;
}

export interface PreviewRealizedRow {
  transactionId: string;
  tradeDate: string;
  quantity: string;
  unitPrice: string;
  before: {
    status: string;
    costBasisRemoved: string | null;
    realizedGainLoss: string | null;
    realizedReturnPercentage: string | null;
  };
  after: {
    status: string;
    costBasisRemoved: string | null;
    realizedGainLoss: string | null;
    realizedReturnPercentage: string | null;
  };
}

export interface TransferCostPreviewResponse {
  gapId: string;
  transactionId: string;
  portfolioId: string;
  asset: {
    id: string;
    ticker: string;
    name: string;
    type: string;
    exchange: string;
    currency: string;
  };
  transfer: {
    transactionId: string;
    tradeDate: string;
    settlementDate: string | null;
    quantity: string;
    accountId: string;
    accountName: string;
    institutionName: string;
    source: string;
    provider: string | null;
    notes: string | null;
    appliedTransferStatusBefore: string | null;
    appliedTransferStatusProjected: string | null;
    carriedCostProjected: string | null;
  };
  evidence: {
    selectionPolicy: 'ALL_CURRENT_VERIFIED';
    records: PreviewEvidenceRecord[];
    coveredQuantity: string;
    coveragePercent: string;
    declaredTotalCost: string;
    declaredUnitCosts: string[];
    weightedAverageDeclaredUnitCost: string;
    acquisitionDates: string[];
    strength: string;
    internalStatus: 'VERIFIED';
    documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT' | 'PRIMARY_DOCUMENT_PRESENT';
    sourceDisclosureKey: string;
    primaryDocumentStatusKey: string;
  };
  marketSnapshot: {
    quote: PreviewQuote | null;
    price: string | null;
    currency: string;
    asOf: string | null;
    freshness: string | null;
    source: string | null;
  };
  before: {
    quantity: string;
    totalCost: string | null;
    averageCost: string | null;
    costBasisStatus: 'KNOWN' | 'INCOMPLETE';
    appliedTransferStatus: string | null;
    marketValue: PreviewMoney | null;
    unrealizedGainLoss: PreviewMoney | null;
    unrealizedGainLossPercent: string | null;
    valuationStatus: string;
    costConfidence: 'KNOWN' | 'INCOMPLETE';
    realizedDisposals: PreviewRealizedDisposal[];
  };
  projectedAfter: {
    quantity: string;
    totalCost: string | null;
    averageCost: string | null;
    costBasisStatus: 'KNOWN' | 'INCOMPLETE';
    appliedTransferStatus: string | null;
    marketValue: PreviewMoney | null;
    unrealizedGainLoss: PreviewMoney | null;
    unrealizedGainLossPercent: string | null;
    valuationStatus: string;
    costConfidence: 'KNOWN' | 'INCOMPLETE';
    realizedDisposals: PreviewRealizedDisposal[];
  };
  costProjection: {
    declaredHistoricalCost: string;
    declaredUnitCosts: string[];
    weightedAverageDeclaredUnitCost: string;
    transferredQuantity: string;
    currentQuantity: string;
    projectedRemainingCost: string | null;
    projectedAverageCost: string | null;
    projectedCostConsumedBySales: string;
    projectedCostAtTransfer: string;
    quantityInvariant: boolean;
    marketValueInvariant: boolean;
    costDifference: {
      before: string | null;
      after: string | null;
      delta: string | null;
      reason: 'CURRENT_COST_UNKNOWN' | 'PROJECTED_MINUS_CURRENT';
    };
    reconstructionModel: 'HISTORICAL_ACQUISITION_RECONSTRUCTION_EVENT';
    attribution: 'TRANSFER_LOT_CARRIED_COST';
    syntheticOriginArtifact: 'IN_MEMORY_ONLY';
  };
  realizedImpact: {
    hasPriorSales: boolean;
    sales: PreviewRealizedRow[];
    warningKey: string;
  };
  confidenceImpact: PreviewConfidenceImpact;
  performanceImpact: {
    twrValueRecalculated: false;
    twrValueUnchanged: true;
    historicalSeriesValuesUnchanged: true;
    openingConfidenceBefore: string;
    openingConfidenceProjected: string;
    seriesConfidenceBefore: string;
    seriesConfidenceProjected: string;
    costConfidenceAssetBefore: string;
    costConfidenceAssetProjected: string;
    costConfidencePortfolioBefore: string;
    costConfidencePortfolioProjected: string;
    rationaleKey: string;
  };
  taxImpact: {
    status: 'POTENTIALLY_MATERIAL';
    badgeKey: string;
    priorSalesAffected: boolean;
    detailKey: string;
    officialReassessment: false;
  };
  warnings: Array<{
    code: string;
    labelKey: string;
    severity: 'info' | 'warning';
  }>;
  /**
   * APP-23D-R3B-R2 — read-only persistence policy. Persistence stays disabled.
   * The block separates operational cost confidence from documentary proof.
   */
  policy: TransferCostPersistencePolicy;
  expectedLedgerFingerprint: string;
  /** Evidence-only fingerprint used by the future confirmation contract. */
  expectedEvidenceFingerprint: string;
  fingerprintScope: string;
  previewState: 'READY' | 'STALE';
  persistenceAllowed: false;
  generatedAt: string;
  modelVersion: string;
}

function deterministicUuid(seed: string): string {
  const hex = createHash('sha256').update(seed).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(
    17,
    20,
  )}-${hex.slice(20, 32)}`;
}

function sumQuantity(values: readonly string[]): Quantity {
  return values.reduce((acc, value) => acc.add(Quantity.from(value)), Quantity.from('0'));
}

function sumMoney(
  values: readonly { amount: string; currency: string }[],
  currency: Currency,
): Money {
  return values.reduce<Money>(
    (acc, value) => acc.add(Money.from(value.amount, currency)),
    Money.zero(currency),
  );
}

function unique(values: readonly string[]): string[] {
  return Array.from(new Set(values));
}

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

function txField(tx: Transaction, key: string): string | null {
  const record = tx as unknown as Record<string, unknown>;
  const value = record[key];
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    const object = value as { value?: unknown; amount?: unknown; toString?: () => string };
    if (object.value !== undefined) return String(object.value);
    if (object.amount !== undefined) return String(object.amount);
    if (typeof object.toString === 'function') return object.toString();
  }
  return String(value);
}

export function computePreviewLedgerFingerprint(input: ComputePreviewFingerprintInput): string {
  const transactions = [...input.transactions]
    .sort((a, b) => {
      const date = a.tradeDate.toString().localeCompare(b.tradeDate.toString());
      if (date !== 0) return date;
      const created = a.createdAt.toISOString().localeCompare(b.createdAt.toISOString());
      if (created !== 0) return created;
      return String(a.id).localeCompare(String(b.id));
    })
    .map((tx) => ({
      id: String(tx.id),
      type: tx.type,
      assetId: txField(tx, 'assetId'),
      accountId: String(tx.accountId),
      tradeDate: tx.tradeDate.toString(),
      currency: String(tx.currency),
      quantity: txField(tx, 'quantity'),
      unitPrice: txField(tx, 'unitPrice'),
      amount: txField(tx, 'amount'),
      fees: txField(tx, 'fees'),
      taxes: txField(tx, 'taxes'),
      factor: txField(tx, 'factor'),
      transferGroupId: txField(tx, 'transferGroupId'),
      createdAt: tx.createdAt.toISOString(),
    }));

  const evidence = [...input.evidence]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((row) => ({
      id: row.id,
      evidenceType: row.evidenceType,
      source: row.source,
      sourceReference: row.sourceReference,
      status: row.status,
      version: row.version,
      quantityCovered: row.quantityCovered,
      unitCost: row.unitCost,
      totalCost: row.totalCost,
      currency: row.currency,
      acquisitionDate: row.acquisitionDate,
      confirmedAt: row.confirmedAt,
    }));

  const gaps = [...input.gaps]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((gap) => ({
      id: gap.id,
      code: gap.code,
      status: gap.status,
      affectedAssetIds: [...gap.affectedAssetIds].sort(),
      affectedPresets: [...gap.affectedPresets].sort(),
      traceIds: [...gap.traceIds].sort(),
    }));

  const payload = stableStringify({
    version: TRANSFER_COST_PREVIEW_MODEL_VERSION,
    portfolioId: input.portfolioId,
    gapId: input.gapId,
    assetId: input.assetId,
    transferId: input.transferId,
    transactions,
    evidence,
    before: {
      quantity: input.before.quantity,
      totalCost: input.before.totalCost,
      averageCost: input.before.averageCost,
      costBasisStatus: input.before.costBasisStatus,
      appliedTransferStatus: input.before.appliedTransferStatus,
      carriedCost: input.before.carriedCost,
    },
    quote: input.quote
      ? {
          assetId: input.quote.assetId,
          price: input.quote.price,
          currency: input.quote.currency,
          asOf: input.quote.asOf,
          source: input.quote.source,
          status: input.quote.status,
          freshness: input.quote.freshness,
        }
      : null,
    gaps,
  });
  return createHash('sha256').update(payload).digest('hex');
}

export function buildProjectedTransferLedger(
  input: BuildProjectedLedgerInput,
): BuildProjectedLedgerResult {
  const { transfer } = input;
  if (transfer.type !== 'TRANSFER_IN') {
    throw new TransferCostPreviewFailure(
      'PREVIEW.INVALID_TRANSFER',
      'Preview requires a TRANSFER_IN transaction.',
    );
  }
  if (input.evidence.length === 0) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.EVIDENCE_NOT_READY',
      'No VERIFIED evidence is available for this transfer.',
    );
  }

  const verified = input.evidence.filter((row) => row.status === 'VERIFIED');
  if (verified.length !== input.evidence.length) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.EVIDENCE_NOT_READY',
      'Only VERIFIED evidence may be used in the preview.',
    );
  }

  for (const row of verified) {
    if (row.currency !== transfer.currency) {
      throw new TransferCostPreviewFailure(
        'PREVIEW.EVIDENCE_CURRENCY_MISMATCH',
        'Evidence currency differs from the transfer currency.',
      );
    }
    if (row.totalCost === null && row.unitCost === null) {
      throw new TransferCostPreviewFailure(
        'PREVIEW.EVIDENCE_COST_MISSING',
        'A VERIFIED evidence row has no usable cost.',
        { evidenceId: row.id },
      );
    }
  }

  const covered = sumQuantity(verified.map((row) => row.quantityCovered));
  if (!covered.equals(transfer.quantity)) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.COVERAGE_MISMATCH',
      'Declared evidence coverage must exactly equal the transferred quantity.',
      { covered: covered.value, transferred: transfer.quantity.value },
    );
  }

  const groupId = `preview-cost-${String(transfer.id)}`;
  const originAccountId = deterministicUuid(`preview-origin:${String(transfer.id)}`);
  const tradeDate = transfer.tradeDate.toString();
  const baseCreatedAt = new Date(`${tradeDate}T00:00:00.000Z`);

  const syntheticBuys: Transaction[] = verified.map((row, index) => {
    const total =
      row.totalCost !== null
        ? Money.from(row.totalCost, transfer.currency)
        : Money.from(row.unitCost ?? '0', transfer.currency).multiply(
            Quantity.from(row.quantityCovered),
          );
    const unitPrice = total.divide(Quantity.from(row.quantityCovered));
    return TransactionFactory.createBuy({
      id: deterministicUuid(`preview-buy:${String(transfer.id)}:${row.id}`),
      portfolioId: input.portfolioId,
      accountId: originAccountId,
      assetId: String(transfer.assetId),
      quantity: row.quantityCovered,
      unitPrice,
      currency: transfer.currency,
      tradeDate,
      source: 'SYSTEM',
      provider: 'PREVIEW',
      notes: `APP-23D-R3B-R1 preview-only source lot ${index + 1}/${verified.length}; never persisted`,
      createdAt: new Date(baseCreatedAt.getTime() + index),
    });
  });

  const syntheticOut = TransactionFactory.createTransfer({
    id: deterministicUuid(`preview-out:${String(transfer.id)}`),
    portfolioId: input.portfolioId,
    accountId: originAccountId,
    assetId: String(transfer.assetId),
    type: 'TRANSFER_OUT',
    quantity: transfer.quantity.value,
    currency: transfer.currency,
    tradeDate,
    transferGroupId: groupId,
    source: 'SYSTEM',
    provider: 'PREVIEW',
    notes: 'APP-23D-R3B-R1 preview-only reconstructed source leg; never persisted',
    createdAt: new Date(baseCreatedAt.getTime() + 500),
  });

  const projectedTransfer = TransactionFactory.createTransfer({
    id: String(transfer.id),
    portfolioId: String(transfer.portfolioId),
    accountId: String(transfer.accountId),
    assetId: String(transfer.assetId),
    type: 'TRANSFER_IN',
    quantity: transfer.quantity.value,
    currency: transfer.currency,
    tradeDate,
    transferGroupId: groupId,
    source: transfer.source,
    provider: transfer.provider,
    externalId: transfer.externalId,
    notes: transfer.notes,
    createdAt: transfer.createdAt,
  });

  return {
    transactions: [
      ...input.transactions.filter((tx) => String(tx.id) !== String(transfer.id)),
      ...syntheticBuys,
      syntheticOut,
      projectedTransfer,
    ],
    originAccountId,
    transferGroupId: groupId,
    projectedTransfer,
    syntheticBuyIds: syntheticBuys.map((tx) => String(tx.id)),
    syntheticOutId: String(syntheticOut.id),
  };
}

function sameMoney(
  left: { amount: string; currency: string } | null,
  right: { amount: string; currency: string } | null,
): boolean {
  if (!left && !right) return true;
  if (!left || !right) return false;
  return left.amount === right.amount && left.currency === right.currency;
}

function metricStatus(gaps: readonly PerformanceEvidenceGap[], metric: string): string {
  return gaps.some((gap) => (gap.impactedMetrics as readonly string[]).includes(metric))
    ? 'PARTIAL'
    : 'COMPLETE';
}

function costRelatedGaps(gaps: readonly PerformanceEvidenceGap[]): boolean {
  return gaps.some(
    (gap) =>
      gap.code === 'TRANSFER_IN_COST_INCOMPLETE' ||
      gap.code === 'INCOMPLETE_OPENING_POSITION_HISTORY' ||
      gap.code === 'UNKNOWN_OPENING_CAPITAL',
  );
}

function toPreviewMoney(
  money: { amount: string; currency: string } | null | undefined,
): PreviewMoney | null {
  return money ? { amount: money.amount, currency: money.currency } : null;
}

export function buildTransferCostPreview(
  input: BuildTransferCostPreviewInput,
): TransferCostPreviewResponse {
  const { record, before, projected } = input;
  const transferQuantity = Quantity.from(record.quantity);
  const currentQuantity = Quantity.from(before.quantity);
  const projectedQuantity = Quantity.from(projected.quantity);

  if (!currentQuantity.equals(projectedQuantity)) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.QUANTITY_CHANGE',
      'The preview must not change the current quantity.',
      { before: before.quantity, projected: projected.quantity },
    );
  }

  const projectedMarketValue = input.valuationAfter.marketValue;
  const beforeMarketValue = input.valuationBefore.marketValue;
  if (!sameMoney(beforeMarketValue, projectedMarketValue)) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.MARKET_VALUE_CHANGE',
      'The preview must not change the market value for the same quote snapshot.',
    );
  }

  const verified = input.verifiedEvidence.filter((row) => row.status === 'VERIFIED');
  if (verified.length === 0) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.EVIDENCE_NOT_READY',
      'No VERIFIED evidence is available for this preview.',
    );
  }
  for (const row of verified) {
    if (row.currency !== record.currency) {
      throw new TransferCostPreviewFailure(
        'PREVIEW.EVIDENCE_CURRENCY_MISMATCH',
        'Evidence currency differs from the transfer currency.',
      );
    }
    if (row.totalCost === null && row.unitCost === null) {
      throw new TransferCostPreviewFailure(
        'PREVIEW.EVIDENCE_COST_MISSING',
        'A VERIFIED evidence row has no usable cost.',
        { evidenceId: row.id },
      );
    }
  }
  const declaredTotal = sumMoney(
    verified.map((row) => ({
      amount:
        row.totalCost ??
        Money.from(row.unitCost ?? '0', record.currency as Currency)
          .multiply(Quantity.from(row.quantityCovered))
          .amount,
      currency: row.currency,
    })),
    record.currency as Currency,
  );
  const covered = sumQuantity(verified.map((row) => row.quantityCovered));
  if (!covered.equals(transferQuantity)) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.COVERAGE_MISMATCH',
      'Declared evidence coverage must exactly equal the transferred quantity.',
      { covered: covered.value, transferred: record.quantity },
    );
  }
  const weightedAverage = declaredTotal.divide(transferQuantity);

  if (projected.costBasisStatus !== 'KNOWN' || projected.totalCost === null) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.COST_NOT_RESOLVED',
      'The projected replay did not produce a known cost.',
    );
  }
  if (projected.carriedCost === null) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.CARRIED_COST_MISSING',
      'The projected transfer did not carry the declared cost.',
    );
  }

  if (Money.from(projected.carriedCost, record.currency as Currency).amount !== declaredTotal.amount) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.CARRIED_COST_MISMATCH',
      'The projected carried cost differs from the declared evidence total.',
      { declared: declaredTotal.amount, projected: projected.carriedCost },
    );
  }

  const beforeRealized = before.realizedDisposals.filter(
    (row) => row.tradeDate >= record.tradeDate,
  );
  const projectedRealized = projected.realizedDisposals.filter(
    (row) => row.tradeDate >= record.tradeDate,
  );
  const projectedById = new Map(projectedRealized.map((row) => [row.transactionId, row]));
  const sales: PreviewRealizedRow[] = beforeRealized.map((row) => {
    const after = projectedById.get(row.transactionId) ?? null;
    return {
      transactionId: row.transactionId,
      tradeDate: row.tradeDate,
      quantity: row.quantity,
      unitPrice: row.unitPrice,
      before: {
        status: row.status,
        costBasisRemoved: row.costBasisRemoved,
        realizedGainLoss: row.realizedGainLoss,
        realizedReturnPercentage: row.realizedReturnPercentage,
      },
      after: {
        status: after?.status ?? 'MISSING',
        costBasisRemoved: after?.costBasisRemoved ?? null,
        realizedGainLoss: after?.realizedGainLoss ?? null,
        realizedReturnPercentage: after?.realizedReturnPercentage ?? null,
      },
    };
  });

  if (projectedRealized.length !== beforeRealized.length) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.REALIZED_DISPOSAL_CHANGE',
      'The preview must not create or remove realized disposals.',
    );
  }
  if (projectedRealized.some((row) => row.costBasisRemoved === null)) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.COST_NOT_RESOLVED',
      'A projected sale still has an unknown cost basis.',
    );
  }

  const consumed = sumMoney(
    projectedRealized.map((row) => ({
      amount: row.costBasisRemoved ?? '0',
      currency: record.currency,
    })),
    record.currency as Currency,
  );
  const remaining = Money.from(projected.totalCost, record.currency as Currency);
  if (consumed.add(remaining).amount !== declaredTotal.amount) {
    throw new TransferCostPreviewFailure(
      'PREVIEW.COST_CONSERVATION_FAILED',
      'Consumed cost plus remaining cost must equal the declared historical cost.',
      {
        declared: declaredTotal.amount,
        consumed: consumed.amount,
        remaining: remaining.amount,
      },
    );
  }

  const resolvedGaps = input.gaps.filter(
    (gap) =>
      gap.id === record.gapId ||
      (gap.code === 'TRANSFER_IN_COST_INCOMPLETE' &&
        (gap.affectedAssetIds.includes(record.asset.id) ||
          gap.affectedTickers.includes(record.asset.ticker))),
  );
  const resolvedIds = new Set(resolvedGaps.map((gap) => gap.id));
  const remainingGaps = input.gaps.filter((gap) => !resolvedIds.has(gap.id));
  const remainingGapCodes = unique(remainingGaps.map((gap) => gap.code));

  const presetImpact: PreviewPresetImpact[] = TRANSFER_COST_PREVIEW_PRESETS.map((preset) => {
    const beforeGaps = input.gaps.filter((gap) => gap.affectedPresets.includes(preset));
    const resolvedForPreset = beforeGaps.filter((gap) => resolvedIds.has(gap.id));
    const remainingForPreset = beforeGaps.filter((gap) => !resolvedIds.has(gap.id));
    return {
      preset,
      beforeGapCount: beforeGaps.length,
      resolvedGapCount: resolvedForPreset.length,
      remainingGapCount: remainingForPreset.length,
      transferGapRemoved: resolvedForPreset.length > 0,
      projectedOverall:
        remainingForPreset.length > 0
          ? 'PARTIAL'
          : beforeGaps.length > 0
            ? 'COMPLETE'
            : 'UNCHANGED',
      remainingGapCodes: unique(remainingForPreset.map((gap) => gap.code)),
    };
  });

  const selectedGap = resolvedGaps[0] ?? null;
  const beforeTwr = metricStatus(input.gaps, 'TWR');
  const projectedTwr = metricStatus(remainingGaps, 'TWR');
  const beforeOpening = metricStatus(input.gaps, 'INITIAL_POSITION');
  const projectedOpening = metricStatus(remainingGaps, 'INITIAL_POSITION');
  const beforeSeries = metricStatus(input.gaps, 'SERIES');
  const projectedSeries = metricStatus(remainingGaps, 'SERIES');
  const beforeCostPortfolio = costRelatedGaps(input.gaps) ? 'PARTIAL' : 'KNOWN';
  const projectedCostPortfolio = costRelatedGaps(remainingGaps) ? 'PARTIAL' : 'KNOWN';

  const hasPriorSales = sales.length > 0;
  const ownerDeclaration = record.evidence.strength === 'OWNER_DECLARATION_ONLY';
  const primaryDocumentAbsent = record.evidence.strength !== 'PRIMARY';
  const warnings: TransferCostPreviewResponse['warnings'] = [];
  if (ownerDeclaration) {
    warnings.push({
      code: 'OWNER_DECLARATION_ONLY',
      labelKey: 'PREVIEW.OWNER_DECLARATION_ONLY',
      severity: 'warning',
    });
  }
  if (primaryDocumentAbsent) {
    warnings.push({
      code: 'PRIMARY_DOCUMENT_MISSING',
      labelKey: 'PREVIEW.PRIMARY_DOCUMENT_MISSING',
      severity: 'warning',
    });
  }
  warnings.push(
    { code: 'NO_WRITE', labelKey: 'PREVIEW.NO_WRITE', severity: 'info' },
    { code: 'PREVIEW_EPHEMERAL', labelKey: 'PREVIEW.EPHEMERAL', severity: 'info' },
  );
  if (!record.quantityProvenance.fullyTransferOriginated) {
    warnings.push({
      code: 'MIXED_ACQUISITION_HISTORY',
      labelKey: 'PREVIEW.MIXED_ACQUISITION_HISTORY',
      severity: 'warning',
    });
  }
  if (hasPriorSales) {
    warnings.push({
      code: 'PRIOR_SALES_AFFECTED',
      labelKey: 'PREVIEW.PRIOR_SALES_AFFECTED',
      severity: 'warning',
    });
  }
  if (remainingGaps.length > 0) {
    warnings.push({
      code: 'OTHER_GAPS_REMAIN',
      labelKey: 'PREVIEW.OTHER_GAPS_REMAIN',
      severity: 'warning',
    });
  }
  if (!input.quote) {
    warnings.push({
      code: 'QUOTE_UNAVAILABLE',
      labelKey: 'PREVIEW.QUOTE_UNAVAILABLE',
      severity: 'warning',
    });
  } else if (input.quote.freshness !== 'FRESH') {
    warnings.push({
      code: 'QUOTE_STALE',
      labelKey: 'PREVIEW.QUOTE_STALE',
      severity: 'warning',
    });
  }
  if (input.valuationBefore.status === 'CURRENCY_MISMATCH') {
    warnings.push({
      code: 'CURRENCY_MISMATCH',
      labelKey: 'PREVIEW.CURRENCY_MISMATCH',
      severity: 'warning',
    });
  }

  const quote = input.quote;
  const acquisitionDates = unique(verified.map((row) => row.acquisitionDate));
  const declaredUnitCosts = unique(
    verified.map((row) => row.unitCost).filter((value): value is string => Boolean(value)),
  );

  const policy = evaluateTransferCostPersistencePolicy({
    record,
    verifiedEvidence: verified,
    soldAfterTransfer: beforeRealized.map((row) => ({
      transactionId: row.transactionId,
      tradeDate: row.tradeDate,
      quantity: row.quantity,
    })),
    remainingGapCodes,
    twrStatus: projectedTwr,
  });
  const expectedEvidenceFingerprint = computeReconstructionEvidenceFingerprint({
    verifiedEvidence: verified,
    documentaryStatus: policy.documentaryStatus,
    evidenceStrength: policy.evidenceStrength,
    policyVersion: policy.policyVersion,
  });

  return {
    gapId: record.gapId,
    transactionId: record.transactionId,
    portfolioId: record.portfolioId,
    asset: {
      id: record.asset.id,
      ticker: record.asset.ticker,
      name: record.asset.name,
      type: record.asset.type,
      exchange: record.asset.exchange,
      currency: record.asset.currency,
    },
    transfer: {
      transactionId: record.transactionId,
      tradeDate: record.tradeDate,
      settlementDate: record.settlementDate,
      quantity: record.quantity,
      accountId: record.accountId,
      accountName: record.accountName,
      institutionName: record.institutionName,
      source: record.source,
      provider: record.provider,
      notes: record.notes,
      appliedTransferStatusBefore: before.appliedTransferStatus,
      appliedTransferStatusProjected: projected.appliedTransferStatus,
      carriedCostProjected: projected.carriedCost,
    },
    evidence: {
      selectionPolicy: 'ALL_CURRENT_VERIFIED',
      records: verified.map((row) => ({
        id: row.id,
        evidenceType: row.evidenceType,
        source: row.source,
        quantityCovered: row.quantityCovered,
        unitCost: row.unitCost,
        totalCost: row.totalCost,
        currency: row.currency,
        acquisitionDate: row.acquisitionDate,
        evidenceDate: row.evidenceDate,
        status: row.status,
        sourceReference: row.sourceReference,
        version: row.version,
        confirmedAt: row.confirmedAt,
      })),
      coveredQuantity: covered.value,
      coveragePercent: covered
        .divide(transferQuantity)
        .multiply(Quantity.from('100')).value,
      declaredTotalCost: declaredTotal.amount,
      declaredUnitCosts,
      weightedAverageDeclaredUnitCost: weightedAverage.amount,
      acquisitionDates,
      strength: record.evidence.strength,
      internalStatus: 'VERIFIED',
      documentaryStatus: primaryDocumentAbsent
        ? 'PRIMARY_DOCUMENT_ABSENT'
        : 'PRIMARY_DOCUMENT_PRESENT',
      sourceDisclosureKey: ownerDeclaration
        ? 'EVIDENCE.OWNER_DECLARATION_SOURCE'
        : 'EVIDENCE.REGISTERED_SOURCE',
      primaryDocumentStatusKey: primaryDocumentAbsent
        ? 'EVIDENCE.PRIMARY_DOCUMENT_ABSENT'
        : 'EVIDENCE.PRIMARY_DOCUMENT_PRESENT',
    },
    marketSnapshot: {
      quote,
      price: quote?.price ?? null,
      currency: record.currency,
      asOf: quote?.asOf ?? null,
      freshness: quote?.freshness ?? null,
      source: quote?.source ?? null,
    },
    before: {
      quantity: before.quantity,
      totalCost: before.totalCost,
      averageCost: before.averageCost,
      costBasisStatus: before.costBasisStatus,
      appliedTransferStatus: before.appliedTransferStatus,
      marketValue: toPreviewMoney(input.valuationBefore.marketValue),
      unrealizedGainLoss: toPreviewMoney(input.valuationBefore.unrealizedGainLoss),
      unrealizedGainLossPercent: input.valuationBefore.unrealizedGainLossPercent,
      valuationStatus: input.valuationBefore.status,
      costConfidence: before.costBasisStatus,
      realizedDisposals: before.realizedDisposals,
    },
    projectedAfter: {
      quantity: projected.quantity,
      totalCost: projected.totalCost,
      averageCost: projected.averageCost,
      costBasisStatus: projected.costBasisStatus,
      appliedTransferStatus: projected.appliedTransferStatus,
      marketValue: toPreviewMoney(input.valuationAfter.marketValue),
      unrealizedGainLoss: toPreviewMoney(input.valuationAfter.unrealizedGainLoss),
      unrealizedGainLossPercent: input.valuationAfter.unrealizedGainLossPercent,
      valuationStatus: input.valuationAfter.status,
      costConfidence: projected.costBasisStatus,
      realizedDisposals: projected.realizedDisposals,
    },
    costProjection: {
      declaredHistoricalCost: declaredTotal.amount,
      declaredUnitCosts,
      weightedAverageDeclaredUnitCost: weightedAverage.amount,
      transferredQuantity: record.quantity,
      currentQuantity: before.quantity,
      projectedRemainingCost: projected.totalCost,
      projectedAverageCost: projected.averageCost,
      projectedCostConsumedBySales: consumed.amount,
      projectedCostAtTransfer: projected.carriedCost,
      quantityInvariant: currentQuantity.equals(projectedQuantity),
      marketValueInvariant: sameMoney(beforeMarketValue, projectedMarketValue),
      costDifference: {
        before: before.totalCost,
        after: projected.totalCost,
        delta:
          before.totalCost !== null
            ? Money.from(projected.totalCost, record.currency as Currency)
                .subtract(Money.from(before.totalCost, record.currency as Currency))
                .amount
            : null,
        reason: before.totalCost === null ? 'CURRENT_COST_UNKNOWN' : 'PROJECTED_MINUS_CURRENT',
      },
      reconstructionModel: 'HISTORICAL_ACQUISITION_RECONSTRUCTION_EVENT',
      attribution: 'TRANSFER_LOT_CARRIED_COST',
      syntheticOriginArtifact: 'IN_MEMORY_ONLY',
    },
    realizedImpact: {
      hasPriorSales,
      sales,
      warningKey: 'PREVIEW.PRIOR_SALES_COST_BASIS',
    },
    confidenceImpact: {
      before: {
        twr: beforeTwr,
        opening: beforeOpening,
        series: beforeSeries,
        costAsset: before.costBasisStatus,
        costPortfolio: beforeCostPortfolio,
      },
      projected: {
        twr: projectedTwr,
        opening: projectedOpening,
        series: projectedSeries,
        costAsset: projected.costBasisStatus,
        costPortfolio: projectedCostPortfolio,
      },
      transferGapResolvable: resolvedGaps.length > 0,
      resolvedGapIds: [...resolvedIds],
      remainingGapIds: remainingGaps.map((gap) => gap.id),
      remainingGapCount: remainingGaps.length,
      remainingGapCodes,
      remainingGaps: remainingGaps.map((gap) => ({
        id: gap.id,
        code: gap.code,
        severity: gap.severity,
        affectedTickers: [...gap.affectedTickers],
        affectedPresets: [...gap.affectedPresets],
      })),
      presetImpact,
      gapStatusBefore: selectedGap?.status ?? 'EVIDENCE_PENDING',
      gapStatusAfter: selectedGap?.status ?? 'EVIDENCE_PENDING',
      falseComplete: false,
    },
    performanceImpact: {
      twrValueRecalculated: false,
      twrValueUnchanged: true,
      historicalSeriesValuesUnchanged: true,
      openingConfidenceBefore: beforeOpening,
      openingConfidenceProjected: projectedOpening,
      seriesConfidenceBefore: beforeSeries,
      seriesConfidenceProjected: projectedSeries,
      costConfidenceAssetBefore: before.costBasisStatus,
      costConfidenceAssetProjected: projected.costBasisStatus,
      costConfidencePortfolioBefore: beforeCostPortfolio,
      costConfidencePortfolioProjected: projectedCostPortfolio,
      rationaleKey: 'PERFORMANCE.COST_DOES_NOT_CHANGE_MARKET_VALUES',
    },
    taxImpact: {
      status: 'POTENTIALLY_MATERIAL',
      badgeKey: hasPriorSales
        ? 'TAX_IMPACT.POTENTIAL_REVIEW_REQUIRED'
        : 'TAX_IMPACT.FUTURE_BASIS_MAY_CHANGE',
      priorSalesAffected: hasPriorSales,
      detailKey: 'TAX_IMPACT.PRIOR_SALES_AND_FUTURE_GAIN',
      officialReassessment: false,
    },
    warnings,
    policy,
    expectedLedgerFingerprint: input.expectedLedgerFingerprint,
    expectedEvidenceFingerprint,
    fingerprintScope: 'PORTFOLIO_ASSET_TRANSACTIONS_EVIDENCE_QUOTE_GAPS_V1',
    previewState: 'READY',
    persistenceAllowed: false,
    generatedAt: input.generatedAt,
    modelVersion: TRANSFER_COST_PREVIEW_MODEL_VERSION,
  };
}
