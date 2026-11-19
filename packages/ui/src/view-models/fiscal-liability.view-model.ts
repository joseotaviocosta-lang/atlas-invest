import { formatCurrency } from '../formatters';
import { colors } from '../tokens/colors';
import {
  fiscalCategoryLabel,
  fiscalQualityIssueLabel,
  type FiscalMoney,
} from './fiscal-monthly.view-model';
import type { RawEquityMonthlyFiscal } from './equity-fiscal.view-model';

/**
 * Monthly tax liability view-model (Phase 4B, ADR-240).
 *
 * Presentation only: formats server-computed liability. NEVER computes tax,
 * bases, losses, withholding or rates. A blocked/partial liability never shows
 * a fabricated zero tax due.
 */

export interface RawLiabilityCategory {
  category: string;
  currency: string;
  status: string;
  /** APP-22H: false when the row exists only to carry an opening-loss balance. */
  hasActivity?: boolean;
  ruleVersion: string | null;
  ruleSetStatus: string | null;
  grossSales: FiscalMoney;
  realizedResult: FiscalMoney;
  taxableBaseBeforeLosses: FiscalMoney;
  openingLossBalance: FiscalMoney;
  lossApplied: FiscalMoney;
  lossGenerated: FiscalMoney;
  closingLossBalance: FiscalMoney;
  taxableBaseAfterLosses: FiscalMoney;
  ratePercentage: string | null;
  taxBeforeWithholding: FiscalMoney;
  withholdingApplied: FiscalMoney;
  taxDue: FiscalMoney | null;
  qualityIssues: string[];
  /** APP-22G-R2: equity regime selector (absent for non-equity categories). */
  regime?: 'COMMON' | 'DAY_TRADE';
  /** APP-22G-R3: canonical rule identity (e.g. BR-EQUITY-NORMAL). */
  ruleId?: string | null;
  /** APP-22G-R3: monthly exemption applied by the engine (common equity). */
  exemptionApplied?: boolean;
  trace: Array<{
    stage: string;
    operation: string;
    status: string;
    category?: string;
    ruleVersion?: string;
    exactInputs?: Record<string, string>;
    exactOutput?: string;
  }>;
}

export interface RawMonthlyTaxLiability {
  competence: string;
  status: string;
  ruleVersions: string[];
  categories: RawLiabilityCategory[];
  totalTaxBeforeCredits: FiscalMoney | null;
  creditsApplied: FiscalMoney | null;
  taxDue: FiscalMoney | null;
  openingLossBalances: Array<{
    category: string;
    currency: string;
    amount: FiscalMoney;
    provenance: string;
  }>;
  closingLossBalances: Array<{
    category: string;
    currency: string;
    amount: FiscalMoney;
    provenance: string;
  }>;
  dataQuality: { status: string; issues: string[]; issueCount: number };
  capabilities: {
    foundationOnly: boolean;
    productionRuleVerified: boolean;
    withholdingSupported: boolean;
    taxLiabilitySupported: boolean;
  };
  calculationVersion: string;
  engineVersion: string;
  limitations: string[];
  /** Additive equity monthly fiscal read (Phase 4G.2A.1b.1). */
  equity?: RawEquityMonthlyFiscal | null;
  traceSummary: Array<{
    stage: string;
    operation: string;
    status: string;
    category?: string;
    ruleVersion?: string;
    exactInputs?: Record<string, string>;
    exactOutput?: string;
  }>;
  /** Additive cost-basis blockers for the requested competence (APP-22F, optional for backward compatibility). */
  costBasisBlockers?: Array<{
    assetId: string;
    tradeDate: string;
    competence: string;
    resolutionStatus: string;
    transactionId?: string | null;
    requiredQuantity?: string | null;
    missingQuantity?: string | null;
  }>;
  /** Whether VERIFIED cost evidence was evaluated in this computation. */
  costEvidenceEnrichment?: { enabled: boolean };
}

export interface LiabilityCategoryVM {
  categoryLabel: string;
  currency: string;
  status: string;
  statusLabel: string;
  /** APP-22G-R2: equity regime (COMMON/DAY_TRADE) when applicable. */
  regime?: 'COMMON' | 'DAY_TRADE';
  /** APP-22G-R3: monthly exemption applied to this category (common equity). */
  exemptionApplied?: boolean;
  /** APP-22H: false when the row exists only to carry an opening-loss balance. */
  hasActivity: boolean;
  statusColor: string;
  ruleVersion: string | null;
  /** APP-22G-R3: canonical rule identity for diagnostics (never the primary UI text). */
  ruleId: string | null;
  grossSalesFormatted: string;
  realizedResultFormatted: string;
  taxableBaseBeforeLossesFormatted: string;
  openingLossFormatted: string;
  lossAppliedFormatted: string;
  lossGeneratedFormatted: string;
  closingLossFormatted: string;
  taxableBaseAfterLossesFormatted: string;
  rateFormatted: string;
  taxBeforeWithholdingFormatted: string;
  withholdingAppliedFormatted: string;
  taxDueFormatted: string;
  qualityLabels: string[];
  trace: Array<{
    stage: string;
    operation: string;
    status: string;
    category?: string;
    ruleVersion?: string;
    output: string;
  }>;
}

