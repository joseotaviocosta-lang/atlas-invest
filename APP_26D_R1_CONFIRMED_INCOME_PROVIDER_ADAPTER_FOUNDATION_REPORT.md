# PROJECT ATLAS — APP-26D-R1
## CONFIRMED INCOME PROVIDER ADAPTER FOUNDATION (`brapi.dev` · Migration #65 · Observation Layer · Cross-Source Reconciliation · DRY-RUN ONLY)

**Generated At:** `2026-12-15T15:05:00Z`  
**Workspace:** `C:\Projetos\atlas-invest`  
**Mode:** `DRY-RUN ONLY` (Zero writes to `income_event_revisions`, Zero writes to `transactions`, Zero `AUTO_WRITE`, Zero scraping fallback)  
**Git Push:** `NOT_EXECUTED`

---

## 1. Executive Summary & Verdicts

A fundação técnica da camada de provedores confirmados de proventos (`APP-26D-R1`) foi implementada, validada em banco scratch, migrada aditivamente no Owner DB canônico (após backup verificado por `pg_restore`), testada de ponta a ponta (45/45 testes passando entre API/Domínio e Web) e empacotada no bundle canônico `apps/api/dist/bundle.cjs`.

Em relação à execução ao vivo contra a API do `brapi.dev`, a verificação prévia read-only confirmou que `BRAPI_API_TOKEN` não está configurado no ambiente local (`hasBrapiToken = false`). Em estrita conformidade com as regras de segurança e fail-closed da fase:
- **Nenhuma credencial foi solicitada no chat**;
- **Nenhum fallback para scraping foi executado**;
- **Nenhuma resposta ao vivo do brapi foi fabricada**;
- O adaptador retornou `BRAPI_CREDENTIAL_NOT_CONFIGURED` de forma limpa, auditável e sem vazamento de segredos.

### Verdicts Emitidos

- `APP_26D_R1_MIGRATION_65_APPLIED_CLEANLY`
- `APP_26D_R1_OBSERVATION_LAYER_IMPLEMENTED`
- `APP_26D_R1_BRAPI_ADAPTER_IMPLEMENTED`
- `APP_26D_R1_CROSS_SOURCE_RECONCILIATION_IMPLEMENTED`
- `APP_26D_R1_DRY_RUN_ONLY_ENFORCED`
- `APP_26D_R1_ZERO_CANONICAL_INCOME_WRITES`
- `APP_26D_R1_ZERO_DUPLICATE_ECONOMIC_EVENTS`
- `APP_26D_R1_PROVENTOS_DASHBOARD_PARITY_PRESERVED`
- `APP_26D_R1_OWNER_DB_INTEGRITY_PRESERVED`
- `APP_26D_R1_SECRET_REDACTION_VERIFIED`
- `APP_26D_R1_BRAPI_CREDENTIAL_NOT_CONFIGURED` *(gate honesto para o dry-run live contra `brapi.dev`)*
- **Next Recommended Gate:** `APP-26D-R1-HV01` (execução de dry-run real e homologação humana após provisionamento local de `BRAPI_API_TOKEN` em ambiente seguro, **sem** habilitar `AUTO_WRITE`).

---

## 2. Canonical Owner DB Baseline & Integrity Proof

- **Cluster:** `PostgreSQL 18.6 on x86_64-windows, compiled by msvc-19.44.35228, 64-bit`
- **Data Directory:** `C:/Users/joseo/AppData/Local/Atlas/pg_data`
- **Connection:** `127.0.0.1:5434/atlas_local`
- **Obsolete Docker Container (`atlas_postgres_dev5434`):** `STOPPED`

| Metric | Pre-Migration | Post-Migration | Delta | Status |
|---|---:|---:|---:|---|
| `transactions` | `193` | `193` | `0` | UNCHANGED |
| `_prisma_migrations` | `64` | `65` | `+1` | ADDITIVE ONLY |
| `income_event_revisions` | `291` | `291` | `0` | UNCHANGED |
| `income_event_observations` | *(n/a)* | `0` | `0` | READY |
| `income_provider_sync_runs` | *(n/a)* | `0` | `0` | READY |
| `FESA4` quantity (no split) | `600` | `600` | `0` | EXACT |
| Closed assets (`12/12`) | `12/12 match` | `12/12 match` | `0` | EXACT |
| Canonical Tx Set SHA-256 | `be2fc813f705ddd722f1b2a806f531155ee5d42a62eca8ebbbcd43e42b4a8619` | `be2fc813f705ddd722f1b2a806f531155ee5d42a62eca8ebbbcd43e42b4a8619` | `0` | IDENTICAL |

