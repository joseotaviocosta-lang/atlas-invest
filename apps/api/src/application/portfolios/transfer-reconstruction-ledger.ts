import { createHash } from 'node:crypto';
import { Currency, Money, Quantity, Transaction, TransactionFactory } from '@atlas/domain';

/**
 * APP-23D-R3B-R3 — reconstruction-aware replay input builder.
 *
 * Pure and deterministic. Applies persisted append-only transfer cost
 * reconstructions to an in-memory copy of the ledger by materialising a
 * historical source lot OUTSIDE the tracked custody and pairing it with the
 * existing (immutable) TRANSFER_IN. The original transaction array is never
 * mutated; the canonical Portfolio Engine consumes the same cost-carry
 * semantics validated by R3B-R1.
 *
 * Synthetic rows exist only in the replay input. They are identified by
 * deterministic ids returned in `syntheticTransactionIds` so read models can
 * hide ledger artifacts that were never real events.
 */

export const RECONSTRUCTION_PROVIDER = 'ATLAS_RECONSTRUCTION';

export class ReconstructionLedgerError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ReconstructionLedgerError';
  }
}

export interface ReconstructionLotInput {
  evidenceRecordId: string;
  quantityCovered: string;
  unitCost: string | null;
  totalCost: string;
  currency: string;
  acquisitionDate: string;
}

export interface ReconstructionApplicationInput {
  eventId: string;
  portfolioId: string;
  assetId: string;
  accountId: string;
  sourceTransferTransactionId: string;
  quantityCovered: string;
  declaredTotalCost: string;
  currency: string;
  acquisitionDate: string;
  evidenceStrength?: string;
  documentaryStatus?: string;
  policyVersion?: string;
  recordedAt?: string;
  lots: readonly ReconstructionLotInput[];
}

export interface AppliedReconstruction {
  eventId: string;
  sourceTransferTransactionId: string;
  assetId: string;
  originAccountId: string;
  transferGroupId: string;
  syntheticBuyIds: string[];
  syntheticOutId: string;
  quantityCovered: string;
  declaredTotalCost: string;
  currency: string;
  acquisitionDate: string;
  evidenceStrength: string | null;
  documentaryStatus: string | null;
  policyVersion: string | null;
  recordedAt: string | null;
}

export interface EffectivePortfolioLedger {
  transactions: Transaction[];
  applied: AppliedReconstruction[];
  syntheticTransactionIds: Set<string>;
  syntheticAccountIds: Set<string>;
  /** Stable digest of the applied reconstruction set (cache invalidation). */
  reconstructionDigest: string;
}

export interface BuildEffectiveLedgerInput {
  portfolioId: string;
  transactions: readonly Transaction[];
  reconstructions: readonly ReconstructionApplicationInput[];
  /** Civil ISO date (`YYYY-MM-DD`). Apps only when custody date <= asOf. */
  asOfDate?: string | null;
}

