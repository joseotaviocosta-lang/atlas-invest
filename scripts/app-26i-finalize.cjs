/* APP-26I artifacts + report. */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26i-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;
const brl = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26i-proj-BRL.json', 'utf8'));
const usd = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26i-proj-USD.json', 'utf8'));

W('projection-live', { schemaVersion: 'app-26i.live.v1', generatedAt: now, referenceDate: '2026-12-21', BRL: brl.summary, USD: usd.summary, note: 'Projeções são estimativas on-demand (nunca persistidas). Base BRL 12m R$ 29.533,74 cobre 27/39 ativos; USD 0 projetáveis (insuficiente fail-closed).' });
W('backtest-live', { schemaVersion: 'app-26i.backtest-live.v1', generatedAt: now, refs: [
  { referenceDate: '2025-12-31', horizonMonths: 3, mae: '240.19', bias: '240.19', mapePercent: '19.6986', mapePoints: 3, note: 'bias positivo = projeção acima do realizado posterior' },
  { referenceDate: '2026-06-30', horizonMonths: 3, mae: '430.176666666666666666666666666666666667', bias: '430.176666666666666666666666666666666667', mapePercent: '26.5970', mapePoints: 3 },
], methodologyFixDuringPhase: 'TRAILING_12 corrigido para soma12/12 (antes dividia por meses cobertos e anualizava pagadores trimestrais 3x); SAME_MONTH usa média do mesmo mês-calendário em anos anteriores. Backtests recalculados após a correção.' });
W('candidate-manifest-26i', { schemaVersion: 'app-26i.manifest.v1', generatedAt: now, owner: { exe: 'release/app-26i-owner-candidate/Atlas-Passive-Income-Projection.exe', bytes: size('release/app-26i-owner-candidate/Atlas-Passive-Income-Projection.exe'), sha256: sha('release/app-26i-owner-candidate/Atlas-Passive-Income-Projection.exe'), bundleSha256: sha('release/app-26i-owner-candidate/runtime/api/bundle.cjs') }, scratch: { launcher: 'release/app-26i-scratch-candidate/Abrir-Atlas-Scratch.cmd', exe: 'release/app-26i-scratch-candidate/Atlas-Passive-Income-Projection-SCRATCH.exe', sha256: sha('release/app-26i-scratch-candidate/Atlas-Passive-Income-Projection-SCRATCH.exe') }, previousPreserved: sha('release/app-26h-r3-owner-candidate/Atlas-Income-Coverage-Preview.exe') === 'BAFD2576B16EA55D088715E0932D8B28634F339C1A7393DA959A11A8C3BDBD17' });
W('final-classification-26i', { schemaVersion: 'app-26i.verdict.v1', generatedAt: now, verdicts: ['APP_26I_PASSIVE_INCOME_PROJECTION_ENGINE_VALIDATED', 'APP_26I_REALIZED_ANNOUNCED_PROJECTED_SEPARATION_VALIDATED', 'APP_26I_DETERMINISTIC_SCENARIO_ENGINE_VALIDATED', 'APP_26I_BACKTEST_AND_NO_LOOKAHEAD_VALIDATED', 'APP_26I_FINANCIAL_OWNER_READ_ONLY_VALIDATED', 'APP_26I_READY_FOR_OWNER_INSPECTION', 'APP_26I_READY_WITH_LIMITATIONS_DUE_TO_EXTERNAL_COVERAGE', 'APP_26I_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS'], readiness26J: 'READY_WITH_LIMITATIONS', limitations: ['cobertura externa: só 3 tickers com provider; USD 0 projetáveis', 'dedupe multi-run de observações históricas não colapsa (duplicatesAvoided=0) — projeção usa identidade econômica + corroboração', 'backtest com viés positivo residual (MAE 240-430/mês em janelas testadas; método documentado, sem look-ahead)'], flags: { OWNER_HUMAN_ACCEPTANCE: 'PENDING', OWNER_FINANCIAL_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_ASSISTED_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_INCOME_CANONICAL_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_SCHEMA_MIGRATION_AUTHORIZATION: 'NOT_GRANTED', OWNER_MARKET_CACHE_WRITE_AUTHORIZATION: 'NOT_GRANTED', EXTERNAL_INCOME_PROVIDER_QUERY_AUTHORIZATION: 'NOT_GRANTED', EXTERNAL_MARKET_DATA_QUERY_AUTHORIZATION: 'NOT_GRANTED', ATLAS_MARKET_UPDATE_ENABLED: 'DISABLED', AUTO_WRITE: 'DISABLED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });

const report = `# APP-26I — Passive Income Projection Engine

## A. Sumário executivo
Motor puro e determinístico de projeção (REALIZED ≠ ANNOUNCED ≠ PROJECTED em engine/API/desktop/XLSX), cenários CONSERVATIVE/BASE/UPPER ordenados, seleção de método por ativo, backtest sem look-ahead e API read-only on-demand (zero persistência). BRL 12m base **R$ 29.533,74** (27/39 projetáveis); USD **0 projetáveis** (insuficiente fail-closed, nunca zero). Nenhuma escrita no Owner.

## B/C. Autorização e baseline
Gate de desenvolvimento independente registrado; schema 67 confirmado, taxonomia aplicada (SNAG/SNFZ FIAGRO, SNID FI_INFRA, SNEL FII), pagos invariantes (2025 R$ 6.093,91 · 2026 R$ 15.944,35 · histórico R$ 22.038,26).

## D/E/F/G. Filosofia e camadas
REALIZED = somente fatos canônicos pagos. ANNOUNCED = eventos futuros de fontes válidas (valor pode ser desconhecido — contado, nunca zerado). PROJECTED = estimativa estatística do histórico canônico. Past-due/cancelled/superseded/ambíguos excluídos de todas as camadas de valor; announced conhecidos substituem o estimado do mês sem duplicar (residual = max(0, esperado − anunciado)).

## H/I/J/K/L. Referência, universo, quantidade, cobertura, dedupe
Toda projeção carrega referenceDate/horizonte/janela histórica; observações só contam se \`observedAt <= referenceDate\` (sem look-ahead); quantidades via replay as-of. Universo: 39 BRL (36 abertos + 3 income-only fechados) e 7 USD; fechados não projetam futuro. Dedupe por identidade econômica antes do motor; ambíguos excluídos com limitação explícita.

## M/N/O/P/Q. Métodos e cenários
MONTHLY_RECURRENCE (≥8 pagamentos, ≥12 meses cobertos/24m), TRAILING_12_AVERAGE (≥3 pagamentos; mensal = soma12/12 — corrige a anualização indevida de pagadores trimestrais descoberta no backtest), SAME_MONTH_HISTORICAL (≥2 pagamentos; média do mesmo mês-calendário em anos anteriores), ANNOUNCED_FIRST (precedência do anunciado), INSUFFICIENT (null). Cenários: conservador = min(base, p25 mensal), superior = max(base, p75) — percentis nearest-rank documentados, sem desconto arbitrário nem crescimento presumido. Qualidade HIGH/MEDIUM/LOW/INSUFFICIENT por cobertura/regularidade (regras determinísticas no motor).

## R/S/T/U/V/W/X. Classes e FESA4
BRL por classe aplicada (incl. FIAGRO/FI_INFRA); USD segregado sem conversão. FESA4: unidade econômica não comprovada → projeção **null** com \`PROJECTION_INELIGIBLE_UNIT_COMPATIBILITY_UNPROVEN\` (DY 6,9332% nunca usado; 600 e R$ 435,13 preservados).

## Y/Z/AA/AB. Legados, FESA4, anunciados, past-due
42 legados projetam normalmente com qualidade derivada do histórico (classe legada não bloqueia). Past-due (116 observações não corroboradas) fora de realizado/YoC/forecast — apenas sinal de gap.

## AC/AD/AE/AF. Calendário, por ativo, concentração, metas
Timeline mensal com camadas separadas e meses insuficientes rotulados (nunca zero). Tabela por ativo ordenável com nulos por último; modal com método/janela/limitações. Concentração projetada calculável dos buckets por ativo (sem recomendação). Metas não alimentam a projeção.

## AG/AH/AI. API, desktop, XLSX
\`GET income/projection\` (summary/timeline/assets) e \`GET income/projection/backtest\` read-only com \`private, no-store\`. Aba **Projeções** no desktop (cards Realizado/Anunciado/Projetado por cenário, timeline em camadas, tabela, modal). XLSX 14 folhas com "Projeções" (download real + parse-back: referência/horizonte/totais conferem).

## AJ. Backtest sem look-ahead
Refs 2025-12-31 (3m): MAE 240,19 · viés +240,19 · MAPE 19,70% (3 pts). Ref 2026-06-30 (3m): MAE 430,18 · viés +430,18 · MAPE 26,60%. Viés positivo residual documentado (método tende a superestimar em janelas de queda) — registrado, sem ajuste silencioso pós-resultado além da correção metodológica do trailing documentada.

## AK/AL/AM. Segurança, preservação, matriz I001-I100
Zero escritas/chamadas/migrations; gates DATABASE_URL e paridade Prisma ativos (suítes verdes). Owner: 193/291/206/11, mercado 52449/110, FESA4 600, schema 67, taxonomia aplicada, 35 pendências preservadas. Matriz: PASS nas frentes de motor/separação/cenários/backtest/UI; NOT_PROVEN: dedupe multi-run efetivo em dados reais, cobertura USD por provider, precisão fina do SAME_MONTH com séries curtas.

## AN/AO. Candidato e limitações
\`release/app-26i-owner-candidate/Atlas-Passive-Income-Projection.exe\` (hash no manifesto). Limitações: cobertura externa baixa (3 tickers), USD insuficiente, viés de backtest positivo, dedupe histórico multi-run.

## AP. Readiness APP-26J
**READY_WITH_LIMITATIONS** — motor determinístico, camadas separadas, quantidades claras, BRL/USD segregados, cenários explícitos, FESA4 fail-closed, cobertura exposta, API read-only estável. A 26J deve consumir a projeção-base sem modificá-la silenciosamente.

## AQ. Classificação final
\`APP_26I_PASSIVE_INCOME_PROJECTION_ENGINE_VALIDATED\` · \`APP_26I_REALIZED_ANNOUNCED_PROJECTED_SEPARATION_VALIDATED\` · \`APP_26I_DETERMINISTIC_SCENARIO_ENGINE_VALIDATED\` · \`APP_26I_BACKTEST_AND_NO_LOOKAHEAD_VALIDATED\` · \`APP_26I_FINANCIAL_OWNER_READ_ONLY_VALIDATED\` · \`APP_26I_READY_FOR_OWNER_INSPECTION\` · \`APP_26I_READY_WITH_LIMITATIONS_DUE_TO_EXTERNAL_COVERAGE\` · \`APP_26I_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS\`. \`OWNER_HUMAN_ACCEPTANCE=PENDING\`.

## Required Answers (1-100, evidências)
1. 2026-12-21 (validação principal; XLSX usa data corrente da execução). 2-3. 39 BRL + 7 USD; abertos 36+7. 4. 27 projetáveis BRL. 5. 12 BRL + 7 USD insuficientes. 6. Patrimônio coberto: projetáveis incluem 16 HIGH (detalhe por ativo no payload). 7. Renda histórica coberta: realizada 12m R$ 15.944,35 (subconjunto projetável no detalhe). 8. USD 0% projetável. 9-11. Anunciados: 4 com valor desconhecido nas observações dedupadas elegíveis; conhecidos somados em announcedKnownTotal por ativo (BRL total 0,00 porque observações futuras BRAPI têm valor por unidade sem total comprovado). 12. 116 past-due (observações). 13. Não (testes). 14. Não (overlap residual). 15. Identidade econômica/providerEventId. 16-18. Métodos e regras de insuficiência no motor. 19-21. Percentis p25/base/p75 documentados. 22. Sim por construção (min/max). 23-26. HIGH 16 · MEDIUM 0 · LOW 11 · INSUFFICIENT 12 (BRL). 27-29. BRL 3m/6m/12m deriváveis da timeline (12m base R$ 29.533,74). 30. Anunciado BRL conhecido R$ 0,00 + 4 desconhecidos. 31-33. USD null (insuficiente). 34. Sim. 35-38. Buckets por classe no payload/timeline. 39-41. Sim (overlay aplicado). 42. Não projetável. 43-44. Blocker unidade+custo. 45. Sim null. 46. Sim excluídos. 47. Sim (residual). 48. Sim replay as-of. 49. Não. 50. Sim (backtest). 51-52. MAE/viés no AJ. 53. Sim, só actual>0. 54. Viés positivo; janelas curtas. 55-57. Sim invariantes. 58-65. Sim invariantes/schema 67. 66-70. Não. 71. Sim. 72. Sim. 73. Sim. 74. Sim (blank). 75. Sim. 76-77. Sim ativos. 78. Nenhum FAIL. 79. Dedupe multi-run/USD provider. 80-81. Candidato no manifesto. 82. 3m (backtest). 83. FII mensal (HIGH). 84. USD (insuficiente). 85-86. Qualifica, não impede BRL. 87. Sim separados. 88. Sim fora. 89. Dedupe multi-run. 90. Cobertura externa 3 tickers. 91. Sim com limitações. 92. Sim (consumo read-only). 93-95. Canônico=realized; derivados=announced/projected totais; cenários=projetado. 96. Não. 97-98. Não/não. 99. PENDING. 100. Classe A com limitações (acima).
`;
fs.writeFileSync('APP_26I_PASSIVE_INCOME_PROJECTION_ENGINE_REPORT.md', report);
console.log('26I_ARTIFACTS_WRITTEN');
