# APP-23D-R3A — Domestic Historical Evidence Workbench

**Project:** Project Atlas — `C:\Projetos\atlas-invest`
**Phase:** APP-23D-R3A
**Mode:** Read-only evidence workbench (no financial writes, no automatic correction)
**Base commit:** `23d226b04e9dafa1ff0131969e1d2026cc020271`
**Build ID:** `0.4.0+23d226b04e9d`
**Report generated:** `2026-11-25T12:30:00-03:00` (America/Sao_Paulo)
**Runtime:** Installed pilot `0.4.0+23d226b04e9d`, API `http://127.0.0.1:3001`, owner DB `atlas_local`
**Owner portfolio:** `00000000-0000-4000-8000-000000000002`

---

## A. Executive Summary

APP-23D-R3A turns the R3 methodological gaps into an operational, auditable, read-only
**“Pendências Históricas”** workbench. The Atlas now answers, per gap:

- which evidence is missing;
- which asset/event and interval are affected;
- which metrics and presets are impacted;
- what human document would resolve the gap.

The workbench consumes the R3 confidence service (no duplicate engine), derives deterministic gap
IDs, and exposes a **read-only** endpoint `GET /api/v1/portfolios/:portfolioId/performance/evidence-gaps`.
The Desktop entry point is a deep link from the R3 panel (`Ver pendências históricas`) into
`#/portfolio/evidence-gaps?gap=<traceId>`, which focuses the corresponding gap.

**Current owner result (installed pilot):** 14 open evidence gaps — 3 transfer-in gaps
(ITSA4/JHSF3/SAPR4), 2 corporate-action anomalies (IRBR3/SNAG11), 2 quote gaps (MALL11/MRFG3),
6 period coverage gaps, 1 portfolio-level missing-cash-flow gap and 1 unknown-opening-capital gap.
No `BLOCKING` gap; 5 `EVIDENCE_PENDING`; 7 affected assets; all 6 presets affected by at least one
gap. Every R3 TWR confidence reason traces to at least one workbench gap (`TRACEABILITY_OK`).

**Verdicts:**

- `APP_23D_R3A_HISTORICAL_EVIDENCE_WORKBENCH_IMPLEMENTED`
- `APP_23D_R3A_READY_FOR_HUMAN_RETEST`

`APP_23D_R3A_HISTORICAL_EVIDENCE_WORKBENCH_VALIDATED` is **pending the human retest**.

No failure code triggered: `APP_23D_R3A_ZERO_WRITE_VIOLATION`,
`APP_23D_R3A_UNAUTHORIZED_FINANCIAL_INFERENCE`,
`APP_23D_R3A_DUPLICATED_CONFIDENCE_LOGIC`, and
`APP_23D_R3A_CONFIDENCE_GAP_TRACEABILITY_FAILED` did **not** occur.

---

## B. Starting Baseline

Owner financial baseline before/after the phase (DB `atlas_local`, port 5434):

| Invariant | Expected | Observed |
| --- | ---: | ---: |
| transactions (total) | 172 | 172 |
| portfolio transactions | 157 | 157 |
| BRL transactions | 145 | 145 |
| USD transactions | 12 | 12 |
| fx_events | 0 | 0 |
| assets | 52 | 52 |
| migrations | 52/52 | 52/52 |
| market_quotes | ≈ 51,436 | 51,479 |
| benchmark_observations | ≈ 3,489 | 3,489 |

`market_quotes` moved +43 from the pilot’s normal public EOD quote ingestion. The **owner financial
tables are exactly unchanged**, so `APP_23D_R3A_OWNER_BASELINE_MISMATCH` is **not** triggered: the
workbench endpoint is read-only and did not write any owner financial data. Public market data is
outside the owner-write invariant.

---

## C. R3 Confidence Inputs

R3A consumes the R3 read models and the R3 confidence service:

- `PerformanceConfidenceService.derive(...)` per preset;
- `twrConfidence`, `openingConfidence`, `seriesConfidence`;
- the structured gap category/severity/evidence-date/impacts data.

No confidence rule was reimplemented. R3A only **aggregates and presents** the already-derived gaps.

---

## D. Workbench Scope

In scope:

- operational inspection of the R3 evidence gaps;
- deterministic gap identity and traceability;
- evidence present/missing lists;
- recommended human action;
- affected assets, metrics and presets;
- filters, grouping, sorting and detail UI;
- read-only API and Desktop page.

