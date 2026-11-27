import { Prisma, PrismaClient } from '@prisma/client';

/**
 * APP-23D-R3B-R3A-R3 — documentary evidence persistence (append-only).
 *
 * Artifacts and review events are immutable once written. The current
 * documentary state is always derived from the review stream; nothing here
 * touches the financial reconstruction, the ledger or the tax layer.
 */

export const DOCUMENTARY_EVIDENCE_POLICY_VERSION = 'DOCUMENTARY_EVIDENCE_POLICY_V1';

export interface DocumentaryArtifactRow {
  id: string;
  eventId: string;
  portfolioId: string;
  assetId: string;
  reconstructionId: string | null;
  sourceTransferTransactionId: string | null;
  gapId: string;
  documentType: string;
  originalFilename: string;
  mimeType: string;
  fileSize: string;
  contentHash: string;
  storageReference: string;
  status: string;
  sourceDescription: string | null;
  documentDate: string | null;
  institution: string | null;
  notes: string | null;
  uploadedBy: string;
  uploadedAt: string;
  createdAt: string;
}

export interface DocumentaryReviewRow {
  id: string;
  eventId: string;
  artifactId: string;
  portfolioId: string;
  reviewerPrincipalId: string;
  previousStatus: string;
  newStatus: string;
  reason: string;
  fieldCoverage: Record<string, string> | null;
  conflictDetected: boolean;
  conflictSummary: string | null;
  policyVersion: string;
  notes: string | null;
  reviewedAt: string;
  createdAt: string;
}

export interface CreateDocumentaryArtifactInput {
  eventId: string;
  portfolioId: string;
  assetId: string;
  reconstructionId: string | null;
  sourceTransferTransactionId: string | null;
  gapId: string;
  documentType: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  contentHash: string;
  storageReference: string;
  status: string;
  sourceDescription: string | null;
  documentDate: string | null;
  institution: string | null;
  notes: string | null;
  uploadedBy: string;
  uploadedAt: Date;
}

export interface AppendDocumentaryReviewInput {
  eventId: string;
  artifactId: string;
  portfolioId: string;
  reviewerPrincipalId: string;
  previousStatus: string;
  newStatus: string;
  reason: string;
  fieldCoverage: Record<string, string> | null;
  conflictDetected: boolean;
  conflictSummary: string | null;
  policyVersion: string;
  notes: string | null;
  reviewedAt: Date;
}

export interface IDocumentaryEvidenceRepository {
  createArtifact(
    input: CreateDocumentaryArtifactInput,
  ): Promise<{ record: DocumentaryArtifactRow; duplicate: boolean }>;
  findArtifactById(id: string): Promise<DocumentaryArtifactRow | null>;
  listByGap(portfolioId: string, gapId: string): Promise<DocumentaryArtifactRow[]>;
  listByPortfolio(portfolioId: string): Promise<DocumentaryArtifactRow[]>;
  listReviews(artifactIds: readonly string[]): Promise<DocumentaryReviewRow[]>;
  appendReview(input: AppendDocumentaryReviewInput): Promise<DocumentaryReviewRow>;
}

