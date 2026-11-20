import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  detectAvenueLayout,
  parseAvenueStatement,
  parseAvenueTradeConfirmation,
  toCivilDate,
} from '@atlas/import-engine';
import { Money } from '@atlas/domain';

const FIXTURES_DIR = path.resolve(__dirname, 'fixtures/avenue');
const REAL_SAMPLES_DIR = path.resolve(__dirname, '../../private-samples/avenue');

describe('PROJECT ATLAS — APP-23C-R1: Avenue Real Document Discovery & Adapter', () => {
  const confirmationFixture = fs.readFileSync(
    path.join(FIXTURES_DIR, 'trade-confirmation.txt'),
    'utf8',
  );
  const statementFixture = fs.readFileSync(
    path.join(FIXTURES_DIR, 'monthly-statement.txt'),
    'utf8',
  );

  // -------------------------------------------------------------------------
  // Gate A: Layout Detection & Fingerprinting
  // -------------------------------------------------------------------------
  describe('Gate A: Layout Detection & Structural Fingerprinting', () => {
    it('detects AVENUE_TRADE_CONFIRMATION from fixture with HIGH confidence', () => {
      const result = detectAvenueLayout(confirmationFixture, 'Doc_Confirmation.pdf');
      expect(result.isAvenue).toBe(true);
      expect(result.layout).toBe('AVENUE_TRADE_CONFIRMATION');
      expect(result.confidence).toBe('HIGH');
      expect(result.isSupported).toBe(true);
      expect(result.detectedName).toContain('Transaction Confirmation');
    });

    it('detects AVENUE_INVESTMENT_STATEMENT from fixture with HIGH confidence', () => {
      const result = detectAvenueLayout(statementFixture, 'Stmt_20261031.pdf');
      expect(result.isAvenue).toBe(true);
      expect(result.layout).toBe('AVENUE_INVESTMENT_STATEMENT');
      expect(result.confidence).toBe('HIGH');
      expect(result.isSupported).toBe(true);
      expect(result.detectedName).toContain('Investment Account Statement');
    });

    it('rejects unsupported documents fail-closed as UNKNOWN', () => {
      const result = detectAvenueLayout('Random generic content without markers', 'doc.pdf');
      expect(result.isAvenue).toBe(false);
      expect(result.layout).toBe('UNKNOWN');
      expect(result.confidence).toBe('LOW');
      expect(result.isSupported).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // Gate B: Trade Confirmation Parsing & Invariants
  // -------------------------------------------------------------------------
  describe('Gate B: Trade Confirmation Parser & Invariants', () => {
    it('extracts trade details, fractional shares, and CUSIP metadata', () => {
      const parsed = parseAvenueTradeConfirmation(confirmationFixture);

      expect(parsed.accountNumber).toBe('6AU-99999');
      expect(parsed.clearingBroker).toBe('Apex Clearing Corporation');
      expect(parsed.office).toBe('AVENUE SECURITIES LLC');
      expect(parsed.candidates).toHaveLength(1);

      const candidate = parsed.candidates[0]!;
      expect(candidate.operation).toBe('BUY');
      expect(candidate.rawOperation).toBe('B');
      expect(candidate.ticker).toBe('STNE');
      expect(candidate.tradeDate).toBe('2026-08-14');
      expect(candidate.settlementDate).toBe('2026-08-17');
      expect(candidate.quantity).toBe('2.53778');
      expect(candidate.unitPrice).toBe('9.5477000');
      expect(candidate.fees).toBe('0.00');
      expect(candidate.currency).toBe('USD');
      expect(candidate.accountLabel).toBe('6AU-99999');
      expect(candidate.normalizedInstitution).toBe('AVENUE');
      expect(candidate.externalId).toBe('AVA0817');
      expect(candidate.notes).toContain('CUSIP: G85158106');
      expect(candidate.notes).toContain('STONECO LTD');

      // Fail-closed missing exchange: must NOT guess NASDAQ or NYSE
      expect(candidate.status).toBe('NEEDS_REVIEW');
      expect(candidate.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: 'UNKNOWN_EXCHANGE',
            field: 'exchange',
          }),
        ]),
      );
    });

    it('enforces civil date conversion for US format MM/DD/YY', () => {
      expect(toCivilDate('08/14/26')).toBe('2026-08-14');
      expect(toCivilDate('08/17/26')).toBe('2026-08-17');
      expect(toCivilDate('09/10/2026')).toBe('2026-09-10');
      expect(toCivilDate('invalid-date')).toBeNull();
    });
  });

  // -------------------------------------------------------------------------
  // Gate C: Monthly Investment Statement Parsing & Invariants
  // -------------------------------------------------------------------------
  describe('Gate C: Monthly Investment Statement Parser & Invariants', () => {
    it('extracts summary totals and account number from statement', () => {
      const parsed = parseAvenueStatement(statementFixture);

      expect(parsed.accountNumber).toBe('012345678');
      expect(parsed.summaryTotals.totalCash).toBe('1.67');
      expect(parsed.summaryTotals.netAccountBalance).toBe('1.67');
      expect(parsed.summaryTotals.securitiesValue).toBe('1997.01');
      expect(parsed.summaryTotals.taxableDividends).toBe('0.40');
      expect(parsed.summaryTotals.nonResidentTaxPaid).toBe('0.12');
    });

    it('positions snapshot and cash snapshots are NOT converted into transactions', () => {
      const parsed = parseAvenueStatement(statementFixture);

      // Positions extracted as snapshots for reconciliation
      expect(parsed.positions.length).toBeGreaterThanOrEqual(3);
      const tickers = parsed.positions.map((p) => p.ticker);
      expect(tickers).toContain('XP');
      expect(tickers).toContain('CRM');
      expect(tickers).toContain('STNE');

      // Cash extracted as snapshot
      expect(parsed.cashSnapshots.length).toBeGreaterThan(0);
      expect(parsed.cashSnapshots[0]!.amount).toBe('1.67');

      // Crucial: None of the position snapshots become BUY trades!
      const buyTrades = parsed.candidates.filter((c) => c.operation === 'BUY');
      expect(buyTrades).toHaveLength(0);

      // Crucial: None of the cash snapshots become DEPOSIT transactions!
      const cashDeposits = parsed.candidates.filter((c) => c.operation === 'DEPOSIT');
      expect(cashDeposits).toHaveLength(0);
    });

    it('pairs dividend credit and foreign tax withholding into a single DIVIDEND candidate', () => {
      const parsed = parseAvenueStatement(statementFixture);

      // Only the paired dividend appears in candidates
      expect(parsed.candidates).toHaveLength(1);
      const div = parsed.candidates[0]!;

      expect(div.operation).toBe('DIVIDEND');
      expect(div.tradeDate).toBe('2026-09-10');
      expect(div.ticker).toBe('CRM');
      expect(div.amount).toBe('0.40');
      expect(div.taxes).toBe('0.12');
      expect(div.currency).toBe('USD');
      expect(div.accountLabel).toBe('012345678');
      expect(div.notes).toContain('Net: 0.28 USD');
      expect(div.notes).toContain('Retenção: 0.12 USD (FOREIGN_WITHHOLDING)');

      // Foreign withholding is FOREIGN_WITHHOLDING, never Brazilian IRRF
      expect(div.notes).not.toContain('IRRF');
      expect(JSON.stringify(div)).not.toMatch(/irrf|IRRF/);

      // Unknown exchange fail-closed
      expect(div.status).toBe('NEEDS_REVIEW');
      expect(div.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: 'UNKNOWN_EXCHANGE',
          }),
        ]),
      );
    });

    it('computes net dividend amount with domain Money (zero float)', () => {
      const gross = Money.from('0.40', 'USD');
      const withholding = Money.from('0.12', 'USD');
      const net = gross.subtract(withholding);

      expect(net.amount).toBe('0.28');
      expect(net.currency).toBe('USD');
    });
  });

  // -------------------------------------------------------------------------
  // Gate D: Account Identifier Duality
  // -------------------------------------------------------------------------
  describe('Gate D: Account Identifier Duality', () => {
    it('confirmation yields clearing account (6AU-...) and statement yields introducing account (digits)', () => {
      const conf = parseAvenueTradeConfirmation(confirmationFixture);
      const stmt = parseAvenueStatement(statementFixture);

      expect(conf.accountNumber).toMatch(/^6AU-/);
      expect(stmt.accountNumber).toMatch(/^\d+$/);
    });
  });

  // -------------------------------------------------------------------------
  // Gate E: Real Document Discovery Validation (Local Sandbox)
  // -------------------------------------------------------------------------
  describe('Gate E: Real Document Discovery Validation (Local Sandbox)', () => {
    const hasRealSamples = fs.existsSync(REAL_SAMPLES_DIR);

    it.skipIf(!hasRealSamples)(
      'extracts and parses real Avenue Trade Confirmation PDF if present locally',
      () => {
        const files = fs.readdirSync(REAL_SAMPLES_DIR);
        const confFile = files.find((f) => f.includes('CONFIRMATION') && f.endsWith('.pdf'));
        if (!confFile) return;

        const buf = fs.readFileSync(path.join(REAL_SAMPLES_DIR, confFile));
        const detect = detectAvenueLayout(buf, confFile);
        expect(detect.isAvenue).toBe(true);
        expect(detect.layout).toBe('AVENUE_TRADE_CONFIRMATION');

        const parsed = parseAvenueTradeConfirmation(buf);
        expect(parsed.accountNumber).toContain('6AU-');
        expect(parsed.candidates.length).toBeGreaterThan(0);
        expect(parsed.candidates[0]!.ticker).toBe('STNE');
        expect(parsed.candidates[0]!.operation).toBe('BUY');
        expect(parsed.candidates[0]!.currency).toBe('USD');
        expect(parsed.candidates[0]!.externalId).toBe('AVA0817');
      },
    );

    it.skipIf(!hasRealSamples)(
      'extracts and parses real Avenue Monthly Statement PDF if present locally',
      () => {
        const files = fs.readdirSync(REAL_SAMPLES_DIR);
        const stmtFile = files.find((f) => f.startsWith('Stmt_') && f.endsWith('.pdf'));
        if (!stmtFile) return;

        const buf = fs.readFileSync(path.join(REAL_SAMPLES_DIR, stmtFile));
        const detect = detectAvenueLayout(buf, stmtFile);
        expect(detect.isAvenue).toBe(true);
        expect(detect.layout).toBe('AVENUE_INVESTMENT_STATEMENT');

        const parsed = parseAvenueStatement(buf);
        expect(parsed.accountNumber).toBe('025847080');
        expect(parsed.summaryTotals.taxableDividends).toBe('0.40');
        expect(parsed.summaryTotals.nonResidentTaxPaid).toBe('0.12');
        expect(parsed.positions).toHaveLength(7);
        expect(parsed.candidates).toHaveLength(1);
        expect(parsed.candidates[0]!.ticker).toBe('CRM');
        expect(parsed.candidates[0]!.amount).toBe('0.40');
        expect(parsed.candidates[0]!.taxes).toBe('0.12');
      },
    );
  });
});