Out of scope (not implemented):

- importing documents or files;
- creating/correcting any transaction, transfer, corporate action, cost, position or quote;
- “fix automatically”;
- persisted gap/action tables;
- owner confirmation writes.

---

## E. Gap Taxonomy Reuse

The workbench reuses the R3 categories exactly:

`MISSING_EXTERNAL_CASH_FLOWS`, `INCOMPLETE_OPENING_POSITION_HISTORY`,
`TRANSFER_IN_COST_INCOMPLETE`, `CORPORATE_ACTION_GAP`, `QUOTE_DISCONTINUITY`,
`PARTIAL_VALUATION_COVERAGE`, `MISSING_QUOTE_HISTORY`, `UNKNOWN_OPENING_CAPITAL`, `OTHER`.

`INCOMPLETE_OPENING_POSITION_HISTORY` is normalized to `TRANSFER_IN_COST_INCOMPLETE` **only** when
every affected opening asset is a known transfer-in asset; otherwise it remains its own category.
The workbench’s source trace IDs retain both the original and normalized fingerprints, so R3 deep
links still resolve.

---

## F. Gap Identity

Every workbench gap has a deterministic `id` in the form `evg_<16 hex>` and a `traceIds` list. The
ID is **not** a random UUID. The same underlying evidence issue keeps the same ID across refreshes
and presets.

---

## G. Deterministic Fingerprinting

Canonical input:

```text
code | scope | sorted(affectedAssetIds) | [evidenceFromDate | evidenceToDate]
```

- `ASSET` and `PORTFOLIO` gaps ignore the selected period (identity is the issue/asset).
- `PERIOD` gaps include the evidence interval (e.g. per-preset valuation coverage).
- SHA-256 is truncated to 16 hex chars.
- Changing the asset, category, scope or a period interval produces a different ID; the same input
  produces the same ID.

---

## H. Gap Status Model

Operational statuses: `OPEN`, `EVIDENCE_PENDING`, `EVIDENCE_AVAILABLE`, `RESOLVED`.

R3A derives only:

- `OPEN` — cash-flow, unknown opening capital, missing quotes, partial coverage;
- `EVIDENCE_PENDING` — transfer-in cost, corporate-action notice, quote discontinuity.

`EVIDENCE_AVAILABLE` and `RESOLVED` are **not** assigned in R3A: no document has been ingested and no
gap is auto-resolved because a later quote appeared.

---

## I. Gap Scope Model

`PORTFOLIO`, `ASSET`, `TRANSACTION`, `PERIOD`.

- `MISSING_EXTERNAL_CASH_FLOWS`, `UNKNOWN_OPENING_CAPITAL` → `PORTFOLIO`.
- Transfer-in and per-asset quote/corporate-action gaps → `ASSET`.
- `PARTIAL_VALUATION_COVERAGE` → `PERIOD`.
- `TRANSACTION` is reserved for future per-transfer records; the current aggregation is per asset.

---

## J. Evidence Model

Each gap exposes `evidencePresent[]` and `evidenceMissing[]` of
`{ type, labelKey }` items, with types:
`TRANSACTION`, `TRANSFER_RECORD`, `BROKER_STATEMENT`, `TRADE_CONFIRMATION`,
`CORPORATE_ACTION_NOTICE`, `CASH_STATEMENT`, `MARKET_QUOTE`, `OWNER_CONFIRMATION`, `OTHER`.

The API returns technical enums/keys; `@atlas/ui` maps them to Portuguese. No file upload exists in
R3A.

---

## K. Missing Cash-Flow Gap

- Category: `MISSING_EXTERNAL_CASH_FLOWS`; scope `PORTFOLIO`; status `OPEN`.
- Owner gap: from `2019-11-28`, ongoing; affects `3M`, `6M`, `YTD`, `1Y`, `INCEPTION` (not `1M`,
  which has no in-period capital movements).
- Impact: TWR, XIRR, historical series.
- Evidence present: ledger transactions.
- Evidence missing: bank/cash statements, broker cash history.
- Recommended action: obtain bank statements, transfers to the broker and the broker cash history.

---

## L. Transfer-In Gaps

Three per-asset gaps (grouping equivalent to “3 incomplete transfer gaps”):

