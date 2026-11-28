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
 * APP-24C-R1 — progressive, bounded external coverage.
 *
 * Selection: watchlist first, then never attempted, then retryable failures,
 * then incomplete coverage. Fresh sufficiently-covered assets are skipped
 * (no provider call). Provider capability (batch quotes) is cached; singles
 * stay inside the hard call budget. Attempt metadata is persisted per symbol.
 */

export const MARKET_SOURCE = 'BRAPI';
export const MARKET_SOURCE_VERSION = 'quote-list-v1';
export const MARKET_MAX_LIMIT = 50;
export const MARKET_BATCH_SIZE = 10;
export const MARKET_MAX_PROVIDER_CALLS = 6;
export const MARKET_TIMEOUT_MS = 25_000;
export const MARKET_HISTORY_DAYS_FOR_RADAR = 60;
export const MARKET_QUOTE_MAX_AGE_DAYS = 5;
export const MARKET_FRESH_QUOTE_DAYS = 1;
export const MARKET_RETRY_COOLDOWN_MS = 10 * 60 * 1000;

const RETRYABLE: ReadonlySet<string> = new Set([
  'PROVIDER_RATE_LIMITED',
  'PROVIDER_UNAVAILABLE',
  'PROVIDER_TIMEOUT',
  'BUDGET_EXHAUSTED',
]);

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
  attempted: number;
  insertedAssets: number;
  updatedAssets: number;
  quotesWritten: number;
  skipped: number;
  skippedFresh: number;
  retryableFailures: number;
  terminalFailures: number;
  failed: number;
  providerCalls: number;
  durationMs: number;
  candidates: Array<{ ticker: string; name: string; sector: string | null }>;
  plannedProviderCalls: number;
  outcomes: IngestionItemOutcome[];
  failureReasons: Partial<Record<IngestionReason, number>>;
  batchMode: 'BATCH' | 'SINGLE';
  capability: 'BATCH_SUPPORTED' | 'SINGLE_ONLY' | 'UNKNOWN';
  providerError: IngestionReason | null;
  run: IngestionRunRow | null;
}

export interface IngestionDeps {
  repository: IMarketInstrumentRepository;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  token?: string;
  now?: Date;
  watchlistTickers?: ReadonlySet<string>;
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
}

interface QuotePoint {
  tradingDate: string;
  close: number;
}

export interface Candidate {
  ticker: string;
  name: string;
  sector: string | null;
  subsector: string | null;
}

export interface CandidateMeta {
  coverageState: string;
  lastQuoteDate: string | null;
  attemptCount: number;
  lastAttemptAt: string | null;
  lastFailureReason: string | null;
}

export interface SelectionResult {
  selected: Candidate[];
  skippedFresh: Candidate[];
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

function isFresh(meta: CandidateMeta | undefined, today: string): boolean {
  if (!meta) return false;
  if (meta.coverageState !== 'SUFFICIENT_FOR_RADAR') return false;
  if (!meta.lastQuoteDate) return false;
  return daysBetween(meta.lastQuoteDate, today) <= MARKET_FRESH_QUOTE_DAYS;
}

/**
 * Deterministic priority:
 * 0 watchlist · 1 never attempted · 2 retryable (after cooldown) · 3 incomplete · 4 others.
 * Fresh sufficient assets are skipped entirely (no provider call).
 */
export function selectCandidates(
  candidates: readonly Candidate[],
  metas: ReadonlyMap<string, CandidateMeta>,
  options: {
    today: string;
    now: Date;
    watchlist?: ReadonlySet<string>;
    slots: number;
  },
): SelectionResult {
  const scored = candidates.map((candidate) => {
    const meta = metas.get(candidate.ticker);
    let priority = 4;
    if (isFresh(meta, options.today)) {
      return { candidate, priority: 99, fresh: true };
    }
    if (options.watchlist?.has(candidate.ticker.toUpperCase())) priority = 0;
    else if (!meta || meta.attemptCount === 0) priority = 1;
    else if (
      meta.lastFailureReason &&
      RETRYABLE.has(meta.lastFailureReason) &&
      (!meta.lastAttemptAt ||
        options.now.getTime() - Date.parse(meta.lastAttemptAt) >= MARKET_RETRY_COOLDOWN_MS)
    ) {
      priority = 2;
    } else if (meta.coverageState !== 'SUFFICIENT_FOR_RADAR') priority = 3;
    return { candidate, priority, fresh: false };
  });

  const skippedFresh = scored.filter((entry) => entry.fresh).map((entry) => entry.candidate);
  const ranked = scored
    .filter((entry) => !entry.fresh)
    .sort(
      (a, b) =>
        a.priority - b.priority || a.candidate.ticker.localeCompare(b.candidate.ticker),
    )
    .map((entry) => entry.candidate);

  return { selected: ranked.slice(0, Math.max(options.slots, 0)), skippedFresh };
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
        case 'MARKET_INGESTION.TOKEN_NOT_CONFIGURED':
          return 'PROVIDER_UNAUTHORIZED';
        case 'MARKET_INGESTION.PROVIDER_RATE_LIMITED':
          return 'PROVIDER_RATE_LIMITED';
        case 'MARKET_INGESTION.PROVIDER_TIMEOUT':
          return 'PROVIDER_TIMEOUT';
        case 'MARKET_INGESTION.PROVIDER_UNAVAILABLE':
          return 'PROVIDER_UNAVAILABLE';
        default:
          break;
      }
    }
  }
  return 'UNKNOWN_ERROR';
}

