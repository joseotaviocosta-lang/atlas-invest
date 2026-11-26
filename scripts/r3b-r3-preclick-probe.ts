/* eslint-disable no-console */
/**
 * APP-23D-R3B-R3 — pre-click audit for the ITSA4 owner-declared cost pilot.
 *
 * Verifies the owner database state, the migration, the target transfer
 * immutability snapshot and the API contract WITHOUT executing a valid
 * confirmation (the human click is the only allowed write path).
 */
import { PrismaClient } from '@prisma/client';

const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ITSA4_TRANSFER_ID = 'a994483b-f884-4d17-86cf-4e9b58b2038e';
const ITSA4_GAP_ID = 'evg_3e4ae2299545c8e8';
const HEADERS = {
  'Content-Type': 'application/json',
  'x-atlas-client': 'desktop-local',
};

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});

async function ownerState(): Promise<Record<string, unknown>> {
  const totalTxs = await prisma.transaction.count();
  const portTxs = await prisma.transaction.count({ where: { portfolioId: PORTFOLIO_ID } });
  const brlTxs = await prisma.transaction.count({
    where: { portfolioId: PORTFOLIO_ID, currency: 'BRL' },
  });
  const usdTxs = await prisma.transaction.count({
    where: { portfolioId: PORTFOLIO_ID, currency: 'USD' },
  });
  const fxCount = await prisma.fxEvent.count();
  const assetsCount = await prisma.asset.count();
  const mig = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*) FROM _prisma_migrations WHERE rolled_back_at IS NULL`;
  const costEvidence = await prisma.costBasisEvidenceRecord.count();
  const marketQuotes = await prisma.marketQuoteRecord.count();
  const benchmarkObservations = await prisma.benchmarkObservationRecord.count();
  const reconstructions = await prisma.transferCostReconstructionRecord.count();
  const transfer = await prisma.transaction.findUniqueOrThrow({
    where: { id: ITSA4_TRANSFER_ID },
  });
  return {
    transactions: totalTxs,
    portfolioTransactions: portTxs,
    brlTransactions: brlTxs,
    usdTransactions: usdTxs,
    fxEvents: fxCount,
    assets: assetsCount,
    migrations: Number(mig[0]?.count ?? 0),
    costBasisEvidence: costEvidence,
    marketQuotes,
    benchmarkObservations,
    transferCostReconstructions: reconstructions,
    targetTransfer: {
      id: transfer.id,
      type: transfer.type,
      quantity: transfer.quantity?.toString(),
      tradeDate: transfer.tradeDate.toISOString().slice(0, 10),
      transferGroupId: transfer.transferGroupId,
      unitPrice: transfer.unitPrice?.toString() ?? null,
      amount: transfer.amount?.toString() ?? null,
      notes: transfer.notes,
    },
  };
}

async function main(): Promise<void> {
  const before = await ownerState();

  const previewResponse = await fetch(
    `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/transfer-evidence/${ITSA4_GAP_ID}/preview`,
    { method: 'POST', headers: HEADERS, body: '{}' },
  );
  const previewBody = (await previewResponse.json()) as {
    data?: {
      expectedLedgerFingerprint: string;
      expectedEvidenceFingerprint: string;
      persistenceAllowed: boolean;
      reconstruction: unknown;
      policy: {
        persistenceEligibility: string;
        persistenceEnabled: boolean;
        documentaryStatus: string;
        evidenceStrength: string;
        requiredAcknowledgements: Array<{ key: string }>;
        policyVersion: string;
      };
      costProjection: { declaredHistoricalCost: string; projectedRemainingCost: string };
    };
    code?: string;
  };
  if (previewResponse.status !== 200 || !previewBody.data) {
    throw new Error(`preview failed: ${previewResponse.status} ${previewBody.code}`);
  }
  const preview = previewBody.data;

  // The confirmation route must exist but reject an unchecked acknowledgement
  // and must not persist anything.
  const rejected = await fetch(
    `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/transfer-evidence/${ITSA4_GAP_ID}/confirm`,
    {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({
        expectedLedgerFingerprint: preview.expectedLedgerFingerprint,
        expectedEvidenceFingerprint: preview.expectedEvidenceFingerprint,
        acknowledgement: false,
        acknowledgementKey: preview.policy.requiredAcknowledgements[0]?.key,
        policyVersion: preview.policy.policyVersion,
      }),
    },
  );

  const unauthenticated = await fetch(
    `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/transfer-evidence/${ITSA4_GAP_ID}/confirm`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
  );

  const after = await ownerState();

  const result = {
    preview: {
      status: previewResponse.status,
      persistenceAllowed: preview.persistenceAllowed,
      reconstruction: preview.reconstruction,
      policyVersion: preview.policy.policyVersion,
      eligibility: preview.policy.persistenceEligibility,
      persistenceEnabled: preview.policy.persistenceEnabled,
      evidenceStrength: preview.policy.evidenceStrength,
      documentaryStatus: preview.policy.documentaryStatus,
      declaredHistoricalCost: preview.costProjection.declaredHistoricalCost,
      projectedRemainingCost: preview.costProjection.projectedRemainingCost,
      ledgerFingerprint: preview.expectedLedgerFingerprint,
      evidenceFingerprint: preview.expectedEvidenceFingerprint,
    },
    uncheckedConfirmationStatus: rejected.status,
    unauthenticatedStatus: unauthenticated.status,
    before,
    after,
  };
  console.log(JSON.stringify(result, null, 2));

  const ok =
    Number(before.transactions) === 172 &&
    Number(before.portfolioTransactions) === 157 &&
    Number(before.brlTransactions) === 145 &&
    Number(before.usdTransactions) === 12 &&
    Number(before.fxEvents) === 0 &&
    Number(before.assets) === 52 &&
    Number(before.migrations) === 53 &&
    Number(before.costBasisEvidence) === 14 &&
    Number(before.transferCostReconstructions) === 0 &&
    Number(after.transferCostReconstructions) === 0 &&
    JSON.stringify(before.targetTransfer) === JSON.stringify(after.targetTransfer) &&
    preview.persistenceAllowed === true &&
    preview.reconstruction === null &&
    preview.policy.persistenceEnabled === true &&
    preview.policy.evidenceStrength === 'OWNER_DECLARATION_ONLY' &&
    preview.policy.documentaryStatus === 'PRIMARY_DOCUMENT_ABSENT' &&
    preview.costProjection.declaredHistoricalCost === '9700.3632' &&
    preview.costProjection.projectedRemainingCost === '8084.3632' &&
    rejected.status === 400 &&
    unauthenticated.status === 401;

  if (!ok) throw new Error('Pre-click invariants failed');
  console.log('R3B_R3_PRECLICK_OK');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
