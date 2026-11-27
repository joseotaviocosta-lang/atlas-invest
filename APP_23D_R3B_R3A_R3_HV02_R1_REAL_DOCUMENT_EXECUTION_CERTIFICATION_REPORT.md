# PROJECT ATLAS — APP-23D-R3B-R3A-R3-HV02-R1

# REAL ITSA4 DOCUMENTARY EXECUTION & CERTIFICATION — HUMAN ACTION REQUIRED

- **Phase:** `APP-23D-R3B-R3A-R3-HV02-R1`
- **Mode:** Human pilot / certification. **Zero product source changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed build:** `0.4.0+7d834a52e578`
- **Migration:** **54/54**
- **Executed at:** `2026-11-27T15:10–15:25Z`

## Status

> ### `APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_NOT_UPLOADED`
> ### `APP_23D_R3B_R3A_R3_HV02_READY_FOR_HUMAN_REAL_DOCUMENT`

Upload, inspection, field coverage and review are **owner-only** actions (`§4`, `§5`). The owner has not yet
attached the real document: the owner DB still holds exactly the **2 synthetic artifacts** from HV01 and **2
reviews**. Automation stopped before the human boundary, as required.

**No verdict from `§59`–`§65` is claimed.**

---

## A. Executive Summary

| Item | State |
|---|---|
| Financial gate | **exit 0** |
| R3A-R2 certification | **exit 0** — `failed: []` |
| HV02 auditor | **exit 2** — `REAL_DOCUMENT_NOT_UPLOADED` |
| Artifacts / reviews | **2 / 2** (synthetic A + B only) |
| Global documentary state | `DOCUMENT_CONFLICT_REQUIRES_REVIEW` |
| DB backup | 20,221,894 B · `F34E48C8…858A36` |
| Blob backup | 1,508 B · `AC0F1B58…F208A1` (2 blobs) |
| Provenance | **exit 0** |
| Stable installer | intact |
| Product source changes | **0** |

