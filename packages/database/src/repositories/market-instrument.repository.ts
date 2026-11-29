import { Prisma, PrismaClient } from '@prisma/client';

/**
 * APP-24C — market instrument catalog (metadata over `assets`) and bounded
 * ingestion run log. Creating a catalog entry never creates a position,
 * transaction or any financial row.
 */

export interface UpsertInstrumentInput {
  ticker: string;
  exchange: string;
  assetType: string;
  name: string;
  currency: string;
  sector: string | null;
  subsector: string | null;
  status: string;
  coverageState: string;
  historyDays: number;
  lastQuoteDate: string | null;
  source: string;
  sourceVersion: string;
  seenAt: Date;
}

export interface MarketInstrumentRow {
  assetId: string;
  ticker: string;
  name: string;
  exchange: string;
  assetType: string;
  currency: string;
  sector: string | null;
  subsector: string | null;
  status: string;
  coverageState: string;
  historyDays: number;
  lastQuoteDate: string | null;
  source: string;
  sourceVersion: string;
  firstSeenAt: string;
  lastSeenAt: string;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastFailureReason: string | null;
  attemptCount: number;
  latestQuote: { close: string; date: string; provider: string } | null;
}

export interface IngestionRunInput {
  source: string;
  mode: 'DRY_RUN' | 'LIVE';
  requestedLimit: number;
  discovered: number;
  requested: number;
  insertedAssets: number;
  updatedAssets: number;
  quotesWritten: number;
  skipped: number;
  failed: number;
  providerCalls: number;
  durationMs: number;
  startedAt: Date;
  completedAt: Date;
  errorSummary: string | null;
}

export interface IngestionRunRow {
  id: string;
  source: string;
  mode: string;
  requestedLimit: number;
  discovered: number;
  requested: number;
  insertedAssets: number;
  updatedAssets: number;
  quotesWritten: number;
  skipped: number;
  failed: number;
  providerCalls: number;
  durationMs: number;
  startedAt: string;
  completedAt: string;
  errorSummary: string | null;
}

export interface MarketCatalogSummary {
  cataloged: number;
  withQuote: number;
  eligibleForRadar: number;
  byAssetType: Record<string, number>;
  /** Metadata completeness: instruments with a provider sector / cataloged. */
  sectorCoveragePercent: number;
  /** Utility: sectors with at least two eligible instruments (APP-24C-R2). */
  sectorsTotal: number;
  sectorsWithPeers: number;
  pending: number;
  retryable: number;
  neverAttempted: number;
  terminal: number;
  lastRun: IngestionRunRow | null;
}

export interface MarketSectorCoverage {
  sector: string;
  total: number;
  eligible: number;
}

export interface IMarketInstrumentRepository {
  upsertInstrument(input: UpsertInstrumentInput): Promise<{ assetId: string; inserted: boolean }>;
  recordQuotes(
    rows: ReadonlyArray<{
      assetId: string;
      tradingDate: string;
      close: string;
      provider: string;
      providerSymbol: string;
    }>,
  ): Promise<number>;
  list(params: { query?: string; limit?: number }): Promise<MarketInstrumentRow[]>;
  findByAssetId(assetId: string): Promise<MarketInstrumentRow | null>;
  summary(): Promise<MarketCatalogSummary>;
  sectorCoverage(): Promise<MarketSectorCoverage[]>;
  appendRun(input: IngestionRunInput): Promise<IngestionRunRow>;
  latestRun(): Promise<IngestionRunRow | null>;
  findByTickers(tickers: readonly string[]): Promise<Map<string, MarketInstrumentRow>>;
  markAttempt(input: {
    ticker: string;
    attemptedAt: Date;
    success: boolean;
    reason: string | null;
  }): Promise<void>;
  getCapability(
    provider: string,
  ): Promise<{ batchQuoteSupported: boolean; lastValidatedAt: string } | null>;
  setCapability(input: {
    provider: string;
    batchQuoteSupported: boolean;
    detectedAt: Date;
    details: string | null;
  }): Promise<void>;
}

