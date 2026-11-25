# PROJECT ATLAS — APP-23D-R3B-R2
# TRANSFER_IN OWNER-DECLARED COST PERSISTENCE POLICY — ARCHITECTURE, AUDITABILITY & HUMAN GATE

- **Phase:** `APP-23D-R3B-R2 — OWNER-DECLARED COST PERSISTENCE POLICY`
- **Mode:** Policy + read-only disclosure. **Zero owner write. Persistence hard-disabled.**
- **Base phase:** `APP_23D_R3B_R1_TRANSFER_IN_COST_PREVIEW_VALIDATED` (preserved)
- **Source commit:** `3807a527ef5daeacb3eb753f32437d762a154e50`
- **Build ID:** `0.4.0+3807a527ef5d`
- **Runtime:** installed pilot `0.4.0+3807a527ef5d`, API `http://127.0.0.1:3001`, owner DB `atlas_local` (port 5434)
- **Owner portfolio:** `00000000-0000-4000-8000-000000000002`
- **Report generated:** `2026-11-25T20:10:00-03:00` (America/Sao_Paulo)

**Verdicts:**

- `APP_23D_R3B_R2_OWNER_DECLARED_COST_POLICY_IMPLEMENTED`
- `APP_23D_R3B_R2_ZERO_OWNER_WRITE_VALIDATED`
- `APP_23D_R3B_R2_APPEND_ONLY_RECONSTRUCTION_POLICY_DEFINED`
- `APP_23D_R3B_R2_READY_FOR_HUMAN_RETEST`

`APP_23D_R3B_R2_OWNER_DECLARED_COST_POLICY_VALIDATED` is **pending the human retest**.

No failure code was triggered:

- `APP_23D_R3B_R2_ZERO_WRITE_VIOLATION` — not triggered.
- `APP_23D_R3B_R2_FALSE_DOCUMENTARY_PROMOTION` — not triggered.
- `APP_23D_R3B_R2_TRANSFER_IMMUTABILITY_VIOLATION` — not triggered.
- `APP_23D_R3B_R2_FALSE_PERFORMANCE_COMPLETION` — not triggered.
- `APP_23D_R3B_R2_UNAUTHORIZED_TAX_REWRITE` — not triggered.
- `APP_23D_R3B_R2_PREMATURE_PERSISTENCE_ACTION_EXPOSED` — not triggered.

---

## A. Executive Summary

The phase answers one question:

> Can Atlas accept an explicit, confirmed owner declaration as the **operational** source of acquisition
> cost when the primary document is unavailable — without ever presenting that declaration as documentary proof?

**Answer: yes, conditionally.** The selected policy is **Policy C — Conditional Owner-Declaration Acceptance**,
implemented together with the permanent-provenance guarantees of Policy B and the dimension separation of
Policy D.

What changed in the product:

1. The transfer cost preview now carries a deterministic `policy` block
   (`OWNER_DECLARATION_COST_POLICY_V1`) that states eligibility, evidence strength, documentary status,
   required acknowledgements, gap transition, fiscal-review obligation and **`persistenceEnabled: false`**.
2. The transfer detail exposes a read-only, expandable **“Entender a política de custo declarado”** section
   that separates *operational cost confidence* from *documentary confidence*.
3. The future append-only reconstruction event, its provenance, bitemporal semantics, source-lot model,
   fingerprints, stale/duplicate/conflict gates and tax boundary are fully specified and exercised against
   an **in-memory** harness.
4. **No confirmation endpoint is exposed. No row is written. The original `TRANSFER_IN` is untouched.
   `OWNER_DECLARATION_ONLY` is never promoted. TWR stays PARTIAL. The documentary gap stays visible.**

The distinction the phase freezes permanently:

> “Eu consigo calcular usando este valor” ≠ “Eu possuo documentação primária que comprova este valor.”

---

## B. Starting Baseline

Owner DB `atlas_local` (port 5434), before the phase (and unchanged after):

| Metric | Value |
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

The generic baseline script still prints `BASELINE_MISMATCH` only because its fixed public-quote expectation
(`51,436`) predates the last public EOD ingestion. Every **owner financial** count is exact.

---

## C. Prior Phase State

Preserved in full:

- `APP_23D_R3_PERFORMANCE_CONFIDENCE_MODEL_VALIDATED`
- `APP_23D_R3A_HISTORICAL_EVIDENCE_WORKBENCH_VALIDATED`
- `APP_23D_R3B_TRANSFER_IN_EVIDENCE_VALIDATED`
- `APP_23D_R3B_R1_TRANSFER_IN_COST_PREVIEW_VALIDATED`

The preview ledger fingerprints are byte-identical to R3B-R1, proving the preview projection did not change:

| Asset | `expectedLedgerFingerprint` |
|---|---|
| ITSA4 | `1c03d82c4d43e95544db38154ebadc1dd3e9f02c136efef84b7399c773dfbc12` |
| JHSF3 | `1121b303dc3a5ced98d2a1fe22c04cb70aeae6a815ad74d09f691fa7cf4bfcee` |
| SAPR4 | `3171142574e32c7b884452ff66bcd87b01638c895f1510e49b1bdd2fda71dce1` |

The R3A workbench still reports 14 gaps, including the three `TRANSFER_IN_COST_INCOMPLETE` items in
`EVIDENCE_PENDING`.

---

## D. Owner Declaration Evidence

All three target cases remain `OWNER_DECLARATION_ONLY`, coverage 100%, primary document absent:

| Asset | Transfer qty | Declared cost | Declared acquisition | Evidence rows | Internal status |
|---|---:|---:|---|---|---|
| ITSA4 | `1200.54` | `9700.3632 BRL` | `2018-10-10` | 3 VERIFIED (1000 / 0.54 / 200) | `VERIFIED` |
| JHSF3 | `600` | `4488 BRL` | `2018-10-10` | 2 VERIFIED (400 / 200) | `VERIFIED` |
| SAPR4 | `3300` | `11451 BRL` | `2018-10-10` | 2 VERIFIED (2500 / 800) | `VERIFIED` |