### `/proventos` Canonical Parity (Pre vs. Post)
- **A receber (`2026-11-30`):** `R$ 1.609,01` (`25` eventos: `20 PAYABLE`, `5 ENTITLED` com `paymentDate = null`) — **100% idêntico**
- **Recebido no ano (`Jan–Out/2026`):** `R$ 15.944,35` (`PARTIAL`) — **100% idêntico**
- **TTM (`Últimos 12 meses`):** `R$ 20.259,73` (`PARTIAL`) — **100% idêntico**

---

## 3. Backup & Migration #65 Proof

### Verified Pre-Migration Backup
- **File:** `hv-logs/app-26d-r1-backup-20261215T150320Z.dump`
- **Size:** `3,941,029 bytes`
- **SHA-256:** `84b0daf1a660c107b27e936252acff48cd3033e63a62e1590fa1fcfe6cfb740e`
- **Readability (`pg_restore --list`):** `580` TOC entries verified

### Scratch DB Gate (`atlas_app26d_r1_scratch`)
- **Migrations Applied:** `65`
- **Dedupe Verification:** `run1Inserted = 1`, `run2Deduped = 1`, `syncRunsCreated = 2`
- **Cleanup:** `droppedCleanly = true`

### Migration #65 Scope
- **Migration:** `packages/database/prisma/migrations/20261215120000_add_income_provider_observations_and_sync_runs/migration.sql`
- **Tables Added (Additive Only):**
  1. `income_provider_sync_runs` (`id`, `portfolio_id`, `provider`, `mode`, `status`, `started_at`, `finished_at`, `requested_assets`, counters por outcome, `projected_receivable_delta`, `error_summary`, `created_at`)
  2. `income_event_observations` (`id`, `sync_run_id`, `portfolio_id`, `provider`, `provider_event_id`, `provider_source_type`, `source_authority_tier`, `ticker`, `asset_id`, `normalized_income_type`, `currency`, `declared_date`, `record_date`, `ex_date`, `payment_date`, `amount_per_unit NUMERIC(38,18)`, `gross_amount NUMERIC(38,18)`, `raw_payload_hash`, `observation_fingerprint`, `adapter_version`, `observed_at`, `normalized_payload`, `created_at`)
- **Unique Constraint (Idempotent Polling):** `income_event_observations_portfolio_fingerprint_uniq` em `(portfolio_id, observation_fingerprint)` — garantindo que polling repetido da mesma resposta não infla nem `income_event_observations` nem `income_event_revisions`.

---

## 4. Architecture & Implemented Modules

1. **Database Schema & Append-Only Repositories (`@atlas/database`):**
   - `packages/database/prisma/schema.prisma` (`IncomeProviderSyncRunRecord`, `IncomeEventObservationRecord`)
   - `packages/database/src/repositories/income-provider-observation.repository.ts`:
     - `IncomeProviderSyncRunRepository` (`create`, `complete`, `findById`, `listByPortfolio`)
     - `IncomeEventObservationRepository` (**estritamente append-only**, `appendIfAbsent`, `listByPortfolio`, `listBySyncRun`, `countByPortfolio` — sem métodos `update` ou `delete`)
2. **Provider-Agnostic Pure Reconciler (`@atlas/income-engine`):**
   - `packages/income-engine/src/provider-reconciliation.ts`:
     - Interface agnóstica `IConfirmedIncomeProviderAdapter` (zero vazamento de schema `brapi.dev` para domínio/aplicação)
     - Hierarquia de autoridade preservada: `OFFICIAL_B3_PRIMARY (100) > OFFICIAL_ISSUER_CVM (90) > OFFICIAL_BROKER_ACCOUNT (80) > COMMERCIAL_MARKET_DATA (50) > USER_MANUAL (30)`
     - Reconciliação determinística cross-source sobre `Decimal.js` com os 10 outcomes canônicos: `MATCHED_EXISTING_EVENT`, `NEW_CONFIRMED_EVENT`, `REVISION_CANDIDATE`, `AMBIGUOUS_MATCH`, `SOURCE_CONFLICT`, `UNRESOLVED_ASSET`, `UNSUPPORTED_INCOME_TYPE`, `INSUFFICIENT_ELIGIBILITY_EVIDENCE`, `NOT_ENTITLED_ZERO_HOLDING`, `INVALID_PROVIDER_PAYLOAD`
     - Guarda fail-closed de anomalia `ANOMALOUS_RECEIVABLE_DELTA` para delta projetado `> R$ 50.000,00`
     - Suporte explícito a `paymentDate = null`, custo desconhecido (`FESA4`), elegibilidade histórica estrita por `recordDate` (nunca quantidade atual) e separação de moeda BRL/USD.
