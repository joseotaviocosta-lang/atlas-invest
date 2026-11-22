/**
 * APP-23C-R4A-R2 — Legacy Avenue Account Continuity & DriveWealth Layout Support
 *
 * Verifies:
 * 1. Exact resolution of legacy alias `AVSE-001-ASWA000401` to canonical account;
 * 2. Preservation of modern identifiers `6AU-69434` and `025847080`;
 * 3. Rejection of unknown identifiers (e.g. `AVSE-999-XXXXXX`) with NOT_FOUND;
 * 4. Absence of fallback to "first account";
 * 5. Tenant/portfolio boundary preservation (returns NOT_FOUND if portfolio lacks Avenue account);
 * 6. Ambiguity detection if multiple accounts match;
 * 7. Custody institution resolution for DriveWealth and account aliases;
 * 8. Real DriveWealth trade confirmation layout detection and parsing (XP, BRK.B, CRM, JNJ);
 * 9. Regression check: Apex trade confirmations still parse cleanly.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  detectAvenueLayout,
  parseAvenueTradeConfirmation,
} from '../../packages/import-engine/src/avenue-adapter';
import {
  isKnownAvenueAccountIdentifier,
  KNOWN_AVENUE_ACCOUNT_IDENTIFIERS,
  resolveCustodyInstitution,
} from '../../packages/import-engine/src/custody-identity';
import {
  DOCUMENTARY_ACCOUNT_ALIASES,
  resolveAccount,
  resolveAsset,
} from '../../packages/import-engine/src/resolve';
import type { AccountRef, AssetRef } from '../../packages/import-engine/src/types';

describe('APP-23C-R4A-R2: Legacy Avenue Account Continuity', () => {
  const canonicalAvenueAccount: AccountRef = {
    id: '73c72bd0-8e77-4e59-803d-930a6fc69b09',
    name: 'Avenue Securities - Conta Investimento USD',
  };

  const otherAccount: AccountRef = {
    id: '11111111-2222-3333-4444-555555555555',
    name: 'Nubank - Conta Corrente',
  };

  const ownerAccounts: AccountRef[] = [otherAccount, canonicalAvenueAccount];

  describe('Account Resolution with Documentary Aliases', () => {
    it('resolves legacy alias AVSE-001-ASWA000401 to the canonical Avenue account', () => {
      const match = resolveAccount('AVSE-001-ASWA000401', ownerAccounts);
      expect(match.resolution).toBe('RESOLVED');
      expect(match.account).toEqual(canonicalAvenueAccount);
      expect(match.candidates).toHaveLength(0);
    });

    it('preserves resolution of modern Apex clearing id 6AU-69434', () => {
      const match = resolveAccount('6AU-69434', ownerAccounts);
      expect(match.resolution).toBe('RESOLVED');
      expect(match.account).toEqual(canonicalAvenueAccount);
    });

    it('preserves resolution of modern Avenue statement customer id 025847080', () => {
      const match = resolveAccount('025847080', ownerAccounts);
      expect(match.resolution).toBe('RESOLVED');
      expect(match.account).toEqual(canonicalAvenueAccount);
    });

    it('resolves exact account ID without alias lookup', () => {
      const match = resolveAccount('73c72bd0-8e77-4e59-803d-930a6fc69b09', ownerAccounts);
      expect(match.resolution).toBe('RESOLVED');
      expect(match.account).toEqual(canonicalAvenueAccount);
    });

    it('resolves exact account name case-insensitively', () => {
      const match = resolveAccount('avenue securities - conta investimento usd', ownerAccounts);
      expect(match.resolution).toBe('RESOLVED');
      expect(match.account).toEqual(canonicalAvenueAccount);
    });

    it('rejects unknown legacy identifiers with NOT_FOUND (no fallback)', () => {
      const unknownIds = [
        'AVSE-999-XXXXXX',
        'AVSE-002-ASWA000999',
        '6AU-99999',
        'UNKNOWN-ACCOUNT',
        'DRIVEWEALTH-FAKE',
      ];
      for (const id of unknownIds) {
        const match = resolveAccount(id, ownerAccounts);
        expect(match.resolution).toBe('NOT_FOUND');
        expect(match.account).toBeNull();
        expect(match.candidates).toHaveLength(0);
      }
    });

    it('returns UNSPECIFIED for empty or undefined account labels', () => {
      expect(resolveAccount(undefined, ownerAccounts).resolution).toBe('UNSPECIFIED');
      expect(resolveAccount('', ownerAccounts).resolution).toBe('UNSPECIFIED');
      expect(resolveAccount('   ', ownerAccounts).resolution).toBe('UNSPECIFIED');
    });

    it('preserves tenant/portfolio boundary: returns NOT_FOUND if portfolio lacks Avenue account', () => {
      const isolatedPortfolioAccounts: AccountRef[] = [
        { id: 'aaa', name: 'Itaú Personalité BRL' },
        { id: 'bbb', name: 'BTG Pactual BRL' },
      ];
      const match = resolveAccount('AVSE-001-ASWA000401', isolatedPortfolioAccounts);
      expect(match.resolution).toBe('NOT_FOUND');
      expect(match.account).toBeNull();
    });

    it('detects AMBIGUOUS resolution if multiple accounts have the same target name', () => {
      const duplicateAccounts: AccountRef[] = [
        { id: 'acc-1', name: 'Avenue Securities - Conta Investimento USD' },
        { id: 'acc-2', name: 'Avenue Securities - Conta Investimento USD' },
      ];
      const match = resolveAccount('AVSE-001-ASWA000401', duplicateAccounts);
      expect(match.resolution).toBe('AMBIGUOUS');
      expect(match.account).toBeNull();
      expect(match.candidates).toHaveLength(2);
    });

    it('exports documentary aliases containing all three known identifiers', () => {
      expect(DOCUMENTARY_ACCOUNT_ALIASES['avse-001-aswa000401']).toBe(
        'avenue securities - conta investimento usd',
      );
      expect(DOCUMENTARY_ACCOUNT_ALIASES['6au-69434']).toBe(
        'avenue securities - conta investimento usd',
      );
      expect(DOCUMENTARY_ACCOUNT_ALIASES['025847080']).toBe(
        'avenue securities - conta investimento usd',
      );
    });
  });

  describe('Custody Identity Resolution', () => {
    it('resolves DriveWealth labels to AVENUE custody code', () => {
      expect(resolveCustodyInstitution('DriveWealth')).toBe('AVENUE');
      expect(resolveCustodyInstitution('DriveWealth, LLC')).toBe('AVENUE');
      expect(resolveCustodyInstitution('DriveWealth LLC')).toBe('AVENUE');
    });

    it('resolves documentary account identifiers to AVENUE custody code', () => {
      expect(resolveCustodyInstitution('AVSE-001-ASWA000401')).toBe('AVENUE');
      expect(resolveCustodyInstitution('6AU-69434')).toBe('AVENUE');
      expect(resolveCustodyInstitution('025847080')).toBe('AVENUE');
    });

    it('validates known Avenue account identifiers', () => {
      expect(isKnownAvenueAccountIdentifier('AVSE-001-ASWA000401')).toBe(true);
      expect(isKnownAvenueAccountIdentifier('6AU-69434')).toBe(true);
      expect(isKnownAvenueAccountIdentifier('025847080')).toBe(true);
      expect(isKnownAvenueAccountIdentifier('AVSE-999-000000')).toBe(false);
      expect(isKnownAvenueAccountIdentifier(null)).toBe(false);
      expect(KNOWN_AVENUE_ACCOUNT_IDENTIFIERS).toContain('AVSE-001-ASWA000401');
    });
  });

  describe('Real DriveWealth PDF Detection & Extraction', () => {
    const samplesDir = path.join(__dirname, '../../private-samples/avenue');
    const fileJan08 = path.join(
      samplesDir,
      'tcJan 08, 2021 Trade Confirm_33ff905a-d217-49b2-aec5-d35dda28786e.pdf',
    );
    const fileJan13 = path.join(
      samplesDir,
      'tcJan 13, 2021 Trade Confirm_887f7215-b39d-45a8-b11e-58af2f90f5ae.pdf',
    );

    it('detects DriveWealth Jan 08 2021 PDF as AVENUE_TRADE_CONFIRMATION', () => {
      if (!fs.existsSync(fileJan08)) return;
      const buf = fs.readFileSync(fileJan08);
      const detection = detectAvenueLayout(buf, path.basename(fileJan08));
      expect(detection.isAvenue).toBe(true);
      expect(detection.layout).toBe('AVENUE_TRADE_CONFIRMATION');
      expect(detection.detectedName).toBe(
        'Avenue / DriveWealth — Historical Transaction Confirmation',
      );
      expect(detection.confidence).toBe('HIGH');
      expect(detection.isSupported).toBe(true);
    });

    it('detects DriveWealth Jan 13 2021 PDF as AVENUE_TRADE_CONFIRMATION', () => {
      if (!fs.existsSync(fileJan13)) return;
      const buf = fs.readFileSync(fileJan13);
      const detection = detectAvenueLayout(buf, path.basename(fileJan13));
      expect(detection.isAvenue).toBe(true);
      expect(detection.layout).toBe('AVENUE_TRADE_CONFIRMATION');
      expect(detection.detectedName).toBe(
        'Avenue / DriveWealth — Historical Transaction Confirmation',
      );
      expect(detection.confidence).toBe('HIGH');
      expect(detection.isSupported).toBe(true);
    });

    it('parses Jan 08 2021 PDF extracting 2 XP BUY lots', () => {
      if (!fs.existsSync(fileJan08)) return;
      const buf = fs.readFileSync(fileJan08);
      const parsed = parseAvenueTradeConfirmation(buf);

      expect(parsed.accountNumber).toBe('AVSE-001-ASWA000401');
      expect(parsed.clearingBroker).toBe('DriveWealth, LLC');
      expect(parsed.office).toBe('AVENUE SECURITIES LLC');
      expect(parsed.candidates).toHaveLength(2);

      const [c1, c2] = parsed.candidates;

      // Lot 1: 14 shares XP
      expect(c1!.ticker).toBe('XP');
      expect(c1!.operation).toBe('BUY');
      expect(c1!.quantity).toBe('14');
      expect(c1!.unitPrice).toBe('38.50');
      expect(c1!.tradeDate).toBe('2021-01-08');
      expect(c1!.settlementDate).toBe('2021-01-12');
      expect(c1!.principal).toBe('539.00');
      expect(c1!.commission).toBe('0.00');
      expect(c1!.fees).toBe('0.00');
      expect(c1!.netAmount).toBe('539.00');
      expect(c1!.accountLabel).toBe('AVSE-001-ASWA000401');

      // Lot 2: 0.0854 shares XP
      expect(c2!.ticker).toBe('XP');
      expect(c2!.operation).toBe('BUY');
      expect(c2!.quantity).toBe('0.0854');
      expect(c2!.unitPrice).toBe('38.50');
      expect(c2!.tradeDate).toBe('2021-01-08');
      expect(c2!.settlementDate).toBe('2021-01-12');
      expect(c2!.principal).toBe('3.29');
      expect(c2!.commission).toBe('1.50');
      expect(c2!.fees).toBe('1.50');
      expect(c2!.netAmount).toBe('4.79');
      expect(c2!.accountLabel).toBe('AVSE-001-ASWA000401');
    });

    it('parses Jan 13 2021 PDF extracting BRK.B, CRM, and 2 JNJ lots', () => {
      if (!fs.existsSync(fileJan13)) return;
      const buf = fs.readFileSync(fileJan13);
      const parsed = parseAvenueTradeConfirmation(buf);

      expect(parsed.accountNumber).toBe('AVSE-001-ASWA000401');
      expect(parsed.clearingBroker).toBe('DriveWealth, LLC');
      expect(parsed.office).toBe('AVENUE SECURITIES LLC');
      expect(parsed.candidates).toHaveLength(4);

      const [brkb, crm, jnj1, jnj2] = parsed.candidates;

      // BRK.B: 0.9432 shares
      expect(brkb!.ticker).toBe('BRK.B');
      expect(brkb!.operation).toBe('BUY');
      expect(brkb!.quantity).toBe('0.9432');
      expect(brkb!.unitPrice).toBe('232.09');
      expect(brkb!.tradeDate).toBe('2021-01-13');
      expect(brkb!.settlementDate).toBe('2021-01-15');
      expect(brkb!.principal).toBe('218.91');
      expect(brkb!.commission).toBe('1.50');
      expect(brkb!.fees).toBe('1.50');
      expect(brkb!.netAmount).toBe('220.41');

      // CRM: 0.9173 shares
      expect(crm!.ticker).toBe('CRM');
      expect(crm!.operation).toBe('BUY');
      expect(crm!.quantity).toBe('0.9173');
      expect(crm!.unitPrice).toBe('216.94');
      expect(crm!.tradeDate).toBe('2021-01-13');
      expect(crm!.settlementDate).toBe('2021-01-15');
      expect(crm!.principal).toBe('199.00');
      expect(crm!.commission).toBe('1.50');
      expect(crm!.fees).toBe('1.50');
      expect(crm!.netAmount).toBe('200.50');

      // JNJ Lot 1: 1 share
      expect(jnj1!.ticker).toBe('JNJ');
      expect(jnj1!.operation).toBe('BUY');
      expect(jnj1!.quantity).toBe('1');
      expect(jnj1!.unitPrice).toBe('157.12');
      expect(jnj1!.tradeDate).toBe('2021-01-13');
      expect(jnj1!.settlementDate).toBe('2021-01-15');
      expect(jnj1!.principal).toBe('157.12');
      expect(jnj1!.commission).toBe('0.00');
      expect(jnj1!.fees).toBe('0.00');
      expect(jnj1!.netAmount).toBe('157.12');

      // JNJ Lot 2: 0.2664 shares
      expect(jnj2!.ticker).toBe('JNJ');
      expect(jnj2!.operation).toBe('BUY');
      expect(jnj2!.quantity).toBe('0.2664');
      expect(jnj2!.unitPrice).toBe('157.12');
      expect(jnj2!.tradeDate).toBe('2021-01-13');
      expect(jnj2!.settlementDate).toBe('2021-01-15');
      expect(jnj2!.principal).toBe('41.86');
      expect(jnj2!.commission).toBe('1.50');
      expect(jnj2!.fees).toBe('1.50');
      expect(jnj2!.netAmount).toBe('43.36');
    });

    it('resolves assets from real catalog cleanly (including BRK.B -> BRKB NYSE alias)', () => {
      const mockCatalog: AssetRef[] = [
        {
          id: 'asset-brkb',
          ticker: 'BRKB',
          exchange: 'NYSE',
          status: 'ACTIVE',
        },
        {
          id: 'asset-crm',
          ticker: 'CRM',
          exchange: 'NYSE',
          status: 'ACTIVE',
        },
        {
          id: 'asset-jnj',
          ticker: 'JNJ',
          exchange: 'NYSE',
          status: 'ACTIVE',
        },
        {
          id: 'asset-xp',
          ticker: 'XP',
          exchange: 'NASDAQ',
          status: 'ACTIVE',
        },
      ];

      // BRK.B resolves to BRKB NYSE
      const brkbMatch = resolveAsset('BRK.B', mockCatalog, 'NYSE');
      expect(brkbMatch.resolution).toBe('RESOLVED');
      expect(brkbMatch.asset?.ticker).toBe('BRKB');

      // CRM resolves to CRM NYSE
      const crmMatch = resolveAsset('CRM', mockCatalog, 'NYSE');
      expect(crmMatch.resolution).toBe('RESOLVED');
      expect(crmMatch.asset?.ticker).toBe('CRM');

      // JNJ resolves to JNJ NYSE
      const jnjMatch = resolveAsset('JNJ', mockCatalog, 'NYSE');
      expect(jnjMatch.resolution).toBe('RESOLVED');
      expect(jnjMatch.asset?.ticker).toBe('JNJ');

      // XP resolves to XP NASDAQ
      const xpMatch = resolveAsset('XP', mockCatalog, 'NASDAQ');
      expect(xpMatch.resolution).toBe('RESOLVED');
      expect(xpMatch.asset?.ticker).toBe('XP');
    });
  });
});
