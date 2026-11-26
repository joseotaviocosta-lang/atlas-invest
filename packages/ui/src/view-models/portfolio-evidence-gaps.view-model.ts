import { colors } from '../tokens/colors';
import { formatLocalDateDisplay } from './portfolio-performance.view-model';

/**
 * APP-23D-R3A — Domestic Historical Evidence Workbench view model.
 * Presentation only: maps derived evidence gaps to Portuguese copy, filters,
 * sorting and grouping. No financial calculation and no write capability.
 */

export type EvidenceGapScope = 'PORTFOLIO' | 'ASSET' | 'TRANSACTION' | 'PERIOD';
export type EvidenceGapStatus =
  | 'OPEN'
  | 'EVIDENCE_PENDING'
  | 'EVIDENCE_AVAILABLE'
  | 'RESOLVED';
export type EvidenceGapSeverity = 'INFO' | 'WARNING' | 'BLOCKING';
export type EvidenceFilter = 'ALL' | 'CASH' | 'TRANSFER' | 'CORPORATE' | 'QUOTES';
export type EvidenceGroupBy = 'CATEGORY' | 'ASSET' | 'SEVERITY';

export interface RawEvidenceItem {
  type: string;
  labelKey: string;
}

export interface RawEvidenceGap {
  id: string;
  traceIds?: string[];
  scope: string;
  code: string;
  severity: string;
  status: string;
  titleKey: string;
  descriptionKey: string;
  recommendedActionKey: string;
  fromDate: string;
  toDate: string | null;
  ongoing: boolean;
  affectedAssetIds: string[];
  affectedTickers: string[];
  impactedMetrics: string[];
  affectedPresets: string[];
  evidencePresent: RawEvidenceItem[];
  evidenceMissing: RawEvidenceItem[];
  reconstruction?: {
    eventId: string;
    appliedCost: string;
    acquisitionDate: string;
    evidenceStrength: string;
    documentaryStatus: string;
    policyVersion: string;
    recordedAt: string;
  } | null;
}

export interface RawEvidenceGapsResponse {
  portfolioId: string;
  summary: {
    open: number;
    blocking: number;
    warning: number;
    info: number;
    evidencePending: number;
    affectedAssets: number;
    affectedPeriods: number;
  };
  gaps: RawEvidenceGap[];
}

export interface EvidenceItemVM {
  type: string;
  label: string;
}

export interface EvidenceGapVM {
  id: string;
  traceIds: string[];
  scope: EvidenceGapScope;
  scopeLabel: string;
  code: string;
  severity: EvidenceGapSeverity;
  severityLabel: string;
  severityRank: number;
  status: EvidenceGapStatus;
  statusLabel: string;
  title: string;
  description: string;
  recommendedAction: string;
  fromDate: string;
  toDate: string | null;
  ongoing: boolean;
  intervalLabel: string;
  affectedTickers: string[];
  impactedMetrics: string[];
  impactedMetricLabels: string[];
  affectedPresets: string[];
  affectedPresetLabels: string[];
  evidencePresent: EvidenceItemVM[];
  evidenceMissing: EvidenceItemVM[];
  categoryGroup: EvidenceFilter;
  categoryLabel: string;
  ownerDeclarationApplied: boolean;
  ownerDeclarationLabel: string | null;
  documentaryPendingLabel: string | null;
  reconstructionEventId: string | null;
}

export interface EvidenceGapsSummaryVM {
  open: number;
  blocking: number;
  warning: number;
  info: number;
  evidencePending: number;
  affectedAssets: number;
  affectedPeriods: number;
}

export interface EvidenceGapsViewModel {
  summary: EvidenceGapsSummaryVM;
  gaps: EvidenceGapVM[];
}

export interface EvidenceGapGroup {
  key: string;
  label: string;
  gaps: EvidenceGapVM[];
}

const TITLES: Record<string, string> = {
  MISSING_EXTERNAL_CASH_FLOWS: 'Histórico de aportes e retiradas externas ausente',
  UNKNOWN_OPENING_CAPITAL: 'Capital inicial economicamente incompleto',
  TRANSFER_IN_COST_INCOMPLETE: 'Transferência de entrada sem custo histórico suficiente',
  INCOMPLETE_OPENING_POSITION_HISTORY: 'Posição inicial com histórico incompleto',
  CORPORATE_ACTION_GAP: 'Possível evento societário não documentado',
  QUOTE_DISCONTINUITY: 'Descontinuidade de cotação',
  MISSING_QUOTE_HISTORY: 'Cobertura de cotações ausente',
  PARTIAL_VALUATION_COVERAGE: 'Cobertura histórica de cotações parcial',
  OTHER: 'Limitação histórica',
};

