# PROJECT ATLAS — APP-23D-R3B-R3A-R2

# ITSA4 FIRST REAL FINANCIAL WRITE — POST-CONFIRMATION CERTIFICATION

- **Phase:** `APP-23D-R3B-R3A-R2 — FIRST REAL WRITE CERTIFICATION`
- **Mode:** Certification attempt. **Zero writes. Zero source changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed build:** `0.4.0+267ed4919d1b` (commit `267ed4919d1b25628bb53d70a9503a364acb90a9`)
- **Migration:** `53/53` (`up_to_date`, `/ready` 200)
- **Repository HEAD:** `4f7c8c10370c0e6f3676a8bb06f96404d4040fc4`
- **Executed at:** `2026-11-26T13:39–13:40-03:00` (America/São_Paulo)

---

## FINAL VERDICT

> ## `APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND`

The absolute gate (`§2`) returned **exit 2**. Per `§68`, **no partial certification was produced** and the phase
stopped immediately.

There is no first financial write to certify.

---

## A. Executive Summary

The certification could not begin. `transfer_cost_reconstructions` is **0** — not a rolled-back event, not a
superseded one, no row at all. The owner database is byte-identical to the pre-click baseline that BUILD-01
released for retest.

Additionally, the runtime log proves the flow was **never entered** in the currently installed build: across a
~4h20m session there is not a single `preview`, `confirm`, or even transfer-detail request — only dashboard polling.

| Expectation | Reality |
|---|---|
| exactly one ITSA4 reconstruction | **0** |
| reconstruction lots | **0** |
| original transfer immutable | ✅ (never touched) |
| JHSF3 / SAPR4 reconstructions | **0** / **0** |
| evidence still `OWNER_DECLARATION_ONLY` | ✅ (14 rows, unchanged) |
| documentary proof absent | ✅ |
| TWR `PARTIAL` | ✅ (unchanged) |
| provenance of installed build | install manifest still `0.4.0+267ed4919d1b` |

Nothing was called, clicked, simulated, repaired or created by this audit.

---

## B. Human Write Gate

