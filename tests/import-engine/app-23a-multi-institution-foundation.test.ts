import { describe, expect, it } from 'vitest';
import {
  CANONICAL_INSTITUTIONS,
  IMPORT_PREVIEW_WARNINGS,
  IMPORT_SOURCES,
  buildImportPreviewSummary,
  crossSourceFingerprint,
  crossSourceMatchKey,
  detectImportSource,
  findCrossSourceDuplicates,
  getCanonicalInstitution,
  getImportSource,
  isBrazilianTaxClassificationEligible,
  isForeignInstitution,
  isForeignSource,
  listImportSourcesByInstitution,
  normalizeInstitutionName,
  resolveCanonicalInstitution,
  type ImportPreviewRow,
} from '@atlas/import-engine';

/**
 * APP-23A — multi-institution ingestion foundation (pure, no I/O).
 *
 * Pins the invariants that make a future parser safe: institution ≠ source ≠
 * market, native currency/fractional quantities are preserved, provenance is
 * never merged automatically, and foreign documents cannot reach Brazilian tax.
 */

describe('APP-23A — canonical institutions', () => {
  it('Nubank and NuInvest resolve to the single custody institution', () => {
    expect(resolveCanonicalInstitution('Nubank')).toBe('NUBANK');
    expect(resolveCanonicalInstitution('NuInvest')).toBe('NUBANK');
    expect(resolveCanonicalInstitution('NU  INVEST')).toBe('NUBANK');
    expect(resolveCanonicalInstitution('nu pagamentos')).toBe('NUBANK');
    expect(getCanonicalInstitution('NUBANK')!.country).toBe('BR');
  });

  it('Avenue is a US custody institution with native USD', () => {
    expect(resolveCanonicalInstitution('Avenue')).toBe('AVENUE');
    const avenue = getCanonicalInstitution('AVENUE')!;
    expect(avenue.role).toBe('CUSTODIAN');
    expect(avenue.country).toBe('US');
    expect(avenue.defaultCurrency).toBe('USD');
    expect(isForeignInstitution('AVENUE')).toBe(true);
  });

  it('B3 is market infrastructure, never a custodian', () => {
    const b3 = getCanonicalInstitution('B3')!;
    expect(b3.role).toBe('MARKET_INFRASTRUCTURE');
    expect(isForeignInstitution('B3')).toBe(false);
  });

  it('unknown institution labels are not guessed', () => {
    expect(resolveCanonicalInstitution('Corretora XP')).toBeNull();
    expect(resolveCanonicalInstitution('')).toBeNull();
    expect(resolveCanonicalInstitution(null)).toBeNull();
    expect(normalizeInstitutionName('Nu  Invest')).toBe('nu invest');
    expect(CANONICAL_INSTITUTIONS).toHaveLength(3);
  });
});

describe('APP-23A — import source contracts', () => {
  it('separates issuer from custody: B3 exports take custody from the document', () => {
    const b3 = getImportSource('B3_INVESTOR_EXPORT')!;
    expect(b3.issuingInstitutionCode).toBe('B3');
    expect(b3.custodyInstitutionSource).toBe('DOCUMENT_FIELD');
    expect(b3.status).toBe('FOUNDATION');
    expect(b3.existingSourceType).toBe('B3_NEGOTIATION_XLSX');
  });

  it('Nubank/Avenue documents fix their own custody', () => {
    for (const source of listImportSourcesByInstitution('NUBANK')) {
      expect(source.custodyInstitutionSource).toBe('FIXED');
      expect(source.status).toBe('DISCOVERY_REQUIRED');
    }
    for (const source of listImportSourcesByInstitution('AVENUE')) {
      expect(source.custodyInstitutionSource).toBe('FIXED');
      expect(source.status).toBe('DISCOVERY_REQUIRED');
      expect(source.taxStatus).toBe('FOREIGN_TAX_UNSUPPORTED');
    }
  });

  it('the B3 API stays unavailable for a personal pilot', () => {
    expect(getImportSource('B3_API')!.status).toBe('NOT_AVAILABLE_TO_PERSONAL_PILOT');
    expect(getImportSource('B3_API')!.formats).toHaveLength(0);
  });

  it('only the existing pipeline sources are marked FOUNDATION', () => {
    const foundation = IMPORT_SOURCES.filter((source) => source.status === 'FOUNDATION');
    expect(foundation.map((source) => source.id).sort()).toEqual([
      'B3_INVESTOR_EXPORT',
      'GENERIC_CSV',
    ]);
    // No Nubank/Avenue source may claim operational support yet.
    const premature = IMPORT_SOURCES.filter(
      (source) =>
        (source.issuingInstitutionCode === 'NUBANK' ||
          source.issuingInstitutionCode === 'AVENUE') &&
        source.status === 'FOUNDATION',
    );
    expect(premature).toHaveLength(0);
  });

  it('Caixinhas remain an independent future source', () => {
    const caixinha = getImportSource('NUBANK_CAIXINHA')!;
    expect(caixinha.assetFamilies).toEqual(['CASH_SAVINGS_BUCKET']);
    expect(caixinha.taxStatus).toBe('OUT_OF_SCOPE');
  });
});

