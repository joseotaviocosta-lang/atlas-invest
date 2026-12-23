# PROJECT ATLAS — APP-26B-R1-HV02: FOCUSED INCOME DATAQUALITY HUMAN REVALIDATION REPORT

**Date:** 2026-12-14  
**Phase:** `APP-26B-R1-HV02 — Focused Income DataQuality Human Revalidation` (Post `APP-26B-R2`)  
**Mode:** `READ-ONLY TARGETED HUMAN REVALIDATION` (`0` DB writes, `0` imports, `0` migrations, `0` provider calls, `0` production code changes)  
**Final Status:** **`APP_26B_R1_HV_DATA_QUALITY_MISREPRESENTATION_RESOLVED` -> `APP_26B_R1_HUMAN_VALIDATED` -> `APP_26B_R1_COMPLETE` -> `APP_26B_R1_HV_READY_FOR_APP_26C`**  
**Git Push:** `NOT_EXECUTED`

---

## A. Executive Summary

`APP-26B-R1-HV02` executed a focused, strictly read-only live revalidation of the pilot API (`pnpm start:api:pilot` -> `scripts/start-api-pilot.cjs` -> `apps/api/dist/bundle.cjs`) against the canonical PostgreSQL 18.6 Owner DB (`127.0.0.1:5434/atlas_local`) after the `APP-26B-R2` fail-closed coverage hotfix.

Every gate that failed in `APP-26B-R1-HV01` now **PASSED** with **0 HTTP 5xx**, **100% restart parity**, **0 financial regressions**, and **0 Owner DB mutations**:
- `2025-01` .. `2025-10`: **`INSUFFICIENT_DATA`** (no longer `COMPLETE = 0`).
- `2025-11` .. `2025-12`: **`PARTIAL`**, combined **R\$ 6.093,91**.
- `2026-01` .. `2026-10`: **`PARTIAL`**, combined **R\$ 15.944,35**.
- `2026-11`: **`INSUFFICIENT_DATA`** (no longer `COMPLETE = 0`).
- **TTM (`Dec/2025–Nov/2026`):** **R\$ 20.259,73**, **`dataQuality = PARTIAL`**.
- **YoY (`+796.49%` eliminated):** `comparable = false`, `deltaPercent = null`, `reason = PARTIAL_BASE`.
- **MoM (`-100.00%` eliminated):** `comparable = false`, `deltaPercent = null`, `reason = MISSING_CURRENT_PERIOD_COVERAGE`.
- **Real Zero vs Missing Coverage (`HV02-H`):** Covered `COMPLETE` month with `0` income returns `COMPLETE + 0`; uncovered month returns `INSUFFICIENT_DATA`.
- **XP Receivable (`asOf 2026-11-30`):** **R\$ 1.609,01** (`delta = R\$ 0,00`, `25` provisioned: `20` dated + `5` `paymentDate = null`).
- **Owner DB & Isolation:** `transactions = 193`, `migrations = 64`, `income_event_revisions = 291`, `FESA4 = 600` (`0` SPLIT), `12/12` closed assets, `CRM` USD isolated (`1` foreign event excluded, `0` FX).

The prior `APP-26B-R1-HV01` STOP gate is **RESOLVED**, `APP-26B-R1` is **`COMPLETE`**, and **`APP-26C — Proventos Dashboard UI`** is now **UNBLOCKED** (not started automatically).

---

## B. Prior HV01 STOP

`APP-26B-R1-HV01` stopped on `APP_26B_R1_HV_DATA_QUALITY_MISREPRESENTATION` because `2025-01..2025-10` and `2026-11` were returned as `COMPLETE = 0`, TTM was marked `COMPLETE`, YoY returned `+796.49%` (`comparable: true`), and MoM returned `-100.00%` (`comparable: true`).

---

## C. APP-26B-R2 Hotfix Baseline

`APP-26B-R2` delivered pure fail-closed coverage derivation (`packages/income-engine/src/coverage.ts`), explicit comparative reasons (`MISSING_CURRENT_PERIOD_COVERAGE`, `MISSING_PRIOR_PERIOD_COVERAGE`, `PARTIAL_BASE`, `ZERO_DENOMINATOR`), and read-only wiring in `GetCanonicalIncomeUseCase`, verified with `58/58` tests and rebuilt `apps/api/dist/bundle.cjs`.

