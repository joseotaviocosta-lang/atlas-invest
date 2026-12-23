import { Money, Quantity } from '@atlas/domain';

/**
 * APP-25A-B — pure, read-only patrimony reconciliation helpers.
 *
 * These helpers compare a domestic BRL snapshot (Atlas) with a domestic BRL
 * snapshot supplied by the owner (XP). They never write to the database, never
 * call a market-data provider and never convert currencies. Avenue/USD rows
 * are excluded from the XP × Atlas Brazil comparison by construction.
 *
 * All financial arithmetic uses the domain `Quantity` value object and exact
 * decimal strings. JavaScript floating point is never used.
 */

export type PatrimonyClassification =
  | 'MATCH'
  | 'QUANTITY_GAP'
  | 'MISSING_IN_ATLAS'
  | 'MISSING_IN_XP'
  | 'PRICE_GAP'
  | 'STALE_QUOTE'
  | 'ASSET_MAPPING_GAP'
  | 'CASH_OR_BALANCE'
  | 'INCOME_RECEIVABLE'
  | 'SCOPE_DIFFERENCE'
  | 'CORPORATE_ACTION_GAP'
  | 'UNKNOWN';

export type PatrimonyRowKind = 'POSITION' | 'CASH' | 'INCOME' | 'OTHER';

export interface AtlasPatrimonyRow {
  readonly ticker: string | null;
  readonly assetId?: string | null;
  readonly assetType: string;
  readonly currency: string;
  readonly kind?: PatrimonyRowKind;
  readonly quantity: string;
  readonly price: string | null;
  readonly quoteDate: string | null;
  readonly marketValue: string | null;
  readonly quoteFreshness?: 'FRESH' | 'STALE' | null;
}

export interface XpPatrimonyRow {
  readonly ticker: string | null;
  readonly assetType: string;
  readonly currency: string;
  readonly kind?: PatrimonyRowKind;
  readonly quantity: string;
  readonly price: string | null;
  readonly referenceDate: string | null;
  readonly marketValue: string | null;
}

export interface PatrimonyReconciliationRow {
  readonly key: string;
  readonly ticker: string | null;
  readonly assetType: string;
  readonly currency: string;
  readonly kind: PatrimonyRowKind;
  readonly atlasQuantity: string | null;
  readonly xpQuantity: string | null;
  readonly quantityDifference: string | null;
  readonly atlasPrice: string | null;
  readonly atlasQuoteDate: string | null;
  readonly xpPrice: string | null;
  readonly xpReferenceDate: string | null;
  readonly atlasMarketValue: string | null;
  readonly xpMarketValue: string | null;
  readonly valueDifference: string | null;
  readonly classification: PatrimonyClassification;
  readonly notes: string[];
}

export interface PatrimonyWaterfall {
  readonly atlasDomesticTotal: string;
  readonly xpDomesticTotal: string;
  readonly grossGap: string;
  readonly missingInAtlas: string;
  readonly missingInXp: string;
  readonly quantityGap: string;
  readonly priceGap: string;
  readonly staleQuote: string;
  readonly corporateActionGap: string;
  readonly rounding: string;
  readonly missingAssets: string;
  readonly cashAndBalances: string;
  readonly incomeReceivable: string;
  readonly explainedTotal: string;
  readonly unexplained: string;
  readonly balances: boolean;
}

export interface PatrimonyReconciliationResult {
  readonly baseCurrency: string;
  readonly rows: readonly PatrimonyReconciliationRow[];
  readonly waterfall: PatrimonyWaterfall;
  /** Rows excluded because their currency is not the base currency (no FX). */
  readonly excludedRows: readonly {
    ticker: string | null;
    currency: string;
    kind: PatrimonyRowKind;
  }[];
}

export interface BuildPatrimonyReconciliationInput {
  readonly atlas: readonly AtlasPatrimonyRow[];
  readonly xp: readonly XpPatrimonyRow[];
  readonly baseCurrency?: string;
  /** Monetary rounding tolerance only (default: 0.01). Never used for quantity. */
  readonly moneyTolerance?: string;
  /** Optional explicit corporate-action factors keyed by ticker. */
  readonly corporateActionFactors?: Readonly<Record<string, string>>;
}

const DEFAULT_TOLERANCE = '0.01';

function normalizeCurrency(value: string): string {
  return value.trim().toUpperCase();
}