Command (first action of the phase):

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts
→ exit 2
→ verdict: APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND
```

| Check | Expected for certification | Observed |
|---|---|---|
| exit code | `0` | **`2`** |
| `reconstructionCount` | 1 | **0** |
| `reconstructions[]` | 1 ACTIVE | **`[]`** |
| lots | ≥1 | **0** |
| `transfer_cost_reconstructions` by status | 1 ACTIVE | **(empty set)** |

`SELECT status, count(*) … GROUP BY status` returns **no rows**.

**Decision:** STOP (`§2`, `§68`). No `/confirm`, no acknowledgement generation, no browser automation, no insert,
no "fix".

`exit 3` (duplicate) and `exit 4` (multi-asset) were not reachable.

---

## C. Build Provenance Gate

**NOT EXECUTED — phase terminated at the gate.**

`§5` places provenance before the financial audit; `§2` terminates the phase on exit 2 and forbids continuing.
Running the verifier now would not change the result and was deliberately not performed, so this report makes no
certification claim about the write.

What is recorded instead (read-only, from the installed manifest):

| Field | Value |
|---|---|
| `buildId` | `0.4.0+267ed4919d1b` |
| `gitCommit` | `267ed4919d1b25628bb53d70a9503a364acb90a9` |
| `schemaExpectedMigrations` | `53` |

Reference: the BUILD-01 phase certified `--scope=all` **exit 0** on exactly this build before the retest window.

---

## D. Installed Runtime Identity

| Layer | Observed |
|---|---|
| Process | `atlas-app.exe` PID 9632, started `2026-11-26T12:16:40-03:00` |
| `GET /health` | 200 `{"status":"ok"}` |
| `GET /ready` | 200, `database: connected`, `migrations { applied: 53, expected: 53, status: up_to_date }` |
| Installed manifest | `buildId 0.4.0+267ed4919d1b`, commit `267ed491…` |
| Owner DB | `atlas_local` @ 5434 |

The runtime ready to receive the human click is the expected one.

---

## E. Owner Before/After Baseline

| Entity | Pre-click baseline | Now | Delta |
|---|---:|---:|---:|
| `transactions` | 172 | **172** | 0 |
| portfolio transactions | 157 | **157** | 0 |
| BRL / USD transactions | 145 / 12 | **145 / 12** | 0 |
| `transfer_cost_reconstructions` | 0 | **0** | 0 |
| reconstruction lots | 0 | **0** | 0 |
| `cost_basis_evidence` | 14 | **14** | 0 |
| `assets` | 52 | **52** | 0 |
| `fx_events` | 0 | **0** | 0 |
| migrations | 53 | **53** | 0 |
| `market_quotes` | 51,486 | **51,486** | 0 |
| `benchmark_observations` | 3,489 | **3,489** | 0 |

No "before/after" exists: there is only "before".

---

## F. Reconstruction Inventory

**NOT_APPLICABLE — 0 rows.** No reconstruction id, status, actor, fingerprint or `recordedAt` to inventory.

## G. Reconstruction Lots

**NOT_APPLICABLE — 0 rows.**

## H. Policy

**NOT_APPLICABLE.** No persisted `policy_version`. Nothing can mismatch
(`APP_23D_R3B_R3A_POLICY_MISMATCH` not triggered).

## I. Evidence Strength

**NOT_APPLICABLE (no persisted event).**

The *input* evidence is unchanged and still owner-declared: 6 ITSA4 rows (`BROKERAGE_NOTE`,
`MANUAL_CONFIRMED`, refs `app` / `app xp`), 3 current `VERIFIED` v2 covering
`1000 + 200 + 0.54 = 1200.54` @ `8.08` = `9700.3632`, acquisition `2018-10-10`, no attached document.

## J. Documentary Status

**NOT_APPLICABLE.** Nothing was promoted; no evidence row changed.

---

## K. Original Transfer Immutability

Loaded live — identical to every prior audit:

| Field | Value |
|---|---|
| id | `a994483b-f884-4d17-86cf-4e9b58b2038e` |
| type | `TRANSFER_IN` |
| quantity | `1200.540000000000000000` |
| trade date | `2025-12-31` |
| account | `00000000-0000-4000-8000-000000000005` |
| asset | `45fdffad-c00e-4ee0-a35f-447cac367a9d` (ITSA4) |
| group / unit price / amount / fees / taxes | `null` |
| `created_at` / `updated_at` | `2026-11-06 14:39:02.394-03` / `.418-03` |

`APP_23D_R3B_R3A_ORIGINAL_TRANSFER_MUTATED` — not triggered.

## L. Append-Only Proof

**NOT_APPLICABLE — no new record exists.** The barrier that will protect it (`transfer_cost_reconstruction_active_source_uniq`)
remains in force over an empty table.

## M. Fake BUY Audit

| Check | Observed |
|---|---|
| new ordinary `BUY` | **0** |
| `transactions` | 172 |

`APP_23D_R3B_R3A_FAKE_BUY_CREATED` — not triggered.

## N. Fake Cash Audit

No `DEPOSIT`, `WITHDRAWAL`, cash adjustment or fake transfer cash. `fx_events = 0`.

## O. Effective Ledger

**NOT_APPLICABLE.** With zero active reconstructions the effective ledger equals the raw ledger; no synthetic legs
exist.

---

## P. Quantity Reconciliation

Pre-state only (Decimal):

```
TRANSFER_IN  1200.54  (2025-12-31)
SELL         −200.00  (2026-10-08)
─────────────────────────────────
              1000.54
