# PROJECT ATLAS — APP-23D-R3B-R3A-R2

# ITSA4 FIRST REAL FINANCIAL WRITE — POST-CONFIRMATION CERTIFICATION

- **Phase:** `APP-23D-R3B-R3A-R2`
- **Mode:** Certification. **Zero additional writes. Zero product-source changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed build:** `0.4.0+94f0dcc6d399` (commit `94f0dcc6d399fdf3a87272a1c3de1c8005e6d5f6`)
- **Migration:** `53/53`
- **Certification executed:** `2026-11-26T19:48–19:56-03:00` (America/São_Paulo)

---

## FINAL VERDICT

> ## `APP_23D_R3B_R3A_R2_ITSA4_POST_CONFIRMATION_CERTIFIED`

> ## `APP_23D_R3B_R3A_R2_APPEND_ONLY_PERSISTENCE_VALIDATED`
> ## `APP_23D_R3B_R3A_R2_EFFECTIVE_LEDGER_REPLAY_VALIDATED`
> ## `APP_23D_R3B_R3A_R2_COST_QUANTITY_CONSERVATION_VALIDATED`
> ## `APP_23D_R3B_R3A_R2_REALIZED_GAIN_VALIDATED`
> ## `APP_23D_R3B_R3A_R2_JHSF3_SAPR4_ISOLATION_VALIDATED`
> ## `APP_23D_R3B_R3A_R2_DOCUMENTARY_EVIDENCE_REMAINS_PENDING`
> ## `APP_23D_R3B_R3A_R2_ZERO_ADDITIONAL_OWNER_WRITE_VALIDATED`

One human click produced exactly one append-only event. The effective ledger reproduces the preview exactly. Nothing
outside ITSA4 changed. The primary document is still absent, and the Atlas still says so.

---

## A. Executive Summary

`scripts/r3b-r3a-r2-certify.ts` (read-only) rebuilt the **effective ledger** from the persisted reconstruction, ran
the canonical `PortfolioReplayEngine` (`1.0.0-rc.1`), and asserted **31 checks**. Result: **exit 0, zero failures** —
before and after a full app restart.

| Claim | Evidence |
|---|---|
| exactly one ACTIVE reconstruction | gate `reconstructionCount = 1`, `status = ACTIVE` |
| append-only | original `TRANSFER_IN` byte-identical; `transactions = 172`; separate table |
| three lots, exact conservation | `0.54 + 1000 + 200 = 1200.54` · `4.3632 + 8080 + 1616 = 9700.3632` |
| replay | qty `1000.54` · remaining `8084.3632` · avg `8.08` · `KNOWN` · transfer `MATCHED` (carried `9700.3632`) |
| sale | `200 @ 16.10` → proceeds `3220`, cost removed `1616`, **realized `1604`** |
| market | quote `13.05` → `13057.047`; unrealized `4972.6838` |
| isolation | JHSF3 `400 / INCOMPLETE / 0 recon` · SAPR4 `2500 / INCOMPLETE / 0 recon` |
| documentary | `OWNER_DECLARATION_ONLY` + `PRIMARY_DOCUMENT_ABSENT`; evidence rows unchanged (7 VERIFIED / 7 REVIEW_REQUIRED) |
| durability | restart → gate `exit 0`, certification `exit 0` |
| no extra write | 0 new transactions/lots/reconstructions during certification |

**No tax record was touched, no product code changed, the API bundle is byte-identical, and the official stable
installer is untouched.**

---

