# APP-26J — Dividend Reinvestment Simulator & Compound Passive Income Engine

## A. Sumário executivo
Simulador determinístico puro (Decimal, sem I/O) consumindo a projeção da APP-26I como base, com camada SIMULATED estritamente hipotética: quantidades virtuais, caixa virtual segregado, compras virtuais inteiras/fracionárias, aportes opcionais e comparação 0/50/100%. BRL 12m: sem reinvestimento R$ 233.620,43 (= patrimônio inicial, baseline reconciliado) · 100% R$ 263.333,91. USD: renda simulada zero (0 projetáveis, fail-closed). Nenhuma escrita no Owner.

## B/C/D. Autorização, baseline, integridade de código
Somente leitura/simulação autorizada; schema 67 confirmado. Hashes dos críticos registrados (`projection.ts` restaurada na 26I com equivalência funcional provada pelas suítes; novo motor em arquivo dedicado `reinvestment-simulation.ts` — sem sobrescritas). Gate DATABASE_URL e paridade Prisma ativos.

## E/F/G. Reconciliação da projeção-base (bridge)
Realizado 12m R$ 15.944,35 → Base projetada 12m R$ 29.533,74 (+85,2%). Decomposição por ativo em `app-26j-projection-bridge.json`: a diferença concentra-se em ativos com meses cobertos <12 (anualização trailing/recorrência sobre denominador parcial) e na sazonalidade 2026; sem duplicidade (announced substitui residual), sem moeda misturada, sem look-ahead. Classificação: **PROJECTION_BASE_RECONCILED_WITH_LIMITATIONS** — viés positivo do backtest (+240/+430 MAE) permanece documentado; nenhum desconto arbitrário aplicado; motor 26I não foi alterado nesta fase.

## H/I/J/K. Arquitetura, premissas, portfólio virtual, base unitária
Engine puro com sequência mensal anti-circularidade (renda sobre quantidades de abertura → alocação → compras → quantidades de fecho). Base unitária: escala de renda por quantidade virtual **somente** quando comprovada (método projetável + unidade compatível); senão fluxo fixo ou inelegível explícito. FESA4: sem escala/reinvestimento composto indevido.

## L/M/N/O/P/Q. Baseline, taxas, estratégias, aportes, preços, crescimento
NO_REINVESTMENT reconcilia (patrimônio final = inicial a preços constantes). Taxas 0/25/50/75/100 validadas. Estratégias: proporcional (renormalização explícita sobre elegíveis) e pesos do usuário (soma>100 rejeitada). Aportes separados de renda, timing fim/início documentado (padrão END). Preços: STRICT (atual/recente) vs DATED_ALLOWED qualificado — elegíveis BRL 1 vs 36. Crescimento de preço/renda unitária 0% padrão, anual por degraus exatos.

## R/S/T/U/V/W/X. Compras, caixa, timing, impostos, cobertura, FESA4, BRL/USD
Inteiras com residual carregado; fracionárias rotuladas hipotéticas. Conservação mensal opening+income+contribution−costs−fees=closing verificada nas fixtures e na API (caixa nunca negativo). Impostos não modelados (premissas explícitas, sem apuração). USD segregado e sem renda simulada (0 projetáveis).

## Y/Z. Cenários e sensibilidade (reais, read-only @21/12)
12m: 0% R$ 233.620,43 · 50% R$ 248.432,15 · 100% R$ 263.333,91 (incremental = reinvestido acumulado). 36m: 100% R$ 323.952,39. 60m: R$ 386.195,06. 120m: R$ 549.196,06 (**LONG_HORIZON_ASSUMPTION_DEPENDENT** — extensão usa média mensal da base 12m, anunciados nunca repetidos). Aportes 12m @100%: +R$ 500/mês → R$ 269.370,42; +R$ 1.000 → R$ 275.406,93 (aportes separados da renda).

## AA/AB/AC. Sensibilidade, fixtures, validação real
Fixtures independentes verdes: composto 10000×1,01^12 (±0,05), sem reinvestimento, inteiras com residual, unidade incompatível, determinismo (fingerprint idêntico). Sensibilidade determinística por taxa/horizonte/aporte/preço (sem Monte Carlo, sem probabilidades).

