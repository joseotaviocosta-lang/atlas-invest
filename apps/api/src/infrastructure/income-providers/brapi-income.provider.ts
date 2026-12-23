import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  PROVIDER_SOURCE_AUTHORITY_TIER,
  type IConfirmedIncomeProviderAdapter,
  type NormalizedProviderIncomeObservation,
  type ProviderAdapterErrorCode,
  type ProviderFetchBatchResult,
  type IncomeEventType,
} from '@atlas/income-engine';

export const BRAPI_PROVIDER_NAME = 'brapi.dev';
export const BRAPI_ADAPTER_VERSION = 'BRAPI_INCOME_V2_R1';
export const BRAPI_BASE_URL = 'https://brapi.dev';

const BrapiCashDividendRowSchema = z.object({
  assetIssued: z.string().optional(),
  symbol: z.string().optional(),
  paymentDate: z.string().nullable().optional(),
  rate: z.union([z.number(), z.string()]).nullable().optional(),
  rawRate: z.union([z.number(), z.string()]).nullable().optional(),
  relatedTo: z.string().nullable().optional(),
  approvedOn: z.string().nullable().optional(),
  isinCode: z.string().nullable().optional(),
  label: z.string().nullable().optional(),
  lastDatePrior: z.string().nullable().optional(),
  remarks: z.string().nullable().optional(),
  currency: z.string().nullable().optional(),
});

