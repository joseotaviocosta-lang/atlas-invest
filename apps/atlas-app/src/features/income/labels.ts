/**
 * APP-26E-HV01-R1 — Desktop pt-BR presentation labels.
 * Mirrors the validated APP-26C web presentation contract
 * (`apps/web/src/api/income.ts`): internal enum names are NEVER changed,
 * only rendered. Pure string mapping — zero financial computation.
 */

export type IncomeDataQuality = 'COMPLETE' | 'PARTIAL' | 'INSUFFICIENT_DATA';

export const MONTH_SHORT_PT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago',
  'Set', 'Out', 'Nov', 'Dez',
] as const;

export const MONTH_LONG_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
] as const;

export function formatDataQualityLabel(quality: string): string {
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

export function formatIncomeTypeLabel(type: string): string {
  switch (type) {
    case 'DIVIDEND':
      return 'Dividendos';
    case 'JCP':
      return 'Juros sobre capital próprio';
    case 'FII_INCOME':
      return 'Rendimentos de FII';
    case 'OTHER':
    default:
      return 'Outros';
  }
}

export function formatIncomeStatusLabel(status: string): string {
  switch (status) {
    case 'PAID':
      return 'Recebido';
    case 'PAYABLE':
      return 'A receber';
    case 'ENTITLED':
      return 'Direito adquirido';
    case 'ANNOUNCED':
      return 'Anunciado';
    case 'CANCELLED':
      return 'Cancelado';
    default:
      return status;
  }
}

/** Decimal string -> pt-BR display with thousand grouping (string-only, no float). */
export function formatDecimalBr(value: string | null | undefined): string {
  if (value === null || value === undefined) return '—';
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!m) return value;
  const intPart = m[2]!.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${m[1] ?? ''}${intPart}${m[3] ? `,${m[3]}` : ''}`;
}

/** Civil-date display: YYYY-MM-DD -> DD/MM/YYYY (string-only, no Date/timezone). */
export function formatCivilDateBr(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!m) return isoDate;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Competência YYYY-MM -> "Dez/2026" (string-only). */
export function formatCompetencePt(competence: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(competence);
  if (!m) return competence;
  const month = MONTH_SHORT_PT[Number(m[2]) - 1] ?? m[2];
  return `${month}/${m[1]}`;
}

export type ComparativeReason =
  | 'MISSING_CURRENT_PERIOD_COVERAGE'
  | 'MISSING_PRIOR_PERIOD_COVERAGE'
  | 'PARTIAL_BASE'
  | 'NON_EQUIVALENT_PERIODS'
  | 'ZERO_DENOMINATOR';

export function formatComparativeReasonCopy(
  reason: string | null,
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

/**
 * Presentation-only translation of known server blocking-reason tokens.
 * APP-26E-HV01-R2: full-sentence pt-BR for the validated vocabulary; unknown
 * tokens fall back to a generic sentence and the raw code stays available in
 * the technical-details section (never promoted, never hidden).
 */
export function formatBlockingReason(reason: string): string {
  if (reason.startsWith('OUTCOME_BLOCKED:NO_ENTITLEMENT')) {
    return 'Sem direito identificado para este evento na posição histórica.';
  }
  if (reason.startsWith('OUTCOME_BLOCKED:SOURCE_CONFLICT')) {
    return 'As informações do provedor diferem dos registros de uma fonte de maior autoridade. O evento não pode ser incorporado automaticamente.';
  }
  if (reason.startsWith('OUTCOME_BLOCKED:INVALID_PROVIDER_EVENT')) {
    return 'Evento do provedor em formato inválido para incorporação.';
  }
  if (reason.startsWith('OUTCOME_BLOCKED:')) {
    return 'O evento não pode ser incorporado automaticamente.';
  }
  if (reason.startsWith('PAST_PAYMENT_DATE_WITHOUT_SETTLEMENT_EVIDENCE')) {
    return 'A data prevista de pagamento já passou, mas o recebimento ainda não foi comprovado.';
  }
  return 'Motivo de bloqueio não identificado nesta versão.';
}

/** Short label for filter dropdowns, derived from the same validated tokens. */
export function formatBlockingReasonShort(reason: string): string {
  if (reason.includes('SOURCE_CONFLICT')) return 'Divergência entre fontes';
  if (reason.includes('NO_ENTITLEMENT')) return 'Sem direito identificado';
  if (reason.includes('INVALID_PROVIDER_EVENT')) return 'Evento inválido do provedor';
  if (reason.includes('PAST_PAYMENT_DATE_WITHOUT_SETTLEMENT_EVIDENCE')) return 'Pagamento vencido sem comprovação';
  if (reason.includes('AMBIGUOUS_MATCH')) return 'Identificação inconclusiva';
  return 'Outro motivo';
}

export function formatCandidateTypeLabel(candidateType: string): string {
  switch (candidateType) {
    case 'NEW_CONFIRMED_EVENT':
    case 'NEW':
    case 'NEW_OUTCOME':
      return 'Novo evento identificado';
    case 'MATCHED_EXISTING_EVENT':
      return 'Evento já identificado';
    case 'REVISION_REQUIRED':
      return 'Revisão necessária';
    case 'SOURCE_CONFLICT':
      return 'Divergência entre fontes';
    case 'AMBIGUOUS_MATCH':
      return 'Identificação inconclusiva';
    case 'NO_ENTITLEMENT':
      return 'Sem direito identificado';
    case 'INVALID_PROVIDER_EVENT':
      return 'Evento inválido do provedor';
    case 'UNRESOLVED_ASSET':
      return 'Ativo não identificado';
    default:
      return 'Tipo de candidato';
  }
}

export const TEMPORAL_CLASSIFICATION_LABELS: Record<string, string> = {
  FUTURE_RECORD_DATE:
    'Anunciado — o direito ao provento ainda depende da posição na Data COM.',
  ENTITLED_PAYMENT_DATE_UNKNOWN: 'Direito adquirido · pagamento sem data',
  ENTITLED_FUTURE_PAYMENT: 'Direito adquirido · pagamento futuro',
  PAST_DUE_UNCONFIRMED_PAYMENT:
    'A data prevista de pagamento já passou, mas o recebimento ainda não foi comprovado.',
  HISTORICAL_PAYMENT_CONFIRMED: 'Pagamento histórico comprovado',
  INSUFFICIENT_TEMPORAL_EVIDENCE: 'Evidência temporal insuficiente',
};

export function formatTemporalClassificationLabel(code: string): string {
  return TEMPORAL_CLASSIFICATION_LABELS[code] ?? 'Classificação temporal não identificada';
}

/**
 * Formats server comparative period strings for pt-BR display:
 * "2026-12" -> "Dez/2026"; "2026 YTD (até 2026-12-19)" -> "2026 (até 19/12/2026)".
 * Pure string transformation of server labels; values are untouched.
 */
export function formatComparativePeriod(period: string): string {
  const ytd = /^(\d{4}) YTD \(até (\d{4})-(\d{2})-(\d{2})\)$/.exec(period);
  if (ytd) return `${ytd[1]} (até ${ytd[4]}/${ytd[3]}/${ytd[2]})`;
  if (/^\d{4}-\d{2}$/.test(period)) return formatCompetencePt(period);
  return period;
}