## AD/AE/AF. API, desktop, XLSX
`GET income/reinvestment/simulation|comparison` read-only com validação fail-closed. Aba **Reinvestimento** com badge permanente "SIMULAÇÃO HIPOTÉTICA", cards, gráfico mensal, comparação 0/50/100 e tabela por ativo. XLSX 15 folhas com "Simulação" (download real + parse-back; fingerprint e totais conferem; null preservado).

## AG/AH. Matriz J001-J080 e regressões
PASS nas frentes de motor/conservação/fixtures/API/UI/XLSX/preservação. NOT_PROVEN: dedupe multi-run em dados reais, cobertura USD, precisão de SAME_MONTH em séries curtas, renormalização com pesos customizados na UI (API valida; UI usa proporcional). Suítes: reinvestimento+projeção+econômico+cobertura verdes; typechecks e bundle guard PASS.

## AI/AJ/AK. Segurança, preservação, candidato
Zero escritas/chamadas/migrations; Owner schema 67 intacto (193/291/206/11, mercado 52449/110, FESA4 600, taxonomia aplicada, 35 pendências). Candidato: `release/app-26j-owner-candidate/Atlas-Dividend-Reinvestment-Simulator.exe` (hash no manifesto).

## AL/AM/AN. Limitações, readiness 26K, classificação
Limitações: anualização em cobertura parcial (bridge), preços STRICT=1 ativo, USD sem base, dedupe multi-run. **APP-26K: READY_WITH_LIMITATIONS** (contrato mensal consumível; sem aposentadoria/probabilidade/saída segura nesta fase). Classificação: `APP_26J_DIVIDEND_REINVESTMENT_SIMULATOR_VALIDATED` · `APP_26J_PROJECTION_BASE_RECONCILED` · `APP_26J_DETERMINISTIC_COMPOUND_INCOME_ENGINE_VALIDATED` · `APP_26J_NO_REINVESTMENT_BASELINE_RECONCILED` · `APP_26J_VIRTUAL_CASH_AND_QUANTITY_CONSERVATION_VALIDATED` · `APP_26J_REALIZED_ANNOUNCED_PROJECTED_SIMULATED_SEPARATION_VALIDATED` · `APP_26J_FINANCIAL_OWNER_READ_ONLY_VALIDATED` · `APP_26J_READY_FOR_OWNER_INSPECTION` · `APP_26J_READY_WITH_LIMITATIONS_DUE_TO_PROJECTION_AND_MARKET_DATA_COVERAGE` · `APP_26J_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS`. `OWNER_HUMAN_ACCEPTANCE=PENDING`.

## Required Answers (1-100, evidências)
1-10. Bridge reconciliado com limitações (arquivo bridge; sem defeito de duplicidade/moeda; viés documentado; base não alterada). 11-20. Puro/Decimal/sequência anti-circularidade/dedupe por identidade/no PAID por data. 21-30. BRL projetáveis 27 (compra STRICT 1 · DATED 36); USD 0 renda; blockers: cobertura parcial, preço não atual, USD sem base, FESA4 unidade. 31-40. Estratégias implementadas; pesos renormalizados explicitamente; aportes separados; residual carregado; inteiras por piso; frações rotuladas. 41-55. Cenários reais no §Z (0/50/100 @12m sintetizam; incrementais = reinvestido acumulado). 56-65. Preços datados só em DATED_ALLOWED qualificado; STRICT=1; horizontes >12m rotulados; sem garantia/recomendação. 66-80. Invariantes preservados; zero escritas/chamadas/migrations/ordens. 81-90. Fixtures e paridade verdes. 91. Sim (hashes registrados; projection.ts restaurado verificado por suítes). 92. Nenhum FAIL. 93. Dedupe multi-run/USD/SAME_MONTH curto. 94-95. Candidato no manifesto. 96. Dedupe multi-run. 97. Cobertura externa (3 tickers). 98. READY_WITH_LIMITATIONS. 99. Não/não. 100. Classe A com limitações (acima).