function isAuthReason(reason: IngestionReason | null): boolean {
  return (
    reason === 'PROVIDER_UNAUTHORIZED' ||
    reason === 'PROVIDER_RATE_LIMITED' ||
    reason === 'PROVIDER_TIMEOUT' ||
    reason === 'PROVIDER_UNAVAILABLE'
  );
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
    warn(`provider call failed kind=${kind} timeout=${timedOut}`);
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
  const candidates: Candidate[] = list.stocks
    .filter((item): item is BrapiListItem & { stock: string } => Boolean(item.stock))
    .slice(0, limit)
    .map((item) => ({
      ticker: item.stock,
      name: item.name ?? item.stock,
      sector: item.sector ?? null,
      subsector: item.subsector ?? null,
    }));

  const metas = await repository.findByTickers(candidates.map((candidate) => candidate.ticker));
  const capabilityRow = await repository.getCapability(MARKET_SOURCE);
  const batchSupported = capabilityRow?.batchQuoteSupported !== false;
  let capability: IngestionResult['capability'] =
    capabilityRow == null ? 'UNKNOWN' : batchSupported ? 'BATCH_SUPPORTED' : 'SINGLE_ONLY';

  const callsLeft = MARKET_MAX_PROVIDER_CALLS - providerCalls;
  const selection = selectCandidates(
    candidates,
    new Map(
      [...metas.entries()].map(([ticker, meta]) => [
        ticker,
        {
          coverageState: meta.coverageState,
          lastQuoteDate: meta.lastQuoteDate,
          attemptCount: meta.attemptCount,
          lastAttemptAt: meta.lastAttemptAt,
          lastFailureReason: meta.lastFailureReason,
        },
      ]),
    ),
    {
      today,
      now: startedAt,
      watchlist: deps.watchlistTickers,
      slots: batchSupported ? MARKET_BATCH_SIZE : Math.max(callsLeft, 0),
    },
  );

  const outcomes: IngestionItemOutcome[] = [];
  const failureReasons: Partial<Record<IngestionReason, number>> = {};
  const addFailure = (symbol: string, reason: IngestionReason): void => {
    outcomes.push({ symbol, status: 'FAILED', reason, coverage: null });
    failureReasons[reason] = (failureReasons[reason] ?? 0) + 1;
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
      errorSummary: JSON.stringify({
        capability,
        selected: selection.selected.map((c) => c.ticker),
        skippedFresh: selection.skippedFresh.map((c) => c.ticker),
      }).slice(0, 1000),
    });
    return {
      mode: 'DRY_RUN',
      discovered,
      requested: candidates.length,
      attempted: 0,
      insertedAssets: 0,
      updatedAssets: 0,
      quotesWritten: 0,
      skipped: discovered - candidates.length,
      skippedFresh: selection.skippedFresh.length,
      retryableFailures: 0,
      terminalFailures: 0,
      failed: 0,
      providerCalls,
      durationMs: Date.now() - startedMs,
      candidates,
      plannedProviderCalls: 1 + Math.ceil(selection.selected.length / MARKET_BATCH_SIZE),
      outcomes: [],
      failureReasons: {},
      batchMode: batchSupported ? 'BATCH' : 'SINGLE',
      capability,
      providerError: null,
      run,
    };
  }

  // Ensure selected symbols have catalog rows so attempt metadata can be stored.
  const selectedMetas = new Map<string, { inserted: boolean }>();
  for (const candidate of selection.selected) {
    if (metas.has(candidate.ticker)) {
      selectedMetas.set(candidate.ticker, { inserted: false });
      continue;
    }
    try {
      const created = await repository.upsertInstrument({
        ticker: candidate.ticker,
        exchange: 'BVMF',
        assetType: 'STOCK',
        name: candidate.name,
        currency: 'BRL',
        sector: candidate.sector,
        subsector: candidate.subsector,
        status: 'UNKNOWN',
        coverageState: 'NONE',
        historyDays: 0,
        lastQuoteDate: null,
        source: MARKET_SOURCE,
        sourceVersion: MARKET_SOURCE_VERSION,
        seenAt: startedAt,
      });
      selectedMetas.set(candidate.ticker, { inserted: created.inserted });
    } catch (error) {
      warn(`ensure failed symbol=${candidate.ticker}`);
      addFailure(candidate.ticker, 'PERSISTENCE_ERROR');
    }
  }

  let insertedAssets = 0;
  let updatedAssets = 0;
  let quotesWritten = 0;
  let attempted = 0;
  let batchMode: 'BATCH' | 'SINGLE' = batchSupported ? 'BATCH' : 'SINGLE';
  let lastProviderReason: IngestionReason | null = null;

  const persistCandidate = async (
    candidate: Candidate,
    pointsInput: QuotePoint[],
  ): Promise<void> => {
    const points = pointsInput.filter((point) => point.tradingDate.length > 0);
    const lastQuoteDate = points.length > 0 ? points[points.length - 1]!.tradingDate : today;
    const historyDays = points.length;
    const coverageState = coverageFor({ historyDays, lastQuoteDate, today });
    try {
      const { inserted } = await repository.upsertInstrument({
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
        const created = await repository.findByTickers([candidate.ticker]);
        const assetId = created.get(candidate.ticker)?.assetId;
        if (assetId) {
          const written = await repository.recordQuotes(
            points.map((point) => ({
              assetId,
              tradingDate: point.tradingDate,
              close: point.close.toFixed(6),
              provider: MARKET_SOURCE,
              providerSymbol: candidate.ticker,
            })),
          );
          quotesWritten += written;
        }
      }
      const wasInserted = inserted || selectedMetas.get(candidate.ticker)?.inserted === true;
      if (wasInserted) insertedAssets += 1;
      else updatedAssets += 1;
      outcomes.push({
        symbol: candidate.ticker,
        status: wasInserted ? 'INSERTED' : 'UPDATED',
        reason: coverageState === 'SUFFICIENT_FOR_RADAR' ? null : 'ELIGIBILITY_DATA_INCOMPLETE',
        coverage: coverageState,
      });
      await repository.markAttempt({
        ticker: candidate.ticker,
        attemptedAt: startedAt,
        success: true,
        reason: null,
      });
    } catch (error) {
      warn(`persist failed symbol=${candidate.ticker}`);
      addFailure(candidate.ticker, 'PERSISTENCE_ERROR');
      await repository.markAttempt({
        ticker: candidate.ticker,
        attemptedAt: startedAt,
        success: false,
        reason: 'PERSISTENCE_ERROR',
      });
    }
  };

  const processBatch = async (batch: Candidate[]): Promise<void> => {
    if (batch.length === 0) return;
    const path = `/quote/${batch.map((item) => encodeURIComponent(item.ticker)).join(',')}?range=3mo&interval=1d`;
    let results: BrapiQuoteResult[] = [];
    try {
      const response = await fetchJson<BrapiQuoteResponse>(
        path,
        batch.length === 1 ? 'QUOTE_SINGLE' : 'QUOTE_BATCH',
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
      if (isAuthReason(reason) && batch.length > 1 && batchMode === 'BATCH') {
        await repository.setCapability({
          provider: MARKET_SOURCE,
          batchQuoteSupported: false,
          detectedAt: startedAt,
          details: `batch rejected: ${reason}`,
        });
        batchMode = 'SINGLE';
        capability = 'SINGLE_ONLY';
        throw error;
      }
      for (const candidate of batch) {
        addFailure(candidate.ticker, reason);
        await repository.markAttempt({
          ticker: candidate.ticker,
          attemptedAt: startedAt,
          success: false,
          reason,
        });
      }
      return;
    }

    for (const candidate of batch) {
      attempted += 1;
      const quote = results.find(
        (result) => (result.symbol ?? '').trim().toUpperCase() === candidate.ticker.toUpperCase(),
      );
      const normalized = normalizeQuoteResult(quote);
      if (normalized.reason) {
        addFailure(candidate.ticker, normalized.reason);
        await repository.markAttempt({
          ticker: candidate.ticker,
          attemptedAt: startedAt,
          success: false,
          reason: normalized.reason,
        });
        continue;
      }
      const lastPoint = normalized.points.filter((point) => point.tradingDate.length > 0).at(-1);
      if (!lastPoint || lastPoint.tradingDate < today) {
        normalized.points.push({
          tradingDate: today,
          close: lastPoint?.close ?? normalized.points.at(-1)!.close,
        });
      }
      await persistCandidate(candidate, normalized.points);
    }
  };

  if (selection.selected.length > 0) {
    if (batchMode === 'BATCH') {
      try {
        await processBatch(selection.selected.slice(0, MARKET_BATCH_SIZE));
      } catch {
        // Batch refused: the capability was recorded; continue with singles.
        batchMode = 'SINGLE';
      }
    }
    if (batchMode === 'SINGLE') {
      for (const candidate of selection.selected) {
        if (providerCalls + 1 > MARKET_MAX_PROVIDER_CALLS) {
          outcomes.push({ symbol: candidate.ticker, status: 'SKIPPED', reason: 'BUDGET_EXHAUSTED', coverage: null });
          continue;
        }
        await processBatch([candidate]);
      }
    }
  }

  const failed = outcomes.filter((outcome) => outcome.status === 'FAILED').length;
  const retryableFailures = outcomes.filter(
    (outcome) => outcome.status === 'FAILED' && outcome.reason && RETRYABLE.has(outcome.reason),
  ).length;
  const terminalFailures = failed - retryableFailures;

  const run = await repository.appendRun({
    source: MARKET_SOURCE,
    mode: 'LIVE',
    requestedLimit: limit,
    discovered,
    requested: candidates.length,
    insertedAssets,
    updatedAssets,
    quotesWritten,
    skipped: discovered - candidates.length + selection.skippedFresh.length,
    failed,
    providerCalls,
    durationMs: Date.now() - startedMs,
    startedAt,
    completedAt: new Date(),
    errorSummary: JSON.stringify({
      capability,
      batchMode,
      attempted,
      skippedFresh: selection.skippedFresh.map((candidate) => candidate.ticker),
      failureReasons,
      retryableFailures,
      terminalFailures,
      outcomes: outcomes.filter((outcome) => outcome.status === 'FAILED').slice(0, 20),
    }).slice(0, 1000),
  });

  log(
    `catalog ingestion: discovered=${discovered} selected=${selection.selected.length} attempted=${attempted} inserted=${insertedAssets} updated=${updatedAssets} quotes=${quotesWritten} skippedFresh=${selection.skippedFresh.length} failed=${failed} retryable=${retryableFailures} calls=${providerCalls} mode=${batchMode} capability=${capability}`,
  );

  return {
    mode: 'LIVE',
    discovered,
    requested: candidates.length,
    attempted,
    insertedAssets,
    updatedAssets,
    quotesWritten,
    skipped: discovered - candidates.length + selection.skippedFresh.length,
    skippedFresh: selection.skippedFresh.length,
    retryableFailures,
    terminalFailures,
    failed,
    providerCalls,
    durationMs: run.durationMs,
    candidates,
    plannedProviderCalls: 1 + Math.ceil(selection.selected.length / MARKET_BATCH_SIZE),
    outcomes,
    failureReasons,
    batchMode,
    capability,
    providerError: insertedAssets + updatedAssets === 0 && failed > 0 ? lastProviderReason : null,
    run,
  };
}

export interface MarketCatalogReader {
  summary(): Promise<MarketCatalogSummary>;
  list(params: { query?: string; limit?: number }): Promise<MarketInstrumentRow[]>;
  findByAssetId(assetId: string): Promise<MarketInstrumentRow | null>;
}
