# APP-23D-R3 — Domestic Performance Confidence Model & Historical Evidence Gaps

**Project:** Project Atlas — `C:\Projetos\atlas-invest`
**Phase:** APP-23D-R3
**Mode:** Read-model + UX implementation (no financial writes, TWR/XIRR/benchmark math unchanged)
**Base commit:** `635674a735f60dd969eff2ea1400ea8ca194bf21`
**Build ID:** `0.4.0+635674a735f6`
**Report generated:** `2026-11-25T10:55:45-03:00` (America/Sao_Paulo)
**Runtime:** Installed pilot `0.4.0+635674a735f6`, API `http://127.0.0.1:3001`, owner DB `atlas_local`
**Owner portfolio:** `00000000-0000-4000-8000-000000000002`

---

## A. Executive Summary

APP-23D-R3 turns the AUDIT-01 conclusion into an explicit, period-scoped confidence model for
domestic performance. The Atlas now distinguishes:

- a metric that is **mathematically calculable**, from
- a metric that is **economically trustworthy**, from
- a metric that is **partial** or **unavailable**.

Every preset (`1M`, `3M`, `6M`, `YTD`, `1Y`, `Início`) derives its own confidence from the evidence
that actually intersects its interval and its opening state. The TWR card now always carries a
visible badge (`Confiável` / `Parcial` / `Indisponível`), a concise reason when not complete, and an
expandable details panel with human-readable evidence gaps. The chart remains visible when the
series is partial, with a contextual banner. XIRR remains unchanged (`—`, canonical reason), and
benign or unrelated historical gaps do not pollute short periods.

**Current owner matrix (live runtime, 2026-11-25):**

| Period | TWR | TWR confidence | Opening confidence | Series confidence |
| --- | ---: | --- | --- | --- |
| 1M | `-18.87117751023988417466480849158799872421%` | `PARTIAL` | `PARTIAL` | `PARTIAL` |
| 3M | `-0.33349198470188808211064147027357334246%` | `PARTIAL` | `PARTIAL` | `PARTIAL` |
| 6M | `3.3893612535579760732647459093734477798%` | `PARTIAL` | `PARTIAL` | `PARTIAL` |
| YTD | `7.5856554767035501385436196974583628656%` | `PARTIAL` | `PARTIAL` | `PARTIAL` |
| 1Y | `43.7977588098411707758551278683623370634%` | `PARTIAL` | `PARTIAL` | `PARTIAL` |
| Início | `7700.24104041561348353806099523186264321%` | `PARTIAL` | `COMPLETE` | `PARTIAL` |

The Início value now **matches the human observation** (`+7.700,24%`) and is explicitly labelled
`Parcial`, with reasons (external cash-flow history, transfer-in cost, corporate-action/quote
continuity, unknown opening capital). The 1Y value (`+43,80%`) matches the validated control.

**Verdicts:**

- `APP_23D_R3_PERFORMANCE_CONFIDENCE_MODEL_IMPLEMENTED`
- `APP_23D_R3_READY_FOR_HUMAN_RETEST`

`APP_23D_R3_PERFORMANCE_CONFIDENCE_MODEL_VALIDATED` is **pending the human retest**.

No failure code triggered: `APP_23D_R3_ZERO_WRITE_VIOLATION`,
`APP_23D_R3_PARTIAL_METRIC_EXPOSED_WITHOUT_WARNING`,
`APP_23D_R3_CONFIDENCE_SCOPE_CONTAMINATION`, and
`APP_23D_R3_PERFORMANCE_CALCULATION_REGRESSION` did **not** occur.

---

## B. Starting Baseline

Read-only owner baseline before/after the phase (DB `atlas_local`, port 5434):

| Invariant | Expected | Observed |
| --- | ---: | ---: |
| transactions (total) | 172 | 172 |
| portfolio transactions | 157 | 157 |
| BRL transactions | 145 | 145 |
| USD transactions | 12 | 12 |
| fx_events | 0 | 0 |
| assets | 52 | 52 |
| migrations | 52/52 | 52/52 |
| market_quotes | 51,436 | 51,436 |
| benchmark_observations | 3,489 | 3,489 |

`BASELINE_OK`. No `APP_23D_R3_OWNER_BASELINE_MISMATCH`.

---

## C. AUDIT-01 Findings Consumed

APP-23D-R2-AUDIT-01 established:

