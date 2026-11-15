import { describe, it, expect } from 'vitest';
import {
  parseCsv,
  mapHeaders,
  normalizeRow,
  CsvParseError,
  type RawImportRow,
} from '@atlas/import-engine';

const OPTIONS = { today: '2026-11-15', defaultCurrency: 'BRL' };

function createRow(values: string[], mapping: ReturnType<typeof mapHeaders>['mapping'], rowNumber = 2): RawImportRow {
  const cells: Record<string, string> = {};
  values.forEach((v, idx) => {
    cells[String(idx)] = v;
  });
  return { rowNumber, cells };
}

describe('APP-17D — Gate E: CSV Fixture Matrix & Format Robustness', () => {
  // E1: Formato Atlas canônico
  it('E1: processes canonical Atlas format (comma separated, lowercase headers)', () => {
    const csv = [
      'data,ativo,operacao,quantidade,preco,moeda',
      '2026-01-15,PETR4,COMPRA,100,38.50,BRL',
    ].join('\n');

    const parsed = parseCsv(csv, 1000);
    expect(parsed.delimiter).toBe(',');
    const { mapping, missing } = mapHeaders(parsed.headers);
    expect(missing).toEqual([]);

    const candidate = normalizeRow(createRow(parsed.rows[0]!, mapping), mapping, OPTIONS);
    expect(candidate.status).toBe('READY');
    expect(candidate.ticker).toBe('PETR4');
    expect(candidate.operation).toBe('BUY');
    expect(candidate.quantity).toBe('100');
    expect(candidate.unitPrice).toBe('38.50');
  });

  // E2: Headers com capitalização diferente e acentos
  it('E2: processes mixed/uppercase headers with PT accents', () => {
    const csv = [
      'Data,Ativo,Operação,Quantidade,Preço Unitário,Moeda',
      '15/01/2026,VALE3,Compra,50,62.10,BRL',
    ].join('\n');

    const parsed = parseCsv(csv, 1000);
    const { mapping, missing } = mapHeaders(parsed.headers);
    expect(missing).toEqual([]);
    expect(mapping.date).toBeDefined();
    expect(mapping.ticker).toBeDefined();
    expect(mapping.operation).toBeDefined();
    expect(mapping.quantity).toBeDefined();
    expect(mapping.unit_price).toBeDefined();

    const candidate = normalizeRow(createRow(parsed.rows[0]!, mapping), mapping, OPTIONS);
    expect(candidate.status).toBe('READY');
    expect(candidate.tradeDate).toBe('2026-01-15');
    expect(candidate.ticker).toBe('VALE3');
  });

  // E3: Separador ponto e vírgula (;)
  it('E3: auto-detects semicolon delimiter (;)', () => {
    const csv = [
      'data;ativo;operacao;quantidade;preco;moeda',
      '2026-02-10;HGLG11;COMPRA;20;165.40;BRL',
    ].join('\n');

    const parsed = parseCsv(csv, 1000);
    expect(parsed.delimiter).toBe(';');
    const { mapping, missing } = mapHeaders(parsed.headers);
    expect(missing).toEqual([]);

    const candidate = normalizeRow(createRow(parsed.rows[0]!, mapping), mapping, OPTIONS);
    expect(candidate.status).toBe('READY');
    expect(candidate.ticker).toBe('HGLG11');
    expect(candidate.unitPrice).toBe('165.40');
  });

  // E4: Decimal com vírgula e separador de milhar
  it('E4: parses Brazilian localized decimals with comma and thousand dot', () => {
    const csv = [
      'data;ativo;operacao;quantidade;preco;taxas',
      '2026-02-25;IVVB11;COMPRA;15;1.310,50;14,90',
    ].join('\n');

    const parsed = parseCsv(csv, 1000);
    const { mapping } = mapHeaders(parsed.headers);
    const candidate = normalizeRow(createRow(parsed.rows[0]!, mapping), mapping, OPTIONS);
    expect(candidate.status).toBe('READY');
    expect(candidate.unitPrice).toBe('1310.50');
    expect(candidate.fees).toBe('14.90');
  });

  // E5: Linha sem preço (PILOT-17C-001 validation)
  it('E5: handles missing price gracefully with humanized error message', () => {
    const csv = [
      'data,ativo,operacao,quantidade,preco',
      '2026-01-15,PETR4,COMPRA,100,',
    ].join('\n');

    const parsed = parseCsv(csv, 1000);
    const { mapping } = mapHeaders(parsed.headers);
    const candidate = normalizeRow(createRow(parsed.rows[0]!, mapping), mapping, OPTIONS);
    expect(candidate.status).toBe('INVALID');
    const priceIssue = candidate.issues.find((i) => i.code === 'INVALID_UNIT_PRICE');
    expect(priceIssue).toBeDefined();
    expect(priceIssue?.message).toBe('Preço unitário ausente ou inválido');
  });

  // E6: Operação desconhecida
  it('E6: flags unknown operations as INVALID without crash', () => {
    const csv = [
      'data,ativo,operacao,quantidade,preco',
      '2026-01-15,PETR4,OPERACAO_INVENTADA,100,38.50',
    ].join('\n');

    const parsed = parseCsv(csv, 1000);
    const { mapping } = mapHeaders(parsed.headers);
    const candidate = normalizeRow(createRow(parsed.rows[0]!, mapping), mapping, OPTIONS);
    expect(candidate.status).toBe('INVALID');
    expect(candidate.issues.some((i) => i.code === 'UNKNOWN_OPERATION')).toBe(true);
  });

  // E7: Linha com ticker vazio
  it('E7: flags empty ticker as INVALID', () => {
    const csv = [
      'data,ativo,operacao,quantidade,preco',
      '2026-01-15,,COMPRA,100,38.50',
    ].join('\n');

    const parsed = parseCsv(csv, 1000);
    const { mapping } = mapHeaders(parsed.headers);
    const candidate = normalizeRow(createRow(parsed.rows[0]!, mapping), mapping, OPTIONS);
    expect(candidate.status).toBe('INVALID');
    expect(candidate.issues.some((i) => i.code === 'MISSING_TICKER')).toBe(true);
  });

  // E8: Aliases expandidos (Gate D)
  it('E8: recognizes expanded aliases (cotação, qtde, movimentação, sigla)', () => {
    const csv = [
      'data,sigla,movimentacao,qtde,cotacao',
      '2026-01-15,PETR4,compra,100,38.50',
    ].join('\n');

    const parsed = parseCsv(csv, 1000);
    const { mapping, missing } = mapHeaders(parsed.headers);
    expect(missing).toEqual([]);
    expect(mapping.ticker).toBe(1);
    expect(mapping.operation).toBe(2);
    expect(mapping.quantity).toBe(3);
    expect(mapping.unit_price).toBe(4);

    const candidate = normalizeRow(createRow(parsed.rows[0]!, mapping), mapping, OPTIONS);
    expect(candidate.status).toBe('READY');
  });

  // E9: Arquivo vazio
  it('E9: throws CsvParseError with EMPTY_FILE code on empty input', () => {
    expect(() => parseCsv('   \n  \n  ', 1000)).toThrow(CsvParseError);
    try {
      parseCsv('', 1000);
    } catch (err: unknown) {
      expect((err as CsvParseError).code).toBe('EMPTY_FILE');
    }
  });

  // E10: Headers incompatíveis / colunas obrigatórias ausentes
  it('E10: identifies missing required columns when headers are incompatible', () => {
    const csv = [
      'colunaA,colunaB,colunaC',
      'val1,val2,val3',
    ].join('\n');

    const parsed = parseCsv(csv, 1000);
    const { missing } = mapHeaders(parsed.headers);
    expect(missing).toContain('date');
    expect(missing).toContain('ticker');
    expect(missing).toContain('operation');
    expect(missing).toContain('quantity');
  });
});
