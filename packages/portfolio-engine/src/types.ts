import {
  PortfolioId,
  AccountId,
  AssetId,
  TransactionId,
  LocalDate,
  Money,
  Quantity,
  Percentage,
  Transaction,
  TransactionType,
  Currency,
} from '@atlas/domain';

/**
 * Status of the cost basis for a derived asset position.
 * - 'KNOWN': The cost basis is complete and mathematically known.
 * - 'INCOMPLETE': The cost basis cannot be determined completely (e.g. inbound transfer without acquisition cost).
 * Unknown cost basis is NEVER represented as zero (ADR-043).
 */
export type CostBasisStatus = 'KNOWN' | 'INCOMPLETE';

/**
 * Status of an economic realized disposal result.
 * - 'KNOWN': Cost basis is known, gain/loss and return percentage are fully computed.
 * - 'INCOMPLETE': Pre-sale cost basis was incomplete, gain/loss cannot be fabricated.
 */
export type RealizedResultStatus = 'KNOWN' | 'INCOMPLETE';

/**
 * Economic disposal record produced by a SELL transaction.
 * Represents economic disposal results, NOT a tax event (ADR-044, ADR-047).
 */
export interface RealizedDisposal {
  readonly transactionId: TransactionId;
  readonly portfolioId: PortfolioId;
  readonly accountId: AccountId;
  readonly assetId: AssetId;
  readonly tradeDate: LocalDate;
  readonly quantity: Quantity;
  readonly unitPrice: Money;
  readonly grossProceeds: Money;
  readonly sellingCosts: Money;
  readonly netProceeds: Money;
  readonly costBasisRemoved?: Money;
  readonly realizedGainLoss?: Money;
  readonly realizedReturnPercentage?: Percentage;
  readonly currency: Currency;
  readonly status: RealizedResultStatus;
}

/**
 * Summary of aggregated realized disposal results for a specific currency (ADR-045).
 */
export interface RealizedSummary {
  readonly currency: Currency;
  readonly status: RealizedResultStatus;
  readonly grossProceeds: Money;
  readonly sellingCosts: Money;
  readonly netProceeds: Money;
  readonly costBasisRemoved?: Money;
  readonly realizedGainLoss?: Money;
  readonly realizedReturnPercentage?: Percentage;
  readonly disposalCount: number;
}

/**
 * Supported corporate action types. RECEIPT_CONVERSION moves quantity and
 * carried cost across two assets of the same account with zero realization.
 */
export type CorporateActionType =
  | 'SPLIT'
  | 'REVERSE_SPLIT'
  | 'BONUS'
  | 'AMORTIZATION'
  | 'RECEIPT_CONVERSION';

/**
 * Immutable audit record of an applied corporate action event.
 * Documents historical quantity and carried cost transformations without database persistence.
 *
 * For RECEIPT_CONVERSION, `assetId`/before/after describe the SOURCE
 * (receipt) side; `targetAssetId`/`targetQuantity`/`conversionRatio`
 * describe the PARENT side that received the carried cost.
 */
export interface AppliedCorporateAction {
  readonly transactionId: TransactionId;
  readonly type: CorporateActionType;
  readonly accountId: AccountId;
  readonly assetId: AssetId;
  readonly targetAssetId?: AssetId;
  readonly targetQuantity?: Quantity;
  readonly conversionRatio?: Quantity;
  readonly convertedQuantity?: Quantity;
  readonly tradeDate: LocalDate;
  readonly beforeQuantity: Quantity;
  readonly afterQuantity: Quantity;
  readonly beforeTotalCost?: Money;
  readonly afterTotalCost?: Money;
  readonly beforeAverageCost?: Money;
  readonly afterAverageCost?: Money;
  readonly status: CostBasisStatus;
}

/**
 * Supported income event types in Phase 1E.
 */
export type IncomeEventType = 'DIVIDEND' | 'JCP' | 'FII_INCOME';

/**
 * Immutable audit record of an economic yield/income distribution.
 * Does not modify position quantities or cost basis.
 */
