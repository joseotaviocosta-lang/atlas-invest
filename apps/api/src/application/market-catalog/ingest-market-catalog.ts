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
 * APP-24C — bounded market catalog ingestion core (no Nest DI).
 *
 * Exists as a standalone function so the operational seed script and the HTTP
 * service run the exact same logic. Source: BRAPI quote list + batched quotes
 * with 3-month history.
 */

export const MARKET_SOURCE = 'BRAPI';
export const MARKET_SOURCE_VERSION = 'quote-list-v1';
export const MARKET_MAX_LIMIT = 50;
export const MARKET_BATCH_SIZE = 10;
export const MARKET_MAX_PROVIDER_CALLS = 6;
export const MARKET_TIMEOUT_MS = 25_000;
export const MARKET_HISTORY_DAYS_FOR_RADAR = 60;
export const MARKET_QUOTE_MAX_AGE_DAYS = 5;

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
  close?: number;
  sector?: string;
  subsector?: string;
  type?: string;
}

interface BrapiQuoteResult {
  symbol?: string;
  regularMarketPrice?: number;
  historicalDataPrice?: Array<{ date?: number; close?: number }>;
}

interface BrapiQuoteResponse {
  results?: BrapiQuoteResult[];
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

  const fetchJson = async <T>(path: string): Promise<T> => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      providerCalls += 1;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), MARKET_TIMEOUT_MS);
      try {
        const response = await fetchImpl(`${baseUrl}${path}`, {
          signal: controller.signal,
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (response.status === 401) {
          // Fail fast: retrying without credentials cannot succeed.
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
            {
              message: 'BRAPI rate limit reached.',
              code: 'MARKET_INGESTION.PROVIDER_RATE_LIMITED',
            },
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        if (!response.ok) {
          throw new HttpException(
            {
              message: `BRAPI responded ${response.status}`,
              code: 'MARKET_INGESTION.PROVIDER_UNAVAILABLE',
            },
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
    throw new HttpException(
      {
        message: timedOut
          ? 'BRAPI request timed out.'
          : `BRAPI unavailable: ${lastError instanceof Error ? lastError.message : 'unknown error'}`,
        code: timedOut
          ? 'MARKET_INGESTION.PROVIDER_TIMEOUT'
          : 'MARKET_INGESTION.PROVIDER_UNAVAILABLE',
      },
      timedOut ? HttpStatus.GATEWAY_TIMEOUT : HttpStatus.SERVICE_UNAVAILABLE,
    );
  };

  deps.logger?.log(
    `catalog ingestion start tokenPresent=${Boolean(token)} limit=${limit} dryRun=${dryRun}`,
  );

  const list = await fetchJson<{ stocks?: BrapiListItem[] }>(
    `/quote/list?type=stock&limit=${limit}`,
  );
  const discovered = Array.isArray(list.stocks) ? list.stocks.length : 0;
  const candidates = (list.stocks ?? [])
    .filter((item): item is BrapiListItem & { stock: string } => Boolean(item.stock))
    .slice(0, limit)
    .map((item) => ({
      ticker: item.stock,
      name: item.name ?? item.stock,
      sector: item.sector ?? null,
      subsector: item.subsector ?? null,
    }));

  const plannedProviderCalls = 1 + Math.ceil(candidates.length / MARKET_BATCH_SIZE);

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
      plannedProviderCalls,
      run,
    };
  }

  let insertedAssets = 0;
  let updatedAssets = 0;
  let quotesWritten = 0;
  let skipped = discovered - candidates.length;
  let failed = 0;
  const errors: string[] = [];

  for (const batch of chunk(candidates, MARKET_BATCH_SIZE)) {
    if (providerCalls + 1 > MARKET_MAX_PROVIDER_CALLS) {
      skipped += batch.length;
      errors.push('PROVIDER_CALL_BUDGET_EXHAUSTED');
      break;
    }
    const symbols = batch.map((item) => encodeURIComponent(item.ticker)).join(',');
    let quotes: BrapiQuoteResult[] = [];
    try {
      const response = await fetchJson<BrapiQuoteResponse>(
        `/quote/${symbols}?range=3mo&interval=1d`,
      );
      quotes = response.results ?? [];
    } catch {
      failed += batch.length;
      errors.push(`QUOTE_BATCH_FAILED:${batch.map((item) => item.ticker).join('|')}`);
      continue;
    }

    for (const candidate of batch) {
      const quote = quotes.find(
        (result) => (result.symbol ?? '').toUpperCase() === candidate.ticker.toUpperCase(),
      );
      if (!quote) {
        failed += 1;
        errors.push(`NO_QUOTE:${candidate.ticker}`);
        continue;
      }

      const points = (quote.historicalDataPrice ?? [])
        .filter(
          (point): point is { date: number; close: number } =>
            typeof point.date === 'number' &&
            typeof point.close === 'number' &&
            Number.isFinite(point.close) &&
            point.close > 0,
        )
        .map((point) => ({ tradingDate: isoDateFromUnixSeconds(point.date), close: point.close }));

      const lastHistorical = points.length > 0 ? points[points.length - 1]! : null;
      const marketPrice =
        typeof quote.regularMarketPrice === 'number' && quote.regularMarketPrice > 0
          ? quote.regularMarketPrice
          : null;
      if (marketPrice != null && (!lastHistorical || lastHistorical.tradingDate < today)) {
        points.push({ tradingDate: today, close: marketPrice });
      }

      const historyDays = points.length;
      const lastQuoteDate = points.length > 0 ? points[points.length - 1]!.tradingDate : null;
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
        if (inserted) insertedAssets += 1;
        else updatedAssets += 1;

        if (points.length > 0) {
          quotesWritten += await repository.recordQuotes(
            points.map((point) => ({
              assetId,
              tradingDate: point.tradingDate,
              close: point.close.toFixed(6),
              provider: MARKET_SOURCE,
              providerSymbol: candidate.ticker,
            })),
          );
        }
      } catch (error) {
        failed += 1;
        errors.push(
          `PERSIST_FAILED:${candidate.ticker}:${error instanceof Error ? error.message.slice(0, 80) : 'unknown'}`,
        );
      }
    }
  }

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
    errorSummary: errors.length > 0 ? errors.slice(0, 8).join('; ').slice(0, 1000) : null,
  });

  deps.logger?.log(
    `catalog ingestion: discovered=${discovered} requested=${candidates.length} inserted=${insertedAssets} updated=${updatedAssets} quotes=${quotesWritten} skipped=${skipped} failed=${failed} calls=${providerCalls}`,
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
    plannedProviderCalls,
    run,
  };
}

export interface MarketCatalogReader {
  summary(): Promise<MarketCatalogSummary>;
  list(params: { query?: string; limit?: number }): Promise<MarketInstrumentRow[]>;
  findByAssetId(assetId: string): Promise<MarketInstrumentRow | null>;
}
