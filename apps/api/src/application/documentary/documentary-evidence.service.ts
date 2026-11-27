import {
  BadRequestException,
  Injectable,
  Inject,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import {
  DocumentaryArtifactRow,
  DocumentaryReviewRow,
  IDocumentaryEvidenceRepository,
  ITransferCostReconstructionRepository,
  IPortfolioRepository,
} from '@atlas/database';
import {
  DOCUMENTARY_EVIDENCE_REPOSITORY,
  PORTFOLIO_REPOSITORY,
  TRANSFER_COST_RECONSTRUCTION_REPOSITORY,
} from '../../database/tokens';
import {
  COVERAGE_FIELDS,
  COVERAGE_RESULTS,
  CoverageField,
  CoverageResult,
  DOCUMENT_TYPES,
  DOCUMENTARY_POLICY_VERSION,
  DocumentaryDerivation,
  DocumentType,
  FieldCoverage,
  deriveDocumentaryState,
  evaluateCoverage,
} from './documentary-evidence';
import { DocumentaryEvidenceStorage } from './documentary-evidence.storage';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME: Record<string, { extension: string; magic: (buffer: Buffer) => boolean }> = {
  'application/pdf': {
    extension: 'pdf',
    magic: (buffer) => buffer.subarray(0, 5).toString('latin1') === '%PDF-',
  },
  'image/png': {
    extension: 'png',
    magic: (buffer) =>
      buffer.length > 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47,
  },
  'image/jpeg': {
    extension: 'jpg',
    magic: (buffer) => buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
  },
};

export interface UploadDocumentaryEvidenceInput {
  portfolioId: string;
  userId: string;
  reconstructionEventId: string;
  documentType: DocumentType;
  originalFilename: string;
  mimeType: string;
  contentBase64: string;
  documentDate?: string | null;
  institution?: string | null;
  notes?: string | null;
  sourceDescription?: string | null;
}

export interface ReviewDocumentaryEvidenceInput {
  portfolioId: string;
  userId: string;
  artifactId: string;
  action: 'ACCEPT_AS_PRIMARY' | 'ACCEPT_AS_SUPPORTING' | 'REJECT';
  reason: string;
  fieldCoverage: Partial<Record<CoverageField, CoverageResult>>;
  notes?: string | null;
}

export interface DocumentaryEvidenceArtifactReadModel {
  id: string;
  eventId: string;
  documentType: string;
  originalFilename: string;
  mimeType: string;
  fileSize: string;
  contentHash: string;
  contentHashShort: string;
  documentDate: string | null;
  institution: string | null;
  sourceDescription: string | null;
  notes: string | null;
  uploadedAt: string;
  uploadedBy: string;
  fileAvailable: boolean;
  reviews: Array<{
    eventId: string;
    newStatus: string;
    reason: string;
    fieldCoverage: Record<string, string> | null;
    conflictDetected: boolean;
    reviewedAt: string;
    reviewerPrincipalId: string;
  }>;
}

export interface DocumentaryEvidenceReadModel {
  gapId: string;
  portfolioId: string;
  assetId: string;
  reconstructionEventId: string | null;
  originEvidenceStrength: string;
  currentEvidenceStrength: string;
  state: string;
  primaryDocumentAccepted: boolean;
  hasConflict: boolean;
  coverage: FieldCoverage;
  policyVersion: string;
  artifacts: DocumentaryEvidenceArtifactReadModel[];
}

function sanitizeFilename(value: string): string {
  const base = path.basename(value.replace(/\\/g, '/'));
  const cleaned = base.replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_').trim();
  return (cleaned.length > 0 ? cleaned : 'document').slice(0, 200);
}

function decodeBase64(value: string): Buffer {
  const trimmed = value.trim();
  if (trimmed.length === 0) return Buffer.alloc(0);
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(trimmed)) {
    throw new BadRequestException({
      message: 'Invalid base64 document payload',
      code: 'DOCUMENTARY_EVIDENCE.INVALID_PAYLOAD',
    });
  }
  return Buffer.from(trimmed, 'base64');
}

