# PROJECT ATLAS — APP-23D-R3B
# DOMESTIC TRANSFER_IN EVIDENCE & COST RECONSTRUCTION

- **Phase:** `APP-23D-R3B — DOMESTIC TRANSFER_IN EVIDENCE & COST RECONSTRUCTION`
- **Mode:** Read-only discovery + read-only workbench detail. **Zero owner writes.**
- **Base commit:** `2e9da8cdbc7daa2f3f64daa00df49a79cc8f8db6`
- **Build ID:** `0.4.0+2e9da8cdbc7d`
- **Runtime:** Installed pilot `0.4.0+2e9da8cdbc7d`, API `http://127.0.0.1:3001`, owner DB `atlas_local` (port 5434)
- **Owner portfolio:** `00000000-0000-4000-8000-000000000002`
- **Report generated:** `2026-11-25T14:40:00-03:00` (America/Sao_Paulo)

**Verdicts:**

- `APP_23D_R3B_TRANSFER_IN_EVIDENCE_DISCOVERY_IMPLEMENTED`
- `APP_23D_R3B_TRANSFER_IN_EVIDENCE_READY_FOR_PREVIEW`
- `APP_23D_R3B_READY_FOR_HUMAN_RETEST`

`APP_23D_R3B_TRANSFER_IN_EVIDENCE_VALIDATED` is **pending the human retest**.

---

## A. Executive Summary

The three domestic `TRANSFER_IN` events (ITSA4, JHSF3, SAPR4, recorded on
`2025-12-31`) were located and fully inventoried. The central discovery is that the Atlas
already contains **VERIFIED cost-basis evidence** for all three transfers, covering
**100% of the transferred quantities**, with an acquisition date and unit/total cost:

| Asset | Transferred | Verified coverage | Historical cost | Acquisition date |
|---|---:|---:|---:|---|
| ITSA4 | `1200.54` | `1200.54` (100%) | `9700.3632` BRL (`8.08`/share) | `2018-10-10` |
| JHSF3 | `600` | `600` (100%) | `4488` BRL (`7.48`/share) | `2018-10-10` |
| SAPR4 | `3300` | `3300` (100%) | `11451` BRL (`3.47`/share) | `2018-10-10` |

However, this evidence is **owner-confirmed**, not primary broker documentation:

- `source = MANUAL_CONFIRMED`
- `evidenceType = BROKERAGE_NOTE`
- `sourceReference = "app xp"` / `"app"` (no document file or hash)
- no prior-broker cost statement and no original trade confirmation in the canonical store.

The source import file referenced by the ledger notes was located at
`C:\Users\joseo\Downloads\relatorio-consolidado-anual-2025.xlsx` (XP Investimentos
position report, 15,194 bytes). It proves the positions, quantities and prior institution
(XP INVESTIMENTOS CCTVM S/A), **but it has no acquisition cost or acquisition date**.
Its closing prices (`11.68`, `7.93`, `7.83`) are market values, **not cost**, and were not
used as cost.

Consequently:

- canonical evidence strength: **`OWNER_DECLARATION_ONLY`**;
- per-record reconstruction readiness: **`READY_FOR_HUMAN_CONFIRMATION`**;
- phase-level evidence sufficiency: **`READY_FOR_PREVIEW`** — the facts (quantity, date,
  cost) are sufficient to build a **zero-write** preview after human confirmation;
- persistence is **not** authorized and was **not** implemented.

The Atlas now exposes, for each transfer:

- the exact transaction and custody context;
- the cost evidence that exists and its strength;
- the evidence that is still missing;
- the impact on TWR, historical series, opening position and cost;
- a read-only evidence checklist;
- a designed (not persisted) preview contract and the human-confirmation gate.

**Current owner result:** 3 transfer records discovered, 3 with full owner-confirmed
coverage, 0 primary documents, 3 `READY_FOR_HUMAN_CONFIRMATION`, 0 writes.

No failure code was triggered:

- `APP_23D_R3B_ZERO_WRITE_VIOLATION` — not triggered.
- `APP_23D_R3B_UNAUTHORIZED_COST_INFERENCE` — not triggered.
- `APP_23D_R3B_UNAUTHORIZED_ACQUISITION_DATE_INFERENCE` — not triggered.
- `APP_23D_R3B_PREMATURE_LEDGER_MUTATION` — not triggered.

---

## B. Starting Baseline

Owner financial baseline (DB `atlas_local`, port 5434), before and after the phase:

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| `transactions` (all) | 172 | 172 | 0 |
| portfolio transactions | 157 | 157 | 0 |
| BRL transactions | 145 | 145 | 0 |
| USD transactions | 12 | 12 | 0 |
| `fx_events` | 0 | 0 | 0 |
| `assets` | 52 | 52 | 0 |
| migrations applied | 52/52 | 52/52 | 0 |
| `cost_basis_evidence` | 14 | 14 | 0 |
| `annual_opening_position_inputs` | 0 | 0 | 0 |

Public data (separate from owner writes):

| Metric | At R3B start | At R3B end | Note |
|---|---:|---:|---|
| `market_quotes` | 51,486 | 51,486 | +7 vs R3A baseline (`51,479`); natural public EOD ingestion |
| `benchmark_observations` | 3,489 | 3,489 | unchanged |

The baseline script prints `BASELINE_MISMATCH` only because it compares the public quote
count against a fixed historical value. The owner financial counts are exact and
unchanged. No owner write occurred.

---

## C. R3A Transfer Gaps

The R3A workbench exposed three `TRANSFER_IN_COST_INCOMPLETE` gaps. Their canonical IDs and
trace IDs are preserved by R3B:

| Asset | R3A gap ID | Opening-history trace ID | Scope | Severity | Status | Date |
|---|---|---|---|---|---:|---|
| ITSA4 | `evg_3e4ae2299545c8e8` | `evg_9981d47df1c10f9e` | `ASSET` | `WARNING` | `EVIDENCE_PENDING` | `2025-12-31` |
| JHSF3 | `evg_18dd36c3338af58a` | `evg_f6cd6deb6cbbc175` | `ASSET` | `WARNING` | `EVIDENCE_PENDING` | `2025-12-31` |
| SAPR4 | `evg_9eaacd8823145051` | `evg_68e7a479783fbb75` | `ASSET` | `WARNING` | `EVIDENCE_PENDING` | `2025-12-31` |

