# APP-26D-R1-R1B — Stocks Schema Drift + Per-Symbol Isolation + Matcher Hardening

> Exatamente três bugs corrigidos. FII path preservado. DRY-RUN ONLY. Zero escritas canônicas. PUSH: `NOT_EXECUTED`.

## A. Executive Summary
(1) Parser de stocks agora lê `results[].data.cashDividends` (legado `dividendsData` mantido explicitamente); schema desconhecido → `PROVIDER_SCHEMA_MISMATCH` por símbolo, nunca zero silencioso. PETR4 real: **180 observações**, evento futuro confirmado presente. (2) Isolamento por símbolo: batch real PETR4(200)+FESA4(401 isolado)+MXRF11(200) = 193 observações, sem erro global de auth; falha global só quando todos falham com auth. (3) Matcher endurecido: identidade exige data corporativa (record/declared/payment); grossAmount/amountPerUnit sozinhos não casam mais. MXRF11 pós-fix: **AMBIGUOUS 10→0, CONFLICT 3→11** (identidade por paymentDate exata, tier 100 fail-closed), **NEW=2 genuínos** (pós-cobertura canônica, payments 2026-11-16/12-14 posteriores ao último canônico 2026-10-15), delta R$ 117,80 hipotético. 59/59 testes, typechecks PASS, canonical 193/291 hashes idênticos, dashboard exato, scan=0.

## B. HV01 Block Context
HV01 pós-R1A: FII validado; stocks 0 observações (schema drift), batch poisoned por 401s por ticker, matcher ambíguo por valor. Veredito `APP_26D_R1_HV01_BLOCKED` + `NEW_PRODUCTION_BUG_DETECTED`; nenhum fix dentro do HV.

## C. Scope
`brapi-income.provider.ts` (schema, ticker resolution, isolamento), `provider-reconciliation.ts` (códigos de erro aditivos + matcher), guard de narrowing em `run-income-provider-dry-run.use-case.ts` (typecheck pré-existente), testes R1B, artifacts/report, rebuild de bundle.

## D. Non-Goals
Sem migration (65→65), sem mudança de schema de observações/sync-runs, sem tiers, sem replay/entitlement/rawRate, sem auth R1A, sem dashboard/UI/ledger/canonica, sem R2/HV02.

## E. Root Cause 1 — Stocks Schema Drift
Adapter lia `results[].dividendsData.cashDividends`; real é `results[].data.cashDividends` (+ `stockDividends`/`subscriptions` ignorados). Bônus: linhas trazem ISIN em `assetIssued` — resolução de ticker agora prefere `symbol`, depois fallback `results[].symbol/requestedSymbol`, só trata `assetIssued` como ticker se ticker-like.

## F. Real PETR4 Payload Shape
Top: `results, requestedAt, took`; `results[0]={requestedSymbol,symbol,changed,data}`; `data.cashDividends` 180 linhas com `assetIssued(ISIN), paymentDate, rate, rawRate, approvedOn, isinCode, label, lastDatePrior, exDate, remarks`. FII real (MXRF11): top-level `dividends[]` (inalterado).

## G. Stocks Parser Fix
Zod estendido com `data.cashDividends`; coleta `dividends[]` (FII) → `data.cashDividends` (atual) → `dividendsData.cashDividends` (legado). Fallback ticker por resultado.

## H. Schema Compatibility Policy
A) shape real atual; B) legado explicitamente suportado; C) desconhecido → erro controlado. `dividends: []` explícito = zero legítimo (sucesso).

## I. Unknown Schema Fail-Closed
Payload com `results` sem cashDividends em nenhum shape, ou sem nenhuma chave conhecida → `PROVIDER_SCHEMA_MISMATCH` por símbolo com métrica httpStatus preservada. Teste A3/A3b PASS.

## J. Root Cause 2 — Batch Poisoning
401 `INVALID_TOKEN` por ticker (cobertura/plano) com token válido derrubava o lote como falha global de auth.

## K. Symbol-Level Failure Model
`fetchConfirmedIncomeEvents` busca **um ticker por request** por classe de endpoint; `symbolResults[]` (ticker/endpointClass/status/httpStatus/errorCode); erros com `ticker` opcional (sem URL/segredo). Sucessos acumulam independente de falhas vizinhas.

