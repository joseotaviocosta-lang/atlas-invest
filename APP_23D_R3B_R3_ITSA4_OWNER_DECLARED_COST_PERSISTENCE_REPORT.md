# PROJECT ATLAS — APP-23D-R3B-R3
# TRANSFER_IN OWNER-DECLARED COST CONFIRMATION & APPEND-ONLY PERSISTENCE — SINGLE-ASSET PILOT (ITSA4)

- **Phase:** `APP-23D-R3B-R3 — OWNER-DECLARED COST CONFIRMATION`
- **Mode:** Migration applied + zero-write pre-click gate. **The owner confirmation was NOT executed by automation.**
- **Base phases:** `APP_23D_R3B_R1_TRANSFER_IN_COST_PREVIEW_VALIDATED`,
  `APP_23D_R3B_R2_OWNER_DECLARED_COST_POLICY_VALIDATED`
- **Policy:** `OWNER_DECLARATION_COST_POLICY_V1` — Policy C (conditional acceptance, permanent provenance)
- **Source commit:** `ec18fc92aaae494fa1f612fffe2bdffef6e5335c`
- **Build ID:** `0.4.0+ec18fc92aaae`
- **Runtime:** installed pilot `0.4.0+ec18fc92aaae`, API `http://127.0.0.1:3001`, owner DB `atlas_local` (port 5434)
- **Owner portfolio:** `00000000-0000-4000-8000-000000000002`
- **Report generated:** `2026-11-25T23:45:00-03:00` (America/Sao_Paulo)

**Verdicts (pre-click):**

- `APP_23D_R3B_R3_APPEND_ONLY_CONFIRMATION_FLOW_IMPLEMENTED`
- `APP_23D_R3B_R3_MIGRATION53_READY`
- `APP_23D_R3B_R3_PRECLICK_OWNER_STATE_VALIDATED`
- `APP_23D_R3B_R3_ITSA4_READY_FOR_HUMAN_CONFIRMATION`

`APP_23D_R3B_R3_OWNER_DECLARED_COST_PERSISTED` is **not claimed** — it requires the human click and the separate
post-click audit (`APP-23D-R3B-R3A`).

No failure code was triggered:

- `APP_23D_R3B_R3_OWNER_BASELINE_MISMATCH` — not triggered.
- `APP_23D_R3B_R3_BACKUP_FAILED` / `APP_23D_R3B_R3_BACKUP_REQUIRED` — not triggered.
- `APP_23D_R3B_R3_MIGRATION53_FAILED` — not triggered.
- `APP_23D_R3B_R3_ORIGINAL_TRANSFER_MUTATED` — not triggered.
- `APP_23D_R3B_R3_FALSE_DOCUMENTARY_PROMOTION` — not triggered.
- `APP_23D_R3B_R3_UNAUTHORIZED_QUANTITY_CHANGE` — not triggered.
- `APP_23D_R3B_R3_UNAUTHORIZED_MARKET_VALUE_CHANGE` — not triggered.
- `APP_23D_R3B_R3_UNAUTHORIZED_TAX_REWRITE` — not triggered.
- `APP_23D_R3B_R3_MULTI_ASSET_WRITE_VIOLATION` — not triggered.
- `APP_23D_R3B_R3_HUMAN_GATE_BYPASSED` — not triggered.
- `APP_23D_R3B_R3_UNEXPECTED_OWNER_WRITE` — not triggered.

---

## A. Executive Summary

The phase delivered the first **write-capable** append-only transfer-cost confirmation flow in Atlas, validated
end-to-end against a disposable PostgreSQL database, and stopped at the human gate on the owner database.

What exists now:

1. **Migration 53** creates two additive tables (`transfer_cost_reconstructions`,
   `transfer_cost_reconstruction_lots`) with a partial unique index guaranteeing **one ACTIVE event per
   `(portfolio, source transfer)`**. No existing table, row or migration was altered.
2. **`POST /api/v1/portfolios/:portfolioId/performance/transfer-evidence/:gapId/confirm`** performs a fresh
   preview, validates the policy/acknowledgement/fingerprints/quantity/custody guards, and persists **exactly
   one** append-only reconstruction for one transfer. Repeated identical confirmation is idempotent; divergent
   reconstruction and stale evidence fail closed.
3. **Replay integration**: the effective ledger (raw ledger + active reconstruction) is consumed by portfolio
   state/positions/history, valuation, performance/confidence, and transfer evidence. Synthetic source legs
   are replay-only and never user-visible.
4. **UI**: unchecked acknowledgement, two-step confirmation, exact wording **“Confirmar custo declarado”**,
   receipt after success, permanent documentary warning, no batch action.
5. **Owner pre-click gate**: migration applied, verified backup taken, pilot rebuilt/reinstalled, ITSA4 preview
   fresh and eligible, **zero reconstruction rows**, **zero owner financial writes**.

The Atlas still distinguishes permanently:

> “I can calculate with this value” (operational cost) ≠ “I hold the primary document that proves it.”

---

## B. Starting Baseline

Owner DB `atlas_local` (port 5434) **before migration** and **after the pre-click gate** (unchanged except the
schema version):