- TWR arithmetic is correct and independently reproducible; the headline Início value was
  `+7700,24%` (endpoint), peak `+8466,10%` (2026-09-30).
- The number is not economically defensible as a canonical time-weighted return because:
  1. no `DEPOSIT`/`WITHDRAWAL` history (0 external flows);
  2. 134 `BUY`s (R$ 208,900.94) are treated as internal;
  3. three `TRANSFER_IN` (2025-12-31, R$ 44,619.31) carry no external flow and incomplete cost;
  4. corporate-action/quote discontinuities exist (`IRBR3` ~25–29×, `SNAG11` ~0.1×);
  5. 73/86 inception valuations are partial;
  6. the opening value (R$ 3,001.65) is very small relative to later capital.

R3 does **not** reconstruct any of that history. It encodes the evidence gaps explicitly and
scopes them per period.

---

## D. Confidence Problem Statement

A precise number is not automatically a trustworthy number. The product must answer:

> Can we calculate it? **and** do we have enough historical evidence to interpret it as a reliable
> economic return?

R3 adds a confidence layer that is derived from the selected interval, not from a global flag. A gap
from 2020 must not automatically make a 2026 one-month period partial **unless** it contaminates the
2026 opening state (e.g. the asset is still held with an inconsistent valuation basis).

---

## E. Domain / Read-Model Design

Pure derivation lives in the API application layer:

- `apps/api/src/application/performance/performance-confidence.ts` — canonical types, gap model,
  aggregation and period intersection rules. No I/O, no NestJS/Prisma, no financial arithmetic.
- `apps/api/src/application/performance/performance-confidence.service.ts` — gathers deterministic
  evidence (opening positions, transfers, generic quote/action anomalies, valuation coverage) and
  calls the pure model. Read-only; no ledger mutation.
- `apps/api/src/application/performance/performance-confidence.read-model.ts` — maps the pure result
  to wire read models and derives XIRR confidence from the existing reason.

Wire read models are additive:

- `PerformanceCurrencyReadModel.twrConfidence`, `.openingConfidence`, `.xirrConfidence`
- `PerformanceSeriesCurrencyReadModel.seriesConfidence`, `.openingConfidence`

UI presentation lives in `packages/ui/src/view-models/portfolio-performance*.view-model.ts`; the
desktop DTO mirror lives in `apps/atlas-app/src/features/portfolio/types.ts`.

---

## F. Confidence States

```ts
type PerformanceConfidenceStatus = 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE';
```

- `COMPLETE` — sufficient evidence to treat the metric as economically reliable within the current
  model.
- `PARTIAL` — mathematically calculable, but the period crosses historical evidence gaps that can
  distort economic interpretation.
- `UNAVAILABLE` — insufficient data or a structural gap prevents responsible presentation.

`PARTIAL` is **not** a system error. It is an honest methodological state.

---

## G. Gap Categories

```ts
type PerformanceGapCategory =
  | 'MISSING_EXTERNAL_CASH_FLOWS'
  | 'INCOMPLETE_OPENING_POSITION_HISTORY'
  | 'TRANSFER_IN_COST_INCOMPLETE'
  | 'CORPORATE_ACTION_GAP'
  | 'QUOTE_DISCONTINUITY'
  | 'PARTIAL_VALUATION_COVERAGE'
  | 'MISSING_QUOTE_HISTORY'
  | 'UNKNOWN_OPENING_CAPITAL'
  | 'OTHER';
```

Each gap carries `fromDate`, `toDate | null`, `ongoing`, `affectedAssetIds`, `affectedTickers`,
`severity`, `impacts` (`TWR` / `SERIES` / `OPENING`) and an internal `detail`. Raw codes are never
shown in primary UX.

---

## H. Severity Model

| Severity | Meaning |
| --- | --- |
| `INFO` | Informational; does not downgrade confidence. |
| `WARNING` | Metric is calculable but economically partial for the affected area. |
| `BLOCKING` | Metric cannot be presented responsibly for the affected area (→ `UNAVAILABLE`). |

Aggregation: any `BLOCKING` gap affecting an area → `UNAVAILABLE`; otherwise any `WARNING` →
`PARTIAL`; otherwise `COMPLETE`. `INFO` never downgrades.

---

## I. Period Intersection Rules

- A gap is included only when it materially affects the selected interval or its opening state.
- Gaps whose dates are outside the interval are **not** included unless the affected asset is held at
  the opening with an inconsistent valuation basis.