@Injectable()
export class DocumentaryEvidenceService {
  constructor(
    @Inject(PORTFOLIO_REPOSITORY)
    private readonly portfolioRepository: IPortfolioRepository,
    @Inject(TRANSFER_COST_RECONSTRUCTION_REPOSITORY)
    private readonly reconstructionRepository: ITransferCostReconstructionRepository,
    @Inject(DOCUMENTARY_EVIDENCE_REPOSITORY)
    private readonly repository: IDocumentaryEvidenceRepository,
    // Explicit token for the same reason: esbuild emits no constructor metadata.
    @Inject(DocumentaryEvidenceStorage)
    private readonly storage: DocumentaryEvidenceStorage,
  ) {}

  private async assertPortfolio(portfolioId: string, userId: string): Promise<void> {
    const portfolio = await this.portfolioRepository.findById(portfolioId);
    if (!portfolio || portfolio.userId !== userId) {
      throw new NotFoundException({
        message: `Portfolio with id '${portfolioId}' not found`,
        code: 'PORTFOLIO.NOT_FOUND',
      });
    }
  }

  private async derivation(
    artifacts: readonly DocumentaryArtifactRow[],
    reviews: readonly DocumentaryReviewRow[],
  ): Promise<DocumentaryDerivation> {
    return deriveDocumentaryState(
      artifacts.map((artifact) => ({
        id: artifact.id,
        status: artifact.status,
        documentType: artifact.documentType,
        uploadedAt: artifact.uploadedAt,
      })),
      reviews.map((review) => ({
        artifactId: review.artifactId,
        newStatus: review.newStatus,
        fieldCoverage: review.fieldCoverage,
        conflictDetected: review.conflictDetected,
        reviewedAt: review.reviewedAt,
      })),
    );
  }

  private toReadModel(
    gapId: string,
    portfolioId: string,
    assetId: string,
    reconstructionEventId: string | null,
    artifacts: readonly DocumentaryArtifactRow[],
    reviews: readonly DocumentaryReviewRow[],
    derivation: DocumentaryDerivation,
  ): DocumentaryEvidenceReadModel {
    return {
      gapId,
      portfolioId,
      assetId,
      reconstructionEventId,
      originEvidenceStrength: derivation.originEvidenceStrength,
      currentEvidenceStrength: derivation.currentEvidenceStrength,
      state: derivation.state,
      primaryDocumentAccepted: derivation.primaryDocumentAccepted,
      hasConflict: derivation.hasConflict,
      coverage: derivation.coverage,
      policyVersion: DOCUMENTARY_POLICY_VERSION,
      artifacts: artifacts.map((artifact) => {
        const file = this.storage.read(artifact.storageReference);
        return {
          id: artifact.id,
          eventId: artifact.eventId,
          documentType: artifact.documentType,
          originalFilename: artifact.originalFilename,
          mimeType: artifact.mimeType,
          fileSize: artifact.fileSize,
          contentHash: artifact.contentHash,
          contentHashShort: artifact.contentHash.slice(0, 12),
          documentDate: artifact.documentDate,
          institution: artifact.institution,
          sourceDescription: artifact.sourceDescription,
          notes: artifact.notes,
          uploadedAt: artifact.uploadedAt,
          uploadedBy: artifact.uploadedBy,
          fileAvailable: file.integrityOk,
          reviews: reviews
            .filter((review) => review.artifactId === artifact.id)
            .map((review) => ({
              eventId: review.eventId,
              newStatus: review.newStatus,
              reason: review.reason,
              fieldCoverage: review.fieldCoverage,
              conflictDetected: review.conflictDetected,
              reviewedAt: review.reviewedAt,
              reviewerPrincipalId: review.reviewerPrincipalId,
            })),
        };
      }),
    };
  }

