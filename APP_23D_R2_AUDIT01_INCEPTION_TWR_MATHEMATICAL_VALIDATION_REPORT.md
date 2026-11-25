# APP-23D-R2-AUDIT-01 — Inception TWR Mathematical Validation

**Project:** Project Atlas — `C:\Projetos\atlas-invest`
**Phase:** APP-23D-R2-AUDIT-01
**Mode:** READ-ONLY diagnostic audit (no patch, no financial writes)
**Base commit at audit start:** `6870ac2`
**Report generated:** `2026-11-24T22:03:24-03:00` (America/Sao_Paulo)
**Runtime:** Installed pilot `0.4.0+98e6f442cec1`, API `http://127.0.0.1:3001`
**Owner portfolio:** `00000000-0000-4000-8000-000000000002`

---

## A. Executive Summary

The inception preset (`Carteira → Rentabilidade → Início`, benchmark `Nenhum`) returns:

- **TWR (headline, exact):** `7713.790235604413206410878161419188079054%`
- **Chart final point:** `7713.790235604413206410878161419188079072%` (2026-11-24)
- **Chart peak:** `8466.102832028325180551271343938574138954%` (2026-09-30)

The value is **mathematically reproducible** (an independent monthly reconstruction matches it to
~1e-19) but is **not an economically valid time-weighted return of invested capital**.

Root cause is **multi-causal**, dominated by a cash-model limitation:

1. **No external cash flows exist in the ledger.** 0 `DEPOSIT` / 0 `WITHDRAWAL`. The portfolio was
   funded by **134 `BUY` transactions totalling R$ 208,900.94**, all treated as *internal*
   operations. The initial position is only **R$ 3,001.65**. The headline TWR therefore reduces to
   `final value / initial value − 1 = 78.14×` (capital injections counted as return).
2. **Split-adjusted quotes vs raw ledger trades, with no recorded corporate actions.** `IRBR3`
   quotes are ~25–29× the ledger trade price and `SNAG11` quotes are ~0.1×. This produces synthetic
   jumps, notably **+547.36% in October 2020** and **+23.31% in September 2022**.
3. **Three `TRANSFER_IN` on 2025-12-31** add **R$ 44,619.31** of market value with **no external
   flow** and **incomplete cost**, contributing to the **+30.97% December 2025** jump.
4. **Small opening denominator** (R$ 3,001.65) relative to subsequent capital, which turns the
   single-subperiod summary TWR into total-value growth.

Diagnostic counterfactuals:

| Diagnostic | TWR | Note |
| --- | --- | --- |
| Production (A) | `+7713.79%` | headline |
| Capital-neutral (BUY/SELL/TRANSFER as external flows) | `+342.92%` | ~22.5× lower |
| Exclude `IRBR3` | `+6359.80%` | price-basis discontinuity |
| Exclude transfer-in assets | `+6608.70%` | unrecorded contribution |
| `TRANSFER_IN` as external flow (D) | `+6111.76%` | late jump neutralized |
| Final / known invested basis − 1 | `+12.27%` | **NOT TWR** |
| Final / (net deployed + transfer market value) − 1 | `≈ +7.19%` | **NOT TWR** |

**Final verdict:** `APP_23D_R2_AUDIT01_TWR_MATHEMATICALLY_CORRECT_BUT_HISTORICALLY_INCOMPLETE`.

**No patch is authorized in this phase.** The correction requires owner financial inference
(external cash flows, corporate actions, transfer cost basis). Recommended next phase:
**APP-23D-R2-AUDIT-01A / R3**.

`APP_23D_R2_DOMESTIC_PERFORMANCE_DATA_FOUNDATION_VALIDATED` is **not** declared.

---

## B. Human Observation

Observed on Desktop (`Início`, benchmark `Nenhum`):

- TWR ≈ `+7.700,24%`
- XIRR = `—`
- Reason: `Indisponível: histórico de aportes e retiradas externas não está registrado.`
- Full-length graph with multiple large step changes
- Top chart scale approx. `+8.466%`

Audit reconciliation:

- Exact current API headline: **`+7713.790235604413206410878161419188079054%`** (period
  `2019-11-28 → 2026-11-24`).
- Exact chart peak: **`+8466.102832028325180551271343938574138954%`** on **2026-09-30** — matches the
  human `~+8.466%` observation almost exactly.
- The human `~+7.700,24%` is consistent with the same scale; the small difference (~13.55 p.p.)
  is consistent with a one-trading-day end-date/quote variation (the current runtime uses
  2026-11-23 quotes for 2026-11-24).
- The human's **peak vs final** distinction is confirmed: the curve peaks at +8466% and ends at
  +7713.79%.

The human-visible reason for XIRR (`histórico de aportes e retiradas externas não está registrado`)
is, in fact, the **same missing data** that makes the TWR economically unreliable — an internal
consistency issue highlighted in sections AT/AV.

---

## C. Owner Baseline

Read-only audit of the live owner database (port `5434`, `atlas_local`):

| Invariant | Expected | Observed | Status |
| --- | --- | --- | --- |
| transactions (total) | 172 | 172 | OK |
| portfolio transactions | 157 | 157 | OK |
| BRL transactions | 145 | 145 | OK |
| USD transactions | 12 | 12 | OK |
| fx_events | 0 | 0 | OK |
| assets | 52 | 52 | OK |
| migrations applied | 52 | 52 | OK |
| market_quotes | ≈ 51,436 | 51,436 | OK |
| benchmark_observations | ≈ 3,489 | 3,489 | OK |

No `APP_23D_R2_AUDIT01_OWNER_BASELINE_MISMATCH` condition. The audit performed only reads.

---

## D. Live API Payload

### D.1 `GET /api/v1/portfolios/:id/performance/inception-date`

```json
{ "data": { "inceptionDate": "2019-11-28" } }
```

### D.2 `GET /performance?startDate=2019-11-28&endDate=2026-11-24` (NONE)

```json
{
  "http": 200,
  "period": { "startDate": "2019-11-28", "endDate": "2026-11-24" },
  "status": "PARTIAL",
  "availability": "PARTIAL",
  "twr": "7713.790235604413206410878161419188079054",
  "twrStatus": "COMPLETE",
  "xirr": null,
  "xirrStatus": "INSUFFICIENT_DATA",
  "xirrUnavailableReason": "MISSING_EXTERNAL_FLOWS",
  "benchmark": null
}
```

### D.3 `GET /performance/series?startDate=2019-11-28&endDate=2026-11-24` (NONE)

```json
{
  "http": 200,
  "status": "PARTIAL",
  "availability": "PARTIAL",
  "requestedGranularity": "AUTO",
  "currencyGranularity": "MONTHLY",
  "points": 86,
  "nonNullPoints": 86,
  "first": { "date": "2019-11-28", "portfolioReturn": "0", "benchmarkReturn": null, "status": "COMPLETE" },
  "last":  { "date": "2026-11-24", "portfolioReturn": "7713.790235604413206410878161419188079072", "benchmarkReturn": null, "status": "COMPLETE" },
  "peak":  { "date": "2026-09-30", "portfolioReturn": "8466.102832028325180551271343938574138954", "benchmarkReturn": null, "status": "PARTIAL" }
}
```

### D.4 Benchmark regression (same TWR in all states)

```json
{
  "cdi":  { "twr": "7713.790235604413206410878161419188079054", "benchmark": { "return": "95.1476189807864732526438665632468748622", "status": "AVAILABLE", "observationCount": 1751 } },
  "ibov": { "twr": "7713.790235604413206410878161419188079054", "benchmark": { "return": "52.1802567180718441222642903315172222735", "status": "AVAILABLE" } }
}
```

### D.5 Controls

