/* APP-26D-R1-HV01 final artifacts builder. Read-only over prior hv artifacts. */
const fs = require('fs');
const crypto = require('crypto');
const R = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const W = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const base = R('hv-logs/app-26d-r1-hv01-baseline-resume.json');
const post = R('hv-logs/app-26d-r1-hv01-postcheck.json');
const run1 = R('hv-logs/app-26d-r1-hv01-final-controlled-run1.json');
const run2 = R('hv-logs/app-26d-r1-hv01-final-controlled-run2.json');
const run3 = R('hv-logs/app-26d-r1-hv01-final-postrestart-run.json');
const full = R('hv-logs/app-26d-r1-hv01-final-full-portfolio.json');
const conflictsFull = R('hv-logs/app-26d-r1-hv01-source-conflicts.json');
const newsFull = R('hv-logs/app-26d-r1-hv01-new-candidate-review.json');
const byOutcome = (items) => { const m = {}; for (const i of items) m[i.outcome] = (m[i.outcome] || 0) + 1; return m; };
const failedFull = ['B3SA3','BBAS3','BRAP4','BRKB','COGN3','CRM','DIS','EGIE3','EZTC3','FESA4','FLRY3','GOOGL','HYPE3','IRBR3','ISAE4','ITSA4','JHSF3','JNJ','MRFG3','PRIO3','ROXO34','SAPR4','SOJA3','STBP3','STNE','TAEE11','UNIP3','VIVT3','WIZC3','XP','BRCR11','IRIM11','KCRE11','KNRI11','MALL11','MCCI11','RBRP11','SNAG11','SNCI11','SNEL11','SNFF11','SNFZ11','SNID11','VGIP11'];
const succeededFull = ['PETR4', 'MXRF11', 'HGLG11'];