Source: `cost_basis_evidence` (`source = MANUAL_CONFIRMED`, `sourceReference = app`/`app xp`), confirmed by the
owner on 2026-11-18/19, no document file or hash, no `supersedesId` on the current `v2` rows.

---

## E. Evidence Semantics

The phase formalises four independent facts about any evidence item:

| Fact | Meaning in Atlas |
|---|---|
| `internalRecordStatus` | The record was reviewed inside Atlas (`VERIFIED`). |
| `evidenceStrength` | Provenance class of the value (`PRIMARY`, `SUPPORTING`, `OWNER_DECLARATION_ONLY`, `INSUFFICIENT`). |
| `documentaryStatus` | Whether a primary document exists (`PRIMARY_DOCUMENT_PRESENT`/`ABSENT`). |
| `taxEvidenceStatus` | Whether the value is tax-documentable (`TAX_DOCUMENTED`/`OWNER_DECLARATION_ONLY`/`NONE`). |

A `VERIFIED` record status is **not** documentary strength. The API returns all four explicitly; the UI never
collapses them into one badge.

---

## F. VERIFIED vs Documentary Proof

The live preview separates the following and never mixes them:

- `evidence.strength = OWNER_DECLARATION_ONLY`
- `evidence.internalStatus = VERIFIED`
- `evidence.documentaryStatus = PRIMARY_DOCUMENT_ABSENT`
- `policy.documentaryPromotionAllowed = false`
- `policy.primaryDocumentRequiredForDocumentedStatus = true`

A record can be internally verified and still be documentary-incomplete. Policy C forbids any promotion from
`OWNER_DECLARATION_ONLY` to `PRIMARY_DOCUMENT`, `DOCUMENT_VERIFIED`, `BROKER_VERIFIED` or `TAX_DOCUMENTED`;
the promotion boolean is a literal `false` in the contract and is tested.

---

## G. Policy Alternatives

All four options were evaluated in the pure module `performance-transfer-cost-policy.ts`
(`TRANSFER_COST_POLICY_CATALOG`) and asserted by tests:

| # | Policy | Admissible | Selected |
|---|---|---|---|
| A | Never persist owner declaration | yes | no |
| B | Persist with permanent provenance warning | yes | no |
| C | Persist conditionally (quantity, coverage, explicit declaration, strong confirmation, no contradiction, full audit) | yes | **yes** |
| D | Separate operational cost from documentary cost | yes | no |

---

## H. Policy A

**Never persist owner declaration.** Only a primary document can become canonical cost.

Pros: maximum documentary purity; no risk of operational values being read as proof.

Cons: the cost of old transfers remains unknown forever; confidence cannot improve; it conflates
“I cannot calculate” with “I cannot prove”.

Not selected. Rejection recorded: *does not distinguish “cannot calculate” from “cannot prove”.*

---

## I. Policy B

**Persist with permanent provenance warning.**

Pros: unblocks operational calculation; provenance always explicit.

Cons: no acceptance criteria (quantity, coverage, contradiction); risks normalising incomplete or
contradictory declarations; does not separate operational, documentary and fiscal confidence.

Not selected. Rejection recorded: *missing an explicit, fail-closed conditional gate.*

Its **permanent provenance warning is retained** inside Policy C.

---

## J. Policy C

**Conditional persistence with permanent provenance.** Accepted only when **all** of the following hold:

1. covered quantity equals the transferred quantity exactly (100%);
2. a verified owner declaration exists with cost and acquisition date;
3. the declaration is explicit and human-confirmed (`confirmedAt` present);
4. no documentary contradiction (currency match, acquisition date not after custody);
5. sold + current quantity reconciles with the transferred quantity (when the position is fully
   transfer-originated);
6. a strong human gate is completed (two-step) at write time;
7. the audit trail is complete (event metadata, evidence ids/versions, fingerprints, policy version).

Selected. It is the only option that is simultaneously operational, auditable and honest.

---

## K. Policy D

**Separate “operational cost” from “documentary cost”.**

Pros: correct conceptual split; compatible with per-dimension confidence.

Cons: alone it does not define admissibility and can accept any value; “operational cost” can be misread as
final tax cost.

Not selected as an autonomous policy. Its **dimension separation is adopted as the measurement model of
Policy C**.

---

## L. Selected Policy

> **Policy C — Conditional Owner-Declaration Acceptance with Permanent Provenance Separation.**

Canonical identifier: `OWNER_DECLARATION_COST_POLICY_V1`.

Operational rule:

- owner declaration may become usable **operational cost basis** only after the explicit human gate;
- provenance stays `OWNER_DECLARATION_ONLY` forever;
- documentary status stays `PRIMARY_DOCUMENT_ABSENT` until a primary document arrives;
- future tax outputs must disclose the evidence weakness;
- the workbench keeps the documentary gap visible;
- an append-only reconstruction event records the decision;
- persistence is **disabled in R3B-R2**.

---

## M. Rationale

- The owner is the only remaining source of the historical fact; refusing it forever would permanently
  block cost/performance confidence.
- Accepting it without conditions would create a false equivalence between “declared” and “documented”.
- A conditional gate makes acceptance objective, testable, reproducible and fail-closed.
- The two dimensions (operational vs documentary) make the limitation permanent and visible in the product,
  not hidden inside a boolean.
- Versioning the policy (`..._V1`) allows a future, stricter policy to be introduced without rewriting
  history.

---

## N. User Risk

Residual risks, explicitly disclosed:

1. The declared cost may not match the real historical cost (the primary document is missing).
2. Applying it changes the cost basis consumed by later sales, therefore projected realized results.
3. It may change how a future tax review interprets the disposals.
4. It does **not** prove the prior broker or the original trade.
5. It does **not** fix external-flow, quote, corporate-action or opening-capital gaps.

Mitigations: permanent provenance, documentary badge, fiscal-review flag, explicit acknowledgements,
stale/duplicate/conflict gates, append-only event and (future) one-transfer-at-a-time human confirmation.

