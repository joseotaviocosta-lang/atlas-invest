import { Inject, Injectable } from '@nestjs/common';
import { Quantity, validateCostEvidenceInput } from '@atlas/domain';
import {
  buildCostBasisAssessment,
  summarizeLedgerKnownLots,
  replayPortfolio,
  toVerifiedEvidenceLot,
  type VerifiedEvidenceLot,
  type CostBasisAssessment,
} from '@atlas/portfolio-engine';
import { classifyEquityTradesForTax, type EquityExecution } from '@atlas/tax-engine';
import {
  resolveTaxCost,
  toTaxResolutionEvidenceRows,
  toTaxResolutionLedgerLots,
  type TaxCostResolutionStatus,
} from '@atlas/tax-intelligence';
import {
  isTaxCostEvidenceEnrichmentEnabled,
  previousCivilDate,
} from '../fiscal/evidence-cost-enrichment';
import {
  EntityNotFoundError,
  CrossPortfolioIntegrityError,
  type ICostBasisEvidenceRepository,
  type CostBasisEvidenceRow,
} from '@atlas/database';
import type {
  ITransactionRepository,
  IPortfolioRepository,
  IAccountRepository,
  IAssetRepository,
} from '@atlas/database';
import {
  COST_EVIDENCE_REPOSITORY,
  TRANSACTION_REPOSITORY,
  PORTFOLIO_REPOSITORY,
  ACCOUNT_REPOSITORY,
  ASSET_REPOSITORY,
} from '../../database/tokens';

export interface CostAssessmentPreviewInput {
  accountId: string;
  assetId: string;
  evidenceType: string;
  quantityCovered: string;
  unitCost?: string;
  totalCost?: string;
  currency: string;
  acquisitionDate: string;
  evidenceDate?: string;
  sourceReference: string;
  notes?: string;
}

export interface CostDisposalAssessment {
  readonly transactionId: string;
  readonly tradeDate: string;
  readonly soldQuantity: string;
  /** NORMAL-classified remainder (the only part the fiscal gate prices from canonical cost). */
  readonly normalQuantity: string;
  /** Day-trade part priced by same-day buy legs (informational, never needs evidence). */
  readonly dayTradeQuantity: string;
  /** Position immediately before the disposal (the gate's cost universe). */
  readonly requiredQuantity: string;
  readonly coveredQuantity: string;
  readonly missingQuantity: string;
  readonly status: TaxCostResolutionStatus;
  readonly evidenceIds: readonly string[];
}

export interface CostCustodyAssessmentView {
  readonly status: CostBasisAssessment['status'];
  readonly positionQuantity: string;
  readonly ledgerKnownQuantity: string;
  readonly evidenceCoveredQuantity: string;
  readonly totalCoveredQuantity: string;
  readonly uncoveredQuantity: string;
  readonly coveragePercent: string;
  readonly verifiedKnownCost: Array<{ amount: string; currency: string }>;
  readonly averageKnownCostForCoveredQuantity: { amount: string; currency: string } | null;
  readonly appliedEvidenceIds: readonly string[];
  readonly redundantEvidenceIds: readonly string[];
  readonly duplicateEvidenceIds: readonly string[];
  readonly issues: CostBasisAssessment['issues'];
}

/**
 * Server-declared gate state; UI shows the fiscal section only when true.
 * Preserved verbatim (APP-22F only adds custody/disposals around it).
 */
export interface CostAssessmentResult {
  /** Current-custody coverage (null when nothing is held — then only disposals apply). */
  readonly custody: CostCustodyAssessmentView | null;
  /** Per-disposal fiscal coverage, newest sale first (APP-22F). */
  readonly disposals: readonly CostDisposalAssessment[];
  readonly taxCost: CostTaxResolutionView;
}

/**
 * Server-declared gate state; UI shows the fiscal section only when true.
 * Preserved verbatim (APP-22F only adds custody/disposals around it).
 */