const DESCRIPTIONS: Record<string, string> = {
  MISSING_EXTERNAL_CASH_FLOWS:
    'O histórico de aportes e retiradas externas não está registrado. O TWR de longo prazo e o XIRR não podem ser interpretados como retorno econômico completo.',
  UNKNOWN_OPENING_CAPITAL:
    'O valor de abertura não representa todo o capital econômico aportado ao longo do período.',
  TRANSFER_IN_COST_INCOMPLETE:
    'Transferência de entrada registrada sem histórico de custo suficiente. O custo histórico e a data original de aquisição não estão comprovados.',
  INCOMPLETE_OPENING_POSITION_HISTORY:
    'A posição inicial inclui ativos com histórico de custo incompleto.',
  CORPORATE_ACTION_GAP:
    'Possível descontinuidade de preço compatível com evento societário não documentado no ledger.',
  QUOTE_DISCONTINUITY: 'Há descontinuidade de cotação em parte do período.',
  MISSING_QUOTE_HISTORY:
    'Há datas do período sem cotação histórica suficiente para uma avaliação completa.',
  PARTIAL_VALUATION_COVERAGE:
    'Algumas datas do período usam avaliação parcial por falta de cotações.',
  OTHER: 'Há uma limitação de evidência histórica no período.',
};

const ACTIONS: Record<string, string> = {
  MISSING_EXTERNAL_CASH_FLOWS:
    'Procure extratos bancários, transferências para a corretora e o histórico de caixa da corretora.',
  UNKNOWN_OPENING_CAPITAL:
    'Localize o comprovante do capital inicial e dos aportes que originaram a posição de abertura.',
  TRANSFER_IN_COST_INCOMPLETE:
    'Localize o comprovante da transferência de custódia e a nota/posição da corretora anterior com o custo histórico e a data original de aquisição.',
  INCOMPLETE_OPENING_POSITION_HISTORY:
    'Localize a nota/posição da corretora anterior e a confirmação do investidor para a posição inicial.',
  CORPORATE_ACTION_GAP:
    'Localize o comunicado ou a nota de evento societário do ativo no período indicado.',
  QUOTE_DISCONTINUITY:
    'Localize o histórico oficial de cotações do ativo para o período indicado.',
  MISSING_QUOTE_HISTORY:
    'Localize o histórico oficial de cotações do ativo para as datas faltantes.',
  PARTIAL_VALUATION_COVERAGE:
    'Complemente o histórico oficial de cotações para as datas com avaliação parcial.',
  OTHER: 'Localize a evidência documental correspondente ao período indicado.',
};

const STATUS_LABELS: Record<string, string> = {
  OPEN: 'Aberto',
  EVIDENCE_PENDING: 'Evidência pendente',
  EVIDENCE_AVAILABLE: 'Evidência disponível',
  RESOLVED: 'Resolvido',
};

const SEVERITY_LABELS: Record<string, string> = {
  BLOCKING: 'Bloqueante',
  WARNING: 'Atenção',
  INFO: 'Informativo',
};

const SCOPE_LABELS: Record<string, string> = {
  PORTFOLIO: 'Carteira',
  ASSET: 'Ativo',
  TRANSACTION: 'Transação',
  PERIOD: 'Período',
};

const METRIC_LABELS: Record<string, string> = {
  TWR: 'TWR',
  XIRR: 'XIRR',
  SERIES: 'Série histórica',
  INITIAL_POSITION: 'Posição inicial',
  COST: 'Custo',
  PRICE_CONTINUITY: 'Continuidade de preço',
};

const PRESET_LABELS: Record<string, string> = {
  '1M': '1 mês',
  '3M': '3 meses',
  '6M': '6 meses',
  YTD: 'No ano',
  '1Y': '1 ano',
  INCEPTION: 'Início',
};

const EVIDENCE_LABELS: Record<string, string> = {
  'EVIDENCE.TRANSACTION': 'Transações do livro-razão',
  'EVIDENCE.TRANSFER_RECORD': 'Registro de transferência de custódia',
  'EVIDENCE.BROKER_STATEMENT': 'Nota/posição da corretora',
  'EVIDENCE.TRADE_CONFIRMATION': 'Confirmação de negociação',
  'EVIDENCE.CORPORATE_ACTION_NOTICE': 'Comunicado/nota de evento societário',
  'EVIDENCE.CASH_STATEMENT': 'Extrato bancário / transferências',
  'EVIDENCE.MARKET_QUOTE': 'Histórico de cotações',
  'EVIDENCE.OFFICIAL_QUOTE_HISTORY': 'Histórico oficial de cotações',
  'EVIDENCE.OWNER_CONFIRMATION': 'Confirmação do investidor',
  'EVIDENCE.OTHER': 'Outra evidência',
};

