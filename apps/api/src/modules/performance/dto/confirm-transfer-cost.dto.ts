import { z } from 'zod';
import {
  OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY,
  OWNER_DECLARATION_COST_POLICY_VERSION,
} from '../../../application/performance/performance-transfer-cost-policy';

/**
 * APP-23D-R3B-R3 — strict confirmation contract.
 *
 * `.strict()` rejects `userId`, `taxSubjectId`, `appliedCost` or any attempt to
 * coerce the acknowledgement. The principal and the financial values are
 * server-derived from the fresh preview.
 */
export const ConfirmTransferCostBodySchema = z
  .object({
    expectedLedgerFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    expectedEvidenceFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    acknowledgement: z.literal(true),
    acknowledgementKey: z.literal(OWNER_DECLARATION_ACKNOWLEDGEMENT_KEY),
    policyVersion: z.literal(OWNER_DECLARATION_COST_POLICY_VERSION),
  })
  .strict();

export type ConfirmTransferCostBody = z.infer<typeof ConfirmTransferCostBodySchema>;