export interface TaxLossBalanceVM {
  categoryLabel: string;
  currency: string;
  amount?: string;
  amountFormatted: string;
  provenance: string;
}

export interface CostBasisBlockerVM {
  assetId: string;
  tradeDate: string;
  competence: string;
  resolutionStatus: string;
  transactionId?: string | null;
  requiredQuantity?: string | null;
  missingQuantity?: string | null;
}

export interface MonthlyTaxLiabilityViewModel {
  competence: string;
  competenceLabel: string;
  status: string;
  statusLabel: string;
  statusColor: string;
  isComplete: boolean;
  isPartial: boolean;
  isBlocked: boolean;
  isNoActivity: boolean;
  hasTaxDue: boolean;
  taxDueFormatted: string;
  productionRuleVerified: boolean;
  categories: LiabilityCategoryVM[];
  openingLosses: TaxLossBalanceVM[];
  closingLosses: TaxLossBalanceVM[];
  totalOpeningLossFormatted: string;
  totalClosingLossFormatted: string;
  qualityLabels: string[];
  limitations: string[];
  /** Unresolved cost-basis disposals for the competence (may be empty). Optional for backward compatibility. */
  costBasisBlockers?: CostBasisBlockerVM[];
  /** Whether VERIFIED cost evidence was evaluated in this computation. */
  costEvidenceEnrichmentEnabled?: boolean;
  trace: Array<{
    stage: string;
    operation: string;
    status: string;
    category?: string;
    ruleVersion?: string;
    output: string;
  }>;
  disclaimer: string;
  accessibilitySummary: string;
}

const STATUS: Record<string, { label: string; color: string }> = {
  COMPLETE: { label: 'Apuração concluída', color: colors.positive },
  PARTIAL: { label: 'Apuração parcial', color: colors.warning },
  BLOCKED: { label: 'Apuração bloqueada', color: colors.negative },
  NO_ACTIVITY: { label: 'Sem atividade tributável', color: colors.textMuted },
};

function money(value: FiscalMoney | null): string {
  return value ? formatCurrency(value.amount, value.currency) : '—';
}

function sumFiscalMoneyAmounts(items: Array<{ amount: FiscalMoney }>): string {
  let totalCents = 0n;
  let currency = 'BRL';
  for (const item of items) {
    if (item.amount) {
      currency = item.amount.currency || currency;
      const raw = item.amount.amount || '0';
      const isNeg = raw.startsWith('-');
      const absRaw = isNeg ? raw.slice(1) : raw;
      const [intPart = '0', fracPart = ''] = absRaw.split('.');
      const paddedFrac = (fracPart + '00').slice(0, 2);
      const cents = BigInt(intPart) * 100n + BigInt(paddedFrac);
      totalCents += isNeg ? -cents : cents;
    }
  }
  const isNeg = totalCents < 0n;
  const abs = isNeg ? -totalCents : totalCents;
  const intStr = (abs / 100n).toString();
  const fracStr = (abs % 100n).toString().padStart(2, '0');
  const sumStr = `${isNeg ? '-' : ''}${intStr}.${fracStr}`;
  return formatCurrency(sumStr, currency);
}

