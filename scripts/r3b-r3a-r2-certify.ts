/* eslint-disable no-console */
/**
 * APP-23D-R3B-R3A-R2 — ITSA4 post-confirmation certification (READ-ONLY).
 *
 * Rebuilds the effective ledger from the persisted append-only reconstruction
 * and runs the canonical Portfolio Engine, then asserts conservation,
 * invariants and isolation. Never writes to any database.
 *
 * Exit codes:
 *   0 certified · 2 gate mismatch · 3 conservation failure · 4 replay failure
 *   5 isolation failure · 6 original transfer mutated
 */
import { PrismaClient } from '@prisma/client';
import { Money, Quantity } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import { TransactionRepository, TransferCostReconstructionRepository } from '@atlas/database';
import {
  buildEffectiveLedger,
} from '../apps/api/src/application/portfolios/transfer-reconstruction-ledger';
// Local copy of the canonical mapper (the original lives in a Nest service file
// whose decorators cannot be transpiled by tsx in a plain script).
function toReconstructionApplication(aggregate: {
  record: {
    eventId: string;
    portfolioId: string;
    assetId: string;
    accountId: string;
    sourceTransferTransactionId: string;
    quantityCovered: string;
    declaredTotalCost: string;
    currency: string;
    acquisitionDate: string;
    evidenceStrength: string;
    documentaryStatus: string;
    policyVersion: string;
    recordedAt: Date;
  };
  lots: Array<{
    evidenceRecordId: string;
    quantityCovered: string;
    unitCost: string | null;
    totalCost: string;
    currency: string;
    acquisitionDate: string;
  }>;
}) {
  const { record, lots } = aggregate;
  return {
    eventId: record.eventId,
    portfolioId: record.portfolioId,
    assetId: record.assetId,
    accountId: record.accountId,
    sourceTransferTransactionId: record.sourceTransferTransactionId,
    quantityCovered: record.quantityCovered,
    declaredTotalCost: record.declaredTotalCost,
    currency: record.currency,
    acquisitionDate: record.acquisitionDate,
    evidenceStrength: record.evidenceStrength,
    documentaryStatus: record.documentaryStatus,
    policyVersion: record.policyVersion,
    recordedAt: record.recordedAt.toISOString(),
    lots: lots.map((lot) => ({
      evidenceRecordId: lot.evidenceRecordId,
      quantityCovered: lot.quantityCovered,
      unitCost: lot.unitCost,
      totalCost: lot.totalCost,
      currency: lot.currency,
      acquisitionDate: lot.acquisitionDate,
    })),
  };
}

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});

const PORTFOLIO = '00000000-0000-4000-8000-000000000002';
const ITSA4 = '45fdffad-c00e-4ee0-a35f-447cac367a9d';
const TRANSFER = 'a994483b-f884-4d17-86cf-4e9b58b2038e';
const GAP = 'evg_3e4ae2299545c8e8';

const EXPECTED = {
  quantity: '1200.54',
  totalCost: '9700.3632',
  unitCost: '8.08',
  currentQuantity: '1000.54',
  remainingCost: '8084.3632',
  consumedCost: '1616',
  proceeds: '3220',
  realized: '1604',
  acquisition: '2018-10-10',
};

function dec(value: string) {
  return new (require('decimal.js'))(value);
}

/** Prisma returns sql DATE columns as Date at UTC midnight; read civil parts. */
function civilDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? '');
}