---

## D. Runtime Provenance

- **Entrypoint:** `pnpm start:api:pilot` -> `scripts/start-api-pilot.cjs` -> `apps/api/dist/bundle.cjs`
- **Bundle Size:** `10,176,632` bytes
- **Bundle SHA-256:** `FA828F90B639D7E4E91A78BD70C1F34E8098B5A22FAB21F4931078545D71C26B`
- **Coverage Markers:** `resolveMonthCoverageQuality = true`, `deriveSourceCoverageRangesFromEvents = true`, `MISSING_CURRENT_PERIOD_COVERAGE = true`
- **`APP-25A-A-R1` Cost-Evidence Guard:** **`PASS`**
- **Stale `apps/api/dist/main.js`:** `0` instances executed (pilot ran PID `11492` pre-restart -> PID `27036` post-restart).
- **`GET /ready`:** `200 OK`, `database = "connected"`, `migrations.applied = 64`, `status = "up_to_date"`.

---

## E. Canonical DB Baseline

Verified read-only on `127.0.0.1:5434/atlas_local` (`PostgreSQL 18.6`, `C:/Users/joseo/AppData/Local/Atlas/pg_data`, `atlas_postgres_dev5434` STOPPED):
- `transactions = 193`, `migrations = 64`, `income_event_revisions = 291`, `FESA4 = 600` (`0` SPLIT), `12/12` closed assets matched.

---

## F–G. Scope & Non-Goals

- **Scope:** Focused live revalidation of monthly/yearly/TTM `dataQuality`, YoY/MoM suppression, real-zero vs. missing-data distinction, receivable/event preservation, 5 focused spot checks, clean pilot restart parity, and Owner DB integrity.
- **Non-Goals:** No new B3/XP import, no DB writes, no migrations, no external providers, no production code changes, no `APP-26C`, no `git push`.

---

## H–K. Monthly Coverage Validation (`HV02-A` through `HV02-D`)

Full artifact: [app-26b-r1-hv02-monthly-data-quality.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv02-monthly-data-quality.json).
- **`2025-01` .. `2025-10` (H):** All 10 months = **`INSUFFICIENT_DATA`** (`missing2025AllInsufficient = true`; **0** months marked `COMPLETE = 0`).
- **`2025-11` .. `2025-12` (I):** Both months = **`PARTIAL`** (`2025-11 = R\$ 1.778,53`, `2025-12 = R\$ 4.315,38`, combined = **`R\$ 6.093,91`**).
- **`2026-01` .. `2026-10` (J):** All 10 months = **`PARTIAL`**, combined = **`R\$ 15.944,35`**.
- **`2026-11` (K):** **`INSUFFICIENT_DATA`** (`nov2026Insufficient = true`; NOT `COMPLETE = 0`).

---

## L. TTM Amount & Quality (`HV02-E`)

- **TTM Net Income (`2025-12..2026-11`):** **`R\$ 20.259,73`** (`monthlyAverageNet = R\$ 1.688,31`) — **exact match with HV01**.
- **`trailing12Months.dataQuality`:** **`PARTIAL`** (previously `COMPLETE`).

---

## M. Real Zero vs Missing Data (`HV02-H`)

Validated directly against `@atlas/income-engine`:
- Covered `COMPLETE` month (`2026-01`, `0` events): `dataQuality = "COMPLETE"`, `receivedNet = "0"`.
- Uncovered month (`2026-02`, `0` events): `dataQuality = "INSUFFICIENT_DATA"`.
- `distinctionValidated = true`.

---

## N–P. Comparability & Reasons (`HV02-F`, `HV02-G`)

