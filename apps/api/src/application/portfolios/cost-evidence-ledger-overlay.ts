import { createHash } from 'node:crypto';
import { Money, Quantity, Transaction } from '@atlas/domain';
import type { CostBasisEvidenceRow } from '@atlas/database';
import type { ReconstructionApplicationInput } from './transfer-reconstruction-ledger';

/**
 * APP-25A-A — read-only cost-evidence overlay for the portfolio read models.
 *
 * The fiscal layer already treats current VERIFIED cost-basis evidence as
 * authoritative for the historical acquisition cost (see
 * `CostEvidenceAssessmentUseCase`). The canonical portfolio replay, however,
 * only consumes persisted `transfer_cost_reconstructions`; evidence rows that
 * were confirmed but not materialised as a reconstruction leave the position
 * with `costBasisStatus = INCOMPLETE`.
 *
 * This module derives a deterministic, in-memory reconstruction-equivalent
 * input from the SAME verified evidence rows. It never writes to the database,
 * never creates a transaction, never creates a reconstruction record, and
 * never changes quantity. It only lets the frozen Portfolio Engine see the
 * historical cost already approved by the fiscal layer.
 *
 * Fail-closed rules:
 * - only current `VERIFIED` rows with a known total cost participate;
 * - evidence must cover exactly one unpaired TRANSFER_IN of the same
 *   portfolio/account/asset;
 * - the covered quantity must equal the transferred quantity exactly;
 * - currency must match;
 * - transfers already covered by a persisted reconstruction are skipped.
 */

const PRIMARY_DOCUMENT_EVIDENCE_TYPES = new Set([
  'BROKERAGE_NOTE',
  'TRADE_CONFIRMATION',
  'BROKER_STATEMENT',
  'ANNUAL_TAX_STATEMENT',
  'OFFICIAL_POSITION_REPORT',
]);

export interface BuildCostEvidenceReconstructionsInput {
  readonly portfolioId: string;
  readonly transactions: readonly Transaction[];
  readonly evidence: readonly CostBasisEvidenceRow[];
  /** Source transfer ids already covered by a canonical persisted reconstruction. */
  readonly persistedReconstructionTransferIds: ReadonlySet<string>;
}

interface EvidenceGroup {
  accountId: string;
  assetId: string;
  rows: CostBasisEvidenceRow[];
}

function deterministicEventId(seed: string): string {
  const hex = createHash('sha256').update(seed).digest('hex');
  return `cev_${hex.slice(0, 24)}`;
}

function transactionQuantity(tx: Transaction): Quantity {
  return (tx as unknown as { quantity: Quantity }).quantity;
}

function groupVerifiedEvidence(
  portfolioId: string,
  rows: readonly CostBasisEvidenceRow[],
): Map<string, EvidenceGroup> {
  const groups = new Map<string, EvidenceGroup>();
  for (const row of rows) {
    if (row.portfolioId !== portfolioId) continue;
    if (row.status !== 'VERIFIED') continue;
    // Unknown cost is never coerced to zero.
    if (row.totalCost === null) continue;
    const key = `${row.accountId}::${row.assetId}`;
    const existing = groups.get(key);
    if (existing) {
      existing.rows.push(row);
    } else {
      groups.set(key, { accountId: row.accountId, assetId: row.assetId, rows: [row] });
    }
  }
  return groups;
}

