import { HttpException, HttpStatus, UnprocessableEntityException } from '@nestjs/common';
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
/** Maximum candidates a single manual refresh may attempt (hard cap). */
export const MARKET_MAX_LIMIT = 50;
/**
 * Breadth of the discovery list fetched from the provider in ONE call.
 * The provider supports up to 2,000; 200 is the same bound as the catalog read
 * API, so every discovered peer is visible to Asset Hub without pagination.
 * This is a discovery window, not a call-budget increase.
 */
export const MARKET_DISCOVERY_LIMIT = 200;
export const MARKET_BATCH_SIZE = 10;
export const MARKET_MAX_PROVIDER_CALLS = 6;
export const MARKET_TIMEOUT_MS = 25_000;
export const MARKET_HISTORY_DAYS_FOR_RADAR = 60;
export const MARKET_QUOTE_MAX_AGE_DAYS = 5;
export const MARKET_FRESH_QUOTE_DAYS = 1;
export const MARKET_RETRY_COOLDOWN_MS = 10 * 60 * 1000;
/** Informational target used by the coverage card, never an eligibility rule. */
export const MARKET_EXTERNAL_COVERAGE_TARGET = 20;

const RETRYABLE: ReadonlySet<string> = new Set([
  'PROVIDER_RATE_LIMITED',
  'PROVIDER_UNAVAILABLE',
  'PROVIDER_TIMEOUT',
  'BUDGET_EXHAUSTED',
  'PERSISTENCE_ERROR',
  'QUOTE_MISSING',
  'UNKNOWN_ERROR',
]);

/**
 * A terminal failure means the catalog/symbol itself cannot succeed through
 * this provider; it must never re-enter the normal candidate queue (APP-24C-R2
 * §24/§57). Provider auth/rate-limit are run-level and deliberately excluded.
 */
