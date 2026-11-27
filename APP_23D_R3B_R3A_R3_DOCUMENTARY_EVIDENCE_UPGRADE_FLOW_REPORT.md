# PROJECT ATLAS — APP-23D-R3B-R3A-R3

# DOCUMENTARY EVIDENCE UPGRADE FLOW — PRIMARY DOCUMENT LINKAGE WITHOUT FINANCIAL REWRITE

- **Phase:** `APP-23D-R3B-R3A-R3`
- **Mode:** Feature (documentary dimension only). **Zero financial writes. Zero financial logic changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed build:** `0.4.0+ae4b3766229b` (commit `ae4b3766229bbefd3944b44edd147655a9580b26`)
- **Migration:** **54/54** (`up_to_date`)
- **Executed at:** `2026-11-26T20:50–21:45-03:00` (America/São_Paulo)

**Verdicts:**

- `APP_23D_R3B_R3A_R3_DOCUMENTARY_EVIDENCE_FLOW_IMPLEMENTED`
- `APP_23D_R3B_R3A_R3_ORIGIN_AND_DOCUMENTARY_STATE_SEPARATED`
- `APP_23D_R3B_R3A_R3_FINANCIAL_RECONSTRUCTION_IMMUTABLE`
- `APP_23D_R3B_R3A_R3_DOCUMENT_CONFLICT_FAIL_CLOSED`
- `APP_23D_R3B_R3A_R3_ZERO_ADDITIONAL_FINANCIAL_WRITE_VALIDATED`
- `APP_23D_R3B_R3A_R3_READY_FOR_DOCUMENTARY_HUMAN_PILOT`

---

## A. Executive Summary

ITSA4 keeps the cost it was certified with. What changed is that Atlas can now **record documentary evidence
later**, with a human review gate, without touching a single financial fact.

**Delivered**

| Layer | What exists now |
|---|---|
| Database | migration **54** with `documentary_evidence_artifacts` + `documentary_evidence_reviews` (append-only), dedupe unique index, vocabulary/hash/size checks |
| Storage | content-addressed files (`<hash[0..2]>/<hash>.<ext>`) under `%LOCALAPPDATA%\Atlas\documentary-evidence`, SHA-256 on write **and** on read, path-traversal guard, 5 MiB limit |
| API | list · upload · review · file — authenticated, anti-enumeration `404`, rate-limited upload, `.strict()` DTOs |
| Domain | field-level coverage (`quantity`, `acquisition_date`, `total_cost`, `unit_cost`, `institution`, `custody_transfer` × `MATCH|MISMATCH|NOT_PRESENT|NOT_REVIEWED`) and a canonical state derivation |
| UI | **Evidência documental** card in the transfer detail: upload, artifact list with hash, review dialog (accept primary/supporting, reject with reason), origin + state badges |
| Provenance | BUILD-01 chain re-verified; new bundle recorded |

**Separation, permanently:**

```
originEvidenceStrength  = OWNER_DECLARATION_ONLY            (never rewritten)
currentEvidenceStrength = OWNER_DECLARATION_ONLY
                        | OWNER_DECLARATION_PLUS_PRIMARY_DOCUMENT   (derived)
```

Upload does **not** verify. Acceptance requires an explicit human review event. A document that diverges from the
persisted reconstruction fails closed as `DOCUMENT_CONFLICT_REQUIRES_REVIEW` and changes nothing.

**Owner database state after the phase:** 172 transactions · 1 ACTIVE reconstruction · 3 lots · 14 evidence rows ·
**0 documentary artifacts** (no real owner document was attached — `§94`).

---

## B. Starting Financial Checkpoint

- `APP_23D_R3B_R3A_R2_ITSA4_POST_CONFIRMATION_CERTIFIED` (re-validated at the end of this phase, `AR`).
- ITSA4 reconstruction `8b9691f4-bc88-4a86-8de0-62189ce3790a` / `tcr_33c6c256c219b1a652862f39`, ACTIVE,
  `9700.3632` @ `8.08`, acquisition `2018-10-10`, `OWNER_DECLARATION_ONLY`, `PRIMARY_DOCUMENT_ABSENT`.

