# PROJECT ATLAS — APP-23D-R3B-R3A-R3-HV02

# REAL ITSA4 DOCUMENTARY PILOT — PRIMARY EVIDENCE REVIEW WITHOUT FINANCIAL REWRITE

- **Phase:** `APP-23D-R3B-R3A-R3-HV02`
- **Mode:** Human pilot / certification. **Zero product source changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed build:** `0.4.0+7d834a52e578`
- **Migration:** **54/54**
- **Executed at:** `2026-11-27T14:55–15:10Z`

## Status

> ### `APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_NOT_UPLOADED`
> ### `APP_23D_R3B_R3A_R3_HV02_READY_FOR_HUMAN_REAL_DOCUMENT`

The real document must be selected, uploaded and reviewed **by the owner** (`§4`). No automation acted in the
owner's place. The baseline is verified, the backups now cover the blobs as well as the DB, and a read-only
auditor is in place to classify the real result (`A`–`E`) the moment the human finishes.

**No outcome verdict from `§67`–`§73` is claimed.**

---

## A. Executive Summary

| Item | State |
|---|---|
| Financial gate | **exit 0** — 1 ACTIVE ITSA4 reconstruction, 3 lots, JHSF3/SAPR4 = 0 |
| R3A-R2 certification | **exit 0** — 0 failed checks |
| HV01 (human) | **validated** — 2 artifacts, 2 reviews, A primary accepted, B conflict |
| Current documentary state | `DOCUMENT_CONFLICT_REQUIRES_REVIEW` (synthetic B) |
| DB backup | 19,747.94 KB · `f34e48c8…8a36` |
| Blob backup | 1,508 B · `AC0F1B58…08A1` · 2 files |
| Real artifact | **none** — HV02 awaits the owner |
| HV02 auditor | `scripts/r3b-r3a-r3-hv02-real-documentary-audit.ts` → exit 2 |
| Product source changes | **0** |