export interface CostTaxResolutionView {
  readonly enrichmentEnabled: boolean;
  readonly status: TaxCostResolutionStatus | null;
  readonly resolvedCost: { amount: string; currency: string } | null;
  readonly ledgerKnownQuantity: string;
  readonly evidenceKnownQuantity: string;
}

export interface CostAssessmentPreview {
  status: CostBasisAssessment['status'];
  positionQuantity: string;
  ledgerKnownQuantity: string;
  evidenceCoveredQuantity: string;
  totalCoveredQuantity: string;
  uncoveredQuantity: string;
  coveragePercent: string;
  verifiedKnownCost: Array<{ amount: string; currency: string }>;
  averageKnownCostForCoveredQuantity: { amount: string; currency: string } | null;
  alreadyCoveredWarning: string | null;
  issues: Array<{ code: string; message: string }>;
}

/**
 * APP-22F-R1: custody-scoped lot selection.
 *
 * VERIFIED lots are shared with the fiscal disposal universe (pre-sale
 * positions). For the CURRENT position view, consume oldest-confirmed lots
 * first (engine order) up to the live position so disposal-scoped evidence
 * never flips custody to BLOCKED. Remainder stays attributable to
 * disposals, which resolve over the full pool. Deterministic, exact
 * decimals, no schema, no float.
 */
function selectCustodyCoveredLots(
  verified: VerifiedEvidenceLot[],
  positionQuantity: Quantity,
  ledgerCovered: Quantity,
): VerifiedEvidenceLot[] {
  const ordered = [...verified].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.evidenceId < b.evidenceId ? -1 : 1),
  );
  const kept: VerifiedEvidenceLot[] = [];
  let acc = ledgerCovered;
  for (const lot of ordered) {
    const next = acc.add(lot.quantityCovered);
    if (next.compare(positionQuantity) > 0) break;
    kept.push(lot);
    acc = next;
  }
  return kept;
}

@Injectable()
export class CostEvidenceAssessmentUseCase {
  constructor(
    @Inject(COST_EVIDENCE_REPOSITORY)
    private readonly evidenceRepository: ICostBasisEvidenceRepository,
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactionRepository: ITransactionRepository,
    @Inject(PORTFOLIO_REPOSITORY)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(ACCOUNT_REPOSITORY)
    private readonly accountRepository: IAccountRepository,
    @Inject(ASSET_REPOSITORY)
    private readonly assetRepository: IAssetRepository,
  ) {}

  private async loadScope(portfolioId: string, userId: string, accountId: string, assetId: string) {
    const portfolio = await this.portfolioRepository.findById(portfolioId);
    if (!portfolio || portfolio.userId !== userId) {
      throw new EntityNotFoundError('Portfolio', portfolioId);
    }
    const account = await this.accountRepository.findById(accountId);
    if (!account) {
      throw new EntityNotFoundError('Account', accountId);
    }
    if (account.portfolioId !== portfolioId) {
      throw new CrossPortfolioIntegrityError(
        `Account '${accountId}' belongs to portfolio '${account.portfolioId}', not '${portfolioId}'`,
      );
    }
    const assets = await this.assetRepository.findByIds([assetId]);
    if (!assets.some((asset) => String(asset.id) === assetId)) {
      throw new EntityNotFoundError('Asset', assetId);
    }
    const transactions = await this.transactionRepository.findByPortfolioId(portfolioId);
    const replayed = replayPortfolio({ portfolioId, transactions });
    const accountState = replayed.state.accounts.get(accountId);
    const position = accountState?.assets.get(assetId) ?? null;
    // APP-22F: a zero/absent current position is NOT an error. Custody
    // coverage is vacuous then, but historical sale pendencies still apply
    // and are reported via disposals (fully-sold assets stay visible).
    return { transactions, position, institutionId: String(account.institutionId ?? '') };
  }

