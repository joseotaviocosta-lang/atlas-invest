import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import {
  IMarketInstrumentRepository,
  IWatchlistRepository,
  MarketCatalogSummary,
  MarketInstrumentRow,
} from '@atlas/database';
import { MARKET_INSTRUMENT_REPOSITORY, WATCHLIST_REPOSITORY } from '../../database/tokens';
import { MarketDataConfigService } from '../../market-data/market-data-config.service';
import {
  IngestionResult,
  runMarketIngestion,
} from '../../application/market-catalog/ingest-market-catalog';

/**
 * APP-24C — HTTP-facing wrapper around the shared ingestion core.
 * The core is also used by the operational seed script.
 */

@Injectable()
export class MarketIngestionService {
  private readonly logger = new Logger(MarketIngestionService.name);
  private lastRunAt = 0;

  constructor(
    @Inject(MARKET_INSTRUMENT_REPOSITORY)
    private readonly repository: IMarketInstrumentRepository,
    // @Global() MarketDataModule provider: supplies the owner's configured token.
    @Inject(MarketDataConfigService)
    private readonly configService: MarketDataConfigService,
    @Inject(WATCHLIST_REPOSITORY)
    private readonly watchlistRepository: IWatchlistRepository,
  ) {}

  async refresh(params: {
    limit?: number;
    dryRun?: boolean;
    userId?: string;
  } = {}): Promise<IngestionResult> {
    const now = Date.now();
    const cooldownMs = Number(process.env.MARKET_INGESTION_COOLDOWN_MS ?? 30_000);
    if (!params.dryRun && this.lastRunAt > 0 && now - this.lastRunAt < cooldownMs) {
      throw new ServiceUnavailableException({
        message: 'Ingestion cooldown active (30s). Try again shortly.',
        code: 'MARKET_INGESTION.COOLDOWN',
      });
    }
    let watchlistTickers: Set<string> | undefined;
    if (params.userId) {
      try {
        const items = await this.watchlistRepository.listByUser(params.userId);
        watchlistTickers = new Set(
          items
            .map((item) => item.asset?.ticker?.toUpperCase())
            .filter((ticker): ticker is string => Boolean(ticker)),
        );
      } catch {
        watchlistTickers = undefined;
      }
    }
    const result = await runMarketIngestion(
      {
        repository: this.repository,
        token: this.configService.getToken(),
        logger: this.logger,
        watchlistTickers,
      },
      params,
    );
    if (!params.dryRun) this.lastRunAt = now;
    return result;
  }

  async summary(): Promise<MarketCatalogSummary> {
    return this.repository.summary();
  }

  async list(params: { query?: string; limit?: number }): Promise<MarketInstrumentRow[]> {
    return this.repository.list(params);
  }

  async findByAssetId(assetId: string): Promise<MarketInstrumentRow | null> {
    return this.repository.findByAssetId(assetId);
  }
}