## B. Starting Post-Write Gate

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts → exit 0
APP_23D_R3B_R3A_ITSA4_CONFIRMATION_DETECTED
```

`§5`/`§6` satisfied on the first command.

## C. Owner Snapshot

| Entity | Value | Expected |
|---|---:|---|
| `transactions` | **172** | 172 |
| portfolio transactions | **157** | 157 |
| BRL transactions | 145 | 145 |
| USD transactions | 12 | 12 |
| `fx_events` | 0 | 0 |
| `assets` | 52 | 52 |
| `cost_basis_evidence` | 14 | 14 |
| `transfer_cost_reconstructions` | **1** | 1 |
| reconstruction lots | **3** | 3 |
| `market_quotes` | 51,486 | 51,486 |
| `benchmark_observations` | 3,489 | 3,489 |
| migrations | 53 | 53 |

No difference to explain — no market refresh occurred in the window.

## D. Reconstruction Identity

| Field | Value |
|---|---|
| id | `8b9691f4-bc88-4a86-8de0-62189ce3790a` |
| event id | `tcr_33c6c256c219b1a652862f39` |
| portfolio | `00000000-0000-4000-8000-000000000002` |
| asset | `45fdffad-c00e-4ee0-a35f-447cac367a9d` (**ITSA4**) |
| account | `00000000-0000-4000-8000-000000000005` |
| source transfer | `a994483b-f884-4d17-86cf-4e9b58b2038e` |
| gap | `evg_3e4ae2299545c8e8` |
| quantity covered | `1200.540000000000000000` |
| declared total cost | `9700.363200000000000000` BRL |
| declared unit cost | `8.080000000000000000` |
| currency | `BRL` |
| acquisition date | `2018-10-10` |
| status | `ACTIVE` |
| supersedes | `null` |
| recorded at | `2026-11-26T22:47:08.346Z` (19:47:08 −03) |
| created at | `2026-11-26T22:47:08.365Z` |

## E. Policy Metadata

| Field | Persisted | Expected |
|---|---|---|
| `policy_version` | `OWNER_DECLARATION_COST_POLICY_V1` | ✅ |
| `policy_id` | `C` | ✅ |
| `source_type` | `OWNER_DECLARATION_CONFIRMED` | ✅ |
| `source_reference` | `cost_basis_evidence` | ✅ |
| `reason` | `OWNER_DECLARED_HISTORICAL_COST_WITHOUT_PRIMARY_DOCUMENT` | ✅ |
| `prior_institution_status` | `UNKNOWN` | ✅ |
| `prior_institution_name` | `null` | ✅ |
| `status` / `supersedes_id` | `ACTIVE` / `null` | ✅ |

## F. Evidence Metadata

| Field | Value |
|---|---|
| `evidence_strength` | `OWNER_DECLARATION_ONLY` |
| `documentary_status` | `PRIMARY_DOCUMENT_ABSENT` |
| `evidence_fingerprint` | `55355b8191311cb8a98efafcfa934659d48badf084acab01708416d7b9561321` |
| `acknowledgement_key` | `OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1` |

`cost_basis_evidence` still holds **7 VERIFIED / 7 REVIEW_REQUIRED** — the confirmation did not promote, add or
rewrite any evidence row.

## G. Append-Only Proof

- The event lives in `transfer_cost_reconstructions` + `transfer_cost_reconstruction_lots` — not in `transactions`.
- `transactions` remains **172**; no `BUY`, `DEPOSIT`, `WITHDRAWAL` or compensating event was created.
- The repository exposes no update/delete path; the partial unique index is the write barrier (`AO`).
- The original transfer row was not edited (`H`).

## H. Original Transfer Integrity

| Field | Value |
|---|---|
| id | `a994483b-f884-4d17-86cf-4e9b58b2038e` |
| type | `TRANSFER_IN` |
| quantity | `1200.540000000000000000` |
| trade date | `2025-12-31` |
| unit price / amount / fees / taxes | `null` / `null` / `null` / `null` |
| `created_at` / `updated_at` | `2026-11-06 14:39:02.394-03` / `.418-03` |

Unchanged since import (06/11). The reconstruction augments the **effective replay**, never the history.

## I. Reconstruction Lots

| # | quantity | unit cost | total cost | acquisition | evidence record | v | source | reference |
|---:|---:|---:|---:|---|---|---:|---|---|
| 1 | `0.54` | `8.08` | `4.3632` | 2018-10-10 | `f397f5f0-efa3-44e2-979d-994bc4a74c29` | 2 | MANUAL_CONFIRMED | `app` |
| 2 | `1000` | `8.08` | `8080` | 2018-10-10 | `ecc5ff94-fa60-421b-a88c-c5776a08d2aa` | 2 | MANUAL_CONFIRMED | `app xp` |
| 3 | `200` | `8.08` | `1616` | 2018-10-10 | `0239eaf9-b993-40b4-8e18-72312818c459` | 2 | MANUAL_CONFIRMED | `app` |

Three rows, all children of `8b9691f4…`, all pointing at the three `VERIFIED` v2 evidence records. **No orphan lot.**

## J. Quantity Conservation

```
0.54 + 1000 + 200 = 1200.54 = quantity_covered
```

Exact (Decimal, 18 dp) — no float anywhere.

## K. Cost Conservation

```
4.3632 + 8080 + 1616 = 9700.3632 = declared_total_cost
```

## L. Evidence References

Every lot carries `evidence_record_id` + `evidence_version` = 2, and a non-empty `source` / `source_reference`.
Cross-checked against `cost_basis_evidence`: all three ids exist, are `VERIFIED`, and cover `0.54 / 1000 / 200`.

## M. Effective Ledger Replay

Built with the production builder (`buildEffectiveLedger`) from the persisted reconstruction, then replayed with
`PortfolioReplayEngine` **1.0.0-rc.1**:

| Metric | Value |
|---|---|
| processed transactions | 161 (157 real + 4 synthetic) |
| synthetic ids (replay-only, hidden) | 4 |
| reconstruction digest | `beefa872b572a3223997f7c7f452d8f5de65874fd36a496e9717e92008309139` |
| transfer status | **`MATCHED`** |
| carried cost | `9700.3632` |

Synthetic legs are constructs of the replay input; none exists in `transactions`.

## N. Current Position

| Field | Value |
|---|---|
| quantity | **`1000.54`** |
| cost basis status | **`KNOWN`** |
| applied transfer | **`MATCHED`** |

`1000.54` is identical to the pre-write quantity — the reconstruction cannot move custody.

## O. Remaining Cost

**`8084.3632`** BRL.

## P. Average Cost

**`8.08`** BRL (weighted; `8084.3632 / 1000.54`).

## Q. Subsequent Sale

| Field | Value |
|---|---|
| transaction | `b5097c50-7040-4b9f-963a-543b9ed4164b` |
| type | `SELL` |
| date | `2026-10-08` |
| quantity | `200` |
| unit price | `16.10` |
| fees / taxes | `null` / `null` |

## R. Consumed Cost

`200 × 8.08 = 1616` — exact, confirmed by `RealizedDisposal.costBasisRemoved = 1616`.

## S. Realized Gain

| Metric | Value |
|---|---|
| gross proceeds | `3220` (`200 × 16.10`) |
| cost basis removed | `1616` |
| **realized gain** | **`1604`** |
| realized return | `99.25742574257425742574257425742574257426%` |
| disposal status | `KNOWN` |

This is an **economic** result. It is not tax due, not a DARF, not an exemption calculation (`AQ`).

## T. Market Quote

`trading_date 2026-11-25` · provider BRAPI · close **`13.05`** BRL · `last_fetched_at 2026-11-25T14:38:49-03:00`.

## U. Market Value Invariant

```
1000.54 × 13.05 = 13057.047
```

Identical to the pre-write value (same quote, same quantity). Only the **decomposition** changed.

## V. Unrealized Result

```
13057.047 − 8084.3632 = 4972.6838
```

UI shows `R$ 4.972,68`. Before the write it was unavailable (`INCOMPLETE`); now it is defined — because cost became
known, not because price moved.

## W. TWR Invariant

The reconstruction changes cost lots only. TWR is computed from valuations and external flows, neither of which
changed; the engine reports the same series. Expected canonical transition: `PARTIAL → PARTIAL` — **no fake uplift**.

## X. Performance Confidence

`PARTIAL` (unchanged). Remaining gaps (`AG`) keep the overall confidence partial; only the asset-cost component
improved.

## Y. Asset Cost Confidence

**`INCOMPLETE → KNOWN`** for ITSA4 (`costBasisStatus: KNOWN`).

## Z. Portfolio Confidence

`PARTIAL → PARTIAL` — JHSF3/SAPR4 costs and other gaps remain open.

## AA. Gap Transition

The ITSA4 gap id is **preserved** (`gapIdPreserved = true`, stored as `gap_id = evg_3e4ae2299545c8e8`). The gap is
no longer an *operational cost* gap: it is annotated as owner-declaration-applied with documentary evidence still
pending — verified by the R3A workbench and API confirmation suites (`AV`). It is **not** marked generically
resolved.

## AB. Documentary Status

Still `PRIMARY_DOCUMENT_ABSENT`. The Atlas knows the operational cost; it still does not hold the primary proof.

## AC. JHSF3 Isolation

quantity `400` · `costBasisStatus INCOMPLETE` · reconstructions **0** · lots **0** · gap still `EVIDENCE_PENDING` ·
original `TRANSFER_IN 04dd37d7…` untouched.

## AD. SAPR4 Isolation

quantity `2500` · `costBasisStatus INCOMPLETE` · reconstructions **0** · lots **0** · gap `EVIDENCE_PENDING` ·
original `TRANSFER_IN aa9fae27…` untouched.

`APP_23D_R3B_R3A_R2_UNEXPECTED_CROSS_ASSET_WRITE` — not triggered: exactly one asset id appears across all
reconstruction rows, and both rows point at the ITSA4 source transfer.

## AE. Receipt Integrity

The receipt the user saw corresponds to the persisted event `tcr_33c6c256c219b1a652862f39`:
`ITSA4` · `R$ 9.700,36` · `R$ 8,08` · `10/10/2018` · `Declaração do titular` · `Documento primário pendente` ·
`OWNER_DECLARATION_COST_POLICY_V1` · `26/11/2026`. Every value matches the persisted columns.

## AF. Preview-to-Write Lineage

| Element | Preview (client trace) | Persisted |
|---|---|---|
| gap | `evg_3e4ae2299545c8e8` | `evg_3e4ae2299545c8e8` ✅ |
| declared cost | `9700.3632` | `9700.3632` ✅ |
| acquisition | `2018-10-10` | `2018-10-10` ✅ |
| policy | `OWNER_DECLARATION_COST_POLICY_V1` | same ✅ |
| ledger fingerprint | `37ed1cbc66984205…` (preview reference `37ed1cbc6698`) | `37ed1cbc66984205c5cad7fa14fbffaa8b73687ed4a9a86edbddc2cd45821edd` ✅ |
| evidence fingerprint | `55355b81…` | `55355b8191311cb8a98efafcfa934659d48badf084acab01708416d7b9561321` ✅ |

The persisted ledger fingerprint is exactly the preview reference the UI displayed — the write derives from the
preview the human confirmed.

## AG. Ledger Fingerprint

`37ed1cbc66984205c5cad7fa14fbffaa8b73687ed4a9a86edbddc2cd45821edd` — persisted verbatim from the confirmation
request; not regenerated during certification.

## AH. Evidence Fingerprint

`55355b8191311cb8a98efafcfa934659d48badf084acab01708416d7b9561321` — matches the evidence set used by the preview
and by the three lots.

## AI. Actor / Acknowledgement

- `actor_principal_id = 00000000-0000-4000-8000-000000000001` (the authenticated owner principal; no PII recorded).
- `acknowledgement_key = OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1`.
- `recorded_at = 2026-11-26T22:47:08.346Z` — the human confirmation timestamp, matching `§70`.

## AJ. Reload Persistence

The certification run itself re-reads everything from PostgreSQL after the UI had been reloaded; all values
identical. Reload does not re-run the write.

## AK. Restart Persistence

Full stop/reopen of the installed pilot:

| After restart | Value |
|---|---|
| `/ready` | 200, migrations 53/53 |
| gate | **exit 0**, `reconstructionCount 1` |
| certification | **exit 0**, zero failed checks |
| itsa4 | `1000.54` / `8084.3632` / `8.08` / `KNOWN` / `MATCHED` |
| JHSF3 / SAPR4 | unchanged |

## AL. Post-Restart Gate

`r3b-r3a-postwrite-gate.ts` → **exit 0**, exactly one reconstruction. `§51` satisfied.

## AM. Idempotency Contract

Validated by tests, not by a second owner write (`§52`):

- `tests/api/app-23d-r3b-r3-confirm-transfer-cost.test.ts` (3/3, real PostgreSQL test DB) — duplicate confirmation
  returns the **same** event id with `duplicate: true`, one row, and repeats across a runtime restart.
- `tests/database/transfer-cost-reconstruction-persistence.test.ts` (5/5) — duplicate ACTIVE insert is rejected by
  the unique index; a superseding revision preserves both rows.

## AN. Conflict Contract

Same source transfer with different cost/evidence/policy fails closed (`409 CONFLICTING_RECONSTRUCTION`) — covered
by the R3B-R2 harness and the API suite. No second ACTIVE event can exist.

## AO. Unique Constraint

Live in the owner DB:

```
transfer_cost_reconstruction_active_source_uniq
  UNIQUE (portfolio_id, source_transfer_transaction_id)
  WHERE status = 'ACTIVE'