```

| Moment | Quantity |
|---|---:|
| Baseline | `1000.54` |
| Now | **`1000.54`** |

`APP_23D_R3B_R3A_UNAUTHORIZED_QUANTITY_CHANGE` — not triggered.

## Q. Quote Snapshot

ITSA4 `trading_date 2026-11-25`, provider BRAPI, close `13.050000000000000000` BRL
(`last_fetched_at 2026-11-25T14:38:49-03:00`). Same snapshot used by the preview.

## R. Market Value Invariant

```
1000.54 × 13.05 = 13057.047   (Decimal, exact)
```

Before reconstruction and now: **`13057.047`**. There is no "after" to compare, so the invariant is trivially
preserved (`APP_23D_R3B_R3A_MARKET_VALUE_CHANGED` not triggered).

## S. Historical Cost

Operational cost remains **`INCOMPLETE`** (total/average `null`). The declaration exists; the recognition does not.

## T. Sales Inventory

| Transaction | Type | Qty | Price | Trade date |
|---|---|---:|---:|---|
| `b5097c50-7040-4b9f-963a-543b9ed4164b` | `SELL` | 200 | 16.10 | 2026-10-08 |

Proceeds `3220.00`. Cost consumed `null` (cost basis unknown).

## U. Cost Consumption

**NOT_APPLICABLE as an outcome.** `1616 / 8084.3632 / 8.08` remain preview projections.

## V. Cost Conservation

The identity `1616 + 8084.3632 = 9700.3632` holds on the declared values but is **not** enforced in any replay,
because no reconstruction was persisted.

## W. Realized Result

**NOT_APPLICABLE.** Realized remains `INCOMPLETE` for the 2026-10-08 sale; `1604` was never written.

---

## X. Preview-to-Actual Certification

| Metric | Preview | Actual | Delta | Verdict |
|---|---:|---|---:|---|
| Current quantity | 1000.54 | 1000.54 | 0 | ✅ invariant only |
| Historical cost | 9700.3632 | **not applied** | — | ⛔ no write |
| Consumed cost | 1616 | **not applied** | — | ⛔ no write |
| Remaining cost | 8084.3632 | **not applied** | — | ⛔ no write |
| Average cost | 8.08 | **not applied** | — | ⛔ no write |
| Market value same snapshot | 13057.047 | 13057.047 | 0 | ✅ |
| Realized gain | 1604 | `INCOMPLETE` | — | ⛔ no write |
| TWR confidence | PARTIAL | PARTIAL | 0 | ✅ |

`APP_23D_R3B_R3A_PREVIEW_ACTUAL_MISMATCH` — **not triggered**: the `⛔` rows describe an absent write, not a
numerical divergence.

## Y. Cost State Transition

`INCOMPLETE` → (`not applied`) → **`INCOMPLETE`**.

## Z. Four Confidence Dimensions

| Dimension | Now |
|---|---|
| Cost calculation | incomplete |
| Documentary | incomplete |
| Tax evidence | `OWNER_DECLARATION_ONLY` (input only) |
| Performance | partial |

## AA. Workbench Transition

**NOT_APPLICABLE.** No `OWNER_DECLARATION_APPLIED` badge; ITSA4/JHSF3/SAPR4 all remain plain `EVIDENCE_PENDING`.

## AB. Documentary Gap Persistence

ITSA4 remains visible as a documentary gap — trivially, since nothing changed.

## AC. Traceability

Gap `evg_3e4ae2299545c8e8` remains bound to transfer `a994483b…`; no duplicate gap was created (no write).

## AD. JHSF3 Freeze

reconstructions **0**; `TRANSFER_IN 04dd37d7…` (600, 2025-12-31); cost `INCOMPLETE`; gap `EVIDENCE_PENDING`.

## AE. SAPR4 Freeze

reconstructions **0**; `TRANSFER_IN aa9fae27…` (3300, 2025-12-31); cost `INCOMPLETE`; gap `EVIDENCE_PENDING`.

`APP_23D_R3B_R3A_UNAUTHORIZED_MULTI_ASSET_WRITE` — not triggered.

---

## AF. TWR Matrix

**NOT_EXECUTED** — `§2` stop. Inputs unchanged (ledger identical, no reconstruction), so the last validated state
(`1M/3M/6M/YTD/1Y/Início` → `PARTIAL`) cannot have moved.

`APP_23D_R3B_R3A_FALSE_TWR_COMPLETION` — not triggered.

## AG. Remaining Gaps

Unchanged (14 gaps: JHSF3, SAPR4, external cash flows, opening capital, IRBR3, SNAG11, MALL11/MRFG3 quotes,
historical quote coverage). Not re-enumerated live.

## AH. XIRR

Unchanged: unavailable, `MISSING_EXTERNAL_FLOWS` (`fx_events = 0`).

## AI. Benchmark Regression

Not re-executed. `benchmark_observations` = 3,489, identical; portfolio series with `benchmark: NONE` unaffected.

## AJ. Tax Impact

**None.** Realized basis of `b5097c50…` unchanged (cost `INCOMPLETE`); effective ledger equals raw ledger.

## AK. Tax Evidence

Still `OWNER_DECLARATION_ONLY` — and no reconstruction exists to carry it.
`APP_23D_R3B_R3A_UNAUTHORIZED_TAX_REWRITE` — not triggered.

## AL. Receipt Audit

**NOT_APPLICABLE.** No request accepted, no receipt produced or persisted.

## AM. UI Already-Applied State

**NOT_APPLICABLE.** ITSA4 must still offer the normal preview/confirm path — and it does.

## AN. Idempotency

**NOT EXECUTED — mandated.** With zero reconstructions, any `/confirm` (even an "exact duplicate" replay) would
create the first row. Idempotency remains verified only in the disposable test DB (R3 suite, 3/3).

## AO. Unique Index

Present and active (`transfer_cost_reconstruction_active_source_uniq`, partial on
`(portfolio_id, source_transfer_transaction_id) WHERE status = 'ACTIVE'`), protecting an empty table.

---

## AP. Restart Durability

**NOT_APPLICABLE (no write to survive).** The runtime restarted at `12:16:40-03:00` and is healthy: `/ready` 200,
migrations 53/53. Reconstruction count after restart: **0**.

## AQ. Replay Determinism

**NOT_EXECUTED.** No reconstruction input; determinism proven in R3 (permutation/prefix/append consistency) and
re-exercised by the DB suite.

---

## AR. Owner Row Delta

| Entity | Pre-click | Post-click | Expected | Verdict |
|---|---:|---:|---|---|
| transactions | 172 | **172** | 172 | ✅ |
| transfer_cost_reconstructions | 0 | **0** | 1 | ⛔ |
| reconstruction lots | 0 | **0** | ≥1 | ⛔ |
| cost_basis_evidence | 14 | **14** | 14 | ✅ |
| assets | 52 | **52** | 52 | ✅ |
| fx_events | 0 | **0** | 0 | ✅ |
| migrations | 53 | **53** | 53 | ✅ |
| JHSF3 reconstructions | 0 | **0** | 0 | ✅ |
| SAPR4 reconstructions | 0 | **0** | 0 | ✅ |

## AS. Timestamp Write Audit

No write occurred in the window, so there is nothing to classify. Newest financial timestamps remain from the
November import (`transactions` max `created_at` `2026-11-23 15:09:26-03`; evidence max `confirmed_at`
`2026-11-19 08:32:52-03`).

`APP_23D_R3B_R3A_UNEXPECTED_OWNER_WRITE` — not triggered.

**Client-side evidence of absence** (`%LOCALAPPDATA%\Atlas\api.log`, session `12:16:40` → `16:38:56` local):

| Signal | Count |
|---|---:|
| `POST …/transfer-evidence/:gapId/preview` | **0** |
| `POST …/transfer-evidence/:gapId/confirm` | **0** |
| `GET …/performance/transfer-evidence` (detail) | **0** |
| `GET …/performance/evidence-gaps` | **0** |
| transfer-evidence log lines | **3** — all `[_RouterExplorer] Mapped … route` at boot |
| dashboard polls (`valuation`, `integration-reviews`, `fiscal/*`, `macro`) | **≈ 82–83 each** |

The application was open and healthy for over four hours, polling dashboards, and never navigated into the
evidence flow.

## AT. Pre-Write Backup

Not re-hashed in this run (gate stop). Last verification (R3A-R1):
`backups/atlas_backup_atlas_local_r3b_r3_pre_migration_2026-11-26T02-01-42-538Z.sql`, 20,165,768 B,
SHA-256 `91c62fa1da277d8c3a622f773d12e521c6acf653d46983a57198d3f5fa24aaf3` — intact.

## AU. Post-Write Backup

**NOT CREATED.** `§55` requires it after a successful audit; there is no write to snapshot. The pre-write backup
remains the canonical restore point.

## AV. BUILD-01 Recheck

Not executed as part of certification (see `C`). The installed manifest still identifies
`0.4.0+267ed4919d1b` / commit `267ed491…`, matching the BUILD-01-certified artifact.

---

## AW. R3B-R3 Regression

Not re-executed (gate stop, zero code change since `4f7c8c1`). Reference: HOTFIX-01/BUILD-01 runs — app 4/4,
API 3/3.

## AX. HOTFIX-01 Regression

Not re-executed. Reference: 31/31 gate tests + 18/18 build-provenance tests green.

## AY. R3B-R2 Regression

Not re-executed. Reference: 6/6 app + 4/4 UI.

## AZ. R3B-R1 Regression

Not re-executed. Reference: 5/5 app + 3/3 UI; preview values unchanged.

## BA. R3A Regression

Not re-executed. Reference: 5/5 workbench.

## BB. R3 Regression

Not re-executed. Reference: 4/4 confidence.

## BC. HOTFIX-02 Regression

Not re-executed. Benchmark data unchanged.

## BD. R15 Regression

Not re-executed. USD transactions still 12; no FX event.

## BE. Fiscal Regression

Not re-executed. No tax-engine file or row changed.

## BF. Database Tests

Not re-executed. Reference: 5/5 reconstruction persistence on `atlas_test`.

## BG. Typecheck

**NOT_EXECUTED (0 source changes).** Last green: 29/29 in BUILD-01.

## BH. Architecture

Not re-executed. Last green: 15/15 dependency boundaries.

## BI. Stable Installer

| Check | Expected | Observed |
|---|---|---|
| `release/0.4.0/Atlas_0.4.0_x64-setup.exe` size | 44,117,123 B | **44,117,123 B** |
| SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` | **identical** |

## BJ. Git Status

- `HEAD` = `4f7c8c10370c0e6f3676a8bb06f96404d4040fc4`
- **0 modified tracked files**
- **0 source changes** in this phase
- Only artifact: this report.

## BK. Push

**`NOT_EXECUTED`.**

---

## BL. Human Visual Retest

The write is still pending. The app is running on the certified build.

1. **Carteira → Rentabilidade**.
2. Expand **"Por que esta rentabilidade é parcial?"** — this collapsed disclosure is the entry point (its logged
   absence in four hours of session is the most likely explanation for this and the two previous attempts).
3. **Ver pendências históricas → Transferências → ITSA4 → Ver detalhes da transferência**.
4. **Pré-visualizar reconstrução** → wait for `Prévia pronta (efêmera)`.
   *(A `POST …/preview` appearing in `%LOCALAPPDATA%\Atlas\api.log` confirms the flow was entered.)*
5. Verify: checkbox unchecked, **"Confirmar custo declarado" disabled**, reason line
   *"É necessário confirmar a declaração antes de continuar."*
6. **Mark the acknowledgement manually** → the button enables.
7. Click once → second step (`R$ 9.700,3632`, `10/10/2018`, `Declaração do titular`, `Documento primário: ausente`,
   policy V1).
8. Click the final **"Confirmar custo declarado"** once → receipt.
9. Do **not** touch JHSF3 / SAPR4.
10. Run `npx tsx scripts/r3b-r3a-postwrite-gate.ts` → expected **exit 0**, then re-run this certification phase.

## BM. JHSF3 Release Recommendation

**Not released.** JHSF3 and SAPR4 remain frozen. The single-asset pattern still has no successful owner write to
generalise from; no batch, no reuse.

## BN. Final Verdict

### Returned

> ## `APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND`

### Not claimed

`APP_23D_R3B_R3A_ITSA4_CONFIRMATION_DETECTED`, `…APPEND_ONLY_PERSISTENCE_VALIDATED`,
`…PREVIEW_ACTUAL_RECONCILIATION_VALIDATED`, `…DOCUMENTARY_PROVENANCE_VALIDATED`,
`…RESTART_DURABILITY_VALIDATED`, `…IDEMPOTENCY_VALIDATED`, `…BUILD_PROVENANCE_VALIDATED`,
`…ITSA4_POST_WRITE_VALIDATED`, `…READY_FOR_HUMAN_RETEST`.

### Failure codes — none triggered

`…DUPLICATE_ACTIVE_RECONSTRUCTION_DETECTED`, `…UNAUTHORIZED_MULTI_ASSET_WRITE`,
`…ORIGINAL_TRANSFER_MUTATED`, `…FAKE_BUY_CREATED`, `…UNAUTHORIZED_QUANTITY_CHANGE`,
`…MARKET_VALUE_CHANGED`, `…DOCUMENTARY_GAP_INCORRECTLY_REMOVED`, `…FALSE_TWR_COMPLETION`,
`…UNAUTHORIZED_TAX_REWRITE`, `…UNEXPECTED_OWNER_WRITE`, `…PREVIEW_ACTUAL_MISMATCH`,
`…POLICY_MISMATCH`, `…FALSE_DOCUMENTARY_PROMOTION`, `…INSTALLED_BUILD_PROVENANCE_FAILED`.

### The honest sentence

> Third audit, same result: **the click has never happened.**
>
> This time the trace is unambiguous — four hours of an open, healthy application, eighty-odd dashboard polls, and
> not one request into the evidence flow. The gate, the build and the data are all ready; the human act is not.
>
> The Atlas still does not know ITSA4's cost, and it still says so.

---

## Appendix — Commands executed (all read-only)

| Purpose | Command |
|---|---|
| Absolute gate | `npx tsx scripts/r3b-r3a-postwrite-gate.ts` → exit `2` |
| Runtime health | `GET /health`, `GET /ready` |
| Installed identity | read `_up_/runtime/runtime-manifest.json` |
| Client trace | `Select-String api.log -Pattern 'transfer-evidence'`, route histogram |
| Stable installer | `Get-FileHash release/0.4.0/Atlas_0.4.0_x64-setup.exe` |
| Git | `git rev-parse HEAD`, `git status --porcelain` |

No `INSERT`, `UPDATE`, `DELETE`, `POST /confirm`, `POST /preview`, `migrate deploy` or backup creation.
