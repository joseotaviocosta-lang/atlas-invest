/* eslint-disable no-console */
/**
 * APP-23D-R3B-R3A-R3-HV01 — documentary human pilot audit (READ-ONLY).
 *
 * Reads the owner database and the content-addressed storage, derives the
 * current documentary state and verifies that the financial reconstruction is
 * untouched. It never writes, never calls the API and never uploads anything.
 *
 * Exit codes:
 *   0  pilot validated (A accepted as primary, B conflict fail-closed)
 *   2  no documentary artifact (human pilot not executed)
 *   3  document A uploaded but still awaiting review
 *   4  document A not accepted as primary
 *   5  document B missing
 *   6  document B did not produce a conflict
 *   7  financial invariant violated
 *   8  stored file integrity failure
 *   9  origin provenance rewritten
 */
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { deriveDocumentaryState } from '../apps/api/src/application/documentary/documentary-evidence';

const PORTFOLIO = '00000000-0000-4000-8000-000000000002';
const RECONSTRUCTION_EVENT = 'tcr_33c6c256c219b1a652862f39';
const LEDGER_FINGERPRINT =
  '37ed1cbc66984205c5cad7fa14fbffaa8b73687ed4a9a86edbddc2cd45821edd';
const EVIDENCE_FINGERPRINT =
  '55355b8191311cb8a98efafcfa934659d48badf084acab01708416d7b9561321';

const STORAGE_ROOT =
  process.env.ATLAS_DOCUMENTARY_EVIDENCE_DIR ??
  path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData/Local'), 'Atlas', 'documentary-evidence');

const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_local?schema=public' },
  },
});

interface ArtifactRow {
  id: string;
  event_id: string;
  document_type: string;
  original_filename: string;
  content_hash: string;
  storage_reference: string;
  file_size: string;
  mime_type: string;
  document_date: string;
  uploaded_by: string;
  uploaded_at: string;
}

interface ReviewRow {
  event_id: string;
  artifact_id: string;
  reviewer_principal_id: string;
  previous_status: string;
  new_status: string;
  reason: string;
  field_coverage: Record<string, string> | null;
  conflict_detected: boolean;
  conflict_summary: string | null;
  reviewed_at: string;
}

function verifyFile(reference: string, expectedHash: string): { ok: boolean; bytes: number; actualHash: string | null } {
  const absolute = path.resolve(STORAGE_ROOT, reference);
  const rootWithSep = `${path.resolve(STORAGE_ROOT)}${path.sep}`;
  if (!`${absolute}${path.sep}`.startsWith(rootWithSep) || reference.includes('..')) {
    return { ok: false, bytes: 0, actualHash: null };
  }
  if (!fs.existsSync(absolute)) return { ok: false, bytes: 0, actualHash: null };
  const buffer = fs.readFileSync(absolute);
  const actualHash = crypto.createHash('sha256').update(buffer).digest('hex');
  return { ok: actualHash === expectedHash, bytes: buffer.length, actualHash };
}