| Metric | Before | After pre-click gate |
|---|---:|---:|
| `transactions` | 172 | 172 |
| portfolio transactions | 157 | 157 |
| BRL transactions | 145 | 145 |
| USD transactions | 12 | 12 |
| `fx_events` | 0 | 0 |
| `assets` | 52 | 52 |
| migrations | 52 | **53** |
| `cost_basis_evidence` | 14 | 14 |
| `transfer_cost_reconstructions` | — (table absent) | **0** |
| `annual_opening_position_inputs` | 0 | 0 |
| `market_quotes` | 51,486 | 51,486 |
| `benchmark_observations` | 3,489 | 3,489 |

Target state captured by `scripts/r3b-r3-preclick-probe.ts`:

- target transfer `a994483b-f884-4d17-86cf-4e9b58b2038e` (`TRANSFER_IN`, `1200.54`, `2025-12-31`, group
  `null`, unit price `null`, amount `null`);
- target gap `evg_3e4ae2299545c8e8`;
- current cost state: `INCOMPLETE`, total/average `null`, quantity `1000.54`;
- current performance: BRL `twrConfidence = PARTIAL`, `xirr = null`;
- workbench: 14 gaps, all three transfers `EVIDENCE_PENDING`.

No baseline mismatch was detected.

---

## C. Policy Preconditions

The live preview (installed pilot) returned for ITSA4:

| Field | Value |
|---|---|
| `policyVersion` | `OWNER_DECLARATION_COST_POLICY_V1` |
| `selectedPolicyId` | `C` |
| `persistenceEligibility` | `ELIGIBLE_CONDITIONAL` |
| `persistenceEnabled` | `true` (human-gated; changed from `false` in R3B-R2) |
| `evidenceStrength` | `OWNER_DECLARATION_ONLY` |
| `documentaryStatus` | `PRIMARY_DOCUMENT_ABSENT` |
| `documentaryPromotionAllowed` | `false` |
| `preCheckedByDefault` | `false` |
| `confirmationIsTwoStep` | `true` |
| `fiscalReviewRequired` | `true` |
| required acknowledgements | 3 |

The R3B-R2 contract was preserved except the phase flag, which now reflects that the write path exists and is
exclusively gated by the human confirmation. The documentary-promotion prohibition is immutable.

---

## D. ITSA4 Target Transfer

| Field | Value |
|---|---|
| Transaction ID | `a994483b-f884-4d17-86cf-4e9b58b2038e` |
| Asset ID | `45fdffad-c00e-4ee0-a35f-447cac367a9d` |
| Account | `Custódia Principal` / `B3 / Corretora Principal` |
| Quantity | `1200.54` |
| Trade date (custody) | `2025-12-31` |
| Settlement date | `null` |
| Transfer group | `null` (unmatched) |
| Unit price / amount / fees / taxes | `null` / `null` / `null` / `null` |
| Notes | import provenance `relatorio-consolidado-anual-2025.xlsx (linha 15)` + “Custo de aquisição fiscal a informar” |
| Current quantity | `1000.54` after the `2026-10-08` sale of `200` @ `16.10` |
| Current cost | `INCOMPLETE` (total/average `null`) |

The target row was snapshotted before the phase and re-read after the pre-click gate: **byte-identical**.

---

## E. Evidence State

- 3 current `VERIFIED` evidence rows (`v2`) covering `1000 + 0.54 + 200 = 1200.54` @ `8.08`.
- Total declared historical cost `9700.3632 BRL`; acquisition `2018-10-10`.
- Source `MANUAL_CONFIRMED`; references `app` / `app xp`; owner-confirmed 2026-11-18/19.
- No document file/hash; no primary broker document; prior institution `UNKNOWN`.
- Canonical strength unchanged: `OWNER_DECLARATION_ONLY`.
- 14 `cost_basis_evidence` rows remain across all assets (no rewrite, no new row).

---

## F. Backup Pre-Write

Before applying the migration, a full logical backup of `atlas_local` was created with the repository’s
verified backup utility (`pg_dump` 18, checksum + metadata):

| Field | Value |
|---|---|
| File | `backups/atlas_backup_atlas_local_r3b_r3_pre_migration_2026-11-26T02-01-42-538Z.sql` |
| Size | `20,165,768` bytes |
| SHA-256 | `91c62fa1da277d8c3a622f773d12e521c6acf653d46983a57198d3f5fa24aaf3` |
| Checksum file | `.sql.sha256` (created) |
| Metadata | `.sql.metadata.json` (created) |
| Database | `atlas_local` |
| Timestamp | `2026-11-26T02:01:43.548Z` |

Failure code `APP_23D_R3B_R3_BACKUP_FAILED` was not trigged; the file is non-empty and checksum-verified at
creation time. No write of any kind occurred before the backup.

---

## G. Migration 53 Design

`packages/database/prisma/migrations/20261125220000_add_transfer_cost_reconstructions/migration.sql`

Additive only, no data migration, no defaults that invent provenance:

**`transfer_cost_reconstructions`** (header, immutable)