function normalizeTicker(value: string | null): string | null {
  return value ? value.trim().toUpperCase() : null;
}

function rowKey(ticker: string | null, currency: string, kind: PatrimonyRowKind): string {
  // Cash/income rows without a ticker are keyed by kind so they never collapse
  // into a single unidentified bucket.
  return ticker ? `${ticker}|${currency}|${kind}` : `__${kind}__|${currency}`;
}

function decimal(value: string | null): string | null {
  if (value === null) return null;
  return Quantity.from(value).value;
}

function addMoney(a: string, b: string, currency: string): string {
  return Money.from(a, currency).add(Money.from(b, currency)).amount;
}

function subtractMoney(a: string, b: string, currency: string): string {
  return Money.from(a, currency).subtract(Money.from(b, currency)).amount;
}

function subtractDecimal(a: string, b: string): string {
  return Quantity.from(a).subtract(Quantity.from(b)).value;
}

function isZero(value: string): boolean {
  return Quantity.from(value).isZero();
}

function isNegative(value: string): boolean {
  return Quantity.from(value).isNegative();
}

function withinTolerance(value: string, tolerance: string, currency: string): boolean {
  const diff = Money.from(value, currency);
  const limit = Money.from(tolerance, currency);
  const magnitude = diff.isNegative() ? diff.negate() : diff;
  return magnitude.compare(limit) <= 0;
}

function kindOf(row: { kind?: PatrimonyRowKind }): PatrimonyRowKind {
  return row.kind ?? 'POSITION';
}

function matchesCorporateActionFactor(
  atlasQuantity: string,
  xpQuantity: string,
  factor: string,
): boolean {
  const atlas = Quantity.from(atlasQuantity);
  const xp = Quantity.from(xpQuantity);
  if (atlas.isZero() || xp.isZero()) return false;
  const expected = atlas.multiply(Quantity.from(factor));
  return expected.equals(xp);
}

function formatSigned(value: string): string {
  return Quantity.from(value).value;
}

export function classifyPatrimonyRow(input: {
  atlas: AtlasPatrimonyRow | null;
  xp: XpPatrimonyRow | null;
  tolerance: string;
  corporateActionFactor?: string;
}): { classification: PatrimonyClassification; notes: string[] } {
  const { atlas, xp, tolerance, corporateActionFactor } = input;
  const notes: string[] = [];

  if (!atlas && xp) {
    const kind = kindOf(xp);
    if (kind === 'CASH') return { classification: 'CASH_OR_BALANCE', notes };
    if (kind === 'INCOME') return { classification: 'INCOME_RECEIVABLE', notes };
    return { classification: 'MISSING_IN_ATLAS', notes };
  }
  if (atlas && !xp) {
    return { classification: 'MISSING_IN_XP', notes };
  }
  if (!atlas || !xp) {
    return { classification: 'UNKNOWN', notes: ['No comparable row.'] };
  }

  const atlasQty = Quantity.from(atlas.quantity);
  const xpQty = Quantity.from(xp.quantity);
  const quantityMatches = atlasQty.equals(xpQty);

  if (!quantityMatches) {
    if (
      corporateActionFactor &&
      matchesCorporateActionFactor(atlas.quantity, xp.quantity, corporateActionFactor)
    ) {
      return { classification: 'CORPORATE_ACTION_GAP', notes };
    }
    return { classification: 'QUANTITY_GAP', notes };
  }

  if (atlas.price === null || xp.price === null) {
    notes.push('Quantity matches but a price/reference is missing.');
    return { classification: 'UNKNOWN', notes };
  }

  const priceMatches = Quantity.from(atlas.price).equals(Quantity.from(xp.price));
  if (!priceMatches) {
    const atlasDate = atlas.quoteDate;
    const xpDate = xp.referenceDate;
    const stale =
      atlas.quoteFreshness === 'STALE' ||
      (atlasDate !== null && xpDate !== null && atlasDate < xpDate);
    if (stale) {
      notes.push(`Atlas quote ${atlasDate ?? '—'} predates XP reference ${xpDate ?? '—'}.`);
      return { classification: 'STALE_QUOTE', notes };
    }
    return { classification: 'PRICE_GAP', notes };
  }

  if (atlas.marketValue === null || xp.marketValue === null) {
    notes.push('Prices match but market value is unavailable on one side.');
    return { classification: 'UNKNOWN', notes };
  }
  const currency = normalizeCurrency(atlas.currency);
  const difference = subtractMoney(xp.marketValue, atlas.marketValue, currency);
  if (!withinTolerance(difference, tolerance, currency)) {
    notes.push('Prices match but total value differs beyond rounding tolerance.');
    return { classification: 'PRICE_GAP', notes };
  }
  return { classification: 'MATCH', notes };
}