async function main(): Promise<void> {
  const artifacts = await prisma.$queryRawUnsafe<ArtifactRow[]>(
    `SELECT id::text, event_id, document_type, original_filename, content_hash, storage_reference,
            file_size::text, mime_type, document_date::text, uploaded_by::text, uploaded_at::text
     FROM documentary_evidence_artifacts WHERE portfolio_id = '${PORTFOLIO}'
     ORDER BY uploaded_at ASC`,
  );
  const reviews = await prisma.$queryRawUnsafe<ReviewRow[]>(
    `SELECT event_id, artifact_id::text, reviewer_principal_id::text, previous_status, new_status,
            reason, field_coverage, conflict_detected, conflict_summary, reviewed_at::text
     FROM documentary_evidence_reviews WHERE portfolio_id = '${PORTFOLIO}'
     ORDER BY reviewed_at ASC`,
  );

  const reconstruction = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT event_id, evidence_strength, documentary_status, source_type, policy_version,
            ledger_fingerprint, evidence_fingerprint, status, supersedes_id::text, recorded_at::text
     FROM transfer_cost_reconstructions WHERE portfolio_id = '${PORTFOLIO}'`,
  );
  const counts = await prisma.$queryRawUnsafe<Array<Record<string, number>>>(
    `SELECT
       (SELECT count(*)::int FROM transactions) AS transactions,
       (SELECT count(*)::int FROM transfer_cost_reconstructions) AS reconstructions,
       (SELECT count(*)::int FROM transfer_cost_reconstruction_lots) AS lots,
       (SELECT count(*)::int FROM cost_basis_evidence) AS evidence,
       (SELECT count(*)::int FROM _prisma_migrations WHERE rolled_back_at IS NULL) AS migrations`,
  );

  const derived = deriveDocumentaryState(
    artifacts.map((artifact) => ({
      id: artifact.id,
      status: 'UPLOADED',
      documentType: artifact.document_type,
      uploadedAt: artifact.uploaded_at,
    })),
    reviews.map((review) => ({
      artifactId: review.artifact_id,
      newStatus: review.new_status,
      fieldCoverage: review.field_coverage,
      conflictDetected: review.conflict_detected,
      reviewedAt: review.reviewed_at,
    })),
  );

  const fileChecks = artifacts.map((artifact) => ({
    eventId: artifact.event_id,
    filename: artifact.original_filename,
    hash: artifact.content_hash,
    ...verifyFile(artifact.storage_reference, artifact.content_hash),
  }));

  const financial = counts[0] ?? {};
  const financialOk =
    Number(financial.transactions) === 172 &&
    Number(financial.reconstructions) === 1 &&
    Number(financial.lots) === 3 &&
    Number(financial.migrations) === 54;

  const record = reconstruction[0];
  const originOk =
    record?.event_id === RECONSTRUCTION_EVENT &&
    record?.evidence_strength === 'OWNER_DECLARATION_ONLY' &&
    record?.source_type === 'OWNER_DECLARATION_CONFIRMED' &&
    record?.status === 'ACTIVE' &&
    record?.supersedes_id === null &&
    record?.ledger_fingerprint === LEDGER_FINGERPRINT &&
    record?.evidence_fingerprint === EVIDENCE_FINGERPRINT;

  const primaryAccepted = derived.primaryDocumentAccepted;
  const conflictArtifact = artifacts.find((artifact) =>
    reviews.some((review) => review.artifact_id === artifact.id && review.conflict_detected),
  );

  let verdict = 'APP_23D_R3B_R3A_R3_HV01_DOCUMENTARY_PILOT_NOT_EXECUTED';
  let exitCode = 2;
  if (artifacts.length > 0) {
    if (!primaryAccepted) {
      verdict = 'APP_23D_R3B_R3A_R3_HV01_CASE_A_PENDING_REVIEW';
      exitCode = 3;
    } else if (!conflictArtifact) {
      verdict = 'APP_23D_R3B_R3A_R3_HV01_CASE_A_VALIDATED_B_CASE_PENDING';
      exitCode = 5;
    } else {
      verdict = 'APP_23D_R3B_R3A_R3_HV01_DOCUMENTARY_HUMAN_PILOT_VALIDATED';
      exitCode = 0;
    }
  }
  if (!financialOk) {
    verdict = 'APP_23D_R3B_R3A_R3_HV01_CONFLICT_CHANGED_FINANCIAL_STATE';
    exitCode = 7;
  }
  if (!originOk) {
    verdict = 'APP_23D_R3B_R3A_R3_HV01_ORIGIN_PROVENANCE_REWRITTEN';
    exitCode = 9;
  }
  if (!fileChecks.every((check) => check.ok)) {
    verdict = 'APP_23D_R3B_R3A_R3_HV01_STORAGE_INTEGRITY_FAILURE';
    exitCode = 8;
  }

  console.log(
    JSON.stringify(
      {
        storageRoot: STORAGE_ROOT,
        counts: financial,
        reconstruction: record ?? null,
        documentary: {
          state: derived.state,
          originEvidenceStrength: derived.originEvidenceStrength,
          currentEvidenceStrength: derived.currentEvidenceStrength,
          primaryDocumentAccepted: derived.primaryDocumentAccepted,
          hasConflict: derived.hasConflict,
          coverage: derived.coverage,
          artifactCount: artifacts.length,
          reviewCount: reviews.length,
        },
        artifacts: artifacts.map((artifact) => ({
          id: artifact.id,
          eventId: artifact.event_id,
          documentType: artifact.document_type,
          filename: artifact.original_filename,
          mimeType: artifact.mime_type,
          fileSize: artifact.file_size,
          hash: artifact.content_hash,
          documentDate: artifact.document_date,
          uploadedBy: artifact.uploaded_by,
          uploadedAt: artifact.uploaded_at,
          reviews: reviews
            .filter((review) => review.artifact_id === artifact.id)
            .map((review) => ({
              eventId: review.event_id,
              newStatus: review.new_status,
              reason: review.reason,
              fieldCoverage: review.field_coverage,
              conflictDetected: review.conflict_detected,
              reviewer: review.reviewer_principal_id,
              reviewedAt: review.reviewed_at,
            })),
        })),
        fileIntegrity: fileChecks,
        checks: { financialOk, originOk },
        verdict,
      },
      (_key, value) => (typeof value === 'bigint' ? value.toString() : value),
      2,
    ),
  );

  process.exit(exitCode);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