- The pure model compares ISO civil dates (`YYYY-MM-DD`) inclusively; no timezone is involved.
- The interval is the one actually used by the performance endpoint (`effectiveStart → effectiveEnd`,
  clamped to inception).

---

## J. Opening-State Propagation

A gap before the period start still matters when it contaminates the opening valuation or quantity:

- a held asset with a historical trade-vs-quote basis mismatch (`CORPORATE_ACTION_GAP`) → impacts
  `OPENING`, `TWR`, `SERIES`;
- an opening holding with incomplete acquisition cost → impacts `OPENING` only (cost is not market
  value, see §54–55 of the brief);
- an opening holding without a quote → impacts `OPENING`, `TWR`, `SERIES`;
- an old anomaly on an asset that is **not** held at opening and **not** traded in the interval is
  excluded (no false pessimism).

This is why, in the owner data, short periods are still `PARTIAL`: `IRBR3`/`SNAG11` are held in the
opening of every period with an inconsistent valuation basis. That is a real, ongoing contamination —
not an unrelated old gap.

---

## K. External Cash-Flow Gap

- Generated when `externalFlowCount === 0` **and** the period contains internal capital movements
  (`BUY`/`SELL`/`TRANSFER_IN`/`TRANSFER_OUT`) or the opening economic capital is unknown.
- Severity `WARNING`; impacts `TWR` and `SERIES`.
- A clean short period with no capital movements and a trustworthy opening does **not** receive this
  gap (verified by `Test — Clean Period`).

---

## L. Transfer-In Gap

- Transfers inside the period: `TRANSFER_IN_COST_INCOMPLETE` (`WARNING`, impacts `TWR`/`SERIES`).
- Transfers before the period: reflected through `INCOMPLETE_OPENING_POSITION_HISTORY`
  (`WARNING`, impacts `OPENING` only).
- Owner 2025-12-31 transfers: `ITSA4` (1,200.54), `JHSF3` (600), `SAPR4` (3,300), market value
  R$ 44,619.31 at transfer; no external flow and no historical cost.

---

## M. Pre-Inception History Gap

- The owner ledger has **0 transactions before 2019-11-28**; the inception opening is complete
  (`HGLG11` 17 × 176.5679 = R$ 3,001.65, exact quote).
- Therefore pre-2019 history does **not** block the inception start.
- The legacy assets (`ITSA4`/`JHSF3`/`SAPR4`) are not held at inception; they arrive in 2025 with
  incomplete cost, which is modelled as an opening/transfer gap for the periods after 2025-12-31.

---

## N. Corporate Action Gap

- Generic detector compares each BRL `BUY`/`SELL` unit price with the persisted close on (or within
  7 days before) the trade date.
- Conservative thresholds (documented):
  - ratio `>= 2` or `<= 0.5` → `CORPORATE_ACTION_GAP` (suspected unrecorded split/reverse split);
  - ratio `>= 1.5` or `<= 0.666…` → `QUOTE_DISCONTINUITY` (milder basis discontinuity).
- The detector **never** infers or applies a corporate action; it only emits a gap.
- Owner evidence: `IRBR3` ratios `25.0557` (2020-10-29) and `29.0476` (2022-09-02); `SNAG11` ratios
  `0.1000`, `0.1001`, `0.1000` (2022–2023). No `SPLIT`/`REVERSE_SPLIT` exists in the ledger.
- The gap is a `WARNING`, never `BLOCKING`: the TWR is still calculable, but its economic
  interpretation is partial.

---

## O. Quote Discontinuity Gap

- Used for milder price-basis discontinuities (`1.5× … 2×`) and can be emitted by the same generic
  detector.
- Missing quotes are modelled separately (`MISSING_QUOTE_HISTORY` / `PARTIAL_VALUATION_COVERAGE`).
- No future quote is ever used; resolution is exact then previous trading day within 7 days.

---

## P. Partial Valuation Gap

- `PARTIAL_VALUATION_COVERAGE`:
  - opening or ending valuation `UNAVAILABLE` → `BLOCKING` (TWR `UNAVAILABLE`);
  - opening or ending valuation `PARTIAL` → `WARNING` (TWR and series partial);
  - only intermediate display dates partial → `WARNING` scoped to `SERIES` only (TWR may remain
    complete).