| Period | TWR | Status |
| --- | --- | --- |
| 1Y (`2025-11-24 → 2026-11-24`) | `44.1582272315216097231261619283152883783` | PARTIAL |
| YTD (`2026-01-01 → 2026-11-24`) | `7.7725341946836738633013065576630812549` | PARTIAL |

---

## E. Exact Inception Dates

- Canonical inception (earliest BRL transaction): **`2019-11-28`**.
- Runtime end date used by the UI preset: **`2026-11-24`**.
- Ledger date range (all currencies): `2019-11-28 → 2026-10-08`.
- Transactions before `2019-11-28`: **0**.
- Latest persisted quote used: `2026-11-23` (`PREVIOUS_TRADING_DAY` for `2026-11-24`).

---

## F. TWR Production Contract

`@atlas/performance-engine@0.2.0` (`packages/performance-engine/src/index.ts`):

- For consecutive observations `(B = begin, E = end)`:
  - `r_i = (E − B − netExternalFlow_on_endDate) / B`
  - `factor_i = 1 + r_i`
  - `TWR = Π(factor_i) − 1`
- Flows are aggregated by date and only flows **on the subperiod end date** are counted; flows
  between observations that are not on an observation date are not re-timed.
- `B = 0` → returns `INVALID_INPUT` / `UNAVAILABLE` (no skip, no normalize).
- Negative portfolio value → `INVALID_INPUT`.
- Duplicate observation dates → `INVALID_INPUT`.
- Observations whose historical valuation is `UNAVAILABLE` are **omitted** before the loop.

**Summary endpoint specifics** (`get-portfolio-performance.use-case.ts`): observations are built
only at `effectiveStart`, `effectiveEnd`, and `DEPOSIT`/`WITHDRAWAL` dates. With **zero external
flows**, the inception summary has exactly **two observations**, so:

`TWR_summary = (V_end − V_start) / V_start = V_end / V_start − 1`.

That is total-value growth from the initial seed, not a cash-neutral return.

---

## G. Sampling Contract

- `AUTO` for a >365-day period resolves to **`MONTHLY`**.
- Inception display dates: **86 points** = start (`2019-11-28`) + month-ends + end (`2026-11-24`).
- Series points are cumulative TWR from the start, computed over available observations up to each
  display date; the **final point equals the summary** by construction (confirmed to ~1e-19).
- The **peak** is an intermediate display point (`2026-09-30`), not the final point.

---

## H. Portfolio-at-Date Contract

Per date: `replayPortfolio({ asOfDate })` over ledger rows with `tradeDate ≤ date`, then value each
open position as `quantity × close` via `@atlas/valuation-engine`. Positions whose quote is
`UNAVAILABLE` are **skipped** (value omitted, status `PARTIAL`), not zeroed and not blocking.

**Observed data quality:** of 86 monthly valuations, **13 are COMPLETE and 73 are PARTIAL**
(missing at least one quote). There are 0 `UNAVAILABLE` months. This is a substantial historical
completeness limitation on its own.

---

## I. External Flow Contract

Production classifies **only** `DEPOSIT` and `WITHDRAWAL` as external flows.

- `DEPOSIT` → `INFLOW`
- `WITHDRAWAL` → `OUTFLOW`
- `BUY`, `SELL`, `TRANSFER_IN`, `TRANSFER_OUT`, income, corporate actions → **internal**

Owner ledger: **0 `DEPOSIT`, 0 `WITHDRAWAL`**. Therefore the TWR receives **zero flow
neutralization** across the entire inception history, even though R$ 208,900.94 of purchases and
R$ 34,709.50 of sales occurred.

---

## J. Domestic Transaction Inventory

BRL ledger: **145 transactions**.

| Type | Count |
| --- | --- |
| `BUY` | 134 |
| `SELL` | 8 |
| `TRANSFER_IN` | 3 |
| `DEPOSIT` | 0 |
| `WITHDRAWAL` | 0 |
| `DIVIDEND` / `JCP` / `FII_INCOME` | 0 |
| `SPLIT` / `REVERSE_SPLIT` / `BONUS` / `AMORTIZATION` / `SUBSCRIPTION` | 0 |

- First transaction: `2019-11-28 BUY HGLG11 17 @ 179.59` (cost R$ 3,053.03).
- Known invested basis (`BUY qty × unitPrice + fees`, plus `SUBSCRIPTION`): **R$ 208,900.94**.
- Sell proceeds (gross − fees − taxes): **R$ 34,709.50**.
- Net capital deployed (BUY − SELL): **R$ 174,191.44**.

---

## K. Inception Holdings

At `2019-11-28` (first valuation):

| Asset | Quantity | Price | Price status | Market value | Cost state |
| --- | --- | --- | --- | --- | --- |
| `HGLG11` | 17 | 176.5679 | `EXACT` | **R$ 3,001.65** | `KNOWN` |

- Status: `COMPLETE` (1/1 valued, 1 exact).
- The transaction unit price was 179.59 (cost R$ 3,053.03); the market close was 176.5679.
- No other asset was held at inception.

---

## L. Legacy / Pre-Inception Holdings

Known warning assets: `ITSA4`, `JHSF3`, `SAPR4`.

| Asset | Ledger rows | Evidence rows | Cost state | Effective entry |
| --- | --- | --- | --- | --- |
| `ITSA4` | `TRANSFER_IN` 2025-12-31 (1,200.54) + `SELL` 2026-10-08 (200 @ 16.10) | 6 | `INCOMPLETE` | 2025-12-31 |
| `JHSF3` | `TRANSFER_IN` 2025-12-31 (600) + `SELL` 2026-10-08 (200 @ 13.22) | 4 | `INCOMPLETE` | 2025-12-31 |
| `SAPR4` | `TRANSFER_IN` 2025-12-31 (3,300) + `SELL` 2026-10-07 (800 @ 8.05) | 4 | `INCOMPLETE` | 2025-12-31 |

Findings:

- These assets were **not held at inception**; the 2019-11-28 valuation contains only `HGLG11`.
- The ledger has **0 transactions before 2019-11-28**, so pre-2019 history does **not** affect the
  opening denominator.
- Their pre-2019 cost evidence is attached but **not reconciled**: they enter via 2025 `TRANSFER_IN`
  with no unit price/amount, remain `INCOMPLETE`, and affect the **December 2025** valuation jump,
  not the inception start.

---

## M. First Valid Valuation

- First date with a non-zero portfolio market value: **`2019-11-28`**.
- Value before the first relevant transaction: **R$ 0.00** (no positions).
- Value after the first transaction (market close): **R$ 3,001.6543**.
- Portfolio composition: `HGLG11` 17 shares.
- Price availability: `EXACT` (2019-11-28).
- Status: `COMPLETE`.
- First `COMPLETE` valuation = first valuation = `2019-11-28`.

There is no “first valid valuation after a gap” — the inception valuation is complete.

---

## N. Opening Denominator

- Opening denominator: **R$ 3,001.6543**.
- Final market value (2026-11-24): **R$ 234,542.9706**.
- Ratio: **78.1379×** → `+7713.79%`.
- Gross known invested basis: **R$ 208,900.94** (≈ 69.6× the opening value).
- Net capital deployed + transfer market value: R$ 174,191.44 + R$ 44,619.31 = **R$ 218,810.75**.

The denominator is **not zero or near zero**; it is simply very small relative to the capital added
later. This is a capital-flow/model issue, not a zero-denominator arithmetic defect.

---

## O. Zero / Small Denominator Policy

- Engine behavior for `beginValue == 0`: returns `INVALID_INPUT` / `UNAVAILABLE` for the whole TWR.
  It does **not** skip the segment, normalize it, or treat it specially.
- Engine behavior for a very small but non-zero `beginValue`: computes `r = (E−B−flow)/B` normally;
  no guard, no cap.
- Observed minimum beginning value across all 85 subperiods: **R$ 2,638.5496** (`2020-03-31 →
  2020-04-30`). No zero or near-zero segment exists.
