/**
 * Pure, framework-agnostic view-models, types, and derivation functions for
 * Foreign Portfolio Completeness & Documentation Status (APP-23C-R4A-R12).
 *
 * Implements strict zero-float semantics, zero ticker-specific hacks, and enforces:
 * "Document exhausted does not mean position or portfolio complete."
 */

import {
  type DocumentaryStatus,
  type ForeignReconciliationResponse,
  type ForeignReconciliationItemViewModel,
  DOCUMENTARY_STATUS_LABELS,
  formatReconciliationGap,
} from './foreign-reconciliation.view-model';

export type ForeignPortfolioCompletenessStatus =
  | 'COMPLETE'
  | 'PARTIAL'
  | 'NO_DOCUMENTARY_BASELINE'
  | 'REQUIRES_REVIEW';

export type EvidenceCoverage = 'FULL' | 'PARTIAL' | 'NONE' | 'UNKNOWN';

export const PORTFOLIO_COMPLETENESS_STATUS_LABELS: Record<
  ForeignPortfolioCompletenessStatus,
  string
> = {
  COMPLETE: 'Completa',
  PARTIAL: 'Parcial',
  NO_DOCUMENTARY_BASELINE: 'Sem Extrato',
  REQUIRES_REVIEW: 'Requer Revisão',
};

export const PORTFOLIO_COMPLETENESS_BADGE_VARIANTS: Record<
  ForeignPortfolioCompletenessStatus,
  'positive' | 'warning' | 'neutral'
> = {
  COMPLETE: 'positive',
  PARTIAL: 'warning',
  NO_DOCUMENTARY_BASELINE: 'neutral',
  REQUIRES_REVIEW: 'warning',
};

export interface ForeignCompletenessPositionSummary {
  readonly assetId: string;
  readonly ticker: string;
  readonly name?: string;
  readonly exchange?: string;
  readonly currency: string;
  readonly statementQuantity: string;
  readonly ledgerQuantity: string;
  readonly deltaQuantity: string;
  readonly documentaryStatus: DocumentaryStatus;
  readonly documentaryStatusLabel: string;
  readonly evidenceCoverage: EvidenceCoverage;
  readonly action: string;
  readonly isSourceExhausted: boolean;
  readonly provenanceSummary?: string;
}

export interface ForeignDocumentSummary {
  readonly totalProcessedDocuments: number;
  readonly exhaustedDocuments: number;
  readonly documentsWithRemainingEvents: number;
  readonly uniqueDocumentNames: readonly string[];
}

export interface ForeignPortfolioCompletenessViewModel {
  readonly portfolioCompletenessStatus: ForeignPortfolioCompletenessStatus;
  readonly portfolioCompletenessReason: string;
  readonly statusLabel: string;
  readonly statusBadgeVariant: 'positive' | 'warning' | 'neutral';
  readonly progressText: string;
  readonly summaryCopy: string;
  readonly totalForeignPositions: number;
  readonly reconciledPositions: number;
  readonly incompletePositions: number;
  readonly missingEvidencePositions: number;
  readonly unresolvedPositions: number;
  readonly statementOnlyPositions: number;
  readonly ledgerOnlyPositions: number;
  readonly documents: ForeignDocumentSummary;
  readonly lastStatementDate?: string;
  readonly account: {
    readonly id?: string | null;
    readonly name?: string;
    readonly label: string;
    readonly currency: string;
    readonly status: 'RESOLVED' | 'UNRESOLVED';
  };
  readonly currencyContext: string;
  readonly positions: readonly ForeignCompletenessPositionSummary[];
}

/**
 * Derives evidence coverage classification for a foreign position.
 */
export function deriveEvidenceCoverage(
  documentaryStatus: DocumentaryStatus,
  hasEvidence: boolean,
): EvidenceCoverage {
  if (documentaryStatus === 'RECONCILED') return 'FULL';
  if (documentaryStatus === 'PARTIALLY_RECONSTRUCTED') return 'PARTIAL';
  if (
    documentaryStatus === 'NO_PRIMARY_EVIDENCE' ||
    documentaryStatus === 'AWAITING_DOCUMENTATION'
  ) {
    return hasEvidence ? 'PARTIAL' : 'NONE';
  }
  return 'UNKNOWN';
}

/**
 * Derives safe recommended user action for an individual position.
 * Prohibits synthetic adjustments, forced balances, or artificial completions.
 */
export function deriveSafePositionAction(
  documentaryStatus: DocumentaryStatus,
  recommendedAction?: string,
): string {
  if (documentaryStatus === 'RECONCILED') {
    return 'Nenhuma ação necessária.';
  }
  if (documentaryStatus === 'PARTIALLY_RECONSTRUCTED') {
    return 'Aguardando documentação adicional.';
  }
  if (documentaryStatus === 'NO_PRIMARY_EVIDENCE') {
    return 'Importar notas de corretagem.';
  }
  return recommendedAction || 'Aguardando documentação primária.';
}