- `MISSING_QUOTE_HISTORY`: opening holdings without a quote (`WARNING`, impacts `OPENING`/`TWR`/
  `SERIES`; `BLOCKING` only when the opening valuation is entirely unavailable).
- Owner: 73/86 monthly inception valuations are `PARTIAL`; `MALL11`/`MRFG3` are unpriced at the
  recent openings; `STBP3` was unpriced in 2020.

---

## Q. Confidence Aggregation

Per area (`TWR`, `SERIES`, `OPENING`):

1. relevant gaps = gaps whose `impacts` include the area;
2. if any `BLOCKING` → `UNAVAILABLE`;
3. else if any `WARNING` → `PARTIAL`;
4. else → `COMPLETE`.

Gaps are sorted deterministically by severity, code and date. The UI applies a presentation priority
(cash-flow → unknown capital → transfer-in → opening history → corporate action → quote → missing
quote → partial coverage → other) and shows only the gaps relevant to the selected period.

---

## R. 1M Classification

`2026-10-25 → 2026-11-25`

- TWR: `-18.87117751023988417466480849158799872421%`
- **TWR confidence: `PARTIAL`**
- Opening: `PARTIAL`
- Series: `PARTIAL` (32 daily points)

Reasons: `CORPORATE_ACTION_GAP` (`IRBR3`), `CORPORATE_ACTION_GAP` (`SNAG11`),
`MISSING_QUOTE_HISTORY` (`MALL11`, `MRFG3`), `PARTIAL_VALUATION_COVERAGE`.
No `MISSING_EXTERNAL_CASH_FLOWS` because the 1M window contains no capital movements and the opening
capital is known — the model does not over-penalize short periods.

---

## S. 3M Classification

`2026-08-25 → 2026-11-25`

- TWR: `-0.33349198470188808211064147027357334246%`
- **TWR confidence: `PARTIAL`**
- Opening: `PARTIAL`
- Series: `PARTIAL` (15 weekly points)

Reasons: the 1M reasons plus `MISSING_EXTERNAL_CASH_FLOWS` (in-period `SELL`s / `BUY`s are internal
under the current cash model).

---

## T. 6M Classification

`2026-05-25 → 2026-11-25`

- TWR: `3.3893612535579760732647459093734477798%`
- **TWR confidence: `PARTIAL`**
- Opening: `PARTIAL`
- Series: `PARTIAL` (28 weekly points)

Reasons: same as 3M+ (`CORPORATE_ACTION_GAP` ×2, `MISSING_EXTERNAL_CASH_FLOWS`,
`MISSING_QUOTE_HISTORY`, `PARTIAL_VALUATION_COVERAGE`).

---

## U. YTD Classification

`2026-01-01 → 2026-11-25`

- TWR: `7.5856554767035501385436196974583628656%`
- **TWR confidence: `PARTIAL`**
- Opening: `PARTIAL`
- Series: `PARTIAL` (48 weekly points)

The 2025-12-31 transfer is before YTD, so it does not appear as `TRANSFER_IN_COST_INCOMPLETE` for
TWR; it appears in the opening as `INCOMPLETE_OPENING_POSITION_HISTORY` (cost only). The YTD TWR is
partial because of the held `IRBR3`/`SNAG11` basis anomalies, unrecorded internal capital movements,
missing quotes and partial coverage.

---

## V. 1Y Classification

`2025-11-25 → 2026-11-25`

- TWR: `43.7977588098411707758551278683623370634%` (matches the validated `~+43,80%` control)
- **TWR confidence: `PARTIAL`**
- Opening: `PARTIAL`
- Series: `PARTIAL` (54 weekly points)

Reasons: `CORPORATE_ACTION_GAP` ×2, `MISSING_EXTERNAL_CASH_FLOWS`, `MISSING_QUOTE_HISTORY`,
`PARTIAL_VALUATION_COVERAGE`, and `TRANSFER_IN_COST_INCOMPLETE` (2025-12-31 falls inside 1Y). The
1Y is therefore explicitly partial, as anticipated by the brief.

---

## W. Inception Classification

`2019-11-28 → 2026-11-25`

- TWR: `7700.24104041561348353806099523186264321%` (matches the human `+7.700,24%`)
- **TWR confidence: `PARTIAL`**
- Opening: `COMPLETE` (HGLG11 known/exact; the opening market value is complete)
- Series: `PARTIAL` (86 monthly points; partial coverage is series-only)

