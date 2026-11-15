/**
 * Phase 5K — Atlas canonical import template.
 *
 * Maps flexible PT/EN header spellings to canonical fields. Unknown columns
 * are ignored (forward compatibility); missing required columns fail closed.
 */

export const CANONICAL_COLUMNS = [
  'date',
  'ticker',
  'operation',
  'quantity',
  'unit_price',
  'fees',
  'currency',
  'broker',
  'account',
  'external_id',
  'settlement_date',
  'target_ticker',
  'target_quantity',
  'conversion_ratio',
  'conversion_type',
  'date_confidence',
  'notes',
] as const;
export type CanonicalColumn = (typeof CANONICAL_COLUMNS)[number];

const HEADER_ALIASES: Record<string, CanonicalColumn> = {
  data: 'date',
  date: 'date',
  trade_date: 'date',
  tradedate: 'date',
  datanegocio: 'date',
  data_negocio: 'date',
  ticker: 'ticker',
  ativo: 'ticker',
  codigo: 'ticker',
  código: 'ticker',
  symbol: 'ticker',
  papel: 'ticker',
  sigla: 'ticker',
  codigodenegociacao: 'ticker',
  código_de_negociação: 'ticker',
  codigonegociacao: 'ticker',
  data_do_negocio: 'date',
  datadonegocio: 'date',
  operacao: 'operation',
  operação: 'operation',
  operation: 'operation',
  movimentacao: 'operation',
  movimento: 'operation',
  tipo: 'operation',
  side: 'operation',
  compra_venda: 'operation',
  'compra/venda': 'operation',
  quantidade: 'quantity',
  quantity: 'quantity',
  qtd: 'quantity',
  qtde: 'quantity',
  quantidades: 'quantity',
  quant: 'quantity',
  preco_unitario: 'unit_price',
  preço_unitário: 'unit_price',
  precounitario: 'unit_price',
  unit_price: 'unit_price',
  unitprice: 'unit_price',
  preco: 'unit_price',
  preço: 'unit_price',
  price: 'unit_price',
  valor_unitario: 'unit_price',
  cotacao: 'unit_price',
  cotação: 'unit_price',
  vl_unitario: 'unit_price',
  vlunitario: 'unit_price',
  taxas: 'fees',
  taxa: 'fees',
  total_taxas: 'fees',
  fees: 'fees',
  fee: 'fees',
  corretagem: 'fees',
  custos: 'fees',
  custo: 'fees',
  emolumentos: 'fees',
  moeda: 'currency',
  currency: 'currency',
  corretora: 'broker',
  broker: 'broker',
  brokername: 'broker',
  instituicao: 'broker',
  instituição: 'broker',
  institution: 'broker',
  conta: 'account',
  account: 'account',
  accountname: 'account',
  external_id: 'external_id',
  externalid: 'external_id',
  id_externo: 'external_id',
  idexterno: 'external_id',
  numero_negocio: 'external_id',
  número_negócio: 'external_id',
  liquidacao: 'settlement_date',
  liquidação: 'settlement_date',
  settlement_date: 'settlement_date',
  settlementdate: 'settlement_date',
  dataliquidacao: 'settlement_date',
  observacoes: 'notes',
  observações: 'notes',
  notes: 'notes',
  note: 'notes',
  obs: 'notes',
  ativodestino: 'target_ticker',
  tickerdestino: 'target_ticker',
  targetticker: 'target_ticker',
  target: 'target_ticker',
  destino: 'target_ticker',
  quantidadedestino: 'target_quantity',
  qtddestino: 'target_quantity',
  targetquantity: 'target_quantity',
  proporcao: 'conversion_ratio',
  proporção: 'conversion_ratio',
  ratio: 'conversion_ratio',
  conversionratio: 'conversion_ratio',
  tipoconversao: 'conversion_type',
  conversiontype: 'conversion_type',
  dateconfidence: 'date_confidence',
  confiancadata: 'date_confidence',
};

const REQUIRED_COLUMNS: CanonicalColumn[] = ['date', 'ticker', 'operation', 'quantity'];

export interface MappedHeaders {
  mapping: Partial<Record<CanonicalColumn, number>>;
  missing: CanonicalColumn[];
}

function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s_-]+/g, '');
}

export function mapHeaders(headers: string[]): MappedHeaders {
  const mapping: Partial<Record<CanonicalColumn, number>> = {};
  headers.forEach((header, index) => {
    const canonical = HEADER_ALIASES[normalizeHeader(header)];
    if (canonical && mapping[canonical] === undefined) {
      mapping[canonical] = index;
    }
  });
  const missing = REQUIRED_COLUMNS.filter((col) => mapping[col] === undefined);
  return { mapping, missing };
}