| Asset | Interval | Status | Presets | Missing evidence |
| --- | --- | --- | --- | --- |
| `ITSA4` | 2025-12-31 | `EVIDENCE_PENDING` | all 6 | broker statement, trade confirmation |
| `JHSF3` | 2025-12-31 | `EVIDENCE_PENDING` | all 6 | broker statement, trade confirmation |
| `SAPR4` | 2025-12-31 | `EVIDENCE_PENDING` | all 6 | broker statement, trade confirmation |

Impact: TWR, historical series, initial position and cost. Evidence present: the transfer record.

---

## M. Corporate-Action Anomaly Gaps

Two generic gaps (no ticker-specific logic in the engine, no inferred ratio):

| Asset | Evidence interval | Status | Missing evidence |
| --- | --- | --- | --- |
| `IRBR3` | 2020-10-29 → 2022-09-02 | `EVIDENCE_PENDING` | corporate-action notice |
| `SNAG11` | 2022-09-14 → 2023-01-13 | `EVIDENCE_PENDING` | corporate-action notice |

Impact: TWR, historical series, initial position, price continuity. The UI never states a split
ratio or event type; it says “Possível evento societário não documentado”.

---

## N. Quote Gaps

Two per-asset gaps:

| Asset | Interval | Status | Missing evidence |
| --- | --- | --- | --- |
| `MALL11` | 2025-11-25 → 2026-10-25 | `OPEN` | official quote history |
| `MRFG3` | 2025-11-25 → 2026-10-25 | `OPEN` | official quote history |

These are **separate** from corporate-action gaps and are labelled as quote-coverage gaps, not as
suspected corporate actions.

---

## O. Period Impact Mapping

`affectedPresets` is derived from the per-preset R3 derivations, not hardcoded:

- cash flow: `3M`, `6M`, `YTD`, `1Y`, `INCEPTION`;
- transfer-in: all six presets;
- corporate actions: all six presets (held at opening and/or in-period);
- quote gaps: `1M`, `3M`, `6M`, `YTD`, `1Y`;
- unknown opening capital: `INCEPTION`;
- valuation coverage: one gap per preset with its own period interval.

---

## P. Performance Traceability

Every R3 `twrConfidence` gap carries `id` and `traceIds`. Multi-asset gaps expose one trace ID per
asset. The workbench aggregation preserves both normalized and source fingerprints. The R3 panel
deep link uses the first trace ID; the workbench matches `id` **or** `traceIds.includes(focused)`.

Live probe: 14 workbench gaps / 17 trace IDs; `TRACEABILITY_OK` across `1M`, `3M`, `6M`, `YTD`,
`1Y`, `INCEPTION`.

---

## Q. API Design

`GET /api/v1/portfolios/:portfolioId/performance/evidence-gaps`

Response (envelope `{ data }`):

```json
{
  "portfolioId": "…",
  "summary": {
    "open": 14,
    "blocking": 0,
    "warning": 14,
    "info": 0,
    "evidencePending": 5,
    "affectedAssets": 7,
    "affectedPeriods": 6
  },
  "gaps": [
    {
      "id": "evg_…",
      "traceIds": ["evg_…"],
      "scope": "ASSET",
      "code": "TRANSFER_IN_COST_INCOMPLETE",
      "severity": "WARNING",
      "status": "EVIDENCE_PENDING",
      "titleKey": "…",
      "descriptionKey": "…",
      "recommendedActionKey": "…",
      "fromDate": "2025-12-31",
      "toDate": "2025-12-31",
      "ongoing": false,
      "affectedAssetIds": ["…"],
      "affectedTickers": ["ITSA4"],
      "impactedMetrics": ["TWR", "SERIES", "INITIAL_POSITION", "COST"],
      "affectedPresets": ["1M", "3M", "6M", "YTD", "1Y", "INCEPTION"],
      "evidencePresent": [{ "type": "TRANSFER_RECORD", "labelKey": "EVIDENCE.TRANSFER_RECORD" }],
      "evidenceMissing": [
        { "type": "BROKER_STATEMENT", "labelKey": "EVIDENCE.BROKER_STATEMENT" },
        { "type": "TRADE_CONFIRMATION", "labelKey": "EVIDENCE.TRADE_CONFIRMATION" }
      ]
    }
  ]
}
```