Reasons: `CORPORATE_ACTION_GAP` ×2 (`IRBR3`/`SNAG11`), `MISSING_EXTERNAL_CASH_FLOWS`,
`TRANSFER_IN_COST_INCOMPLETE`, `UNKNOWN_OPENING_CAPITAL` (TWR only), and
`PARTIAL_VALUATION_COVERAGE` (series only). Inception is **not** `UNAVAILABLE`: the TWR is
calculable and the opening valuation is complete, but the economic evidence is partial.

---

## X. Confidence Matrix

| Period | TWR | TWR Confidence | Opening Confidence | Series Confidence | Main reasons |
| --- | ---: | --- | --- | --- | --- |
| 1M | `-18.8712%` | `PARTIAL` | `PARTIAL` | `PARTIAL` | corporate-action basis, missing quotes, partial coverage |
| 3M | `-0.3335%` | `PARTIAL` | `PARTIAL` | `PARTIAL` | + missing external cash flows |
| 6M | `+3.3894%` | `PARTIAL` | `PARTIAL` | `PARTIAL` | + missing external cash flows |
| YTD | `+7.5857%` | `PARTIAL` | `PARTIAL` | `PARTIAL` | + missing external cash flows |
| 1Y | `+43.7978%` | `PARTIAL` | `PARTIAL` | `PARTIAL` | + transfer-in cost incomplete |
| Início | `+7700.2410%` | `PARTIAL` | `COMPLETE` | `PARTIAL` | cash flows, transfer-in, corporate actions, unknown opening capital |

No period is silently `COMPLETE` in the current owner data. The `COMPLETE` path is proven by the
clean-period fixture test (AH), and unrelated old gaps are proven not to contaminate short periods
(AK).

---

## Y. TWR UI Contract

**Value display policy:**

- `COMPLETE` → value normally, badge `Confiável` (positive).
- `PARTIAL` → value + visible badge `Parcial` (warning) + concise reason; subtitle is muted, never
  green/red.
- `UNAVAILABLE` → `—` + `Indisponível` badge + reason (number hidden).

The badge is part of the TWR card, not a global page banner. A partial metric is never shown without
context.

---

## Z. XIRR UI Contract

XIRR calculation is unchanged. The card shows the existing value or `—`, the canonical reason
(`Indisponível: histórico de aportes e retiradas externas não está registrado.`), and an
`Indisponível` badge when null. The wire contract also exposes
`xirrConfidence: { status: 'UNAVAILABLE', reason: 'MISSING_EXTERNAL_CASH_FLOWS' }` without changing
the calculation.

---

## AA. Benchmark Independence

- `twrConfidence` is portfolio-specific and independent of the selected benchmark.
- CDI/IBOV values and statuses are unchanged except for natural date/market updates.
- 1Y regression: portfolio TWR `43.7978%` with `NONE`, `CDI` and `IBOV`; CDI `14.0486%` (`PARTIAL`),
  IBOV `5.6994%` (`PARTIAL`).
- `Nenhum` still renders the portfolio curve (HOTFIX-02 regression preserved).

---

## AB. Chart Confidence UX

- `PARTIAL` series: the chart remains visible; a contextual banner states `Série parcial: …` with the
  primary series reason.
- `UNAVAILABLE` series: the existing empty/unavailable path remains; if points exist, the chart is
  still shown with an `Série indisponível` banner rather than silently disappearing.
- Partial ≠ unavailable: the chart is never hidden solely because confidence is partial.

---

## AC. Gap Details UX

- An expandable `Disclosure` (`Por que esta rentabilidade é parcial?` / `…indisponível?`) appears
  only when the TWR confidence is not `COMPLETE` and there are relevant gaps.
- It lists human-readable reasons, the affected interval, and affected tickers (e.g. `IRBR3`,
  `ITSA4`), with a footer: `Esta é uma limitação de evidência histórica, não um erro de cálculo.`
- Raw internal codes (`MISSING_EXTERNAL_CASH_FLOWS`, etc.) never appear in primary UX.
- Touch target ≥ 44 px (Disclosure button minimum height), accessibly toggled with
  `aria-expanded`/`aria-controls`.

---

## AD. API Contract

Additive fields on `GET /api/v1/portfolios/:portfolioId/performance`:

```json
{
  "currency": "BRL",
  "twr": "7700.24104041561348353806099523186264321",
  "xirr": null,
  "xirrUnavailableReason": "MISSING_EXTERNAL_FLOWS",
  "twrConfidence": {
    "status": "PARTIAL",
    "gaps": [
      {
        "code": "CORPORATE_ACTION_GAP",
        "severity": "WARNING",
        "fromDate": "2020-10-29",
        "toDate": "2022-09-02",
        "ongoing": false,
        "affectedAssetIds": ["…"],
        "affectedTickers": ["IRBR3"],
        "impacts": ["TWR", "SERIES"]
      }
    ]
  },
  "openingConfidence": { "status": "COMPLETE", "gaps": [] },
  "xirrConfidence": { "status": "UNAVAILABLE", "reason": "MISSING_EXTERNAL_CASH_FLOWS" }
}
```

Series endpoint adds:

```json
"seriesConfidence": { "status": "PARTIAL", "gaps": [ … ] },
"openingConfidence": { "status": "COMPLETE", "gaps": [] }
```

Validation, status codes, authorization and error semantics are unchanged. Fields are additive and
backward-compatible.

---

## AE. Shared Types

- **Canonical domain types:** `apps/api/src/application/performance/performance-confidence.ts`
  (statuses, severities, categories, gap shape, aggregation).
- **API read models:** `read-models.ts` / `series-read-models.ts`.
- **UI wire + presentation types:** `packages/ui/src/view-models/portfolio-performance.view-model.ts`
  (mirrored `Raw*` types and `PerformanceConfidenceVM`), plus the series view model.
- **Desktop DTO mirror:** `apps/atlas-app/src/features/portfolio/types.ts`.

The UI does not import the API application layer (layering is preserved). The small type mirroring is
intentional and covered by UI view-model tests.

---

## AF. Backend Derivation

`PerformanceConfidenceService` gathers, per currency and period:

- opening positions: `replayPortfolio(asOf = start)` + quote status + cost status;
- `TRANSFER_IN` events up to the period end;
- internal capital movements and `DEPOSIT`/`WITHDRAWAL` counts within the period;
- valuation coverage from the summary/series context (opening/ending status, partial dates);
- generic trade-vs-quote anomalies (all BRL `BUY`/`SELL` up to the period end, threshold documented).

It then calls the pure `derivePerformanceConfidence` and maps to read models. No TWR/XIRR/benchmark
math is touched. No writes.

**Performance hardening (additive, semantics-preserving):**

- The historical valuation builder now preloads assets and per-asset quote ranges once per timeline
  and resolves exact→previous-trading-day (≤7 days) in memory. Previously it issued per-date,
  per-position queries.
- The anomaly detector uses point quote lookups and a process-local 60 s cache keyed by
  `portfolioId|endDate|currency` (never persisted).
- Observed development latency on the owner DB (not an SLA):
  - 1Y `/performance`: ~8.45 s cold, ~2.71 s warm;
  - 1Y `/series`: ~14.93 s cold (previously ~100 s);
  - 1M `/series`: ~4.66 s cold, ~3.05 s warm;
  - Inception `/series`: ~18.61 s cold (previously ~79 s).
- Performance/series/UI test suites pass after the change, confirming identical financial outputs.

---

## AG. Desktop Integration

`PerformanceSection` now:

- reads `twrConfidence` from the BRL performance metric (BRL-first) and maps it via `@atlas/ui`;
- renders the TWR card with a `Badge` (`Confiável`/`Parcial`/`Indisponível`) and a concise
  reason/subtitle; hides the number when `UNAVAILABLE`;
- renders an expandable `Disclosure` with the relevant gaps and affected tickers;
- renders the series confidence banner while keeping the chart;
- keeps XIRR and benchmark cards behavior (XIRR badge when unavailable; benchmark card only when
  benchmark data applies);
- uses existing design tokens (`colors.warning`, `colors.positive`, `colors.textMuted`, etc.) and the
  existing `Badge`/`Disclosure` components. No new route, no ticker hardcoding, no “fix
  automatically” action.

---

## AH. Test — Clean Period

`tests/performance/app-23d-r3-confidence.test.ts` → *marks a clean, gap-free short period as
COMPLETE*. No gaps, known opening quote, no capital movements → TWR/SERIES/OPENING all `COMPLETE`.
**PASS.**

---

## AI. Test — Transfer In