Full artifact: [app-26b-r1-hv02-comparatives-validation.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv02-comparatives-validation.json).
- **YTD YoY:** `comparable = false`, `deltaPercent = null`, `reason = "PARTIAL_BASE"` (`+796.49%` eliminated).
- **Month-over-Month (`2026-11` vs `2026-10`):** `comparable = false`, `deltaPercent = null`, `reason = "MISSING_CURRENT_PERIOD_COVERAGE"` (`-100.00%` eliminated).
- **Same-Month YoY (`2026-11` vs `2025-11`):** `comparable = false`, `deltaPercent = null`, `reason = "MISSING_CURRENT_PERIOD_COVERAGE"`.

---

## Q–U. Receivable, Provisioned Counts, Unknown Dates, No-Double-Count & BRL/USD

Full artifact: [app-26b-r1-hv02-receivable-validation.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv02-receivable-validation.json).
- **XP Receivable (`asOf 2026-11-30`):** **`R\$ 1.609,01`** vs. XP `R\$ 1.609,01` (**`delta = 0`**).
- **Counts:** `25` provisioned = `20 PAYABLE` (dated) + `5 ENTITLED` (`paymentDate = null`, `allUnknownHaveNullPaymentDate = true`, isolated outside monthly buckets).
- **No Double Count:** `266` received + `25` provisioned = `291` BRL canonical events, `overlapCount = 0`.
- **BRL/USD Isolation:** `excludedForeignEventsCount = 1` (`USD`), `CRM` USD (`0.40` gross / `0.12` tax / `0.28` net) intact, `0` FX.

---

## V. Focused Income Spot Checks (`HV02-L`)

Full artifact: [app-26b-r1-hv02-human-spot-checks.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv02-human-spot-checks.json) (`5/5` exact parity with HV01, `allArithmeticExact = true`):
1. `EGIE3` `DIVIDEND` `PAID` (`2025-12-23`): `175.29` BRL, `tax = null` (B3 Mov row 586)
2. `FESA4` `JCP` `PAID` (`2026-06-12`): `435.13` BRL, `tax = null` (B3 Mov row 262)
3. `SNAG11` `FII_INCOME` `PAID` (`2026-07-24`): `211.92` BRL, `tax = null` (B3 Mov row 160)
4. `PETR4` `DIVIDEND` `PAYABLE` (`2026-12-21`): `94.31` BRL, `tax = null` (XP PDF idx 6)
5. `EGIE3` `DIVIDEND` `ENTITLED` (`paymentDate = null`): `152.37` BRL, `tax = null` (XP PDF idx 21)

---

## W–Y. API Summary, Monthly & Upcoming

Full artifact: [app-26b-r1-hv02-api-evidence.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv02-api-evidence.json). All endpoints returned `200 OK` with **`err5xx = 0`**, carrying corrected `dataQuality`, `comparable`, and `reason` metadata ready for `APP-26C`.

---

## Z. Restart Parity (`HV02-Q`)

Full artifact: [app-26b-r1-hv02-restart-parity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv02-restart-parity.json).
- Cleanly stopped pilot (`PID 11492`) and restarted via `pnpm start:api:pilot` (`PID 27036`) without stopping PG18.
- **`parity100Percent = true`** across `summary`, `monthly2025`, `monthly2026`, `upcoming`, and `historyCount` (`291`); `err5xxPre = 0`, `err5xxPost = 0`.

---

## AA. Owner DB Integrity (`HV02-P`, `HV02-R`)

Full artifact: [app-26b-r1-hv02-owner-db-integrity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv02-owner-db-integrity.json).
- Pre == Post: `transactions = 193` (`delta = 0`, hash unchanged), `migrations = 64`, `income_event_revisions = 291`, `FESA4 = 600` (`0` SPLIT), `12/12` closed assets matched, `zeroOwnerDbMutation = true`.

---

## AB–AC. UX Classification & Provider Boundary

- **UX Classification:** [app-26b-r1-hv02-ux-classification.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26b-r1-hv02-ux-classification.json) -> **`C — NOT_USER_VISIBLE_YET`** (acceptable prior to `APP-26C`; direct HTTP/API inspection used cleanly per Rule 84).
- **Provider Calls:** **`0`** (`APP_26B_R1_HV02_ZERO_PROVIDER_CALLS_VALIDATED`).

---

## Required Answers (15/15)

