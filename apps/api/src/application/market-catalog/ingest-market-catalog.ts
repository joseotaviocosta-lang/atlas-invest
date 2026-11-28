import {
  HttpException,
  HttpStatus,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  IMarketInstrumentRepository,
  IngestionRunRow,
  MarketCatalogSummary,
  MarketInstrumentRow,
} from '@atlas/database';

/**
 * APP-24C-HOTFIX-02 — bounded market catalog ingestion core.
 *
 * Adds per-symbol outcomes, typed failure reasons and a bounded single-symbol
 * fallback when the provider refuses multi-ticker batches (plan/auth).
 * Still: no positions, no ledger, no floats for money.
 */

export const MARKET_SOURCE = 'BRAPI';
export const MARKET_SOURCE_VERSION = 'quote-list-v1';
export const MARKET_MAX_LIMIT = 50;
export const MARKET_BATCH_SIZE = 10;
export const MARKET_MAX_PROVIDER_CALLS = 6;
export const MARKET_TIMEOUT_MS = 25_000;
export const MARKET_HISTORY_DAYS_FOR_RADAR = 60;
export const MARKET_QUOTE_MAX_AGE_DAYS = 5;

export type IngestionReason =
  | 'PROVIDER_UNAUTHORIZED'
  | 'PROVIDER_RATE_LIMITED'
  | 'PROVIDER_TIMEOUT'
  | 'PROVIDER_UNAVAILABLE'
  | 'SYMBOL_NOT_RETURNED'
  | 'QUOTE_MISSING'
  | 'INVALID_PROVIDER_PAYLOAD'
  | 'PERSISTENCE_ERROR'
  | 'ELIGIBILITY_DATA_INCOMPLETE'
  | 'UNSUPPORTED_ASSET_TYPE'
  | 'BUDGET_EXHAUSTED'
  | 'UNKNOWN_ERROR';

export type IngestionOutcomeStatus = 'INSERTED' | 'UPDATED' | 'SKIPPED' | 'FAILED';

export interface IngestionItemOutcome {
  symbol: string;
  status: IngestionOutcomeStatus;
  reason: IngestionReason | null;
  coverage: 'NONE' | 'PARTIAL' | 'SUFFICIENT_FOR_RADAR' | null;
}

export interface IngestionResult {
  mode: 'DRY_RUN' | 'LIVE';
  discovered: number;
  requested: number;
  insertedAssets: number;
  updatedAssets: number;
  quotesWritten: number;
  skipped: number;
  failed: number;
  providerCalls: number;
  durationMs: number;
  candidates: Array<{ ticker: string; name: string; sector: string | null }>;
  plannedProviderCalls: number;
  outcomes: IngestionItemOutcome[];
  failureReasons: Partial<Record<IngestionReason, number>>;
  batchMode: 'BATCH' | 'SINGLE_FALLBACK';
  providerError: IngestionReason | null;
  run: IngestionRunRow | null;
}

export interface IngestionDeps {
  repository: IMarketInstrumentRepository;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  token?: string;
  now?: Date;
  logger?: { log(message: string): void; warn(message: string): void };
}

interface BrapiListItem {
  stock?: string;
  name?: string;
  sector?: string;
  subsector?: string;
}

interface BrapiQuoteResult {
  symbol?: string;
  regularMarketPrice?: number;
  historicalDataPrice?: Array<{ date?: number; close?: number }>;
}

interface BrapiQuoteResponse {
  results?: BrapiQuoteResult[];
  error?: unknown;
  message?: unknown;
  code?: unknown;
}

interface QuotePoint {
  tradingDate: string;
  close: number;
}

function isoDateFromUnixSeconds(seconds: number): string {
  return new Date(seconds * 1000).toISOString().slice(0, 10);
}

