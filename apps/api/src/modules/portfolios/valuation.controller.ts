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
import { ListAccountsUseCase } from '../../application/accounts';
import { ListInstitutionsUseCase } from '../../application/institutions';
import {
  exportPortfolioMultiSheetToExcelBuffer,
  buildExportFileName,
  type PortfolioExcelExportPayload,
} from '@atlas/import-engine';
import {
  ITransactionRepository,
  IAssetRepository,
} from '@atlas/database';
import {
  TRANSACTION_REPOSITORY,
  ASSET_REPOSITORY,
} from '../../database/tokens';
import {
  mapValuationPositionsToExportRows,
  mapLedgerTransactionsToExportIncomes,
  mapLedgerTransactionsToExportTransactions,
  type ExportMappingContext,
} from './portfolio-export.mapper';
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
    @Inject(ListAccountsUseCase)
    private readonly listAccountsUseCase: ListAccountsUseCase,
    @Inject(ListInstitutionsUseCase)
    private readonly listInstitutionsUseCase: ListInstitutionsUseCase,
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactionRepository: ITransactionRepository,
    @Inject(ASSET_REPOSITORY)
    private readonly assetRepository: IAssetRepository,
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
  @ApiOperation({ summary: 'Export canonical portfolio multi-sheet workbook (Posições, Proventos, Movimentações) to Excel (.xlsx)' })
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

    // 1. Portfolio ledger scan for multi-sheet (Incomes & Transactions)
    const ledger = await this.transactionRepository.findByPortfolioId(portfolioId);

    // 2. Auxiliary metadata resolution (Accounts & Institutions)
    const accounts = await this.listAccountsUseCase.execute(portfolioId, principal.userId);
    const institutions = await this.listInstitutionsUseCase.execute();
    const institutionNameMap = new Map<string, string>();
    for (const inst of institutions) {
      institutionNameMap.set(inst.id, inst.name);
    }
    const accountInstitutionMap = new Map<string, string>();
    for (const acc of accounts) {
      const instName = institutionNameMap.get(acc.institutionId) ?? acc.name;
      accountInstitutionMap.set(acc.id, instName);
    }

    // 3. Auxiliary metadata resolution (Assets)
    const referencedAssetIds = new Set<string>();
    for (const pos of valuation.positions) {
      if (pos.assetId) referencedAssetIds.add(pos.assetId);
    }
    for (const tx of ledger) {
      if ('assetId' in tx && tx.assetId) referencedAssetIds.add(String(tx.assetId));
    }
    const assets = referencedAssetIds.size > 0
      ? await this.assetRepository.findByIds(Array.from(referencedAssetIds))
      : [];
    const assetMap = new Map<string, { ticker: string; name?: string | null }>();
    for (const asset of assets) {
      assetMap.set(asset.id, { ticker: asset.ticker, name: asset.name });
    }

    // 4. Weight map from allocation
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

    const mappingContext: ExportMappingContext = {
      assetMap,
      accountInstitutionMap,
      assetWeightMap: weightMap,
    };

    // 5. Map canonical DTOs to Export Rows
    const positionsRows = mapValuationPositionsToExportRows(valuation.positions, mappingContext);
    const incomesRows = mapLedgerTransactionsToExportIncomes(ledger, mappingContext);
    const transactionsRows = mapLedgerTransactionsToExportTransactions(ledger, mappingContext);

    const asOfDate = valuation.asOf ?? new Date().toISOString().slice(0, 10);
    const payload: PortfolioExcelExportPayload = {
      metadata: {
        portfolioName: portfolio.name,
        baseCurrency: portfolio.baseCurrency ?? 'BRL',
        asOfDate,
        generatedAt: new Date().toISOString(),
      },
      positions: positionsRows,
      incomes: incomesRows,
      transactions: transactionsRows,
    };

    const buffer = await exportPortfolioMultiSheetToExcelBuffer(payload);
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