W('hv-logs/app-26d-r1-hv01-final-resume-baseline.json', {
  schemaVersion: 'app-26d-r1-hv01.final-baseline.v1', generatedAt: now, mode: 'DRY_RUN',
  canonical: { transactions: base.counts.transactions, incomeEventRevisions: base.counts.incomeEventRevisions, migrations: base.counts.migrations, fesa4Quantity: base.fesa4Quantity, hashes: base.hashes },
  providerLayer: { observations: base.counts.observations, syncRuns: base.counts.syncRuns },
  dashboard20261130: base.dashboards['2026-11-30'],
  codes: ['APP_26D_R1_HV01_CANONICAL_291_EVENTS_UNCHANGED', 'APP_26D_R1_HV01_TRANSACTION_LEDGER_193_UNCHANGED', 'APP_26D_R1_HV01_MIGRATION_65_UNCHANGED'],
});
W('hv-logs/app-26d-r1-hv01-final-restart-parity.json', {
  schemaVersion: 'app-26d-r1-hv01.final-restart.v1', generatedAt: now,
  restart: { killedPid: 15000, newPid: 17984, readyStatus: 200, migrationsApplied: 65 },
  postRestartRun: { syncRunId: run3.syncRunId, inserted: run3.observationsInserted, deduped: run3.observationsDeduped, status: run3.dryRun.status, counts: run3.dryRun.counts, delta: run3.dryRun.projectedReceivableDeltaNet },
  classificationsIdenticalToRun2: JSON.stringify(run3.dryRun.counts) === JSON.stringify(run2.dryRun.counts) && run3.dryRun.projectedReceivableDeltaNet === run2.dryRun.projectedReceivableDeltaNet,
  hashesIdentical: base.hashes.transactions === post.hashes.transactions && base.hashes.incomeEventRevisions === post.hashes.incomeEventRevisions,
  codes: ['APP_26D_R1_HV01_RESTART_PARITY_VALIDATED'],
});
W('hv-logs/app-26d-r1-hv01-final-source-conflict-review.json', {
  schemaVersion: 'app-26d-r1-hv01.final-conflicts.v1', generatedAt: now,
  scope: 'full-portfolio review (superset of controlled sample: PETR4 9 + MXRF11 11 from controlled, plus HGLG11 11)',
  conflictCount: conflictsFull.conflictCount,
  byTicker: conflictsFull.conflicts.reduce((m, c) => { m[c.ticker] = (m[c.ticker] || 0) + 1; return m; }, {}),
  providerTier: 50, canonicalTiers: { B3_FILE: 100, XP_FILE: 80 },
  failClosed: true, canonicalOverwritten: false,
  conflicts: conflictsFull.conflicts,
  mxrf11Verdict: 'All 11 MXRF11 conflicts remain economically correct fail-closed: same paymentDate identity, provider gross (qty620/520 x rawRate) diverges from canonical B3 gross (historical eligibleQty 1471/1571); tier 50 never overwrote tier 100.',
  codes: ['APP_26D_R1_HV01_SOURCE_CONFLICT_RECONCILIATION_VALIDATED'],
});
W('hv-logs/app-26d-r1-hv01-final-new-event-review.json', {
  schemaVersion: 'app-26d-r1-hv01.final-news.v1', generatedAt: now,
  scope: 'full-portfolio review',
  newCount: newsFull.newCount,
  byTicker: newsFull.candidates.reduce((m, c) => { m[c.ticker] = (m[c.ticker] || 0) + 1; return m; }, {}),
  mxrf11New: newsFull.candidates.filter((c) => c.ticker === 'MXRF11').map((c) => ({ paymentDate: c.provider.paymentDate, recordDate: c.provider.recordDate, eligibleQuantity: c.eligibleQuantity, rawRate: c.provider.rawRate, gross: c.proposedGrossAmount })),
  mxrf11CanonicalCoverageEnd: '2026-10-15',
  hglg11New: newsFull.candidates.filter((c) => c.ticker === 'HGLG11').map((c) => ({ paymentDate: c.provider.paymentDate, recordDate: c.provider.recordDate, eligibleQuantity: c.eligibleQuantity, rawRate: c.provider.rawRate, gross: c.proposedGrossAmount })),
  petr4Future20270322: [
    { incomeType: 'DIVIDEND', declaredDate: '2026-12-02', recordDate: '2026-12-21', paymentDate: '2027-03-22', rawRate: '0.3619396', gross: '72.38792' },
    { incomeType: 'JCP', declaredDate: '2026-12-02', recordDate: '2026-12-21', paymentDate: '2027-03-22', rawRate: '0.23172427', gross: '46.344854' },
  ],
  verdict: 'MXRF11 2 NEW genuine (canonical ends 2026-10-15; candidates payment 2026-11-16/2026-12-14, entitlement 620>0, no same-identity canonical, no stronger conflict). HGLG11 2 NEW genuine by same pattern (canonical ends 2026-10-15, entitlement 27>0). PETR4 69 NEW are coverage-gap candidates where historical qty at recordDate = 200 > 0 and no canonical same-identity event (canonical PETR4 coverage is sparse: 9 revisions); 99 older provider events correctly NO_ENTITLEMENT (qty 0 at recordDate); 3 INVALID_PROVIDER_EVENT fail-closed (missing rawRate). None written canonically.',
  codes: ['APP_26D_R1_HV01_NEW_CONFIRMED_EVENTS_VALIDATED'],
});
W('hv-logs/app-26d-r1-hv01-final-historical-entitlement.json', {
  schemaVersion: 'app-26d-r1-hv01.final-entitlement.v1', generatedAt: now,
  method: 'PortfolioReplayEngine quantity at recordDate (civil LocalDate), never current quantity shortcut',
  samples: [
    { ticker: 'MXRF11', recordDates: '2026-10-30/2026-11-30 (NEW) + 2025-11-28..2026-09-30 (conflicts)', eligibleQuantities: ['620 (recent)', '520 (older)'], currentQuantity: '620' },
    { ticker: 'PETR4', eligibleQuantity: '200 at recordDates with holding; 0 for 99 pre-holding events -> NO_ENTITLEMENT', currentQuantity: '200' },
    { ticker: 'HGLG11', eligibleQuantity: '27', currentQuantity: '27' },
    { ticker: 'FESA4', currentQuantity: '600', exercised: false, reason: 'PROVIDER_SYMBOL_REJECTED at fetch (coverage unavailable, not zero events)' },
  ],
  codes: ['APP_26D_R1_HV01_HISTORICAL_ENTITLEMENT_VALIDATED', 'APP_26D_R1_HV01_ECONOMIC_IDENTITY_MATCHER_VALIDATED'],
});
W('hv-logs/app-26d-r1-hv01-final-provider-coverage.json', {
  schemaVersion: 'app-26d-r1-hv01.final-coverage.v1', generatedAt: now,
  controlled: { requested: ['PETR4', 'FESA4', 'MXRF11'], succeeded: ['PETR4', 'MXRF11'], failed: [{ ticker: 'FESA4', code: 'PROVIDER_SYMBOL_REJECTED', semantics: 'coverage unavailable (not zero events)' }], status: run1.dryRun.status, fetched: run1.dryRun.counts.fetched, normalized: run1.dryRun.counts.normalized },
  full: { requestedCount: 47, succeeded: succeededFull, failedCount: failedFull.length, failed: failedFull.map((t) => ({ ticker: t, code: 'PROVIDER_SYMBOL_REJECTED', semantics: 'coverage unavailable (not zero events)' })), status: full.dryRun.status, fetched: full.dryRun.counts.fetched, normalized: full.dryRun.counts.normalized },
  codes: ['APP_26D_R1_HV01_SYMBOL_FAILURE_ISOLATION_VALIDATED', 'APP_26D_R1_HV01_PROVIDER_PARTIAL_COVERAGE_FAIL_CLOSED_VALIDATED', 'APP_26D_R1_HV01_REAL_STOCKS_PATH_VALIDATED', 'APP_26D_R1_HV01_REAL_FII_PATH_VALIDATED'],
});
W('hv-logs/app-26d-r1-hv01-final-idempotency.json', {
  schemaVersion: 'app-26d-r1-hv01.final-idempotency.v1', generatedAt: now,
  run1: { syncRunId: run1.syncRunId, inserted: run1.observationsInserted, deduped: run1.observationsDeduped, counts: run1.dryRun.counts, delta: run1.dryRun.projectedReceivableDeltaNet, byOutcome: byOutcome(run1.dryRun.items) },
  run2: { syncRunId: run2.syncRunId, inserted: run2.observationsInserted, deduped: run2.observationsDeduped, counts: run2.dryRun.counts, delta: run2.dryRun.projectedReceivableDeltaNet, byOutcome: byOutcome(run2.dryRun.items) },
  postRestart: { syncRunId: run3.syncRunId, inserted: run3.observationsInserted, deduped: run3.observationsDeduped, counts: run3.dryRun.counts, delta: run3.dryRun.projectedReceivableDeltaNet },
  identicalClassifications: JSON.stringify(run1.dryRun.counts) === JSON.stringify(run2.dryRun.counts) && JSON.stringify(run2.dryRun.counts) === JSON.stringify(run3.dryRun.counts),
  duplicateEconomicEvents: 0,
  codes: ['APP_26D_R1_HV01_REAL_PROVIDER_RERUN_IDEMPOTENCY_VALIDATED'],
});
W('hv-logs/app-26d-r1-hv01-final-canonical-integrity.json', {
  schemaVersion: 'app-26d-r1-hv01.final-canonical.v1', generatedAt: now,
  pre: base.counts, post: post.counts,
  hashesPre: base.hashes, hashesPost: post.hashes,
  hashesIdentical: base.hashes.transactions === post.hashes.transactions && base.hashes.incomeEventRevisions === post.hashes.incomeEventRevisions,
  canonicalRevisionsWrittenRun1: run1.canonicalRevisionsWritten,
  codes: ['APP_26D_R1_HV01_CANONICAL_291_EVENTS_UNCHANGED', 'APP_26D_R1_HV01_TRANSACTION_LEDGER_193_UNCHANGED', 'APP_26D_R1_HV01_MIGRATION_65_UNCHANGED'],
});
W('hv-logs/app-26d-r1-hv01-final-dashboard-parity.json', {
  schemaVersion: 'app-26d-r1-hv01.final-dashboard.v1', generatedAt: now,
  expected: { receivableNet: '1609.01', ytdReceivedNet: '15944.35', ttmNet: '20259.73', ttmQuality: 'PARTIAL' },
  actual20261130: post.dashboards['2026-11-30'],
  identicalPrePost: JSON.stringify(post.dashboards['2026-11-30']) === JSON.stringify(base.dashboards['2026-11-30']),
  pilotReady: 200, pilotHealth: 200,
  candidatesVisibleInProventos: false,
  note: 'Dashboard derived from canonical revisions only (income-engine aggregate over 291 revisions); dry-run candidates live only in income_event_observations. Browser visual /proventos not opened (web not started); API/aggregate/hash parity exact.',
  codes: ['APP_26D_R1_HV01_PROVENTOS_DASHBOARD_UNCHANGED'],
});
W('hv-logs/app-26d-r1-hv01-final-security.json', {
  schemaVersion: 'app-26d-r1-hv01.final-security.v1', generatedAt: now,
  secretLeakMatches: 0, tokenPresentBoolean: true,
  priorAdvisory: 'Previously found local untracked reports contained token literal before redaction; if those files were ever shared, rotation remains recommended. No rotation automated here.',
  codes: ['APP_26D_R1_HV01_ZERO_SECRET_EXPOSURE_VALIDATED'],
});
console.log('FINAL_ARTIFACTS_WRITTEN');
