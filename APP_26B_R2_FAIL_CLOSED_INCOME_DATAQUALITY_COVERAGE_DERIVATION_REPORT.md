# PROJECT ATLAS — APP-26B-R2: FAIL-CLOSED INCOME DATAQUALITY COVERAGE DERIVATION REPORT

**Date:** 2026-12-14  
**Phase:** `APP-26B-R2 — Fail-Closed Income DataQuality Coverage Derivation`  
**Status:** `COMPLETED` — `APP_26B_R2_READY_FOR_HV_REVALIDATION`  
**DB Writes:** `0` | **Migrations:** `0` (`64 -> 64`) | **External Provider Calls:** `0` | **HTTP 5xx:** `0` | **Git Push:** `NOT_EXECUTED`

---

## A. Executive Summary

`APP-26B-R2` resolved the exact `APP_26B_R1_HV_DATA_QUALITY_MISREPRESENTATION` STOP defect caught during `APP-26B-R1-HV01` by introducing pure, deterministic, fail-closed coverage derivation (`packages/income-engine/src/coverage.ts`) and wiring it through `aggregatePortfolioIncome(...)` and `GetCanonicalIncomeUseCase`.

Live pilot API verification (pre-restart + post-restart, **100% JSON parity**, **`0` HTTP 5xx**) proved:
- **Missing months (`2025-01..2025-10`, `2026-11`)** are now **`INSUFFICIENT_DATA`** (no longer `COMPLETE = 0`).
- **TTM (`Dec/2025–Nov/2026`)** preserves **`R\$ 20.259,73`** and now reports **`dataQuality = PARTIAL`**.
- **Invalid YoY (`+796.49%`)** is suppressed: **`comparable = false`**, **`deltaPercent = null`**, **`reason = PARTIAL_BASE`**.
- **Invalid MoM (`-100.00%`)** is suppressed: **`comparable = false`**, **`deltaPercent = null`**, **`reason = MISSING_CURRENT_PERIOD_COVERAGE`**.
- **Invalid Same-Month YoY (`2026-11` vs `2025-11`)** is suppressed: **`comparable = false`**, **`deltaPercent = null`**, **`reason = MISSING_CURRENT_PERIOD_COVERAGE`**.
- **Every financial amount and Owner DB count is 100% preserved:** Nov–Dec/2025 `R\$ 6.093,91`, Jan–Oct/2026 `R\$ 15.944,35`, TTM `R\$ 20.259,73`, XP Receivable `R\$ 1.609,01` (`25` provisioned: `20` dated + `5` `paymentDate = null`), `transactions = 193`, `migrations = 64`, `income_event_revisions = 291`, `FESA4 = 600`, `12/12` closed assets, `CRM` USD excluded.

---

## B. Prior HV STOP

`APP-26B-R1-HV01` passed all financial amount, XP reconciliation, arithmetic, provenance, BRL/USD isolation, Owner DB integrity, and restart parity gates, but stopped on `APP_26B_R1_HV_DATA_QUALITY_MISREPRESENTATION` because the live pilot API marked uncovered months as `COMPLETE = 0`, marked TTM as `COMPLETE`, and emitted misleading `+796.49%` YoY and `-100.00%` MoM percentages.

---

## C. Root Cause

