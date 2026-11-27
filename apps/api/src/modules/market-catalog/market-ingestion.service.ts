import {
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  IMarketInstrumentRepository,
  MarketCatalogSummary,
  MarketInstrumentRow,
} from '@atlas/database';
import { MARKET_INSTRUMENT_REPOSITORY } from '../../database/tokens';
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
    @Optional() private readonly fetchImpl?: typeof fetch,
  ) {}

  async refresh(params: { limit?: number; dryRun?: boolean } = {}): Promise<IngestionResult> {
    const now = Date.now();
    if (!params.dryRun && this.lastRunAt > 0 && now - this.lastRunAt < 30_000) {
      throw new ServiceUnavailableException({
        message: 'Ingestion cooldown active (30s). Try again shortly.',
        code: 'MARKET_INGESTION.COOLDOWN',
      });
    }
    const result = await runMarketIngestion(
      { repository: this.repository, fetchImpl: this.fetchImpl, logger: this.logger },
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
