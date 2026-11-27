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
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentPrincipal, AuthenticatedPrincipal } from '../../auth';
import { UUIDParamPipe } from '../../common/pipes/uuid-param.pipe';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { DocumentaryEvidenceService } from '../../application/documentary/documentary-evidence.service';
import {
  ReviewDocumentaryEvidenceBody,
  ReviewDocumentaryEvidenceBodySchema,
  UploadDocumentaryEvidenceBody,
  UploadDocumentaryEvidenceBodySchema,
} from './dto/documentary-evidence.dto';

/**
 * APP-23D-R3B-R3A-R3 — documentary evidence upgrade flow.
 *
 * Attaching or reviewing a document never rewrites the financial
 * reconstruction: these routes only touch the documentary dimension.
 */
@ApiTags('Documentary Evidence')
@ApiBearerAuth()
@Controller('api/v1/portfolios')
export class DocumentaryEvidenceController {
  constructor(
    // Explicit token: the API bundle is built with esbuild, which does not emit
    // `design:paramtypes`. Implicit class injection would resolve to `undefined`.
    @Inject(DocumentaryEvidenceService)
    private readonly documentaryEvidenceService: DocumentaryEvidenceService,
  ) {}

  @Get(':portfolioId/documentary-evidence')
  @ApiOperation({ summary: 'List documentary evidence for a transfer gap (read-only)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiResponse({ status: 200, description: 'Documentary evidence read model' })
  @ApiResponse({ status: 404, description: 'Portfolio not found' })
  async list(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @Query('gapId') gapId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.documentaryEvidenceService.list({
      portfolioId,
      userId: principal.userId,
      gapId,
    });
    return { data };
  }

  @Post(':portfolioId/documentary-evidence')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Attach a documentary artifact to a confirmed reconstruction' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiBody({ schema: { type: 'object' } })
  @ApiResponse({ status: 201, description: 'Artifact stored as PENDING review (no verification implied)' })
  @ApiResponse({ status: 400, description: 'Invalid mime, payload, size or date' })
  @ApiResponse({ status: 404, description: 'Portfolio or reconstruction not found' })
  async upload(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @Body(new ZodValidationPipe(UploadDocumentaryEvidenceBodySchema))
    body: UploadDocumentaryEvidenceBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.documentaryEvidenceService.upload({
      portfolioId,
      userId: principal.userId,
      reconstructionEventId: body.reconstructionEventId,
      documentType: body.documentType,
      originalFilename: body.originalFilename,
      mimeType: body.mimeType,
      contentBase64: body.contentBase64,
      documentDate: body.documentDate ?? null,
      institution: body.institution ?? null,
      notes: body.notes ?? null,
      sourceDescription: body.sourceDescription ?? null,
    });
    return { data };
  }

  @Post(':portfolioId/documentary-evidence/:artifactId/review')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Human review of a documentary artifact (accept/reject with field coverage)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiParam({ name: 'artifactId', description: 'UUID of the documentary artifact' })
  @ApiBody({ schema: { type: 'object' } })
  @ApiResponse({ status: 200, description: 'Review event appended; state re-derived' })
  @ApiResponse({ status: 400, description: 'Reason required or invalid coverage' })
  @ApiResponse({ status: 404, description: 'Artifact not found' })
  @ApiResponse({ status: 422, description: 'Document conflict or insufficient field coverage' })
  async review(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @Param('artifactId', UUIDParamPipe) artifactId: string,
    @Body(new ZodValidationPipe(ReviewDocumentaryEvidenceBodySchema))
    body: ReviewDocumentaryEvidenceBody,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.documentaryEvidenceService.review({
      portfolioId,
      userId: principal.userId,
      artifactId,
      action: body.action,
      reason: body.reason,
      fieldCoverage: body.fieldCoverage,
      notes: body.notes ?? null,
    });
    return { data };
  }

  @Get(':portfolioId/documentary-evidence/:artifactId/file')
  @ApiOperation({ summary: 'Read the stored document (hash-verified, base64)' })
  @ApiParam({ name: 'portfolioId', description: 'UUID of the portfolio' })
  @ApiParam({ name: 'artifactId', description: 'UUID of the documentary artifact' })
  @ApiResponse({ status: 200, description: 'Document content with integrity flag' })
  @ApiResponse({ status: 404, description: 'Artifact not found' })
  async file(
    @Param('portfolioId', UUIDParamPipe) portfolioId: string,
    @Param('artifactId', UUIDParamPipe) artifactId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    const data = await this.documentaryEvidenceService.readFile({
      portfolioId,
      userId: principal.userId,
      artifactId,
    });
    return { data };
  }
}