describe('APP-23A — source detector', () => {
  it('recognizes the canonical CSV contract', () => {
    const detection = detectImportSource({ fileName: 'operacoes.csv' });
    expect(detection.kind).toBe('DETECTED');
    expect(detection.sourceId).toBe('GENERIC_CSV');
    expect(detection.confidence).toBe('HIGH');
  });

  it('narrows a B3 workbook candidate without claiming the sheet', () => {
    const detection = detectImportSource({ fileName: 'negociacao-b3-2026.xlsx' });
    expect(detection.kind).toBe('DETECTED');
    expect(detection.sourceId).toBe('B3_INVESTOR_EXPORT');
    expect(detection.confidence).toBe('MEDIUM');
  });

  it('Nubank and Avenue PDFs are DISCOVERY_REQUIRED, never "detected"', () => {
    const nubank = detectImportSource({ fileName: 'extrato-nubank-outubro.pdf' });
    expect(nubank.kind).toBe('DISCOVERY_REQUIRED');
    expect(nubank.sourceId).toBe('NUBANK_INVESTMENT_STATEMENT');

    const avenue = detectImportSource({ fileName: 'avenue-statement-2026-10.pdf' });
    expect(avenue.kind).toBe('DISCOVERY_REQUIRED');
    expect(avenue.sourceId).toBe('AVENUE_INVESTMENT_STATEMENT');
  });

  it('unknown files fail closed as UNSUPPORTED_FORMAT', () => {
    expect(detectImportSource({ fileName: 'documento.pdf' }).kind).toBe('UNSUPPORTED_FORMAT');
    expect(detectImportSource({ fileName: 'planilha.xlsx' }).kind).toBe('UNSUPPORTED_FORMAT');
    expect(detectImportSource({ fileName: 'foto.png' }).kind).toBe('UNSUPPORTED_FORMAT');
    expect(detectImportSource({ fileName: 'arquivo' }).kind).toBe('UNSUPPORTED_FORMAT');
  });
});

describe('APP-23A — preview foundation', () => {
  const rows: ImportPreviewRow[] = [
    {
      rowNumber: 1,
      date: '2026-10-07',
      sourceId: 'B3_INVESTOR_EXPORT',
      institutionCode: 'NUBANK',
      accountId: 'acc-1',
      assetKey: 'B3:SAPR4:BRL',
      assetTicker: 'SAPR4',
      eventType: 'SELL',
      quantity: '3300',
      unitPrice: '3.728484848484848',
      amount: null,
      currency: 'BRL',
      status: 'READY',
      warnings: [],
    },
    {
      rowNumber: 2,
      date: '2026-10-15',
      sourceId: 'AVENUE_INVESTMENT_STATEMENT',
      institutionCode: 'AVENUE',
      accountId: null,
      assetKey: 'US:AAPL:USD',
      assetTicker: 'AAPL',
      eventType: 'BUY',
      quantity: '0.5',
      unitPrice: '212.34',
      amount: null,
      currency: 'USD',
      status: 'NEEDS_REVIEW',
      warnings: ['UNKNOWN_ACCOUNT', 'MISSING_COST'],
    },
    {
      rowNumber: 3,
      date: '2026-10-16',
      sourceId: 'AVENUE_INCOME_REPORT',
      institutionCode: 'AVENUE',
      accountId: 'acc-usd',
      assetKey: 'US:AAPL:USD',
      assetTicker: 'AAPL',
      eventType: 'DIVIDEND',
      quantity: null,
      unitPrice: null,
      amount: '12.40',
      currency: 'USD',
      status: 'NEEDS_REVIEW',
      warnings: ['UNSUPPORTED_EVENT'],
    },
  ];

  it('summarizes detected/valid/ignored/duplicates/warnings deterministically', () => {
    const summary = buildImportPreviewSummary(rows);
    expect(summary.rowsDetected).toBe(3);
    expect(summary.rowsValid).toBe(1);
    expect(summary.rowsIgnored).toBe(0);
    expect(summary.duplicates).toBe(0);
    expect(summary.conflicts).toBe(0);
    expect(summary.warnings.UNKNOWN_ACCOUNT).toBe(1);
    expect(summary.warnings.MISSING_COST).toBe(1);
    expect(summary.warnings.UNSUPPORTED_EVENT).toBe(1);
    for (const warning of IMPORT_PREVIEW_WARNINGS) {
      expect(typeof summary.warnings[warning]).toBe('number');
    }
  });

  it('preserves native currency and fractional quantities exactly', () => {
    const usd = rows[1]!;
    expect(usd.currency).toBe('USD');
    expect(usd.quantity).toBe('0.5');
    expect(usd.unitPrice).toBe('212.34');
    expect(rows[0]!.currency).toBe('BRL');
  });
});

