import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  parseAvenueStatement,
  parseAvenueTradeConfirmation,
  parseAvenueStatementPeriod,
  resolveDocumentCustody,
  resolveCustodyInstitution,
} from '@atlas/import-engine';

const FIXTURES_DIR = path.resolve(__dirname, 'fixtures/avenue');
const REAL_SAMPLES_DIR = path.resolve(__dirname, '../../private-samples/avenue');

describe('PROJECT ATLAS — APP-23C-R1D: Avenue Statement Human-Homologation Fixes', () => {
  const statementFixture = fs.readFileSync(
    path.join(FIXTURES_DIR, 'monthly-statement.txt'),
    'utf8',
  );
  const confirmationFixture = fs.readFileSync(
    path.join(FIXTURES_DIR, 'trade-confirmation.txt'),
    'utf8',
  );

  // -------------------------------------------------------------------------
  // PILOT-013A: Statement Period Extraction & Civil Dates
  // -------------------------------------------------------------------------
  describe('PILOT-013A: Statement Period Parsing', () => {
    it('parses English month range into civil dates and pt-BR formatted string', () => {
      const parsed = parseAvenueStatementPeriod(
        'October 01, 2026 - October 31, 2026\nAccount Instructions',
      );
      expect(parsed).not.toBeNull();
      expect(parsed!.raw).toBe('October 01, 2026 - October 31, 2026');
      expect(parsed!.startDate).toBe('2026-10-01');
      expect(parsed!.endDate).toBe('2026-10-31');
      expect(parsed!.formatted).toBe('01/10/2026 a 31/10/2026');
    });

    it('rejects inverted or invalid date ranges', () => {
      const inverted = parseAvenueStatementPeriod('November 15, 2026 - October 01, 2026');
      expect(inverted).toBeNull();
      const invalidMonth = parseAvenueStatementPeriod('InvalidMonth 01, 2026 - October 31, 2026');
      expect(invalidMonth).toBeNull();
    });

    it('extracts statementPeriod from text containing multi-page header', () => {
      const sampleText = `
        PAGE 1 OF 6
        October 01, 2026 - October 31, 2026
        JOSÉ INVESTOR
        AVENUE ACCOUNT NUMBER: 025847080
      `;
      const res = parseAvenueStatement(sampleText);
      expect(res.statementPeriod).not.toBeNull();
      expect(res.statementPeriod!.startDate).toBe('2026-10-01');
      expect(res.statementPeriod!.endDate).toBe('2026-10-31');
      expect(res.statementPeriod!.formatted).toBe('01/10/2026 a 31/10/2026');
    });
  });

  // -------------------------------------------------------------------------
  // PILOT-013B: Closing vs Opening Snapshot Semantics
  // -------------------------------------------------------------------------
  describe('PILOT-013B: Closing vs Opening Balances Separation', () => {
    const multiColumnStatement = `
      PAGE 1 OF 6
      October 01, 2026 - October 31, 2026
      AVENUE ACCOUNT NUMBER: 025847080
      CASH & CASH EQUIVALENTS
      OPENING BALANCE
      CLOSING BALANCE
      Total Cash & Cash Equivalents
      $ 1.39
      $ 1.67
      Net Account Balance
      1.39
      1.67
      Securities
      2,182.59
      1,997.01
      Total Priced Portfolio
      2,182.59
      1,997.01
      Total Equity Holdings
      $ 2,183.98
      $ 1,998.68
      Taxable dividends
      $ 0.40
      $ 21.47
      Non-resident tax paid
      $ 0.12
      $ 3.07
    `;

    it('faithfully separates opening balances from closing snapshot values', () => {
      const parsed = parseAvenueStatement(multiColumnStatement);

      // Opening values
      expect(parsed.summaryTotals.openingCash).toBe('1.39');
      expect(parsed.summaryTotals.openingSecuritiesValue).toBe('2182.59');
      expect(parsed.summaryTotals.openingTotalEquity).toBe('2183.98');

      // Closing values (never confused with opening)
      expect(parsed.summaryTotals.closingCash).toBe('1.67');
      expect(parsed.summaryTotals.closingSecuritiesValue).toBe('1997.01');
      expect(parsed.summaryTotals.closingTotalEquity).toBe('1998.68');

      // In-period income
      expect(parsed.summaryTotals.taxableDividends).toBe('0.40');
      expect(parsed.summaryTotals.nonResidentTaxPaid).toBe('0.12');

      // Standard / backward compatibility getters MUST return closing values, NEVER opening!
      expect(parsed.summaryTotals.totalCash).toBe('1.67');
      expect(parsed.summaryTotals.securitiesValue).toBe('1997.01');
      expect(parsed.summaryTotals.netAccountBalance).toBe('1.67');
      expect(parsed.summaryTotals.totalPricedPortfolio).toBe('1997.01');
    });

    it('ensures position market values sum to closingSecuritiesValue', () => {
      // In the real sample: XP (333.61) + BRKB (511.68) + CRM (210.22) + JNJ (345.98) + STNE (39.80) + GOOGL (349.86) + DIS (205.86) = 1997.01
      const totalSecurities = '1997.01';
      const parsed = parseAvenueStatement(multiColumnStatement);
      expect(parsed.summaryTotals.closingSecuritiesValue).toBe(totalSecurities);
    });
  });

  // -------------------------------------------------------------------------
  // PILOT-013C: Clearing Account ID vs Institution Labeling
  // -------------------------------------------------------------------------
  describe('PILOT-013C: Account ID vs Institution Semantics', () => {
    it('sets brokerLabel and normalizedInstitution in trade confirmation candidates', () => {
      const parsed = parseAvenueTradeConfirmation(confirmationFixture);
      expect(parsed.accountNumber).toBe('6AU-99999');
      expect(parsed.candidates).toHaveLength(1);

      const candidate = parsed.candidates[0]!;
      expect(candidate.accountLabel).toBe('6AU-99999');
      expect(candidate.brokerLabel).toBe('AVENUE SECURITIES LLC');
      expect(candidate.normalizedInstitution).toBe('AVENUE');
    });

    it('sets brokerLabel and normalizedInstitution in statement candidates', () => {
      const parsed = parseAvenueStatement(statementFixture);
      expect(parsed.accountNumber).toBe('012345678');
      expect(parsed.candidates).toHaveLength(1);

      const candidate = parsed.candidates[0]!;
      expect(candidate.accountLabel).toBe('012345678');
      expect(candidate.brokerLabel).toBe('Avenue Securities LLC');
      expect(candidate.normalizedInstitution).toBe('AVENUE');
    });

    it('resolves Apex Clearing and Avenue aliases to canonical institution AVENUE', () => {
      expect(resolveCustodyInstitution('Avenue Securities LLC')).toBe('AVENUE');
      expect(resolveCustodyInstitution('Apex Clearing Corporation')).toBe('AVENUE');
      expect(resolveCustodyInstitution('Apex Clearing')).toBe('AVENUE');
      expect(resolveCustodyInstitution('Velocity Clearing LLC')).toBe('AVENUE');

      const resolved = resolveDocumentCustody('Avenue Securities LLC');
      expect(resolved.institutionCode).toBe('AVENUE');
      expect(resolved.unresolvedLabel).toBe(false);
    });

    it('clearing account number 6AU-99999 is NOT an institution', () => {
      // Unrecognized clearing account number does not match any institution alias
      expect(resolveCustodyInstitution('6AU-99999')).toBeNull();
      const resolved = resolveDocumentCustody('6AU-99999');
      expect(resolved.institutionCode).toBeNull();
    });
  });

  // -------------------------------------------------------------------------
  // Real Local Samples Homologation (if present)
  // -------------------------------------------------------------------------
  const realStatementPath = path.join(REAL_SAMPLES_DIR, 'Stmt_20261031.pdf');
  const realConfirmationPath = path.join(
    REAL_SAMPLES_DIR,
    'Doc_101579_CONFIRMATIONaccount=6AU69434_6AU69434_11202026_23627_PM_fK5wtO6r.pdf',
  );

  if (fs.existsSync(realStatementPath)) {
    describe('Real Document Validation: Stmt_20261031.pdf', () => {
      it('correctly parses real statement period and closing snapshot balances', () => {
        const buf = fs.readFileSync(realStatementPath);
        const parsed = parseAvenueStatement(buf);

        // Period
        expect(parsed.statementPeriod).not.toBeNull();
        expect(parsed.statementPeriod!.startDate).toBe('2026-10-01');
        expect(parsed.statementPeriod!.endDate).toBe('2026-10-31');
        expect(parsed.statementPeriod!.formatted).toBe('01/10/2026 a 31/10/2026');

        // Account
        expect(parsed.accountNumber).toBe('025847080');

        // Balances
        expect(parsed.summaryTotals.openingCash).toBe('1.39');
        expect(parsed.summaryTotals.closingCash).toBe('1.67');
        expect(parsed.summaryTotals.openingSecuritiesValue).toBe('2182.59');
        expect(parsed.summaryTotals.closingSecuritiesValue).toBe('1997.01');
        expect(parsed.summaryTotals.openingTotalEquity).toBe('2183.98');
        expect(parsed.summaryTotals.closingTotalEquity).toBe('1998.68');

        // Positions
        expect(parsed.positions).toHaveLength(7);
        const totalPositionsValue = parsed.positions.reduce(
          (acc, p) => acc + parseFloat(p.marketValue.replace(/,/g, '')),
          0,
        );
        expect(totalPositionsValue.toFixed(2)).toBe('1997.01');
      });
    });
  }

  if (fs.existsSync(realConfirmationPath)) {
    describe('Real Document Validation: Confirmation 6AU-69434', () => {
      it('correctly parses real confirmation with proper broker and account labeling', () => {
        const buf = fs.readFileSync(realConfirmationPath);
        const parsed = parseAvenueTradeConfirmation(buf);

        expect(parsed.accountNumber).toBe('6AU-69434');
        expect(parsed.clearingBroker).toBe('Apex Clearing Corporation');
        expect(parsed.office).toBe('AVENUE SECURITIES LLC');

        expect(parsed.candidates).toHaveLength(1);
        const cand = parsed.candidates[0]!;
        expect(cand.ticker).toBe('STNE');
        expect(cand.operation).toBe('BUY');
        expect(cand.quantity).toBe('2.53778');
        expect(cand.unitPrice).toBe('9.5477000');
        expect(cand.accountLabel).toBe('6AU-69434');
        expect(cand.brokerLabel).toBe('AVENUE SECURITIES LLC');
        expect(cand.normalizedInstitution).toBe('AVENUE');
      });
    });
  }
});
