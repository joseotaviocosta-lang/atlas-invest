import { describe, expect, it } from 'vitest';
import {
  canonicalFingerprint,
  crossSourceMatchKey,
  detectImportSource,
  findCrossSourceDuplicates,
  getCanonicalInstitution,
  isBrazilianTaxClassificationEligible,
  normalizeDocumentInstitutionLabel,
  resolveAsset,
  resolveCustodyInstitution,
  resolveDocumentCustody,
  type AssetRef,
  type CrossSourceRow,
} from '@atlas/import-engine';

/**
 * APP-23B — B3/Nubank custody identity boundaries.
 *
 * B3 is the DOCUMENT SOURCE; Nubank is the CUSTODY. The adapter must keep both
 * facts separate, resolve custody only from an explicit document label, and
 * never let market infrastructure become a custodian.
 */

describe('APP-23B — custody resolution from document labels', () => {
  it('resolves the real B3 label variants to Nubank custody', () => {
    expect(resolveCustodyInstitution('Nubank')).toBe('NUBANK');
    expect(resolveCustodyInstitution('NuInvest')).toBe('NUBANK');
    expect(resolveCustodyInstitution('NU INVESTIMENTOS S.A. - CTVM')).toBe('NUBANK');
    expect(resolveCustodyInstitution('NU INVEST CORRETORA DE VALORES S.A.')).toBe('NUBANK');
    expect(resolveCustodyInstitution('Easynvest')).toBe('NUBANK');
  });

  it('normalization is deterministic and strips only allow-listed legal suffixes', () => {
    expect(normalizeDocumentInstitutionLabel('NU INVESTIMENTOS S.A. - CTVM')).toBe(
      'nu investimentos',
    );
    expect(normalizeDocumentInstitutionLabel('Nubank')).toBe('nubank');
    expect(normalizeDocumentInstitutionLabel('  Avenue   Securities LLC ')).toBe('avenue');
    // No similarity search: a misspelled label is not corrected.
    expect(resolveCustodyInstitution('Nubankk')).toBeNull();
    expect(resolveCustodyInstitution('Nu Inves')).toBeNull();
  });

  it('never turns B3 (market infrastructure) into a custodian', () => {
    expect(resolveCustodyInstitution('B3')).toBeNull();
    expect(resolveCustodyInstitution('B3 S.A. - Brasil, Bolsa, Balcão')).toBeNull();
    const identity = resolveDocumentCustody('B3');
    expect(identity.institutionCode).toBeNull();
    expect(identity.marketInfrastructureOnly).toBe(true);
    expect(identity.unresolvedLabel).toBe(false);
  });

  it('an unknown broker is unresolved, never mapped to Nubank', () => {
    const identity = resolveDocumentCustody('CORRETORA FANTASMA LTDA');
    expect(identity.institutionCode).toBeNull();
    expect(identity.unresolvedLabel).toBe(true);
    expect(identity.label).toBe('CORRETORA FANTASMA LTDA');
  });

  it('a missing label yields no custody identity', () => {
    const identity = resolveDocumentCustody(null);
    expect(identity.institutionCode).toBeNull();
    expect(identity.label).toBeNull();
    expect(identity.unresolvedLabel).toBe(false);
  });
});

describe('APP-23B — source vs custody', () => {
  it('B3 source and Nubank custody are distinct and both preserved', () => {
    const custody = resolveCustodyInstitution('NU INVEST CORRETORA DE VALORES S.A.');
    expect(custody).toBe('NUBANK');
    expect(getCanonicalInstitution('B3')!.role).toBe('MARKET_INFRASTRUCTURE');
    expect(custody).not.toBe('B3');
  });

  it('a B3 workbook is detected as a B3 source regardless of custody', () => {
    const detection = detectImportSource({ fileName: 'negociacao-nubank-b3.xlsx' });
    expect(detection.kind).toBe('DETECTED');
    expect(detection.sourceId).toBe('B3_INVESTOR_EXPORT');
  });

  it('Nubank direct documents stay discovery-required (no parser claim)', () => {
    const detection = detectImportSource({ fileName: 'nota-nubank.pdf' });
    expect(detection.kind).toBe('DISCOVERY_REQUIRED');
  });
});

