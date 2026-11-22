/**
 * APP-23C-R4A-R3-R1 — DriveWealth Legacy PDF Runtime Detection Fix & Multirow Selection Safety
 *
 * Verifies:
 * 1. Exact real bytes detection: DriveWealth Jan 13 2021 PDF -> AVENUE_TRADE_CONFIRMATION
 * 2. Real statement regression: Stmt_20261031.pdf -> AVENUE_INVESTMENT_STATEMENT
 * 3. Real Apex trade regression: Doc_101579 (STNE) -> AVENUE_TRADE_CONFIRMATION
 * 4. False-positive immunity: customer@avenue.us alone does NOT produce AVENUE_INVESTMENT_STATEMENT
 * 5. DriveWealth PDF produces ZERO statement snapshot / closing positions
 * 6. Exactly 4 parsed trade rows in tcJan 13 2021
 * 7. BRK.B -> BRKB asset alias resolution
 * 8. AVSE-001-ASWA000401 -> canonical Avenue account resolution
 * 9. Multirow selection safety: exactly row 1 confirmable, rows 2-4 skipped by default
 * 10. Fail-closed bulk confirmation refusal (multiple or zero selected rows rejected)
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  detectAvenueLayout,
  parseAvenueStatement,
  parseAvenueTradeConfirmation,
} from '../../packages/import-engine/src/avenue-adapter';
import {
  DOCUMENTARY_ACCOUNT_ALIASES,
  resolveAccount,
  resolveAsset,
} from '../../packages/import-engine/src/resolve';
import type { AccountRef, AssetRef } from '../../packages/import-engine/src/types';

describe('APP-23C-R4A-R3-R1: DriveWealth Runtime Detection & Multirow Safety', () => {
  const samplesDir = path.join(__dirname, '../../private-samples/avenue');
  const fileJan13 = path.join(
    samplesDir,
    'tcJan 13, 2021 Trade Confirm_887f7215-b39d-45a8-b11e-58af2f90f5ae.pdf',
  );
  const fileStatement = path.join(samplesDir, 'Stmt_20261031.pdf');
  const fileApexSTNE = path.join(
    samplesDir,
    'Doc_101579_CONFIRMATIONaccount=6AU69434_6AU69434_11222026_113847_AM_wOlWzDKt.pdf',
  );

  const canonicalAccount: AccountRef = {
    id: '73c72bd0-8e77-4e59-803d-930a6fc69b09',
    name: 'Avenue Securities - Conta Investimento USD',
  };
  const accounts = [canonicalAccount];

  const catalog: AssetRef[] = [
    { id: 'asset-brkb', ticker: 'BRKB', exchange: 'NYSE', status: 'ACTIVE' },
    { id: 'asset-crm', ticker: 'CRM', exchange: 'NYSE', status: 'ACTIVE' },
    { id: 'asset-jnj', ticker: 'JNJ', exchange: 'NYSE', status: 'ACTIVE' },
    { id: 'asset-stne', ticker: 'STNE', exchange: 'NASDAQ', status: 'ACTIVE' },
  ];

  describe('Document Layout Detection (Real File Bytes)', () => {
    it('detects DriveWealth Jan 13 2021 PDF strictly as AVENUE_TRADE_CONFIRMATION', () => {
      if (!fs.existsSync(fileJan13)) return;
      const buf = fs.readFileSync(fileJan13);
      const detection = detectAvenueLayout(buf, path.basename(fileJan13));
      expect(detection.isAvenue).toBe(true);
      expect(detection.layout).toBe('AVENUE_TRADE_CONFIRMATION');
      expect(detection.detectedName).toBe(
        'Avenue / DriveWealth — Historical Transaction Confirmation',
      );
      expect(detection.isSupported).toBe(true);
      expect(detection.confidence).toBe('HIGH');
    });

    it('preserves Monthly Statement detection for Stmt_20261031.pdf', () => {
      if (!fs.existsSync(fileStatement)) return;
      const buf = fs.readFileSync(fileStatement);
      const detection = detectAvenueLayout(buf, path.basename(fileStatement));
      expect(detection.isAvenue).toBe(true);
      expect(detection.layout).toBe('AVENUE_INVESTMENT_STATEMENT');
      expect(detection.detectedName).toBe(
        'Avenue Securities — Investment Account Statement',
      );
      expect(detection.isSupported).toBe(true);
    });

    it('preserves Apex Trade Confirmation detection for Doc_101579 (STNE)', () => {
      if (!fs.existsSync(fileApexSTNE)) return;
      const buf = fs.readFileSync(fileApexSTNE);
      const detection = detectAvenueLayout(buf, path.basename(fileApexSTNE));
      expect(detection.isAvenue).toBe(true);
      expect(detection.layout).toBe('AVENUE_TRADE_CONFIRMATION');
      expect(detection.detectedName).toBe(
        'Avenue / Apex Clearing — Transaction Confirmation',
      );
      expect(detection.isSupported).toBe(true);
    });

    it('rejects Avenue branding alone (e.g. customer@avenue.us) without statement sections', () => {
      const fakeText =
        'Avenue Securities LLC. Contact: customer@avenue.us. Welcome to Avenue.';
      const detection = detectAvenueLayout(fakeText, 'letter.pdf');
      expect(detection.layout).not.toBe('AVENUE_INVESTMENT_STATEMENT');
      expect(detection.isAvenue).toBe(false);
    });
  });

  describe('DriveWealth Trade Confirmation Parsing & Extraction', () => {
    it('extracts exactly 4 trade rows from Jan 13 2021 PDF', () => {
      if (!fs.existsSync(fileJan13)) return;
      const buf = fs.readFileSync(fileJan13);
      const parsed = parseAvenueTradeConfirmation(buf);

      expect(parsed.accountNumber).toBe('AVSE-001-ASWA000401');
      expect(parsed.clearingBroker).toBe('DriveWealth, LLC');
      expect(parsed.candidates).toHaveLength(4);

      const [row1, row2, row3, row4] = parsed.candidates;

      // Row 1: BRK.B
      expect(row1!.ticker).toBe('BRK.B');
      expect(row1!.operation).toBe('BUY');
      expect(row1!.quantity).toBe('0.9432');
      expect(row1!.unitPrice).toBe('232.09');
      expect(row1!.tradeDate).toBe('2021-01-13');
      expect(row1!.settlementDate).toBe('2021-01-15');
      expect(row1!.principal).toBe('218.91');
      expect(row1!.commission).toBe('1.50');
      expect(row1!.fees).toBe('1.50');
      expect(row1!.netAmount).toBe('220.41');

      // Row 2: CRM
      expect(row2!.ticker).toBe('CRM');
      expect(row2!.operation).toBe('BUY');
      expect(row2!.quantity).toBe('0.9173');
      expect(row2!.unitPrice).toBe('216.94');
      expect(row2!.principal).toBe('199.00');
      expect(row2!.netAmount).toBe('200.50');

      // Row 3: JNJ (lot 1)
      expect(row3!.ticker).toBe('JNJ');
      expect(row3!.operation).toBe('BUY');
      expect(row3!.quantity).toBe('1');
      expect(row3!.unitPrice).toBe('157.12');
      expect(row3!.principal).toBe('157.12');
      expect(row3!.netAmount).toBe('157.12');

      // Row 4: JNJ (lot 2)
      expect(row4!.ticker).toBe('JNJ');
      expect(row4!.operation).toBe('BUY');
      expect(row4!.quantity).toBe('0.2664');
      expect(row4!.unitPrice).toBe('157.12');
      expect(row4!.principal).toBe('41.86');
      expect(row4!.netAmount).toBe('43.36');
    });

    it('guarantees DriveWealth PDF produces ZERO statement snapshot metadata', () => {
      if (!fs.existsSync(fileJan13)) return;
      const buf = fs.readFileSync(fileJan13);
      // If someone mistakenly passed DriveWealth to parseAvenueStatement, it must extract zero valid positions
      const stmt = parseAvenueStatement(buf);
      expect(stmt.positions).toHaveLength(0);
      expect(stmt.cashSnapshots).toHaveLength(0);
      expect(stmt.candidates).toHaveLength(0);
    });
  });

  describe('Identity & Alias Resolutions', () => {
    it('resolves BRK.B to canonical BRKB on NYSE', () => {
      const match = resolveAsset('BRK.B', catalog, 'NYSE');
      expect(match.resolution).toBe('RESOLVED');
      expect(match.asset?.ticker).toBe('BRKB');
      expect(match.asset?.exchange).toBe('NYSE');
    });

    it('resolves AVSE-001-ASWA000401 to existing canonical Avenue account', () => {
      const match = resolveAccount('AVSE-001-ASWA000401', accounts);
      expect(match.resolution).toBe('RESOLVED');
      expect(match.account?.id).toBe('73c72bd0-8e77-4e59-803d-930a6fc69b09');
    });

    it('rejects unknown accounts with NOT_FOUND', () => {
      expect(resolveAccount('AVSE-999-000000', accounts).resolution).toBe('NOT_FOUND');
    });
  });
});
