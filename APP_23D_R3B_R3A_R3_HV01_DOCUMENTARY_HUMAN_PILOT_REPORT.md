# PROJECT ATLAS — APP-23D-R3B-R3A-R3-HV01

# DOCUMENTARY HUMAN PILOT — SYNTHETIC ACCEPT + CONFLICT

- **Phase:** `APP-23D-R3B-R3A-R3-HV01`
- **Mode:** Human pilot / certification. **Zero product source changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed build:** `0.4.0+ae4b3766229b` (commit `11a3dc5850b5ae4b7301e9fde1bd8388b3cf331d`)
- **Migration:** **54/54** (`up_to_date`)
- **Executed at:** `2026-11-27T11:20–11:35-03:00` (America/São_Paulo)

## Verdict

> ### `APP_23D_R3B_R3A_R3_HV01_DOCUMENTARY_PILOT_NOT_EXECUTED`
> ### `APP_23D_R3B_R3A_R3_HV01_READY_FOR_HUMAN_ACTION`

The pilot requires a **human** to attach and review the synthetic documents in the running app
(`§11`, `§15`–`§17`, `§29`–`§30`). Automation must not fabricate those requests (`§11`), and no
owner write was performed. Everything that can be prepared without acting as the owner **was**
prepared and verified: baseline gates, synthetic fixtures with hashes, and a read-only audit tool
that will certify both cases with a single command.

**No success verdict from `§66`–`§68` is claimed**, because Cases A and B have not run.

---

## A. Executive Summary

| Item | State |
|---|---|
| Owner gate | **exit 0** — 1 ACTIVE reconstruction, ITSA4, 3 lots, JHSF3/SAPR4 = 0 |
| R3A-R2 certification | **exit 0** — 0 failed checks |
| Documentary artifacts (owner) | **0** before the pilot (`§7` satisfied) |
| Synthetic fixture A | created · 953 B · SHA-256 `e881498c…69cddf` |
| Synthetic fixture B | created · 984 B · SHA-256 `0bd4ed2e…078342` |
| Read-only audit tool | `scripts/r3b-r3a-r3-hv01-documentary-audit.ts` (exit 2 = not executed) |
| Financial invariants | 172 tx · 1 reconstruction · 3 lots · 14 evidence · 54 migrations |
| Origin provenance | `OWNER_DECLARATION_ONLY` / `OWNER_DECLARATION_CONFIRMED`, fingerprints intact |
| Product source changes | **0** |

---

## B. Starting Owner Gate

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts
→ exit 0
→ APP_23D_R3B_R3A_ITSA4_CONFIRMATION_DETECTED
```

| Check | Observed |
|---|---|
| active reconstructions | **1** |
| target ticker | **ITSA4** |
| reconstruction lots | **3** |
| transactions | **172** |
| cost basis evidence | **14** |
| assets | **52** |
| FX events | **0** |
| migrations | **54** |
| JHSF3 reconstruction | **0** |
| SAPR4 reconstruction | **0** |

`§5` satisfied.

## C. Starting R3A-R2 Certification

```
npx tsx scripts/r3b-r3a-r2-certify.ts
→ exit 0
→ APP_23D_R3B_R3A_R2_ITSA4_POST_CONFIRMATION_CERTIFIED
→ failed: []
```

`§6` satisfied: quantity `1000.54`, remaining `8084.3632`, average `8.08`, realized `1604`,
market value `13057.047`, unrealized `4972.6838`.

## D. Starting Documentary State

Live read of the owner DB:

```json
{ "artifacts": 0, "reviews": 0, "migrations": 54, "transactions": 172,
  "reconstructions": 1, "lots": 3, "evidence": 14 }
