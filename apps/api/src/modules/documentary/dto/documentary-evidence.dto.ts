import { z } from 'zod';
const COVERAGE_RESULTS = ['MATCH', 'MISMATCH', 'NOT_PRESENT', 'NOT_REVIEWED'] as const;
const DOCUMENT_TYPES = [
  'BROKER_STATEMENT',
  'TRADE_CONFIRMATION',
  'CUSTODY_TRANSFER_CONFIRMATION',
  'POSITION_STATEMENT',
  'COST_BASIS_STATEMENT',
  'OTHER_PRIMARY_DOCUMENT',
  'OTHER_SUPPORTING_DOCUMENT',
] as const;

/**
 * APP-23D-R3B-R3A-R3 — strict documentary evidence contracts.
 *
 * `.strict()` rejects `userId`, `reviewer`, `status` or any attempt to smuggle
 * a financial field. The principal comes from the authenticated session; the
 * financial state is never part of the payload.
 */

function isRealCivilDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const CivilDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isRealCivilDate, { message: 'Invalid civil date' });

export const UploadDocumentaryEvidenceBodySchema = z
  .object({
    reconstructionEventId: z.string().regex(/^tcr_[a-f0-9]{8,56}$/),
    documentType: z.enum(DOCUMENT_TYPES),
    originalFilename: z.string().min(1).max(255),
    mimeType: z.enum(['application/pdf', 'image/png', 'image/jpeg']),
    contentBase64: z.string().min(1).max(8_000_000),
    documentDate: CivilDateSchema.nullable().optional(),
    institution: z.string().max(255).nullable().optional(),
    notes: z.string().max(2000).nullable().optional(),
    sourceDescription: z.string().max(500).nullable().optional(),
  })
  .strict();

export type UploadDocumentaryEvidenceBody = z.infer<typeof UploadDocumentaryEvidenceBodySchema>;

const fieldCoverageShape = {
  quantity: z.enum(COVERAGE_RESULTS).optional(),
  acquisition_date: z.enum(COVERAGE_RESULTS).optional(),
  total_cost: z.enum(COVERAGE_RESULTS).optional(),
  unit_cost: z.enum(COVERAGE_RESULTS).optional(),
  institution: z.enum(COVERAGE_RESULTS).optional(),
  custody_transfer: z.enum(COVERAGE_RESULTS).optional(),
};

export const ReviewDocumentaryEvidenceBodySchema = z
  .object({
    action: z.enum(['ACCEPT_AS_PRIMARY', 'ACCEPT_AS_SUPPORTING', 'REJECT']),
    reason: z.string().trim().min(10).max(500),
    fieldCoverage: z.object(fieldCoverageShape).strict().default({}),
    notes: z.string().max(2000).nullable().optional(),
  })
  .strict();

export type ReviewDocumentaryEvidenceBody = z.infer<typeof ReviewDocumentaryEvidenceBodySchema>;