- identity: `id` (uuid), `event_id` (unique `tcr_…`), `fingerprint`
- scope: `portfolio_id`, `asset_id`, `account_id`, `source_transfer_transaction_id`, `gap_id`
- applied values: `quantity_covered`, `declared_total_cost`, `declared_unit_cost`,
  `currency`, `acquisition_date`
- provenance: `evidence_strength`, `documentary_status`, `evidence_fingerprint`,
  `ledger_fingerprint`, `policy_version`, `policy_id`, `source_type`, `source_reference`, `reason`,
  `prior_institution_status`, `prior_institution_name`, `actor_principal_id`,
  `acknowledgement_key`
- lifecycle: `status` (`ACTIVE|SUPERSEDED|REJECTED`), `supersedes_id`, `recorded_at`, `created_at`

**`transfer_cost_reconstruction_lots`** (preserved historical lots)

- `reconstruction_id` (FK cascade), `evidence_record_id`, `evidence_version`,
  `quantity_covered`, `unit_cost`, `total_cost`, `currency`, `acquisition_date`,
  `source`, `source_reference`

**Guards**

- partial unique index `transfer_cost_reconstruction_active_uniq`
  on `(portfolio_id, source_transfer_transaction_id) WHERE status = 'ACTIVE'`;
- checks: positive quantities/costs, status vocabulary, `evidence_strength = OWNER_DECLARATION_ONLY`,
  `documentary_status = PRIMARY_DOCUMENT_ABSENT`;
- FKs: portfolio cascade, asset restrict, account `(id, portfolio_id)` restrict,
  source transfer restrict, lots cascade.

No existing table, column, row or migration was modified.

---

## H. Migration 53 Test

`scripts/r3b-r3-migration-verify.ts` created two disposable PostgreSQL databases on the canonical test cluster
(5433) and exercised the real Prisma migration engine:

```json
{
  "fresh": { "migrations": 53, "reconstructionTable": true, "lotsTable": true,
             "partialIndex": true, "transactionsTable": true, "fxEventsTable": true },
  "beforeUpgrade": { "migrations": 52, "reconstructionTable": false, "lotsTable": false,
                     "partialIndex": false, "transactionsTable": true, "fxEventsTable": true },
  "afterUpgrade": { "migrations": 53, "reconstructionTable": true, "lotsTable": true,
                    "partialIndex": true, "transactionsTable": true, "fxEventsTable": true }
}
R3B_R3_MIGRATION_VERIFY_OK
```

`tests/database/transfer-cost-reconstruction-persistence.test.ts` additionally verifies on `atlas_test`:
table existence, partial index presence, the applied migration row, transactional header+lot insert,
original-transfer immutability, duplicate ACTIVE rejection, and superseding-revision insertion. **5/5 PASS.**

---

## I. Upgrade 52→53

Verified by the script above: a database provisioned with migrations 1..52 has **no** reconstruction tables
and reports 52 applied migrations; after copying migration 53 and re-running `prisma migrate deploy`, it reports
53 and both tables plus the partial index exist, with `transactions` and `fx_events` intact. No destructive
operation.

The owner database followed the same path: 52 → **53** applied, all owner counts unchanged.

---

## J. Fresh Migration Chain

A brand-new database provisioned with the full 1..53 chain reports 53 applied migrations and the complete
schema. `R3B_R3_MIGRATION_VERIFY_OK` (see H).

---

## K. Event Model

Canonical concept: **`HISTORICAL_ACQUISITION_RECONSTRUCTION_EVENT`** (`eventVersion = 1`), persisted as an
**append-only reconstruction record + preserved lot rows**, not as a ledger transaction.

It is applied by the deterministic replay-input builder (`buildEffectiveLedger`), which materialises:

1. one synthetic source-lot `BUY` per historical lot, outside the tracked account;
2. one synthetic `TRANSFER_OUT` of the full quantity from that external origin;
3. a replay-only paired copy of the existing `TRANSFER_IN` with a deterministic `transferGroupId`.

The canonical Portfolio Engine then carries the cost exactly as in R3B-R1. No new `TransactionType` was added;
the 17-value ledger enum, the engine dispatcher and the tax mappings are untouched.

---

## L. Append-Only Contract

- No update/delete method exists in `TransferCostReconstructionRepository`.
- One ACTIVE reconstruction per source transfer is enforced by a partial unique index (database barrier).
- A future revision inserts a new row and marks the previous `SUPERSEDED` (no in-place semantic update).
- Concurrency: a second identical/different insert hits the unique index; the use-case re-reads and resolves
  idempotent duplicate vs explicit conflict.
- `tests/database/…` proves the duplicate rejection and that a superseding revision preserves both rows.

---

## M. Original Transfer Immutability

- The repository never writes to `transactions`.
- The effective ledger replaces the transfer only **in memory** for the replay input; the persisted row is
  untouched.
- Database test: the `Transaction` row before/after reconstruction creation is deeply equal; total transaction
  count is unchanged.
- Owner snapshot (id/type/quantity/date/group/price/amount/notes) before and after the pre-click gate is
  identical (`R3B_R3_PRECLICK_OK`).

---

## N. Effective Date

`acquisition_date` / `bitemporal.effectiveFinancialDate = 2018-10-10` (owner-declared).

