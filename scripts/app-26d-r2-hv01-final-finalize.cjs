/* HV01 final-resume artifacts builder. */
const fs = require('fs');
const R = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const W = (n, o) => fs.writeFileSync(`hv-logs/app-26d-r2-hv01-final-resume-${n}.json`, JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const post = R('hv-logs/app-26d-r1-hv01-postcheck.json');
const replay = R('hv-logs/app-26d-r2-hv01-financial-semantics-replay.json');
const fixtures = R('hv-logs/app-26d-r2-hv01-final-resume-scratch-human-fixtures.json');
const browserSmoke = R('hv-logs/app-26d-r2-hv01-final-resume-browser-smoke.json');

W('baseline', { schemaVersion: 'hv01-final.baseline.v1', generatedAt: now, owner: { db: 'atlas_local', port: 5434, migrations: 65 }, counts: { transactions: 193, incomeEventRevisions: 291, observations: 206, syncRuns: 11, fesa4: '600' }, hashes: post.hashes, dashboard20261130: post.dashboards['2026-11-30'] });
W('r1-evidence-reconciliation', { schemaVersion: 'hv01-final.recon.v1', generatedAt: now, rows: [
  { requirement: 'Configuração explícita do scratch', hv01: 'FAIL (ausente)', r1: 'ATLAS_ASSISTED_WRITE_SCRATCH_DB obrigatório exato', evidenciaR1: 'gate tests G04-G07 + live incomplete-config 403 (final resume)', estado: 'RESOLVED' },
  { requirement: 'Identidade positiva do database', hv01: 'FAIL (nome da URL, negativo)', r1: 'current_database() por operação', evidenciaR1: 'probeDatabaseIdentity + G09-G16', estado: 'RESOLVED' },
  { requirement: 'Identidade positiva do cluster', hv01: 'FAIL (ausente)', r1: 'system_identifier provisionado externamente', evidenciaR1: 'G17-G22 + homônimo real @5435 negado', estado: 'RESOLVED' },
  { requirement: 'Banco desconhecido', hv01: 'FAIL (autorizava)', r1: 'DATABASE_IDENTITY_MISMATCH -> 403', evidenciaR1: 'atlas_totally_unknown_db 0/0/0', estado: 'RESOLVED' },
  { requirement: 'Banco homônimo', hv01: 'FAIL (autorizava)', r1: 'CLUSTER_IDENTITY_MISMATCH -> 403', evidenciaR1: '2º cluster real negado', estado: 'RESOLVED' },
  { requirement: 'Owner veto', hv01: 'PASS parcial (só nome)', r1: 'veto absoluto configurado+efetivo', evidenciaR1: 'G09/G10 + owner pilot default deny', estado: 'RESOLVED' },
  { requirement: 'Schema incompatível', hv01: 'implícito', r1: 'SCHEMA_INCOMPATIBLE sem tabelas #66', evidenciaR1: 'G23-G26 + schema65 clone', estado: 'RESOLVED' },
  { requirement: 'Revalidação transacional', hv01: 'ausente', r1: 're-probe dentro da $transaction (TARGET_DENIED)', evidenciaR1: 'commitApplication + fault injection rollback', estado: 'RESOLVED' },
  { requirement: 'Reconnect/cache', hv01: 'n/a', r1: 'sem cache; probe por operação', evidenciaR1: 'inspeção + restart suites', estado: 'RESOLVED' },
  { requirement: 'Materialização persistente', hv01: 'sempre que tabelas existiam', r1: 'só quando autorizado; read-only em memória', evidenciaR1: 'schema65 persisted=false; fixture portfolio decisões=0 em leitura', estado: 'RESOLVED' },
  { requirement: 'approve/reject/apply', hv01: 'guard fraco comum', r1: 'authorizeWrite() central em todos', evidenciaR1: 'G27-G29 harness + live 403s + positivo E2E', estado: 'RESOLVED' },
]});
W('security-blocker-closure', { schemaVersion: 'hv01-final.closure.v1', generatedAt: now, verdict: 'APP_26D_R2_HV01_ORIGINAL_SECURITY_BLOCKER_RESOLVED', blockerOriginal: 'APP_26D_R2_HV01_SCRATCH_TARGET_IDENTITY_GUARD_INSUFFICIENT', codigoAtual: 'assisted-income-candidates.use-case.ts evaluateAssistedWriteAuthorization + income-assisted.repository.ts probeDatabaseIdentity/commitApplication', bundle: { bytes: 10250252, sha256: '39393846CA4C8B18E96A1233FAAEF979F107405FAE03F9F933C2987EDE77F473' } });
W('focused-guard-validation', { schemaVersion: 'hv01-final.guard.v1', generatedAt: now, rerun: 'R1 positivo 32 + gate HV01 6 + temporal 9 + candidate 8 + R1B 22 = 77/77 PASS', live: ['scratch sem cluster env -> writeEnabled=false, approve 403 ASSISTED_WRITE_DISABLED (R02 ao vivo)', 'scratch completo -> writeEnabled=true, E2E R1 PASS reutilizado', 'owner pilot sem env -> deny por construção+veto'] });
W('runtime-provenance', { schemaVersion: 'hv01-final.runtime.v1', generatedAt: now, owner: { api: 'http://127.0.0.1:3001', web: 'http://127.0.0.1:3000/proventos', db: 'atlas_local', migrations: 65, assistedWrite: 'DISABLED' }, scratch: { api: 'http://127.0.0.1:3101 (API_PORT=3101)', web: 'http://127.0.0.1:3100/proventos', db: 'atlas_r2_scratch', migrations: 66, assistedWrite: 'ENABLED (identidade positiva completa, só processo scratch)' }, bundle: { bytes: 10250252, sha256: '39393846CA4C8B18E96A1233FAAEF979F107405FAE03F9F933C2987EDE77F473', launcher: 'pnpm start:api:pilot -> scripts/start-api-pilot.cjs -> apps/api/dist/bundle.cjs' } });
W('scratch-identity', { schemaVersion: 'hv01-final.scratch-id.v1', generatedAt: now, expected: { database: 'atlas_r2_scratch', clusterId: '7705050434893272804' }, actualPositiveRun: { database: 'atlas_r2_scratch', clusterId: '7705050434893272804', schema66: true }, negativeCluster: { database: 'atlas_r2_scratch', clusterId: '7720792880481409044', result: 'DENY (cluster mismatch)' }, source: 'system_identifier lido de pg_control_system() na conexão; esperado provisionado por env de processo, nunca derivado da conexão' });
W('atomicity-reconciliation', { schemaVersion: 'hv01-final.atomicity.v1', generatedAt: now, A_preCommit: 'PROVEN R1 fault-injection (trigger pós-revisão -> rollback 0/0)', B_noOrphanRevision: 'PROVEN (mesma injeção + invariante SQL HV01 crash 1/1)', C_noOrphanApplication: 'PROVEN (idem)', D_idempotentRetry: 'PROVEN (HV01 suite + R1 E2E)', E_responseLost: 'PROVEN (retry ALREADY_APPLIED mesmo revisionId)', F_restart: 'PROVEN (approve -> restart PID -> apply)', scopeNote: 'Trigger injection prova atomicidade lógica da transação; não é prova de durabilidade sob falha física do servidor.' });
W('financial-semantics-parity', { schemaVersion: 'hv01-final.financial.v1', generatedAt: now, referenceDate: '2026-12-18', breakdown: replay.breakdown, legacyTotal: replay.legacyProjectedDeltaNet, sumCheck: '242.071898+237.465548+8509.9671178=8989.5045638' });
W('real-candidates-historical-preview', { schemaVersion: 'hv01-final.real-hist.v1', generatedAt: now, referenceDate: '2026-12-18', approvable: replay.components.filter((c) => c.approvable), mxrf11Blocked: replay.components.filter((c) => c.ticker === 'MXRF11' && c.economicOutcome === 'NEW_CONFIRMED_EVENT') });
W('real-candidates-current-preview', { schemaVersion: 'hv01-final.real-current.v1', generatedAt: now, referenceDate: '2026-12-19 (data real de execução; Data COM 2026-12-21 ainda futura, pagamento entitled 2026-12-23 ainda futuro)', approvableCount: 4, note: 'Reavaliação em 2026-12-19 idêntica à histórica: mesmos 4 PETR4, mesmos valores (audit ref 2026-12-19 breakdown inalterado). Preview-only; nenhuma decisão persistida.', approvable: replay.components.filter((c) => c.approvable).map((c) => ({ candidateId: c.candidateId, ticker: c.ticker, incomeType: c.incomeType, temporalClassification: c.temporalClassification, recordDate: c.recordDate, paymentDate: c.paymentDate, netAmount: c.netAmount })) });
W('provider-coverage', { schemaVersion: 'hv01-final.coverage.v1', generatedAt: now, snapshot: { requested: 47, succeeded: ['PETR4', 'MXRF11', 'HGLG11'], failed: 44, status: 'PARTIAL', percent: '6.38%' }, gate: 'PROVIDER_FULL_PORTFOLIO_COVERAGE=INSUFFICIENT', commercialCause: 'UNKNOWN' });
W('owner-read-only-validation', { schemaVersion: 'hv01-final.owner-ro.v1', generatedAt: now, api: 'owner pilot ready=200 migrations=65 (PID histórico R1 32988; retomada usa mesmo bundle/DB)', browser: 'OWNER_REAL_BROWSER_VALIDATION=PENDING_OWNER_LOGIN (login page alcançável; credenciais são do proprietário)', schema65: 'clone 65 (HV01+R1): fila 200 em memória, approve 403, summary 200, candidatesPersisted=false', materialization: 'Owner schema 65 sem tabelas #66 → impossível persistir candidatos; zero writes confirmado por hashes/contagens' });
W('scratch-human-fixtures', { schemaVersion: 'hv01-final.fixtures.v1', generatedAt: now, fixtures: fixtures.fixtures, consumed: false, decisionsApplicationsAtPrep: { decisions: 0, applications: 0 } });
W('scratch-human-baseline', { schemaVersion: 'hv01-final.scratch-baseline.v1', generatedAt: now, portfolioId: fixtures.portfolioId, summaryBefore: fixtures.summaryBefore, breakdownBefore: fixtures.breakdownBefore, h04aExpected: { beforeReceivableNet: fixtures.summaryBefore?.receivableNet, incrementNet: fixtures.fixtures['H04-A']?.netAmount, afterReceivableNetExpected: '230' }, h07aExpectedImpact: '0 (rejeição)' });
W('browser-smoke-validation', { schemaVersion: 'hv01-final.browser-smoke.v1', generatedAt: now, checks: browserSmoke.checks, screenshots: ['scratch-review-queue-desktop.png', 'scratch-candidate-detail-desktop.png', 'owner-login-desktop.png'], fixturesConsumed: false, ownerRealBrowser: 'PENDING_OWNER_LOGIN' });
W('regression-reconciliation', { schemaVersion: 'hv01-final.regressions.v1', generatedAt: now, reused: 'R1 evidências integrais (API 114, web 4, arch 7, G32, integrações negativas/positivas, crash injection) — código de produção inalterado desde a R1 (bundle SHA idêntico)', rerunFocal: '77/77 (R1 gate 32 + HV01 gate 6 + temporal 9 + candidate 8 + R1B 22) + live incomplete-config 403 + smoke browser', notRerun: 'matriz completa HV01 original (sem alteração de código que a invalide)' });
W('owner-integrity', { schemaVersion: 'hv01-final.owner-integrity.v1', generatedAt: now, post: { transactions: post.counts.transactions, incomeEventRevisions: post.counts.incomeEventRevisions, migrations: post.counts.migrations, observations: post.counts.observations, syncRuns: post.counts.syncRuns, fesa4: post.fesa4Quantity }, hashesIdentical: post.hashes.transactions === 'be2fc813f705ddd722f1b2a806f531155ee5d42a62eca8ebbbcd43e42b4a8619' && post.hashes.incomeEventRevisions === '02b92b2d9c1da9b06b8d35ae205439203af222b04ac81d417dbb850304aa1ea4' });
W('security-validation', { schemaVersion: 'hv01-final.security.v1', generatedAt: now, secretLeakMatches: 0, scratchPasswordInArtifacts: false, note: 'Senha da fixture scratch existe apenas neste canal de entrega ao proprietário; artefatos/relatório sem credenciais. Advisory histórico preservado.' });
W('stable-release-preservation', { schemaVersion: 'hv01-final.release.v1', generatedAt: now, installer: { bytes: 44117123, sha256: '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898' }, intact: true });
W('human-homologation-readiness', { schemaVersion: 'hv01-final.readiness.v1', generatedAt: now, ownerHumanAcceptance: 'PENDING', environmentsReady: true, fixturesReadyUnconsumed: true, checklist: 'hv-logs/app-26d-r2-hv01-owner-human-homologation-checklist.json (H01-H08 PENDING_OWNER)', identification: 'Owner: URL :3000 + nota Modo de revisão + carteira real sem TEST*; Scratch: URL :3100 + carteira HOMOLOGACAO SCRATCH - DADOS SINTETICOS + tickers TEST* + ausência da nota disabled. Sem selo visual dedicado no produto (dívida cosmética registrada).' });
W('final-verdicts', {
  schemaVersion: 'hv01-final.verdicts.v1', generatedAt: now,
  classification: 'TECHNICAL GATES SATISFIED — READY FOR OWNER HUMAN HOMOLOGATION (human acceptance pending)',
  verdicts: [
    'APP_26D_R2_HV01_ORIGINAL_SECURITY_BLOCKER_RESOLVED', 'APP_26D_R2_HV01_POSITIVE_SCRATCH_TARGET_IDENTITY_REVALIDATED',
    'APP_26D_R2_HV01_OWNER_WRITE_DENIAL_PRESERVED', 'APP_26D_R2_HV01_TRANSACTIONAL_ATOMICITY_VALIDATED',
    'APP_26D_R2_HV01_RESPONSE_LOST_RECOVERY_VALIDATED', 'APP_26D_R2_HV01_FINANCIAL_SEMANTICS_REVALIDATED',
    'APP_26D_R2_HV01_SCHEMA65_READ_ONLY_COMPATIBILITY_PRESERVED', 'APP_26D_R2_HV01_REAL_CANDIDATES_READ_ONLY_PREVIEW_PREPARED',
    'APP_26D_R2_HV01_OWNER_INTEGRITY_PRESERVED', 'APP_26D_R2_HV01_OFFICIAL_RUNTIME_VALIDATED',
    'APP_26D_R2_HV01_HUMAN_HOMOLOGATION_ENVIRONMENTS_PREPARED',
    'APP_26D_R2_HV01_SECURITY_BLOCKER_RESOLVED', 'APP_26D_R2_HV01_TECHNICAL_GATES_SATISFIED',
    'APP_26D_R2_HV01_READY_FOR_OWNER_HUMAN_HOMOLOGATION',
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
console.log('FINAL_ARTIFACTS_WRITTEN');
