# APP-23D-R2 — Domestic Performance Data Foundation — Report

**Phase:** APP-23D-R2-HOTFIX-02
**Title:** Portfolio Series / Benchmark Decoupling + Structured XIRR Unavailability Reason
**Repository:** `C:\Projetos\atlas-invest`
**Branch:** `feature/0.4.0-fiscal-reporting-expansion`
**Commit:** `98e6f442cec149d5fa95d5952604f1dadaf7bd21` (`98e6f44`)
**Build ID:** `0.4.0+98e6f442cec1`
**Report generated:** `2026-11-24T21:25:03-03:00`
**Owner:** Project Atlas — Domestic Performance track

---

## 1. Executive Summary

APP-23D-R2-HOTFIX-02 fixes two user-visible defects reported after the R2 pilot test:

1. **Selecting benchmark “Nenhum” suppressed the portfolio performance chart**, even though the
   portfolio series (`Carteira (BRL)`) was fully available from the server.
2. **XIRR unavailability showed no structured explanation**; the UI could leave
   `Ponderado por fluxos e aportes` as the only message, without disclosing *why* XIRR was
   unavailable.

Both symptoms were traced to a **stale installed pilot** (`0.4.0+7a91595ac2d2`, predating R2 and
HOTFIX-01) whose frontend hardcoded the XIRR subtitle and predated the R2 series/benchmark split.
The backend was already NONE-safe. The hotfix hardens the frontend semantic split, adds canonical
XIRR-unavailable copy driven by the already-emitted `xirrUnavailableReason` contract, preserves
HOTFIX-01 loading behavior, rebuilds/reinstalls the pilot, and proves the live API invariants.

**Result:** portfolio series is authoritative and benchmark-independent; “Nenhum” renders only the
`Carteira (BRL)` curve; XIRR `MISSING_EXTERNAL_FLOWS` is rendered with canonical copy; zero
financial writes.

**Current verdicts:**

- `APP_23D_R2_HOTFIX02_NONE_SERIES_AND_XIRR_REASON_FIXED`
- `APP_23D_R2_HOTFIX02_READY_FOR_HUMAN_RETEST`

`APP_23D_R2_HOTFIX02_VALIDATED` is **reserved for after the human retest passes** and is **not**
claimed by this report.

---

## 2. Scope

In scope (strict):

1. Portfolio performance series must render independently of benchmark selection.
2. Structured XIRR unavailability reason must propagate from API to UI and be rendered.

Frozen / non-goals (must not change, and were not changed):

- TWR formula and values; historical series engine; Yahoo backfill; CDI; IBOV; benchmark
  compounding; period mapping; inception computation; XIRR solver; owner transactions; cost basis;
  positions; `fx_events`; R15 international performance surfaces.
- No financial writes. No ledger mutation. No new migrations. No large backfill.

Out of scope for this hotfix: inception TWR value (`+7713,79%`). The next phase
(`APP-23D-R2-AUDIT-01 — INCEPTION TWR MATHEMATICAL VALIDATION`) is only opened **after** the human
retest passes.

---

## 3. Root Cause

The running pilot was built from `0.4.0+7a91595ac2d2`, which:

- predates commit `f26262c` (R2 performance series/benchmark split), and
- predates commit `f8b8250` (HOTFIX-01 loading/state work), and
- hardcoded the XIRR subtitle (`Ponderado por fluxos e aportes`) regardless of `xirr`/reason.

The backend was already correct:

- `/performance` and `/performance/series` return HTTP 200 with a valid 54-point portfolio series
  when **no** `benchmark` parameter is sent.
- `benchmark=NONE`, `benchmark=null`, `benchmark=none` are rejected with
  `400 PERFORMANCE.INVALID_BENCHMARK` (only `IBOV`, `CDI` are supported). Therefore “Nenhum” must
  **omit** the parameter, which the frontend already does (`benchmark ? … : ''`).
- `xirrUnavailableReason` was already emitted by the API.

So the primary defect was a **deployment/version mismatch**, compounded by frontend logic that
should defensively separate the portfolio series from the benchmark overlay.

---

## 4. Fix Applied

### 4.1 Source changes (7 files, 588 insertions, 13 deletions)

| File | Change |
| --- | --- |
| `apps/atlas-app/src/features/portfolio/components/PerformanceSection.tsx` | Explicit `portfolioSeries` / `benchmarkApplies` / `benchmarkSeries` split; BRL-first primary currency; portfolio-only chart gate; NONE subtitle; benchmark card gated by `benchmarkApplies`; canonical XIRR three-state copy. |
| `apps/atlas-app/src/features/portfolio/hooks.ts` | `keepPreviousData` on performance and series queries to avoid false empty/unavailable flashes during transitions. |
| `tests/performance/app-23d-r2-hotfix02-none-series-and-xirr-reason.test.ts` | New dedicated HOTFIX-02 unit tests (13). |
| `tests/app/app-23d-r2-hotfix02-none-series-xirr.test.tsx` | New SSR render proof (2). |
| `tests/performance/app-23d-r2-hotfix01-ui-state.test.ts` | Updated expectation to canonical fallback copy. |
| `scripts/hotfix02-probe.ts` | Live API probe (CDI / IBOV / NONE). |
| `scripts/hotfix02-variants.ts` | Benchmark parameter variant matrix probe. |