3. **Brapi.dev Adapter (`apps/api`):**
   - `apps/api/src/infrastructure/income-providers/brapi-income.provider.ts`:
     - Endpoints: `/api/v2/stocks/dividends` (ações/BDRs/ETFs) e `/api/v2/fii/dividends` (FIIs) com `includeRaw=true`
     - Preferência estrita por `rawRate` (sem fallback silencioso para `rate` ajustado por split)
     - Mapeamento de labels: `DIVIDENDO -> DIVIDEND`, `JCP -> JCP`, `RENDIMENTO -> FII_INCOME`; labels desconhecidos -> `UNSUPPORTED_INCOME_TYPE`
     - `lastDatePrior -> recordDate`; `paymentDate = null` preservado sem substituição por data fake
     - Validação Zod de payload, timeout/retries limitados, redação de segredos (`redactProviderSecret`) e retorno limpo `BRAPI_CREDENTIAL_NOT_CONFIGURED` quando `BRAPI_API_TOKEN` está ausente.
4. **Dry-Run Use Case (`apps/api`):**
   - `apps/api/src/application/portfolios/run-income-provider-dry-run.use-case.ts`:
     - Exclusivamente `DRY_RUN` (nenhum modo `AUTO_WRITE` implementado ou exposto)
     - Executa replay histórico por `recordDate` via `@atlas/portfolio-engine` (respeitando `BUY`, `SELL`, `SPLIT`, `REVERSE_SPLIT`, `BONUS`, `OPENING_POSITION`, `TRANSFER_*`)
     - Nunca grava em `income_event_revisions` nem em `transactions`.

---

## 5. Verification, Tests & Bundle Provenance

### Automated Test Suites (45/45 Passed)
- `tests/api/app-26d-r1-income-provider-adapter-foundation.test.ts` — **4/4 PASS** (normalization, rawRate vs adjusted, unknown label fail-closed, secret redaction, missing token fail-closed, cross-source matching, authority hierarchy `SOURCE_CONFLICT`, historical eligibility on `recordDate`, `FESA4` unknown cost, `paymentDate = null`, idempotent dry-run, `ANOMALOUS_RECEIVABLE_DELTA`, zero canonical writes)
- `tests/api/app-26d-r0-provider-selection.test.ts` — **3/3 PASS**
- `tests/api/app-26d-income-provider-discovery.test.ts` — **4/4 PASS**
- `tests/api/app-26b-r2-income-data-quality-coverage.test.ts` — **4/4 PASS**
- `tests/api/app-26b-r1-income-import-and-reconciliation.test.ts` — **4/4 PASS**
- `tests/api/app-26b-income-foundation.test.ts` — **7/7 PASS**
- `tests/api/app-25c-r3-r1a-fesa4-opening-sell-write.test.ts` — **5/5 PASS**
- `tests/api/app-25a-b-r1-xp-atlas-reconciliation.test.ts` — **10/10 PASS**
- `tests/web/app-26c-proventos-dashboard.test.tsx` — **4/4 PASS**

### Canonical API Bundle
- **File:** `apps/api/dist/bundle.cjs`
- **Size:** `10,185,207 bytes`
- **SHA-256:** `22adbea98619a3835ee86feb605430246e313e1770b34848faf055aaa40d2ff8`
- **APP-25A-A-R1 cost-evidence overlay guard:** `PASS`
- **Secret Leak Scan (`hv-logs/app-26d-r1-*`):** `0` matches

---

## 6. Direct Answers to Required Questions