const CATEGORY_GROUP_LABELS: Record<EvidenceFilter, string> = {
  ALL: 'Outros',
  CASH: 'Aportes/Caixa',
  TRANSFER: 'Transferências',
  CORPORATE: 'Eventos societários',
  QUOTES: 'Cotações',
};

const SEVERITY_RANK: Record<EvidenceGapSeverity, number> = {
  BLOCKING: 3,
  WARNING: 2,
  INFO: 1,
};

export function evidenceGapCategoryGroup(code: string): EvidenceFilter {
  if (code === 'MISSING_EXTERNAL_CASH_FLOWS' || code === 'UNKNOWN_OPENING_CAPITAL') {
    return 'CASH';
  }
  if (
    code === 'TRANSFER_IN_COST_INCOMPLETE' ||
    code === 'INCOMPLETE_OPENING_POSITION_HISTORY'
  ) {
    return 'TRANSFER';
  }
  if (code === 'CORPORATE_ACTION_GAP' || code === 'QUOTE_DISCONTINUITY') {
    return 'CORPORATE';
  }
  if (code === 'MISSING_QUOTE_HISTORY' || code === 'PARTIAL_VALUATION_COVERAGE') {
    return 'QUOTES';
  }
  return 'ALL';
}

function intervalLabel(gap: Pick<RawEvidenceGap, 'fromDate' | 'toDate' | 'ongoing'>): string {
  if (gap.ongoing) return `Desde ${formatLocalDateDisplay(gap.fromDate)} · em andamento`;
  if (gap.toDate && gap.toDate !== gap.fromDate) {
    return `De ${formatLocalDateDisplay(gap.fromDate)} a ${formatLocalDateDisplay(gap.toDate)}`;
  }
  return `Em ${formatLocalDateDisplay(gap.fromDate)}`;
}

function mapEvidenceItem(item: RawEvidenceItem): EvidenceItemVM {
  return {
    type: item.type,
    label: EVIDENCE_LABELS[item.labelKey] ?? EVIDENCE_LABELS['EVIDENCE.OTHER']!,
  };
}

export function mapEvidenceGaps(raw: RawEvidenceGapsResponse | null | undefined): EvidenceGapsViewModel | null {
  if (!raw) return null;
  const gaps: EvidenceGapVM[] = (Array.isArray(raw.gaps) ? raw.gaps : []).map((gap) => {
    const severity = (gap.severity as EvidenceGapSeverity) ?? 'INFO';
    const status = (gap.status as EvidenceGapStatus) ?? 'OPEN';
    const scope = (gap.scope as EvidenceGapScope) ?? 'PERIOD';
    const group = evidenceGapCategoryGroup(gap.code);
    return {
      id: gap.id,
      traceIds: Array.isArray(gap.traceIds) ? gap.traceIds : [gap.id],
      scope,
      scopeLabel: SCOPE_LABELS[scope] ?? 'Período',
      code: gap.code,
      severity,
      severityLabel: SEVERITY_LABELS[severity] ?? 'Informativo',
      severityRank: SEVERITY_RANK[severity] ?? 1,
      status,
      statusLabel: STATUS_LABELS[status] ?? 'Aberto',
      title: gap.reconstruction
        ? 'Custo histórico aplicado por declaração do titular'
        : TITLES[gap.code] ?? TITLES.OTHER!,
      description: gap.reconstruction
        ? 'O custo operacional desta transferência foi reconhecido a partir da declaração do titular. O documento primário continua ausente e a pendência documental permanece aberta.'
        : DESCRIPTIONS[gap.code] ?? DESCRIPTIONS.OTHER!,
      recommendedAction: gap.reconstruction
        ? 'Localize o documento primário (nota/posição da corretora de origem) que comprove o custo e a data original. A declaração não substitui a prova documental.'
        : ACTIONS[gap.code] ?? ACTIONS.OTHER!,
      fromDate: gap.fromDate,
      toDate: gap.toDate,
      ongoing: gap.ongoing,
      intervalLabel: intervalLabel(gap),
      affectedTickers: Array.isArray(gap.affectedTickers) ? gap.affectedTickers : [],
      impactedMetrics: Array.isArray(gap.impactedMetrics) ? gap.impactedMetrics : [],
      impactedMetricLabels: (Array.isArray(gap.impactedMetrics) ? gap.impactedMetrics : []).map(
        (metric) => METRIC_LABELS[metric] ?? metric,
      ),
      affectedPresets: Array.isArray(gap.affectedPresets) ? gap.affectedPresets : [],
      affectedPresetLabels: (Array.isArray(gap.affectedPresets) ? gap.affectedPresets : []).map(
        (preset) => PRESET_LABELS[preset] ?? preset,
      ),
      evidencePresent: (Array.isArray(gap.evidencePresent) ? gap.evidencePresent : []).map(
        mapEvidenceItem,
      ),
      evidenceMissing: (Array.isArray(gap.evidenceMissing) ? gap.evidenceMissing : []).map(
        mapEvidenceItem,
      ),
      categoryGroup: group,
      categoryLabel: CATEGORY_GROUP_LABELS[group],
      ownerDeclarationApplied: Boolean(gap.reconstruction),
      ownerDeclarationLabel: gap.reconstruction
        ? 'Custo aplicado por declaração do titular'
        : null,
      documentaryPendingLabel: gap.reconstruction
        ? 'Documento primário pendente'
        : null,
      reconstructionEventId: gap.reconstruction?.eventId ?? null,
    };
  });

  return {
    summary: {
      open: raw.summary?.open ?? gaps.length,
      blocking: raw.summary?.blocking ?? 0,
      warning: raw.summary?.warning ?? 0,
      info: raw.summary?.info ?? 0,
      evidencePending: raw.summary?.evidencePending ?? 0,
      affectedAssets: raw.summary?.affectedAssets ?? 0,
      affectedPeriods: raw.summary?.affectedPeriods ?? 0,
    },
    gaps: sortEvidenceGaps(gaps),
  };
}