function deterministicUuid(seed: string): string {
  const hex = createHash('sha256').update(seed).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(
    17,
    20,
  )}-${hex.slice(20, 32)}`;
}

export function computeReconstructionDigest(
  reconstructions: readonly ReconstructionApplicationInput[],
): string {
  const canonical = [...reconstructions]
    .map(
      (item) =>
        `${item.eventId}|${item.sourceTransferTransactionId}|${item.assetId}|${item.quantityCovered}|${item.declaredTotalCost}|${item.acquisitionDate}`,
    )
    .sort()
    .join(';');
  return createHash('sha256').update(canonical).digest('hex');
}

export function buildEffectiveLedger(
  input: BuildEffectiveLedgerInput,
): EffectivePortfolioLedger {
  const { portfolioId, asOfDate } = input;
  const byId = new Map(input.transactions.map((tx) => [String(tx.id), tx] as const));
  const replaced = new Map<string, Transaction>();
  const synthetic: Transaction[] = [];
  const applied: AppliedReconstruction[] = [];
  const syntheticTransactionIds = new Set<string>();
  const syntheticAccountIds = new Set<string>();

  const ordered = [...input.reconstructions].sort((a, b) =>
    a.eventId.localeCompare(b.eventId),
  );

  for (const reconstruction of ordered) {
    if (reconstruction.portfolioId !== portfolioId) {
      throw new ReconstructionLedgerError(
        'RL.RE_PortfolioMismatch',
        'Reconstruction portfolio does not match the replay portfolio.',
      );
    }
    const transfer = byId.get(reconstruction.sourceTransferTransactionId);
    if (!transfer) {
      // Historical replay before the custody event: the reconstruction simply
      // does not apply yet.
      continue;
    }
    if (transfer.type !== 'TRANSFER_IN') {
      throw new ReconstructionLedgerError(
        'RL.RE_SourceNotTransferIn',
        'Reconstruction source must be a TRANSFER_IN transaction.',
      );
    }
    if (asOfDate && transfer.tradeDate.toString() > asOfDate) {
      continue;
    }
    if (transfer.transferGroupId) {
      throw new ReconstructionLedgerError(
        'RL.RE_SourceAlreadyPaired',
        'Reconstruction cannot be applied to an already paired transfer.',
      );
    }

    const transferQuantity = (transfer as unknown as { quantity: Quantity }).quantity;
    const coveredQuantity = Quantity.from(reconstruction.quantityCovered);
    if (!coveredQuantity.equals(transferQuantity)) {
      throw new ReconstructionLedgerError(
        'RL.RE_CoverageMismatch',
        'Reconstruction coverage must equal the transferred quantity.',
      );
    }
    if (reconstruction.lots.length === 0) {
      throw new ReconstructionLedgerError(
        'RL.RE_NoLots',
        'Reconstruction requires at least one historical acquisition lot.',
      );
    }

    let lotTotal = Money.zero(reconstruction.currency as Currency);
    for (const lot of reconstruction.lots) {
      if (lot.currency !== reconstruction.currency) {
        throw new ReconstructionLedgerError(
          'RL.RE_CurrencyMismatch',
          'Reconstruction lot currency differs from the reconstruction currency.',
        );
      }
      lotTotal = lotTotal.add(Money.from(lot.totalCost, reconstruction.currency as Currency));
    }
    if (lotTotal.amount !== Money.from(reconstruction.declaredTotalCost, reconstruction.currency as Currency).amount) {
      throw new ReconstructionLedgerError(
        'RL.RE_CostConservation',
        'Sum of historical lot costs must equal the declared historical cost.',
      );
    }

    const groupId = `reconstruction-${reconstruction.eventId}`;
    const originAccountId = deterministicUuid(
      `reconstruction-origin:${reconstruction.eventId}`,
    );
    const tradeDate = transfer.tradeDate.toString();
    const baseCreatedAt = new Date(`${tradeDate}T00:00:00.000Z`);

    const syntheticBuys = reconstruction.lots.map((lot, index) => {
      const total = Money.from(lot.totalCost, reconstruction.currency as Currency);
      const unitPrice = total.divide(Quantity.from(lot.quantityCovered));
      return TransactionFactory.createBuy({
        id: deterministicUuid(
          `reconstruction-buy:${reconstruction.eventId}:${lot.evidenceRecordId}`,
        ),
        portfolioId,
        accountId: originAccountId,
        assetId: reconstruction.assetId,
        quantity: lot.quantityCovered,
        unitPrice,
        currency: reconstruction.currency as Currency,
        tradeDate,
        source: 'SYSTEM',
        provider: RECONSTRUCTION_PROVIDER,
        notes: `APP-23D-R3B-R3 historical source lot ${index + 1}/${reconstruction.lots.length} (event ${reconstruction.eventId}); reconstruction-only, not a real trade`,
        createdAt: new Date(baseCreatedAt.getTime() + index),
      });
    });

    const syntheticOut = TransactionFactory.createTransfer({
      id: deterministicUuid(`reconstruction-out:${reconstruction.eventId}`),
      portfolioId,
      accountId: originAccountId,
      assetId: reconstruction.assetId,
      type: 'TRANSFER_OUT',
      quantity: reconstruction.quantityCovered,
      currency: reconstruction.currency as Currency,
      tradeDate,
      transferGroupId: groupId,
      source: 'SYSTEM',
      provider: RECONSTRUCTION_PROVIDER,
      notes: `APP-23D-R3B-R3 reconstructed source leg (event ${reconstruction.eventId}); never persisted as a transaction`,
      createdAt: new Date(baseCreatedAt.getTime() + 500),
    });

    const pairedTransfer = TransactionFactory.createTransfer({
      id: String(transfer.id),
      portfolioId: String(transfer.portfolioId),
      accountId: String(transfer.accountId),
      assetId: String(transfer.assetId),
      type: 'TRANSFER_IN',
      quantity: reconstruction.quantityCovered,
      currency: reconstruction.currency as Currency,
      tradeDate,
      transferGroupId: groupId,
      source: transfer.source,
      provider: transfer.provider,
      externalId: transfer.externalId,
      notes: transfer.notes,
      createdAt: transfer.createdAt,
    });

    replaced.set(String(transfer.id), pairedTransfer);
    synthetic.push(...syntheticBuys, syntheticOut);
    for (const buy of syntheticBuys) syntheticTransactionIds.add(String(buy.id));
    syntheticTransactionIds.add(String(syntheticOut.id));
    syntheticAccountIds.add(originAccountId);

    applied.push({
      eventId: reconstruction.eventId,
      sourceTransferTransactionId: reconstruction.sourceTransferTransactionId,
      assetId: reconstruction.assetId,
      originAccountId,
      transferGroupId: groupId,
      syntheticBuyIds: syntheticBuys.map((tx) => String(tx.id)),
      syntheticOutId: String(syntheticOut.id),
      quantityCovered: reconstruction.quantityCovered,
      declaredTotalCost: reconstruction.declaredTotalCost,
      currency: reconstruction.currency,
      acquisitionDate: reconstruction.acquisitionDate,
      evidenceStrength: reconstruction.evidenceStrength ?? null,
      documentaryStatus: reconstruction.documentaryStatus ?? null,
      policyVersion: reconstruction.policyVersion ?? null,
      recordedAt: reconstruction.recordedAt ?? null,
    });
  }

  const transactions = input.transactions.map((tx) => replaced.get(String(tx.id)) ?? tx);
  transactions.push(...synthetic);

  return {
    transactions,
    applied,
    syntheticTransactionIds,
    syntheticAccountIds,
    reconstructionDigest: computeReconstructionDigest(input.reconstructions),
  };
}