const TERMINAL: ReadonlySet<string> = new Set([
  'SYMBOL_NOT_RETURNED',
  'UNSUPPORTED_ASSET_TYPE',
  'INVALID_PROVIDER_PAYLOAD',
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
  skippedTerminal: number;
  skippedCooldown: number;
  budgetSkipped: number;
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
  // APP-24C-R2 — explicit coverage deltas (backward-compatible additions).
  newCataloged: number;
  newQuoted: number;
  newEligible: number;
  sectorCoverageImproved: number;
  sectorsNowWithPeers: number;
  sectorsTotal: number;
  callsUsed: number;
  callsRemaining: number;
  providerMode: 'BATCH' | 'SINGLE';
  retryableRemaining: number;
  terminalRemaining: number;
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
  type?: string;
  subType?: string;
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
  /** Real catalog sector metadata only — never inferred from the ticker. */
  sector?: string | null;
}

export interface SelectionResult {
  selected: Candidate[];
  skippedFresh: Candidate[];
  skippedTerminal: Candidate[];
  skippedCooldown: Candidate[];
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

export function normalizeTicker(value: string): string {
  return value.trim().toUpperCase();
}

function isFresh(meta: CandidateMeta | undefined, today: string): boolean {
  if (!meta) return false;
  if (meta.coverageState !== 'SUFFICIENT_FOR_RADAR') return false;
  if (!meta.lastQuoteDate) return false;
  return daysBetween(meta.lastQuoteDate, today) <= MARKET_FRESH_QUOTE_DAYS;
}

function isTerminalFailure(reason: string | null | undefined): boolean {
  return Boolean(reason && TERMINAL.has(reason));
}

function withinCooldown(meta: CandidateMeta | undefined, now: Date): boolean {
  if (!meta || meta.attemptCount === 0 || !meta.lastAttemptAt) return false;
  const attempted = Date.parse(meta.lastAttemptAt);
  if (!Number.isFinite(attempted)) return false;
  return now.getTime() - attempted < MARKET_RETRY_COOLDOWN_MS;
}

/**
 * APP-24C-R2 deterministic candidate policy.
 *
 *   0 watchlist that is not fresh/sufficient
 *   1 never attempted (sector gaps first)
 *   2 sector with fewer than 2 eligible peers and candidate still not eligible
 *   3 retryable failure after cooldown
 *   4 other incomplete coverage
 *   5 stale/incomplete eligible that only needs a quote refresh
 *   6 remaining candidates
 *
 * Fresh sufficiently-covered assets never consume a provider call. Terminal
 * failures never re-enter the queue. Any candidate still inside the attempt
 * cooldown is deferred (no retry storm). Every tie is broken by real sector-gap
 * (0 = sector has <2 eligible peers) and then ticker A-Z, so the same data
 * always produces the same queue.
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
  // One pass over the discovered window: count eligible peers per real sector.
  const eligibleBySector = new Map<string, number>();
  for (const candidate of candidates) {
    const meta = metas.get(candidate.ticker);
    if (meta?.coverageState !== 'SUFFICIENT_FOR_RADAR') continue;
    const sector = candidate.sector ?? meta.sector ?? null;
    if (!sector) continue;
    eligibleBySector.set(sector, (eligibleBySector.get(sector) ?? 0) + 1);
  }

  const scored = candidates.map((candidate) => {
    const meta = metas.get(candidate.ticker);
    const sector = candidate.sector ?? meta?.sector ?? null;
    const eligibleSectorPeers = sector ? (eligibleBySector.get(sector) ?? 0) : 1;
    const sectorGap = eligibleSectorPeers < 2 ? 0 : 1;

    if (isTerminalFailure(meta?.lastFailureReason)) {
      return { candidate, priority: 99, sectorGap, fresh: false, terminal: true, cooldown: false };
    }
    if (isFresh(meta, options.today)) {
      return { candidate, priority: 99, sectorGap, fresh: true, terminal: false, cooldown: false };
    }
    if (withinCooldown(meta, options.now)) {
      return { candidate, priority: 98, sectorGap, fresh: false, terminal: false, cooldown: true };
    }

    const retryable = Boolean(meta?.lastFailureReason && RETRYABLE.has(meta.lastFailureReason));
    const coverageIncomplete = meta?.coverageState !== 'SUFFICIENT_FOR_RADAR';
    let priority = 6;
    if (options.watchlist?.has(normalizeTicker(candidate.ticker))) {
      priority = 0;
    } else if (!meta || meta.attemptCount === 0) {
      priority = 1;
    } else if (coverageIncomplete && sectorGap === 0) {
      priority = 2;
    } else if (retryable) {
      priority = 3;
    } else if (coverageIncomplete) {
      priority = 4;
    } else {
      priority = 5;
    }
    return { candidate, priority, sectorGap, fresh: false, terminal: false, cooldown: false };
  });

  const skippedFresh = scored.filter((entry) => entry.fresh).map((entry) => entry.candidate);
  const skippedTerminal = scored.filter((entry) => entry.terminal).map((entry) => entry.candidate);
  const skippedCooldown = scored.filter((entry) => entry.cooldown).map((entry) => entry.candidate);

  const ranked = scored
    .filter((entry) => !entry.fresh && !entry.terminal && !entry.cooldown)
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        a.sectorGap - b.sectorGap ||
        a.candidate.ticker.localeCompare(b.candidate.ticker),
    )
    .map((entry) => entry.candidate);

  return {
    selected: ranked.slice(0, Math.max(options.slots, 0)),
    skippedFresh,
    skippedTerminal,
    skippedCooldown,
  };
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

/**
 * Provider-level failures stop the remaining queue for this run: auth failure
 * (§63), rate limit (§64), timeout/unavailable. Remaining candidates stay
 * pending for a later run instead of producing a retry storm.
 */
function isStopReason(reason: IngestionReason | null): boolean {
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
  // `limit` now caps how many candidates a manual run may *attempt*; discovery
  // breadth is a separate, bounded provider list window (one call either way).
  const limit = Math.min(Math.max(params.limit ?? MARKET_MAX_LIMIT, 1), MARKET_MAX_LIMIT);
  const discoveryLimit = Math.min(
    Math.max(Number(process.env.MARKET_DISCOVERY_LIMIT ?? MARKET_DISCOVERY_LIMIT), 1),
    2000,
  );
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
    warn(`provider call failed kind=${kind} timeout=${timedOut}`);
    throw new HttpException(
      {
        message: timedOut ? 'BRAPI request timed out.' : 'BRAPI unavailable.',
        code: timedOut
          ? 'MARKET_INGESTION.PROVIDER_TIMEOUT'
          : 'MARKET_INGESTION.PROVIDER_UNAVAILABLE',
      },
      timedOut ? HttpStatus.GATEWAY_TIMEOUT : HttpStatus.SERVICE_UNAVAILABLE,
    );
  };

  log(
    `catalog ingestion start tokenPresent=${Boolean(token)} attemptLimit=${limit} discoveryLimit=${discoveryLimit} dryRun=${dryRun}`,
  );

  const list = await fetchJson<{ stocks?: BrapiListItem[] }>(
    `/quote/list?type=stock&limit=${discoveryLimit}`,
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
  // Keep the Radar eligibility contract: stocks/units only. FIIs, ETFs, BDRs
  // and funds never enter the stock coverage queue through this endpoint.
  const seenTickers = new Set<string>();
  const candidates: Candidate[] = [];
  for (const item of list.stocks) {
    if (!item.stock) continue;
    const type = (item.type ?? '').trim().toLowerCase();
    const subType = (item.subType ?? '').trim().toLowerCase();
    if (type && type !== 'stock') continue;
    if (subType && subType !== 'stock' && subType !== 'unit') continue;
    const ticker = normalizeTicker(item.stock);
    if (!ticker || seenTickers.has(ticker)) continue;
    seenTickers.add(ticker);
    candidates.push({
      ticker,
      name: item.name ?? item.stock,
      sector: item.sector?.trim() || null,
      subsector: item.subsector?.trim() || null,
    });
  }

  const [metas, capabilityRow, sectorsBefore] = await Promise.all([
    repository.findByTickers(candidates.map((candidate) => candidate.ticker)),
    repository.getCapability(MARKET_SOURCE),
    repository.sectorCoverage(),
  ]);
  const sectorsBeforeBySector = new Map(
    sectorsBefore.map((sector) => [sector.sector, sector.eligible]),
  );
  const batchSupported = capabilityRow?.batchQuoteSupported !== false;
  let capability: IngestionResult['capability'] =
    capabilityRow == null ? 'UNKNOWN' : batchSupported ? 'BATCH_SUPPORTED' : 'SINGLE_ONLY';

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
          sector: meta.sector,
        },
      ]),
    ),
    {
      today,
      now: startedAt,
      watchlist: deps.watchlistTickers,
      // The provider call budget is enforced by the run loop, not by silently
      // truncating the queue: the remainder is reported as BUDGET_EXHAUSTED.
      slots: batchSupported ? Math.min(limit, MARKET_BATCH_SIZE) : limit,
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
        skippedTerminal: selection.skippedTerminal.map((c) => c.ticker),
        skippedCooldown: selection.skippedCooldown.map((c) => c.ticker),
        discoveryLimit,
      }).slice(0, 1000),
    });
    const sectorsWithPeers = sectorsBefore.filter((sector) => sector.eligible >= 2).length;
    return {
      mode: 'DRY_RUN',
      discovered,
      requested: candidates.length,
      attempted: 0,
      insertedAssets: 0,
      updatedAssets: 0,
      quotesWritten: 0,
      skipped:
        discovered -
        candidates.length +
        selection.skippedFresh.length +
        selection.skippedTerminal.length +
        selection.skippedCooldown.length,
      skippedFresh: selection.skippedFresh.length,
      skippedTerminal: selection.skippedTerminal.length,
      skippedCooldown: selection.skippedCooldown.length,
      budgetSkipped: 0,
      retryableFailures: 0,
      terminalFailures: 0,
      failed: 0,
      providerCalls,
      durationMs: Date.now() - startedMs,
      candidates,
      plannedProviderCalls:
        1 +
        (batchSupported
          ? Math.ceil(selection.selected.length / MARKET_BATCH_SIZE)
          : Math.min(selection.selected.length, MARKET_MAX_PROVIDER_CALLS - 1)),
      outcomes: [],
      failureReasons: {},
      batchMode: batchSupported ? 'BATCH' : 'SINGLE',
      capability,
      providerError: null,
      run,
      newCataloged: 0,
      newQuoted: 0,
      newEligible: 0,
      sectorCoverageImproved: 0,
      sectorsNowWithPeers: sectorsWithPeers,
      sectorsTotal: sectorsBefore.length,
      callsUsed: providerCalls,
      callsRemaining: Math.max(0, MARKET_MAX_PROVIDER_CALLS - providerCalls),
      providerMode: batchSupported ? 'BATCH' : 'SINGLE',
      retryableRemaining: [...metas.values()].filter(
        (meta) => meta.lastFailureReason && RETRYABLE.has(meta.lastFailureReason),
      ).length,
      terminalRemaining: [...metas.values()].filter((meta) =>
        isTerminalFailure(meta.lastFailureReason),
      ).length,
    };
  }

  // Catalog rows are created lazily, only for candidates that will actually be
  // attempted. Budget-exhausted candidates must not appear as catalogued: that
  // would inflate `cataloged` with rows nobody fetched.
  const selectedMetas = new Map<string, { inserted: boolean }>();
  const ensured = new Set<string>();
  // Rows actually created in the catalog, even when the quote call later fails.
  const catalogCreated = new Set<string>();
  const ensureCatalogRow = async (candidate: Candidate): Promise<boolean> => {
    if (ensured.has(candidate.ticker)) return true;
    ensured.add(candidate.ticker);
    if (metas.has(candidate.ticker)) {
      selectedMetas.set(candidate.ticker, { inserted: false });
      return true;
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
      if (created.inserted) catalogCreated.add(candidate.ticker);
      return true;
    } catch (error) {
      warn(`ensure failed symbol=${candidate.ticker}`);
      addFailure(candidate.ticker, 'PERSISTENCE_ERROR');
      return false;
    }
  };

  let insertedAssets = 0;
  let updatedAssets = 0;
  let quotesWritten = 0;
  let newQuoted = 0;
  let newEligible = 0;
  let attempted = 0;
  let batchMode: 'BATCH' | 'SINGLE' = batchSupported ? 'BATCH' : 'SINGLE';
  let lastProviderReason: IngestionReason | null = null;
  let stopReason: IngestionReason | null = null;

  const persistCandidate = async (
    candidate: Candidate,
    pointsInput: QuotePoint[],
  ): Promise<void> => {
    const points = pointsInput.filter((point) => point.tradingDate.length > 0);
    const lastQuoteDate = points.length > 0 ? points[points.length - 1]!.tradingDate : today;
    const historyDays = points.length;
    const coverageState = coverageFor({ historyDays, lastQuoteDate, today });
    const previous = metas.get(candidate.ticker);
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
      if (inserted) catalogCreated.add(candidate.ticker);
      if (wasInserted) insertedAssets += 1;
      else updatedAssets += 1;
      if (points.length > 0 && !previous?.lastQuoteDate) newQuoted += 1;
      if (
        coverageState === 'SUFFICIENT_FOR_RADAR' &&
        previous?.coverageState !== 'SUFFICIENT_FOR_RADAR'
      ) {
        newEligible += 1;
      }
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
      // A multi-symbol 401/403 means the plan refuses batches. Rate limits,
      // timeouts and unavailability are provider failures, not a capability
      // signal: they must stop the run instead of flipping the whole queue.
      if (reason === 'PROVIDER_UNAUTHORIZED' && batch.length > 1 && batchMode === 'BATCH') {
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
      if (isStopReason(reason)) stopReason = reason;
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
      const batch = selection.selected.slice(0, MARKET_BATCH_SIZE);
      try {
        let ready = true;
        for (const candidate of batch) {
          if (!(await ensureCatalogRow(candidate))) ready = false;
        }
        if (ready) await processBatch(batch);
      } catch {
        // Batch refused: the capability was recorded; continue with singles.
        batchMode = 'SINGLE';
      }
    }
    if (batchMode === 'SINGLE') {
      for (const candidate of selection.selected) {
        if (stopReason) {
          outcomes.push({
            symbol: candidate.ticker,
            status: 'SKIPPED',
            reason: stopReason,
            coverage: null,
          });
          continue;
        }
        if (providerCalls + 1 > MARKET_MAX_PROVIDER_CALLS) {
          outcomes.push({
            symbol: candidate.ticker,
            status: 'SKIPPED',
            reason: 'BUDGET_EXHAUSTED',
            coverage: null,
          });
          continue;
        }
        if (!(await ensureCatalogRow(candidate))) continue;
        await processBatch([candidate]);
      }
    }
  }

  const failed = outcomes.filter((outcome) => outcome.status === 'FAILED').length;
  const retryableFailures = outcomes.filter(
    (outcome) => outcome.status === 'FAILED' && outcome.reason && RETRYABLE.has(outcome.reason),
  ).length;
  const terminalFailures = outcomes.filter(
    (outcome) => outcome.status === 'FAILED' && isTerminalFailure(outcome.reason),
  ).length;
  const budgetSkipped = outcomes.filter(
    (outcome) => outcome.status === 'SKIPPED' && outcome.reason === 'BUDGET_EXHAUSTED',
  ).length;

  const sectorsAfter = await repository.sectorCoverage();
  const sectorsNowWithPeers = sectorsAfter.filter((sector) => sector.eligible >= 2).length;
  let sectorCoverageImproved = 0;
  for (const sector of sectorsAfter) {
    const beforeEligible = sectorsBeforeBySector.get(sector.sector) ?? 0;
    if (beforeEligible < 2 && sector.eligible >= 2) sectorCoverageImproved += 1;
  }

  const retryableTickers = new Set<string>();
  const terminalTickers = new Set<string>();
  for (const [ticker, meta] of metas) {
    if (meta.lastFailureReason && RETRYABLE.has(meta.lastFailureReason))
      retryableTickers.add(ticker);
    if (isTerminalFailure(meta.lastFailureReason)) terminalTickers.add(ticker);
  }
  for (const outcome of outcomes) {
    if (outcome.status !== 'FAILED' || !outcome.reason) continue;
    if (RETRYABLE.has(outcome.reason)) retryableTickers.add(outcome.symbol);
    if (isTerminalFailure(outcome.reason)) terminalTickers.add(outcome.symbol);
  }
  const callsRemaining = Math.max(0, MARKET_MAX_PROVIDER_CALLS - providerCalls);

  const run = await repository.appendRun({
    source: MARKET_SOURCE,
    mode: 'LIVE',
    requestedLimit: limit,
    discovered,
    requested: candidates.length,
    insertedAssets,
    updatedAssets,
    quotesWritten,
    skipped:
      discovered -
      candidates.length +
      selection.skippedFresh.length +
      selection.skippedTerminal.length +
      selection.skippedCooldown.length +
      budgetSkipped,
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
      skippedTerminal: selection.skippedTerminal.map((candidate) => candidate.ticker),
      skippedCooldown: selection.skippedCooldown.map((candidate) => candidate.ticker),
      failureReasons,
      retryableFailures,
      terminalFailures,
      newCataloged: catalogCreated.size,
      newQuoted,
      newEligible,
      sectorCoverageImproved,
      sectorsNowWithPeers,
      sectorsTotal: sectorsAfter.length,
      callsUsed: providerCalls,
      callsRemaining,
      stopReason,
      draftRevision: 'APP-24C-R2',
      discoveryLimit,
      outcomes: outcomes.filter((outcome) => outcome.status === 'FAILED').slice(0, 12),
    }).slice(0, 1000),
  });

  log(
    `catalog ingestion: discovered=${discovered} selected=${selection.selected.length} attempted=${attempted} inserted=${insertedAssets} updated=${updatedAssets} quotes=${quotesWritten} newEligible=${newEligible} sectorsWithPeers=${sectorsNowWithPeers}/${sectorsAfter.length} improved=${sectorCoverageImproved} skippedFresh=${selection.skippedFresh.length} skippedTerminal=${selection.skippedTerminal.length} skippedCooldown=${selection.skippedCooldown.length} failed=${failed} retryable=${retryableFailures} calls=${providerCalls}/${MARKET_MAX_PROVIDER_CALLS} mode=${batchMode} capability=${capability}${stopReason ? ` stop=${stopReason}` : ''}`,
  );

  return {
    mode: 'LIVE',
    discovered,
    requested: candidates.length,
    attempted,
    insertedAssets,
    updatedAssets,
    quotesWritten,
    skipped:
      discovered -
      candidates.length +
      selection.skippedFresh.length +
      selection.skippedTerminal.length +
      selection.skippedCooldown.length +
      budgetSkipped,
    skippedFresh: selection.skippedFresh.length,
    skippedTerminal: selection.skippedTerminal.length,
    skippedCooldown: selection.skippedCooldown.length,
    budgetSkipped,
    retryableFailures,
    terminalFailures,
    failed,
    providerCalls,
    durationMs: run.durationMs,
    candidates,
    plannedProviderCalls:
      1 +
      (batchMode === 'BATCH'
        ? Math.ceil(selection.selected.length / MARKET_BATCH_SIZE)
        : Math.min(selection.selected.length, MARKET_MAX_PROVIDER_CALLS - 1)),
    outcomes,
    failureReasons,
    batchMode,
    capability,
    providerError: insertedAssets + updatedAssets === 0 && failed > 0 ? lastProviderReason : null,
    run,
    newCataloged: catalogCreated.size,
    newQuoted,
    newEligible,
    sectorCoverageImproved,
    sectorsNowWithPeers,
    sectorsTotal: sectorsAfter.length,
    callsUsed: providerCalls,
    callsRemaining,
    providerMode: batchMode,
    retryableRemaining: retryableTickers.size,
    terminalRemaining: terminalTickers.size,
  };
}

export interface MarketCatalogReader {
  summary(): Promise<MarketCatalogSummary>;
  list(params: { query?: string; limit?: number }): Promise<MarketInstrumentRow[]>;
  findByAssetId(assetId: string): Promise<MarketInstrumentRow | null>;
}