R3A's transfer cards carry `WARNING`, `EVIDENCE_PENDING`, impacted metrics
`TWR`, `SERIES`, `INITIAL_POSITION`, `COST`, and the transfer affects `1Y` + `INCEPTION`
directly; the associated opening-history trace contaminates the opening state of the shorter
presets (`1M`, `3M`, `6M`, `YTD`, `1Y`). The detail view reports all six presets because the
`2025-12-31` event is at or before every current preset end.

No new gap was created. The R3B detail is keyed by the same canonical gap ID.

---

## D. Target Transaction Inventory

All three are `TRANSFER_IN`, `BRL`, `STOCK`, `BVMF`, and share the same account/institution.
No other `TRANSFER_IN` exists in the owner portfolio (domestic or USD).

| Field | ITSA4 | JHSF3 | SAPR4 |
|---|---|---|---|
| Transaction ID | `a994483b-f884-4d17-86cf-4e9b58b2038e` | `04dd37d7-d41a-46c5-800b-314a4a690bbb` | `aa9fae27-92e3-4503-a0af-bd900843d396` |
| Portfolio ID | `00000000-0000-4000-8000-000000000002` | same | same |
| Account ID | `00000000-0000-4000-8000-000000000005` | same | same |
| Account | Custódia Principal | Custódia Principal | Custódia Principal |
| Asset ID | `45fdffad-c00e-4ee0-a35f-447cac367a9d` | `531dfa89-6af2-4b82-b58a-c40846293e21` | `b7b2c97c-d98d-46c0-a8a7-f612e9afec6e` |
| Ticker / name | ITSA4 / Itaúsa PN | JHSF3 / JHSF Participações ON | SAPR4 / Sanepar PN |
| Type / exchange / currency | STOCK / BVMF / BRL | STOCK / BVMF / BRL | STOCK / BVMF / BRL |
| Quantity | `1200.54` | `600` | `3300` |
| `tradeDate` | `2025-12-31` | `2025-12-31` | `2025-12-31` |
| `settlementDate` | `null` | `null` | `null` |
| `unitPrice` / `amount` / `fees` / `taxes` / `factor` | `null` | `null` | `null` |
| `source` / `provider` | `B3` / `B3` | `B3` / `B3` | `B3` / `B3` |
| `externalId` | `null` | `null` | `null` |
| `transferGroupId` | `null` | `null` | `null` |
| `createdAt` | `2026-11-06T17:39:02.394Z` | `2026-11-06T17:39:02.395Z` | `2026-11-06T17:39:02.395Z` |
| Notes | `relatorio-consolidado-anual-2025.xlsx (linha 15)`; "Custo de aquisição fiscal a informar" | line 16 | line 27 |
| Applied transfer | `UNMATCHED_IN` | `UNMATCHED_IN` | `UNMATCHED_IN` |
| Carried cost | `null` | `null` | `null` |
| Cost basis in ledger | `INCOMPLETE` | `INCOMPLETE` | `INCOMPLETE` |

**Institution:** `B3 / Corretora Principal` (type `BROKER`, country `BR`).
The external XP position report identifies the prior custodian as
`XP INVESTIMENTOS CCTVM S/A`, account `395072`.

---

## E. ITSA4 Transfer

- **Record:** `a994483b-f884-4d17-86cf-4e9b58b2038e`, `1200.54` shares on `2025-12-31`.
- **Provenance:** imported from `relatorio-consolidado-anual-2025.xlsx` line 15; source/provider
  `B3`; no `externalId`; no `transferGroupId`; no counterparty account.
- **Replay:** `AppliedTransfer.status = UNMATCHED_IN`, `carriedCost = null`,
  `costBasisStatus = INCOMPLETE`. The transfer increased quantity and did not create a
  realized disposal, income event or cash flow.
- **Current position:** `1000.54` after the `2026-10-08` sale of `200` @ `16.10`
  (transaction `b5097c50-7040-4b9f-963a-543b9ed4164b`). The current ledger cost is
  `null` / `null` (total/average) and remains `INCOMPLETE`.
- **Quantity provenance:** the only acquisition event for this asset is this transfer;
  `transferAcquisitionSharePercent = 100`.
- **Verified cost evidence:**
  - `1000` @ `8.08` = `8080`
  - `0.54` @ `8.08` = `4.3632`
  - `200` @ `8.08` = `1616`
  - total `9700.3632` BRL, coverage `1200.54` (100%), acquisition date `2018-10-10`.
- **Evidence source:** `BROKERAGE_NOTE`, `MANUAL_CONFIRMED`, `VERIFIED` v2; `sourceReference`
  `app xp` for the 1000-share row and `app` for the others; confirmed by the owner on
  `2026-11-18` / `2026-11-19`; no document file/hash; `supersedesId = null`.
- **History:** three v1 `REVIEW_REQUIRED` rows remain in the evidence history; only the v2
  `VERIFIED` rows are counted, so coverage is not double-counted.
- **External document:** the XP 2025 position report shows `ITSA4` quantity `1200.54` and
  closing price `11.68`; it has **no acquisition cost or date**.
- **Readiness:** `READY_FOR_HUMAN_CONFIRMATION`; strength `OWNER_DECLARATION_ONLY`.

---

## F. JHSF3 Transfer

- **Record:** `04dd37d7-d41a-46c5-800b-314a4a690bbb`, `600` shares on `2025-12-31`.
- **Provenance:** imported from the same report, line 16; `B3`/`B3`; no external ID; no
  transfer group; no counterparty.
- **Replay:** `UNMATCHED_IN`, `carriedCost = null`, `INCOMPLETE`; no realized/income/cash-flow
  event.
- **Current position:** `400` after the `2026-10-08` sale of `200` @ `13.22`
  (transaction `ef2b73f4-5014-4aaf-bdab-bc0fa4c05cc8`); ledger cost `null`/`null`;
  `INCOMPLETE`.
- **Quantity provenance:** only acquisition is the transfer; 100%.
- **Verified cost evidence:**
  - `400` @ `7.48` = `2992`
  - `200` @ `7.48` = `1496`
  - total `4488` BRL, coverage `600` (100%), acquisition date `2018-10-10`.
- **Evidence source:** `BROKERAGE_NOTE`, `MANUAL_CONFIRMED`, `VERIFIED` v2;
  `sourceReference = app`; owner-confirmed `2026-11-18` / `2026-11-19`; no document.
  The v1 `REVIEW_REQUIRED` rows remain in history and are not counted.
- **External document:** XP position report shows `600` shares and closing price `7.93`;
  no cost/date.
- **Readiness:** `READY_FOR_HUMAN_CONFIRMATION`; strength `OWNER_DECLARATION_ONLY`.

---

