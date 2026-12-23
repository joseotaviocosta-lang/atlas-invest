# APP-26D-R1-R1A — brapi Query-Param Authentication Hotfix & Regression

> Hotfix estritamente de esquema de autenticação. DRY-RUN ONLY preservado. Zero escritas canônicas/transacionais. PUSH: `NOT_EXECUTED`.

## A. Executive Summary
`Authorization: Bearer` removido do `BrapiIncomeProviderAdapter`; token agora via query parameter `?token=` (URLSearchParams, encoding correto), sem fallback Bearer e sem enviar ambos. Probe real via adapter: **stocks 200, FII 200**, 13 observações normalizadas, delta DB provider-layer **0/0**. Testes focados 37/37. Canonical 193/291 e hashes inalterados; dashboard/API idênticos; segredo ausente de logs/erros/artefatos (scan 0 pré/pós). Pronto para retomar a **mesma** HV01.

## B. HV01 Block Context
HV01 (exec. 2) bloqueada: adapter 401 nos dois endpoints; probe manual `?token=` PETR4 → 200. Veredito `APP_26D_R1_HV01_BLOCKED` (Classe C), sem fix dentro do HV.

## C. Root Cause
`apps/api/src/infrastructure/income-providers/brapi-income.provider.ts` enviava `Authorization: Bearer <token>` (ex-linha ~235), rejeitado pelos endpoints v2 de dividendos. Código: `APP_26D_R1_R1A_AUTH_ROOT_CAUSE_CONFIRMED`.

## D. Scope
Somente: construção de URL/auth no adapter, extensão de redaction (forma URL-encoded), testes de regressão de auth, artifacts/report, rebuild de bundle. Driver HV local ganhou modo `probe` read-only (sem escrita).

## E. Non-Goals
Sem alteração de reconciliação, identidade, tiers, entitlement, Migration #65 (65→65), schemas, canonical income, transactions, `/proventos`, UI, R2 ou auto-write. Sem HV02. Sem full-portfolio run nesta fase.

## F. Previous Bearer Authentication
Header `Authorization: Bearer` em toda chamada; 401 provado em HV01 para stocks e FII.

## G. Correct Query-Param Authentication
`buildBrapiDividendsUrl`: `URLSearchParams({symbols, includeRaw:'true', token})` (+`startDate` opcional preservado). Headers enviados: apenas `Accept: application/json`. Sem Bearer, sem dual-send, sem fallback.

## H. URL Construction
Base `https://brapi.dev` + path do endpoint + query via `URLSearchParams.toString()` (encoding correto, sem concatenação crua).

## I. Secret Handling
Token lido de `BRAPI_API_TOKEN` (contrato preservado). Nunca logado: URL completa proibida em log; métricas carregam só `endpointClass/assetCount/httpStatus/durationMs/timestamp`. Sem hash/prefixo/sufixo/length emitidos.

## J. Error Redaction
`redactProviderSecret` estendida: remove forma plain e `encodeURIComponent(secret)` de mensagens de erro (catch do fetch já redigia; URLs em erros de terceiros são sanitizadas). Testes E/F/N PASS.

## K. Telemetry Redaction
`requestMetrics` e erros serializados asseverados sem segredo em teste (D/O). Adapter não lê `res.url`; nenhum handler loga URL.

## L. Stocks Endpoint
`/api/v2/stocks/dividends` — probe real PETR4: **HTTP 200** (422ms). Código `APP_26D_R1_R1A_REAL_STOCK_PROVIDER_PROBE_VALIDATED`.

## M. FII Endpoint
`/api/v2/fii/dividends` — probe real MXRF11: **HTTP 200** (303ms). Código `APP_26D_R1_R1A_REAL_FII_PROVIDER_PROBE_VALIDATED`.

## N. includeRaw Preservation
`includeRaw=true` preservado nos dois endpoints (testes K/L + probe real). Código respeitado.

## O. Missing Token Behavior
Fail-closed: `BRAPI_CREDENTIAL_NOT_CONFIGURED`, zero chamadas fetch (teste G).

## P. Invalid Token Behavior
401/403 pós-fix → `AUTHENTICATION_ERROR` explícito, distinto de env ausente (teste H). Sem retry excessivo de auth (contrato preservado).

## Q. Rate Limit Behavior
429 → retry conforme `maxRetries`, depois `RATE_LIMIT` (teste I, inalterado).

## R. Timeout Behavior
AbortController/timeout preservados; abort → `TIMEOUT` redigido (teste J).

## S. Unit Tests
Nova suíte `tests/api/app-26d-r1a-brapi-query-param-auth.test.ts` (11 casos A–O + smoke de normalização inalterada: DIVIDENDO→DIVIDEND, `rawRate` bruto ≠ `rate` ajustado, `lastDatePrior`→recordDate, paymentDate null).