Same test file → *marks a transfer-in inside the period as PARTIAL for TWR and SERIES*. Emits
`TRANSFER_IN_COST_INCOMPLETE` and `MISSING_EXTERNAL_CASH_FLOWS`. **PASS.**

---

## AJ. Test — Pre-Period Gap

Same file → *propagates a pre-period transfer only to OPENING, not to TWR (cost-only)*. Opening
`PARTIAL`, TWR `COMPLETE`. **PASS.**

---

## AK. Test — Unrelated Old Gap

Same file → *does not let an unrelated old anomaly pollute a clean period*. A 2020 anomaly on an
asset not held at opening is excluded; all areas `COMPLETE`. **PASS.**

---

## AL. Test — Corporate Action Gap

Same file → *downgrades TWR/SERIES for a corporate-action gap inside the period*. TWR/SERIES
`PARTIAL`, gap present. Also *downgrades TWR for an in-period anomaly even when the asset is not in
the opening state*. **PASS.**

---

## AM. Test — Quote Gap

Same file → *downgrades only SERIES when an intermediate display date is partial* and *downgrades
TWR/OPENING when the opening position has no quote*. **PASS.**

---

## AN. Test — Inception

Same file → *marks an inception-style period PARTIAL with all relevant evidence gaps* (cash flows,
unknown capital, transfer-in, corporate action) and a `COMPLETE` opening when the opening holdings
are complete and not contaminated. **PASS.**

---

## AO. Test — XIRR

Same file → *keeps XIRR confidence UNAVAILABLE with the canonical external-flow reason*. Value not
provided, reason `MISSING_EXTERNAL_CASH_FLOWS`. **PASS.**

---

## AP. HOTFIX-02 Regression

- `pnpm test:performance`: **14 files / 112 tests PASS** (includes the 13 R3 confidence tests).
- `pnpm test:performance-series`: **1 file / 22 tests PASS**.
- `pnpm test:performance-ui`: **7 files / 58 tests PASS** (includes the 5 R3 view-model tests).
- App targeted HOTFIX-02 + R15: **3 files / 12 tests PASS**.
- Live: `Nenhum` keeps the portfolio series; CDI/IBOV unchanged; XIRR reason visible.

---

## AQ. R15 Regression

- `pnpm test:market-data`: **48 files / 580 tests PASS**.
- `tests/app/app-23c-r4a-r15-hotfix01-entrypoint.test.tsx` (3) and
  `tests/app/app-23c-r4a-r15-foreign-performance-history-ux.test.tsx` (7) PASS.
- Foreign performance history is untouched.

---

## AR. Fiscal Regression

- `pnpm test:tax-engine`: **79 files / 829 tests PASS**.
- No fiscal/tax source files changed in this phase; no tax behavior altered.

---

## AS. Typecheck

`pnpm typecheck`: **29/29 tasks successful, 0 errors**.

---

## AT. Build

- `pnpm desktop:build` succeeded.
- Build ID: **`0.4.0+635674a735f6`**.
- API production bundle: `9,812,623` bytes, SHA-256
  `9DA08283C799C2B5706917ED655F98D2AE406F18E35070557D4A1373CE0EC4F8`.
- Frontend chunk: `index-CVRKGsVm.js` (953,347 bytes) contains `Confiável`, `Parcial`,
  `Indisponível`, `Por que esta rentabilidade é`, `Série parcial`, `Aportes e retiradas externas não
  registrados`, `twr-confidence-badge`, `series-confidence-banner`.
- Installer: `44,214,764` bytes, SHA-256
  `14AAAE733EF9F92964307A9C045A6B165DE3B0B8DAEE7BA9D336057CF7988489`.

---

## AU. Personal Pilot Reinstall

- Silent reinstall (`/S`) exited `0`; pilot relaunched.
- Installed `runtime-manifest.json` `buildId: 0.4.0+635674a735f6`.
- Installed runtime bundle: `9,812,623` bytes, SHA-256
  `9DA08283C799C2B5706917ED655F98D2AE406F18E35070557D4A1373CE0EC4F8` (identical to the build).
- Installed `atlas-app.exe`: `12,103,680` bytes, SHA-256
  `458840DF42D10BD8B14913FC18AA274D8C73CFB125E40B4B60823BF90F72CC30`; embeds `635674a735f6`.

---

## AV. Runtime Health

- `/health`: `status: ok`.
- `/ready`: `database: connected`, migrations `applied 52 / expected 52`, `up_to_date`.

---