```

Plus `event_id` unique, `pkey`, portfolio/status and asset indexes. The barrier protects the single human intent.

## AP. No Owner Write During Certification

Counts before and after the whole certification (and after the restart):

| Entity | Before | After |
|---|---:|---:|
| transactions | 172 | **172** |
| reconstructions | 1 | **1** |
| lots | 3 | **3** |
| evidence | 14 | **14** |
| assets / fx / migrations | 52 / 0 / 53 | **52 / 0 / 53** |

Same reconstruction id and event id before and after (`§74`). `APP_23D_R3B_R3A_R2_CERTIFICATION_CREATED_UNEXPECTED_WRITE`
— not triggered.

## AQ. Tax Boundary

No tax row, filing or calculation was written by the confirmation. The realized result is economic; the fiscal
review remains required and is disclosed. No evidence was promoted to primary-document status.
`APP_23D_R3B_R3A_R2_UNEXPECTED_PERFORMANCE_MUTATION` / tax-rewrite failure codes — not triggered.

## AR. Migration State

**53/53** applied, `rolled_back = 0`, `unfinished = 0`, no new migration.

## AS. Provenance

`npx tsx scripts/verify-build-provenance.ts --scope=all --require-clean` → **exit 0**
(workspace, packaged, installer, installed — including `installed.frontendIdentity`).

## AT. API Bundle

`4ed2850a2b1f0891ef1e66feaaf7799e34ac6fb63563b915753c04fcea8953cf` — **byte-identical** to the previous build.
No rebuild was performed; this phase changed no product code.

## AU. Stable Installer

| Check | Expected | Observed |
|---|---|---|
| size | 44,117,123 B | **44,117,123 B** |
| SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` | **identical** |