/**
 * Builds provenance summary string from item's processed evidence.
 */
function buildProvenanceSummary(item: ForeignReconciliationItemViewModel): string | undefined {
  if (!item.processedEvidence || item.processedEvidence.length === 0) {
    return undefined;
  }
  const descriptions = item.processedEvidence.map((e) => e.documentType || e.documentName);
  return descriptions.join(', ');
}

/**
 * Pure aggregation function: transforms foreign reconciliation rows into a
 * consolidated portfolio completeness view model (APP-23C-R4A-R12).
 *
 * Deterministic, zero I/O, zero float operations, independent of market data,
 * currency conversion or tax calculations.
 */
export function deriveForeignPortfolioCompleteness(
  reconciliation: ForeignReconciliationResponse | null | undefined,
): ForeignPortfolioCompletenessViewModel {
  const account = reconciliation?.account ?? {
    id: null,
    name: undefined,
    label: 'Conta Internacional',
    currency: 'USD',
    status: 'UNRESOLVED',
  };

  const asOfDate = reconciliation?.asOfDate;
  const items = reconciliation?.items ?? [];

  // No documentary baseline check
  if (!reconciliation || items.length === 0) {
    const isExplicitUnresolved = Boolean(reconciliation && account.status === 'UNRESOLVED');
    const status: ForeignPortfolioCompletenessStatus =
      isExplicitUnresolved ? 'REQUIRES_REVIEW' : 'NO_DOCUMENTARY_BASELINE';

    return {
      portfolioCompletenessStatus: status,
      portfolioCompletenessReason:
        status === 'NO_DOCUMENTARY_BASELINE'
          ? 'Nenhum extrato internacional foi importado para estabelecer a data-base da custódia.'
          : 'Conta internacional não mapeada ou extrato com dados insuficientes.',
      statusLabel: PORTFOLIO_COMPLETENESS_STATUS_LABELS[status],
      statusBadgeVariant: PORTFOLIO_COMPLETENESS_BADGE_VARIANTS[status],
      progressText: '0 posições no extrato',
      summaryCopy:
        status === 'NO_DOCUMENTARY_BASELINE'
          ? 'Nenhum extrato internacional registrado para esta carteira.'
          : 'A carteira internacional requer revisão cadastral da conta.',
      totalForeignPositions: 0,
      reconciledPositions: 0,
      incompletePositions: 0,
      missingEvidencePositions: 0,
      unresolvedPositions: 0,
      statementOnlyPositions: 0,
      ledgerOnlyPositions: 0,
      documents: {
        totalProcessedDocuments: 0,
        exhaustedDocuments: 0,
        documentsWithRemainingEvents: 0,
        uniqueDocumentNames: [],
      },
      lastStatementDate: asOfDate,
      account,
      currencyContext: account.currency || 'USD',
      positions: [],
    };
  }

  // 1. Process positions summaries
  const positions: ForeignCompletenessPositionSummary[] = items.map((item) => {
    const hasEvidence = Boolean(item.processedEvidence && item.processedEvidence.length > 0);
    const coverage = deriveEvidenceCoverage(item.documentaryStatus, hasEvidence);
    const action = deriveSafePositionAction(item.documentaryStatus, item.recommendedUserAction);
    const formattedGap = formatReconciliationGap(
      item.deltaQuantity,
      item.statementQuantity,
      item.ledgerQuantity,
    );

    return {
      assetId: item.assetId,
      ticker: item.ticker,
      name: item.name,
      exchange: item.exchange,
      currency: item.currency,
      statementQuantity: item.statementQuantity,
      ledgerQuantity: item.ledgerQuantity,
      deltaQuantity: formattedGap,
      documentaryStatus: item.documentaryStatus,
      documentaryStatusLabel: DOCUMENTARY_STATUS_LABELS[item.documentaryStatus],
      evidenceCoverage: coverage,
      action,
      isSourceExhausted: item.isSourceExhausted,
      provenanceSummary: buildProvenanceSummary(item),
    };
  });

  // 2. Count breakdown
  const totalForeignPositions = items.length;
  const reconciledPositions = items.filter((i) => i.documentaryStatus === 'RECONCILED').length;
  const incompletePositions = items.filter(
    (i) => i.documentaryStatus === 'PARTIALLY_RECONSTRUCTED',
  ).length;
  const missingEvidencePositions = items.filter(
    (i) =>
      i.documentaryStatus === 'NO_PRIMARY_EVIDENCE' ||
      i.documentaryStatus === 'AWAITING_DOCUMENTATION',
  ).length;
  const unresolvedPositions = items.filter(
    (i) =>
      i.status === 'ASSET_UNRESOLVED' ||
      i.reason === 'ASSET_NOT_MAPPED' ||
      i.reason === 'ACCOUNT_NOT_MAPPED',
  ).length;
  const statementOnlyPositions = items.filter(
    (i) => i.status === 'STATEMENT_POSITION_ONLY',
  ).length;
  const ledgerOnlyPositions = items.filter((i) => i.status === 'LEDGER_POSITION_ONLY').length;

  // 3. Aggregate unique documents
  const docMap = new Map<string, { isExhausted: boolean }>();
  for (const item of items) {
    if (!item.processedEvidence) continue;
    for (const doc of item.processedEvidence) {
      if (!doc.documentName) continue;
      const prev = docMap.get(doc.documentName);
      if (prev) {
        docMap.set(doc.documentName, {
          isExhausted: prev.isExhausted && doc.isExhausted,
        });
      } else {
        docMap.set(doc.documentName, { isExhausted: doc.isExhausted });
      }
    }
  }

  const uniqueDocumentNames = Array.from(docMap.keys());
  let exhaustedCount = 0;
  for (const [, val] of docMap.entries()) {
    if (val.isExhausted) exhaustedCount += 1;
  }
  const remainingCount = uniqueDocumentNames.length - exhaustedCount;

  const documentsSummary: ForeignDocumentSummary = {
    totalProcessedDocuments: uniqueDocumentNames.length,
    exhaustedDocuments: exhaustedCount,
    documentsWithRemainingEvents: remainingCount,
    uniqueDocumentNames,
  };

  // 4. Derive overall portfolio completeness status
  let portfolioCompletenessStatus: ForeignPortfolioCompletenessStatus;
  let portfolioCompletenessReason: string;

  if (unresolvedPositions > 0 || account.status === 'UNRESOLVED') {
    portfolioCompletenessStatus = 'REQUIRES_REVIEW';
    portfolioCompletenessReason =
      'Existem ativos ou contas no extrato internacional sem mapeamento no catálogo do sistema.';
  } else if (incompletePositions > 0 || missingEvidencePositions > 0 || statementOnlyPositions > 0) {
    portfolioCompletenessStatus = 'PARTIAL';
    const totalGaps = incompletePositions + missingEvidencePositions + statementOnlyPositions;
    portfolioCompletenessReason = `A carteira internacional está parcialmente reconstruída. Existem ${totalGaps} ${totalGaps === 1 ? 'posição' : 'posições'} com histórico documental incompleto.`;
  } else if (reconciledPositions === totalForeignPositions && totalForeignPositions > 0) {
    portfolioCompletenessStatus = 'COMPLETE';
    portfolioCompletenessReason =
      'Todas as posições internacionais estão integralmente conciliadas com suporte documental exaurido.';
  } else {
    portfolioCompletenessStatus = 'PARTIAL';
    portfolioCompletenessReason =
      'Carteira internacional em processo de reconciliação documental.';
  }

  const statusLabel = PORTFOLIO_COMPLETENESS_STATUS_LABELS[portfolioCompletenessStatus];
  const statusBadgeVariant = PORTFOLIO_COMPLETENESS_BADGE_VARIANTS[portfolioCompletenessStatus];
  const progressText = `${reconciledPositions} de ${totalForeignPositions} posições reconciliadas`;

  const totalIncomplete = incompletePositions + missingEvidencePositions;
  const summaryCopy =
    portfolioCompletenessStatus === 'PARTIAL'
      ? `A carteira internacional está parcialmente reconstruída. Existem ${totalIncomplete} ${totalIncomplete === 1 ? 'posição' : 'posições'} com histórico documental incompleto.`
      : portfolioCompletenessStatus === 'COMPLETE'
        ? 'A carteira internacional está integralmente reconciliada com o extrato oficial e o livro-razão.'
        : portfolioCompletenessStatus === 'REQUIRES_REVIEW'
          ? 'A carteira internacional requer revisão: existem ativos ou contas não mapeados no sistema.'
          : 'Nenhum extrato internacional registrado para esta carteira.';

  return {
    portfolioCompletenessStatus,
    portfolioCompletenessReason,
    statusLabel,
    statusBadgeVariant,
    progressText,
    summaryCopy,
    totalForeignPositions,
    reconciledPositions,
    incompletePositions,
    missingEvidencePositions,
    unresolvedPositions,
    statementOnlyPositions,
    ledgerOnlyPositions,
    documents: documentsSummary,
    lastStatementDate: asOfDate,
    account,
    currencyContext: account.currency || 'USD',
    positions,
  };
}
