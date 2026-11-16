import { Controller, Get, Post, Body, Param, Inject, HttpCode, HttpStatus, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
  ApiBody,
} from '@nestjs/swagger';
import {
  GetPortfolioValuationUseCase,
  GetPortfolioAllocationUseCase,
  UpdatePortfolioMarketDataUseCase,
} from '../../application/valuation';
import { GetPortfolioUseCase } from '../../application/portfolios';
import {
  exportPortfolioPositionsToExcelBuffer,
  buildExportFileName,
  type PortfolioPositionExportRow,
  type PortfolioExcelExportPayload,
} from '@atlas/import-engine';
import { UUIDParamPipe } from '../../common/pipes';
import { CurrentPrincipal, AuthenticatedPrincipal } from '../../auth';

export class UpdateMarketDataDto {
  lookbackDays?: number;
  from?: string;
  to?: string;
  providerOverride?: 'BRAPI' | 'IN_MEMORY';
}

@ApiTags('Portfolios')
@ApiBearerAuth()
@Controller('api/v1/portfolios')
export class ValuationController {
  constructor(
    @Inject(GetPortfolioValuationUseCase)
    private readonly getPortfolioValuationUseCase: GetPortfolioValuationUseCase,
    @Inject(GetPortfolioAllocationUseCase)
    private readonly getPortfolioAllocationUseCase: GetPortfolioAllocationUseCase,
    @Inject(UpdatePortfolioMarketDataUseCase)
    private readonly updatePortfolioMarketDataUseCase: UpdatePortfolioMarketDataUseCase,
    @Inject(GetPortfolioUseCase)
    private readonly getPortfolioUseCase: GetPortfolioUseCase,
  ) {}

  @Get(':portfolioId/valuation')
  @ApiOperation({ summary: 'Get current portfolio valuation (market value & unrealized P&L)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Current portfolio valuation' })
  @ApiResponse({ status: 404, description: 'Portfolio not found or unauthorized' })
  @ApiResponse({ status: 422, description: 'Replay failure' })
  async getValuation(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.getPortfolioValuationUseCase.execute({
      portfolioId,
      userId: principal.userId,
    });
    return { data };
  }

  @Get(':portfolioId/allocation')
  @ApiOperation({ summary: 'Get current portfolio asset and asset-class allocation breakdown' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Current portfolio allocation' })
  @ApiResponse({ status: 404, description: 'Portfolio not found or unauthorized' })
  @ApiResponse({ status: 422, description: 'Replay failure' })
  async getAllocation(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.getPortfolioAllocationUseCase.execute({
      portfolioId,
      userId: principal.userId,
    });
    return { data };
  }

  @Get(':portfolioId/export/excel')
  @ApiOperation({ summary: 'Export canonical portfolio positions to Excel (.xlsx)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Excel spreadsheet binary' })
  @ApiResponse({ status: 404, description: 'Portfolio not found or unauthorized' })
  @ApiResponse({ status: 422, description: 'Replay failure' })
  async exportExcel(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    const portfolio = await this.getPortfolioUseCase.execute(portfolioId, principal.userId);
    const valuation = await this.getPortfolioValuationUseCase.execute({
      portfolioId,
      userId: principal.userId,
    });
    const allocation = await this.getPortfolioAllocationUseCase.execute({
      portfolioId,
      userId: principal.userId,
    });

    const weightMap = new Map<string, string>();
    if (allocation.translatedAllocation?.byAsset) {
      for (const item of allocation.translatedAllocation.byAsset) {
        weightMap.set(item.assetId, item.allocationPercent);
      }
    } else if (allocation.currencies) {
      for (const bucket of Object.values(allocation.currencies)) {
        for (const item of bucket.byAsset || []) {
          weightMap.set(item.assetId, item.allocationPercent);
        }
      }
    }

    const exportRows: PortfolioPositionExportRow[] = valuation.positions.map((pos) => {
      const ticker = pos.ticker || pos.assetId;
      return {
        ticker,
        assetName: ticker,
        assetClass: pos.assetType ?? 'OTHER',
        quantity: pos.quantity,
        averageCost: pos.averageCost?.amount ?? null,
        investedAmount: pos.totalCost?.amount ?? null,
        currentPrice: pos.quote?.price ?? null,
        currentValue: pos.marketValue?.amount ?? null,
        unrealizedResult: pos.unrealizedGainLoss?.amount ?? null,
        unrealizedResultPercent: pos.unrealizedGainLossPercent ?? null,
        portfolioWeight: weightMap.get(pos.assetId) ?? null,
      };
    });

    const asOfDate = valuation.asOf ?? new Date().toISOString().slice(0, 10);
    const payload: PortfolioExcelExportPayload = {
      metadata: {
        portfolioName: portfolio.name,
        baseCurrency: portfolio.baseCurrency ?? 'BRL',
        asOfDate,
        generatedAt: new Date().toISOString(),
      },
      positions: exportRows,
    };

    const buffer = await exportPortfolioPositionsToExcelBuffer(payload);
    const filename = buildExportFileName(portfolio.name, asOfDate);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Pragma', 'no-cache');

    return new StreamableFile(Buffer.from(buffer));
  }

  @Post(':portfolioId/market-data/update')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update market data for held assets in portfolio (EOD quotes ingestion)',
  })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiBody({ required: false, type: UpdateMarketDataDto })
  @ApiResponse({ status: 200, description: 'Ingestion receipt' })
  @ApiResponse({ status: 404, description: 'Portfolio not found or unauthorized' })
  async updateMarketData(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @Body() body: UpdateMarketDataDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.updatePortfolioMarketDataUseCase.execute({
      portfolioId,
      userId: principal.userId,
      lookbackDays: body?.lookbackDays ? Number(body.lookbackDays) : undefined,
      from: body?.from,
      to: body?.to,
      providerOverride: body?.providerOverride,
    });
    return { data };
  }

  @Post(':portfolioId/market-data/backfill')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Controlled multi-session historical market data backfill for performance asset universe',
  })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiBody({ required: false, type: UpdateMarketDataDto })
  @ApiResponse({ status: 200, description: 'Historical ingestion receipt' })
  @ApiResponse({ status: 404, description: 'Portfolio not found or unauthorized' })
  async backfillMarketData(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @Body() body: UpdateMarketDataDto,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.updatePortfolioMarketDataUseCase.execute({
      portfolioId,
      userId: principal.userId,
      lookbackDays: body?.lookbackDays ? Number(body.lookbackDays) : undefined,
      from: body?.from,
      to: body?.to,
      providerOverride: body?.providerOverride,
    });
    return { data };
  }
}