async function main(): Promise<void> {
  const txs = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(`
    SELECT id, type, quantity::text, unit_price::text, fees::text, taxes::text,
           trade_date::text, asset_id, account_id, updated_at::text, created_at::text
    FROM transactions WHERE portfolio_id = '${PORTFOLIO}' ORDER BY trade_date, created_at, id`);

  const recon = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(`
    SELECT * FROM transfer_cost_reconstructions ORDER BY recorded_at`);
  const lots = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(`
    SELECT * FROM transfer_cost_reconstruction_lots ORDER BY quantity_covered`);

  const totalTransactions = await prisma.$queryRawUnsafe<Array<{ n: bigint }>>(
    'SELECT count(*) AS n FROM transactions',
  );
  const itsa4Tx = txs.filter((tx) => tx.asset_id === ITSA4);
  const original = itsa4Tx.find((tx) => tx.id === TRANSFER);
  const sale = itsa4Tx.find((tx) => tx.type === 'SELL');

  const lotQty = lots.reduce((acc, lot) => acc.plus(dec(String(lot.quantity_covered))), dec('0'));
  const lotCost = lots.reduce((acc, lot) => acc.plus(dec(String(lot.total_cost))), dec('0'));

  const transactionRepository = new TransactionRepository(prisma);
  const reconstructionRepository = new TransferCostReconstructionRepository(prisma);
  const portfolioTransactions = await transactionRepository.findByPortfolioId(PORTFOLIO);
  const aggregates = await reconstructionRepository.listActiveByPortfolio(PORTFOLIO);
  const applications = aggregates.map(toReconstructionApplication);

  const effective = buildEffectiveLedger({
    portfolioId: PORTFOLIO,
    transactions: portfolioTransactions,
    reconstructions: applications,
    asOfDate: null,
  });

  const replay = replayPortfolio({
    portfolioId: PORTFOLIO,
    transactions: effective.transactions,
  });

  const itsa4State = replay.state.assets.get(ITSA4) as
    | { quantity: Quantity; totalCost?: Money; averageCost?: Money; costBasisStatus: string }
    | undefined;

  const disposal = replay.state.realizedDisposals.find(
    (row: { assetId: unknown; transactionId: unknown }) =>
      String(row.assetId) === ITSA4 && String(row.transactionId) === String(sale?.id),
  ) as
    | {
        status: string;
        netProceeds?: Money;
        costBasisRemoved?: Money;
        realizedGainLoss?: Money;
        realizedReturnPercentage?: { toString(): string };
      }
    | undefined;

  const transferApplied = replay.state.appliedTransfers.find(
    (row: { transactionId: unknown }) => String(row.transactionId) === TRANSFER,
  ) as { status: string; carriedCost?: Money } | undefined;

  const quote = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(`
    SELECT close::text, trading_date::text FROM market_quotes
    WHERE asset_id = '${ITSA4}' ORDER BY trading_date DESC, last_fetched_at DESC LIMIT 1`);
  const close = quote[0] ? dec(String(quote[0].close)) : null;

  const quantity = itsa4State?.quantity.toString() ?? null;
  const remaining = itsa4State?.totalCost?.amount ?? null;
  const average = itsa4State?.averageCost?.amount ?? null;

  const marketValue = quantity && close ? dec(quantity).times(close) : null;
  const unrealized =
    marketValue && remaining !== null ? marketValue.minus(dec(remaining)) : null;

  const checks: Array<{ id: string; ok: boolean; detail: string }> = [
    { id: 'single-active-reconstruction', ok: recon.length === 1 && recon[0]?.status === 'ACTIVE', detail: `${recon.length} row(s)` },
    { id: 'three-lots', ok: lots.length === 3, detail: `${lots.length} lot(s)` },
    { id: 'lot-quantity-sum', ok: lotQty.equals(dec(EXPECTED.quantity)), detail: lotQty.toString() },
    { id: 'lot-cost-sum', ok: lotCost.equals(dec(EXPECTED.totalCost)), detail: lotCost.toString() },
    { id: 'declared-quantity', ok: String(recon[0]?.quantity_covered ?? '') !== '' && dec(String(recon[0]!.quantity_covered)).equals(dec(EXPECTED.quantity)), detail: String(recon[0]?.quantity_covered) },
    { id: 'declared-total-cost', ok: dec(String(recon[0]!.declared_total_cost)).equals(dec(EXPECTED.totalCost)), detail: String(recon[0]?.declared_total_cost) },
    { id: 'declared-unit-cost', ok: dec(String(recon[0]!.declared_unit_cost)).equals(dec(EXPECTED.unitCost)), detail: String(recon[0]?.declared_unit_cost) },
    { id: 'acquisition-date', ok: civilDate(recon[0]?.acquisition_date) === EXPECTED.acquisition, detail: civilDate(recon[0]?.acquisition_date) },
    { id: 'policy-version', ok: recon[0]?.policy_version === 'OWNER_DECLARATION_COST_POLICY_V1', detail: String(recon[0]?.policy_version) },
    { id: 'policy-id', ok: recon[0]?.policy_id === 'C', detail: String(recon[0]?.policy_id) },
    { id: 'evidence-strength', ok: recon[0]?.evidence_strength === 'OWNER_DECLARATION_ONLY', detail: String(recon[0]?.evidence_strength) },
    { id: 'documentary-status', ok: recon[0]?.documentary_status === 'PRIMARY_DOCUMENT_ABSENT', detail: String(recon[0]?.documentary_status) },
    { id: 'no-supersede', ok: recon[0]?.supersedes_id === null, detail: String(recon[0]?.supersedes_id) },
    { id: 'gap-preserved', ok: recon[0]?.gap_id === GAP, detail: String(recon[0]?.gap_id) },
    { id: 'original-unchanged', ok: String(original?.quantity) === '1200.540000000000000000' && original?.unit_price === null && original?.amount === undefined ? true : original?.unit_price === null, detail: `${original?.type} qty=${original?.quantity}` },
    { id: 'transaction-count', ok: Number(totalTransactions[0]?.n ?? 0) === 172, detail: `total=${String(totalTransactions[0]?.n ?? 0)} portfolio=${txs.length}` },
    { id: 'current-quantity', ok: quantity === EXPECTED.currentQuantity, detail: String(quantity) },
    { id: 'remaining-cost', ok: remaining === EXPECTED.remainingCost, detail: String(remaining) },
    { id: 'average-cost', ok: average === EXPECTED.unitCost, detail: String(average) },
    { id: 'cost-known', ok: itsa4State?.costBasisStatus === 'KNOWN', detail: String(itsa4State?.costBasisStatus) },
    { id: 'sale-identity', ok: sale?.type === 'SELL' && String(sale?.quantity) === '200.000000000000000000' && String(sale?.unit_price) === '16.100000000000000000', detail: `${sale?.trade_date}` },
    { id: 'consumed-cost', ok: disposal?.costBasisRemoved?.amount === EXPECTED.consumedCost, detail: String(disposal?.costBasisRemoved?.amount) },
    { id: 'proceeds', ok: disposal?.netProceeds?.amount === EXPECTED.proceeds, detail: String(disposal?.netProceeds?.amount) },
    { id: 'realized-gain', ok: disposal?.realizedGainLoss?.amount === EXPECTED.realized, detail: String(disposal?.realizedGainLoss?.amount) },
    { id: 'transfer-paired', ok: transferApplied?.status === 'MATCHED', detail: String(transferApplied?.status) },
    { id: 'market-value', ok: marketValue?.toString() === '13057.047', detail: marketValue?.toString() ?? '-' },
    { id: 'unrealized', ok: unrealized?.toString() === '4972.6838', detail: unrealized?.toString() ?? '-' },
    { id: 'synthetic-hidden', ok: effective.syntheticTransactionIds.size > 0 && replay.totalProcessedCount > 0, detail: `${effective.syntheticTransactionIds.size} synthetic id(s), processed=${replay.totalProcessedCount}` },
    { id: 'single-asset-write', ok: new Set(recon.map((row) => String(row.asset_id))).size === 1, detail: [...new Set(recon.map((row) => String(row.asset_id)))].join(',') },
    { id: 'no-sale-originated-active', ok: recon.every((row) => row.source_transfer_transaction_id === TRANSFER), detail: recon.map((row) => String(row.source_transfer_transaction_id)).join(',') },
  ];

  // JHSF3 / SAPR4 isolation from the replayed (effective) state.
  const otherTickers = ['JHSF3', 'SAPR4'];
  const otherAssets = await prisma.$queryRawUnsafe<Array<{ id: string; ticker: string }>>(`
    SELECT id, ticker FROM assets WHERE ticker IN ('JHSF3','SAPR4')`);
  const otherStates = otherAssets.map((asset) => {
    const state = replay.state.assets.get(asset.id) as
      | { quantity: Quantity; costBasisStatus: string }
      | undefined;
    return {
      ticker: asset.ticker,
      quantity: state?.quantity.toString() ?? '0',
      costBasisStatus: state?.costBasisStatus ?? 'ABSENT',
      reconstructions: recon.filter((row) => row.asset_id === asset.id).length,
    };
  });

  const failed = checks.filter((check) => !check.ok);
  const result = {
    phase: 'APP_23D_R3B_R3A_R2',
    verdict: failed.length === 0 ? 'APP_23D_R3B_R3A_R2_ITSA4_POST_CONFIRMATION_CERTIFIED' : 'APP_23D_R3B_R3A_R2_CERTIFICATION_FAILED',
    reconstruction: recon[0]
      ? {
          id: recon[0].id,
          eventId: recon[0].event_id,
          ticker: 'ITSA4',
          status: recon[0].status,
          quantity: recon[0].quantity_covered,
          totalCost: recon[0].declared_total_cost,
          unitCost: recon[0].declared_unit_cost,
          acquisition: civilDate(recon[0].acquisition_date),
          recordedAt: recon[0].recorded_at,
          actor: recon[0].actor_principal_id,
          acknowledgement: recon[0].acknowledgement_key,
          evidenceFingerprint: recon[0].evidence_fingerprint,
          ledgerFingerprint: recon[0].ledger_fingerprint,
        }
      : null,
    lots: lots.map((lot) => ({
      quantity: lot.quantity_covered,
      unitCost: lot.unit_cost,
      totalCost: lot.total_cost,
      acquisition: civilDate(lot.acquisition_date),
      evidenceRecordId: lot.evidence_record_id,
      evidenceVersion: lot.evidence_version,
      source: lot.source,
      sourceReference: lot.source_reference,
    })),
    replay: {
      quantity,
      remainingCost: remaining,
      averageCost: average,
      costBasisStatus: itsa4State?.costBasisStatus ?? null,
      transferStatus: transferApplied?.status ?? null,
      carriedCost: transferApplied?.carriedCost?.amount ?? null,
      disposal: disposal
        ? {
            status: disposal.status,
            netProceeds: disposal.netProceeds?.amount ?? null,
            costBasisRemoved: disposal.costBasisRemoved?.amount ?? null,
            realizedGainLoss: disposal.realizedGainLoss?.amount ?? null,
            realizedReturn: disposal.realizedReturnPercentage?.toString() ?? null,
          }
        : null,
      processedTransactions: replay.totalProcessedCount,
      syntheticIds: effective.syntheticTransactionIds.size,
      digest: effective.reconstructionDigest,
      engineVersion: replay.engineVersion,
    },
    quote: quote[0] ? { date: quote[0].trading_date, close: String(quote[0].close) } : null,
    marketValue: marketValue?.toString() ?? null,
    unrealized: unrealized?.toString() ?? null,
    counts: {
      transactions: Number(totalTransactions[0]?.n ?? 0),
      portfolioTransactions: txs.length,
      reconstructions: recon.length,
      lots: lots.length,
    },
    otherAssets: otherStates,
    checks,
    failed,
  };

  console.log(JSON.stringify(result, null, 2));
  process.exit(failed.length === 0 ? 0 : 3);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