- Therefore the audit does **not** find a zero-denominator bug; the distortion comes from omitted
  external capital, not from a zero/near-zero denominator.

---

## P. Transfer-In Inventory

Three BRL `TRANSFER_IN` rows, all on **`2025-12-31`**, with `unitPrice = null` and `amount = null`:

| Asset | Quantity | Market value at 2025-12-31 | Price status | Cost state |
| --- | --- | --- | --- | --- |
| `ITSA4` | 1,200.54 | R$ 14,022.3072 | `PREVIOUS_TRADING_DAY` | `INCOMPLETE` |
| `JHSF3` | 600 | R$ 4,758.00 | `PREVIOUS_TRADING_DAY` | `INCOMPLETE` |
| `SAPR4` | 3,300 | R$ 25,839.00 | `PREVIOUS_TRADING_DAY` | `INCOMPLETE` |
| **Total** | | **R$ 44,619.3072** | | |

No `TRANSFER_OUT` and no `transferGroupId` (unmatched, external-in).

---

## Q. Transfer-In Classification

- Production treats `TRANSFER_IN` as **internal**. It increases quantity/market value with **no
  external flow**.
- Because the assets arrive without cost (`INCOMPLETE`), they also produce no cost-basis continuity.
- Quantified impact:
  - Scenario D (treat transfer-in market value as external inflow): **`+6111.7617%`** vs
    `+7713.7902%` → **−1602.03 p.p.**
  - Exclude transfer-in assets entirely: **`+6608.7009%`** → **−1105.09 p.p.**
- The `TRANSFER_IN` events are the dominant driver of the **December 2025 +30.97%** jump.

---

## R. BUY Classification

- `BUY` is treated as an **internal portfolio operation**, never an external flow.
- 134 BRL `BUYs`, R$ 208,900.94 initially deployed.
- Consequence: every purchase increases market value without a matching external contribution, and
  the TWR records that increase as “return”.
- Concrete example: `2020-05-08 BUY EZTC3 100 @ 25.73` (R$ 2,573) drives the
  **2020-04-30 → 2020-05-31 +93.97%** subperiod (begin R$ 2,888.13 → end R$ 5,602.12).
- This is the primary inflation mechanism across the whole history.

---

## S. SELL Classification

- `SELL` is also treated as **internal**; proceeds are not modeled as cash or external outflow.
- 8 BRL `SELL`s, R$ 34,709.50 of proceeds.
- Consequence: a sale removes securities value from the portfolio without a cash balance, which
  **understates** the measured return.
- Concrete example: the Oct-2026 sales (`SAPR4` 800 @ 8.05, `JHSF3` 200 @ 13.22, `ITSA4` 200 @ 16.10,
  ≈ R$ 12,304 proceeds) drive the **2026-09-30 → 2026-10-31 −8.52%** drop, which lowers the final
  point from the +8466% peak to +7713%.

BUY and SELL effects partially offset over time, but the net is dominated by the much larger BUY
capital.

---

## T. Income Classification

- 0 `DIVIDEND`, 0 `JCP`, 0 `FII_INCOME` in the BRL ledger.
- No income double-count is possible in the current data.
- The cash model does not include a cash balance, so income would not accrue unless reinvested; not
  applicable here.

---

## U. Cash Model Boundary

- The performance model values **securities only**. There is **no cash account**.
- Therefore:
  - a `BUY` is an unexplained increase (recorded as return);
  - a `SELL` is an unexplained decrease (recorded as loss);
  - an external deposit is invisible unless recorded as `DEPOSIT`;
  - a `TRANSFER_IN` is an unexplained increase (recorded as return).
- A true portfolio TWR requires neutralizing all external capital movements. With the current data
  model, **the ledger does not contain enough information to calculate a true portfolio-level TWR
  since inception** (direct answer to section 30).

---

## V. Historical Quote Contract

- Source: persisted `market_quotes` (Yahoo; provider `YAHOO` for `IRBR3`).
- Resolution: exact `tradingDate`, else latest quote strictly ≤ date within a **7-day lookback**
  (`PREVIOUS_TRADING_DAY`); never a future quote.
- The system documents “**unadjusted close** (since the ledger handles corporate events)”.
- **However, the persisted `close` is split-adjusted** (Yahoo `Close`), evidenced by the IRBR3/SNAG11
  trade-vs-quote ratios (section Y). The documented assumption is therefore **false** for
  split-affected assets.

---

## W. Quote Date Policy

- Exact lookup first; otherwise previous trading day within 7 days; otherwise `UNAVAILABLE`.
- Observed examples:
  - `2019-11-30` → `2019-11-29` (previous trading day);
  - `2026-11-24` → `2026-11-23` (previous trading day);
  - `2020-10-31` → `2020-10-30`.
- No point uses a quote dated after its valuation date.
- The lookback can mask missing exact data: 73/86 monthly valuations are `PARTIAL` because at least
  one position had no quote.

---

## X. Corporate Actions

- BRL corporate actions recorded: **0** (`SPLIT`, `REVERSE_SPLIT`, `BONUS`, `AMORTIZATION`,
  `SUBSCRIPTION`).
- The detected quote/trade basis mismatches (IRBR3 ≈ 25–29×, SNAG11 ≈ 0.1×) are consistent with
  **unrecorded split / reverse-split events**.
- Therefore **split/bonus neutrality cannot be proven** for these assets; the “raw close + replayed
  split” continuity is broken because the quantity was never adjusted while the quote series was.
- This is a **missing-adjustment** condition, not a double adjustment.

---

## Y. Raw-vs-Adjusted Price Policy

Trade-vs-quote detector over 125 BRL trades with a resolvable quote (ratio = quote close /
transaction unit price):

| Date | Type | Ticker | Qty | Unit price | Quote close | Ratio |
| --- | --- | --- | --- | --- | --- | --- |
| 2020-10-29 | BUY | `IRBR3` | 200 | 6.07 | 152.0883 | **25.0557** |
| 2022-09-02 | BUY | `IRBR3` | 500 | 1.26 | 36.6 | **29.0476** |
| 2022-09-14 | BUY | `SNAG11` | 10 | 100.85 | 10.085 | **0.1000** |
| 2022-10-07 | BUY | `SNAG11` | 8 | 100.69 | 10.08 | **0.1001** |
| 2023-01-13 | BUY | `SNAG11` | 6 | 101.69 | 10.169 | **0.1000** |

Ratio distribution: 111 trades `~1`, 9 trades `0.5–0.9`, 3 trades `0.1–0.5`, 2 trades `10–30`.

Interpretation:

- `IRBR3`: the quote series is ~25× the ledger trade price → **reverse-split-adjusted quote** vs
  **raw ledger quantity/price**; the position is overvalued by ~25×.
- `SNAG11`: the quote is ~10× smaller than the trade price → **split-adjusted quote** vs **raw
  ledger quantity**; the position is undervalued by ~10×.
- Since no corresponding corporate actions exist in the ledger, the valuations are inconsistent
  with the trades. This is a **raw-vs-adjusted policy violation**, not a TWR arithmetic bug.

---

## Z. Exact Subperiod List

Monthly calculation dates (86 valuations → 85 subperiods). No external flows, so
`External Flow = 0` for every row. `Return` and `Cumulative` are percentages.