### 4.2 Canonical UI behavior

- `benchmarkApplies = Boolean(selectedBenchmark) && Boolean(portfolioSeries?.benchmarkId)`.
- `benchmarkSeries = benchmarkApplies ? portfolioSeries : null`.
- Chart gate: `hasPortfolioPoints && portfolioSeries` → renders `benchmarkSeries ?? portfolioSeries`.
  Therefore a NONE selection always renders the portfolio curve.
- Chart legend: `Carteira ({series.currency})` always; `Benchmark ({series.benchmarkName})` only when
  `series.benchmarkName` exists. No dashed benchmark path when NONE.
- XIRR copy:
  - `xirr !== null` → formatted value + `Ponderado por fluxos e aportes`.
  - `xirr === null` and `xirrUnavailableReason === 'MISSING_EXTERNAL_FLOWS'` →
    `Indisponível: histórico de aportes e retiradas externas não está registrado.`
  - otherwise → `XIRR indisponível para este período.`
- HOTFIX-01 loading text (`Carregando série histórica...`) preserved.

---

## 5. Verification Matrix (summary)

| Gate | Result |
| --- | --- |
| `pnpm test:performance` | **PASS** — 13 files / 99 tests |
| `pnpm test:performance-series` | **PASS** — 1 file / 22 tests |
| `pnpm test:performance-ui` | **PASS** — 6 files / 53 tests |
| `pnpm test:market-data` (R15) | **PASS** — 48 files / 580 tests |
| Dedicated HOTFIX-02 performance file | **PASS** — 13 tests |
| App HOTFIX-02 + R15 targeted | **PASS** — 3 files / 12 tests |
| Full `pnpm test:app` | 66/75 files, 574/588 tests; 14 pre-existing failures unrelated to this hotfix (see DS) |
| `pnpm typecheck` | **PASS** — 29/29 tasks |
| Live API proof (NONE + XIRR reason + TWR/CDI/IBOV) | **PASS** |
| Zero-write DB audit | **PASS** — 172 / 157 / 0 / 52 / 52 |

---

# Addendum CU–DZ

## CU — Phase & scope identification

This addendum covers only APP-23D-R2-HOTFIX-02: portfolio-series/benchmark decoupling and structured
XIRR unavailability reason. Base commit `f8b8250` (HOTFIX-01); deliverable commit `98e6f44`.

## CV — Frozen non-goals declaration

TWR/formula/values, historical series, Yahoo backfill, CDI, IBOV, benchmark compounding, period
mapping, inception, XIRR solver, owner transactions, cost basis, positions, `fx_events`, and R15
international surfaces were treated as frozen. No financial writes, no ledger mutation, no new
migrations, no large backfill were performed.

## CW — Root-cause analysis

Primary cause: stale installed pilot `0.4.0+7a91595ac2d2` predating `f26262c` (R2 series split) and
`f8b8250` (HOTFIX-01), with hardcoded XIRR subtitle. Backend was already NONE-safe; deployment was
not. Secondary hardening: make the frontend semantic split explicit and defensive.

## CX — Backend NONE-safety investigation

`GET /api/v1/portfolios/:id/performance` and `/performance/series` return HTTP 200 with the full
BRL portfolio series when the `benchmark` parameter is omitted. No API change was required for NONE.

## CY — Benchmark variant probe matrix

| Variant | HTTP | Points | Outcome |
| --- | --- | --- | --- |
| no param | 200 | 54 | portfolio series present |
| `benchmark=` | 200 | 54 | portfolio series present |
| `benchmark=NONE` | 400 | n/a | `PERFORMANCE.INVALID_BENCHMARK` |
| `benchmark=null` | 400 | n/a | `PERFORMANCE.INVALID_BENCHMARK` |
| `benchmark=none` | 400 | n/a | `PERFORMANCE.INVALID_BENCHMARK` |

## CZ — Decision: “Nenhum” omits the benchmark parameter

Because sentinel strings are invalid, “Nenhum” must send **no** `benchmark` parameter. The frontend
already appends `&benchmark=…` only when a benchmark is selected, and sends an empty suffix otherwise.

## DA — Frontend semantic split

`portfolioSeries` is resolved from the series view-model for the primary currency. `benchmarkApplies`
requires both a selected benchmark **and** series `benchmarkId`. `benchmarkSeries` is non-null only
when `benchmarkApplies`. This makes the portfolio curve authoritative and benchmark-independent.