const BrapiDividendResponseSchema = z.object({
  // FII endpoint shape (validated live, R1A/HV01): top-level dividends[]
  dividends: z.array(BrapiCashDividendRowSchema).optional(),
  results: z
    .array(
      z.object({
        symbol: z.string().optional(),
        requestedSymbol: z.string().optional(),
        // APP-26D-R1-R1B: CURRENT stocks shape proven on real PETR4 payload
        data: z
          .object({
            cashDividends: z.array(BrapiCashDividendRowSchema).optional(),
            stockDividends: z.array(z.unknown()).optional(),
            subscriptions: z.array(z.unknown()).optional(),
          })
          .optional(),
        // Legacy shape retained explicitly (fixtures/R1 design docs)
        dividendsData: z
          .object({
            cashDividends: z.array(BrapiCashDividendRowSchema).optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

export type BrapiRawDividendRow = z.infer<typeof BrapiCashDividendRowSchema>;

function toIsoCivilDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(raw.trim());
  return m ? m[1]! : null;
}

function toDecimalString(val: number | string | null | undefined): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return null;
  return s;
}

export function mapBrapiLabelToIncomeType(
  rawLabel: string | null | undefined,
): IncomeEventType | 'UNSUPPORTED_INCOME_TYPE' {
  const norm = (rawLabel ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();

  if (norm === 'DIVIDENDO' || norm === 'DIVIDENDOS' || norm === 'DIVIDEND') return 'DIVIDEND';
  if (
    norm === 'JCP' ||
    norm === 'JSCP' ||
    norm.includes('JUROS SOBRE CAPITAL PROPRIO')
  ) {
    return 'JCP';
  }
  if (norm === 'RENDIMENTO' || norm === 'RENDIMENTOS') return 'FII_INCOME';
  return 'UNSUPPORTED_INCOME_TYPE';
}

export function normalizeBrapiTicker(raw: string | null | undefined): string {
  const cleaned = (raw ?? '').trim().toUpperCase().replace(/\.SA$/, '');
  const match = /^([A-Z]{4}\d{1,2})/.exec(cleaned);
  return match ? match[1]! : cleaned;
}

export function redactProviderSecret(input: string, secret?: string | null): string {
  let out = input.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]');
  out = out.replace(/([?&]token=)[^&\s]+/gi, '$1[REDACTED]');
  if (secret && secret.length > 0) {
    out = out.split(secret).join('[REDACTED]');
    // URL-error surfaces may carry the URL-encoded form of the token (R1A).
    const encoded = encodeURIComponent(secret);
    if (encoded !== secret) out = out.split(encoded).join('[REDACTED]');
  }
  return out;
}

/**
 * APP-26D-R1-R1A — brapi v2 dividends endpoints authenticate via the `token`
 * query parameter. `Authorization: Bearer` is rejected (HTTP 401, proven in
 * APP-26D-R1-HV01). The token must travel ONLY in this URL: callers must
 * never log `url` (use `redactProviderSecret` / endpointClass telemetry).
 */
export function buildBrapiDividendsUrl(params: {
  readonly path: string;
  readonly tickers: readonly string[];
  readonly startDate?: string;
  readonly token: string;
}): string {
  const qs = new URLSearchParams({
    symbols: params.tickers.join(','),
    includeRaw: 'true',
    token: params.token,
  });
  if (params.startDate) qs.set('startDate', params.startDate);
  return `${BRAPI_BASE_URL}${params.path}?${qs.toString()}`;
}

export function normalizeBrapiDividendRow(params: {
  readonly row: BrapiRawDividendRow;
  readonly fallbackTicker?: string;
  readonly observedAt: string;
}): NormalizedProviderIncomeObservation {
  const { row } = params;
  // R1B: real stocks rows carry an ISIN in assetIssued (e.g. BRPETRACNPR6),
  // not a ticker. Prefer explicit symbol, then the per-result fallback
  // ticker; only treat assetIssued as ticker-like when it actually looks
  // like one. normalizeBrapiTicker alone would mangle ISINs.
  const assetIssuedTickerLike = row.assetIssued && /^[A-Z]{4}\d{1,2}$/.test(row.assetIssued.trim().toUpperCase())
    ? row.assetIssued
    : null;
  const ticker = normalizeBrapiTicker(
    row.symbol ?? params.fallbackTicker ?? assetIssuedTickerLike ?? row.assetIssued ?? '',
  );
  const rawLabel = (row.label ?? '').trim();
  const normalizedIncomeType = mapBrapiLabelToIncomeType(rawLabel);
  const declaredDate = toIsoCivilDate(row.approvedOn);
  const recordDate = toIsoCivilDate(row.lastDatePrior);
  const paymentDate = toIsoCivilDate(row.paymentDate); // null preserved — never fabricated!
  const currency = (row.currency ?? 'BRL').trim().toUpperCase();

  // Strict rawRate semantics: prefer rawRate; NEVER silently substitute split-adjusted `rate`!
  const rawRate = toDecimalString(row.rawRate);
  const adjustedRateSeen = toDecimalString(row.rate);

  const normalizedPayload: Record<string, unknown> = {
    ticker,
    rawLabel,
    normalizedIncomeType,
    declaredDate,
    recordDate,
    paymentDate,
    rawRate,
    adjustedRateForAuditOnly: adjustedRateSeen,
    currency,
    isinCode: row.isinCode ?? null,
    relatedTo: row.relatedTo ?? null,
    remarks: row.remarks ?? null,
  };

  const rawPayloadHash = createHash('sha256')
    .update(JSON.stringify(row))
    .digest('hex');

  const observationFingerprint = createHash('sha256')
    .update(
      [
        BRAPI_PROVIDER_NAME,
        ticker,
        normalizedIncomeType,
        currency,
        recordDate ?? '',
        paymentDate ?? 'NULL',
        rawRate ?? 'NULL',
      ].join('|'),
    )
    .digest('hex');

  return Object.freeze({
    provider: BRAPI_PROVIDER_NAME,
    providerEventId: null, // brapi.dev does not guarantee a stable vendor UUID
    providerSourceType: 'COMMERCIAL_MARKET_DATA',
    sourceAuthorityTier: PROVIDER_SOURCE_AUTHORITY_TIER.COMMERCIAL_MARKET_DATA,
    adapterVersion: BRAPI_ADAPTER_VERSION,
    observedAt: params.observedAt,
    rawPayloadHash,
    observationFingerprint,
    ticker,
    normalizedIncomeType,
    rawLabel,
    observationStatus: 'CONFIRMED',
    currency,
    declaredDate,
    recordDate,
    exDate: null,
    paymentDate,
    rawRate,
    grossAmount: null,
    withholdingTax: null,
    normalizedPayload: Object.freeze(normalizedPayload),
  });
}

export class BrapiIncomeProviderAdapter implements IConfirmedIncomeProviderAdapter {
  public readonly providerName = BRAPI_PROVIDER_NAME;
  public readonly sourceClass = 'COMMERCIAL_MARKET_DATA' as const;
  public readonly sourceAuthorityTier = PROVIDER_SOURCE_AUTHORITY_TIER.COMMERCIAL_MARKET_DATA;
  public readonly adapterVersion = BRAPI_ADAPTER_VERSION;

  private readonly token: string | null;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options?: {
    readonly token?: string | null;
    readonly timeoutMs?: number;
    readonly maxRetries?: number;
    readonly fetchImpl?: typeof fetch;
  }) {
    this.token = options?.token !== undefined ? options.token : (process.env.BRAPI_API_TOKEN ?? null);
    this.timeoutMs = options?.timeoutMs ?? 10_000;
    this.maxRetries = options?.maxRetries ?? 2;
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  public isConfigured(): boolean {
    return Boolean(this.token && this.token.trim().length > 0);
  }

  private async fetchEndpoint(params: {
    readonly endpointClass: 'STOCKS_DIVIDENDS_V2' | 'FII_DIVIDENDS_V2';
    readonly path: string;
    readonly tickers: readonly string[];
    readonly startDate?: string;
    readonly observedAt: string;
  }): Promise<{
    readonly observations: readonly NormalizedProviderIncomeObservation[];
    readonly error: { readonly code: ProviderAdapterErrorCode; readonly message: string } | null;
    readonly metric: {
      readonly endpointClass: string;
      readonly assetCount: number;
      readonly httpStatus: number;
      readonly durationMs: number;
      readonly timestamp: string;
    };
  }> {
    // R1A: query-param auth only. Never Bearer, never both schemes.
    // `url` contains the secret: it is used solely for the fetch call below
    // and must never be logged (metrics/errors carry endpointClass only).
    const url = buildBrapiDividendsUrl({
      path: params.path,
      tickers: params.tickers,
      startDate: params.startDate,
      token: this.token ?? '',
    });
    const startMs = Date.now();
    let lastStatus = 0;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const res = await this.fetchImpl(url, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
          signal: controller.signal,
        });
        clearTimeout(timer);
        lastStatus = res.status;

        if (res.status === 401 || res.status === 403) {
          return {
            observations: [],
            error: {
              code: 'AUTHENTICATION_ERROR',
              message: `brapi.dev rejected credentials (HTTP ${res.status}) on ${params.endpointClass}.`,
            },
            metric: {
              endpointClass: params.endpointClass,
              assetCount: params.tickers.length,
              httpStatus: res.status,
              durationMs: Date.now() - startMs,
              timestamp: params.observedAt,
            },
          };
        }
        if (res.status === 429) {
          if (attempt < this.maxRetries) continue;
          return {
            observations: [],
            error: {
              code: 'RATE_LIMIT',
              message: `brapi.dev rate limit exceeded (HTTP 429) on ${params.endpointClass}.`,
            },
            metric: {
              endpointClass: params.endpointClass,
              assetCount: params.tickers.length,
              httpStatus: res.status,
              durationMs: Date.now() - startMs,
              timestamp: params.observedAt,
            },
          };
        }
        if (res.status >= 500) {
          if (attempt < this.maxRetries) continue;
          return {
            observations: [],
            error: {
              code: 'PROVIDER_UNAVAILABLE',
              message: `brapi.dev server error (HTTP ${res.status}) on ${params.endpointClass}.`,
            },
            metric: {
              endpointClass: params.endpointClass,
              assetCount: params.tickers.length,
              httpStatus: res.status,
              durationMs: Date.now() - startMs,
              timestamp: params.observedAt,
            },
          };
        }
        if (!res.ok) {
          return {
            observations: [],
            error: {
              code: 'MALFORMED_PAYLOAD',
              message: `Unexpected HTTP ${res.status} on ${params.endpointClass}.`,
            },
            metric: {
              endpointClass: params.endpointClass,
              assetCount: params.tickers.length,
              httpStatus: res.status,
              durationMs: Date.now() - startMs,
              timestamp: params.observedAt,
            },
          };
        }

        const json = await res.json();
        const parsed = BrapiDividendResponseSchema.safeParse(json);
        if (!parsed.success) {
          return {
            observations: [],
            error: {
              code: 'MALFORMED_PAYLOAD',
              message: `brapi.dev payload failed schema validation on ${params.endpointClass}.`,
            },
            metric: {
              endpointClass: params.endpointClass,
              assetCount: params.tickers.length,
              httpStatus: res.status,
              durationMs: Date.now() - startMs,
              timestamp: params.observedAt,
            },
          };
        }

        // R1B fail-closed schema policy: an explicitly present empty array
        // is a legitimate zero; a payload WITH results (or with neither
        // known key) but no cashDividends array in any supported shape is
        // a schema mismatch — never silently zero-as-success.
        const observations: NormalizedProviderIncomeObservation[] = [];
        let sawSupportedShape = false;
        let sawResultWithoutCashDividends = false;
        for (const row of parsed.data.dividends ?? []) {
          sawSupportedShape = true;
          observations.push(normalizeBrapiDividendRow({ row, observedAt: params.observedAt }));
        }
        if (parsed.data.dividends) sawSupportedShape = true;
        for (const resItem of parsed.data.results ?? []) {
          const rows = resItem.data?.cashDividends ?? resItem.dividendsData?.cashDividends;
          if (!rows) {
            sawResultWithoutCashDividends = true;
            continue;
          }
          sawSupportedShape = true;
          for (const row of rows) {
            observations.push(
              normalizeBrapiDividendRow({
                row,
                fallbackTicker: resItem.symbol ?? resItem.requestedSymbol,
                observedAt: params.observedAt,
              }),
            );
          }
        }
        if (!sawSupportedShape || sawResultWithoutCashDividends) {
          return {
            observations: [],
            error: {
              code: 'PROVIDER_SCHEMA_MISMATCH',
              message: `brapi.dev payload shape not recognized on ${params.endpointClass} (expected dividends[] or results[].data.cashDividends).`,
            },
            metric: {
              endpointClass: params.endpointClass,
              assetCount: params.tickers.length,
              httpStatus: res.status,
              durationMs: Date.now() - startMs,
              timestamp: params.observedAt,
            },
          };
        }

        return {
          observations,
          error: null,
          metric: {
            endpointClass: params.endpointClass,
            assetCount: params.tickers.length,
            httpStatus: res.status,
            durationMs: Date.now() - startMs,
            timestamp: params.observedAt,
          },
        };
      } catch (err) {
        clearTimeout(timer);
        if (attempt < this.maxRetries) continue;
        const msg = redactProviderSecret(
          err instanceof Error ? err.message : String(err),
          this.token,
        );
        return {
          observations: [],
          error: {
            code: msg.toLowerCase().includes('abort') ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
            message: `${params.endpointClass} failed: ${msg}`,
          },
          metric: {
            endpointClass: params.endpointClass,
            assetCount: params.tickers.length,
            httpStatus: lastStatus,
            durationMs: Date.now() - startMs,
            timestamp: params.observedAt,
          },
        };
      }
    }

    return {
      observations: [],
      error: { code: 'PROVIDER_UNAVAILABLE', message: `Exhausted retries on ${params.endpointClass}.` },
      metric: {
        endpointClass: params.endpointClass,
        assetCount: params.tickers.length,
        httpStatus: lastStatus,
        durationMs: Date.now() - startMs,
        timestamp: params.observedAt,
      },
    };
  }

  public async fetchConfirmedIncomeEvents(params: {
    readonly stockTickers: readonly string[];
    readonly fiiTickers: readonly string[];
    readonly startDate?: string;
  }): Promise<ProviderFetchBatchResult> {
    const observedAt = new Date().toISOString();

    if (!this.isConfigured()) {
      return {
        observations: [],
        partialFailure: false,
        errors: [
          {
            code: 'BRAPI_CREDENTIAL_NOT_CONFIGURED',
            message: 'BRAPI_API_TOKEN is not configured; refusing to fall back to scraping.',
          },
        ],
        requestMetrics: [],
      };
    }

    const observations: NormalizedProviderIncomeObservation[] = [];
    const errors: { code: ProviderAdapterErrorCode; message: string; ticker?: string }[] = [];
    const requestMetrics: ProviderFetchBatchResult['requestMetrics'][number][] = [];
    const symbolResults: NonNullable<ProviderFetchBatchResult['symbolResults']>[number][] = [];

    // R1B per-symbol isolation: fetch each ticker independently so one
    // provider rejection (e.g. per-ticker 401 INVALID_TOKEN on a valid
    // credential) never poisons the rest of the batch.
    const runSymbols = async (
      endpointClass: 'STOCKS_DIVIDENDS_V2' | 'FII_DIVIDENDS_V2',
      path: string,
      tickers: readonly string[],
    ) => {
      for (const ticker of tickers) {
        const res = await this.fetchEndpoint({
          endpointClass,
          path,
          tickers: [ticker],
          startDate: params.startDate,
          observedAt,
        });
        observations.push(...res.observations);
        requestMetrics.push(res.metric);
        if (res.error) {
          errors.push({ ...res.error, ticker });
          symbolResults.push({
            ticker,
            endpointClass,
            status: 'FAILED',
            httpStatus: res.metric.httpStatus,
            errorCode: res.error.code,
          });
        } else {
          symbolResults.push({
            ticker,
            endpointClass,
            status: 'SUCCEEDED',
            httpStatus: res.metric.httpStatus,
          });
        }
      }
    };

    if (params.stockTickers.length > 0) {
      await runSymbols('STOCKS_DIVIDENDS_V2', '/api/v2/stocks/dividends', params.stockTickers);
    }
    if (params.fiiTickers.length > 0) {
      await runSymbols('FII_DIVIDENDS_V2', '/api/v2/fii/dividends', params.fiiTickers);
    }

    // Global credential failure ONLY when no symbol succeeded and every
    // failure is an auth rejection (401/403). Otherwise a per-symbol 401
    // on a proven-valid token is PROVIDER_SYMBOL_REJECTED (coverage), and
    // the run is PARTIAL — never a false global AUTHENTICATION_ERROR.
    const anySuccess = symbolResults.some((s) => s.status === 'SUCCEEDED');
    let finalErrors = errors;
    if (!anySuccess && errors.length > 0 && errors.every((e) => e.code === 'AUTHENTICATION_ERROR')) {
      finalErrors = errors; // all-symbol auth failure: global classification stands
    } else if (anySuccess) {
      finalErrors = errors.map((e) =>
        e.code === 'AUTHENTICATION_ERROR'
          ? {
              ...e,
              code: 'PROVIDER_SYMBOL_REJECTED' as ProviderAdapterErrorCode,
              message: `Provider rejected symbol ${e.ticker ?? 'unknown'} (per-symbol rejection on valid credential; coverage unavailable for that run).`,
            }
          : e,
      );
      for (const s of symbolResults) {
        if (s.status === 'FAILED' && s.errorCode === 'AUTHENTICATION_ERROR') {
          (s as { errorCode: ProviderAdapterErrorCode }).errorCode = 'PROVIDER_SYMBOL_REJECTED';
        }
      }
    }

    return {
      observations,
      partialFailure: finalErrors.length > 0 && observations.length > 0,
      errors: finalErrors,
      requestMetrics,
      symbolResults,
    };
  }
}