function daysBetween(a: string, b: string): number {
  const first = Date.parse(`${a}T00:00:00.000Z`);
  const second = Date.parse(`${b}T00:00:00.000Z`);
  if (!Number.isFinite(first) || !Number.isFinite(second)) return Number.POSITIVE_INFINITY;
  return Math.abs(second - first) / (1000 * 60 * 60 * 24);
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

export function coverageFor(params: {
  historyDays: number;
  lastQuoteDate: string | null;
  today: string;
}): 'NONE' | 'PARTIAL' | 'SUFFICIENT_FOR_RADAR' {
  if (!params.lastQuoteDate || params.historyDays === 0) return 'NONE';
  const fresh = daysBetween(params.lastQuoteDate, params.today) <= MARKET_QUOTE_MAX_AGE_DAYS;
  return fresh && params.historyDays >= MARKET_HISTORY_DAYS_FOR_RADAR
    ? 'SUFFICIENT_FOR_RADAR'
    : 'PARTIAL';
}

function isAuthReason(reason: IngestionReason | null): boolean {
  return (
    reason === 'PROVIDER_UNAUTHORIZED' ||
    reason === 'PROVIDER_RATE_LIMITED' ||
    reason === 'PROVIDER_TIMEOUT' ||
    reason === 'PROVIDER_UNAVAILABLE'
  );
}

function reasonFromError(error: unknown): IngestionReason {
  if (error instanceof HttpException) {
    const response = error.getResponse();
    const code =
      typeof response === 'object' && response !== null
        ? (response as { code?: unknown }).code
        : null;
    if (typeof code === 'string') {
      switch (code) {
        case 'MARKET_INGESTION.PROVIDER_UNAUTHORIZED':
          return 'PROVIDER_UNAUTHORIZED';
        case 'MARKET_INGESTION.PROVIDER_RATE_LIMITED':
          return 'PROVIDER_RATE_LIMITED';
        case 'MARKET_INGESTION.PROVIDER_TIMEOUT':
          return 'PROVIDER_TIMEOUT';
        case 'MARKET_INGESTION.PROVIDER_UNAVAILABLE':
          return 'PROVIDER_UNAVAILABLE';
        case 'MARKET_INGESTION.TOKEN_NOT_CONFIGURED':
          return 'PROVIDER_UNAUTHORIZED';
        default:
          break;
      }
    }
  }
  return 'UNKNOWN_ERROR';
}

export function normalizeQuoteResult(quote: BrapiQuoteResult | undefined): {
  points: QuotePoint[];
  reason: IngestionReason | null;
} {
  if (!quote) return { points: [], reason: 'SYMBOL_NOT_RETURNED' };
  const points = (quote.historicalDataPrice ?? [])
    .filter(
      (point): point is { date: number; close: number } =>
        typeof point.date === 'number' &&
        typeof point.close === 'number' &&
        Number.isFinite(point.close) &&
        point.close > 0,
    )
    .map((point) => ({ tradingDate: isoDateFromUnixSeconds(point.date), close: point.close }));
  if (typeof quote.regularMarketPrice === 'number' && quote.regularMarketPrice > 0) {
    points.push({ tradingDate: '', close: quote.regularMarketPrice });
  }
  if (points.length === 0) return { points: [], reason: 'QUOTE_MISSING' };
  return { points, reason: null };
}

export async function runMarketIngestion(
  deps: IngestionDeps,
  params: { limit?: number; dryRun?: boolean } = {},
): Promise<IngestionResult> {
  const repository = deps.repository;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const baseUrl = (deps.baseUrl ?? process.env.BRAPI_BASE_URL ?? 'https://brapi.dev/api').replace(
    /\/+$/,
    '',
  );
  const token = deps.token ?? process.env.BRAPI_API_KEY ?? process.env.MARKET_DATA_API_TOKEN;
  const startedAt = deps.now ?? new Date();
  const startedMs = Date.now();
  const today = startedAt.toISOString().slice(0, 10);
  const limit = Math.min(Math.max(params.limit ?? 20, 1), MARKET_MAX_LIMIT);
  const dryRun = Boolean(params.dryRun);
  let providerCalls = 0;
  let firstProviderStatus: number | null = null;

  const log = (message: string): void => deps.logger?.log(message);
  const warn = (message: string): void => deps.logger?.warn(message);

  const fetchJson = async <T>(
    path: string,
    kind: 'LIST' | 'QUOTE_BATCH' | 'QUOTE_SINGLE',
    symbolCount: number,
  ): Promise<T> => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      providerCalls += 1;
      const callStarted = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), MARKET_TIMEOUT_MS);
      try {
        const response = await fetchImpl(`${baseUrl}${path}`, {
          signal: controller.signal,
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (firstProviderStatus == null) firstProviderStatus = response.status;
        log(
          `provider call kind=${kind} status=${response.status} symbols=${symbolCount} durationMs=${Date.now() - callStarted}`,
        );
        if (response.status === 401 || response.status === 403) {
          throw new UnprocessableEntityException({
            message: token
              ? 'The configured BRAPI token was rejected by the provider.'
              : 'No BRAPI token is configured for market data quotes.',
            code: token
              ? 'MARKET_INGESTION.PROVIDER_UNAUTHORIZED'
              : 'MARKET_INGESTION.TOKEN_NOT_CONFIGURED',
          });
        }
        if (response.status === 429) {
          throw new HttpException(
            { message: 'BRAPI rate limit reached.', code: 'MARKET_INGESTION.PROVIDER_RATE_LIMITED' },
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        if (!response.ok) {
          throw new HttpException(
            { message: `BRAPI responded ${response.status}`, code: 'MARKET_INGESTION.PROVIDER_UNAVAILABLE' },
            HttpStatus.BAD_GATEWAY,
          );
        }
        return (await response.json()) as T;
      } catch (error) {
        if (error instanceof HttpException) throw error;
        lastError = error;
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 400));
      } finally {
        clearTimeout(timer);
      }
    }
    const timedOut = lastError instanceof Error && lastError.name === 'AbortError';
    warn(
      `provider call failed kind=${kind} timeout=${timedOut} error=${lastError instanceof Error ? lastError.message.slice(0, 80) : 'unknown'}`,
    );
    throw new HttpException(
      {
        message: timedOut ? 'BRAPI request timed out.' : 'BRAPI unavailable.',
        code: timedOut ? 'MARKET_INGESTION.PROVIDER_TIMEOUT' : 'MARKET_INGESTION.PROVIDER_UNAVAILABLE',
      },
      timedOut ? HttpStatus.GATEWAY_TIMEOUT : HttpStatus.SERVICE_UNAVAILABLE,
    );
  };

  log(`catalog ingestion start tokenPresent=${Boolean(token)} limit=${limit} dryRun=${dryRun}`);

  const list = await fetchJson<{ stocks?: BrapiListItem[] }>(
    `/quote/list?type=stock&limit=${limit}`,
    'LIST',
    1,
  );
  if (!Array.isArray(list.stocks)) {
    throw new UnprocessableEntityException({
      message: 'BRAPI quote list returned an unexpected payload.',
      code: 'MARKET_INGESTION.INVALID_PROVIDER_PAYLOAD',
    });
  }
  const discovered = list.stocks.length;
  const candidates = list.stocks
    .filter((item): item is BrapiListItem & { stock: string } => Boolean(item.stock))
    .slice(0, limit)
    .map((item) => ({
      ticker: item.stock,
      name: item.name ?? item.stock,
      sector: item.sector ?? null,
      subsector: item.subsector ?? null,
    }));

  const outcomes: IngestionItemOutcome[] = [];
  const failureReasons: Partial<Record<IngestionReason, number>> = {};
  const addFailure = (symbol: string, reason: IngestionReason): void => {
    outcomes.push({ symbol, status: 'FAILED', reason, coverage: null });
    failureReasons[reason] = (failureReasons[reason] ?? 0) + 1;
  };
  const addSkipped = (symbol: string, reason: IngestionReason): void => {
    outcomes.push({ symbol, status: 'SKIPPED', reason, coverage: null });
  };

  const persistCandidate = async (candidate: (typeof candidates)[number], pointsInput: QuotePoint[]) => {
    const points = pointsInput.filter((point) => point.tradingDate.length > 0);
    const lastQuoteDate = points.length > 0 ? points[points.length - 1]!.tradingDate : today;
    const historyDays = points.length;
    const coverageState = coverageFor({ historyDays, lastQuoteDate, today });
    try {
      const { assetId, inserted } = await repository.upsertInstrument({
        ticker: candidate.ticker,
        exchange: 'BVMF',
        assetType: 'STOCK',
        name: candidate.name,
        currency: 'BRL',
        sector: candidate.sector,
        subsector: candidate.subsector,
        status: 'ACTIVE',
        coverageState,
        historyDays,
        lastQuoteDate,
        source: MARKET_SOURCE,
        sourceVersion: MARKET_SOURCE_VERSION,
        seenAt: startedAt,
      });
      if (points.length > 0) {
        await repository.recordQuotes(
          points.map((point) => ({
            assetId,
            tradingDate: point.tradingDate,
            close: point.close.toFixed(6),
            provider: MARKET_SOURCE,
            providerSymbol: candidate.ticker,
          })),
        );
      }
      outcomes.push({
        symbol: candidate.ticker,
        status: inserted ? 'INSERTED' : 'UPDATED',
        reason: coverageState === 'SUFFICIENT_FOR_RADAR' ? null : 'ELIGIBILITY_DATA_INCOMPLETE',
        coverage: coverageState,
      });
      return points.length;
    } catch (error) {
      warn(
        `persist failed symbol=${candidate.ticker} error=${error instanceof Error ? error.message.slice(0, 80) : 'unknown'}`,
      );
      addFailure(candidate.ticker, 'PERSISTENCE_ERROR');
      return 0;
    }
  };

  if (dryRun) {
    const run = await repository.appendRun({
      source: MARKET_SOURCE,
      mode: 'DRY_RUN',
      requestedLimit: limit,
      discovered,
      requested: candidates.length,
      insertedAssets: 0,
      updatedAssets: 0,
      quotesWritten: 0,
      skipped: discovered - candidates.length,
      failed: 0,
      providerCalls,
      durationMs: Date.now() - startedMs,
      startedAt,
      completedAt: new Date(),
      errorSummary: null,
    });
    return {
      mode: 'DRY_RUN',
      discovered,
      requested: candidates.length,
      insertedAssets: 0,
      updatedAssets: 0,
      quotesWritten: 0,
      skipped: discovered - candidates.length,
      failed: 0,
      providerCalls,
      durationMs: Date.now() - startedMs,
      candidates,
      plannedProviderCalls: 1 + Math.ceil(candidates.length / MARKET_BATCH_SIZE),
      outcomes: candidates.map((candidate) => ({
        symbol: candidate.ticker,
        status: 'SKIPPED' as const,
        reason: null,
        coverage: null,
      })),
      failureReasons: {},
      batchMode: 'BATCH',
      providerError: null,
      run,
    };
  }

  let insertedAssets = 0;
  let updatedAssets = 0;
  let quotesWritten = 0;
  let skipped = discovered - candidates.length;
  let batchMode: 'BATCH' | 'SINGLE_FALLBACK' = 'BATCH';
  let index = 0;
  let lastProviderReason: IngestionReason | null = null;

  while (index < candidates.length) {
    if (providerCalls + 1 > MARKET_MAX_PROVIDER_CALLS) {
      for (const candidate of candidates.slice(index)) addSkipped(candidate.ticker, 'BUDGET_EXHAUSTED');
      skipped += candidates.length - index;
      break;
    }

    const batch = candidates.slice(index, index + (batchMode === 'SINGLE_FALLBACK' ? 1 : MARKET_BATCH_SIZE));
    const path =
      batchMode === 'SINGLE_FALLBACK'
        ? `/quote/${encodeURIComponent(batch[0]!.ticker)}?range=3mo&interval=1d`
        : `/quote/${batch.map((item) => encodeURIComponent(item.ticker)).join(',')}?range=3mo&interval=1d`;

    let results: BrapiQuoteResult[] = [];
    try {
      const response = await fetchJson<BrapiQuoteResponse>(
        path,
        batchMode === 'SINGLE_FALLBACK' ? 'QUOTE_SINGLE' : 'QUOTE_BATCH',
        batch.length,
      );
      if (!Array.isArray(response.results)) {
        throw new UnprocessableEntityException({
          message: 'BRAPI quote response is not a results array.',
          code: 'MARKET_INGESTION.INVALID_PROVIDER_PAYLOAD',
        });
      }
      results = response.results;
    } catch (error) {
      const reason = reasonFromError(error);
      lastProviderReason = reason;
      if (isAuthReason(reason) && batchMode === 'BATCH' && batch.length > 1) {
        // Provider refused the batch (plan/auth). Fall back to singles within budget.
        warn(`batch rejected (${reason}); switching to bounded single-symbol mode`);
        batchMode = 'SINGLE_FALLBACK';
        continue;
      }
      if (isAuthReason(reason)) {
        // Singles also rejected: this is a provider/auth failure, not item failures.
        for (const candidate of batch) addFailure(candidate.ticker, reason);
        const remaining = candidates.slice(index + batch.length);
        for (const candidate of remaining) addFailure(candidate.ticker, reason);
        index = candidates.length;
        break;
      }
      for (const candidate of batch) addFailure(candidate.ticker, reason);
      index += batch.length;
      continue;
    }

    for (const candidate of batch) {
      const quote = results.find(
        (result) => (result.symbol ?? '').trim().toUpperCase() === candidate.ticker.toUpperCase(),
      );
      const normalized = normalizeQuoteResult(quote);
      if (normalized.reason) {
        addFailure(candidate.ticker, normalized.reason);
        continue;
      }
      const lastPoint = normalized.points.filter((point) => point.tradingDate.length > 0).at(-1);
      if (!lastPoint || lastPoint.tradingDate < today) {
        normalized.points.push({ tradingDate: today, close: lastPoint?.close ?? normalized.points.at(-1)!.close });
      }
      const written = await persistCandidate(candidate, normalized.points);
      quotesWritten += written;
      const outcome = outcomes[outcomes.length - 1]!;
      if (outcome.status === 'INSERTED') insertedAssets += 1;
      if (outcome.status === 'UPDATED') updatedAssets += 1;
    }
    index += batch.length;
  }

  const failed = outcomes.filter((outcome) => outcome.status === 'FAILED').length;

  const run = await repository.appendRun({
    source: MARKET_SOURCE,
    mode: 'LIVE',
    requestedLimit: limit,
    discovered,
    requested: candidates.length,
    insertedAssets,
    updatedAssets,
    quotesWritten,
    skipped,
    failed,
    providerCalls,
    durationMs: Date.now() - startedMs,
    startedAt,
    completedAt: new Date(),
    errorSummary:
      failed > 0
        ? JSON.stringify({
            failureReasons,
            outcomes: outcomes.filter((o) => o.status === 'FAILED').slice(0, 20),
            batchMode,
            firstProviderStatus,
          }).slice(0, 1000)
        : null,
  });

  log(
    `catalog ingestion: discovered=${discovered} requested=${candidates.length} inserted=${insertedAssets} updated=${updatedAssets} quotes=${quotesWritten} skipped=${skipped} failed=${failed} calls=${providerCalls} mode=${batchMode} reasons=${JSON.stringify(failureReasons)}`,
  );

  return {
    mode: 'LIVE',
    discovered,
    requested: candidates.length,
    insertedAssets,
    updatedAssets,
    quotesWritten,
    skipped,
    failed,
    providerCalls,
    durationMs: run.durationMs,
    candidates,
    plannedProviderCalls: 1 + Math.ceil(candidates.length / MARKET_BATCH_SIZE),
    outcomes,
    failureReasons,
    batchMode,
    providerError:
      insertedAssets + updatedAssets === 0 && failed > 0 ? lastProviderReason : null,
    run,
  };
}

export interface MarketCatalogReader {
  summary(): Promise<MarketCatalogSummary>;
  list(params: { query?: string; limit?: number }): Promise<MarketInstrumentRow[]>;
  findByAssetId(assetId: string): Promise<MarketInstrumentRow | null>;
}