/** Exact decimal zero test (no float) used to separate "0,00" from "not determined". */
function isZeroAmount(amount: string): boolean {
  return /^-?0(?:\.0+)?$/.test(amount.trim());
}
export function mapToMonthlyTaxLiabilityViewModel(
  data: RawMonthlyTaxLiability | null,
): MonthlyTaxLiabilityViewModel | null {
  if (!data) return null;

  const status = STATUS[data.status] ?? { label: data.status, color: colors.textMuted };
  const [year, month] = data.competence.split('-');

  const categories: LiabilityCategoryVM[] = data.categories.map((c) => ({
    categoryLabel:
      c.regime === 'COMMON'
        ? 'Ações brasileiras — Operações comuns'
        : c.regime === 'DAY_TRADE'
          ? 'Ações brasileiras — Day trade'
          : fiscalCategoryLabel(c.category),
    currency: c.currency,
    ...(c.regime ? { regime: c.regime } : {}),
    ...(typeof c.exemptionApplied === 'boolean' ? { exemptionApplied: c.exemptionApplied } : {}),
    // Legacy payloads without the explicit signal are treated as active.
    hasActivity: c.hasActivity !== false,
    ruleId: c.ruleId ?? null,
    realizedResultFormatted: money(c.realizedResult),
    status: c.status,
    statusLabel: STATUS[c.status]?.label ?? c.status,
    statusColor: STATUS[c.status]?.color ?? colors.textMuted,
    ruleVersion: c.ruleVersion,
    grossSalesFormatted: money(c.grossSales),
    taxableBaseBeforeLossesFormatted: money(c.taxableBaseBeforeLosses),
    openingLossFormatted: money(c.openingLossBalance),
    lossAppliedFormatted: money(c.lossApplied),
    lossGeneratedFormatted: money(c.lossGenerated),
    closingLossFormatted: money(c.closingLossBalance),
    taxableBaseAfterLossesFormatted: money(c.taxableBaseAfterLosses),
    rateFormatted: c.ratePercentage === null ? '—' : `${c.ratePercentage}%`,
    taxBeforeWithholdingFormatted: money(c.taxBeforeWithholding),
    withholdingAppliedFormatted: money(c.withholdingApplied),
    taxDueFormatted: c.taxDue ? money(c.taxDue) : '—',
    qualityLabels: (c.qualityIssues ?? []).map(fiscalQualityIssueLabel),
    trace: (c.trace ?? []).map((t) => ({
      stage: t.stage,
      operation: t.operation,
      status: t.status,
      ...(t.category ? { category: fiscalCategoryLabel(t.category) } : {}),
      ...(t.ruleVersion ? { ruleVersion: t.ruleVersion } : {}),
      output: t.exactOutput ?? '',
    })),
  }));

  const lossVm = (b: RawMonthlyTaxLiability['openingLossBalances']): TaxLossBalanceVM[] =>
    b.map((x) => ({
      categoryLabel: fiscalCategoryLabel(x.category),
      currency: x.currency,
      amount: x.amount?.amount,
      amountFormatted: money(x.amount),
      provenance: x.provenance,
    }));

  const qualityLabels = (data.dataQuality.issues ?? []).map(fiscalQualityIssueLabel);

  const disclaimer =
    'Apuração fiscal (Fase 4B). Valores calculados exclusivamente pelo Tax Engine a partir do ' +
    'livro-razão canÃ´nico e de regras vigentes verificadas. Não gera DARF, pagamento ou declaração.';

  const trace = (data.traceSummary ?? []).map((t) => ({
    stage: t.stage,
    operation: t.operation,
    status: t.status,
    ...(t.category ? { category: fiscalCategoryLabel(t.category) } : {}),
    ...(t.ruleVersion ? { ruleVersion: t.ruleVersion } : {}),
    output: t.exactOutput ?? '',
  }));

  const accessibilitySummary =
    `Competência ${month}/${year}: ${status.label}. ` +
    (data.taxDue
      ? `Imposto calculado ${money(data.taxDue)}. `
      : 'Imposto calculado indisponível. ') +
    (qualityLabels.length > 0 ? `Pendências: ${qualityLabels.join('; ')}.` : '');

  return {
    competence: data.competence,
    competenceLabel: `${month}/${year}`,
    status: data.status,
    statusLabel: status.label,
    statusColor: status.color,
    isComplete: data.status === 'COMPLETE',
    isPartial: data.status === 'PARTIAL',
    isBlocked: data.status === 'BLOCKED',
    isNoActivity: data.status === 'NO_ACTIVITY',
    // APP-22G-R3: a zero amount is NOT a payable DARF. Distinguish 0 from null.
    hasTaxDue:
      data.taxDue !== null && data.taxDue !== undefined && !isZeroAmount(data.taxDue.amount),
    taxDueFormatted: data.taxDue ? money(data.taxDue) : '—',
    productionRuleVerified: data.capabilities.productionRuleVerified,
    categories,
    openingLosses: lossVm(data.openingLossBalances ?? []),
    closingLosses: lossVm(data.closingLossBalances ?? []),
    totalOpeningLossFormatted: sumFiscalMoneyAmounts(data.openingLossBalances ?? []),
    totalClosingLossFormatted: sumFiscalMoneyAmounts(data.closingLossBalances ?? []),
    qualityLabels,
    limitations: data.limitations ?? [],
    costBasisBlockers: (data.costBasisBlockers ?? []).map((b) => ({
      assetId: b.assetId,
      tradeDate: b.tradeDate,
      competence: b.competence,
      resolutionStatus: b.resolutionStatus,
      transactionId: b.transactionId ?? null,
      requiredQuantity: b.requiredQuantity ?? null,
      missingQuantity: b.missingQuantity ?? null,
    })),
    costEvidenceEnrichmentEnabled: data.costEvidenceEnrichment?.enabled ?? false,
    trace,
    disclaimer,
    accessibilitySummary,
  };
}

export function taxLiabilityQueryKey(competence: string): readonly string[] {
  return ['fiscal-liability', competence] as const;
}
