# PROJECT ATLAS — APP-23D-R3B-R1
# TRANSFER_IN COST RECONSTRUCTION PREVIEW — ZERO-WRITE, HUMAN-GATED, EVIDENCE-AWARE

- **Phase:** `APP-23D-R3B-R1 — TRANSFER_IN COST RECONSTRUCTION PREVIEW`
- **Mode:** Strictly read-only / zero-write evidence-aware projection. No persistence.
- **Base commit:** `4c1e5e6f42fa9e4b6045d1b7f2514198ad57ad16`
- **Build ID:** `0.4.0+4c1e5e6f42fa`
- **Runtime:** Installed pilot `0.4.0+4c1e5e6f42fa`, API `http://127.0.0.1:3001`, owner DB `atlas_local` (port 5434)
- **Owner portfolio:** `00000000-0000-4000-8000-000000000002`
- **Report generated:** `2026-11-25T18:58:00-03:00` (America/Sao_Paulo)

**Verdicts:**

- `APP_23D_R3B_R1_TRANSFER_IN_COST_PREVIEW_IMPLEMENTED`
- `APP_23D_R3B_R1_ZERO_WRITE_PREVIEW_VALIDATED`
- `APP_23D_R3B_R1_READY_FOR_HUMAN_RETEST`

`APP_23D_R3B_R1_TRANSFER_IN_COST_PREVIEW_VALIDATED` is **pending the human retest**.

No failure code was triggered:

- `APP_23D_R3B_R1_ZERO_WRITE_VIOLATION` — not triggered.
- `APP_23D_R3B_R1_EVIDENCE_STRENGTH_ESCALATION` — not triggered.
- `APP_23D_R3B_R1_UNAUTHORIZED_QUANTITY_CHANGE` — not triggered.
- `APP_23D_R3B_R1_UNAUTHORIZED_MARKET_VALUE_CHANGE` — not triggered.
- `APP_23D_R3B_R1_FALSE_CONFIDENCE_COMPLETION` — not triggered.
- `APP_23D_R3B_R1_PREMATURE_PERSISTENCE_ACTION` — not triggered.

---

## A. Executive Summary

APP-23D-R3B-R1 answers the exact counterfactual:

> “Se estes custos declarados fossem reconhecidos, o que exatamente mudaria?”

The Atlas can now generate, per domestic `TRANSFER_IN`, a deterministic, mathematically precise,
strictly read-only preview using **only** the existing owner-declared evidence
(`OWNER_DECLARATION_ONLY`). The primary document remains absent and the evidence strength was
**not** escalated.

The preview reuses the real Portfolio Engine transfer-pair/cost-carry semantics. It creates an
**in-memory** source lot at the transfer date, pairs it with the existing transfer-in, replays the
full ledger, and lets the canonical engine consume cost through the 2026 sales. No original
transaction, evidence row, position, quote, benchmark or fiscal datum is changed.

### Current vs projected (owner data)

| Asset | Current qty | Current cost | Projected remaining cost | Projected avg | Cost consumed by sales | Projected realized gain | Market value | Projected unrealized |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| ITSA4 | `1000.54` | `—` (INCOMPLETE) | `8084.3632` | `8.08` | `1616` | `1604` | `13057.047` | `4972.6838` |
| JHSF3 | `400` | `—` (INCOMPLETE) | `2992` | `7.48` | `1496` | `1148` | `3884` | `892` |
| SAPR4 | `2500` | `—` (INCOMPLETE) | `8675` | `3.47` | `2776` | `3664` | `16800` | `8125` |

All quantities and market values are invariant. The market value uses the current persisted EOD
quote snapshot (`2026-11-25`): ITSA4 `13.05`, JHSF3 `9.71`, SAPR4 `6.72`.

### Confidence result

For each preview:

- only the **selected asset’s** transfer gap is projected as resolvable;
- **13 other gaps remain** (the other two transfers, 5 coverage gaps, 2 quote gaps, 2 corporate
  actions, missing external cash flows and unknown opening capital);
- **TWR stays PARTIAL** — before and projected;
- asset cost confidence goes `INCOMPLETE → KNOWN`;
- portfolio cost confidence stays `PARTIAL`;
- the R3A gap remains `EVIDENCE_PENDING`;
- all six presets remain `PARTIAL`;
- no “rentabilidade ficará confiável” claim is made.

The feature is delivered as:

- pure preview engine/fingerprint in
  `apps/api/src/application/performance/performance-transfer-cost-preview.ts`;
- read-only use-case in `get-transfer-cost-preview.use-case.ts`;
- `POST /api/v1/portfolios/:portfolioId/performance/transfer-evidence/:gapId/preview`
  (HTTP 200, no persistence);
- desktop preview section/button **“Pré-visualizar reconstrução”**;
- mandatory owner/declaration/primary-document/no-write disclosures;
- no apply/confirm/save/correct/update-ledger action.

---

## B. Starting Baseline

Owner financial baseline (DB `atlas_local`, port 5434), before and after the phase:

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| `transactions` | 172 | 172 | 0 |
| portfolio transactions | 157 | 157 | 0 |
| BRL transactions | 145 | 145 | 0 |
| USD transactions | 12 | 12 | 0 |
| `fx_events` | 0 | 0 | 0 |
| `assets` | 52 | 52 | 0 |
| migrations | 52/52 | 52/52 | 0 |
| `cost_basis_evidence` | 14 | 14 | 0 |
| `annual_opening_position_inputs` | 0 | 0 | 0 |

Public data, separated from owner writes:

| Metric | At start | At end | Note |
|---|---:|---:|---|
| `market_quotes` | 51,486 | 51,486 | +7 vs R3A baseline; natural public EOD ingestion |
| `benchmark_observations` | 3,489 | 3,489 | unchanged |

The baseline script prints `BASELINE_MISMATCH` only because its fixed public-quote expectation
predates the last public ingestion. Every owner financial count is exact and unchanged.

