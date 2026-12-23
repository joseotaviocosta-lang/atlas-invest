# PROJECT ATLAS — APP-26B-R1-HV01: REAL INCOME HISTORY & RECEIVABLES HUMAN VALIDATION REPORT

**Date:** 2026-12-14  
**Phase:** `APP-26B-R1-HV01 — Real Income History & Receivables Human Validation`  
**Mode:** `READ-ONLY HUMAN VALIDATION` (`0` DB writes, `0` imports, `0` migrations, `0` provider calls, `0` production code changes)  
**Final Status:** **`STOP — APP_26B_R1_HV_DATA_QUALITY_MISREPRESENTATION`** (All financial amounts, XP `R\$ 1.609,01` reconciliation, 25 provisioned events, 5 unknown payment dates, BRL/USD isolation, owner DB integrity, and 100% restart parity **PASSED**, but live API `dataQuality` failed fail-closed validation and MUST be fixed before `APP-26C`)  
**Git Push:** `NOT_EXECUTED`

---

## A. Executive Summary

`APP-26B-R1-HV01` validated the real BRL income history and provisioned receivables persisted in `APP-26B-R1` directly against the live pilot API runtime (`pnpm start:api:pilot` -> `scripts/start-api-pilot.cjs` -> `apps/api/dist/bundle.cjs`) backed by the canonical native PostgreSQL 18.6 cluster (`127.0.0.1:5434/atlas_local`).

### What PASSED (100% Exact)
- **Received History (BRL):** Nov–Dec/2025 = **R\$ 6.093,91** (`57` events); Jan–Oct/2026 YTD = **R\$ 15.944,35** (`209` events); TTM (Dec/2025–Nov/2026) = **R\$ 20.259,73**.
- **XP Provisioned Receivable (`asOf = 2026-11-30`):** **R\$ 1.609,01** vs. XP official **R\$ 1.609,01** (**`delta = R\$ 0,00`**, `25/25` events: `20 PAYABLE` dated + `5 ENTITLED` with `paymentDate = null`).
- **No Double Count:** `0` overlapping `identityKey` between `266` RECEIVED and `25` PROVISIONED events.
- **BRL / USD Isolation:** `CRM` USD dividend (`USD 0.40` gross / `USD 0.12` tax / `USD 0.28` net) strictly excluded from BRL (`excludedForeignEventsCount = 1`, `excludedCurrencies = ['USD']`, `0` FX).
- **Restart Persistence (`HV-U`):** Clean pilot stop & restart (`PID 9028 -> PID 24904`) achieved **100% byte-for-byte JSON parity** across `/summary`, `/monthly` (2025 & 2026), `/upcoming`, and `/history` with **`0` HTTP 5xx**.
- **Owner DB Integrity:** `transactions = 193` (identical SHA-256 hash), `migrations = 64`, `income_event_revisions = 291`, `FESA4 = 600` (`0` SPLIT), `12/12` closed assets exact, `0` provider calls, `0` writes.