| # | Start | End | Start Value | End Value | External Flow | Return % | Factor | Cumulative % |
| ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 2019-11-28 | 2019-11-30 | 3001.6543 | 3030.8688 | 0.00 | 0.9732 | 1.009732 | 0.9732 |
| 2 | 2019-11-30 | 2019-12-31 | 3030.8688 | 3441.5514 | 0.00 | 13.5499 | 1.135499 | 14.6551 |
| 3 | 2019-12-31 | 2020-01-31 | 3441.5514 | 3196.9775 | 0.00 | -7.1065 | 0.928934 | 6.5071 |
| 4 | 2020-01-31 | 2020-02-29 | 3196.9775 | 2955.5775 | 0.00 | -7.5508 | 0.924491 | -1.5350 |
| 5 | 2020-02-29 | 2020-03-31 | 2955.5775 | 2638.5496 | 0.00 | -10.7264 | 0.892735 | -12.0968 |
| 6 | 2020-03-31 | 2020-04-30 | 2638.5496 | 2888.1317 | 0.00 | 9.4590 | 1.094590 | -3.7820 |
| 7 | 2020-04-30 | 2020-05-31 | 2888.1317 | 5602.1164 | 0.00 | 93.9702 | 1.939702 | 86.6342 |
| 8 | 2020-05-31 | 2020-06-30 | 5602.1164 | 6308.8252 | 0.00 | 12.6150 | 1.126150 | 110.1782 |
| 9 | 2020-06-30 | 2020-07-31 | 6308.8252 | 7670.0682 | 0.00 | 21.5768 | 1.215768 | 155.5280 |
| 10 | 2020-07-31 | 2020-08-31 | 7670.0682 | 5400.3067 | 0.00 | -29.5924 | 0.704075 | 79.9110 |
| 11 | 2020-08-31 | 2020-09-30 | 5400.3067 | 5106.6988 | 0.00 | -5.4368 | 0.945631 | 70.1294 |
| 12 | 2020-09-30 | 2020-10-31 | 5106.6988 | 33058.9616 | 0.00 | 547.3646 | 6.473646 | 1001.3580 |
| 13 | 2020-10-31 | 2020-11-30 | 33058.9616 | 35543.0816 | 0.00 | 7.5142 | 1.075142 | 1084.1164 |
| 14 | 2020-11-30 | 2020-12-31 | 35543.0816 | 43295.7612 | 0.00 | 21.8120 | 1.218120 | 1342.3966 |
| 15 | 2020-12-31 | 2021-01-31 | 43295.7612 | 38434.7540 | 0.00 | -11.2274 | 0.887725 | 1180.4523 |
| 16 | 2021-01-31 | 2021-02-28 | 38434.7540 | 40435.4308 | 0.00 | 5.2053 | 1.052053 | 1247.1048 |
| 17 | 2021-02-28 | 2021-03-31 | 40435.4308 | 46308.6052 | 0.00 | 14.5248 | 1.145248 | 1442.7694 |
| 18 | 2021-03-31 | 2021-04-30 | 46308.6052 | 56106.0659 | 0.00 | 21.1568 | 1.211568 | 1769.1714 |
| 19 | 2021-04-30 | 2021-05-31 | 56106.0659 | 63277.3332 | 0.00 | 12.7816 | 1.127816 | 2008.0819 |
| 20 | 2021-05-31 | 2021-06-30 | 63277.3332 | 74750.7561 | 0.00 | 18.1319 | 1.181319 | 2390.3186 |
| 21 | 2021-06-30 | 2021-07-31 | 74750.7561 | 72198.4237 | 0.00 | -3.4144 | 0.965855 | 2305.2877 |
| 22 | 2021-07-31 | 2021-08-31 | 72198.4237 | 69934.2887 | 0.00 | -3.1359 | 0.968640 | 2229.8581 |
| 23 | 2021-08-31 | 2021-09-30 | 69934.2887 | 65504.2999 | 0.00 | -6.3345 | 0.936654 | 2082.2732 |
| 24 | 2021-09-30 | 2021-10-31 | 65504.2999 | 64964.0053 | 0.00 | -0.8248 | 0.991751 | 2064.2733 |
| 25 | 2021-10-31 | 2021-11-30 | 64964.0053 | 64401.8914 | 0.00 | -0.8652 | 0.991347 | 2045.5465 |
| 26 | 2021-11-30 | 2021-12-31 | 64401.8914 | 64489.6585 | 0.00 | 0.1362 | 1.001362 | 2048.4705 |
| 27 | 2021-12-31 | 2022-01-31 | 64489.6585 | 65320.6519 | 0.00 | 1.2885 | 1.012885 | 2076.1550 |
| 28 | 2022-01-31 | 2022-02-28 | 65320.6519 | 63282.7017 | 0.00 | -3.1199 | 0.968800 | 2008.2608 |
| 29 | 2022-02-28 | 2022-03-31 | 63282.7017 | 66103.7047 | 0.00 | 4.4577 | 1.044577 | 2102.2424 |
| 30 | 2022-03-31 | 2022-04-30 | 66103.7047 | 59948.3023 | 0.00 | -9.3117 | 0.906882 | 1897.1754 |
| 31 | 2022-04-30 | 2022-05-31 | 59948.3023 | 63700.7420 | 0.00 | 6.2594 | 1.062594 | 2022.1878 |
| 32 | 2022-05-31 | 2022-06-30 | 63700.7420 | 55856.4883 | 0.00 | -12.3142 | 0.876857 | 1760.8568 |
| 33 | 2022-06-30 | 2022-07-31 | 55856.4883 | 59943.4570 | 0.00 | 7.3169 | 1.073169 | 1897.0140 |
| 34 | 2022-07-31 | 2022-08-31 | 59943.4570 | 61517.9371 | 0.00 | 2.6266 | 1.026266 | 1949.4677 |
| 35 | 2022-08-31 | 2022-09-30 | 61517.9371 | 75859.8825 | 0.00 | 23.3134 | 1.233134 | 2427.2691 |
| 36 | 2022-09-30 | 2022-10-31 | 75859.8825 | 74059.8164 | 0.00 | -2.3728 | 0.976271 | 2367.2999 |
| 37 | 2022-10-31 | 2022-11-30 | 74059.8164 | 67106.7556 | 0.00 | -9.3884 | 0.906115 | 2135.6590 |
| 38 | 2022-11-30 | 2022-12-31 | 67106.7556 | 67660.8232 | 0.00 | 0.8256 | 1.008256 | 2154.1177 |
| 39 | 2022-12-31 | 2023-01-31 | 67660.8232 | 69748.9516 | 0.00 | 3.0861 | 1.030861 | 2223.6836 |
| 40 | 2023-01-31 | 2023-02-28 | 69748.9516 | 62679.8640 | 0.00 | -10.1350 | 0.898649 | 1988.1773 |
| 41 | 2023-02-28 | 2023-03-31 | 62679.8640 | 68340.0382 | 0.00 | 9.0302 | 1.090302 | 2176.7457 |
| 42 | 2023-03-31 | 2023-04-30 | 68340.0382 | 77895.1562 | 0.00 | 13.9817 | 1.139817 | 2495.0741 |
| 43 | 2023-04-30 | 2023-05-31 | 77895.1562 | 90022.6940 | 0.00 | 15.5690 | 1.155690 | 2899.1026 |
| 44 | 2023-05-31 | 2023-06-30 | 90022.6940 | 97640.8850 | 0.00 | 8.4625 | 1.084625 | 3152.9024 |
| 45 | 2023-06-30 | 2023-07-31 | 97640.8850 | 112795.2330 | 0.00 | 15.5204 | 1.155204 | 3657.7689 |
| 46 | 2023-07-31 | 2023-08-31 | 112795.2330 | 117128.2300 | 0.00 | 3.8414 | 1.038414 | 3802.1225 |
| 47 | 2023-08-31 | 2023-09-30 | 117128.2300 | 114560.4940 | 0.00 | -2.1922 | 0.978077 | 3716.5785 |
| 48 | 2023-09-30 | 2023-10-31 | 114560.4940 | 107013.3140 | 0.00 | -6.5879 | 0.934120 | 3465.1445 |
| 49 | 2023-10-31 | 2023-11-30 | 107013.3140 | 121183.6600 | 0.00 | 13.2416 | 1.132416 | 3937.2290 |
| 50 | 2023-11-30 | 2023-12-31 | 121183.6600 | 119527.5000 | 0.00 | -1.3666 | 0.986333 | 3882.0541 |
| 51 | 2023-12-31 | 2024-01-31 | 119527.5000 | 121136.1200 | 0.00 | 1.3458 | 1.013458 | 3935.6452 |
| 52 | 2024-01-31 | 2024-02-29 | 121136.1200 | 120894.6700 | 0.00 | -0.1993 | 0.998006 | 3927.6013 |
| 53 | 2024-02-29 | 2024-03-31 | 120894.6700 | 121019.9200 | 0.00 | 0.1036 | 1.001036 | 3931.7740 |
| 54 | 2024-03-31 | 2024-04-30 | 121019.9200 | 122461.9900 | 0.00 | 1.1915 | 1.011915 | 3979.8165 |
| 55 | 2024-04-30 | 2024-05-31 | 122461.9900 | 111307.2000 | 0.00 | -9.1087 | 0.908912 | 3608.1951 |
| 56 | 2024-05-31 | 2024-06-30 | 111307.2000 | 112477.8500 | 0.00 | 1.0517 | 1.010517 | 3647.1953 |
| 57 | 2024-06-30 | 2024-07-31 | 112477.8500 | 114041.8800 | 0.00 | 1.3905 | 1.013905 | 3699.3009 |
| 58 | 2024-07-31 | 2024-08-31 | 114041.8800 | 126152.1300 | 0.00 | 10.6191 | 1.106191 | 4102.7534 |
| 59 | 2024-08-31 | 2024-09-30 | 126152.1300 | 121786.1800 | 0.00 | -3.4608 | 0.965391 | 3957.3020 |
| 60 | 2024-09-30 | 2024-10-31 | 121786.1800 | 120052.7700 | 0.00 | -1.4233 | 0.985766 | 3899.5535 |
| 61 | 2024-10-31 | 2024-11-30 | 120052.7700 | 114629.0300 | 0.00 | -4.5177 | 0.954822 | 3718.8618 |
| 62 | 2024-11-30 | 2024-12-31 | 114629.0300 | 117971.1500 | 0.00 | 2.9155 | 1.029155 | 3830.2044 |
| 63 | 2024-12-31 | 2025-01-31 | 117971.1500 | 127693.1500 | 0.00 | 8.2409 | 1.082409 | 4154.0924 |
| 64 | 2025-01-31 | 2025-02-28 | 127693.1500 | 122472.3700 | 0.00 | -4.0885 | 0.959114 | 3980.1623 |
| 65 | 2025-02-28 | 2025-03-31 | 122472.3700 | 134298.3200 | 0.00 | 9.6560 | 1.096560 | 4374.1434 |
| 66 | 2025-03-31 | 2025-04-30 | 134298.3200 | 132469.5500 | 0.00 | -1.3617 | 0.986382 | 4313.2180 |
| 67 | 2025-04-30 | 2025-05-31 | 132469.5500 | 136254.0000 | 0.00 | 2.8568 | 1.028568 | 4439.2968 |
| 68 | 2025-05-31 | 2025-06-30 | 136254.0000 | 137602.8000 | 0.00 | 0.9899 | 1.009899 | 4484.2321 |
| 69 | 2025-06-30 | 2025-07-31 | 137602.8000 | 134508.2200 | 0.00 | -2.2489 | 0.977510 | 4381.1362 |
| 70 | 2025-07-31 | 2025-08-31 | 134508.2200 | 139271.5900 | 0.00 | 3.5413 | 1.035413 | 4539.8277 |
| 71 | 2025-08-31 | 2025-09-30 | 139271.5900 | 157598.0700 | 0.00 | 13.1588 | 1.131588 | 5150.3737 |
| 72 | 2025-09-30 | 2025-10-31 | 157598.0700 | 160333.4100 | 0.00 | 1.7356 | 1.017356 | 5241.5015 |
| 73 | 2025-10-31 | 2025-11-30 | 160333.4100 | 166169.3200 | 0.00 | 3.6398 | 1.036398 | 5435.9246 |
| 74 | 2025-11-30 | 2025-12-31 | 166169.3200 | 217627.7772 | 0.00 | 30.9674 | 1.309674 | 7150.2612 |
| 75 | 2025-12-31 | 2026-01-31 | 217627.7772 | 237419.1164 | 0.00 | 9.0941 | 1.090941 | 7809.6089 |
| 76 | 2026-01-31 | 2026-02-28 | 237419.1164 | 242543.3158 | 0.00 | 2.1582 | 1.021582 | 7980.3214 |
| 77 | 2026-02-28 | 2026-03-31 | 242543.3158 | 237107.8792 | 0.00 | -2.2410 | 0.977589 | 7799.2400 |
| 78 | 2026-03-31 | 2026-04-30 | 237107.8792 | 236755.2768 | 0.00 | -0.1487 | 0.998512 | 7787.4931 |
| 79 | 2026-04-30 | 2026-05-31 | 236755.2768 | 224769.7968 | 0.00 | -5.0623 | 0.949376 | 7388.1973 |
| 80 | 2026-05-31 | 2026-06-30 | 224769.7968 | 230394.5852 | 0.00 | 2.5024 | 1.025024 | 7575.5869 |
| 81 | 2026-06-30 | 2026-07-31 | 230394.5852 | 232241.1928 | 0.00 | 0.8014 | 1.008014 | 7637.1065 |
| 82 | 2026-07-31 | 2026-08-31 | 232241.1928 | 240756.6540 | 0.00 | 3.6666 | 1.036666 | 7920.7988 |
| 83 | 2026-08-31 | 2026-09-30 | 240756.6540 | 257124.7940 | 0.00 | 6.7986 | 1.067986 | 8466.1028 |
| 84 | 2026-09-30 | 2026-10-31 | 257124.7940 | 235229.4630 | 0.00 | -8.5154 | 0.914845 | 7736.6607 |
| 85 | 2026-10-31 | 2026-11-24 | 235229.4630 | 234542.9706 | 0.00 | -0.2918 | 0.997081 | 7713.7902 |

