# APP-26D-R1-HV01 — Confirmed Income Provider Dry-Run Human Validation (FINAL, post-R1A resume)

> Três estágios: (1) bloqueio de credencial; (2) bug de auth Bearer no adapter; (3) retomada pós-R1A. PUSH: `NOT_EXECUTED`.

## A. Executive Summary
Após a hotfix R1A (query-param auth), o pipeline real funciona **para FII** (MXRF11: 13 eventos → observações → reconciliação fail-closed → idempotência perfeita em 3 runs incl. pós-restart), mas **stocks está bloqueado por novo bug de produção**: schema real `results[].data.cashDividends` (PETR4: 180 linhas) vs adapter esperando `dividendsData.cashDividends` → 0 observações. Ademais, o provedor retorna 401 `INVALID_TOKEN` para vários tickers canônicos (FESA4, TAEE11, ITSA4, BBAS3, SAPR4, EGIE3, SNAG11), envenenando lotes. Canonical intacto (193/291, hashes idênticos), dashboard idêntico, scan=0. **Veredito: `APP_26D_R1_HV01_BLOCKED` + `APP_26D_R1_HV01_NEW_PRODUCTION_BUG_DETECTED`** → abrir `APP-26D-R1-R1B` (sem fix dentro do HV).

## B. HV01 History
1. Exec.1: `APP_26D_R1_HV01_BRAPI_CREDENTIAL_NOT_AVAILABLE` (sem token).
2. Exec.2 (pós-R0A/R0B): token válido/propagado; adapter Bearer → 401×2 → `APP_26D_R1_HV01_BLOCKED`. Pré-scan achou literal em 3 reports locais untracked → redatados antes de chamadas.
3. R1A: auth `?token=` corrigida; probes PETR4/MXRF11 200; `APP_26D_R1_R1A_READY_TO_RESUME_HV01`.
4. Exec.3 (esta): FII validado ponta-a-ponta; stocks bloqueado por schema drift recém-descoberto.

## C. Credential Recovery
`BRAPI_API_TOKEN` em User env; `PILOT_HAS_BRAPI_TOKEN=true`. Valor nunca ao chat/git/artefatos.

## D. R1A Authentication Hotfix
Query-param via `URLSearchParams`, sem Bearer/dual-send/fallback; redaction estendida (plain+encoded); 11 testes de regressão + probe real 200/200. Ver relatório R1A.

## E. Resume Baseline
PG 18.6 `127.0.0.1:5434/atlas_local`: tx=193, mig=65, rev=291, FESA4=600, dashboard exato (1609.01/15944.35/20259.73 PARTIAL @2026-11-30), provider-layer obs=0 runs=1 (linha FAILED pré-existente), hashes estáveis, `secretLeakMatches=0`.

## F. Scope
Dry-run real via `BrapiIncomeProviderAdapter` + `RunIncomeProviderDryRunUseCase`; escritas só em `income_event_observations`/`income_provider_sync_runs`; amostra controlada → rerun → restart → (full apenas se gates passassem).

## G. Non-Goals
Zero escrita canônica/transacional/helper fix dentro do HV; sem HV02/R2/auto-write; sem full-portfolio (precondições falharam).

## H. Canonical Owner Baseline
Idêntico ao esperado (§12): 193/65/291/FESA4=600; smoke de fechados 12/12 via replay (baseline R1A).

## I. Provider Layer Baseline
obs=0, runs=1 antes; final obs=13, runs=6 (delta +13/+5; detalhamento em `app-26d-r1-hv01-provider-layer-deltas.json`).

## J. Runtime Provenance
Pilot `pnpm start:api:pilot` (PID 15000 pós-restart), bundle guard PASS (R1A), `DATABASE_URL=atlas_local@5434` override explícito, `/ready`=200.

## K. Controlled Sample Selection
Original: PETR4 (stock provado R1A), FESA4 (histórico/record-date), TAEE11 (futura), MXRF11 (FII provado), SNAG11 (FII). Execução real: amostra mista falhou (401 por ticker não coberto); amostra controlada efetiva = **MXRF11 only** (FII provado, histórico canônico 12 eventos, qty 620). Razões registradas nos artifacts de run.

## L. Run 1 Provider Fetch
Mista: FAILED (401 batch). FII MXRF11: endpoint FII_DIVIDENDS_V2 → fetched=13, normalized=13, errors=0, HTTP 200.