```

Storage root `%LOCALAPPDATA%\Atlas\documentary-evidence` does **not exist yet** — no blob was ever
written on the owner machine. `§7` satisfied; no unexpected artifact to investigate.

## E. Synthetic Document A

`hv-fixtures/documentary-pilot/A_itsa4_synthetic_consistent.pdf`

A structurally valid PDF 1.4 (catalog · pages · page · content stream · Helvetica), 953 bytes,
starting with the `%PDF-` magic required by the validator. Content:

```
DOCUMENTO SINTETICO PARA TESTE - NAO E DOCUMENTO REAL
Titulo ficticio: Nota de corretagem simulada
Ativo: ITSA4
Quantidade: 1200.54
Data de aquisicao: 2018-10-10
Custo total: 9700.3632 BRL
Custo unitario: 8.08 BRL
```

No personal data. Matches the certified reconstruction exactly (quantity, date, cost).

## F. Document A Hash

| Field | Value |
|---|---|
| bytes | `953` |
| SHA-256 | `e881498c94051347b90cd72b0ff7fb4783c3b478ba3d1dd03652286d5c69cddf` |

## G. Upload A

**NOT EXECUTED** — human action (`§11`). Expected result documented for verification:
artifact count `0 → 1`, all financial counts unchanged.

## H. Pending Review State

**NOT EXECUTED.** Expected canonical state after upload only: `PRIMARY_DOCUMENT_UPLOADED`
(`Documento em revisão`), `currentEvidenceStrength = OWNER_DECLARATION_ONLY`, **no** review row.
This is the behavior proven by `tests/documentary` (upload never accepts, `§14`).

## I. Review A

**NOT EXECUTED** — human action (`§15`–`§17`). Planned coverage: `quantity = MATCH`,
`acquisition_date = MATCH`, `total_cost = MATCH` (optionally `unit_cost = MATCH`), rest
`NOT_REVIEWED`; action **Aceitar como primário**; explicit human reason.

## J. Field Coverage A

Expected contract: primary acceptance requires `MATCH` on quantity + acquisition date + cost
(total **or** unit). Enforced in `evaluateCoverage()` and by the API (`422
INSUFFICIENT_FIELD_COVERAGE` otherwise). A generic checkbox alone cannot produce acceptance.

## K. Primary Acceptance A

**NOT EXECUTED.** Expected: exactly one new `dvr_…` review event, `newStatus =
ACCEPTED_AS_PRIMARY`, state `PRIMARY_DOCUMENT_ACCEPTED`, `currentEvidenceStrength =
OWNER_DECLARATION_PLUS_PRIMARY_DOCUMENT`.

## L. Origin Provenance After A

**Expected and pre-verified at rest:** the reconstruction row already holds

```
evidence_strength = OWNER_DECLARATION_ONLY
source_type       = OWNER_DECLARATION_CONFIRMED
documentary_status= PRIMARY_DOCUMENT_ABSENT
policy_version    = OWNER_DECLARATION_COST_POLICY_V1
ledger_fingerprint   = 37ed1cbc66984205c5cad7fa14fbffaa8b73687ed4a9a86edbddc2cd45821edd
evidence_fingerprint = 55355b8191311cb8a98efafcfa934659d48badf084acab01708416d7b9561321
status = ACTIVE · supersedes_id = null
```

The documentary layer never writes these columns (`§18`, `§19`).

## M. Financial Invariants After A

Pre-verified baseline to compare against after the human action:

| Metric | Expected |
|---|---|
| transactions | `172` |
| reconstructions | `1` |
| reconstruction lots | `3` |
| quantity | `1000.54` |
| remaining cost | `8084.3632` |
| average cost | `8.08` |
| realized gain | `1604` |
| market value | `13057.047` |
| unrealized | `4972.6838` |

## N. Timeline A

Expected sequence surfaced by the UI: owner declaration → reconstruction receipt → document
uploaded → human review → document accepted. The financial receipt stays untouched (`§22`).

## O. Restart A

**NOT EXECUTED.** Procedure documented in `AV`.

## P. Post-Restart Gate

**NOT EXECUTED.** Both gates (`postwrite-gate`, `r2-certify`) must return `0` after restart.

## Q. Synthetic Document B

`hv-fixtures/documentary-pilot/B_itsa4_synthetic_conflict.pdf`

Valid PDF 1.4, 984 bytes, labelled `DOCUMENTO SINTETICO CONFLITANTE PARA TESTE`. Same asset,
quantity and date; **deliberately conflicting cost**:

```
Custo total: 9999.99 BRL
```

## R. Document B Hash

| Field | Value |
|---|---|
| bytes | `984` |
| SHA-256 | `0bd4ed2e87bd92b886979d564a784f735dc24b975f9f46c538d1e2a705078342` |

Distinct from A (`§28`).

## S. Upload B

**NOT EXECUTED** — human action (`§29`). Expected: artifact count `1 → 2`, zero financial change.

## T. Review B

**NOT EXECUTED** — human action (`§30`). Planned coverage: `quantity = MATCH`,
`acquisition_date = MATCH`, `total_cost = MISMATCH`, explicit reason.

## U. Field Coverage B

A single `MISMATCH` is sufficient to block primary acceptance — `evaluateCoverage()` returns
`hasMismatch = true` and `primaryComplete = false` even if another cost field matches (fail closed,
never "best of two").

## V. Conflict State

**NOT EXECUTED.** Expected: `422 DOCUMENTARY_EVIDENCE.DOCUMENT_CONFLICT`, a durable
`CONFLICT_REQUIRES_REVIEW` review event, derived state `DOCUMENT_CONFLICT_REQUIRES_REVIEW`, and the
UI badge **Conflito documental — revisão necessária**.

## W. Financial Invariants After B

Same table as `M` — exact equality required (`§34`). The documentary repository touches only the two
new tables; verified structurally and by `tests/database` (counts unchanged across upload/review).

## X. Accepted A vs Conflicting B

Documented semantics of the derivation: a conflict is surfaced as its own state and **does not
silently downgrade** accepted A. A remains a valid accepted artifact with its own history; the
conflict is a separate, visible fact on B. No automatic supersede of A by B (`§35`, `§36`).

## Y. Review History

**NOT EXECUTED.** The stream is append-only (`documentary_evidence_reviews`), ordered by
`reviewed_at`, and records reviewer principal, timestamp, coverage and reason (`§38`).

## Z. Artifact Counts

**At the end of this phase:** artifacts `0`, reviews `0` (pilot not executed).
**Expected after the pilot:** artifacts `2`, reconstruction `1`, lots `3`.

## AA. File Hash Integrity

The audit tool recomputes SHA-256 from the stored blob and compares it with `content_hash`; the API
does the same on read (`integrityOk`). Both A and B will be checked (`§41`).

## AB. Storage Safety

References are relative (`<hash[0..2]>/<hash>.<ext>`); `resolve()` rejects `..`, absolute paths and
escapes from the root. The audit tool re-applies the same containment check independently (`§42`).

## AC. Dedupe Contract

Same hash + same `(portfolio, gap, documentType)` → idempotent, one row (`duplicate: true`); same
hash + different type → new artifact, same blob. Proven by
`tests/database/documentary-evidence-persistence.test.ts` — no third owner artifact created (`§43`).

## AD. Missing File Contract

Isolated fixture behavior: `readFile` returns `integrityOk: false` and empty content; the read model
sets `fileAvailable: false` and the UI shows **Arquivo indisponível** (`§44`).

## AE. Corruption Contract

An altered blob fails the SHA-256 comparison and is reported, never served as valid (`§45`).

## AF. Financial Reconstruction Identity

`8b9691f4-bc88-4a86-8de0-62189ce3790a` / `tcr_33c6c256c219b1a652862f39`, `ACTIVE`,
`supersedes_id = null`.

## AG. Ledger Fingerprint

`37ed1cbc66984205c5cad7fa14fbffaa8b73687ed4a9a86edbddc2cd45821edd` — unchanged (read live).

## AH. Evidence Fingerprint

`55355b8191311cb8a98efafcfa934659d48badf084acab01708416d7b9561321` — unchanged (read live).

## AI. Performance Invariant

No financial input changed, so TWR is unchanged. Documentary acceptance does **not** raise
performance confidence; overall remains `PARTIAL` (`§54`).

## AJ. Tax Boundary

No tax row, rate, filing or approval touched (`§55`). Documentary improvement is only evidence for a
future fiscal review (`§56`).

## AK. JHSF3 Isolation

reconstructions `0` · lots `0` · `INCOMPLETE` · no artifact · upload control not offered.

## AL. SAPR4 Isolation

same: `0` / `0` / `INCOMPLETE` / no artifact.

## AM. Migration State

**54/54** `up_to_date`, no drift.

## AN. Runtime Health

`GET /ready` → **200**, `migrations { applied: 54, expected: 54, status: up_to_date }`,
database connected. The baseline now comes from the runtime manifest, not a hardcoded constant.

## AO. Provenance

`npx tsx scripts/verify-build-provenance.ts --scope=all --require-clean` → **exit 0**.

## AP. Stable Installer

| Check | Expected | Observed |
|---|---|---|
| size | 44,117,123 B | **44,117,123 B** |
| SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` | **identical** |

