import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { ZodValidationPipe, UUIDParamPipe } from '../../common/pipes';
import { CurrentPrincipal, AuthenticatedPrincipal } from '../../auth';
import { MarketIngestionService } from './market-ingestion.service';

/**
 * APP-24C — market instrument catalog + bounded ingestion (read/write of
 * catalog metadata only; never touches the transaction ledger).
 */

const RefreshSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).optional(),
    dryRun: z.boolean().optional(),
  })
  .strict();

@ApiTags('MarketCatalog')
@ApiBearerAuth()
@Controller('api/v1')
export class MarketCatalogController {
  constructor(
    // Explicit token: the esbuild bundle emits no constructor metadata.
    @Inject(MarketIngestionService)
    private readonly ingestionService: MarketIngestionService,
  ) {}

  @Get('market-instruments/summary')
  @ApiOperation({ summary: 'Catalog coverage summary (cataloged / quoted / eligible)' })
  @ApiResponse({ status: 200, description: 'Catalog summary with last ingestion run' })
  async summary() {
    return { data: await this.ingestionService.summary() };
  }

  @Get('market-instruments')
  @ApiOperation({ summary: 'List cataloged market instruments (searchable)' })
  @ApiQuery({ name: 'q', required: false, description: 'Ticker/name/sector search' })
  @ApiQuery({ name: 'limit', required: false, description: '1..200' })
  async list(@Query('q') q?: string, @Query('limit') limit?: string) {
    const parsed = z
      .object({
        q: z.string().trim().max(80).optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
      })
      .strict()
      .parse({ q, limit });
    return { data: await this.ingestionService.list(parsed) };
  }

  @Get('market-instruments/:assetId')
  @ApiOperation({ summary: 'Catalog detail for one asset (external assets included)' })
  @ApiParam({ name: 'assetId', description: 'UUID of the asset' })
  @ApiResponse({ status: 200, description: 'Catalog entry or null' })
  async detail(@Param('assetId', UUIDParamPipe) assetId: string) {
    return { data: await this.ingestionService.findByAssetId(assetId) };
  }

  @Post('market-ingestion/refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @ApiOperation({
    summary: 'Bounded external coverage refresh from the market provider (dry-run supported)',
    description:
      'Discovers a bounded list (<=200 listed instruments, one call) and attempts at most 50 candidates. Hard budget per run: <=6 provider calls, 10 tickers per batch call, 1 retry, 25s timeout. Fresh assets are skipped; terminal symbols are not retried. Never creates positions or ledger rows.',
  })
  @ApiBody({ schema: { type: 'object' } })
  @ApiResponse({ status: 200, description: 'Ingestion result (counts + run log)' })
  @ApiResponse({ status: 429, description: 'Provider cooldown or rate limit' })
  @ApiResponse({ status: 503, description: 'Provider unavailable' })
  async refresh(
    @Body(new ZodValidationPipe(RefreshSchema))
    body: { limit?: number; dryRun?: boolean },
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return { data: await this.ingestionService.refresh({ ...body, userId: principal.userId }) };
  }
}