  /**
   * Read-side assessment over persisted VERIFIED evidence. Never writes,
   * never touches the ledger, never feeds tax. Reports TWO universes
   * (APP-22F):
   * - custody: coverage of the CURRENT position (null when nothing held);
   * - disposals: per-sale fiscal coverage over the PRE-SALE position
   *   (the exact universe the tax gate resolves).
   * Carries an additive tax-cost resolution view for the current position
   * (computed always, displayed only when the server flag is enabled).
   */
  async assess(
    portfolioId: string,
    userId: string,
    accountId: string,
    assetId: string,
  ): Promise<CostAssessmentResult> {
    const { transactions, position, institutionId } = await this.loadScope(
      portfolioId,
      userId,
      accountId,
      assetId,
    );
    const rows = await this.evidenceRepository.listCurrentByScope({
      portfolioId,
      accountId,
      assetId,
    });
    const verified = rows.filter((row) => row.status === 'VERIFIED').map(toVerifiedEvidenceLot);
    const ledgerLots = summarizeLedgerKnownLots(transactions, { assetId, accountId });

    const disposals = this.assessHistoricalDisposals({
      portfolioId,
      accountId,
      assetId,
      institutionId,
      transactions,
      rows,
    });

    let custody: CostCustodyAssessmentView | null = null;
    if (position && !position.quantity.isZero()) {
      const base = buildCostBasisAssessment({
        positionQuantity: position.quantity,
        ledgerLots,
        evidence: verified,
      });
      let assessment = base;
      // APP-22F-R1: when the full VERIFIED pool over-covers current
      // custody ONLY because disposal-scoped lots are included, and real
      // disposal demand exists, attribute the oldest lots to custody up to
      // the live position. Anything else keeps the fail-closed BLOCKED.
      if (
        base.status === 'BLOCKED' &&
        base.issues.some((issue) => issue.code === 'COST_EVIDENCE_OVER_COVERAGE') &&
        disposals.length > 0
      ) {
        const ledgerCovered = ledgerLots.reduce((acc, lot) => acc.add(lot.quantity), Quantity.zero());
        const capped = selectCustodyCoveredLots(verified, position.quantity, ledgerCovered);
        // Empty cap is only usable when the ledger alone already covers the
        // position (e.g. rebuy after full sale); otherwise an oversized
        // single lot stays fail-closed as BLOCKED.
        const ledgerCoversPosition = ledgerCovered.compare(position.quantity) >= 0;
        if (capped.length > 0 || ledgerCoversPosition) {
          const retry = buildCostBasisAssessment({
            positionQuantity: position.quantity,
            ledgerLots,
            evidence: capped,
          });
          if (retry.status !== 'BLOCKED') {
            assessment = retry;
          }
        }
      }
      custody = {
        status: assessment.status,
        positionQuantity: assessment.positionQuantity,
        ledgerKnownQuantity: assessment.ledgerKnownQuantity,
        evidenceCoveredQuantity: assessment.evidenceCoveredQuantity,
        totalCoveredQuantity: assessment.totalCoveredQuantity,
        uncoveredQuantity: assessment.uncoveredQuantity,
        coveragePercent: assessment.coveragePercent,
        verifiedKnownCost: assessment.verifiedKnownCost,
        averageKnownCostForCoveredQuantity: assessment.averageKnownCostForCoveredQuantity,
        appliedEvidenceIds: assessment.appliedEvidenceIds,
        redundantEvidenceIds: assessment.redundantEvidenceIds,
        duplicateEvidenceIds: assessment.duplicateEvidenceIds,
        issues: assessment.issues,
      };
    }

    return {
      custody,
      disposals,
      taxCost: position
        ? this.resolveTaxCostView(portfolioId, accountId, assetId, position, transactions, rows, disposals)
        : {
            enrichmentEnabled: isTaxCostEvidenceEnrichmentEnabled(),
            status: null,
            resolvedCost: null,
            ledgerKnownQuantity: '0',
            evidenceKnownQuantity: '0',
          },
    };
  }