## G. SAPR4 Transfer

- **Record:** `aa9fae27-92e3-4503-a0af-bd900843d396`, `3300` shares on `2025-12-31`.
- **Provenance:** imported from the same report, line 27; `B3`/`B3`; no external ID; no
  transfer group; no counterparty.
- **Replay:** `UNMATCHED_IN`, `carriedCost = null`, `INCOMPLETE`; no realized/income/cash-flow
  event.
- **Current position:** `2500` after the `2026-10-07` sale of `800` @ `8.05`
  (transaction `7792187f-6be5-4d69-8d69-7e473ff15fb8`); ledger cost `null`/`null`;
  `INCOMPLETE`.
- **Quantity provenance:** only acquisition is the transfer; 100%.
- **Verified cost evidence:**
  - `2500` @ `3.47` = `8675`
  - `800` @ `3.47` = `2776`
  - total `11451` BRL, coverage `3300` (100%), acquisition date `2018-10-10`.
- **Evidence source:** `BROKERAGE_NOTE`, `MANUAL_CONFIRMED`, `VERIFIED` v2;
  `sourceReference = app`; owner-confirmed `2026-11-18` / `2026-11-19`; no document.
  The v1 `REVIEW_REQUIRED` rows remain in history and are not counted.
- **External document:** XP position report shows `3300` shares and closing price `7.83`;
  no cost/date.
- **Readiness:** `READY_FOR_HUMAN_CONFIRMATION`; strength `OWNER_DECLARATION_ONLY`.

---

## H. Additional Transfer-In Discovery

- The portfolio contains exactly **3** `TRANSFER_IN` transactions (all BRL).
- No USD `TRANSFER_IN` exists in this portfolio.
- No additional domestic transfer-in was found.
- None has a `transferGroupId`; none has a paired `TRANSFER_OUT`; no counterparty account.
- All three are `UNMATCHED_IN` with `INCOMPLETE` cost and no carried cost.
- The R3A scope therefore covers the complete transfer-in population.

Search parameters: all transactions for the owner portfolio; `TRANSFER_IN`/`TRANSFER_OUT`
across currencies; assets/accounts/institutions resolved in batch; no `userId`/`portfolioId`
from the client.

---

## I. Transfer Domain Contract

`TRANSFER_IN` models a **custody transfer**, not a purchase:

- it adds quantity to the destination account;
- it carries a cost only when the source leg/evidence supplies `carriedCost`;
- without a cost, the destination position becomes `costBasisStatus = INCOMPLETE`;
- it does **not** create a realized disposal, income event or external cash flow;
- pairing is explicit by `transferGroupId`; no ticker/date/value heuristic;
- unmatched `TRANSFER_IN` is `UNMATCHED_IN` and must not invent a source account;
- the ledger is append-only; a future correction must be a new auditable event, not an
  in-place mutation.

This is the canonical contract from ADR-057/058/059 and the portfolio-engine types
(`AppliedTransfer`, `TransferStatus`).

---

## J. Replay Semantics

Runtime replay confirms the contract:

- `AppliedTransfer.status = UNMATCHED_IN` for all three;
- `carriedCost = null` for all three;
- `AppliedTransfer.costBasisStatus = INCOMPLETE` for all three;
- the destination account/portfolio positions increased by the transfer quantity;
- no `RealizedDisposal` was emitted by the transfer (the later 2026 sales are separate);
- no `IncomeEvent` and no `CashFlowEvent` were emitted by the transfer;
- the transfer is applied in the canonical `(tradeDate ASC, createdAt ASC, id ASC)` order;
- the current portfolio state is derived from the ledger; no position snapshot is the source
  of truth.

The three records are the only transfer legs; there is no `TRANSFER_OUT` counterpart to match.

---

## K. Cost Basis Semantics

The engine proves the following at runtime:

- A `TRANSFER_IN` without a carried cost/lot does not receive zero cost.
- `totalCost` and `averageCost` serialise as `null` (not `"0"`).
- `costBasisStatus` is `INCOMPLETE`.
- The 2026 partial sales (ITSA4/JHSF3/SAPR4) therefore cannot produce a fabricated realized
  gain; their disposal cost basis remains incomplete.
- The engine does **not** read the `cost_basis_evidence` table to fill the portfolio ledger.
  The evidence store is a separate fiscal/cost evidence source; it was not applied by R3B.
- No market price, current average, patrimony, transfer value or current position was used to
  derive cost.

The evidence facts exist, but the **ledger cost basis remains incomplete** because no
append-only reconstruction was applied. This distinction is the core of R3B.

---

## L. Current Position Impact

| Asset | Transferred | 2026 sale | Current quantity | Acquisition events | Transfer share |
|---|---:|---|---:|---|---:|
| ITSA4 | `1200.54` | `200` @ `16.10` (2026-10-08) | `1000.54` | only the transfer | 100% |
| JHSF3 | `600` | `200` @ `13.22` (2026-10-08) | `400` | only the transfer | 100% |
| SAPR4 | `3300` | `800` @ `8.05` (2026-10-07) | `2500` | only the transfer | 100% |

The entire remaining position of each asset originates from its `TRANSFER_IN`; there are no
`BUY` or `SUBSCRIPTION` acquisitions for these assets. The 2026 sales reduced quantity but did
not supply a cost basis.

---

## M. Current Cost Impact

| Asset | Ledger total cost | Ledger average cost | Ledger status | Evidence-store cost | Applied to ledger? |
|---|---:|---:|---|---:|---|
| ITSA4 | `null` | `null` | `INCOMPLETE` | `9700.3632` (owner-verified) | **No** |
| JHSF3 | `null` | `null` | `INCOMPLETE` | `4488` (owner-verified) | **No** |
| SAPR4 | `null` | `null` | `INCOMPLETE` | `11451` (owner-verified) | **No** |

The evidence store has a verified, owner-confirmed cost, but the ledger still has an
incomplete cost. R3B does not bridge that gap. Any bridge requires a future gated preview
and an explicit append-only reconstruction decision.

---

## N. Performance Impact

The R3A confidence model already classifies the impact; R3B does not recompute performance:

- **TWR:** partial/affected by the transfer/opening gaps.
- **Historical series:** affected.
- **Initial position:** affected (the transfer is part of the opening state).
- **Cost:** incomplete.
- **1Y:** the transfer (`2025-12-31`) is inside the current 1Y window (start `2025-11-25`).
- **YTD and short periods (1M/3M/6M):** the event precedes their start; the opening state
  after `2025-12-31` still contains the transferred positions, so the opening confidence is
  contaminated.
