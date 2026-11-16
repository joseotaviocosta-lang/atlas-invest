import type { Transaction } from '@atlas/domain';
import type {
  PortfolioPositionExportRow,
  PortfolioIncomeExportRow,
  PortfolioTransactionExportRow,
} from '@atlas/import-engine';
import type { PositionValuationReadModel } from '../../application/valuation/read-models';

/**
 * Pure Canonical Adapters for Portfolio Multi-Sheet Excel Export (Phase 0.3.0 - APP-20D).
 *
 * Strict Architectural Rules:
 * 1. ONE_SOURCE_OF_TRUTH: Zero parallel financial/tax recalculation.
 * 2. Adapt only field names, string formats, and null semantics.
 * 3. Never invent taxes, fees, institutions, or prices (never null -> 0).
 */

export interface ExportMappingContext {
  readonly assetMap: ReadonlyMap<string, { ticker: string; name?: string | null }>;
  readonly accountInstitutionMap: ReadonlyMap<string, string>;
  readonly assetWeightMap?: ReadonlyMap<string, string>;
}

export function mapValuationPositionsToExportRows(
  positions: readonly PositionValuationReadModel[],
  ctx: ExportMappingContext,
): PortfolioPositionExportRow[] {
  return positions.map((pos) => {
    const assetMeta = ctx.assetMap.get(pos.assetId);
    const ticker = pos.ticker || assetMeta?.ticker || pos.assetId;
    const assetName = assetMeta?.name || ticker;

    return {
      ticker,
      assetName,
      assetClass: pos.assetType ?? 'OTHER',
      quantity: pos.quantity,
      averageCost: pos.averageCost?.amount ?? null,
      investedAmount: pos.totalCost?.amount ?? null,
      currentPrice: pos.quote?.price ?? null,
      currentValue: pos.marketValue?.amount ?? null,
      unrealizedResult: pos.unrealizedGainLoss?.amount ?? null,
      unrealizedResultPercent: pos.unrealizedGainLossPercent ?? null,
      portfolioWeight: ctx.assetWeightMap?.get(pos.assetId) ?? null,
    };
  });
}

export function mapLedgerTransactionsToExportIncomes(
  transactions: readonly Transaction[],
  ctx: ExportMappingContext,
): PortfolioIncomeExportRow[] {
  const incomeRows: PortfolioIncomeExportRow[] = [];

  for (const tx of transactions) {
    if (tx.type === 'DIVIDEND' || tx.type === 'JCP' || tx.type === 'FII_INCOME') {
      const assetId = String(tx.assetId);
      const assetMeta = ctx.assetMap.get(assetId);
      const ticker = assetMeta?.ticker || assetId;
      const accountId = String(tx.accountId);
      const institution = ctx.accountInstitutionMap.get(accountId) ?? null;

      incomeRows.push({
        date: tx.tradeDate.toString(),
        ticker,
        incomeType: tx.type,
        grossAmount: tx.amount.amount,
        withholdingTax: null, // Zero parallel tax calculation; unknown IRRF preserved as null
        netAmount: tx.amount.amount,
        institution,
      });
    }
  }

  return incomeRows;
}

export function mapLedgerTransactionsToExportTransactions(
  transactions: readonly Transaction[],
  ctx: ExportMappingContext,
): PortfolioTransactionExportRow[] {
  return transactions.map((tx) => {
    const assetId = 'assetId' in tx && tx.assetId ? String(tx.assetId) : '';
    const assetMeta = assetId ? ctx.assetMap.get(assetId) : undefined;
    const ticker = assetMeta?.ticker || assetId || '—';
    const accountId = String(tx.accountId);
    const institution = ctx.accountInstitutionMap.get(accountId) ?? null;

    let quantity = '—';
    let unitPrice: string | null = null;
    let totalAmount: string | null = null;
    let fees: string | null = null;

    if (tx.type === 'BUY' || tx.type === 'SELL') {
      quantity = tx.quantity.toString();
      unitPrice = tx.unitPrice.amount;
      totalAmount = tx.unitPrice.multiply(tx.quantity).amount;
      fees = tx.fees?.amount ?? null;
    } else if (tx.type === 'DIVIDEND' || tx.type === 'JCP' || tx.type === 'FII_INCOME') {
      totalAmount = tx.amount.amount;
    } else if (tx.type === 'SPLIT' || tx.type === 'REVERSE_SPLIT') {
      quantity = tx.factor.toString();
    } else if (tx.type === 'BONUS') {
      quantity = tx.quantity.toString();
      unitPrice = tx.assignedCost?.amount ?? null;
      totalAmount = tx.assignedCost ? tx.assignedCost.multiply(tx.quantity).amount : null;
    } else if (tx.type === 'SUBSCRIPTION') {
      quantity = tx.quantity.toString();
      unitPrice = tx.unitPrice.amount;
      totalAmount = tx.unitPrice.multiply(tx.quantity).amount;
    } else if (tx.type === 'AMORTIZATION') {
      totalAmount = tx.amount.amount;
    } else if (tx.type === 'TRANSFER_IN' || tx.type === 'TRANSFER_OUT') {
      quantity = tx.quantity.toString();
    } else if (tx.type === 'DEPOSIT' || tx.type === 'WITHDRAWAL') {
      totalAmount = tx.amount.amount;
    } else if (tx.type === 'FEE' || tx.type === 'TAX') {
      totalAmount = tx.amount.amount;
    }

    const sortKey = `${tx.tradeDate.toString()}_${tx.createdAt instanceof Date ? tx.createdAt.toISOString() : tx.createdAt}_${tx.id}`;

    return {
      tradeDate: tx.tradeDate.toString(),
      ticker,
      operation: tx.type,
      quantity,
      unitPrice,
      totalAmount,
      fees,
      institution,
      createdAt: tx.createdAt instanceof Date ? tx.createdAt.toISOString() : String(tx.createdAt),
      sortKey,
    };
  });
}
