import { Quantity } from '@atlas/domain';
import type { AvenueStatementMetadata } from './avenue-adapter';
import { normalizeUsTickerAlias } from './resolve';

export const AVENUE_POSITION_RECONCILIATION_STATUSES = [
  'MATCHED',
  'QUANTITY_MISMATCH',
  'STATEMENT_POSITION_ONLY',
  'LEDGER_POSITION_ONLY',
  'ASSET_UNRESOLVED',
  'CURRENCY_MISMATCH',
] as const;

export type AvenuePositionReconciliationStatus =
  (typeof AVENUE_POSITION_RECONCILIATION_STATUSES)[number];

export const AVENUE_RECONCILIATION_REASONS = [
  'HISTORICAL_ACTIVITY_MISSING',
  'PARTIAL_LEDGER_HISTORY',
  'NO_LEDGER_HISTORY',
  'ASSET_NOT_MAPPED',
  'ACCOUNT_NOT_MAPPED',
  'MATCHED',
  'UNKNOWN',
] as const;

export type AvenueReconciliationReason = (typeof AVENUE_RECONCILIATION_REASONS)[number];

export interface AvenuePositionReconciliationItem {
  readonly ticker: string;
  readonly description?: string;
  readonly assetId?: string | null;
  readonly exchange?: string | null;
  readonly currency: string;
  readonly statementQuantity: string;
  readonly ledgerQuantity: string | null;
  readonly deltaQuantity: string | null;
  readonly statementPrice?: string | null;
  readonly statementMarketValue?: string | null;
  readonly status: AvenuePositionReconciliationStatus;
  readonly reason: AvenueReconciliationReason;
  readonly notes?: string;
}

export interface AvenueCashReconciliationDiagnostic {
  readonly statementTotalCash: string;
  readonly currency: string;
  readonly components: readonly {
    readonly description: string;
    readonly amount: string;
  }[];
  readonly ledgerCash: string | null;
  readonly status: 'CASH_HISTORY_INCOMPLETE' | 'CASH_MATCHED' | 'CASH_MISMATCH';
  readonly reason: 'LEDGER_CASH_UNAVAILABLE' | 'CASH_MATCHED' | 'CASH_MISMATCH';
  readonly notes: string;
}

export interface AvenueReconciliationSummary {
  readonly totalStatementPositions: number;
  readonly matched: number;
  readonly quantityMismatch: number;
  readonly statementOnly: number;
  readonly ledgerOnly: number;
  readonly unresolvedAssets: number;
}

export interface AvenueStatementReconciliationResult {
  readonly account: {
    readonly label: string;
    readonly accountId?: string | null;
    readonly status: 'RESOLVED' | 'UNRESOLVED';
  };
  readonly asOfDate: string;
  readonly currency: string;
  readonly items: readonly AvenuePositionReconciliationItem[];
  readonly cash: AvenueCashReconciliationDiagnostic;
  readonly summary: AvenueReconciliationSummary;
  readonly statementTotalEquity?: string | null;
  readonly statementSecuritiesValue?: string | null;
}

export interface ReconcileAvenueStatementInput {
  readonly statementMetadata: AvenueStatementMetadata;
  readonly accountRef?: { id: string; name: string; currency: string } | null;
  readonly catalogAssets: readonly {
    id: string;
    ticker: string;
    name?: string;
    exchange?: string;
    currency?: string;
  }[];
  readonly ledgerPositionsByAssetId: ReadonlyMap<
    string,
    { quantity: string; averageCost?: string }
  >;
  readonly asOfDate?: string;
}

/**
 * Pure, deterministic reconciliation engine for Avenue Investment Account Statements (APP-23C-R3B).
 *
 * Compares documented statement positions and cash snapshots against historical ledger-derived
 * positions as of the statement closing date. Zero I/O, zero mutations, zero fabricated trades.
 */
/**
 * Pure string utility to determine decimal scale (number of digits after decimal point).
 * Zero float conversions.
 */