export interface IncomeEvent {
  readonly transactionId: TransactionId;
  readonly portfolioId: PortfolioId;
  readonly accountId: AccountId;
  readonly assetId: AssetId;
  readonly tradeDate: LocalDate;
  readonly type: IncomeEventType;
  readonly amount: Money;
  readonly grossAmount: Money;
  readonly currency: Currency;
  readonly status: CostBasisStatus;
}

/**
 * Currency-segregated economic income summary for an account or consolidated portfolio.
 */
export interface IncomeSummary {
  readonly currency: Currency;
  readonly totalDividends: Money;
  readonly totalJcp: Money;
  readonly totalFiiIncome: Money;
  readonly totalIncome: Money;
}

/**
 * Types of cash flow events supported in Phase 1E.
 */
export type CashFlowType = 'DEPOSIT' | 'WITHDRAWAL' | 'FEE' | 'TAX' | 'AMORTIZATION';

/**
 * Direction of cash movement from the perspective of the portfolio/account.
 */
export type CashFlowDirection = 'INFLOW' | 'OUTFLOW';

/**
 * High-level economic category of a cash flow event.
 */
export type CashFlowCategory =
  | 'EXTERNAL_CONTRIBUTION'
  | 'EXTERNAL_WITHDRAWAL'
  | 'CAPITAL_RETURN'
  | 'OPERATIONAL_EXPENSE'
  | 'TAX_PAYMENT'
  | 'FEE'
  | 'TAX_CHARGE';

/**
 * Immutable audit record of an external or operational cash flow.
 */
export interface CashFlowEvent {
  readonly transactionId: TransactionId;
  readonly portfolioId: PortfolioId;
  readonly accountId: AccountId;
  readonly tradeDate: LocalDate;
  readonly type: CashFlowType;
  readonly direction: CashFlowDirection;
  readonly category: CashFlowCategory;
  readonly amount: Money; // Always positive magnitude
  readonly currency: Currency;
  readonly relatedAssetId?: AssetId;
}

/**
 * Currency-segregated cash flow summary for an account or consolidated portfolio.
 */
export interface CashFlowSummary {
  readonly currency: Currency;
  readonly totalInflows: Money;
  readonly totalOutflows: Money;
  readonly netExternalFlow: Money; // totalExternalContributions - totalExternalWithdrawals
  readonly totalExternalContributions: Money;
  readonly totalExternalWithdrawals: Money;
  readonly totalCapitalReturns: Money;
  readonly totalFees: Money;
  readonly totalTaxes: Money;
}

/**
 * Derived state for a specific asset within an account or aggregated in a portfolio.
 * In Phase 1B, this tracks quantity, carried total cost, unit average cost, and cost basis status.
 */
export interface AssetState {
  readonly assetId: AssetId;
  readonly quantity: Quantity;
  readonly totalCost?: Money;
  readonly averageCost?: Money;
  readonly currency?: Currency;
  readonly costBasisStatus: CostBasisStatus;
  /**
   * APP-25C-R3-B — Optional partial cost-basis decomposition populated when
   * `costBasisStatus === 'INCOMPLETE'` and known-cost shares coexist with
   * unknown-cost shares (e.g. unknown OPENING_POSITION + later KNOWN BUY).
   * Aggregate `totalCost` and `averageCost` remain strictly `undefined`.
   */
  readonly knownCostQuantity?: Quantity;
  readonly unknownCostQuantity?: Quantity;
  readonly knownTotalCost?: Money;
}

/**
 * Reconciliation status of an applied custody transfer leg.
 */
export type TransferStatus = 'MATCHED' | 'UNMATCHED_IN' | 'UNMATCHED_OUT';

/**
 * Audit record of an applied custody transfer event in the Portfolio Engine.
 * Emitted by TRANSFER_OUT and TRANSFER_IN transactions.
 * Never creates realized gain, income, or external cash flows.
 */
export interface AppliedTransfer {
  readonly transferGroupId?: string;
  readonly type: 'TRANSFER_IN' | 'TRANSFER_OUT';
  readonly status: TransferStatus;
  readonly transactionId: TransactionId;
  readonly accountId: AccountId;
  readonly counterpartyAccountId?: AccountId;
  readonly assetId: AssetId;
  readonly tradeDate: LocalDate;
  readonly quantity: Quantity;
  readonly carriedCost?: Money;
  readonly costBasisStatus: CostBasisStatus;
}

