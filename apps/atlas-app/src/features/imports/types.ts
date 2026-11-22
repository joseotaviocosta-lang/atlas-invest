import type { ImportRunStatus, ReviewSeverity } from '@atlas/ui';

export type ClientSourceType =
  | 'GENERIC_CSV'
  | 'ATLAS_UNIVERSAL_TEMPLATE'
  | 'B3_NEGOTIATION_XLSX'
  | 'B3_ANNUAL_REPORT_XLSX'
  | 'B3_MOVEMENT_XLSX'
  | 'AVENUE_PDF';

export interface ClientSourceHint {
  sourceType: ClientSourceType;
  formatName: string | null;
}

export type EffectiveRowState = 'importable' | 'skipped' | 'auto_skipped' | 'blocked' | 'pending';

export interface ReviewIssue {
  code: string;
  field?: string;
  message: string;
}

export interface PreviewCandidate {
  rowNumber: number;
  tradeDate: string;
  ticker: string;
  operation: string;
  rawOperation: string;
  quantity: string;
  unitPrice: string;
  fees: string;
  currency: string;
  brokerLabel?: string;
  accountLabel?: string;
  normalizedInstitution?: string;
  externalId?: string;
  notes?: string;
  targetTicker?: string;
  targetQuantity?: string;
  conversionRatio?: string;
  conversionType?: string;
  unsettledExceptionEligible?: boolean;
  status: 'READY' | 'DUPLICATE' | 'AMBIGUOUS_ASSET' | 'INVALID' | 'UNSUPPORTED' | 'NEEDS_REVIEW';
  issues: ReviewIssue[];
  assetId: string | null;
  assetResolution: string;
  accountId: string | null;
  duplicate: 'NEW' | 'EXACT_DUPLICATE' | 'PROBABLE_DUPLICATE' | 'CONFLICT';
  provider: string;
  /** APP-23F: custody resolved from the document label (never from the source). */
  custodyInstitutionCode?: string | null;
  custodyLabel?: string | null;
  custodyStatus?: 'RESOLVED' | 'UNRESOLVED' | 'NOT_INFORMED';
  /** APP-23F: income value and foreign withholding (never IRRF). */
  amount?: string;
  withholding?: string | null;
  netAmount?: string | null;
  /** APP-23C-R2A: Trade confirmation structured metadata & resolution */
  settlementDate?: string;
  cusip?: string;
  description?: string;
  tradeNumber?: string;
  principal?: string;
  commission?: string;
  transactionFee?: string;
  additionalFees?: string;
  exchange?: string;
  accountResolution?: string;
}

/** APP-23B: custody identity group shown in the preview header. */
export interface ImportCustodySummary {
  institutionCode: string | null;
  label: string | null;
  rowCount: number;
  matchedInstitutionId: string | null;
  matchedAccountId: string | null;
  status: 'RESOLVED' | 'UNRESOLVED' | 'NOT_INFORMED';
}

export interface PreviewSummary {
  totalRows: number;
  ready: number;
  duplicates: number;
  needsReview: number;
  invalid: number;
  unsupported: number;
  ambiguousAssets: number;
}

export interface UniqueAssetSummary {
  ticker: string;
  rowCount: number;
  assetId: string | null;
  status: 'RESOLVED' | 'NEEDS_MAPPING' | 'AMBIGUOUS';
  name?: string;
  type?: string;
}

export interface UniqueInstitutionSummary {
  rawName: string;
  normalizedName: string;
  institutionId: string | null;
  matchedAccountId: string | null;
  matchedAccountName: string | null;
  rowCount: number;
  operationCount?: number;
  uniqueAssetCount?: number;
  rawNames?: string[];
  status: 'RESOLVED' | 'NEEDS_ACCOUNT' | 'AMBIGUOUS';
}

export interface AvenueStatementPosition {
  ticker: string;
  description: string;
  quantity: string;
  price: string;
  marketValue: string;
  percentageOfTotal?: string;
}

export interface AvenueStatementCashSnapshot {
  description: string;
  amount: string;
}

export interface AvenueStatementPeriod {
  raw: string;
  startDate: string;
  endDate: string;
  formatted: string;
}

export interface AvenueStatementSummaryTotals {
  openingCash?: string | null;
  openingSecuritiesValue?: string | null;
  openingTotalEquity?: string | null;
  closingCash?: string | null;
  closingSecuritiesValue?: string | null;
  closingTotalEquity?: string | null;
  taxableDividends: string | null;
  nonResidentTaxPaid: string | null;
  netAccountBalance: string | null;
  totalCash: string | null;
  securitiesValue: string | null;
  totalPricedPortfolio: string | null;
}