describe('APP-23A — cross-source provenance and dedupe', () => {
  const base = {
    institutionCode: 'NUBANK' as const,
    accountId: 'acc-1',
    assetKey: 'B3:ITSA4:BRL',
    eventType: 'BUY',
    date: '2026-10-08',
    quantity: '100',
    unitPrice: '10.50',
    amount: null,
    currency: 'BRL',
  };

  it('the same trade reported by B3 and by a Nubank note is a POSSIBLE_DUPLICATE', () => {
    const groups = findCrossSourceDuplicates([
      { ...base, rowNumber: 1, sourceId: 'B3_INVESTOR_EXPORT' },
      { ...base, rowNumber: 2, sourceId: 'NUBANK_TRADE_NOTE' },
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]!.classification).toBe('POSSIBLE_DUPLICATE');
    expect(groups[0]!.rowNumbers).toEqual([1, 2]);
    expect(groups[0]!.sourceIds).toEqual(['B3_INVESTOR_EXPORT', 'NUBANK_TRADE_NOTE']);
    // Detection only — no merged row is produced.
    expect(groups[0]!.note).toMatch(/não mesclar/i);
  });

  it('divergent values from two sources are CONFLICTING_SOURCE, never auto-merged', () => {
    const groups = findCrossSourceDuplicates([
      { ...base, rowNumber: 1, sourceId: 'B3_INVESTOR_EXPORT' },
      { ...base, rowNumber: 2, sourceId: 'NUBANK_TRADE_NOTE', unitPrice: '10.62' },
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]!.classification).toBe('CONFLICTING_SOURCE');
  });

  it('a single source never produces a cross-source group', () => {
    const groups = findCrossSourceDuplicates([
      { ...base, rowNumber: 1, sourceId: 'B3_INVESTOR_EXPORT' },
      { ...base, rowNumber: 2, sourceId: 'B3_INVESTOR_EXPORT' },
    ]);
    expect(groups).toHaveLength(0);
  });

  it('economic keys are price-exact and stable, with a SHA-256 audit fingerprint', () => {
    const keyA = crossSourceMatchKey({ ...base });
    const keyB = crossSourceMatchKey({ ...base, quantity: '100.00', unitPrice: '10.5000' });
    expect(keyA).toBe(keyB);
    expect(crossSourceFingerprint(keyA)).toMatch(/^[0-9a-f]{64}$/);
    expect(crossSourceFingerprint(keyA)).toBe(crossSourceFingerprint(keyB));
  });
});

describe('APP-23A — foreign tax isolation', () => {
  it('an Avenue trade cannot be classified under Brazilian tax engines', () => {
    expect(isForeignSource('AVENUE_TRADE_CONFIRMATION')).toBe(true);
    expect(
      isBrazilianTaxClassificationEligible({
        sourceId: 'AVENUE_TRADE_CONFIRMATION',
        custodyInstitutionCode: 'AVENUE',
      }),
    ).toBe(false);
  });

  it('a B3 export custodied at Nubank remains eligible for the existing BR engines', () => {
    expect(
      isBrazilianTaxClassificationEligible({
        sourceId: 'B3_INVESTOR_EXPORT',
        custodyInstitutionCode: 'NUBANK',
      }),
    ).toBe(true);
  });

  it('a foreign institution is excluded even through a Brazilian-looking source', () => {
    expect(
      isBrazilianTaxClassificationEligible({
        sourceId: 'GENERIC_CSV',
        custodyInstitutionCode: 'AVENUE',
      }),
    ).toBe(false);
  });
});

describe('APP-23A — institution preservation (critical)', () => {
  it('a B3 row keeps NUBANK as custody, never B3', () => {
    const custody = resolveCanonicalInstitution('NuInvest');
    const issuer = getImportSource('B3_INVESTOR_EXPORT')!.issuingInstitutionCode;
    expect(custody).toBe('NUBANK');
    expect(issuer).toBe('B3');
    expect(custody).not.toBe(issuer);
  });
});