## AQ. Source Changes

**0 product source changes.** Only added: the read-only audit tool
(`scripts/r3b-r3a-r3-hv01-documentary-audit.ts`) and this report. No API, UI, engine, migration,
policy or tax file was modified. `§63` satisfied.

## AR. Git Status

Tree clean after the commit of the audit tool and this report.

## AS. Commits

`HV01` adds one tooling commit + this report. No financial commit exists in this phase.

## AT. Push

**`NOT_EXECUTED`.**

---

## AU. Final Verdict

> ### `APP_23D_R3B_R3A_R3_HV01_DOCUMENTARY_PILOT_NOT_EXECUTED`
> ### `APP_23D_R3B_R3A_R3_HV01_READY_FOR_HUMAN_ACTION`

**No success verdict from `§66`–`§68` is claimed.** Cases A and B require a human to attach and
review the synthetic documents; the automation deliberately stopped before that point (`§94` of R3,
`§11`/`§29` of HV01).

### Failure codes — none triggered

`…_UPLOAD_AUTO_VERIFIED_BUG`, `…_ORIGIN_PROVENANCE_REWRITTEN`,
`…_PRIMARY_ACCEPTED_WITHOUT_REQUIRED_FIELD_MATCH`, `…_CONFLICT_CHANGED_FINANCIAL_STATE`,
`…_DOCUMENTARY_PERSISTENCE_FAILURE`, `…_UNEXPECTED_CROSS_ASSET_CHANGE`,
`…_DUPLICATE_FINANCIAL_RECONSTRUCTION` — none observed, because no owner action occurred.

