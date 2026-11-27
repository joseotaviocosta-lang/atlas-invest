/* eslint-disable no-console */
/**
 * APP-23D-R3B-R3A-R3-HV02 — real ITSA4 documentary pilot audit (READ-ONLY).
 *
 * Verifies the *result* of a human real-document upload/review. It never
 * uploads, reviews or mutates anything, and it never reads the document body
 * as truth: field coverage is the human reviewer's judgment, recorded as data.
 *
 * Synthetic artifacts from HV01 are recognized by their known fixture hashes
 * (the schema deliberately has no `synthetic` flag — documented limitation).
 *
 * Exit codes:
 *   0  real-document outcome classified and all invariants hold
 *   2  no real artifact yet (HV02 not executed)
 *   3  real artifact uploaded, still pending human review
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

/** HV01 synthetic fixtures, by content hash (not a schema concept). */
const SYNTHETIC_HASHES = new Set([
  'e881498c94051347b90cd72b0ff7fb4783c3b478ba3d1dd03652286d5c69cddf', // A consistent
  '0bd4ed2e87bd92b886979d564a784f735dc24b975f9f46c538d1e2a705078342', // B conflict
]);

const STORAGE_ROOT =
  process.env.ATLAS_DOCUMENTARY_EVIDENCE_DIR ??
  path.join(
    process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData/Local'),
    'Atlas',
    'documentary-evidence',
  );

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
  document_date: string | null;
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

function verifyFile(reference: string, expectedHash: string): { ok: boolean; bytes: number; insideRoot: boolean } {
  const absolute = path.resolve(STORAGE_ROOT, reference);
  const rootWithSep = `${path.resolve(STORAGE_ROOT)}${path.sep}`;
  const insideRoot = `${absolute}${path.sep}`.startsWith(rootWithSep) && !reference.includes('..');
  if (!insideRoot || !fs.existsSync(absolute)) return { ok: false, bytes: 0, insideRoot };
  const buffer = fs.readFileSync(absolute);
  const actualHash = crypto.createHash('sha256').update(buffer).digest('hex');
  return { ok: actualHash === expectedHash, bytes: buffer.length, insideRoot };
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
            ledger_fingerprint, evidence_fingerprint, status, supersedes_id::text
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

  const withReviews = artifacts.map((artifact) => {
    const own = reviews.filter((review) => review.artifact_id === artifact.id);
    const latest = own.length > 0 ? own[own.length - 1]! : null;
    return {
      id: artifact.id,
      eventId: artifact.event_id,
      filename: artifact.original_filename,
      documentType: artifact.document_type,
      mimeType: artifact.mime_type,
      bytes: artifact.file_size,
      hash: artifact.content_hash,
      documentDate: artifact.document_date,
      uploadedAt: artifact.uploaded_at,
      uploadedBy: artifact.uploaded_by,
      synthetic: SYNTHETIC_HASHES.has(artifact.content_hash),
      integrity: verifyFile(artifact.storage_reference, artifact.content_hash),
      reviews: own.map((review) => ({
        eventId: review.event_id,
        newStatus: review.new_status,
        reason: review.reason,
        coverage: review.field_coverage,
        conflictDetected: review.conflict_detected,
        reviewer: review.reviewer_principal_id,
        reviewedAt: review.reviewed_at,
      })),
      latestStatus: latest?.new_status ?? null,
    };
  });

  const realArtifacts = withReviews.filter((artifact) => !artifact.synthetic);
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

  const integrityOk = withReviews.every((artifact) => artifact.integrity.ok && artifact.integrity.insideRoot);

  let outcome = 'REAL_DOCUMENT_NOT_UPLOADED';
  let exitCode = 2;
  const real = realArtifacts[0];
  if (real) {
    const coverage = (real.reviews.at(-1)?.coverage ?? {}) as Record<string, string>;
    const requiredMatch =
      coverage.quantity === 'MATCH' &&
      coverage.acquisition_date === 'MATCH' &&
      (coverage.total_cost === 'MATCH' || coverage.unit_cost === 'MATCH');
    switch (real.latestStatus) {
      case 'ACCEPTED_AS_PRIMARY':
        outcome = requiredMatch
          ? 'REAL_PRIMARY_DOCUMENT_ACCEPTED_FULL_MATCH'
          : 'REAL_DOCUMENT_PARTIAL_COVERAGE';
        break;
      case 'ACCEPTED_AS_SUPPORTING':
        outcome = 'REAL_SUPPORTING_DOCUMENT_ACCEPTED';
        break;
      case 'CONFLICT_REQUIRES_REVIEW':
        outcome = 'REAL_DOCUMENT_CONFLICT_REQUIRES_REVIEW';
        break;
      case 'REJECTED':
        outcome = 'REAL_DOCUMENT_REJECTED';
        break;
      default:
        outcome = 'REAL_DOCUMENT_UPLOADED_PENDING_REVIEW';
        exitCode = 3;
    }
    if (exitCode !== 3) exitCode = 0;
  }

  let verdict = `APP_23D_R3B_R3A_R3_HV02_${outcome}`;
  if (!financialOk) {
    verdict = 'APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_CHANGED_FINANCIAL_STATE';
    exitCode = 7;
  }
  if (!originOk) {
    verdict = 'APP_23D_R3B_R3A_R3_HV02_ORIGIN_PROVENANCE_REWRITTEN';
    exitCode = 9;
  }
  if (!integrityOk) {
    verdict = 'APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_INTEGRITY_FAILURE';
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
          artifacts: artifacts.length,
          reviews: reviews.length,
        },
        artifacts: withReviews.map(({ integrity, ...rest }) => ({ ...rest, integrity })),
        realArtifact: real
          ? {
              id: real.id,
              eventId: real.eventId,
              hash: real.hash,
              documentType: real.documentType,
              bytes: real.bytes,
              documentDate: real.documentDate,
              latestStatus: real.latestStatus,
              outcome,
            }
          : null,
        checks: { financialOk, originOk, integrityOk },
        outcome,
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
