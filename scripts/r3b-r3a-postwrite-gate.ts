/* eslint-disable no-console */
/**
 * APP-23D-R3B-R3A — ITSA4 owner-declared cost post-write gate (READ-ONLY).
 *
 * First gate of the post-write audit. It NEVER writes:
 *  - no reconstruction insert, no confirm call, no acknowledgement, no migration.
 *
 * Exit codes:
 *   0 — exactly one ACTIVE ITSA4 reconstruction found (post-write audit may proceed)
 *   2 — zero reconstructions (human confirmation not found)  -> STOP
 *   3 — duplicate ACTIVE reconstructions                      -> STOP
 *   4 — unexpected ACTIVE reconstruction for another asset    -> STOP
 */
import { PrismaClient } from '@prisma/client';
import Decimal from 'decimal.js';

const DATABASE_URL = 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const ITSA4_TRANSFER_ID = 'a994483b-f884-4d17-86cf-4e9b58b2038e';
const ITSA4_GAP_ID = 'evg_3e4ae2299545c8e8';
const ITSA4_ASSET_ID = '45fdffad-c00e-4ee0-a35f-447cac367a9d';
const TARGETS = ['ITSA4', 'JHSF3', 'SAPR4'] as const;

const EXPECTED = {
  quantity: '1200.54',
  declaredTotalCost: '9700.3632',
  unitCost: '8.08',
  acquisitionDate: '2018-10-10',
  consumedCost: '1616',
  remainingCost: '8084.3632',
  currentQuantity: '1000.54',
};

const prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

type Rec = Record<string, unknown>;

async function raw<T = Rec>(sql: string): Promise<T[]> {
  return prisma.$queryRawUnsafe<T[]>(sql);
}

async function counts(): Promise<Rec> {
  const rows = await raw(`
    SELECT
      (SELECT count(*)::int FROM transactions) AS transactions,
      (SELECT count(*)::int FROM transactions WHERE portfolio_id='${PORTFOLIO_ID}') AS portfolio_transactions,
      (SELECT count(*)::int FROM transactions WHERE portfolio_id='${PORTFOLIO_ID}' AND currency='BRL') AS brl_transactions,
      (SELECT count(*)::int FROM transactions WHERE portfolio_id='${PORTFOLIO_ID}' AND currency='USD') AS usd_transactions,
      (SELECT count(*)::int FROM fx_events) AS fx_events,
      (SELECT count(*)::int FROM assets) AS assets,
      (SELECT count(*)::int FROM cost_basis_evidence) AS cost_basis_evidence,
      (SELECT count(*)::int FROM transfer_cost_reconstructions) AS reconstructions,
      (SELECT count(*)::int FROM transfer_cost_reconstruction_lots) AS reconstruction_lots,
      (SELECT count(*)::int FROM market_quotes) AS market_quotes,
      (SELECT count(*)::int FROM benchmark_observations) AS benchmark_observations,
      (SELECT count(*)::int FROM _prisma_migrations WHERE rolled_back_at IS NULL) AS migrations`);
  return rows[0] ?? {};
}

async function reconstructionInventory(): Promise<Rec[]> {
  return raw(`
    SELECT
      r.id, r.event_id, r.portfolio_id, r.asset_id, a.ticker,
      r.account_id, r.source_transfer_transaction_id, r.gap_id,
      r.quantity_covered::text, r.declared_total_cost::text, r.declared_unit_cost::text,
      r.currency, r.acquisition_date::text,
      r.evidence_strength, r.documentary_status,
      r.evidence_fingerprint, r.ledger_fingerprint,
      r.policy_version, r.policy_id, r.source_type, r.source_reference, r.reason,
      r.prior_institution_status, r.prior_institution_name,
      r.actor_principal_id, r.acknowledgement_key, r.fingerprint,
      r.status, r.supersedes_id,
      r.recorded_at::text, r.created_at::text
    FROM transfer_cost_reconstructions r
    JOIN assets a ON a.id = r.asset_id
    ORDER BY r.recorded_at ASC`);
}

async function lotInventory(reconstructionIds: string[]): Promise<Rec[]> {
  if (reconstructionIds.length === 0) return [];
  const ids = reconstructionIds.map((id) => `'${id}'::uuid`).join(',');
  return raw(`
    SELECT reconstruction_id, evidence_record_id, evidence_version,
           quantity_covered::text, unit_cost::text, total_cost::text, currency,
           acquisition_date::text, source, source_reference
    FROM transfer_cost_reconstruction_lots
    WHERE reconstruction_id IN (${ids})
    ORDER BY acquisition_date, quantity_covered`);
}

