import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  createTestApp,
  closeTestApp,
  cleanDatabase,
  seedBaseFixtures,
  getTestPrismaClient,
  createAuthenticatedUserSession,
} from './setup';

/**
 * APP-23D-R3B-R3 — single-asset (ITSA4) owner-declared cost confirmation.
 *
 * Runs against the canonical test database only; the owner database is never
 * touched by automated tests.
 */
describe('API: APP-23D-R3B-R3 transfer cost confirmation (test DB only)', () => {
  let app: INestApplication;
  let portfolioId: string;
  let accountId: string;
  let userId: string;
  let token: string;
  const prisma = getTestPrismaClient();

  const ITSA4 = {
    ticker: 'ITSA4',
    quantity: '1200.54',
    total: '9700.3632',
    unit: '8.08',
    lots: [
      { quantity: '1000', unit: '8.08', total: '8080' },
      { quantity: '0.54', unit: '8.08', total: '4.3632' },
      { quantity: '200', unit: '8.08', total: '1616' },
    ],
  };
  const JHSF3 = {
    ticker: 'JHSF3',
    quantity: '600',
    total: '4488',
    unit: '7.48',
    lots: [
      { quantity: '400', unit: '7.48', total: '2992' },
      { quantity: '200', unit: '7.48', total: '1496' },
    ],
  };
  const SAPR4 = {
    ticker: 'SAPR4',
    quantity: '3300',
    total: '11451',
    unit: '3.47',
    lots: [
      { quantity: '2500', unit: '3.47', total: '8675' },
      { quantity: '800', unit: '3.47', total: '2776' },
    ],
  };

  async function seedAssetWithTransfer(spec: typeof ITSA4) {
    const assetId = randomUUID();
    await prisma.asset.create({
      data: {
        id: assetId,
        ticker: spec.ticker,
        name: `${spec.ticker} test`,
        type: 'STOCK',
        currency: 'BRL',
        exchange: 'BVMF',
      },
    });
    const transferId = randomUUID();
    await prisma.transaction.create({
      data: {
        id: transferId,
        portfolioId,
        accountId,
        assetId,
        type: 'TRANSFER_IN',
        tradeDate: new Date('2025-12-31T00:00:00.000Z'),
        currency: 'BRL',
        quantity: spec.quantity,
        source: 'B3',
        provider: 'B3',
        notes: 'relatorio-consolidado-anual-2025.xlsx',
      },
    });
    const sold = spec.ticker === 'SAPR4' ? '800' : '200';
    const salePrice =
      spec.ticker === 'ITSA4' ? '16.10' : spec.ticker === 'SAPR4' ? '8.05' : '13.22';
    const saleAmount =
      spec.ticker === 'ITSA4' ? '3220.00' : spec.ticker === 'SAPR4' ? '6440.00' : '2644.00';
    await prisma.transaction.create({
      data: {
        id: randomUUID(),
        portfolioId,
        accountId,
        assetId,
        type: 'SELL',
        tradeDate: new Date('2026-10-08T00:00:00.000Z'),
        currency: 'BRL',
        quantity: sold,
        unitPrice: salePrice,
        amount: saleAmount,
        source: 'B3',
        provider: 'B3',
      },
    });
    for (const [index, lot] of spec.lots.entries()) {
      await prisma.costBasisEvidenceRecord.create({
        data: {
          id: randomUUID(),
          portfolioId,
          accountId,
          assetId,
          evidenceType: 'BROKERAGE_NOTE',
          source: 'MANUAL_CONFIRMED',
          quantityCovered: lot.quantity,
          unitCost: lot.unit,
          totalCost: lot.total,
          currency: 'BRL',
          acquisitionDate: new Date('2018-10-10T00:00:00.000Z'),
          status: 'VERIFIED',
          sourceReference: 'app',
          version: 2,
          fingerprint: `${spec.ticker}-${index}-${randomUUID()}`.slice(0, 64),
          confirmedBy: userId,
          confirmedAt: new Date('2026-11-18T13:40:31.972Z'),
        },
      });
    }
    return { assetId, transferId };
  }

  async function gapIdFor(): Promise<string> {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const records = response.body.data.records as Array<{
      asset: { ticker: string };
      gapId: string;
    }>;
    return records.find((record) => record.asset.ticker === 'ITSA4')!.gapId;
  }

  async function generatePreview(gapId: string) {
    const response = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${gapId}/preview`)
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(200);
    return response.body.data as {
      expectedLedgerFingerprint: string;
      expectedEvidenceFingerprint: string;
      persistenceAllowed: boolean;
      reconstruction: unknown;
      policy: { policyVersion: string; requiredAcknowledgements: Array<{ key: string }> };
      costProjection: {
        declaredHistoricalCost: string;
        projectedRemainingCost: string;
        projectedCostConsumedBySales: string;
      };
    };
  }

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp();
  });

  beforeEach(async () => {
    await cleanDatabase();
    const fixtures = await seedBaseFixtures();
    portfolioId = fixtures.portfolioId;
    accountId = fixtures.accountId;
    userId = fixtures.userId;
    const session = await createAuthenticatedUserSession(userId);
    token = session.token;
  });

  it('confirms ITSA4 once, append-only, and updates cost/realized without changing quantity', async () => {
    const itsa = await seedAssetWithTransfer(ITSA4);
    const jhsf = await seedAssetWithTransfer(JHSF3);
    const sapr = await seedAssetWithTransfer(SAPR4);
    const gapId = await gapIdFor();
    const preview = await generatePreview(gapId);

    expect(preview.persistenceAllowed).toBe(true);
    expect(preview.reconstruction).toBeNull();
    expect(preview.costProjection.declaredHistoricalCost).toBe('9700.3632');
    expect(preview.costProjection.projectedRemainingCost).toBe('8084.3632');
    expect(preview.costProjection.projectedCostConsumedBySales).toBe('1616');

    // Unchecked acknowledgement is impossible at the contract level.
    await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${gapId}/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${gapId}/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        expectedLedgerFingerprint: preview.expectedLedgerFingerprint,
        expectedEvidenceFingerprint: preview.expectedEvidenceFingerprint,
        acknowledgement: false,
        acknowledgementKey: preview.policy.requiredAcknowledgements[0]!.key,
        policyVersion: preview.policy.policyVersion,
      })
      .expect(400);

    // Stale ledger fingerprint.
    await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${gapId}/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        expectedLedgerFingerprint: 'f'.repeat(64),
        expectedEvidenceFingerprint: preview.expectedEvidenceFingerprint,
        acknowledgement: true,
        acknowledgementKey: preview.policy.requiredAcknowledgements[0]!.key,
        policyVersion: preview.policy.policyVersion,
      })
      .expect(409);

    const originalTransfer = await prisma.transaction.findUniqueOrThrow({
      where: { id: itsa.transferId },
    });

    const confirmPreview = await generatePreview(gapId);

    const confirmed = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${gapId}/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        expectedLedgerFingerprint: confirmPreview.expectedLedgerFingerprint,
        expectedEvidenceFingerprint: confirmPreview.expectedEvidenceFingerprint,
        acknowledgement: true,
        acknowledgementKey: confirmPreview.policy.requiredAcknowledgements[0]!.key,
        policyVersion: confirmPreview.policy.policyVersion,
      })
      .expect(200);

    expect(confirmed.body.data.reconstructionEventId).toMatch(/^tcr_/);
    expect(confirmed.body.data.appliedCost).toBe('9700.3632');
    expect(confirmed.body.data.appliedAcquisitionDate).toBe('2018-10-10');
    expect(confirmed.body.data.evidenceStrength).toBe('OWNER_DECLARATION_ONLY');
    expect(confirmed.body.data.documentaryStatus).toBe('PRIMARY_DOCUMENT_ABSENT');
    expect(confirmed.body.data.policyVersion).toBe('OWNER_DECLARATION_COST_POLICY_V1');
    expect(confirmed.body.data.fiscalReviewRequired).toBe(true);
    expect(confirmed.body.data.automaticTaxRewrite).toBe(false);
    expect(confirmed.body.data.duplicate).toBe(false);

    const reconstruct = await prisma.transferCostReconstructionRecord.findMany({
      include: { lots: true },
    });
    expect(reconstruct).toHaveLength(1);
    expect(reconstruct[0]!.status).toBe('ACTIVE');
    expect(reconstruct[0]!.lots).toHaveLength(3);
    expect(reconstruct[0]!.lots.map((lot) => lot.quantityCovered.toString()).sort()).toEqual([
      '0.54',
      '1000',
      '200',
    ]);

    // Original transfer is byte-identical.
    const afterTransfer = await prisma.transaction.findUniqueOrThrow({
      where: { id: itsa.transferId },
    });
    expect(afterTransfer).toEqual(originalTransfer);
    // No synthetic ledger rows were persisted.
    expect(await prisma.transaction.count()).toBe(6);

    // Positions: quantity invariant, cost now operationally known.
    const positions = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/positions`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const itsaPosition = positions.body.data.positions.find(
      (position: { assetId: string }) => position.assetId === itsa.assetId,
    );
    const jhsfPosition = positions.body.data.positions.find(
      (position: { assetId: string }) => position.assetId === jhsf.assetId,
    );
    const saprPosition = positions.body.data.positions.find(
      (position: { assetId: string }) => position.assetId === sapr.assetId,
    );
    expect(itsaPosition.quantity).toBe('1000.54');
    expect(itsaPosition.costBasisStatus).toBe('KNOWN');
    expect(itsaPosition.totalCost.amount).toBe('8084.3632');
    expect(itsaPosition.averageCost.amount).toBe('8.08');
    // APP-25A-A: JHSF3/SAPR4 still have no persisted reconstruction (asserted
    // above: exactly one reconstruction record exists). Their portfolio cost
    // is now derived read-only from their already-VERIFIED evidence, so the
    // read model is KNOWN without any new row.
    expect(jhsfPosition.quantity).toBe('400');
    expect(jhsfPosition.costBasisStatus).toBe('KNOWN');
    expect(jhsfPosition.totalCost.amount).toBe('2992');
    expect(jhsfPosition.averageCost.amount).toBe('7.48');
    expect(saprPosition.quantity).toBe('2500');
    expect(saprPosition.costBasisStatus).toBe('KNOWN');
    expect(saprPosition.totalCost.amount).toBe('8675');
    expect(saprPosition.averageCost.amount).toBe('3.47');

    // State: synthetic account hidden; realized result is audited per disposal.
    const state = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/state`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(state.body.data.accounts).toHaveLength(1);
    expect(
      state.body.data.accounts.some((account: { accountId: string }) =>
        account.accountId.startsWith('reconstruction'),
      ),
    ).toBe(false);
    expect(state.body.data.replayMetadata.processedTransactionCount).toBe(6);

    const realizedHistory = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/history?type=realized`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const realizedItems = realizedHistory.body.data as Array<{
      assetId: string;
      details: {
        costBasisRemoved: { amount: string } | null;
        realizedGainLoss: { amount: string } | null;
        status: string;
      };
    }>;
    const itsaDisposal = realizedItems.find((item) => item.assetId === itsa.assetId)!;
    expect(itsaDisposal.details.costBasisRemoved.amount).toBe('1616');
    expect(itsaDisposal.details.realizedGainLoss.amount).toBe('1604');
    expect(itsaDisposal.details.status).toBe('KNOWN');
    // APP-25A-A: the historical disposals of JHSF3/SAPR4 are now priceable from
    // their VERIFIED evidence via the read-only overlay (no persisted row).
    const jhsfDisposal = realizedItems.find((item) => item.assetId === jhsf.assetId)!;
    expect(jhsfDisposal.details.status).toBe('KNOWN');
    expect(jhsfDisposal.details.costBasisRemoved.amount).toBe('1496');
    expect(jhsfDisposal.details.realizedGainLoss.amount).toBe('1148');
    const saprDisposal = realizedItems.find((item) => item.assetId === sapr.assetId)!;
    expect(saprDisposal.details.status).toBe('KNOWN');
    expect(saprDisposal.details.costBasisRemoved.amount).toBe('2776');
    expect(saprDisposal.details.realizedGainLoss.amount).toBe('3664');

    // History: no synthetic transfer legs exposed.
    const transferHistory = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/history?type=transfer`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const transferItems = transferHistory.body.data as Array<{
      assetId: string;
      details: { status: string; carriedCost: { amount: string } | null };
    }>;
    expect(transferItems).toHaveLength(3);
    const itsaTransferItem = transferItems.find((item) => item.assetId === itsa.assetId)!;
    expect(itsaTransferItem.details.status).toBe('MATCHED');
    expect(itsaTransferItem.details.carriedCost.amount).toBe('9700.3632');

    // Preview after write reports the existing reconstruction.
    const afterPreview = await generatePreview(gapId);
    expect(afterPreview.persistenceAllowed).toBe(false);
    expect(afterPreview.reconstruction).toMatchObject({
      exists: true,
      appliedCost: '9700.3632',
      documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
    });

    // JHSF3 remains untouched.
    const jhsfPreview = await request(app.getHttpServer())
      .post(
        `/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${
          (
            await request(app.getHttpServer())
              .get(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence`)
              .set('Authorization', `Bearer ${token}`)
              .expect(200)
          ).body.data.records.find(
            (record: { asset: { ticker: string } }) => record.asset.ticker === 'JHSF3',
          ).gapId
        }/preview`,
      )
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(200);
    expect(jhsfPreview.body.data.reconstruction).toBeNull();

    const evidenceList = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const saprGapId = evidenceList.body.data.records.find(
      (record: { asset: { ticker: string } }) => record.asset.ticker === 'SAPR4',
    ).gapId;
    const saprPreview = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${saprGapId}/preview`)
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(200);
    expect(saprPreview.body.data.reconstruction).toBeNull();

    // TWR remains PARTIAL and XIRR remains unavailable after the write.
    const performance = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/performance?period=INCEPTION`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const brl = performance.body.data.currencies.BRL;
    expect(brl.twrConfidence.status).not.toBe('COMPLETE');
    expect(brl.xirr).toBeNull();
    expect(brl.xirrStatus).not.toBe('CONVERGED');

    // Workbench keeps the documentary gap visible for ITSA4.
    const gaps = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/performance/evidence-gaps`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const itsaGap = gaps.body.data.gaps.find(
      (gap: { affectedTickers: string[]; code: string }) =>
        gap.code === 'TRANSFER_IN_COST_INCOMPLETE' && gap.affectedTickers.includes('ITSA4'),
    );
    expect(itsaGap).toBeDefined();
    expect(itsaGap.status).toBe('EVIDENCE_PENDING');
    expect(itsaGap.reconstruction.eventId).toBe(confirmed.body.data.reconstructionEventId);
    expect(itsaGap.reconstruction.documentaryStatus).toBe('PRIMARY_DOCUMENT_ABSENT');

    // Idempotent duplicate.
    const duplicate = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${gapId}/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        expectedLedgerFingerprint: preview.expectedLedgerFingerprint,
        expectedEvidenceFingerprint: preview.expectedEvidenceFingerprint,
        acknowledgement: true,
        acknowledgementKey: preview.policy.requiredAcknowledgements[0]!.key,
        policyVersion: preview.policy.policyVersion,
      })
      .expect(200);
    expect(duplicate.body.data.duplicate).toBe(true);
    expect(duplicate.body.data.reconstructionEventId).toBe(
      confirmed.body.data.reconstructionEventId,
    );
    expect(await prisma.transferCostReconstructionRecord.count()).toBe(1);
  });

  it('requires authentication and hides foreign portfolios (401/404)', async () => {
    await seedAssetWithTransfer(ITSA4);
    const gapId = await gapIdFor();

    await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${gapId}/confirm`)
      .send({})
      .expect(401);

    const foreignUser = await prisma.user.create({
      data: {
        email: `foreign-${Date.now()}@atlas.dev`,
        name: 'Foreign User',
        passwordHash: 'x'.repeat(40),
      },
    });
    const foreign = await createAuthenticatedUserSession(foreignUser.id);
    await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${gapId}/confirm`)
      .set('Authorization', `Bearer ${foreign.token}`)
      .send({
        expectedLedgerFingerprint: 'a'.repeat(64),
        expectedEvidenceFingerprint: 'b'.repeat(64),
        acknowledgement: true,
        acknowledgementKey: 'OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1',
        policyVersion: 'OWNER_DECLARATION_COST_POLICY_V1',
      })
      .expect(404);
  });

  it('remains idempotent after a runtime restart', async () => {
    await seedAssetWithTransfer(ITSA4);
    const gapId = await gapIdFor();
    const preview = await generatePreview(gapId);
    const payload = {
      expectedLedgerFingerprint: preview.expectedLedgerFingerprint,
      expectedEvidenceFingerprint: preview.expectedEvidenceFingerprint,
      acknowledgement: true as const,
      acknowledgementKey: preview.policy.requiredAcknowledgements[0]!.key,
      policyVersion: preview.policy.policyVersion,
    };
    const first = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${gapId}/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send(payload)
      .expect(200);

    await closeTestApp();
    app = await createTestApp();
    const session = await createAuthenticatedUserSession(userId);
    token = session.token;

    const afterRestart = await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${gapId}/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send(payload);
    expect(afterRestart.status).toBe(200);
    expect(afterRestart.body.data.duplicate).toBe(true);
    expect(afterRestart.body.data.reconstructionEventId).toBe(
      first.body.data.reconstructionEventId,
    );
    expect(await prisma.transferCostReconstructionRecord.count()).toBe(1);
  });

  it('serves an empty documentary collection for a valid target (HOTFIX-01 regression)', async () => {
    await seedAssetWithTransfer(ITSA4);
    const gapId = await gapIdFor();

    // 1) Valid target, no document yet -> 200 + empty collection (never 404).
    const empty = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/documentary-evidence?gapId=${gapId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(empty.body.data.state).toBe('NO_PRIMARY_DOCUMENT');
    expect(empty.body.data.originEvidenceStrength).toBe('OWNER_DECLARATION_ONLY');
    expect(empty.body.data.artifacts).toEqual([]);

    // 2) After the owner-declared cost exists, the same list stays empty and links.
    const preview = await generatePreview(gapId);
    await request(app.getHttpServer())
      .post(`/api/v1/portfolios/${portfolioId}/performance/transfer-evidence/${gapId}/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        expectedLedgerFingerprint: preview.expectedLedgerFingerprint,
        expectedEvidenceFingerprint: preview.expectedEvidenceFingerprint,
        acknowledgement: true as const,
        acknowledgementKey: preview.policy.requiredAcknowledgements[0]!.key,
        policyVersion: preview.policy.policyVersion,
      })
      .expect(200);

    const withReconstruction = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/documentary-evidence?gapId=${gapId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(withReconstruction.body.data.reconstructionEventId).toMatch(/^tcr_/);
    expect(withReconstruction.body.data.state).toBe('NO_PRIMARY_DOCUMENT');
    expect(withReconstruction.body.data.artifacts).toEqual([]);

    // 3) Anti-enumeration: unknown/foreign portfolio is 404, never 403.
    await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${randomUUID()}/documentary-evidence?gapId=${gapId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);

    expect(await prisma.documentaryEvidenceArtifactRecord.count()).toBe(0);
    expect(await prisma.documentaryEvidenceReviewRecord.count()).toBe(0);
  });
});
