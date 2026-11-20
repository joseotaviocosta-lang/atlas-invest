import { describe, expect, it } from 'vitest';
import {
  BRAZILIAN_TAX_VENUES,
  isBrazilianTaxAsset,
  isForeignOrUnknownTaxAsset,
  resolveAssetTaxJurisdiction,
  taxJurisdictionLabel,
} from '@atlas/domain';

/**
 * APP-23E — canonical tax jurisdiction boundary (pure).
 *
 * Jurisdiction is proven from the asset's venue and currency. The institution is
 * deliberately absent: a Brazilian broker can custody a foreign asset.
 */

describe('APP-23E — asset tax jurisdiction', () => {
  it('classifies Brazilian venues as BRAZIL', () => {
    expect(resolveAssetTaxJurisdiction({ exchange: 'BVMF', currency: 'BRL' })).toBe('BRAZIL');
    expect(resolveAssetTaxJurisdiction({ exchange: 'B3', currency: 'BRL' })).toBe('BRAZIL');
    expect(resolveAssetTaxJurisdiction({ exchange: 'b3 s.a.', currency: 'BRL' })).toBe('BRAZIL');
    expect(isBrazilianTaxAsset({ exchange: 'BVMF', currency: 'BRL' })).toBe(true);
  });

  it('classifies foreign venues as FOREIGN regardless of currency formatting', () => {
    expect(resolveAssetTaxJurisdiction({ exchange: 'NASDAQ', currency: 'USD' })).toBe('FOREIGN');
    expect(resolveAssetTaxJurisdiction({ exchange: 'NYSE', currency: 'USD' })).toBe('FOREIGN');
    expect(resolveAssetTaxJurisdiction({ exchange: 'NYSEARCA', currency: 'USD' })).toBe('FOREIGN');
    expect(resolveAssetTaxJurisdiction({ exchange: 'LSE', currency: 'GBP' })).toBe('FOREIGN');
    expect(isBrazilianTaxAsset({ exchange: 'NASDAQ', currency: 'USD' })).toBe(false);
  });

  it('fails closed when jurisdiction cannot be proven', () => {
    expect(resolveAssetTaxJurisdiction({ exchange: '', currency: 'BRL' })).toBe('UNKNOWN');
    expect(resolveAssetTaxJurisdiction({ exchange: null, currency: 'USD' })).toBe('UNKNOWN');
    expect(resolveAssetTaxJurisdiction({ exchange: undefined, currency: undefined })).toBe('UNKNOWN');
    // Currency alone is never enough to decide the Brazilian side.
    expect(isBrazilianTaxAsset({ exchange: null, currency: 'BRL' })).toBe(false);
    expect(isForeignOrUnknownTaxAsset({ exchange: null, currency: 'BRL' })).toBe(true);
  });

  it('keeps the same ticker on different venues in different jurisdictions', () => {
    const br = { exchange: 'BVMF', currency: 'BRL' };
    const us = { exchange: 'NASDAQ', currency: 'USD' };
    expect(resolveAssetTaxJurisdiction(br)).not.toBe(resolveAssetTaxJurisdiction(us));
  });

  it('exposes a readable label and the Brazilian venue allow-list', () => {
    expect(taxJurisdictionLabel('BRAZIL')).toBe('Brasil');
    expect(taxJurisdictionLabel('FOREIGN')).toBe('Exterior');
    expect(taxJurisdictionLabel('UNKNOWN')).toBe('Não identificada');
    expect(BRAZILIAN_TAX_VENUES).toContain('BVMF');
    expect(BRAZILIAN_TAX_VENUES).toContain('B3');
  });
});
