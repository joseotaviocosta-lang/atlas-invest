/**
 * APP-26D-R1-R1A — brapi query-param auth regression suite.
 *
 * Proves ONLY the auth-scheme fix: token travels as properly URL-encoded
 * `?token=` query parameter, NO `Authorization: Bearer` header is emitted,
 * includeRaw=true preserved on both endpoints, and the secret never appears
 * in serialized errors, request telemetry, or redacted URL/error surfaces.
 * Normalization/reconciliation semantics are intentionally untouched here
 * (covered by app-26d-r1-income-provider-adapter-foundation.test.ts).
 */
import { describe, expect, it } from 'vitest';
import {
  BrapiIncomeProviderAdapter,
  buildBrapiDividendsUrl,
  redactProviderSecret,
} from '../../apps/api/src/infrastructure/income-providers/brapi-income.provider';

const SECRET = 'r1a-secret-token_value.123';

interface CapturedCall {
  readonly url: string;
  readonly init: RequestInit;
}

function capturingFetch(
  respond: (url: string) => Response,
  captured: CapturedCall[],
): typeof fetch {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    captured.push({ url: u, init: init ?? {} });
    return respond(u);
  }) as typeof fetch;
}

const okEmpty = () =>
  new Response(JSON.stringify({ dividends: [] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

describe('APP-26D-R1-R1A query-param auth', () => {
  it('A/B/M: stocks request uses ?token= and emits NO Authorization/Bearer header; includeRaw preserved', async () => {
    const captured: CapturedCall[] = [];
    const adapter = new BrapiIncomeProviderAdapter({
      token: SECRET,
      maxRetries: 0,
      fetchImpl: capturingFetch(okEmpty, captured),
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(res.errors).toEqual([]);
    expect(captured).toHaveLength(1);
    const call = captured[0]!;
    const parsed = new URL(call.url);
    expect(parsed.pathname).toBe('/api/v2/stocks/dividends');
    expect(parsed.searchParams.get('token')).toBe(SECRET);
    expect(parsed.searchParams.get('includeRaw')).toBe('true');
    expect(parsed.searchParams.get('symbols')).toBe('PETR4');
    const headers = (call.init.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
    expect(JSON.stringify(call.init)).not.toContain('Bearer');
  });

  it('K/L: FII request uses /api/v2/fii/dividends, ?token= and includeRaw=true; no Bearer', async () => {
    const captured: CapturedCall[] = [];
    const adapter = new BrapiIncomeProviderAdapter({
      token: SECRET,
      maxRetries: 0,
      fetchImpl: capturingFetch(okEmpty, captured),
    });
    await adapter.fetchConfirmedIncomeEvents({ stockTickers: [], fiiTickers: ['MXRF11'] });
    const parsed = new URL(captured[0]!.url);
    expect(parsed.pathname).toBe('/api/v2/fii/dividends');
    expect(parsed.searchParams.get('token')).toBe(SECRET);
    expect(parsed.searchParams.get('includeRaw')).toBe('true');
    expect(JSON.stringify(captured[0]!.init)).not.toContain('Bearer');
  });

  it('C: token is URL-encoded safely (special chars round-trip only via decoding)', async () => {
    const weird = 'tok en+/=&?#value';
    const url = buildBrapiDividendsUrl({ path: '/api/v2/stocks/dividends', tickers: ['PETR4'], token: weird });
    const parsed = new URL(url);
    expect(parsed.searchParams.get('token')).toBe(weird);
    // Raw secret must not appear verbatim in the constructed URL string.
    expect(url).not.toContain(weird);
    expect(parsed.searchParams.get('includeRaw')).toBe('true');
  });

  it('D/O: request telemetry and serialized errors never contain the secret', async () => {
    const captured: CapturedCall[] = [];
    const adapter = new BrapiIncomeProviderAdapter({
      token: SECRET,
      maxRetries: 0,
      fetchImpl: capturingFetch(() => new Response('unauthorized', { status: 401 }), captured),
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: ['MXRF11'] });
    const serialized = JSON.stringify(res);
    expect(serialized).not.toContain(SECRET);
    expect(serialized).not.toContain(encodeURIComponent(SECRET));
    expect(serialized).not.toContain('Bearer');
    for (const m of res.requestMetrics) {
      expect(m.endpointClass).toMatch(/STOCKS_DIVIDENDS_V2|FII_DIVIDENDS_V2/);
      expect(JSON.stringify(m)).not.toContain(SECRET);
    }
  });

  it('E/N: thrown fetch error carrying the full URL is redacted (plain + encoded forms)', async () => {
    const adapter = new BrapiIncomeProviderAdapter({
      token: SECRET,
      maxRetries: 0,
      fetchImpl: (async (url: string | URL | Request) => {
        throw new Error(`fetch failed for ${String(url)}`);
      }) as typeof fetch,
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(res.errors[0]?.code).toBe('PROVIDER_UNAVAILABLE');
    expect(res.errors[0]?.message).not.toContain(SECRET);
    expect(res.errors[0]?.message).toContain('[REDACTED]');
    expect(JSON.stringify(res.errors)).not.toContain('token=' + SECRET);
  });

  it('F: redactProviderSecret sanitizes response/error URL surfaces', () => {
    const url = buildBrapiDividendsUrl({ path: '/api/v2/fii/dividends', tickers: ['MXRF11'], token: SECRET });
    const redacted = redactProviderSecret(`GET ${url} failed`, SECRET);
    expect(redacted).not.toContain(SECRET);
    expect(redacted).toContain('/api/v2/fii/dividends?');
    expect(redacted).toContain('token=[REDACTED]');
    // Encoded-form secret in an error message is also stripped.
    expect(redactProviderSecret(`err ${encodeURIComponent(SECRET)}`, SECRET)).not.toContain(encodeURIComponent(SECRET));
  });

  it('G: missing token still fails closed with zero fetch calls', async () => {
    let calls = 0;
    const adapter = new BrapiIncomeProviderAdapter({
      token: null,
      fetchImpl: (async () => {
        calls += 1;
        return okEmpty();
      }) as typeof fetch,
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(calls).toBe(0);
    expect(res.errors[0]?.code).toBe('BRAPI_CREDENTIAL_NOT_CONFIGURED');
    expect(res.observations).toEqual([]);
  });

  it('H: post-fix 401 maps to AUTHENTICATION_ERROR (distinct from missing env)', async () => {
    const adapter = new BrapiIncomeProviderAdapter({
      token: SECRET,
      maxRetries: 0,
      fetchImpl: capturingFetch(() => new Response('no', { status: 401 }), []),
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(res.errors[0]?.code).toBe('AUTHENTICATION_ERROR');
    expect(res.requestMetrics[0]?.httpStatus).toBe(401);
  });

  it('I: 429 behavior unchanged (RATE_LIMIT after retries exhausted)', async () => {
    const adapter = new BrapiIncomeProviderAdapter({
      token: SECRET,
      maxRetries: 0,
      fetchImpl: capturingFetch(() => new Response('slow down', { status: 429 }), []),
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(res.errors[0]?.code).toBe('RATE_LIMIT');
    expect(res.requestMetrics[0]?.httpStatus).toBe(429);
  });

  it('J: timeout/abort behavior unchanged and redacted', async () => {
    const adapter = new BrapiIncomeProviderAdapter({
      token: SECRET,
      maxRetries: 0,
      fetchImpl: (async () => {
        throw new Error(`AbortError: signal aborted while fetching ?token=${SECRET}`);
      }) as typeof fetch,
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(res.errors[0]?.code).toBe('TIMEOUT');
    expect(res.errors[0]?.message).not.toContain(SECRET);
  });

  it('normalization surface untouched: real-shaped row still normalizes via rawRate/lastDatePrior', async () => {
    const adapter = new BrapiIncomeProviderAdapter({
      token: SECRET,
      maxRetries: 0,
      fetchImpl: capturingFetch(
        () =>
          new Response(
            JSON.stringify({
              dividends: [
                {
                  symbol: 'PETR4',
                  label: 'DIVIDENDO',
                  lastDatePrior: '2026-11-20',
                  paymentDate: null,
                  rawRate: '0.47155',
                  rate: '9.99999',
                },
              ],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
        [],
      ),
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(res.observations).toHaveLength(1);
    const obs = res.observations[0]!;
    expect(obs.normalizedIncomeType).toBe('DIVIDEND');
    expect(obs.rawRate).toBe('0.47155');
    expect(obs.recordDate).toBe('2026-11-20');
    expect(obs.paymentDate).toBeNull();
  });
});