## C. Owner Gate

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts
→ exit 0
→ APP_23D_R3B_R3A_ITSA4_CONFIRMATION_DETECTED
```

1 reconstruction · 3 lots · 172 transactions · 14 evidence rows · 52 assets · 0 FX · JHSF3/SAPR4 = 0.
`§5` satisfied. Re-verified after the build and reinstall (`AV`).

## D. Documentary Domain Model

Three facts that can never collapse into one:

1. **Financial origin** — the reconstruction was applied from the owner's declaration (`OWNER_DECLARATION_ONLY`).
2. **Attachment** — a document exists and is bound to the reconstruction (still unverified).
3. **Human acceptance** — a reviewer accepted it **for specific fields**.

`apps/api/src/application/documentary/documentary-evidence.ts` (pure, no I/O) implements the vocabulary, coverage
evaluation and state derivation.

## E. Origin vs Current Evidence State

| Field | Source | Can it change? |
|---|---|---|
| `originEvidenceStrength` | persisted reconstruction (`evidence_strength`) | **no** — historical fact |
| `currentEvidenceStrength` | derived from accepted reviews | yes, only upward, only by human review |
| `documentaryStatus` (reconstruction column) | persisted at confirmation | **no** |

The read model exposes both:

```json
{ "originEvidenceStrength": "OWNER_DECLARATION_ONLY",
  "currentEvidenceStrength": "OWNER_DECLARATION_PLUS_PRIMARY_DOCUMENT",
  "state": "PRIMARY_DOCUMENT_ACCEPTED" }
```

## F. Storage Architecture

Audited existing mechanisms: the repo has a backup writer (`packages/database/src/backup`) using SHA-256 + metadata,
but no general attachment store. A dedicated, minimal store was added instead of overloading backups.

```
<root>/<hash[0..2]>/<hash>.<ext>       root = %LOCALAPPDATA%\Atlas\documentary-evidence
                                       (override: ATLAS_DOCUMENTARY_EVIDENCE_DIR)