The endpoint is read-only, derived, and performs **zero database writes**.

---

## R. Authorization

- Global `JwtAuthGuard`: unauthenticated request → **401** (`AUTH.UNAUTHORIZED`).
- Portfolio ownership is checked in the use-case; inaccessible/missing portfolios → **404**
  (`PORTFOLIO.NOT_FOUND`), anti-enumeration (never 403).
- Live verification: no-auth → 401; random portfolio UUID with local bypass → 404.

---

## S. Zero-Write Proof

The endpoint performs only reads (`findById`, `findByPortfolioId`, `findByIds`, quote reads,
replay). Post-phase owner audit: **172 / 157 / 145 / 12 / 0 / 52 / 52**; `benchmark_observations`
3,489. No transaction, fx event, asset, position, cost, quote or migration write was performed by
the workbench. `market_quotes` 51,479 reflects normal pilot ingestion, not the endpoint.

---

## T. Summary KPIs

- Gaps abertos: **14**
- Bloqueantes: **0**
- Atenção: **14**
- Evidência pendente: **5**
- Ativos afetados: **7** (ITSA4, JHSF3, SAPR4, IRBR3, SNAG11, MALL11, MRFG3)
- Períodos afetados: **6**

---

## U. Filters

`Todos`, `Aportes/Caixa`, `Transferências`, `Eventos societários`, `Cotações`.
Filtering is client-side over the already-derived gap list; no duplicate server filtering engine.

---

## V. Sorting

Default: severity (`BLOCKING` → `WARNING` → `INFO`), then most recent date, then deterministic ID.
The same order is applied after filters/grouping.

---

## W. Gap Detail UX

Each gap card shows title, status badge, severity badge, scope/interval, affected tickers, affected
presets, impacted metrics and a read-only expandable panel. The panel contains the description,
evidence present, evidence missing, recommended action and the note that no financial event is
changed automatically.

---

## X. Evidence Present UX

Human-readable Portuguese labels (e.g. “Registro de transferência de custódia”, “Transações do
livro-razão”, “Histórico de cotações”). Empty lists say “Nenhuma evidência registrada.”

---

## Y. Evidence Missing UX

Human-readable Portuguese labels (e.g. “Nota/posição da corretora”, “Confirmação de negociação”,
“Comunicado/nota de evento societário”, “Extrato bancário / transferências”, “Histórico oficial de
cotações”). Empty lists say “Nenhuma pendência documental identificada.”

---

## Z. Recommended Action UX

Concrete, factual actions such as “Procure extratos bancários, transferências para a corretora e o
histórico de caixa da corretora.”, “Localize o comprovante da transferência de custódia e a
nota/posição da corretora anterior…”, “Localize o comunicado ou a nota de evento societário…”.
No action mutates data.

---

## AA. Navigation from R3

- The R3 “Por que esta rentabilidade é parcial?” panel includes `Ver pendências históricas`.
- The link is `#/portfolio/evidence-gaps?gap=<traceId>` (HashRouter), using the first gap’s trace ID.
- The workbench route reads `?gap=` and expands/highlights the matching gap (`id` or `traceIds`).
- The page has a 44 px `← Carteira` back link; the sidebar keeps Carteira active.

---

## AB. Empty State

If no gaps exist: “Nenhuma pendência histórica material identificada.” with a factual explanation.
Filtered-empty: “Nenhuma pendência neste filtro.”

---

## AC. Portfolio-Level Gap Test

`tests/performance/app-23d-r3a-evidence-gaps.test.ts` asserts one `PORTFOLIO` cash-flow gap, `OPEN`,
`XIRR` in `impactedMetrics`, and preset linkage excluding `1M`. **PASS.**

---

## AD. Transfer-In Test

Asserts three per-asset transfer gaps (grouping equivalent), `EVIDENCE_PENDING`, single ticker per
gap, broker-statement/trade-confirmation evidence missing, all affected presets. **PASS.**

---

## AE. Corporate-Action Test

Asserts two generic corporate-action gaps (IRBR3/SNAG11), corporate-action-notice missing, price
continuity impact, and no inferred split/ratio in the copy. **PASS.**

---

## AF. Quote-Gap Test

Asserts quote gaps are separate from corporate-action gaps and carry official-quote-history missing
evidence. **PASS.**

---

## AG. Fingerprint Test