function provenanceOf(rows: readonly CostBasisEvidenceRow[]): {
  evidenceStrength: string;
  documentaryStatus: string;
} {
  const hasManual = rows.some((row) => row.source === 'MANUAL_CONFIRMED');
  const hasImported = rows.some((row) => row.source !== 'MANUAL_CONFIRMED');
  const hasPrimaryImported = rows.some(
    (row) =>
      row.source !== 'MANUAL_CONFIRMED' && PRIMARY_DOCUMENT_EVIDENCE_TYPES.has(row.evidenceType),
  );
  if (hasPrimaryImported) {
    return { evidenceStrength: 'PRIMARY_DOCUMENT', documentaryStatus: 'PRIMARY_DOCUMENT_PRESENT' };
  }
  if (hasImported) {
    return {
      evidenceStrength: 'SUPPORTING_DOCUMENT',
      documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
    };
  }
  // Manual-only evidence is owner-declared: it is NOT promoted to a primary
  // document merely because the position can display a cost.
  return hasManual
    ? { evidenceStrength: 'OWNER_DECLARATION_ONLY', documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT' }
    : { evidenceStrength: 'VERIFIED_COST_EVIDENCE', documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT' };
}

export function buildCostEvidenceReconstructions(
  input: BuildCostEvidenceReconstructionsInput,
): ReconstructionApplicationInput[] {
  const { portfolioId, transactions, persistedReconstructionTransferIds } = input;
  const groups = groupVerifiedEvidence(portfolioId, input.evidence);
  const result: ReconstructionApplicationInput[] = [];

  const orderedGroups = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, group]) => group);
  for (const group of orderedGroups) {
    const rows = [...group.rows].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
    );
    const currencies = new Set(rows.map((row) => row.currency));
    if (currencies.size !== 1) continue;
    const currency = rows[0]?.currency;
    if (!currency) continue;

    // If the same scope already has a cost-bearing acquisition (BUY /
    // SUBSCRIPTION / BONUS with assigned cost), the evidence could belong to
    // that acquisition instead of the unpaired transfer. That is ambiguous, so
    // the overlay fails closed and leaves the canonical state untouched.
    const hasOtherCostBearingAcquisition = transactions.some((tx) => {
      if (!('assetId' in tx)) return false;
      if (String(tx.portfolioId) !== portfolioId) return false;
      if (String(tx.accountId) !== group.accountId) return false;
      if (String(tx.assetId) !== group.assetId) return false;
      if (tx.type === 'BUY' || tx.type === 'SUBSCRIPTION') return true;
      return tx.type === 'BONUS' && Boolean(tx.assignedCost);
    });
    if (hasOtherCostBearingAcquisition) continue;

    const candidates = transactions.filter((tx) => {
      if (tx.type !== 'TRANSFER_IN') return false;
      if (String(tx.portfolioId) !== portfolioId) return false;
      if (String(tx.accountId) !== group.accountId) return false;
      if (String(tx.assetId) !== group.assetId) return false;
      if ((tx as unknown as { transferGroupId?: string | null }).transferGroupId) return false;
      return !persistedReconstructionTransferIds.has(String(tx.id));
    });
    // Ambiguous allocation is fail-closed: without a single unambiguous
    // custody event we never fabricate a pairing.
    if (candidates.length !== 1) continue;
    const transfer = candidates[0]!;
    if (transfer.currency !== currency) continue;

    const transferQuantity = transactionQuantity(transfer);
    const coveredQuantity = rows.reduce(
      (acc, row) => acc.add(Quantity.from(row.quantityCovered)),
      Quantity.zero(),
    );
    if (!coveredQuantity.equals(transferQuantity)) continue;
    if (!coveredQuantity.isPositive()) continue;

    let totalCost = Money.zero(currency);
    let hasUnknownLot = false;
    const lots = rows.map((row) => {
      if (row.totalCost === null) {
        hasUnknownLot = true;
        return null;
      }
      const lotCost = Money.from(row.totalCost, currency);
      totalCost = totalCost.add(lotCost);
      return {
        evidenceRecordId: row.id,
        quantityCovered: row.quantityCovered,
        unitCost: row.unitCost,
        totalCost: lotCost.amount,
        currency: row.currency,
        acquisitionDate: row.acquisitionDate,
      };
    });
    if (hasUnknownLot || lots.some((lot) => lot === null)) continue;

    const provenance = provenanceOf(rows);
    const recordedAt = rows.reduce(
      (latest, row) => (row.createdAt > latest ? row.createdAt : latest),
      rows[0]!.createdAt,
    );
    const acquisitionDate = rows
      .map((row) => row.acquisitionDate)
      .sort((a, b) => a.localeCompare(b))[0]!;

    result.push({
      eventId: deterministicEventId(
        `cost-evidence-overlay:${portfolioId}:${group.accountId}:${group.assetId}:${String(transfer.id)}`,
      ),
      portfolioId,
      assetId: group.assetId,
      accountId: group.accountId,
      sourceTransferTransactionId: String(transfer.id),
      quantityCovered: coveredQuantity.value,
      declaredTotalCost: totalCost.amount,
      currency,
      acquisitionDate,
      evidenceStrength: provenance.evidenceStrength,
      documentaryStatus: provenance.documentaryStatus,
      policyVersion: 'PORTFOLIO_COST_EVIDENCE_OVERLAY_V1',
      recordedAt: recordedAt.toISOString(),
      // Deterministic key ordering of the group above is not required here:
      // the rows array is already sorted by confirmation time then id.
      lots: lots.filter((lot): lot is NonNullable<typeof lot> => lot !== null),
    });
  }

  return result;
}