- **INCEPTION:** the event is inside the inception window.

The detail view lists all six presets (`1M`, `3M`, `6M`, `YTD`, `1Y`, `INCEPTION`) and the
four impacted metrics (`TWR`, `SERIES`, `INITIAL_POSITION`, `COST`). No TWR/XIRR value was
recalculated by R3B and no current quote was substituted for historical data.

---

## O. Fiscal Impact Boundary

- The transfer cost, if later reconstructed, can affect acquisition cost, future capital gain,
  the 2026 partial-sale results and IRPF information.
- R3B performs **zero** fiscal calculation and **zero** fiscal write.
- The `cost_basis_evidence` store is a fiscal/cost evidence source, but R3B only reads it; it
  does not alter tax liabilities, DARF, IRPF or the tax ledger.
- Tax AI remains out of scope (`UNSUPPORTED_TAX`), and no tax engine behavior changed.
- The external XP position report is a position document, not a tax cost document; its closing
  prices are not cost.

---

## P. Existing Provenance

- The three rows were created on `2026-11-06T17:39:02.394Z/395Z`.
- `source = B3`, `provider = B3`, `externalId = null`, `transferGroupId = null`.
- The notes explicitly reference `relatorio-consolidado-anual-2025.xlsx` lines 15/16/27 and
  state `Posição em 31/12/2025 | Custo de aquisição fiscal a informar`.
- The cost evidence rows were created/confirmed later (`2026-11-18` / `2026-11-19`) with
  `source = MANUAL_CONFIRMED` and `sourceReference = app`/`app xp`.
- The cost evidence does not contain a file hash or a broker document reference.
- The external XP report (located manually, not ingested) establishes the prior institution
  and the 31/12/2025 positions; it does not establish cost/date.
- The prior APP-15H documentary search (`docs/owner-validation/APP_15H_DOCUMENTARY_SEARCH.md`)
  records `SEARCH_COMPLETED_NO_DOCUMENTS_FOUND` for pre-2019 primary cost documents. The later
  owner-confirmed evidence entries are not a primary document.

---

## Q. Existing Documents

Located/read-only audited:

| Document | Location | Finding |
|---|---|---|
| `relatorio-consolidado-anual-2025.xlsx` | `C:\Users\joseo\Downloads` (15,194 B) | XP position report; sheet `Posição - Ações`; contains ITSA4/JHSF3/SAPR4 quantities and closing prices; **no acquisition cost/date**; prior institution XP, account `395072` |
| `APP_15H_DOCUMENTARY_SEARCH.md` | repo `docs/owner-validation` | Prior local documentary search: no primary pre-2019 cost documents found |
| `APP_15H_COST_EVIDENCE_RESULT.md` | repo `docs/owner-validation` | Prior cost-evidence result context |
| `itsa4-residual-investigation.md` | repo `docs/product` | Prior residual investigation context |

No original broker trade confirmation, prior-broker cost statement, custody transfer statement
or receipt was found in the repository or the audited local search. The XP position report is
supporting evidence only; it is not ingested, copied into the repo, or used as cost.

---

## R. Evidence Types

| Type | What it proves | Present? |
|---|---|---|
| Transfer record (ledger) | quantity, date, destination account/institution, source B3 | Yes |
| Broker position report (XP) | position, quantity, prior broker | Yes (external, not ingested) |
| Owner-confirmed cost evidence | quantity covered, acquisition date, unit/total cost | Yes (VERIFIED, `MANUAL_CONFIRMED`) |
| Primary broker trade confirmation | original acquisition price, fees, date, broker | **No** |
| Prior-broker cost/custody statement | average cost and acquisition history at origin | **No** |
| Custody transfer statement | source institution, actual transfer date, quantity | **No** |

---

## S. Evidence Sufficiency Rules

R3B uses the following explicit rule (adapted to the Atlas model):

A transfer cost is eligible for a **preview** only when all of the following are true:

1. the verified evidence covers the full transferred quantity;
2. an original acquisition date is present;
3. a historical cost (unit or total) is present;
4. the source/reference and confirmation are recorded;
5. the evidence is visible to the human reviewer.

It reaches **`READY_FOR_PREVIEW`** only when the strength is `PRIMARY` or `SUPPORTING`.
An **`OWNER_DECLARATION_ONLY`** source (the current owner data) remains
**`READY_FOR_HUMAN_CONFIRMATION`**: the facts are present, but a human must confirm the
evidence and the policy before any preview/persistence. Incomplete coverage is
`PARTIAL_EVIDENCE`; no evidence is `NOT_READY`.

**Prohibited as evidence:** market price, current position, current average cost, patrimony,
transfer value, current broker position, implied average, heuristics, tax report without cost,
and any text-only assertion.

---

## T. Evidence Strength

| Strength | Definition | Current owner data |
|---|---|---|
| `PRIMARY` | Imported/official broker trade confirmation or cost statement with document reference | No |
| `SUPPORTING` | Imported position/custody report that supports quantity/provenance but not the full cost/date | External XP report only (not canonical/ingested) |
| `OWNER_DECLARATION_ONLY` | Verified cost facts entered/confirmed by the owner without a primary document reference | **Yes** |
| `INSUFFICIENT` | No verified cost evidence or incomplete/ambiguous | No |

The canonical API reports `OWNER_DECLARATION_ONLY` for all three. The XP report does not
elevate the canonical strength because it lacks cost/date and is not ingested.

---

## U. Evidence Checklist — ITSA4

| Item | Status | Detail |
|---|---|---|
| Original quantity | `PRESENT` | transfer `1200.54`; evidence covers `1200.54` |
| Original acquisition date | `PRESENT` | `2018-10-10` (owner-confirmed) |
| Historical cost | `PRESENT` | `9700.3632` BRL; `8.08`/share |
| Prior broker | `MISSING` (canonical) | external XP report identifies XP, but the evidence is not registered/ingested |
| Supporting document | `MISSING` | owner-confirmed evidence; no primary cost document |

**Human request:** XP cost statement / original trade notes for the 2018-10-10 acquisition
(quantity, price, fees), plus the custody transfer statement showing the source institution and
actual transfer date. Do not use the 2025 closing price `11.68`.

---

## V. Evidence Checklist — JHSF3

| Item | Status | Detail |
|---|---|---|
| Original quantity | `PRESENT` | transfer `600`; evidence covers `600` |
| Original acquisition date | `PRESENT` | `2018-10-10` (owner-confirmed) |
| Historical cost | `PRESENT` | `4488` BRL; `7.48`/share |
| Prior broker | `MISSING` (canonical) | external XP report identifies XP, not ingested |
| Supporting document | `MISSING` | owner-confirmed evidence; no primary cost document |

