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
      'Ações e FIIs listados na B3 continuam chegando pelo arquivo da B3.',
      'CDB, LCI/LCA, Tesouro Direto, fundos e Caixinhas ainda não têm parser validado.',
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
      'Conta em dólar, com ações fracionadas e rendimentos no exterior.',
      'Ativos no exterior ficam fora do escopo fiscal atual: nenhum cálculo de imposto é feito.',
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