Asserts same input → same ID; different asset or period interval → different ID; period-scoped gaps
include dates; asset-scoped gaps ignore the selected period. **PASS.**

---

## AH. Period Linkage Test

Asserts period-scoped coverage gaps remain distinct per preset and the cash gap does not affect `1M`.
**PASS.**

---

## AI. Unrelated Gap Test

Asserts an old anomaly on an asset not held at opening and outside the period is excluded by the R3
model and produces no workbench gap. **PASS.**

---

## AJ. R3 Traceability Test

Synthetic test and live probe: every R3 `twrConfidence` gap trace ID resolves to a workbench gap.
Live: 14 gaps / 17 trace IDs; `TRACEABILITY_OK`. **PASS.**

---

## AK. Authorization Tests

- Use-case unit tests: missing portfolio and wrong-owner portfolio → `NotFoundException` (404
  semantics).
- Live: unauthenticated → **401**; random portfolio → **404**.
- No `403` path.

---

## AL. Desktop Tests

`tests/app/app-23d-r3a-workbench.test.tsx`: empty state, populated KPIs/filters/grouped cards,
sorting (blocking first), focused gap details (evidence present/missing/action), loading, error with
retry, and no raw enum/write-action leakage. **PASS (5 tests).**
`tests/ui/portfolio-performance-evidence-gaps.test.ts`: copy, filters, sorting, grouping, no enum
leakage. **PASS (5 tests).**

---

## AM. Performance Timing

Installed pilot, owner DB:

- `GET /evidence-gaps`: **2,413 ms** cold, **4 ms** cached (60 s read-only response cache).
- `GET /performance` presets after warm-up: 369–831 ms.
- The endpoint reuses the R3 confidence service, its single-flight anomaly cache and the batched
  valuation builder. It does not call the performance series endpoint.

---

## AN. R3 Regression

- `pnpm test:performance`: **15 files / 124 tests PASS** (includes R3 + R3A).
- `pnpm test:performance-ui`: **8 files / 63 tests PASS**.
- `pnpm test:performance-series`: **1 file / 22 tests PASS**.
- R3 confidence statuses/TWR values unchanged (live presets still `PARTIAL`, 1Y `+43,7978%`,
  Início `+7.700,2410%`).

---

## AO. HOTFIX-02 Regression

- App targeted HOTFIX-02 + R15: **3 files / 12 tests PASS**.
- `Nenhum` still keeps the portfolio series; CDI/IBOV unchanged; XIRR reason visible.

---

## AP. R15 Regression

- `pnpm test:market-data`: **48 files / 580 tests PASS**.
- R15 entrypoint (3) and foreign performance history UX (7) PASS.
- Foreign historical surface untouched.

---

## AQ. Fiscal Regression

- `pnpm test:tax-engine`: **79 files / 829 tests PASS**.
- No fiscal/tax source files changed; no tax behavior altered.

---

## AR. Typecheck

`pnpm typecheck`: **29/29 tasks successful, 0 errors**.

---

## AS. Build

- `pnpm desktop:build` succeeded.
- Build ID: **`0.4.0+23d226b04e9d`**.
- API bundle: `9,835,198` bytes, SHA-256
  `1A0C4D78EDFC3556AAE7EA0640F9CC7C4B52EB78D5EDF43B16C36A430701050E`.
- Frontend chunk `index-QHzqHBey.js` (969,452 bytes) contains `Pendências Históricas`,
  `Ver pendências históricas`, `Evidência faltante`, `Evidência existente`,
  `Pendência informativa e somente leitura`, `Nenhuma pendência histórica material identificada`,
  `evidence-gap-card`, `evidence-filters`, `view-evidence-gaps`.
- Installer: `44,228,232` bytes, SHA-256
  `527B6909B0ACC059FD439C9B80F499D803EA4152DEEEC469242ADAF7F6AE7CDA`.

---

## AT. Pilot Reinstall

- Silent reinstall (`/S`) exited `0`; pilot relaunched.
- Installed manifest `buildId: 0.4.0+23d226b04e9d`.
- Installed runtime bundle: `9,835,198` bytes, SHA-256
  `1A0C4D78EDFC3556AAE7EA0640F9CC7C4B52EB78D5EDF43B16C36A430701050E` (identical to the build).
