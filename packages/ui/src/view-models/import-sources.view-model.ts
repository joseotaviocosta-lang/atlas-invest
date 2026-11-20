/**
 * APP-23A — Import hub presentation (pure).
 *
 * Only presentation metadata. The authoritative capability catalogue lives in
 * `@atlas/import-engine` (`IMPORT_SOURCES`); a regression test pins that every
 * card here matches that catalogue, so the UI can never claim more support than
 * the backend actually has.
 */

export type ImportHubStatus = 'AVAILABLE' | 'IN_PREPARATION' | 'NOT_AVAILABLE';

export interface ImportHubCard {
  readonly id: 'b3' | 'nubank' | 'avenue';
  readonly title: string;
  readonly institution: string;
  readonly description: string;
  readonly status: ImportHubStatus;
  readonly statusLabel: string;
  /** Capability notes shown as small print; never a promise of support. */
  readonly notes: readonly string[];
  /** Authoritative source ids covered by this card. */
  readonly sourceIds: readonly string[];
}

export const IMPORT_HUB_CARDS: readonly ImportHubCard[] = Object.freeze([
  {
    id: 'b3',
    title: 'B3 / Corretoras brasileiras',
    institution: 'B3',
    description: 'Importe arquivo exportado da Área do Investidor da B3.',
    status: 'AVAILABLE',
    statusLabel: 'Disponível por arquivo',
    notes: [
      'Importação manual de planilha (.xlsx) ou CSV canônico. Não há conexão automática.',
      'A instituição de custódia vem do próprio documento — a B3 é a bolsa, não a corretora.',
    ],
    sourceIds: ['B3_INVESTOR_EXPORT', 'GENERIC_CSV'],
  },
  {
    id: 'nubank',
    title: 'Nubank',
    institution: 'NUBANK',
    description: 'Notas e documentos de investimentos do Nubank.',
    status: 'IN_PREPARATION',
    statusLabel: 'Em preparação',
    notes: [
      'Investimentos negociados na B3 podem aparecer nos arquivos da Área do Investidor.',
      'Bolsa: importe o arquivo da B3 · CDB, fundos e Caixinhas: documento específico, em preparação.',
      'Ações e FIIs listados na B3 não precisam de nota Nubank para entrar no Atlas.',
    ],
    sourceIds: [
      'NUBANK_TRADE_NOTE',
      'NUBANK_FIXED_INCOME_NOTE',
      'NUBANK_INVESTMENT_STATEMENT',
      'NUBANK_CAIXINHA',
    ],
  },
  {
    id: 'avenue',
    title: 'Avenue',
    institution: 'AVENUE',
    description: 'Extratos e documentos da conta de investimentos Avenue.',
    status: 'IN_PREPARATION',
    statusLabel: 'Em preparação',
    notes: [
      'Extratos de investimentos em USD, dividendos e operações internacionais serão suportados por arquivo.',
      'Conta em dólar, com ações fracionadas e rendimentos no exterior.',
      'Cálculo tributário internacional ainda não disponível; ativos no exterior ficam fora do escopo fiscal atual.',
    ],
    sourceIds: [
      'AVENUE_INVESTMENT_STATEMENT',
      'AVENUE_TRADE_CONFIRMATION',
      'AVENUE_INCOME_REPORT',
      'AVENUE_CAPITAL_GAINS_REPORT',
      'AVENUE_ANNUAL_REPORT',
    ],
  },
]);

export function importHubStatusVariant(
  status: ImportHubStatus,
): 'positive' | 'warning' | 'neutral' {
  if (status === 'AVAILABLE') return 'positive';
  if (status === 'IN_PREPARATION') return 'warning';
  return 'neutral';
}

/**
 * APP-23B — display names for canonical institution codes. Presentation only;
 * the identity itself belongs to `@atlas/import-engine` and a test pins this
 * map to that catalogue.
 */
export const CANONICAL_INSTITUTION_LABELS = Object.freeze({
  NUBANK: 'Nubank',
  AVENUE: 'Avenue',
  B3: 'B3',
} as const);

export function institutionDisplayName(
  code: string | null | undefined,
  fallbackLabel?: string | null,
): string {
  if (code && code in CANONICAL_INSTITUTION_LABELS) {
    return CANONICAL_INSTITUTION_LABELS[code as keyof typeof CANONICAL_INSTITUTION_LABELS];
  }
  if (fallbackLabel && fallbackLabel.trim()) return fallbackLabel.trim();
  return 'Instituição não identificada';
}

/**
 * APP-23C — copy for the future foreign preview. The badge and the note are
 * presentation-only and never claim a tax result.
 */
export const FOREIGN_PREVIEW_COPY = Object.freeze({
  badge: 'Exterior',
  taxNote: 'Cálculo tributário internacional ainda não disponível.',
  currencyNote: 'Valores na moeda original da conta (USD).',
});