**Human request:** XP cost statement / original trade notes for `600` shares, plus the custody
transfer statement. Do not use the 2025 closing price `7.93`.

---

## W. Evidence Checklist — SAPR4

| Item | Status | Detail |
|---|---|---|
| Original quantity | `PRESENT` | transfer `3300`; evidence covers `3300` |
| Original acquisition date | `PRESENT` | `2018-10-10` (owner-confirmed) |
| Historical cost | `PRESENT` | `11451` BRL; `3.47`/share |
| Prior broker | `MISSING` (canonical) | external XP report identifies XP, not ingested |
| Supporting document | `MISSING` | owner-confirmed evidence; no primary cost document |

**Human request:** XP cost statement / original trade notes for `3300` shares, plus the custody
transfer statement. Do not use the 2025 closing price `7.83`.

---

## X. Reconstruction Readiness

| Asset | Strength | Readiness | Coverage | Missing primary document | Blockers |
|---|---|---|---:|---|---|
| ITSA4 | `OWNER_DECLARATION_ONLY` | `READY_FOR_HUMAN_CONFIRMATION` | 100% | Yes | human confirmation; primary document; prior broker |
| JHSF3 | `OWNER_DECLARATION_ONLY` | `READY_FOR_HUMAN_CONFIRMATION` | 100% | Yes | human confirmation; primary document; prior broker |
| SAPR4 | `OWNER_DECLARATION_ONLY` | `READY_FOR_HUMAN_CONFIRMATION` | 100% | Yes | human confirmation; primary document; prior broker |

Summary from the live endpoint:

```json
{"total":3,"readyForPreview":0,"readyForHumanConfirmation":3,"partialEvidence":0,"notReady":0,"primaryDocumentMissing":3}
```

**Phase verdict interpretation:** the phase is `READY_FOR_PREVIEW` because the factual
evidence (quantity, date, cost) is sufficient to build a **zero-write preview**. The per-record
readiness is `READY_FOR_HUMAN_CONFIRMATION` because the cost/date source is owner-confirmed.
Persistence remains **not authorized**.

A synthetic fixture with a **primary imported brokerage note** and full coverage reaches
`READY_FOR_PREVIEW` in the automated tests; it was not inserted into the owner DB.

---

## Y. Workbench Integration

- The R3A transfer cards now render a read-only link:
  **`Ver detalhes da transferência`** → `#/portfolio/transfer-evidence/<gapId>`.
- The link is generic: it appears for any gap with
  `code === TRANSFER_IN_COST_INCOMPLETE`; there is no ticker-specific branch.
- The detail route is `TransferEvidenceRoute` and the panel is `TransferEvidenceDetail`.
- The detail shows:
  - transfer facts (quantity, date, account, institution, source, currency);
  - current ledger position and cost status (`—` for unknown total/average);
  - evidence coverage, total cost, unit costs, acquisition dates, strength;
  - checklist (quantity, date, cost, prior broker, supporting document);
  - evidence present and missing;
  - impacted metrics/presets and tax-impact summary;
  - a preview design block marked **not writable**;
  - no mutation action.
- Back link: `← Pendências históricas` to the R3A workbench.
- The R3A workbench itself is unchanged except for the read-only link; its filters, grouping,
  sorting and no-write invariant remain intact.

---

## Z. API Contract

**Endpoint:** `GET /api/v1/portfolios/:portfolioId/performance/transfer-evidence`

- Read-only; no request body; no mutation.
- Authentication: bearer/owner session; the portfolio is derived from the authenticated
  principal.
- Anti-enumeration: 404 for missing/other-user portfolios; 401 unauthenticated.
- No new persisted table; no migration.
- Response envelope: `{ data: { portfolioId, summary, records[] } }`.
- `summary`: `total`, `readyForPreview`, `readyForHumanConfirmation`, `partialEvidence`,
  `notReady`, `primaryDocumentMissing`.
- Each record: `gapId`, `traceIds`, `transactionId`, `portfolioId`, `accountId`,
  `accountName`, `institutionId`, `institutionName`, `institutionType`, `asset`, `type`,
  `tradeDate`, `settlementDate`, `currency`, `quantity`, `source`, `provider`, `externalId`,
  `notes`, `createdAt`, `currentPosition`, `quantityProvenance`, `appliedTransfer`,
  `evidence`, `evidencePresent`, `evidenceMissing`, `checklist`, `readiness`,
  `impactedMetrics`, `affectedPresets`, `taxImpactSummary`, `previewDesign`.
- All monetary/quantity values are decimal strings; unknown cost is `null`, never `0`.
- `previewDesign.writeReady` is always `false` in R3B.
- No internal Prisma types are exposed; the controller returns the read model only.
- Live result: **HTTP 200**, **207 ms** cold; 3 records; 404 and 401 verified.

---

## AA. Deep-Link

| Asset | R3A gap ID | Detail URL |
|---|---|---|
| ITSA4 | `evg_3e4ae2299545c8e8` | `#/portfolio/transfer-evidence/evg_3e4ae2299545c8e8` |
| JHSF3 | `evg_18dd36c3338af58a` | `#/portfolio/transfer-evidence/evg_18dd36c3338af58a` |
| SAPR4 | `evg_9eaacd8823145051` | `#/portfolio/transfer-evidence/evg_9eaacd8823145051` |

The detail resolves the record by canonical `gapId` or by any trace ID. The R3A card link uses
the canonical gap ID. Returning to the workbench preserves the R3A context.

---

## AB. Authorization

- The use-case validates ownership via `PORTFOLIO_REPOSITORY` before any read.
- The client never sends `userId`, `taxSubjectId` or portfolio ownership claims.
- Live unauthenticated request: **401**.
- Live random portfolio with the local desktop header: **404**.
- Cross-portfolio access is indistinguishable from a missing portfolio (anti-enumeration).
- No `403` was introduced.

---

## AC. Zero-Write Proof

Focused zero-write probe (read-only endpoint call, same owner DB):

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| `transactions` | 172 | 172 | 0 |
| portfolio transactions | 157 | 157 | 0 |
| `cost_basis_evidence` | 14 | 14 | 0 |
| `annual_opening_position_inputs` | 0 | 0 | 0 |
| `fx_events` | 0 | 0 | 0 |
| `market_quotes` | 51,486 | 51,486 | 0 |
| `benchmark_observations` | 3,489 | 3,489 | 0 |

