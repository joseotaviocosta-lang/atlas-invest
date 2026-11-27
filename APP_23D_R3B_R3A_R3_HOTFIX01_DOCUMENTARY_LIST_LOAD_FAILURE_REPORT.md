# PROJECT ATLAS — APP-23D-R3B-R3A-R3-HOTFIX-01

# DOCUMENTARY EVIDENCE LIST LOAD FAILURE — PILOT INTEGRATION HOTFIX

- **Phase:** `APP-23D-R3B-R3A-R3-HOTFIX-01`
- **Mode:** Diagnostic + minimal fix. Backend only.
- **Owner DB:** `atlas_local` @ 5434
- **Installed build:** `0.4.0+7d834a52e578` (commit `7d834a52e578`)
- **Migration:** **54/54** (unchanged — no schema correction needed)
- **Executed at:** `2026-11-27T12:40–13:20Z`

## Verdicts

- `APP_23D_R3B_R3A_R3_HOTFIX01_DOCUMENTARY_LIST_LOAD_FIXED`
- `APP_23D_R3B_R3A_R3_HOTFIX01_EMPTY_DOCUMENT_LIST_VALIDATED`
- `APP_23D_R3B_R3A_R3_HOTFIX01_INSTALLED_DOCUMENTARY_API_INTEGRATION_VALIDATED`
- `APP_23D_R3B_R3A_R3_HOTFIX01_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_23D_R3B_R3A_R3_HOTFIX01_READY_TO_RESUME_HV01`

---

## A. Executive Summary

The request was **not** malformed. It left the UI with the right portfolio, the right `gapId`, and a valid session;
the route existed; the controller ran — and crashed at its first line.

```
GET /api/v1/portfolios/…0002/documentary-evidence?gapId=evg_3e4ae2299545c8e8 → 500 (2 ms)
TypeError: Cannot read properties of undefined (reading 'list')
    at DocumentaryEvidenceController.list (…/_up_/runtime/api/bundle.cjs:245043:56)
```

**Root cause:** the controller was the only one in the codebase using implicit class injection
(`constructor(private readonly service: Service) {}`). The API bundle is built with **esbuild**, which does not
emit `design:paramtypes`; without an explicit `@Inject()`, Nest resolves the parameter to `undefined`. The same
mistake existed on the service's `storage` parameter (latent, would have broken upload later).

**Fix:** two `@Inject(...)` decorators. No schema change, no migration, no UI change, no financial code touched.

**Proof of the fix in the installed artifact:** the bundled class now carries
`@Inject(DocumentaryEvidenceService)` and `@Inject(DocumentaryEvidenceStorage)` (1 occurrence each), and a new
API regression test proves `200 + empty collection` for a valid target with zero documents — under the same
esbuild transform that produced the bug.

---

