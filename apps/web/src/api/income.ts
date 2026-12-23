/**
 * APP-26C — Strictly Read-Only Canonical Income API Layer (Web).
 *
 * Consumes the frozen APP-26B / APP-26B-R2 endpoints:
 * - GET /api/v1/portfolios/:portfolioId/income/summary
 * - GET /api/v1/portfolios/:portfolioId/income/monthly
 * - GET /api/v1/portfolios/:portfolioId/income/upcoming
 * - GET /api/v1/portfolios/:portfolioId/income/history
 *
 * ZERO financial math is performed here: all totals, averages, comparatives,
 * and dataQuality classifications are rendered verbatim from `@atlas/income-engine`.
 */
import { apiClient } from './client';

export type IncomeDataQualityStatus = 'COMPLETE' | 'PARTIAL' | 'INSUFFICIENT_DATA';
export type IncomeEventType = 'DIVIDEND' | 'JCP' | 'FII_INCOME' | 'OTHER';
export type IncomeEventStatus = 'ANNOUNCED' | 'ENTITLED' | 'PAYABLE' | 'PAID' | 'CANCELLED';
export type ProductIncomeStatus = 'PROVISIONED' | 'RECEIVED';
export type IncomeComparativeReason =
  | 'MISSING_CURRENT_PERIOD_COVERAGE'
  | 'MISSING_PRIOR_PERIOD_COVERAGE'
  | 'PARTIAL_BASE'
  | 'NON_EQUIVALENT_PERIODS'
  | 'ZERO_DENOMINATOR';

export interface IncomeBreakdownBucketDto {
  readonly dividendsGross: string;
  readonly jcpGross: string;
  readonly jcpTax: string;
  readonly jcpNet: string;
  readonly fiiIncome: string;
  readonly otherIncome: string;
  readonly grossTotal: string;
  readonly taxTotal: string;
  readonly netTotal: string;
  readonly eventCount: number;
}

export interface ReceivableBalanceDto {
  readonly currency: string;
  readonly grossTotal: string;
  readonly taxTotal: string;
  readonly netTotal: string;
  readonly datedCount: number;
  readonly unknownPaymentDateCount: number;
  readonly unknownPaymentDateNet: string;
}

export interface IncomeComparativeMetricDto {
  readonly currentPeriod: string;
  readonly priorPeriod: string;
  readonly currentNet: string;
  readonly priorNet: string;
  readonly deltaNet: string;
  readonly deltaPercent: string | null;
  readonly comparable: boolean;
  readonly dataQuality: IncomeDataQualityStatus;
  readonly reason: IncomeComparativeReason | null;
  readonly note: string | null;
}

export interface AssetIncomeContributorDto {
  readonly assetId: string;
  readonly ticker: string;
  readonly receivedGross: string;
  readonly receivedTax: string;
  readonly receivedNet: string;
  readonly sharePercent: string;
  readonly eventCount: number;
}

export interface TtmIncomeSummaryDto {
  readonly windowStart: string;
  readonly windowEnd: string;
  readonly grossIncome: string;
  readonly taxTotal: string;
  readonly netIncome: string;
  readonly monthlyAverageNet: string | null;
  readonly payingAssetsCount: number;
  readonly contributionByAsset: readonly AssetIncomeContributorDto[];
  readonly dataQuality: IncomeDataQualityStatus;
}

export interface AnnualIncomeSummaryDto {
  readonly year: number;
  readonly priorYear: number;
  readonly receivedYtdGross: string;
  readonly receivedYtdTax: string;
  readonly receivedYtdNet: string;
  readonly provisionedCurrentYearGross: string;
  readonly provisionedCurrentYearNet: string;
  readonly priorYearSamePeriodNet: string;
  readonly monthlyAverageNet: string | null;
  readonly highestMonth: { readonly competence: string; readonly netTotal: string } | null;
  readonly lowestMonth: { readonly competence: string; readonly netTotal: string } | null;
  readonly yoy: IncomeComparativeMetricDto;
  readonly dataQuality: IncomeDataQualityStatus;
}

export interface IncomeSummaryResponseDto {
  readonly engineVersion: string;
  readonly referenceDate: string;
  readonly scopeCurrency: string;
  readonly excludedForeignEventsCount: number;
  readonly excludedCurrencies: readonly string[];
  readonly receivableBalance: ReceivableBalanceDto;
  readonly currentMonth: string;
  readonly monthReceived: IncomeBreakdownBucketDto;
  readonly monthProvisioned: IncomeBreakdownBucketDto;
  readonly monthConfirmedTotalNet: string;
  readonly ytdReceived: IncomeBreakdownBucketDto;
  readonly provisionedCurrentYear: IncomeBreakdownBucketDto;
  readonly trailing12Months: TtmIncomeSummaryDto;
  readonly monthlyAverage12m: string | null;
  readonly dataQuality: IncomeDataQualityStatus;
  readonly annualSummary: AnnualIncomeSummaryDto;
  readonly comparatives: {
    readonly monthOverMonth: IncomeComparativeMetricDto;
    readonly sameMonthYoY: IncomeComparativeMetricDto;
    readonly ytdYoY: IncomeComparativeMetricDto;
  };
  readonly topContributors: readonly AssetIncomeContributorDto[];
  readonly byIncomeType: IncomeBreakdownBucketDto;
}