---

## O. Product Semantics

If a declared cost is applied in a future phase:

| Question | Answer |
|---|---|
| Cost basis becomes KNOWN? | **Yes, operationally** — `KNOWN` with basis `OWNER_DECLARATION`; never documented. |
| Documentary status remains INCOMPLETE? | **Yes** — `INCOMPLETE` / `PRIMARY_DOCUMENT_ABSENT`. |
| Performance confidence improves? | **Only the transfer-cost component**; TWR/opening/series remain `PARTIAL`. |
| Fiscal confidence remains partial? | **Yes** — `OWNER_DECLARATION_ONLY`, fiscal review required. |
| Workbench gap closes or changes category? | **Neither closes nor disappears**: it becomes `OWNER_DECLARATION_APPLIED` **plus** `DOCUMENTARY_EVIDENCE_PENDING`. |

---

## P. Confidence Dimensions

Four independent dimensions are modelled (and exposed in the preview):

1. **Cost calculation confidence** — can Atlas compute a cost?
   `COMPLETE | PARTIAL | UNAVAILABLE` with basis `UNKNOWN_COST | OWNER_DECLARATION | PRIMARY_DOCUMENT`.
2. **Documentary confidence** — is there primary proof?
   `DOCUMENTED | INCOMPLETE` with `primaryDocument PRESENT | ABSENT`.
3. **Tax evidence confidence** — is the value tax-documentable?
   `TAX_DOCUMENTED | OWNER_DECLARATION_ONLY | NONE`.
4. **Performance confidence** — the R3 TWR/series/opening status plus a transfer-cost component
   `OPEN | OPERATIONALLY_RESOLVED`, with explicit `documentaryGapRemains` and `externalFlowGapRemains`.

Live projection for the three assets:

| Dimension | Now | If applied operationally |
|---|---|---|
| Cost calculation | `PARTIAL` / `UNKNOWN_COST` | `COMPLETE` / `OWNER_DECLARATION` (documented = false) |
| Documentary | `INCOMPLETE` / `ABSENT` | `INCOMPLETE` / `ABSENT` |
| Tax evidence | `OWNER_DECLARATION_ONLY` | `OWNER_DECLARATION_ONLY` |
| Performance TWR | `PARTIAL` | `PARTIAL` |
| Transfer-cost component | `OPEN` | `OPERATIONALLY_RESOLVED` |

---

## Q. Gap Transition Model

A closed transition vocabulary is introduced **without mutating the R3A gap enum**:

| State | Meaning |
|---|---|
| `EVIDENCE_PENDING` | Current state (owner declaration exists, primary document absent). |
| `OWNER_DECLARATION_APPLIED` | Operational cost recognised by the future event. |
| `DOCUMENTARY_EVIDENCE_PENDING` | Primary document still absent (coexists with the state above). |
| `DOCUMENTED` | Primary document obtained; terminal documentary state. |
| `REJECTED` | Owner declined to apply the declaration. |

The workbench renders **two badges** in the applied state:
`Custo aplicado por declaração do titular` + `Documento primário pendente`.
The gap is never silently removed while the primary document is missing.

---

## R. Append-Only Decision

- The original `TRANSFER_IN` is **never modified** (not its quantity, date, account, group id, notes or
  metadata).
- No compensating/rectifying ledger transaction is created. A cost reconstruction is not a correction of the
  custody event; the custody event is correct.
- The future persistence is a dedicated **append-only reconstruction record** (one event per decision),
  immutable, with revisions represented by new rows (supersede), never `UPDATE`/`DELETE`.
- This follows the repository's existing append-only precedent (`transaction_rectifications`,
  `cost_basis_evidence`, fiscal canonical inputs).

---

## S. Reconstruction Event Model

Chosen conceptual event: **`HISTORICAL_ACQUISITION_RECONSTRUCTION_EVENT`** (version `1`), materialised as an
append-only reconstruction record — **not** as a new ledger transaction type.

Why not a new `TransactionType`:

- the ledger enum is exhaustively dispatched by the Portfolio Engine and mapped by the Tax Engine
  (`TRANSACTION_TYPES`, 17 values); adding a type would require engine + tax changes and risks the event being
  treated as a trade, cash flow or income;
- the reconstruction must not create cash movement, quantity change, a new aporte or a fictitious commission;
- the existing `TRANSFER_IN` cannot be paired without editing its `transferGroupId`, which is forbidden.

Why not `TransactionRectificationRecord`: rectification implies the original event was wrong and requires
compensating/replacement legs, which would duplicate quantity. The transfer is right; only its cost is unknown.

Application semantics (future): the event is consumed by the **replay input builder**, which materialises the
same deterministic in-memory source-lot + transfer-pair transform already validated by R3B-R1. The Portfolio
Engine therefore consumes cost lots without any change to cash, quantity or market value, and without a second
source of truth for positions.

---

## T. Event Metadata

The pure planner emits (and tests assert) all required metadata:

- `eventId` (deterministic SHA-256 over source transfer + policy version + evidence fingerprint),
  `eventType`, `eventVersion`, `policyVersion`, `policyId`;
- `portfolioId`, `assetId`, `ticker`, `sourceTransferTransactionId`, `sourceTransferTradeDate`,
  `destinationAccountId`, `destinationInstitutionName`;
- `sourceLot` (origin custody, acquisition date, lots, prior institution);
- `quantityCovered`, `declaredHistoricalCost`, `currency`;
- `evidenceStrength = OWNER_DECLARATION_ONLY`, `evidenceRecordIds`, `evidenceFingerprint`,
  `documentaryStatus = PRIMARY_DOCUMENT_ABSENT`;
- `sourceType = OWNER_DECLARATION_CONFIRMED`, `sourceReference`, `reason`;
- `humanActor { principalId, acknowledgementKey }`, `confirmedAt`;
- `bitemporal`;
- `soldQuantityAudit` (sold, remaining, cost consumed, remaining cost, recalculation flag);
- `taxConsequences`;
- `performanceConsequences`;
- `immutability` flags.