function valueOf(row: AtlasPatrimonyRow | XpPatrimonyRow | null): string | null {
  return row?.marketValue ?? null;
}

export function buildPatrimonyReconciliation(
  input: BuildPatrimonyReconciliationInput,
): PatrimonyReconciliationResult {
  const baseCurrency = normalizeCurrency(input.baseCurrency ?? 'BRL');
  const tolerance = input.moneyTolerance ?? DEFAULT_TOLERANCE;

  const excludedRows: Array<{ ticker: string | null; currency: string; kind: PatrimonyRowKind }> =
    [];
  const atlasMap = new Map<string, AtlasPatrimonyRow>();
  const xpMap = new Map<string, XpPatrimonyRow>();

  for (const row of input.atlas) {
    const currency = normalizeCurrency(row.currency);
    if (currency !== baseCurrency) {
      excludedRows.push({ ticker: row.ticker, currency, kind: kindOf(row) });
      continue;
    }
    atlasMap.set(rowKey(normalizeTicker(row.ticker), currency, kindOf(row)), row);
  }
  for (const row of input.xp) {
    const currency = normalizeCurrency(row.currency);
    if (currency !== baseCurrency) {
      excludedRows.push({ ticker: row.ticker, currency, kind: kindOf(row) });
      continue;
    }
    xpMap.set(rowKey(normalizeTicker(row.ticker), currency, kindOf(row)), row);
  }

  const keys = [...new Set([...atlasMap.keys(), ...xpMap.keys()])].sort();
  const rows: PatrimonyReconciliationRow[] = [];

  for (const key of keys) {
    const atlas = atlasMap.get(key) ?? null;
    const xp = xpMap.get(key) ?? null;
    const ticker = normalizeTicker(atlas?.ticker ?? xp?.ticker ?? null);
    const kind = kindOf((atlas ?? xp)!);
    const currency = normalizeCurrency((atlas ?? xp)!.currency);
    const corporateActionFactor = ticker ? input.corporateActionFactors?.[ticker] : undefined;
    const { classification, notes } = classifyPatrimonyRow({
      atlas,
      xp,
      tolerance,
      corporateActionFactor,
    });

    const atlasQuantity = atlas ? Quantity.from(atlas.quantity).value : null;
    const xpQuantity = xp ? Quantity.from(xp.quantity).value : null;
    const quantityDifference = atlas && xp ? subtractDecimal(xp.quantity, atlas.quantity) : null;
    const atlasValue = valueOf(atlas);
    const xpValue = valueOf(xp);
    // A one-sided row still contributes its full value to the gap: XP-only is
    // positive (missing in Atlas), Atlas-only is negative (missing in XP).
    const valueDifference =
      atlasValue !== null || xpValue !== null
        ? subtractMoney(xpValue ?? '0', atlasValue ?? '0', currency)
        : null;

    rows.push({
      key,
      ticker,
      assetType: atlas?.assetType ?? xp?.assetType ?? 'UNKNOWN',
      currency,
      kind,
      atlasQuantity,
      xpQuantity,
      quantityDifference,
      atlasPrice: atlas?.price ?? null,
      atlasQuoteDate: atlas?.quoteDate ?? null,
      xpPrice: xp?.price ?? null,
      xpReferenceDate: xp?.referenceDate ?? null,
      atlasMarketValue: atlasValue,
      xpMarketValue: xpValue,
      valueDifference,
      classification,
      notes,
    });
  }

  const atlasTotal = atlasMap.size
    ? [...atlasMap.values()]
        .map((row) => row.marketValue)
        .filter((value): value is string => value !== null)
        .reduce((acc, value) => addMoney(acc, value, baseCurrency), '0')
    : '0';
  const xpTotal = xpMap.size
    ? [...xpMap.values()]
        .map((row) => row.marketValue)
        .filter((value): value is string => value !== null)
        .reduce((acc, value) => addMoney(acc, value, baseCurrency), '0')
    : '0';
  const grossGap = subtractMoney(xpTotal, atlasTotal, baseCurrency);

  const sums = {
    missingInAtlas: '0',
    missingInXp: '0',
    quantityGap: '0',
    priceGap: '0',
    staleQuote: '0',
    corporateActionGap: '0',
    rounding: '0',
    missingAssets: '0',
    cashAndBalances: '0',
    incomeReceivable: '0',
  } satisfies Record<string, string>;

  const addBase = (a: string, b: string): string => addMoney(a, b, baseCurrency);
  for (const row of rows) {
    if (row.valueDifference === null) continue;
    const value = row.valueDifference;
    switch (row.classification) {
      case 'MISSING_IN_ATLAS':
        sums.missingInAtlas = addBase(sums.missingInAtlas!, value);
        sums.missingAssets = addBase(sums.missingAssets!, value);
        break;
      case 'CASH_OR_BALANCE':
        sums.missingInAtlas = addBase(sums.missingInAtlas!, value);
        sums.cashAndBalances = addBase(sums.cashAndBalances!, value);
        break;
      case 'INCOME_RECEIVABLE':
        sums.missingInAtlas = addBase(sums.missingInAtlas!, value);
        sums.incomeReceivable = addBase(sums.incomeReceivable!, value);
        break;
      case 'MISSING_IN_XP':
        sums.missingInXp = addBase(sums.missingInXp!, value);
        break;
      case 'QUANTITY_GAP':
        sums.quantityGap = addBase(sums.quantityGap!, value);
        break;
      case 'PRICE_GAP':
        sums.priceGap = addBase(sums.priceGap!, value);
        break;
      case 'STALE_QUOTE':
        sums.staleQuote = addBase(sums.staleQuote!, value);
        break;
      case 'CORPORATE_ACTION_GAP':
        sums.corporateActionGap = addBase(sums.corporateActionGap!, value);
        break;
      case 'MATCH':
        sums.rounding = addBase(sums.rounding!, value);
        break;
      case 'SCOPE_DIFFERENCE':
      case 'ASSET_MAPPING_GAP':
      case 'UNKNOWN':
      default:
        break;
    }
  }

  const explainedTotal = [
    sums.missingInAtlas,
    sums.missingInXp,
    sums.quantityGap,
    sums.priceGap,
    sums.staleQuote,
    sums.corporateActionGap,
    sums.rounding,
  ].reduce((acc, value) => addBase(acc, value!), '0');
  const unexplained = subtractMoney(grossGap, explainedTotal, baseCurrency);

  return {
    baseCurrency,
    rows,
    excludedRows,
    waterfall: {
      atlasDomesticTotal: atlasTotal,
      xpDomesticTotal: xpTotal,
      grossGap,
      missingInAtlas: formatSigned(sums.missingInAtlas!),
      missingInXp: formatSigned(sums.missingInXp!),
      quantityGap: formatSigned(sums.quantityGap!),
      priceGap: formatSigned(sums.priceGap!),
      staleQuote: formatSigned(sums.staleQuote!),
      corporateActionGap: formatSigned(sums.corporateActionGap!),
      rounding: formatSigned(sums.rounding!),
      missingAssets: formatSigned(sums.missingAssets!),
      cashAndBalances: formatSigned(sums.cashAndBalances!),
      incomeReceivable: formatSigned(sums.incomeReceivable!),
      explainedTotal: formatSigned(explainedTotal),
      unexplained: formatSigned(unexplained),
      balances: isZero(
        subtractMoney(addMoney(explainedTotal, unexplained, baseCurrency), grossGap, baseCurrency),
      ),
    },
  };
}

/**
 * Guard used by the audit to prove that USD/Avenue rows are outside the BRL
 * comparison. Kept separate so callers can report scope without arithmetic.
 */
export function isDomesticBaseCurrency(currency: string, baseCurrency = 'BRL'): boolean {
  return normalizeCurrency(currency) === normalizeCurrency(baseCurrency);
}

/** True when the signed quantity difference is exactly zero. */
export function isExactQuantityMatch(difference: string): boolean {
  return isZero(decimal(difference) ?? '0');
}

/** True when the signed value difference is non-negative. */
export function isPositiveDifference(value: string): boolean {
  return !isNegative(decimal(value) ?? '0') && !isZero(decimal(value) ?? '0');
}