/**
 * Derived structural state for an account belonging to a portfolio.
 */
export interface AccountState {
  readonly accountId: AccountId;
  readonly assets: ReadonlyMap<string, AssetState>;
  readonly realizedDisposals: readonly RealizedDisposal[];
  readonly realizedSummary: ReadonlyMap<Currency, RealizedSummary>;
  readonly appliedCorporateActions: readonly AppliedCorporateAction[];
  readonly incomeEvents: readonly IncomeEvent[];
  readonly incomeSummary: ReadonlyMap<Currency, IncomeSummary>;
  readonly cashFlowEvents: readonly CashFlowEvent[];
  readonly cashFlowSummary: ReadonlyMap<Currency, CashFlowSummary>;
  readonly appliedTransfers: readonly AppliedTransfer[];
}

/**
 * Derived immutable state of an entire portfolio as of an optional historical date.
 */
export interface PortfolioState {
  readonly portfolioId: PortfolioId;
  readonly asOfDate?: LocalDate;
  readonly accounts: ReadonlyMap<string, AccountState>;
  readonly assets: ReadonlyMap<string, AssetState>;
  readonly realizedDisposals: readonly RealizedDisposal[];
  readonly realizedSummary: ReadonlyMap<Currency, RealizedSummary>;
  readonly appliedCorporateActions: readonly AppliedCorporateAction[];
  readonly incomeEvents: readonly IncomeEvent[];
  readonly incomeSummary: ReadonlyMap<Currency, IncomeSummary>;
  readonly cashFlowEvents: readonly CashFlowEvent[];
  readonly cashFlowSummary: ReadonlyMap<Currency, CashFlowSummary>;
  readonly appliedTransfers: readonly AppliedTransfer[];
  readonly processedTransactionCount: number;
  readonly appliedTransactionCount: number;
  readonly deferredTransactionCount: number;
}

/**
 * Record of a recognized transaction whose financial semantics are formally deferred.
 * Ensures zero silent drops and full audit transparency.
 */
export interface DeferredPortfolioEvent {
  readonly transactionId: TransactionId;
  readonly type: TransactionType;
  readonly reason: string;
  readonly tradeDate: LocalDate;
  readonly assetId?: AssetId;
  readonly amount?: Money;
  readonly quantity?: Quantity;
}

/**
 * Full deterministic replay output containing the derived state, audit lists, and engine metadata.
 */
export interface ReplayResult {
  readonly engineVersion: string;
  readonly state: PortfolioState;
  readonly appliedTransactions: readonly Transaction[];
  readonly deferredEvents: readonly DeferredPortfolioEvent[];
  readonly totalProcessedCount: number;
}

/**
 * Input arguments for replaying a portfolio ledger.
 */
export interface ReplayOptions {
  readonly portfolioId: PortfolioId | string;
  readonly transactions: readonly Transaction[];
  readonly asOfDate?: LocalDate | string;
}

/**
 * Input arguments for a multi-date timeline replay (additive 3P capability).
 * The ledger is validated, sorted and processed ONCE in canonical order;
 * immutable state is materialized at each requested asOf date.
 */
export interface PortfolioTimelineOptions {
  readonly portfolioId: PortfolioId | string;
  readonly transactions: readonly Transaction[];
  readonly asOfDates: readonly (LocalDate | string)[];
}

/**
 * Immutable portfolio state materialized at one requested asOf date.
 * Exactly equivalent to replayPortfolio(ledger, { asOfDate }) for valid
 * ledgers: transfer pairs are resolved temporally from the cumulative
 * dispatched subset (never future knowledge), an in-leg that completes a pair
 * observes the out-leg's historical carried cost, and the out-leg audit is
 * promoted to MATCHED exactly when replay(asOf) would record it so.
 */
export interface PortfolioTimelineSnapshot {
  readonly asOfDate: LocalDate;
  readonly state: PortfolioState;
}

export interface PortfolioTimelineResult {
  readonly engineVersion: string;
  readonly snapshots: readonly PortfolioTimelineSnapshot[];
}