It is the economic origin of the cost lot. It is **not** a custody date and does not create a 2018 position in
Atlas.

---

## O. Recorded Date

`recorded_at` / `bitemporal.systemRecordedAt` = real human confirmation timestamp (server-injected at
confirmation). It is the audit timestamp, distinct from the economic date.

The reconstruction is applied at the **custody boundary** (`2025-12-31`), never backdated; historical replay
applies it only when `asOf >= custody date`.

---

## P. Account Boundary

`sourceLot.originCustody = EXTERNAL_UNTRACKED_ACCOUNT` and
`destinationAccountCustodyOnAcquisitionDate = false` are explicit. The event never claims ITSA4 was in
`Custódia Principal` in 2018. The source account is not invented in the database; it exists only in the replay
input and is hidden from read models.

---

## Q. Prior Broker Semantics

`prior_institution_status = UNKNOWN`, `prior_institution_name = null`.

The destination institution (`B3 / Corretora Principal`) is stored as destination context only. The external XP
position report (organized manually, not ingested) is not promoted to cost proof and is not used to infer the
prior broker. A test asserts the event payload does not contain `XP INVESTIMENTOS`.

---

## R. Provenance

The persisted header carries every required field:

`source_transfer_transaction_id`, `gap_id`, `asset_id`, `account_id`, `quantity_covered`,
`declared_total_cost`, `declared_unit_cost`, `acquisition_date`, `evidence_strength`,
`evidence_fingerprint`, `ledger_fingerprint`, `policy_version`, `policy_id`, `source_type`,
`source_reference`, `reason`, `prior_institution_status`, `actor_principal_id`,
`acknowledgement_key`, `recorded_at`, plus `evidenceRecordIds` via lot rows
(`evidence_record_id`, `evidence_version`). `documentary_status = PRIMARY_DOCUMENT_ABSENT`.

---

## S. Policy Version

`OWNER_DECLARATION_COST_POLICY_V1` is stored on the header, on the evidence fingerprint input, in the API
contract and in the UI audit reference. Any other version is rejected with
`409 TRANSFER_RECONSTRUCTION.POLICY_VERSION_MISMATCH` (pure harness; DTO literal).

---

## T. Preview Refresh

The confirm use-case **never accepts a cached preview**:

1. it reloads the transfer evidence and re-runs the canonical preview use-case (fresh ledger + evidence +
   quote read);
2. it derives the impact snapshot from that fresh response;
3. it compares the submitted fingerprints against the freshly computed ones.

The preview ledger fingerprint scope was bumped to
`PORTFOLIO_ASSET_TRANSACTIONS_EVIDENCE_QUOTE_V2` (model version `2`). Derived R3A gap labels and the derived
before/cost state are intentionally excluded: after the write those legitimately change, and including them
would turn a safe retry into a false `STALE_PREVIEW`. Immutable inputs remain covered (asset transactions,
evidence rows, quote). R3B-R1 fingerprint stability/sensitivity tests still pass.

---

## U. Ledger Fingerprint

Owner ITSA4 preview: `753557fd99551a2107bbfb3de1bd9ee3cf7fb9c48a5c0459336cf28fcc0e4bd0`.

It covers the asset’s transactions (transfer + later sale, dates, quantities, prices, timestamps, group),
evidence identity/values and the persisted quote snapshot. It is deterministic and order-invariant.

---

## V. Evidence Fingerprint

Owner ITSA4: `55355b8191311cb8a98efafcfa934659d48badf084acab01708416d7b9561321`.

Covers evidence rows (id, type, source, reference, status, version, quantity, unit/total cost, currency,
acquisition date, confirmedAt) plus `documentaryStatus`, `evidenceStrength` and `policyVersion`.

The confirmation request must match it; divergence returns `409 …EVIDENCE_CHANGED`.

---

## W. Acknowledgement UX

The checkbox is **unchecked by default**, has no default-on state, and uses the mandatory text:

> Confirmo que estes valores foram informados por mim e que o documento primário de comprovação não está
> disponível no momento.

Two additional mandatory items cover permanent documentary incompleteness and fiscal review. The DTO requires
the exact acknowledgement key; `acknowledgement: false` or any coercion returns `400`.

---

## X. Human Gate

The button **“Confirmar custo declarado”** is disabled until **all** hold:

- preview state is `READY` (not `STALE`);
- `persistenceAllowed = true` and policy eligibility `ELIGIBLE_CONDITIONAL`;
- ledger fingerprint AND evidence fingerprint are present;
- the acknowledgement checkbox is checked by the human;
- no reconstruction already applies.

Clicking opens a **second-step modal** with the asset, declared cost, acquisition date, “documento primário:
ausente” and tax-review warning. Only the modal’s final button submits. There is no batch control and no
“Aplicar todos”.

---

## Y. Confirm Endpoint

```http
POST /api/v1/portfolios/:portfolioId/performance/transfer-evidence/:gapId/confirm
Content-Type: application/json
Authorization: Bearer <JWT>
```

Body (Zod `.strict()`; extra fields such as `userId`, `taxSubjectId`, `appliedCost` are rejected):

