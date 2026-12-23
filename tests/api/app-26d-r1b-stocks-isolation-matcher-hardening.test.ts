/**
 * APP-26D-R1-R1B — stocks schema drift + per-symbol isolation + matcher hardening.
 *
 * Bug 1: real stocks payload is results[].data.cashDividends (adapter read
 * dividendsData) -> 0 observations. Legacy dividendsData still supported;
 * unknown shape must fail closed as PROVIDER_SCHEMA_MISMATCH, never silent 0.
 * Bug 2: one ticker's 401 must not poison the batch (per-symbol isolation,
 * PARTIAL semantics, no false global auth failure when token proven valid).
 * Bug 3: grossAmount/amountPerUnit equality alone must never establish
 * economic identity for recurring events (MXRF11 real regression).
 */
import { describe, expect, it } from 'vitest';
import { TransactionFactory, type Transaction } from '@atlas/domain';
import {
  projectCanonicalIncomeEvents,
  runProviderReconciliationDryRun,
  type CanonicalIncomeEvent,
  type IncomeEventRevisionInput,
  type NormalizedProviderIncomeObservation,
} from '@atlas/income-engine';
import {
  BrapiIncomeProviderAdapter,
  normalizeBrapiDividendRow,
} from '../../apps/api/src/infrastructure/income-providers/brapi-income.provider';

const SECRET = 'r1b-fake-secret-token';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ACCOUNT_BRL = '00000000-0000-4000-8000-000000000005';
const ASSET_PETR4 = '11111111-1111-4111-8111-111111111111';
const ASSET_MXRF11 = '22222222-2222-4222-8222-222222222222';

const OBSERVED = '2026-12-18T18:00:00Z';

function petr4Row(overrides: Record<string, unknown> = {}) {
  return {
    assetIssued: 'BRPETRACNPR6',
    paymentDate: '2027-03-22T03:00:00.000Z',
    rate: 0.3619396,
    rawRate: 0.3619396,
    approvedOn: '2026-12-02T03:00:00.000Z',
    isinCode: 'BRPETRACNPR6',
    label: 'DIVIDENDO',
    lastDatePrior: '2026-12-21T03:00:00.000Z',
    exDate: '2026-12-22T03:00:00.000Z',
    remarks: '',
    ...overrides,
  };
}

function adapterWith(responder: (url: string) => Response, captured?: string[]) {
  return new BrapiIncomeProviderAdapter({
    token: SECRET,
    maxRetries: 0,
    fetchImpl: (async (url: string | URL | Request) => {
      const u = String(url);
      captured?.push(u);
      return responder(u);
    }) as typeof fetch,
  });
}

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('R1B-A stocks schema', () => {
  it('A1/B: results[].data.cashDividends parses; ISIN assetIssued does not become ticker; future event fields correct', async () => {
    const adapter = adapterWith(() =>
      jsonRes({
        results: [
          {
            requestedSymbol: 'PETR4',
            symbol: 'PETR4',
            changed: false,
            data: { cashDividends: [petr4Row()], stockDividends: [], subscriptions: [] },
          },
        ],
        requestedAt: '2026-12-18T00:00:00Z',
        took: '10ms',
      }),
    );
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(res.errors).toEqual([]);
    expect(res.observations).toHaveLength(1);
    const o = res.observations[0]!;
    expect(o.ticker).toBe('PETR4');
    expect(o.normalizedIncomeType).toBe('DIVIDEND');
    expect(o.recordDate).toBe('2026-12-21');
    expect(o.paymentDate).toBe('2027-03-22');
    expect(o.declaredDate).toBe('2026-12-02');
    expect(o.rawRate).toBe('0.3619396');
  });

  it('A1b: many rows parse (180-row shaped fixture)', async () => {
    const rows = Array.from({ length: 180 }, (_, i) =>
      petr4Row({ label: i % 2 ? 'JCP' : 'DIVIDENDO', rawRate: '0.1', rate: '0.1' }),
    );
    const adapter = adapterWith(() => jsonRes({ results: [{ symbol: 'PETR4', data: { cashDividends: rows } }] }));
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(res.errors).toEqual([]);
    expect(res.observations).toHaveLength(180);
  });

  it('A2: legacy dividendsData.cashDividends still parses', async () => {
    const adapter = adapterWith(() =>
      jsonRes({ results: [{ symbol: 'PETR4', dividendsData: { cashDividends: [petr4Row({ symbol: 'PETR4' })] } }] }),
    );
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(res.errors).toEqual([]);
    expect(res.observations).toHaveLength(1);
    expect(res.observations[0]!.ticker).toBe('PETR4');
  });

  it('A3: unknown shape fails closed as PROVIDER_SCHEMA_MISMATCH, never silent zero', async () => {
    const adapter = adapterWith(() => jsonRes({ results: [{ symbol: 'PETR4', mystery: { rows: [] } }] }));
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(res.observations).toEqual([]);
    expect(res.errors[0]?.code).toBe('PROVIDER_SCHEMA_MISMATCH');
    expect(res.symbolResults?.[0]?.errorCode).toBe('PROVIDER_SCHEMA_MISMATCH');
  });

  it('A3b: payload with neither known key fails closed', async () => {
    const adapter = adapterWith(() => jsonRes({ unexpected: 12345 }));
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4'], fiiTickers: [] });
    expect(res.observations).toEqual([]);
    expect(res.errors[0]?.code).toBe('PROVIDER_SCHEMA_MISMATCH');
  });

  it('A4: explicit empty dividends[] is legitimate zero (FII shape)', async () => {
    const adapter = adapterWith(() => jsonRes({ dividends: [] }));
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: [], fiiTickers: ['MXRF11'] });
    expect(res.errors).toEqual([]);
    expect(res.observations).toEqual([]);
    expect(res.symbolResults?.[0]?.status).toBe('SUCCEEDED');
  });
});