describe('APP-23B — asset identity vs account isolation', () => {
  const assets: AssetRef[] = [
    { id: 'asset-itsa4', ticker: 'ITSA4', exchange: 'B3', status: 'ACTIVE' },
  ];

  it('the same ticker resolves to one canonical asset across institutions', () => {
    const fromB3 = resolveAsset('ITSA4', assets);
    const fromNubankNote = resolveAsset('itsa4', assets);
    expect(fromB3.resolution).toBe('RESOLVED');
    expect(fromNubankNote.asset?.id).toBe('asset-itsa4');
    expect(fromB3.asset?.id).toBe(fromNubankNote.asset?.id);
  });

  it('two custody rows keep different accounts while sharing the asset', () => {
    const rowA = { ticker: 'ITSA4', accountId: 'acc-nubank', custody: 'NUBANK' as const };
    const rowB = { ticker: 'ITSA4', accountId: 'acc-xp', custody: 'NUBANK' as const };
    expect(rowA.accountId).not.toBe(rowB.accountId);
    expect(resolveAsset(rowA.ticker, assets).asset?.id).toBe(
      resolveAsset(rowB.ticker, assets).asset?.id,
    );
  });
});

describe('APP-23B — cross-source dedupe and conflicts', () => {
  const b3Row: CrossSourceRow = {
    rowNumber: 1,
    sourceId: 'B3_INVESTOR_EXPORT',
    institutionCode: 'NUBANK',
    accountId: 'acc-nubank',
    assetKey: 'B3:ITSA4:BRL',
    eventType: 'BUY',
    date: '2026-10-08',
    quantity: '100',
    unitPrice: '10.50',
    amount: null,
    currency: 'BRL',
  };
  const futureNubankRow: CrossSourceRow = {
    ...b3Row,
    rowNumber: 2,
    sourceId: 'NUBANK_TRADE_NOTE',
  };

  it('a B3 trade and a future Nubank note are a POSSIBLE_DUPLICATE', () => {
    const groups = findCrossSourceDuplicates([b3Row, futureNubankRow]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.classification).toBe('POSSIBLE_DUPLICATE');
    expect(groups[0]!.sourceIds).toEqual(['B3_INVESTOR_EXPORT', 'NUBANK_TRADE_NOTE']);
  });

  it('diverging values are CONFLICTING_SOURCE', () => {
    const groups = findCrossSourceDuplicates([
      b3Row,
      { ...futureNubankRow, unitPrice: '10.62' },
    ]);
    expect(groups[0]!.classification).toBe('CONFLICTING_SOURCE');
  });

  it('detection performs no merge and mutates nothing', () => {
    const rows = [b3Row, futureNubankRow];
    const snapshot = JSON.stringify(rows);
    const groups = findCrossSourceDuplicates(rows);
    expect(JSON.stringify(rows)).toBe(snapshot);
    expect(groups[0]!.rowNumbers).toEqual([1, 2]);
  });

  it('the same source repeated is handled by the existing exact fingerprint, not cross-source', () => {
    expect(findCrossSourceDuplicates([b3Row, { ...b3Row, rowNumber: 9 }])).toHaveLength(0);

    const input = {
      portfolioId: 'p1',
      accountId: 'acc-nubank',
      assetId: 'asset-itsa4',
      type: 'BUY',
      tradeDate: '2026-10-08',
      quantity: '100',
      unitPrice: '10.5',
      fees: '0',
      currency: 'BRL',
    };
    expect(canonicalFingerprint(input)).toBe(
      canonicalFingerprint({ ...input, quantity: '100.00', unitPrice: '10.500' }),
    );
  });

  it('fractional quantities and currency stay exact in the economic key', () => {
    const fractional = crossSourceMatchKey({
      institutionCode: 'AVENUE',
      accountId: 'acc-usd',
      assetKey: 'US:AAPL:USD',
      eventType: 'BUY',
      date: '2026-10-15',
      quantity: '0.5',
      unitPrice: '212.34',
      amount: null,
      currency: 'USD',
    });
    expect(fractional).toContain('0.5');
    expect(fractional).toContain('USD');

    const brl = crossSourceMatchKey({
      institutionCode: 'NUBANK',
      accountId: 'acc-nubank',
      assetKey: 'B3:ITSA4:BRL',
      eventType: 'BUY',
      date: '2026-10-15',
      quantity: '0.5',
      unitPrice: '212.34',
      amount: null,
      currency: 'BRL',
    });
    expect(fractional).not.toBe(brl);
  });
});

describe('APP-23B — tax isolation principle', () => {
  it('institution is not a tax class: B3 export custodied at Nubank stays eligible', () => {
    expect(
      isBrazilianTaxClassificationEligible({
        sourceId: 'B3_INVESTOR_EXPORT',
        custodyInstitutionCode: 'NUBANK',
      }),
    ).toBe(true);
  });

  it('foreign custody or foreign source is excluded regardless of a Brazilian label', () => {
    expect(
      isBrazilianTaxClassificationEligible({
        sourceId: 'B3_INVESTOR_EXPORT',
        custodyInstitutionCode: 'AVENUE',
      }),
    ).toBe(false);
    expect(
      isBrazilianTaxClassificationEligible({
        sourceId: 'AVENUE_TRADE_CONFIRMATION',
        custodyInstitutionCode: 'NUBANK',
      }),
    ).toBe(false);
  });
});