---

## U. Policy Versioning

`OWNER_DECLARATION_COST_POLICY_VERSION = 'OWNER_DECLARATION_COST_POLICY_V1'`.

- Persisted on the evidence fingerprint, the reconstruction event and the future audit record.
- A confirmation with any other version fails closed (`TRANSFER_RECONSTRUCTION.POLICY_VERSION_MISMATCH`, 409).
- A future stricter policy becomes `_V2`; existing `_V1` events keep their meaning and are never rewritten.
- The UI exposes the version in a small **“Referência de auditoria”** line (governance identifier, not a raw
  financial enum).

---

## V. Effective Date

`bitemporal.effectiveFinancialDate = 2018-10-10` (owner-declared acquisition).

It is the **economic origin of the cost lot**, used for cost semantics and audit. It is **not** a new custody
date and does not create a position in Atlas in 2018.

---

## W. Recorded Date

`bitemporal.systemRecordedAt = confirmedAt` (injected by the application at confirmation time).

It is the technical audit timestamp of the human decision, independent of the economic date.

---

## X. Bitemporal Semantics

Three dates are preserved simultaneously:

| Field | Value (future) |
|---|---|
| Effective financial date | `2018-10-10` |
| Effective custody date | `2025-12-31` (the real `TRANSFER_IN`) |
| System recorded date | confirmation timestamp |
| `appliedAt` | `CUSTODY_DATE_BOUNDARY` |
| `ledgerOrderKey` | `<custodyDate>::<systemRecordedAt>::<eventId>` |

The event is applied at the **custody boundary**, never backdated into 2018. This prevents impossible custody
before the transfer and keeps replay deterministic (`tradeDate ASC, createdAt ASC, id ASC` for ledger rows;
the reconstruction is resolved at the custody date).

---

## Y. Source Lot Model

The event represents:

1. a historical acquisition lot that existed **outside** the tracked account
   (`sourceLot.originCustody = EXTERNAL_UNTRACKED_ACCOUNT`);
2. transferred into the tracked destination account on `2025-12-31`.

`destinationAccountCustodyOnAcquisitionDate = false` is explicit. The lot structure is preserved
(ITSA4 3 lots; JHSF3 2; SAPR4 2); no collapse into an averaged single lot.

---

## Z. Account Boundary

- The destination account/institution is `Custódia Principal` / `B3 / Corretora Principal`
  (`destinationAccountId`, `destinationInstitutionName`).
- The event does **not** claim the asset was custodied there in 2018.
- The source account is not invented; it is explicitly external/untracked.

---

## AA. Prior Broker Unknown

`sourceLot.priorInstitution.status = UNKNOWN`, `name = null`, `accountReference = null`.
The event text never contains `XP INVESTIMENTOS`; a test asserts this.

**Discrepancy audit (§93):** the UI shows `B3 / Corretora Principal` because that is the **destination**
institution of the account that received the custody. `source/provider = B3` is the **import source metadata**
of the position report, not a cost attestation. The external XP 2025 XLSX is a **position** report
(quantity/closing price) located manually and not ingested; it identifies the prior custodian but does not
prove cost or acquisition date. Therefore:

- destination institution ≠ import source ≠ prior broker ≠ custodian origin;
- prior broker remains `UNKNOWN` until a document is ingested;
- the report reference stays separate from cost proof.

---

## AB. Provenance

Every future application will answer:

| Question | Field(s) |
|---|---|
| Who confirmed? | `humanActor.principalId` (+ masked identity in the future audit surface) |
| When? | `confirmedAt` / `systemRecordedAt` |
| Which value? | `declaredHistoricalCost`, `quantityCovered`, `sourceLot.lots` |
| Which evidence existed? | `evidenceRecordIds`, `evidenceFingerprint`, `evidenceStrength` |
| Which document was missing? | `documentaryStatus = PRIMARY_DOCUMENT_ABSENT`, `POLICY.PRIMARY_DOCUMENT_STILL_MISSING` |
| Which policy was in force? | `policyVersion`, `policyId` |

---

## AC. Human Gate

A future write requires, in order:

1. generate a **fresh preview** (current ledger + evidence + quote + gaps);
2. review the **evidence summary** (strength, coverage, missing document);
3. tick the **explicit owner acknowledgement** (never pre-checked);
4. review the **impact summary** (cost, remaining cost, prior sales, tax review, TWR still partial);
5. confirm in a **second-step modal**;
6. submit with both **ledger** and **evidence** fingerprints that must match the fresh state.

---

## AD. Acknowledgement

Mandatory text (verbatim, from the contract):

> Confirmo que estes valores foram informados por mim e que o documento primário de comprovação não está
> disponível no momento.

Plus two additional mandatory items:

> Entendo que o custo continuará marcado como declaração do titular e que a ausência do documento primário
> permanecerá registrada.

> Entendo que vendas posteriores podem ter resultado recalculado e que uma revisão fiscal será necessária.

Acknowledgement key: `OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1`.

---

## AE. UX Confirmation Design

- **Two-step**: checkbox (required) **plus** confirmation modal with a final summary.
- **No dark patterns**: `preCheckedByDefault: false`; no default-on toggle; no “recommended” preselection.
- The confirmation screen lists the exact cost, acquisition date, covered quantity, remaining cost, prior
  sales affected, and the permanent statements (“declaração do titular”, “documento primário pendente”,
  “revisão fiscal necessária”).
- In R3B-R2 the UX stops at a **read-only policy explanation**. There is no active persistence action.

---

## AF. Ledger Fingerprint

The future confirmation requires `expectedLedgerFingerprint`, already returned by the preview.

Scope `PORTFOLIO_ASSET_TRANSACTIONS_EVIDENCE_QUOTE_GAPS_V1`: transfer + later sales (dates, quantities,
prices, timestamps, group), evidence rows, current quantity/cost/status, quote snapshot and R3A gap ids/status.
`generatedAt` excluded; deterministic and order-invariant.

---

## AG. Evidence Fingerprint