---

## C. Target Transfer Inventory

| Asset | Transaction ID | Asset ID | Quantity | Trade date | Gap ID |
|---|---|---|---:|---|---|
| ITSA4 | `a994483b-f884-4d17-86cf-4e9b58b2038e` | `45fdffad-c00e-4ee0-a35f-447cac367a9d` | `1200.54` | `2025-12-31` | `evg_3e4ae2299545c8e8` |
| JHSF3 | `04dd37d7-d41a-46c5-800b-314a4a690bbb` | `531dfa89-6af2-4b82-b58a-c40846293e21` | `600` | `2025-12-31` | `evg_18dd36c3338af58a` |
| SAPR4 | `aa9fae27-92e3-4503-a0af-bd900843d396` | `b7b2c97c-d98d-46c0-a8a7-f612e9afec6e` | `3300` | `2025-12-31` | `evg_9eaacd8823145051` |

All three are BRL/STOCK/BVMF, account `00000000-0000-4000-8000-000000000005`
(Custódia Principal), institution `B3 / Corretora Principal`, source/provider `B3`,
`settlementDate = null`, `unitPrice/amount/fees/taxes = null`, `transferGroupId = null`.
The 2026 sales are:

| Asset | Sale ID | Date | Quantity | Unit price |
|---|---|---|---:|---:|
| ITSA4 | `b5097c50-7040-4b9f-963a-543b9ed4164b` | `2026-10-08` | `200` | `16.10` |
| JHSF3 | `ef2b73f4-5014-4aaf-bdab-bc0fa4c05cc8` | `2026-10-08` | `200` | `13.22` |
| SAPR4 | `7792187f-6be5-4d69-8d69-7e473ff15fb8` | `2026-10-07` | `800` | `8.05` |

No other domestic `TRANSFER_IN` exists in this portfolio.

---

## D. Evidence Strength

The preview uses exactly the R3B VERIFIED evidence for each transfer:

- `source = MANUAL_CONFIRMED`
- `evidenceType = BROKERAGE_NOTE`
- `sourceReference = app` / `app xp`
- no document hash/file reference
- owner-confirmed on `2026-11-18`/`2026-11-19`

Canonical strength remains **`OWNER_DECLARATION_ONLY`**. The internal `VERIFIED` status is a
record status, **not** documentary primary proof. The preview response separates:

- `evidence.strength = OWNER_DECLARATION_ONLY`
- `evidence.internalStatus = VERIFIED`
- `evidence.documentaryStatus = PRIMARY_DOCUMENT_ABSENT`

The external XP 2025 position report (quantity/institution only, no acquisition cost/date) is
not ingested and does not elevate the strength. No evidence row was created, edited or
superseded.

---

## E. Preview Architecture

```text
R3B transfer evidence (VERIFIED owner-declared)
        +
R3A confidence gaps (read-only)
        +
current quote snapshot (read-only)
        ↓
pure preview engine (in-memory projected ledger + fingerprint)
        ↓
PortfolioReplayEngine (canonical replay; before and projected)
        ↓
valuation engine (same quote; before/after market value)
        ↓
read-only response + desktop preview
        ↓
NOTHING IS PERSISTED
```

Components:

- `performance-transfer-cost-preview.ts` — pure ledger builder, cost conservation,
  confidence projection, response model, deterministic SHA-256 fingerprint.
- `get-transfer-cost-preview.use-case.ts` — reads R3B evidence, R3A gaps, transactions and one
  persisted quote; runs before/projected replays; calls the valuation engine; returns the
  read model.
- `POST .../transfer-evidence/:gapId/preview` — read-only endpoint, HTTP 200.
- `TransferCostPreviewSection` / `TransferCostPreviewView` — desktop disclosure and
  before/after UI; no mutation action.
- R3A workbench link and R3B transfer detail remain unchanged.

No new migration, table, column, queue or background job was created.

---

## F. Reconstruction Model Decision

**Chosen model: `HISTORICAL_ACQUISITION_RECONSTRUCTION_EVENT` (Model C).**

For the preview only, the engine materializes:

1. one synthetic source-account `BUY` per verified evidence lot;
2. one synthetic `TRANSFER_OUT` of the full transferred quantity;
3. a copy of the existing `TRANSFER_IN` carrying a preview-only `transferGroupId`.

The canonical engine then matches the transfer pair and carries the declared cost into the
destination. The existing 2026 sales consume cost through the engine’s proportional average-cost
rule. The original transfer row is never edited.

Why this model:

- it reuses the **real** transfer cost-carry and sale-consumption semantics;
- it preserves the evidence lot structure (ITSA4 3 lots, JHSF3 2, SAPR4 2);
- it does not require a new transaction type or a direct cost mutation;
- it can later be persisted as an append-only reconstruction/source-lot event under an explicit
  policy.

Alternatives rejected for this phase:

- **A — direct append-only cost correction**: would bypass the canonical pair/carry path and
  require a new event/contract.
- **B — metadata enrichment recognized by replay**: the engine does not currently consume
  evidence metadata for unmatched transfers; it would require a replay/domain change.
- **D — other existing model**: no equivalent cost-correction model exists in the 16-type
  ledger.

The synthetic source lot is created at the **transfer date** (`2025-12-31`), not backdated to
`2018-10-10`. The declared acquisition date remains metadata in the preview; no historical
portfolio position is fabricated before the custody event.

**No persistence model is chosen or implemented in this phase.**

---

## G. Immutable Ledger Principle

- The original `TRANSFER_IN` remains `UNMATCHED_IN` in the real ledger.
- The preview uses a copied transaction object with a preview-only group id; the original is not
  mutated.
- The synthetic source account and transactions exist only in the in-memory replay array.
- The synthetic source account ends the transfer date with zero quantity; the consolidated
  portfolio quantity is unchanged.