```json
{
  "expectedLedgerFingerprint": "<64 hex>",
  "expectedEvidenceFingerprint": "<64 hex>",
  "acknowledgement": true,
  "acknowledgementKey": "OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1",
  "policyVersion": "OWNER_DECLARATION_COST_POLICY_V1"
}
```

Response `{ data: { … } }` with `reconstructionEventId`, source transfer, asset/ticker, applied cost/unit
cost, acquisition date, currency, evidence strength, documentary status, policy version, recordedAt,
actorPrincipalId, `duplicate`, `affectedConfidence`, `fiscalReviewRequired: true`,
`automaticTaxRewrite: false`, `primaryDocumentPending: true`.

---

## Z. Authorization

- Global `JwtAuthGuard` applies; no token → `401 AUTH.UNAUTHORIZED`.
- Desktop local owner mode remains loopback-only via `x-atlas-client: desktop-local`.
- The principal (not the payload) defines `userId`; there is no client-supplied subject.
- Live/pre-click: unauthenticated confirm → **401**.

---

## AA. Anti-Enumeration

- A different authenticated user targeting the owner portfolio receives **404** (never 403).
- Unknown gap → **404** (`TRANSFER_RECONSTRUCTION.GAP_NOT_FOUND`).
- Tested in the API suite and by the pre-click probe (401 checked live).

---

## AB. Stale Preview

`expectedLedgerFingerprint` mismatch → `409 TRANSFER_RECONSTRUCTION.STALE_PREVIEW`.
`expectedEvidenceFingerprint` mismatch → `409 TRANSFER_RECONSTRUCTION.EVIDENCE_CHANGED`.
A stale UI state also disables the confirmation button (`Prévia desatualizada; gere novamente…`).

---

## AC. Exact Duplicate

Canonical repository pattern (same precedent as canonical fiscal inputs): **same identity + same fingerprint =
idempotent duplicate**.

Repeating the identical confirmation returns `200` with `duplicate: true` and the existing
`reconstructionEventId`; no second row is created. Verified live in the API suite and **again after a runtime
restart** (close app → new app → same payload → 200 duplicate, one row).

---

## AD. Conflict

Same source transfer with a different cost/acquisition/evidence/policy → `409
TRANSFER_RECONSTRUCTION.CONFLICTING_RECONSTRUCTION`. The database partial unique index is the concurrency
barrier; the use-case re-reads the ACTIVE row and fails closed instead of overwriting. Covered by the R3B-R2
pure harness and the repository duplicate test.

---

## AE. Quantity Guard

- covered > transfer → `422 TRANSFER_RECONSTRUCTION.QUANTITY_EXCEEDS_TRANSFER`
- covered ≠ transfer → `422 …COVERAGE_INCOMPLETE`
- sold + current ≠ transfer (fully transfer-originated) → `422 …CUSTODY_QUANTITY_INCONSISTENT`
- coverage must be exactly 100% before any persistence.

---

## AF. Current Replay

Owner (pre-click): ITSA4 `quantity = 1000.54`, `costBasisStatus = INCOMPLETE`, total/average `null`,
`appliedTransfer = UNMATCHED_IN`; the 2026 sale has `RealizedDisposal.status = INCOMPLETE`.

---

## AG. Projected Replay

Owner fresh preview: projected remaining cost `8084.3632`, average `8.08`, consumed by sale `1616`,
projected realized gain `1604`, applied transfer `MATCHED` with `carriedCost = 9700.3632`.

The same projection was **actually persisted and replayed** in the disposable test database (three assets):
after confirming ITSA4 only, the effective replay produced ITSA4 `KNOWN` / `8084.3632` / `8.08`, sale
`costBasisRemoved = 1616`, `realizedGainLoss = 1604`, while JHSF3 and SAPR4 stayed `INCOMPLETE`.

---

## AH. Cost Consumption

ITSA4: `1200.54` transferred; `200` sold on `2026-10-08`; proportional cost removed
`200 × 8.08 = 1616`; remaining `1000.54 × 8.08 = 8084.3632`; conservation
`1616 + 8084.3632 = 9700.3632`.

---

## AI. Quantity Invariant

Owner preview reports `quantityInvariant = true` (`1000.54 → 1000.54`). Test-DB confirm + replay asserts the
same quantity before/after. No transaction quantity is written.

---

## AJ. Market Value Invariant

Owner preview values before/after with the same quote snapshot (`2026-11-25`, ITSA4 `13.05`) and reports
`marketValueInvariant = true`; market value stays `13057.047`. The reconstruction cannot change market value
because it only changes cost lots.

---

## AK. Realized Result Impact

Because the 2026 sale currently has unknown cost, recognizing the declared cost changes its historical cost
basis and realized result: projected `costBasisRemoved = 1616`, `realizedGainLoss = 1604`. The event records
`historicalRealizedResultRecalculationRequired = true`. No SELL transaction is modified.

---

## AL. Tax Boundary

- No tax liability, DARF, IRPF, IRRF, exemption, loss offset or day-trade classification is computed.
- The response has `fiscalReviewRequired: true`, `automaticTaxRewrite: false`.
- The tax engine reads the raw ledger in this phase (it is not reconstruction-aware yet), so the persisted
  reconstruction **cannot silently rewrite** recorded tax state.
