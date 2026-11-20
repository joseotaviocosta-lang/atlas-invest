/**
 * APP-23C — Avenue / foreign ingestion foundation (pure).
 *
 * Prepares the shape of an international investment preview WITHOUT parsing any
 * real document. It encodes the boundaries that must survive the future parser:
 *
 * - native currency is never replaced by a converted amount;
 * - a foreign asset key requires ticker + exchange + currency (ticker alone is
 *   not identity);
 * - foreign withholding is not Brazilian IRRF and never feeds the BR engines;
 * - cash, FX and unsupported corporate actions are declared gaps instead of
 *   fabricated securities/events;
 * - preview is stateless: nothing is written and nothing is merged.
 */

import type {
  CanonicalInstitutionCode,
  ImportPreviewWarning,
} from './institution-sources';
import { crossSourceMatchKey } from './institution-sources';
import { normalizeDecimalValue } from './fingerprint';

// ---------------------------------------------------------------------------
// Event kinds
// ---------------------------------------------------------------------------

export const FOREIGN_EVENT_KINDS = [
  'BUY',
  'SELL',
  'DIVIDEND',
  'WITHHOLDING',
  'CASH_DEPOSIT',
  'CASH_WITHDRAWAL',
  'FX',
  'FEE',
  'CORPORATE_ACTION',
] as const;
export type ForeignEventKind = (typeof FOREIGN_EVENT_KINDS)[number];

/**
 * Conceptual mapping to canonical ledger transaction types. `null` means the
 * ledger has no safe canonical representation today (documented gap) — the
 * preview may still show the row, but confirm must not invent a type.
 */
export const FOREIGN_EVENT_LEDGER_MAPPING: Readonly<
  Record<ForeignEventKind, string | null>
> = Object.freeze({
  BUY: 'BUY',
  SELL: 'SELL',
  DIVIDEND: 'DIVIDEND',
  // Foreign withholding is not IRRF and has no ledger type of its own.
  WITHHOLDING: null,
  CASH_DEPOSIT: 'DEPOSIT',
  CASH_WITHDRAWAL: 'WITHDRAWAL',
  // BRL→USD remittance is not a security trade.
  FX: null,
  FEE: 'FEE',
  // Splits/mergers/spin-offs remain discovery-required.
  CORPORATE_ACTION: null,
});

/** Events that the ledger can represent today. */
export function hasCanonicalLedgerType(kind: ForeignEventKind): boolean {
  return FOREIGN_EVENT_LEDGER_MAPPING[kind] !== null;
}

// ---------------------------------------------------------------------------
// Asset identity (foreign)
// ---------------------------------------------------------------------------

export interface ForeignAssetIdentityInput {
  readonly ticker: string | null | undefined;
  readonly exchange: string | null | undefined;
  readonly currency: string | null | undefined;
}

export interface ForeignAssetRef {
  readonly id: string;
  readonly ticker: string;
  readonly exchange: string;
  readonly currency: string;
  readonly type: string;
  readonly status: string;
}

export type ForeignAssetResolution =
  | {
      readonly status: 'RESOLVED';
      readonly asset: ForeignAssetRef;
      readonly assetKey: string;
    }
  | {
      readonly status: 'AMBIGUOUS';
      readonly asset: null;
      readonly assetKey: string;
      readonly candidates: readonly ForeignAssetRef[];
    }
  | {
      readonly status: 'UNKNOWN_EXCHANGE' | 'UNKNOWN_SECURITY' | 'MISSING_CURRENCY';
      readonly asset: null;
      readonly assetKey: null;
    };

/** Canonical foreign key: exchange + ticker + currency (never ticker alone). */
export function foreignAssetKey(input: ForeignAssetIdentityInput): string | null {
  const ticker = input.ticker?.trim().toUpperCase();
  const exchange = input.exchange?.trim().toUpperCase();
  const currency = input.currency?.trim().toUpperCase();
  if (!ticker || !exchange || !currency) return null;
  return `${exchange}:${ticker}:${currency}`;
}

/**
 * Resolves a foreign asset only when ticker + exchange + currency are present
 * and match exactly one known asset. It never creates an asset and never falls
 * back to ticker-only matching.
 */
