/**
 * Pure, framework-agnostic view-models, types, and formatters for foreign documentary
 * reconciliation gap tracking (APP-23C-R4A-R11).
 *
 * Implements strict zero-float decimal representations and enforces the contract:
 * "Source exhausted does not mean history complete. Gaps remain honest and unadjusted."
 */

export type DocumentaryStatus =
  | 'RECONCILED'
  | 'PARTIALLY_RECONSTRUCTED'
  | 'NO_PRIMARY_EVIDENCE'
  | 'AWAITING_DOCUMENTATION';

export interface ProcessedEvidenceRecord {
  readonly documentName: string;
  readonly documentType: string;
  readonly date?: string;
  readonly eventsCount?: number;
  readonly notes?: string;
  readonly isExhausted: boolean;
}

export interface ForeignReconciliationItemViewModel {
  readonly assetId: string;
  readonly ticker: string;
  readonly name?: string;
  readonly exchange?: string;
  readonly currency: string;
  readonly statementQuantity: string;
  readonly ledgerQuantity: string;
  readonly deltaQuantity: string;
  readonly status:
    | 'MATCHED'
    | 'QUANTITY_MISMATCH'
    | 'STATEMENT_POSITION_ONLY'
    | 'LEDGER_POSITION_ONLY'
    | 'ASSET_UNRESOLVED'
    | 'CURRENCY_MISMATCH';
  readonly reason:
    | 'MATCHED'
    | 'HISTORICAL_ACTIVITY_MISSING'
    | 'PARTIAL_LEDGER_HISTORY'
    | 'NO_LEDGER_HISTORY'
    | 'NO_STATEMENT_POSITION'
    | 'ASSET_NOT_MAPPED'
    | 'ACCOUNT_NOT_MAPPED'
    | 'UNKNOWN';
  readonly documentaryStatus: DocumentaryStatus;
  readonly isSourceExhausted: boolean;
  readonly processedEvidence: readonly ProcessedEvidenceRecord[];
  readonly documentaryMessage: string;
  readonly recommendedUserAction: string;
}

export interface ForeignReconciliationSummaryViewModel {
  readonly totalStatementPositions: number;
  readonly matched: number;
  readonly quantityMismatch: number;
  readonly statementOnly: number;
  readonly ledgerOnly: number;
  readonly unresolvedAssets: number;
}

export interface ForeignReconciliationResponse {
  readonly account: {
    readonly id?: string | null;
    readonly name?: string;
    readonly label: string;
    readonly currency: string;
    readonly status: 'RESOLVED' | 'UNRESOLVED';
  };
  readonly asOfDate: string;
  readonly summary: ForeignReconciliationSummaryViewModel;
  readonly items: readonly ForeignReconciliationItemViewModel[];
}

export const DOCUMENTARY_STATUS_LABELS: Record<DocumentaryStatus, string> = {
  RECONCILED: 'Reconciliado',
  PARTIALLY_RECONSTRUCTED: 'Histórico incompleto',
  NO_PRIMARY_EVIDENCE: 'Sem evidência primária',
  AWAITING_DOCUMENTATION: 'Aguardando documento',
};

export const DOCUMENTARY_STATUS_BADGE_VARIANTS: Record<
  DocumentaryStatus,
  'positive' | 'warning' | 'neutral'
> = {
  RECONCILED: 'positive',
  PARTIALLY_RECONSTRUCTED: 'warning',
  NO_PRIMARY_EVIDENCE: 'neutral',
  AWAITING_DOCUMENTATION: 'neutral',
};

export const DOCUMENT_EXHAUSTION_TOOLTIP =
  'Documento exaurido: todas as operações identificáveis neste arquivo já foram processadas. Isso não garante que todo o histórico da posição esteja disponível.';

/**
 * Pure string utility to determine decimal scale (number of digits after decimal point).
 * Zero float conversions.
 */