## DB — BRL-first primary currency

The primary currency is selected BRL-first (`currencies.find(BRL) ?? currencies[0]`), ensuring the
domestic `Carteira (BRL)` curve is chosen even when multiple currencies exist.

## DC — Portfolio-only chart gate

Chart renders when `hasPortfolioPoints && portfolioSeries`. The series passed to the chart is
`benchmarkSeries ?? portfolioSeries`, so a NONE selection cannot suppress the portfolio curve.

## DD — NONE subtitle & legend behavior

Chart subtitle is `Curva de rentabilidade ponderada no tempo da carteira` when benchmark does not
apply. Legend shows `Carteira ({currency})` always and `Benchmark ({name})` only when benchmark data
exists. No dashed benchmark path is drawn under NONE.

## DE — Benchmark card gating

The benchmark metric card (value and `Alfa` difference) renders only when `benchmarkApplies`.
Under NONE there is no benchmark value, no alpha, and `differencePercentagePoints` stays `null`.

## DF — XIRR reason propagation contract

The API already emits `xirr: null`, `xirrStatus`, and `xirrUnavailableReason:
"MISSING_EXTERNAL_FLOWS"` in the BRL currency block for all benchmark variants. No API change was
made; the contract was consumed as-is.

## DG — XIRR UI three-state copy

Implemented:
- value → value + `Ponderado por fluxos e aportes`;
- `MISSING_EXTERNAL_FLOWS` → `Indisponível: histórico de aportes e retiradas externas não está registrado.`;
- unknown/other → `XIRR indisponível para este período.`
The legacy “Ponderado…” message is never the sole message when XIRR is unavailable.

## DH — keepPreviousData on performance hooks

Both the performance summary and series queries use `keepPreviousData`, preventing transient
empty/unavailable states when the user switches benchmark or period.

## DI — Loading preservation & no false-unavailable flash

HOTFIX-01 behavior is preserved: `Carregando série histórica...` with a skeleton while loading.
With `keepPreviousData`, switching benchmarks keeps prior data mounted until the new series arrives.

## DJ — Source diff inventory

Commit `98e6f44`: 7 files, 588 insertions, 13 deletions. Working tree clean for tracked files
(`git status --short --untracked-files=no` empty).

## DK — Dedicated HOTFIX-02 unit tests

`tests/performance/app-23d-r2-hotfix02-none-series-and-xirr-reason.test.ts` — **13 tests PASS**.

## DL — Dedicated HOTFIX-02 render tests

`tests/app/app-23d-r2-hotfix02-none-series-xirr.test.tsx` — **2 tests PASS** (SSR render).

## DM — HOTFIX-01 test update

`tests/performance/app-23d-r2-hotfix01-ui-state.test.ts` updated to the canonical fallback copy
(`XIRR indisponível para este período.`); still PASS.

## DN — `test:performance`

**PASS** — 13 files / 99 tests.

## DO — `test:performance-series`

**PASS** — 1 file / 22 tests.

## DP — `test:performance-ui`

**PASS** — 6 files / 53 tests.

## DQ — `test:market-data` (R15 regression)

**PASS** — 48 files / 580 tests.

## DR — `test:app` classification

Full run: 66/75 files passed, 574/588 tests passed. 14 failures across 9 files, all in unrelated
areas (imports/reconciliation, cash preview, desktop UX, temporal Excel, documentary exceptions,
portfolio read models via `PositionDetailModal`, mobile shell, Android portfolio). None import
`PerformanceSection` or the portfolio hooks.

## DS — Pre-existing failure proof

To prove independence, `PerformanceSection.tsx` and `hooks.ts` were temporarily restored to the
parent commit (`98e6f44^`). The same two portfolio-adjacent failing files still failed identically
(`portfolio-read-models`: 1, `app-19d-desktop-ux`: 4 = 5 failures), then the files were restored
exactly (`git status` clean). The failures are pre-existing and out of this hotfix's scope.

## DT — `pnpm typecheck`

**PASS** — 29 successful / 29 total, 0 errors.

## DU — Commit

`98e6f442cec149d5fa95d5952604f1dadaf7bd21` —
`fix(performance): keep portfolio series with NONE benchmark and render typed xirr reason (APP-23D-R2-HOTFIX-02)`.
Local commit only.

## DV — Build & packaging

Build ID: `0.4.0+98e6f442cec1`. Runtime bundle built `2026-11-24T21:01:24-03:00`. New developer
installer built `2026-11-24T21:09:50-03:00`:
`apps/atlas-app/src-tauri/target/release/bundle/nsis/Atlas_0.4.0_x64-setup.exe`
(size `44,215,840`; SHA-256 `8D716A772D572868C9EA5D60214972CE388D074FE633761383AD59E37E2368ED`).