New in R3B-R2: `expectedEvidenceFingerprint = SHA-256` over the canonical evidence snapshot
(`id, evidenceType, source, sourceReference, status, version, quantityCovered, unitCost, totalCost, currency,
acquisitionDate, confirmedAt`) plus `documentaryStatus`, `evidenceStrength` and `policyVersion`.

Detects changes in evidence values **and** evidence records. Live values:

| Asset | Evidence fingerprint |
|---|---|
| ITSA4 | `55355b8191311cb8a98efafcfa934659d48badf084acab01708416d7b9561321` |
| JHSF3 | `05376086a27b39ef6d40f75bd5ef9f57a32c02a1a5cadb05a60dc35a8594892a` |
| SAPR4 | `0fb51d4695d32dc91385d0ca054c9205ee012a86d7ccdbc4d656366523547821` |

---

## AH. Stale Preview

Any divergence between the submitted `expectedLedgerFingerprint` and the freshly computed one fails closed:

`409 TRANSFER_RECONSTRUCTION.STALE_PREVIEW`.

Evidence divergence fails with `409 TRANSFER_RECONSTRUCTION.EVIDENCE_CHANGED`.
Both are covered by tests and by the pure harness.

---

## AI. Exact Duplicate

Canonical pattern (same precedent as fiscal canonical inputs): **same identity + same fingerprint =
idempotent duplicate**.

Repeating the identical confirmation returns `200` with `outcome = EXACT_DUPLICATE` and the existing
`eventId` (`duplicateOf`), without creating a second row. This avoids punishing a retry/double-click while
keeping append-only history intact.

---

## AJ. Conflicting Reconstruction

A reconstruction already exists for the same transfer with a **different** cost, acquisition date, policy
version or evidence fingerprint:

`409 TRANSFER_RECONSTRUCTION.CONFLICTING_RECONSTRUCTION`.

No silent overwrite; history is preserved. A future policy may add an explicit supersede flow, but R3B-R2
defines only fail-closed conflict.

---

## AK. Quantity Bounds

- covered quantity > transferred quantity → `422 TRANSFER_RECONSTRUCTION.QUANTITY_EXCEEDS_TRANSFER`;
- covered quantity ≠ transferred quantity → `422 TRANSFER_RECONSTRUCTION.COVERAGE_INCOMPLETE`;
- sold + current ≠ transferred (fully transfer-originated) →
  `422 TRANSFER_RECONSTRUCTION.CUSTODY_QUANTITY_INCONSISTENT`.

---

## AL. Multi-Lot Handling

The event preserves one `HistoricalAcquisitionLotDraft` per evidence record with `evidenceRecordId`,
`evidenceVersion`, quantity, unit cost, total cost, currency, acquisition date and source reference.
Ownership/consumption uses the canonical proportional average-cost rule, never a fabricated single lot.

---

## AM. Sold Quantity

Exact post-transfer sales (verified in R3B-R1 and re-read live):

| Asset | Sold after transfer | Date | Remaining |
|---|---:|---|---:|
| ITSA4 | `200` | `2026-10-08` | `1000.54` |
| JHSF3 | `200` | `2026-10-08` | `400` |
| SAPR4 | `800` | `2026-10-07` | `2500` |

The event records the sold/remaining quantities and the cost consumed by sales
(`1616` / `1496` / `2776`) plus remaining cost (`8084.3632` / `2992` / `8675`).

---

## AN. Realized Gain Impact

Applying historical cost changes the cost basis consumed by those sales and therefore the historical realized
result. The event sets `historicalRealizedResultRecalculationRequired: true` and the preview already shows the
before/after for each disposal. Nothing is recalculated or written in R3B-R2.

---

## AO. Tax Boundary

- No `taxDue`, DARF, IRPF, IRRF, exemption, loss offset or day-trade classification is computed.
- `officialReassessment = false`.
- The Tax Engine is untouched: no new transaction type, no ledger change, no tax mapping change in this phase.
- If a future application changes past realized basis, the tax subsystem must be **explicitly invalidated and
  reviewed**, never auto-corrected.

---

## AP. Fiscal Review

The policy declares `fiscalReviewRequired: true` with reason codes:

- `HISTORICAL_REALIZED_RESULT_RECALCULATION_REQUIRED`
- `PRIOR_SALES_MAY_AFFECT_TAX_BASIS`
- `AUTOMATIC_TAX_REWRITE_FORBIDDEN`

Future design (not written in R3B-R2): create a **fiscal attention item / review notice** derived from the
reconstruction event. No fiscal row is written now.

---

## AQ. Performance Impact

Applying the declared cost may improve:

- cost confidence (transfer asset);
- opening/valuation confidence **where it depends on that cost**;
- historical performance confidence for that specific component.

It does **not** fix: external cash-flow gap, corporate actions (IRBR3/SNAG11), quote gaps (MALL11/MRFG3),
periodic valuation coverage, unknown opening capital, or the other two transfer costs.

---

## AR. Confidence Impact

Live preview projection:

| Dimension | Before | Projected (operational) |
|---|---|---|
| TWR | `PARTIAL` | `PARTIAL` |
| Opening position | `PARTIAL` | `PARTIAL` |
| Series | `PARTIAL` | `PARTIAL` |
| Cost — asset | `INCOMPLETE` | `KNOWN` (basis `OWNER_DECLARATION`) |
| Cost — portfolio | `PARTIAL` | `PARTIAL` |
| Transfer-cost component | `OPEN` | `OPERATIONALLY_RESOLVED` |
| Documentary status | `INCOMPLETE` | `INCOMPLETE` |

`falseComplete = false`; all six presets remain `PARTIAL`.

---

## AS. Remaining TWR Gaps

Preserved by the policy (13 gaps besides the selected transfer):

- other transfers: JHSF3, SAPR4;
- 5 periodic valuation coverage gaps;
- quote gaps: MALL11, MRFG3;
- corporate-action gaps: IRBR3, SNAG11;
- missing external cash flows;
- unknown opening capital.

TWR remains `PARTIAL` **at least in the current owner state**.