- No transaction, evidence row, position, valuation, quote, benchmark or fiscal row is written.
- A future persistence must be append-only and explicit; no in-place correction is proposed.

---

## H. Replay Contract

The projected ledger is replayed with the canonical
`(tradeDate ASC, createdAt ASC, id ASC)` order:

1. source lot `BUY`(s) on `2025-12-31` (preview-only account);
2. source `TRANSFER_OUT` on `2025-12-31` (same group);
3. existing `TRANSFER_IN` copy on `2025-12-31` (same group, original ID);
4. real 2026 `SELL`s.

Observed projected audit:

- `AppliedTransfer.status`: `MATCHED`
- `carriedCost`: declared historical cost (`9700.3632` / `4488` / `11451`)
- destination `costBasisStatus`: `KNOWN`
- source account: zero quantity after transfer-out (empty and not exposed)
- no realized disposal, income or cash flow is emitted by the transfer
- 2026 sales produce `RealizedDisposal` with `KNOWN` cost basis and projected gain

---

## I. ITSA4 Current State

| Field | Value |
|---|---|
| Transfer quantity | `1200.54` |
| Current quantity | `1000.54` |
| Current ledger total cost | `null` |
| Current ledger average cost | `null` |
| Cost basis status | `INCOMPLETE` |
| Applied transfer | `UNMATCHED_IN` |
| Current sale | `200` @ `16.10` on `2026-10-08` |
| Current sale status | `INCOMPLETE` (no cost/gain) |
| Current market value | `13057.047` BRL |
| Current quote | `13.05` BRL, BRAPI EOD, `2026-11-25` |
| Current unrealized | `null` |
| Transfer gap | `evg_3e4ae2299545c8e8` (`EVIDENCE_PENDING`) |
| Affected presets | `1M`, `3M`, `6M`, `YTD`, `1Y`, `INCEPTION` |

---

## J. ITSA4 Projected State

| Field | Projected |
|---|---|
| Quantity | `1000.54` (unchanged) |
| Declared historical cost | `9700.3632` |
| Declared unit cost | `8.08` |
| Cost carried at transfer | `9700.3632` |
| Cost consumed by the 2026 sale | `1616` |
| Remaining cost | `8084.3632` |
| Projected average cost | `8.08` |
| Cost basis status | `KNOWN` |
| Applied transfer | `MATCHED` |
| Projected realized cost removed | `1616` |
| Projected realized gain | `1604` |
| Projected realized return | `99.25742574257425742574257425742574257426%` |
| Market value | `13057.047` (unchanged) |
| Projected unrealized | `4972.6838` |
| Projected unrealized % | `61.51000000000000000000000000000000000000%` |
| Cost conservation | `1616 + 8084.3632 = 9700.3632` |
| Quantity invariant | `true` |
| Market value invariant | `true` |
| Persistence allowed | `false` |

---

## K. JHSF3 Current State

| Field | Value |
|---|---|
| Transfer quantity | `600` |
| Current quantity | `400` |
| Current ledger total cost | `null` |
| Current ledger average cost | `null` |
| Cost basis status | `INCOMPLETE` |
| Applied transfer | `UNMATCHED_IN` |
| Current sale | `200` @ `13.22` on `2026-10-08` |
| Current sale status | `INCOMPLETE` |
| Current market value | `3884` BRL |
| Current quote | `9.71` BRL, BRAPI EOD, `2026-11-25` |
| Current unrealized | `null` |
| Transfer gap | `evg_18dd36c3338af58a` (`EVIDENCE_PENDING`) |
| Affected presets | all six |

---

## L. JHSF3 Projected State

| Field | Projected |
|---|---|
| Quantity | `400` (unchanged) |
| Declared historical cost | `4488` |
| Declared unit cost | `7.48` |
| Cost carried at transfer | `4488` |
| Cost consumed by the 2026 sale | `1496` |
| Remaining cost | `2992` |
| Projected average cost | `7.48` |
| Cost basis status | `KNOWN` |
| Applied transfer | `MATCHED` |
| Projected realized gain | `1148` |
| Projected realized return | `76.73796791443850267379679144385026737968%` |
| Market value | `3884` (unchanged) |
| Projected unrealized | `892` |
| Projected unrealized % | about `29.81%` |
| Cost conservation | `1496 + 2992 = 4488` |
| Quantity/market invariants | `true` / `true` |
| Persistence allowed | `false` |

---

## M. SAPR4 Current State

| Field | Value |
|---|---|
| Transfer quantity | `3300` |
| Current quantity | `2500` |
| Current ledger total cost | `null` |
| Current ledger average cost | `null` |
| Cost basis status | `INCOMPLETE` |
| Applied transfer | `UNMATCHED_IN` |
| Current sale | `800` @ `8.05` on `2026-10-07` |
| Current sale status | `INCOMPLETE` |
| Current market value | `16800` BRL |
| Current quote | `6.72` BRL, BRAPI EOD, `2026-11-25` |
| Current unrealized | `null` |
| Transfer gap | `evg_9eaacd8823145051` (`EVIDENCE_PENDING`) |
| Affected presets | all six |

---

## N. SAPR4 Projected State

| Field | Projected |
|---|---|
| Quantity | `2500` (unchanged) |
| Declared historical cost | `11451` |
| Declared unit cost | `3.47` |
| Cost carried at transfer | `11451` |
| Cost consumed by the 2026 sale | `2776` |
| Remaining cost | `8675` |
| Projected average cost | `3.47` |
| Cost basis status | `KNOWN` |
| Applied transfer | `MATCHED` |
| Projected realized gain | `3664` |
| Projected realized return | `131.9884726224783861671469740634005763689%` |
| Market value | `16800` (unchanged) |
| Projected unrealized | `8125` |
| Projected unrealized % | about `93.66%` |
| Cost conservation | `2776 + 8675 = 11451` |
| Quantity/market invariants | `true` / `true` |
| Persistence allowed | `false` |