- `pnpm test:tax-engine`: 79 files / 829 tests PASS.

---

## AM. Fiscal Review

A fiscal-review requirement is **derived**, not written: the receipt/reconstruction metadata carries
`fiscalReviewRequired` plus reason codes (`HISTORICAL_REALIZED_RESULT_RECALCULATION_REQUIRED`,
`PRIOR_SALES_MAY_AFFECT_TAX_BASIS`, `AUTOMATIC_TAX_REWRITE_FORBIDDEN`). No fiscal table is written in
R3B-R3. Creating a durable fiscal attention item is explicitly deferred to the post-click/tax-review phase,
because a new financial write outside the reconstruction event would be required (§47).

---

## AN. Confidence Impact

Owner preview projection (and test-DB actual):

| Dimension | Before | After operational application |
|---|---|---|
| Cost — asset | `INCOMPLETE` | `KNOWN` (basis `OWNER_DECLARATION`) |
| Documentary | `INCOMPLETE` | `INCOMPLETE` |
| Tax evidence | `OWNER_DECLARATION_ONLY` | `OWNER_DECLARATION_ONLY` |
| Transfer-cost component | `OPEN` | `OPERATIONALLY_RESOLVED` |
| TWR | `PARTIAL` | **`PARTIAL`** |
| XIRR | unavailable | **unavailable** |

Only the transfer-specific operational component improves. Other gaps remain.

---

## AO. Workbench Transition

The R3A gap is **not deleted and not marked RESOLVED**. After a future confirmation the workbench item keeps
`EVIDENCE_PENDING` but is annotated with the reconstruction and renders two badges:

- **“Custo aplicado por declaração do titular”**
- **“Documento primário pendente”**

The title/description/action are adapted to “custo histórico aplicado” + “localize o documento primário”. The
API exposes `gap.reconstruction` and the UI maps it; JHSF3/SAPR4 keep the plain pending state.

---

## AP. Documentary Gap Persistence

`documentaryStatus = PRIMARY_DOCUMENT_ABSENT` before and after; the receipt, the preview and the workbench all
keep “Documento primário não localizado.” The status only reaches `DOCUMENTED` with a real primary document.
No evidence row is promoted.

---

## AQ. JHSF3 Preservation

No write. API test asserts JHSF3 remains `quantity = 400`, cost `INCOMPLETE`, realized disposal `INCOMPLETE`,
preview `reconstruction = null`. Owner: 14 gaps, JHSF3 `EVIDENCE_PENDING`.

---

## AR. SAPR4 Preservation

No write. API test asserts SAPR4 remains `quantity = 2500`, cost `INCOMPLETE` (total `null`), realized disposal
`INCOMPLETE`, preview `reconstruction = null`. Owner: SAPR4 `EVIDENCE_PENDING`.

---

## AS. Migration Tests

- fresh 1→53: PASS.
- upgrade 52→53: PASS (tables absent before, present after; no pre-existing object lost).
- schema constraints/partial index: PASS.
- migration row recorded exactly once: PASS.
- owner 52→53 applied: PASS (`/ready` 53/53).
- `tests/database/…` 5/5 PASS.
- Full `test:database` run after the ordering fix: **50/51 files, 277/278 tests PASS**; the single remaining
  failure is the **pre-existing** Phase 6A backup/restore drill whose hardcoded baseline asserts 51 migrations /
  69 tables (stale since migration 52, unrelated to this phase).

---

## AT. Domain Tests

`tests/performance/app-23d-r3b-r3-reconstruction-ledger.test.ts` — 5/5 PASS:

- effective replay turns cost operational (`8084.3632` / `8.08`, sale cost `1616`, gain `1604`) with quantity
  invariant `1000.54`;
- no application before custody date (`asOf 2025-12-30`);
- input array/objects never mutated; original transfer preserved;
- coverage and cost-conservation failures fail closed;
- reconstruction digest stable and state-sensitive.

Policy/event pure tests from R3B-R2 (24) still pass, including provenance, bitemporal, unknown prior
institution, multi-lot preservation, stale/duplicate/conflict/quantity guards.

---

## AU. API Tests

`tests/api/app-23d-r3b-r3-confirm-transfer-cost.test.ts` — 3/3 PASS (test DB only):

1. **Happy path + invariants**: fresh preview → unchecked `400` → stale `409` → confirm `200` with one row and
   3 lots; original transfer byte-identical; synthetic rows not persisted; positions cost `KNOWN`; quantity
   invariant; realized disposal `1616/1604`; synthetic account hidden; history transfer item `MATCHED`;
   processed transaction count excludes synthetic rows; post-write preview reports the existing reconstruction
   and `persistenceAllowed = false`; JHSF3/SAPR4 unchanged; TWR confidence not `COMPLETE`; workbench keeps the
   gap with reconstruction metadata; duplicate confirm returns `200 duplicate` and one row.
2. **Authorization/anti-enumeration**: no token → `401`; foreign user → `404`.
3. **Restart durability/idempotency**: confirm → close app → new app instance → same payload → `200 duplicate`,
   same event id, one row.