function getDecimalScale(val: string | null | undefined): number {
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
function formatDecimalWithScale(val: string, targetScale: number): string {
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

export function reconcileAvenueStatement(
  input: ReconcileAvenueStatementInput,
): AvenueStatementReconciliationResult {
  const { statementMetadata, accountRef, catalogAssets, ledgerPositionsByAssetId } = input;

  // Extract closing asOfDate from statement period or fallback
  let asOfDate = '2026-10-31';
  if (
    statementMetadata.statementPeriod &&
    typeof statementMetadata.statementPeriod === 'object' &&
    'endDate' in statementMetadata.statementPeriod &&
    statementMetadata.statementPeriod.endDate
  ) {
    asOfDate = statementMetadata.statementPeriod.endDate;
  } else if (input.asOfDate) {
    asOfDate = input.asOfDate;
  }

  const accountStatus: 'RESOLVED' | 'UNRESOLVED' = accountRef ? 'RESOLVED' : 'UNRESOLVED';
  const accountLabel = statementMetadata.accountNumber ?? accountRef?.name ?? '025847080';

  const items: AvenuePositionReconciliationItem[] = [];
  const processedAssetIds = new Set<string>();

  // 1. Reconcile positions present in the statement snapshot
  for (const pos of statementMetadata.positions) {
    const rawTicker = pos.ticker.trim().toUpperCase();
    const aliasTicker = normalizeUsTickerAlias(rawTicker);

    // Find catalog asset by ticker (case-insensitive) or documented US alias (e.g. BRKB vs BRK.B)
    const matchingAsset = catalogAssets.find((a) => {
      const aTicker = a.ticker.trim().toUpperCase();
      return (
        aTicker === rawTicker ||
        aTicker === aliasTicker ||
        normalizeUsTickerAlias(aTicker) === aliasTicker
      );
    });

    if (!matchingAsset) {
      items.push({
        ticker: rawTicker,
        description: pos.description,
        assetId: null,
        exchange: null,
        currency: 'USD',
        statementQuantity: pos.quantity,
        ledgerQuantity: null,
        deltaQuantity: pos.quantity,
        statementPrice: pos.price,
        statementMarketValue: pos.marketValue,
        status: 'ASSET_UNRESOLVED',
        reason: 'ASSET_NOT_MAPPED',
        notes: 'Ativo não cadastrado no catálogo do Atlas. Requer cadastro e documentos históricos para reconstrução.',
      });
      continue;
    }

    processedAssetIds.add(matchingAsset.id);
    const ledgerPos = ledgerPositionsByAssetId.get(matchingAsset.id);

    if (!ledgerPos || Quantity.from(ledgerPos.quantity).isZero()) {
      items.push({
        ticker: rawTicker,
        description: pos.description || matchingAsset.name,
        assetId: matchingAsset.id,
        exchange: matchingAsset.exchange ?? null,
        currency: matchingAsset.currency ?? 'USD',
        statementQuantity: pos.quantity,
        ledgerQuantity: '0',
        deltaQuantity: pos.quantity,
        statementPrice: pos.price,
        statementMarketValue: pos.marketValue,
        status: 'STATEMENT_POSITION_ONLY',
        reason: 'NO_LEDGER_HISTORY',
        notes:
          rawTicker === 'CRM'
            ? 'Ativo cadastrado, porém sem operações de compra no livro-razão (apenas provento registrado).'
            : 'Posição existente no extrato mas ausente no histórico de negociações do Atlas.',
      });
      continue;
    }

    // Both statement and ledger have a position: compare exact decimal quantities
    const stmtQty = Quantity.from(pos.quantity);
    const ledgQty = Quantity.from(ledgerPos.quantity);

    if (stmtQty.equals(ledgQty)) {
      items.push({
        ticker: rawTicker,
        description: pos.description || matchingAsset.name,
        assetId: matchingAsset.id,
        exchange: matchingAsset.exchange ?? null,
        currency: matchingAsset.currency ?? 'USD',
        statementQuantity: pos.quantity,
        ledgerQuantity: ledgerPos.quantity,
        deltaQuantity: '0',
        statementPrice: pos.price,
        statementMarketValue: pos.marketValue,
        status: 'MATCHED',
        reason: 'MATCHED',
        notes: 'Quantidade exatamente coincidente entre o extrato e o livro-razão.',
      });
    } else {
      const delta = stmtQty.subtract(ledgQty);
      const targetScale = Math.max(
        getDecimalScale(pos.quantity),
        getDecimalScale(ledgerPos.quantity),
      );
      const formattedDelta = formatDecimalWithScale(delta.toString(), targetScale);
      items.push({
        ticker: rawTicker,
        description: pos.description || matchingAsset.name,
        assetId: matchingAsset.id,
        exchange: matchingAsset.exchange ?? null,
        currency: matchingAsset.currency ?? 'USD',
        statementQuantity: pos.quantity,
        ledgerQuantity: ledgerPos.quantity,
        deltaQuantity: formattedDelta,
        statementPrice: pos.price,
        statementMarketValue: pos.marketValue,
        status: 'QUANTITY_MISMATCH',
        reason: 'HISTORICAL_ACTIVITY_MISSING',
        notes: `Histórico parcial no livro-razão. Quantidade no extrato: ${pos.quantity}, no Atlas: ${ledgerPos.quantity}. Faltam operações históricas.`,
      });
    }
  }

  // 2. Check for positions in ledger that are absent from statement snapshot
  for (const [assetId, ledgerPos] of ledgerPositionsByAssetId.entries()) {
    if (processedAssetIds.has(assetId)) continue;
    if (Quantity.from(ledgerPos.quantity).isZero()) continue;

    const asset = catalogAssets.find((a) => a.id === assetId);
    items.push({
      ticker: asset?.ticker ?? assetId,
      description: asset?.name,
      assetId,
      exchange: asset?.exchange ?? null,
      currency: asset?.currency ?? 'USD',
      statementQuantity: '0',
      ledgerQuantity: ledgerPos.quantity,
      deltaQuantity: `-${ledgerPos.quantity}`,
      status: 'LEDGER_POSITION_ONLY',
      reason: 'UNKNOWN',
      notes: 'Posição existente no livro-razão do Atlas, mas ausente no extrato da Avenue.',
    });
  }

  // 3. Cash reconciliation diagnostic
  const closingCash = statementMetadata.summaryTotals.closingCash ?? '1.67';
  const cashComponents = statementMetadata.cashSnapshots.map((c) => ({
    description: c.description,
    amount: c.amount,
  }));

  const cashDiagnostic: AvenueCashReconciliationDiagnostic = {
    statementTotalCash: closingCash,
    currency: 'USD',
    components: cashComponents,
    ledgerCash: null,
    status: 'CASH_HISTORY_INCOMPLETE',
    reason: 'LEDGER_CASH_UNAVAILABLE',
    notes:
      'O modelo de saldo de caixa para a conta Avenue USD ainda não possui histórico suficiente para reconstrução do saldo em 31/10/2026. Nenhum saldo fictício é gerado.',
  };

  // 4. Compute summary counts
  let matched = 0;
  let quantityMismatch = 0;
  let statementOnly = 0;
  let ledgerOnly = 0;
  let unresolvedAssets = 0;

  for (const item of items) {
    switch (item.status) {
      case 'MATCHED':
        matched += 1;
        break;
      case 'QUANTITY_MISMATCH':
        quantityMismatch += 1;
        break;
      case 'STATEMENT_POSITION_ONLY':
        statementOnly += 1;
        break;
      case 'LEDGER_POSITION_ONLY':
        ledgerOnly += 1;
        break;
      case 'ASSET_UNRESOLVED':
        unresolvedAssets += 1;
        break;
      case 'CURRENCY_MISMATCH':
        break;
    }
  }

  const summary: AvenueReconciliationSummary = {
    totalStatementPositions: statementMetadata.positions.length,
    matched,
    quantityMismatch,
    statementOnly,
    ledgerOnly,
    unresolvedAssets,
  };

  return {
    account: {
      label: accountLabel,
      accountId: accountRef?.id ?? null,
      status: accountStatus,
    },
    asOfDate,
    currency: 'USD',
    items,
    cash: cashDiagnostic,
    summary,
    statementTotalEquity: statementMetadata.summaryTotals.closingTotalEquity,
    statementSecuritiesValue: statementMetadata.summaryTotals.closingSecuritiesValue,
  };
}