function toIsoDate(value: Date | null): string | null {
  if (!value) return null;
  const y = value.getUTCFullYear();
  const m = String(value.getUTCMonth() + 1).padStart(2, '0');
  const d = String(value.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class MarketInstrumentRepository implements IMarketInstrumentRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async upsertInstrument(
    input: UpsertInstrumentInput,
  ): Promise<{ assetId: string; inserted: boolean }> {
    const existing = await this.prisma.asset.findUnique({
      where: { ticker_exchange: { ticker: input.ticker, exchange: input.exchange } },
      select: { id: true },
    });

    const assetId = existing
      ? existing.id
      : (
          await this.prisma.asset.create({
            data: {
              ticker: input.ticker,
              name: input.name.slice(0, 255),
              type: input.assetType,
              currency: input.currency,
              exchange: input.exchange,
            },
            select: { id: true },
          })
        ).id;

    await this.prisma.marketInstrumentRecord.upsert({
      where: { assetId },
      create: {
        assetId,
        ticker: input.ticker,
        exchange: input.exchange,
        assetType: input.assetType,
        sector: input.sector,
        subsector: input.subsector,
        status: input.status,
        coverageState: input.coverageState,
        historyDays: input.historyDays,
        lastQuoteDate: input.lastQuoteDate
          ? new Date(`${input.lastQuoteDate}T00:00:00.000Z`)
          : null,
        source: input.source,
        sourceVersion: input.sourceVersion,
        firstSeenAt: input.seenAt,
        lastSeenAt: input.seenAt,
      },
      update: {
        assetType: input.assetType,
        sector: input.sector ?? undefined,
        subsector: input.subsector ?? undefined,
        status: input.status,
        coverageState: input.coverageState,
        historyDays: input.historyDays,
        lastQuoteDate: input.lastQuoteDate
          ? new Date(`${input.lastQuoteDate}T00:00:00.000Z`)
          : undefined,
        source: input.source,
        sourceVersion: input.sourceVersion,
        lastSeenAt: input.seenAt,
      },
    });

    return { assetId, inserted: !existing };
  }

  async recordQuotes(
    rows: ReadonlyArray<{
      assetId: string;
      tradingDate: string;
      close: string;
      provider: string;
      providerSymbol: string;
    }>,
  ): Promise<number> {
    if (rows.length === 0) return 0;
    const result = await this.prisma.marketQuoteRecord.createMany({
      data: rows.map((row) => ({
        assetId: row.assetId,
        tradingDate: new Date(`${row.tradingDate}T00:00:00.000Z`),
        currency: 'BRL',
        close: new Prisma.Decimal(row.close),
        provider: row.provider,
        providerSymbol: row.providerSymbol,
        lastFetchedAt: new Date(),
      })),
      skipDuplicates: true,
    });
    return result.count;
  }

  private mapRow(row: {
    assetId: string;
    ticker: string;
    exchange: string;
    assetType: string;
    sector: string | null;
    subsector: string | null;
    status: string;
    coverageState: string;
    historyDays: number;
    lastQuoteDate: Date | null;
    source: string;
    sourceVersion: string;
    firstSeenAt: Date;
    lastSeenAt: Date;
    lastAttemptAt: Date | null;
    lastSuccessAt: Date | null;
    lastFailureReason: string | null;
    attemptCount: number;
    asset: { name: string; currency: string };
  }): MarketInstrumentRow {
    return {
      assetId: row.assetId,
      ticker: row.ticker,
      name: row.asset.name,
      exchange: row.exchange,
      assetType: row.assetType,
      currency: row.asset.currency,
      sector: row.sector,
      subsector: row.subsector,
      status: row.status,
      coverageState: row.coverageState,
      historyDays: row.historyDays,
      lastQuoteDate: toIsoDate(row.lastQuoteDate),
      source: row.source,
      sourceVersion: row.sourceVersion,
      firstSeenAt: row.firstSeenAt.toISOString(),
      lastSeenAt: row.lastSeenAt.toISOString(),
      lastAttemptAt: row.lastAttemptAt ? row.lastAttemptAt.toISOString() : null,
      lastSuccessAt: row.lastSuccessAt ? row.lastSuccessAt.toISOString() : null,
      lastFailureReason: row.lastFailureReason,
      attemptCount: row.attemptCount,
      latestQuote: null,
    };
  }

  async list(params: { query?: string; limit?: number }): Promise<MarketInstrumentRow[]> {
    const query = params.query?.trim();
    const rows = await this.prisma.marketInstrumentRecord.findMany({
      where: query
        ? {
            OR: [
              { ticker: { contains: query, mode: 'insensitive' } },
              { asset: { name: { contains: query, mode: 'insensitive' } } },
              { sector: { contains: query, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: [{ coverageState: 'asc' }, { ticker: 'asc' }],
      take: Math.min(Math.max(params.limit ?? 100, 1), 200),
      include: { asset: { select: { name: true, currency: true } } },
    });
    return rows.map((row) => this.mapRow(row));
  }

  async findByAssetId(assetId: string): Promise<MarketInstrumentRow | null> {
    const row = await this.prisma.marketInstrumentRecord.findUnique({
      where: { assetId },
      include: { asset: { select: { name: true, currency: true } } },
    });
    if (!row) return null;
    const quote = await this.prisma.marketQuoteRecord.findFirst({
      where: { assetId },
      orderBy: { tradingDate: 'desc' },
      select: { close: true, tradingDate: true, provider: true },
    });
    return {
      ...this.mapRow(row),
      latestQuote: quote
        ? {
            close: quote.close.toString(),
            date: quote.tradingDate.toISOString().slice(0, 10),
            provider: quote.provider,
          }
        : null,
    };
  }

  async summary(): Promise<MarketCatalogSummary> {
    const retryableReasons = [
      'PROVIDER_RATE_LIMITED',
      'PROVIDER_UNAVAILABLE',
      'PROVIDER_TIMEOUT',
      'BUDGET_EXHAUSTED',
      'PERSISTENCE_ERROR',
      'QUOTE_MISSING',
      'UNKNOWN_ERROR',
    ];
    const terminalReasons = [
      'SYMBOL_NOT_RETURNED',
      'UNSUPPORTED_ASSET_TYPE',
      'INVALID_PROVIDER_PAYLOAD',
    ];
    const [
      cataloged,
      withQuote,
      eligible,
      typeGroups,
      withSector,
      pending,
      retryable,
      neverAttempted,
      terminal,
      sectors,
      lastRun,
    ] = await Promise.all([
      this.prisma.marketInstrumentRecord.count(),
      this.prisma.marketInstrumentRecord.count({ where: { lastQuoteDate: { not: null } } }),
      this.prisma.marketInstrumentRecord.count({
        where: { coverageState: 'SUFFICIENT_FOR_RADAR' },
      }),
      this.prisma.marketInstrumentRecord.groupBy({ by: ['assetType'], _count: { _all: true } }),
      this.prisma.marketInstrumentRecord.count({ where: { sector: { not: null } } }),
      this.prisma.marketInstrumentRecord.count({
        where: { coverageState: { not: 'SUFFICIENT_FOR_RADAR' } },
      }),
      this.prisma.marketInstrumentRecord.count({
        where: { lastFailureReason: { in: retryableReasons } },
      }),
      this.prisma.marketInstrumentRecord.count({ where: { attemptCount: 0 } }),
      this.prisma.marketInstrumentRecord.count({
        where: { lastFailureReason: { in: terminalReasons } },
      }),
      this.sectorCoverage(),
      this.latestRun(),
    ]);
    return {
      cataloged,
      withQuote,
      eligibleForRadar: eligible,
      byAssetType: Object.fromEntries(
        typeGroups.map((group) => [group.assetType, group._count._all]),
      ),
      // Metadata completeness stays explicitly separate from peer utility.
      sectorCoveragePercent: cataloged === 0 ? 0 : Math.round((withSector / cataloged) * 100),
      sectorsTotal: sectors.length,
      sectorsWithPeers: sectors.filter((sector) => sector.eligible >= 2).length,
      pending,
      retryable,
      neverAttempted,
      terminal,
      lastRun,
    };
  }

  /**
   * Sector utility over the whole catalog, computed server-side in two
   * aggregate queries (no N+1). A sector "has peers" when at least two
   * instruments in it are SUFFICIENT_FOR_RADAR.
   */
  async sectorCoverage(): Promise<MarketSectorCoverage[]> {
    const [totalGroups, eligibleGroups] = await Promise.all([
      this.prisma.marketInstrumentRecord.groupBy({
        by: ['sector'],
        where: { sector: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.marketInstrumentRecord.groupBy({
        by: ['sector'],
        where: { sector: { not: null }, coverageState: 'SUFFICIENT_FOR_RADAR' },
        _count: { _all: true },
      }),
    ]);
    const eligibleBySector = new Map<string, number>();
    for (const group of eligibleGroups) {
      if (group.sector) eligibleBySector.set(group.sector, group._count._all);
    }
    const rows: MarketSectorCoverage[] = [];
    for (const group of totalGroups) {
      if (!group.sector) continue;
      rows.push({
        sector: group.sector,
        total: group._count._all,
        eligible: eligibleBySector.get(group.sector) ?? 0,
      });
    }
    return rows.sort((a, b) => a.sector.localeCompare(b.sector));
  }

  async appendRun(input: IngestionRunInput): Promise<IngestionRunRow> {
    const row = await this.prisma.marketIngestionRunRecord.create({
      data: {
        source: input.source,
        mode: input.mode,
        requestedLimit: input.requestedLimit,
        discovered: input.discovered,
        requested: input.requested,
        insertedAssets: input.insertedAssets,
        updatedAssets: input.updatedAssets,
        quotesWritten: input.quotesWritten,
        skipped: input.skipped,
        failed: input.failed,
        providerCalls: input.providerCalls,
        durationMs: input.durationMs,
        startedAt: input.startedAt,
        completedAt: input.completedAt,
        errorSummary: input.errorSummary,
      },
    });
    return this.mapRun(row);
  }

  private mapRun(row: {
    id: string;
    source: string;
    mode: string;
    requestedLimit: number;
    discovered: number;
    requested: number;
    insertedAssets: number;
    updatedAssets: number;
    quotesWritten: number;
    skipped: number;
    failed: number;
    providerCalls: number;
    durationMs: number;
    startedAt: Date;
    completedAt: Date;
    errorSummary: string | null;
  }): IngestionRunRow {
    return {
      id: row.id,
      source: row.source,
      mode: row.mode,
      requestedLimit: row.requestedLimit,
      discovered: row.discovered,
      requested: row.requested,
      insertedAssets: row.insertedAssets,
      updatedAssets: row.updatedAssets,
      quotesWritten: row.quotesWritten,
      skipped: row.skipped,
      failed: row.failed,
      providerCalls: row.providerCalls,
      durationMs: row.durationMs,
      startedAt: row.startedAt.toISOString(),
      completedAt: row.completedAt.toISOString(),
      errorSummary: row.errorSummary,
    };
  }

  async findByTickers(tickers: readonly string[]): Promise<Map<string, MarketInstrumentRow>> {
    if (tickers.length === 0) return new Map();
    const rows = await this.prisma.marketInstrumentRecord.findMany({
      where: { ticker: { in: [...tickers] }, exchange: 'BVMF' },
      include: { asset: { select: { name: true, currency: true } } },
    });
    return new Map(rows.map((row) => [row.ticker, this.mapRow(row)]));
  }

  async markAttempt(input: {
    ticker: string;
    attemptedAt: Date;
    success: boolean;
    reason: string | null;
  }): Promise<void> {
    const row = await this.prisma.marketInstrumentRecord.findFirst({
      where: { ticker: input.ticker, exchange: 'BVMF' },
      select: { assetId: true },
    });
    if (!row) return;
    await this.prisma.marketInstrumentRecord.update({
      where: { assetId: row.assetId },
      data: {
        lastAttemptAt: input.attemptedAt,
        attemptCount: { increment: 1 },
        lastSuccessAt: input.success ? input.attemptedAt : undefined,
        lastFailureReason: input.success ? null : input.reason,
      },
    });
  }

  async getCapability(
    provider: string,
  ): Promise<{ batchQuoteSupported: boolean; lastValidatedAt: string } | null> {
    const row = await this.prisma.marketProviderCapabilityRecord.findUnique({
      where: { provider },
    });
    return row
      ? {
          batchQuoteSupported: row.batchQuoteSupported,
          lastValidatedAt: row.lastValidatedAt.toISOString(),
        }
      : null;
  }

  async setCapability(input: {
    provider: string;
    batchQuoteSupported: boolean;
    detectedAt: Date;
    details: string | null;
  }): Promise<void> {
    await this.prisma.marketProviderCapabilityRecord.upsert({
      where: { provider: input.provider },
      create: {
        provider: input.provider,
        batchQuoteSupported: input.batchQuoteSupported,
        detectedAt: input.detectedAt,
        lastValidatedAt: input.detectedAt,
        details: input.details,
      },
      update: {
        batchQuoteSupported: input.batchQuoteSupported,
        lastValidatedAt: input.detectedAt,
        details: input.details,
      },
    });
  }

  async latestRun(): Promise<IngestionRunRow | null> {
    const row = await this.prisma.marketIngestionRunRecord.findFirst({
      orderBy: { startedAt: 'desc' },
    });
    return row ? this.mapRun(row) : null;
  }
}