  /**
   * Per-sale fiscal coverage over the PRE-SALE position (APP-22F §22).
   * Same canonical inputs and the same frozen day-trade matcher the fiscal
   * gate uses: NORMAL remainder needs evidence-backed canonical cost;
   * DAY_TRADE legs are priced by their same-day buy legs and never need it.
   * Pure apart from the already-loaded inputs: no I/O, no clock.
   */
  private assessHistoricalDisposals(params: {
    portfolioId: string;
    accountId: string;
    assetId: string;
    institutionId: string;
    transactions: Parameters<typeof summarizeLedgerKnownLots>[0];
    rows: CostBasisEvidenceRow[];
  }): CostDisposalAssessment[] {
    const { portfolioId, accountId, assetId, institutionId, transactions, rows } = params;
    const sells = (transactions as unknown as Array<Record<string, unknown>>).filter(
      (tx) =>
        tx['type'] === 'SELL' &&
        String(tx['accountId']) === accountId &&
        String((tx['assetId'] as { toString?: () => string })?.toString?.() ?? tx['assetId']) ===
          assetId,
    );
    if (sells.length === 0) return [];

    // Frozen day-trade classification shared with the fiscal gate: only the
    // NORMAL remainder of each sale consults canonical cost. On matcher
    // failure, fall back to all-NORMAL (fail-closed: surface, never hide).
    const normalQtyByTx = new Map<string, string>();
    const dayTradeQtyByTx = new Map<string, string>();
    try {
      const executions: EquityExecution[] = [];
      const ordered = [...transactions].sort((a, b) => {
        const ad = String(
          (a as { tradeDate?: { toString?: () => string } }).tradeDate?.toString?.() ?? '',
        );
        const bd = String(
          (b as { tradeDate?: { toString?: () => string } }).tradeDate?.toString?.() ?? '',
        );
        if (ad !== bd) return ad < bd ? -1 : 1;
        const ac = a as { createdAt?: Date };
        const bc = b as { createdAt?: Date };
        const ams = ac.createdAt instanceof Date ? ac.createdAt.getTime() : 0;
        const bms = bc.createdAt instanceof Date ? bc.createdAt.getTime() : 0;
        if (ams !== bms) return ams - bms;
        return String(a.id) < String(b.id) ? -1 : 1;
      });
      let sequence = 0;
      for (const tx of ordered as unknown as Array<Record<string, unknown>>) {
        const type = String(tx['type'] ?? '');
        if (type !== 'BUY' && type !== 'SELL') continue;
        const qty = tx['quantity'] as { value?: unknown } | undefined;
        const price = tx['unitPrice'] as { amount?: unknown } | undefined;
        executions.push({
          transactionId: String(tx['id']),
          assetId: String(
            (tx['assetId'] as { toString?: () => string })?.toString?.() ?? tx['assetId'],
          ),
          institutionId,
          tradeDate: String((tx['tradeDate'] as { toString?: () => string })?.toString?.() ?? ''),
          side: type as 'BUY' | 'SELL',
          quantity: String(qty?.value ?? ''),
          unitPrice: String(price?.amount ?? '0'),
          sequence: sequence++,
        });
      }
      const { legs } = classifyEquityTradesForTax(executions);
      const seenInLegs = new Set<string>();
      for (const leg of legs) {
        if (leg.assetId !== assetId) continue;
        seenInLegs.add(leg.sourceTransactionId);
        const map = leg.classification === 'DAY_TRADE' ? dayTradeQtyByTx : normalQtyByTx;
        const prev = Quantity.from(map.get(leg.sourceTransactionId) ?? '0');
        map.set(leg.sourceTransactionId, prev.add(Quantity.from(leg.quantity)).value);
      }
      // Sales fully matched as day trades have zero NORMAL remainder (the gate
      // prices them from the same-day buy legs, never from canonical cost).
      for (const txId of seenInLegs) {
        if (!normalQtyByTx.has(txId)) normalQtyByTx.set(txId, '0');
        if (!dayTradeQtyByTx.has(txId)) dayTradeQtyByTx.set(txId, '0');
      }
    } catch {
      // Matcher failure: every sale is treated as fully NORMAL (fail-closed).
    }

    const verifiedRows = toTaxResolutionEvidenceRows(
      rows.filter((row) => row.status === 'VERIFIED'),
    );

    const out: CostDisposalAssessment[] = [];
    for (const sell of sells) {
      const txId = String(sell['id']);
      const tradeDate = String(
        (sell['tradeDate'] as { toString?: () => string })?.toString?.() ?? '',
      );
      const soldQty = String(
        (sell['quantity'] as { value?: unknown })?.value ?? sell['quantity'] ?? '0',
      );
      const currency = String(sell['currency'] ?? 'BRL');
      // Pre-sale position: replay strictly before the sale date (gate semantics).
      let positionQty = '0';
      try {
        const replayed = replayPortfolio({
          portfolioId,
          transactions,
          asOfDate: previousCivilDate(tradeDate),
        });
        const pos = replayed.state.accounts.get(accountId)?.assets.get(assetId as never);
        if (pos) positionQty = pos.quantity.value;
      } catch {
        positionQty = '0';
      }
      const resolution = resolveTaxCost({
        portfolioId,
        accountId,
        assetId,
        positionQuantity: positionQty,
        positionCurrency: currency,
        ledgerLots: toTaxResolutionLedgerLots(transactions, { accountId, assetId }),
        evidenceRows: verifiedRows,
        asOfDate: tradeDate,
      });
      const uncovered = resolution.uncoveredQuantity;
      let missing = '0';
      try {
        missing = Quantity.from(uncovered).isPositive() ? uncovered : '0';
      } catch {
        missing = '0';
      }
      out.push({
        transactionId: txId,
        tradeDate,
        soldQuantity: soldQty,
        normalQuantity: normalQtyByTx.get(txId) ?? soldQty,
        dayTradeQuantity: dayTradeQtyByTx.get(txId) ?? '0',
        requiredQuantity: positionQty,
        coveredQuantity: resolution.coveredQuantity,
        missingQuantity: missing,
        status: resolution.status,
        evidenceIds: resolution.lots
          .filter((lot) => lot.sourceKind === 'VERIFIED_EVIDENCE' && lot.evidenceId)
          .map((lot) => lot.evidenceId as string),
      });
    }
    out.sort(
      (a, b) =>
        b.tradeDate.localeCompare(a.tradeDate) || b.transactionId.localeCompare(a.transactionId),
    );
    return Object.freeze(out) as unknown as CostDisposalAssessment[];
  }

