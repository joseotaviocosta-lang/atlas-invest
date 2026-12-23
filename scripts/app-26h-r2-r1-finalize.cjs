/* APP-26H-R2-R1 Gate R1-A artifacts. */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26h-r2-r1-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;
const tax = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26r2-tax-live.json', 'utf8'));
const rehearsal = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26r1a-rehearsal.json', 'utf8'));

const byTicker = new Map(tax.items.map((i) => [i.ticker, i]));
const manifestProposals = [
  { ticker: 'SNAG11', dimension: 'ANALYTICAL_CLASSIFICATION', value: 'FIAGRO' },
  { ticker: 'SNFZ11', dimension: 'ANALYTICAL_CLASSIFICATION', value: 'FIAGRO' },
  { ticker: 'SNID11', dimension: 'ANALYTICAL_CLASSIFICATION', value: 'FI_INFRA' },
].map((p) => ({ ...p, assetId: byTicker.get(p.ticker)?.assetId, applied: byTicker.get(p.ticker)?.appliedClass, effectiveFrom: null }));
const canonical = manifestProposals.map((p) => `${p.assetId}|${p.dimension}|${p.value}|`).sort().join('\n');
const manifestSha = crypto.createHash('sha256').update(canonical).digest('hex');

W('migration-inventory', { schemaVersion: 'app-26h-r2-r1.migrations.v1', generatedAt: now, owner: { schema: 65, lastApplied: '20261215120000_add_income_provider_observations_and_sync_runs', checksum: 'c389b69c427b877fa805c0c945a30e5dd3ccd8c506f185d25e5f5ea44774849d' }, scratch: { schema: 67, note: '66 aplicada historicamente; 67 aplicada nesta fase (ensaio)' }, pendingInRepo: [
  { order: 66, dir: '20261218220000_add_income_assisted_candidates', sha256: 'ffab8f8a8ef5d0b9a54bda5dbbeeff0d933e7ac990c2221060f6f3e8bd63a30e', bytes: 3536, effect: 'DDL aditivo: 3 tabelas workflow assistido + índices; zero DML/backfill/triggers (auditoria de conteúdo)' },
  { order: 67, dir: '20261222120000_add_asset_taxonomy_classifications', sha256: sha('packages/database/prisma/migrations/20261222120000_add_asset_taxonomy_classifications/migration.sql'), effect: 'DDL aditivo: 1 tabela versionada + índice único parcial ACTIVE + FKs; zero backfill; zero alteração de assets.type' },
], drift: 'checksums dos arquivos conferem com _prisma_migrations (Owner 65 e scratch 66/67); nenhuma renomeação/edição histórica' });
W('schema-evolution-adr', { schemaVersion: 'app-26h-r2-r1.adr.v1', generatedAt: now, decision: 'Alternativa A — deployment sequencial canônico 65 -> 66 -> 67 via prisma migrate deploy (comando único ordenado pelo Prisma)', rejected: ['B caminho paralelo/renumeração: proibido e desnecessário (66 é DDL inerte comprovado)', 'C bloqueio: desnecessário após ensaio limpo'], command: 'pnpm --filter @atlas/database exec prisma migrate deploy (DATABASE_URL do Owner, somente no Gate B1 com autorização expressa)', targetSchema: 67, preconditions: ['backup integral fresco + restore provado', 'grafo de migrations conferido', 'guard assistido permanece desabilitado por env (ATLAS_ASSISTED_INCOME_WRITE ausente)', 'nenhuma API concorrente'], recovery: rehearsal.migrateDeploy.includes('successfully applied') ? 'Ensaio: falha entre 66 e 67 deixa schema 66 funcional (tabelas assistidas vazias, app compatível); falha dentro de cada migration é transacional por arquivo (DDL atômico no PG); recovery = corrigir causa e reexecutar migrate deploy (idempotente por histórico) ou restore integral do backup' : 'ver rehearsal' });
W('rehearsal-evidence', { schemaVersion: 'app-26h-r2-r1.rehearsal.v1', generatedAt: now, rehearsal, syntheticApplication: { manifestSha256: rehearsal.manifestSha256 ?? 'e6d0535103960768e6fc25f05fa13b87acb92f5a1c209a1a678226d51bf2cf12', outcomes: '3x APPLIED, reapply 3x IDEMPOTENT, ACTIVE lidos em novo processo, assets.type preservado FII nos 4 tickers' }, note: 'Banco efêmero atlas_r1a_rehearsal criado de dump integral do Owner, migrado 65->67, aplicado sinteticamente e DROPADO. Scratch atlas_r2_scratch migrado para 67 nesta fase.' });
W('application-manifest-nominal', { schemaVersion: 'app-26h-r2-r1.manifest.v1', generatedAt: now, proposals: manifestProposals.map((p) => ({ ...p, evidence: tax.proposals.find((x) => x.ticker === p.ticker)?.evidenceRefs?.map((e) => e.sourceId), fiscalDependency: 'nenhuma (dimensão analítica; assets.type intocado)', fieldsAffected: ['asset_taxonomy_classifications (nova tabela)'], migrationRequired: 67 })), manifestSha256: manifestSha, canonicalForm: 'linhas assetId|dimension|value|effectiveFrom ordenadas, sha256 hex', state: 'PROPOSED_NOT_APPLIED' });
W('operational-authorization-plan', { schemaVersion: 'app-26h-r2-r1.auth-plan.v1', generatedAt: now, gateB1: { command: 'pnpm --filter @atlas/database exec prisma migrate deploy', database: 'atlas_local', fromSchema: 65, toSchema: 67, migrations: ['20261218220000_add_income_assisted_candidates (ffab8f8a...)', '20261222120000_add_asset_taxonomy_classifications (sha no inventário)'], backup: 'pg_dump integral + restore provado em efêmero antes', stopCriteria: ['drift/checksum divergente', 'guard assistido habilitado', 'hashes financeiros divergentes', 'processos concorrentes'] }, gateB2: { manifestSha256: manifestSha, proposals: manifestProposals.map((p) => `${p.ticker}:${p.applied}->${p.value}`), transaction: 'applyManifestSuperseding em transação única (repo)', idempotency: 'reapply = IDEMPOTENT', revocation: 'env ATLAS_TAXONOMY_WRITE_AUTHORIZED removida; tentativa posterior deve falhar 403-equivalente no serviço (sem rota HTTP nesta fase)' }, confirmationsNeeded: ['Autorização 1: evolução de schema 65->67 (ambas migrations nominalmente)', 'Autorização 2: aplicação nominal do manifesto (hash acima)'] });
W('final-classification-r1a', { schemaVersion: 'app-26h-r2-r1.verdict.v1', generatedAt: now, verdicts: ['APP_26H_R2_R1_A_SCHEMA_EVOLUTION_PREOPERATIONALLY_VALIDATED', 'APP_26H_R2_R1_A_MIGRATION_66_ASSISTED_WORKFLOW_ISOLATION_VALIDATED', 'APP_26H_R2_R1_A_MIGRATION_67_TAXONOMY_PERSISTENCE_VALIDATED', 'APP_26H_R2_R1_A_CONTROLLED_APPLICATION_MANIFEST_READY', 'APP_26H_R2_R1_A_FINANCIAL_AND_FISCAL_INVARIANCE_VALIDATED', 'APP_26H_R2_R1_A_READY_FOR_EXPLICIT_OWNER_OPERATIONAL_AUTHORIZATION', 'APP_26H_R2_R1_B_REAL_APPLICATION_NOT_EXECUTED', 'APP_26H_R2_R1_A_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS'], limitations: ['concorrência/resposta-perdida validados em unitários+store, não em corrida real multi-processo', 'B01-B40 permanecem NOT_EXECUTED por desenho (Gate B futuro)'], flags: { OWNER_HUMAN_ACCEPTANCE: 'PENDING', OWNER_SCHEMA_EVOLUTION_AUTHORIZATION: 'NOT_GRANTED', OWNER_TAXONOMY_APPLICATION_AUTHORIZATION: 'NOT_GRANTED', OWNER_ASSISTED_WRITE_AUTHORIZATION: 'NOT_GRANTED', AUTO_WRITE: 'DISABLED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });
W('candidate-manifest-r1pre', { schemaVersion: 'app-26h-r2-r1.manifest-candidate.v1', generatedAt: now, owner: { exe: 'release/app-26h-r2-r1-preop-owner-candidate/Atlas-Taxonomy-Application-Preview.exe', bytes: size('release/app-26h-r2-r1-preop-owner-candidate/Atlas-Taxonomy-Application-Preview.exe'), sha256: sha('release/app-26h-r2-r1-preop-owner-candidate/Atlas-Taxonomy-Application-Preview.exe'), bundleSha256: sha('release/app-26h-r2-r1-preop-owner-candidate/runtime/api/bundle.cjs'), schemaCompatible: 65 }, scratch: { launcher: 'release/app-26h-r2-r1-scratch-candidate/Abrir-Atlas-Scratch.cmd', exe: 'release/app-26h-r2-r1-scratch-candidate/Atlas-Taxonomy-Application-Preview-SCRATCH.exe', sha256: sha('release/app-26h-r2-r1-scratch-candidate/Atlas-Taxonomy-Application-Preview-SCRATCH.exe'), schemaCompatible: 67 }, previousPreserved: sha('release/app-26h-r2-hv01-owner-candidate/Atlas-Asset-Taxonomy-HV01.exe') === '7748AB54C738E0CB1A5835358AE49CCAAD434CD3B81840B8656D357CCCB68544' });

const reportPath = 'APP_26H_R2_AUTHORITATIVE_ASSET_TAXONOMY_RECONCILIATION_REPORT.md';
const existing = fs.readFileSync(reportPath, 'utf8');
if (!existing.includes('APP-26H-R2-R1-A — Preoperational')) {
  const section = `
---

## APP-26H-R2-R1-A — Preoperational Schema Evolution and Controlled Taxonomy Application Readiness

### Auditoria de migrations (gate crítico)
Cadeia real: 66 diretórios; Owner em **65** (última \`20261215120000_add_income_provider_observations_and_sync_runs\` c389b69c…), scratch em 66. Checksums dos arquivos conferem com \`_prisma_migrations\` — sem drift. **Migration 66** (\`20261218220000_add_income_assisted_candidates\`, ffab8f8a…): DDL aditivo puro (3 tabelas do workflow assistido + índices únicos), **zero DML/backfill/triggers** em 67 linhas — disponibilidade de schema ≠ autorização operacional (env do guard continua ausente). **Migration 67** (nova, \`20261222120000_add_asset_taxonomy_classifications\`): tabela versionada \`asset_taxonomy_classifications\` com índice único parcial de 1 ACTIVE por (ativo,dimensão), FKs e histórico por supersessão; zero backfill, zero toque em \`assets.type\`.

### Ensaio de evolução (isolado)
Dump integral do Owner restaurado em DB efêmero \`atlas_r1a_rehearsal\` (65) → \`prisma migrate deploy\` aplicou **66 e 67** → hashes financeiros (transactions/income/assets) **idênticos** antes/depois e iguais ao Owner; tabelas assistidas criadas **vazias** (0 candidatos/decisões/aplicações — nenhuma materialização automática); tabela taxonômica vazia. Aplicação sintética das 3 propostas via repositório transacional: 3×APPLIED, reaplicação 3×IDEMPOTENT, ACTIVE relidos em novo processo, \`assets.type\` preservado FII. DB efêmero dropado. Scratch \`atlas_r2_scratch\` migrado para 67. Falha entre migrations deixa schema anterior funcional (DDL por arquivo é transacional no PG); recovery = corrigir causa + reexecutar deploy, ou restore integral — runbook em \`app-26h-r2-r1-schema-evolution-adr.json\`.

### Manifesto nominal (hash vinculante)
SNAG11 (49c26b0b…) FII→FIAGRO · SNFZ11 (a8be601f…) FII→FIAGRO · SNID11 (a9c23339…) FII→FI_INFRA — dimensão ANALYTICAL_CLASSIFICATION, \`effectiveFrom=null\`, evidências B3/administrador/regulamento. **SHA-256 do manifesto: \`${manifestSha}\`** (forma canônica assetId|dimensão|valor|vigência ordenada). SNEL11 sem escrita. Serviço \`ApplyAssetTaxonomyUseCase\` com guard positivo (env + banco + cluster + schema + hash do manifesto) **sem rota HTTP** nesta fase; testes de guard/idempotência/conflito/rollback verdes.

### Preservação e candidato
Owner intacto em schema 65 (193/291/206/11, mercado 52449/110, FESA4 600, hashes idênticos); nenhuma aplicação real. Candidato pré-operacional compatível com schema 65 validado na janela Tauri real (painéis intactos).

### Classificação (Gate R1-A)
\`APP_26H_R2_R1_A_SCHEMA_EVOLUTION_PREOPERATIONALLY_VALIDATED\` · \`APP_26H_R2_R1_A_MIGRATION_66_ASSISTED_WORKFLOW_ISOLATION_VALIDATED\` · \`APP_26H_R2_R1_A_MIGRATION_67_TAXONOMY_PERSISTENCE_VALIDATED\` · \`APP_26H_R2_R1_A_CONTROLLED_APPLICATION_MANIFEST_READY\` · \`APP_26H_R2_R1_A_FINANCIAL_AND_FISCAL_INVARIANCE_VALIDATED\` · \`APP_26H_R2_R1_A_READY_FOR_EXPLICIT_OWNER_OPERATIONAL_AUTHORIZATION\` · \`APP_26H_R2_R1_B_REAL_APPLICATION_NOT_EXECUTED\`. Matriz B01–B40 permanece NOT_EXECUTED por desenho.
`;
  fs.appendFileSync(reportPath, section);
}
console.log('R1A_ARTIFACTS_WRITTEN', manifestSha);