Also `tests/api/health-ready.test.ts` 2/2 PASS with 53 expected migrations.

---

## AV. UI Tests

- `tests/app/app-23d-r3b-r3-confirmation.test.tsx` — 4/4 PASS: unchecked acknowledgement, disabled confirm,
  two-step copy absent before click, applied receipt, no “fully verified”, stale state cannot confirm.
- `tests/app/app-23d-r3b-r2-transfer-cost-policy.test.tsx` — 6/6 PASS (updated for the human gate).
- `tests/app/app-23d-r3b-r1-transfer-cost-preview.test.tsx` — 5/5 PASS.
- `tests/ui/…transfer-cost-policy` 4/4, `…transfer-evidence` 4/4, `…evidence-gaps` 6/6:
  labels, applied/pdf badges, workbench copy, disabled gate.
- Full UI suite: 42 files / 311 tests PASS.

---

## AW. R3B-R2 Regression

- Policy/event pure suite 24/24 PASS (only phase flag updated: `persistenceEnabled = true`,
  `disabledReason = HUMAN_CONFIRMATION_REQUIRED`).
- Documentary promotion remains forbidden; strength remains `OWNER_DECLARATION_ONLY`.
- The R3B-R2 UI disclosure was retained and updated from “gravação desabilitada” to the human gate.

---

## AX. R3B-R1 Regression

- Preview suite 9/9 PASS; preview app 5/5 PASS.
- Before/after numbers unchanged; quantity/market invariants unchanged; no-write preview action removed only in
  favor of the explicit confirmation gate.
- Ledger fingerprint changed intentionally (V2 scope, model version 2) to make retries idempotent; stability
  and sensitivity tests pass. Old R3B-R2 owner fingerprints are superseded by design; the preview values
  (`9700.3632` / `8084.3632` / `8.08` / `1616` / `1604`) are identical.

---

## AY. R3A Regression

- Evidence gaps 12/12 + app 5/5 PASS.
- Filters/grouping/sorting/traceability unchanged; gaps remain 14 in the owner state.
- New optional `reconstruction` annotation is additive; no gap status is rewritten.

---

## AZ. R3 Regression

- Confidence 13/13 + app 4/4 PASS.
- TWR/opening/series math unchanged; only the synthetic-row filter and transfer-gap annotation were added.

---

## BA. HOTFIX-02 Regression

- Performance 13/13 + app 2/2 PASS; series/XIRR reason semantics unchanged.

---

## BB. R15 Regression

- R15 app 7/7 + entrypoint 3/3 PASS; live `/foreign-performance` returns `200`.

---

## BC. Fiscal Regression

- `pnpm test:tax-engine`: 79 files / 829 tests PASS.
- No tax rule, table, DARF, IRPF or fiscal calculation was added or changed.
- The tax engine continues to read the raw ledger; no silent tax rewrite is possible from this phase.

---

## BD. Typecheck

`pnpm typecheck`: **29/29 tasks successful**, zero TypeScript errors.

---

## BE. Architecture

- Dependency boundaries 15/15 PASS.
- The reconstruction ledger/`PortfolioLedgerService` live in the application layer; no domain/PRNG/React/Prisma
  leakage into the engine. Repository types remain encapsulated in `@atlas/database`.
- Full architecture suite retains the same pre-existing failures (hardcoded migration counts in unrelated
  historical phase tests); none references this phase.

---

## BF. Build

- **Build ID:** `0.4.0+ec18fc92aaae`.
- API bundle: `9,950,743` bytes, SHA-256
  `7B02A5492019D7731F0B42D89C78BD1DD8EDCA1F5509CE484AE4F9C53C5FA230`.
- Frontend contains “Confirmar custo declarado”, “Custo aplicado por declaração do titular” and the
  acknowledgement text.
- Built installer: `44,290,142` bytes, SHA-256
  `4BACC5E8103CC84A9B7F35D8E0FBE697DF29EAC5396B061BF6869DB0667633C3`.
- Installed `atlas-app.exe`: `12,117,504` bytes, SHA-256
  `5BCD46E0B8C0023FB46FD67BDD32A6004BF43ECD361EDEE6D1B6153EC9CD9AFA`.

---

## BG. Pilot Reinstall

Silent NSIS install (`/S`) exited `0`. Installed runtime manifest:

- `buildId: 0.4.0+ec18fc92aaae`
- `schemaExpectedMigrations: 53`
- installed bundle identical to the packaged bundle (size and SHA-256 above).

Pilot relaunched; API served the new routes immediately.

---

## BH. Runtime Health

- `/health`: `status: ok`.
- `/ready`: database connected, migrations `applied 53 / expected 53`, `up_to_date`.
- Preview: `200`; unchecked confirm: `400`; unauthenticated confirm: `401`.
- Owner workbench: 14 gaps; TWR `PARTIAL`; R15 `200`.

---

## BI. Owner Pre-Click Audit

`scripts/r3b-r3-preclick-probe.ts` printed `R3B_R3_PRECLICK_OK` with:

- transactions 172, portfolio 157, BRL 145, USD 12, fx 0, assets 52, migrations 53, evidence 14;
- `transfer_cost_reconstructions = 0` before **and** after the probe;
- target transfer fields identical before/after;
- ITSA4 preview: `persistenceAllowed = true`, `reconstruction = null`, policy eligible, strength
  `OWNER_DECLARATION_ONLY`, documentary absent, declared `9700.3632`, projected remaining `8084.3632`;
- unchecked confirmation `400`; unauthenticated `401`.

No owner write occurred.

---

## BJ. Stable Installer Integrity

`release/0.4.0/Atlas_0.4.0_x64-setup.exe` untouched:

- Size `44,117,123` bytes
- SHA-256 `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898`

---

## BK. Git Diff

Source commit `ec18fc92aaae494fa1f612fffe2bdffef6e5335c` — **58 files, +3937 / −375**:

- database: Prisma schema additions, migration 53, repository/interface/error/token/provider;
- API: confirmation use-case, DTO, controller route, effective-ledger builder, ledger service,
  reconstruction-aware state/positions/history/valuation/performance/evidence/gaps/preview/transfer-evidence,
  policy flag + fingerprint scope, health baseline;
- UI: confirmation gate/modal/receipt, workbench badges, transfer detail badges, VM mappings;
- tests: pure effective ledger, policy, DB migration/repo, API confirm/restart, UI/app confirmation;
- scripts: migration verifier, owner backup, pre-click probe.

No change to the ledger transaction enum, engine semantics, tax engine, quotes/benchmarks or existing
migrations.

---

## BL. Commit

- `ec18fc92aaae494fa1f612fffe2bdffef6e5335c`
  (`feat(APP-23D-R3B-R3): append-only owner-declared transfer cost confirmation (ITSA4 pilot)`).
- Report committed separately after generation.
- No push.

---

## BM. Push

**NOT_EXECUTED.**

---

## BN. Human Confirmation Instructions

1. Open Atlas Desktop `0.4.0+ec18fc92aaae`.
2. **Carteira → Rentabilidade → Ver pendências históricas**.
3. Open the **Transferências** group and select **ITSA4**.
4. Click **“Pré-visualizar reconstrução”** (generates a fresh preview).
5. Confirm:
   - declared cost `R$ 9.700,3632` / unit `R$ 8,08` / acquisition `10/10/2018`;
   - **Declaração do titular** and **Documento primário: ausente**;
   - current quantity `1.000,54` unchanged and market value `R$ 13.057,05` unchanged;
   - projected remaining cost `R$ 8.084,36`, consumed `R$ 1.616,00`, gain `R$ 1.604,00`;
   - TWR remains **Parcial**.
6. Read the three acknowledgement statements.
7. Open **“Entender a política de custo declarado”** and confirm the human gate/confirm button wording.
8. **Manually** check the acknowledgement checkbox (it starts unchecked).
9. Take a screenshot **before** the write.
10. Click **“Confirmar custo declarado”** once, then confirm in the second-step modal.
11. Take a screenshot of the receipt.
12. Do **not** confirm JHSF3 or SAPR4.
13. Stop.

If any guard rejects (stale, evidence changed, quantity), do **not** force; regenerate the preview and re-read
the warning.

---

## BO. Required Post-Click Audit (`APP-23D-R3B-R3A`)

Must verify, against the owner database:

1. exactly **one** `transfer_cost_reconstructions` row (ACTIVE) and its lot rows;
2. original `TRANSFER_IN` still byte-identical;
3. replay: quantity `1000.54`, total cost `8084.3632`, average `8.08`, realized sale cost `1616` / gain
   `1604`;
4. market value unchanged for the same quote;
5. TWR headline unchanged and confidence still `PARTIAL`; XIRR still unavailable; benchmark/R15 unchanged;
6. workbench ITSA4 shows applied + documentary pending; JHSF3/SAPR4 untouched; gap history preserved;
7. repeated confirmation idempotent; conflicting confirmation rejected;
8. restart durability (`/ready` 53/53, reconstruction still applied);
9. no fiscal rewrite; fiscal review item explicitly created or documented as pending;
10. owner counts after write (transactions remain 172 because the event is a separate append-only table; only
    `transfer_cost_reconstructions` becomes 1);
11. post-write backup generated with checksum.

If any of these fails: `APP_23D_R3B_R3A_POST_WRITE_VALIDATION_FAILED` and rollback/restore from the pre-write
backup.

---

## BP. Final Pre-Click Verdict

**`APP_23D_R3B_R3_APPEND_ONLY_CONFIRMATION_FLOW_IMPLEMENTED`**
**`APP_23D_R3B_R3_MIGRATION53_READY`**
**`APP_23D_R3B_R3_PRECLICK_OWNER_STATE_VALIDATED`**
**`APP_23D_R3B_R3_ITSA4_READY_FOR_HUMAN_CONFIRMATION`**

The automation did **not** cross the last gate. The owner database has a verified pre-write backup, migration 53
applied, zero reconstruction rows and a fresh eligible ITSA4 preview. The first real owner write is now a single
human click:

> one asset · one fresh preview · one backup · one explicit policy · one permanent provenance ·
> one human acknowledgement · one human click · one append-only event · one complete audit afterward.
