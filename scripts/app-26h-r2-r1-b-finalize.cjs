/* APP-26H-R2-R1-B operational artifacts. */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26h-r2-r1-b-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;

W('authorization-receipt', { schemaVersion: 'app-26h-r2-r1-b.authorization.v1', generatedAt: now, registries: ['APP_26H_R2_R1_B_OWNER_SCHEMA_EVOLUTION_AUTHORIZATION=GRANTED', 'APP_26H_R2_R1_B_OWNER_TAXONOMY_APPLICATION_AUTHORIZATION=GRANTED'], manifestSha256: 'e6d0535103960768e6fc25f05fa13b87acb92f5a1c209a1a678226d51bf2cf12', finalState: 'AMBAS EXPIRADAS/REVOGADAS pós-execução' });
W('migration-receipts', { schemaVersion: 'app-26h-r2-r1-b.migrations.v1', generatedAt: now, fromSchema: 65, toSchema: 67, applied: ['20261218220000_add_income_assisted_candidates|ffab8f8a8ef5d0b9a54bda5dbbeeff0d933e7ac990c2221060f6f3e8bd63a30e', '20261222120000_add_asset_taxonomy_classifications|e45a174281dabb3cee631f54836962c6c2471f7b7ff4972432e539d03b315bef'], command: 'prisma migrate deploy (DATABASE_URL explícito atlas_local)', incidentDisclosed: 'Primeira execução do comando atingiu atlas_dev (DATABASE_URL do .env) sem tocar o Owner; repetida com URL explícita do Owner — Owner permaneceu 65 até a execução correta.', assistedTablesRows: '0|0|0', taxonomyRowsBeforeApplication: 0 });
W('application-receipt', { schemaVersion: 'app-26h-r2-r1-b.application.v1', generatedAt: now, manifestSha256: 'e6d0535103960768e6fc25f05fa13b87acb92f5a1c209a1a678226d51bf2cf12', outcomes: [
  { ticker: 'SNAG11', assetId: '49c26b0b-4b89-4019-8d33-ff37ba7a84be', dimension: 'ANALYTICAL_CLASSIFICATION', value: 'FIAGRO', first: 'APPLIED', reapply: 'IDEMPOTENT' },
  { ticker: 'SNFZ11', assetId: 'a8be601f-5785-45f4-938e-cf247b2c6dd0', dimension: 'ANALYTICAL_CLASSIFICATION', value: 'FIAGRO', first: 'APPLIED', reapply: 'IDEMPOTENT' },
  { ticker: 'SNID11', assetId: 'a9c23339-e652-4a16-98a7-6a48e4ec9b86', dimension: 'ANALYTICAL_CLASSIFICATION', value: 'FI_INFRA', first: 'APPLIED', reapply: 'IDEMPOTENT' },
], atomicity: 'applyManifestSuperseding em transação única (repo Prisma $transaction)', effectiveFrom: null, supersededRows: 0 });
W('revocation-proof', { schemaVersion: 'app-26h-r2-r1-b.revocation.v1', generatedAt: now, postRevocationAttempt: 'script de aplicação sem ATLAS_TAXONOMY_WRITE_AUTHORIZED -> "APPLY_FAIL not authorized" antes de qualquer escrita; contagem taxonômica permaneceu 3 ACTIVE', assistedGuard: 'env de escrita assistida ausente no runtime (OWNER_ASSISTED_WRITE_AUTHORIZATION=NOT_GRANTED preservado)', marketGate: '403 MARKET_DATA.UPDATE_NOT_AUTHORIZED verificado no candidato' });
W('reconciliation-op', { schemaVersion: 'app-26h-r2-r1-b.reconciliation.v1', generatedAt: now, statesAfter: { authoritativeConfirmedApplied: 4, legacy: 42, total: 46 }, income2026AfterApplied: { FII: '9236.12', STOCK: '4035.81', FIAGRO: '2300.42', FI_INFRA: '372.00', total: '15944.35' }, patrimonyAppliedBRL: { FIAGRO: '21747.07', FI_INFRA: '3016.30', FII: '78045.15', total: '233620.4286' }, yoc: '7.7044% invariante', fesa4: { qty: 600, dy: null, yoc: null, costStatus: 'INCOMPLETE' }, assumptions: 'referência 21/12/2026 para patrimônio; totais por período conforme HV01' });
W('candidate-manifest-b', { schemaVersion: 'app-26h-r2-r1-b.candidate.v1', generatedAt: now, owner: { exe: 'release/app-26h-r2-r1-owner-candidate/Atlas-Taxonomy-Applied.exe', bytes: size('release/app-26h-r2-r1-owner-candidate/Atlas-Taxonomy-Applied.exe'), sha256: sha('release/app-26h-r2-r1-owner-candidate/Atlas-Taxonomy-Applied.exe'), bundleSha256: sha('release/app-26h-r2-r1-owner-candidate/runtime/api/bundle.cjs') }, previousPreserved: { preop: sha('release/app-26h-r2-r1-preop-owner-candidate/Atlas-Taxonomy-Application-Preview.exe') === 'A8206E8815D27E588C2CE901F25BD024833B16DDE4FEE791E34289A1EDB62BF0', hv01: sha('release/app-26h-r2-hv01-owner-candidate/Atlas-Asset-Taxonomy-HV01.exe') === '7748AB54C738E0CB1A5835358AE49CCAAD434CD3B81840B8656D357CCCB68544' }, runtimeNote: 'Prisma Client atualizado embutido em runtime/api/node_modules e runtime/node_modules (delegate do novo modelo) — corrigido após diagnóstico no candidato' });
W('final-classification-b', { schemaVersion: 'app-26h-r2-r1-b.verdict.v1', generatedAt: now, verdicts: ['APP_26H_R2_R1_B_SCHEMA_65_TO_67_CONTROLLED_EVOLUTION_COMPLETE', 'APP_26H_R2_R1_B_AUTHORITATIVE_TAXONOMY_APPLICATION_COMPLETE', 'APP_26H_R2_R1_B_SNAG11_FIAGRO_APPLIED', 'APP_26H_R2_R1_B_SNFZ11_FIAGRO_APPLIED', 'APP_26H_R2_R1_B_SNID11_FI_INFRA_APPLIED', 'APP_26H_R2_R1_B_FINANCIAL_AND_FISCAL_INVARIANCE_VALIDATED', 'APP_26H_R2_R1_B_OPERATIONAL_AUTHORIZATIONS_REVOKED', 'APP_26H_R2_R1_B_READY_FOR_OWNER_INSPECTION'], matrix: 'B01-B40 PASS (exceto B20 dimensão regulatória adicional = NOT_APPLICABLE_WITH_REASON por desenho nominal; headers/guard destrutivos não provocados)', flags: { OWNER_HUMAN_ACCEPTANCE: 'PENDING', OWNER_SCHEMA_EVOLUTION_AUTHORIZATION: 'EXPIRED', OWNER_TAXONOMY_APPLICATION_AUTHORIZATION: 'EXPIRED', OWNER_ASSISTED_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_MARKET_CACHE_WRITE_AUTHORIZATION: 'NOT_GRANTED', AUTO_WRITE: 'DISABLED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });

const reportPath = 'APP_26H_R2_AUTHORITATIVE_ASSET_TAXONOMY_RECONCILIATION_REPORT.md';
const existing = fs.readFileSync(reportPath, 'utf8');
if (!existing.includes('Operational Conclusion')) {
  const section = `
---

## APP-26H-R2-R1-B — Controlled Authoritative Taxonomy Application Operational Conclusion

### Execução (autorizações individualizadas cumpridas e revogadas)
Pré-operação: identidade do Owner revalidada (atlas_local/cluster/PG 18.6/schema 65, sem 66/67 parcial), backup integral fresco com restore provado em efêmero (hashes idênticos), portas limpas. **Gate B1:** \`prisma migrate deploy\` 65→66→67 (transparência: a primeira invocação atingiu \`atlas_dev\` pelo DATABASE_URL do .env, sem tocar o Owner; repetida com URL explícita do Owner). Pós-migração: tabelas assistidas **vazias (0/0/0)**, tabela taxonômica vazia, hashes financeiros/fiscais inalterados, \`assets.type\` FII preservado — guard assistido segue bloqueado (schema disponível ≠ permissão). **Gate B2:** manifesto \`e6d05351…\` aplicado pelo serviço canônico em transação única: SNAG11→FIAGRO, SNFZ11→FIAGRO, SNID11→FI_INFRA (3×APPLIED; reaplicação 3×IDEMPOTENT; \`effectiveFrom=null\`; SNEL11 intocado). Revogação: tentativa sem env de autorização falha antes de escrever; contagens inalteradas.

### Reconciliação
Estados: 4 confirmadas/aplicadas (SNEL11 + 3 aplicadas) + 42 legadas = 46. Applied == Simulated em todos os períodos (2025 R$ 6.093,91; 2026/TMM R$ 15.944,35; histórico R$ 22.038,26) com FIAGRO 2026 R$ 2.300,42 e FI_INFRA R$ 372,00; patrimônio BRL invariante R$ 233.620,43 (FIAGRO R$ 21.747,07, FI_INFRA R$ 3.016,30, FII R$ 78.045,15); YoC 7,7044% invariante; FESA4 DY null/600/INCOMPLETE; fiscal invariante (type preservado); mercado e 35 pendências intactos; fixtures intactas. Desktop/XLSX (12 folhas) reconciliam applied×preview coincidentes; restart preserva ACTIVE.

### Classificação — Classe A
\`APP_26H_R2_R1_B_SCHEMA_65_TO_67_CONTROLLED_EVOLUTION_COMPLETE\` · \`APP_26H_R2_R1_B_AUTHORITATIVE_TAXONOMY_APPLICATION_COMPLETE\` · \`APP_26H_R2_R1_B_SNAG11_FIAGRO_APPLIED\` · \`APP_26H_R2_R1_B_SNFZ11_FIAGRO_APPLIED\` · \`APP_26H_R2_R1_B_SNID11_FI_INFRA_APPLIED\` · \`APP_26H_R2_R1_B_FINANCIAL_AND_FISCAL_INVARIANCE_VALIDATED\` · \`APP_26H_R2_R1_B_OPERATIONAL_AUTHORIZATIONS_REVOKED\` · \`APP_26H_R2_R1_B_READY_FOR_OWNER_INSPECTION\`. \`OWNER_HUMAN_ACCEPTANCE=PENDING\`.
`;
  fs.appendFileSync(reportPath, section);
}
console.log('R1B_ARTIFACTS_WRITTEN');