1. **Migration #65 foi aplicada de forma estritamente aditiva?** Sim (`64 -> 65`), validada primeiro em `atlas_app26d_r1_scratch` e aplicada em `atlas_local` após backup verificado (`3,941,029 bytes`, TOC `580`).
2. **Quantas tabelas foram adicionadas?** Exatamente 2: `income_provider_sync_runs` e `income_event_observations`.
3. **Houve qualquer alteração em `transactions` ou `income_event_revisions`?** Não (`transactions = 193`, hash idêntico; `income_event_revisions = 291`).
4. **A camada de observações é append-only?** Sim; `IncomeEventObservationRepository` não expõe `update` nem `delete`.
5. **Como polling repetido é tratado?** Deduplicação determinística por `(portfolio_id, observation_fingerprint)` via `appendIfAbsent`, comprovada em scratch DB (`run1Inserted=1`, `run2Deduped=1`).
6. **Existe vazamento de tipos brutos do `brapi.dev` para o domínio?** Não; o domínio usa exclusivamente `IConfirmedIncomeProviderAdapter` e `NormalizedProviderIncomeObservation`.
7. **Como `rawRate` vs `rate` ajustado é tratado?** O adaptador exige `rawRate` (`includeRaw=true`) e falha fechado (`INVALID_PROVIDER_PAYLOAD`) se apenas valor ajustado estiver presente sem taxa bruta.
8. **Como labels desconhecidos são tratados?** Fail-closed como `UNSUPPORTED_INCOME_TYPE` (sem forçar `OTHER`).
9. **Como `lastDatePrior` e `paymentDate = null` são mapeados?** `lastDatePrior` mapeia para `recordDate`; `paymentDate = null` é preservado como `null` (sem data fake).
10. **Como `brapi.dev` (tier 50) interage com evidência B3 (100) ou XP (80)?** Conflitos de valor/data contra fonte de maior autoridade são bloqueados como `SOURCE_CONFLICT`, nunca sobrescritos.
11. **A elegibilidade histórica usa quantidade atual?** Não; calcula estritamente via replay determinístico na `recordDate` (`@atlas/portfolio-engine`).
12. **Custo desconhecido (`FESA4`) bloqueia elegibilidade de provento?** Não; `FESA4` com `600` cotas elegíveis calcula provento normalmente.
13. **O modo `AUTO_WRITE` foi implementado?** Não; apenas `DRY_RUN`.
14. **A guarda `ANOMALOUS_RECEIVABLE_DELTA` está ativa?** Sim (`> R$ 50.000,00` marca anomalia fail-closed).
15. **O dry-run live contra `brapi.dev` foi executado?** Não, pois `BRAPI_API_TOKEN` não está configurado localmente (`APP_26D_R1_BRAPI_CREDENTIAL_NOT_CONFIGURED`). Nenhum dado foi fabricado e nenhum scraping foi utilizado.
16. **Algum segredo vazou em logs ou artefatos?** Não (`secret_leak_matches = 0` e `redactProviderSecret` testado unitariamente).
17. **A paridade do `/proventos` foi preservada?** Sim (`100%`: `R$ 1.609,01` receivable, `R$ 15.944,35` YTD, `R$ 20.259,73` TTM `PARTIAL`).
18. **Qual é o próximo passo seguro?** Configurar `BRAPI_API_TOKEN` localmente (fora do Git/chat) e executar `APP-26D-R1-HV01` em modo `DRY_RUN` para validar respostas reais do `brapi.dev` contra os 291 eventos canônicos antes de qualquer decisão sobre escrita assistida.

---

## 7. Generated Artifacts

- `hv-logs/app-26d-r1-backup-20261215T150320Z.dump`
- `hv-logs/app-26d-r1-migration65-validation.json`
- `hv-logs/app-26d-r1-owner-db-integrity.json`
- `hv-logs/app-26d-r1-canonical-income-integrity.json`
- `hv-logs/app-26d-r1-dashboard-parity.json`
- `hv-logs/app-26d-r1-observation-layer-validation.json`
- `hv-logs/app-26d-r1-brapi-provider-config.json`
- `hv-logs/app-26d-r1-brapi-normalization-validation.json`
- `hv-logs/app-26d-r1-cross-source-reconciliation.json`
- `hv-logs/app-26d-r1-dry-run-results.json`
- `hv-logs/app-26d-r1-dry-run-idempotency.json`
- `hv-logs/app-26d-r1-secret-redaction-validation.json`
- `hv-logs/app-26d-r1-provider-adapter.log`