export interface MonthlyIncomeBucketDto {
  readonly year: number;
  readonly month: number;
  readonly competence: string;
  readonly receivedGross: string;
  readonly receivedTax: string;
  readonly receivedNet: string;
  readonly provisionedGross: string;
  readonly provisionedTax: string;
  readonly provisionedNet: string;
  readonly confirmedTotalNet: string;
  readonly received: IncomeBreakdownBucketDto;
  readonly provisioned: IncomeBreakdownBucketDto;
  readonly dataQuality: IncomeDataQualityStatus;
}

export interface IncomeMonthlyResponseDto {
  readonly engineVersion: string;
  readonly referenceDate: string;
  readonly scopeCurrency: string;
  readonly year: number;
  readonly months: readonly MonthlyIncomeBucketDto[];
  readonly comparatives: {
    readonly monthOverMonth: IncomeComparativeMetricDto;
    readonly sameMonthYoY: IncomeComparativeMetricDto;
    readonly ytdYoY: IncomeComparativeMetricDto;
  };
  readonly dataQuality: IncomeDataQualityStatus;
}

export interface IncomeEventProvenanceDto {
  readonly sourceType: string;
  readonly sourceName: string;
  readonly sourceReference?: string | null;
  readonly externalId?: string | null;
  readonly observedAt: string;
  readonly metadata?: Readonly<Record<string, unknown>> | null;
}

export interface CanonicalIncomeEventDto {
  readonly identityKey: string;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly assetId: string;
  readonly ticker: string;
  readonly incomeType: IncomeEventType;
  readonly status: IncomeEventStatus;
  readonly productStatus: ProductIncomeStatus | null;
  readonly paymentDateClassification: 'KNOWN_DATE' | 'CONFIRMED_PAYMENT_DATE_UNKNOWN';
  readonly currency: string;
  readonly declaredDate: string | null;
  readonly recordDate: string | null;
  readonly exDate: string | null;
  readonly paymentDate: string | null;
  readonly eligibleQuantity: string | null;
  readonly amountPerUnit: string | null;
  readonly grossAmount: string;
  readonly withholdingTax: string | null;
  readonly netAmount: string;
  readonly paidTransactionId: string | null;
  readonly latestRevisionNumber: number;
  readonly provenance: IncomeEventProvenanceDto;
}

export interface IncomeUpcomingResponseDto {
  readonly engineVersion: string;
  readonly referenceDate: string;
  readonly currency: string;
  readonly receivableBalance: ReceivableBalanceDto;
  readonly dated: readonly CanonicalIncomeEventDto[];
  readonly paymentDateUnknown: readonly CanonicalIncomeEventDto[];
}

export interface IncomeHistoryResponseDto {
  readonly data: readonly CanonicalIncomeEventDto[];
  readonly meta: {
    readonly limit: number;
    readonly cursor: string | null;
    readonly nextCursor: string | null;
    readonly hasMore: boolean;
    readonly totalCount: number;
  };
}

export interface IncomeHistoryQueryParams {
  readonly year?: number;
  readonly month?: number;
  readonly assetId?: string;
  readonly type?: IncomeEventType;
  readonly status?: ProductIncomeStatus | 'ALL';
  readonly accountId?: string;
  readonly currency?: string;
  readonly cursor?: string;
  readonly limit?: number;
}

export const incomeQueryKeys = {
  all: ['portfolio-income'] as const,
  summary: (portfolioId: string, currency = 'BRL', referenceDate?: string) =>
    ['portfolio-income', 'summary', portfolioId, currency, referenceDate ?? 'live'] as const,
  monthly: (portfolioId: string, year: number, currency = 'BRL', referenceDate?: string) =>
    ['portfolio-income', 'monthly', portfolioId, year, currency, referenceDate ?? 'live'] as const,
  upcoming: (portfolioId: string, currency = 'BRL', referenceDate?: string) =>
    ['portfolio-income', 'upcoming', portfolioId, currency, referenceDate ?? 'live'] as const,
  history: (portfolioId: string, params: IncomeHistoryQueryParams) =>
    ['portfolio-income', 'history', portfolioId, params] as const,
};

export async function fetchIncomeSummary(
  portfolioId: string,
  options: { currency?: string; referenceDate?: string } = {},
): Promise<IncomeSummaryResponseDto> {
  const qs = new URLSearchParams();
  qs.set('currency', options.currency ?? 'BRL');
  if (options.referenceDate) qs.set('referenceDate', options.referenceDate);
  const res = await apiClient.get<{ data: IncomeSummaryResponseDto }>(
    `/api/v1/portfolios/${portfolioId}/income/summary?${qs.toString()}`,
  );
  return res.data;
}