async function itsa4Ledger(): Promise<Rec[]> {
  return raw(`
    SELECT t.id, t.type, t.quantity::text, t.trade_date::text, t.unit_price::text,
           t.amount::text, t.fees::text, t.taxes::text, t.transfer_group_id,
           t.account_id, t.asset_id, t.created_at::text, t.updated_at::text
    FROM transactions t
    WHERE t.portfolio_id='${PORTFOLIO_ID}' AND t.asset_id='${ITSA4_ASSET_ID}'
    ORDER BY t.trade_date, t.created_at, t.id`);
}

async function latestQuote(): Promise<Rec | null> {
  const rows = await raw(`
    SELECT trading_date::text, currency, close::text, provider, last_fetched_at::text
    FROM market_quotes WHERE asset_id='${ITSA4_ASSET_ID}'
    ORDER BY trading_date DESC, last_fetched_at DESC LIMIT 1`);
  return rows[0] ?? null;
}

async function main(): Promise<void> {
  const before = await counts();
  const inventory = await reconstructionInventory();

  const result: Rec = {
    phase: 'APP_23D_R3B_R3A',
    database: 'atlas_local',
    portfolioId: PORTFOLIO_ID,
    targetTransferId: ITSA4_TRANSFER_ID,
    targetGapId: ITSA4_GAP_ID,
    ownerCounts: before,
    reconstructionCount: inventory.length,
    reconstructions: inventory,
  };

  if (inventory.length === 0) {
    result.verdict = 'APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND';
    result.lots = [];
    result.itsa4Ledger = await itsa4Ledger();
    const quote = await latestQuote();
    result.latestQuote = quote;
    let qty = new Decimal(0);
    for (const t of (result.itsa4Ledger as Rec[])) {
      const q = new Decimal(String(t.quantity ?? '0'));
      if (['BUY', 'TRANSFER_IN', 'BONUS', 'SUBSCRIPTION'].includes(String(t.type))) qty = qty.plus(q);
      if (['SELL', 'TRANSFER_OUT'].includes(String(t.type))) qty = qty.minus(q);
    }
    result.recomputedQuantity = qty.toString();
    result.marketValueAtLatestQuote = quote
      ? qty.times(new Decimal(String(quote.close))).toString()
      : null;
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = 2;
    return;
  }

  const active = inventory.filter((r) => r.status === 'ACTIVE');
  const itsa4Active = active.filter((r) => r.source_transfer_transaction_id === ITSA4_TRANSFER_ID);

  result.lots = await lotInventory(inventory.map((r) => String(r.id)));
  result.itsa4Ledger = await itsa4Ledger();
  result.latestQuote = await latestQuote();

  const foreignAssets = active
    .map((r) => String(r.ticker))
    .filter((ticker) => ticker !== 'ITSA4');

  const itsa4 = itsa4Active[0];
  if (itsa4) {
    const lots = (result.lots as Rec[]).filter(
      (l) => l.reconstruction_id === itsa4.id,
    );
    const lotQuantity = lots.reduce((acc, l) => acc.plus(new Decimal(String(l.quantity_covered))), new Decimal(0));
    const lotCost = lots.reduce((acc, l) => acc.plus(new Decimal(String(l.total_cost))), new Decimal(0));
    const sale = (result.itsa4Ledger as Rec[]).find((t) => t.type === 'SELL');
    const soldQuantity = sale ? new Decimal(String(sale.quantity)) : new Decimal(0);
    const unit = new Decimal(String(itsa4.declared_unit_cost));
    const consumed = soldQuantity.times(unit);
    const remainingQuantity = lotQuantity.minus(soldQuantity);
    const remaining = remainingQuantity.times(unit);

    result.conservation = {
      declaredQuantity: itsa4.quantity_covered,
      lotQuantitySum: lotQuantity.toString(),
      declaredTotalCost: itsa4.declared_total_cost,
      lotCostSum: lotCost.toString(),
      soldQuantity: soldQuantity.toString(),
      consumedCost: consumed.toString(),
      remainingQuantity: remainingQuantity.toString(),
      remainingCost: remaining.toString(),
      equation: `${consumed.toString()} + ${remaining.toString()} = ${consumed.plus(remaining).toString()}`,
    };
    result.expected = EXPECTED;
    result.gapIdPreserved = itsa4.gap_id === ITSA4_GAP_ID;
  }

  if (itsa4Active.length > 1) {
    result.verdict = 'APP_23D_R3B_R3A_DUPLICATE_ACTIVE_RECONSTRUCTION_DETECTED';
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = 3;
    return;
  }
  if (foreignAssets.length > 0) {
    result.verdict = 'APP_23D_R3B_R3A_UNAUTHORIZED_MULTI_ASSET_WRITE';
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = 4;
    return;
  }
  if (!itsa4) {
    result.verdict = 'APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND';
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = 2;
    return;
  }

  result.verdict = 'APP_23D_R3B_R3A_ITSA4_CONFIRMATION_DETECTED';
  result.targets = TARGETS;
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = 0;
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