function toIsoDate(value: Date | null): string | null {
  if (!value) return null;
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, '0');
  const day = String(value.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export class DocumentaryEvidenceRepository implements IDocumentaryEvidenceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private mapArtifact(row: {
    id: string;
    eventId: string;
    portfolioId: string;
    assetId: string;
    reconstructionId: string | null;
    sourceTransferTransactionId: string | null;
    gapId: string;
    documentType: string;
    originalFilename: string;
    mimeType: string;
    fileSize: bigint;
    contentHash: string;
    storageReference: string;
    status: string;
    sourceDescription: string | null;
    documentDate: Date | null;
    institution: string | null;
    notes: string | null;
    uploadedBy: string;
    uploadedAt: Date;
    createdAt: Date;
  }): DocumentaryArtifactRow {
    return {
      id: row.id,
      eventId: row.eventId,
      portfolioId: row.portfolioId,
      assetId: row.assetId,
      reconstructionId: row.reconstructionId,
      sourceTransferTransactionId: row.sourceTransferTransactionId,
      gapId: row.gapId,
      documentType: row.documentType,
      originalFilename: row.originalFilename,
      mimeType: row.mimeType,
      fileSize: row.fileSize.toString(),
      contentHash: row.contentHash,
      storageReference: row.storageReference,
      status: row.status,
      sourceDescription: row.sourceDescription,
      documentDate: toIsoDate(row.documentDate),
      institution: row.institution,
      notes: row.notes,
      uploadedBy: row.uploadedBy,
      uploadedAt: row.uploadedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    };
  }

  private mapReview(row: {
    id: string;
    eventId: string;
    artifactId: string;
    portfolioId: string;
    reviewerPrincipalId: string;
    previousStatus: string;
    newStatus: string;
    reason: string;
    fieldCoverage: Prisma.JsonValue | null;
    conflictDetected: boolean;
    conflictSummary: string | null;
    policyVersion: string;
    notes: string | null;
    reviewedAt: Date;
    createdAt: Date;
  }): DocumentaryReviewRow {
    return {
      id: row.id,
      eventId: row.eventId,
      artifactId: row.artifactId,
      portfolioId: row.portfolioId,
      reviewerPrincipalId: row.reviewerPrincipalId,
      previousStatus: row.previousStatus,
      newStatus: row.newStatus,
      reason: row.reason,
      fieldCoverage: (row.fieldCoverage as Record<string, string> | null) ?? null,
      conflictDetected: row.conflictDetected,
      conflictSummary: row.conflictSummary,
      policyVersion: row.policyVersion,
      notes: row.notes,
      reviewedAt: row.reviewedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    };
  }

  async createArtifact(
    input: CreateDocumentaryArtifactInput,
  ): Promise<{ record: DocumentaryArtifactRow; duplicate: boolean }> {
    try {
      const created = await this.prisma.documentaryEvidenceArtifactRecord.create({
        data: {
          eventId: input.eventId,
          portfolioId: input.portfolioId,
          assetId: input.assetId,
          reconstructionId: input.reconstructionId,
          sourceTransferTransactionId: input.sourceTransferTransactionId,
          gapId: input.gapId,
          documentType: input.documentType,
          originalFilename: input.originalFilename,
          mimeType: input.mimeType,
          fileSize: BigInt(input.fileSize),
          contentHash: input.contentHash,
          storageReference: input.storageReference,
          status: input.status,
          sourceDescription: input.sourceDescription,
          documentDate: input.documentDate ? new Date(`${input.documentDate}T00:00:00.000Z`) : null,
          institution: input.institution,
          notes: input.notes,
          uploadedBy: input.uploadedBy,
          uploadedAt: input.uploadedAt,
        },
      });
      return { record: this.mapArtifact(created), duplicate: false };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.documentaryEvidenceArtifactRecord.findFirst({
          where: {
            portfolioId: input.portfolioId,
            gapId: input.gapId,
            contentHash: input.contentHash,
            documentType: input.documentType,
          },
        });
        if (existing) return { record: this.mapArtifact(existing), duplicate: true };
      }
      throw error;
    }
  }

  async findArtifactById(id: string): Promise<DocumentaryArtifactRow | null> {
    const row = await this.prisma.documentaryEvidenceArtifactRecord.findUnique({
      where: { id },
    });
    return row ? this.mapArtifact(row) : null;
  }

  async listByGap(portfolioId: string, gapId: string): Promise<DocumentaryArtifactRow[]> {
    const rows = await this.prisma.documentaryEvidenceArtifactRecord.findMany({
      where: { portfolioId, gapId },
      orderBy: { uploadedAt: 'asc' },
    });
    return rows.map((row) => this.mapArtifact(row));
  }

  async listByPortfolio(portfolioId: string): Promise<DocumentaryArtifactRow[]> {
    const rows = await this.prisma.documentaryEvidenceArtifactRecord.findMany({
      where: { portfolioId },
      orderBy: { uploadedAt: 'asc' },
    });
    return rows.map((row) => this.mapArtifact(row));
  }

  async listReviews(artifactIds: readonly string[]): Promise<DocumentaryReviewRow[]> {
    if (artifactIds.length === 0) return [];
    const rows = await this.prisma.documentaryEvidenceReviewRecord.findMany({
      where: { artifactId: { in: [...artifactIds] } },
      orderBy: [{ reviewedAt: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((row) => this.mapReview(row));
  }

  async appendReview(input: AppendDocumentaryReviewInput): Promise<DocumentaryReviewRow> {
    const created = await this.prisma.documentaryEvidenceReviewRecord.create({
      data: {
        eventId: input.eventId,
        artifactId: input.artifactId,
        portfolioId: input.portfolioId,
        reviewerPrincipalId: input.reviewerPrincipalId,
        previousStatus: input.previousStatus,
        newStatus: input.newStatus,
        reason: input.reason,
        fieldCoverage: input.fieldCoverage
          ? (input.fieldCoverage as Prisma.InputJsonValue)
          : Prisma.DbNull,
        conflictDetected: input.conflictDetected,
        conflictSummary: input.conflictSummary,
        policyVersion: input.policyVersion,
        notes: input.notes,
        reviewedAt: input.reviewedAt,
      },
    });
    return this.mapReview(created);
  }
}