> Values truncated for display (no floating-point financial math). Exact decimals are preserved by `scripts/audit-inception-twr.ts` and in `%TEMP%\inception-audit.json`. All 85 rows have External Flow = 0 (no DEPOSIT/WITHDRAWAL).

---

## AA. Top Positive Return Segments

| # | Start | End | Begin | End | Return | Cumulative | Cause |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2020-09-30 | 2020-10-31 | 5,106.6988 | 33,058.9616 | **+547.3646%** | +1001.3581% | `IRBR3` price-basis discontinuity (25×) |
| 2 | 2020-04-30 | 2020-05-31 | 2,888.1317 | 5,602.1164 | **+93.9703%** | +86.6343% | `BUY EZTC3 100 @ 25.73` (unrecorded capital) |
| 3 | 2025-11-30 | 2025-12-31 | 166,169.32 | 217,627.7772 | **+30.9675%** | +7150.2612% | 3 `TRANSFER_IN` (R$ 44,619.31) + 2 `BUY`s |
| 4 | 2022-08-31 | 2022-09-30 | 61,517.9371 | 75,859.8825 | **+23.3134%** | +2427.2691% | `BUY IRBR3 500 @ 1.26` vs quote 36.6 |
| 5 | 2020-11-30 | 2020-12-31 | 35,543.0816 | 43,295.7612 | +21.8121% | +1342.3967% | IRBR3 revaluation/carry |
| 6 | 2020-06-30 | 2020-07-31 | 6,308.8252 | 7,670.0682 | +21.5768% | +155.5280% | market + MXRF11 |
| 7 | 2021-03-31 | 2021-04-30 | 46,308.6052 | 56,106.0659 | +21.1569% | +1769.1715% | capital/market |
| 8 | 2021-05-31 | 2021-06-30 | 63,277.3332 | 74,750.7561 | +18.1320% | +2390.3186% | capital/market |
| 9 | 2023-04-30 | 2023-05-31 | 77,895.1562 | 90,022.694 | +15.5691% | +2899.1027% | capital/market |
| 10 | 2023-06-30 | 2023-07-31 | 97,640.885 | 112,795.233 | +15.5205% | +3657.7689% | capital/market |

