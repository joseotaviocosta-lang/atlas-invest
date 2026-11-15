import { describe, it, expect } from 'vitest';
import {
  parseCsv,
  mapHeaders,
  normalizeRow,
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

describe('APP-18B — CAND-001 (ATLAS-0.1.0-INC-002) CSV Header Trim Matrix', () => {
  // Test A: Headers padrão sem espaços
  it('A: processes standard headers without spaces', () => {
    const csv = 'Data,Ativo,Quantidade,Operação,Preço\n2026-11-01,PETR4,10,Compra,38.50\n';
    const parsed = parseCsv(csv, 1000);
    expect(parsed.headers).toEqual(['Data', 'Ativo', 'Quantidade', 'Operação', 'Preço']);
    const { mapping, missing } = mapHeaders(parsed.headers);
    expect(missing).toEqual([]);
    expect(mapping.date).toBe(0);
    expect(mapping.ticker).toBe(1);
    expect(mapping.quantity).toBe(2);
    expect(mapping.operation).toBe(3);
    expect(mapping.unit_price).toBe(4);
  });

  // Test B: Espaços laterais nos headers
  it('B: processes headers with single leading/trailing spaces ( " Data " )', () => {
    const csv = ' Data , Ativo , Quantidade , Operação , Preço \n2026-11-01,PETR4,10,Compra,38.50\n';
    const parsed = parseCsv(csv, 1000);
    expect(parsed.headers).toEqual(['Data', 'Ativo', 'Quantidade', 'Operação', 'Preço']);
    const { mapping, missing } = mapHeaders(parsed.headers);
    expect(missing).toEqual([]);
    expect(mapping.date).toBe(0);
    expect(mapping.ticker).toBe(1);
    expect(mapping.quantity).toBe(2);
    expect(mapping.operation).toBe(3);
    expect(mapping.unit_price).toBe(4);
  });

  // Test C: Múltiplos espaços e lowercase
  it('C: processes headers with multiple spaces and lowercase ( "  data  " )', () => {
    const csv = '  data  ,  ativo  ,  quantidade  ,  operacao  ,  preco  \n2026-11-01,PETR4,10,compra,38.50\n';
    const parsed = parseCsv(csv, 1000);
    expect(parsed.headers).toEqual(['data', 'ativo', 'quantidade', 'operacao', 'preco']);
    const { mapping, missing } = mapHeaders(parsed.headers);
    expect(missing).toEqual([]);
    expect(mapping.date).toBe(0);
    expect(mapping.ticker).toBe(1);
  });

  // Test D: Headers com aliases e espaços
  it('D: recognizes aliases with whitespace ( " Sigla " , " Cotação " , " Qtde " )', () => {
    const csv = ' data , Sigla , movimentacao , Qtde , Cotação \n2026-11-01,PETR4,compra,10,38.50\n';
    const parsed = parseCsv(csv, 1000);
    expect(parsed.headers).toEqual(['data', 'Sigla', 'movimentacao', 'Qtde', 'Cotação']);
    const { mapping, missing } = mapHeaders(parsed.headers);
    expect(missing).toEqual([]);
    expect(mapping.ticker).toBe(1);
    expect(mapping.operation).toBe(2);
    expect(mapping.quantity).toBe(3);
    expect(mapping.unit_price).toBe(4);
  });

  // Test E: Acentos + whitespace
  it('E: recognizes accents with whitespace ( " Movimentação " , " Preço Unitário " )', () => {
    const csv = ' Data ; Ativo ; Movimentação ; Quantidade ; Preço Unitário \n2026-11-01;PETR4;Compra;10;38,50\n';
    const parsed = parseCsv(csv, 1000);
    expect(parsed.delimiter).toBe(';');
    expect(parsed.headers).toEqual(['Data', 'Ativo', 'Movimentação', 'Quantidade', 'Preço Unitário']);
    const { mapping, missing } = mapHeaders(parsed.headers);
    expect(missing).toEqual([]);
    expect(mapping.operation).toBe(2);
    expect(mapping.unit_price).toBe(4);
  });

  // Test F: Whitespace interno dentro de palavra válida é preservado na semântica
  it('F: preserves inner whitespace in multi-word column names', () => {
    const csv = '  Preço Unitário  ,  Código de Negociação  ,  Data do Negócio  \n38.50,PETR4,2026-11-01\n';
    const parsed = parseCsv(csv, 1000);
    // Outer whitespace is trimmed, but inner whitespace remains
    expect(parsed.headers[0]).toBe('Preço Unitário');
    expect(parsed.headers[1]).toBe('Código de Negociação');
    expect(parsed.headers[2]).toBe('Data do Negócio');
    const { mapping } = mapHeaders(parsed.headers);
    expect(mapping.unit_price).toBe(0);
    expect(mapping.ticker).toBe(1);
    expect(mapping.date).toBe(2);
  });

  // Test INC-002: Replay exato da fixture sanitizada do incidente de campo (Gate H)
  it('INC-002: reproduces and resolves field incident fixture without manual edits', () => {
    const fixture = [
      ' Data ; Ativo ; Operação ; Quantidade ; Preço ',
      '2026-11-01;PETR4;Compra;10;38,50',
    ].join('\n');

    const parsed = parseCsv(fixture, 1000);
    expect(parsed.delimiter).toBe(';');
    expect(parsed.headers).toEqual(['Data', 'Ativo', 'Operação', 'Quantidade', 'Preço']);
    const { mapping, missing } = mapHeaders(parsed.headers);
    expect(missing).toEqual([]);

    const candidate = normalizeRow(createRow(parsed.rows[0]!, mapping), mapping, OPTIONS);
    expect(candidate.status).toBe('READY');
    expect(candidate.ticker).toBe('PETR4');
    expect(candidate.operation).toBe('BUY');
    expect(candidate.quantity).toBe('10');
    expect(candidate.unitPrice).toBe('38.50');
  });
});