export function resolveForeignAsset(
  input: ForeignAssetIdentityInput,
  assets: readonly ForeignAssetRef[],
): ForeignAssetResolution {
  const ticker = input.ticker?.trim().toUpperCase();
  const exchange = input.exchange?.trim().toUpperCase();
  const currency = input.currency?.trim().toUpperCase();

  if (!currency) return { status: 'MISSING_CURRENCY', asset: null, assetKey: null };
  if (!exchange) return { status: 'UNKNOWN_EXCHANGE', asset: null, assetKey: null };
  if (!ticker) return { status: 'UNKNOWN_SECURITY', asset: null, assetKey: null };

  const key = `${exchange}:${ticker}:${currency}`;
  const matches = assets.filter(
    (asset) =>
      asset.ticker.trim().toUpperCase() === ticker &&
      asset.exchange.trim().toUpperCase() === exchange &&
      asset.currency.trim().toUpperCase() === currency,
  );

  if (matches.length === 1) return { status: 'RESOLVED', asset: matches[0]!, assetKey: key };
  if (matches.length > 1) {
    return { status: 'AMBIGUOUS', asset: null, assetKey: key, candidates: [...matches] };
  }
  return { status: 'UNKNOWN_SECURITY', asset: null, assetKey: null };
}

// ---------------------------------------------------------------------------
// Preview contract (foreign)
// ---------------------------------------------------------------------------

/**
 * Optional FX metadata. Derived data only: never required for ingestion and
 * never used as the dedupe key (the native amount is the truth).
 */
export interface ForeignFxMetadata {
  readonly fxRate: string;
  readonly fxRateDate: string;
  readonly fxSource: string;
  readonly convertedAmount: string;
  readonly convertedCurrency: string;
}

export interface ForeignPreviewRow {
  readonly rowNumber: number;
  readonly sourceId: string;
  readonly institutionCode: CanonicalInstitutionCode | null;
  readonly accountId: string | null;
  /** Civil date from the document (`YYYY-MM-DD`), never timezone-shifted. */
  readonly date: string;
  readonly settlementDate: string | null;
  readonly assetKey: string | null;
  readonly assetTicker: string | null;
  readonly exchange: string | null;
  readonly eventKind: ForeignEventKind;
  readonly quantity: string | null;
  readonly unitPrice: string | null;
  readonly grossAmount: string | null;
  readonly fees: string | null;
  /** Foreign withholding (never IRRF). Null when the document has none. */
  readonly withholding: string | null;
  readonly withholdingKind: 'FOREIGN_WITHHOLDING' | null;
  readonly netAmount: string | null;
  readonly currency: string;
  readonly fx: ForeignFxMetadata | null;
  readonly taxStatus: 'FOREIGN_TAX_UNSUPPORTED';
  readonly status: 'READY' | 'NEEDS_REVIEW' | 'UNSUPPORTED';
  readonly warnings: readonly ImportPreviewWarning[];
}

export interface ForeignPreviewInput {
  readonly rowNumber: number;
  readonly sourceId: string;
  readonly institutionCode: CanonicalInstitutionCode | null;
  readonly accountId?: string | null;
  readonly date: string;
  readonly settlementDate?: string | null;
  readonly ticker?: string | null;
  readonly exchange?: string | null;
  readonly eventKind: ForeignEventKind;
  readonly quantity?: string | null;
  readonly unitPrice?: string | null;
  readonly grossAmount?: string | null;
  readonly fees?: string | null;
  readonly withholding?: string | null;
  readonly netAmount?: string | null;
  readonly currency: string;
  readonly fx?: ForeignFxMetadata | null;
  readonly knownAssets?: readonly ForeignAssetRef[];
  readonly hasAccount?: boolean;
}

const SECURITY_EVENTS: ReadonlySet<ForeignEventKind> = new Set(['BUY', 'SELL', 'DIVIDEND']);

/**
 * Builds one foreign preview row, preserving the document's exact numbers.
 * No calculation is performed: gross/withholding/net are copied verbatim.
 */