The endpoint returned **200** during the probe. No transaction, transfer, cost basis,
position, quote, benchmark, fiscal or cash-flow row was created/updated/deleted. No migration
was added. The external XP report was opened read-only and was not copied into the repository
or ingested. No backup was created because the phase is strictly read-only and no write path
exists.

---

## AD. Traceability

| Asset | Transaction ID | R3A gap ID | Opening trace ID |
|---|---|---|---|
| ITSA4 | `a994483b-f884-4d17-86cf-4e9b58b2038e` | `evg_3e4ae2299545c8e8` | `evg_9981d47df1c10f9e` |
| JHSF3 | `04dd37d7-d41a-46c5-800b-314a4a690bbb` | `evg_18dd36c3338af58a` | `evg_f6cd6deb6cbbc175` |
| SAPR4 | `aa9fae27-92e3-4503-a0af-bd900843d396` | `evg_9eaacd8823145051` | `evg_68e7a479783fbb75` |

The detail record's `traceIds` includes both the transfer fingerprint and the
`INCOMPLETE_OPENING_POSITION_HISTORY` fingerprint. The R3A gap ID and the R3B `gapId` are
identical; no parallel gap was created.

---

## AE. Gap ID Stability

The gap ID is a deterministic SHA-256 fingerprint over:

- `code = TRANSFER_IN_COST_INCOMPLETE`
- `scope = ASSET`
- sorted affected `assetId`s
- evidence dates (ignored for `ASSET` scope)

Therefore:

- repeated refreshes produce the same IDs;
- the three assets produce three distinct IDs;
- changing the R3A preset does not churn the transfer ID;
- no random UUID is used;
- the R3A and R3B IDs match exactly (verified live and in the pure test).

---

## AF. Preview Contract Design

A future `TRANSFER_IN_COST_PREVIEW_V1` (design only; not persisted in R3B):

```ts
{
  gapId: string;
  transactionId: string;
  assetId: string;
  ticker: string;
  transferredQuantity: string;       // exact decimal
  historicalAcquisitionDate: string; // LocalDate YYYY-MM-DD
  historicalCost: string | null;     // Money decimal, null if unresolved
  currency: string;
  evidenceRefs: Array<{
    evidenceId: string;
    evidenceType: string;
    source: string;
    status: string;
    sourceReference: string;
  }>;
  before: {
    costBasisStatus: 'INCOMPLETE';
    totalCost: null;
    averageCost: null;
  };
  after: {
    hypotheticalCostBasisStatus: 'KNOWN';
    hypotheticalTotalCost: string;
    hypotheticalAverageCost: string;
  };
  confidenceImpact: {
    impactedMetrics: string[];
    affectedPresets: string[];
    expectedReadiness: 'READY_FOR_PREVIEW';
  };
  taxImpactSummary: {
    status: 'POTENTIALLY_MATERIAL';
    detailKey: string;
  };
  ledgerFingerprint: string;         // deterministic input fingerprint
  writeReady: false;                 // always false before human confirmation
  blockers: string[];
}
```

R3B does **not** return this object from a mutation endpoint and does **not** persist it. The
design is included so the next phase can build a zero-write preview with the same evidence
vocabulary.

---

## AG. Human Confirmation Design

A future write (R3B-R1 or later) must require, in order:

1. a generated preview with the evidence visible;
2. human review of quantity, date, cost and source;
3. explicit confirmation of the evidence strength and any missing primary document;
4. an idempotency key/ledger fingerprint;
5. stale-state protection (the ledger/evidence must not have changed since the preview);
6. an append-only correction/event; no destructive mutation of the immutable transfer;
7. a post-write audit record.

R3B exposes the preview design and the blockers but never the write action.

---

## AH. Idempotency Design

For a future reconstruction:

- derive a deterministic key from `(portfolioId, transactionId, evidenceFingerprint,
  targetCostBasis, ledgerFingerprint)`;
- if the same key was already applied, return the existing result;
- if a different revision/evidence is presented, create a new auditable revision;
- never delete or edit the original `TRANSFER_IN`;
- never create a duplicate acquisition/transfer for the same evidence.

No idempotency record was created in R3B because there was no write.

---

## AI. Stale-State Protection

A future preview must include:

- the ledger fingerprint at preview time;
- the evidence fingerprint (verified rows + source references);
- a comparison on confirmation; if the fingerprint changed, reject the confirmation and
  require a new preview;
- invalidation when a new transaction, correction, evidence revision or acquisition-date change
  occurs;
- no silent reapplication.

The current evidence has no `supersedesId` link between v1 and v2; a future policy should
normalize the evidence stream before persistence so only the current verified revision is used.

---

## AJ. Test — Discovery

`tests/performance/app-23d-r3b-transfer-evidence.test.ts`:

- locates the three assets and produces the exact R3A gap IDs;
- asserts 100% coverage, acquisition date and total costs;
- asserts three distinct IDs and the expected summary.

**PASS** (10/10 in the R3B file; 16 files / 134 tests in `test:performance`).

---

## AK. Test — Missing Cost

A fixture with no cost evidence yields:

- `readiness = NOT_READY`;
- `strength = INSUFFICIENT`;
- missing historical cost and acquisition date;
- no invented cost.

**PASS.**

---

## AL. Test — Full Evidence Fixture

A synthetic fixture with a primary imported brokerage note and full coverage yields:

- `readiness = READY_FOR_PREVIEW`;
- `strength = PRIMARY`;
- `writeReady = false`;
- only the human-confirmation blocker remains.

No fake evidence was inserted into the owner DB.

**PASS.**

---

## AM. Test — No Market Heuristic

A fixture with current total cost `9700.3632` and current average `8.08` but no cost evidence
still yields `NOT_READY` and `INSUFFICIENT`. Market/current values cannot satisfy the evidence
checklist.

**PASS.**

---

## AN. Test — Owner Declaration

A full owner-confirmed fixture (`MANUAL_CONFIRMED`) yields
`OWNER_DECLARATION_ONLY` / `READY_FOR_HUMAN_CONFIRMATION`, never `READY_FOR_PREVIEW`.

**PASS.**

---

## AO. Test — Traceability

The detail `gapId` equals the R3A transfer gap; `traceIds` includes the opening-history
fingerprint; the three assets remain distinct.

**PASS.**

---

## AP. Test — Multi-Asset

The three assets are processed independently; no merging and no ticker-specific branch.

**PASS.**

---

## AQ. Test — No Duplication