## B. Starting Financial Gate

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts → exit 0
→ APP_23D_R3B_R3A_ITSA4_CONFIRMATION_DETECTED
```

1 ACTIVE reconstruction · ITSA4 · 3 lots · 172 transactions · JHSF3/SAPR4 = 0.

## C. Starting R2 Certification

```
npx tsx scripts/r3b-r3a-r2-certify.ts → exit 0 → failed: []
```

`1000.54` · `8084.3632` · `8.08` · `1604` · `13057.047` · `4972.6838`.

## D. Starting Documentary State

```
artifacts = 2 · reviews = 2
state = DOCUMENT_CONFLICT_REQUIRES_REVIEW
originEvidenceStrength  = OWNER_DECLARATION_ONLY
currentEvidenceStrength = OWNER_DECLARATION_PLUS_PRIMARY_DOCUMENT
primaryDocumentAccepted = true · hasConflict = true
```

## E. Backup State

No owner state changed since the HV02 backup (same 2 artifacts, same 2 blobs), so no new backup was required
(`§9`). Existing backups re-verified:

## F. DB Backup

```
backups/atlas_backup_atlas_local_2026-11-27T14-57-37-065Z.sql
20,221,894 B · SHA-256 F34E48C8370265AB35B50892A312E75A8F9CAB50A61532A6AE74304C86858A36
```

## G. Blob Backup

```
backups/documentary-evidence_2026-11-27T11-57-38.zip
1,508 B · SHA-256 AC0F1B58C7D494877D169ED2FD0850D9B9B5C3051368FF7EDA20B0C482F208A1
contents: e881498c….pdf (953 B) and 0bd4ed2e….pdf (984 B)
```

**Limitation (`§10`):** the product backup does not include `%LOCALAPPDATA%\Atlas\documentary-evidence`. Restore
requires DB **and** blob archive. This is not claimed as complete product coverage.

## H. Real Document Metadata

**Not provided** — the owner has not selected a real file.

## I. Real Document Hash

**N/A.**

## J. Upload Result

**NOT EXECUTED.** Expected after the human upload: `artifacts 2 → 3`, `reviews` still `2`, new artifact `UPLOADED`.

## K. Pending Review State

**NOT EXECUTED.** Upload alone must not change cost, acceptance, confidence or tax status.

## L. Human Review Decision

**PENDING OWNER** — `ACCEPT_AS_PRIMARY`, `ACCEPT_AS_SUPPORTING` or `REJECT`, chosen from the document's actual
content.

## M. Field Coverage

**PENDING OWNER** — `quantity`, `acquisition_date`, `total_cost`, `unit_cost`, `institution`, `custody_transfer`
with `MATCH | MISMATCH | NOT_PRESENT | NOT_REVIEWED`. No outside knowledge may be used (`§18`).

## N. Review Reason

**PENDING OWNER** — factual and specific (`§24`).

## O. Final Documentary Classification

`REAL_DOCUMENT_NOT_UPLOADED` (none of A–E yet).

## P. Current Documentary State

Unchanged: `DOCUMENT_CONFLICT_REQUIRES_REVIEW`, synthetic A primary accepted, synthetic B conflict.

## Q. Synthetic A Status

`A_itsa4_synthetic_consistent.pdf` — hash `e881498c…` — `ACCEPTED_AS_PRIMARY` — integrity OK — preserved.

## R. Synthetic B Status

`B_itsa4_synthetic_conflict.pdf` — hash `0bd4ed2e…` — `CONFLICT_REQUIRES_REVIEW` (`total_cost = MISMATCH`) —
integrity OK — preserved.

## S. Existing Conflict Semantics

Conflict is evaluated before acceptance in `deriveDocumentaryState`, so the synthetic B conflict keeps the whole
asset in `DOCUMENT_CONFLICT_REQUIRES_REVIEW`. Unchanged in this phase (`§42`).

## T. Origin Evidence Preservation

```
event_id = tcr_33c6c256c219b1a652862f39
evidence_strength = OWNER_DECLARATION_ONLY
source_type = OWNER_DECLARATION_CONFIRMED
policy_version = OWNER_DECLARATION_COST_POLICY_V1
ledger_fingerprint = 37ed1cbc…45821edd
evidence_fingerprint = 55355b81…9561321
status = ACTIVE · supersedes_id = null
```

## U. Reconstruction Identity

`8b9691f4-bc88-4a86-8de0-62189ce3790a`, ACTIVE, no supersession.

## V. Transaction Invariant

**172**.

## W. Lot Invariant

**3**.

## X. Quantity Invariant

`1000.54`.

## Y. Cost Invariant

Remaining `8084.3632`; average `8.08`.

## Z. Realized Gain Invariant

`1604`.

## AA. Market Value Invariant

`13057.047` · unrealized `4972.6838`.

## AB. TWR Invariant

Unchanged; confidence does not become `COMPLETE` because of documentation.

## AC. Tax Boundary

No recalculation, filing, approval or fiscal mutation.

## AD. JHSF3 Isolation

0 reconstructions · `INCOMPLETE` · no artifact.

## AE. SAPR4 Isolation

Same.

## AF. File Integrity

Both synthetic blobs verified: exist, inside the documentary root, SHA-256 equals the DB hash. The real blob does
not exist yet.

## AG. Restart Persistence

**PENDING** — after the human review.

## AH. Post-Restart Gate

**PENDING** — must remain exit 0.

## AI. Post-Restart R2 Certification

**PENDING** — must remain exit 0.

## AJ. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**.

## AK. Migration State

**54/54**, no drift, no new migration.

## AL. Stable Installer

`5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` · 44,117,123 B — untouched.

## AM. Product Source Changes

**0.** No code was modified in this phase (no tool change was necessary; the HV02 auditor already covers the
required checks).

## AN. Domain Finding — Conflict Resolution

**Yes, an old synthetic conflict still dominates.** With the current global derivation, the earliest unresolved
conflict outranks any later primary acceptance. Fail-closed is correct for live evidence, but a synthetic fixture
must not permanently poison the asset. Recommendation: per-artifact conflict attribution + explicit
resolution/supersession events. **Not patched in this phase** (`§43`).

## AO. Domain Finding — Synthetic Evidence Lifecycle

Synthetic artifacts are valid audit history for HV01 but not appropriate as permanent production evidence.
Recommended: append-only `VOIDED`/`SUPERSEDED` review events in a dedicated phase. **No hard delete** (`§44`).

## AP. Git Status

Clean after the report commit (pre-existing untracked local artifacts aside).

## AQ. Push

**`NOT_EXECUTED`.**

---

## AR. Final Verdict

> ### `APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_NOT_UPLOADED`
> ### `APP_23D_R3B_R3A_R3_HV02_READY_FOR_HUMAN_REAL_DOCUMENT`

No failure code triggered. No financial fact moved. The pilot is blocked on exactly one thing: a human attaching
one real document.

### What the auditor will say once the human acts

| Human decision | Auditor exit | Outcome |
|---|---|---|
| Accept as primary (full coverage) | `0` | `REAL_PRIMARY_DOCUMENT_ACCEPTED_FULL_MATCH` |
| Accept as supporting | `0` | `REAL_SUPPORTING_DOCUMENT_ACCEPTED` |
| Accept as primary with incomplete coverage | `0` | `REAL_DOCUMENT_PARTIAL_COVERAGE` |
| Any critical `MISMATCH` (accepted attempt) | `0` | `REAL_DOCUMENT_CONFLICT_REQUIRES_REVIEW` |
| Reject | `0` | `REAL_DOCUMENT_REJECTED` |
| Uploaded, no review yet | `3` | `REAL_DOCUMENT_UPLOADED_PENDING_REVIEW` |
| Financial mutation / integrity / provenance | `7`/`8`/`9` | STOP |

## AS. Recommended Next Phase

Based on the actual outcome (to be read from the auditor, not assumed):

- if **full/partial/supporting** → `R3-HV02-R2` documentary evidence consolidation (synthetic lifecycle + conflict
  resolution semantics);
- if **conflict** → `R3-CONFLICT-01` conflict resolution semantics (per-artifact, explicit events);
- independent of outcome → a phase to integrate documentary blobs into the backup unit;
- only after that → `R3A-R4` JHSF3 reconstruction, with explicit authorization.

### Owner procedure (unchanged)

1. Carteira → Rentabilidade → Pendências históricas → **ITSA4** → Detalhe da Transferência → **Evidência
   documental**.
2. **Anexar documento** → type that honestly describes the file → select the real file (PDF/PNG/JPG ≤ 5 MiB).
3. **Revisar documento** → mark only what the file supports → primary/supporting/reject → precise reason → confirm.
4. Restart Atlas.
5. `npx tsx scripts/r3b-r3a-r3-hv02-real-documentary-audit.ts` (expect `0`, or `3` if still pending).
6. `r3b-r3a-postwrite-gate.ts` and `r3b-r3a-r2-certify.ts` must both remain `0`.

> The document does not exist to justify the ledger. The ledger does not get to dictate what the document must
> say. As soon as a human records what the real evidence proves, the auditor will certify it — match, partial,
> conflict or rejection — without moving a single certified financial fact.