### The honest sentence

> The Atlas is ready to be tested by a human, and it has not yet been tested by one.
> Claiming the pilot passed would be exactly the kind of invented evidence this phase exists to prevent.

---

## AV. Recommendation for Real Document Pilot

### How to run and certify HV01 (≈5 minutes)

1. **Open Atlas** → Carteira → Rentabilidade → *Ver pendências históricas* → **ITSA4** →
   *Ver detalhes da transferência*.
2. **Case A** — in **Evidência documental**, choose *Nota de corretagem*, attach
   `hv-fixtures/documentary-pilot/A_itsa4_synthetic_consistent.pdf`, leave date `2018-10-10` if you
   wish, click **Anexar documento**.
   → badge **Documento em revisão**; origin badge stays; financial values do not move.
3. Click **Revisar documento** → *Aceitar como primário* → mark **Quantidade**, **Data de aquisição**
   and **Custo total** as **Confere** → type a reason (≥10 chars) → tick the confirmation →
   **Registrar revisão**.
4. **Restart** the app, reopen the screen, then run:
   ```
   npx tsx scripts/r3b-r3a-r3-hv01-documentary-audit.ts
   ```
   → exit `5` (`CASE_A_VALIDATED / B_PENDING`) proves A, persistence, origin and invariants.
5. **Case B** — attach `B_itsa4_synthetic_conflict.pdf`, click **Revisar documento**, mark
   **Custo total: Diverge**, pick *Aceitar como primário* (so the conflict path is exercised), reason,
   confirm.
   → expect **Conflito documental — revisão necessária** and HTTP 422 for the acceptance attempt.
6. Run the audit again:
   ```
   npx tsx scripts/r3b-r3a-r3-hv01-documentary-audit.ts
   ```
   → exit **`0`** = `APP_23D_R3B_R3A_R3_HV01_DOCUMENTARY_HUMAN_PILOT_VALIDATED`.
7. Re-run both gates (`postwrite-gate`, `r2-certify`) — both must stay `0`.

### Exit codes of the audit tool

`0` validated · `2` not executed · `3` A pending review · `4` A not accepted · `5` B pending ·
`6` B not conflict · `7` financial mutation · `8` storage integrity · `9` origin rewritten.

### Recommended next phase (choose explicitly — do not auto-advance)

- **Option A — `R3-HV02 — REAL ITSA4 DOCUMENTARY PILOT`** with the owner's actual primary document,
  *after* HV01 passes.
- **Option B — `R3A-R4 — SECOND CONTROLLED RECONSTRUCTION (JHSF3)`**, only with explicit
  authorization.

JHSF3 and SAPR4 remain frozen.
