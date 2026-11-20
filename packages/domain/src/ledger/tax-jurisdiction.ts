/**
 * APP-23E — tax jurisdiction boundary.
 *
 * The fiscal nature of an asset is NOT determined by `Asset.type` (a foreign
 * stock and a Brazilian stock are both `STOCK`). It is determined by where the
 * asset is admitted/listed and in which currency it is denominated.
 *
 * This module is pure and dependency-free on purpose: the API, the tax routing
 * and the import layer must share ONE rule, never scatter `currency === 'USD'`
 * checks across the codebase.
 *
 * Rules (fail closed):
 * - a known Brazilian venue (B3/BVMF/Bovespa) => BRAZIL;
 * - a non-empty, non-Brazilian venue => FOREIGN;
 * - missing/unknown venue => UNKNOWN (never treated as Brazilian).
 *
 * Currency corroborates but never decides alone: USD without venue is UNKNOWN,
 * and an institution (Avenue/Nubank) is never consulted.
 */

export const TAX_JURISDICTIONS = ['BRAZIL', 'FOREIGN', 'UNKNOWN'] as const;
export type TaxJurisdiction = (typeof TAX_JURISDICTIONS)[number];

/** Venues that admit Brazilian tax-relevant instruments today. */
export const BRAZILIAN_TAX_VENUES: readonly string[] = Object.freeze([
  'B3',
  'B3SA',
  'BVMF',
  'BMFBOVESPA',
  'BOVESPA',
  'BRASILBOLSABALCAO',
]);

function normalizeVenue(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function normalizeCurrency(value: string | null | undefined): string {
  return (value ?? '').trim().toUpperCase();
}

export interface AssetJurisdictionInput {
  readonly exchange?: string | null;
  readonly currency?: string | null;
}

/**
 * Resolves the fiscal jurisdiction of an asset from persisted fields only.
 * The institution/account is deliberately not part of the input: a Brazilian
 * broker can custody a foreign asset and vice versa.
 */
export function resolveAssetTaxJurisdiction(input: AssetJurisdictionInput): TaxJurisdiction {
  const venue = normalizeVenue(input.exchange);
  const currency = normalizeCurrency(input.currency);

  if (BRAZILIAN_TAX_VENUES.includes(venue)) {
    // A Brazilian venue is the admission place; currency only flags a
    // currency-mismatch quality issue downstream (never reclassifies to foreign).
    return 'BRAZIL';
  }

  if (venue !== '') {
    // Any other explicit venue (NASDAQ, NYSE, NYSEARCA, LSE, ...) is foreign
    // for Brazilian tax purposes, regardless of the currency.
    return currency === '' ? 'FOREIGN' : 'FOREIGN';
  }

  // No venue: currency alone cannot prove the fiscal nature (ADR: no heuristic).
  return 'UNKNOWN';
}

/** True only when the asset is provably admitted on a Brazilian venue. */
export function isBrazilianTaxAsset(input: AssetJurisdictionInput): boolean {
  return resolveAssetTaxJurisdiction(input) === 'BRAZIL';
}

/**
 * True when the asset must be routed away from every Brazilian tax engine.
 * UNKNOWN fails closed: unproven is not Brazilian.
 */
export function isForeignOrUnknownTaxAsset(input: AssetJurisdictionInput): boolean {
  return resolveAssetTaxJurisdiction(input) !== 'BRAZIL';
}

/** Human-facing label used by read models/UI (never a tax conclusion). */
export function taxJurisdictionLabel(jurisdiction: TaxJurisdiction): string {
  if (jurisdiction === 'BRAZIL') return 'Brasil';
  if (jurisdiction === 'FOREIGN') return 'Exterior';
  return 'Não identificada';
}