---

## AT. Documentary Gap Persistence

The documentary gap never closes because of an owner declaration:

- `documentaryStatus = PRIMARY_DOCUMENT_ABSENT`;
- warning `PRIMARY_DOCUMENT_MISSING` is always present;
- UI shows `Documento primário: ausente` and, in the policy section, `Documento primário pendente`;
- `POLICY.PRIMARY_DOCUMENT_STILL_MISSING` is a permanent disclosure.

---

## AU. Workbench UX

Before (today): `Evidência pendente`.

After a future operational application (designed, not claimed as current):

- badge 1: **“Custo aplicado por declaração do titular”** (`OWNER_DECLARATION_APPLIED`);
- badge 2: **“Documento primário pendente”** (`DOCUMENTARY_EVIDENCE_PENDING`);
- disclosure: **“Documento primário não localizado.”** stays visible;
- only a primary document moves the item to `DOCUMENTED`.

The UI renders these future labels inside the read-only policy section under
**“Após aplicação operacional futura”**, never as current state.

---

## AV. R3 Integration

- The R3 confidence model is unchanged.
- Which gap disappears? **Only** the selected transfer’s operational cost component (by canonical gap id +
  asset; never by shared trace intersection).
- Which remains? TWR/series/opening `PARTIAL`, documentary gap, other transfers and all non-transfer gaps.
- The preview continues to select the gap by `gapId` + affected asset to avoid resolving the other two
  transfers through R3A’s shared trace ids.

---

## AW. R3A Traceability

- All R3A `traceIds` remain unchanged and auditable.
- The policy adds a parallel transition state; it does not rewrite R3A history.
- Future gap history is append-only: each transition (`EVIDENCE_PENDING → OWNER_DECLARATION_APPLIED +
  DOCUMENTARY_EVIDENCE_PENDING → DOCUMENTED`, or `REJECTED`) becomes a new immutable row with its reason and
  fingerprint. Historical reasons are never overwritten.

---

## AX. API Design

Future endpoint (designed, **not registered** in R3B-R2):

```http
POST /api/v1/portfolios/:portfolioId/performance/transfer-evidence/:gapId/confirm
```

- principal-derived portfolio/subject (never accepted from the client);
- JWT/loopback principal required; anti-enumeration `404` for third-party resources;
- rate-limited when implemented;
- HTTP 200 only after atomic persist; errors: 400/409/422 per contract below.

---

## AY. Confirm Request

```json
{
  "expectedLedgerFingerprint": "<sha256>",
  "expectedEvidenceFingerprint": "<sha256>",
  "acknowledgement": true,
  "acknowledgementKey": "OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1",
  "policyVersion": "OWNER_DECLARATION_COST_POLICY_V1"
}
```

No `userId`, `taxSubjectId`, `appliedCost` or `acknowledgement: "true"` coercion is accepted.

---

## AZ. Confirm Response

```json
{
  "reconstructionEventId": "tcr_<24 hex>",
  "sourceTransferId": "<uuid>",
  "appliedCost": "9700.3632",
  "appliedAcquisitionDate": "2018-10-10",
  "evidenceStrength": "OWNER_DECLARATION_ONLY",
  "documentaryStatus": "PRIMARY_DOCUMENT_ABSENT",
  "policyVersion": "OWNER_DECLARATION_COST_POLICY_V1",
  "auditTimestamp": "<iso>",
  "affectedConfidence": {
    "costCalculation": "COMPLETE",
    "documentary": "INCOMPLETE",
    "taxEvidence": "OWNER_DECLARATION_ONLY",
    "twr": "PARTIAL",
    "transferCostComponent": "OPERATIONALLY_RESOLVED"
  },
  "fiscalReviewRequired": true
}
```

---

## BA. Owner Write Disabled Proof

| Proof | Result |
|---|---|
| Route registered? | **No** — `POST .../confirm` returns `404 NOT_FOUND` in the installed pilot |
| Runtime bundle contains the write path? | **No** — the write harness is tree-shaken out of the shipped API bundle |
| Policy flag | `persistenceEnabled: false`, `disabledReason: OWNER_WRITE_DISABLED_PHASE_R3B_R2` |
| UI action | No apply/confirm/save/correct/update-ledger button; asserted by tests |
| Owner DB before/after | 172 transactions, 14 evidence rows, 52 migrations, quotes/benchmarks unchanged |
| Zero-write probe | `R3B_R2_POLICY_PROBE_OK`, `ownerBaselineUnchanged: true` |

---

## BB. Test Write Harness

`evaluateTransferCostReconstructionConfirmation` is a **pure** function:

- inputs: request, record, verified evidence, policy, current ledger fingerprint, impact snapshot,
  in-memory existing reconstructions, principal, confirmation timestamp;
- outputs: `outcome`, `httpStatus`, `code`, `reasons`, `duplicateOf`, event draft;
- no I/O, no repository, no database, no clock.

This exercises the future contract without any owner write.

---

## BC. Policy Tests

`tests/performance/app-23d-r3b-r2-transfer-cost-policy.test.ts` — **24 tests**:

- all four policies evaluated; exactly one selected (C);
- selected policy contract exhaustive (version, eligibility, dimensions, gap transition, acknowledgements,
  confirmation design, fiscal flag, persistence disabled);
- Policy A/B/C/D behaviour documented through the catalog and the ineligible cases;
- the three real owner cases accepted under Policy C.

**PASS.**

---

## BD. Provenance Tests

- event carries source transfer, asset, quantity, cost, acquisition date, evidence strength, evidence ids,
  human actor, timestamp, source type/reference, reason, policy version;
- multi-lot structure preserved (`1000 / 0.54 / 200`);
- `priorInstitution = UNKNOWN`; no XP invention; destination institution preserved;
- effective vs custody vs recorded dates distinct;
- sold-quantity audit + recalculation flag;
- immutability flags (no cash movement, no quantity change, no new trade, no new transaction type).

**PASS.**

---

## BE. Append-Only Tests

