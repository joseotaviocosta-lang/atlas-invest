# PROJECT ATLAS — APP-23D-R3B-R3-HOTFIX-01

# ITSA4 HUMAN CONFIRMATION UI GATE — DIAGNOSTIC & SAFE FIX

- **Phase:** `APP-23D-R3B-R3-HOTFIX-01 — CONFIRMATION UI GATE`
- **Starts after:** `APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND`
- **Mode:** Diagnostic + UI-only fix. **Zero owner writes. No `/confirm` call.**
- **Owner database:** `atlas_local` @ `127.0.0.1:5434`
- **Owner portfolio:** `00000000-0000-4000-8000-000000000002` (*Carteira Principal*)
- **Target:** ITSA4 only — gap `evg_3e4ae2299545c8e8`, transfer `a994483b-f884-4d17-86cf-4e9b58b2038e`
- **Source commit:** `4448a3b501bff831f7f66c84760ee5f1e1055629`
- **Build ID:** `0.4.0+4448a3b501bf`
- **Executed at:** `2026-11-26T10:40–11:20-03:00` (America/São_Paulo)

**Verdicts:**

- `APP_23D_R3B_R3_HOTFIX01_CONFIRMATION_UI_GATE_FIXED`
- `APP_23D_R3B_R3_HOTFIX01_ZERO_OWNER_WRITE_VALIDATED`
- `APP_23D_R3B_R3_HOTFIX01_ITSA4_READY_FOR_MANUAL_CONFIRMATION`

**Explicit non-claim:** the *blocking* symptom ("the button never enabled") was **not reproduced**, because the
evidence shows the flow was never driven to the confirmation step at all. What was found and fixed are two
genuine state/surfacing defects plus a total absence of test coverage for the *enabled* path — see `Q` and `R`.

No failure code was triggered:

`APP_23D_R3B_R3_HOTFIX01_UNAUTHORIZED_OWNER_WRITE`, `..._SCOPE_VIOLATION`, `..._MULTI_ASSET_WRITE_VIOLATION`,
`..._HUMAN_GATE_BYPASSED`, `..._BUILD_FAILED` — none.

---

## A. Executive Summary

### A.1 Question asked

> Why did no valid `POST …/confirm` with authentication + `acknowledgement: true` ever leave the client?

### A.2 Answer, evidence-first

**It never left because it was never sent.** The installed runtime log proves the flow was never entered:

| Endpoint | Requests from the desktop UI (entire log history) |
|---|---|
| `GET …/performance/evidence-gaps` (workbench) | **0** |
| `GET …/performance/transfer-evidence` (detail) | 0 today (only R3 automation on 25/11) |
| `POST …/transfer-evidence/:gapId/preview` | **0** |
| `POST …/transfer-evidence/:gapId/confirm` | **0** with `acknowledgement: true` (only the R3 probe's `400`/`401`) |

The gate predicate itself was **correct**: with the real ITSA4 preview contract, `confirmation.enabled` is `true`,
both fingerprints are full 64-hex strings, and the code re-derived `canConfirm` properly. So the blocker was not a
wrong predicate.

### A.3 What was actually broken (and fixed)

1. **Cross-asset stale preview (`UI_CONFIRMATION_STATE_BUG`).** `useTransferCostPreview` is a mutation, and
   `useMutation.data` survives prop changes. Navigating ITSA4 → JHSF3 kept the **ITSA4 preview, ITSA4 fingerprints
   and an already-checked acknowledgement** rendered under another asset's header, with `onConfirm` bound to the
   new gap. Any click would have posted ITSA4 fingerprints against JHSF3's gap (fail-closed, but wrong-asset).
2. **No acknowledgement reset (`UI_CONFIRMATION_STATE_BUG`).** Regenerating a preview kept the checkbox checked.
   `§48` requires a reset.
3. **Split-brain eligibility (`UI_CONFIRMATION_STATE_BUG`).** Eligibility was re-derived in three places (primary
   button, modal button, submit handler) while the state lived in two independent `useState` hooks with no guard.
4. **Raw error surfacing (`UI_CONFIRMATION_ERROR_SURFACING_BUG`).** A `409 STALE_PREVIEW` was shown as the raw
   `ApiError.message`; the canonical copy required by `§26–§29` never reached the user.
5. **Zero coverage of the enabled path.** The R3 tests only asserted "button is disabled". Nothing ever checked
   the acknowledgement, the enabling transition, the modal or the single request. That is precisely why this class
   of failure could pass CI.

### A.4 What the human now sees

A visible, single-source gate: before the checkbox the button is disabled **with the reason printed under it**;
after the checkbox it enables; the first click opens the explicit second step; the final click emits exactly one
authenticated request. The confirmation section also exposes machine-readable gate attributes
(`data-gate-*`, presence only — **never** hashes) so the next attempt is diagnosable without guesswork.

---

## B. Starting Gate

`§3 — OWNER HARD GATE` executed before any change:

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts
```

| Check | Expected | Observed |
|---|---|---|
| exit code | `2` | **`2`** |
| verdict | `…HUMAN_CONFIRMATION_NOT_FOUND` | **`APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND`** |
| `transfer_cost_reconstructions` | 0 | **0** |
| `transfer_cost_reconstruction_lots` | 0 | **0** |

Gate satisfied → hotfix authorised.

---

## C. Owner Zero-Write Proof

Read before, during and after the whole phase:

| Metric | Before | After (post-reinstall, runtime up) |
|---|---:|---:|
| `transactions` | 172 | **172** |
| portfolio transactions | 157 | **157** |
| `cost_basis_evidence` | 14 | **14** |
| `transfer_cost_reconstructions` | 0 | **0** |
| reconstruction lots | 0 | **0** |
| `fx_events` | 0 | **0** |
| migrations | 53 | **53** |
| quantity (ITSA4, Decimal) | `1000.54` | **`1000.54`** |
| market value @ 13.05 | `13057.047` | **`13057.047`** |

The final gate re-run after the reinstall still exits `2`. **No financial write of any kind** occurred in this
phase — not by tests, not by builds, not by runtime probes.

---

## D. Current UI Flow (as-built, before the fix)

```
PortfolioRoute (Rentabilidade)
  └─ PerformanceSection
       └─ Disclosure "Por que esta rentabilidade é parcial?"      (collapsed)
            └─ a "Ver pendências históricas"
                 → #/portfolio/evidence-gaps?gap=<traceId>
                      └─ PortfolioEvidenceGapsRoute → HistoricalEvidenceWorkbench
                           └─ GapCard (TRANSFER_IN_COST_INCOMPLETE)
                                └─ a "Ver detalhes da transferência"
                                     → #/portfolio/transfer-evidence/<gapId>
                                          └─ TransferEvidenceRoute
                                               ├─ TransferEvidenceDetail (read-only)
                                               └─ TransferCostPreviewSection
                                                    ├─ useTransferCostPreview (mutation)
                                                    └─ TransferCostPreviewView
                                                         ├─ button "Pré-visualizar reconstrução"
                                                         ├─ checkbox acknowledgement
                                                         ├─ button "Confirmar custo declarado"
                                                         └─ inline second-step dialog
```

Discoverability note (not a defect, but relevant): the entry link lives inside a **collapsed** disclosure. A user
who does not expand "Por que esta rentabilidade é parcial?" never reaches the workbench, and therefore never
reaches ITSA4.

---

## E. Current State Machine (before → after)

### E.1 Before (implicit, scattered)

| State | Where it lived |
|---|---|
| `IDLE` / `PREVIEW_LOADING` | `useMutation.isPending` (parent) |
| `PREVIEW_READY` / `PREVIEW_ERROR` | derived `state` prop (parent) |
| `PREVIEW_STALE` | `preview.previewState === 'STALE'` (parent) |
| `ACK_PENDING` | `useState(acknowledged)` (view) — **never reset** |
| `CONFIRM_MODAL_OPEN` | `useState(showSecondStep)` (view) — **never reset** |
| `CONFIRM_SUBMITTING` | `useMutation.isPending` (parent) |
| `CONFIRM_ERROR` | `useState(confirmError)` (parent) — raw message |
| eligibility | recomputed 3× (`canConfirm`, modal `disabled`, handler guard) |

The implicit machine had no transition from "new preview" or "different asset" to "acknowledgement cleared". That is
the split-brain state `§10` forbids.

### E.2 After (explicit reducer)

`transferCostConfirmationFlowReducer` with a single `TransferCostConfirmationFlowState`:

| Action | Transition | Guard |
|---|---|---|
| `PREVIEW_RECEIVED` | full reset | every new preview object |
| `TARGET_CHANGED` | full reset | asset/gap change |
| `ACKNOWLEDGEMENT_CHANGED` | sets acknowledged | ignored while submitting |
| `MODAL_OPENED` | opens + captures snapshot | requires `canConfirm` |
| `MODAL_CANCELLED` | closes, keeps ack | ignored while submitting |
| `SUBMIT_STARTED` | in-flight, closes modal | requires `canConfirm` + open modal + not in flight |
| `SUBMIT_FAILED` | releases in-flight, keeps ack | only from in-flight |
| `SUBMIT_SUCCEEDED` | full reset | — |

States realised: `IDLE/NOT_GENERATED`, `PREVIEW_LOADING`, `PREVIEW_READY`, `PREVIEW_STALE`, `PREVIEW_ERROR`,
`ACK_PENDING`, `READY_FOR_CONFIRM`, `CONFIRM_MODAL_OPEN`, `CONFIRM_SUBMITTING`, `CONFIRM_ERROR`, `CONFIRMED`
(applied receipt).

---

## F. Preview Contract

Verified against the real API implementation (not the fixture):

| Field | Producer | Consumer | Match |
|---|---|---|---|
| `previewState` | `performance-transfer-cost-preview.ts:1125` (`'READY'`) | `TransferCostPreviewSection.state` | ✅ |
| `expectedLedgerFingerprint` | use-case `:221` | `preview.ledgerFingerprint` | ✅ |
| `expectedEvidenceFingerprint` | preview model `:1122` | `preview.evidenceFingerprint` | ✅ |
| `persistenceAllowed` | `:1126` (`!reconstruction && eligibility === ELIGIBLE_CONDITIONAL`) | `confirmation.enabled` | ✅ |
| `policy.persistenceEnabled` | `performance-transfer-cost-policy.ts:673` | `confirmation.enabled` | ✅ |
| `policy.persistenceEligibility` | `:660` (`ELIGIBLE_CONDITIONAL`) | `confirmation.enabled` | ✅ |
| `reconstruction` | `:1123` (null until applied) | receipt / hidden gate | ✅ |

Live contract probe on the new runtime (unauthenticated, read-only): `POST …/preview` → **401** (route alive,
guard applied). No authenticated call was made by automation (see `AG`).

**Conclusion: no `UI_API_CONTRACT_BUG`.** Field names and semantics agree.

---

## G. Fingerprint Propagation

- `mapTransferCostPreview` maps `raw.expectedLedgerFingerprint` → `ledgerFingerprint` (full value, no truncation).
- The display-only `fingerprintShort` is the first 12 chars and is used **only** in the "Referência da prévia" line.
- The submit payload now takes the fingerprints from the **modal snapshot** (captured at open time), not from the
  live prop, so a background preview refresh cannot silently swap what the human approved. If it did change, the
  server fails closed with `409 STALE_PREVIEW`.
- No rerender, route transition, form reset or modal open clears a fingerprint (they live on the immutable preview
  object / snapshot). `TARGET_CHANGED` intentionally discards them **together** with the preview.

---

## H. Acknowledgement State

| Property | Before | After |
|---|---|---|
| initial value | `false` | `false` (`initialTransferCostConfirmationFlowState`) |
| controlled | yes | yes (`flow.acknowledged`) |
| label association | `<label>` wraps input + text | unchanged (accessible name preserved) |
| stale closure | none | none (reducer dispatch) |
| reset on new preview | **no** | **yes** (`PREVIEW_RECEIVED`) |
| reset on asset/gap switch | **no** | **yes** (`key` remount + `reset()` + `TARGET_CHANGED`) |
| disabled while submitting | yes | yes (`isConfirming || flow.submitInFlight`) |

---

## I. canConfirm Logic

Single canonical predicate in `transfer-cost-confirmation-gate.ts`:

```ts
const canConfirm =
  previewReady &&              // state === 'READY' && preview != null
  persistenceEligible &&       // preview.confirmation.enabled === true
  ledgerFingerprintPresent &&  // Boolean(preview.ledgerFingerprint)
  evidenceFingerprintPresent &&// Boolean(preview.evidenceFingerprint)
  acknowledgementChecked &&
  notSubmitting &&             // !isConfirming && !flow.submitInFlight
  notLoading;
```

`preview.confirmation.enabled` remains the mapping of the **real** policy contract
(`persistenceEnabled && persistenceEligibility === 'ELIGIBLE_CONDITIONAL' && persistenceAllowed && !applied`) — the
server remains the authority; the client never invents eligibility.

The same `gate.canConfirm` now drives the primary button, the modal button, the submit handler and the in-flight
guard. There is no second derivation anywhere.

---

## J. Button State

| Situation | Primary button | Modal final button | Reason shown |
|---|---|---|---|
| preview not generated | disabled | n/a | "Gere uma prévia atualizada antes de confirmar." |
| preview loading | disabled | n/a | same |
| READY, not acknowledged | disabled | n/a | "É necessário confirmar a declaração antes de continuar." |
| READY, ack, fingerprint missing | disabled | n/a | "Identificadores da prévia ausentes. Gere a prévia novamente." |
| READY, ack, fingerprints | **enabled** | **enabled** | — |
| STALE | disabled | n/a | "A prévia ficou desatualizada. Gere uma nova prévia antes de confirmar." |
| submitting | disabled + "Confirmando…" | disabled | — |
| already applied | section not rendered (receipt instead) | — | — |

The reason line (`data-testid="transfer-cost-confirm-gate-reason"`) is the human-observable explanation that did
not exist before.

---

## K. First-Step Click

The primary button's only action is `dispatchFlow({ type: 'MODAL_OPENED', canConfirm, snapshot })`. The reducer
**refuses** to open unless `canConfirm` is true, so the modal can never appear in a state that cannot submit, and a
click can never emit a request directly.

---

## L. Second Modal

- Renders **inline** inside the confirmation section (`role="dialog"`, `aria-modal="true"`,
  `aria-labelledby` now points to the title).
- Receives a **snapshot** captured at open time: ticker, declared cost, acquisition date, evidence strength,
  documentary status, policy version, and both fingerprints (fingerprints are used, never displayed).
- Shows: `ITSA4`, custo declarado, data de aquisição, `Declaração do titular`, `Documento primário: ausente`,
  `Política: OWNER_DECLARATION_COST_POLICY_V1`, fiscal-review notice, and the append-only irreversibility notice.
- No "Aplicar todos". No batch control.

Residual UX observation (not changed, out of scope): the dialog is inline rather than a fixed overlay, so on a short
viewport it appears **below** the button. The reason line + snapshot make the state unambiguous, but a future phase
may want an anchored overlay/scroll-into-view. No code was changed for this to avoid scope creep.

---

## M. Final Submit

```ts
if (!snapshot || !gate.canConfirm || !onConfirm) return;          // 1. re-guard
dispatchFlow({ type: 'SUBMIT_STARTED', canConfirm });              // 2. in-flight + close modal
onConfirm({ ledger, evidence, acknowledgement: true, key, policy })// 3. exactly one call
  .then(SUBMIT_SUCCEEDED).catch(SUBMIT_FAILED);                    // 4. settle
```

`SUBMIT_STARTED` is a no-op when `submitInFlight` is already true **or** the modal is closed, so a double click
produces one transition and one request. The modal is closed by that same transition, which also removes the second
clickable target.

---

## N. Auth Client

- `portfolioApi.confirmTransferCost` → `apiClient.post(...)` from `apps/atlas-app/src/lib/api.ts`
  (`createInstalledSession`), the **same** client used by every other mutation.
- No `fetch` in the confirmation path (verified by inspection and by the mocked-client test, which asserts the
  exact URL and body).
- `x-atlas-client: desktop-local` remains attached via the session's default headers in owner mode.
- **No `UI_AUTH_REQUEST_BUG`.**

---

## O. Request Payload

Proven by test with a mocked `apiClient` (no network, no owner DB):

```json
{
  "expectedLedgerFingerprint": "<64 hex>",
  "expectedEvidenceFingerprint": "<64 hex>",
  "acknowledgement": true,
  "acknowledgementKey": "OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1",
  "policyVersion": "OWNER_DECLARATION_COST_POLICY_V1"
}
```

`POST /api/v1/portfolios/:portfolioId/performance/transfer-evidence/:gapId/confirm`

Extra fields (`userId`, `taxSubjectId`, `appliedCost`) are still rejected by the backend's `.strict()` DTO — the UI
sends none.

---

## P. Error Surfacing

`toTransferCostConfirmationErrorMessage` maps the backend's closed vocabulary:

| Condition | Message |
|---|---|
| `ACKNOWLEDGEMENT_REQUIRED` / `400` | **É necessário confirmar a declaração antes de continuar.** |
| `STALE_PREVIEW` / `409` | **A prévia ficou desatualizada. Gere uma nova prévia antes de confirmar.** |
| `EVIDENCE_CHANGED` | Os valores da evidência mudaram desde a prévia. Gere uma nova prévia antes de confirmar. |
| `CONFLICTING_RECONSTRUCTION` | Já existe uma reconstrução diferente para esta transferência. Nenhuma alteração foi aplicada. |
| `POLICY_VERSION_MISMATCH` | A política de custo declarado foi atualizada. Atualize o aplicativo antes de confirmar. |
| `GAP_NOT_FOUND` / `SCOPE_MISMATCH` / `404` | A pendência desta transferência não está mais disponível. Atualize a página. |
| `QUANTITY_*` / `COVERAGE_INCOMPLETE` / `CUSTODY_*` | A quantidade declarada não confere com a custódia atual. Nenhuma alteração foi aplicada. |
| `401` | **Sessão expirada. Entre novamente para confirmar.** (never framed as a cost error) |
| `5xx` | Falha no servidor ao confirmar o custo declarado. Nenhuma alteração foi aplicada. |
| offline / `status 0` | Sem conexão com o aplicativo. Nenhuma alteração foi aplicada. |
| anything else | Não foi possível confirmar o custo declarado. Nenhuma alteração foi aplicada. |

The message is rendered in an element with `role="alert"` and `data-testid="transfer-cost-confirm-error"`.

---

## Q. Root Cause

### Q.1 The observed symptom

No valid confirmation request ever left the client.

### Q.2 What the evidence establishes

1. **Zero UI traffic into the flow.** No `evidence-gaps` request, no `transfer-evidence` request today, no
   `preview`, no `confirm`. The desktop session on 26/11 (`11:00–11:29Z`) only polled `valuation`,
   `integration-reviews`, `macro/context` and `fiscal` — a background refresh pattern, not navigation.
2. **The predicate was permissive-correct.** With the real contract (`persistenceEnabled: true`,
   `persistenceEligibility: ELIGIBLE_CONDITIONAL`, `persistenceAllowed: true`), `confirmation.enabled === true`, so
   the checkbox was **not** disabled by a wrong gate.
3. **No code path blocks the request earlier than the click.** `previewTransferCost` is only called by the
   "Pré-visualizar" button; `confirmTransferCost` only by the modal.

Therefore the blocking symptom is **not reproducible as a logic defect**: the flow was never driven to the gate.
The most plausible explanations (not audited conclusions) are discoverability (collapsed disclosure → workbench →
detail) or an abandoned attempt before the preview was generated.

### Q.3 What is reproducibly defective (found by code reading + tests)

- `useMutation.data` persists across `gapId` changes → cross-asset stale preview/acknowledgement.
- No `PREVIEW_RECEIVED`/`TARGET_CHANGED` reset → stale acknowledgement survives a new preview.
- Three independent eligibility derivations → split-brain.
- Raw `ApiError.message` instead of the canonical copy.
- No test ever enabled the button (the R3 suite asserted only the disabled state).

### Q.4 What this phase changed to make the symptom impossible next time

Single gate, single reducer, resets on every invalidation, canonical error copy, visible reason line, and
`data-gate-*` presence attributes so a future "it doesn't enable" can be diagnosed from the DOM in seconds.

---

## R. Bug Classification

| ID | Classification | Applies? | Detail |
|---|---|---|---|
| `UI_API_CONTRACT_BUG` | preview/UI disagree | **No** | field names and semantics agree (`F`) |
| `UI_CONFIRMATION_STATE_BUG` | wrong state derivation / stale state | **Yes** | cross-asset stale preview + ack, no reset on new preview, 3× eligibility |
| `UI_AUTH_REQUEST_BUG` | missing authenticated wrapper | **No** | shared `apiClient` (mocked test) |
| `UI_SECOND_CONFIRMATION_BUG` | second step doesn't submit | **No** | modal renders and submit is wired (guard-tested) |
| `UI_CONFIRMATION_ERROR_SURFACING_BUG` | request happens, error invisible | **Yes** | raw message; now canonical + `role="alert"` |

No `DATA_BUG`, `REPLAY_BUG`, `CONFIDENCE_BUG`, `TAX_BOUNDARY_BUG`, `IDEMPOTENCY_BUG` or `MIGRATION_BUG` was found —
and none was touched.

---

## S. Fix

**Files added**

- `apps/atlas-app/src/features/portfolio/transfer-cost-confirmation-gate.ts` — canonical gate, modal snapshot and
  the flow reducer (pure, no React, no I/O).
- `apps/atlas-app/src/features/portfolio/transfer-cost-confirmation-error.ts` — canonical error mapping.

**Files changed (UI only)**

- `…/components/TransferCostPreviewView.tsx` — consumes the gate + reducer; snapshot-driven modal; reason line;
  `data-gate-*` attributes; `role="alert"` error; explicit copy required by `§61`.
- `…/components/TransferCostPreviewSection.tsx` — maps errors canonically, re-throws so the in-flight guard
  releases, and resets the mutation on target change.
- `…/routes/TransferEvidenceRoute.tsx` — `key={portfolioId:gapId}` so a different asset can never inherit the
  previous preview.

**Not touched (hard scope):** migration 53, schema, repository, confirm service, replay engine, policy V1,
performance engine, tax engine, confidence semantics, `packages/ui` view models, web/mobile apps.

---

## T. Test — Loading

`blocks confirmation while the preview is loading / not generated` ✅
`PREVIEW_READY` is false, `notLoading` false, `canConfirm` false, reason = "Gere uma prévia atualizada…".
SSR: the confirmation section is not rendered without a preview.

## U. Test — READY Without Ack

`blocks confirmation on a READY preview without acknowledgement` ✅ — `previewReady: true`,
`persistenceEligible: true`, `canConfirm: false`, unmet reason = the canonical acknowledgement sentence.

## V. Test — Missing Fingerprint

`blocks confirmation when the ledger fingerprint is missing` ✅
`blocks confirmation when the evidence fingerprint is missing` ✅
SSR: `data-gate-ledger-fingerprint="missing"` + reason line.

## W. Test — Valid Enable

`enables confirmation only when READY + fingerprints + acknowledgement` ✅ — `canConfirm: true`,
`unmetReasons: []`.

## X. Test — Modal Open

`opens the second step only when the gate allows it` ✅ — with `canConfirm: false` the reducer keeps it closed; with
`true` it opens **and** stores the snapshot (ticker `ITSA4`).

## Y. Test — Modal Cancel

`keeps the acknowledgement when the modal is cancelled and sends nothing` ✅ — modal closed, snapshot cleared,
acknowledgement preserved, `submitInFlight: false` (no request by construction).

## Z. Test — Final Confirm Mock

`authenticated client` test asserts `postMock` called **exactly once** with the canonical URL and the exact body
(`acknowledgement: true`, policy version, both fingerprints, acknowledgement key). ✅

## AA. Test — Double Click

`produces exactly one submit transition for a double click` ✅ — the second `SUBMIT_STARTED` returns the **same
state object** (`toBe`), so the handler's guard (`!gate.canConfirm`) plus the in-flight flag yield one request.
`refuses to start a submit without an open second step` ✅.

## AB. Test — Stale Preview

`blocks a stale preview even with acknowledgement and fingerprints` ✅ — `previewReady: false`, reason = the
canonical stale message. SSR: `data-gate-preview-ready="no"`, `data-gate-can-confirm="no"`.

## AC. Test — Auth

Uses the shared authenticated `apiClient` (mocked at the module boundary): 1 call, canonical path, exact body. ✅
No raw `fetch` exists in the confirmation path.

## AD. Test — Error Surfacing

Five code-specific mappings + `401` (session copy, not cost copy) + `5xx` ("nenhuma alteração foi aplicada") +
unknown fallback. SSR: `role="alert"` + `data-testid="transfer-cost-confirm-error"` renders the message. ✅

## AE. Test — New Preview Reset

`resets the acknowledgement when a new preview arrives` ✅ (`PREVIEW_RECEIVED` → `acknowledged:false`,
modal closed). Also: `does not follow later preview mutations` (snapshot immutability). ✅

## AF. Test — Asset Switch

`resets everything when the asset/gap target changes` ✅ (`TARGET_CHANGED` → initial state) **plus** structural
isolation: `TransferEvidenceRoute` renders the section with `key={portfolioId:gapId}` and
`TransferCostPreviewSection` calls `reset()` + clears the error whenever `portfolioId`/`gapId` changes, so the
ITSA4 mutation result cannot survive into JHSF3/SAPR4.

## AG. Owner Zero-Write Recheck

After **all** automated tests, the rebuild and the reinstall:

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts   → exit 2
  verdict: APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND
  transfer_cost_reconstructions = 0
  transfer_cost_reconstruction_lots = 0
  transactions = 172, evidence = 14, quantity 1000.54, market value 13057.047
```

`APP_23D_R3B_R3_HOTFIX01_UNAUTHORIZED_OWNER_WRITE` — **not triggered**.
`APP_23D_R3B_R3_HOTFIX01_HUMAN_GATE_BYPASSED` — **not triggered** (no `/confirm` was ever called with
`acknowledgement: true`, by automation or otherwise).

---

## AH. R3B-R3 Regression

- `tests/app/app-23d-r3b-r3-confirmation.test.tsx` — 4/4 PASS (unchecked disabled state, applied receipt, no
  documentary overclaim, stale blocked).
- `tests/api/app-23d-r3b-r3-confirm-transfer-cost.test.ts` (**real PostgreSQL test DB, 5433**) — **3/3 PASS**:
  happy path with one row and 3 lots, `401`/`404` anti-enumeration, and idempotency across a runtime restart.
- Preview/confirm routes respond `401` unauthenticated on the reinstalled runtime.

`APP_23D_R3B_R3_HOTFIX01_SCOPE_VIOLATION` — not triggered; the backend was not modified.

---

## AI. R3B-R2 Regression

`tests/app/app-23d-r3b-r2-transfer-cost-policy.test.tsx` 6/6 PASS and
`tests/ui/portfolio-performance-transfer-cost-policy.test.ts` 4/4 PASS. Policy semantics, documentary-promotion
prohibition, strength and eligibility labels unchanged.

## AJ. R3B-R1 Regression

`tests/app/app-23d-r3b-r1-transfer-cost-preview.test.tsx` 5/5 and
`tests/ui/portfolio-performance-transfer-cost-preview.test.ts` 3/3 PASS. Preview numbers, invariants and labels
unchanged; only the confirmation section's internal state management changed.

## AK. R3A Regression

`tests/ui/portfolio-performance-transfer-evidence.test.ts` 4/4 PASS. Workbench untouched; gaps, filters, grouping,
traceability and the new `reconstruction` annotation unchanged.

## AL. R3 Regression

Confidence semantics untouched (no file under `performance`/`confidence` was modified; `@atlas/ui` unchanged).
TWR stays `PARTIAL`, XIRR unavailable with `MISSING_EXTERNAL_FLOWS`.

## AM. R15 Regression

No foreign-performance file touched. USD transaction count still 12; no FX event; no reconstruction.

## AN. Fiscal Regression

No tax-engine file touched. The tax boundary is untouched: this phase emits no fiscal statement and writes nothing.

## AO. Typecheck

`pnpm typecheck` → **29/29 tasks successful**, zero TypeScript errors (API and app included).

## AP. Architecture

`tests/architecture/dependency-boundaries.test.ts` → **15/15 PASS** (no new boundary crossed; the gate module is
pure app-local code with no React/engine/Prisma imports).

Full architecture suite: **351 passed / 12 failed**, all failures being pre-existing hardcoded migration/table
counts in historical phase tests (they expect 51 migrations; the repo is at 53 since R3). Unrelated to this phase
and unchanged by it.

## AQ. Build

| Artifact | Value |
|---|---|
| Build ID | **`0.4.0+4448a3b501bf`** |
| Renderer | Vite 331 modules, `dist/assets/index-BVeaV3E6.js` 1,032.79 kB |
| Renderer contains the new gate marker | **yes** (`data-gate-can-confirm` present in the built asset) |
| API bundle | 9,950,771 bytes, SHA-256 `4ED2850A2B1F0891EF1E66FEAAF7799E34AC6FB63563B915753C04FCEA8953CF` |
| Installer (pilot) | `Atlas_0.4.0_x64-setup.exe`, 44,296,100 bytes, SHA-256 `E539CFE0ACC6D342ACE2BD7DAFC43FFFDE7B6E8F5CDBEB407BDFC46EDC94EC01` |
| Rust build | `atlas-app` release, 2m36s, 1 linker warning (pre-existing) |

**Build-provenance observation (important, not a regression).** The rebuilt API bundle differs from the previously
installed one by **exactly one line**:

```diff
- lots: [...row.lots].sort((a, b) => … : a.id.localeCompare(b.id))
+ lots: [...row.lots].sort((a, b) => … : a.evidenceRecordId.localeCompare(b.evidenceRecordId))
```

That line is the deterministic tie-break for reconstruction lots with identical acquisition dates. The committed
source (`packages/database/src/repositories/transfer-cost-reconstruction.repository.ts:142`, introduced by
`ec18fc92`) **already** used `evidenceRecordId`; the previously shipped artifact had been built from a **stale
`packages/database/dist`**. The rebuild materialised the committed source. No backend source was edited in this
phase (`git diff --stat` shows only 6 app/test files), and no financial value depends on this ordering.

Whole-bundle diff: **1 changed line out of 255,260**. No backend behaviour change.

## AR. Pilot Reinstall

Silent NSIS install (`/S`, `installMode: currentUser`) exited **0** and replaced the pilot:

| Check | Value |
|---|---|
| Installed exe | `%LOCALAPPDATA%\Atlas\atlas-app.exe` — 12,118,528 bytes, SHA-256 `DC767E7C67D171526630F1DEF701B1CABA57C98A62D9216104D220C6717502B3` |
| Installed API bundle | 9,950,771 bytes, SHA-256 `4ED2850A…8953CF` (identical to the packaged bundle) |
| Installed manifest `buildId` | **`0.4.0+4448a3b501bf`** |
| `schemaExpectedMigrations` | 53 |

Note: the renderer is embedded **compressed** by Tauri, so a plain string search inside the exe cannot find UI
markers (verified: even `<!doctype html` is the only plain asset string). The authoritative renderer proof is the
packaged `dist` asset that the installer bundled.

## AS. Runtime Health

After relaunch:

| Probe | Result |
|---|---|
| `GET /health` | **200** `{"status":"ok","service":"atlas-api"}` |
| `GET /ready` | **200** `{"status":"ok","database":"connected","migrations":{"applied":53,"expected":53,"status":"up_to_date"}}` |
| `POST …/preview` (no auth) | **401** (route mapped, guard enforced) |
| `POST …/confirm` (no auth) | **401** (guard enforced; no write attempted) |
| reconstruction rows after startup | **0** |
| transactions after startup | **172** |

The application is left **running** and ready for the human.

## AT. Stable Installer Integrity

`release/0.4.0/Atlas_0.4.0_x64-setup.exe` **untouched**:

| Check | Expected | Observed |
|---|---|---|
| SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` | **identical** ✅ |
| Size | `44,117,123` bytes | **identical** ✅ |
| mtime | — | `2026-11-17T08:50:08-03:00` (not rewritten) ✅ |

The pilot installer lives in `apps/atlas-app/src-tauri/target/release/bundle/nsis/` and does not touch
`release/0.4.0/`.

## AU. Git Diff

Commit `4448a3b` — **6 files, +866 / −53**:

| File | Change |
|---|---|
| `apps/atlas-app/src/features/portfolio/transfer-cost-confirmation-gate.ts` | **new** — gate + snapshot + reducer |
| `apps/atlas-app/src/features/portfolio/transfer-cost-confirmation-error.ts` | **new** — canonical error mapping |
| `…/components/TransferCostPreviewView.tsx` | reducer/gate wiring, modal snapshot, reason line, diagnostics attrs |
| `…/components/TransferCostPreviewSection.tsx` | canonical errors, re-throw for in-flight, reset on target change |
| `…/routes/TransferEvidenceRoute.tsx` | `key` per target |
| `tests/app/app-23d-r3b-r3-hotfix01-confirmation-gate.test.tsx` | **new** — 31 tests |

No backend, database, engine, policy, UI-package or installer file changed.

## AV. Commit

`4448a3b501bff831f7f66c84760ee5f1e1055629`
(`fix(APP-23D-R3B-R3-HOTFIX-01): single canonical confirmation gate for owner-declared transfer cost`)

This report is committed separately, per repo convention.

## AW. Push

**`NOT_EXECUTED`.**

---

## AX. Human Retest Instructions

1. Atlas is already running (`0.4.0+4448a3b501bf`). If needed, reopen `%LOCALAPPDATA%\Atlas\atlas-app.exe`.
2. **Carteira → Rentabilidade**.
3. Expand **"Por que esta rentabilidade é parcial?"** → click **"Ver pendências históricas"**.
4. In the **Transferências** group, choose **ITSA4** → **"Ver detalhes da transferência"**.
5. Click **"Pré-visualizar reconstrução"** and wait for `Prévia pronta (efêmera)`.
6. Confirm the gate:
   - checkbox **unchecked**;
   - **"Confirmar custo declarado" disabled**;
   - the reason line reads *"É necessário confirmar a declaração antes de continuar."*
   - *(diagnostic)* the section exposes `data-gate-can-confirm="no"`, `…-acknowledgement="unchecked"`,
     `…-ledger-fingerprint="present"`, `…-evidence-fingerprint="present"`.
7. **Check the acknowledgement manually.** The button must become enabled (*"Confirmando…"* only after submit).
8. Screenshot the enabled button.
9. Click **"Confirmar custo declarado"** once → the second-step dialog appears **inline** (scroll just below the
   button if it is off-screen) with ITSA4, `R$ 9.700,3632`, `10/10/2018`, `Declaração do titular`,
   `Documento primário: ausente`, policy version and the append-only warning.
10. Screenshot the dialog.
11. Click the final **"Confirmar custo declarado"** **once** and wait for the receipt.
12. Screenshot the receipt (must say *"Custo aplicado por declaração do titular"* + *"Documento primário pendente"*,
    never "verificado"/"documentado").
13. Do **not** touch JHSF3 or SAPR4.
14. Run `npx tsx scripts/r3b-r3a-postwrite-gate.ts` → expected **exit 0**
    (`APP_23D_R3B_R3A_ITSA4_CONFIRMATION_DETECTED`).

If the button does **not** enable after checking the box, capture the DOM attributes of
`[data-testid="transfer-cost-confirmation"]` (`data-gate-*`) — they now identify the exact unmet condition.

Then run `APP-23D-R3B-R3A — ITSA4 POST-WRITE VALIDATION`.

---

## AY. Final Verdict

### Claimed

> ### `APP_23D_R3B_R3_HOTFIX01_CONFIRMATION_UI_GATE_FIXED`
> ### `APP_23D_R3B_R3_HOTFIX01_ZERO_OWNER_WRITE_VALIDATED`
> ### `APP_23D_R3B_R3_HOTFIX01_ITSA4_READY_FOR_MANUAL_CONFIRMATION`

### Not claimed (and why)

- `APP_23D_R3B_R3_HOTFIX01_CONFIRMATION_UI_GATE_NOT_REPRODUCED` — does not apply as a *primary* verdict: real UI
  state and error-surfacing defects **were** found and fixed. It is nevertheless recorded that the specific
  blocking symptom ("the button would not enable") could not be reproduced, because the flow was never driven to
  the confirmation step.
- Any claim that a request was made. **It was not.** The owner write remains a human act.

### Failure codes — none triggered

`APP_23D_R3B_R3_HOTFIX01_UNAUTHORIZED_OWNER_WRITE`, `APP_23D_R3B_R3_HOTFIX01_SCOPE_VIOLATION`,
`APP_23D_R3B_R3_HOTFIX01_MULTI_ASSET_WRITE_VIOLATION`, `APP_23D_R3B_R3_HOTFIX01_HUMAN_GATE_BYPASSED`,
`APP_23D_R3B_R3_HOTFIX01_BUILD_FAILED`.

### The honest sentence

> The gate was not wrong — it was **unreachable and unproven**.
>
> Its state could leak across assets, its acknowledgement survived a new preview, its failures were rendered as raw
> HTTP noise, and no test had ever enabled the button. All of that is now one predicate, one reducer, one canonical
> message, and 31 tests that actually drive the gate to `canConfirm = true`.
>
> The Atlas still does **not** know ITSA4's cost. Only the human click can change that.

---

## Appendix — Commands executed (evidence)

| Purpose | Command |
|---|---|
| Owner gate (before/after) | `npx tsx scripts/r3b-r3a-postwrite-gate.ts` → exit `2` |
| Gate logic / reducer / mapping tests | `npx vitest run --config vitest.app.config.ts tests/app/app-23d-r3b-r3-hotfix01-confirmation-gate.test.tsx` (31) |
| R3B app regressions | `… tests/app/app-23d-r3b-r3-confirmation.test.tsx … r3b-r2 … r3b-r1` (46 total) |
| UI view-model regressions | `npx vitest run --config vitest.ui.config.ts tests/ui/portfolio-performance-transfer-*` (11) |
| Full app suite | `npx vitest run --config vitest.app.config.ts` → 632 passed / 14 pre-existing failures (proven pre-existing by stashing the 3 modified files) |
| Confirm API suite (real PG test DB) | `npx vitest run --config vitest.api.config.ts tests/api/app-23d-r3b-r3-confirm-transfer-cost.test.ts` (3) |
| Typecheck | `pnpm typecheck` (29/29) |
| Architecture | `npx vitest run --config vitest.architecture.config.ts tests/architecture/dependency-boundaries.test.ts` (15/15) |
| Build | `pnpm desktop:build` |
| Reinstall | `Atlas_0.4.0_x64-setup.exe /S` → exit 0 |
| Runtime probes | `GET /health`, `GET /ready` |
| Bundle provenance | `git diff --no-index` old vs new `bundle.cjs` → 1 line |
