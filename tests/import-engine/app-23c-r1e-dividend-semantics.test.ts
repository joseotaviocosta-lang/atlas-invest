import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseAvenueStatement } from '@atlas/import-engine';

const FIXTURES_DIR = path.resolve(__dirname, 'fixtures/avenue');
const REAL_SAMPLES_DIR = path.resolve(__dirname, '../../private-samples/avenue');

describe('PROJECT ATLAS — APP-23C-R1E: Avenue Statement Dividend Semantics (PILOT-014)', () => {
  const statementFixture = fs.readFileSync(
    path.join(FIXTURES_DIR, 'monthly-statement.txt'),
    'utf8',
  );

  it('populates explicit withholding and netAmount on dividend candidates', () => {
    const parsed = parseAvenueStatement(statementFixture);
    expect(parsed.candidates).toHaveLength(1);
    const div = parsed.candidates[0]!;

    expect(div.operation).toBe('DIVIDEND');
    expect(div.ticker).toBe('CRM');
    expect(div.tradeDate).toBe('2026-09-10');
    expect(div.currency).toBe('USD');

    // Economic amounts
    expect(div.amount).toBe('0.40'); // Gross
    expect(div.taxes).toBe('0.12'); // Retention
    expect(div.withholding).toBe('0.12');
    expect(div.netAmount).toBe('0.28');

    // Not applicable fields for dividend
    expect(div.quantity).toBe('0');
    expect(div.unitPrice).toBe('0');
  });

  const realStatementPath = path.join(REAL_SAMPLES_DIR, 'Stmt_20261031.pdf');
  if (fs.existsSync(realStatementPath)) {
    it('real Stmt_20261031.pdf extracts CRM dividend with exact gross, withholding, and net', () => {
      const buf = fs.readFileSync(realStatementPath);
      const parsed = parseAvenueStatement(buf);

      const div = parsed.candidates.find((c) => c.ticker === 'CRM' && c.operation === 'DIVIDEND');
      expect(div).toBeDefined();
      expect(div!.tradeDate).toBe('2026-09-10');
      expect(div!.amount).toBe('0.40');
      expect(div!.taxes).toBe('0.12');
      expect(div!.withholding).toBe('0.12');
      expect(div!.netAmount).toBe('0.28');
      expect(div!.currency).toBe('USD');
    });
  }
});
