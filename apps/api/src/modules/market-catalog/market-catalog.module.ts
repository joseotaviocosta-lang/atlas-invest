import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database';
import { MarketCatalogController } from './market-catalog.controller';
import { MarketIngestionService } from './market-ingestion.service';

@Module({
  imports: [DatabaseModule],
  controllers: [MarketCatalogController],
  providers: [MarketIngestionService],
})
export class MarketCatalogModule {}
