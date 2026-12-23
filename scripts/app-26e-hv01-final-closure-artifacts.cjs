/* APP-26E-HV01 FINAL CLOSURE artifacts (checkpoint PENDING — no owner manifestation in session). */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26e-hv01-closure-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;

W('owner-acceptance', { schemaVersion: 'app-26e-hv01.closure.acceptance.v1', generatedAt: now,
  explicitOwnerManifestationAvailable: false,
  basis: 'Nesta sessão exploratória o proprietário forneceu prompts de fase e, anteriormente, inspeção visual comunicada do candidato R2 (6 capturas). Não há relato de execução pessoal de H04-A/H07-A nem aceitação funcional explícita. O envio do prompt de encerramento, por si só, não constitui aprovação (spec §5).',
  visualInspection: { evidence: 'AVAILABLE (comunicada)', assistantAssessment: 'SATISFACTORY', additionalRefinementRequired: 'NO' },
  operationsByOwner: { historyExport: 'NOT_REPORTED', reviewDetail: 'NOT_REPORTED', h04Application: 'NOT_EXECUTED', h07Rejection: 'NOT_EXECUTED' },
  OWNER_HUMAN_ACCEPTANCE: 'PENDING' });

W('scratch-baseline-reconciliation', { schemaVersion: 'app-26e-hv01.closure.scratch-baseline.v1', generatedAt: now,
  portfolio: '00000000-0000-4000-8000-000000000002 (scratch homologation, atlas_r2_scratch)',
  measuredNow: { receivableNet: '155', datedCount: 3, unknownPaymentDateCount: 1, unknownNet: '25' },
  originOfPlus25: {
    event: 'TESTFI2 ENTITLED net 25 (identity INC:a06b42b545440244f68b405464ebe36c)',
    decision: { id: '18fee916-febc-4ba9-8930-a9c6003c6dda', type: 'APPROVED', idempotencyKey: 'desktop-smoke-approve-s04', at: '2026-12-18T22:51:11.178-03', actor: '00000000-0000-4000-8000-000000000001 (local-owner sintético no scratch)' },
    application: { id: '226907d4-c3f2-48f6-ae44-9dc95d25b83e', status: 'APPLIED', idempotencyKey: 'desktop-smoke-apply-s04', revisionId: '20d3eba5-4213-4b8c-bbb0-61c1527c0c22', at: '2026-12-18T22:51:11.241-03' },
    revisionCreatedAt: '2026-12-18T22:51:11.236-03',
    phase: 'APP-26E desktop smoke (S04 não reservada, executado por automação na integração desktop)',
    reconciliation: '130.00 (baseline pré-smoke nos relatórios 26D-R2-HV01/R1) + 25.00 (smoke S04) = 155.00 medido. Sem contaminação entre carteiras; sem alteração de fixtures reservadas.',
  },
  expectedAfterPersonalH04A: '155 + 100 = 255 BRL',
  discrepancyNote: 'Relatórios anteriores descreviam o smoke como carteira técnica separada; a auditoria persistida prova que ocorreu na própria carteira de homologação …002 via desktop scratch. Registrado como baseline atualizado legítimo; nenhuma restauração silenciosa.' });

W('h04-application', { schemaVersion: 'app-26e-hv01.closure.h04.v1', generatedAt: now, H04_OWNER_EXECUTION: 'PENDING',
  fixture: { ticker: 'TESTFII11', temporal: 'ENTITLED_FUTURE_PAYMENT', net: '100', approvable: true, applicationStatus: null, latestDecision: null },
  verifiedLive: 'GET /income-candidates (scratch pilot, identidade positiva) — fixture íntegra e não consumida',
  expectedWhenOwnerExecutes: 'decisão APPROVED + aplicação APPLIED + exatamente 1 revisão de R$ 100,00; receivable 155 -> 255; transactions inalteradas' });

W('h07-rejection', { schemaVersion: 'app-26e-hv01.closure.h07.v1', generatedAt: now, H07_OWNER_EXECUTION: 'PENDING',
  fixture: { ticker: 'TESTSTK3', temporal: 'FUTURE_RECORD_DATE', candidateType: 'NEW_CONFIRMED_EVENT', net: '300', approvable: true, applicationStatus: null, latestDecision: null, note: 'Observação INVALID_PROVIDER_EVENT separada (net null) coexiste para o mesmo ticker; a fixture rejeitável é a anunciada aprovável.' },
  expectedWhenOwnerExecutes: 'decisão REJECTED auditável; nenhuma revisão/transação; saldo inalterado (255 se após H04-A)' });

