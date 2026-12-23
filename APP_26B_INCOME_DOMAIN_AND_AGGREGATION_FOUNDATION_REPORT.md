# PROJECT ATLAS — APP-26B
# INCOME DOMAIN & AGGREGATION FOUNDATION REPORT

**Arquitetura:** `Option C — Canonical Hybrid (Append-Only Income Event Revisions + Paid Transaction Link + Shared Pure @atlas/income-engine)`  
**Data de Referência:** `2026-12-14`  
**Owner DB Cluster:** `PostgreSQL 18.6` (`C:\Users\joseo\AppData\Local\Atlas\pg_data`, `127.0.0.1:5434/atlas_local`)  
**Migrations:** `63 → 64` (`20261214203000_add_income_event_revisions`, estritamente aditiva)  
**Owner DB Financial Ledger Writes:** `0` (`transactions = 193` inalteradas, `income_event_revisions = 0`)  
**External Provider Calls:** `0` | **Git Push:** `NOT_EXECUTED`

---

## A. Executive Summary

A fase **APP-26B — Income Domain & Aggregation Foundation** implementou a fundação técnica canônica para o domínio de **Proventos** no Project Atlas seguindo estritamente a **Opção C (Híbrido Canônico)**:

1. **Motor puro compartilhado (`packages/income-engine` / `@atlas/income-engine`):** zero I/O, zero rede, zero float IEEE 754 (`Decimal.js` encapsulado via `@atlas/domain` `Money`/`Quantity`), com identidade estável (`identityKey`), replay histórico na Data COM (`resolveHistoricalEligibleQuantity` via `@atlas/portfolio-engine`), projeção canônica append-only com guarda anti-duplicidade para transações legadas (`projectCanonicalIncomeEvents`) e agregador completo (`aggregatePortfolioIncome`: mensal, anual/YTD, TTM, MoM, YoY, top contributors, por tipo, upcoming, `CONFIRMED_PAYMENT_DATE_UNKNOWN`, `receivableBalance`, `dataQuality` fail-closed).
2. **Persistência append-only (`income_event_revisions`, migration #64):** tabela aditiva em `packages/database/prisma/schema.prisma` com `IncomeEventRevisionRepository` estritamente append-only (sem `update` nem `delete`), proteção cross-portfolio, unicidade `(portfolio_id, identity_key, revision_number)` e índice único parcial em `(portfolio_id, paid_transaction_id) WHERE paid_transaction_id IS NOT NULL AND status = 'PAID'`.
3. **API Read-Only (`CanonicalIncomeController` + `GetCanonicalIncomeUseCase`):** 4 endpoints read-only sob `/api/v1/portfolios/:portfolioId/income/{summary,monthly,upcoming,history}`, servidos sobre o motor único `@atlas/income-engine` e empacotados no bundle `apps/api/dist/bundle.cjs` com `APP-25A-A-R1 cost-evidence overlay guard: PASS`.
4. **Integridade do Owner DB:** backup obrigatório gerado e validado (`hv-logs/app-26b-backup-20261214T232802Z.dump`, `3.903.510 bytes`, `580` linhas TOC), integração completa validada em banco scratch isolado (`atlas_app26b_scratch`, removido ao final), migration #64 aplicada ao Owner DB mantendo **`transactions = 193`** (delta `0`), **`FESA4 = 600`**, **12/12 closed assets exatos** e **`CRM` USD intacto**.

---

## B. Canonical Runtime Baseline

Confirmado antes e depois da execução:
- **PostgreSQL:** `18.6 on x86_64-windows` | **Data Directory:** `C:\Users\joseo\AppData\Local\Atlas\pg_data`
- **Database / Port:** `atlas_local` / `5434`
- **Container obsoleto `atlas_postgres_dev5434`:** `STOPPED` (`Exited (0)`)
- **Pré-migration:** `transactions = 193`, `migrations = 63`, `OPENING_POSITION = 1`, `FESA4 = 600` (`0` SPLIT), `income BRL = 0`, `income USD = 1` (`CRM`), `provisioned = 0`.

---

## C. Scope

- Novo pacote puro `packages/income-engine` (`@atlas/income-engine`).
- Novo modelo Prisma `IncomeEventRevisionRecord` (`income_event_revisions`), migration aditiva #64 e `IncomeEventRevisionRepository` (append-only).
- Novos endpoints read-only `GET /api/v1/portfolios/:portfolioId/income/{summary,monthly,upcoming,history}`.
- Rebuild de `@atlas/database` e `apps/api/dist/bundle.cjs`.
- Validação em banco scratch isolado + aplicação controlada da migration #64 + suítes unitárias, de integração e regressão + 8 artefatos JSON + log.

---

## D. Non-Goals

Estritamente fora de escopo (não executados):
- Importação de arquivos B3/XP (`APP-26B-R1`), auto-provisioning / providers externos (`APP-26D`), dashboard visual completo (`APP-26C`), backfill sintético no Owner DB, reescrita de Tax Engine / Performance / Excel.

---

## E. Selected Architecture

**Opção C — Híbrido Canônico:**
- `income_event_revisions` (append-only) armazena o ciclo de vida completo de eventos corporativos de proventos (`ANNOUNCED -> ENTITLED -> PAYABLE -> PAID | CANCELLED`) com provenance estruturada.
- `transactions` permanece o ledger imutável de liquidações financeiras efetivadas.
- Ao liquidar (`PAID`), a revisão vincula-se 1:1 via `paidTransactionId` à transação imutável correspondente em `transactions`.
- `@atlas/income-engine` é o motor único de projeção e agregação para API, futuro Dashboard, futura unificação do Excel e futuro bucket `INCOME_RECEIVABLE` da reconciliação XP.

---

## F. Income Event vs Financial Transaction

- **Income Event (`income_event_revisions`):** direito corporativo/recebível que pode existir antes do pagamento, sofrer revisões de data/valor e carregar `declaredDate`, `recordDate`, `exDate`, `paymentDate`, `eligibleQuantity`, `amountPerUnit` e `provenance`.
- **Financial Transaction (`transactions`):** liquidação efetiva realizada no ledger (`DIVIDEND`, `JCP`, `FII_INCOME`). Proventos provisionados **nunca** criam transações financeiras prematuras.

---

## G. Persistence Model

Modelo `IncomeEventRevisionRecord` (`income_event_revisions`) em `packages/database/prisma/schema.prisma`:
- Colunas financeiras em `DECIMAL(38,18)`, datas civis em `@db.Date` (UTC-safe via `DateConverter`), timestamps em `TIMESTAMPTZ(6)`, `metadata` em `JSONB`.
- FKs conservadoras: `ON DELETE RESTRICT` para `account` (composta `(account_id, portfolio_id)`), `asset` e `paid_transaction`; `ON DELETE CASCADE` apenas para `portfolio`.
- Constraints: `CHECK` de tipos/status/valores não-negativos, `UNIQUE (portfolio_id, identity_key, revision_number)`, e índice único parcial `UNIQUE (portfolio_id, paid_transaction_id) WHERE paid_transaction_id IS NOT NULL AND status = 'PAID'`.

---

## H. Append-Only Revision Contract

`IncomeEventRevisionRepository` (`packages/database/src/repositories/income-event-revision.repository.ts`) expõe exclusivamente `appendRevision`, `findByPortfolioId`, `findByIdentityKey` e `findByPaidTransactionId`. Zero métodos `update` ou `delete`. Revisões anteriores permanecem integralmente preservadas para auditoria.

---

## I. Identity Key Contract

`buildIncomeEventIdentityKey` (`packages/income-engine/src/identity.ts`) gera `INC:<sha256_32>` a partir de:
`portfolioId | accountId | assetId | incomeType | entitlementDate (recordDate ?? exDate ?? declaredDate ?? paymentDate) | sourceIdentity`

Campos mutáveis (`paymentDate`, `amountPerUnit`, `grossAmount`) ficam **fora** da chave quando `recordDate`/`sourceIdentity` existem, permitindo revisões de data de pagamento (Cenário F) e de valor (Cenário G) sob o mesmo `identityKey` sem colisões.

---

## J. Event Status Model

Estados canônicos suportados: `ANNOUNCED`, `ENTITLED`, `PAYABLE`, `PAID`, `CANCELLED`.
Ordem determinística de resolução: maior `revisionNumber` → precedência de status → `observedAt` → `id`.

---

## K. Received vs Provisioned Semantics

- `PAID` → `productStatus = 'RECEIVED'`
- `ENTITLED` / `PAYABLE` (com `eligibleQuantity > 0` ou provenance oficial B3/XP) → `productStatus = 'PROVISIONED'`
- `ANNOUNCED` (sem entitlement comprovado) e `CANCELLED` → `productStatus = null` (**fail-closed**: nunca entram em `PROVISIONED` nem `RECEIVED`).

---

## L. Date Semantics

Suporte explícito e nullable para `declaredDate`, `recordDate` (Data COM), `exDate` e `paymentDate` (`YYYY-MM-DD` validados via `LocalDate.from`). Nenhuma data ausente é fabricada com data de importação ou fim de mês.

---

## M–P. Eligible Quantity, Historical Replay, Corporate Actions & Cost-Basis Independence

`resolveHistoricalEligibleQuantity` (`packages/income-engine/src/eligibility.ts`) delega a `PortfolioReplayEngine.replay({ portfolioId, transactions, asOfDate: entitlementDate })`:
- Usa estritamente a custódia histórica na Data COM (nunca quantidade atual — Cenário I).
- Respeita `SPLIT`, `REVERSE_SPLIT`, `BONUS`, `SUBSCRIPTION`, `TRANSFER_IN`/`OUT`, `BUY`, `SELL`, `OPENING_POSITION` (Cenário J).
- Custo desconhecido (`costBasisStatus === 'INCOMPLETE'`, ex.: `FESA4`) **não** bloqueia elegibilidade quando a quantidade na Data COM é comprovada > 0 (Cenário K).

---

## Q–S. Financial Amount Contract, Decimal Precision & Currency Separation

- `computeIncomeAmounts` (`packages/income-engine/src/identity.ts`) usa exclusivamente `@atlas/domain` `Money` e `Quantity` (`Decimal.js`). Zero JS floats.
- `grossAmount = eligibleQuantity × amountPerUnit`; `netAmount = grossAmount - withholdingTax`. Quando `withholdingTax` é `null`, `netAmount = grossAmount` (nunca infere IRRF).
- Arredondamento `HALF_UP` via `BigInt` (`roundDecimalHalfUp`) aplicado apenas em médias/percentuais de exibição; somas internas preservam precisão arbitrária.
- Segregação estrita por moeda (`scopeCurrency = 'BRL'` default; USD excluído e contabilizado em `excludedForeignEventsCount` / `excludedCurrencies`, sem conversão FX implícita).

---

## T–W. Provenance, Paid Link, Legacy Compatibility & No-Double-Count

- Cada revisão persiste `sourceType`, `sourceName`, `sourceReference`, `externalId`, `observedAt` e `metadata`.
- `projectCanonicalIncomeEvents` combina revisões append-only com transações legadas pagas (`DIVIDEND`, `JCP`, `FII_INCOME`), mantendo o evento USD `CRM` da Avenue 100% operacional sem exigir backfill.
- **Guarda anti-duplicidade:** se uma revisão `PAID` referencia `paidTransactionId`, a transação legada correspondente é suprimida da projeção legada — garantindo exatamente **1 evento econômico** na transição `PROVISIONED -> PAID`.

---

## X–AE. Shared Income Engine, Aggregations, Data Quality & Upcoming

Implementado em `packages/income-engine/src/aggregation.ts`:
- **Mensal (`monthlySeries`):** Jan–Dez com `receivedGross/Tax/Net` e `provisionedGross/Tax/Net` separados + `byType` + `dataQuality`.
- **Anual / YTD (`annualSummary`):** `receivedYtd*`, `provisionedCurrentYear*`, `priorYearSamePeriodNet`, `highestMonth`, `lowestMonth`, `yoy`, `dataQuality`.
- **TTM (`trailing12Months`):** janela exata de 12 meses calendário (`windowStart..windowEnd`), `grossIncome`, `taxTotal`, `netIncome`, `monthlyAverageNet` (`null` se `INSUFFICIENT_DATA`), `payingAssetsCount`, `contributionByAsset`.
- **Comparativos (`comparatives`):** MoM, Same-Month YoY e YTD YoY estritamente `received` vs `received`, com guarda de denominador zero (`deltaPercent = null`, nunca `+100%`) e supressão de `%` quando qualidade é `PARTIAL` ou `INSUFFICIENT_DATA`.
- **Top Contributors:** ranqueados por `receivedNet` (visão principal), expondo também `receivedGross`, `receivedTax` e `sharePercent`.
- **Upcoming & Unknown Payment Date:** `upcoming.dated` (ordenado por `paymentDate ASC`) + `upcoming.paymentDateUnknown` (`CONFIRMED_PAYMENT_DATE_UNKNOWN`, nunca forçado em mês) + `receivableBalance` (`INCOME_RECEIVABLE = sum(provisioned not paid)`).

---

## AF. API Read Models

Implementados em `apps/api/src/modules/portfolios/canonical-income.controller.ts` e `apps/api/src/application/portfolios/get-canonical-income.use-case.ts` (estritamente read-only, protegidos por `JwtAuthGuard` + isolamento por usuário):
- `GET /api/v1/portfolios/:portfolioId/income/summary`
- `GET /api/v1/portfolios/:portfolioId/income/monthly`
- `GET /api/v1/portfolios/:portfolioId/income/upcoming`
- `GET /api/v1/portfolios/:portfolioId/income/history` (filtros `year`, `month`, `assetId`, `type`, `status`, `accountId`, `currency` + paginação por cursor).

---

## AG–AI. Migration, Backup & Owner DB Integrity

- **Backup obrigatório:** `hv-logs/app-26b-backup-20261214T232802Z.dump` (`3.903.510 bytes`, SHA-256 `2863b8b7e836343e86348b6ce163e86e470afb3f5f4f74a4c8702591ee358266`, `580` linhas `pg_restore --list`).
- **Migration #64:** `packages/database/prisma/migrations/20261214203000_add_income_event_revisions/migration.sql` aplicada com sucesso (`63 → 64`).
- **Pilot Bundle (`apps/api/dist/bundle.cjs`):** `10.172.223 bytes`, SHA-256 `56bec78dc046a64fdf80dcb4b82acdfeb429d422d564f52f3fed38c0f9ae119e`, `APP-25A-A-R1 cost-evidence overlay guard: PASS`, markers `CanonicalIncomeController`, `GetCanonicalIncomeUseCase`, `IncomeEventRevisionRepository` presentes.
- **Owner DB Pós-Migration (`hv-logs/app-26b-owner-db-integrity.json`):**
  - `transactions = 193` (delta `0`) | `migrations = 64` (`+1`) | `OPENING_POSITION = 1` | `income_event_revisions = 0`
  - `preR1aHashUnchanged = true` (`2efaaabe1d1632efce657b820e38976e7b04495f84f4173686f1f62264c0f706`)
  - `FESA4 = 600` (`0` SPLIT) | **12/12 closed assets = match** | `CRM` USD intacto (`net = 0.28`).

---

## AJ–AL. Synthetic Integration, Regressions & Provider Boundary

- **Scratch DB (`atlas_app26b_scratch`, removido após teste):** 64 migrations aplicadas, 3 revisões append-only (`PAYABLE rev1` → `paymentDate revised rev2` → `PAID rev3` linkado a `paidTransactionId`), `beforeProv = 50 -> afterProv = 0, afterRec = 50` (zero double count), constraints `UNIQUE (portfolio_id, identity_key, revision_number)` e partial `UNIQUE (portfolio_id, paid_transaction_id)` validados contra duplicatas.
- **Testes & Regressões (100% PASS — 120/120 testes):**
  - `tests/api/app-26b-income-foundation.test.ts` (Cenários A–P + API + Artifacts): **7/7 PASSED**
  - `tests/api/app-26a-*` + `app-25c-r3-r1a` + `app-25a-b-r1`: **43/43 PASSED**
  - `tests/portfolio-engine/unit/income-*.test.ts`: **8/8 PASSED**
  - `tests/tax-engine/{projection,annual-investment-income-fixtures}.test.ts`: **53/53 PASSED**
  - `tests/performance/position-performance.test.ts`: **9/9 PASSED**
- **Provider calls:** `0`.

---

## AM–AO. Remaining Data Gap & Next Phase Recommendations

- O Owner DB permanece com **`0` eventos de proventos BRL** (`dataQuality = INSUFFICIENT_DATA`) e **`0` eventos provisionados**, pois a importação B3 real está fora de escopo nesta fase.
- **Próxima fase recomendada (`APP-26B-R1`):** *B3 Historical Income Import & Provisioned Receivables Reconciliation* — importar histórico oficial B3 de proventos recebidos e `Proventos a Receber`, com provenance completa, idempotência e reconciliação com o bucket `INCOME_RECEIVABLE` da XP.
- **Em seguida (`APP-26C`):** *Proventos Dashboard UI* sobre os 4 endpoints já estáveis. (Opcionalmente `APP-26B-HV01` para inspeção humana dos endpoints read-only antes de abrir UI.)

---

## AP. Final Verdicts

### Respostas Obrigatórias (Itens 197–203)

1. **Does the Atlas now have a canonical domain model for provisioned income?** **YES** (`@atlas/income-engine` + `income_event_revisions` append-only).
2. **Can the same event transition from provisioned to paid without double counting?** **YES** (validado em memória e em PostgreSQL scratch DB real via `identityKey` + `paidTransactionId` + partial unique index).
3. **Can monthly, annual and TTM income be calculated through a single shared engine?** **YES** (`aggregatePortfolioIncome` em `@atlas/income-engine`).
4. **Does incomplete cost basis block income entitlement calculations?** **NO** (validado no Cenário K / FESA4: `OPENING_POSITION` com `totalCost = null` resolve `eligibleQuantity` exatamente).
5. **Is the Owner DB financial ledger unchanged?** **YES** (`transactions = 193`, delta `0`, hash pré-R1A idêntico, `FESA4 = 600`, 12/12 closed assets exatos, `CRM` USD intacto).
6. **Is the system ready to import real B3 income history?** **YES** (`APP_26B_READY_FOR_REAL_INCOME_IMPORT_PHASE`).
7. **Is the full Proventos Dashboard ready to be built?** **YES** (contratos de domínio, engine e API read-only estáveis — `APP_26B_READY_FOR_APP_26C_DASHBOARD`).

### Códigos de Veredito

- `APP_26B_CANONICAL_INCOME_DOMAIN_IMPLEMENTED`
- `APP_26B_APPEND_ONLY_INCOME_REVISION_MODEL_VALIDATED`
- `APP_26B_INCOME_EVENT_IDENTITY_AND_IDEMPOTENCY_VALIDATED`
- `APP_26B_PROVISIONED_TO_PAID_TRANSITION_VALIDATED`
- `APP_26B_PROVISIONED_TO_PAID_NO_DOUBLE_COUNT_VALIDATED`
- `APP_26B_HISTORICAL_ELIGIBLE_QUANTITY_VALIDATED`
- `APP_26B_INCOME_ELIGIBILITY_WITH_UNKNOWN_COST_VALIDATED`
- `APP_26B_DECIMAL_INCOME_ARITHMETIC_VALIDATED`
- `APP_26B_SHARED_INCOME_ENGINE_VALIDATED`
- `APP_26B_MONTHLY_INCOME_AGGREGATION_VALIDATED`
- `APP_26B_TTM_AND_COMPARATIVES_VALIDATED`
- `APP_26B_INCOME_DATA_QUALITY_FAIL_CLOSED_VALIDATED`
- `APP_26B_BRL_USD_SEPARATION_VALIDATED`
- `APP_26B_INCOME_READ_MODELS_VALIDATED`
- `APP_26B_OWNER_FINANCIAL_LEDGER_UNCHANGED_VALIDATED`
- `APP_26B_ZERO_EXTERNAL_PROVIDER_CALLS_VALIDATED`
- `APP_26B_READY_FOR_REAL_INCOME_IMPORT_PHASE`
- `APP_26B_READY_FOR_APP_26C_DASHBOARD`