- the original `TRANSFER_IN` object is not mutated (serialised before/after equality);
- the event is append-only and supersedes nothing on creation;
- no document promotion (`documentaryPromotionAllowed = false`);
- no evidence record is created, edited or superseded.

**PASS.**

---

## BF. Stale/Duplicate Tests

- stale ledger fingerprint → `409 STALE_PREVIEW`;
- changed evidence → `409 EVIDENCE_CHANGED`;
- policy version mismatch → `409 POLICY_VERSION_MISMATCH`;
- identical repeated confirmation → `200 EXACT_DUPLICATE` with existing event id (no new row);
- different reconstruction → `409 CONFLICTING_RECONSTRUCTION`.

**PASS.**

---

## BG. Quantity Tests

- coverage above transfer → `422 QUANTITY_EXCEEDS_TRANSFER`;
- coverage below transfer → `422 COVERAGE_INCOMPLETE`;
- sold + current ≠ transfer → `422 CUSTODY_QUANTITY_INCONSISTENT`;
- ineligible policy (currency contradiction) → `422 NOT_ELIGIBLE` with blockers.

**PASS.**

---

## BH. Fiscal Tests

- `taxConsequences.fiscalReviewRequired = true`;
- `automaticTaxRewriteForbidden = true`;
- reason codes include `HISTORICAL_REALIZED_RESULT_RECALCULATION_REQUIRED`;
- preview `taxImpact.officialReassessment = false`;
- no tax engine, DARF, IRPF or fiscal table touched;
- `pnpm test:tax-engine`: **79 files / 829 tests PASS**.

**PASS.**

---

## BI. Confidence Tests

- only the transfer-cost component becomes `OPERATIONALLY_RESOLVED`;
- cost calculation `COMPLETE` but `documented = false`;
- documentary stays `INCOMPLETE`;
- tax evidence stays `OWNER_DECLARATION_ONLY`;
- TWR stays `PARTIAL`; external-flow gap remains.

**PASS.**

---

## BJ. Workbench Tests

- label mapping: `Custo aplicado por declaração do titular`, `Documento primário pendente`,
  `Documento primário não localizado.`;
- gap transition labels: `Evidência pendente` → applied + documentary pending → `Documentado`;
- the future labels are rendered only under the future scenario heading.

**PASS.**

---

## BK. R3B-R1 Regression

- R3B-R1 performance tests **9/9 PASS** (same before/after numbers, invariants, fingerprints, no-write).
- Preview ledger fingerprints identical to R3B-R1.
- R3B-R1 app tests **5/5 PASS**; the UI fixture was extended additively with the policy block.
- No apply/confirm button; no raw enum leakage.

**PASS.**

---

## BL. R3B Regression

- R3B performance **10/10 PASS**; R3B app **3/3 PASS**.
- Transfer detail, readiness, evidence strengths and gap ids unchanged.
- The new policy block is additive to the preview only.

**PASS.**

---

## BM. R3A Regression

- R3A performance **12/12 PASS**; R3A app **5/5 PASS**.
- 14 gaps preserved; filters, ordering, statuses and traceability unchanged.

**PASS.**

---

## BN. R3 Regression

- R3 performance **13/13 PASS**; R3 app **4/4 PASS**.
- Confidence math and badges unchanged; the policy consumes, never rewrites, the R3 model.

**PASS.**

---

## BO. HOTFIX-02 Regression

- HOTFIX-02 performance **13/13 PASS**; app **2/2 PASS**.
- Series/XIRR reason semantics unchanged.

**PASS.**

---

## BP. R15 Regression

- R15 app **7/7 PASS**; entrypoint **3/3 PASS**.
- International performance/history remains intact; live `/foreign-performance` returns **200**.

**PASS.**

---

## BQ. Typecheck

`pnpm typecheck`: **29/29 tasks successful**, zero TypeScript errors.

**PASS.**

---

## BR. Architecture

- `tests/architecture/dependency-boundaries.test.ts`: **15/15 PASS**.
- The policy module is pure: imports only `node:crypto`, `@atlas/domain` and local types; no NestJS, Prisma,
  React, database or repository.
- The full architecture suite retains the **same 12 pre-existing failures** (migration-count assertions in
  unrelated phases); none references this phase.

**PASS.**

---

## BS. Migration Decision

**No migration in R3B-R2.** Migrations remain 52/52 applied.

- The phase adds no table, column, enum or index.
- Future persistence (R3B-R3) will require **one additive migration (53)** for the append-only reconstruction
  record, designed as: identity (`id`, deterministic `event_id` unique), scope (`portfolio_id`, `asset_id`,
  `source_transfer_transaction_id`), applied values (`quantity_covered`, `declared_total_cost`, `currency`,
  `applied_acquisition_date`), provenance (`evidence_strength`, `evidence_record_ids`, `evidence_fingerprint`,
  `ledger_fingerprint`, `policy_version`, `policy_id`, `source_type`, `source_reference`, `reason`,
  `decided_by_principal`, `decided_at`), status (`ACTIVE|SUPERSEDED|REJECTED`, `supersedes_id`).
- That migration is **not created or applied** in this phase.

---

## BT. Build

- **Build ID:** `0.4.0+3807a527ef5d`.
- API bundle: `9,903,348` bytes, SHA-256
  `ED4B9FD7F63B50B544AE2B1F9B833A87207A8266301EF243326D87A96758181D`.
- Frontend main chunk: `index-BeAXSXxL.js` (1,016,814 bytes) containing
  `Entender a política de custo declarado`, `Gravação desabilitada nesta fase` and
  `Custo aplicado por declaração do titular`.
- Installed `atlas-app.exe`: `12,115,968` bytes, SHA-256
  `69BAADAE13525775B7829CC3CD4A84DBBAD22DC57C08EEF3A8EBF2B0F8B5E514`.
- Built installer: `44,252,834` bytes, SHA-256
  `0534CB3D844ED2E7A25D57C360258CB730B791803E58BB35FEB8F510166BF9E2`.

---

## BU. Pilot Reinstall