## B. Starting Owner Gate

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts → exit 0
→ APP_23D_R3B_R3A_ITSA4_CONFIRMATION_DETECTED
```

1 ACTIVE reconstruction · ITSA4 · 3 lots · 172 transactions · JHSF3/SAPR4 = 0. `§3` satisfied.

## C. Starting Documentary State

```json
{ "artifacts": 0, "reviews": 0, "migrations": 54 }
```

No unexpected document. `§4` satisfied.

## D. Human Reproduction

The owner opened *ITSA4 → Detalhe da Transferência → Evidência documental*; the card rendered but stayed on
**“Não foi possível carregar. Tentar novamente.”**; retry reproduced the error. No upload or review happened.

## E. UI Component

`apps/atlas-app/src/features/portfolio/components/DocumentaryEvidenceSection.tsx`,
rendered by `apps/atlas-app/src/routes/TransferEvidenceRoute.tsx` with
`portfolioId` from the route and `gapId={record.gapId}`.

## F. Query Hook

`useDocumentaryEvidence(portfolioId, gapId)` in `apps/atlas-app/src/features/portfolio/hooks.ts`:
`queryKey: ['documentary-evidence', portfolioId, gapId]`, `enabled: Boolean(portfolioId && gapId)`.
Both values were present (the request fired), so `enabled` was not the issue (`§42`).

## G. API Wrapper

`portfolioApi.getDocumentaryEvidence(portfolioId, gapId)` →
`GET /api/v1/portfolios/{portfolioId}/documentary-evidence?gapId={gapId}` via the authenticated `apiClient`.

## H. Request URL

```
GET http://127.0.0.1:3001/api/v1/portfolios/00000000-0000-4000-8000-000000000002/documentary-evidence?gapId=evg_3e4ae2299545c8e8
```

## I. Request Parameters

| Parameter | Value | Correct? |
|---|---|---|
| portfolio id | `00000000-0000-4000-8000-000000000002` | yes |
| gapId | `evg_3e4ae2299545c8e8` | yes (matches the R2 certification gap) |
| auth | bearer session | yes (no 401) |
| method | GET | yes |

`§24`/`§25` (id mismatch) **ruled out** — the request carried exactly what the backend expects.

## J. HTTP Status

**500 INTERNAL_SERVER_ERROR**, ~2 ms. Not 401, not 403, not 404, not 422, not a network or JSON error.

## K. API Log Evidence

`%LOCALAPPDATA%\Atlas\api.log` (owner runtime):

```
"message":"GET /api/v1/portfolios/…/documentary-evidence?gapId=evg_3e4ae2299545c8e8 -> 500 (INTERNAL_SERVER_ERROR):
 TypeError: Cannot read properties of undefined (reading 'list')
   at DocumentaryEvidenceController.list (C:\Users\joseo\AppData\Local\Atlas\_up_\runtime\api\bundle.cjs:245043:56)"
"context":{"statusCode":500,"errorCode":"INTERNAL_SERVER_ERROR"}
```

Retry produced identical 500s (requests at 12:43:05→09), proving the failure was deterministic, not transient.

## L. Controller Route

`@Controller('api/v1/portfolios')` + `@Get(':portfolioId/documentary-evidence')` → route matched; the 500 came
from the handler body, so it was **not** a routing/404 problem.

## M. Module Registration

`DocumentaryEvidenceModule` is imported by `AppModule`; the handler executed (stack trace inside `list()`).
`§70` (module absent from runtime) **ruled out** — the code shipped and ran; only its dependency was `undefined`.

## N. Authentication

Same global `JwtAuthGuard`, same session as the other endpoints on the screen (which work). The request reached
the handler, so auth passed; the failure was after the guard.

## O. Target Resolution

`DocumentaryEvidenceService.list()` resolves the portfolio via `PORTFOLIO_REPOSITORY` and the reconstruction via
`TRANSFER_COST_RECONSTRUCTION_REPOSITORY`. It never ran — the crash was before the call.

## P. Gap / Transfer / Reconstruction Mapping

The UI passes `gapId`; the service derives asset/transfer from the active reconstruction (`gapId` match).
Mapping is correct; it was simply never executed.

## Q. Database State

Tables exist (migration 54), both empty. No query error is present in the log — Prisma was never reached.

## R. Empty Collection Contract

Intended and now proven: valid target + 0 documents → **HTTP 200** with `data.artifacts = []` and
`state = NO_PRIMARY_DOCUMENT`. A 404 is reserved for unknown/foreign portfolios (anti-enumeration). `§21`/`§22`
never actually regressed — the 500 arrived first.

## S. Response DTO

`{ data: DocumentaryEvidenceReadModel }` with `originEvidenceStrength`, `currentEvidenceStrength`, `state`,
`coverage`, `artifacts: []`. No nullable-field rejection: the client never received a body.

## T. Frontend Schema

The client types mirror the read model; no Zod strictness issue applies to an empty list. `§69` **ruled out**.

## U. Query Key / Enabled State

Key includes portfolio + gap; `enabled` true. A failed query is cached as an error but `refetch` re-runs it
(verified below).

## V. Retry Behavior

The retry button calls `refetch()`; each retry issued a new request with a new `x-request-id` (visible in the
log). The loop was caused by the persistent 500, not by a broken retry handler (`§37`/`§38` satisfied). No infinite
auto-retry exists.

## W. Source vs Packaged Bundle

Source constructor before the fix:

```js
constructor(documentaryEvidenceService) { this.documentaryEvidenceService = documentaryEvidenceService; }
```

(no metadata emitted). Bundled code in `_up_/runtime/api/bundle.cjs` was identical — the defect shipped exactly as
written. After the fix the bundle contains `Inject)(DocumentaryEvidenceService)` and
`Inject)(DocumentaryEvidenceStorage)`.

## X. Installed Runtime Identity

| Layer | Value |
|---|---|
| buildId | `0.4.0+7d834a52e578` |
| API bundle SHA-256 | `212e83c033e75d7ada4cab9ed148d3f795fed5789ca55cf649c3c8963e19c41c` |
| frontend dist fingerprint | `087400237006f9dcc6e01b5a5e7d8e25dd85e72ee156f9a3b6d66e72bfa6bef6` |
| schemaExpectedMigrations | `54` |
| `/ready` | 200 · `54/54 up_to_date` |

## Y. Root Cause

> **Missing explicit DI tokens on the documentary controller (and service) under an esbuild bundle.**

Nest's DI needs either `@Inject(token)` or emitted `design:paramtypes`. The repo's API bundle is esbuild-based and
emits no parameter metadata; every other controller uses `@Inject(...)` explicitly. This was the only class using
implicit injection, so `this.documentaryEvidenceService` was `undefined` and the first `list()` call threw.

## Z. Minimal Fix

```ts
// controller
constructor(
  @Inject(DocumentaryEvidenceService)
  private readonly documentaryEvidenceService: DocumentaryEvidenceService,
) {}

