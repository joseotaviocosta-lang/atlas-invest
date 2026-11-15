import { Controller, Get, HttpCode, HttpStatus, Inject, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { GetOpportunityRadarUseCase } from '../../application/portfolios/opportunity-radar/get-opportunity-radar.use-case';
import { UUIDParamPipe } from '../../common/pipes';
import { AuthenticatedPrincipal, CurrentPrincipal } from '../../auth';
import {
  ContributionInsightsQuerySchema,
} from './dto/portfolio-contribution-insights.dto';

@ApiTags('PortfolioContributionInsights')
@ApiBearerAuth()
@Controller('api/v1/portfolios/:portfolioId/contribution-insights')
export class PortfolioContributionInsightsController {
  constructor(
    @Inject(GetOpportunityRadarUseCase)
    private readonly radarUseCase: GetOpportunityRadarUseCase,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get historical contribution discipline and goal consistency insights',
    description:
      'Returns descriptive historical analytics on contribution plans, goal coverage, plan execution distribution, purchase activity streaks, and candidate backlog review. Reuses canonical monthly progress timeline without behavioral scoring or gamification. Read-only, zero mutations.',
  })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiQuery({
    name: 'from',
    required: false,
    description: 'Start month in YYYY-MM format (inclusive)',
    example: '2025-12',
  })
  @ApiQuery({
    name: 'to',
    required: false,
    description: 'End month in YYYY-MM format (inclusive)',
    example: '2026-11',
  })
  @ApiResponse({ status: 200, description: 'Historical contribution discipline and consistency insights' })
  @ApiResponse({ status: 400, description: 'Invalid range or date format' })
  @ApiResponse({ status: 404, description: 'Portfolio not found' })
  async getContributionInsights(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query() rawQuery: Record<string, unknown>,
  ) {
    const query = ContributionInsightsQuerySchema.parse(rawQuery);
    const data = await this.radarUseCase.getHistoricalContributionInsights({
      portfolioId,
      userId: principal.userId,
      from: query.from,
      to: query.to,
    });
    return { data };
  }
}