const BUY_SYNONYMS = new Set(['COMPRA', 'C', 'BUY', 'B', 'PURCHASE']);
const SELL_SYNONYMS = new Set(['VENDA', 'V', 'SELL', 'S', 'SALE']);
const TRANSFER_IN_SYNONYMS = new Set(['TRANSFERENCIA', 'TRANSFER_IN', 'TRANSFERENCIA_ENTRADA']);
const TRANSFER_OUT_SYNONYMS = new Set(['TRANSFERENCIA_SAIDA', 'TRANSFER_OUT']);
const DIVIDEND_SYNONYMS = new Set(['DIVIDENDO', 'DIVIDENDOS', 'DIVIDEND']);
const JCP_SYNONYMS = new Set(['JCP', 'JUROS SOBRE CAPITAL PROPRIO', 'JUROSSOBRECAPITALPROPRIO']);
const FII_INCOME_SYNONYMS = new Set(['RENDIMENTO', 'RENDIMENTOS', 'RENDIMENTO_FII', 'FII_INCOME']);

const BONUS_SYNONYMS = new Set([
  'BONIFICACAO',
  'BONUS',
  'BONUS EM ATIVOS',
  'BONIFICACAO EM ATIVOS',
]);

// Subscription exercises booked on the PARENT asset with a factual exercise
// price (never inferred, never zero). Deferred map below no longer claims
// these labels: SUBSCRIPTION is a directly supported operation.
const SUBSCRIPTION_SYNONYMS = new Set(['SUBSCRICAO', 'SUBSCRICAO EXERCIDA', 'SUBSCRIPTION']);

// Receipt conversion (cross-asset corporate event, never a trade/transfer).
const RECEIPT_CONVERSION_SYNONYMS = new Set([
  'CONVERSAO DE RECIBO',
  'CONVERSAO_DE_RECIBO',
  'RECEIPT_CONVERSION',
  'RECEIPT CONVERSION',
]);

export type MappedOperation =
  | { kind: 'BUY' }
  | { kind: 'SELL' }
  | { kind: 'TRANSFER_IN' }
  | { kind: 'TRANSFER_OUT' }
  | { kind: 'DIVIDEND' }
  | { kind: 'JCP' }
  | { kind: 'FII_INCOME' }
  | { kind: 'BONUS' }
  | { kind: 'SUBSCRIPTION' }
  | { kind: 'RECEIPT_CONVERSION' }
  | { kind: 'DEFERRED'; operation: string }
  | { kind: 'UNKNOWN'; raw: string };

const DEFERRED_SYNONYMS: Record<string, string> = {
  DESDOBRAMENTO: 'SPLIT',
  SPLIT: 'SPLIT',
  GRUPAMENTO: 'REVERSE_SPLIT',
  REVERSE_SPLIT: 'REVERSE_SPLIT',
  AMORTIZACAO: 'AMORTIZATION',
  AMORTIZAÇÃO: 'AMORTIZATION',
  AMORTIZATION: 'AMORTIZATION',
  APORTE: 'DEPOSIT',
  DEPOSITO: 'DEPOSIT',
  DEPÓSITO: 'DEPOSIT',
  DEPOSIT: 'DEPOSIT',
  RETIRADA: 'WITHDRAWAL',
  RESGATE: 'WITHDRAWAL',
  WITHDRAWAL: 'WITHDRAWAL',
  TAXA: 'FEE',
  FEE: 'FEE',
  IMPOSTO: 'TAX',
  TAX: 'TAX',
  DARF: 'TAX',
  IR: 'TAX',
};

export function mapOperation(raw: string): MappedOperation {
  const normalized = raw
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (BUY_SYNONYMS.has(normalized)) return { kind: 'BUY' };
  if (SELL_SYNONYMS.has(normalized)) return { kind: 'SELL' };
  if (TRANSFER_IN_SYNONYMS.has(normalized)) return { kind: 'TRANSFER_IN' };
  if (TRANSFER_OUT_SYNONYMS.has(normalized)) return { kind: 'TRANSFER_OUT' };
  if (DIVIDEND_SYNONYMS.has(normalized)) return { kind: 'DIVIDEND' };
  if (JCP_SYNONYMS.has(normalized)) return { kind: 'JCP' };
  if (FII_INCOME_SYNONYMS.has(normalized)) return { kind: 'FII_INCOME' };
  if (BONUS_SYNONYMS.has(normalized)) return { kind: 'BONUS' };
  if (SUBSCRIPTION_SYNONYMS.has(normalized)) return { kind: 'SUBSCRIPTION' };
  if (RECEIPT_CONVERSION_SYNONYMS.has(normalized)) return { kind: 'RECEIPT_CONVERSION' };
  const deferred = DEFERRED_SYNONYMS[normalized];
  if (deferred) return { kind: 'DEFERRED', operation: deferred };
  return { kind: 'UNKNOWN', raw: raw.trim() };
}
