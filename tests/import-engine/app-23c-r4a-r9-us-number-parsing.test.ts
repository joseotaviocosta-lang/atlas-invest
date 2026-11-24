import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isValidUsNumberToken,
  normalizeUsNumberToken,
  parseAvenueTradeConfirmation,
} from '@atlas/import-engine';

const REAL_SAMPLES_DIR = path.resolve(__dirname, '../../private-samples/avenue');

describe('PROJECT ATLAS — APP-23C-R4A-R9: US Number Parsing & Thousands-Separator Hardening', () => {
  describe('isValidUsNumberToken & normalizeUsNumberToken Specification', () => {
    it('accepts valid standard US numbers and thousands groupings', () => {
      const validCases: Array<[string, string]> = [
        ['123', '123'],
        ['123.45', '123.45'],
        ['2417.24', '2417.24'],
        ['2,417.24', '2417.24'],
        ['2,417.2400000', '2417.2400000'],
        ['1,000', '1000'],
        ['1,000.00', '1000.00'],
        ['12,345,678.90', '12345678.90'],
        ['0.06251', '0.06251'],
        ['0.56561', '0.56561'],
        ['0', '0'],
        ['0.00', '0.00'],
        ['14', '14'],
        ['38.50', '38.50'],
      ];

      for (const [input, expectedNormalized] of validCases) {
        expect(isValidUsNumberToken(input), `Expected "${input}" to be valid`).toBe(true);
        expect(normalizeUsNumberToken(input), `Expected "${input}" to normalize to "${expectedNormalized}"`).toBe(expectedNormalized);
      }
    });

    it('rejects invalid number formats, improper groupings, currency symbols and text', () => {
      const invalidCases: Array<string | null | undefined> = [
        '2,41',
        '24,17.24',
        '2,417,24',
        '2.417,24',
        '1,23,456.00',
        '2,,417.24',
        ',417.24',
        '2,417.',
        'text',
        '$2,417.24',
        '2,417.24 USD',
        '',
        '   ',
        null,
        undefined,
      ];

      for (const input of invalidCases) {
        expect(isValidUsNumberToken(input), `Expected "${String(input)}" to be invalid`).toBe(false);
        expect(normalizeUsNumberToken(input), `Expected "${String(input)}" normalization to be null`).toBeNull();
      }
    });
  });

  describe('GOOGL Trade Confirmation Parsing (Doc_101579_..._C7jhGhVn.pdf)', () => {
    const googlPdfPath = path.join(
      REAL_SAMPLES_DIR,
      'Doc_101579_CONFIRMATIONaccount=6AU69434_6AU69434_11222026_113852_AM_C7jhGhVn.pdf',
    );

    it('successfully extracts GOOGL candidate with normalized unitPrice from real PDF', () => {
      if (!fs.existsSync(googlPdfPath)) {
        return;
      }

      const buffer = fs.readFileSync(googlPdfPath);
      const result = parseAvenueTradeConfirmation(buffer);

      expect(result.accountNumber).toBe('6AU-69434');
      expect(result.clearingBroker).toBe('Apex Clearing Corporation');
      expect(result.office).toBe('AVENUE SECURITIES LLC');

      expect(result.candidates).toHaveLength(1);
      const cand = result.candidates[0]!;

      expect(cand.ticker).toBe('GOOGL');
      expect(cand.operation).toBe('BUY');
      expect(cand.rawOperation).toBe('B');
      expect(cand.tradeDate).toBe('2021-06-08');
      expect(cand.settlementDate).toBe('2021-06-10');
      expect(cand.quantity).toBe('0.06251');
      expect(cand.unitPrice).toBe('2417.2400000'); // Grouping comma stripped for Decimal safety
      expect(cand.fees).toBe('1.50');
      expect(cand.principal).toBe('151.10');
      expect(cand.commission).toBe('1.50');
      expect(cand.transactionFee).toBe('0.00');
      expect(cand.additionalFees).toBe('0.00');
      expect(cand.netAmount).toBe('152.60');
      expect(cand.accountLabel).toBe('6AU-69434');
      expect(cand.normalizedInstitution).toBe('AVENUE');
      expect(cand.externalId).toBe('AVA0610');
      expect(cand.tradeNumber).toBe('AVA0610');
      expect(cand.cusip).toBe('02079K305');
      expect(cand.description).toBe('ALPHABET INC CLASS A COMMON STOCK');
      expect(cand.status).toBe('NEEDS_REVIEW');
    });
  });

  describe('Regression Verification Across Historical Document Formats', () => {
    it('preserves parsing for DIS historical trade confirmation', () => {
      const disPath = path.join(
        REAL_SAMPLES_DIR,
        'Doc_101579_CONFIRMATIONaccount=6AU69434_6AU69434_11222026_113902_AM_bvYUjNLD.pdf',
      );
      if (!fs.existsSync(disPath)) return;

      const buffer = fs.readFileSync(disPath);
      const result = parseAvenueTradeConfirmation(buffer);

      expect(result.candidates).toHaveLength(1);
      const cand = result.candidates[0]!;
      expect(cand.ticker).toBe('DIS');
      expect(cand.operation).toBe('BUY');
      expect(cand.quantity).toBe('0.56561');
      expect(cand.unitPrice).toBe('176.7999000');
      expect(cand.fees).toBe('1.00');
      expect(cand.externalId).toBe('AVA0628');
    });

    it('preserves parsing for STNE historical trade confirmation', () => {
      const stnePath = path.join(
        REAL_SAMPLES_DIR,
        'Doc_101579_CONFIRMATIONaccount=6AU69434_6AU69434_11202026_23627_PM_fK5wtO6r.pdf',
      );
      if (!fs.existsSync(stnePath)) return;

      const buffer = fs.readFileSync(stnePath);
      const result = parseAvenueTradeConfirmation(buffer);

      expect(result.candidates).toHaveLength(1);
      const cand = result.candidates[0]!;
      expect(cand.ticker).toBe('STNE');
      expect(cand.quantity).toBe('2.53778');
      expect(cand.unitPrice).toBe('9.5477000');
    });

    it('preserves parsing for DriveWealth Jan 08 2021 multi-lot confirmation (XP)', () => {
      const dwJan08Path = path.join(
        REAL_SAMPLES_DIR,
        'tcJan 08, 2021 Trade Confirm_33ff905a-d217-49b2-aec5-d35dda28786e.pdf',
      );
      if (!fs.existsSync(dwJan08Path)) return;

      const buffer = fs.readFileSync(dwJan08Path);
      const result = parseAvenueTradeConfirmation(buffer);

      expect(result.candidates).toHaveLength(2);
      expect(result.candidates[0]!.ticker).toBe('XP');
      expect(result.candidates[0]!.quantity).toBe('14');
      expect(result.candidates[0]!.unitPrice).toBe('38.50');
      expect(result.candidates[1]!.ticker).toBe('XP');
      expect(result.candidates[1]!.quantity).toBe('0.0854');
      expect(result.candidates[1]!.unitPrice).toBe('38.50');
    });

    it('preserves parsing for DriveWealth Jan 13 2021 multi-lot confirmation (BRKB, CRM, JNJ)', () => {
      const dwJan13Path = path.join(
        REAL_SAMPLES_DIR,
        'tcJan 13, 2021 Trade Confirm_887f7215-b39d-45a8-b11e-58af2f90f5ae.pdf',
      );
      if (!fs.existsSync(dwJan13Path)) return;

      const buffer = fs.readFileSync(dwJan13Path);
      const result = parseAvenueTradeConfirmation(buffer);

      expect(result.candidates).toHaveLength(4);
      expect(result.candidates.map((c) => [c.ticker, c.quantity, c.unitPrice])).toEqual([
        ['BRK.B', '0.9432', '232.09'],
        ['CRM', '0.9173', '216.94'],
        ['JNJ', '1', '157.12'],
        ['JNJ', '0.2664', '157.12'],
      ]);
    });
  });
});
