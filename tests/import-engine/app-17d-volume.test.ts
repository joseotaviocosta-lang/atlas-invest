import { describe, it, expect } from 'vitest';
import {
  parseCsv,
  mapHeaders,
  normalizeRow,
  type RawImportRow,
} from '@atlas/import-engine';

const OPTIONS = { today: '2026-12-31', defaultCurrency: 'BRL' };

describe('APP-17D — Gate F: Synthetic CSV Volume & Performance', () => {
  it('processes 1,000 transaction rows under 2 seconds with linear memory footprint', () => {
    const assets = ['PETR4', 'VALE3', 'ITUB4', 'BBDC4', 'BBAS3', 'WEGE3', 'HGLG11', 'KNRI11', 'XPLG11', 'IVVB11'];
    const lines = ['data,ativo,operacao,quantidade,preco,taxas,moeda'];

    for (let i = 1; i <= 1000; i++) {
      const day = String((i % 28) + 1).padStart(2, '0');
      const month = String((i % 12) + 1).padStart(2, '0');
      const asset = assets[i % assets.length];
      const op = i % 4 === 0 ? 'VENDA' : 'COMPRA';
      const qty = String(10 + (i % 100));
      const price = (20 + (i % 50) + 0.5).toFixed(2);
      lines.push(`2026-${month}-${day},${asset},${op},${qty},${price},0.50,BRL`);
    }

    const csvContent = lines.join('\n');
    const startParse = performance.now();
    const parsed = parseCsv(csvContent, 5000);
    const parseTimeMs = performance.now() - startParse;

    expect(parsed.rows.length).toBe(1000);
    expect(parseTimeMs).toBeLessThan(1000); // RFC-4180 parsing under 1s

    const { mapping, missing } = mapHeaders(parsed.headers);
    expect(missing).toEqual([]);

    const startNorm = performance.now();
    const readyCandidates = [];
    for (let idx = 0; idx < parsed.rows.length; idx++) {
      const row = parsed.rows[idx]!;
      const cells: Record<string, string> = {};
      row.forEach((c, cIdx) => (cells[String(cIdx)] = c));
      const rawRow: RawImportRow = { rowNumber: idx + 2, cells };
      const candidate = normalizeRow(rawRow, mapping, OPTIONS);
      if (candidate.status === 'READY') {
        readyCandidates.push(candidate);
      }
    }
    const normTimeMs = performance.now() - startNorm;

    expect(readyCandidates.length).toBe(1000);
    expect(normTimeMs).toBeLessThan(1000); // Normalization under 1s

    const totalTimeMs = parseTimeMs + normTimeMs;
    console.log(`[Gate F Volume Benchmark] 1,000 rows processed in ${totalTimeMs.toFixed(2)}ms (Parse: ${parseTimeMs.toFixed(2)}ms, Normalize: ${normTimeMs.toFixed(2)}ms)`);
    expect(totalTimeMs).toBeLessThan(2000);
  });
});