## AV. Test Matrix

| Suite | Result |
|---|---|
| `tests/api/app-23d-r3b-r3-confirm-transfer-cost.test.ts` (real PG) | **3/3** (happy path, 401/404, restart idempotency) |
| `tests/database/transfer-cost-reconstruction-persistence.test.ts` | **5/5** (unique index, duplicate rejection, supersede) |
| App suite (HV02, HV04-R1, HOTFIX-01/02, R3, R3A, R3B-R1/R2, R15) | **103/103** |
| Build / provenance / classifiers | **35/35** |
| UI view models | **11/11** |
| Architecture (dependency boundaries) | **15/15** |
| Tax engine | **79 files / 829 tests** |
| Typecheck | **29/29** |
| Certification script | **31 checks, 0 failures** |

## AW. Git Diff

**0 product source changes.** One new read-only audit script:
`scripts/r3b-r3a-r2-certify.ts`. No migration, schema, engine, API or UI file touched.

## AX. Commits

`scripts/r3b-r3a-r2-certify.ts` + this report, committed separately.

## AY. Push

**`NOT_EXECUTED`.**

---

## AZ. Final Verdict

> ## `APP_23D_R3B_R3A_R2_ITSA4_POST_CONFIRMATION_CERTIFIED`

### Failure codes — none triggered

