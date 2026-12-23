/* APP-26H-R2-HV01 artifacts. */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26h-r2-hv01-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;
const tax = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26r2-tax-live.json', 'utf8'));
const scratch = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26tax-scratch.json', 'utf8'));

W('universe-reconciliation', { schemaVersion: 'app-26h-r2-hv01.universes.v1', generatedAt: now, sets: { registeredCatalog: 69, incomeAssets: 35, transactionAssets: 44, openPositionAssets: 43, analyticUnionOpenIncome: 46, economicSnapshotTTMUniverse45: 'TTM-received ∪ replay@ref (26G)' }, additionalAsset: { ticker: 'UNIP3', reason: '2 dividendos pagos 2025-12-16 (R$ 712,44), zero transações no ledger; fora da janela TTM da 26G (ref 19/12/2026), dentro de income∪open da taxonomia', legitimateScopeDifference: true }, incomeNotOpen: ['ISAE4', 'UNIP3', 'VIVT3'], openNotIncome: ['B3SA3', 'BRKB', 'CRM', 'DIS', 'GOOGL', 'JNJ', 'MRFG3', 'PRIO3', 'ROXO34', 'STNE', 'XP'], tradedClosedNoIncome: ['STBP3'] });
W('status-reconciliation', { schemaVersion: 'app-26h-r2-hv01.statuses.v1', generatedAt: now, exclusivePerAsset: tax.counts.exclusiveStatus, sum: tax.counts.exclusiveStatus.AUTHORITATIVE_CONFIRMED + tax.counts.exclusiveStatus.PROPOSED_ECONOMIC + tax.counts.exclusiveStatus.CONFIRMED_WITH_LIMITATIONS_ONLY + tax.counts.exclusiveStatus.LEGACY_CLASSIFICATION, missing46thExplained: 'SNID11 (regulatória FI-Infra) não era contado em nenhuma categoria exclusiva na R2; agora PROPOSED_ECONOMIC via proposta analítica FI_INFRA', perDimensionOverlapping: tax.counts.perDimension });
W('preview-periods', { schemaVersion: 'app-26h-r2-hv01.periods.v1', generatedAt: now, periods: tax.periods, conditional2134Explanation: 'R$ 2.134,38 = FII aplicado em 2025 (janela histórica completa da R2 vs recorte 2026 da APP-26F); reconciliado por período sem erro' });
W('fiscal-dependency-map', { schemaVersion: 'app-26h-r2-hv01.fiscal-map.v1', generatedAt: now, rows: [
  { consumidor: 'fiscal-identity-resolver.service.ts:71', regra: "assetType==='FII' -> FUND/PAYING_SOURCE", risco: 'ALTO se type mudar', contrato: 'fiscal continua em assets.type legado; analítica separada' },
  { consumidor: 'regulatory-fiscal-seed.service.ts:112,168', regra: "assetType==='FII' -> FUND", risco: 'ALTO se type mudar', contrato: 'idem' },
  { consumidor: 'market-data fundamentals/normalizer.ts:111', regra: 'heurística sufixo 11 p/ radar', risco: 'médio (radar apenas)', contrato: 'não é autoridade do catálogo' },
  { consumidor: 'income analytics/economic (assetClass)', regra: 'agrupamento analítico', risco: 'baixo', contrato: 'preview via resolver por viewMode' },
]});
W('persistence-decision', { schemaVersion: 'app-26h-r2-hv01.persistence.v1', generatedAt: now, chosen: 'Alternativa C-lite: tabela versionada asset_taxonomy_classifications (asset_id, dimension, value, state ACTIVE/SUPERSEDED, effective_from null, fingerprint, supersedes_id) com índice único parcial de 1 ACTIVE por (asset,dimensão)', migrationNumberWhenAuthorized: 67, preparedSqlArtifact: 'hv-logs/app-26h-r1-r2-scratch demo (tabela criada apenas em atlas_r2_scratch; Owner schema 65 sem a tabela — candidato não a exige)', scratchEvidence: { duplicateRejected: scratch.duplicateRejected, readback: scratch.readback.out, cleanupRowsLeft: scratch.afterCleanup.out }, guard: 'assertTaxonomyScratchWriteAllowed: identidade positiva banco+cluster+autorização+escopo; atlas_local sempre recusado' });
W('future-application-manifest', { schemaVersion: 'app-26h-r2-hv01.future-manifest.v1', generatedAt: now, proposals: tax.proposals.map((p) => ({ ticker: p.ticker, dimension: 'ANALYTICAL_CLASSIFICATION', applied: p.appliedClass, proposed: p.proposedClass, qualities: p.quality, fiscalDependency: 'nenhuma (dimensão analítica separada)', migration: '67 (tabela versionada) somente com autorização específica separada' })), plan: 'autorização nominal por ativo+dimensão; backup assets; transação idempotente com supersessão; regressões fiscal/analytics; revogação; candidato operacional' });
W('candidate-manifest-hv01tax', { schemaVersion: 'app-26h-r2-hv01.manifest.v1', generatedAt: now, owner: { exe: 'release/app-26h-r2-hv01-owner-candidate/Atlas-Asset-Taxonomy-HV01.exe', bytes: size('release/app-26h-r2-hv01-owner-candidate/Atlas-Asset-Taxonomy-HV01.exe'), sha256: sha('release/app-26h-r2-hv01-owner-candidate/Atlas-Asset-Taxonomy-HV01.exe'), bundleSha256: sha('release/app-26h-r2-hv01-owner-candidate/runtime/api/bundle.cjs') }, scratch: { launcher: 'release/app-26h-r2-hv01-scratch-candidate/Abrir-Atlas-Scratch.cmd', exe: 'release/app-26h-r2-hv01-scratch-candidate/Atlas-Asset-Taxonomy-HV01-SCRATCH.exe', sha256: sha('release/app-26h-r2-hv01-scratch-candidate/Atlas-Asset-Taxonomy-HV01-SCRATCH.exe') }, previousPreserved: sha('release/app-26h-r2-owner-candidate/Atlas-Asset-Taxonomy-Preview.exe') === '4F23F989FBEEBD6F4CC7E54616DE722D398074D6209579546E337A3A3F704677' });
W('final-classification-hv01tax', { schemaVersion: 'app-26h-r2-hv01.verdict.v1', generatedAt: now, verdicts: ['APP_26H_R2_HV01_TAXONOMY_SEMANTIC_INTEGRITY_VALIDATED', 'APP_26H_R2_HV01_FI_INFRA_ANALYTICAL_CLASSIFICATION_READY', 'APP_26H_R2_HV01_ASSET_UNIVERSE_AND_STATUS_RECONCILED', 'APP_26H_R2_HV01_INCOME_AND_PORTFOLIO_PREVIEW_RECONCILED', 'APP_26H_R2_HV01_FISCAL_IDENTITY_PRESERVED', 'APP_26H_R2_HV01_CONTROLLED_APPLICATION_MANIFEST_READY', 'APP_26H_R2_HV01_READY_FOR_OWNER_INSPECTION', 'APP_26H_R2_HV01_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS', 'APP_26H_R2_R1_CONTROLLED_TAXONOMY_APPLICATION_NOT_AUTHORIZED'], limitations: ['vigências de transição não comprovadas (effectiveFrom=null)', '42 ativos legados sem auditoria autoritativa individual', 'administrador atual SNID11 pode ter mudado desde 2023', 'persistência real aguarda migration 67 + autorização nominal (validada só em scratch)'], flags: { OWNER_HUMAN_ACCEPTANCE: 'PENDING', OWNER_ASSET_TAXONOMY_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_SCHEMA_MIGRATION_AUTHORIZATION: 'NOT_GRANTED', AUTO_WRITE: 'DISABLED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });

const reportPath = 'APP_26H_R2_AUTHORITATIVE_ASSET_TAXONOMY_RECONCILIATION_REPORT.md';
const existing = fs.readFileSync(reportPath, 'utf8');
if (!existing.includes('APP-26H-R2-HV01 — Taxonomy Semantic Integrity')) {
  const section = `
---

## APP-26H-R2-HV01 — Taxonomy Semantic Integrity & Analytical Reconciliation

### HV01/HV02 — Universo 45×46 e estados reconciliados
Conjuntos materiais: catálogo registrado 69 · income 35 · transações 44 · posições abertas 43 · **união analítica open∪income = 46**. O ativo adicional é **UNIP3** (2 dividendos pagos em 2025-12-16, zero transações; fora do TTM da 26G, dentro do universo amplo da taxonomia) — diferença legítima de escopo, não duplicidade. Income-sem-posição: ISAE4/UNIP3/VIVT3; abertos-sem-income: 11; transacionado-encerrado-sem-income: STBP3. Estados exclusivos por ativo agora somam 46: 1 confirmada (SNEL11) + 3 propostas econômicas (SNAG11→FIAGRO, SNFZ11→FIAGRO, SNID11→FI_INFRA) + 0 só-com-limitações + 42 legadas. O 46º faltante da R2 era SNID11 (só regulatória); contagens por dimensão são sobrepostas e rotuladas.

### HV03/HV04 — FI-Infra e evidências
SNID11 ganha proposta **analítica** FI_INFRA (rótulo desktop "FI-Infra — Fundos de Infraestrutura"), com categoria regulatória FI-INFRA separada; \`assets.type\` e identidade fiscal intocados. SNAG11/SNFZ11 FIAGRO e SNEL11 FII reconfirmados sem repetir a pesquisa integral; vigências permanecem \`null\` (sem retroatividade inventada).

### HV05/HV11/HV12 — Separação fiscal, resolver e persistência
Mapa de dependências em \`app-26h-r2-hv01-fiscal-dependency-map.json\` (fiscal ramifica em \`type==='FII'\`). Novo resolver por viewMode (APPLIED/PROPOSED_PREVIEW/HISTORICAL_AS_OF/CURRENT_CLASSIFICATION_HISTORICAL_GROUPING), determinístico e sem mutação. Arquitetura persistente escolhida: tabela versionada \`asset_taxonomy_classifications\` (migration 67 futura) — SQL validado **somente em scratch** (duplicado ACTIVE rejeitado, supersessão e readback corretos, fixtures removidas); Owner segue schema 65 sem a tabela e o candidato não a exige. Guard positivo (banco+cluster+autorização+escopo) testado, incluindo recusa do Owner.

### HV06/HV07/HV08/HV09 — Preview por período (reconciliação completa)
| Período | Aplicada BRL | Simulada BRL | FII aplicada→simulada | FIAGRO simulado | FI_INFRA simulado |
|---|---:|---:|---:|---:|---:|
| 2025 | 6.093,91 | 6.093,91 | 2.134,38 → 1.645,62 | 408,16 | 80,60 |
| 2026/TTM | 15.944,35 | 15.944,35 | 11.908,54 → 9.236,12 | 2.300,42 | 372,00 |
| Histórico | 22.038,26 | 22.038,26 | 14.042,92 → 10.881,74 | 2.708,58 | 452,60 |

A divergência condicional de **R$ 2.134,38 está explicada**: é exatamente o FII aplicado de 2025 (o preview da R2 era histórico completo; a referência APP-26F era 2026). Nominais: SNAG11 transfere 368,16 (2025) + 2.070,72 (2026); SNFZ11 40,00 + 229,70; SNID11 80,60 + 372,00. Conservação por período/moeda exata (deltas somam zero), sem duplicidade/perda. Diferença R$ 6,26 (tipo≠classe) preservada e explicada; tipos de rendimento intocados. Patrimônio simulado: FIAGRO R$ 21.747,07, FI_INFRA R$ 3.016,30, FII R$ 78.045,15 — total BRL invariante R$ 233.620,43; YoC 7,7044% invariante.

### HV10/HV13-HV15 — Fundamentos, scratch, interface/XLSX
YoC/DY/coverage intocados (FESA4 DY null, 600, custo INCOMPLETE). Scratch: store em memória (apply/idempotente/conflito/supersessão/rollback) + SQL real em atlas_r2_scratch — fixtures H04-A/H07-A não consumidas. Desktop: distribuição exclusiva reconciliada, seletor de período + toggle aplicada/simulada, modal com proposta. XLSX 12 folhas com seção por período (download real + parse-back conferidos: totais 2025/2026/ALL idênticos nas duas visões).

### Classificação
\`APP_26H_R2_HV01_TAXONOMY_SEMANTIC_INTEGRITY_VALIDATED\` · \`APP_26H_R2_HV01_FI_INFRA_ANALYTICAL_CLASSIFICATION_READY\` · \`APP_26H_R2_HV01_ASSET_UNIVERSE_AND_STATUS_RECONCILED\` · \`APP_26H_R2_HV01_INCOME_AND_PORTFOLIO_PREVIEW_RECONCILED\` · \`APP_26H_R2_HV01_FISCAL_IDENTITY_PRESERVED\` · \`APP_26H_R2_HV01_CONTROLLED_APPLICATION_MANIFEST_READY\` · \`APP_26H_R2_HV01_READY_FOR_OWNER_INSPECTION\` · \`APP_26H_R2_HV01_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS\` · \`APP_26H_R2_R1_CONTROLLED_TAXONOMY_APPLICATION_NOT_AUTHORIZED\`. Nenhuma aplicação real. \`OWNER_HUMAN_ACCEPTANCE=PENDING\`.
`;
  fs.appendFileSync(reportPath, section);
}
console.log('HV01TAX_ARTIFACTS_WRITTEN');