Protected release artifact was **not** touched:
`release/0.4.0/Atlas_0.4.0_x64-setup.exe`
(size `44,117,123`; SHA-256 `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898`).

## DW — Push status

**NOT_EXECUTED.** No `git push` was performed. The commit remains local only.

## DX — Bundle fingerprint & installed-artifact integrity

- `apps/api/dist/bundle.cjs` and installed
  `%LOCALAPPDATA%\Atlas\_up_\runtime\api\bundle.cjs` are identical:
  size `9,787,905`, SHA-256 `4E65AC0CD372FB9D4F9DA1B0E1F2FD951E9B78ACC2FC1FCB3070F1219E90C429`.
- Installed `runtime-manifest.json`: `buildId: 0.4.0+98e6f442cec1`.
- Installed `atlas-app.exe` (size `12,102,144`, SHA-256
  `3F814CA93FC9A04451DACC4AB973DDF0E909296FA09B961600EF6EAB47E73B75`) embeds
  `98e6f442cec1` (True) and no longer contains `7a91595ac2d2` (False).
- Compiled frontend chunk `index-COdaEsMV.js` contains `MISSING_EXTERNAL_FLOWS`, both canonical
  XIRR messages, `Carregando série histórica`, and the `Carteira (` label prefix.
- Silent reinstall (`/S`) exited with code `0` at `2026-11-24T21:14:21-03:00`; the app was relaunched
  and the runtime restarted against the new manifest.

## DY — Live API runtime proof

Against the reinstalled pilot at `http://127.0.0.1:3001` (`x-atlas-client: desktop-local`):

- `/health` → `status: ok`.
- `/ready` → `database: connected`, migrations `applied: 52 / expected: 52`, `up_to_date`.
- `xirrUnavailableReason` = `MISSING_EXTERNAL_FLOWS` for CDI, IBOV, and NONE.
- NONE `/performance/series` → HTTP 200, `54` points, `benchmarkMeta: null`, `nonNullBenchmark: 0`.
- 1Y BRL TWR = `44.1582272315216097231261619283152883783` (all benchmark states).
- 1Y CDI = `14.1114410999917964089219728162204837124` (`PARTIAL`, 248 observations).
- 1Y IBOV = `6.1296513350249230412550393487808961991` (`PARTIAL`).

## DZ — Zero-write DB audit & final verdicts

Read-only audit after reinstall and probes:

- `totalTxs` = `172` (expected 172)
- `portTxs` = `157` (expected 157)
- `fxCount` = `0` (expected 0)
- `assetsCount` = `52` (expected 52)
- `migCount` = `52` (expected 52)
- `marketQuotes` = `51436`
- `benchmarkObservations` = `3489`

Inception TWR remains `7713.790235604413206410878161419188079054` (untouched; deferred to
`APP-23D-R2-AUDIT-01`).

**Verdicts:**

- `APP_23D_R2_HOTFIX02_NONE_SERIES_AND_XIRR_REASON_FIXED` — confirmed.
- `APP_23D_R2_HOTFIX02_READY_FOR_HUMAN_RETEST` — ready; pilot reinstalled with
  `0.4.0+98e6f442cec1`.
- `APP_23D_R2_HOTFIX02_VALIDATED` — **pending human retest** (not claimed).

No failure code applies:
`APP_23D_R2_HOTFIX02_BENCHMARK_NONE_STILL_SUPPRESSES_PORTFOLIO`,
`APP_23D_R2_HOTFIX02_XIRR_REASON_NOT_PROPAGATED`,
`APP_23D_R2_HOTFIX02_PERFORMANCE_REGRESSION`, and
`APP_23D_R2_HOTFIX02_ZERO_WRITE_VIOLATION` were all **not** triggered.

---

## 6. Human Retest Checklist

1. Open the reinstalled pilot (About shows build `0.4.0+98e6f442cec1`).
2. Portfolio → Performance → period `1 ano`.
3. Set benchmark **Nenhum**: confirm the `Carteira (BRL)` curve renders, no dashed benchmark curve,
   no benchmark card/alpha, and no “Dados de série temporal indisponíveis…” message.
4. Confirm XIRR shows `—` with `Indisponível: histórico de aportes e retiradas externas não está registrado.`
5. Switch Nenhum → CDI → IBOV: confirm loading (`Carregando série histórica...`) and no false
   unavailable flash; CDI ≈ `+14,11%`, IBOV ≈ `+6,13%`, TWR ≈ `+44,16%`.
6. Confirm no writes (transactions 172, portfolio transactions 157, `fx_events` 0).

**Expected next phase after retest passes:** `APP-23D-R2-AUDIT-01 — INCEPTION TWR MATHEMATICAL
VALIDATION` (do not alter inception in this hotfix).