W('h01-h08-reconciliation', { schemaVersion: 'app-26e-hv01.closure.h-gates.v1', generatedAt: now, gates: [
  { id: 'H01', status: 'TECHNICALLY_VALIDATED', evidence: 'Dashboard Owner reconciliado ao vivo + inspeção visual comunicada' },
  { id: 'H02', status: 'TECHNICALLY_VALIDATED', evidence: 'Cobertura 3/47 exercitada; banner/texto conferidos' },
  { id: 'H03', status: 'TECHNICALLY_VALIDATED', evidence: 'Prévia real somente-leitura exercitada no desktop' },
  { id: 'H04', status: 'PENDING_OWNER', evidence: 'Fixture preservada; aguarda aplicação pessoal (esperado 155->255)' },
  { id: 'H05', status: 'TECHNICALLY_VALIDATED', evidence: 'TESTCNF3 SOURCE_CONFLICT bloqueado verificado ao vivo' },
  { id: 'H06', status: 'TECHNICALLY_VALIDATED', evidence: 'TESTFII11 past-due 95 bloqueado; MXRF11 real bloqueado' },
  { id: 'H07', status: 'PENDING_OWNER', evidence: 'Fixture TESTSTK3 preservada; aguarda rejeição pessoal' },
  { id: 'H08', status: 'PENDING_OWNER', evidence: 'Aceitação geral ainda não manifestada' },
], originalChecklistPreserved: 'hv-logs/app-26d-r2-hv01-owner-human-homologation-checklist.json' });

W('owner-preservation', { schemaVersion: 'app-26e-hv01.closure.owner.v1', generatedAt: now, database: 'atlas_local', port: 5434, migrations: 65, counts: { transactions: 193, incomeEventRevisions: 291, incomeEventObservations: 206, incomeProviderSyncRuns: 11, fesa4Quantity: '600' }, hashesIdentical: true, decisions: { approvals: 0, rejections: 0, applications: 0 }, newProviderCalls: 0, ownerMigrations: 0 });

W('stable-integrity', { schemaVersion: 'app-26e-hv01.closure.stable.v1', generatedAt: now, installer: { bytes: size('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), sha256: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe'), matchExpected: sha('release/0.4.0/Atlas_0.4.0_x64-setup.exe') === '5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898' }, officialUntouched: true, candidates: { ownerSha256: sha('release/app-26e-hv01-r2-owner-candidate/Atlas-Proventos-HV01-R2.exe'), scratchSha256: sha('release/app-26e-hv01-r2-scratch-candidate/Atlas-Proventos-HV01-R2-SCRATCH.exe') } });

W('accepted-debts', { schemaVersion: 'app-26e-hv01.closure.debts.v1', generatedAt: now, debts: [
  { id: 'INCOME_REVIEW_SEGMENT_TEMPORAL_DIMENSION_LABEL_CLARITY', classification: 'NON_BLOCKING_UX_DEBT', acceptedByOwner: 'NOT_YET (aguarda manifestação)', impact: 'Baixo: contadores corretos; apenas a transversalidade de Anunciados não é explicada na UI', futurePhase: 'APP-26F (clareza de nomenclatura da fila) ou ajuste focal futuro autorizado' },
  { id: 'XLSX_DOWNLOAD_NO_SAVE_DIALOG', classification: 'NON_BLOCKING_UX_DEBT', impact: 'Baixo: WebView2 salva direto em Downloads', futurePhase: 'APP-27 (release) se diálogo for desejado' },
  { id: 'XP_B3_GROSS_NON_DISCRIMINATION', classification: 'DOCUMENTED_SEMANTICS', impact: 'Apresentação honesta já aplicada; persistência intacta', futurePhase: 'importação autorizada futura (append-only)' },
] });

W('final-classification', { schemaVersion: 'app-26e-hv01.closure.classification.v1', generatedAt: now,
  state: 'PENDING',
  verdicts: ['APP_26E_HV01_FINAL_READY_FOR_OWNER_ACCEPTANCE'],
  notDeclared: ['APP_26E_HV01_FINAL_HUMAN_VALIDATION_COMPLETE', 'APP_26E_DESKTOP_INCOME_HUMAN_VALIDATED', 'APP_26E_DESKTOP_INCOME_INTEGRATION_COMPLETE', 'APP_26E_READY_FOR_APP_26F_INCOME_ANALYTICS', 'APP_26D_R2_HUMAN_VALIDATED', 'APP_26D_R2_COMPLETE', 'NEW_STABLE_RELEASE_READY'],
  blocker: null,
  pendingOwnerActions: ['Operação 1 Histórico+XLSX', 'Operação 2 Revisão modal', 'H04-A 155->255', 'H07-A rejeição', 'Aceitação da dívida de nomenclatura (Classe B) ou pedido de ajuste'],
  flags: { OWNER_HUMAN_ACCEPTANCE: 'PENDING', OWNER_ASSISTED_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_MIGRATION_66_AUTHORIZATION: 'NOT_GRANTED', OWNER_FINANCIAL_WRITE: 'NOT_EXECUTED', AUTO_WRITE: 'DISABLED', PROVIDER_FULL_PORTFOLIO_COVERAGE: 'INSUFFICIENT', STABLE_INSTALLATION_REPLACEMENT: 'NOT_AUTHORIZED', APP_26F_IMPLEMENTATION: 'NOT_STARTED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });

console.log('CLOSURE_ARTIFACTS_WRITTEN');