## M. Run 1 Normalization
FII: `RENDIMENTO→FII_INCOME`, tier 50, datas civis sane. Stocks: **0 parsed** por schema drift (top-level `results[].data.cashDividends`; adapter lia `dividendsData.cashDividends`).

## N. Existing Matches
MATCHED=**0** → `NO_REAL_EXISTING_MATCH_IN_CONTROLLED_SAMPLE` (FII: matcher caiu em AMBIGUOUS/CONFLICT antes de match; stocks não parseou).

## O. New Confirmed Candidates
NEW=**0** (nenhum evento alcançou promoção; fail-closed correto).

## P. Revision Candidates
REVISION_REQUIRED=**0**.

## Q. Source Conflicts
CONFLICT=**3** (MXRF11): provider tier 50 vs canonical B3_FILE tier 100 (ex.: provider rec 2026-11-30/pay 2026-12-14/rawRate 0.095/gross 58.9 vs canonical pay 2026-04-15/perUnit 0.095/gross-beneficiário histórico 139.74 — qty histórica distinta). Fail-closed, sem overwrite. Detalhe em `app-26d-r1-hv01-source-conflicts.json`.

## R. Ambiguous Matches
AMBIGUOUS=**10**: matcher (OR entre recordDate/paymentDate/rawRate/**grossAmount**) casa 11 eventos canônicos MXRF11 recorrentes de mesmo valor → fail-closed. Dívida semântica do matcher para R1B/R2 (identidade precisa priorizar datas; gross sozinho é insuficiente em recorrentes). Nada promovido.

## S. Unresolved Assets
UNRESOLVED=**0** (MXRF11 resolvido; tickers 401 nem chegaram à resolução — erro de fetch).

## T. No-Entitlement Events
NO_ENTITLEMENT=**0**.

## U. Invalid/Unsupported Events
INVALID/UNSUPPORTED=**0** nos 13 FII normalizados.

## V. rawRate Validation
FII real: rawRate 0.095/0.10 por unidade usado (nunca `rate` ajustado — código + payload PETR4 cru confirma campo `rawRate` presente; stocks não parseado por drift de schema, não por rawRate).

## W. recordDate Validation
FII: `lastDatePrior 2026-11-30 → recordDate 2026-11-30` ✓ (payload PETR4 cru idem: 2026-12-21).

## X. Payment Date Null Validation
FII amostrados com paymentDate presente; regra null-preservada exercitada em teste R1A + código (nenhum caso null no run FII real). PETR4 cru: paymentDates presentes nos exemplos.

## Y. Historical Entitlement
MXRF11: eligibleQty=620 (eventos recentes) e 520 (antigos) via replay na recordDate — quantidades históricas distintas, nunca shortcut de qty atual.

## Z. FESA4 Case
Não exercitado: provedor retorna 401 `INVALID_TOKEN` para FESA4 (individual e `.SA`); qty atual 600 documentada, qty histórica não exercitada em evento real.

## AA. Unknown Cost Independence
Não exercitado em evento real (FESA4 bloqueado no fetch). Código de entitlement não consulta custo (só quantidade via replay).

## AB. Projected Receivable Delta
**R$ 0,00** em todos os runs (conflitos/ambiguidades fail-closed, delta 0). Sem anomalia (>50k não disparou).

## AC. Provider Observation Persistence
Run FII-1: inserted=13, deduped=0; fingerprints determinísticos (UNIQUE portfolio+fingerprint). Proveniência amostrada nos artifacts de review (provider/tier/adapterVersion/rawPayloadHash presentes nas rows).

## AD. Sync Run Lifecycle
Mista FAILED justificado (401); FII runs SUCCEEDED (3×). Sem falso sucesso.

## AE. Run 2 Idempotency
Idêntica classificação (13/13, conflict 3, ambiguous 10, delta 0): inserted=0, deduped=13. Duplicação econômica=0.

## AF. Restart Validation
Pilot reiniciado (PID 15000): ready=200, observações persistidas (13), hashes canônicos idênticos, dashboard idêntico.

## AG. Post-Restart Run
3º run MXRF11: SUCCEEDED, inserted=0 deduped=13, classificação idêntica. Restart idempotência ✓ (amostra FII).

## AH. Full Portfolio Dry-Run
**Não executado** — precondições §90 falharam (stocks schema, cobertura 401 por ticker, matcher ambíguo). Artifact declara NOT_EXECUTED com razões.

## AI. B3/XP Coexistence
FII real sobrepõe eventos B3_FILE canônicos → dedupe tentado pelo matcher; resultado fail-closed (CONFLICT/AMBIGUOUS), zero duplicação econômica, zero overwrite de tier 100 por tier 50.

## AJ. Source Authority Enforcement
Tier 50 perdeu para B3=100 nos 3 conflitos reais ✓. CVM=90/XP=80 não exercitados em conflito real nesta amostra.

## AK. Provider Failure Regression
Mocks R1A (401/429/timeout/redaction) PASS; falha real 401-por-ticker descoberta (cobertura) — tratar em R1B (isolamento por símbolo ou pré-checagem de cobertura; batch atual é poisoned por um ticker 401).

## AL. Security & Secret Redaction
Scan pré/pós = **0**. Capturas raw (`petr4/mxrf11/fesa4-raw.json`) contêm só corpos do provedor (sem token/Authorization), verificadas pelo scan. Advisory de rotação preservado (reports locais untracked da exec.2).

## AM. Canonical Income Integrity
rev=291, hash `02b92b2d…` idêntico pré/pós. `canonicalRevisionsWritten=0` em todos os runs.

## AN. Transaction Ledger Integrity
tx=193, hash `be2fc813…` idêntico. Zero escritas.

## AO. Dashboard Parity
API summary/monthly/upcoming/history 200, hash do summary idêntico ao pré-runs; valores exatos 1609.01/15944.35/20259.73 PARTIAL. Browser `/proventos` não aberto (web não subido) — candidatos existem só na camada de observação; paridade API/agregado exata.

## AP. Test Results
R1A auth 11/11 + R1 adapter foundation 4/4 + discovery 4/4 + 26B foundation 7/7 = 26/26 nesta retomada (suíte ampla 37/37 na R1A). Nenhum código de produção alterado nesta HV (só driver HV local: parsing de args lista `-`, modo probe/review).

## AQ. Human Validation Classification
**C — `APP_26D_R1_HV01_BLOCKED`** + `APP_26D_R1_HV01_NEW_PRODUCTION_BUG_DETECTED`. Gates econômicos de MATCHED/NEW em stocks e matcher recorrente não validados; FII provou observation/idempotency/restart/authority.

## AR. Blocking Issues
1. **Stocks schema drift**: adapter espera `results[].dividendsData.cashDividends`; real é `results[].data.cashDividends` (PETR4: 180 linhas parseáveis manualmente, 0 via adapter). FII usa `dividends[]` (OK).
2. **Cobertura 401 por ticker**: FESA4/TAEE11/ITSA4/BBAS3/SAPR4/EGIE3 (stocks) e SNAG11 (FII) → `401 INVALID_TOKEN` com token válido; lote inteiro falha (sem isolamento por símbolo).
3. **Matcher ambíguo em recorrentes**: igualdade de grossAmount sozinha gera AMBIGUOUS em FII mensais de valor constante (10/13).

## AS. Non-Blocking Debts
Schema permissivo (payload sem campos → sucesso vazio) da R1A; browser `/proventos` visual não executado; canonical B3 com recordDate null dificulta identidade por Data COM (insumo para desenho de identidade na R2/R1B).

## AT. Final Verdicts
Validados: observation layer (FII), idempotência real, restart parity (FII), source authority fail-closed (3 conflitos reais), canonical 291, ledger 193, dashboard, zero segredo. **Não** emitidos: HUMAN_VALIDATED/COMPLETE/READY_FOR_ASSISTED_WRITE_DESIGN. `PUSH=NOT_EXECUTED`.

## AU. Next Phase Recommendation
**`APP-26D-R1-R1B`** (hotfix focado, fora do HV): (1) alinhar parser de stocks a `results[].data.cashDividends` (+ `symbol`/`requestedSymbol` fallback; ignorar `stockDividends/subscriptions` conforme contrato) com testes de payload real-shaped; (2) isolamento por símbolo ou mapeamento de 401-por-ticker como erro parcial por ativo (não poison do lote); (3) endurecer matcher (grossAmount não pode bastar sozinho; priorizar recordDate/paymentDate+tipo+perUnit). Depois retomar a **mesma** HV01 (amostra mista → idempotência → full). R2 permanece não autorizada.

---

## Required Answers (144–167)
1. Adapter corrigido executou dry-run real? **YES (FII); stocks bloqueado por schema drift**
2. Fetched/normalized? **FII controlado: 13 fetched / 13 normalized** (mista: 0)
3. MATCHED reais? **0** (`NO_REAL_EXISTING_MATCH_IN_CONTROLLED_SAMPLE`)
4. NEW reais? **0**
5. REVISION_REQUIRED reais? **0**
6. SOURCE_CONFLICT reais? **3**
7. AMBIGUOUS / UNRESOLVED? **10 / 0**
8. Sem entitlement? **0**
9. rawRate correto? **YES (FII real)**
10. lastDatePrior→recordDate? **YES (FII real; PETR4 cru idem)**
11. paymentDate null? **Preservado por código/teste; nenhum null no run FII real**
12. Quantidade histórica? **YES** (620/520 por recordDate via replay)
13. Custo desconhecido FESA4 não-bloqueante? **Não exercitado** (401 do provedor para FESA4; código não consulta custo)
14. projectedReceivableDelta? **R$ 0,00**
15. 2º run idempotente? **YES** (0 inserted, 13 deduped, mesma classificação)
16. Observations? **13 inseridas / 13 deduplicadas (runs 2–3)**
17. Sync runs? **6 absolutos (1 pré-existente FAILED + 5 desta retomada: 2 FAILED justificados, 3 SUCCEEDED)**
18. Restart preservou classificação? **YES (amostra FII)**
19. Revisions=291? **YES**
20. Transactions=193? **YES**
21. `/proventos` inalterado? **YES (paridade API/agregado/hash exata; browser visual não executado)**
22. Segredo exposto? **NO** (scan 0 pré/pós)
23. R1 HUMAN_VALIDATED? **NO** (Classe C)
24. Assisted Write Design? **NO**

---

# FINAL RESUME AFTER R1B (2026-12-18T20:xxZ) — SUPERSEDES VERDICT ABOVE

> História preservada: (1) credencial indisponível; (2) auth Bearer errada; (3) R1A auth fix; (4) stocks schema/batch poisoning/matcher; (5) R1B fixes; (6) esta retomada final. PUSH: `NOT_EXECUTED`. Nenhum código de produção alterado nesta HV (só driver HV + artefatos + este relatório).

## A. Executive Summary
Amostra controlada mista real via `BrapiIncomeProviderAdapter` + `RunIncomeProviderDryRunUseCase`: **PARTIAL válido** — PETR4 (180 obs) + MXRF11 (13) sucesso, FESA4 `PROVIDER_SYMBOL_REJECTED` isolado (cobertura indisponível, nunca zero). Classificações econômicas idênticas em Run 1 → Run 2 → pós-restart (inserted=0, deduped=193). Full-portfolio (47 ativos) executado: 3 símbolos com cobertura (PETR4/MXRF11/HGLG11; 206 fetched), 44 rejeitados explicitamente por símbolo; status PARTIAL honesto. Canônico intacto 193/291/65, hashes idênticos ao baseline, dashboard exato, `secretLeakMatches=0`. **Classificação A — `APP_26D_R1_HUMAN_VALIDATED` / `APP_26D_R1_COMPLETE` / `APP_26D_R1_READY_FOR_ASSISTED_WRITE_DESIGN`.**

## B. Full HV01 History
Ver §§B–D originais + R1B: stocks `results[].data.cashDividends` (+legacy `dividendsData`), isolamento por símbolo (`PROVIDER_SYMBOL_REJECTED`, sem erro global de auth), matcher endurecido (identidade exige ativo+tipo+moeda+data corporativa; gross/amountPerUnit sozinhos insuficientes).

## C. R1A Closure
`?token=` via `URLSearchParams`; sem Bearer/dual-send/fallback; redaction validada; revalidado nesta retomada (scan=0).

## D. R1B Closure
PETR4 real 200/180 obs; batch misto 193 obs PARTIAL sem erro global; MXRF11 pós-R1B AMBIGUOUS=0/CONFLICT=11/NEW=2.

## E. Final Resume Scope
Controlled mixed sample → human review conflitos/NEW → idempotência → restart parity → full-portfolio gate → veredito. DRY_RUN ONLY; escritas apenas `income_event_observations`/`income_provider_sync_runs` (obs 13→206, runs 7→11).

## F. Canonical Baseline
PG `127.0.0.1:5434/atlas_local` (18.6): tx=193, rev=291, mig=65, FESA4=600. Hashes: tx `be2fc813…`, rev `02b92b2d…` — idênticos pré/pós (§11). Artefato: `hv-logs/app-26d-r1-hv01-final-resume-baseline.json`.

## G. Provider Baseline
Pré: obs=13, runs=7 (camada R1B pré-existente). Token presente booleano=true; pilot `/ready`=200.

## H. Controlled Mixed Sample
PETR4,FESA4 (stocks) + MXRF11 (FII), referenceDate 2026-11-30. Artefatos `final-controlled-run1.json` / `final-controlled-run2.json` / `final-postrestart-run.json`.

## I. Stock Path
PETR4: 180 fetched/normalized; NEW=69, CONFLICT=9, NO_ENTITLEMENT=99, INVALID=3. `APP_26D_R1_HV01_REAL_STOCKS_PATH_VALIDATED`.

## J. FII Path
MXRF11: 13 fetched/normalized; NEW=2, CONFLICT=11. `APP_26D_R1_HV01_REAL_FII_PATH_VALIDATED`.

## K. Symbol-Level Failure Isolation
FESA4 → `PROVIDER_SYMBOL_REJECTED` isolado; run PARTIAL, sem erro global de auth. `APP_26D_R1_HV01_SYMBOL_FAILURE_ISOLATION_VALIDATED`.

## L. Provider Coverage
Controlado: 2 succeeded / 1 failed. Full: 3 succeeded (PETR4, MXRF11, HGLG11) / 44 failed — todos `PROVIDER_SYMBOL_REJECTED` explícitos ("coverage unavailable"), nunca representados como zero eventos. `APP_26D_R1_HV01_PROVIDER_PARTIAL_COVERAGE_FAIL_CLOSED_VALIDATED`.

## M. Normalization
Controlado: fetched=193, normalized=193. Full: fetched=206, normalized=206. Sem silent-zero; shape desconhecido → `PROVIDER_SCHEMA_MISMATCH` por símbolo (testes R1B).

## N. Source Conflicts
Controlado CONFLICT=20 (PETR4 9 + MXRF11 11); full CONFLICT=31 (+HGLG11 11). Provider tier 50 vs B3=100 / XP=80: fail-closed, zero overwrite. Revisão completa: `hv-logs/app-26d-r1-hv01-final-source-conflict-review.json`. `APP_26D_R1_HV01_SOURCE_CONFLICT_RECONCILIATION_VALIDATED`.

## O. New Confirmed Events
Controlado NEW=71 (PETR4 69 + MXRF11 2); full NEW=73 (+HGLG11 2). Nenhum escrito canonicamente (candidatos dry-run apenas). `APP_26D_R1_HV01_NEW_CONFIRMED_EVENTS_VALIDATED`.

## P. Revision Candidates
REVISION_REQUIRED=0 (controlado e full).

## Q. Ambiguous Matches
AMBIGUOUS_MATCH=0 (matcher R1B: identidade por ativo+tipo+moeda+data; gross isolado não basta).

## R. Unresolved Assets
UNRESOLVED_ASSET=0.

## S. Historical Entitlement
Replay na `recordDate`: MXRF11 620 (recentes) / 520 (antigos); PETR4 200 (99 eventos pré-holding → NO_ENTITLEMENT com qty 0 na data); HGLG11 27. Nunca qty atual como shortcut — qty atual coincide por acidente em alguns casos, mas o cálculo usa a data do evento. FESA4: não exercitado (rejeitado no fetch); qty atual 600 registrada. `APP_26D_R1_HV01_HISTORICAL_ENTITLEMENT_VALIDATED` + `..._ECONOMIC_IDENTITY_MATCHER_VALIDATED`.

## T. PETR4 Future Event
2 eventos paymentDate 2027-03-22, declaredDate(approvedOn)=2026-12-02, recordDate=2026-12-21: DIVIDEND rawRate 0.3619396 (gross 72.38792) + JCP rawRate 0.23172427 (gross 46.344854), qty histórica 200. Distribuição confirmada real do provedor, não forecast.

## U. MXRF11 New Events
NEWs genuínos confirmados: payment 2026-11-16 (record 2026-10-30) e 2026-12-14 (record 2026-11-30), rawRate 0.095, qty 620, gross/net 58.9 cada. Cobertura canônica MXRF11 termina 2026-10-15 (12 revisões) — gap provado via SQL. Os 11 conflicts MXRF11 permanecem corretos: mesmo paymentDate, provider gross (620/520 × rawRate) diverge do B3 (eligibleQty histórica 1471/1571); tier 50 nunca sobrescreveu tier 100.

## V. rawRate
Exemplos reais stock+FII usam `rawRate` (PETR4 0.3619396…; MXRF11 0.095; HGLG11 1.17). 3 eventos PETR4 sem rawRate → `INVALID_PROVIDER_EVENT` fail-closed.

## W. recordDate
`lastDatePrior → recordDate` verificado nas observações reais (ex.: PETR4 futuro record=2026-12-21; MXRF11 NEWs 2026-10-30/2026-11-30).

## X. Payment Date Null
Nenhum null no sample real; regra null-preservada exercitada em testes R1/R1B (código não fabrica data).

## Y. Projected Receivable Delta
Controlado: `8926.3245638` BRL exato (exibição R$ 8.926,32) < 50.000 → sem anomalia. MXRF11-only: `117.8` (R$ 117,80). Full: `8989.5045638` (R$ 8.989,50). Delta é hipotético dry-run (candidatos NEW), nunca somado ao dashboard.

## Z. Run 1 Canonical Integrity
Após Run 1: tx=193, rev=291, mig=65; `canonicalRevisionsWritten=0`; hashes = baseline.

## AA. Run 2 Idempotency
Run 2: inserted=0, deduped=193, counts/delta idênticos ao Run 1; duplicação econômica=0; sync-run novo permitido. `APP_26D_R1_HV01_REAL_PROVIDER_RERUN_IDEMPOTENCY_VALIDATED`.

## AB. Restart Parity
Pilot reiniciado (PID 15000 → 17984), `/ready`=200, migrations 65; run pós-restart inserted=0/deduped=193, classificação idêntica; observações/sync-runs persistidos; dashboard inalterado. `APP_26D_R1_HV01_RESTART_PARITY_VALIDATED`.

## AC. Full Portfolio Run
Executado (portões §70 ok): 47 solicitados, fetched/normalized=206, inserted=13 (HGLG11), deduped=193, MATCHED=0, NEW=73, REVISION=0, CONFLICT=31, AMBIGUOUS=0, UNRESOLVED=0, NO_ENTITLEMENT=99, INVALID=3, errors=44, delta `8989.5045638`, status PARTIAL. `APP_26D_R1_HV01_FULL_PORTFOLIO_DRY_RUN_VALIDATED` (cobertura parcial explícita, §75).

## AD. B3/XP Reconciliation
Conflitos reais contra B3_FILE (tier 100) e XP_FILE (tier 80) — ex.: PETR4 pay 2026-12-21 XP gross 40.5 vs provider 40.50087 (rawRate ajustado) → CONFLICT fail-closed. Brapi permanece tier 50; Manual=30 preservado (sem alteração de hierarquia na HV).

## AE. Provider Partial Coverage
44/47 símbolos rejeitados por símbolo com credencial válida (limite do plano do provedor para este token). Falhas visíveis como cobertura indisponível; nunca zero eventos fabricado. Não-bloqueante por §75/§159 (sucessos economicamente corretos, zero overwrite).

## AF. Security
`secretLeakMatches=0` (pré/pós/final); token só booleano. Advisory preservado: reports locais untracked antigos continham literal antes da redação — se compartilhados, rotação recomendada; nenhuma rotação automatizada aqui. `APP_26D_R1_HV01_ZERO_SECRET_EXPOSURE_VALIDATED`.

## AG. Regression Tests
R1B 22 + R1A 11 + R1 foundation 4 + discovery 4 + R0 3 = 44/44; 26B 15/15; 26C dashboard 4/4; API typecheck PASS (exit 0); bundle guard PASS (build-api-bundle, bytes 10185207, sha `22ADBEA9…` idêntico ao R1B — adapter fora do grafo do bundle Nest, por design R1).

## AH. Dashboard/API Parity
Agregado income-engine sobre as 291 revisões: receivable `1609.01`, YTD `15944.35`, TTM `20259.73`, quality `PARTIAL` — idêntico pré/pós/restart. Pilot `/ready`+`/health`=200. Candidatos dry-run invisíveis em `/proventos` por construção (vivem só em `income_event_observations`); browser visual não aberto (web não iniciada) — dívida não-semântica registrada. `APP_26D_R1_HV01_PROVENTOS_DASHBOARD_UNCHANGED` + `..._CANONICAL_291_EVENTS_UNCHANGED` + `..._TRANSACTION_LEDGER_193_UNCHANGED` + `..._MIGRATION_65_UNCHANGED` + `APP_26D_R1_HV01_CONTROLLED_MIXED_SAMPLE_VALIDATED`.

## AI. Human Validation Classification
**A — READY_FOR_ASSISTED_WRITE_DESIGN.** Sem bug de produção bloqueante; matcher seguro (AMBIGUOUS=0, gross isolado não identifica); MATCHED=0 é honesto (overlaps viraram CONFLICT fail-closed por divergência de qty canônica B3 vs ledger — nunca match inseguro); idempotência + restart provados; cobertura parcial explícita.

## AJ. Blocking Issues
Nenhum. (Nenhum dos bloqueadores §164–173 disparou.)

## AK. Non-Blocking Debts
1. Cobertura do provedor: 44/47 símbolos rejeitados por símbolo (plano/limite do token) — R2 deve tratar fila de candidatos por símbolo com cobertura visível.
2. Browser visual `/proventos` não exercitado (paridade API/agregado/hash exata).
3. Advisory de rotação de token para reports locais antigos (se compartilhados).
4. PETR4: 69 NEWs históricos de gap de cobertura canônica (qty 200) — decisão de escrita cabe ao desenho R2 com aprovação humana, nunca automática.

## AL. Final Verdicts
`APP_26D_R1_HUMAN_VALIDATED` · `APP_26D_R1_COMPLETE` · `APP_26D_R1_READY_FOR_ASSISTED_WRITE_DESIGN` · PUSH=`NOT_EXECUTED`.

## AM. Next Phase Recommendation
`APP-26D-R2 — Assisted Canonical Income Write Contract & Approval Workflow` (humano-controlado, sem escrita autônoma): fila de candidatos, evidência do provedor, exibição de autoridade de fonte, aprovar/rejeitar, escrita selecionada explícita, preview pré-escrita, revisão canônica append-only, guarda de duplicidade, bloqueio de conflito, trilha de auditoria, reconciliação pós-escrita, restart/idempotência, caminho de recuperação.

## Required Answers (114–141; amostra controlada, salvo indicação)
1. Passou semanticamente? **YES**
2. Symbols succeeded/failed? **2 / 1** (PETR4, MXRF11 / FESA4)
3. Fetched/normalized? **193 / 193**
4. MATCHED_EXISTING_EVENT? **0**
5. NEW_CONFIRMED_EVENT? **71**
6. REVISION_REQUIRED? **0**
7. SOURCE_CONFLICT? **20**
8. AMBIGUOUS_MATCH? **0**
9. UNRESOLVED_ASSET? **0**
10. NO_ENTITLEMENT? **99**
11. 11 MXRF11 conflicts corretos? **YES** (fail-closed tier 50 vs B3 100)
12. 2 MXRF11 NEW genuínos? **YES** (gap provado: canônico até 2026-10-15)
13. projectedReceivableDelta exato? **`8926.3245638` BRL** (MXRF11-only `117.8`)
14. Qty histórica em todos entitlement checks? **YES**
15. Gross como identidade isolada? **NO**
16. 401 por símbolo derrubou o run? **NO**
17. Falhas = cobertura indisponível (não zero)? **YES**
18. Run 2 idempotente? **YES**
19. Restart preservou? **YES**
20. Full portfolio executado? **YES** (47 símbolos; 3 com cobertura, 44 falhas explícitas; PARTIAL)
21. income_event_revisions=291? **YES**
22. transactions=193? **YES**
23. migrations=65? **YES**
24. `/proventos` inalterado? **YES** (API/agregado/hash; browser visual não aberto)
25. Segredo exposto? **NO** (`secretLeakMatches=0`)
26. Bug de produção restante? **NO**
27. HUMAN_VALIDATED? **YES** (Classe A)
28. Assisted Write Design? **YES** (`APP-26D-R2`, humano-controlado)