  /**
   * Pure read-side tax-cost projection for one scope. Runs regardless of the
   * gate (cheap, same loaded inputs); the UI renders it only when the server
   * declares enrichment on. Never feeds the tax engine.
   */
  private resolveTaxCostView(
    portfolioId: string,
    accountId: string,
    assetId: string,
    position: { quantity: { value: string }; currency?: string },
    transactions: Parameters<typeof summarizeLedgerKnownLots>[0],
    rows: CostBasisEvidenceRow[],
    disposals: CostDisposalAssessment[],
  ): CostTaxResolutionView {
    const enrichmentEnabled = isTaxCostEvidenceEnrichmentEnabled();
    const blank: CostTaxResolutionView = {
      enrichmentEnabled,
      status: null,
      resolvedCost: null,
      ledgerKnownQuantity: '0',
      evidenceKnownQuantity: '0',
    };
    const candidateCurrency = position.currency ?? rows.find((row) => row.currency)?.currency;
    if (!candidateCurrency) return blank;
    try {
      const runResolution = (evidenceRows: CostBasisEvidenceRow[]) =>
        resolveTaxCost({
          portfolioId,
          accountId,
          assetId,
          positionQuantity: position.quantity.value,
          positionCurrency: candidateCurrency,
          ledgerLots: toTaxResolutionLedgerLots(transactions, { accountId, assetId }),
          evidenceRows: toTaxResolutionEvidenceRows(evidenceRows),
        });
      let resolution = runResolution(rows);
      // APP-22F-R1: same custody/disposal split as the cost view. When the
      // full VERIFIED pool over-covers the live position only because
      // disposal-scoped lots are included, and real disposal demand exists,
      // resolve the current-position view over the custody-attributed lots.
      if (
        resolution.status === 'BLOCKED' &&
        resolution.issues.some((issue) => issue.code === 'EVIDENCE_OVER_COVERAGE') &&
        disposals.length > 0
      ) {
        const verified = rows
          .filter((row) => row.status === 'VERIFIED')
          .map(toVerifiedEvidenceLot);
        const ledgerTotal = toTaxResolutionLedgerLots(transactions, { accountId, assetId }).reduce(
          (acc, lot) => acc.add(Quantity.from(lot.quantity)),
          Quantity.zero(),
        );
        const capped = selectCustodyCoveredLots(
          verified,
          Quantity.from(position.quantity.value),
          ledgerTotal,
        );
        const ledgerCoversPosition =
          ledgerTotal.compare(Quantity.from(position.quantity.value)) >= 0;
        if (capped.length > 0 || ledgerCoversPosition) {
          const cappedIds = new Set(capped.map((lot) => lot.evidenceId));
          const retry = runResolution(rows.filter((row) => cappedIds.has(row.id)));
          if (retry.status !== 'BLOCKED') {
            resolution = retry;
          }
        }
      }
      return {
        enrichmentEnabled,
        status: resolution.status,
        resolvedCost: resolution.resolvedCost
          ? { amount: resolution.resolvedCost, currency: candidateCurrency }
          : null,
        ledgerKnownQuantity: resolution.ledgerKnownQuantity,
        evidenceKnownQuantity: resolution.evidenceKnownQuantity,
      };
    } catch {
      return blank;
    }
  }