export async function fetchIncomeMonthly(
  portfolioId: string,
  year: number,
  options: { currency?: string; referenceDate?: string } = {},
): Promise<IncomeMonthlyResponseDto> {
  const qs = new URLSearchParams();
  qs.set('year', String(year));
  qs.set('currency', options.currency ?? 'BRL');
  if (options.referenceDate) qs.set('referenceDate', options.referenceDate);
  const res = await apiClient.get<{ data: IncomeMonthlyResponseDto }>(
    `/api/v1/portfolios/${portfolioId}/income/monthly?${qs.toString()}`,
  );
  return res.data;
}

export async function fetchIncomeUpcoming(
  portfolioId: string,
  options: { currency?: string; referenceDate?: string } = {},
): Promise<IncomeUpcomingResponseDto> {
  const qs = new URLSearchParams();
  qs.set('currency', options.currency ?? 'BRL');
  if (options.referenceDate) qs.set('referenceDate', options.referenceDate);
  const res = await apiClient.get<{ data: IncomeUpcomingResponseDto }>(
    `/api/v1/portfolios/${portfolioId}/income/upcoming?${qs.toString()}`,
  );
  return res.data;
}

export async function fetchIncomeHistory(
  portfolioId: string,
  params: IncomeHistoryQueryParams = {},
): Promise<IncomeHistoryResponseDto> {
  const qs = new URLSearchParams();
  qs.set('currency', params.currency ?? 'BRL');
  if (params.year) qs.set('year', String(params.year));
  if (params.month) qs.set('month', String(params.month));
  if (params.assetId) qs.set('assetId', params.assetId);
  if (params.type) qs.set('type', params.type);
  if (params.status) qs.set('status', params.status);
  if (params.accountId) qs.set('accountId', params.accountId);
  if (params.cursor) qs.set('cursor', params.cursor);
  if (params.limit) qs.set('limit', String(params.limit));
  return apiClient.get<IncomeHistoryResponseDto>(
    `/api/v1/portfolios/${portfolioId}/income/history?${qs.toString()}`,
  );
}

// ---------------------------------------------------------------------------
// Pure Presentation Helpers (Label translation & civil date display ONLY)
// ---------------------------------------------------------------------------

export const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

export function formatIncomeTypeLabel(type: IncomeEventType): string {
  switch (type) {
    case 'DIVIDEND':
      return 'Dividendos';
    case 'JCP':
      return 'JCP';
    case 'FII_INCOME':
      return 'Rendimentos de FII';
    case 'OTHER':
    default:
      return 'Outros';
  }
}

export function formatIncomeStatusLabel(status: IncomeEventStatus): string {
  switch (status) {
    case 'PAID':
      return 'Recebido';
    case 'PAYABLE':
      return 'Provisionado';
    case 'ENTITLED':
      return 'Confirmado';
    case 'ANNOUNCED':
      return 'Anunciado';
    case 'CANCELLED':
      return 'Cancelado';
    default:
      return status;
  }
}

export function formatDataQualityLabel(quality: IncomeDataQualityStatus): string {
  switch (quality) {
    case 'COMPLETE':
      return 'Completo';
    case 'PARTIAL':
      return 'Parcial';
    case 'INSUFFICIENT_DATA':
    default:
      return 'Dados insuficientes';
  }
}

export function formatDataQualityTooltip(quality: IncomeDataQualityStatus): string {
  switch (quality) {
    case 'COMPLETE':
      return 'Completo: o Atlas possui cobertura integral das fontes para este período.';
    case 'PARTIAL':
      return 'Parcial: o Atlas possui apenas parte dos dados necessários para este período.';
    case 'INSUFFICIENT_DATA':
    default:
      return 'Dados insuficientes: ainda não há cobertura de fontes suficiente para este período.';
  }
}

export function formatComparativeReasonCopy(
  reason: IncomeComparativeReason | null,
  fallbackNote?: string | null,
): string {
  switch (reason) {
    case 'PARTIAL_BASE':
      return 'O período anterior não possui cobertura suficiente para uma comparação confiável.';
    case 'MISSING_CURRENT_PERIOD_COVERAGE':
      return 'O período atual ainda não possui cobertura completa para comparação.';
    case 'MISSING_PRIOR_PERIOD_COVERAGE':
      return 'O período anterior não possui dados suficientes para comparação.';
    case 'NON_EQUIVALENT_PERIODS':
      return 'Os períodos analisados não possuem cobertura equivalente para comparação.';
    case 'ZERO_DENOMINATOR':
      return 'Período anterior sem proventos recebidos; variação percentual indisponível.';
    default:
      return fallbackNote || 'Comparação indisponível por cobertura incompleta dos dados.';
  }
}

export function formatSourceLabel(sourceType: string): string {
  switch (sourceType) {
    case 'B3_FILE':
      return 'Fonte: B3';
    case 'XP_FILE':
      return 'Fonte: XP';
    case 'AVENUE':
      return 'Fonte: Avenue';
    case 'MANUAL':
      return 'Fonte: Manual';
    default:
      return `Fonte: ${sourceType}`;
  }
}

export function formatCivilDateBr(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Data de pagamento ainda não informada';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}
