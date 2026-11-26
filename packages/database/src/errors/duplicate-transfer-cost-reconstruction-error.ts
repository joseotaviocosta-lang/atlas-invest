/**
 * APP-23D-R3B-R3 — concurrency/idempotency signal for the append-only
 * transfer cost reconstruction record (unique ACTIVE per source transfer).
 */
export class DuplicateTransferCostReconstructionError extends Error {
  constructor(readonly sourceTransferTransactionId: string) {
    super(
      `An active transfer cost reconstruction already exists for transfer '${sourceTransferTransactionId}'`,
    );
    this.name = 'DuplicateTransferCostReconstructionError';
  }
}