## L. Partial Run Semantics
Sucessos + falhas → `partialFailure=true` e, na reconciliação, status PARTIAL (erros>0). Todos falham → FAILED. Sem falso SUCCEEDED.

## M. Provider 401 Per-Symbol Handling
Novo código `PROVIDER_SYMBOL_REJECTED` quando ≥1 símbolo obteve sucesso no mesmo token; `AUTHENTICATION_ERROR` global somente se **todos** os símbolos falharem com auth (teste C2). Credencial global inválida só com evidência global.

## N. Timeout / 429 / Malformed Isolation
Timeout→`TIMEOUT`, 429→`RATE_LIMIT`, schema→`PROVIDER_SCHEMA_MISMATCH` por símbolo, demais continuam (testes C3/C4/C5).

## O. Root Cause 3 — Matcher Permissiveness
Branches OR de igualdade de `rawRate`/`grossAmount` casavam recorrentes mensais de mesmo valor (11 candidatos MXRF11 → 10 AMBIGUOUS).

## P. Previous grossAmount OR Branch
Removidas as branches de amountPerUnit e grossAmount como identidade suficiente.

## Q. Hardened Identity Contract
Candidato ⇔ mesmo `assetId`+`incomeType`+`BRL`+não-CANCELLED **e** (recordDate= ∨ declaredDate= ∨ paymentDate=). Sem heurística fuzzy; sem identidade → sem match (NEW apenas pelo caminho pré-existente com entitlement provado).

## R. Amount as Supporting Evidence Only
Montantes só corroboram (sameNet no ramo de candidato único). Nunca estabelecem identidade.

## S. RecordDate Priority
RecordDate é o discriminador primário; declaredDate e paymentDate são dimensões de identidade corporativa aceitas. Canonical B3 MXRF11 tem recordDate null → identidade via paymentDate (exata, por evento).

## T. Revision Detection
Mesma identidade por data + campo divergente + autoridade permite (tier provedor ≥ canônico) → REVISION_REQUIRED (teste D4 com fonte MANUAL tier 30). Contra B3 tier 100, divergência permanece CONFLICT.

## U. Source Conflict Preservation
3 conflitos pré-fix preservados e ampliados com identidade correta: **11 conflitos** pós-fix, cada um com paymentDate exatamente igual ao canônico B3 correspondente, tier 100 > 50 fail-closed (nunca MATCH, nunca NEW).

## V. Ambiguous Match Semantics
Ambiguous apenas com identidade genuinamente não-única (ex.: dois canônicos com mesma data de identidade — teste D7). Ambiguidades por amount-equality **desapareceram** (10→0).

## W. MXRF11 Before/After Reconciliation
Pré: fetched13 matched0 new0 conflict3 ambiguous10 delta0. Pós: fetched13 matched0 **new2** revision0 **conflict11 ambiguous0** delta117.8. NEWs genuínos: canonical cobre payments ≤2026-10-15; provider NEWs pagam 2026-11-16 (record 2026-10-30) e 2026-12-14 (record 2026-11-30), entitlement 620 — não são falsos NEWs por hardening (§174 não disparado: nenhum evento com candidato por data virou NEW).

## X. FII Regression Preservation
13 parsed, rawRate/recordDate/entitlement/fingerprint inalterados (teste F/I + recheck real: inserted 0/deduped 13, fingerprints estáveis).

## Y. PETR4 Real Provider Validation
Adapter-only: HTTP 200, **180 observações**, errors=[], evento futuro DIVIDENDO (approvedOn 2026-12-02, recordDate 2026-12-21, paymentDate 2027-03-22, rawRate 0.3619396, verified no payload cru) + JCPs anunciados. Delta DB 0/0.

## Z. Mixed-Batch Real Validation
PETR4 200 (180 obs) + FESA4 401 → `PROVIDER_SYMBOL_REJECTED` isolado + MXRF11 200 (13 obs) = **193 observações**, sem `AUTHENTICATION_ERROR` global, delta DB 0/0.

## AA. Secret Redaction
Scan pré/pós `secretLeakMatches=0`; erros por símbolo serializados asseverados sem token (teste I); advisory de rotação preservado, nenhuma rotação automática.