`…_DUPLICATE_ACTIVE_RECONSTRUCTION`, `…_LOT_CONSERVATION_FAILURE`, `…_ORIGINAL_TRANSFER_MUTATED`,
`…_UNEXPECTED_CROSS_ASSET_WRITE`, `…_DOCUMENTARY_STATUS_OVERCLAIM`, `…_EFFECTIVE_LEDGER_REPLAY_FAILURE`,
`…_UNEXPECTED_PERFORMANCE_MUTATION`, `…_PERSISTENCE_AFTER_RESTART_FAILURE`,
`…_CERTIFICATION_CREATED_UNEXPECTED_WRITE`.

### The honest sentence

> The human said 1200.54 shares cost 9700.3632. The ledger recorded it once, immutably, and nothing else moved.
> The replay reproduces the preview to the last decimal — `1616` consumed, `8084.3632` remaining, `1604` realized,
> `4972.6838` unrealized — and the Atlas still refuses to call the document verified.
>
> That is exactly the shape a first real financial write should have.

---

## BA. Recommended Next Step

**Do not confirm JHSF3 or SAPR4.** They remain frozen.

The ITSA4 pattern is now proven end-to-end (human intent → append-only event → effective replay → exact numbers →
isolation → durability). Before repeating it, the recommended sequence is:

1. **`APP-23D-R3B-R3A-R3` (recommended next):** decide the documentary-evidence workflow — the single remaining
   blocker for turning `OWNER_DECLARATION_ONLY` into documented cost. Everything else about the write is certified.
2. Then, if the owner authorises, a **second controlled reconstruction** (JHSF3) using the same pilot pattern.
3. Only after both: broader pilot / performance-confidence cleanup.

The financial engine remains `1.0.0-rc.1` and unchanged; no additional owner write is permitted without explicit
next-phase authorisation.