  async list(params: {
    portfolioId: string;
    userId: string;
    gapId: string;
  }): Promise<DocumentaryEvidenceReadModel> {
    await this.assertPortfolio(params.portfolioId, params.userId);
    const artifacts = await this.repository.listByGap(params.portfolioId, params.gapId);
    const reviews = await this.repository.listReviews(artifacts.map((artifact) => artifact.id));
    const derivation = await this.derivation(artifacts, reviews);
    const reconstruction = (await this.reconstructionRepository.listActiveByPortfolio(params.portfolioId))
      .find((aggregate) => aggregate.record.gapId === params.gapId);
    const assetId = reconstruction?.record.assetId ?? artifacts[0]?.assetId ?? '';
    return this.toReadModel(
      params.gapId,
      params.portfolioId,
      assetId,
      reconstruction?.record.eventId ?? null,
      artifacts,
      reviews,
      derivation,
    );
  }

  async upload(input: UploadDocumentaryEvidenceInput): Promise<DocumentaryEvidenceReadModel> {
    await this.assertPortfolio(input.portfolioId, input.userId);

    if (!DOCUMENT_TYPES.includes(input.documentType)) {
      throw new BadRequestException({
        message: 'Unsupported documentary evidence type',
        code: 'DOCUMENTARY_EVIDENCE.INVALID_DOCUMENT_TYPE',
      });
    }

    const reconstructions = await this.reconstructionRepository.listActiveByPortfolio(input.portfolioId);
    const reconstruction = reconstructions.find(
      (aggregate) => aggregate.record.eventId === input.reconstructionEventId,
    );
    if (!reconstruction) {
      throw new NotFoundException({
        message: 'Active reconstruction not found for this portfolio',
        code: 'DOCUMENTARY_EVIDENCE.RECONSTRUCTION_NOT_FOUND',
      });
    }

    const mime = ALLOWED_MIME[input.mimeType];
    if (!mime) {
      throw new BadRequestException({
        message: 'Unsupported document mime type',
        code: 'DOCUMENTARY_EVIDENCE.INVALID_MIME_TYPE',
      });
    }

    const buffer = decodeBase64(input.contentBase64);
    if (buffer.length === 0) {
      throw new BadRequestException({
        message: 'Empty document payload',
        code: 'DOCUMENTARY_EVIDENCE.EMPTY_PAYLOAD',
      });
    }
    if (buffer.length > MAX_FILE_BYTES) {
      throw new BadRequestException({
        message: `Document exceeds the ${MAX_FILE_BYTES} byte limit`,
        code: 'DOCUMENTARY_EVIDENCE.FILE_TOO_LARGE',
      });
    }
    if (!mime.magic(buffer)) {
      throw new BadRequestException({
        message: 'File content does not match the declared mime type',
        code: 'DOCUMENTARY_EVIDENCE.INVALID_FILE_CONTENT',
      });
    }

    const stored = this.storage.save(buffer, mime.extension);
    const now = new Date();
    const { record, duplicate } = await this.repository.createArtifact({
      eventId: `dev_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`,
      portfolioId: input.portfolioId,
      assetId: reconstruction.record.assetId,
      reconstructionId: reconstruction.record.id,
      sourceTransferTransactionId: reconstruction.record.sourceTransferTransactionId,
      gapId: reconstruction.record.gapId,
      documentType: input.documentType,
      originalFilename: sanitizeFilename(input.originalFilename),
      mimeType: input.mimeType,
      fileSize: stored.fileSize,
      contentHash: stored.contentHash,
      storageReference: stored.storageReference,
      status: 'UPLOADED',
      sourceDescription: input.sourceDescription ?? null,
      documentDate: input.documentDate ?? null,
      institution: input.institution ?? null,
      notes: input.notes ?? null,
      uploadedBy: input.userId,
      uploadedAt: now,
    });

    const readModel = await this.list({
      portfolioId: input.portfolioId,
      userId: input.userId,
      gapId: reconstruction.record.gapId,
    });
    return { ...readModel, duplicatedArtifactId: duplicate ? record.id : undefined } as DocumentaryEvidenceReadModel;
  }