export function getDecimalScale(val: string | null | undefined): number {
  if (!val) return 0;
  const dotIndex = val.indexOf('.');
  if (dotIndex === -1) return 0;
  return val.length - dotIndex - 1;
}

/**
 * Pure string utility to format a decimal string to a target scale by padding with trailing zeros.
 * Does not truncate if string already has more digits.
 * If val === '0', returns '0'.
 * Zero float conversions.
 */
export function formatDecimalWithScale(val: string, targetScale: number): string {
  if (!val || targetScale <= 0) return val;
  if (val === '0') return '0';

  const dotIndex = val.indexOf('.');
  if (dotIndex === -1) {
    return val + '.' + '0'.repeat(targetScale);
  }

  const currentScale = val.length - dotIndex - 1;
  if (currentScale < targetScale) {
    return val + '0'.repeat(targetScale - currentScale);
  }

  return val;
}

/**
 * Formats a reconciliation gap quantity preserving the maximum scale among operand quantities.
 * Avoids trailing zero loss (e.g. 23.3454 - 14.0854 = 9.26 -> 9.2600; 1.85561 - 0.56561 = 1.29 -> 1.29000).
 * If delta is '0' or zero, returns '0'.
 * Zero float conversions.
 */
export function formatReconciliationGap(
  deltaQuantity: string,
  statementQuantity?: string,
  ledgerQuantity?: string,
): string {
  if (!deltaQuantity || deltaQuantity === '0') return '0';
  const targetScale = Math.max(
    getDecimalScale(statementQuantity),
    getDecimalScale(ledgerQuantity),
    getDecimalScale(deltaQuantity),
  );
  return formatDecimalWithScale(deltaQuantity, targetScale);
}

/**
 * Maps a canonical reconciliation item to its honest documentary status.
 */
export function deriveDocumentaryStatus(
  status: string,
  hasProcessedEvidence: boolean,
): DocumentaryStatus {
  if (status === 'MATCHED') return 'RECONCILED';
  if (status === 'QUANTITY_MISMATCH') {
    return hasProcessedEvidence ? 'PARTIALLY_RECONSTRUCTED' : 'AWAITING_DOCUMENTATION';
  }
  if (status === 'STATEMENT_POSITION_ONLY') return 'NO_PRIMARY_EVIDENCE';
  return 'AWAITING_DOCUMENTATION';
}

/**
 * Pure filter for foreign reconciliation items.
 */
export function filterForeignReconciliationItems(
  items: readonly ForeignReconciliationItemViewModel[],
  filter: 'ALL' | 'MISMATCH' | 'MATCHED',
): ForeignReconciliationItemViewModel[] {
  if (filter === 'MATCHED') {
    return items.filter((i) => i.documentaryStatus === 'RECONCILED');
  }
  if (filter === 'MISMATCH') {
    return items.filter((i) => i.documentaryStatus !== 'RECONCILED');
  }
  return [...items];
}

/**
 * Pure sort prioritizing open documentary gaps first, then matched items alphabetically.
 */
export function sortForeignReconciliationItems(
  items: readonly ForeignReconciliationItemViewModel[],
): ForeignReconciliationItemViewModel[] {
  return [...items].sort((a, b) => {
    // 1. Mismatch before matched
    const aIsMismatch = a.documentaryStatus !== 'RECONCILED';
    const bIsMismatch = b.documentaryStatus !== 'RECONCILED';
    if (aIsMismatch && !bIsMismatch) return -1;
    if (!aIsMismatch && bIsMismatch) return 1;

    // 2. If both are mismatches, larger gap quantity first
    if (aIsMismatch && bIsMismatch) {
      const aDelta = Math.abs(parseFloat(a.deltaQuantity) || 0);
      const bDelta = Math.abs(parseFloat(b.deltaQuantity) || 0);
      if (bDelta !== aDelta) return bDelta - aDelta;
    }

    // 3. Alphabetical by ticker
    return a.ticker.localeCompare(b.ticker);
  });
}