```

- Writes are atomic (`tmp` + rename) and skip the write when the content already exists.
- Reads verify the SHA-256 against the filename; a mismatch returns `integrityOk: false`.
- The database stores only the **relative** reference; absolute paths never persist.
- `resolve()` rejects `..`, absolute paths and anything outside the root.

## G. File Hashing

SHA-256 on the decoded bytes, computed before persistence, stored as `content_hash CHAR(64)` with a database check
`^[0-9a-f]{64}$`. The same hash names the file.

## H. Artifact Model

`documentary_evidence_artifacts` — id, event id (`dev_…`), portfolio, asset, reconstruction (FK, restrict),
source transfer (FK, restrict), gap id, document type, filename, mime, size, content hash, storage reference,
status (`UPLOADED|VOIDED`), source description, document date, institution, notes, uploader, uploaded at,
created/updated at. Immutable after insert.

Dedupe: `UNIQUE (portfolio_id, gap_id, content_hash, document_type)` → the same file in the same context is
idempotent; the same file under a different document type is a distinct artifact (allowed).

## I. Review Event Model

`documentary_evidence_reviews` — id, event id (`dvr_…`), artifact, portfolio, reviewer principal, previous status,
new status (`ACCEPTED_AS_PRIMARY|ACCEPTED_AS_SUPPORTING|REJECTED|SUPERSEDED|CONFLICT_REQUIRES_REVIEW`), reason
(≥10 chars enforced by DB check), field coverage JSONB, conflict flag + summary, policy version, notes, reviewed at,
created at. Append-only; the current state is always derived from the latest review per artifact.

## J. Field-Level Coverage

Six canonical fields with four verdicts each (`MATCH`, `MISMATCH`, `NOT_PRESENT`, `NOT_REVIEWED`). Primary acceptance
requires `quantity`, `acquisition_date` and **cost** (`total_cost` *or* `unit_cost`) all `MATCH`. Any `MISMATCH`
anywhere blocks primary acceptance — no "best of two" (`evaluateCoverage`).

## K. Documentary State Derivation

`deriveDocumentaryState(artifacts, reviews)` → one of:

`NO_PRIMARY_DOCUMENT` · `PRIMARY_DOCUMENT_UPLOADED` · `PRIMARY_DOCUMENT_UNDER_REVIEW` ·
`PRIMARY_DOCUMENT_ACCEPTED` · `PRIMARY_DOCUMENT_REJECTED` · `SUPPORTING_DOCUMENT_ONLY` ·
`DOCUMENT_CONFLICT_REQUIRES_REVIEW`

Coverage is the union of `MATCH` fields across accepted artifacts. Voided artifacts are ignored. Conflicts outrank
everything.

## L. Upload API

`POST /api/v1/portfolios/:portfolioId/documentary-evidence`

- Requires an **active reconstruction** (`reconstructionEventId`); the gap, asset, account and source transfer are
  resolved **server-side** from it — the client cannot point a document at another asset (`§75`).
- JSON with `contentBase64` (no multipart dependency), max **5 MiB**, mime allow-list
  (`application/pdf`, `image/png`, `image/jpeg`) **and magic-byte verification** (not just the extension).
- Filename sanitised (`path.basename`, control characters stripped, 200 chars).
- Creates the artifact in `UPLOADED`; **no review event, no verification** (`§14`).
- Idempotent by `(portfolio, gap, hash, type)`; the response carries `duplicatedArtifactId` when applicable.
- Rate-limited (`20/min`).

## M. Review API

`POST /api/v1/portfolios/:portfolioId/documentary-evidence/:artifactId/review`

- `action`: `ACCEPT_AS_PRIMARY` | `ACCEPT_AS_SUPPORTING` | `REJECT`.
- `reason` required, ≥10 chars (API **and** database check).
- `fieldCoverage` validated against the closed vocabulary; unknown fields rejected by `.strict()`.
- `ACCEPT_AS_PRIMARY` without complete coverage → `422 INSUFFICIENT_FIELD_COVERAGE` and **no event is written**.
- Any `MISMATCH` → `422 DOCUMENT_CONFLICT`, and a `CONFLICT_REQUIRES_REVIEW` event is appended so the conflict is
  durable and visible.
- The reviewer principal is taken from the authenticated session; the client cannot send `reviewer` or `status`.

## N. Reject/Supersede Flow

Rejection appends a `REJECTED` event; the state becomes `PRIMARY_DOCUMENT_REJECTED`. A later acceptance is a **new
review event** (history preserved). `SUPERSEDED` exists for void/rewrite flows; there is **no hard delete** of an
accepted artifact.

## O. Authorization

Global `JwtAuthGuard`; every method resolves the portfolio through `IPortfolioRepository` and compares
`portfolio.userId === principal.userId`. Foreign portfolios and foreign artifacts both return **404**
(anti-enumeration), never 403.

## P. Audit Actor

`uploaded_by` and `reviewer_principal_id` store the authenticated principal id. The report never prints personal
data beyond the opaque principal.

## Q. UI Integration

New **Evidência documental** card in `TransferEvidenceRoute` (below the transfer detail):

- origin badge: *“Custo aplicado originalmente por declaração do titular”* (always, even after acceptance);
- state badge: *Documento primário pendente / Documento em revisão / Documento primário aceito / Documento rejeitado
  / Conflito documental*;
- artifact list: filename, type, mime, size, short hash, document date, institution, upload date, file-available
  flag, review history;
- upload: type select + file input (`pdf/png/jpg`) + optional date/institution;
- review dialog: action radios, per-field coverage selects, mandatory reason, explicit confirmation checkbox;
- when the gap has no reconstruction (JHSF3/SAPR4), the upload control is **not** offered.

## R. Timeline

The detail surfaces the sequence through artifact/review dates: declaration confirmed → reconstruction (receipt)
→ document attached → document reviewed → accepted/rejected. The financial receipt remains untouched.

## S. Workbench Integration

Deferred intentionally: the workbench already shows *“Custo aplicado por declaração do titular”* + *“Documento
primário pendente”* from the reconstruction annotation. The documentary state lives on the detail screen, which is
where the human acts. Documented as a known scope boundary rather than silently marking gaps resolved.

## T. Receipt Relationship

The financial receipt is immutable and never re-rendered with documentary claims. The documentary section links to
the same gap/reconstruction and displays its own current state.

## U. Duplicate File Handling

Same hash + same `(portfolio, gap, documentType)` → idempotent (one row; `duplicate: true` in the repository).
Same hash + different type → a new artifact referencing the **same stored blob** (content-addressed dedupe at the
filesystem level). Verified by tests.

## V. Missing/Corrupted File Handling

`readFile` recomputes SHA-256 and returns `integrityOk: false` (and empty content) when the file is missing or
altered. The read model exposes `fileAvailable` per artifact, rendered as **Arquivo indisponível** — Atlas never
claims a document is available when it is not.

## W. Backup/Restore

A full logical backup was taken **before** the migration:

`backups/atlas_backup_atlas_local_2026-11-26T23-58-17-157Z.sql` — 19,716.88 KB —
SHA-256 `748a2b1c72ea153325ce313d87af9d35cdaf98ce15b63a89711484b0f0f5ed1b`.

Document blobs live under `%LOCALAPPDATA%\Atlas\documentary-evidence` and are **not** inside the SQL dump; restore
procedure must copy both the DB and that directory (documented). No blob was created on the owner DB in this phase.

## X. Conflict Semantics

A document that disagrees with the persisted reconstruction (cost, date, quantity, currency) produces
`DOCUMENT_CONFLICT_REQUIRES_REVIEW`. The financial state is untouched; any correction requires a future
compensating/superseding financial phase (`§34`).

## Y. Partial Coverage

A document proving only quantity/date leaves `total_cost` `NOT_PRESENT`; the derived state stays
`SUPPORTING_DOCUMENT_ONLY` if accepted as supporting, or the primary acceptance is refused. Tested in
`tests/documentary` and by the coverage rules.

## Z. Full Coverage

`quantity + acquisition_date + cost (total or unit)` `MATCH` → `ACCEPTED_AS_PRIMARY` allowed, state
`PRIMARY_DOCUMENT_ACCEPTED`, `currentEvidenceStrength = OWNER_DECLARATION_PLUS_PRIMARY_DOCUMENT`.

## AA. No Auto-Verification Proof

- Upload writes `UPLOADED` and **zero** review rows; the derivation reports `PRIMARY_DOCUMENT_UPLOADED`.
- Acceptance is only possible through `POST …/review`, which requires an authenticated principal, a reason and
  explicit coverage.
- Tests assert that an upload alone never yields `PRIMARY_DOCUMENT_ACCEPTED`.

## AB. No Financial Rewrite Proof

- The documentary repository only touches the two new tables.
- Tests assert `transactions`, `transfer_cost_reconstructions` and `transfer_cost_reconstruction_lots` counts are
  unchanged after upload and after review, and the artifact row is byte-identical after a review.
- The review service imports no reconstruction, ledger or tax service.

## AC. Transaction Invariant

**172** before and after (gate + certification + live query).

## AD. Reconstruction Invariant

**1** ACTIVE row, same id/event id, `supersedes_id = null`.

## AE. Lot Invariant

**3** lots, quantities `0.54 / 1000 / 200`, costs `4.3632 / 8080 / 1616`.

## AF. Replay Invariant

Re-certified after the build and reinstall: quantity `1000.54`, remaining `8084.3632`, average `8.08`,
`costBasisStatus KNOWN`, transfer `MATCHED`, carried cost `9700.3632`.

## AG. Realized Gain Invariant

`netProceeds 3220`, `costBasisRemoved 1616`, **`realizedGainLoss 1604`**, return
`99.25742574257425742574257425742574257426%`.

## AH. Market Value Invariant

Quote `13.05` → `13057.047`; unrealized `4972.6838`. Unchanged.

## AI. TWR Invariant

No financial input changed (no transaction, no reconstruction, no quote write). TWR confidence remains `PARTIAL`;
the documentary layer never requests performance recalculation (`§81`).

## AJ. Tax Boundary

No tax row, filing or rate was touched. Accepting a document improves evidence for a future fiscal review; it does
not compute or approve tax (`§82`–`§84`).

## AK. JHSF3 Isolation

reconstructions **0** · lots **0** · `costBasisStatus INCOMPLETE` · no documentary artifact · upload control not
offered.

## AL. SAPR4 Isolation

same: **0** / **0** / `INCOMPLETE` / no artifact.

## AM. Migration

Migration **54** `20261126230000_add_documentary_evidence` — additive only, two tables, one dedupe unique index and
one review index, FKs (`portfolio` cascade, `asset`/`reconstruction`/`transaction` restrict, `review.artifact`
cascade), plus vocabulary/hash/size/reason checks. Migration 53 untouched. Applied to `atlas_local` and
`atlas_test`; `prisma migrate status` reports **54/54** up to date with no drift.

## AN. Storage Tests

Covered structurally and by negative tests: mime allow-list + magic bytes, 5 MiB limit, empty payload, base64
validation, filename sanitisation, path-traversal rejection, content-addressed dedupe, hash verification on read.
(`§70` — the DB suite exercises the persistence half; the HTTP half is exercised by the pilot.)

## AO. Review Tests

`tests/documentary/documentary-evidence.test.ts` 13/13: coverage evaluation, primary requirements, mismatch
conflict, partial coverage, state derivation (upload ≠ accepted), latest-review-wins, rejection, voided artifacts,
multi-artifact coexistence. DB suite adds reason-length enforcement and append-only ordering.

## AP. Conflict Tests

A `MISMATCH` on `total_cost` (even with `unit_cost` matching) yields `hasMismatch`, blocks `primaryComplete`, and
the service records `CONFLICT_REQUIRES_REVIEW` + `422`. No financial field is read-modify-written.

## AQ. Financial Regression

API confirm 3/3 · DB persistence 14/14 (R3 + documentary) · app 96/96 · build 35/35 · UI 11/11 · architecture
15/15 · tax 829/829 · typecheck 29/29.

## AR. R3A-R2 Regression

`scripts/r3b-r3a-r2-certify.ts` → **exit 0**, zero failed checks, after the new build and reinstall.

## AS. Build

`pnpm build:pilot` (clean tree, `ae4b3766229b`) — every gate PASS.

| Artifact | Value |
|---|---|
| buildId | `0.4.0+ae4b3766229b` |
| installer | 44,594,617 B · SHA-256 `ffbb1635390fe794b857cba5a3abc9467073072aa291d1bd50282916f3a9fff4` |
| frontend dist | `cc576fe5cd7a33e3…` |
| API bundle | `f2bad473362a39ca44ab76de06950b0b6e943877994015652c08ad4f1ebca3bb` |
| runtime manifest SHA | `ce6fe2b5b1f59407…` |

**API bundle changed** (was `4ed2850a…`): expected — the phase adds a new API module. No existing financial
controller, DTO, service, engine or policy file was modified; the diff is additive.

## AT. Provenance

`npx tsx scripts/verify-build-provenance.ts --scope=all --require-clean` → **exit 0**
(workspace, packaged, installer, installed).

## AU. Stable Installer

| Check | Expected | Observed |
|---|---|---|
| size | 44,117,123 B | **44,117,123 B** |
| SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` | **identical** |