---

## O. Sold Quantity Audit

| Asset | Transferred | Current | Sold | Sale date | Sale price | Cost consumed | Projected gain |
|---|---:|---:|---:|---|---:|---:|---:|
| ITSA4 | `1200.54` | `1000.54` | `200` | `2026-10-08` | `16.10` | `1616` | `1604` |
| JHSF3 | `600` | `400` | `200` | `2026-10-08` | `13.22` | `1496` | `1148` |
| SAPR4 | `3300` | `2500` | `800` | `2026-10-07` | `8.05` | `2776` | `3664` |

The preview detects the prior sales, labels them explicitly and projects their historical cost
basis. It does not persist or fiscalize the result.

---

## P. Cost Consumption Logic

The engine uses the canonical partial-sale rule:

- average cost before sale = carried total cost / transferred quantity;
- cost removed = sale quantity × pre-sale average cost;
- remaining average cost is unchanged;
- remaining cost = current quantity × average cost;
- cost conservation is exact.

For the owner data:

| Asset | Average | Sold cost | Remaining | Declared | Conservation |
|---|---:|---:|---:|---:|---|
| ITSA4 | `8.08` | `1616` | `8084.3632` | `9700.3632` | exact |
| JHSF3 | `7.48` | `1496` | `2992` | `4488` | exact |
| SAPR4 | `3.47` | `2776` | `8675` | `11451` | exact |

The preview aborts with `TRANSFER_PREVIEW.COST_CONSERVATION_FAILED` if the identity fails.

---

## Q. Quantity Invariant

`before.quantity === projectedAfter.quantity` for every asset:

- `1000.54` → `1000.54`
- `400` → `400`
- `2500` → `2500`

The preview engine throws if the projected quantity changes. The live response reports
`costProjection.quantityInvariant = true` for all three.

---

## R. Market Value Invariant

Both before and projected positions are valued with the **same** quote snapshot:

| Asset | Quote | Market value before | Market value after |
|---|---:|---:|---:|
| ITSA4 | `13.05` | `13057.047` | `13057.047` |
| JHSF3 | `9.71` | `3884` | `3884` |
| SAPR4 | `6.72` | `16800` | `16800` |

The valuation engine is called once per before/projected position with the same quote map. The
response reports `marketValueInvariant = true`; a divergence aborts the preview.

---

## S. Unrealized Result Impact

Before the preview, cost is unknown, so the unrealized result is `null`/`—` even though market
value is available. After the declared cost is recognized:

| Asset | Market value | Remaining cost | Projected unrealized |
|---|---:|---:|---:|
| ITSA4 | `13057.047` | `8084.3632` | `4972.6838` |
| JHSF3 | `3884` | `2992` | `892` |
| SAPR4 | `16800` | `8675` | `8125` |

This is a **preview-only** result. No position, quote or ledger value is updated.

---

## T. Historical Realized Impact

Before preview, each 2026 sale has `RealizedDisposal.status = INCOMPLETE` with no cost basis and
no realized gain. After the declared cost is recognized, the same sale is projected with:

| Asset | Cost removed | Projected realized gain | Projected return |
|---|---:|---:|---:|
| ITSA4 | `1616` | `1604` | `99.2574…%` |
| JHSF3 | `1496` | `1148` | `76.7379…%` |
| SAPR4 | `2776` | `3664` | `131.9884…%` |

The before and after sale lists have the same transaction count and IDs; the preview never
creates or removes a realized disposal.

---

## U. Performance Impact

- **TWR value:** not recalculated and not replaced. Cost basis does not change market values or
  external flows; the TWR numeric remains unchanged by this preview.
- **Market value / quantity:** invariant.
- **Opening confidence:** the selected transfer-related reason is projected as resolvable, but
  other gaps remain; the projected status is still `PARTIAL`.
- **Series confidence:** still `PARTIAL` due to remaining quote/coverage/corporate/cash gaps.
- **Cost confidence (asset):** `INCOMPLETE → KNOWN`.
- **Cost confidence (portfolio):** `PARTIAL → PARTIAL` because the other transfer assets remain
  incomplete.
- **Realized/unrealized results:** projected changed, labelled as preview; not written.

The response includes `twrValueRecalculated = false`, `twrValueUnchanged = true`,
`historicalSeriesValuesUnchanged = true` and the rationale
`PERFORMANCE.COST_DOES_NOT_CHANGE_MARKET_VALUES`.

---

## V. Confidence Impact

Live result for each preview:

| Dimension | Before | Projected |
|---|---|---|
| TWR | `PARTIAL` | `PARTIAL` |
| Opening position | `PARTIAL` | `PARTIAL` |
| Historical series | `PARTIAL` | `PARTIAL` |
| Cost — selected asset | `INCOMPLETE` | `KNOWN` |
| Cost — portfolio | `PARTIAL` | `PARTIAL` |
| Selected transfer gap | `EVIDENCE_PENDING` | `EVIDENCE_PENDING` (not mutated) |
| Resolved gap IDs | — | exactly the selected gap (1) |
| Remaining gaps | 14 | 13 |

All six presets (`1M`, `3M`, `6M`, `YTD`, `1Y`, `INCEPTION`) show:

- transfer gap removed in the **projection**: `Sim`;
- remaining gaps: `> 0`;
- projected overall confidence: `PARTIAL`.

The preview does **not** claim complete TWR confidence.

### Trace selection nuance

The R3A workbench intentionally merges all transfer/opening trace IDs into each of the three
transfer gaps. The preview therefore selects the resolved gap by the canonical **gap ID plus
affected asset/ticker**, never by trace-ID intersection. This prevents a single preview from
prematurely resolving the other two transfers.

---

## W. Remaining Gaps

The 13 preserved gaps are:

- other transfers: JHSF3, SAPR4 (the selected asset’s own gap is the only resolved one);
- historical quote coverage: `1M`, `3M`, `6M`, `YTD`, `1Y`;
- missing quote history: MALL11, MRFG3;
- corporate-action evidence: IRBR3, SNAG11;
- missing external cash flows (portfolio);
- unknown opening capital (portfolio/inception).

Applying the selected transfer cost does **not** resolve:

- `MISSING_EXTERNAL_CASH_FLOWS`;
- IRBR3/SNAG11 corporate-action anomalies;
- MALL11/MRFG3 quote gaps;
- periodic quote coverage;
- the other two transfer costs;
- unknown opening capital.

The UI lists these remaining groups and counts; it never states that the portfolio became fully
confident.

---

## X. Fiscal Impact Boundary

The preview is descriptive only:

- the future capital-gain basis may change;
- prior sales may require historical cost-basis review;
- no tax liability, DARF, IRPF, IRRF, exemption, loss offset or day-trade classification is
  calculated;
- no fiscal table is written;
- `officialReassessment = false`.

The response carries the badge key
`TAX_IMPACT.POTENTIAL_REVIEW_REQUIRED` for the owner data. The UI renders
**“Impacto fiscal potencial — revisão necessária”** and states that no tax was recalculated or
applied.

---

## Y. Evidence Warning

The preview must always disclose:

> **Esta prévia usa valores declarados pelo titular. Documento primário ainda não localizado.**

It also displays:

- `Declaração do titular` badge;
- `Custo/data: Declaração do titular registrada em cost_basis_evidence`;
- `Cobertura da evidência declarada: 100,00%`;
- `Documento primário: ausente`;
- `Status interno: verificado (não é prova documental primária)`;
- **“Nenhuma gravação será realizada.”**;
- “Prévia efêmera; não será persistida.”

The owner declaration badge is visible before and after generation.

---

## Z. Preview API

**Endpoint:**

```http
POST /api/v1/portfolios/:portfolioId/performance/transfer-evidence/:gapId/preview
```

- No request body required.
- Strictly read-only; HTTP 200.
- Uses the authenticated principal; portfolio is server-derived.
- Does not accept `userId`, `taxSubjectId` or ownership claims.
- Reuses R3B evidence and R3A gaps; no raw ledger exposure to the client.
- Returns `{ data: TransferCostPreviewResponse }` with:
  - asset/transfer/evidence;
  - `marketSnapshot`;
  - `before` / `projectedAfter`;
  - `costProjection`;
  - `realizedImpact`;
  - `confidenceImpact` (per-preset);
  - `performanceImpact`;
  - `taxImpact`;
  - warnings;
  - `expectedLedgerFingerprint`;
  - `persistenceAllowed: false`;
  - `previewState: READY`.
- No new table, migration or persisted preview.
- No `PUT`/`PATCH`/`DELETE`; no write verb in the use-case.

Live: **HTTP 200**; **2,251 ms** cold and **52 ms / 33 ms** warm (the cold call also warms
the R3A 60 s confidence cache).

---

## AA. Authorization

- Global authentication guard preserved.
- Live request without authentication: **401**.
- The use-case and R3B/R3A use-cases validate portfolio ownership.
- No user identity is accepted from the payload.
- The preview is scoped to the owner/portfolio principal.

---

## AB. Anti-Enumeration

- Random portfolio with a valid gap: **404**.
- Owner portfolio with a non-existent gap: **404**.
- No `403` path was added.
- Unauthorized and non-existent resources are indistinguishable to the caller.

---

## AC. Fingerprint

The preview returns `expectedLedgerFingerprint` (SHA-256) over a canonical, order-invariant
snapshot of:

- portfolio/asset/transfer IDs and transfer/gap dates;
- all relevant asset transactions (transfer, sales, dates, quantities, prices, timestamps,
  transfer group);
- the selected VERIFIED evidence rows (IDs, versions, source/reference, quantities, unit/total
  costs, acquisition dates, confirmation timestamps);
- current quantity/cost/status;
- the exact quote snapshot (price, asOf, source, freshness);
- the current R3A gap IDs/codes/status/presets/trace IDs.

`generatedAt` is excluded. Same state → same fingerprint. Changing relevant transactions,
evidence, quote or gaps changes the fingerprint.

Live full fingerprints:

| Asset | Fingerprint |
|---|---|
| ITSA4 | `1c03d82c4d43e95544db38154ebadc1dd3e9f02c136efef84b7399c773dfbc12` |
| JHSF3 | `1121b303dc3a5ced98d2a1fe22c04cb70aeae6a815ad74d09f691fa7cf4bfcee` |
| SAPR4 | `3171142574e32c7b884452ff66bcd87b01638c895f1510e49b1bdd2fda71dce1` |

Scope: `PORTFOLIO_ASSET_TRANSACTIONS_EVIDENCE_QUOTE_GAPS_V1`.

---

## AD. Stale Preview Design

The preview is ephemeral and not persisted. The UI supports:

- `NOT_GENERATED`
- `READY`
- `STALE`
- `ERROR`

Current API responses are `READY`. The future confirmation contract must compare the preview’s
`expectedLedgerFingerprint` with a freshly computed fingerprint; a mismatch returns
`STALE_PREVIEW` and requires a new preview. The stale state is rendered as “Prévia
desatualizada; gere novamente antes de qualquer decisão.” No stale preview can be applied.

No preview survives a process restart by design.

---

## AE. UI Preview

The desktop transfer detail now contains:

- heading **“Prévia de reconstrução de custo”**;
- button **“Pré-visualizar reconstrução”** (44 px minimum);
- owner declaration badge;
- documentary status badge;
- owner/primary/no-write banner always visible;
- before/after table;
- evidence section (strength, internal status, document status, coverage, declared values,
  acquisition date, lots);
- projected cost/consumption section;
- prior-sales projection;
- confidence section (TWR/opening/series/cost asset/cost portfolio, resolved/remaining gaps,
  per-preset table);