export interface AvenueStatementMetadata {
  accountNumber: string | null;
  statementPeriod: AvenueStatementPeriod | string | null;
  summaryTotals: AvenueStatementSummaryTotals;
  positions: readonly AvenueStatementPosition[];
  cashSnapshots: readonly AvenueStatementCashSnapshot[];
}

export type AvenuePositionReconciliationStatus =
  | 'MATCHED'
  | 'QUANTITY_MISMATCH'
  | 'STATEMENT_POSITION_ONLY'
  | 'LEDGER_POSITION_ONLY'
  | 'ASSET_UNRESOLVED'
  | 'CURRENCY_MISMATCH';

export type AvenueReconciliationReason =
  | 'HISTORICAL_ACTIVITY_MISSING'
  | 'PARTIAL_LEDGER_HISTORY'
  | 'NO_LEDGER_HISTORY'
  | 'ASSET_NOT_MAPPED'
  | 'ACCOUNT_NOT_MAPPED'
  | 'MATCHED'
  | 'UNKNOWN';

export interface AvenuePositionReconciliationItem {
  ticker: string;
  description?: string;
  assetId?: string | null;
  exchange?: string | null;
  currency: string;
  statementQuantity: string;
  ledgerQuantity: string | null;
  deltaQuantity: string | null;
  statementPrice?: string | null;
  statementMarketValue?: string | null;
  status: AvenuePositionReconciliationStatus;
  reason: AvenueReconciliationReason;
  notes?: string;
}

export interface AvenueCashReconciliationDiagnostic {
  statementTotalCash: string;
  currency: string;
  components: readonly {
    description: string;
    amount: string;
  }[];
  ledgerCash: string | null;
  status: 'CASH_HISTORY_INCOMPLETE' | 'CASH_MATCHED' | 'CASH_MISMATCH';
  reason: 'LEDGER_CASH_UNAVAILABLE' | 'CASH_MATCHED' | 'CASH_MISMATCH';
  notes: string;
}

export interface AvenueReconciliationSummary {
  totalStatementPositions: number;
  matched: number;
  quantityMismatch: number;
  statementOnly: number;
  ledgerOnly: number;
  unresolvedAssets: number;
}

export interface AvenueStatementReconciliationResult {
  account: {
    label: string;
    accountId?: string | null;
    status: 'RESOLVED' | 'UNRESOLVED';
  };
  asOfDate: string;
  currency: string;
  items: readonly AvenuePositionReconciliationItem[];
  cash: AvenueCashReconciliationDiagnostic;
  summary: AvenueReconciliationSummary;
  statementTotalEquity?: string | null;
  statementSecuritiesValue?: string | null;
}

export interface PreviewResponse {
  sourceType: string;
  provider: string;
  fileName: string;
  runId?: string | null;
  candidates: PreviewCandidate[];
  detectedLayout?: string | null;
  detectedName?: string | null;
  summary: PreviewSummary;
  assetSummary?: UniqueAssetSummary[];
  institutionSummary?: UniqueInstitutionSummary[];
  /** APP-23B: document source (issuer), e.g. B3_INVESTOR_EXPORT. */
  sourceId?: string;
  sourceIssuerInstitutionCode?: string | null;
  /** APP-23B: custody identity found in the document, per group. */
  custodySummary?: ImportCustodySummary[];
  custodyWarnings?: string[];
  /** APP-23C-R1C: Avenue statement snapshots (positions and cash). */
  avenueStatement?: AvenueStatementMetadata;
  /** APP-23C-R3B: Avenue statement read-only reconciliation diagnostics. */
  avenueReconciliation?: AvenueStatementReconciliationResult;
}

export interface PreviewPayload {
  sourceType: ClientSourceType;
  provider?: string;
  fileName: string;
  content: string;
  defaultAccountId?: string;
}

export interface RowDecision {
  rowNumber: number;
  action: 'import' | 'skip';
  assetId?: string;
  accountId?: string;
  resolution?: {
    type: 'PRE_BASELINE_NOT_COVERED_BY_SNAPSHOT';
    reason: string;
    declaredSettlementDate?: string;
  };
}