  async review(input: ReviewDocumentaryEvidenceInput): Promise<DocumentaryEvidenceReadModel> {
    await this.assertPortfolio(input.portfolioId, input.userId);

    const artifact = await this.repository.findArtifactById(input.artifactId);
    if (!artifact || artifact.portfolioId !== input.portfolioId) {
      // Anti-enumeration: foreign artifacts are indistinguishable from missing.
      throw new NotFoundException({
        message: `Documentary artifact '${input.artifactId}' not found`,
        code: 'DOCUMENTARY_EVIDENCE.ARTIFACT_NOT_FOUND',
      });
    }

    const reason = input.reason?.trim() ?? '';
    if (reason.length < 10) {
      throw new BadRequestException({
        message: 'A review reason of at least 10 characters is required',
        code: 'DOCUMENTARY_EVIDENCE.REASON_REQUIRED',
      });
    }

    const coverage = {} as FieldCoverage;
    for (const field of COVERAGE_FIELDS) {
      const value = input.fieldCoverage?.[field] ?? 'NOT_REVIEWED';
      if (!COVERAGE_RESULTS.includes(value)) {
        throw new BadRequestException({
          message: `Invalid coverage result for field '${field}'`,
          code: 'DOCUMENTARY_EVIDENCE.INVALID_COVERAGE',
        });
      }
      coverage[field] = value;
    }

    const evaluation = evaluateCoverage(coverage);
    const artifacts = await this.repository.listByGap(input.portfolioId, artifact.gapId);
    const reviews = await this.repository.listReviews(artifacts.map((row) => row.id));
    const before = await this.derivation(artifacts, reviews);
    const now = new Date();

    const recordReview = async (newStatus: string, conflictSummary: string | null) =>
      this.repository.appendReview({
        eventId: `dvr_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`,
        artifactId: artifact.id,
        portfolioId: input.portfolioId,
        reviewerPrincipalId: input.userId,
        previousStatus: before.state,
        newStatus,
        reason,
        fieldCoverage: coverage as unknown as Record<string, string>,
        conflictDetected: conflictSummary !== null,
        conflictSummary,
        policyVersion: DOCUMENTARY_POLICY_VERSION,
        notes: input.notes ?? null,
        reviewedAt: now,
      });

    if (evaluation.hasMismatch || input.action === 'REJECT') {
      if (input.action !== 'REJECT' && evaluation.hasMismatch) {
        const summary = `Document diverges from the persisted reconstruction on: ${evaluation.mismatchFields.join(', ')}`;
        await recordReview('CONFLICT_REQUIRES_REVIEW', summary);
        throw new UnprocessableEntityException({
          message: summary,
          code: 'DOCUMENTARY_EVIDENCE.DOCUMENT_CONFLICT',
        });
      }
      await recordReview('REJECTED', null);
      return this.list({
        portfolioId: input.portfolioId,
        userId: input.userId,
        gapId: artifact.gapId,
      });
    }

    if (input.action === 'ACCEPT_AS_PRIMARY' && !evaluation.primaryComplete) {
      throw new UnprocessableEntityException({
        message: `Primary acceptance requires MATCH on: ${evaluation.missingPrimaryFields.join(', ')}`,
        code: 'DOCUMENTARY_EVIDENCE.INSUFFICIENT_FIELD_COVERAGE',
      });
    }

    await recordReview(
      input.action === 'ACCEPT_AS_PRIMARY' ? 'ACCEPTED_AS_PRIMARY' : 'ACCEPTED_AS_SUPPORTING',
      null,
    );

    return this.list({
      portfolioId: input.portfolioId,
      userId: input.userId,
      gapId: artifact.gapId,
    });
  }

  async readFile(params: {
    portfolioId: string;
    userId: string;
    artifactId: string;
  }): Promise<{ mimeType: string; filename: string; contentBase64: string; integrityOk: boolean }> {
    await this.assertPortfolio(params.portfolioId, params.userId);
    const artifact = await this.repository.findArtifactById(params.artifactId);
    if (!artifact || artifact.portfolioId !== params.portfolioId) {
      throw new NotFoundException({
        message: `Documentary artifact '${params.artifactId}' not found`,
        code: 'DOCUMENTARY_EVIDENCE.ARTIFACT_NOT_FOUND',
      });
    }
    const file = this.storage.read(artifact.storageReference);
    return {
      mimeType: artifact.mimeType,
      filename: artifact.originalFilename,
      contentBase64: file.integrityOk ? file.buffer.toString('base64') : '',
      integrityOk: file.integrityOk,
    };
  }
}