- fiscal boundary badge;
- performance rationale;
- warnings and fingerprint;
- **no apply/confirm/save/correct/update-ledger button**.

State handling:

- before generation: no table; disclosure and button visible;
- loading: button disabled, “Gerando prévia…”;
- error: generic no-write error, no raw stack;
- ready: full preview;
- stale: explicit re-generation requirement.

---

## AF. Before/After Table

Rendered columns: `Métrica | Atual | Projetado`.

Example (ITSA4):

| Métrica | Atual | Projetado |
|---|---:|---:|
| Quantidade | `1.000,54` | `1.000,54` |
| Custo total | `—` | `R$ 8.084,36` |
| Custo médio | `—` | `R$ 8,08` |
| Valor de mercado | `R$ 13.057,05` | `R$ 13.057,05` |
| Resultado não realizado | `—` | `R$ 4.972,68` |
| Confiança de custo (ativo) | `Incompleta` | `Conhecida` |
| Confiança geral da carteira | `Parcial` | `Parcial — outros gaps` |

Equivalent tables are rendered for JHSF3 (`R$ 2.992,00` / `R$ 7,48` / `R$ 3.884,00` /
`R$ 892,00`) and SAPR4 (`R$ 8.675,00` / `R$ 3,47` / `R$ 16.800,00` / `R$ 8.125,00`).

The current cost is unknown, so the cost variation is shown as
**“Variação numérica não aplicável: custo atual desconhecido.”** rather than a fabricated delta.

---

## AG. Owner Declaration Disclosure

Mandatory copy:

> **Esta prévia usa valores declarados pelo titular. Documento primário ainda não localizado.**

The evidence section states:

> Fonte do custo/data: Declaração do titular registrada em cost_basis_evidence.

The internal `VERIFIED` record status is explicitly separated from documentary strength. The
preview does not display `OWNER_DECLARATION_ONLY` or other raw enums as primary UX.

---

## AH. Documentary Gap Persistence

The primary document gap remains open after a preview:

- `documentaryStatus = PRIMARY_DOCUMENT_ABSENT`;
- `PRIMARY_DOCUMENT_MISSING` warning;
- evidence strength `OWNER_DECLARATION_ONLY`;
- no escalation to `PRIMARY` or `VERIFIED_DOCUMENTARY`;
- no document ingestion in this phase.

---

## AI. Gap Status

The selected R3A transfer gap remains:

- `EVIDENCE_PENDING` before;
- `EVIDENCE_PENDING` after the preview;
- untouched in the workbench.

The preview response includes separate projection fields (`resolvedGapIds`), but does not
mutate `gap.status`. The UI labels the gap as “Evidência pendente” and says the overall
confidence remains partial.

The preview also does not resolve the other two transfer gaps, even though R3A shares trace IDs
across them; selection is by canonical gap ID and affected asset.

---

## AJ. Zero-Write Proof

Focused proof around three successful POST previews:

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| `transactions` | 172 | 172 | 0 |
| portfolio transactions | 157 | 157 | 0 |
| BRL transactions | 145 | 145 | 0 |
| USD transactions | 12 | 12 | 0 |
| `fx_events` | 0 | 0 | 0 |
| `assets` | 52 | 52 | 0 |
| migrations | 52/52 | 52/52 | 0 |
| `cost_basis_evidence` | 14 | 14 | 0 |
| `annual_opening_position_inputs` | 0 | 0 | 0 |
| `market_quotes` | 51,486 | 51,486 | 0 |
| `benchmark_observations` | 3,489 | 3,489 | 0 |

HTTP statuses: `[200, 200, 200]`.

No transaction, transfer, cost basis, position, evidence, quote, benchmark, fiscal or
cash-flow row was created/updated/deleted. No migration or backup was created.

---

## AK. ITSA4 Tests

`APP-23D-R3B-R1: transfer cost reconstruction preview — ITSA4`:

- declared `9700.3632` / `8.08` / `1200.54`;
- projected remaining `8084.3632` / `8.08`;
- consumed `1616`; realized `1604` / `99.2574…%`;
- market `13057.047`; unrealized `4972.6838`;
- quantity invariant; market value invariant;
- owner/primary-document warnings;
- persistence false.

**PASS.**

---

## AL. JHSF3 Tests

- declared `4488` / `7.48` / `600`;
- projected remaining `2992` / `7.48`;
- consumed `1496`; realized `1148` / `76.7379…%`;
- market `3884`; unrealized `892`;
- invariants hold.

**PASS.**

---

## AM. SAPR4 Tests

- declared `11451` / `3.47` / `3300`;
- projected remaining `8675` / `3.47`;
- consumed `2776`; realized `3664` / `131.9884…%`;
- market `16800`; unrealized `8125`;
- invariants hold.

**PASS.**

---

## AN. Quantity Tests

The pure tests assert before/projected quantity equality for all three; the live preview
reports `quantityInvariant = true`. A divergence is rejected with 422 before a response can be
produced.

**PASS.**

---

## AO. Market Value Tests

The pure tests value before/projected positions with the same quote and assert identical market
values. The live preview reports `marketValueInvariant = true` for all three. A divergence is
rejected.

**PASS.**

---

## AP. Cost Tests / No Market Heuristic

The pure test values the same preview with quote prices `13.05` and `99.99`:

- projected remaining cost remains `8084.3632`;
- consumed cost remains `1616`;
- only market value/unrealized changes.

A fixture with current cost/quote but no cost evidence remains `NOT_READY` in the R3B engine.
The R3B-R1 projection uses only the declared evidence cost.

**PASS.**

---

## AQ. Confidence Tests

The pure test creates 6 gaps (selected transfer + cash + quote + corporate + coverage + opening)
and asserts:

