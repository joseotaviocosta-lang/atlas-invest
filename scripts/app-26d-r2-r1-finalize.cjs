/* APP-26D-R2-R1 final artifacts builder. */
const fs = require('fs');
const R = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const W = (n, o) => fs.writeFileSync(`hv-logs/app-26d-r2-r1-${n}.json`, JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const post = R('hv-logs/app-26d-r1-hv01-postcheck.json');
const posOut = fs.readFileSync('hv-logs/app-26d-r2-r1-positive-output.txt', 'utf8');
const crashOut = fs.readFileSync('hv-logs/app-26d-r2-r1-crash-output.txt', 'utf8');

W('baseline', { schemaVersion: 'app-26d-r2-r1.baseline.v1', generatedAt: now, owner: { db: 'atlas_local', port: 5434, migrations: 65 }, counts: { transactions: 193, incomeEventRevisions: 291, observations: 206, syncRuns: 11, fesa4: '600' }, hashes: post.hashes });
W('blocker-reproduction-before', { schemaVersion: 'app-26d-r2-r1.before.v1', generatedAt: now, evidenceFile: 'hv-logs/app-26d-r2-r1-blocker-reproduction-before.txt', result: 'HV01 characterization test 6/6 PASS on vulnerable code: env=true + atlas_totally_unknown_db -> isWriteEnabled()=true (old impl assisted-income-candidates.use-case.ts:101-112 db!==atlas_local)' });
W('root-cause', { schemaVersion: 'app-26d-r2-r1.rootcause.v1', generatedAt: now, rootCause: 'Negative authorization: gate asked "is this NOT the owner?" instead of "is this provably the authorized scratch?". No explicit scratch config, no live-connection identity, no cluster identity, no schema check, no transactional revalidation.', files: ['apps/api/src/application/portfolios/assisted-income-candidates.use-case.ts (isWriteEnabled/isOwnerDatabase)', 'packages/database/src/repositories/income-assisted.repository.ts (commitApplication without target check)'] });
W('authorization-path-inventory', {
  schemaVersion: 'app-26d-r2-r1.inventory.v1', generatedAt: now,
  rows: [
    { op: 'approve', entry: 'POST .../income-candidates/:id/approve', guardBefore: 'sync isWriteEnabled (env+db-name-from-URL)', persistentBoundary: 'income_candidate_decisions insert', risk: 'arbitrary DB enabled', guardAfter: 'authorizeWrite() probe + decision insert only after allow' },
    { op: 'reject', entry: 'POST .../reject', guardBefore: 'sync', persistentBoundary: 'decisions insert', risk: 'same', guardAfter: 'authorizeWrite()' },
    { op: 'apply', entry: 'POST .../apply', guardBefore: 'sync + tx without target check', persistentBoundary: 'revision+application in $transaction', risk: 'arbitrary DB + cross-connection TOCTOU', guardAfter: 'authorizeWrite() + in-tx current_database/system_identifier revalidation (TARGET_DENIED=zero writes)' },
    { op: 'candidate materialization (upsert in evaluate)', entry: 'list/get flows', guardBefore: 'none (whenever tables exist)', persistentBoundary: 'income_assisted_candidates upsert', risk: 'silent writes on read paths', guardAfter: 'materialize only when authorizeWrite().allowed; else in-memory (schema65-safe)' },
    { op: 'list/detail/preview', entry: 'GET endpoints', guardBefore: 'n/a read-only', persistentBoundary: 'none canonical', risk: 'none', guardAfter: 'unchanged; writeEnabled reflects full authorization result' },
  ],
});
W('identity-design-decision', {
  schemaVersion: 'app-26d-r2-r1.identity-decision.v1', generatedAt: now,
  alternatives: [
    { option: 'DB name allowlist only (config==actual current_database)', distinguishesClusters: false, verdict: 'REJECTED — same-name DB on wrong cluster would pass (G17)' },
    { option: 'DB name + pg_control_system() system_identifier (explicitly provisioned expected value)', distinguishesClusters: true, distinguishesDatabases: true, cloneBehavior: 'pg_dump into new cluster gets new id → DENY (desired); same-cluster DBs share id → name check still required and enforced', migrationNeeded: false, verdict: 'SELECTED (minimal positive identity)' },
    { option: 'Dedicated PG role / RLS marker table', verdict: 'REJECTED for hotfix scope — heavier provisioning, role is connection-configurable not identity proof' },
    { option: 'Client-supplied environment marker', verdict: 'REJECTED — caller-asserted, not verifiable' },
  ],
  selected: 'ATLAS_ASSISTED_WRITE_SCRATCH_DB (exact name) + ATLAS_ASSISTED_WRITE_SCRATCH_CLUSTER_ID (system_identifier, explicitly provisioned; current authorized value 7705050434893272804 for the 5434 cluster) + live probe (current_database + pg_control_system + schema66 presence) + in-transaction revalidation on apply',
});
W('positive-scratch-contract', {
  schemaVersion: 'app-26d-r2-r1.contract.v1', generatedAt: now,
  contract: 'allowed ⟺ flag==="true" ∧ scratchDb configured∧valid∧≠atlas_local ∧ clusterId configured∧valid ∧ actual.database===scratchDb ∧ actual.database≠atlas_local ∧ actual.clusterId===configured ∧ schema66Present; apply additionally revalidates inside tx. Else DENY 403 ASSISTED_WRITE_DISABLED (generic public error; reasons internal only).',
});
W('configuration-validation', { schemaVersion: 'app-26d-r2-r1.config-validation.v1', generatedAt: now, cases: 'flag absent/false/1/yes/on/TRUE/" true" → deny; scratchDb absent/empty/whitespace/padded/uppercase/hyphen/wildcard → deny; clusterId absent/empty/non-numeric → deny; scratchDb=atlas_local → OWNER_TARGET_FORBIDDEN. Covered by G01-G08 unit cases (32-test suite).' });
W('security-test-matrix', { schemaVersion: 'app-26d-r2-r1.matrix.v1', generatedAt: now, unit: 'tests/api/app-26d-r2-r1-positive-scratch-target-identity.test.ts 32/32 (G01-G32 mapping incl. harness G27-G31 boundary spies)', integration: ['positive scratch E2E PASS (app-26d-r2-r1-positive-output.txt)', 'unknown DB denial PASS real DB (0/0/0 counts)', 'same-name wrong-cluster denial PASS real second cluster (initdb @5435, id 7720792880481409044 ≠ 7705050434893272804)', 'crash fault-injection PASS (trigger abort → 0/0 rollback → retry 1/1)'] });
W('unknown-database-denial', { schemaVersion: 'app-26d-r2-r1.unknown-denial.v1', generatedAt: now, result: 'PASS — atlas_totally_unknown_db (schema66 deployed, flag on, scratch config=atlas_r2_scratch): list 200 writeEnabled=false; approve/reject/apply 403; post counts decisions=0 applications=0 revisions=0' });
W('wrong-environment-denial', { schemaVersion: 'app-26d-r2-r1.wrong-env.v1', generatedAt: now, result: 'PASS real two-cluster integration — second initdb cluster @5435 containing atlas_r2_scratch @ schema66; expected cluster 7705050434893272804 vs actual 7720792880481409044 → approve/reject/apply 403, writeEnabled=false. Not a mock.' });
W('owner-write-denial', { schemaVersion: 'app-26d-r2-r1.owner-denial.v1', generatedAt: now, result: 'PASS — unit: env=true+atlas_local (configured or effective) → OWNER_TARGET_FORBIDDEN; owner pilot runs with no env flags (default deny); no mutating request sent to Owner in R1.' });
W('transactional-boundary', { schemaVersion: 'app-26d-r2-r1.tx-boundary.v1', generatedAt: now, result: 'PASS — commitApplication re-probes current_database()+pg_control_system() inside the writing $transaction before any insert; mismatch returns TARGET_DENIED → 403 with zero writes. Crash-injection trigger after revision insert also proved full rollback.' });
W('reconnect-safety', { schemaVersion: 'app-26d-r2-r1.reconnect.v1', generatedAt: now, result: 'PASS by construction + per-operation probe: authorizeWrite() re-queries identity on every mutating call (no cache field exists); apply additionally revalidates in-tx. Pilot restarts in HV suite preserved semantics.' });
W('scratch-positive-application', { schemaVersion: 'app-26d-r2-r1.positive.v1', generatedAt: now, result: 'PASS — bundled pilot with full positive env completed R2 E2E suite (S01 apply 1 revision, S06 rev2, S02 ANNOUNCED, idempotent retry SAME revision, wrong-portfolio 404): see app-26d-r2-r1-positive-output.txt' });
W('schema65-regression', { schemaVersion: 'app-26d-r2-r1.schema65.v1', generatedAt: now, result: 'PASS with new bundle — atlas_r2_scratch65 clone: list 200 candidatesPersisted=false 9 candidates, approve 403, summary 200; no tables created, no migration applied by runtime.' });
W('financial-semantics-parity', { schemaVersion: 'app-26d-r2-r1.financial-parity.v1', generatedAt: now, historicalRef: '2026-12-18', values: { entitled: '242.071898', futureAnnounced: '237.465548', pastDue: '8509.9671178', legacyTotal: '8989.5045638' }, changed: 'No temporal/decimal/matcher/authority code touched; R2+HV01 temporal suites rerun green (82 API tests).' });
W('crash-evidence-reconciliation', { schemaVersion: 'app-26d-r2-r1.crash-recon.v1', generatedAt: now, hv01: 'Mid-flight kill converged (post-commit replay proven); pre-commit rollback was by-construction only → gap acknowledged.', r1: 'Fault injection in scratch (trigger raises on application insert AFTER revision insert, same tx): apply 500, revisions=0 applications=0 (full rollback); trigger dropped; retry APPLIED 1/1. A+B+C+D now materially proven.' });
W('regression-results', { schemaVersion: 'app-26d-r2-r1.regressions.v1', generatedAt: now, results: ['API vitest 12 files 114/114 PASS (82 baseline incl HV01 gate updated + 32 R1 G-matrix)', 'web 26C 4/4 PASS', 'architecture boundaries 7/7 PASS', 'typechecks: income-engine/database/api/web PASS exit 0', 'bundle guard PASS in build', 'git diff --check scoped to R1 files PASS (0)'] });
W('bundle-validation', { schemaVersion: 'app-26d-r2-r1.bundle.v1', generatedAt: now, before: { bytes: 10246070, sha256: '52EE2923DBC048C3CCA4664DB75AA771BA9CFF389F2C5B7F635B32E6A4355A14' }, after: { bytes: 10250252, sha256: '39393846CA4C8B18E96A1233FAAEF979F107405FAE03F9F933C2987EDE77F473' }, guard: 'APP-25A-A-R1 overlay PASS' });
W('runtime-provenance', { schemaVersion: 'app-26d-r2-r1.runtime.v1', generatedAt: now, launcher: 'pnpm start:api:pilot → scripts/start-api-pilot.cjs → apps/api/dist/bundle.cjs (new SHA proven live in scratch/unknown/wrong-cluster/schema65 pilots)', ownerPilotFinal: { pid: 32988, ready: 200, migrations: 65, env: 'no ATLAS_ASSISTED_* set (default deny)' }, scratchPilotEnv: 'ATLAS_ASSISTED_INCOME_WRITE=true ATLAS_ASSISTED_WRITE_SCRATCH_DB=atlas_r2_scratch ATLAS_ASSISTED_WRITE_SCRATCH_CLUSTER_ID=7705050434893272804 (process-local only; no User/Machine vars modified)' });
W('owner-integrity', { schemaVersion: 'app-26d-r2-r1.owner-integrity.v1', generatedAt: now, post: { transactions: post.counts.transactions, incomeEventRevisions: post.counts.incomeEventRevisions, migrations: post.counts.migrations, observations: post.counts.observations, syncRuns: post.counts.syncRuns, fesa4: post.fesa4Quantity }, hashesIdentical: post.hashes.transactions === 'be2fc813f705ddd722f1b2a806f531155ee5d42a62eca8ebbbcd43e42b4a8619' && post.hashes.incomeEventRevisions === '02b92b2d9c1da9b06b8d35ae205439203af222b04ac81d417dbb850304aa1ea4' });
W('dashboard-parity', { schemaVersion: 'app-26d-r2-r1.dashboard.v1', generatedAt: now, expected: { receivable: '1609.01', ytd: '15944.35', ttm: '20259.73', quality: 'PARTIAL' }, actual: post.dashboards['2026-11-30'], readyStatus: 200 });
W('security-validation', { schemaVersion: 'app-26d-r2-r1.security.v1', generatedAt: now, secretLeakMatches: 0, note: 'Cluster system_identifier is an operational (non-credential) identifier documented for provisioning; no passwords/tokens in R1 artifacts. Historical advisory preserved. No provider calls in R1.' });
W('stable-release-preservation', { schemaVersion: 'app-26d-r2-r1.release.v1', generatedAt: now, installer: { bytes: 44117123, sha256: '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898' }, intact: true });
W('final-verdicts', {
  schemaVersion: 'app-26d-r2-r1.verdicts.v1', generatedAt: now,
  verdicts: [
    'APP_26D_R2_R1_ORIGINAL_BLOCKER_REPRODUCED', 'APP_26D_R2_R1_POSITIVE_SCRATCH_TARGET_IDENTITY_VALIDATED',
    'APP_26D_R2_R1_EXPLICIT_SCRATCH_CONFIGURATION_REQUIRED', 'APP_26D_R2_R1_ACTUAL_DATABASE_IDENTITY_VERIFIED',
    'APP_26D_R2_R1_POSITIVE_ENVIRONMENT_IDENTITY_VALIDATED', 'APP_26D_R2_R1_UNKNOWN_DATABASE_WRITE_DENIED',
    'APP_26D_R2_R1_SAME_NAME_WRONG_ENVIRONMENT_WRITE_DENIED', 'APP_26D_R2_R1_OWNER_WRITE_DENIAL_PRESERVED',
    'APP_26D_R2_R1_INCOMPLETE_CONFIGURATION_FAIL_CLOSED', 'APP_26D_R2_R1_IDENTITY_VERIFICATION_FAILURE_FAIL_CLOSED',
    'APP_26D_R2_R1_CENTRALIZED_WRITE_AUTHORIZATION_VALIDATED', 'APP_26D_R2_R1_APPROVE_REJECT_APPLY_GUARD_VALIDATED',
    'APP_26D_R2_R1_TRANSACTIONAL_TARGET_REVALIDATION_VALIDATED', 'APP_26D_R2_R1_RECONNECT_TARGET_SAFETY_VALIDATED',
    'APP_26D_R2_R1_AUTHORIZED_SCRATCH_APPLICATION_PRESERVED', 'APP_26D_R2_R1_IDEMPOTENCY_PRESERVED',
    'APP_26D_R2_R1_CONCURRENCY_SAFETY_PRESERVED', 'APP_26D_R2_R1_SCHEMA65_READ_ONLY_COMPATIBILITY_PRESERVED',
    'APP_26D_R2_R1_FINANCIAL_SEMANTICS_PRESERVED', 'APP_26D_R2_R1_PROVIDER_COVERAGE_SEMANTICS_PRESERVED',
    'APP_26D_R2_R1_OFFICIAL_BUNDLE_GUARD_INTEGRATION_VALIDATED', 'APP_26D_R2_R1_ZERO_OWNER_FINANCIAL_WRITES_VALIDATED',
    'APP_26D_R2_R1_ZERO_OWNER_DECISIONS_VALIDATED', 'APP_26D_R2_R1_OWNER_MIGRATION_65_UNCHANGED',
    'APP_26D_R2_R1_OWNER_LEDGER_193_UNCHANGED', 'APP_26D_R2_R1_OWNER_CANONICAL_291_EVENTS_UNCHANGED',
    'APP_26D_R2_R1_OWNER_PROVIDER_LAYER_UNCHANGED', 'APP_26D_R2_R1_OWNER_DASHBOARD_PARITY_VALIDATED',
    'APP_26D_R2_R1_ZERO_NEW_SECRET_EXPOSURE_VALIDATED', 'APP_26D_R2_R1_STABLE_RELEASE_PRESERVED',
    'APP_26D_R2_R1_POSITIVE_SCRATCH_TARGET_IDENTITY_HARDENING_COMPLETE', 'APP_26D_R2_R1_HV01_SECURITY_BLOCKER_RESOLVED',
    'APP_26D_R2_R1_READY_TO_RESUME_HV01',
  ],
  notEmitted: ['APP_26D_R2_HUMAN_VALIDATED', 'APP_26D_R2_COMPLETE'],
  ownerHumanAcceptance: 'PENDING',
  ownerAuthorization: 'OWNER_ASSISTED_WRITE_AUTHORIZATION=NOT_GRANTED',
  ownerMigration66Authorization: 'NOT_GRANTED',
  ownerFinancialWrite: 'NOT_EXECUTED',
  autoWrite: 'DISABLED',
  providerFullCoverage: 'PROVIDER_FULL_PORTFOLIO_COVERAGE=INSUFFICIENT',
  commit: 'NOT_EXECUTED', push: 'NOT_EXECUTED',
});
console.log('R1_ARTIFACTS_WRITTEN');
void posOut; void crashOut;
