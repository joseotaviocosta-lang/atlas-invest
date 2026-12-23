# PROJECT ATLAS — APP-26B-R1: B3 HISTORICAL INCOME IMPORT & PROVISIONED RECEIVABLES RECONCILIATION REPORT

**Date:** 2026-12-14  
**Phase:** `APP-26B-R1 — B3 Historical Income Import & Provisioned Receivables Reconciliation`  
**Status:** `COMPLETED` — `APP_26B_R1_XP_RECEIVABLE_1609_01_EXACTLY_RECONCILED` / `APP_26B_R1_READY_FOR_HUMAN_VALIDATION` / `APP_26B_R1_READY_FOR_APP_26C`  
**External Provider Calls:** `0` (`APP_26B_R1_ZERO_PROVIDER_CALLS_VALIDATED`)  
**Financial Ledger Writes (`transactions`):** `0` (`193 -> 193`, `delta = 0`, `APP_26B_R1_TRANSACTION_LEDGER_193_UNCHANGED`)  
**Git Push:** `NOT_EXECUTED`

---

## A. Executive Summary

`APP-26B-R1` populated the canonical append-only `income_event_revisions` domain (established in `APP-26B`) with real Brazilian (`BRL`) received and provisioned income events extracted strictly from local official B3 and XP files — with **zero external provider calls**, **zero web lookups**, **zero estimated events**, and **zero mutations** to the `193`-row financial transaction ledger.

Key outcomes:
- **291 canonical BRL income event revisions persisted** (append-only, `revisionNumber = 1`):
  - **266 Received (`PAID`)** events from B3 Movimentação (`movimentacao-2026-10-29-11-47-54.xlsx`, spanning `2025-11-10` to `2026-10-23`, totaling **R\$ 15.944,35** in 2026 YTD Jan–Oct and **R\$ 20.259,73** TTM Dec/2025–Nov/2026).
  - **25 Provisioned (`20 PAYABLE` + `5 ENTITLED` with `paymentDate = null`)** events from the official XP `2026-11-30` snapshot (`historico_30_11_2026.pdf`).
  - **3 subscription receipt events skipped fail-closed as `UNRESOLVED_ASSET`** (`SNAG13` x2, `SNAG14` x1 — assets never auto-created).
- **Exact XP Receivable Reconciliation (`asOf = 2026-11-30`):**
  - Atlas canonical `receivableBalanceNet` = **R\$ 1.609,01**
  - XP official `Proventos a receber` = **R\$ 1.609,01**
  - **Delta = R\$ 0,00** (`status = EXACT`, `25/25` items matched, `5/5` `CONFIRMED_PAYMENT_DATE_UNKNOWN` preserved).
- **Idempotency & Zero Duplicates:** Re-running the full batch (`inserted = 0`, `skippedExisting = 291`) and importing the overlapping B3 subset file `movimentacao-2026-10-29-11-45-10.xlsx` (`inserted = 0`, `skippedExisting = 18`) produced **0 new economic events**.
- **Owner DB Financial Integrity:** `transactions = 193` (identical SHA-256 hash `2efaaabe...`), `migrations = 64`, `FESA4 = 600` (`0` SPLIT), `12/12` closed assets exact, `CRM` USD dividend (`USD 0.40` gross / `USD 0.12` tax / `USD 0.28` net) untouched and excluded from BRL totals.
- **Test & Regression Suites:** **121/121 tests passed** across APP-26B-R1, APP-26B, APP-26A/R1/R2, APP-25, `portfolio-engine`, `tax-engine`, and `import-engine` Excel exports.

---

## B. Canonical Baseline