## AW. Owner Final Audit

Post-phase read-only counts: `172 / 157 / 145 / 12 / 0 / 52 / 52`; `market_quotes 51,436`;
`benchmark_observations 3,489`. `BASELINE_OK`. **Zero financial writes.**

---

## AX. Market Data Integrity

- `market_quotes`: 51,436 (unchanged).
- `benchmark_observations`: 3,489 (unchanged).
- CDI/IBOV values reflect the natural 2026-11-25 date; no benchmark calculation was changed.
- No market data, corporate action or ledger row was inserted/updated/deleted.

---

## AY. Stable Installer Integrity

`release/0.4.0/Atlas_0.4.0_x64-setup.exe` was **not** touched:

- Size: `44,117,123`
- SHA-256: `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898`

---

## AZ. Git Diff

Source commits (local):

- `e51c022` — `feat(performance): add period-scoped domestic performance confidence model (APP-23D-R3)`
  (API pure model/service/read models/use-cases, UI view models, StatCard badge, PerformanceSection,
  desktop DTOs, tests, probe scripts).
- `635674a` — `perf(performance): batch historical valuations and cache anomaly scan (APP-23D-R3)`
  (semantics-preserving performance hardening).

Working tree for tracked files is clean. Unrelated pre-existing untracked artifacts were not
committed. No push.

---

## BA. Commit

- Confidence model: `e51c022`
- Performance hardening: `635674a735f60dd969eff2ea1400ea8ca194bf21`
- This report is committed immediately after; see `git log -1 --oneline` for the report commit.

---

## BB. Push

**NOT_EXECUTED.**

---

## BC. Human Retest Instructions

1. Open the reinstalled pilot (`Carteira → Rentabilidade`). About should show
   `0.4.0+635674a735f6`.
2. For each preset (`1M`, `3M`, `6M`, `YTD`, `1Y`, `Início`), confirm:
   - TWR value is shown (or `—` if unavailable);
   - the TWR card shows a visible badge (`Confiável` / `Parcial` / `Indisponível`);
   - for `Parcial`, a concise reason is visible and the `Por que esta rentabilidade é parcial?`
     panel expands with human-readable reasons (no raw codes);
   - the chart remains visible with the `Série parcial` banner when applicable.
3. Confirm `Início` is no longer silently trustworthy: TWR `+7.700,24%` with `Parcial` and reasons.
4. Confirm `Nenhum` benchmark still renders the `Carteira (BRL)` curve.
5. Confirm XIRR remains `—` with the canonical external-flow reason.
6. Confirm the international R15 section remains visible.
7. Note: the first load of a period may take several seconds while historical valuations and
   anomaly evidence are derived (observed ~8–15 s); subsequent requests within 60 s reuse the
   anomaly cache.

---

## BD. Recommended Follow-Up Phases

- **R3A** — Domestic Historical Evidence Workbench (read-only evidence detail/navigation).
- **R3B** — `TRANSFER_IN` evidence & cost reconstruction.
- **R3C** — Domestic corporate action reconciliation (IRBR3/SNAG11 and generic detector findings).
- **R3D** — External cash-flow evidence & XIRR readiness.

R3 does **not** implement these; it only surfaces the gaps.

---

## BE. Final Verdict

**`APP_23D_R3_PERFORMANCE_CONFIDENCE_MODEL_IMPLEMENTED`**
**`APP_23D_R3_READY_FOR_HUMAN_RETEST`**

`APP_23D_R3_PERFORMANCE_CONFIDENCE_MODEL_VALIDATED` is **pending the human retest**.

No failure code was triggered:

- `APP_23D_R3_ZERO_WRITE_VIOLATION` — not triggered (baseline unchanged).
- `APP_23D_R3_PARTIAL_METRIC_EXPOSED_WITHOUT_WARNING` — not triggered (badge/reason/details always
  accompany PARTIAL; UNAVAILABLE hides the number).
- `APP_23D_R3_CONFIDENCE_SCOPE_CONTAMINATION` — not triggered (clean-period and unrelated-old-gap
  tests pass; gaps are interval/opening-scoped).
- `APP_23D_R3_PERFORMANCE_CALCULATION_REGRESSION` — not triggered (TWR/XIRR/benchmark math unchanged;
  performance suites pass).

The Atlas now explicitly separates “we can calculate it” from “we have enough historical evidence to
trust it as an economic return”, without changing any real financial event.