---

## AB. Top Negative Return Segments

| # | Start | End | Begin | End | Return | Cumulative | Cause |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2020-07-31 | 2020-08-31 | 7,670.0682 | 5,400.3067 | **−29.5925%** | +79.9110% | `SELL MXRF11` proceeds leave securities value |
| 2 | 2022-05-31 | 2022-06-30 | 63,700.742 | 55,856.4883 | −12.3142% | +1760.8568% | market |
| 3 | 2020-12-31 | 2021-01-31 | 43,295.7612 | 38,434.754 | −11.2274% | +1180.4524% | market |
| 4 | 2020-02-29 | 2020-03-31 | 2,955.5775 | 2,638.5496 | −10.7264% | −12.0968% | market (COVID) |
| 5 | 2023-01-31 | 2023-02-28 | 69,748.9516 | 62,679.864 | −10.1350% | +1988.1773% | market |
| 6 | 2022-10-31 | 2022-11-30 | 74,059.8164 | 67,106.7556 | −9.3884% | +2135.6590% | market |
| 7 | 2022-03-31 | 2022-04-30 | 66,103.7047 | 59,948.3023 | −9.3117% | +1897.1754% | market |
| 8 | 2024-04-30 | 2024-05-31 | 122,461.99 | 111,307.2 | −9.1088% | +3608.1952% | market |
| 9 | 2026-09-30 | 2026-10-31 | 257,124.794 | 235,229.463 | −8.5154% | +7736.6607% | Oct-2026 `SELL`s without cash |
| 10 | 2020-01-31 | 2020-02-29 | 3,196.9775 | 2,955.5775 | −7.5509% | −1.5350% | market |

Segments with `|return| > 25%`: **4**; `> 50%`: **2**; `> 100%`: **1**.

---

## AC. First Large Jump

**`2020-09-30 → 2020-10-31`: +547.3646%** (begin R$ 5,106.70 → end R$ 33,058.96).

- Transactions in the window: `SELL MXRF11 190 @ 10.45` (2020-08-25), `BUY MXRF11 25 @ 10.67`
  (2020-10-01), `SELL EZTC3 100 @ 41` (2020-10-21), `BUY STBP3 1000 @ 4` (2020-10-28),
  `BUY IRBR3 200 @ 6.07` (2020-10-29). Total purchases ≈ R$ 7,881 — **not** enough to explain a
  R$ 27,952 increase.
- On 2020-10-31, `IRBR3` is valued at **R$ 152.835/share** (quote 2020-10-30) for 200 shares =
  **R$ 30,567**, versus R$ 1,214 paid two days earlier.
- Cause: **IRBR3 quote/quantity price-basis discontinuity** (ratio 25.0557), not a capital
  injection, not a market return.
- Quantification: 200 × (152.0883 − 6.07) ≈ **R$ 29,204** of synthetic value.
- `STBP3` had no quote on 2020-10-31 (`UNAVAILABLE`), so the valuation is also `PARTIAL` and
  understated by the missing 1,000 `STBP3` shares.

---

## AD. Second Large Jump

**`2022-08-31 → 2022-09-30`: +23.3134%** (begin R$ 61,517.94 → end R$ 75,859.88).

- `BUY IRBR3 500 @ 1.26` on 2022-09-02 (cost R$ 630).
- At 2022-09-30, `IRBR3` quantity is 700 and is valued at R$ 33.00/share = R$ 23,100.
- The 500 new shares alone are valued at ≈ R$ 18,300 (quote 36.6 at trade date) versus R$ 630 paid.
- Cause: the **second IRBR3 price-basis discontinuity** (ratio 29.0476); the legitimate price move
  (IRBR3 fell from 49.2 to 33.0) is overwhelmed by the basis mismatch.

---

## AE. Late Large Jump

**`2025-11-30 → 2025-12-31`: +30.9675%** (begin R$ 166,169.32 → end R$ 217,627.78).

- 2025-12-17: `BUY SOJA3 300 @ 9` (R$ 2,700) and `BUY FESA4 300 @ 7` (R$ 2,100) — R$ 4,800.
- 2025-12-31: three `TRANSFER_IN` — `ITSA4` 1,200.54 (R$ 14,022.31), `JHSF3` 600 (R$ 4,758.00),
  `SAPR4` 3,300 (R$ 25,839.00) — **R$ 44,619.31**.
- The transfer-in market value is ~91% of the R$ 51,458 increase.
- Cause: **unrecorded external contribution** (`TRANSFER_IN` internal, no flow, incomplete cost).

---

## AF. Peak Graph Point

- Date: **`2026-09-30`**
- Cumulative return: **`8466.102832028325180551271343938574138954%`**
- Status: `PARTIAL` (34/36 positions valued)
- Market value: R$ 257,124.794 (the maximum end value observed)
- This matches the human `~+8.466%` chart-scale observation.

---

## AG. Final Graph Point

- Date: **`2026-11-24`**
- Cumulative return: **`7713.790235604413206410878161419188079072%`**
- Status: `COMPLETE` (36/36 valued)
- Market value: R$ 234,542.9706
- Difference vs peak: **−752.3126 p.p.**
- Cause of the decline: Oct-2026 sales (≈ R$ 12,304 proceeds) removed from a securities-only value,
  plus market moves (`2026-09-30 → 2026-10-31 −8.5154%`).

The final graph point equals the headline summary TWR (to ~1e-19).

---

## AH. Exact Factor Product

`Π(1 + r_i) = 78.13790235604413206410878161419188079072`

`TWR = 78.13790235604413206410878161419188079072 − 1 = 77.13790235604413206410878161419188079072`
(`× 100 = 7713.790235604413206410878161419188079072%`).

---

## AI. Independent TWR Recalculation

Independent implementation (no `calculateTWR` call):

1. Reconstruct 86 monthly valuations with `replayPortfolio(asOf) + quote(exact/≤7-day lookback) +
   valuePosition`.
2. For each consecutive available pair, compute `r = (E − B − flow)/B` with `@atlas/domain`
   `Quantity` (decimal.js), no `Number`/`parseFloat`.
3. Chain `Π(1+r)`.

Result: **`7713.790235604413206410878161419188079072%`**, factor
`78.13790235604413206410878161419188079072`, **85 subperiods**, **0 skipped**.

---

## AJ. Production-vs-Independent Comparison

| Source | Value |
| --- | --- |
| Summary `/performance` | `7713.790235604413206410878161419188079054` |
| Series final point | `7713.790235604413206410878161419188079072` |
| Independent monthly reconstruction | `7713.790235604413206410878161419188079072` |

Difference is at the 19th decimal (≈ 1.8e-20 p.p.), caused by the summary using 2 observations
(single subperiod) and the series chaining 85 monthly subperiods. The engine is **mathematically
consistent**. This rules out `J. TWR_ALGORITHM_BUG`.

---

## AK. Simple Economic Sanity Check

**NOT TWR** — diagnostic only:

- `final / known invested basis − 1` = `234,542.9706 / 208,900.94 − 1` = **`+12.2747%`**.
- `final / (net capital deployed + transfer market value) − 1` =
  `234,542.9706 / 218,810.75 − 1` = **`≈ +7.19%`**.