export function buildForeignPreviewRow(input: ForeignPreviewInput): ForeignPreviewRow {
  const warnings = new Set<ImportPreviewWarning>();
  const currency = input.currency.trim().toUpperCase();

  if (!currency) warnings.add('MISSING_CURRENCY');

  const isSecurityEvent = SECURITY_EVENTS.has(input.eventKind);
  let assetKey: string | null = null;
  let ticker: string | null = input.ticker?.trim().toUpperCase() ?? null;
  let exchange: string | null = input.exchange?.trim().toUpperCase() ?? null;

  if (isSecurityEvent) {
    const resolution = input.knownAssets
      ? resolveForeignAsset(
          { ticker: input.ticker, exchange: input.exchange, currency },
          input.knownAssets,
        )
      : null;

    if (resolution) {
      if (resolution.status === 'RESOLVED') {
        assetKey = resolution.assetKey;
      } else if (resolution.status === 'AMBIGUOUS') {
        assetKey = resolution.assetKey;
        warnings.add('UNKNOWN_SECURITY');
      } else if (resolution.status === 'MISSING_CURRENCY') {
        warnings.add('MISSING_CURRENCY');
      } else if (resolution.status === 'UNKNOWN_EXCHANGE') {
        warnings.add('UNKNOWN_EXCHANGE');
      } else {
        warnings.add('UNKNOWN_SECURITY');
      }
    } else {
      assetKey = foreignAssetKey({ ticker, exchange, currency });
      if (!exchange) warnings.add('UNKNOWN_EXCHANGE');
      if (!ticker) warnings.add('UNKNOWN_SECURITY');
    }
  }

  if (!hasCanonicalLedgerType(input.eventKind)) {
    warnings.add('UNSUPPORTED_EVENT');
  }
  if (input.hasAccount === false) warnings.add('UNKNOWN_ACCOUNT');

  const ledgerMapped = hasCanonicalLedgerType(input.eventKind);
  const needsReview =
    warnings.has('MISSING_CURRENCY') ||
    warnings.has('UNKNOWN_ACCOUNT') ||
    warnings.has('UNKNOWN_EXCHANGE') ||
    warnings.has('UNKNOWN_SECURITY');
  const status: ForeignPreviewRow['status'] = !ledgerMapped
    ? 'UNSUPPORTED'
    : needsReview
      ? 'NEEDS_REVIEW'
      : 'READY';

  const withholding = input.withholding ?? null;

  return Object.freeze({
    rowNumber: input.rowNumber,
    sourceId: input.sourceId,
    institutionCode: input.institutionCode,
    accountId: input.accountId ?? null,
    date: input.date,
    settlementDate: input.settlementDate ?? null,
    assetKey,
    assetTicker: ticker,
    exchange,
    eventKind: input.eventKind,
    quantity: input.quantity ?? null,
    unitPrice: input.unitPrice ?? null,
    grossAmount: input.grossAmount ?? null,
    fees: input.fees ?? null,
    withholding,
    withholdingKind: withholding !== null ? 'FOREIGN_WITHHOLDING' : null,
    netAmount: input.netAmount ?? null,
    currency,
    fx: input.fx ?? null,
    taxStatus: 'FOREIGN_TAX_UNSUPPORTED',
    status,
    warnings: Object.freeze([...warnings].sort() as ImportPreviewWarning[]),
  });
}

/** Dividend identity for future dedupe — source is intentionally excluded. */
export function foreignDividendMatchKey(input: {
  institutionCode: CanonicalInstitutionCode | null;
  accountId: string | null;
  assetKey: string | null;
  paymentDate: string;
  grossAmount: string | null;
  currency: string;
}): string {
  return [
    'DIVIDEND',
    input.institutionCode ?? 'UNKNOWN_INSTITUTION',
    input.accountId ?? 'UNSPECIFIED_ACCOUNT',
    input.assetKey ?? 'UNKNOWN_ASSET',
    input.paymentDate,
    normalizeDecimalValue(input.grossAmount),
    input.currency.trim().toUpperCase(),
  ].join('|');
}

/**
 * Trade identity for cross-source matching. Reuses the APP-23A contract with
 * the NATIVE amount/currency: converted BRL never participates.
 */
export function foreignTradeMatchKey(input: {
  institutionCode: CanonicalInstitutionCode | null;
  accountId: string | null;
  assetKey: string | null;
  eventKind: 'BUY' | 'SELL';
  date: string;
  quantity: string | null;
  unitPrice: string | null;
  grossAmount: string | null;
  currency: string;
}): string {
  return crossSourceMatchKey({
    institutionCode: input.institutionCode,
    accountId: input.accountId,
    assetKey: input.assetKey,
    eventType: input.eventKind,
    date: input.date,
    quantity: input.quantity,
    unitPrice: input.unitPrice,
    amount: input.grossAmount,
    currency: input.currency,
  });
}