## B. Starting Financial Gate

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts → exit 0
→ APP_23D_R3B_R3A_ITSA4_CONFIRMATION_DETECTED
```

1 reconstruction · 3 lots · 172 transactions · JHSF3/SAPR4 = 0.

## C. Starting Financial Certification

```
npx tsx scripts/r3b-r3a-r2-certify.ts → exit 0
→ failed: []
```

## D. Starting Documentary State

```
artifacts = 2 · reviews = 2 · state = DOCUMENT_CONFLICT_REQUIRES_REVIEW
originEvidenceStrength   = OWNER_DECLARATION_ONLY
currentEvidenceStrength  = OWNER_DECLARATION_PLUS_PRIMARY_DOCUMENT
primaryDocumentAccepted  = true · hasConflict = true
```

## E. Synthetic A Status

`A_itsa4_synthetic_consistent.pdf` — 953 B — hash `e881498c…69cddf` — review `ACCEPTED_AS_PRIMARY` —
coverage `quantity/acquisition_date/total_cost/unit_cost/institution = MATCH`. File integrity **OK**.

## F. Synthetic B Status

`B_itsa4_synthetic_conflict.pdf` — 984 B — hash `0bd4ed2e…078342` — review `CONFLICT_REQUIRES_REVIEW` —
`total_cost = MISMATCH`. File integrity **OK**. This conflict is what currently drives the global state.

## G. Real Document Metadata

**Not provided.** No real file was selected or uploaded.

## H. Real Document Hash

**N/A** — no upload.

## I. Storage Integrity

Both synthetic blobs verified: exist, inside the documentary root, SHA-256 equal to the DB hash.

## J. Upload Result

**NOT EXECUTED** (human-only, `§4`). Expected: artifact count `2 → 3`, `status = UPLOADED`, no review.

## K. Pending Review State

**NOT EXECUTED.** Upload alone must not change cost, acceptance, confidence or tax status (`§12`).

## L. Human Review Decision

**PENDING OWNER.** The reviewer must choose `ACCEPT_AS_PRIMARY`, `ACCEPT_AS_SUPPORTING` or `REJECT` after reading
the actual file — never by inference (`§14`).

## M. Field Coverage

**PENDING OWNER.** Fields: `quantity`, `acquisition_date`, `total_cost`, `unit_cost`, `institution`,
`custody_transfer`; verdicts `MATCH | MISMATCH | NOT_PRESENT | NOT_REVIEWED`.

## N. Review Reason

**PENDING OWNER.** Must describe what was actually reviewed (≥10 characters, enforced by API and DB).

## O. Real Document Classification

`REAL_DOCUMENT_NOT_UPLOADED` — none of A–E applies yet (`§48`).

## P. Current Documentary State

Unchanged: `DOCUMENT_CONFLICT_REQUIRES_REVIEW` (synthetic B), primary accepted (synthetic A).

## Q. Origin Evidence Preservation

The reconstruction still holds:

```
evidence_strength = OWNER_DECLARATION_ONLY
source_type       = OWNER_DECLARATION_CONFIRMED
documentary_status= PRIMARY_DOCUMENT_ABSENT
ledger_fingerprint   = 37ed1cbc…45821edd
evidence_fingerprint = 55355b81…9561321
status = ACTIVE · supersedes_id = null
```

No documentary action rewrites these columns.

## R. Multiple Primary Evidence Semantics

Current derivation aggregates coverage across accepted artifacts and lets **any** conflict outrank acceptance.
With two accepted primaries it would report `PRIMARY_DOCUMENT_ACCEPTED` + coverage union, without a "latest wins"
selection. This is honest but coarse (see `S`/`T`).

## S. Existing Conflict Semantics

`deriveDocumentaryState` evaluates conflict first:

```ts
if (conflict) state = 'DOCUMENT_CONFLICT_REQUIRES_REVIEW';
else if (primaryAccepted) state = 'PRIMARY_DOCUMENT_ACCEPTED';
...
```

So a single unresolved conflict — including a **synthetic** one — keeps the whole asset's documentary state in
conflict, even if a later real primary document fully matches. Recorded here as a **domain finding**, not changed
in HV02 (`§54`).

## T. Synthetic vs Real Artifact Finding

The schema has **no `synthetic`/`fixture` flag** (`§26`). The HV02 auditor distinguishes the two known fixtures by
their content hashes (documented as a pilot-level heuristic, not a domain concept). Any future production use needs
an explicit provenance/origin classification — a modelling phase, not a migration improvised inside HV02 (`§59`).

## U. Financial Reconstruction Identity

`8b9691f4-bc88-4a86-8de0-62189ce3790a` / `tcr_33c6c256c219b1a652862f39`, ACTIVE, `supersedes_id = null`.

## V. Transaction Invariant

**172** — unchanged.

## W. Lot Invariant

**3** — unchanged.

## X. Cost Invariant

Remaining `8084.3632`; average `8.08`.

## Y. Quantity Invariant

`1000.54`.

## Z. Realized Gain Invariant

`1604` (net proceeds `3220`, cost removed `1616`).

## AA. Market Value Invariant

`13057.047` · unrealized `4972.6838` (same quote context; no document action can touch valuation inputs).

## AB. TWR Invariant

Unchanged. Documentary acceptance does not raise performance confidence (`§32`).

## AC. Tax Boundary

No tax recalculation, filing or approval (`§33`).

## AD. JHSF3 Isolation

0 reconstructions · `INCOMPLETE` · no artifact from the ITSA4 workflow.

## AE. SAPR4 Isolation

Same.

## AF. Restart Persistence

**PENDING.** After the human upload/review: restart and verify artifact, review, derived state and file readability.

## AG. File Integrity After Restart

**PENDING.** The auditor recomputes SHA-256 on every run and checks containment in the storage root.

## AH. Post-Restart Owner Gate

**PENDING.** Must stay exit 0.

## AI. Post-Restart Financial Certification

**PENDING.** Must stay exit 0.

## AJ. Backup Coverage

```
backups/atlas_backup_atlas_local_2026-11-27T14-57-37-065Z.sql
size 19,747.94 KB · SHA-256 f34e48c8370265ab35b50892a312e75a8f9cab50a61532a6ae74304c86858a36
```

## AK. Blob Backup Coverage

The product's DB backup does **not** include `%LOCALAPPDATA%\Atlas\documentary-evidence` (`§46`). For this phase a
separate blob archive was created:

```
backups/documentary-evidence_2026-11-27T11-57-38.zip
size 1,508 B · SHA-256 AC0F1B58C7D494877D169ED2FD0850D9B9B5C3051368FF7EDA20B0C482F208A1
contents: 2 blobs (A and B)
```

**Gap remains in the product:** restoring the DB alone does not restore documents. A future phase must make the
backup unit cover DB metadata + blobs (or move blobs into the backup artifact).

## AL. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**.

## AM. Stable Installer

`5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` · 44,117,123 B — **untouched**.

## AN. Source Changes

**0 product source changes.** Added tooling only: `scripts/r3b-r3a-r3-hv02-real-documentary-audit.ts` + this
report.

## AO. Git Status

Clean after the tooling/report commit (pre-existing untracked local artifacts aside).

## AP. Push

**`NOT_EXECUTED`.**

---

## AQ. Final Verdict

> ### `APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_NOT_UPLOADED`
> ### `APP_23D_R3B_R3A_R3_HV02_READY_FOR_HUMAN_REAL_DOCUMENT`

No failure code triggered. No financial fact, lot, transaction or fingerprint moved.

### Domain question §55 — answered

> *Should an old synthetic conflicting artifact permanently keep the whole ITSA4 documentary state in conflict even
> if a later real primary document is accepted?*

**No.** Fail-closed is correct for a *live* conflict, but a stale synthetic artifact must not poison the asset
forever. The current derivation is global (conflict outranks everything) and has no notion of "resolved",
"superseded" or "synthetic". Expected evolution: conflict attribution per artifact + explicit resolution/supersession
events. Not implemented in HV02.

### Domain question §56 — answered

> *Are synthetic pilot artifacts appropriate to remain in the owner database?*

They are acceptable **as audit history now**, but they should not remain as permanent production evidence. The
correct cleanup is **append-only** (`VOIDED`/`SUPERSEDED` review events), never hard delete (`§57`). Recommended as a
dedicated phase.

---

## AR. Recommended Next Phase

Do not auto-advance. After the owner completes HV02, choose explicitly:

- **A — `R3-HV02-R1` synthetic evidence cleanup / supersession semantics** (void synthetic fixtures append-only,
  keep HV01 history).
- **B — `R3-CONFLICT-01` documentary conflict resolution semantics** (per-artifact conflict, resolution events,
  avoid permanent global poisoning).
- **C — `R3A-R4` second controlled reconstruction (JHSF3)**.
- **D — broader owner pilot**.

### How the owner runs HV02 (then certifies)

1. Open **ITSA4 → Detalhe da Transferência → Evidência documental**.
2. **Anexar documento** → choose the most accurate type (`§9`), select the real file (PDF/PNG/JPG ≤ 5 MiB).
   → expected **Documento em revisão**; nothing financial moves.
3. **Revisar documento** → mark only what the file actually shows (`NOT_PRESENT` when absent), choose
   *primário / apoio / rejeitar*, write a precise reason, confirm.
4. Restart Atlas, reopen the screen.
5. Run:
   ```
   npx tsx scripts/r3b-r3a-r3-hv02-real-documentary-audit.ts
   ```
   - exit **0** → outcome classified (`REAL_PRIMARY_DOCUMENT_ACCEPTED_FULL_MATCH`,
     `REAL_SUPPORTING_DOCUMENT_ACCEPTED`, `REAL_DOCUMENT_PARTIAL_COVERAGE`,
     `REAL_DOCUMENT_CONFLICT_REQUIRES_REVIEW` or `REAL_DOCUMENT_REJECTED`);
   - exit **3** → still pending review;
   - exit **7/8/9** → financial mutation / integrity / provenance failure (STOP).
6. Re-run `r3b-r3a-postwrite-gate.ts` and `r3b-r3a-r2-certify.ts` — both must stay **0**.

Privacy: the auditor prints only filename, type, size, hash, dates and field coverage — never document content or
personal data (`§41`, `§42`).

> The purpose is not to prove the declared cost was right. It is to ask the real document what it actually proves —
> and to record the answer faithfully, whatever it is.