describe('R1B-C per-symbol isolation', () => {
  it('C: PETR4 200 + MXRF11 200 + FESA4 401 -> positives processed, FESA4 isolated, no global auth error', async () => {
    const adapter = adapterWith((url) => {
      if (url.includes('symbols=FESA4')) return jsonRes({ error: true, message: 'Token invalido', code: 'INVALID_TOKEN' }, 401);
      if (url.includes('/fii/')) return jsonRes({ dividends: [{ symbol: 'MXRF11', label: 'RENDIMENTO', lastDatePrior: '2026-11-30', paymentDate: '2026-12-14', rawRate: '0.095' }] });
      return jsonRes({ results: [{ symbol: 'PETR4', data: { cashDividends: [petr4Row()] } }] });
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4', 'FESA4'], fiiTickers: ['MXRF11'] });
    expect(res.observations.map((o) => o.ticker).sort()).toEqual(['MXRF11', 'PETR4']);
    expect(res.symbolResults).toHaveLength(3);
    const fesa = res.symbolResults!.find((s) => s.ticker === 'FESA4')!;
    expect(fesa.status).toBe('FAILED');
    expect(fesa.errorCode).toBe('PROVIDER_SYMBOL_REJECTED');
    expect(res.errors.map((e) => e.code)).not.toContain('AUTHENTICATION_ERROR');
    expect(res.errors.find((e) => e.ticker === 'FESA4')?.code).toBe('PROVIDER_SYMBOL_REJECTED');
    expect(res.partialFailure).toBe(true);
    expect(JSON.stringify(res.errors)).not.toContain(SECRET);
  });

  it('C2: all symbols 401 -> global AUTHENTICATION_ERROR stands', async () => {
    const adapter = adapterWith(() => jsonRes({ error: true }, 401));
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4', 'FESA4'], fiiTickers: [] });
    expect(res.observations).toEqual([]);
    expect(res.errors.every((e) => e.code === 'AUTHENTICATION_ERROR')).toBe(true);
    expect(res.partialFailure).toBe(false);
  });

  it('C3: one timeout + one success -> success kept, PARTIAL semantics via errors', async () => {
    const adapter = new BrapiIncomeProviderAdapter({
      token: SECRET,
      maxRetries: 0,
      fetchImpl: (async (url: string | URL | Request) => {
        if (String(url).includes('symbols=FESA4')) throw new Error('AbortError: signal aborted');
        return jsonRes({ results: [{ symbol: 'PETR4', data: { cashDividends: [petr4Row()] } }] });
      }) as typeof fetch,
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4', 'FESA4'], fiiTickers: [] });
    expect(res.observations).toHaveLength(1);
    expect(res.symbolResults!.find((s) => s.ticker === 'FESA4')?.errorCode).toBe('TIMEOUT');
    expect(res.partialFailure).toBe(true);
  });

  it('C4: one schema mismatch + one success -> success kept', async () => {
    const adapter = adapterWith((url) => {
      if (url.includes('symbols=FESA4')) return jsonRes({ results: [{ symbol: 'FESA4', wat: 1 }] });
      return jsonRes({ results: [{ symbol: 'PETR4', data: { cashDividends: [petr4Row()] } }] });
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4', 'FESA4'], fiiTickers: [] });
    expect(res.observations).toHaveLength(1);
    expect(res.symbolResults!.find((s) => s.ticker === 'FESA4')?.errorCode).toBe('PROVIDER_SCHEMA_MISMATCH');
  });

  it('C5: one 429 + one success -> success kept, 429 isolated', async () => {
    const adapter = adapterWith((url) => {
      if (url.includes('symbols=FESA4')) return new Response('slow down', { status: 429 });
      return jsonRes({ results: [{ symbol: 'PETR4', data: { cashDividends: [petr4Row()] } }] });
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4', 'FESA4'], fiiTickers: [] });
    expect(res.observations).toHaveLength(1);
    expect(res.symbolResults!.find((s) => s.ticker === 'FESA4')?.errorCode).toBe('RATE_LIMIT');
  });
});

// ---------- Matcher fixtures ----------
function revInput(over: Partial<IncomeEventRevisionInput>): IncomeEventRevisionInput {
  return {
    id: 'rev-1',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_MXRF11,
    ticker: 'MXRF11',
    identityKey: 'idk-1',
    revisionNumber: 1,
    incomeType: 'FII_INCOME',
    status: 'PAID',
    currency: 'BRL',
    declaredDate: null,
    recordDate: null,
    exDate: null,
    paymentDate: '2026-11-16',
    eligibleQuantity: '620',
    amountPerUnit: '0.095',
    grossAmount: '58.9',
    withholdingTax: null,
    netAmount: '58.9',
    paidTransactionId: null,
    provenance: { sourceType: 'B3_FILE', sourceName: 'B3', sourceReference: 'b3', externalId: null, observedAt: OBSERVED, metadata: null },
    createdAt: OBSERVED,
    ...over,
  };
}

function obs(over: Partial<NormalizedProviderIncomeObservation> = {}): NormalizedProviderIncomeObservation {
  return normalizeBrapiDividendRow({
    row: { symbol: 'MXRF11', label: 'RENDIMENTO', lastDatePrior: '2026-10-30', paymentDate: '2026-11-16', approvedOn: null, rawRate: '0.095', rate: '0.095' },
    observedAt: OBSERVED,
  }) as NormalizedProviderIncomeObservation;
}
void obs;

const LEDGER: Transaction[] = [
  TransactionFactory.createBuy({
    id: '00000000-0000-4000-8000-000000000601',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    assetId: ASSET_MXRF11,
    quantity: '620',
    unitPrice: '10',
    currency: 'BRL',
    tradeDate: '2025-01-10',
  }),
];

function runDry(providerObs: NormalizedProviderIncomeObservation[], canonical: CanonicalIncomeEvent[]) {
  return runProviderReconciliationDryRun({
    provider: 'brapi.dev',
    portfolioId: PORTFOLIO_ID,
    accountId: ACCOUNT_BRL,
    referenceDate: '2026-11-30',
    assetIdByTicker: new Map([['MXRF11', ASSET_MXRF11], ['PETR4', ASSET_PETR4]]),
    ledgerTransactions: LEDGER,
    existingCanonicalEvents: canonical,
    fetchResult: { observations: providerObs, partialFailure: false, errors: [], requestMetrics: [] },
  });
}

function canon(revs: IncomeEventRevisionInput[]) {
  return projectCanonicalIncomeEvents({ revisions: revs });
}

describe('R1B-D matcher hardening', () => {
  it('D1/D2: same grossAmount AND same amountPerUnit but different record/payment dates -> NOT matched as existing', () => {
    const existing = canon([
      revInput({ id: 'r1', identityKey: 'idk-jan', paymentDate: '2026-02-16', recordDate: '2026-01-30' }),
      revInput({ id: 'r2', identityKey: 'idk-feb', paymentDate: '2026-03-16', recordDate: '2026-02-27' }),
    ]);
    // Provider event: record 2026-10-30 / payment 2026-11-16 (same amounts 0.095 / gross 58.9)
    const result = runDry([obs()], existing);
    expect(result.items[0]!.outcome).not.toBe('MATCHED_EXISTING_EVENT');
    expect(result.items[0]!.outcome).not.toBe('AMBIGUOUS_MATCH');
  });

  it('D3: same asset+type+recordDate with corroborating amount -> single candidate (conflict vs stronger B3 when status/net diverge, never ambiguous-by-amount)', () => {
    const existing = canon([
      revInput({ id: 'r1', identityKey: 'idk-jan', paymentDate: '2026-02-16', recordDate: '2026-01-30' }),
      revInput({ id: 'r2', identityKey: 'idk-oct', paymentDate: '2026-11-16', recordDate: '2026-10-30' }),
    ]);
    const result = runDry([obs()], existing);
    // Exactly one date-identity candidate (idk-oct). Canonical PAID vs provider
    // CONFIRMED diverges -> tier 100 wins -> SOURCE_CONFLICT (fail-closed).
    expect(result.items[0]!.outcome).toBe('SOURCE_CONFLICT');
    expect(result.items[0]!.matchedIdentityKey).toBe('idk-oct');
  });

  it('D3b: exact date+amount+status-compatible match -> MATCHED_EXISTING_EVENT', () => {
    const existing = canon([
      revInput({
        id: 'r2',
        identityKey: 'idk-oct',
        paymentDate: '2026-11-16',
        recordDate: '2026-10-30',
        status: 'PAYABLE',
        provenance: { sourceType: 'PROVIDER', sourceName: 'brapi.dev', sourceReference: 'x', externalId: null, observedAt: OBSERVED, metadata: null },
      }),
    ]);
    const result = runDry([obs()], existing);
    expect(result.items[0]!.outcome).toBe('MATCHED_EXISTING_EVENT');
  });

  it('D4: same recordDate identity, changed paymentDate, authority permits (canonical MANUAL tier 30) -> REVISION_REQUIRED', () => {
    const existing = canon([
      revInput({
        id: 'r2',
        identityKey: 'idk-oct',
        paymentDate: '2026-11-20',
        recordDate: '2026-10-30',
        status: 'PAYABLE',
        provenance: { sourceType: 'MANUAL', sourceName: 'manual', sourceReference: 'x', externalId: null, observedAt: OBSERVED, metadata: null },
      }),
    ]);
    const result = runDry([obs()], existing);
    expect(result.items[0]!.outcome).toBe('REVISION_REQUIRED');
  });

  it('D5: same identity + stronger source disagrees on amount -> SOURCE_CONFLICT preserved', () => {
    const existing = canon([
      revInput({
        id: 'r2',
        identityKey: 'idk-oct',
        paymentDate: '2026-11-16',
        recordDate: '2026-10-30',
        amountPerUnit: '0.12',
        grossAmount: '74.4',
        netAmount: '74.4',
      }),
    ]);
    const result = runDry([obs()], existing);
    expect(result.items[0]!.outcome).toBe('SOURCE_CONFLICT');
  });

  it('D6: many same-gross canonical events, only one shares recordDate -> exactly that candidate', () => {
    const revs: IncomeEventRevisionInput[] = [];
    for (let m = 1; m <= 6; m += 1) {
      revs.push(revInput({ id: `r${m}`, identityKey: `idk-${m}`, paymentDate: `2026-0${m}-16`, recordDate: `2026-0${m}-01` }));
    }
    revs.push(revInput({ id: 'r-oct', identityKey: 'idk-oct', paymentDate: '2026-11-16', recordDate: '2026-10-30' }));
    const result = runDry([obs()], canon(revs));
    expect(result.items[0]!.outcome).not.toBe('AMBIGUOUS_MATCH');
    expect(result.items[0]!.matchedIdentityKey).toBe('idk-oct');
  });

  it('D7: two canonical events genuinely sharing the same identity date -> AMBIGUOUS_MATCH fail-closed', () => {
    const existing = canon([
      revInput({ id: 'r1', identityKey: 'idk-a', paymentDate: '2026-11-16', recordDate: '2026-10-30' }),
      revInput({ id: 'r2', identityKey: 'idk-b', paymentDate: '2026-11-16', recordDate: '2026-10-30', eligibleQuantity: '100', grossAmount: '9.5', netAmount: '9.5' }),
    ]);
    const result = runDry([obs()], existing);
    expect(result.items[0]!.outcome).toBe('AMBIGUOUS_MATCH');
    expect(result.counts.newCandidates).toBe(0);
  });

  it('E: MXRF11 real-like recurring series — amount repetition alone yields no AMBIGUOUS and no amount-only matches', () => {
    // 11 canonical monthly events, identical perUnit/gross; provider events
    // for a NEW month (record 2026-11-30, payment 2026-12-14) with same amounts.
    const revs: IncomeEventRevisionInput[] = [];
    for (let m = 1; m <= 11; m += 1) {
      const mm = String(m).padStart(2, '0');
      revs.push(revInput({ id: `r${m}`, identityKey: `idk-${mm}`, paymentDate: `2026-${mm}-16`, recordDate: `2026-${mm}-01` }));
    }
    const providerNov = normalizeBrapiDividendRow({
      row: { symbol: 'MXRF11', label: 'RENDIMENTO', lastDatePrior: '2026-11-30', paymentDate: '2026-12-14', rawRate: '0.095', rate: '0.095' },
      observedAt: OBSERVED,
    });
    const result = runDry([providerNov], canon(revs));
    expect(result.items[0]!.outcome).not.toBe('AMBIGUOUS_MATCH');
    expect(result.items[0]!.outcome).not.toBe('MATCHED_EXISTING_EVENT');
    // No date identity with any canonical event -> genuinely new candidate path
    // (entitlement 620 > 0) is the pre-existing NEW_CONFIRMED_EVENT semantics.
    expect(result.items[0]!.outcome).toBe('NEW_CONFIRMED_EVENT');
  });
});

describe('R1B-F/G/H/I preservation', () => {
  it('F: FII normalization unchanged (rawRate/recordDate/paymentDate/tier/fingerprint inputs)', () => {
    const o = obs();
    expect(o.normalizedIncomeType).toBe('FII_INCOME');
    expect(o.rawRate).toBe('0.095');
    expect(o.recordDate).toBe('2026-10-30');
    expect(o.paymentDate).toBe('2026-11-16');
    expect(o.sourceAuthorityTier).toBe(50);
    expect(o.observationFingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it('H: dry-run writes zero canonical revisions (counts only, projection pure)', () => {
    const existing = canon([revInput({})]);
    const result = runDry([obs()], existing);
    expect(result.mode).toBe('DRY_RUN');
    expect(existing).toHaveLength(1);
  });

  it('I: per-symbol errors never leak token (serialized)', async () => {
    const adapter = adapterWith((url) => {
      if (url.includes('symbols=FESA4')) return jsonRes({ error: true }, 401);
      return jsonRes({ results: [{ symbol: 'PETR4', data: { cashDividends: [petr4Row()] } }] });
    });
    const res = await adapter.fetchConfirmedIncomeEvents({ stockTickers: ['PETR4', 'FESA4'], fiiTickers: [] });
    expect(JSON.stringify({ errors: res.errors, symbolResults: res.symbolResults, requestMetrics: res.requestMetrics })).not.toContain(SECRET);
  });
});