- Installed `atlas-app.exe`: `12,107,264` bytes, SHA-256
  `5E679C491869D7DBD51A88590638D9A43101C724D0CC6FA7549B3E6F5640BFF5`; embeds `23d226b04e9d`.

---

## AU. Runtime Health

- `/health`: `status: ok`.
- `/ready`: `database: connected`, migrations `applied 52 / expected 52`, `up_to_date`.

---

## AV. Owner Final Audit

Post-phase read-only counts: `172 / 157 / 145 / 12 / 0 / 52 / 52`; `market_quotes 51,479`;
`benchmark_observations 3,489`. Owner financial tables unchanged; no workbench writes.

---

## AW. Stable Installer Integrity

`release/0.4.0/Atlas_0.4.0_x64-setup.exe` was **not** touched:

- Size: `44,117,123`
- SHA-256: `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898`

---

## AX. Git Diff

Source commit `23d226b` includes:

- API: pure evidence-gap model, read models, use-case, controller route, R3 gap evidence dates and
  trace IDs, single-flight anomaly cache;
- UI: evidence-gap view model, workbench component, portfolio route, R3 deep link, types/hooks/API;
- tests: 12 aggregator/traceability + 5 UI view-model + 5 workbench UI;
- scripts: evidence-gaps probe, traceability probe, local API launcher persisted-provider fix.

No migration, schema, ledger, quote, benchmark or owner financial write. Unrelated untracked
artifacts were not committed.

---

## AY. Commit

- Source: `23d226b04e9dafa1ff0131969e1d2026cc020271` —
  `feat(performance): add read-only historical evidence workbench (APP-23D-R3A)`.
- This report is committed immediately after; see `git log -1 --oneline` for the report commit.
- Local only.

---

## AZ. Push

**NOT_EXECUTED.**

---

## BA. Human Retest Instructions

1. Open the reinstalled pilot (`0.4.0+23d226b04e9d`).
2. Go to `Carteira → Rentabilidade`.
3. Expand `Por que esta rentabilidade é parcial?`.
4. Click `Ver pendências históricas`.
5. Confirm the workbench opens (Pendências Históricas).
6. Confirm the portfolio-level cash gap.
7. Confirm the three transfer gaps (ITSA4/JHSF3/SAPR4).
8. Confirm the IRBR3/SNAG11 anomaly gaps.
9. Test filters (`Todos`, `Aportes/Caixa`, `Transferências`, `Eventos societários`, `Cotações`)
   and grouping (`Categoria`, `Ativo`, `Severidade`).
10. Expand an individual gap; confirm evidence present, evidence missing and recommended action.
11. Confirm there is **no** write/fix/upload button.
12. Return to Rentabilidade; confirm R3 badges are unchanged.
13. Confirm the international R15 section remains visible.

Expected: the user should understand “Este número está parcial porque faltam estas evidências
específicas”, not merely “há um problema”.

---

## BB. Recommended Follow-Up

Select one evidence stream at a time (do not implement in R3A):

- **R3B** — Domestic Transfer-In Evidence & Cost Reconstruction.
- **R3C** — Domestic Corporate Action Reconciliation.
- **R3D** — External Cash Flow Evidence & XIRR Readiness.

---

## BC. Final Verdict

**`APP_23D_R3A_HISTORICAL_EVIDENCE_WORKBENCH_IMPLEMENTED`**
**`APP_23D_R3A_READY_FOR_HUMAN_RETEST`**

`APP_23D_R3A_HISTORICAL_EVIDENCE_WORKBENCH_VALIDATED` is **pending the human retest**.

No failure code was triggered:

- `APP_23D_R3A_ZERO_WRITE_VIOLATION` — not triggered (owner financial tables exact; zero workbench
  writes).
- `APP_23D_R3A_UNAUTHORIZED_FINANCIAL_INFERENCE` — not triggered (no split ratio, cost, flow or
  event is inferred).
- `APP_23D_R3A_DUPLICATED_CONFIDENCE_LOGIC` — not triggered (R3 service consumed; no second engine).
- `APP_23D_R3A_CONFIDENCE_GAP_TRACEABILITY_FAILED` — not triggered (`TRACEABILITY_OK`; every R3
  TWR reason maps to a workbench gap).

The Atlas now turns methodological gaps into operational, auditable historical pendencies — without
altering any real financial event.
