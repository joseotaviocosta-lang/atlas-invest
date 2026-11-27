import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'crypto';
import { DocumentaryEvidenceRepository, TransferCostReconstructionRepository } from '@atlas/database';
import { getTestPrismaClient, cleanDatabase, seedBaseFixtures } from './setup';

/**
 * APP-23D-R3B-R3A-R3 — documentary evidence persistence (migration 54).
 *
 * Proves the documentary dimension is append-only, deduplicated and entirely
 * separate from the financial ledger: no transaction, reconstruction or lot is
 * created or modified by upload or review.
 */
describe('R3: documentary evidence persistence', () => {
  const prisma = getTestPrismaClient();
  const repository = new DocumentaryEvidenceRepository(prisma);
  const reconstructionRepository = new TransferCostReconstructionRepository(prisma);

  let fixtures: {
    userId: string;
    portfolioId: string;
    accountId: string;
    assetId: string;
    transferId: string;
    reconstructionId: string;
    reconstructionEventId: string;
  };

  async function createReconstruction(): Promise<void> {
    const base = await seedBaseFixtures();
    const assetId = randomUUID();
    await prisma.asset.create({
      data: {
        id: assetId,
        ticker: `DOC${Math.floor(Math.random() * 9000 + 1000)}`,
        name: 'Documentary test asset',
        type: 'STOCK',
        currency: 'BRL',
        exchange: 'BVMF',
      },
    });
    const transferId = randomUUID();
    await prisma.transaction.create({
      data: {
        id: transferId,
        portfolioId: base.portfolioId,
        accountId: base.accountId,
        assetId,
        type: 'TRANSFER_IN',
        tradeDate: new Date('2025-12-31T00:00:00.000Z'),
        currency: 'BRL',
        quantity: '1200.54',
        source: 'B3',
        provider: 'B3',
      },
    });
    const eventId = `tcr_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
    const created = await reconstructionRepository.createWithLots({
      eventId,
      portfolioId: base.portfolioId,
      assetId,
      accountId: base.accountId,
      sourceTransferTransactionId: transferId,
      gapId: 'evg_doc_test_gap',
      quantityCovered: '1200.54',
      declaredTotalCost: '9700.3632',
      declaredUnitCost: '8.08',
      currency: 'BRL',
      acquisitionDate: '2018-10-10',
      evidenceStrength: 'OWNER_DECLARATION_ONLY',
      documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
      evidenceFingerprint: 'a'.repeat(64),
      ledgerFingerprint: 'b'.repeat(64),
      policyVersion: 'OWNER_DECLARATION_COST_POLICY_V1',
      policyId: 'C',
      sourceType: 'OWNER_DECLARATION_CONFIRMED',
      sourceReference: 'cost_basis_evidence',
      reason: 'OWNER_DECLARED_HISTORICAL_COST_WITHOUT_PRIMARY_DOCUMENT',
      priorInstitutionStatus: 'UNKNOWN',
      priorInstitutionName: null,
      actorPrincipalId: base.userId,
      acknowledgementKey: 'OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1',
      fingerprint: 'c'.repeat(64),
      recordedAt: new Date('2026-11-26T22:47:08.000Z'),
      lots: [
        {
          evidenceRecordId: randomUUID(),
          evidenceVersion: 2,
          quantityCovered: '1200.54',
          unitCost: '8.08',
          totalCost: '9700.3632',
          currency: 'BRL',
          acquisitionDate: '2018-10-10',
          source: 'MANUAL_CONFIRMED',
          sourceReference: 'app',
        },
      ],
    });
    fixtures = {
      ...base,
      assetId,
      transferId,
      reconstructionId: created.record.id,
      reconstructionEventId: created.record.eventId,
    };
  }

  function artifactInput(overrides: Record<string, unknown> = {}) {
    return {
      eventId: `dev_${randomUUID().replace(/-/g, '').slice(0, 24)}`,
      portfolioId: fixtures.portfolioId,
      assetId: fixtures.assetId,
      reconstructionId: fixtures.reconstructionId,
      sourceTransferTransactionId: fixtures.transferId,
      gapId: 'evg_doc_test_gap',
      documentType: 'BROKER_STATEMENT',
      originalFilename: 'nota.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      contentHash: 'd'.repeat(64),
      storageReference: `dd/${'d'.repeat(64)}.pdf`,
      status: 'UPLOADED',
      sourceDescription: 'synthetic fixture',
      documentDate: '2018-10-10',
      institution: 'B3',
      notes: null,
      uploadedBy: fixtures.userId,
      uploadedAt: new Date('2026-11-26T23:00:00.000Z'),
      ...overrides,
    };
  }

  function reviewInput(artifactId: string, overrides: Record<string, unknown> = {}) {
    return {
      eventId: `dvr_${randomUUID().replace(/-/g, '').slice(0, 24)}`,
      artifactId,
      portfolioId: fixtures.portfolioId,
      reviewerPrincipalId: fixtures.userId,
      previousStatus: 'PRIMARY_DOCUMENT_UPLOADED',
      newStatus: 'ACCEPTED_AS_PRIMARY',
      reason: 'Document reviewed and matches the declared reconstruction',
      fieldCoverage: {
        quantity: 'MATCH',
        acquisition_date: 'MATCH',
        total_cost: 'MATCH',
        unit_cost: 'MATCH',
        institution: 'MATCH',
        custody_transfer: 'NOT_REVIEWED',
      },
      conflictDetected: false,
      conflictSummary: null,
      policyVersion: 'DOCUMENTARY_EVIDENCE_POLICY_V1',
      notes: null,
      reviewedAt: new Date('2026-11-26T23:10:00.000Z'),
      ...overrides,
    };
  }

  beforeAll(async () => {
    await cleanDatabase();
    await createReconstruction();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('creates an artifact without touching the financial ledger', async () => {
    const before = {
      transactions: await prisma.transaction.count(),
      reconstructions: await prisma.transferCostReconstructionRecord.count(),
      lots: await prisma.transferCostReconstructionLotRecord.count(),
    };

    const { record, duplicate } = await repository.createArtifact(artifactInput());

    expect(duplicate).toBe(false);
    expect(record.gapId).toBe('evg_doc_test_gap');
    expect(record.fileSize).toBe('1024');
    expect(record.contentHash).toBe('d'.repeat(64));
    expect(record.documentDate).toBe('2018-10-10');

    expect(await prisma.transaction.count()).toBe(before.transactions);
    expect(await prisma.transferCostReconstructionRecord.count()).toBe(before.reconstructions);
    expect(await prisma.transferCostReconstructionLotRecord.count()).toBe(before.lots);
  });

  it('is idempotent for the exact same document in the same context', async () => {
    const first = await repository.createArtifact(artifactInput());
    const second = await repository.createArtifact(artifactInput());
    expect(second.duplicate).toBe(true);
    expect(second.record.id).toBe(first.record.id);
    const rows = await prisma.documentaryEvidenceArtifactRecord.count({
      where: { contentHash: 'd'.repeat(64) },
    });
    expect(rows).toBe(1);
  });

  it('allows the same content under a different document type', async () => {
    const other = await repository.createArtifact(
      artifactInput({ documentType: 'COST_BASIS_STATEMENT' }),
    );
    expect(other.duplicate).toBe(false);
    const rows = await prisma.documentaryEvidenceArtifactRecord.count({
      where: { contentHash: 'd'.repeat(64) },
    });
    expect(rows).toBe(2);
  });

  it('appends review events without mutating the artifact or the financial rows', async () => {
    const artifacts = await repository.listByGap(fixtures.portfolioId, 'evg_doc_test_gap');
    const artifact = artifacts[0]!;
    const snapshot = { ...artifact };

    const review = await repository.appendReview(reviewInput(artifact.id));
    expect(review.newStatus).toBe('ACCEPTED_AS_PRIMARY');
    expect(review.fieldCoverage?.quantity).toBe('MATCH');

    const after = await repository.findArtifactById(artifact.id);
    expect(after).toMatchObject(snapshot);

    expect(await prisma.transaction.count()).toBe(1);
    expect(await prisma.transferCostReconstructionRecord.count()).toBe(1);
    expect(await prisma.transferCostReconstructionLotRecord.count()).toBe(1);
  });

  it('keeps review history append-only and ordered', async () => {
    const artifacts = await repository.listByGap(fixtures.portfolioId, 'evg_doc_test_gap');
    const artifact = artifacts[0]!;
    await repository.appendReview(
      reviewInput(artifact.id, {
        newStatus: 'REJECTED',
        reason: 'Superseded by a clearer document',
        reviewedAt: new Date('2026-11-26T23:20:00.000Z'),
      }),
    );
    const reviews = await repository.listReviews([artifact.id]);
    expect(reviews.length).toBe(2);
    expect(reviews[0]!.newStatus).toBe('ACCEPTED_AS_PRIMARY');
    expect(reviews[1]!.newStatus).toBe('REJECTED');
  });

  it('rejects an unknown document type at the database level', async () => {
    await expect(
      repository.createArtifact(artifactInput({ documentType: 'FREE_TEXT', contentHash: 'e'.repeat(64) })),
    ).rejects.toThrow();
  });

  it('rejects a malformed content hash at the database level', async () => {
    await expect(
      repository.createArtifact(artifactInput({ contentHash: 'not-a-hash' })),
    ).rejects.toThrow();
  });

  it('rejects a review reason shorter than 10 characters', async () => {
    const artifacts = await repository.listByGap(fixtures.portfolioId, 'evg_doc_test_gap');
    await expect(
      repository.appendReview(reviewInput(artifacts[0]!.id, { reason: 'short' })),
    ).rejects.toThrow();
  });

  it('keeps exactly one ACTIVE reconstruction for the gap', async () => {
    const active = await reconstructionRepository.listActiveByPortfolio(fixtures.portfolioId);
    expect(active.filter((row) => row.record.gapId === 'evg_doc_test_gap')).toHaveLength(1);
  });
});
