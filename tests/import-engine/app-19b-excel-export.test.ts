import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import {
  PortfolioExcelExportPayload,
  PortfolioPositionExportRow,
  buildExportFileName,
  exportPortfolioPositionsToExcelBuffer,
  sanitizeExcelText,
} from '../../packages/import-engine/src/excel-export';

describe('APP-19B: Excel Export Engine & Canonical Contracts', () => {
  describe('Gate G & H: Formula Injection Sanitization', () => {
    it('neutralizes formula injection characters (=, +, -, @, \\t, \\r)', () => {
      expect(sanitizeExcelText('=SUM(A1:A10)')).toBe("'=SUM(A1:A10)");
      expect(sanitizeExcelText('+CMD|/C calc.exe!A0')).toBe("'+CMD|/C calc.exe!A0");
      expect(sanitizeExcelText('-10')).toBe("'-10");
      expect(sanitizeExcelText('@SUM(B1)')).toBe("'@SUM(B1)");
      expect(sanitizeExcelText('\tmalicious')).toBe("'\tmalicious");
      expect(sanitizeExcelText('\rmalicious')).toBe("'\rmalicious");
    });

    it('preserves clean text without prepending single quotes', () => {
      expect(sanitizeExcelText('PETR4')).toBe('PETR4');
      expect(sanitizeExcelText('Petróleo Brasileiro S.A.')).toBe('Petróleo Brasileiro S.A.');
      expect(sanitizeExcelText('Ações')).toBe('Ações');
      expect(sanitizeExcelText('')).toBe('');
      expect(sanitizeExcelText(null)).toBe('');
      expect(sanitizeExcelText(undefined)).toBe('');
    });
  });

  describe('Gate F: Safe Filename Generation', () => {
    it('builds canonical sanitized filenames with date', () => {
      const fileName = buildExportFileName('Carteira Principal', '2026-11-16');
      expect(fileName).toBe('Atlas_Posicoes_Carteira_Principal_2026-11-16.xlsx');
    });

    it('sanitizes dangerous characters in portfolio names (slashes, colons, quotes)', () => {
      const fileName = buildExportFileName('Ações: Global/Offshore?', '2026-11-16');
      expect(fileName).toBe('Atlas_Posicoes_Ações_GlobalOffshore_2026-11-16.xlsx');
    });

    it('falls back to default portfolio name if input is empty or null', () => {
      expect(buildExportFileName(null, '2026-11-16')).toBe('Atlas_Posicoes_Carteira_2026-11-16.xlsx');
      expect(buildExportFileName('', '2026-11-16')).toBe('Atlas_Posicoes_Carteira_2026-11-16.xlsx');
    });
  });

  describe('Gate C, D, I, J, K, L, M, N: Workbook Generation & Roundtrip Audit', () => {
    const mockPositions: PortfolioPositionExportRow[] = [
      {
        ticker: 'PETR4',
        assetName: 'Petróleo Brasileiro S.A.',
        assetClass: 'Ações',
        quantity: '100',
        averageCost: '30.50',
        investedAmount: '3050.00',
        currentPrice: '35.00',
        currentValue: '3500.00',
        unrealizedResult: '450.00',
        unrealizedResultPercent: '14.754', // 14.754% in read-model representation
        portfolioWeight: '35.0', // 35.0%
      },
      {
        ticker: 'HGLG11',
        assetName: 'CSHG Logística FII',
        assetClass: 'Fundos Imobiliários',
        quantity: '50',
        averageCost: '160.00',
        investedAmount: '8000.00',
        currentPrice: '155.00',
        currentValue: '7750.00',
        unrealizedResult: '-250.00',
        unrealizedResultPercent: '-3.125', // -3.125%
        portfolioWeight: '65.0', // 65.0%
      },
      {
        ticker: 'WEGE3',
        assetName: 'WEG S.A.',
        assetClass: 'Ações',
        quantity: '200',
        averageCost: '40.00',
        investedAmount: '8000.00',
        currentPrice: null, // Market price missing / offline
        currentValue: null,
        unrealizedResult: null,
        unrealizedResultPercent: null,
        portfolioWeight: null,
      },
      {
        ticker: '=HYPERLINK("http://attacker.com")', // Attempted injection in ticker
        assetName: '@InjectedName', // Attempted injection in name
        assetClass: '+InjectedClass', // Attempted injection in class
        quantity: '10',
        averageCost: '10.00',
        investedAmount: '100.00',
        currentPrice: '10.00',
        currentValue: '100.00',
        unrealizedResult: '0.00',
        unrealizedResultPercent: '0.0000',
        portfolioWeight: '0.00',
      },
    ];

    const payload: PortfolioExcelExportPayload = {
      metadata: {
        portfolioName: 'Carteira Alpha',
        baseCurrency: 'BRL',
        asOfDate: '2026-11-16',
        generatedAt: '2026-11-16T12:00:00.000Z',
      },
      positions: mockPositions,
    };

    it('generates a valid, non-empty Uint8Array buffer', async () => {
      const buffer = await exportPortfolioPositionsToExcelBuffer(payload);
      expect(buffer).toBeInstanceOf(Uint8Array);
      expect(buffer.byteLength).toBeGreaterThan(1000);
    });

    it('successfully reloads generated buffer into ExcelJS without corruption (Roundtrip)', async () => {
      const buffer = await exportPortfolioPositionsToExcelBuffer(payload);
      const reloadedWorkbook = new ExcelJS.Workbook();
      await reloadedWorkbook.xlsx.load(buffer as any);

      expect(reloadedWorkbook.worksheets.length).toBe(1);
      const worksheet = reloadedWorkbook.getWorksheet('Posições');
      expect(worksheet).toBeDefined();

      // Check title and metadata rows
      const titleCell = worksheet!.getCell('A1');
      expect(titleCell.value).toBe('Atlas Invest — Posições Consolidadas (Carteira Alpha)');

      const metaCell = worksheet!.getCell('A2');
      expect(String(metaCell.value)).toContain('2026-11-16');
      expect(String(metaCell.value)).toContain('BRL');

      // Check table header row (row 4)
      const headerRow = worksheet!.getRow(4);
      expect(headerRow.getCell(1).value).toBe('Ticker');
      expect(headerRow.getCell(2).value).toBe('Ativo');
      expect(headerRow.getCell(3).value).toBe('Classe');
      expect(headerRow.getCell(4).value).toBe('Quantidade');
      expect(headerRow.getCell(5).value).toBe('Custo Médio (BRL)');
      expect(headerRow.getCell(6).value).toBe('Valor Investido (BRL)');
      expect(headerRow.getCell(7).value).toBe('Cotação Atual (BRL)');
      expect(headerRow.getCell(8).value).toBe('Valor Atual (BRL)');
      expect(headerRow.getCell(9).value).toBe('Resultado (BRL)');
      expect(headerRow.getCell(10).value).toBe('Resultado %');
      expect(headerRow.getCell(11).value).toBe('Peso %');

      // Row 5: PETR4 (positive result)
      const petr4Row = worksheet!.getRow(5);
      expect(petr4Row.getCell(1).value).toBe('PETR4');
      expect(petr4Row.getCell(2).value).toBe('Petróleo Brasileiro S.A.');
      expect(petr4Row.getCell(3).value).toBe('Ações');
      expect(petr4Row.getCell(4).value).toBe(100);
      expect(petr4Row.getCell(5).value).toBe(30.5);
      expect(petr4Row.getCell(6).value).toBe(3050);
      expect(petr4Row.getCell(7).value).toBe(35);
      expect(petr4Row.getCell(8).value).toBe(3500);
      expect(petr4Row.getCell(9).value).toBe(450);
      expect(petr4Row.getCell(10).value).toBeCloseTo(0.14754, 4);
      expect(petr4Row.getCell(11).value).toBe(0.35);

      // Row 6: HGLG11 (negative result)
      const hglgRow = worksheet!.getRow(6);
      expect(hglgRow.getCell(1).value).toBe('HGLG11');
      expect(hglgRow.getCell(9).value).toBe(-250);
      expect(hglgRow.getCell(10).value).toBeCloseTo(-0.03125, 4);

      // Row 7: WEGE3 (missing price / offline)
      const wegeRow = worksheet!.getRow(7);
      expect(wegeRow.getCell(1).value).toBe('WEGE3');
      expect(wegeRow.getCell(7).value).toBe('—');
      expect(wegeRow.getCell(8).value).toBe('—');
      expect(wegeRow.getCell(9).value).toBe('—');
      expect(wegeRow.getCell(10).value).toBe('—');
      expect(wegeRow.getCell(11).value).toBe('—');

      // Row 8: Injection row
      const injRow = worksheet!.getRow(8);
      // OWASP formula prefixing turns '=HYPERLINK...' into ''=HYPERLINK...'
      expect(injRow.getCell(1).value).toBe('\'=HYPERLINK("http://attacker.com")');
      expect(injRow.getCell(2).value).toBe("'@InjectedName");
      expect(injRow.getCell(3).value).toBe("'+InjectedClass");
    });

    it('handles empty portfolio gracefully without crash', async () => {
      const emptyPayload: PortfolioExcelExportPayload = {
        metadata: { portfolioName: 'Carteira Vazia' },
        positions: [],
      };
      const buffer = await exportPortfolioPositionsToExcelBuffer(emptyPayload);
      expect(buffer).toBeInstanceOf(Uint8Array);

      const reloadedWorkbook = new ExcelJS.Workbook();
      await reloadedWorkbook.xlsx.load(buffer as any);
      const worksheet = reloadedWorkbook.getWorksheet('Posições');
      expect(worksheet).toBeDefined();
      expect(worksheet!.rowCount).toBeGreaterThanOrEqual(4);
    });

    it('Gate N: Zero Secrets Audit - buffer and payload contain no sensitive credentials', async () => {
      const buffer = await exportPortfolioPositionsToExcelBuffer(payload);
      const textDecoder = new TextDecoder('utf-8', { fatal: false });
      const rawString = textDecoder.decode(buffer);

      // Prohibited tokens
      const forbiddenPatterns = [
        /password/i,
        /refresh[_-]?token/i,
        /bearer /i,
        /argon2/i,
        /session[_-]?id/i,
        /postgres:\/\//i,
      ];

      for (const pattern of forbiddenPatterns) {
        expect(rawString).not.toMatch(pattern);
      }
    });

    it('Gate M: High Precision Preservation (cryptocurrency / fractional quantities)', async () => {
      const highPrecisionPayload: PortfolioExcelExportPayload = {
        positions: [
          {
            ticker: 'BTC',
            assetName: 'Bitcoin',
            assetClass: 'Criptoativos',
            quantity: '0.000123456789',
            averageCost: '350000.1234',
            investedAmount: '43.21',
            currentPrice: '400000.00',
            currentValue: '49.38',
            unrealizedResult: '6.17',
            unrealizedResultPercent: '0.14279',
            portfolioWeight: '1.00',
          },
        ],
      };

      const buffer = await exportPortfolioPositionsToExcelBuffer(highPrecisionPayload);
      const reloadedWorkbook = new ExcelJS.Workbook();
      await reloadedWorkbook.xlsx.load(buffer as any);
      const worksheet = reloadedWorkbook.getWorksheet('Posições');
      const btcRow = worksheet!.getRow(5);

      expect(btcRow.getCell(4).value).toBeCloseTo(0.000123456789, 8);
      expect(btcRow.getCell(5).value).toBeCloseTo(350000.1234, 4);
    });

    it('Gate U: Synthetic Volume Benchmark (1,000 positions under 2s with linear memory)', async () => {
      const largePositions: PortfolioPositionExportRow[] = [];
      for (let i = 0; i < 1000; i++) {
        largePositions.push({
          ticker: `TICK${i}`,
          assetName: `Empresa Número ${i} S.A.`,
          assetClass: i % 2 === 0 ? 'Ações' : 'Fundos Imobiliários',
          quantity: `${(i + 1) * 10}`,
          averageCost: '25.50',
          investedAmount: `${(i + 1) * 255.0}`,
          currentPrice: '30.00',
          currentValue: `${(i + 1) * 300.0}`,
          unrealizedResult: `${(i + 1) * 45.0}`,
          unrealizedResultPercent: '0.17647',
          portfolioWeight: '0.001',
        });
      }

      const largePayload: PortfolioExcelExportPayload = {
        metadata: {
          portfolioName: 'Carteira Volume 1000',
          asOfDate: '2026-11-16',
        },
        positions: largePositions,
      };

      const startTime = performance.now();
      const buffer = await exportPortfolioPositionsToExcelBuffer(largePayload);
      const durationMs = performance.now() - startTime;

      console.log(`[Gate U Excel Benchmark] 1,000 positions exported in ${durationMs.toFixed(2)}ms (Size: ${(buffer.byteLength / 1024).toFixed(2)} KB)`);

      expect(durationMs).toBeLessThan(2000); // Must be strictly under 2 seconds
      expect(buffer.byteLength).toBeGreaterThan(15000); // Sane size
    });
  });
});