Repeated derivation of the same inputs produces the same gap IDs, readiness and status.

**PASS.**

---

## AR. Test — Authorization

- use-case 404 for a missing portfolio;
- use-case 404 for another user's portfolio;
- live 401 without authentication;
- live 404 for a random portfolio.

**PASS.**

---

## AS. Test — Zero Write

Live before/after counts are identical (see AC), including `cost_basis_evidence` (14),
transactions (172), quotes (51,486) and benchmarks (3,489).

**PASS.**

---

## AT. UI Tests

- `tests/app/app-23d-r3b-transfer-detail.test.tsx` (3 tests):
  facts, readiness/strength, coverage/cost/date, checklist, evidence present/missing,
  preview "not writable", no mutation action, no raw enums.
- `tests/ui/portfolio-performance-transfer-evidence.test.ts` (3 tests):
  Portuguese labels, `—` for unknown cost, formatted cost/date, checklist statuses,
  no raw enum/key leakage, summary mapping.
- `tests/app/app-23d-r3a-workbench.test.tsx` adds the transfer detail link assertion.

**PASS** (all 6 R3B UI/VM/detail tests plus the 5 R3A workbench tests).

---

## AU. R3A Regression

- `test:performance`: 16 files / 134 tests **PASS** (R3A included).
- `test:performance-ui`: 9 files / 66 tests **PASS**.
- targeted app suite (R3 + R3A + R3B + HOTFIX-02 + R15): 6 files / 24 tests **PASS**.
- The R3A workbench filters, grouping, sorting, copy and no-write invariant are unchanged;
  the only addition is the read-only transfer detail link.

**PASS.**

---

## AV. R3 Regression

- `tests/performance/app-23d-r3-confidence.test.ts`: 13 tests **PASS**.
- `tests/ui/portfolio-performance-confidence-r3.test.ts`: 5 tests **PASS**.
- `tests/app/app-23d-r3-confidence-ui.test.tsx`: 4 tests **PASS**.
- Confidence math was not modified; R3B only consumes/extends the evidence gap read models.

**PASS.**

---

## AW. HOTFIX-02 Regression

- `tests/performance/app-23d-r2-hotfix02-none-series-and-xirr-reason.test.ts`: 13 tests **PASS**.
- `tests/app/app-23d-r2-hotfix02-none-series-xirr.test.tsx`: 2 tests **PASS**.
- Series/XIRR reason semantics and rendering are unchanged.

**PASS.**

---

## AX. R15 Regression

- `tests/app/app-23c-r4a-r15-foreign-performance-history-ux.test.tsx`: 7 tests **PASS**.
- `tests/app/app-23c-r4a-r15-hotfix01-entrypoint.test.tsx`: 3 tests **PASS**.
- International performance/history remains intact.

**PASS.**

---

## AY. Fiscal Regression

- `pnpm test:tax-engine`: **828/829 tests pass**; the only failure was a **time-budget
  assertion** in `annual-tax-reporting-fuzz.test.ts` (`68,381 ms` vs `45,000 ms`) under the
  full parallel load.
- The same file rerun alone: **PASS** in `13,950 ms` (10,000 deterministic cases).
- The run also logged 6 unhandled `[vitest-worker]: Timeout calling "onTaskUpdate"` worker-RPC
  errors under the same load; these are harness timeouts, not fiscal assertions.
- No fiscal assertion failed; no fiscal code, table, rule, DARF, IRPF or tax API changed.
- The R3B diff contains no `packages/tax-engine`, `@atlas/fiscal` or Prisma tax changes.

**PASS (fiscal behavior); one load-sensitive timing assertion documented.**

Architecture note: the full `test:architecture` suite has **12 pre-existing stale failures**
in 11 unrelated files (migration count expectations `51` vs current `52`, and unrelated
contribution-insights/operations client checks). The R3B-relevant
`tests/architecture/dependency-boundaries.test.ts` passes **15/15**, including the zero
client financial math gate. No R3B file appears among the failures.

---

## AZ. Typecheck

`pnpm typecheck`: **29/29 tasks passed**, zero TypeScript errors.

---

## BA. Performance

- `GET /performance/transfer-evidence`: **207 ms** cold on the installed pilot.
- One ledger replay for the portfolio state + one cost-evidence query per transfer; no full
  historical valuation/series computation, no benchmark fetch, no scenario/risk rebuild.
- The endpoint reads 3 transfers and 14 evidence rows; bounded by transfer count.
- The UI uses a 60 s `staleTime` query; no polling.
- The R3A evidence-gap endpoint and caches remain unchanged.

---

## BB. Build

- **Build ID:** `0.4.0+2e9da8cdbc7d`.
- Frontend chunk: `index-DQ3nfwHj.js` (984.44 kB), contains `transfer-evidence`,
  `Ver detalhes da transferência` and `Detalhe da Transferência`.
- Built installer:
  - `apps/atlas-app/src-tauri/target/release/bundle/nsis/Atlas_0.4.0_x64-setup.exe`
  - size `44,231,100` bytes
  - SHA-256 `96B79664B45AAC8B0EB8B5FC879E45F8C3328AF3E63D2CD507127B43FAC7A3E5`
- Built/installed API bundle:
  - size `9,853,711` bytes
  - SHA-256 `12F06E937039E5C6669BE734B268CF62279B98C4139200D00143366EAA5D2EE5`
- Built/installed `atlas-app.exe`:
  - size `12,109,824` bytes
  - SHA-256 `B759DFAF17D663B7FB8C08A54F2265C78FFC066342C071779F3CAFBC0465D7F2`
- Runtime manifest:
  - `atlasVersion 0.4.0`
  - `buildId 0.4.0+2e9da8cdbc7d`
  - `schemaExpectedMigrations 52`.

---

## BC. Pilot Reinstall

- Silent NSIS install (`/S`) exited `0`.
- Pilot relaunched.
- Installed manifest `buildId: 0.4.0+2e9da8cdbc7d`.
- Installed runtime bundle identical to the build (`9,853,711` bytes / `12F06E...`).
- Installed `atlas-app.exe` (`12,109,824` bytes / `B759DF...`).
- The installed pilot served the new endpoint immediately after relaunch.

---

## BD. Runtime Health

- `/health`: `status: ok`, service `atlas-api`.
- `/ready`: database connected, migrations `applied 52 / expected 52`, `up_to_date`.
- `GET /performance/transfer-evidence`: 200.
- 401/404 validated on the installed pilot.

---

## BE. Owner Final Audit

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

