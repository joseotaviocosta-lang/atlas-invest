/* eslint-disable no-console */
/**
 * APP-23D-R3B — domestic TRANSFER_IN evidence discovery (READ-ONLY).
 * Locates every transfer, its provenance, current cost status and any existing
 * cost-basis evidence. Performs no writes.
 */
import { PrismaClient } from '@prisma/client';
import { Quantity } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import { AssetRepository, TransactionRepository } from '@atlas/database';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const txRepo = new TransactionRepository(prisma);
const assetRepo = new AssetRepository(prisma);

function isoDate(value: Date | null | undefined): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}
function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}
function dec(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

async function main(): Promise<void> {
  const baseline = {
    totalTxs: await prisma.transaction.count(),
    portTxs: await prisma.transaction.count({ where: { portfolioId: PORTFOLIO_ID } }),
    brlTxs: await prisma.transaction.count({
      where: { portfolioId: PORTFOLIO_ID, currency: 'BRL' },
    }),
    usdTxs: await prisma.transaction.count({
      where: { portfolioId: PORTFOLIO_ID, currency: 'USD' },
    }),
    fxEvents: await prisma.fxEvent.count(),
    assets: await prisma.asset.count(),
    migrations: Number(
      (
        await prisma.$queryRaw<Array<{ count: bigint }>>`
          SELECT count(*) FROM _prisma_migrations WHERE rolled_back_at IS NULL`
      )[0]?.count ?? 0,
    ),
    marketQuotes: await prisma.marketQuoteRecord.count(),
    benchmarkObservations: await prisma.benchmarkObservationRecord.count(),
  };
  console.log('BASELINE', JSON.stringify(baseline));

  const transactions = await txRepo.findByPortfolioId(PORTFOLIO_ID);
  const transfers = transactions.filter(
    (tx) => tx.type === 'TRANSFER_IN' || tx.type === 'TRANSFER_OUT',
  );

  const currentReplay = replayPortfolio({ portfolioId: PORTFOLIO_ID, transactions });

  const rows: Array<Record<string, unknown>> = [];
  for (const tx of transfers) {
    const account = await prisma.account.findUnique({
      where: { id: tx.accountId },
      include: { institution: true },
    });
    const asset = tx.assetId ? await assetRepo.findById(String(tx.assetId)) : null;

    const upTo = transactions.filter((t) => t.tradeDate.compare(tx.tradeDate) <= 0);
    const atTransfer = replayPortfolio({
      portfolioId: PORTFOLIO_ID,
      transactions: upTo,
      asOfDate: tx.tradeDate,
    });

    const applied =
      currentReplay.state.appliedTransfers.find(
        (t) => String(t.transactionId) === String(tx.id),
      ) ?? null;
    const appliedAtTransfer =
      atTransfer.state.appliedTransfers.find(
        (t) => String(t.transactionId) === String(tx.id),
      ) ?? null;

    const accountAssetAt = atTransfer.state.accounts
      .get(String(tx.accountId))
      ?.assets.get(String(tx.assetId));
    const accountAssetNow = currentReplay.state.accounts
      .get(String(tx.accountId))
      ?.assets.get(String(tx.assetId));
    const portfolioAssetNow = currentReplay.state.assets.get(String(tx.assetId));

    const acquisitions = transactions.filter(
      (t) =>
        String(t.assetId) === String(tx.assetId) &&
        (t.type === 'BUY' || t.type === 'SUBSCRIPTION' || t.type === 'TRANSFER_IN'),
    );
    const acquisitionQty = acquisitions.reduce(
      (acc, t) => acc.add((t as unknown as { quantity: Quantity }).quantity),
      Quantity.from('0'),
    );
    const transferQty = (tx as unknown as { quantity: Quantity }).quantity;
    const acquisitionShare =
      acquisitionQty.isZero()
        ? null
        : transferQty.divide(acquisitionQty).multiply(Quantity.from('100')).value;

    const evidence = tx.assetId
      ? await prisma.costBasisEvidenceRecord.findMany({
          where: { portfolioId: PORTFOLIO_ID, assetId: String(tx.assetId) },
          orderBy: [{ acquisitionDate: 'asc' }, { version: 'asc' }],
        })
      : [];
    const opening = tx.assetId
      ? await prisma.annualOpeningPositionInputRecord.findMany({
          where: { portfolioId: PORTFOLIO_ID, assetId: String(tx.assetId) },
          orderBy: [{ effectiveDate: 'asc' }, { revision: 'asc' }],
        })
      : [];
    const reconciliation = await prisma.reconciliationDecisionRecord.findMany({
      where: { localTransactionId: String(tx.id) },
    });
    const rectifications = await prisma.transactionRectificationRecord.findMany({
      where: {
        OR: [
          { originalTransactionId: String(tx.id) },
          { compensatingTransactionId: String(tx.id) },
          { replacementTransactionId: String(tx.id) },
        ],
      },
    });

    const raw = await prisma.transaction.findUnique({ where: { id: String(tx.id) } });
    const row = {
      transaction: {
        id: String(raw?.id),
        portfolioId: String(raw?.portfolioId),
        accountId: String(raw?.accountId),
        assetId: raw?.assetId ? String(raw.assetId) : null,
        type: raw?.type,
        tradeDate: isoDate(raw?.tradeDate),
        settlementDate: isoDate(raw?.settlementDate),
        source: raw?.source,
        provider: raw?.provider ?? null,
        externalId: raw?.externalId ?? null,
        notes: raw?.notes ?? null,
        currency: raw?.currency,
        quantity: dec(raw?.quantity),
        unitPrice: dec(raw?.unitPrice),
        amount: dec(raw?.amount),
        fees: dec(raw?.fees),
        taxes: dec(raw?.taxes),
        factor: dec(raw?.factor),
        transferGroupId: raw?.transferGroupId ?? null,
        createdAt: iso(raw?.createdAt),
        updatedAt: iso(raw?.updatedAt),
      },
      asset: asset
        ? {
            id: String(asset.id),
            ticker: asset.ticker,
            name: asset.name,
            type: asset.type,
            exchange: asset.exchange,
            currency: asset.currency,
          }
        : null,
      account: account
        ? {
            id: account.id,
            name: account.name,
            currency: account.currency,
            institution: {
              id: account.institution.id,
              name: account.institution.name,
              type: account.institution.type,
              country: account.institution.country,
            },
          }
        : null,
      replay: {
        appliedTransfer: applied
          ? {
              status: applied.status,
              carriedCost: applied.carriedCost?.amount ?? null,
              costBasisStatus: applied.costBasisStatus,
              counterpartyAccountId: applied.counterpartyAccountId
                ? String(applied.counterpartyAccountId)
                : null,
              tradeDate: applied.tradeDate.toString(),
              quantity: applied.quantity.value,
            }
          : null,
        appliedTransferAtDate: appliedAtTransfer
          ? {
              status: appliedAtTransfer.status,
              carriedCost: appliedAtTransfer.carriedCost?.amount ?? null,
              costBasisStatus: appliedAtTransfer.costBasisStatus,
            }
          : null,
        accountPositionAtTransfer: accountAssetAt
          ? {
              quantity: accountAssetAt.quantity.value,
              totalCost: accountAssetAt.totalCost?.amount ?? null,
              averageCost: accountAssetAt.averageCost?.amount ?? null,
              costBasisStatus: accountAssetAt.costBasisStatus,
            }
          : null,
        accountPositionNow: accountAssetNow
          ? {
              quantity: accountAssetNow.quantity.value,
              totalCost: accountAssetNow.totalCost?.amount ?? null,
              averageCost: accountAssetNow.averageCost?.amount ?? null,
              costBasisStatus: accountAssetNow.costBasisStatus,
            }
          : null,
        portfolioPositionNow: portfolioAssetNow
          ? {
              quantity: portfolioAssetNow.quantity.value,
              totalCost: portfolioAssetNow.totalCost?.amount ?? null,
              averageCost: portfolioAssetNow.averageCost?.amount ?? null,
              costBasisStatus: portfolioAssetNow.costBasisStatus,
            }
          : null,
      },
      quantityProvenance: {
        transferQuantity: transferQty.value,
        totalAcquisitionQuantity: acquisitionQty.value,
        transferAcquisitionSharePercent: acquisitionShare,
        acquisitionEvents: acquisitions.map((t) => ({
          id: String(t.id),
          type: t.type,
          tradeDate: t.tradeDate.toString(),
          quantity: (t as unknown as { quantity: Quantity }).quantity.value,
        })),
      },
      costBasisEvidence: evidence.map((e) => ({
        id: e.id,
        evidenceType: e.evidenceType,
        source: e.source,
        quantityCovered: e.quantityCovered.toString(),
        unitCost: dec(e.unitCost),
        totalCost: dec(e.totalCost),
        currency: e.currency,
        acquisitionDate: isoDate(e.acquisitionDate),
        evidenceDate: isoDate(e.evidenceDate),
        status: e.status,
        sourceReference: e.sourceReference,
        notes: e.notes ?? null,
        version: e.version,
        confirmedBy: e.confirmedBy ?? null,
        confirmedAt: iso(e.confirmedAt),
        rejectedReason: e.rejectedReason ?? null,
        createdAt: iso(e.createdAt),
      })),
      annualOpeningPositions: opening.map((o) => ({
        id: o.id,
        effectiveDate: isoDate(o.effectiveDate),
        quantity: o.quantity.toString(),
        totalHistoricalCost: o.totalHistoricalCost.toString(),
        currency: o.currency,
        source: o.source,
        status: o.status,
        revision: o.revision,
        confirmedAt: iso(o.confirmedAt),
        notes: o.notes ?? null,
      })),
      reconciliationDecisions: reconciliation.map((r) => ({
        id: r.id,
        source: r.source,
        sourceItemKey: r.sourceItemKey,
        decision: r.decision,
        decidedAt: iso(r.decidedAt),
      })),
      rectifications: rectifications.map((r) => ({
        id: r.id,
        mode: r.mode,
        reason: r.reason,
        decidedAt: iso(r.decidedAt),
      })),
    };
    rows.push(row);
    console.log(
      `\n=== ${row.asset?.ticker ?? '?'} ${row.transaction.type} ${row.transaction.tradeDate} ===`,
    );
    console.log('  transaction:', JSON.stringify(row.transaction));
    console.log('  account/institution:', JSON.stringify(row.account));
    console.log('  applied:', JSON.stringify(row.replay.appliedTransfer));
    console.log('  account@transfer:', JSON.stringify(row.replay.accountPositionAtTransfer));
    console.log('  account@now:', JSON.stringify(row.replay.accountPositionNow));
    console.log('  portfolio@now:', JSON.stringify(row.replay.portfolioPositionNow));
    console.log('  quantity provenance:', JSON.stringify(row.quantityProvenance));
    console.log('  cost evidence rows:', row.costBasisEvidence.length);
    for (const e of row.costBasisEvidence) console.log('    ', JSON.stringify(e));
    console.log('  opening rows:', row.annualOpeningPositions.length);
    for (const o of row.annualOpeningPositions) console.log('    ', JSON.stringify(o));
    console.log('  reconciliation decisions:', row.reconciliationDecisions.length);
    console.log('  rectifications:', row.rectifications.length);
  }

  const outPath = path.join(os.tmpdir(), 'r3b-transfer-discovery.json');
  fs.writeFileSync(outPath, JSON.stringify({ baseline, transfers: rows }, null, 2), 'utf8');
  console.log('\nJSON written to', outPath);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