Verified read-only on `127.0.0.1:5434/atlas_local` prior to any write:
- **PostgreSQL Version:** `PostgreSQL 18.6 on x86_64-windows, compiled by msvc-19.44.35228, 64-bit`
- **Data Directory:** `C:/Users/joseo/AppData/Local/Atlas/pg_data`
- **Obsolete Docker Container (`atlas_postgres_dev5434`):** `STOPPED` (`Exited (0)`) — never touched
- **Pre-write Owner DB State:**
  - `transactions = 193`
  - `_prisma_migrations = 64` (including #63 `OPENING_POSITION` and #64 `income_event_revisions`)
  - `income_event_revisions = 0` (prior to initial persistence)
  - `OPENING_POSITION = 1`
  - `FESA4 = 600` (`0` SPLIT rows)
  - `12/12` closed assets matched
  - `BRL income = 0`, `USD income = 1` (`CRM` `2026-09-10`), `provisioned = 0`

---

## C. Scope

- **In Scope:**
  - Local official B3 & XP file discovery, SHA-256 hashing, and layout analysis.
  - Dedicated pure B3/XP income importer (`packages/import-engine/src/b3-income.ts`, `B3_INCOME_IMPORTER_V1`).
  - Dry-run validation, isolated scratch DB persistence & idempotency testing (`atlas_app26b_r1_scratch`, dropped after test), mandatory pre-write Owner DB backup, and controlled append-only Owner DB persistence into `income_event_revisions`.
  - Exact Decimal reconciliation of canonical `receivableBalance` as of `2026-11-30` against XP `R\$ 1.609,01`.
  - Monthly/YTD/TTM/Top Contributors aggregation validation via `@atlas/income-engine` and API read-model contract verification.
- **Out of Scope:**
  - External providers / web scraping (`0` calls).
  - Statistical/estimated future income (`0` fabricated events).
  - Full Proventos Dashboard UI (`APP-26C` not started).
  - Rewriting Excel export, Tax Engine, Performance Engine, or integrating receivable into live patrimony.
  - `git push` (`NOT_EXECUTED`).

---

## D. Source Inventory

Full machine-readable inventory: [app-26b-r1-source-inventory.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-source-inventory.json).

| File | Source Type | Layout | Period / Snapshot | Rows / Income Extracted | Role in APP-26B-R1 |
|---|---|---|---|---|---|
| `movimentacao-2026-10-29-11-47-54.xlsx` | `B3_FILE` | `B3_MOVEMENT_INCOME_V1` | `2025-11-10` to `2026-10-23` | `710` scanned / `269` income (`266` accepted, `3` unresolved) | **Primary Received Source** |
| `movimentacao-2026-10-29-11-45-10.xlsx` | `B3_FILE` | `B3_MOVEMENT_INCOME_V1` | `2026-09-28` to `2026-10-23` | `49` scanned / `18` income | **Overlap Idempotency Verification** |
| `eventos-2026-10-29-11-45-31.xlsx` | `B3_FILE` | `B3_PROVENTOS_A_RECEBER_V1` | Snapshot `2026-10-29` | `26` rows (`R\$ 1.712,33` net) | **Cross-Source Reference (Oct 29)** |
| `historico_30_11_2026.pdf` | `XP_FILE` | `XP_PROVENTOS_PROVISIONED_V1` | Snapshot `2026-11-30` | `25` entries (`20` dated + `5` `Indefinido`, `R\$ 1.609,01`) | **Primary Provisioned Source (`asOf 2026-11-30`)** |
| `relatorio-consolidado-anual-2020..2025.xlsx` | `B3_FILE` | Annual Consolidated | `2020`–`2025` | 6 workbooks | **Annual Aggregate Reference Only** (no individual payment dates — never fabricated into monthly rows) |

---

## E. File Hashes

| File | SHA-256 |
|---|---|
| `movimentacao-2026-10-29-11-47-54.xlsx` | `d1a9cbd711d052d9b3285e6c2b731349ad4847f378a5644554b066d1cbd1b32d` |
| `movimentacao-2026-10-29-11-45-10.xlsx` | `b537333d307fd22412a1cb0813ba707b619180598cfbfac014f0b07b28c6e7b7` |
| `eventos-2026-10-29-11-45-31.xlsx` | `344b3e14db9283d3f5ded825fa44deff7017b0d9de3d05dbb999476749b5f541` |
| `historico_30_11_2026.pdf` | `fc4d4ee6849100fa76b5174395fe2c1ee88cce0bf1463b285478572a5cb32911` |
| `relatorio-consolidado-anual-2020.xlsx` | `d0168c7b3ef6e8335e3454fa7b63e9869dc9ab98e662caffb56d6f98f72040dd` |
| `relatorio-consolidado-anual-2021.xlsx` | `16a1712981c331793f7c85eee73a9642d8a06c9318d11a5a39683b8f862dec01` |
| `relatorio-consolidado-anual-2022.xlsx` | `04178c3a27908c193b9e4202b1c89a18891c6f3a61a734cf477a4cc4cb26b84f` |
| `relatorio-consolidado-anual-2023.xlsx` | `d5e2a8018457b97b43c81c036ed3aef85262e47fa1a9bf388b7e893cb5ddf824` |
| `relatorio-consolidado-anual-2024.xlsx` | `1feeceb3766b79eddb3b7c3de25b8aef0c8f5fb26c4f500386cc42e95924c4be` |
| `relatorio-consolidado-anual-2025.xlsx` | `7bb575ed2c4e431383420ba3856db5d8e0d4fe2b7875cbca8f5dc7a22e608cf7` |

---

## F. B3 Layout Discovery

1. **`B3_MOVEMENT_INCOME_V1` (`Movimentação` sheet):**
   - Columns: `Entrada/Saída`, `Data` (`DD/MM/YYYY`), `Movimentação`, `Produto`, `Instituição`, `Quantidade`, `Preço unitário`, `Valor da Operação`.
   - Filtering rules verified on 710 rows:
     - `269` canonical `Credito` income rows accepted (`Dividendo`, `Juros Sobre Capital Próprio`, `Rendimento`).
     - `411` non-income movements skipped (`Transferência - Liquidação`, `Compra/Venda`, `Bonificação`, `Leilão de Fração`, etc.).
     - `22` lending reimbursement rows (`Reembolso - ...`) explicitly excluded (`SKIPPED_REEMBOLSO_LENDING`) — securities lending reimbursements are distinct from issuer proventos.
     - `8` `- Transferido` shadow rows (`Rendimento - Transferido`, `Juros Sobre Capital Próprio - Transferido`) explicitly excluded (`SKIPPED_TRANSFERIDO_LENDING_SHADOW`) to prevent double-counting.
2. **`B3_PROVENTOS_A_RECEBER_V1` (`Proventos Recebidos` / `Eventos Provisionados` sheet in `eventos-2026-10-29-11-45-31.xlsx`):**
   - 26 provisioned rows as of `2026-10-29`, summing `R\$ 1.712,33` net (with `Valor líquido` reflecting post-IRRF JCP values).

---

## G. XP Reference

Official XP Consolidated Position PDF (`historico_30_11_2026.pdf`, snapshot `2026-11-30`):
- **Declared `Proventos a receber`:** **R\$ 1.609,01**
- **Event count:** **25** provisioned entries
- **Dated (`PAYABLE`):** **20** entries (`6` in Dec/2026 totaling `R\$ 345,53`, `13` in 2027, `1` in 2028)
- **Unknown payment date (`Indefinido` / `ENTITLED`):** **5** entries (`EGIE3` Dividend `R\$ 152,37` + `4` tranches of `HYPE3` JCP `R\$ 58,50` each = `R\$ 386,37`)

---

## H. Source Hierarchy

1. **Received (Paid) BRL Proventos:** Official B3 Movimentação (`B3_FILE` / `B3_MOVEMENT_INCOME_V1`) is authoritative primary source for individual credited events.
2. **Provisioned (Receivable) BRL Proventos (`asOf 2026-11-30`):** Official XP Consolidated Position (`XP_FILE` / `XP_PROVENTOS_PROVISIONED_V1`) is authoritative primary source for the `2026-11-30` snapshot; B3 `eventos-2026-10-29-11-45-31.xlsx` (`2026-10-29` snapshot) is preserved as cross-source audit reference.
3. **Annual Consolidated B3 Reports (2020–2025):** Reference-only aggregate files; never fabricated into monthly or individual payment-date rows.

---

## I. Income Type Mapping

Implemented purely in [b3-income.ts](file:///c:/Projetos/atlas-invest/packages/import-engine/src/b3-income.ts):
- `Dividendo` / `DIVIDENDO` -> `DIVIDEND`
- `Juros Sobre Capital Próprio` / `JCP` -> `JCP`
- `Rendimento` / `RENDIMENTO` -> `FII_INCOME`
- `Reembolso - ...` -> flagged `isReimbursement: true` and excluded from canonical proventos
- Any unmapped label -> `UNSUPPORTED_INCOME_TYPE` (fail-closed; never silently forced into `OTHER`).

---

## J. Asset Resolution

- **Resolved:** `266/269` B3 movement rows and `25/25` XP provisioned rows resolved to existing canonical `AssetId` records in `atlas_local`.
- **Explicit Ticker Alias:** `PMLL11 -> MALL11` (documented corporate ticker rename in `EXPLICIT_INCOME_TICKER_ALIASES`).
- **Unresolved (`UNRESOLVED_ASSET` — Fail-Closed, 0 Assets Auto-Created):**
  1. `SNAG13` (`2026-04-24`, `FII_INCOME`, `R\$ 0,51`, row 342) — subscription receipt
  2. `SNAG13` (`2026-05-25`, `FII_INCOME`, `R\$ 8,96`, row 285) — subscription receipt
  3. `SNAG14` (`2026-05-25`, `FII_INCOME`, `R\$ 4,88`, row 286) — subscription receipt

---

## K. Account Resolution

- All BRL B3/XP income events resolve to the canonical BRL custody account (`00000000-0000-4000-8000-000000000005`, `Custódia Principal` / XP Investimentos CCTVM S/A), preserving original institution string in `provenance.metadata`.
- International USD account (`73c72bd0-8e77-4e59-803d-930a6fc69b09`, `Avenue Securities`) remains strictly isolated.

---

## L. Eligibility Quantity

- Every imported event preserves exact `eligibleQuantity` as arbitrary-precision Decimal (`NUMERIC(38,18)`).
- Source-provided base quantities from B3 (`Quantidade`) and XP (`Quantidade Provisionada`) are retained and never replaced by current portfolio holdings.

---

## M. Historical Replay Validation

- `resolveHistoricalEligibleQuantity` in `@atlas/income-engine` replays the canonical `PortfolioReplayEngine` strictly up to the entitlement date (`tradeDate <= entitlementDate`), respecting `OPENING_POSITION`, `BUY`, `SELL`, `SPLIT`, `REVERSE_SPLIT`, `BONUS`, and transfers.
- Verified in unit tests (`tests/api/app-26b-r1-income-import-and-reconciliation.test.ts`): FESA4 (`OPENING_POSITION 400` on `2019-12-31`, `BUY 300` on `2025-12-17`) resolves to `400` at `2025-11-30` (NOT current `600`/`700`), and source-vs-replay mismatch fails closed.
- Unknown cost basis (`totalCost = null` on FESA4) does not block entitlement calculation (FESA4 received `R\$ 435,13` in 2026 is cleanly included).

---

## N. Amount Validation

- All arithmetic uses `Money` / `Quantity` (`decimal.js`) with zero JavaScript floats.
- Fixed `computeIncomeAmounts` in [identity.ts](file:///c:/Projetos/atlas-invest/packages/income-engine/src/identity.ts) so explicit source `grossAmount` takes precedence over recomputing `eligibleQuantity × amountPerUnit`, eliminating 18-decimal division-truncation drift (`1609.00999999999999993` -> exact `1609.01`).

---

## O. JCP Tax Semantics

- **B3 Movimentação (`PAID`):** Reports the exact credited net value in `Valor da Operação` without a separate IRRF column. Per Rule 41 (no implied tax), `withholdingTax` is stored as `null` (never inferred as 15% or 17.5%) with explicit `amountSemantics` documented in `metadata`.
- **XP Provisioned (`PAYABLE` / `ENTITLED`):** Reports provisioned value without a separate IRRF breakdown; `withholdingTax` is stored as `null` and `netAmount` equals the official XP declared figure so `receivableBalanceNet` reconciles identically to `R\$ 1.609,01`.

---

## P. Received Events

- **Total BRL Received (`PAID`) Persisted:** **266 events** (`2025-11-10` to `2026-10-23`).
- **2025 (Nov–Dec only):** `57` events (`R\$ 6.093,91` net: Nov `R\$ 1.778,53`, Dec `R\$ 4.315,38`).
- **2026 (Jan–Oct):** `209` events (`R\$ 15.944,35` net):
  - `DIVIDEND`: `R\$ 1.581,09`
  - `JCP`: `R\$ 2.448,46`
  - `FII_INCOME`: `R\$ 11.914,80`
- **No fabricated `paidTransactionId`:** Because the financial transaction ledger currently has `0` BRL income cash transactions (`193` rows total), `paidTransactionId` is cleanly `null` (never fabricated, and `0` cash transactions were created).

---

## Q. Provisioned Events

- **Total BRL Provisioned Persisted:** **25 events** (`R\$ 1.609,01` net):
  - **20 `PAYABLE`** (known payment date):
    - `2026-12`: `6` events totaling `R\$ 345,53` (`ISAE4` JCP x3 `R\$ 56,68`, `VIVT3` JCP `R\$ 40,68`, `PETR4` JCP `R\$ 40,50`, `PETR4` Div `R\$ 94,31`)
    - `2027`: `13` events totaling `R\$ 862,54`
    - `2028`: `1` event (`COGN3` Div `2028-12-20`, `R\$ 14,57`)
  - **5 `ENTITLED`** (`paymentDate = null` / `CONFIRMED_PAYMENT_DATE_UNKNOWN`): `R\$ 386,37`

---

## R. Unknown Payment Date Events

Preserved with `paymentDate = null`, `status = ENTITLED`, and `paymentDateClassification = CONFIRMED_PAYMENT_DATE_UNKNOWN` (never forced into any monthly bucket):

| Ticker | Type | Eligible Qty | Amount (BRL) | Status | Classification |
|---|---|---|---|---|---|
| `EGIE3` | `DIVIDEND` | `280` | `152.37` | `ENTITLED` | `CONFIRMED_PAYMENT_DATE_UNKNOWN` |
| `HYPE3` | `JCP` | `200` | `58.50` | `ENTITLED` | `CONFIRMED_PAYMENT_DATE_UNKNOWN` |
| `HYPE3` | `JCP` | `200` | `58.50` | `ENTITLED` | `CONFIRMED_PAYMENT_DATE_UNKNOWN` |
| `HYPE3` | `JCP` | `200` | `58.50` | `ENTITLED` | `CONFIRMED_PAYMENT_DATE_UNKNOWN` |
| `HYPE3` | `JCP` | `200` | `58.50` | `ENTITLED` | `CONFIRMED_PAYMENT_DATE_UNKNOWN` |
| **Subtotal** | **5 events** | — | **386.37** | — | — |

---

## S. Identity & Deduplication

- Deterministic `identityKey` generated via `buildIncomeEventIdentityKey` incorporating `(portfolioId, accountId, assetId, incomeType, entitlementDate/paymentDate, sourceIdentity/occurrenceIndex)`.
- Handles multiple identical-day tranches cleanly (e.g., 3x `ISAE4` JCP `R\$ 56,68` on `2026-12-07` and 4x `HYPE3` JCP `R\$ 58,50` `Indefinido`) without false collisions while guaranteeing identical keys across overlapping B3 movement exports.

---

## T. Idempotency Proof

Full artifact: [app-26b-r1-import-idempotency.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-import-idempotency.json).
- **Isolated Scratch DB (`atlas_app26b_r1_scratch`):**
  - Run 1: `inserted = 291`, `skippedExisting = 0`, `skippedUnresolved = 3`
  - Run 2 (same batch): `inserted = 0`, `skippedExisting = 291`, `skippedUnresolved = 3`
- **Owner DB (`127.0.0.1:5434/atlas_local`):**
  - Re-run of primary batch: `inserted = 0`, `skippedExisting = 291`, `skippedUnresolved = 3`
  - Overlapping B3 subset file (`movimentacao-2026-10-29-11-45-10.xlsx`, `18` income rows): `inserted = 0`, `skippedExisting = 18`, `skippedUnresolved = 0`
  - `idempotentZeroNewEventsOnRerun = true`.

---

## U. Source Conflicts

Full artifact: [app-26b-r1-source-conflicts.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-source-conflicts.json).
- **Unresolved Blocking Conflicts:** **`0`**.
- **Documented Informational Cross-Source Difference (`TIMING_AND_GROSS_VS_NET_DIFFERENCE_B3_OCT29_VS_XP_NOV30`):**
  - B3 `eventos-2026-10-29-11-45-31.xlsx` is a `2026-10-29` snapshot (`26` rows, `R\$ 1.712,33` net, showing post-17.5%-IRRF JCP values and including 3 November payments paid before `2026-11-30`: `PETR4` 23/11, `TAEE11` 26/11 x2 + `WIZC3` 31/12).
  - XP `historico_30_11_2026.pdf` is the `2026-11-30` snapshot (`25` rows, `R\$ 1.609,01`, gross JCP). All overlapping dividends match identically (`PETR4` `94.31`, `FLRY3` `41.03`, `COGN3` `14.57`, `EGIE3` `152.37`).

---

## V. XP Receivable Reconciliation (`2026-11-30`)

Full 25-item reconciliation artifact: [app-26b-r1-xp-receivable-reconciliation.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-xp-receivable-reconciliation.json).

| Metric | Atlas Canonical (`asOf 2026-11-30`) | XP Official (`historico_30_11_2026.pdf`) | Delta | Status |
|---|---|---|---|---|
| **Receivable Balance (BRL)** | **R\$ 1.609,01** | **R\$ 1.609,01** | **R\$ 0,00** | **`EXACT`** |
| **Provisioned Event Count** | `25` | `25` | `0` | **`MATCHED_EXACT`** |
| **Dated (`PAYABLE`)** | `20` (`R\$ 1.222,64`) | `20` (`R\$ 1.222,64`) | `0` | **`MATCHED_EXACT`** |
| **Unknown Date (`ENTITLED`)** | `5` (`R\$ 386,37`) | `5` (`R\$ 386,37`) | `0` | **`MATCHED_EXACT`** |

---

## W. Coverage Matrix

Full artifact: [app-26b-r1-income-coverage.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-income-coverage.json).

| Year | Received Events | Provisioned Events | Source Coverage | Data Quality |
|---|---:|---:|---|---|
| `2020` | `0` | `0` | `ANNUAL_AGGREGATE_ONLY` | `INSUFFICIENT_DATA` |
| `2021` | `0` | `0` | `ANNUAL_AGGREGATE_ONLY` | `INSUFFICIENT_DATA` |
| `2022` | `0` | `0` | `ANNUAL_AGGREGATE_ONLY` | `INSUFFICIENT_DATA` |
| `2023` | `0` | `0` | `ANNUAL_AGGREGATE_ONLY` | `INSUFFICIENT_DATA` |
| `2024` | `0` | `0` | `ANNUAL_AGGREGATE_ONLY` | `INSUFFICIENT_DATA` |
| `2025` | `57` | `0` | `NOV_DEC_2025_ONLY_FROM_B3_MOVEMENT` | `PARTIAL` |
| `2026` | `209` | `6` | `JAN_OCT_2026_RECEIVED_PLUS_NOV30_PROVISIONED` | `PARTIAL` |
| `2027` | `0` | `13` | `PROVISIONED_ONLY` | `PARTIAL` |
| `2028` | `0` | `1` | `PROVISIONED_ONLY` | `PARTIAL` |

*(Plus `5` provisioned events with `paymentDate = null` classified under `CONFIRMED_PAYMENT_DATE_UNKNOWN`, not assigned to any year bucket.)*

---

## X. Monthly BRL Income Aggregation

Full artifact: [app-26b-r1-monthly-income-validation.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-monthly-income-validation.json).

- **2026 YTD Received Net (Jan–Oct 2026):** **R\$ 15.944,35** (`209` events, `dataQuality = PARTIAL`)
- **TTM Received Net (Dec/2025–Nov/2026):** **R\$ 20.259,73** (`monthlyAverage12m = R\$ 1.688,31`, `dataQuality = PARTIAL` due to missing Nov/2026 B3 movement file)
- **Top 5 Contributors (2026 YTD Net):**
  1. `SNAG11`: **R\$ 2.070,72** (`12.99%`, 10 events)
  2. `SNEL11`: **R\$ 1.598,00** (`10.02%`, 10 events)
  3. `VGIP11`: **R\$ 1.509,20** (`9.47%`, 10 events)
  4. `MXRF11`: **R\$ 1.503,64** (`9.43%`, 10 events)
  5. `SAPR4`: **R\$ 1.120,29** (`7.03%`, 2 events)

| Month | Received Net (BRL) | Provisioned Net (BRL) | Dividend | JCP | FII Income | Events | Quality |
|---|---:|---:|---:|---:|---:|---:|---|
| `2025-11` | `1.778,53` | `0,00` | `482,63` | `252,98` | `1.042,92` | `22` | `PARTIAL` |
| `2025-12` | `4.315,38` | `0,00` | `2.482,47` | `741,45` | `1.091,46` | `35` | `PARTIAL` |
| `2026-01` | `1.186,96` | `0,00` | `41,12` | `87,43` | `1.058,41` | `19` | `PARTIAL` |
| `2026-02` | `1.246,24` | `0,00` | `60,96` | `63,89` | `1.121,39` | `19` | `PARTIAL` |
| `2026-03` | `1.234,72` | `0,00` | `41,12` | `82,10` | `1.111,50` | `19` | `PARTIAL` |
| `2026-04` | `1.356,88` | `0,00` | `185,63` | `106,39` | `1.064,86` | `26` | `PARTIAL` |
| `2026-05` | `1.683,28` | `0,00` | `485,38` | `59,33` | `1.138,57` | `25` | `PARTIAL` |
| `2026-06` | `2.839,28` | `0,00` | `41,49` | `1.638,06` | `1.159,73` | `25` | `PARTIAL` |
| `2026-07` | `1.801,07` | `0,00` | `420,79` | `31,66` | `1.348,62` | `20` | `PARTIAL` |
| `2026-08` | `1.703,47` | `0,00` | `180,59` | `251,46` | `1.271,42` | `20` | `PARTIAL` |
| `2026-09` | `1.493,59` | `0,00` | `82,52` | `104,14` | `1.306,93` | `19` | `PARTIAL` |
| `2026-10` | `1.398,86` | `0,00` | `41,49` | `24,00` | `1.333,37` | `17` | `PARTIAL` |
| `2026-11` | `0,00` | `0,00` | `0,00` | `0,00` | `0,00` | `0` | `PARTIAL` (no Nov B3 file yet) |
| `2026-12` | `0,00` | `345,53` | `0,00` | `0,00` | `0,00` | `6` prov | `PARTIAL` |

---

## Y. BRL vs USD Isolation

- `aggregatePortfolioIncome` with `scopeCurrency: 'BRL'` explicitly excluded `1` foreign event (`excludedForeignEventsCount = 1`, `excludedCurrencies = ['USD']`).
- The existing Avenue `CRM` dividend (`2026-09-10`, `USD 0.40` gross, `USD 0.12` withholding, `USD 0.28` net) remains 100% untouched in `transactions` and isolated from BRL totals. No FX conversion was performed.

---

## Z. Data Quality & Honesty

- `2020–2024`: `INSUFFICIENT_DATA` (annual consolidated B3 files only; no individual payment dates).
- `2025`: `PARTIAL` (only Nov–Dec 2025 present in B3 Movimentação).
- `2026`: `PARTIAL` (Jan–Oct 2026 received + Dec 2026 provisioned; Nov 2026 received movements not yet exported from B3).
- No missing month is mislabeled as `COMPLETE` `R\$ 0,00`, and no misleading YoY growth percentages are computed against incomplete prior-year periods.

---

## AA. API Read Models & Bundle Verification

- `apps/api/dist/bundle.cjs` rebuilt cleanly after the `computeIncomeAmounts` exact-cent fix (`pnpm --filter @atlas/income-engine typecheck` -> 0 errors; `APP-25A-A-R1 cost-evidence overlay guard: PASS`).
- All 4 read-only endpoints (`GET /api/v1/portfolios/:portfolioId/income/{summary,monthly,upcoming,history}`) consume the exact same `@atlas/income-engine` aggregation core validated above.

---

## AB. Excel, Tax, Performance & Patrimony Boundaries

- **Excel Export:** Existing Excel export tests (`24/24`) passed untouched; single-engine migration remains cleanly prepared for follow-up without breaking production exports.
- **Tax Engine:** `36/36` annual investment income tests passed untouched; zero tax rewrite performed.
- **Performance & Patrimony:** `7/7` portfolio-engine income tests and `10/10` XP–Atlas patrimony reconciliation tests passed untouched; `INCOME_RECEIVABLE` (`R\$ 1.609,01`) is contract-ready without altering live patrimony figures.

---

## AC. Backup & Pre-Write Safeguards

Mandatory full Owner DB backups created and verified via `pg_restore --list`:
- Initial pre-write backup: `hv-logs/app-26b-r1-backup-20261214T234914Z.dump` (`3,912,171` bytes, `595` TOC lines).
- Post-verification backup recorded in integrity artifact: `hv-logs/app-26b-r1-backup-20261214T234937Z.dump` (`3,940,845` bytes, SHA-256 `89853fd0efe3e71055c613769704b3323f6d3490b04fa038da2251e171e8c505`, `595` TOC lines).

---

## AD. Scratch Database Verification

- Created isolated `atlas_app26b_r1_scratch` database on canonical PG18, cloned schema, executed full 291-event import + idempotent rerun (`run1: inserted = 291`, `run2: inserted = 0, skipped = 291`), and dropped `atlas_app26b_r1_scratch` cleanly.

---

## AE. Owner DB Integrity

Full artifact: [app-26b-r1-owner-db-integrity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-owner-db-integrity.json).
- `transactions`: **`193` -> `193`** (`delta = 0`, SHA-256 `2efaaabe1d1632efce657b820e38976e7b04495f84f4173686f1f62264c0f706` unchanged).
- `migrations`: **`64`** (unchanged).
- `income_event_revisions`: **`291`** (`266` received + `25` provisioned).
- `FESA4`: **`600`** (`0` SPLIT).
- `12/12` closed assets (`IRBR3`, `SNAG11`, `WIZC3`, `SNID11`, `EGIE3`, `COGN3`, `FLRY3`, `EZTC3`, `SOJA3`, `ITSA4`, `JHSF3`, `SAPR4`): **`allClosedMatch = true`**.
- `CRM` USD dividend: **`crmUsdIntact = true`**.

---

## AF. Provider Boundary

- **External Provider Calls:** **`0`**
- **Web Lookups:** **`0`**

---

## AG. Tests & Regressions

| Suite | Files | Passed | Failed |
|---|---:|---:|---:|
| `tests/api/app-26b-r1-income-import-and-reconciliation.test.ts` | 1 | 4 | 0 |
| `tests/api/app-26b-income-foundation.test.ts` | 1 | 7 | 0 |
| `tests/api/app-26a-income-dashboard-discovery.test.ts` | 1 | 14 | 0 |
| `tests/api/app-26a-r1-owner-db-baseline-provenance.test.ts` | 1 | 7 | 0 |
| `tests/api/app-26a-r2-canonical-runtime-switch-validation.test.ts` | 1 | 7 | 0 |
| `tests/api/app-25c-r3-r1a-fesa4-opening-sell-write.test.ts` | 1 | 5 | 0 |
| `tests/api/app-25a-b-r1-xp-atlas-reconciliation.test.ts` | 1 | 10 | 0 |
| `tests/portfolio-engine/unit/income-events.test.ts` + `income-summary.test.ts` | 2 | 7 | 0 |
| `tests/tax-engine/annual-investment-income-fixtures.test.ts` | 1 | 36 | 0 |
| `tests/import-engine/app-19b-excel-export.test.ts` + `app-20c-multi-sheet-excel.test.ts` | 2 | 24 | 0 |
| **Total** | **12** | **121** | **0** |

---

## AH. Artifacts Produced

1. [app-26b-r1-source-inventory.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-source-inventory.json)
2. [app-26b-r1-import-batches.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-import-batches.json)
3. [app-26b-r1-income-import-report.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-income-import-report.json)
4. [app-26b-r1-import-idempotency.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-import-idempotency.json)
5. [app-26b-r1-xp-receivable-reconciliation.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-xp-receivable-reconciliation.json)
6. [app-26b-r1-income-coverage.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-income-coverage.json)
7. [app-26b-r1-monthly-income-validation.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-monthly-income-validation.json)
8. [app-26b-r1-source-conflicts.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-source-conflicts.json)
9. [app-26b-r1-owner-db-integrity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-owner-db-integrity.json)
10. [app-26b-r1-income-import.log](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-income-import.log)

---

## AI. Code & Script Deliverables

- [b3-income.ts](file:///c:/Projetos/atlas-invest/packages/import-engine/src/b3-income.ts) — pure B3/XP income parser & normalizer (`B3_INCOME_IMPORTER_V1`)
- [identity.ts](file:///c:/Projetos/atlas-invest/packages/income-engine/src/identity.ts) — exact explicit `grossAmount` precedence in `computeIncomeAmounts`
- [app-26b-r1-import-and-reconcile.ts](file:///c:/Projetos/atlas-invest/scripts/app-26b-r1-import-and-reconcile.ts) — controlled dry-run, scratch DB, backup, idempotent Owner DB persistence & reconciliation runner
- [app-26b-r1-income-import-and-reconciliation.test.ts](file:///c:/Projetos/atlas-invest/tests/api/app-26b-r1-income-import-and-reconciliation.test.ts) — APP-26B-R1 test suite

---

## AJ. Required Answers (10/10)

1. **Quais fontes locais oficiais foram encontradas e importadas?**  
   - Primary Received: `movimentacao-2026-10-29-11-47-54.xlsx` (`B3_FILE`, `2025-11-10` to `2026-10-23`, 266 accepted, 3 unresolved).  
   - Primary Provisioned (`asOf 2026-11-30`): `historico_30_11_2026.pdf` (`XP_FILE`, 25 entries, `R\$ 1.609,01`).  
   - Overlap Idempotency Proof: `movimentacao-2026-10-29-11-45-10.xlsx` (`18` rows -> `0` inserted).  
   - Cross-Source Reference: `eventos-2026-10-29-11-45-31.xlsx` (`26` rows, `R\$ 1.712,33` net on `2026-10-29`).  
   - Annual Aggregate Reference Only: `relatorio-consolidado-anual-2020..2025.xlsx`.
2. **Quantos eventos BRL recebidos e provisionados foram persistidos?**  
   **291 total** (`266` received `PAID` + `25` provisioned: `20` `PAYABLE` + `5` `ENTITLED` with `paymentDate = null`).
3. **O saldo de proventos a receber reconciliou exatamente com XP R\$ 1.609,01 em 2026-11-30?**  
   **Sim — `EXACT` (`R\$ 1.609,01` vs `R\$ 1.609,01`, `delta = R\$ 0,00`, `25/25` itens, `5/5` `Indefinido`).**
4. **Os 5 eventos sem data de pagamento foram preservados sem forçar mês?**  
   **Sim** — `paymentDate = null`, `status = ENTITLED`, `CONFIRMED_PAYMENT_DATE_UNKNOWN` (`EGIE3` `152.37` + 4x `HYPE3` `58.50`).
5. **Houve alguma alteração no financial transaction ledger (`193` transactions)?**  
   **Não** — `transactions = 193` (`delta = 0`), hash SHA-256 idêntico, `FESA4 = 600`, `12/12` closed assets intactos.
6. **A reimportação do mesmo lote e do arquivo sobreposto foi 100% idempotente?**  
   **Sim** — `0` novos eventos econômicos na reexecução do lote (`skippedExisting = 291`) e no arquivo sobreposto (`skippedExisting = 18`).
7. **Como foram tratados ativos não resolvidos e reembolsos de aluguel?**  
   **Fail-closed**: `SNAG13` (x2) e `SNAG14` (x1) foram pulados como `UNRESOLVED_ASSET` (nenhum ativo criado automaticamente); `22` reembolsos e `8` linhas `- Transferido` foram explicitamente descartados.
8. **Qual é a cobertura histórica mensal real agora disponível em BRL?**  
   `2025-11` a `2026-10` recebidos (`R\$ 6.093,91` em Nov–Dez/2025; `R\$ 15.944,35` em Jan–Out/2026 YTD; `R\$ 20.259,73` TTM) + `25` provisionados (`R\$ 1.609,01`). Qualidade `PARTIAL` para 2025–2028 e `INSUFFICIENT_DATA` para 2020–2024.
9. **O evento internacional `CRM` em USD permaneceu isolado?**  
   **Sim** — `excludedForeignEventsCount = 1` (`USD`), `crmUsdIntact = true`, `0` conversão de câmbio.
10. **O sistema está pronto para validação humana (`APP-26B-R1-HV01`) e posterior Dashboard (`APP-26C`)?**  
    **Sim** — todos os gates passaram com `0` conflitos bloqueantes, `0` chamadas externas e `121/121` testes verdes.

---

## AK. Governance & Push Policy

- **Git Push:** `NOT_EXECUTED`.
- **Production UI / APP-26C:** Not started.
- **Automatic HV Execution:** Not started (STOP gate honored).

---

## AL. Risk & Follow-Up Notes

- **Nov/2026 B3 Movimentação:** When the user exports the B3 Movimentação covering `2026-10-24` to `2026-11-30`+, running the same idempotent importer will fill `2026-11` received events and transition paid events via append-only `revisionNumber = 2` without duplicating any existing event.
- **Unresolved Subscription Receipts (`SNAG13`, `SNAG14`):** Totaling `R\$ 14,35` across 3 rows; deliberately held out until canonical receipt-to-parent-FII mapping policy is explicitly approved.

---

## AM. Final Verdicts

- `APP_26B_R1_CANONICAL_PG18_CLUSTER_CONFIRMED`
- `APP_26B_R1_LOCAL_OFFICIAL_SOURCES_INVENTORIED_AND_HASHED`
- `APP_26B_R1_B3_AND_XP_INCOME_IMPORTER_IMPLEMENTED`
- `APP_26B_R1_REAL_BRL_RECEIVED_INCOME_IMPORTED_266`
- `APP_26B_R1_REAL_BRL_PROVISIONED_INCOME_IMPORTED_25`
- `APP_26B_R1_UNKNOWN_PAYMENT_DATES_PRESERVED_5`
- `APP_26B_R1_XP_RECEIVABLE_1609_01_EXACTLY_RECONCILED`
- `APP_26B_R1_IDEMPOTENCY_ZERO_DUPLICATES_VALIDATED`
- `APP_26B_R1_TRANSACTION_LEDGER_193_UNCHANGED`
- `APP_26B_R1_FESA4_600_AND_12_CLOSED_ASSETS_INTACT`
- `APP_26B_R1_USD_ISOLATION_CRM_INTACT`
- `APP_26B_R1_ZERO_PROVIDER_CALLS_VALIDATED`
- `APP_26B_R1_REGRESSIONS_121_OF_121_PASSED`
- `APP_26B_R1_READY_FOR_HUMAN_VALIDATION`
- `APP_26B_R1_READY_FOR_APP_26C`

---

## AN. Next Phase Recommendation

**STOP** — Do not execute human validation or `APP-26C` automatically.

Recommended next step:
1. **`APP-26B-R1-HV01`** — Human Validation of imported real BRL income & `R\$ 1.609,01` XP receivable reconciliation via API/pilot inspection.
2. **`APP-26C`** — Proventos Monthly Income Dashboard UI (consuming the validated canonical read models from `@atlas/income-engine`).