  /**
   * Ephemeral projection of a hypothetical draft as if VERIFIED, layered
   * over already-verified evidence. Nothing is persisted.
   */
  async preview(
    portfolioId: string,
    userId: string,
    input: CostAssessmentPreviewInput,
  ): Promise<CostAssessmentPreview & { hypotheticalCoveredQuantity: string }> {
    const { transactions, position } = await this.loadScope(
      portfolioId,
      userId,
      input.accountId,
      input.assetId,
    );
    if (!position || position.quantity.isZero()) {
      throw new EntityNotFoundError('Position', `${input.accountId}/${input.assetId}`);
    }
    const validated = validateCostEvidenceInput({
      portfolioId,
      accountId: input.accountId,
      assetId: input.assetId,
      evidenceType: input.evidenceType,
      sourceType: 'MANUAL_CONFIRMED',
      quantityCovered: input.quantityCovered,
      unitCost: input.unitCost,
      totalCost: input.totalCost,
      currency: input.currency,
      acquisitionDate: input.acquisitionDate,
      evidenceDate: input.evidenceDate,
      sourceReference: input.sourceReference,
      notes: input.notes,
    });
    const rows = await this.evidenceRepository.listCurrentByScope({
      portfolioId,
      accountId: input.accountId,
      assetId: input.assetId,
    });
    const hypothetical: VerifiedEvidenceLot = {
      evidenceId: 'preview-hypothetical',
      assetId: validated.assetId,
      accountId: validated.accountId,
      acquisitionDate: validated.acquisitionDate.toString(),
      quantityCovered: validated.quantityCovered,
      unitCost: validated.unitCost,
      totalCost: validated.totalCost,
      currency: validated.currency,
      evidenceType: validated.evidenceType,
      sourceReference: validated.sourceReference,
      createdAt: new Date(8640000000000000),
    };
    const assessment = buildCostBasisAssessment({
      positionQuantity: position.quantity,
      ledgerLots: summarizeLedgerKnownLots(transactions, {
        assetId: input.assetId,
        accountId: input.accountId,
      }),
      evidence: [
        ...rows.filter((row) => row.status === 'VERIFIED').map(toVerifiedEvidenceLot),
        hypothetical,
      ],
    });
    return {
      ...assessment,
      hypotheticalCoveredQuantity: validated.quantityCovered.value,
      alreadyCoveredWarning:
        assessment.redundantEvidenceIds.includes('preview-hypothetical') ||
        assessment.duplicateEvidenceIds.includes('preview-hypothetical')
          ? 'This evidence restates already-covered cost and would not add coverage.'
          : null,
    };
  }
}