// ---------------------------------------------------------------------------
// Declared gaps
// ---------------------------------------------------------------------------

/**
 * Capabilities that the current ledger does NOT model safely for foreign
 * accounts. They stay explicit so no future parser silently invents a
 * representation.
 */
export const FOREIGN_INGESTION_GAPS = [
  'CASH_MODEL_GAP',
  'FOREIGN_WITHHOLDING_PERSISTENCE_GAP',
  'SECURITY_IDENTIFIER_GAP',
  'FX_EVENT_GAP',
  'CORPORATE_ACTION_GAP',
] as const;
export type ForeignIngestionGap = (typeof FOREIGN_INGESTION_GAPS)[number];

export const FOREIGN_INGESTION_GAP_NOTES: Readonly<Record<ForeignIngestionGap, string>> =
  Object.freeze({
    CASH_MODEL_GAP:
      'Saldo em caixa USD não é uma posição de custódia; não criar asset fictício "USD". Persistência de caixa fica para fase futura.',
    FOREIGN_WITHHOLDING_PERSISTENCE_GAP:
      'O ledger de proventos guarda um único valor; retenção estrangeira (FOREIGN_WITHHOLDING) não tem campo persistido e nunca é IRRF.',
    SECURITY_IDENTIFIER_GAP:
      'Asset identifica (ticker, exchange, currency). CUSIP/ISIN ainda não existe; o parser futuro deve exigir exchange explícita.',
    FX_EVENT_GAP:
      'Remessa BRL→USD não é trade nem tipo canônico do ledger; requer modelagem própria (funding/exchange/fees).',
    CORPORATE_ACTION_GAP:
      'Splits, mergers e spin-offs de ativos estrangeiros permanecem não suportados até descoberta de documento real.',
  });

// ---------------------------------------------------------------------------
// Foreign dividend dedupe (APP-23F)
// ---------------------------------------------------------------------------

export interface ForeignDividendEvidence {
  readonly rowNumber: number;
  readonly sourceId: string;
  readonly institutionCode: CanonicalInstitutionCode | null;
  readonly accountId: string | null;
  readonly assetKey: string | null;
  readonly paymentDate: string;
  readonly grossAmount: string | null;
  readonly withholding: string | null;
  readonly currency: string;
}

/**
 * Groups the same dividend seen in different documents. Gross/date/asset/account
 * identify the event; a divergent withholding (or net) turns it into a conflict
 * instead of a duplicate. Nothing is merged.
 */
export function findForeignDividendDuplicates(
  rows: readonly ForeignDividendEvidence[],
): readonly {
  readonly classification: 'POSSIBLE_DUPLICATE' | 'CONFLICTING_SOURCE';
  readonly rowNumbers: readonly number[];
  readonly sourceIds: readonly string[];
  readonly note: string;
}[] {
  const groups = new Map<string, ForeignDividendEvidence[]>();
  for (const row of rows) {
    const key = foreignDividendMatchKey({
      institutionCode: row.institutionCode,
      accountId: row.accountId,
      assetKey: row.assetKey,
      paymentDate: row.paymentDate,
      grossAmount: row.grossAmount,
      currency: row.currency,
    });
    const bucket = groups.get(key);
    if (bucket) bucket.push(row);
    else groups.set(key, [row]);
  }

  const result: {
    classification: 'POSSIBLE_DUPLICATE' | 'CONFLICTING_SOURCE';
    rowNumbers: readonly number[];
    sourceIds: readonly string[];
    note: string;
  }[] = [];

  for (const group of groups.values()) {
    const sourceIds = [...new Set(group.map((row) => row.sourceId))].sort();
    if (sourceIds.length < 2) continue;
    const withholdings = new Set(group.map((row) => normalizeDecimalValue(row.withholding)));
    const conflict = withholdings.size > 1;
    result.push({
      classification: conflict ? 'CONFLICTING_SOURCE' : 'POSSIBLE_DUPLICATE',
      rowNumbers: group.map((row) => row.rowNumber).sort((a, b) => a - b),
      sourceIds,
      note: conflict
        ? 'Mesmo provento com retenção divergente entre fontes; revisão humana necessária.'
        : 'Mesmo provento reportado por fontes distintas; não mesclar automaticamente.',
    });
  }
  return result;
}