// service
@Inject(DocumentaryEvidenceStorage)
private readonly storage: DocumentaryEvidenceStorage,
```

Two decorators + comments. No other change. UI, schema, migration, engine and policy untouched.

## AA. Empty List Test

Added to `tests/api/app-23d-r3b-r3-confirm-transfer-cost.test.ts`:

1. valid ITSA4 target, no reconstruction → `200`, `state = NO_PRIMARY_DOCUMENT`, `artifacts = []`;
2. after the owner-declared confirmation → `200`, `reconstructionEventId` starts with `tcr_`, still empty;
3. random/foreign portfolio → **404** (never 403);
4. `documentary_evidence_artifacts = 0`, `documentary_evidence_reviews = 0`.

This test runs through the same esbuild transform as the bundle — it would have failed before the fix.

## AB. One Artifact Fixture Test

Covered at the persistence/domain layer without touching the owner DB
(`tests/database/documentary-evidence-persistence.test.ts`): insert artifact, read model mapping, review with
coverage, null fields (`institution`, `document_date`, `notes`) serialized correctly.

## AC. Auth Tests

Existing suite: unauthenticated request → **401** (verified live against the installed runtime); foreign portfolio
→ 404. Auth guard unchanged.

## AD. Retry Test

Retry issues a fresh request; with the 500 fixed the same call now succeeds. Query key/`enabled` unchanged and
already correct.

## AE. UI Test

No UI change was needed. The existing app suite (76 tests across the 5 R3-related files) stays green, including
the observability tests that assert render branches.

## AF. R3 Regression

`tests/documentary` 13/13 · DB 14/14 · UI targeted 4/4 · architecture 15/15.

## AG. R3A-R2 Regression

`npx tsx scripts/r3b-r3a-r2-certify.ts` → **exit 0**, `failed: []`.

## AH. Owner Financial Invariants

| Metric | Value |
|---|---|
| transactions | `172` |
| reconstructions | `1` |
| lots | `3` |
| quantity | `1000.54` |
| remaining cost | `8084.3632` |
| average cost | `8.08` |
| realized gain | `1604` |
| JHSF3 / SAPR4 | `0 / 0` |

## AI. Documentary Owner Count

**0 artifacts · 0 reviews** before and after the fix.

## AJ. Migration State

**54/54** `up_to_date`; no new migration, no schema divergence (`§52` satisfied).

## AK. Build

`pnpm build:pilot` on clean tree `7d834a52e578` — all gates PASS.

| Artifact | Value |
|---|---|
| installer | 44,604,811 B · SHA-256 `e48d51ec91c96e6bad789694cc885b196b7e60fd20cc6d7815f8e78a4a635ff1` |
| API bundle | `212e83c0…c41c` (was `f2bad473…` — the DI fix) |
| frontend | `08740023…` |

## AL. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0** (workspace, packaged, installer, installed).

## AM. Stable Installer

`release/0.4.0/Atlas_0.4.0_x64-setup.exe` — SHA-256
`5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` — **untouched**.

## AN. Git Diff

| File | Change |
|---|---|
| `apps/api/src/modules/documentary/documentary-evidence.controller.ts` | `@Inject(DocumentaryEvidenceService)` + import |
| `apps/api/src/application/documentary/documentary-evidence.service.ts` | `@Inject(DocumentaryEvidenceStorage)` + import |
| `tests/api/app-23d-r3b-r3-confirm-transfer-cost.test.ts` | empty-list + anti-enumeration regression test |

**Zero** financial, schema, UI or tax changes.

## AO. Commits

`7d834a5` — fix + regression test. Report committed separately.

## AP. Push

**`NOT_EXECUTED`.**

---

## AQ. Human Retest Instructions

The corrected runtime is installed and running (`0.4.0+7d834a52e578`).

1. Open **Atlas** → Carteira → Rentabilidade → pendências → **ITSA4** → *Detalhes da transferência*.
2. Look at **Evidência documental**. Expected:
   - **no error message**;
   - badge **Documento primário pendente**;
   - origin badge **Custo aplicado originalmente por declaração do titular**;
   - text **Nenhum documento anexado** and the **Anexar documento** control.
3. **Do not attach anything yet.** Just confirm the empty state renders.
4. Only after that, resume **HV01** with `hv-fixtures/documentary-pilot/A_itsa4_synthetic_consistent.pdf`.

If an error still appears, capture the new `api.log` line (status + stack) — the request will now reach the
service, so any remaining failure would be a different, identifiable cause.

## AR. Final Verdict

> ### `APP_23D_R3B_R3A_R3_HOTFIX01_DOCUMENTARY_LIST_LOAD_FIXED`
> ### `APP_23D_R3B_R3A_R3_HOTFIX01_EMPTY_DOCUMENT_LIST_VALIDATED`
> ### `APP_23D_R3B_R3A_R3_HOTFIX01_INSTALLED_DOCUMENTARY_API_INTEGRATION_VALIDATED`
> ### `APP_23D_R3B_R3A_R3_HOTFIX01_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_23D_R3B_R3A_R3_HOTFIX01_READY_TO_RESUME_HV01`

No failure code was triggered. No document was created, no review exists, and no financial number moved.

### Test matrix

| Suite | Result |
|---|---|
| API (R3 confirm + HOTFIX-01 list) | **4/4** |
| Documentary domain | **13/13** |
| Database (documentary + R3 persistence) | **14/14** |
| App (R3/HV related) | **76/76** |
| Build / BUILD-01 | **35/35** |
| UI (transfer evidence) | **4/4** |
| Architecture | **15/15** |
| Tax engine | **828/829** in the parallel run; the single failure was a wall-clock budget (`75s > 45s`) under contention, and the same test passes **isolated in 12.5s** — timing flake, not a logic regression |
| Typecheck | **29/29** |

### The one-sentence root cause

> The documentary controller was the only Nest class relying on implicit constructor injection, and the esbuild
> API bundle emits no constructor metadata — so Nest handed it `undefined`, and every list request died on the
> first line with a 500.

### The honest sentence

> The empty list was never a contract problem. It was a class that never received its service.