## T. Auth Regression Tests
Focados: r1a 11/11 + adapter foundation R1 4/4 PASS.

## U. Real PETR4 Probe
Adapter-only (sem use-case/DB): stocks 200, erros=[], observações retornadas; delta observations/syncRuns = 0/0. Body bruto não persistido; amostra segura em `hv-logs/app-26d-r1-r1a-real-provider-probe.json` (ticker/tipo/datas/rawRate/tier).

## V. Optional Real FII Probe
MXRF11: 200; amostras `RENDIMENTO→FII_INCOME`, recordDate 2026-11-30, paymentDate 2026-12-14, rawRate 0.095, tier 50.

## W. Secret Leak Scan
Pré-probe e pós-probe: `secretLeakMatches=0` (repo/hv-logs/report/log/outputs). Advisory preservado: token esteve em 3 relatórios locais untracked pré-existentes (redatados na HV01); se compartilhados externamente, rotação recomendada ao operador — nenhuma rotação automática aqui.

## X. Owner DB Integrity
PG 18.6 `127.0.0.1:5434/atlas_local`: mig=65, tx=193, rev=291, FESA4=600 pré/pós.

## Y. Canonical Income Integrity
Hash `income_event_revisions` idêntico pré/pós (`02b92b2d…`); writer canônico não tocado (delta provider-layer 0; syncRuns=1 absoluto é a linha FAILED pré-existente da HV01 bloqueada).

## Z. Dashboard Parity
Pilot `/ready` + summary/monthly/upcoming/history = 200; valores 1609.01/15944.35/20259.73 PARTIAL; hash do summary idêntico ao baseline HV01.

## AA. Bundle Build
`build-api-bundle.ts` OK, guard APP-25A-A-R1 PASS. Bytes/SHA inalterados (10.185.207 / `22ADBEA9…`): adapter não integra o grafo do bundle Nest (execução via use-case em testes/driver HV, desenho R1) — hotfix presente na fonte exercitada por testes+probe.

## AB. Pilot Runtime
`pnpm start:api:pilot` → `start-api-pilot.cjs` → `bundle.cjs`, `DATABASE_URL=…/atlas_local@5434`, PID 19268, ready=200.

## AC. Regression Results
7 arquivos / 37 testes PASS: r1a-auth (11), r1-adapter-foundation (4), 26d-discovery (4), 26d-r0-selection (3), 26b-foundation (7), 26b-r1-import/reconciliation (4), 26b-r2-data-quality (4). Sem regressão de normalização (nenhum drift semântico — blocker §132 não disparado).

## AD. Final Verdicts
`APP_26D_R1_R1A_AUTH_ROOT_CAUSE_CONFIRMED` · `APP_26D_R1_R1A_BRAPI_QUERY_PARAM_AUTH_IMPLEMENTED` · `APP_26D_R1_R1A_BEARER_AUTH_REMOVED` · `APP_26D_R1_R1A_QUERY_TOKEN_REDACTION_VALIDATED` · `APP_26D_R1_R1A_REAL_STOCK_PROVIDER_PROBE_VALIDATED` · `APP_26D_R1_R1A_REAL_FII_PROVIDER_PROBE_VALIDATED` · `APP_26D_R1_R1A_ZERO_CANONICAL_INCOME_WRITES_VALIDATED` · `APP_26D_R1_R1A_TRANSACTION_LEDGER_193_UNCHANGED_VALIDATED` · `APP_26D_R1_R1A_CANONICAL_291_EVENTS_UNCHANGED_VALIDATED` · `APP_26D_R1_R1A_PROVENTOS_DASHBOARD_PARITY_VALIDATED` · `APP_26D_R1_R1A_API_BUNDLE_VALIDATED` · `PUSH=NOT_EXECUTED`.

## AE. HV01 Resume Readiness
`APP_26D_R1_R1A_READY_TO_RESUME_HV01` — retomar a **mesma** APP-26D-R1-HV01 desde FIRST REAL PROVIDER FETCH (amostra controlada → idempotência → full se gates passarem). Não criar HV02. Não habilitar auto-write. Pare aqui (§135).

---

## Required Answers (101–112)
1. Adapter ainda envia Bearer? **NO**
2. Token via query param aceito? **YES**
3. Token em logs/errors/artifacts? **NO** (scan 0, testes de redaction PASS)
4. Stocks 200 no probe real? **YES**
5. FII 200 no probe real? **YES** (MXRF11)
6. includeRaw=true preservado? **YES**
7. Normalização financeira inalterada? **YES** (diff restrito a auth/redaction; smoke + suítes PASS)
8. Revisions = 291? **YES**
9. Transactions = 193? **YES**
10. `/proventos` canonicamente idêntico? **YES**
11. Segredo exposto após hotfix? **NO**
12. Mesma HV01 pode ser retomada? **YES**