1. **2025-01..2025-10 ainda aparecem como COMPLETE zero?** **NO** (`INSUFFICIENT_DATA`).
2. **2026-11 ainda aparece como COMPLETE zero?** **NO** (`INSUFFICIENT_DATA`).
3. **Nov–Dez/2025 continuam totalizando R\$ 6.093,91?** **YES**.
4. **Jan–Out/2026 continua totalizando R\$ 15.944,35?** **YES**.
5. **O TTM continua R\$ 20.259,73 e está PARTIAL?** **YES**.
6. **O YoY inválido +796.49% desapareceu?** **YES** (`comparable = false`, `deltaPercent = null`, `reason = PARTIAL_BASE`).
7. **O MoM inválido -100% desapareceu?** **YES** (`comparable = false`, `deltaPercent = null`, `reason = MISSING_CURRENT_PERIOD_COVERAGE`).
8. **O engine distingue zero real de ausência de cobertura?** **YES** (`COMPLETE + 0` vs `INSUFFICIENT_DATA`).
9. **O receivable permanece R\$ 1.609,01?** **YES** (`delta = 0`).
10. **Permanecem 25 provisionados, sendo 20 datados e 5 sem data?** **YES**.
11. **CRM USD permanece excluído dos agregados BRL?** **YES** (`excludedForeignEventsCount = 1`, `0` FX).
12. **Owner DB permanece 193 transactions / 291 revisions / migration 64?** **YES** (`delta = 0`).
13. **Restart preserva 100% dos resultados corrigidos?** **YES** (`parity100Percent = true`, `err5xx = 0`).
14. **O bloqueio da HV01 está resolvido?** **YES**.
15. **APP-26C pode ser liberada?** **YES**.

---

## AD. Final Verdicts

- `APP_26B_R1_HV02_MISSING_MONTHS_FAIL_CLOSED_VALIDATED`
- `APP_26B_R1_HV02_PARTIAL_MONTHS_VALIDATED`
- `APP_26B_R1_HV02_TTM_20259_73_PARTIAL_VALIDATED`
- `APP_26B_R1_HV02_REAL_ZERO_VS_MISSING_COVERAGE_VALIDATED`
- `APP_26B_R1_HV02_INVALID_YOY_SUPPRESSED_VALIDATED`
- `APP_26B_R1_HV02_INVALID_MOM_SUPPRESSED_VALIDATED`
- `APP_26B_R1_HV02_RECEIVABLE_1609_01_VALIDATED`
- `APP_26B_R1_HV02_PROVISIONED_EVENT_COUNTS_VALIDATED`
- `APP_26B_R1_HV02_UNKNOWN_PAYMENT_DATES_VALIDATED`
- `APP_26B_R1_HV02_NO_DOUBLE_COUNT_VALIDATED`
- `APP_26B_R1_HV02_BRL_USD_SEPARATION_VALIDATED`
- `APP_26B_R1_HV02_FINANCIAL_AMOUNTS_UNCHANGED_VALIDATED`
- `APP_26B_R1_HV02_RESTART_PARITY_VALIDATED`
- `APP_26B_R1_HV02_OWNER_DB_UNCHANGED_VALIDATED`
- `APP_26B_R1_HV02_ZERO_PROVIDER_CALLS_VALIDATED`
- **`APP_26B_R1_HV_DATA_QUALITY_MISREPRESENTATION_RESOLVED`**
- **`APP_26B_R1_HUMAN_VALIDATED`**
- **`APP_26B_R1_COMPLETE`**
- **`APP_26B_R1_HV_READY_FOR_APP_26C`**

---

## AE. APP-26C Gate

**STOP** — `APP-26C` is NOT started automatically.

**Recommended Next Phase:** **`APP-26C — Proventos Dashboard UI`** starting on the validated canonical baseline (`266` received, `25` provisioned, `5` unknown date, receivable `R\$ 1.609,01`, Nov–Dec/2025 `R\$ 6.093,91`, Jan–Oct/2026 `R\$ 15.944,35`, TTM `R\$ 20.259,73 PARTIAL`, missing months `INSUFFICIENT_DATA`, invalid comparatives suppressed, `193` transactions, `291` revisions, `64` migrations).