export interface ConfirmPayload {
  sourceType: ClientSourceType;
  provider?: string;
  fileName: string;
  content: string;
  defaultAccountId?: string;
  decisions: RowDecision[];
  runId?: string;
  /** APP-23C-R2A: Single-event confirmation target row */
  selectedRowNumber?: number;
}

export interface ImportReceipt {
  receiptId: string;
  portfolioId: string;
  provider: string;
  fileName: string;
  totalRows: number;
  created: number;
  skippedDuplicates: number;
  skippedByUser: number;
  failed: Array<{ rowNumber: number; message: string; kind: 'pending-review' | 'unsupported' | 'error' }>;
  pendingReviewCount: number;
  unsupportedCount: number;
  errorCount: number;
  transactionIds: string[];
  confirmedAt: string;
}

export interface ImportRunCounts {
  fetched: number;
  normalized: number;
  new: number;
  exactDuplicates: number;
  probableDuplicates: number;
  conflicts: number;
  unsupported: number;
  invalid: number;
  confirmed: number;
  ignored: number;
}

export interface ImportRunItem {
  id: string;
  portfolioId: string;
  source: string;
  provider: string | null;
  environment: string | null;
  fileName: string | null;
  sourceAsOf: string | null;
  status: ImportRunStatus;
  counts: ImportRunCounts;
  reconciliation: {
    matched: number;
    divergent: number;
    missingLocal: number;
    missingSource: number;
    unresolved: number;
  } | null;
  partial: boolean;
  trigger: string | null;
  error: { code: string; message: string } | null;
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  recovery?: {
    recoveryState: string;
    recommendedAction: string;
    canRetry: boolean;
    canResume: boolean;
    requiresReview: boolean;
    reason: string;
  };
}

export interface ImportRunListResponse {
  data: ImportRunItem[];
  meta: {
    limit: number;
    cursor: string | null;
    nextCursor: string | null;
    hasMore: boolean;
  };
}

export interface ReviewMetrics {
  newRecords: number;
  probableDuplicates: number;
  conflicts: number;
  unsupported: number;
  invalid: number;
  divergent: number;
  missingLocal: number;
  missingSource: number;
  unresolved: number;
  partial: boolean;
}

export interface ReviewItem {
  id: string;
  runId: string;
  portfolioId: string;
  portfolioName: string | null;
  source: string;
  trigger: string | null;
  status: string;
  severity: ReviewSeverity;
  reasonCodes: string[];
  category?: 'ACTIONABLE' | 'INFORMATIVE' | 'HISTORICAL' | 'RESOLVED';
  isActionable?: boolean;
  isHistorical?: boolean;
  isInformative?: boolean;
  pairReview: { status: string; totalPairs: number; decidedPairs: number };
  metrics: ReviewMetrics;
  createdAt: string;
  action: { kind: 'REVIEW_RUN' | 'VIEW_RUN'; runId: string; portfolioId: string };
}

export interface ReviewListResponse {
  data: ReviewItem[];
  meta: {
    limit: number;
    cursor: string | null;
    nextCursor: string | null;
    hasMore: boolean;
    workflow?: {
      pending: number;
      partiallyResolved: number;
      resolved: number;
    };
  };
}

export interface PendingCountResponse {
  pendingCount: number;
}

export interface LinkedTransactionView {
  transactionId: string;
  type: string | null;
  tradeDate: string | null;
  assetId: string | null;
  ticker: string | null;
  quantity: string | null;
  amount: string | null;
  currency: string | null;
  decision: 'CONFIRM_MATCH' | 'NOT_A_MATCH' | null;
  decidedAt: string | null;
  rectified: boolean;
}

export interface ReviewDetailData {
  item: ReviewItem | null;
  state: 'ACTIONABLE' | 'RESOLVED';
  resolvedReason: string | null;
  portfolioName: string | null;
  linkedTransactions: LinkedTransactionView[];
  linkedTransactionsTruncated: boolean;
  pairReview: { status: string; totalPairs: number; decidedPairs: number };
  limitations: string[];
}

export interface ReconciliationDecisionPayload {
  transactionId: string;
  decision: 'CONFIRM_MATCH' | 'NOT_A_MATCH';
}

export interface ReconciliationDecisionResponse {
  id: string;
  runId: string;
  portfolioId: string;
  source: string;
  decision: 'CONFIRM_MATCH' | 'NOT_A_MATCH';
  localTransactionId: string;
  decidedAt: string;
  decidedByCurrentUser: boolean;
}
