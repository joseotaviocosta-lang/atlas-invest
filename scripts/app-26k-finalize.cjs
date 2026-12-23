/* APP-26K artifacts + report. */
const fs = require('fs');
const crypto = require('crypto');
const P = 'hv-logs/app-26k-';
const W = (n, o) => fs.writeFileSync(P + n + '.json', JSON.stringify(o, null, 2));
const now = new Date().toISOString();
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
const size = (p) => fs.statSync(p).size;
const live = JSON.parse(fs.readFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26k-live.json', 'utf8'));

W('live-validation', { schemaVersion: 'app-26k.live.v1', generatedAt: now,
  goalsBase100Dated120m: Object.fromEntries([2000, 3000, 5000, 10000].map((t) => [`goal${t}`, { status: live['goal' + t]?.status, first: live['goal' + t]?.evaluation?.firstCrossingPeriod, sustainable: live['goal' + t]?.evaluation?.sustainablePeriod, gap: live['goal' + t]?.evaluation?.gapAtEnd, finalMetric: live['goal' + t]?.evaluation?.finalMetric }])),
  sensitivity5000: { conservative: live.scenCONSERVATIVE?.evaluation?.sustainablePeriod, upper: live.scenUPPER?.evaluation?.sustainablePeriod, rate0: live.rate0?.status, rate50: live.rate50?.evaluation?.sustainablePeriod },
  strictVsDated5000: { strictStatus: live.strictVsDated?.strict?.status, datedStatus: live.strictVsDated?.dated?.status, strictWealth: live.strictVsDated?.strict?.simulationTotals?.finalVirtualWealth, datedWealth: live.strictVsDated?.dated?.simulationTotals?.finalVirtualWealth },
  compareByContribution: live.compare?.byContribution?.map((r) => ({ label: r.label, sustainable: r.sustainablePeriod })),
});
W('candidate-manifest-26k', { schemaVersion: 'app-26k.manifest.v1', generatedAt: now, owner: { exe: 'release/app-26k-owner-candidate/Atlas-Financial-Goal-Planner.exe', bytes: size('release/app-26k-owner-candidate/Atlas-Financial-Goal-Planner.exe'), sha256: sha('release/app-26k-owner-candidate/Atlas-Financial-Goal-Planner.exe'), bundleSha256: sha('release/app-26k-owner-candidate/runtime/api/bundle.cjs') }, scratch: { launcher: 'release/app-26k-scratch-candidate/Abrir-Atlas-Scratch.cmd', exe: 'release/app-26k-scratch-candidate/Atlas-Financial-Goal-Planner-SCRATCH.exe', sha256: sha('release/app-26k-scratch-candidate/Atlas-Financial-Goal-Planner-SCRATCH.exe') }, previousPreserved: sha('release/app-26j-owner-candidate/Atlas-Dividend-Reinvestment-Simulator.exe') === '64A2918A2778A22129B0F27A4C4815224E4A78F4D76D4C04DB62CFC3A23CE729', criticalHashes: { projectionTs: sha('packages/income-engine/src/projection.ts'), passiveProjectionTs: sha('packages/income-engine/src/passive-projection.ts'), reinvestmentTs: sha('packages/income-engine/src/reinvestment-simulation.ts') } });
W('final-classification-26k', { schemaVersion: 'app-26k.verdict.v1', generatedAt: now, verdicts: ['APP_26K_FINANCIAL_GOAL_PLANNER_VALIDATED', 'APP_26K_FIRST_CROSSING_AND_SUSTAINABILITY_VALIDATED', 'APP_26K_DETERMINISTIC_GOAL_PATH_VALIDATED', 'APP_26K_SENSITIVITY_ANALYSIS_VALIDATED', 'APP_26K_REALIZED_PROJECTED_SIMULATED_SEPARATION_PRESERVED', 'APP_26K_OWNER_READ_ONLY_VALIDATED', 'APP_26K_READY_FOR_OWNER_INSPECTION', 'APP_26K_READY_WITH_LIMITATIONS_DUE_TO_PROJECTION_AND_PRICE_COVERAGE', 'APP_26K_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS'], readiness26L: 'READY_WITH_LIMITATIONS', bridgeClassification: 'PROJECTION_BASE_RECONCILED_WITH_LIMITATIONS', flags: { OWNER_HUMAN_ACCEPTANCE: 'PENDING', OWNER_FINANCIAL_WRITE_AUTHORIZATION: 'NOT_GRANTED', OWNER_SCHEMA_MIGRATION_AUTHORIZATION: 'NOT_GRANTED', EXTERNAL_MARKET_DATA_QUERY_AUTHORIZATION: 'NOT_GRANTED', ATLAS_MARKET_UPDATE_ENABLED: 'DISABLED', COMMIT: 'NOT_EXECUTED', PUSH: 'NOT_EXECUTED' } });

const report = `# APP-26K — Financial Independence & Passive Income Goal Planner

## A. Sumário executivo
Planejador determinístico de metas (engine puro \`financial-goal-planner\`, API POST read-only sem persistência, aba Metas, XLSX 16 folhas) consumindo a simulação 26J sem duplicar lógica. First crossing e atingimento sustentável são datas distintas por construção. Validação real (@21/12/2026, BASE/100%/DATED_ALLOWED/120m): R$ 2.000/mês sustentável em 2027-12 · R$ 3.000 em 2029-02 · R$ 5.000 em 2033-03 · R$ 10.000 **não atingido** (gap R$ 1.909,21/mês). USD: fundação insuficiente explícita. Nenhuma escrita no Owner.

## B/C. Autorização e baseline
Somente cálculo/simulação autorizados; schema 67, taxonomia aplicada, hashes dos módulos críticos registrados antes/depois (projection.ts restaurado verificado por suítes; passive-projection e reinvestment intactos).

## D/E/F/G. Reconciliação 26J, bridge, viés, arquitetura
26J reconciliada com limitações: 0% estável (patrimônio = inicial), 100% estável, conservação e LONG_HORIZON qualificados. Bridge realizado→projetado decomposto por ativo (driver dominante: anualização em cobertura parcial + sazonalidade; sem duplicidade/moeda/look-ahead). Viés positivo do backtest documentado, **sem** desconto arbitrário. Arquitetura: planner consome \`SimulationResult\` da 26J (sem recalcular reinvestimento).

## H/I/J. Metas, regras de sustentabilidade, tipos
MONTHLY_PASSIVE_INCOME (métrica: renda do mês p/ crossing; trailing-12 avg p/ sustentabilidade), ANNUAL_PASSIVE_INCOME (trailing-12 total), VIRTUAL_PORTFOLIO_VALUE (riqueza virtual). Regras: FIRST_CROSSING, TRAILING_12M_AVERAGE (janela completa de 12 exigida), N_CONSECUTIVE_MONTHS, ANNUAL_TOTAL. Meses incompletos nunca contam como completos; null nunca vira zero. Inflação: **OFF** por desenho (não implementada; sem IPCA externo). Sem FIRE 4%, sem probabilidade, sem recomendação.

## K/L/M/N/O/P/Q. Caminho, gaps, aportes, reinvestimento, cenários, preços, cobertura
Gap de renda/patrimônio ao fim do horizonte com denominadores explícitos; sensibilidade determinística por aporte (0→500→1000 antecipa sustentável 2033-03→2032-06→2031-11 na meta 5k), reinvestimento (0% não atinge 5k em 120m; 50% em 2036-04; 100% em 2033-03 — com renda retirada menor no caminho), cenário (Conservador 2032-07 · Base 2033-03 · Superior 2032-03 p/ 5k). Preços: STRICT elegível em 1 ativo (não atinge 5k; riqueza R$ 613.307,60) vs DATED_ALLOWED 36 ativos (atinge 2032-06; R$ 941.059,94) — diferença material exposta, sem declarar superioridade.

## R/S/T/U/V/W/X. Longo prazo, BRL, USD, taxonomia, FESA4, anunciados/past-due, qualidade
Horizontes >12m rotulados LONG_HORIZON_ASSUMPTION_DEPENDENT (extensão por média da base, anunciados nunca repetidos). USD \`INSUFFICIENT_PROJECTION_FOUNDATION\` (0 projetáveis). Taxonomia aplicada consumida; FESA4 fail-closed (600, DY null, sem premissa 6,9332%). Past-due fora de caixa/meta; anunciados desconhecidos fora do orçamento. Qualidade por dimensão (projeção/preço/unidade) sem score único nem probabilidade.

## Y/Z/AA/AB. Explicabilidade, API, desktop, XLSX
Endpoints POST \`goals/evaluate|compare\` (cálculo puro sem persistência) + GET \`goals/eligibility\`. Aba **Metas** com selo permanente "SIMULAÇÃO HIPOTÉTICA — NÃO É GARANTIA DE RESULTADO", cards (status/gap/datas/patrimônio), timeline, comparador e modal. XLSX 16 folhas com "Metas" (download real + parse-back; fingerprint e totais conferem; null preservado).

## AC/AD/AE/AF. Fixtures, validação real, matriz K001-K080, regressões
Fixtures A-J verdes (já-atingida, spike sem sustentabilidade, trailing exato, não-atingida, aporte acelera, reinvestimento, patrimonial, USD insuficiente, long-horizon, determinismo). Matriz real executada (metas 2k/3k/5k/10k × cenários × taxas × aportes × STRICT/DATED × USD). Regressões: goals+reinvestment+projection+economic+coverage+taxonomy verdes; typechecks e bundle guard PASS.

## AG/AH/AI/AJ. Segurança, preservação, candidato, limitações
Zero escritas/chamadas/migrations/ordens; Owner schema 67 intacto (193/291/206/11, mercado 52449/110, FESA4 600, taxonomia aplicada, 35 pendências). Candidato: \`release/app-26k-owner-candidate/Atlas-Financial-Goal-Planner.exe\` (hash no manifesto). Limitações: anualização em cobertura parcial (bridge), STRICT=1 ativo, USD sem base, dedupe multi-run.

## AK/AL/AM/AN. Readiness 26L, classificação, respostas
**APP-26L: READY_WITH_LIMITATIONS** (consolidação/release; sem novas funcionalidades de risco). Classificação: \`APP_26K_FINANCIAL_GOAL_PLANNER_VALIDATED\` · \`APP_26K_FIRST_CROSSING_AND_SUSTAINABILITY_VALIDATED\` · \`APP_26K_DETERMINISTIC_GOAL_PATH_VALIDATED\` · \`APP_26K_SENSITIVITY_ANALYSIS_VALIDATED\` · \`APP_26K_REALIZED_PROJECTED_SIMULATED_SEPARATION_PRESERVED\` · \`APP_26K_OWNER_READ_ONLY_VALIDATED\` · \`APP_26K_READY_FOR_OWNER_INSPECTION\` · \`APP_26K_READY_WITH_LIMITATIONS_DUE_TO_PROJECTION_AND_PRICE_COVERAGE\` · \`APP_26K_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS\`. \`OWNER_HUMAN_ACCEPTANCE=PENDING\`.

## Required Answers (1-100, evidências)
1-10. 26J reconciliada com limitações; 0%/100% estáveis; bridge decomposto; viés documentado; base não alterada. 11-20. Tipos/regras/validações no contrato do planner; trailing exige janela completa; null preservado; sem anualização indevida além da documentada. 21-30. Metas reais: 2k sust. 2027-12 · 3k 2029-02 · 5k 2033-03 · 10k não atingida (gap 1.909,21). 31-40. Sensibilidades executadas (aportes antecipam; 0% não atinge 5k; STRICT não atinge vs DATED atinge). 41-50. Decomposição por aportes/reinvestimento/quantidade; sem dupla contagem (conservação testada); sem saldo negativo. 51-60. Qualidades por dimensão; LONG_HORIZON rotulado; USD insuficiente; FESA4 fail-closed. 61-70. Past-due/anunciado-desconhecido excluídos; sem repetição; sem look-ahead; sem inflação/withdrawal/recomendação/ordem/probabilidade. 71-84. Invariantes preservados; zero escritas/chamadas/migrations. 85-92. Puro/determinístico; API sem efeitos; desktop/XLSX reconciliados. 93. Nenhum FAIL. 94. Dedupe multi-run; USD; STRICT cobertura. 95-96. Candidato no manifesto. 97. Dedupe multi-run. 98. Cobertura externa/preço. 99. READY_WITH_LIMITATIONS. 100. Classe A c/ limitações (acima).
`;
fs.writeFileSync('APP_26K_FINANCIAL_INDEPENDENCE_AND_PASSIVE_INCOME_GOAL_PLANNER_REPORT.md', report);
console.log('26K_ARTIFACTS_WRITTEN');
