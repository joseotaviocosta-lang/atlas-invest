import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import {
  exportPortfolioMultiSheetToExcelBuffer,
  exportPortfolioPositionsToExcelBuffer,
  formatIncomeTypeLabel,
  formatOperationTypeLabel,
  formatIsoDateToBr,
  sanitizeExcelText,
  sortIncomesDeterministically,
  sortTransactionsDeterministically,
  type PortfolioExcelExportPayload,
  type PortfolioPositionExportRow,
  type PortfolioIncomeExportRow,
  type PortfolioTransactionExportRow,
} from '../../packages/import-engine/src/excel-export';

describe('PROJECT ATLAS — APP-20C: Multi-Sheet Excel Engine (Posições, Proventos & Movimentações)', () => {
  const samplePositions: PortfolioPositionExportRow[] = [
    {
      ticker: 'PETR4',
      assetName: 'Petróleo Brasileiro S.A. Petrobras',
      assetClass: 'Ações',
      quantity: '100',
      averageCost: '30.00',
      investedAmount: '3000.00',
      currentPrice: '38.50',
      currentValue: '3850.00',
      unrealizedResult: '850.00',
      unrealizedResultPercent: '28.33',
      portfolioWeight: '50.00',
    },
    {
      ticker: 'HGLG11',
      assetName: 'CSHG Logística FII',
      assetClass: 'FII',
      quantity: '20',
      averageCost: '160.00',
      investedAmount: '3200.00',
      currentPrice: '165.00',
      currentValue: '3300.00',
      unrealizedResult: '100.00',
      unrealizedResultPercent: '3.125',
      portfolioWeight: '50.00',
    },
  ];

  const sampleIncomes: PortfolioIncomeExportRow[] = [
    {
      date: '2026-04-15',
      ticker: 'PETR4',
      incomeType: 'DIVIDEND',
      grossAmount: '120.00',
      withholdingTax: null,
      netAmount: '120.00',
      institution: 'XP Investimentos',
    },
    {
      date: '2026-05-20',
      ticker: 'PETR4',
      incomeType: 'JCP',
      grossAmount: '200.00',
      withholdingTax: '30.00',
      netAmount: '170.00',
      institution: 'XP Investimentos',
    },
    {
      date: '2026-03-14',
      ticker: 'HGLG11',
      incomeType: 'FII_INCOME',
      grossAmount: '22.00',
      withholdingTax: '0.00',
      netAmount: '22.00',
      institution: 'NuInvest Custódia & Distribuidora',
    },
  ];

  const sampleTransactions: PortfolioTransactionExportRow[] = [
    {
      tradeDate: '2026-01-15',
      ticker: 'PETR4',
      operation: 'BUY',
      quantity: '100',
      unitPrice: '30.00',
      totalAmount: '3000.00',
      fees: '5.20',
      institution: 'XP Investimentos',
      createdAt: '2026-01-15T10:00:00.000Z',
      sortKey: 'tx-1',
    },
    {
      tradeDate: '2026-02-10',
      ticker: 'HGLG11',
      operation: 'BUY',
      quantity: '20',
      unitPrice: '160.00',
      totalAmount: '3200.00',
      fees: '0.00',
      institution: 'NuInvest Custódia & Distribuidora',
      createdAt: '2026-02-10T14:30:00.000Z',
      sortKey: 'tx-2',
    },
    {
      tradeDate: '2026-03-01',
      ticker: 'VALE3',
      operation: 'SELL',
      quantity: '50',
      unitPrice: '62.00',
      totalAmount: '3100.00',
      fees: '6.50',
      institution: 'XP Investimentos',
      createdAt: '2026-03-01T11:15:00.000Z',
      sortKey: 'tx-3',
    },
  ];

  const fullPayload: PortfolioExcelExportPayload = {
    metadata: {
      portfolioName: 'Carteira Consolidada 2026',
      baseCurrency: 'BRL',
      asOfDate: '2026-11-16',
      generatedAt: '2026-11-16T14:00:00.000Z',
      exportFormatVersion: 2,
    },
    positions: samplePositions,
    incomes: sampleIncomes,
    transactions: sampleTransactions,
  };

  describe('1. Formatting and Label Helpers', () => {
    it('formats income types to canonical Portuguese presentation labels', () => {
      expect(formatIncomeTypeLabel('DIVIDEND')).toBe('Dividendos');
      expect(formatIncomeTypeLabel('JCP')).toBe('Juros s/ Capital Próprio');
      expect(formatIncomeTypeLabel('FII_INCOME')).toBe('Rendimento de FII');
      expect(formatIncomeTypeLabel(null)).toBe('Outros Proventos');
      expect(formatIncomeTypeLabel('CUSTOM')).toBe('CUSTOM');
    });

    it('formats transaction operations to canonical Portuguese labels', () => {
      expect(formatOperationTypeLabel('BUY')).toBe('Compra');
      expect(formatOperationTypeLabel('SELL')).toBe('Venda');
      expect(formatOperationTypeLabel('SPLIT')).toBe('Desdobramento');
      expect(formatOperationTypeLabel('REVERSE_SPLIT')).toBe('Grupamento');
      expect(formatOperationTypeLabel('BONUS')).toBe('Bonificação');
      expect(formatOperationTypeLabel('AMORTIZATION')).toBe('Amortização');
      expect(formatOperationTypeLabel('TRANSFER_IN')).toBe('Transferência (Entrada)');
      expect(formatOperationTypeLabel('TRANSFER_OUT')).toBe('Transferência (Saída)');
    });

    it('formats dates into Brazilian dd/mm/yyyy pattern in a strictly timezone-safe way', () => {
      expect(formatIsoDateToBr('2026-01-01')).toBe('01/01/2026');
      expect(formatIsoDateToBr('2026-12-31T23:59:59.000Z')).toBe('31/12/2026');
      expect(formatIsoDateToBr('2026-05-18')).toBe('18/05/2026');
      expect(formatIsoDateToBr(null)).toBe('—');
    });
  });

  describe('2. Deterministic Ordering Invariants', () => {
    it('sorts incomes deterministically by (date ASC, ticker ASC, type ASC, grossAmount ASC)', () => {
      const unsorted: PortfolioIncomeExportRow[] = [
        { date: '2026-05-20', ticker: 'PETR4', incomeType: 'JCP', grossAmount: '200.00' },
        { date: '2026-03-14', ticker: 'HGLG11', incomeType: 'FII_INCOME', grossAmount: '22.00' },
        { date: '2026-03-14', ticker: 'ALZR11', incomeType: 'FII_INCOME', grossAmount: '15.00' },
        { date: '2026-05-20', ticker: 'PETR4', incomeType: 'DIVIDEND', grossAmount: '100.00' },
      ];

      const sorted = sortIncomesDeterministically(unsorted);
      expect(sorted[0].ticker).toBe('ALZR11');
      expect(sorted[1].ticker).toBe('HGLG11');
      expect(sorted[2].incomeType).toBe('DIVIDEND');
      expect(sorted[3].incomeType).toBe('JCP');
    });

    it('sorts transactions deterministically by (tradeDate ASC, createdAt ASC, sortKey ASC)', () => {
      const unsorted: PortfolioTransactionExportRow[] = [
        { tradeDate: '2026-02-10', ticker: 'B', operation: 'BUY', quantity: '10', createdAt: '2026-02-10T15:00:00Z', sortKey: '2' },
        { tradeDate: '2026-01-15', ticker: 'A', operation: 'BUY', quantity: '50', createdAt: '2026-01-15T10:00:00Z', sortKey: '1' },
        { tradeDate: '2026-02-10', ticker: 'A', operation: 'SELL', quantity: '5', createdAt: '2026-02-10T12:00:00Z', sortKey: '3' },
      ];

      const sorted = sortTransactionsDeterministically(unsorted);
      expect(sorted[0].tradeDate).toBe('2026-01-15');
      expect(sorted[1].sortKey).toBe('3'); // Earlier createdAt on same tradeDate
      expect(sorted[2].sortKey).toBe('2');
    });
  });

  describe('3. Multi-Sheet Workbook Generation & Roundtrip', () => {
    it('generates an Excel buffer with exactly 3 worksheets in canonical order: Posições, Proventos, Movimentações', async () => {
      const buffer = await exportPortfolioMultiSheetToExcelBuffer(fullPayload);
      expect(buffer).toBeInstanceOf(Uint8Array);
      expect(buffer.byteLength).toBeGreaterThan(2000);

      const reloaded = new ExcelJS.Workbook();
      await reloaded.xlsx.load(buffer as any);

      expect(reloaded.worksheets.length).toBe(3);
      expect(reloaded.worksheets[0].name).toBe('Posições');
      expect(reloaded.worksheets[1].name).toBe('Proventos');
      expect(reloaded.worksheets[2].name).toBe('Movimentações');
    });

    it('verifies Sheet 1 (Posições) headers and values maintain complete backward compatibility', async () => {
      const buffer = await exportPortfolioMultiSheetToExcelBuffer(fullPayload);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer as any);

      const sheet = wb.getWorksheet('Posições');
      expect(sheet).toBeDefined();

      const headerRow = sheet!.getRow(4);
      expect(headerRow.getCell(1).value).toBe('Ticker');
      expect(headerRow.getCell(2).value).toBe('Ativo');
      expect(headerRow.getCell(4).value).toBe('Quantidade');
      expect(headerRow.getCell(5).value).toBe('Custo Médio (BRL)');
      expect(headerRow.getCell(6).value).toBe('Valor Investido (BRL)');
      expect(headerRow.getCell(8).value).toBe('Valor Atual (BRL)');

      const petr4Row = sheet!.getRow(5);
      expect(petr4Row.getCell(1).value).toBe('PETR4');
      expect(petr4Row.getCell(4).value).toBe(100);
      expect(petr4Row.getCell(5).value).toBe(30);
      expect(petr4Row.getCell(6).value).toBe(3000);
      expect(petr4Row.getCell(8).value).toBe(3850);
      expect(petr4Row.getCell(9).value).toBe(850);
    });

    it('verifies Sheet 2 (Proventos) headers, content and currency formatting', async () => {
      const buffer = await exportPortfolioMultiSheetToExcelBuffer(fullPayload);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer as any);

      const sheet = wb.getWorksheet('Proventos');
      expect(sheet).toBeDefined();

      const title = sheet!.getCell('A1').value;
      expect(String(title)).toContain('Atlas Invest — Proventos Recebidos');

      const headers = sheet!.getRow(4);
      expect(headers.getCell(1).value).toBe('Data');
      expect(headers.getCell(2).value).toBe('Ticker');
      expect(headers.getCell(3).value).toBe('Tipo de Provento');
      expect(headers.getCell(4).value).toBe('Valor Bruto (BRL)');
      expect(headers.getCell(5).value).toBe('IR Retido (BRL)');
      expect(headers.getCell(6).value).toBe('Valor Líquido (BRL)');
      expect(headers.getCell(7).value).toBe('Instituição / Conta');

      // Check rows (deterministic sort: HGLG11 on 2026-03-14 comes first)
      const row1 = sheet!.getRow(5);
      expect(row1.getCell(1).value).toBe('14/03/2026');
      expect(row1.getCell(2).value).toBe('HGLG11');
      expect(row1.getCell(3).value).toBe('Rendimento de FII');
      expect(row1.getCell(4).value).toBe(22);
      expect(row1.getCell(5).value).toBe(0);
      expect(row1.getCell(6).value).toBe(22);
      expect(row1.getCell(7).value).toBe('NuInvest Custódia & Distribuidora');

      // Row for JCP on 2026-05-20 with IRRF 30.00 and Net 170.00
      const jcpRow = sheet!.getRow(7);
      expect(jcpRow.getCell(1).value).toBe('20/05/2026');
      expect(jcpRow.getCell(2).value).toBe('PETR4');
      expect(jcpRow.getCell(3).value).toBe('Juros s/ Capital Próprio');
      expect(jcpRow.getCell(4).value).toBe(200);
      expect(jcpRow.getCell(5).value).toBe(30);
      expect(jcpRow.getCell(6).value).toBe(170);
    });

    it('verifies Sheet 3 (Movimentações) headers, content and operations mapping', async () => {
      const buffer = await exportPortfolioMultiSheetToExcelBuffer(fullPayload);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer as any);

      const sheet = wb.getWorksheet('Movimentações');
      expect(sheet).toBeDefined();

      const title = sheet!.getCell('A1').value;
      expect(String(title)).toContain('Atlas Invest — Extrato de Movimentações');

      const headers = sheet!.getRow(4);
      expect(headers.getCell(1).value).toBe('Data do Negócio');
      expect(headers.getCell(2).value).toBe('Ticker');
      expect(headers.getCell(3).value).toBe('Operação');
      expect(headers.getCell(4).value).toBe('Quantidade');
      expect(headers.getCell(5).value).toBe('Preço Unitário (BRL)');
      expect(headers.getCell(6).value).toBe('Valor Total (BRL)');
      expect(headers.getCell(7).value).toBe('Taxas / Custos (BRL)');
      expect(headers.getCell(8).value).toBe('Instituição / Corretora');

      // Check first sorted row (PETR4 on 2026-01-15)
      const row1 = sheet!.getRow(5);
      expect(row1.getCell(1).value).toBe('15/01/2026');
      expect(row1.getCell(2).value).toBe('PETR4');
      expect(row1.getCell(3).value).toBe('Compra');
      expect(row1.getCell(4).value).toBe(100);
      expect(row1.getCell(5).value).toBe(30);
      expect(row1.getCell(6).value).toBe(3000);
      expect(row1.getCell(7).value).toBe(5.2);
      expect(row1.getCell(8).value).toBe('XP Investimentos');

      // Check sell operation row (VALE3 on 2026-03-01)
      const row3 = sheet!.getRow(7);
      expect(row3.getCell(1).value).toBe('01/03/2026');
      expect(row3.getCell(2).value).toBe('VALE3');
      expect(row3.getCell(3).value).toBe('Venda');
      expect(row3.getCell(4).value).toBe(50);
      expect(row3.getCell(5).value).toBe(62);
      expect(row3.getCell(6).value).toBe(3100);
      expect(row3.getCell(7).value).toBe(6.5);
    });
  });

  describe('4. Formula Injection Protection Across All Sheets', () => {
    it('sanitizes formula injection triggers (=, +, -, @, \\t, \\r) in tickers, institutions and operations', async () => {
      const maliciousPayload: PortfolioExcelExportPayload = {
        metadata: { portfolioName: '=cmd|’ /C calc’!A0' },
        positions: [
          {
            ticker: '=SUM(1+1)',
            assetName: '@MALICIOUS',
            assetClass: '-DANGEROUS',
            quantity: '10',
            averageCost: '10.00',
            investedAmount: '100.00',
            currentPrice: '10.00',
            currentValue: '100.00',
            unrealizedResult: '0.00',
            unrealizedResultPercent: '0.00',
            portfolioWeight: '100.00',
          },
        ],
        incomes: [
          {
            date: '2026-01-01',
            ticker: '+INJECTION',
            incomeType: 'DIVIDEND',
            grossAmount: '50.00',
            institution: '=HYPERLINK("http://evil.com")',
          },
        ],
        transactions: [
          {
            tradeDate: '2026-01-01',
            ticker: '@TICKER_DDE',
            operation: '-COMMAND',
            quantity: '5',
            unitPrice: '10.00',
            totalAmount: '50.00',
            institution: '\tTAB_INJECTION',
          },
        ],
      };

      const buffer = await exportPortfolioMultiSheetToExcelBuffer(maliciousPayload);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer as any);

      // Sheet 1
      const pSheet = wb.getWorksheet('Posições')!;
      expect(String(pSheet.getCell('A1').value)).toContain("'=cmd");
      expect(pSheet.getRow(5).getCell(1).value).toBe("'=SUM(1+1)");
      expect(pSheet.getRow(5).getCell(2).value).toBe("'@MALICIOUS");
      expect(pSheet.getRow(5).getCell(3).value).toBe("'-DANGEROUS");

      // Sheet 2
      const iSheet = wb.getWorksheet('Proventos')!;
      expect(iSheet.getRow(5).getCell(2).value).toBe("'+INJECTION");
      expect(iSheet.getRow(5).getCell(7).value).toBe("'=HYPERLINK(\"http://evil.com\")");

      // Sheet 3
      const tSheet = wb.getWorksheet('Movimentações')!;
      expect(tSheet.getRow(5).getCell(2).value).toBe("'@TICKER_DDE");
      expect(tSheet.getRow(5).getCell(3).value).toBe("'-COMMAND");
      expect(tSheet.getRow(5).getCell(8).value).toBe("'\tTAB_INJECTION");
    });
  });

  describe('5. Handling Empty and Partial Data', () => {
    it('creates sheets with headers and zero data rows when incomes or transactions are empty arrays', async () => {
      const emptyPayload: PortfolioExcelExportPayload = {
        metadata: { portfolioName: 'Carteira Vazia' },
        positions: [],
        incomes: [],
        transactions: [],
      };

      const buffer = await exportPortfolioMultiSheetToExcelBuffer(emptyPayload);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer as any);

      expect(wb.worksheets.length).toBe(3);
      expect(wb.getWorksheet('Posições')!.rowCount).toBe(4); // Title + subtitle + blank + header
      expect(wb.getWorksheet('Proventos')!.rowCount).toBe(4);
      expect(wb.getWorksheet('Movimentações')!.rowCount).toBe(4);
    });

    it('renders honest fallback (—) for null or missing optional fields without fabricating zeroes', async () => {
      const partialPayload: PortfolioExcelExportPayload = {
        positions: [
          {
            ticker: 'UNKNOWN_COST',
            assetName: null,
            assetClass: null,
            quantity: '100',
            averageCost: null,
            investedAmount: null,
            currentPrice: null,
            currentValue: null,
            unrealizedResult: null,
            unrealizedResultPercent: null,
            portfolioWeight: null,
          },
        ],
        incomes: [
          {
            date: '2026-06-01',
            ticker: 'TEST3',
            incomeType: 'DIVIDEND',
            grossAmount: '10.00',
            withholdingTax: null,
            netAmount: null,
            institution: null,
          },
        ],
        transactions: [
          {
            tradeDate: '2026-06-01',
            ticker: 'TEST3',
            operation: 'BUY',
            quantity: '10',
            unitPrice: null,
            totalAmount: null,
            fees: null,
            institution: null,
          },
        ],
      };

      const buffer = await exportPortfolioMultiSheetToExcelBuffer(partialPayload);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer as any);

      const pRow = wb.getWorksheet('Posições')!.getRow(5);
      expect(pRow.getCell(5).value).toBe('—');
      expect(pRow.getCell(6).value).toBe('—');

      const iRow = wb.getWorksheet('Proventos')!.getRow(5);
      expect(iRow.getCell(5).value).toBe('—');
      expect(iRow.getCell(6).value).toBe('—');
      expect(iRow.getCell(7).value).toBe('—');

      const tRow = wb.getWorksheet('Movimentações')!.getRow(5);
      expect(tRow.getCell(5).value).toBe('—');
      expect(tRow.getCell(6).value).toBe('—');
      expect(tRow.getCell(7).value).toBe('—');
      expect(tRow.getCell(8).value).toBe('—');
    });
  });

  describe('6. Performance and Volume Benchmark (Gate T)', () => {
    it('exports a large multi-sheet workbook (50 positions, 500 incomes, 1,000 transactions) under 2 seconds', async () => {
      const bigPositions: PortfolioPositionExportRow[] = Array.from({ length: 50 }, (_, i) => ({
        ticker: `ASSET${i}`,
        assetName: `Ativo Sintético Número ${i}`,
        assetClass: i % 2 === 0 ? 'Ações' : 'FII',
        quantity: '100.5',
        averageCost: '25.30',
        investedAmount: '2542.65',
        currentPrice: '32.10',
        currentValue: '3226.05',
        unrealizedResult: '683.40',
        unrealizedResultPercent: '26.87',
        portfolioWeight: '2.00',
      }));

      const bigIncomes: PortfolioIncomeExportRow[] = Array.from({ length: 500 }, (_, i) => ({
        date: `2026-${String((i % 12) + 1).padStart(2, '0')}-15`,
        ticker: `ASSET${i % 50}`,
        incomeType: i % 2 === 0 ? 'DIVIDEND' : 'JCP',
        grossAmount: '45.80',
        withholdingTax: i % 2 === 0 ? '0.00' : '6.87',
        netAmount: i % 2 === 0 ? '45.80' : '38.93',
        institution: 'Corretora Nacional de Testes',
      }));

      const bigTransactions: PortfolioTransactionExportRow[] = Array.from({ length: 1000 }, (_, i) => ({
        tradeDate: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
        ticker: `ASSET${i % 50}`,
        operation: i % 3 === 0 ? 'BUY' : 'SELL',
        quantity: '25',
        unitPrice: '25.00',
        totalAmount: '625.00',
        fees: '1.25',
        institution: 'Corretora Nacional de Testes',
        createdAt: `2026-01-01T10:00:${String(i % 60).padStart(2, '0')}.000Z`,
        sortKey: `tx-${i}`,
      }));

      const start = performance.now();
      const buffer = await exportPortfolioMultiSheetToExcelBuffer({
        metadata: { portfolioName: 'Benchmark Multi-Sheet' },
        positions: bigPositions,
        incomes: bigIncomes,
        transactions: bigTransactions,
      });
      const durationMs = performance.now() - start;

      console.log(`[Gate T Multi-Sheet Benchmark] 50 positions, 500 incomes, 1,000 transactions exported in ${durationMs.toFixed(2)}ms (Size: ${(buffer.byteLength / 1024).toFixed(2)} KB)`);

      expect(durationMs).toBeLessThan(2000);
      expect(buffer.byteLength).toBeGreaterThan(50 * 1024);
    });
  });
});
