# PROJECT ATLAS — APP-23D-R3B-R3A-R1

# ITSA4 OWNER-DECLARED COST — POST-WRITE VALIDATION (AFTER HOTFIX-01)

- **Phase:** `APP-23D-R3B-R3A-R1 — POST-WRITE VALIDATION (re-run)`
- **Mode:** **Audit-only. Read-only. Zero writes.**
- **Owner DB:** `atlas_local` @ `127.0.0.1:5434` (port 5434 only; `atlas_test` 5433, `atlas_dev` has no such table)
- **Owner portfolio:** `00000000-0000-4000-8000-000000000002` (*Carteira Principal*)
- **Installed build:** `0.4.0+4448a3b501bf`
- **Migration:** `53/53`
- **Source HEAD:** `e49b20fb2405391230aa2263ab89b6db1d2de404`
- **Audit executed at:** `2026-11-26T11:24–11:30-03:00` (America/São_Paulo)

---

## FINAL VERDICT

> ## `APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND`

The first gate (`§2`) returned **exit 2**:

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts
→ exit 2
→ verdict: APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND
→ transfer_cost_reconstructions = 0
→ transfer_cost_reconstruction_lots = 0
```

Per `§2` and `§75`, the phase **stopped at the gate**. Nothing was called, clicked, simulated, created or repaired.
No post-write financial audit was performed because **there is no write to audit**.

For the second consecutive attempt, the human confirmation did not reach the database — and this time the log
proves it never left the client either (`B.3`).

---

## A. Executive Summary

### A.1 What was expected

That the owner had clicked **"Confirmar custo declarado"** for ITSA4 in the HOTFIX-01 build
(`0.4.0+4448a3b501bf`), producing exactly one append-only reconstruction to audit.

### A.2 What exists

**Nothing.** The owner database is byte-identical to the pre-click baseline:

| Signal | Baseline | Now |
|---|---:|---:|
| `transfer_cost_reconstructions` (all statuses) | 0 | **0** |
| `transfer_cost_reconstruction_lots` | 0 | **0** |
| `transactions` | 172 | **172** |
| portfolio transactions | 157 | **157** |
| BRL / USD transactions | 145 / 12 | **145 / 12** |
| `fx_events` | 0 | **0** |
| `assets` | 52 | **52** |
| `cost_basis_evidence` | 14 | **14** |
| migrations | 53 | **53** |
| `market_quotes` | 51,486 | **51,486** |
| `benchmark_observations` | 3,489 | **3,489** |

### A.3 Why — the runtime proves no attempt reached the API

In the installed runtime that would have performed the write (build `0.4.0+4448a3b501bf`), across the whole
session after the HOTFIX-01 reinstall (`2026-11-26T14:14Z` → audit time):

| Endpoint | Requests from the desktop UI |
|---|---|
| `POST …/transfer-evidence/:gapId/preview` | **0** |
| `POST …/transfer-evidence/:gapId/confirm` | **0** |
| `GET …/performance/evidence-gaps` | **0** (the single log match is the NestJS route-mapping line at boot) |
| `GET …/performance/transfer-evidence` (detail) | **0** |

The only two transfer-evidence requests in the log are **this audit's own unauthenticated probes** at
`14:15:00Z` (`401` on preview, `401` on confirm — no token, no body, no acknowledgement). They were made to prove
the routes exist after reinstall and were rejected by the guard before any handler.

The owner was not idle in the app: between `14:14Z` and `14:24Z` the desktop polled `integration-reviews`,
`fiscal/monthly`, `fiscal/inputs`, `macro/context` and `valuation` every ~60 s — a background refresh pattern, not
navigation into the evidence flow.

### A.4 Consequence

Every post-write section below is `NOT_APPLICABLE` **because the state it would audit does not exist** — not
because it was skipped. The Atlas remains in the honest pre-write state: the declaration exists, the cost is not
recognised, the primary document is absent.

---

## B. Human Confirmation Gate

### B.1 Gate output (verbatim)

| Check | Expected | Observed |
|---|---|---|
| exit code | `0` | **`2`** |
| verdict | `…CONFIRMATION_DETECTED` | **`APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND`** |
| `reconstructionCount` | 1 | **0** |
| `reconstructions[]` | 1 ACTIVE | **`[]`** |
| `reconstruction_lots` | ≥1 | **0** |

```
SELECT status, count(*) FROM transfer_cost_reconstructions GROUP BY status  →  (empty)
```

No `ACTIVE`, no `SUPERSEDED`, no `REJECTED`. Not a partial event, not a rolled-back one — **no row at all**.

### B.2 Gate decision

`exit 2` → **STOP** (per `§2`). This audit did **not**:

- call `/confirm`;
- click by automation;
- simulate an acknowledgement;
- create a reconstruction or a lot;
- attempt to "complete" the flow in any way.

`exit 3` (duplicate) and `exit 4` (multi-asset) were not reachable.

### B.3 Log-based corroboration (client never sent it)

Session window: `2026-11-26T14:14:07Z` (runtime bootstrap) → `2026-11-26T14:24:09Z` (last logged request).

| Timestamp (UTC) | Method + route | Status | Origin |
|---|---|---|---|
| 14:14:07.737 | `[Atlas API] Server bootstrap complete` | — | runtime |
| 14:14:07.968 | `GET /ready` | 200 | runtime probe |
| 14:14:09–14:14:26 | `integration-reviews`, `backups/status`, `macro/context`, `monthly-progress`, `valuation`, `opportunity-radar`, `decision-brief` | 200/304 | desktop load |
| **14:15:00.624** | `POST …/evg_3e4ae2299545c8e8/preview` | **401** | **this audit (no token)** |
| **14:15:00.694** | `POST …/evg_3e4ae2299545c8e8/confirm` | **401** | **this audit (no token)** |
| 14:15:05 → 14:24:09 | `integration-reviews`, `fiscal/*`, `macro/context`, `valuation` every ~60 s | 200/304 | desktop background refresh |

There is **no** authenticated `preview` and **no** `confirm` in the session. There is **no** navigation into
`evidence-gaps` or the transfer detail.

**Conclusion:** the human intent was not emitted by the client, therefore it could not have been lost by the
backend.

### B.4 Alternative-persistence check

| Database | Reconstruction table | Could hold the event? |
|---|---|---|
| `atlas_local` (owner, 5434) | present, **0 rows** | — |
| `atlas_dev` (5434) | **absent** (`to_regclass(...) = null`, 52 migrations) | no |
| `atlas_test` (5433, disposable) | test-only cluster, not used by the pilot | no |

The absence is real, not a lookup in the wrong database.

---

## C. Installed Build Provenance

Audited read-only (`§58`–`§60`), before any build action (none was taken).

| Layer | Value | Consistency |
|---|---|---|
| Build ID (installed manifest) | `0.4.0+4448a3b501bf` | — |
| Source commit embedded in build ID | `4448a3b501bf` = `4448a3b501bff831f7f66c84760ee5f1e1055629` | ✅ matches the HOTFIX-01 code commit |
| Working tree at audit | **0 modified tracked files** (HEAD `e49b20f`) | ✅ source == built source |
| `packages/database/src` newest mtime | `2026-11-26T02:31:06.039Z` | — |
| `packages/database/dist` oldest mtime | `2026-11-26T13:57:07.483Z` | ✅ **dist newer than every src file** |
| Installed `bundle.cjs` sort tie-break | contains `a.evidenceRecordId.localeCompare(…)` | ✅ matches HEAD source |
| Legacy `a.id.localeCompare(b.id)` in installed bundle | **absent** | ✅ stale-dist artifact not present |
| Installed API bundle | 9,950,771 B, SHA-256 `4ED2850A2B1F0891EF1E66FEAAF7799E34AC6FB63563B915753C04FCEA8953CF` | ✅ identical to packaged bundle |
| Installed exe | 12,118,528 B, SHA-256 `DC767E7C67D171526630F1DEF701B1CABA57C98A62D9216104D220C6717502B3` | — |
| `schemaExpectedMigrations` | 53 | ✅ `/ready` reports 53/53 `up_to_date` |

**The installed pilot that would have performed the write is traceable to the expected source state.** See `BF`
and `BG` for the full provenance discussion.

---

## D. Owner Before/After Baseline

| Metric | Pre-click baseline | Audit (now) | Delta |
|---|---:|---:|---:|
| `transactions` | 172 | 172 | 0 |
| portfolio transactions | 157 | 157 | 0 |
| BRL transactions | 145 | 145 | 0 |
| USD transactions | 12 | 12 | 0 |
| `fx_events` | 0 | 0 | 0 |
| `assets` | 52 | 52 | 0 |
| migrations applied | 53 | 53 | 0 |
| `cost_basis_evidence` | 14 | 14 | 0 |
| `transfer_cost_reconstructions` | 0 | **0** | 0 |
| reconstruction lots | 0 | **0** | 0 |
| `market_quotes` | 51,486 | 51,486 | 0 |
| `benchmark_observations` | 3,489 | 3,489 | 0 |

Public-data tables (quotes/benchmarks) did not move either — the app's refresh timers hit cached endpoints (`304`)
and no ingestion ran in this window.

---

## E. Reconstruction Inventory

**NOT_APPLICABLE — 0 rows.**

`transfer_cost_reconstructions` is empty. Columns exist (migration 53 applied), the partial unique index exists,
and the table is simply unused. There is no event id, no `recorded_at`, no actor, no fingerprint to inventory.

---

## F. Reconstruction Lots

**NOT_APPLICABLE — 0 rows.** Nothing to conserve, nothing to deduplicate.

---

## G. Policy Version

**NOT_APPLICABLE (no persisted value).**

No row exists, so no `policy_version` was written. Nothing can be mismatched → `APP_23D_R3B_R3A_POLICY_MISMATCH`
not triggered.

---

## H. Evidence Strength

**NOT_APPLICABLE (no persisted value).**

No `OWNER_DECLARATION_ONLY` event exists. `APP_23D_R3B_R3A_FALSE_DOCUMENTARY_PROMOTION` not triggered (there is no
record that could have been promoted).

The *input* evidence remains unchanged: 6 ITSA4 rows (`BROKERAGE_NOTE`, `MANUAL_CONFIRMED`, refs `app` / `app xp`),
3 current `VERIFIED` v2 + 3 superseded v1, covering `1000 + 200 + 0.54 = 1200.54` @ `8.08` = `9700.3632`,
acquisition `2018-10-10`, still with no attached document.

---

## I. Documentary Status

**NOT_APPLICABLE (no persisted value).**

Nothing is `DOCUMENTED`, `PRIMARY_VERIFIED`, `BROKER_VERIFIED` or `COMPLETE_DOCUMENTATION`. The primary document
remains absent by every measurable criterion available in this state.

---

## J. Declared Values

Re-verified from `cost_basis_evidence` with **Decimal.js only** (no float arithmetic):

```
1000.00 × 8.08 = 8080.0000
 200.00 × 8.08 = 1616.0000
   0.54 × 8.08 =    4.3632
                 ─────────
qty  = 1200.54   cost = 9700.3632
unit = 8.08      acquisition = 2018-10-10
```

| Field | Expected (`§6`) | Observed (source evidence) | Match |
|---|---|---|---|
| transferred quantity | `1200.54` | `1200.54` | ✅ exact |
| historical cost | `9700.3632` BRL | `9700.3632` BRL | ✅ exact |
| unit cost | `8.08` BRL | `8.08` BRL | ✅ exact |
| acquisition date | `2018-10-10` | `2018-10-10` | ✅ exact |
| transfer date | `2025-12-31` | `2025-12-31` | ✅ exact |

The declaration is correct and untouched. It has simply not been converted into an operational event — because no
one confirmed it.

---

## K. Original Transfer Immutability

| Field | Pre-click | Now | Match |
|---|---|---|---|
| id | `a994483b-f884-4d17-86cf-4e9b58b2038e` | same | ✅ |
| type | `TRANSFER_IN` | `TRANSFER_IN` | ✅ |
| quantity | `1200.540000000000000000` | same | ✅ |
| trade date | `2025-12-31` | same | ✅ |
| account | `00000000-0000-4000-8000-000000000005` | same | ✅ |
| asset | `45fdffad-c00e-4ee0-a35f-447cac367a9d` (ITSA4) | same | ✅ |
| transfer group / unit price / amount / fees / taxes | `null` | `null` | ✅ |
| `created_at` | `2026-11-06 14:39:02.394-03` | same | ✅ |
| `updated_at` | `2026-11-06 14:39:02.418-03` | same | ✅ |

`APP_23D_R3B_R3A_ORIGINAL_TRANSFER_MUTATED` — not triggered.

---

## L. Append-Only Proof

**NOT_APPLICABLE — no event exists.** The append-only barrier that would protect it is nevertheless present and
verified (`AN`).

---

## M. Fake Transaction Audit

| Check | Expected | Observed |
|---|---|---|
| new ordinary `BUY` | 0 | **0** |
| `DEPOSIT` / `WITHDRAWAL` / cash adjustment | 0 | **0** |
| synthetic `TRANSFER_OUT` persisted | 0 | **0** |
| `fx_events` | 0 | **0** |
| `transactions` | 172 | **172** |

`APP_23D_R3B_R3A_FAKE_BUY_CREATED` — not triggered.

---

## N. Effective Ledger

**NOT_APPLICABLE.** With zero active reconstructions, the effective ledger is identical to the raw ledger. No
synthetic source legs exist, so none can leak into user-facing reads.

---

## O. Quantity Invariant

Decimal recomputation from the ledger:

```
TRANSFER_IN  1200.54  (2025-12-31)
SELL         −200.00  (2026-10-08)
─────────────────────────────────
              1000.54
```

| Moment | Quantity |
|---|---:|
| Baseline (and preview) | `1000.54` |
| Now | **`1000.54`** |

`APP_23D_R3B_R3A_UNAUTHORIZED_QUANTITY_CHANGE` — not triggered.

---

## P. Market Value Invariant

Same snapshot: ITSA4 `trading_date 2026-11-25`, provider `BRAPI`, close `13.050000000000000000`, BRL.

```
1000.54 × 13.05 = 13057.047   (Decimal, exact)
```

| Moment | Quote | Quantity | Market value |
|---|---:|---:|---:|
| Baseline / preview | 13.05 | 1000.54 | `13057.047` |
| Now (recomputed live) | 13.05 | 1000.54 | **`13057.047`** |

`APP_23D_R3B_R3A_MARKET_VALUE_CHANGED` — not triggered.

---

## Q. Cost Basis Actual

| Aspect | State |
|---|---|
| declaration | known: `9700.3632` / `8.08` |
| operational cost in replay | **`INCOMPLETE`** — total `null`, average `null` |
| reason | no active reconstruction to feed the effective ledger |

The gap between "declared" and "recognised" is intact. That is the correct, honest state.

---

## R. Cost Consumption

**NOT_APPLICABLE as an outcome.** `1616 / 8084.3632 / 8.08` remain **projections** of the preview, not operational
results. Nothing was consumed by any replay because the cost basis is still unknown.

---

## S. Cost Conservation

The identity holds arithmetically on the declared values (`1616 + 8084.3632 = 9700.3632`, exact), but it is **not
enforced operationally** — it becomes enforced only after a persisted reconstruction is consumed by
`buildEffectiveLedger`.

---

## T. Post-Transfer Sales

Enumerated from the ledger (not inferred from the balance):

| Transaction | Type | Quantity | Unit price | Trade date | Fees | Taxes |
|---|---|---:|---:|---|---|---|
| `b5097c50-7040-4b9f-963a-543b9ed4164b` | `SELL` | 200 | 16.10 | 2026-10-08 | `null` | `null` |

Gross proceeds: `200 × 16.10 = 3220` (Decimal). This is the sale whose historical basis would change on a future
confirmation.

---

## U. Realized Result

**NOT_APPLICABLE (no post-write replay).**

| Metric | Value |
|---|---|
| proceeds | `3220.00` (ledger) |
| consumed cost | `null` (cost `INCOMPLETE`) |
| realized result | **`INCOMPLETE` / not computable** |
| preview projection | `costBasisRemoved 1616`, `realizedGainLoss 1604` |

`1604` is still a projection. It was not written anywhere.

---

## V. Unrealized Result

**NOT_APPLICABLE.** Unknown cost ⇒ unrealized `null` (never `0`, never `4972.6838`). No quote movement can be
attributed to a reconstruction that does not exist.

---

## W. Preview-to-Actual Reconciliation

| Metric | R3B-R1 Preview | Actual after write | Match |
|---|---:|---|---|
| Current quantity | `1000.54` | `1000.54` (unchanged, pre-write state) | ✅ (invariant holds) |
| Declared cost | `9700.3632` | **not applied** (`null`) | ⛔ no write |
| Consumed cost | `1616` | **not applied** | ⛔ no write |
| Remaining cost | `8084.3632` | **not applied** | ⛔ no write |
| Average cost | `8.08` | **not applied** | ⛔ no write |
| Market value (same snapshot) | `13057.047` | `13057.047` | ✅ |
| Realized gain | `1604` | **`INCOMPLETE`** | ⛔ no write |
| TWR confidence | `PARTIAL` | `PARTIAL` | ✅ |

`APP_23D_R3B_R3A_PREVIEW_ACTUAL_MISMATCH` — **not triggered**: there is no actual state to diverge from the
preview. The `⛔` rows describe an absent write, not a numerical disagreement.

---

## X. Cost State Transition

| Moment | State |
|---|---|
| Before | `INCOMPLETE` |
| Intended after | `KNOWN` (basis `OWNER_DECLARATION`) |
| **Actual now** | **`INCOMPLETE` — no transition** |

---

## Y. Four Confidence Dimensions

| Dimension | Before | Now | Changed |
|---|---|---|---|
| Cost calculation | incomplete | **incomplete** | no |
| Documentary | incomplete | **incomplete** | no |
| Tax evidence | `OWNER_DECLARATION_ONLY` (input only) | **same** | no |
| Performance | partial | **partial** | no |

---

## Z. Workbench Transition

**NOT_APPLICABLE.** Without a reconstruction there is no `OWNER_DECLARATION_APPLIED` annotation and no
`DOCUMENTARY_EVIDENCE_PENDING` badge to show. ITSA4 remains a plain `EVIDENCE_PENDING` gap alongside JHSF3 and
SAPR4.

---

## AA. Documentary Gap Persistence

ITSA4 remains a visible documentary gap — trivially, since nothing changed.
`APP_23D_R3B_R3A_DOCUMENTARY_GAP_INCORRECTLY_REMOVED` — not triggered.

---

## AB. Traceability

Target gap `evg_3e4ae2299545c8e8` remains bound to source transfer
`a994483b-f884-4d17-86cf-4e9b58b2038e` (the preview/confirm use-cases resolve by `gapId` **or** `traceIds`, and the
gap fingerprint is a deterministic `evg_<16 hex>`). No unrelated duplicate gap was created (no write occurred).

---

## AC. JHSF3 Freeze

| Check | Value |
|---|---|
| reconstructions | **0** |
| original `TRANSFER_IN` | `04dd37d7-d41a-46c5-800b-314a4a690bbb`, `600`, `2025-12-31`, group `null` |
| cost state | `INCOMPLETE` (unchanged) |
| gap state | `EVIDENCE_PENDING` (unchanged) |

Respected.

## AD. SAPR4 Freeze

| Check | Value |
|---|---|
| reconstructions | **0** |
| original `TRANSFER_IN` | `aa9fae27-92e3-4503-a0af-bd900843d396`, `3300`, `2025-12-31`, group `null` |
| cost state | `INCOMPLETE` (unchanged) |
| gap state | `EVIDENCE_PENDING` (unchanged) |

Respected.

`APP_23D_R3B_R3A_UNAUTHORIZED_MULTI_ASSET_WRITE` — not triggered.

---

## AE. Performance Matrix

**NOT_EXECUTED** — the phase terminated at the gate (`§2`), and no input that feeds performance changed.

Last validated state (unchanged DB): `1M / 3M / 6M / YTD / 1Y / Início` → TWR confidence **`PARTIAL`** for BRL,
XIRR `null`.

Because the ledger is identical and no reconstruction exists, the values cannot have moved.

`APP_23D_R3B_R3A_FALSE_TWR_COMPLETION` — not triggered.

## AF. Remaining Gaps

Unchanged from the R3 baseline (14 gaps), still including JHSF3, SAPR4, external cash flows, opening capital,
IRBR3, SNAG11, MALL11/MRFG3 quote issues and historical quote coverage. Not re-enumerated live (see `AE` rationale).

## AG. XIRR

Expected and unchanged: **unavailable**, reason `MISSING_EXTERNAL_FLOWS` (`fx_events = 0`).

## AH. Benchmark Regression

**NOT_EXECUTED (no runtime mutation, no source change).** `benchmark_observations` = 3,489, identical. The
portfolio series with `benchmark: NONE` renders from unchanged data.

## AI. Tax Impact

**No tax impact occurred.** The realized basis of `b5097c50…` did not change (cost still `INCOMPLETE`); the
effective ledger equals the raw ledger; no ledger row was written.

## AJ. Fiscal Review Boundary

No fiscal attention state was created or derived, because no reconstruction exists.
`APP_23D_R3B_R3A_UNAUTHORIZED_TAX_REWRITE` — not triggered.

---

## AK. Restart Durability

**NOT_APPLICABLE (no write to preserve).**

What was verified instead:

| Check | Result |
|---|---|
| runtime process | `atlas-app.exe` running (PID 7004, started 11:14:02 local) |
| `GET /health` | 200 `{"status":"ok"}` |
| `GET /ready` | 200 `migrations { applied: 53, expected: 53, status: up_to_date }` |
| tables | `transfer_cost_reconstructions`, `transfer_cost_reconstruction_lots` present, empty |
| partial unique index | present |
| reconstruction rows after restart | **0** |

`APP_23D_R3B_R3A_RESTART_DURABILITY_VALIDATED` is **not claimed** — nothing durable exists.

---

## AL. Replay Determinism

**NOT_EXECUTED.** Replay inputs did not change (raw ledger only) and no engine code changed. Determinism was
proven in R3 (permutation / prefix / append consistency).

## AM. Idempotency

**NOT EXECUTED — mandated by `§2`/`§45`.** With zero reconstructions, any `/confirm` (even an "exact duplicate"
replay) would create the **first** row. Automation must never perform that. Idempotency therefore remains
unverified in the owner DB; it stands proven in the disposable test DB (R3 API suite, 3/3, including a restart).

## AN. Unique Constraint

Verified live (structural, no writes):

```
transfer_cost_reconstruction_active_source_uniq
  CREATE UNIQUE INDEX … ON transfer_cost_reconstructions (portfolio_id, source_transfer_transaction_id)
  WHERE (status)::text = 'ACTIVE'::text
```

Plus `…_pkey`, `…_event_id_key` (unique), `…_portfolio_status_idx`, `…_asset_idx`.
The barrier is in force; it currently protects an empty table.

## AO. Database Constraints

**Structurally verified / runtime tests not executed.** Migration 53's vocabulary checks (evidence strength,
documentary status, positive quantity/cost) exist in the live schema. Behavioural tests (`§49`) belong to the
isolated test DB and were not re-run because the phase stopped at the gate and no code changed; the R3 evidence
(`tests/database/transfer-cost-reconstruction-persistence.test.ts`, 5/5) stands.

---

## AP. Owner Row Delta

| Entity | Before | After | Expected | Verdict |
|---|---:|---:|---|---|
| `transactions` | 172 | **172** | unchanged | ✅ |
| `transfer_cost_reconstructions` | 0 | **0** | +1 if confirmed | ⛔ not confirmed |
| reconstruction lots | 0 | **0** | ≥1 if confirmed | ⛔ not confirmed |
| `cost_basis_evidence` | 14 | **14** | unchanged | ✅ |
| `assets` | 52 | **52** | unchanged | ✅ |
| `fx_events` | 0 | **0** | unchanged | ✅ |
| migrations | 53 | **53** | unchanged | ✅ |

---

## AQ. Unexpected Write Audit

| Check | Result |
|---|---:|
| transaction rows written after the gate boundary | **0** |
| cost evidence rows | **14** (newest `confirmed_at` 2026-11-19) |
| reconstruction rows (any status) | **0** |
| lot rows | **0** |
| `fx_events` | **0** |
| market/benchmark ingestion in the window | none (`304` only) |

`APP_23D_R3B_R3A_UNEXPECTED_OWNER_WRITE` — not triggered.

---

## AR. Pre-Write Backup

| Field | Value |
|---|---|
| File | `backups/atlas_backup_atlas_local_r3b_r3_pre_migration_2026-11-26T02-01-42-538Z.sql` |
| Size | **20,165,768 B** (matches `§52`) |
| SHA-256 (recomputed) | `91c62fa1da277d8c3a622f773d12e521c6acf653d46983a57198d3f5fa24aaf3` |
| `.sha256` sidecar | identical |
| Prefix/suffix | `91c62fa1…aaf3` ✅ |
| Overwritten | **no** |

## AS. Post-Write Backup

**NOT CREATED — by design.** `§53` conditions it on a *successful financial audit*. There is no write to snapshot;
producing one would misrepresent the phase. The pre-write backup remains the canonical restore point.

---

## AT. HOTFIX-01 Regression

**No source change** (0 modified tracked files; HEAD `e49b20f`). The gate/reducer/error-mapping behaviour
introduced in `4448a3b` is intact by construction, and the packaged renderer that contains it is the one installed
(`C`). Explicitly not re-tested with a human click — that is exactly what is still missing.

## AU. Already-Applied UI

**NOT_APPLICABLE.** ITSA4 has no reconstruction, so the detail must still offer the normal preview/confirm path
(and does). `§56` (no stale enabled button after write) has no object.

## AV. R3B-R3 Regression

Not re-executed (gate stop, zero code change). Reference: API confirm suite 3/3 and app confirmation 4/4 green in
HOTFIX-01.

## AW. R3B-R2 Regression

Not re-executed. Reference: 6/6 app + 4/4 UI green in HOTFIX-01; policy semantics untouched.

## AX. R3B-R1 Regression

Not re-executed. Reference: 5/5 app + 3/3 UI green; preview values unchanged.

## AY. R3A Regression

Not re-executed. Reference: 4/4 UI green; workbench unchanged.

## AZ. R3 Regression

Not re-executed. No confidence/performance file changed.

## BA. HOTFIX-02 Regression

Not re-executed. Benchmark data unchanged (3,489 observations), XIRR reason canonical.

## BB. R15 Regression

Not re-executed. USD transactions still 12; no FX event; no foreign contamination.

## BC. Fiscal Regression

Not re-executed. No tax-engine file changed; no fiscal row written.

## BD. Typecheck

**NOT_EXECUTED (no source change).** Last green: `pnpm typecheck` 29/29 in HOTFIX-01 (`4448a3b`), and the only
commit since this audit's HEAD is the docs/probe commit.

## BE. Architecture

**NOT_EXECUTED (no source change).** `dependency-boundaries` was 15/15 green in HOTFIX-01.

---

## BF. Build Provenance Audit

`§59` — for build `0.4.0+4448a3b501bf`, all four layers correspond to the same source state:

| Layer | Evidence | Verdict |
|---|---|---|
| Source commit | build ID suffix `4448a3b501bf` = `4448a3b501bff831f7f66c84760ee5f1e1055629`; HEAD is the docs commit on top | ✅ |
| Working tree | **0 modified tracked files** | ✅ |
| Database package build output | `dist` oldest mtime `2026-11-26T13:57:07Z` **after** newest `src` mtime `2026-11-26T02:31:06Z` | ✅ fresh |
| API bundle | installed = packaged, `4ED2850A…8953CF`, 9,950,771 B | ✅ |
| Installed runtime | `buildId 0.4.0+4448a3b501bf`, `schemaExpectedMigrations 53` | ✅ |
| Behavioural marker | installed bundle contains `a.evidenceRecordId.localeCompare(…)`, legacy `a.id.localeCompare(b.id)` **absent** | ✅ |

## BG. Stale Dist Risk

`§60` — **current artifact: not stale.**

- `dist` is newer than every `src` file, and its content matches the committed source for the previously affected
  file (`transfer-cost-reconstruction.repository.ts:142` → `evidenceRecordId`).

**Historical note (already corrected, not a defect of this phase):** the *previous* R3 artifact
(`0.4.0+ec18fc92aaae`) had been packaged from a stale `packages/database/dist`, so its bundle still contained
`a.id.localeCompare(b.id)`. HOTFIX-01's rebuild materialised the committed source (1 changed line out of 255,260).
The risk was therefore **observed empirically** in the prior artifact, which is exactly why `§74`/`BM` schedule a
provenance gate before more financial owner writes.

`BUILD_PROVENANCE_STALE_DIST_DETECTED` — **not raised for the current build**.

## BH. Stable Installer Integrity

| Check | Expected | Observed |
|---|---|---|
| Path | `release/0.4.0/Atlas_0.4.0_x64-setup.exe` | present |
| SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` | **identical** ✅ |
| Size | `44,117,123` B | **identical** ✅ |

## BI. Git Status

- `HEAD` = `e49b20fb2405391230aa2263ab89b6db1d2de404` (HOTFIX-01 docs + read-only gate probe).
- **0 modified tracked files** during this audit.
- No source, schema, engine or installer change.
- The only artifact produced is this report (updated in place).

## BJ. Push

**`NOT_EXECUTED`.**

---

## BK. Human Retest Requirements

The confirmation must still be performed by the owner. The app is already running on the correct build.

1. **Carteira → Rentabilidade**.
2. Expand **"Por que esta rentabilidade é parcial?"** (the disclosure is collapsed — this is the step that was
   missing on both attempts).
3. Click **"Ver pendências históricas"**.
4. In **Transferências**, choose **ITSA4** → **"Ver detalhes da transferência"**.
5. Click **"Pré-visualizar reconstrução"**; wait for `Prévia pronta (efêmera)`.
6. Verify the gate: checkbox unchecked, **"Confirmar custo declarado" disabled**, reason line
   *"É necessário confirmar a declaração antes de continuar."* (`data-gate-can-confirm="no"`).
7. **Manually check** the acknowledgement → the button enables.
8. Click once → inline second step with `R$ 9.700,3632`, `10/10/2018`, `Declaração do titular`,
   `Documento primário: ausente`, `OWNER_DECLARATION_COST_POLICY_V1`.
9. Click the final **"Confirmar custo declarado"** once → receipt.
10. Do **not** touch JHSF3/SAPR4.
11. Run `npx tsx scripts/r3b-r3a-postwrite-gate.ts` → expected **exit 0**.

A useful pre-check: the audit can detect the moment the flow begins — the appearance of an authenticated
`POST …/preview` in `%LOCALAPPDATA%\Atlas\api.log` proves the click path is being walked.

---

## BL. Release Decision for JHSF3 / SAPR4

**Not released. No evidence exists to justify reuse.**

- Both remain at `0` reconstructions, cost `INCOMPLETE`, `EVIDENCE_PENDING`.
- The single-asset pattern has still not produced one successful owner write, so there is nothing to generalise.
- Sequential order remains: ITSA4 first (re-attempt), then `R3B-R4` (JHSF3), then `R3B-R5` (SAPR4).

---

## BM. Recommended Build Hardening Phase

Before additional financial owner writes, run:

> **`APP-23D-BUILD-01 — GENERATED DIST FRESHNESS & PACKAGING PROVENANCE GATE`**

Rationale is now empirical, not theoretical: the artifact that was installed for the R3 pre-click phase had been
packaged from a stale `packages/database/dist`, while the committed source already carried the corrected sort
tie-break (`a.evidenceRecordId`). The current build is consistent (`BF`), but the pipeline permitted the stale case
once. The gate should fail closed on `dist` older than `src` (or on any generated workspace output not matching
its source) before packaging.

This phase did **not** implement it (`§62`).

---

## BN. Final Verdict

### Primary

> ## `APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND`

### Not claimed

- `APP_23D_R3B_R3A_ITSA4_CONFIRMATION_DETECTED`
- `APP_23D_R3B_R3A_APPEND_ONLY_PERSISTENCE_VALIDATED`
- `APP_23D_R3B_R3A_PREVIEW_ACTUAL_RECONCILIATION_VALIDATED`
- `APP_23D_R3B_R3A_DOCUMENTARY_PROVENANCE_VALIDATED`
- `APP_23D_R3B_R3A_RESTART_DURABILITY_VALIDATED`
- `APP_23D_R3B_R3A_IDEMPOTENCY_VALIDATED`
- `APP_23D_R3B_R3A_ITSA4_POST_WRITE_VALIDATED`
- `APP_23D_R3B_R3A_READY_FOR_HUMAN_RETEST` (see note)

### Re-affirmed (verified again in this run)

- `APP_23D_R3B_R3_HOTFIX01_CONFIRMATION_UI_GATE_FIXED` — installed build is `0.4.0+4448a3b501bf`, renderer
  packaged from the fixed source, provenance consistent (`BF`).
- `APP_23D_R3B_R3_HOTFIX01_ZERO_OWNER_WRITE_VALIDATED` — still zero.
- `APP_23D_R3B_R3_HOTFIX01_ITSA4_READY_FOR_MANUAL_CONFIRMATION` — still ready.
- `APP_23D_R3B_R3_MIGRATION53_READY` — 53/53 `up_to_date`.
- `APP_23D_R3B_R3_PRECLICK_OWNER_STATE_VALIDATED` — byte-identical.

### Failure codes — none triggered

`…POLICY_MISMATCH`, `…FALSE_DOCUMENTARY_PROMOTION`, `…ORIGINAL_TRANSFER_MUTATED`, `…FAKE_BUY_CREATED`,
`…UNAUTHORIZED_QUANTITY_CHANGE`, `…MARKET_VALUE_CHANGED`, `…DOCUMENTARY_GAP_INCORRECTLY_REMOVED`,
`…FALSE_TWR_COMPLETION`, `…UNAUTHORIZED_TAX_REWRITE`, `…UNEXPECTED_OWNER_WRITE`, `…PREVIEW_ACTUAL_MISMATCH`,
`…DUPLICATE_ACTIVE_RECONSTRUCTION_DETECTED`, `…UNAUTHORIZED_MULTI_ASSET_WRITE`, `…BUILD_PROVENANCE_STALE_DIST_DETECTED`
(current build).

### The honest sentence

> Second attempt, same result: **the intention was not registered — not twice, not once.**
>
> This time the trace is finer: the client sent nothing, so there was nothing for the server to lose. The build is
> correct and traceable, the gate is correct and reachable, the data is untouched, and the primary document is
> still absent.
>
> The one thing that has never happened in Atlas is the human click.

---

## Appendix — Evidence provenance

| Fact | Source |
|---|---|
| 0 reconstructions / 0 lots / counts | `atlas_local` live query via `scripts/r3b-r3a-postwrite-gate.ts` (exit 2) |
| No authenticated preview/confirm | `%LOCALAPPDATA%\Atlas\api.log`, session 14:14:07Z → 14:24:09Z |
| Only transfer-evidence traffic = 2 unauth probes | same log, `14:15:00.624Z` / `14:15:00.694Z` (`401`) |
| `evidence-gaps` match is route mapping | log line `[_RouterExplorer] Mapped {…evidence-gaps, GET} route` |
| Build id / migrations expected | `_up_/runtime/runtime-manifest.json` |
| API bundle hash | `_up_/runtime/api/bundle.cjs` |
| exe hash/size | `%LOCALAPPDATA%\Atlas\atlas-app.exe` |
| Dist freshness | `packages/database/src` vs `packages/database/dist` mtimes (node) |
| Bundle sort marker | byte search for `a.evidenceRecordId.localeCompare` in installed bundle |
| `atlas_dev` has no table | `to_regclass('public.transfer_cost_reconstructions')` → `null` |
| Pre-write backup | `Get-FileHash` vs `.sha256` sidecar |
| Stable installer | `Get-FileHash release/0.4.0/Atlas_0.4.0_x64-setup.exe` |
| Declared values | `cost_basis_evidence` (6 ITSA4 rows, 3 current VERIFIED v2) |
| Quantity / market value | ledger replay in Decimal + `market_quotes` (2026-11-25 close 13.05) |