### Critical STOP Defect Caught by Human Validation (`HV-D`, `HV-O`, `HV-Q`, `HV-R` -> Rule 164)
- **Live API `dataQuality` Misrepresentation (`APP_26B_R1_HV_DATA_QUALITY_MISREPRESENTATION`):**
  - Because `GetCanonicalIncomeUseCase.getAggregation(...)` ([get-canonical-income.use-case.ts](file:///c:/Projetos/atlas-invest/apps/api/src/application/portfolios/get-canonical-income.use-case.ts#L173-L179)) calls `aggregatePortfolioIncome(...)` without supplying `yearCoverageQuality` or `monthCoverageQuality`, `resolveYearQuality` and `resolveMonthQuality` in [aggregation.ts](file:///c:/Projetos/atlas-invest/packages/income-engine/src/aggregation.ts#L298-L317) default to **`COMPLETE`** whenever any received event exists in a year (`events.length > 0`).
  - As a result, the live pilot API currently renders:
    - `2025-01` .. `2025-10`: **`COMPLETE = 0`** (missing B3 history misrepresented as complete zero!)
    - `2026-11`: **`COMPLETE = 0`** (missing Nov/2026 B3 movement file misrepresented as complete zero!)
    - `summary.trailing12Months.dataQuality`: **`COMPLETE`** (instead of `PARTIAL`!)
    - `annualSummary.yoy`: **`+796.49%` (`comparable: true`, `dataQuality: COMPLETE`)** comparing Jan–Oct 2026 (`15,944.35`) against only Nov 2025 (`1,778.53`)!
    - `comparatives.monthOverMonth`: **`-100.00%` (`comparable: true`, `dataQuality: COMPLETE`)** comparing missing Nov 2026 (`0`) against Oct 2026 (`1,398.86`)!
- **Per Rules 116 & 164:** Zero production code changes were made during this read-only HV, and `APP-26C` is **BLOCKED** until a targeted hotfix (`APP-26B-R2`) enforces fail-closed coverage derivation in `GetCanonicalIncomeUseCase` / `@atlas/income-engine`.

---

## B. Runtime Provenance

- **Command:** `pnpm start:api:pilot` -> `scripts/start-api-pilot.cjs` -> `apps/api/dist/bundle.cjs`
- **Bundle Size:** `10,172,392` bytes
- **Bundle SHA-256:** `A2408DC37257AB5A3EF7B90389D3831A8896106F8CCF90ADC2C21EA8E06B08C8`
- **Bundle Markers:** `aggregatePortfolioIncome = true`, `incomeEventRevisions = true`, `costEvidenceOverlayGuard = true` (`APP-25A-A-R1 guard: PASS`)
- **Stale `apps/api/dist/main.js`:** Present on disk (`true`), **0 instances executed** (pilot strictly executed `bundle.cjs` on port `3001`, PID `9028` pre-restart / PID `24904` post-restart).
- **`GET /ready`:** `200 OK`, `database: "connected"`, `migrations.applied: 64`, `status: "up_to_date"`.

---

## C. Canonical DB Baseline

Verified read-only on `127.0.0.1:5434/atlas_local`:
- **Cluster:** `PostgreSQL 18.6 on x86_64-windows, compiled by msvc-19.44.35228, 64-bit`
- **Data Directory:** `C:/Users/joseo/AppData/Local/Atlas/pg_data`
- **Obsolete Docker Container (`atlas_postgres_dev5434`):** `STOPPED` (`Exited (0)`)
- **Counts (Pre-HV == Post-HV):** `transactions = 193`, `migrations = 64`, `income_event_revisions = 291`, `OPENING_POSITION = 1`, `FESA4 = 600` (`0` SPLIT), `12/12` closed assets matched.

---

## D. Scope

Read-only human validation of live pilot API endpoints (`/ready`, `/income/summary`, `/income/monthly`, `/income/upcoming`, `/income/history`), 10 human spot checks (5 received + 5 provisioned), XP `R\$ 1.609,01` reconciliation, clean pilot restart parity (`HV-U`), UX visibility classification (`HV-V`), and pre/post Owner DB integrity.

---

## E. Non-Goals

No new B3/XP import, no DB writes (`0` mutations across all tables including `sessions`), no migrations, no external provider calls, no production code fixes, no `APP-26C` dashboard UI, and no `git push`.

---

## F. Income Revision Inventory

- **Total `income_event_revisions`:** **`291`** (`266 PAID`, `20 PAYABLE`, `5 ENTITLED`, `0 ANNOUNCED`, `0 CANCELLED`)
- **Legacy paid ledger income (`transactions`):** **`1`** (`CRM` `2026-09-10`, `USD`, `DIVIDEND`)

---

## G. Received History

- **2025 (Nov–Dec):** **R\$ 6.093,91** (`57` events)
- **2026 YTD (Jan–Oct):** **R\$ 15.944,35** (`209` events: `DIVIDEND` `R\$ 1.581,09`, `JCP` `R\$ 2.448,46`, `FII_INCOME` `R\$ 11.914,80`)
- **TTM (Dec/2025–Nov/2026):** **R\$ 20.259,73** (`34` paying assets)

---

## H. 2025 Monthly Validation

- `2025-11`: **R\$ 1.778,53** (`22` events)
- `2025-12`: **R\$ 4.315,38** (`35` events)
- **Combined Nov–Dec/2025:** **R\$ 6.093,91** (EXACT match)
- **FAIL (`HV-O`):** `2025-01` .. `2025-10` returned `receivedNet: "0"` with `dataQuality: "COMPLETE"` instead of `INSUFFICIENT_DATA`/`PARTIAL`.

---

## I. 2026 Monthly Validation

| Month | Received Net (BRL) | Provisioned Net (BRL) | Live API `dataQuality` | Expected `dataQuality` |
|---|---:|---:|---|---|
| `2026-01` | `1.186,96` | `0,00` | `COMPLETE` | `PARTIAL` / covered |
| `2026-02` | `1.246,24` | `0,00` | `COMPLETE` | `PARTIAL` / covered |
| `2026-03` | `1.234,72` | `0,00` | `COMPLETE` | `PARTIAL` / covered |
| `2026-04` | `1.356,88` | `0,00` | `COMPLETE` | `PARTIAL` / covered |
| `2026-05` | `1.683,28` | `0,00` | `COMPLETE` | `PARTIAL` / covered |
| `2026-06` | `2.839,28` | `0,00` | `COMPLETE` | `PARTIAL` / covered |
| `2026-07` | `1.801,07` | `0,00` | `COMPLETE` | `PARTIAL` / covered |
| `2026-08` | `1.703,47` | `0,00` | `COMPLETE` | `PARTIAL` / covered |
| `2026-09` | `1.493,59` | `0,00` | `COMPLETE` | `PARTIAL` / covered |
| `2026-10` | `1.398,86` | `0,00` | `COMPLETE` | `PARTIAL` / covered |
| `2026-11` | `0,00` | `0,00` | **`COMPLETE` (DEFECT)** | **`INSUFFICIENT_DATA` / `PARTIAL`** |
| `2026-12` | `0,00` | `345,53` | `COMPLETE` | `PARTIAL` |
| **2026 YTD Received** | **15.944,35** | — | — | **EXACT AMOUNT** |

---

## J. TTM Validation

- **TTM Net Income (Dec/2025–Nov/2026):** **R\$ 20.259,73** (`monthlyAverageNet = R\$ 1.688,31`) — **EXACT AMOUNT**.
- **DEFECT:** Live API returned `trailing12Months.dataQuality = "COMPLETE"` instead of `"PARTIAL"`, despite missing `2026-11` received movements.

---

## K. Data Quality

**FAILED (`APP_26B_R1_HV_DATA_QUALITY_MISREPRESENTATION`)**:
- Root cause: `GetCanonicalIncomeUseCase.getAggregation` omits `yearCoverageQuality` and `monthCoverageQuality`, and `aggregatePortfolioIncome` defaults to `COMPLETE` whenever `events.length > 0`.
- Impact:
  - `annualSummary.yoy` emits **`+796.49%` (`comparable: true`)** comparing 10 months of 2026 (`15,944.35`) against 1 month of 2025 (`1,778.53`).
  - `comparatives.monthOverMonth` emits **`-100.00%` (`comparable: true`)** comparing unimported Nov/2026 (`0`) against Oct/2026 (`1,398.86`).
  - `comparatives.sameMonthYoY` emits **`-100.00%` (`comparable: true`)** comparing unimported Nov/2026 (`0`) against Nov/2025 (`1,778.53`).

---

## L. Provisioned Income

- **Total Provisioned (`asOf 2026-11-30`):** **R\$ 1.609,01** (`25` events: `20 PAYABLE` = `R\$ 1.222,64`, `5 ENTITLED` = `R\$ 386,37`).
- Strictly separated from `ytdReceived` (`R\$ 15.944,35`) and `trailing12Months` (`R\$ 20.259,73`).

---

## M. XP Receivable Reconciliation

Full artifact: [app-26b-r1-hv01-xp-receivable-validation.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv01-xp-receivable-validation.json).
- **Atlas Canonical Receivable (`2026-11-30`):** **R\$ 1.609,01**
- **XP Official Reference (`historico_30_11_2026.pdf`):** **R\$ 1.609,01**
- **Delta:** **R\$ 0,00** (`EXACT`, `25/25` matched).

---

## N. Unknown Payment Dates

All **5** `Indefinido` events preserved with `paymentDate: null`, `status: "ENTITLED"`, `paymentDateClassification: "CONFIRMED_PAYMENT_DATE_UNKNOWN"`, and excluded from monthly buckets (`EGIE3` Div `152.37` + 4x `HYPE3` JCP `58.50` = `R\$ 386,37`).

---

## O. Upcoming Income

Full artifact: [app-26b-r1-hv01-upcoming-validation.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv01-upcoming-validation.json).
- `dated`: `20` events strictly ordered chronologically (`2026-12-07` -> `2028-12-20`, `datedOrderedChronologically = true`).
- `paymentDateUnknown`: `5` events isolated in separate array (`allUnknownHaveNullPaymentDate = true`).

---

## P. Received vs Provisioned No-Double-Count

- `receivedCountBrl = 266`, `provisionedCountBrl = 25`, `historyTotalBrl = 291`.
- `receivedVsProvisionedOverlapCount = 0` (`identityKey` sets strictly disjoint).

---

## Q. History Detail

Cursor pagination across 3 pages (`limit=100`) returned all `291` BRL canonical events with full `ticker`, `incomeType`, `status`, `productStatus`, `paymentDate`, `eligibleQuantity`, `amountPerUnit`, `grossAmount`, `withholdingTax`, `netAmount`, `currency`, and `provenance`.

---

## R–U. Human Spot Checks (Dividend, JCP, FII & Gross/Tax/Net Arithmetic)

Full artifact: [app-26b-r1-hv01-human-spot-checks.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv01-human-spot-checks.json) (`5` Received + `5` Provisioned).

### Received Spot Checks (5/5 Verified)
| Ticker | Type | Payment Date | Qty | Unit | Gross/Net (BRL) | Tax | `gross - tax = net` | Source Row |
|---|---|---|---:|---:|---:|---|---|---|
| `EGIE3` | `DIVIDEND` | `2025-12-23` | `200` | `0.876` | `175.29` | `null` | `true` | B3 Mov row 586 |
| `MXRF11` | `FII_INCOME` | `2026-01-15` | `1471` | `0.1` | `147.10` | `null` | `true` (`delta=0`) | B3 Mov row 548 |
| `FESA4` | `JCP` | `2026-06-12` | `1200` | `0.427` | `435.13` | `null` | `true` (B3 net credited) | B3 Mov row 262 |
| `IRBR3` | `JCP` | `2026-06-30` | `29` | `0.32` | `7.66` | `null` | `true` (B3 net credited) | B3 Mov row 207 |
| `SNAG11` | `FII_INCOME` | `2026-07-24` | `1766` | `0.12` | `211.92` | `null` | `true` (`delta=0`) | B3 Mov row 160 |

### Provisioned Spot Checks (5/5 Verified)
| Ticker | Type | Payment Date | Qty | Unit | Gross/Net (BRL) | Tax | `gross - tax = net` | Source Row |
|---|---|---|---:|---:|---:|---|---|---|
| `ISAE4` | `JCP` | `2026-12-07` | `300` | `0.188933...` | `56.68` | `null` | `true` | XP PDF idx 3 |
| `VIVT3` | `JCP` | `2026-12-15` | `400` | `0.1017` | `40.68` | `null` | `true` (`delta=0`) | XP PDF idx 4 |
| `PETR4` | `DIVIDEND` | `2026-12-21` | `200` | `0.47155` | `94.31` | `null` | `true` (`delta=0`) | XP PDF idx 6 |
| `EGIE3` | `DIVIDEND` | `null` (`Indefinido`) | `280` | `0.544178...` | `152.37` | `null` | `true` | XP PDF idx 21 |
| `HYPE3` | `JCP` | `null` (`Indefinido`) | `200` | `0.2925` | `58.50` | `null` | `true` (`delta=0`) | XP PDF idx 22 |

- **No Tax Fabrication:** Every JCP row preserves `withholdingTax = null` with explicit `b3ValueSemantics: "NET_CREDITED_BY_B3_WITHHOLDING_NOT_SEPARATED"` in metadata — never inventing an inferred IRRF.

---

## V. Provenance

Every received event links to `movimentacao-2026-10-29-11-47-54.xlsx` (SHA-256 + rowNumber) and every provisioned event links to `historico_30_11_2026.pdf` (SHA-256 + xpRowIndex).

---

## W. Idempotency Evidence

Verified from `APP-26B-R1` artifact ([app-26b-r1-import-idempotency.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-import-idempotency.json)) and DB state (`291` rows, `0` duplicates): main rerun `inserted = 0, skippedExisting = 291`; overlap file `movimentacao-2026-10-29-11-45-10.xlsx` `inserted = 0, skippedExisting = 18`. No reimport was executed during HV.

---

## X. Unresolved Assets

Confirmed in `atlas_local`: `unresolvedReceiptsAutoCreated = 0`. Neither `SNAG13` (x2) nor `SNAG14` (x1) exists in `assets` or `income_event_revisions`.

---

## Y. Excluded Non-Income Rows

Confirmed: `22` lending reimbursements (`Reembolso - ...`) and `8` `- Transferido` shadow rows were excluded during `APP-26B-R1` and do not appear in `income_event_revisions`.

---

## Z. BRL / USD Separation

- BRL `/summary` reports `excludedForeignEventsCount = 1`, `excludedCurrencies = ["USD"]`.
- USD `/history?currency=USD` returns the single intact Avenue `CRM` event (`2026-09-10`, `USD 0.40` gross, `USD 0.12` tax, `USD 0.28` net). Zero FX conversion.

---

## AA. Income Receivable

`summary.receivableBalance.netTotal = "1609.01"` (`datedCount = 20`, `unknownPaymentDateCount = 5`, `unknownPaymentDateNet = "386.37"`). Zero paid or announced-only events included.

---

## AB. API Validation

Full artifact: [app-26b-r1-hv01-api-evidence.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv01-api-evidence.json).
- `/ready`: `200 OK` (`migrations = 64`)
- `/income/summary`: `200 OK`
- `/income/monthly` (2025 & 2026): `200 OK`
- `/income/upcoming`: `200 OK`
- `/income/history` (3 BRL pages + 1 USD page): `200 OK`
- **`err5xx = 0`**.

---

## AC. Browser Validation

- Attempted Chrome DevTools inspection of `http://127.0.0.1:3001/docs` and `/ready`; Chrome remote debugging was not active in the host session (`DevToolsActivePort ENOENT`). All API read-model JSON surfaces were inspected directly against the live pilot HTTP server.

---

## AD. UX Classification

Full artifact: [app-26b-r1-hv01-ux-classification.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv01-ux-classification.json).
- **Classification:** **`C — NOT_USER_VISIBLE_YET`** (acceptable prior to `APP-26C`).
- **UX Backlog Debts Recorded for `APP-26C`:** Dedicated Proventos page, monthly received vs. provisioned chart, YoY toggle with fail-closed `PARTIAL` guard, friendly `Pagamento indefinido` badge, provenance drawer, and plain-language `dataQuality` banner.

---

## AE. Restart Persistence

Full artifact: [app-26b-r1-hv01-restart-parity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv01-restart-parity.json).
- Cleanly stopped pilot API (`PID 9028`) and restarted via `pnpm start:api:pilot` (`PID 24904`) without touching PG18.
- **`parity100Percent = true`** across `summary`, `monthly2025`, `monthly2026`, `upcoming`, and all `291` `history` items; `err5xxPre = 0`, `err5xxPost = 0`.

---

## AF. Owner DB Integrity

Full artifact: [app-26b-r1-hv01-owner-db-integrity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv01-owner-db-integrity.json).
- `transactions`: `193 -> 193` (`delta = 0`, `transactionHashUnchanged = true`)
- `migrations`: `64 -> 64` (`delta = 0`)
- `income_event_revisions`: `291 -> 291` (`delta = 0`)
- `FESA4`: `600` (`0` SPLIT), `12/12` closed assets matched, `zeroOwnerDbMutation = true`.

---

## AG. Provider Boundary

- **External Provider Calls:** `0` (`APP_26B_R1_HV_ZERO_PROVIDER_CALLS_VALIDATED`).

---

## Required Answers (11/11)

1. **Os R\$ 6.093,91 de Nov–Dez/2025 aparecem corretamente?** **Sim** (`2025-11 = R\$ 1.778,53` + `2025-12 = R\$ 4.315,38` = `R\$ 6.093,91`).
2. **Os R\$ 15.944,35 de Jan–Out/2026 aparecem corretamente?** **Sim** (`209` eventos, exatamente `R\$ 15.944,35`).
3. **O TTM de R\$ 20.259,73 permanece marcado como PARTIAL?** **NÃO (DEFECT CAPTURADO NA HV)** — o valor está exato (`R\$ 20.259,73`), mas a API ao vivo retornou `dataQuality: "COMPLETE"` (e YoY `+796.49%` / MoM `-100.00%` como `comparable: true`) porque `GetCanonicalIncomeUseCase` não repassa cobertura histórica parcial para `aggregatePortfolioIncome`.
4. **Os R\$ 1.609,01 provisionados reconciliam exatamente?** **Sim** (`R\$ 1.609,01` vs. `R\$ 1.609,01`, `delta = R\$ 0,00`).
5. **Os 25 eventos estão presentes sem double count?** **Sim** (`20` `PAYABLE` + `5` `ENTITLED`, `overlap = 0` com os `266` recebidos).
6. **Os 5 pagamentos indefinidos permanecem sem data inventada?** **Sim** (`paymentDate = null`, `CONFIRMED_PAYMENT_DATE_UNKNOWN`).
7. **Os eventos recebidos, JCP/FII/dividendos e seus valores bruto/IR/líquido são humanamente plausíveis e conferentes nos spot checks?** **Sim** (10/10 spot checks conferidos com precisão Decimal exata e zero fabricação de IRRF).
8. **O CRM USD continua excluído do agregado BRL?** **Sim** (`excludedForeignEventsCount = 1`, `USD`, `0` FX).
9. **O Owner DB permanece em `transactions = 193` e `revisions = 291`?** **Sim** (`delta = 0`, hash idêntico, `FESA4 = 600`, `12/12` ativos fechados).
10. **Após restart, os resultados são idênticos?** **Sim** (`parity100Percent = true`, `err5xx = 0`).
11. **Os dados estão prontos para serem apresentados no Dashboard APP-26C?** **Ainda NÃO — BLOQUEADO pelo STOP gate `APP_26B_R1_HV_DATA_QUALITY_MISREPRESENTATION`.** Os valores financeiros subjacentes estão 100% corretos, mas o cálculo fail-closed de `dataQuality` na API ao vivo precisa ser corrigido antes de expor cards/comparativos no Dashboard `APP-26C`.

---

## AH. Final Verdicts

### Passing Gates
- `APP_26B_R1_HV_REAL_RECEIVED_HISTORY_VALIDATED`
- `APP_26B_R1_HV_2025_INCOME_TOTAL_VALIDATED`
- `APP_26B_R1_HV_2026_YTD_INCOME_TOTAL_VALIDATED`
- `APP_26B_R1_HV_XP_RECEIVABLE_1609_01_EXACTLY_VALIDATED`
- `APP_26B_R1_HV_25_PROVISIONED_EVENTS_VALIDATED`
- `APP_26B_R1_HV_5_UNKNOWN_PAYMENT_DATES_VALIDATED`
- `APP_26B_R1_HV_NO_RECEIVED_PROVISIONED_DOUBLE_COUNT_VALIDATED`
- `APP_26B_R1_HV_INCOME_ARITHMETIC_VALIDATED`
- `APP_26B_R1_HV_INCOME_PROVENANCE_VALIDATED`
- `APP_26B_R1_HV_BRL_USD_SEPARATION_VALIDATED`
- `APP_26B_R1_HV_RESTART_PERSISTENCE_VALIDATED`
- `APP_26B_R1_HV_OWNER_DB_UNCHANGED_VALIDATED`
- `APP_26B_R1_HV_ZERO_PROVIDER_CALLS_VALIDATED`

### Blocking Failure Gate (STOP)
- **`APP_26B_R1_HV_DATA_QUALITY_MISREPRESENTATION`** — **STOP** (`APP_26B_R1_HV_READY_FOR_APP_26C` **NOT GRANTED**).

---

## AI. APP-26C Readiness & Recommended Immediate Fix

**BLOCKED FOR `APP-26C` UNTIL HOTFIX:**
Execute a minimal, targeted fix phase (**`APP-26B-R2 — Fail-Closed Income DataQuality Coverage Derivation`**):
1. In `@atlas/income-engine` (`aggregatePortfolioIncome`) and `GetCanonicalIncomeUseCase`, derive covered month/year boundaries fail-closed from observed received history and portfolio inception (never defaulting empty prior months like `2025-01..2025-10` or unimported current months like `2026-11` to `COMPLETE = 0`).
2. Rebuild `apps/api/dist/bundle.cjs`, add a regression test asserting `trailing12Months.dataQuality === 'PARTIAL'`, `annualSummary.yoy.comparable === false`, and `comparatives.monthOverMonth.comparable === false` on the live 291-row coverage profile.
3. Re-run `APP-26B-R1-HV01` (or `HV01-R1`) to confirm `APP_26B_R1_HV_DATA_QUALITY_FAIL_CLOSED_VALIDATED` and unlock `APP-26C`.
