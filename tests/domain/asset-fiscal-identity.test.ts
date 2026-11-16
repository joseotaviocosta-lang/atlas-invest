import { describe, it, expect } from 'vitest';
import {
  isValidCnpj,
  sanitizeCnpj,
  formatCnpj,
  assertValidCnpj,
  InvalidCnpjError,
  AssetFiscalIdentity,
  resolveEffectiveFiscalIdentity,
  resolveFiscalRolesForContext,
  resolveEffectiveIdentityForContext,
} from '../../packages/domain/src/fiscal/asset-fiscal-identity';

describe('Asset Fiscal Identity & CNPJ Validation (APP-21C)', () => {
  describe('1. CNPJ Sanitize, Validation & Formatting', () => {
    it('validates canonical Petrobras CNPJ (33.000.167/0001-01)', () => {
      expect(isValidCnpj('33.000.167/0001-01')).toBe(true);
      expect(isValidCnpj('33000167000101')).toBe(true);
      expect(sanitizeCnpj('33.000.167/0001-01')).toBe('33000167000101');
      expect(formatCnpj('33000167000101')).toBe('33.000.167/0001-01');
    });

    it('validates Banco do Brasil CNPJ (00.000.000/0001-91)', () => {
      expect(isValidCnpj('00.000.000/0001-91')).toBe(true);
      expect(isValidCnpj('00000000000191')).toBe(true);
      expect(assertValidCnpj('00.000.000/0001-91')).toBe('00000000000191');
    });

    it('validates Vale CNPJ (33.592.510/0001-54)', () => {
      expect(isValidCnpj('33.592.510/0001-54')).toBe(true);
    });

    it('validates FII HGLG11 CNPJ (11.728.688/0001-47)', () => {
      expect(isValidCnpj('11.728.688/0001-47')).toBe(true);
    });

    it('rejects repeated sequence digits (e.g. 00000000000000, 11111111111111)', () => {
      expect(isValidCnpj('00.000.000/0000-00')).toBe(false);
      expect(isValidCnpj('11.111.111/1111-11')).toBe(false);
      expect(isValidCnpj('99999999999999')).toBe(false);
    });

    it('rejects invalid check digits or wrong length', () => {
      expect(isValidCnpj('33.000.167/0001-02')).toBe(false); // wrong check digit
      expect(isValidCnpj('1234567890123')).toBe(false); // 13 digits
      expect(isValidCnpj('123456789012345')).toBe(false); // 15 digits
      expect(isValidCnpj('abc')).toBe(false);
      expect(() => assertValidCnpj('33.000.167/0001-99')).toThrow(InvalidCnpjError);
    });
  });

  describe('2. AssetFiscalIdentity Entity Creation', () => {
    it('creates an immutable canonical identity entity successfully', () => {
      const now = new Date();
      const identity = new AssetFiscalIdentity({
        id: 'ident-001',
        assetId: 'asset-petr4',
        entityRole: 'ISSUER',
        taxId: '33.000.167/0001-01',
        legalName: 'PETROLEO BRASILEIRO S.A. PETROBRAS',
        source: 'CANONICAL_INTERNAL',
        sourceReference: 'CVM_IPE',
        isConfirmed: true,
        createdAt: now,
        updatedAt: now,
      });

      expect(identity.id).toBe('ident-001');
      expect(identity.taxId).toBe('33000167000101');
      expect(identity.legalName).toBe('PETROLEO BRASILEIRO S.A. PETROBRAS');
      expect(identity.entityRole).toBe('ISSUER');
      expect(identity.source).toBe('CANONICAL_INTERNAL');
      expect(Object.isFrozen(identity)).toBe(true);
    });
  });

  describe('3. Provenance & Precedence Resolution', () => {
    const now = new Date();
    const canonical = new AssetFiscalIdentity({
      id: 'canon-1',
      assetId: 'asset-1',
      entityRole: 'ISSUER',
      taxId: '33.000.167/0001-01',
      legalName: 'PETROBRAS S.A.',
      source: 'CANONICAL_INTERNAL',
      isConfirmed: true,
      createdAt: now,
      updatedAt: now,
    });

    const userOverride = new AssetFiscalIdentity({
      id: 'override-1',
      assetId: 'asset-1',
      entityRole: 'ISSUER',
      taxId: '00.000.000/0001-91',
      legalName: 'BANCO DO BRASIL S.A. (CORRECTION)',
      source: 'USER_ENTERED',
      userId: 'user-123',
      isConfirmed: true,
      createdAt: now,
      updatedAt: now,
    });

    const providerEnriched = new AssetFiscalIdentity({
      id: 'prov-1',
      assetId: 'asset-1',
      entityRole: 'ISSUER',
      taxId: '33.592.510/0001-54',
      legalName: 'VALE S.A.',
      source: 'PROVIDER_ENRICHED',
      isConfirmed: true,
      createdAt: now,
      updatedAt: now,
    });

    it('resolves canonical when no user override exists', () => {
      const resolved = resolveEffectiveFiscalIdentity([canonical, providerEnriched], 'ISSUER');
      expect(resolved?.id).toBe('canon-1');
      expect(resolved?.taxId).toBe('33000167000101');
    });

    it('prefers confirmed user override over canonical for that specific user', () => {
      const resolved = resolveEffectiveFiscalIdentity(
        [canonical, userOverride, providerEnriched],
        'ISSUER',
        'user-123',
      );
      expect(resolved?.id).toBe('override-1');
      expect(resolved?.taxId).toBe('00000000000191');
    });

    it('ignores user override of user A when resolving for user B (tenant isolation)', () => {
      const resolved = resolveEffectiveFiscalIdentity(
        [canonical, userOverride, providerEnriched],
        'ISSUER',
        'user-456',
      );
      expect(resolved?.id).toBe('canon-1');
      expect(resolved?.taxId).toBe('33000167000101');
    });

    it('distinguishes FII FUND role from FUND_ADMINISTRATOR role', () => {
      const fund = new AssetFiscalIdentity({
        id: 'fii-fund',
        assetId: 'asset-hglg11',
        entityRole: 'FUND',
        taxId: '11.728.688/0001-47',
        legalName: 'CSHG LOGISTICA FII',
        source: 'CANONICAL_INTERNAL',
        isConfirmed: true,
        createdAt: now,
        updatedAt: now,
      });

      const admin = new AssetFiscalIdentity({
        id: 'fii-admin',
        assetId: 'asset-hglg11',
        entityRole: 'FUND_ADMINISTRATOR',
        taxId: '61.532.644/0001-15',
        legalName: 'CREDIT SUISSE HEDGING-GRIFFO CORRETORA',
        source: 'CANONICAL_INTERNAL',
        isConfirmed: true,
        createdAt: now,
        updatedAt: now,
      });

      const resolvedFund = resolveEffectiveFiscalIdentity([fund, admin], 'FUND');
      const resolvedAdmin = resolveEffectiveFiscalIdentity([fund, admin], 'FUND_ADMINISTRATOR');

      expect(resolvedFund?.taxId).toBe('11728688000147');
      expect(resolvedAdmin?.taxId).toBe('61532644000115');
    });
  });

  describe('4. Role Resolution Matrix & Context Resolution (APP-21D)', () => {
    const now = new Date();

    it('resolves correct roles per asset class and reporting context', () => {
      // Stock
      expect(resolveFiscalRolesForContext('BENS_E_DIREITOS', 'STOCK')).toEqual(['ISSUER']);
      expect(resolveFiscalRolesForContext('DIVIDEND', 'STOCK')).toEqual(['PAYING_SOURCE', 'ISSUER']);
      expect(resolveFiscalRolesForContext('JCP', 'STOCK')).toEqual(['PAYING_SOURCE', 'ISSUER']);

      // FII
      expect(resolveFiscalRolesForContext('BENS_E_DIREITOS', 'FII')).toEqual(['FUND', 'ISSUER']);
      expect(resolveFiscalRolesForContext('FII_INCOME', 'FII')).toEqual([
        'PAYING_SOURCE',
        'FUND_ADMINISTRATOR',
      ]);
      // Critical invariant: FII_INCOME must never fall back to FUND
      expect(resolveFiscalRolesForContext('FII_INCOME', 'FII')).not.toContain('FUND');

      // BDR
      expect(resolveFiscalRolesForContext('BENS_E_DIREITOS', 'BDR')).toEqual([
        'BRAZILIAN_CUSTODIAN',
        'ISSUER',
      ]);
      expect(resolveFiscalRolesForContext('DIVIDEND', 'BDR')).toEqual([
        'PAYING_SOURCE',
        'BRAZILIAN_CUSTODIAN',
        'ISSUER',
      ]);

      // Treasury
      expect(resolveFiscalRolesForContext('BENS_E_DIREITOS', 'TREASURY')).toEqual([
        'TREASURY_ENTITY',
        'ISSUER',
      ]);
    });

    it('resolves effective identity using fallback roles and context', () => {
      const fundProfile = new AssetFiscalIdentity({
        id: 'hglg-fund',
        assetId: 'asset-hglg',
        entityRole: 'FUND',
        taxId: '11.728.688/0001-47',
        legalName: 'PATRIA LOG FII',
        source: 'CANONICAL_INTERNAL',
        isConfirmed: true,
        createdAt: now,
        updatedAt: now,
      });

      const adminProfile = new AssetFiscalIdentity({
        id: 'hglg-admin',
        assetId: 'asset-hglg',
        entityRole: 'FUND_ADMINISTRATOR',
        taxId: '61.532.644/0001-15',
        legalName: 'CREDIT SUISSE HEDGING-GRIFFO',
        source: 'CANONICAL_INTERNAL',
        isConfirmed: true,
        createdAt: now,
        updatedAt: now,
      });

      // Bens e Direitos for FII -> resolves FUND
      const bdRes = resolveEffectiveIdentityForContext(
        [fundProfile, adminProfile],
        'BENS_E_DIREITOS',
        'FII',
      );
      expect(bdRes.identity?.taxId).toBe('11728688000147');
      expect(bdRes.resolvedRole).toBe('FUND');

      // FII Income -> resolves FUND_ADMINISTRATOR (because PAYING_SOURCE is not defined, but FUND is skipped)
      const incRes = resolveEffectiveIdentityForContext(
        [fundProfile, adminProfile],
        'FII_INCOME',
        'FII',
      );
      expect(incRes.identity?.taxId).toBe('61532644000115');
      expect(incRes.resolvedRole).toBe('FUND_ADMINISTRATOR');

      // When only FUND is available, FII Income must NOT resolve FUND
      const onlyFundRes = resolveEffectiveIdentityForContext([fundProfile], 'FII_INCOME', 'FII');
      expect(onlyFundRes.identity).toBeNull();
    });
  });
});