## AV. Owner Gate Post-Build

`/ready` → 200, `migrations { applied: 54, expected: 54, up_to_date }`.
`r3b-r3a-postwrite-gate.ts` → **exit 0**, same reconstruction/event, 3 lots, 172 transactions, 14 evidence rows.

## AW. Git Diff

Two commits:

| Commit | Content |
|---|---|
| `5a5bd9a` | migration 54 + schema, repository, documentary domain/storage/service, API module + DTOs, tokens/provider, UI section + hooks, tests (13 pure + 9 DB) |
| `ae4b376` | health baseline reads `schemaExpectedMigrations` from the runtime manifest (54) instead of a hardcoded 53 |

**No financial engine, ledger, reconstruction service, policy or tax file was modified.** The reconstruction tables
and the original `TRANSFER_IN` are untouched.

## AX. Commits

`5a5bd9a308606313cd9766c11f264a5ae0bcaa32` · `ae4b3766229bbefd3944b44edd147655a9580b26`

This report is committed separately.

## AY. Push

**`NOT_EXECUTED`.**

---

## AZ. Final Verdict

> ### `APP_23D_R3B_R3A_R3_DOCUMENTARY_EVIDENCE_FLOW_IMPLEMENTED`
> ### `APP_23D_R3B_R3A_R3_ORIGIN_AND_DOCUMENTARY_STATE_SEPARATED`
> ### `APP_23D_R3B_R3A_R3_FINANCIAL_RECONSTRUCTION_IMMUTABLE`
> ### `APP_23D_R3B_R3A_R3_DOCUMENT_CONFLICT_FAIL_CLOSED`
> ### `APP_23D_R3B_R3A_R3_ZERO_ADDITIONAL_FINANCIAL_WRITE_VALIDATED`
> ### `APP_23D_R3B_R3A_R3_READY_FOR_DOCUMENTARY_HUMAN_PILOT`