## AB. Test Results
Suíte R1B nova: 22/22 (A schema×6, C isolamento×5, D matcher×D1–D7/E, F/H/I preservação). Regressão focada: **8 arquivos, 59/59 PASS** (R1B 22 + R1A 11 + R1 foundation 4 + discovery 4 + R0 3 + 26B 7+4+4). Typecheck income-engine PASS; API PASS após narrowing incidental documentado (união Transaction pré-existente em use-case untracked; semântica inalterada).

## AC. Build / Bundle
Build OK, guard APP-25A-A-R1 PASS. Bytes/SHA inalterados (10185207 / `22ADBEA9…`): adapter/use-case/reconciler fora do grafo do bundle Nest (desenho R1, execução via testes/driver) — delta não fabricado.

## AD. Owner DB Integrity
PG 18.6 atlas_local@5434: mig=65, tx=193, rev=291, FESA4=600 pré/pós; hashes tx/rev idênticos. Provider-layer: obs 13→13, runs 6→7 (1 run SUCCEEDED de recheck MXRF11, deduped 13).

## AE. Dashboard Parity
Pilot ready/summary/monthly/upcoming/history = 200; 1609.01 / 15944.35 / 20259.73 PARTIAL exatos.

## AF. Final Verdicts
`APP_26D_R1_R1B_STOCKS_SCHEMA_DRIFT_FIXED` · `APP_26D_R1_R1B_UNKNOWN_STOCKS_SCHEMA_FAIL_CLOSED_VALIDATED` · `APP_26D_R1_R1B_REAL_STOCKS_PROVIDER_PATH_VALIDATED` · `APP_26D_R1_R1B_PER_SYMBOL_FAILURE_ISOLATION_VALIDATED` · `APP_26D_R1_R1B_PARTIAL_RUN_SEMANTICS_VALIDATED` · `APP_26D_R1_R1B_RECURRING_EVENT_MATCHER_HARDENED` · `APP_26D_R1_R1B_AMOUNT_ONLY_IDENTITY_REMOVED` · `APP_26D_R1_R1B_SOURCE_CONFLICT_FAIL_CLOSED_PRESERVED` · `APP_26D_R1_R1B_FII_REAL_PATH_REGRESSION_PASS` · `APP_26D_R1_R1B_CANONICAL_291_EVENTS_UNCHANGED` · `APP_26D_R1_R1B_TRANSACTION_LEDGER_193_UNCHANGED` · `APP_26D_R1_R1B_MIGRATION_65_UNCHANGED` · `APP_26D_R1_R1B_PROVENTOS_DASHBOARD_PARITY_VALIDATED` · `APP_26D_R1_R1B_ZERO_SECRET_EXPOSURE_VALIDATED` · `PUSH=NOT_EXECUTED`.

## AG. HV01 Resume Readiness
`APP_26D_R1_R1B_READY_TO_RESUME_HV01` — retomar a **mesma** HV01 da amostra mista controlada → idempotência → restart → full opcional. Sem HV02, sem escrita assistida. Parar aqui (§183).

---

## Required Answers (134–153)
1. Parser lê `results[].data.cashDividends`? **YES**
2. Schema inesperado retorna zero silencioso? **NO** (`PROVIDER_SCHEMA_MISMATCH`)
3. PETR4 real produz observações? **YES — 180**
4. 401 derruba batch? **NO** (isolamento real provado)
5. Mixed produz PARTIAL? **YES** (semântica + partialFailure real)
6. 401 individual = auth global? **NO** quando outros símbolos provam token (`PROVIDER_SYMBOL_REJECTED`); todos-401 → global
7. grossAmount sozinho identifica? **NO**
8. amountPerUnit sozinho identifica? **NO**
9. recordDate/corporate identity forte? **YES**
10. 3 SOURCE_CONFLICT MXRF11 fail-closed? **YES — preservados e expandidos para 11 por identidade exata de paymentDate (tier 100)**
11. Ambiguidades amount-only desapareceram? **YES (10→0)**
12. Pós-fix MATCHED/NEW/REVISION/CONFLICT/AMBIGUOUS? **0 / 2 / 0 / 11 / 0** (MXRF11; NEWs genuínos pós-cobertura canônica)
13. FII funcional? **YES**
14. rawRate/recordDate/entitlement inalterados? **YES**
15. Revisions=291? **YES**
16. Transactions=193? **YES**
17. Migrations=65? **YES**
18. `/proventos` idêntico? **YES**
19. Token exposto? **NO**
20. Mesma HV01 retomável? **YES**