1. `GetCanonicalIncomeUseCase.getAggregation(...)` ([get-canonical-income.use-case.ts](file:///c:/Projetos/atlas-invest/apps/api/src/application/portfolios/get-canonical-income.use-case.ts)) did not pass coverage ranges or coverage quality maps to `aggregatePortfolioIncome(...)`.
2. In `packages/income-engine/src/aggregation.ts`, `resolveYearQuality` and `resolveMonthQuality` defaulted to `'COMPLETE'` whenever `receivedEvents.length > 0` (or `yearRec.length > 0`).

---

## D. Scope

- Pure coverage module: [coverage.ts](file:///c:/Projetos/atlas-invest/packages/income-engine/src/coverage.ts)
- Backward-compatible types: [types.ts](file:///c:/Projetos/atlas-invest/packages/income-engine/src/types.ts)
- Aggregation fail-closed wiring & comparative reasons: [aggregation.ts](file:///c:/Projetos/atlas-invest/packages/income-engine/src/aggregation.ts)
- Barrel export: [index.ts](file:///c:/Projetos/atlas-invest/packages/income-engine/src/index.ts)
- Read-only use-case propagation: [get-canonical-income.use-case.ts](file:///c:/Projetos/atlas-invest/apps/api/src/application/portfolios/get-canonical-income.use-case.ts)
- Test suite: [app-26b-r2-income-data-quality-coverage.test.ts](file:///c:/Projetos/atlas-invest/tests/api/app-26b-r2-income-data-quality-coverage.test.ts)
- Rebuilt pilot bundle: `apps/api/dist/bundle.cjs`

---

## E. Non-Goals

Zero changes to imported values, `income_event_revisions`, `transactions`, B3/XP parsers, provenance, payment dates, financial arithmetic, database schema (`0` migrations), external providers (`0`), or `APP-26C` dashboard UI.

---

## F. Canonical Baseline

Confirmed on `127.0.0.1:5434/atlas_local` (`PostgreSQL 18.6`, `C:/Users/joseo/AppData/Local/Atlas/pg_data`, `atlas_postgres_dev5434` STOPPED): `transactions = 193`, `migrations = 64`, `income_event_revisions = 291`, `FESA4 = 600`, `12/12` closed assets.

---

## G. Existing Coverage Bug

Before `APP-26B-R2`, `resolveMonthQuality` returned `'COMPLETE'` for every month `YYYY-MM` whenever `receivedEvents.length > 0`, treating absence of imported source files in `2025-01..2025-10` and `2026-11` as proven zero income (`COMPLETE = 0`).

---

## H–O. Coverage Semantics (`NO DATA != ZERO INCOME`)

- **`COMPLETE` (M):** Returned **ONLY** when explicit `monthCoverageQuality[YYYY-MM] === 'COMPLETE'`, explicit `yearCoverageQuality[YYYY] === 'COMPLETE'`, or a `sourceCoverageRanges` entry with `completeness === 'COMPLETE'` covers the full civil calendar month `[YYYY-MM-01..YYYY-MM-lastDay]`. A `COMPLETE` month with `0` events is a **proven zero** and is eligible for comparison.
- **`PARTIAL` (N):** Returned when real events exist in the period/window or a source range partially overlaps the period, without full-period `COMPLETE` proof. Values are displayed but labeled `PARTIAL` and percentage comparatives are suppressed.
- **`INSUFFICIENT_DATA` (O):** Fail-closed default whenever neither source coverage nor observed events exist for the month/window. Never promoted to `COMPLETE`.
- **Source Coverage Derivation (I):** `deriveSourceCoverageRangesFromEvents` inspects explicit provenance coverage declarations (`sourceCoverageStartDate`, `sourceCoverageEndDate`, `sourceCoverageCompleteness`) and **never** promotes raw min/max event dates to `COMPLETE`.
- **Monthly / Year / TTM Coverage (J, K, L):**
  - Monthly (`resolveMonthCoverageQuality`): per-month fail-closed evaluation.
  - Year/YTD (`resolvePeriodMonthsCoverageQuality`): evaluates every required month `1..upToMonth`; `COMPLETE` only if all required months are `COMPLETE`.
  - TTM (`resolveTtmCoverageQuality`): evaluates all **12 exact calendar months** `[ttmStartComp..currentCompetence]`; `COMPLETE` only if all 12 months are `COMPLETE`, else `PARTIAL` if any month has events/coverage, else `INSUFFICIENT_DATA`.

---

## P–T. Comparability & Suppression (YoY, MoM, Same-Month YoY, YTD YoY)

`buildComparative` enforces fail-closed comparability (requires BOTH `currentQuality === 'COMPLETE'` AND `priorQuality === 'COMPLETE'` and `priorNet > 0`):
- **`MISSING_CURRENT_PERIOD_COVERAGE`:** `currentQuality === 'INSUFFICIENT_DATA'` -> `comparable = false`, `deltaPercent = null`.
- **`MISSING_PRIOR_PERIOD_COVERAGE`:** `priorQuality === 'INSUFFICIENT_DATA'` -> `comparable = false`, `deltaPercent = null`.
- **`PARTIAL_BASE`:** either period is `'PARTIAL'` -> `comparable = false`, `deltaPercent = null`.
- **`ZERO_DENOMINATOR`:** both `COMPLETE` but `priorNet === 0` -> `comparable = false`, `deltaPercent = null`.
- **Real Covered Zero:** when `currentMonth` is `COMPLETE` (`0`) and `priorMonth` is `COMPLETE` (`> 0`), `comparable = true` and `deltaPercent = "-100.00"` (validated in Test K).

---

## U. API Contract

Backward-compatible enhancement: `IncomeComparativeMetric` adds `reason: IncomeComparativeReason | null`, and `aggregatePortfolioIncome` accepts optional `sourceCoverageRanges?: readonly IncomeSourceCoverageRange[]`. All existing endpoint paths and envelopes remain identical.

---

## V–Z. Financial Amount, Receivable, Provisioned, Unknown Dates & BRL/USD Preservation

| Metric | Pre-R2 (APP-26B-R1) | Post-R2 (Live Pilot API) | Delta |
|---|---:|---:|---:|
| Nov–Dec/2025 Received Net | `R\$ 6.093,91` | `R\$ 6.093,91` | `0` |
| Jan–Oct/2026 YTD Received Net | `R\$ 15.944,35` | `R\$ 15.944,35` | `0` |
| TTM Net Income (`2025-12..2026-11`) | `R\$ 20.259,73` | `R\$ 20.259,73` | `0` |
| XP Receivable (`asOf 2026-11-30`) | `R\$ 1.609,01` | `R\$ 1.609,01` | `0` |
| Provisioned Dated (`PAYABLE`) | `20` | `20` | `0` |
| Provisioned Unknown Date (`ENTITLED`, `null`) | `5` | `5` | `0` |
| Excluded Foreign Events (`CRM` USD) | `1` (`USD`) | `1` (`USD`) | `0` |

---

## AA. Tests

- Added [app-26b-r2-income-data-quality-coverage.test.ts](file:///c:/Projetos/atlas-invest/tests/api/app-26b-r2-income-data-quality-coverage.test.ts) covering Tests A–P and Required Regressions 1–5 (4/4 passed).
- Full API regression run (`8` files, **`58/58` tests passed**, `0` failures), including `APP-26B-R2`, `APP-26B`, `APP-26B-R1`, `APP-26A/R1/R2`, `APP-25C-R3-R1A`, and `APP-25A-B-R1`.
- `pnpm --filter @atlas/income-engine typecheck`: **0 errors**.

---

## AB–AC. Bundle & Runtime Provenance

- **Entrypoint:** `pnpm start:api:pilot` -> `scripts/start-api-pilot.cjs` -> `apps/api/dist/bundle.cjs` (0 stale `main.js` instances)
- **Bundle Size:** `10,176,632` bytes
- **Bundle SHA-256:** `FA828F90B639D7E4E91A78BD70C1F34E8098B5A22FAB21F4931078545D71C26B`
- **Coverage Markers:** `resolveMonthCoverageQuality = true`, `deriveSourceCoverageRangesFromEvents = true`, `MISSING_CURRENT_PERIOD_COVERAGE = true`
- **`APP-25A-A-R1` Cost-Evidence Guard:** **`PASS`**

---

## AD–AE. Live API & Restart Validation

Full artifacts: [app-26b-r2-live-data-quality-regression.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r2-live-data-quality-regression.json), [app-26b-r2-restart-parity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r2-restart-parity.json).
- `/ready`: `200 OK`, `migrations.applied = 64`
- Live monthly quality spot checks:
  - `2025-01`: `INSUFFICIENT_DATA`
  - `2025-10`: `INSUFFICIENT_DATA`
  - `2025-11`: `PARTIAL` (`1778.53`)
  - `2025-12`: `PARTIAL` (`4315.38`)
  - `2026-01`: `PARTIAL` (`1186.96`)
  - `2026-10`: `PARTIAL` (`1398.86`)
  - `2026-11`: `INSUFFICIENT_DATA` (`0`)
- Live TTM: `20259.73`, `dataQuality = PARTIAL`
- Live YoY: `comparable = false`, `deltaPercent = null`, `reason = PARTIAL_BASE`
- Live MoM: `comparable = false`, `deltaPercent = null`, `reason = MISSING_CURRENT_PERIOD_COVERAGE`
- Clean pilot restart (`PID 28476 -> PID 30588`): **`parity100Percent = true`**, **`err5xx = 0`**.

---

## AF. Owner DB Integrity

Full artifact: [app-26b-r2-owner-db-integrity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r2-owner-db-integrity.json).
- `transactions`: `193 -> 193` (`delta = 0`, hash unchanged)
- `migrations`: `64 -> 64` (`delta = 0`)
- `income_event_revisions`: `291 -> 291` (`delta = 0`)
- `FESA4 = 600`, `12/12` closed assets matched, `zeroOwnerDbMutation = true`, `providerCalls = 0`.

---

## AG. Regression Results & Artifacts

All 7 required JSON artifacts + log generated in `hv-logs/`:
1. [app-26b-r2-data-quality-root-cause.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r2-data-quality-root-cause.json)
2. [app-26b-r2-income-coverage-contract.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r2-income-coverage-contract.json)
3. [app-26b-r2-income-coverage-engine-validation.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r2-income-coverage-engine-validation.json)
4. [app-26b-r2-income-api-validation.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r2-income-api-validation.json)
5. [app-26b-r2-live-data-quality-regression.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r2-live-data-quality-regression.json)
6. [app-26b-r2-restart-parity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r2-restart-parity.json)
7. [app-26b-r2-owner-db-integrity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r2-owner-db-integrity.json)
8. [app-26b-r2-data-quality-hotfix.log](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r2-data-quality-hotfix.log)

---

## Required Answers (9/9)

1. **Meses sem cobertura ainda aparecem como COMPLETE zero?** **NO** (`2025-01..2025-10` e `2026-11` retornam `INSUFFICIENT_DATA`).
2. **O TTM continua R\$ 20.259,73 e agora está PARTIAL?** **YES** (`netIncome = "20259.73"`, `dataQuality = "PARTIAL"`).
3. **O YoY +796.49% foi corretamente suprimido?** **YES** (`comparable = false`, `deltaPercent = null`, `reason = "PARTIAL_BASE"`).
4. **O MoM -100% foi corretamente suprimido?** **YES** (`comparable = false`, `deltaPercent = null`, `reason = "MISSING_CURRENT_PERIOD_COVERAGE"`).
5. **O engine consegue distinguir zero real de ausência de cobertura?** **YES** (coberto `COMPLETE + 0` vs. ausente `INSUFFICIENT_DATA`, validado nos Testes A, B e K).
6. **Os valores financeiros permaneceram idênticos?** **YES** (`6093.91`, `15944.35`, `20259.73`, `1609.01`).
7. **O receivable continua R\$ 1.609,01?** **YES** (`20` datados + `5` indefinidos = `1609.01`).
8. **Owner DB continua 193 transactions / 291 revisions / migration 64?** **YES** (`delta = 0`, hash idêntico).
9. **A HV pode ser repetida de forma focalizada?** **YES**.

---

## AH. Final Verdicts

- `APP_26B_R2_DATA_QUALITY_ROOT_CAUSE_CONFIRMED`
- `APP_26B_R2_FAIL_CLOSED_COVERAGE_DERIVATION_IMPLEMENTED`
- `APP_26B_R2_REAL_ZERO_VS_MISSING_COVERAGE_DISTINCTION_VALIDATED`
- `APP_26B_R2_MONTHLY_DATA_QUALITY_VALIDATED`
- `APP_26B_R2_TTM_PARTIAL_20259_73_VALIDATED`
- `APP_26B_R2_INVALID_YOY_SUPPRESSED`
- `APP_26B_R2_INVALID_MOM_SUPPRESSED`
- `APP_26B_R2_COMPARABILITY_FAIL_CLOSED_VALIDATED`
- `APP_26B_R2_FINANCIAL_AMOUNTS_UNCHANGED_VALIDATED`
- `APP_26B_R2_RECEIVABLE_1609_01_UNCHANGED_VALIDATED`
- `APP_26B_R2_OWNER_DB_UNCHANGED_VALIDATED`
- `APP_26B_R2_ZERO_EXTERNAL_PROVIDER_CALLS_VALIDATED`
- `APP_26B_R2_READY_FOR_HV_REVALIDATION`

---

## AI–AJ. HV Revalidation Readiness & APP-26C Gate

**STOP:** Do not start `APP-26C` yet.

Recommended next phase: **`APP-26B-R1-HV02 — Focused Income DataQuality Human Revalidation`** (focused revalidation of the previously failed dataQuality/comparability gates, restart parity, and Owner DB integrity) to unlock `APP_26B_R1_HUMAN_VALIDATED`, `APP_26B_R1_COMPLETE`, and `APP_26B_R1_HV_READY_FOR_APP_26C`.