- Silent NSIS install (`/S`) exited `0`.
- Pilot relaunched; `atlas-app` process running.
- Installed runtime manifest `buildId: 0.4.0+3807a527ef5d`.
- Installed bundle size/hash equal to the packaged build (`9,903,348` / `ED4B9FD7…`).
- `atlas-app.exe` size matches the build.

---

## BV. Runtime Health

- `/health`: `status: ok`, service `atlas-api`.
- `/ready`: database connected, migrations `applied 52 / expected 52`, `up_to_date`.
- Preview endpoint: `200` for all three assets.
- Confirm endpoint: `404` (not exposed).
- Unauthenticated preview: `401`.
- Cross-portfolio preview: `404`; unknown gap: `404`.

Preview latency on the installed pilot: ITSA4 **118 ms**, JHSF3 **74 ms**, SAPR4 **46 ms**.

---

## BW. Owner Final Audit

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

Owner financial tables are exact and unchanged across the whole phase (including the installed-pilot run).

---

## BX. Stable Installer Integrity

`release/0.4.0/Atlas_0.4.0_x64-setup.exe` was **not touched**:

- Size: `44,117,123` bytes
- SHA-256: `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898`

---

## BY. Git Diff

Source commit `3807a52` — 9 files, `+2675 / -0`:

- API: new pure policy module; preview response extended with `policy` + `expectedEvidenceFingerprint`;
- UI: policy view model + read-only `<details>` policy section and disabled badge;
- tests: 24 pure policy tests, 3 UI tests, 6 app tests; fixture extended;
- probe: `scripts/r3b-r2-policy-probe.ts`.

No schema, migration, tax, ledger-write, quote-write or benchmark-write change.

---

## BZ. Commit

- Source: `3807a527ef5daeacb3eb753f32437d762a154e50`
  (`feat(APP-23D-R3B-R2): owner-declared transfer cost persistence policy (zero-write)`).
- Report: committed separately after generation (see `git log`).
- No push.

---

## CA. Push

**NOT_EXECUTED.**

---

## CB. Human Retest Instructions

1. Open the reinstalled pilot `0.4.0+3807a527ef5d`.
2. Go to **Carteira → Rentabilidade**.
3. Open **“Ver pendências históricas”** and select **ITSA4** under **Transferências**.
4. Click **“Pré-visualizar reconstrução”**.
5. Confirm `Declaração do titular` and `Documento primário: ausente`.
6. Confirm the banner *“Esta prévia usa valores declarados pelo titular. Documento primário ainda não
   localizado.”* and *“Nenhuma gravação será realizada.”*
7. Open **“Entender a política de custo declarado”**.
8. Confirm the selected policy is **Política C — persistência condicional com proveniência permanente**.
9. Confirm the four dimensions (“Agora” vs “Se aplicado operacionalmente”):
   - custo: `Parcial · Custo desconhecido` → `Completo · Declaração do titular`;
   - documento: `Incompleto · documento primário ausente` in both columns;
   - evidência fiscal: `Somente declaração do titular` in both;
   - performance: `Parcial` in both, with transfer cost `Pendente → Resolvido operacionalmente`.
10. Confirm the gap transition: `Evidência pendente` → `Custo aplicado por declaração do titular +
    Documento primário pendente`; `Documentado` only with primary document.
11. Confirm the acknowledgement text and the two-step gate description (nunca pré-marcada).
12. Confirm **“Gravação desabilitada nesta fase”** and that there is **no** apply/confirm/save button.
13. Confirm the audit reference `OWNER_DECLARATION_COST_POLICY_V1`.
14. Repeat for **JHSF3** and **SAPR4**.
15. Return to the workbench: all three transfer gaps remain **Evidência pendente** (14 gaps total).
16. Return to Rentabilidade: the headline TWR is unchanged and still `Parcial`.
17. Confirm the international R15 section remains visible and unchanged.

Expected values: previews `READY`, 100% coverage, costs `9700.3632` / `4488` / `11451`, acquisition
`10/10/2018`, TWR `Parcial → Parcial`.

---

## CC. Persistence Readiness

**Status: `POLICY_ACCEPTED_PERSISTENCE_STILL_DISABLED`.**

The policy is defined and validated; persistence itself is not enabled:

1. human retest has not occurred;
2. the append-only record requires an additive migration (53) in R3B-R3;
3. the durable replay integration (reconstruction → replay input) must be implemented and tested against an
   isolated database;
4. backup, one-transfer-at-a-time execution, post-write audit and restart durability must be delivered;
5. the fiscal review path (attention item) must be implemented.

---

## CD. Recommended Next Phase

If the human retest accepts the policy:

**`APP-23D-R3B-R3 — TRANSFER_IN OWNER-DECLARED COST CONFIRMATION & APPEND-ONLY PERSISTENCE`**

with fresh preview, explicit acknowledgement, fingerprints, backup, one transfer at a time, human click,
post-write audit, restart durability, idempotency and fiscal review.

If the policy is rejected: leave the gaps open and proceed to
**`APP-23D-R3C — DOMESTIC CORPORATE ACTION EVIDENCE RECONCILIATION`**.

---

## CE. Final Verdict

**`APP_23D_R3B_R2_OWNER_DECLARED_COST_POLICY_IMPLEMENTED`**
**`APP_23D_R3B_R2_ZERO_OWNER_WRITE_VALIDATED`**
**`APP_23D_R3B_R2_APPEND_ONLY_RECONSTRUCTION_POLICY_DEFINED`**
**`APP_23D_R3B_R2_READY_FOR_HUMAN_RETEST`**

`APP_23D_R3B_R2_OWNER_DECLARED_COST_POLICY_VALIDATED` is pending the human retest.

Atlas can now state, without ambiguity and with a permanent audit trail:

> “Eu consigo calcular usando este valor” — **operational cost confidence**, explicitly declared by the owner.

> “Eu possuo documentação primária que comprova este valor” — **documentary proof**, still missing.

Policy C preserves that difference permanently, even if the declared cost is eventually used operationally.