- Approximate annualization (diagnostic, not canonical):
  - base `78.1379^(1/6.99) − 1 ≈ +86.5%/yr`;
  - capital-neutral `4.4292^(1/6.99) − 1 ≈ +23.7%/yr`.

The simple capital return is in the **single-digit to low-double-digit** range, radically different
from `+7713%`. This is the clearest evidence that the headline is dominated by capital additions.

---

## AL. 1Y Control

- `2025-11-24 → 2026-11-24`: **`+44.1582%`** (PARTIAL).
- Consistent with the previously validated runtime (~`+43.80%`), allowing for end-date variation.
- **Caveat:** the 1Y window contains the 2025-12-31 `TRANSFER_IN` (R$ 44,619.31) and the 2025-12-17
  buys. The `2025-11-30 → 2025-12-31 +30.97%` subperiod is inside the 1Y window, so the 1Y return
  also contains an unrecorded external contribution. It is a useful **method-consistency** control,
  not proof that the 1Y is cash-neutral.

---

## AM. YTD Control

- `2026-01-01 → 2026-11-24`: **`+7.7725%`** (PARTIAL).
- This window contains the Oct-2026 sales and month-end partial valuations, but not the Dec-2025
  transfer-in. Its magnitude is plausible and consistent with the same engine.

---

## AN. Scenario A — Production

- TWR: **`+7713.7902%`**, factor `78.1379×`.
- Inputs: 86 monthly valuations, 0 external flows, 0 corporate actions, 3 internal transfer-ins.

---

## AO. Scenario B — Exclude Unsupported Opening History

`COUNTERFACTUAL_DIAGNOSTIC_ONLY`

- Exclude positions with `costBasisStatus = INCOMPLETE` (the three `TRANSFER_IN` assets) at every
  valuation.
- TWR: **`+6608.7009%`**, factor `67.0870×`.
- This is identical to “exclude transfer-in assets” because the only `INCOMPLETE` positions are the
  three transferred ones.

---

## AP. Scenario C — First Complete Valuation

`COUNTERFACTUAL_DIAGNOSTIC_ONLY`

- The first valuation (`2019-11-28`) is already `COMPLETE` (1/1 priced, exact).
- Starting at the first `COMPLETE` valuation therefore does **not** change the result:
  **`+7713.7902%`**.
- This confirms that the inception start is **not** blocked by a missing opening valuation.

---

## AQ. Scenario D — Transfer-In as External Flow

`COUNTERFACTUAL_DIAGNOSTIC_ONLY`

- Treat the three `TRANSFER_IN` market values (R$ 44,619.31) as external inflows at 2025-12-31.
- TWR: **`+6111.7617%`**, factor `62.1176×`.
- Impact: **−1602.03 p.p.**, confirming the transfer-ins are a material inflation source.

---

## AR. Counterfactual Comparison

| Scenario | TWR | Factor | Label |
| --- | --- | --- | --- |
| A — Production | `+7713.7902%` | 78.1379× | canonical-as-is |
| B — Exclude `INCOMPLETE` / transfer assets | `+6608.7009%` | 67.0870× | counterfactual |
| C — Start at first `COMPLETE` valuation | `+7713.7902%` | 78.1379× | counterfactual |
| D — `TRANSFER_IN` as external flow | `+6111.7617%` | 62.1176× | counterfactual |
| Exclude `IRBR3` | `+6359.8035%` | 64.5980× | counterfactual |
| Capital-neutral (BUY/SELL/TRANSFER as flows) | `+342.9237%` | 4.4292× | counterfactual |
| Price-basis corrected (IRBR3/SNAG11) | `+9527.9109%` | 96.2791× | sensitivity (unreliable blanket correction) |
| Corrected + capital-neutral | `−57.2849%` | 0.4272× | sensitivity (unreliable) |
| Final / known invested basis − 1 | `+12.2747%` | 1.1227× | **NOT TWR** |
| Final / (net deployed + transfers) − 1 | `≈ +7.19%` | 1.0719× | **NOT TWR** |

Counterfactuals are **not persisted** and **not presented as canonical**.

---

## AS. Root Cause Classification

Selected (multiple causes):

- **`K. MULTIPLE_CAUSES`**
- **`I. CASH_MODEL_LIMITATION`** — primary: no cash account; 0 `DEPOSIT`/`WITHDRAWAL`; 134 `BUY`s
  (R$ 208,900.94) internal; initial R$ 3,001.65 vs R$ 208,900.94 invested.
- **`F. CORPORATE_ACTION_DISCONTINUITY`** — `IRBR3` ~25–29×, `SNAG11` ~0.1×; unrecorded
  splits/reverse splits.
- **`G. HISTORICAL_QUOTE_DISCONTINUITY`** — 73/86 monthly valuations `PARTIAL`; `STBP3` missing for
  months; split-adjusted Yahoo closes vs raw ledger prices.
- **`D. TRANSFER_IN_FLOW_MISCLASSIFICATION`** — 3 `TRANSFER_IN` (R$ 44,619.31) internal, no flow,
  `INCOMPLETE` cost.
- **`B. SMALL_OPENING_DENOMINATOR`** — R$ 3,001.65 opening vs R$ 234,542.97 final.

Explicitly **not** selected:

- **`J. TWR_ALGORITHM_BUG`** — independent recomputation matches exactly.
- **`E. BUY_SELL_FLOW_MISCLASSIFICATION`** — `BUY`/`SELL` are correctly internal **under the
  documented model**; the defect is the model’s lack of cash/external flows (`I`), not a
  misclassification of `BUY`/`SELL` as external.
- **`A. LEGITIMATE_COMPOUND_PERFORMANCE`** — not supported: the value is dominated by capital and
  data discontinuities.

---

## AT. Whether Current TWR Is Economically Defensible

**No.**

- It measures total value growth from a R$ 3,001.65 seed, including R$ 208,900.94 of later purchases
  and R$ 44,619.31 of transferred assets, none of which are external flows.
- It embeds synthetic jumps from split-adjusted quotes (`IRBR3` +547% in Oct-2020, +23% in Sep-2022).
- It is distorted in both directions by missing quotes (73/86 months `PARTIAL`) and unmodeled sale
  proceeds.
- The capital-neutral diagnostic (`+342.92%`) and the simple capital return (`+12.27%` / `+7.19%`)
  are far from `+7713%`.

It is **not** a defensible canonical historical return.

---

## AU. Whether Current TWR Is Mathematically Correct

**Yes, for the inputs it receives.** The engine’s arithmetic is exact and reproducible: an
independent monthly reconstruction matches the API to ~1e-19, and the summary equals the series final
point. There is no algorithmic defect.

But **mathematically correct ≠ economically valid**: the inputs omit external capital, lack
corporate-action reconciliation, and include partial valuations. The number is “correctly computed
from incomplete/inconsistent data”, not a valid TWR of invested capital.

---

## AV. Whether Current TWR Should Remain User-Facing

**No, not as a canonical precise number.**

Recommended (diagnostic; not implemented in this phase):

- Present inception performance as **`PARTIAL` / methodologically limited**, or **`UNAVAILABLE`**
  until external flows and corporate actions are reconciled.
- Alternatively, show the value with an explicit limitation banner and suppress the precise
  headline (e.g., “TWR desde o início indisponível / parcial”).
- Note the internal inconsistency: the UI already tells the user that external contribution history
  is missing for XIRR, yet still shows a precise TWR that depends on the same missing flows.

---

## AW. Confidence Recommendation

- Inception performance: `PARTIAL` at best; `UNAVAILABLE` is more honest for the precise headline.
- `COMPLETE` is **not** justified: 73/86 monthly valuations are `PARTIAL`, and the flow/corporate
  history is incomplete.
- The existing contract already supports `COMPLETE | PARTIAL | UNAVAILABLE`; no contract change is
  required to surface the limitation. Implementation is deferred (diagnostic only).