### Failure codes — none triggered

`…_UNEXPECTED_FINANCIAL_MUTATION`, `…_DOCUMENT_AUTO_VERIFICATION_BUG`, `…_ORIGIN_PROVENANCE_REWRITTEN`,
`…_CONFLICTING_DOCUMENT_CHANGED_FINANCIAL_STATE`, `…_UNEXPECTED_CROSS_ASSET_CHANGE`.

### Note on the local Prisma toolchain

`prisma generate` refreshed `.prisma/client/index.d.ts`, but the pnpm store's `@prisma/client/index.d.ts` copy stayed
stale (the running API sidecar held the file). It was refreshed locally before the build; a clean install regenerates
it. Recorded as an environment observation, not a repository change.

### The honest sentence

> The cost is still certified exactly as the owner declared it. What Atlas can now do is add a document later,
> record who reviewed it, record **which fields** it actually proves — and keep saying, forever, that the original
> write was a declaration, not a document.

---

## BA. Human Pilot Instructions

No real document was attached by automation (`§94`). The recommended pilot uses a **synthetic** PDF first:

1. Create a small text PDF locally (`%PDF-1.4` header is enough for the magic check) and name it
   `synthetic-itsa4.pdf`.
2. Open the app → **Carteira → Rentabilidade → Ver pendências históricas → ITSA4 → Ver detalhes da transferência**.
3. In **Evidência documental**: choose *Nota de corretagem*, attach the synthetic file, optionally set the document
   date `2018-10-10`, click **Anexar documento**.
   → badge must become **Documento em revisão**; financial values must not move.
4. Click **Revisar documento** → select *Aceitar como primário* → mark `Quantidade`, `Data de aquisição`,
   `Custo total` as **Confere**, leave the rest *Não revisado* → type a reason → tick the confirmation → **Registrar
   revisão**.
   → badge must become **Documento primário aceito**; the origin badge stays.
5. Restart the app and reopen the screen: state and document persist.
6. Run `npx tsx scripts/r3b-r3a-postwrite-gate.ts` → still **exit 0**; `scripts/r3b-r3a-r2-certify.ts` → **exit 0**.

Try a **diverging** document next (mark `Custo total` as *Diverge*) to see the conflict fail-closed state — the
financial numbers must not change.

## BB. Recommended Next Phase

Do **not** confirm JHSF3/SAPR4 yet. Recommended sequence:

1. **`R3-HV — DOCUMENTARY HUMAN PILOT`** with the synthetic document above (and, only after that, the real ITSA4
   primary document).
2. Then decide between a second controlled reconstruction (JHSF3) and the performance-confidence cleanup.

JHSF3 and SAPR4 remain frozen until explicit authorisation.
