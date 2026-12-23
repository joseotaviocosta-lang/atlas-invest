import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AssistedIncomeCandidatesUseCase } from '../../application/portfolios/assisted-income-candidates.use-case';
import { UUIDParamPipe } from '../../common/pipes';
import { AuthenticatedPrincipal, CurrentPrincipal } from '../../auth';

interface ApproveBody {
  snapshotFingerprint?: string;
  reason?: string;
  idempotencyKey?: string;
}
interface RejectBody {
  reason?: string;
  idempotencyKey?: string;
}
interface ApplyBody {
  approvalId?: string;
  idempotencyKey?: string;
}

/**
 * APP-26D-R2 — Assisted canonical income write contract.
 * Reads are always available; approve/reject/apply are gated fail-closed
 * (ASSISTED_WRITE_DISABLED) unless the scratch runtime explicitly enables them.
 */
@ApiTags('PortfolioIncome')
@ApiBearerAuth()
@Controller('api/v1/portfolios/:portfolioId/income-candidates')
export class AssistedIncomeController {
  constructor(
    @Inject(AssistedIncomeCandidatesUseCase)
    private readonly assisted: AssistedIncomeCandidatesUseCase,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List assisted income candidates with temporal breakdown and provider coverage' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Candidate review queue' })
  async list(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const data = await this.assisted.listCandidates({
      portfolioId,
      userId: principal.userId,
      referenceDate: referenceDate || undefined,
    });
    return { data };
  }

  @Get('coverage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Provider coverage for assisted income review' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Provider coverage' })
  async coverage(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.assisted.listCandidates({ portfolioId, userId: principal.userId });
    return { data: { coverage: data.coverage, writeEnabled: data.writeEnabled, writeMode: data.writeMode } };
  }

  @Get(':candidateId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Candidate detail with pre-write preview snapshot' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiParam({ name: 'candidateId', description: 'Assisted candidate id' })
  @ApiResponse({ status: 200, description: 'Candidate detail/preview' })
  async detail(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @Param('candidateId') candidateId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query('referenceDate') referenceDate?: string,
  ) {
    const data = await this.assisted.getCandidate({
      portfolioId,
      userId: principal.userId,
      candidateId,
      referenceDate: referenceDate || undefined,
    });
    return { data };
  }

  @Post(':candidateId/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Explicit human approval bound to the exact preview snapshot (gated)' })
  @ApiResponse({ status: 200, description: 'Approval recorded' })
  @ApiResponse({ status: 403, description: 'ASSISTED_WRITE_DISABLED' })
  async approve(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @Param('candidateId') candidateId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Body() body: ApproveBody,
  ) {
    const data = await this.assisted.approve({
      portfolioId,
      userId: principal.userId,
      candidateId,
      snapshotFingerprint: body.snapshotFingerprint ?? '',
      reason: body.reason,
      idempotencyKey: body.idempotencyKey ?? '',
    });
    return { data };
  }

  @Post(':candidateId/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Auditable candidate rejection (gated)' })
  @ApiResponse({ status: 200, description: 'Rejection recorded' })
  @ApiResponse({ status: 403, description: 'ASSISTED_WRITE_DISABLED' })
  async reject(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @Param('candidateId') candidateId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Body() body: RejectBody,
  ) {
    const data = await this.assisted.reject({
      portfolioId,
      userId: principal.userId,
      candidateId,
      reason: body.reason,
      idempotencyKey: body.idempotencyKey ?? '',
    });
    return { data };
  }

  @Post(':candidateId/apply')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Guarded canonical append for an approved candidate (gated, atomic, idempotent)' })
  @ApiResponse({ status: 200, description: 'Application result' })
  @ApiResponse({ status: 403, description: 'ASSISTED_WRITE_DISABLED' })
  async apply(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @Param('candidateId') candidateId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Body() body: ApplyBody,
  ) {
    const data = await this.assisted.apply({
      portfolioId,
      userId: principal.userId,
      candidateId,
      approvalId: body.approvalId ?? '',
      idempotencyKey: body.idempotencyKey ?? '',
    });
    return { data };
  }
}