- transfer gap resolvable: `true`;
- resolved IDs: exactly the selected gap;
- remaining: 5 (fixture) / 13 (live);
- TWR before/projected: `PARTIAL`;
- cost asset `INCOMPLETE → KNOWN`;
- cost portfolio `PARTIAL → PARTIAL`;
- all presets `PARTIAL`;
- gap status `EVIDENCE_PENDING` after;
- `falseComplete: false`.

**PASS.**

---

## AR. Other Gap Tests

The live preview preserves:

- `MISSING_EXTERNAL_CASH_FLOWS`;
- `IRBR3` / `SNAG11` corporate-action gaps;
- `MALL11` / `MRFG3` quote gaps;
- five periodic coverage gaps;
- the other two transfer gaps;
- unknown opening capital.

The UI lists the remaining groups and counts; no false completion is shown.

**PASS.**

---

## AS. Fingerprint Tests

The pure test asserts:

- same state → same fingerprint;
- changing an evidence total changes it;
- changing a sale quantity changes it;
- changing the quote price changes it.

Live fingerprints are stable across repeated requests with the same state.

**PASS.**

---

## AT. UI Tests

- `tests/ui/portfolio-performance-transfer-cost-preview.test.ts` (3 tests): label mapping,
  before/after values, no raw enums, null handling.
- `tests/app/app-23d-r3b-r1-transfer-cost-preview.test.tsx` (5 tests): ready preview,
  before/after table, evidence/confidence/fiscal sections, no persistence action, no raw
  enums, disclosure before generation, stale state.

**PASS.**

---

## AU. R3B Regression

- R3B performance 10/10, UI 3/3, app 3/3 (included in the suites below).
- R3B transfer detail, readiness, evidence strengths and gap IDs remain unchanged.
- The new preview is additive; the R3B design card remains as the evidence/readiness design.
- `test:performance`: **17 files / 143 tests PASS**.
- `test:performance-ui`: **10 files / 69 tests PASS**.
- targeted app: **7 files / 29 tests PASS**.

**PASS.**

---

## AV. R3A Regression

- R3A workbench 12/12 + 5/5 app + 5/5 UI PASS.
- Filters, grouping, sorting, no-write invariant, traceability and gap statuses are unchanged.
- The transfer detail link remains and now leads to the preview-enabled detail.

**PASS.**

---

## AW. R3 Regression

- R3 performance 13/13, R3 UI 5/5, R3 app 4/4 PASS.
- Confidence math and R3 badges are unchanged; the preview only consumes the gap model.

**PASS.**

---

## AX. HOTFIX-02 Regression

- performance 13/13, app 2/2 PASS.
- Series/XIRR reason semantics unchanged.

**PASS.**

---

## AY. R15 Regression

- R15 performance/history 7/7, entrypoint 3/3 PASS.
- International performance/history remains intact.

**PASS.**

---

## AZ. Fiscal Regression

- `pnpm test:tax-engine`: **79 files / 829 tests PASS** in this run.
- `pnpm test:market-data`: **48 files / 580 tests PASS**.
- No tax/fiscal/Prisma/DARF/IRPF row or rule was changed.
- `officialReassessment` is false; no tax calculation was added.
- Full architecture retains the same **12 pre-existing failures** (migration count 51 vs 52
  and unrelated controllers/clients) with **no R3B/R3B-R1 references**; the
  dependency-boundaries gate passes 15/15.

**PASS.**

---

## BA. Typecheck

`pnpm typecheck`: **29/29 tasks successful**, zero TypeScript errors.

**PASS.**

---

## BB. Performance Timing

Installed pilot, owner DB:

| Preview | Cold | Warm |
|---|---:|---:|
| ITSA4 | **2,251 ms** | — |
| JHSF3 | — | **52 ms** |
| SAPR4 | — | **33 ms** |

The cold call also warms the existing R3A confidence cache (60 s, read-only). The preview:

- reuses R3B evidence and the R3A gap model;
- runs one before replay + one projected replay over 157 transactions;
- values only the target position with one persisted quote;
- does not compute the full portfolio valuation, performance series, risk or scenarios;
- does not call external market-data providers;
- does not add an N+1 query pattern.

The UI uses an explicit user action and shows a loading state.

---

## BC. Build

- **Build ID:** `0.4.0+4c1e5e6f42fa`.
- Frontend chunk: `index-BSrJOpIM.js` (1,007,208 bytes), containing:
  - `Prévia de reconstrução de custo`
  - `Pré-visualizar reconstrução`
  - `Nenhuma gravação será realizada`
  - `Cobertura da evidência declarada`
  - `Documento primário: ausente`
- Installed API bundle: `9,891,450` bytes, SHA-256
  `F342E68AB619A6844A1C1F3585DDF68676F7275DE1B4BEF5A050588F571D30E9`.
- Installed `atlas-app.exe`: `12,113,920` bytes, SHA-256
  `7CF904A6B5A9363DC5ABDEA689D7FD6796F80DD90656A8CEF50FAFE89A89FF61`.
- Built installer:
  `44,251,905` bytes, SHA-256
  `BB1F54C4107447CE15E770C455898DD456F9135549E9A0D75B0EBD50083E8E30`.

---

## BD. Pilot Reinstall

- Silent NSIS install (`/S`) exited `0`.
- Pilot relaunched.
- Installed manifest `buildId: 0.4.0+4c1e5e6f42fa`.
- Installed runtime/bundle/exe hashes match the build.
- The new POST preview endpoint was served immediately after relaunch.

---

## BE. Runtime Health

- `/health`: `status: ok`, service `atlas-api`.
- `/ready`: database connected, migrations `applied 52 / expected 52`, `up_to_date`.
- Preview endpoint: 200.
- 401/404 anti-enumeration validated live.

---

## BF. Owner Final Audit

| Metric | Final |
|---|---:|
| `transactions` | 172 |
| portfolio transactions | 157 |
| BRL transactions | 145 |
| USD transactions | 12 |
| `fx_events` | 0 |
| `assets` | 52 |
| migrations | 52/52 |
| `cost_basis_evidence` | 14 |
| `annual_opening_position_inputs` | 0 |
| `market_quotes` | 51,486 |
| `benchmark_observations` | 3,489 |