export function sortEvidenceGaps(gaps: readonly EvidenceGapVM[]): EvidenceGapVM[] {
  return [...gaps].sort((a, b) => {
    const bySeverity = b.severityRank - a.severityRank;
    if (bySeverity !== 0) return bySeverity;
    if (a.fromDate !== b.fromDate) return a.fromDate < b.fromDate ? 1 : -1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function filterEvidenceGaps(
  gaps: readonly EvidenceGapVM[],
  filter: EvidenceFilter,
): EvidenceGapVM[] {
  if (filter === 'ALL') return [...gaps];
  return gaps.filter((gap) => gap.categoryGroup === filter);
}

export function groupEvidenceGaps(
  gaps: readonly EvidenceGapVM[],
  groupBy: EvidenceGroupBy,
): EvidenceGapGroup[] {
  const groups = new Map<string, EvidenceGapGroup>();
  for (const gap of gaps) {
    let key: string;
    let label: string;
    if (groupBy === 'ASSET') {
      key = gap.affectedTickers[0] ?? 'CARTEIRA';
      label = gap.affectedTickers[0] ?? 'Carteira';
    } else if (groupBy === 'SEVERITY') {
      key = gap.severity;
      label = gap.severityLabel;
    } else {
      key = gap.categoryGroup;
      label = gap.categoryLabel;
    }
    const existing = groups.get(key);
    if (existing) existing.gaps.push(gap);
    else groups.set(key, { key, label, gaps: [gap] });
  }
  return Array.from(groups.values()).sort((a, b) => {
    const aRank = Math.max(...a.gaps.map((gap) => gap.severityRank));
    const bRank = Math.max(...b.gaps.map((gap) => gap.severityRank));
    if (aRank !== bRank) return bRank - aRank;
    return a.label < b.label ? -1 : a.label > b.label ? 1 : 0;
  });
}

export const EVIDENCE_GAP_SEVERITY_COLORS: Record<EvidenceGapSeverity, string> = {
  BLOCKING: colors.negative,
  WARNING: colors.warning,
  INFO: colors.textMuted,
};

export const EVIDENCE_GAP_STATUS_VARIANTS: Record<
  EvidenceGapStatus,
  'negative' | 'warning' | 'positive' | 'neutral'
> = {
  OPEN: 'negative',
  EVIDENCE_PENDING: 'warning',
  EVIDENCE_AVAILABLE: 'positive',
  RESOLVED: 'positive',
};

export const EVIDENCE_GAP_SEVERITY_VARIANTS: Record<
  EvidenceGapSeverity,
  'negative' | 'warning' | 'neutral'
> = {
  BLOCKING: 'negative',
  WARNING: 'warning',
  INFO: 'neutral',
};