The owner financial tables are exact and unchanged. The public quote count is natural public
data ingestion, not an owner write. The 14 evidence rows are pre-existing and unchanged by
R3B.

---

## BF. Stable Installer Integrity

`release/0.4.0/Atlas_0.4.0_x64-setup.exe` was **not touched**:

- Size: `44,117,123` bytes
- SHA-256: `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898`

The new R3B installer lives only under
`apps/atlas-app/src-tauri/target/release/bundle/nsis/`.

---

## BG. Git Diff

Source commit `2e9da8c` (19 files, `+2683 / -1`):

- API: `performance-transfer-evidence.ts`, `get-transfer-evidence.use-case.ts`,
  `transfer-evidence-read-models.ts`, `performance.controller.ts`, `application.module.ts`.
- UI: `TransferEvidenceDetail.tsx`, `TransferEvidenceRoute.tsx`,
  `portfolio-transfer-evidence.view-model.ts`, `HistoricalEvidenceWorkbench.tsx`,
  `App.tsx`, `api.ts`, `hooks.ts`, `packages/ui/src/index.ts`.
- Tests: R3B performance/UI/app tests; R3A workbench link assertion.
- Scripts: read-only discovery and endpoint probe.

No schema/migration, tax, ledger-write, quote-write or benchmark-write change.

---

## BH. Commit

- Source: `2e9da8cdbc7daa2f3f64daa00df49a79cc8f8db6`
  (`feat(APP-23D-R3B): read-only transfer-in evidence discovery and detail`).
- Report: committed separately after generation (see `git log`).
- No push.

---

## BI. Push

**NOT_EXECUTED.**

---

## BJ. Human Retest Instructions

1. Open the reinstalled pilot `0.4.0+2e9da8cdbc7d`.
2. Go to **Carteira → Rentabilidade**.
3. Expand **“Por que esta rentabilidade é parcial?”**.
4. Click **“Ver pendências históricas”**.
5. In a transfer card (ITSA4, JHSF3 or SAPR4), click **“Ver detalhes da transferência”**.
6. Verify the detail shows:
   - quantity and `31/12/2025`;
   - account `Custódia Principal`, institution `B3 / Corretora Principal`;
   - current ledger cost `Custo incompleto` and `—` for unknown total/average;
   - coverage `100,00%`;
   - historical costs `R$ 9.700,36` (ITSA4), `R$ 4.488,00` (JHSF3),
     `R$ 11.451,00` (SAPR4);
   - acquisition date `10/10/2018`;
   - strength `Declaração do titular`; readiness `Requer confirmação humana`;
   - checklist: quantity/date/cost `Comprovado`; prior broker/document `Faltando`;
   - evidence present and missing lists;
   - impact metrics/presets and tax-impact note;
   - preview design **“Gravação permitida nesta fase: não”**;
   - **no** fix/apply/infer/upload button.
7. Return to the workbench; confirm the 14 R3A gaps, filters, grouping and R3 badges are
   unchanged.
8. Confirm the international R15 section is still visible.
9. Confirm no owner balance/position/cost changed.

Expected: the Atlas makes clear that the transfer **proves the position arrived**, that the
owner-confirmed cost facts are present, that a primary cost/custody document is still missing,
and that no write will occur without a future preview and explicit human confirmation.

---

## BK. Evidence Still Required From User

For **each** of ITSA4, JHSF3 and SAPR4, the user should locate:

1. **Original broker trade confirmation / notas de corretagem** for the acquisition dated
   `2018-10-10` (or the actual documented acquisition date), showing quantity, price, fees and
   the broker.
2. **Prior-broker cost/custody statement** from XP Investimentos (the position report already
   located is position-only and has no cost/date) with average cost and acquisition history.
3. **Custody transfer statement** showing the source institution, actual transfer date and
   quantity. The ledger records `2025-12-31` as the economic date; do not assume the actual
   transfer instruction date is the same.
4. If available, the **IRPF / cost declaration** that actually contains the acquisition cost;
   a tax report without the cost is not sufficient.
5. A document reference/hash for the owner-confirmed evidence rows, if the owner has the
   underlying broker note.

**Do not** use the XP 2025 closing prices (`11.68`, `7.93`, `7.83`), the current position, the
current average, the transfer value or the portfolio patrimony as cost. **Do not** infer the
acquisition date from the transfer date.

The external report path is:
`C:\Users\joseo\Downloads\relatorio-consolidado-anual-2025.xlsx`
(sheet `Posição - Ações`, target rows for ITSA4/JHSF3/SAPR4). It is supporting evidence for
quantity/prior broker only and was not ingested.

---

## BL. Recommended Next Phase

Because the evidence facts are present but owner-confirmed and primary documentation is still
absent, the recommended next phase is:

**`APP-23D-R3B-R1 — TRANSFER_IN COST RECONSTRUCTION PREVIEW`**

- zero-write preview first;
- show before/after cost, evidence references, confidence impact and tax-impact summary;
- require explicit human confirmation;
- do not persist until the human gate and idempotency/stale-state protections are satisfied;
- if the user provides primary documents, ingest them as evidence references first (with
  provenance/hash), then preview.

If the user cannot provide primary transfer documents, the alternative next phase is
`APP-23D-R3C — DOMESTIC CORPORATE ACTION EVIDENCE RECONCILIATION`, leaving transfer
reconstruction pending.

Do **not** force persistence in R3B.

---

## BM. Final Verdict

**`APP_23D_R3B_TRANSFER_IN_EVIDENCE_DISCOVERY_IMPLEMENTED`**
**`APP_23D_R3B_TRANSFER_IN_EVIDENCE_READY_FOR_PREVIEW`**
**`APP_23D_R3B_READY_FOR_HUMAN_RETEST`**

`APP_23D_R3B_TRANSFER_IN_EVIDENCE_VALIDATED` is **pending the human retest**.

No failure code was triggered:

- `APP_23D_R3B_ZERO_WRITE_VIOLATION` — not triggered (owner tables exact; no endpoint write).
- `APP_23D_R3B_UNAUTHORIZED_COST_INFERENCE` — not triggered (no inferred cost; market/current
  values rejected).
- `APP_23D_R3B_UNAUTHORIZED_ACQUISITION_DATE_INFERENCE` — not triggered (date comes only from
  recorded evidence; no date inference from the transfer).
- `APP_23D_R3B_PREMATURE_LEDGER_MUTATION` — not triggered (no ledger mutation; preview design
  only).

The Atlas now knows exactly what is proven about each domestic transfer, what is still
missing, which document would resolve the gap, and that **no historical cost may be born from
an approximation**.
