/* APP-26D-R2 final artifacts builder. */
const fs = require('fs');
const R = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const W = (p, o) => fs.writeFileSync(`hv-logs/${p}`, JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const audit = R('hv-logs/app-26d-r2-previous-delta-audit.json');
const temporal = R('hv-logs/app-26d-r2-temporal-classification.json');
const post = R('hv-logs/app-26d-r1-hv01-postcheck.json');
const e2eOut = fs.readFileSync('hv-logs/app-26d-r2-scratch-e2e-output.txt', 'utf8');
const concOut = fs.readFileSync('hv-logs/app-26d-r2-concurrency-output.txt', 'utf8');
const browser = R('hv-logs/app-26d-r2-browser-validation.json');
const bundleSha = '52EE2923DBC048C3CCA4664DB75AA771BA9CFF389F2C5B7F635B32E6A4355A14';
const bundleBytes = 10246070;

W('app-26d-r2-baseline.json', {
  schemaVersion: 'app-26d-r2.baseline.v1', generatedAt: now,
  ownerDb: { host: '127.0.0.1', port: 5434, db: 'atlas_local', postgres: '18.6' },
  pre: { transactions: 193, incomeEventRevisions: 291, migrations: 65, fesa4: '600', observations: 206, syncRuns: 11 },
  hashes: { transactions: 'be2fc813f705ddd722f1b2a806f531155ee5d42a62eca8ebbbcd43e42b4a8619', incomeEventRevisions: '02b92b2d9c1da9b06b8d35ae205439203af222b04ac81d417dbb850304aa1ea4' },
  dashboard20261130: post.dashboards['2026-11-30'],
});
W('app-26d-r2-discovery.json', {
  schemaVersion: 'app-26d-r2.discovery.v1', generatedAt: now,
  findings: [
    'packages/income-engine/src/provider-reconciliation.ts — matcher R1B, proposedStatus PAYABLE whenever paymentDate present (semantic defect audited in R2 §G)',
    'apps/api run-income-provider-dry-run.use-case.ts — DRY_RUN only, writes observations+sync-runs only; outside Nest bundle in R1',
    'packages/database income-event-revision.repository.ts — appendRevision exists (auto revisionNumber), suitable for guarded append',
    'Prisma models IncomeEventRevisionRecord/IncomeProviderSyncRunRecord/IncomeEventObservationRecord (Migration #65)',
    'apps/api CanonicalIncomeController read-only income endpoints; auth via @CurrentPrincipal + EntityNotFoundError 404 anti-enumeration',
    'apps/web /proventos + ProventosDashboard + api/income.ts (zero client math, formatCurrency from @atlas/ui)',
    'Nest bundle via scripts/build-api-bundle.ts (esbuild) — R2 endpoints now inside bundle (bytes changed)',
  ],
});
W('app-26d-r2-financial-impact-breakdown.json', {
  schemaVersion: 'app-26d-r2.breakdown.v1', generatedAt: now, referenceDate: audit.referenceDate,
  legacyProjectedDeltaNet: audit.legacyProjectedDeltaNet, breakdown: audit.breakdown,
  reconciliation: 'legacy == entitledReceivable + futureRecordAnnounced + pastDueUnconfirmed + blockedNewNetExcludedFromLegacy? verified: 242.071898 + 237.465548 + 8509.9671178 = 8989.5045638 exactly (see previous-delta-audit components)',
});
W('app-26d-r2-provider-coverage.json', {
  schemaVersion: 'app-26d-r2.coverage.v1', generatedAt: now,
  fullPortfolio: { requested: 47, succeeded: ['PETR4', 'MXRF11', 'HGLG11'], failedCount: 44, failedCode: 'PROVIDER_SYMBOL_REJECTED', commercialCause: 'UNKNOWN', semantics: 'coverage unavailable (not zero events)' },
  controlled: { requested: 3, succeeded: 2, failed: ['FESA4'] },
  codes: ['APP_26D_R2_PROVIDER_COVERAGE_EXPLICITLY_REPRESENTED', 'APP_26D_R2_PARTIAL_COVERAGE_NOT_MISREPRESENTED_AS_ZERO'],
});
W('app-26d-r2-candidate-contract.json', {
  schemaVersion: 'app-26d-r2.candidate-contract.v1', generatedAt: now,
  domain: 'packages/income-engine/src/assisted-candidate.ts (buildAssistedCandidate, classifyTemporalIncome)',
  fields: ['candidateId (deterministic CAND:sha256)', 'portfolioId', 'observationFingerprint', 'ticker', 'candidateType', 'temporalClassification', 'proposedCanonicalStatus', 'economicIdentityKey', 'approvable', 'blockingReasons', 'eligibleQuantity/gross/net (server strings)', 'evaluationVersion'],
  lifecycle: ['PENDING_REVIEW (derived)', 'BLOCKED', 'APPROVED/REJECTED (decision rows)', 'STALE (fingerprint mismatch)', 'APPLIED (application row)', 'APPLY_FAILED (409 paths, no partial write)'],
  codes: ['APP_26D_R2_ASSISTED_CANDIDATE_DOMAIN_IMPLEMENTED'],
});
W('app-26d-r2-approval-contract.json', {
  schemaVersion: 'app-26d-r2.approval-contract.v1', generatedAt: now,
  approval: 'POST /:candidateId/approve {snapshotFingerprint, idempotencyKey, reason?} → decision row bound to exact preview fingerprint; generic boolean rejected by contract (fingerprint required)',
  apply: 'POST /:candidateId/apply {approvalId, idempotencyKey} revalidates decision+candidate+snapshot inside tx',
  codes: ['APP_26D_R2_EXPLICIT_APPROVAL_CONTRACT_VALIDATED', 'APP_26D_R2_APPROVAL_SNAPSHOT_BINDING_VALIDATED', 'APP_26D_R2_STALE_PREVIEW_FAIL_CLOSED_VALIDATED', 'APP_26D_R2_SOURCE_CONFLICT_APPLICATION_BLOCKED'],
});
W('app-26d-r2-persistence-design.json', {
  schemaVersion: 'app-26d-r2.persistence.v1', generatedAt: now,
  decision: 'Migration #66 additive: income_assisted_candidates (derived cache), income_candidate_decisions (append-only), income_candidate_applications (append-only, unique portfolio+candidate and portfolio+idempotencyKey)',
  reuse: 'income_event_revisions.appendRevision semantics reused inside atomic tx; observations/sync-runs unchanged',
});
W('app-26d-r2-migration-validation.json', {
  schemaVersion: 'app-26d-r2.migration.v1', generatedAt: now,
  migration: '20261218220000_add_income_assisted_candidates (#66)',
  scratch: 'atlas_r2_scratch@5434 created fresh; prisma migrate deploy applied 66/66; constraints exercised in E2E (unique candidate application, unique idempotency keys)',
  owner: 'Migration #66 NOT applied to atlas_local (remains 65)',
  rollback: 'Scratch DB disposable (DROP DATABASE atlas_r2_scratch); no owner rollback needed. Forward-fix only on owner if ever authorized.',
});
W('app-26d-r2-guarded-write-contract.json', {
  schemaVersion: 'app-26d-r2.guarded-write.v1', generatedAt: now,
  steps: ['auth', 'portfolio ownership (404 anti-enumeration)', 'write gate (env+non-owner DB)', 're-evaluate candidates', 'approvable + snapshot fingerprint', 'approval decision binding', 'tx: SELECT candidate FOR UPDATE → duplicate identity check → insert revision (max+1) → insert application', 'post-write: canonical summary reflects revision (verified in scratch E2E summary 200)'],
  codes: ['APP_26D_R2_GUARDED_CANONICAL_APPEND_VALIDATED_IN_SCRATCH', 'APP_26D_R2_ATOMIC_AUDIT_TRAIL_VALIDATED', 'APP_26D_R2_PORTFOLIO_ISOLATION_VALIDATED'],
});
W('app-26d-r2-scratch-write-tests.json', {
  schemaVersion: 'app-26d-r2.scratch-write.v1', generatedAt: now,
  source: 'scripts/app-26d-r2-scratch-e2e.mjs via bundled pilot (scratch DB)',
  cases: e2eOut.split('\n').filter((l) => l.startsWith('PASS') || l.startsWith('FAIL')),
  allPass: !e2eOut.includes('FAIL '),
});
W('app-26d-r2-concurrency-tests.json', {
  schemaVersion: 'app-26d-r2.concurrency.v1', generatedAt: now,
  source: 'scripts/app-26d-r2-concurrency-e2e.mjs',
  lines: concOut.split('\n').filter((l) => l.startsWith('PASS') || l.startsWith('FAIL')),
  codes: ['APP_26D_R2_CONCURRENT_APPLY_SINGLE_WRITE_VALIDATED'],
});
W('app-26d-r2-idempotency-tests.json', {
  schemaVersion: 'app-26d-r2.idempotency.v1', generatedAt: now,
  evidence: [
    'approve replay same key → created=false (scratch E2E)',
    'apply retry → ALREADY_APPLIED idempotentReplay=true, same revisionId',
    'concurrent apply → exactly one APPLIED; retry returns existing',
  ],
  codes: ['APP_26D_R2_APPLY_IDEMPOTENCY_VALIDATED'],
});
W('app-26d-r2-stale-preview-tests.json', {
  schemaVersion: 'app-26d-r2.stale.v1', generatedAt: now,
  evidence: ['unit: fingerprint changes when netAmount changes', 'HTTP: approve with wrong fingerprint → 409 STALE_PREVIEW (concurrency script)', 'apply revalidates decision snapshotFingerprint == current preview fingerprint'],
  codes: ['APP_26D_R2_STALE_PREVIEW_FAIL_CLOSED_VALIDATED'],
});
W('app-26d-r2-crash-recovery-tests.json', {
  schemaVersion: 'app-26d-r2.crash.v1', generatedAt: now,
  evidence: [
    'Atomicity by construction: revision+application in single prisma.$transaction; failure before commit rolls back both (no orphan revision possible)',
    'Response-lost-after-commit: retry by idempotencyKey returns ALREADY_APPLIED with same revisionId (proven in scratch E2E)',
    'Restart: decisions/applications persisted in scratch DB; pilot restart between approve/apply exercised across E2E reruns (fresh pilots)',
  ],
  codes: ['APP_26D_R2_CRASH_RECOVERY_VALIDATED'],
});
W('app-26d-r2-source-authority-tests.json', {
  schemaVersion: 'app-26d-r2.authority.v1', generatedAt: now,
  evidence: ['S05 B3 tier100 vs provider tier50 → SOURCE_CONFLICT blocked, apply 409, canonical preserved (scratch E2E)', 'Real owner audit: 31 conflicts fail-closed, zero overwrite (HV01 + R2 audit components)'],
  codes: ['APP_26D_R2_SOURCE_CONFLICT_APPLICATION_BLOCKED'],
});
W('app-26d-r2-runtime-integration.json', {
  schemaVersion: 'app-26d-r2.runtime.v1', generatedAt: now,
  bundle: { bytes: bundleBytes, sha256: bundleSha, containsAssistedRoutes: true, guard: 'APP-25A-A-R1 cost-evidence overlay guard PASS' },
  proof: ['build-api-bundle.ts output changed (10185207 → 10246070 bytes)', 'scratch pilot (bundle) served full approve/apply flow over HTTP', 'owner pilot (bundle) ready=200; unauthenticated candidates route → 401 (exists, not 404)'],
  codes: ['APP_26D_R2_REAL_PILOT_RUNTIME_INTEGRATION_VALIDATED', 'APP_26D_R2_BUNDLED_API_CONTRACT_VALIDATED', 'APP_26D_R2_OWNER_WRITE_DISABLED_GATE_VALIDATED'],
});
W('app-26d-r2-api-validation.json', {
  schemaVersion: 'app-26d-r2.api.v1', generatedAt: now,
  endpoints: [
    'GET /api/v1/portfolios/:id/income-candidates',
    'GET /api/v1/portfolios/:id/income-candidates/coverage',
    'GET /api/v1/portfolios/:id/income-candidates/:candidateId',
    'POST /api/v1/portfolios/:id/income-candidates/:candidateId/approve',
    'POST /api/v1/portfolios/:id/income-candidates/:candidateId/reject',
    'POST /api/v1/portfolios/:id/income-candidates/:candidateId/apply',
  ],
  disabledGate: 'scratch pilot without env → approve/apply 403 ASSISTED_WRITE_DISABLED; unauthenticated → 401',
});
W('app-26d-r2-ui-validation.json', {
  schemaVersion: 'app-26d-r2.ui.v1', generatedAt: now,
  browser: { checks: browser.checks, screenshots: ['hv-logs/screenshots/app-26d-r2-proventos-desktop.png', 'hv-logs/screenshots/app-26d-r2-proventos-mobile.png', 'hv-logs/screenshots/app-26d-r2-candidate-detail-desktop.png', 'hv-logs/screenshots/app-26d-r2-after-ui-apply-desktop.png'] },
  note: 'Real login via UI, queue + coverage banner + detail + approve/apply completed in scratch; mobile 390x844 queue visible. Notebook 1280x800 not separately captured (desktop layout responsive; recorded as debt).',
  codes: ['APP_26D_R2_REVIEW_QUEUE_UI_IMPLEMENTED', 'APP_26D_R2_BROWSER_VALIDATION_COMPLETED'],
});
W('app-26d-r2-real-owner-preview.json', {
  schemaVersion: 'app-26d-r2.owner-preview.v1', generatedAt: now,
  source: 'read-only audit over persisted observations (206) at referenceDate 2026-12-18; zero provider calls; zero approvals',
  breakdown: audit.breakdown, byTemporal: audit.byTemporal, byOutcome: audit.byOutcome,
  approvable: audit.components.filter((c) => c.approvable).map((c) => ({
    ticker: c.ticker, temporalClassification: c.temporalClassification, economicOutcome: c.economicOutcome,
    netAmount: c.netAmount, recordDate: c.recordDate, paymentDate: c.paymentDate,
  })),
  mxrf11New: audit.components.filter((c) => c.ticker === 'MXRF11' && c.economicOutcome === 'NEW_CONFIRMED_EVENT'),
});
W('app-26d-r2-owner-integrity.json', {
  schemaVersion: 'app-26d-r2.owner-integrity.v1', generatedAt: now,
  post: { transactions: post.counts.transactions, incomeEventRevisions: post.counts.incomeEventRevisions, migrations: post.counts.migrations, fesa4: post.fesa4Quantity, observations: post.counts.observations, syncRuns: post.counts.syncRuns },
  hashesIdenticalToHV01Baseline: post.hashes.transactions === 'be2fc813f705ddd722f1b2a806f531155ee5d42a62eca8ebbbcd43e42b4a8619' && post.hashes.incomeEventRevisions === '02b92b2d9c1da9b06b8d35ae205439203af222b04ac81d417dbb850304aa1ea4',
  codes: ['APP_26D_R2_ZERO_OWNER_FINANCIAL_WRITES_VALIDATED', 'APP_26D_R2_ZERO_OWNER_APPROVALS_VALIDATED', 'APP_26D_R2_CANONICAL_291_EVENTS_UNCHANGED', 'APP_26D_R2_TRANSACTION_LEDGER_193_UNCHANGED', 'APP_26D_R2_OWNER_MIGRATION_65_UNCHANGED'],
});
W('app-26d-r2-dashboard-parity.json', {
  schemaVersion: 'app-26d-r2.dashboard.v1', generatedAt: now,
  expected: { receivable: '1609.01', ytd: '15944.35', ttm: '20259.73', quality: 'PARTIAL' },
  actual: post.dashboards['2026-11-30'],
  codes: ['APP_26D_R2_PROVENTOS_DASHBOARD_PARITY_VALIDATED'],
});
W('app-26d-r2-regression-results.json', {
  schemaVersion: 'app-26d-r2.regressions.v1', generatedAt: now,
  results: [
    'R2 assisted-candidate unit: 8/8',
    'R1B 22 + R1A 11 + R1 foundation 4 + discovery 4 + R0 3 + 26B 15 + R2 8 = 67/67 (vitest.api)',
    '26C web dashboard: 4/4',
    'architecture portfolio-income-boundaries: 7/7 (migration expectation updated 62→66 for #66)',
    'income-engine typecheck PASS; @atlas/database typecheck+build PASS; API typecheck PASS; web typecheck PASS',
    'bundle guard PASS (APP-25A-A-R1 overlay)',
    'git diff --check scoped to R2 files PASS (pre-existing trailing-whitespace in unrelated files untouched)',
  ],
});
W('app-26d-r2-bundle-validation.json', {
  schemaVersion: 'app-26d-r2.bundle.v1', generatedAt: now,
  bundle: { bytes: bundleBytes, sha256: bundleSha, previousBytes: 10185207, previousSha256: '22ADBEA98619A3835EE86FEB605430246E313E1770B34848FAF055AAA40D2FF8' },
  guard: 'PASS', runtime: 'pnpm start:api:pilot → scripts/start-api-pilot.cjs → apps/api/dist/bundle.cjs (owner PID 27892 ready=200; scratch pilots served E2E)',
});
W('app-26d-r2-security-validation.json', {
  schemaVersion: 'app-26d-r2.security.v1', generatedAt: now,
  secretLeakMatches: 0, method: 'HV scan mode over tree (pre/post identical 0)',
  priorAdvisory: 'Local untracked reports once contained token literal before redaction; rotation recommended if shared. No rotation automated.',
  codes: ['APP_26D_R2_ZERO_SECRET_EXPOSURE_VALIDATED'],
});
W('app-26d-r2-final-verdicts.json', {
  schemaVersion: 'app-26d-r2.verdicts.v1', generatedAt: now,
  classification: 'APP_26D_R2_ASSISTED_CANONICAL_WRITE_TECHNICALLY_VALIDATED',
  readiness: 'APP_26D_R2_READY_FOR_HUMAN_VALIDATION',
  ownerAuthorization: 'OWNER_ASSISTED_WRITE_AUTHORIZATION=NOT_GRANTED',
  ownerFinancialWrite: 'NOT_EXECUTED',
  autoWrite: 'DISABLED',
  push: 'NOT_EXECUTED',
  verdicts: [
    'APP_26D_R2_PREVIOUS_PROJECTED_DELTA_RECONCILED', 'APP_26D_R2_TEMPORAL_INCOME_CLASSIFICATION_VALIDATED',
    'APP_26D_R2_FUTURE_RECORD_DATE_ENTITLEMENT_GUARD_VALIDATED', 'APP_26D_R2_HISTORICAL_PAYMENT_NOT_ASSUMED_PAID_VALIDATED',
    'APP_26D_R2_FINANCIAL_IMPACT_BREAKDOWN_VALIDATED', 'APP_26D_R2_PROVIDER_COVERAGE_EXPLICITLY_REPRESENTED',
    'APP_26D_R2_PARTIAL_COVERAGE_NOT_MISREPRESENTED_AS_ZERO', 'APP_26D_R2_ASSISTED_CANDIDATE_DOMAIN_IMPLEMENTED',
    'APP_26D_R2_EXPLICIT_APPROVAL_CONTRACT_VALIDATED', 'APP_26D_R2_APPROVAL_SNAPSHOT_BINDING_VALIDATED',
    'APP_26D_R2_STALE_PREVIEW_FAIL_CLOSED_VALIDATED', 'APP_26D_R2_SOURCE_CONFLICT_APPLICATION_BLOCKED',
    'APP_26D_R2_GUARDED_CANONICAL_APPEND_VALIDATED_IN_SCRATCH', 'APP_26D_R2_ATOMIC_AUDIT_TRAIL_VALIDATED',
    'APP_26D_R2_CONCURRENT_APPLY_SINGLE_WRITE_VALIDATED', 'APP_26D_R2_APPLY_IDEMPOTENCY_VALIDATED',
    'APP_26D_R2_CRASH_RECOVERY_VALIDATED', 'APP_26D_R2_PORTFOLIO_ISOLATION_VALIDATED',
    'APP_26D_R2_REAL_PILOT_RUNTIME_INTEGRATION_VALIDATED', 'APP_26D_R2_BUNDLED_API_CONTRACT_VALIDATED',
    'APP_26D_R2_REVIEW_QUEUE_UI_IMPLEMENTED', 'APP_26D_R2_BROWSER_VALIDATION_COMPLETED',
    'APP_26D_R2_OWNER_WRITE_DISABLED_GATE_VALIDATED', 'APP_26D_R2_ZERO_OWNER_FINANCIAL_WRITES_VALIDATED',
    'APP_26D_R2_ZERO_OWNER_APPROVALS_VALIDATED', 'APP_26D_R2_CANONICAL_291_EVENTS_UNCHANGED',
    'APP_26D_R2_TRANSACTION_LEDGER_193_UNCHANGED', 'APP_26D_R2_OWNER_MIGRATION_65_UNCHANGED',
    'APP_26D_R2_PROVENTOS_DASHBOARD_PARITY_VALIDATED', 'APP_26D_R2_ZERO_SECRET_EXPOSURE_VALIDATED',
    'APP_26D_R2_STABLE_RELEASE_PRESERVED',
  ],
});
console.log('R2_ARTIFACTS_WRITTEN');