---

## AX. Patch Decision

**No patch in this phase.** Per the audit rules, a patch requires: (a) mathematical root cause fully
proven, (b) unambiguous correction, (c) no owner financial inference, (d) no synthetic flows.

Conditions (b)–(d) fail:

- Reconstructing external deposits/withdrawals is owner financial inference.
- Reconciling corporate actions requires authoritative split/reverse-split history.
- Transfer-in cost basis is `INCOMPLETE` and needs evidence.

Recommend **APP-23D-R2-AUDIT-01A / R3** with: cash-flow reconstruction, corporate-action
reconciliation, transfer-in cost basis, and a re-audit. Only then decide whether inception TWR is
`COMPLETE`, `PARTIAL`, or `UNAVAILABLE`.

---

## AY. Tests

Verification performed (read-only, no financial writes):

| Check | Command / artifact | Result |
| --- | --- | --- |
| Exact production TWR | live API + `scripts/audit-inception-twr.ts` | `7713.790235604413206410878161419188079054` |
| Independent recomputation | `scripts/audit-inception-twr.ts` | `7713.790235604413206410878161419188079072` |
| Segment boundaries | `scripts/audit-inception-twr-summary.ts` | 85 subperiods, chronological, no overlap |
| Zero denominator | engine contract + min begin value | `INVALID_INPUT`; min begin R$ 2,638.55 |
| Small denominator | audit | no near-zero segment |
| BUY semantics | code + audit | internal, not external flow |
| SELL semantics | code + audit | internal, not external flow |
| TRANSFER_IN semantics | code + audit | internal, no flow, `INCOMPLETE` |
| Income semantics | audit | 0 income events; no double count |
| Corporate action neutrality | audit | 0 recorded; IRBR3/SNAG11 basis mismatch |
| Quote date | audit | no future quote |
| Raw close consistency | audit | split-adjusted close vs raw ledger |
| 1Y control | live API | `+44.1582%` |
| NONE benchmark | live API | no benchmark required; same TWR |

**No golden test asserting `7713.79%` was added.** Enshrining a known historically incomplete value
as a canonical fixture would contradict this audit. The audit scripts reproduce and document it
instead. Existing engine tests for zero denominator, TWR chaining, and flow semantics remain in
place and pass (see AZ).

---

## AZ. HOTFIX-02 Regression

- `pnpm test:performance`: **13 files / 99 tests PASS**.
- `pnpm test:performance-series`: **1 file / 22 tests PASS**.
- `pnpm test:performance-ui`: **6 files / 53 tests PASS**.
- App HOTFIX-02 + R15 targeted: **3 files / 12 tests PASS**.
- Live: CDI `95.1476%` (AVAILABLE, 1751 obs), IBOV `52.1803%` (AVAILABLE), NONE same TWR; XIRR
  `null` with `MISSING_EXTERNAL_FLOWS`; NONE series 86 points, `benchmark: null`.
- `pnpm typecheck`: **29/29 tasks, 0 errors**.

---

## BA. R15 Regression

- `pnpm test:market-data`: **48 files / 580 tests PASS**.
- `tests/app/app-23c-r4a-r15-foreign-performance-history-ux.test.tsx`: **7 tests PASS**.
- `tests/app/app-23c-r4a-r15-hotfix01-entrypoint.test.tsx`: **3 tests PASS**.
- Foreign performance history remains intact.

---

## BB. Fiscal Regression

- `pnpm test:tax-engine`: **78/79 files, 828/829 tests PASS**.
- Single failure: `tests/tax-engine/annual-tax-reporting-fuzz.test.ts` — a **wall-clock budget**
  assertion (`72,648 ms < 45,000 ms`) plus vitest worker timeouts under concurrent load. It is a
  performance/timing flake, not a correctness failure.
- Re-run in isolation: **PASS in 18.07 s** (< 45 s budget).
- No fiscal/tax source files were changed in this phase. No tax behavior was altered.

---

## BC. Owner Final Audit

Post-audit read-only counts:

| Invariant | Expected | Observed |
| --- | --- | --- |
| transactions | 172 | 172 |
| portfolio transactions | 157 | 157 |
| BRL transactions | 145 | 145 |
| USD transactions | 12 | 12 |
| fx_events | 0 | 0 |
| assets | 52 | 52 |
| migrations | 52/52 | 52/52 |
| market_quotes | ≈ 51,436 | 51,436 |
| benchmark_observations | ≈ 3,489 | 3,489 |

**Zero financial writes.** The audit is read-only.

---

## BD. Stable Installer Integrity

`release/0.4.0/Atlas_0.4.0_x64-setup.exe`

- Size: `44,117,123`
- SHA-256: `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` (unchanged)
- Last write: `2026-11-17T08:50:08-03:00`

Not touched.

---

## BE. Git Diff

- Tracked working tree: **clean** (`git status --short --untracked-files=no` empty).
- New audit-only artifacts (untracked before commit):
  - `APP_23D_R2_AUDIT01_INCEPTION_TWR_MATHEMATICAL_VALIDATION_REPORT.md`
  - `scripts/audit-inception-twr.ts`
  - `scripts/audit-inception-twr-detail.ts`
  - `scripts/audit-inception-twr-quotes.ts`
  - `scripts/audit-inception-twr-price-basis.ts`
  - `scripts/audit-inception-twr-scenarios.ts`
  - `scripts/audit-inception-twr-summary.ts`
  - `scripts/audit-inception-twr-range.ts`
  - `scripts/audit-inception-twr-tickers.ts`
- No production source, schema, migration, or financial data changed.
- `pnpm typecheck`: 29/29 (audit scripts are outside the package workspaces).

---

## BF. Commit

- Audit tooling commit: `60dd7a38a393a6fd2c6aeecd232fe1376e93c712` —
  `chore(audit): add read-only inception TWR validation scripts (APP-23D-R2-AUDIT-01)`.
- This report is committed immediately after; see `git log -1 --oneline` for the report commit.
- Local only; no push.

---

## BG. Push

**NOT_EXECUTED.**

---

## BH. Recommended Next Phase

**APP-23D-R2-AUDIT-01A / R3 — External Cash Flow & Corporate Action Reconciliation**

Scope recommendation (not started):

1. Record external deposits/withdrawals (or introduce a cash ledger) so TWR can neutralize capital.
2. Reconcile split/reverse-split corporate actions (IRBR3, SNAG11, and any others) with the quote
   basis; decide raw vs adjusted price policy and enforce it.
3. Add cost basis for the 2025 `TRANSFER_IN` assets (ITSA4, JHSF3, SAPR4).
4. Recompute inception TWR; then classify the inception window as `COMPLETE`, `PARTIAL`, or
   `UNAVAILABLE`.
5. UX: until (1)–(3) are resolved, present inception performance as partial/limited or unavailable,
   not as a precise canonical return.

Do **not** declare `APP_23D_R2_DOMESTIC_PERFORMANCE_DATA_FOUNDATION_VALIDATED` before this.

---

## BI. Final Verdict

**`APP_23D_R2_AUDIT01_TWR_MATHEMATICALLY_CORRECT_BUT_HISTORICALLY_INCOMPLETE`**

Rationale:

- The TWR is arithmetically correct for its inputs (exact independent reproduction).
- It is not economically defensible as a canonical time-weighted return: capital injections are
  unrecorded, corporate-action/quote bases are inconsistent, transfer-ins lack flows/cost, and 73/86
  monthly valuations are partial.
- The primary classification is `K. MULTIPLE_CAUSES` with `I. CASH_MODEL_LIMITATION` dominant,
  plus `F`/`G`/`D`/`B`.
- No algorithm bug; no patch in this phase.

`APP_23D_R2_DOMESTIC_PERFORMANCE_DATA_FOUNDATION_VALIDATED` is **not** declared.