Owner financial tables are exact and unchanged. Public quotes are unchanged during the
zero-write proof; any difference from the R3A baseline is natural public ingestion.

---

## BG. Stable Installer Integrity

`release/0.4.0/Atlas_0.4.0_x64-setup.exe` was **not touched**:

- Size: `44,117,123` bytes
- SHA-256: `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898`

The R3B-R1 installer exists only under
`apps/atlas-app/src-tauri/target/release/bundle/nsis/`.

---

## BH. Git Diff

Source commit `4c1e5e6` — 16 files, `+4136 / -1`:

- API preview engine, use-case, controller route, application module;
- UI view model, preview view/section, route integration, API client/hook;
- R3B-R1 pure/UI/app tests and fixture;
- R3B-R1 probe script.

No schema, migration, tax, ledger-write, quote-write or benchmark-write change.

---

## BI. Commit

- Source: `4c1e5e6f42fa9e4b6045d1b7f2514198ad57ad16`
  (`feat(APP-23D-R3B-R1): zero-write transfer cost reconstruction preview`).
- Report: committed separately after generation (see `git log`).
- No push.

---

## BJ. Push

**NOT_EXECUTED.**

---

## BK. Human Retest Instructions

1. Open the reinstalled pilot `0.4.0+4c1e5e6f42fa`.
2. Go to **Carteira → Rentabilidade**.
3. Open **“Ver pendências históricas”**.
4. Open the **Transferências** group and select **ITSA4**.
5. Click **“Pré-visualizar reconstrução”**.
6. Confirm the banner:
   **“Esta prévia usa valores declarados pelo titular. Documento primário ainda não localizado.”**
7. Confirm **“Declaração do titular”** and **“Documento primário: ausente”**.
8. Confirm **“Nenhuma gravação será realizada.”**
9. Check before/after:
   - quantity `1.000,54` in both columns;
   - total cost `— → R$ 8.084,36`;
   - average cost `— → R$ 8,08`;
   - market value `R$ 13.057,05` in both columns;
   - unrealized `— → R$ 4.972,68`;
   - cost confidence `Incompleta → Conhecida`.
10. Confirm quantity and market value are identical.
11. Confirm confidence:
    - TWR `Parcial → Parcial`;
    - other gaps remain;
    - gap status remains `Evidência pendente`;
    - no “rentabilidade ficará confiável”.
12. Confirm the fiscal badge **“Impacto fiscal potencial — revisão necessária”** and that no tax
    was calculated.
13. Confirm there is **no** apply/confirm/save/correct/update-ledger button.
14. Repeat for **JHSF3** and **SAPR4**.
15. Return to the workbench; confirm all three transfer gaps are still
    **Evidência pendente**.
16. Return to Rentabilidade; confirm the main TWR was not replaced by a preview value.
17. Confirm the international R15 section remains visible.

Expected values:

- ITSA4: `8084.3632` remaining, `8.08` average, `1616` consumed, `1604` gain.
- JHSF3: `2992` remaining, `7.48`, `1496` consumed, `1148` gain.
- SAPR4: `8675` remaining, `3.47`, `2776` consumed, `3664` gain.

---

## BL. Persistence Readiness Assessment

**Status: `NOT_READY_FOR_PERSISTENCE`.**

The preview is ready, but persistence is not:

1. evidence is `OWNER_DECLARATION_ONLY`;
2. no primary broker/trade/custody document is present;
3. the product/legal policy for applying owner-declared evidence has not been decided;
4. the canonical persistence model (append-only reconstruction event) is designed but not
   implemented;
5. idempotency, stale-state and confirmation contracts are designed but not yet gated by a
   write phase;
6. human retest has not occurred.

The preview demonstrates the exact effect without crossing that boundary.

---

## BM. Recommended Next Phase

Per the decision tree:

### A. Preview acceptable, primary documentation still absent (current state)

Recommended:

**`APP-23D-R3B-R2 — TRANSFER_IN OWNER-DECLARED COST PERSISTENCE POLICY`**

This phase must decide whether owner-declared evidence is product/legal-sufficient for a
canonical application. It must **not** persist automatically. It should define:

- evidence policy and approval authority;
- primary-document requirement vs. owner-declaration exception;
- append-only reconstruction event/contract;
- preview → explicit human confirmation → idempotent write → audit;
- stale-preview and duplicate protection.

### B. Primary documents become available

Recommended:

`APP-23D-R3B-R2 — TRANSFER_IN DOCUMENTARY EVIDENCE INGESTION & CONFIRMATION`

Ingest the broker notes/custody statement with provenance/hash, re-run the preview, then decide
persistence under the explicit policy.

### C. User does not want to apply owner-declared values

Leave the gaps open and proceed to:

`APP-23D-R3C — DOMESTIC CORPORATE ACTION EVIDENCE RECONCILIATION`.

Do not force persistence.

---

## BN. Final Verdict

**`APP_23D_R3B_R1_TRANSFER_IN_COST_PREVIEW_IMPLEMENTED`**
**`APP_23D_R3B_R1_ZERO_WRITE_PREVIEW_VALIDATED`**
**`APP_23D_R3B_R1_READY_FOR_HUMAN_RETEST`**

`APP_23D_R3B_R1_TRANSFER_IN_COST_PREVIEW_VALIDATED` is pending the human retest.

The Atlas now answers, reproducibly and without writing:

> “Se estes custos declarados fossem reconhecidos, o que exatamente mudaria?”

It shows the exact projected remaining cost, average cost, consumed cost, realized/unrealized
impact and confidence effect — while preserving quantity, market value, evidence strength,
primary-document absence, the unresolved R3A gap and all other confidence reasons. Persistence
remains a separate, human-gated decision.
