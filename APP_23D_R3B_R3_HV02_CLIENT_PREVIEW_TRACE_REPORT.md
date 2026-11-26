# PROJECT ATLAS — APP-23D-R3B-R3-HV02

# CLIENT-SIDE PREVIEW TRACE & TAURI OBSERVABILITY — ZERO-WRITE DIAGNOSTIC

- **Phase:** `APP-23D-R3B-R3-HV02`
- **Mode:** Observability only. **Zero financial writes. Zero financial logic changes.**
- **Owner DB:** `atlas_local` @ 5434 — `transfer_cost_reconstructions = 0` before and after
- **Build installed:** `0.4.0+d8510b9eb475` (commit `d8510b9eb4754df3d8df91b139c458b75df2ce7d`)
- **Migration:** `53/53` (`up_to_date`, `/ready` 200)
- **Executed at:** `2026-11-26T15:00–15:40-03:00` (America/São_Paulo)

**Verdicts:**

- `APP_23D_R3B_R3_HV02_CLIENT_PREVIEW_TRACE_IMPLEMENTED`
- `APP_23D_R3B_R3_HV02_ZERO_OWNER_WRITE_VALIDATED`
- `APP_23D_R3B_R3_HV02_READY_FOR_HUMAN_TRACE`

Not claimed: `APP_23D_R3B_R3_HV02_AUTHENTICATED_PREVIEW_TRACE_VALIDATED` and
`APP_23D_R3B_R3_HOTFIX02_EVIDENCE_ENTRYPOINT_VALIDATED` — both require the human click that has not yet happened.

---

## A. Executive Summary

The question was no longer "does the backend work" but **"where does the click stop?"**. From this build onward the
client answers it itself.

**Delivered**

1. **Client trace** (`client-trace.log`) — one sanitised line per preview stage, written from inside the Tauri
   WebView via a new `append_client_trace` command, with bounded rotation.
2. **Pilot diagnostics panel** (`Diagnóstico da prévia`) — collapsible, owner-mode only, showing which stages were
   observed for the last attempt plus the last error category. No tokens, no fingerprints, no payload.
3. **Two logging defects fixed** (observability, not finance):
   - `api.log` was **truncated on every app start**, destroying the previous session's evidence. It is now archived
     as `api.log.<epoch>` (max 3 kept). Proven live: the 221,397-byte session survived the reinstall as
     `api.log.1795718099`.
   - The renderer had no local, restart-durable record of user intent at all. It now does.
4. **Regression-safe instrumentation**: the trace threads a per-attempt `previewTraceId` from the button to the
   authenticated HTTP call, without changing any endpoint, payload or financial rule.

**Live proof of the plumbing (no human click required):**

```
%LOCALAPPDATA%\Atlas\client-trace.log
ts=1795718097 event=CLIENT_TRACE_SESSION_STARTED buildId=0.4.0+d8510b9eb475 appVersion=0.4.0 source=tauri-shell
ts=2026-11-26T18:34:57.850Z event=CLIENT_TRACE_APP_READY trace=- routeHash= stage=DESKTOP_LOCAL_OWNER
```

**Current state of the human flow:** still not entered. The API log for the new session contains only the four
`[_RouterExplorer] Mapped …` boot lines for the evidence routes — zero requests. The next attempt will now leave a
client-side chain even if nothing reaches the server.

---

## B. Starting Owner Gate

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts → exit 2
APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND
```

| Entity | Value |
|---|---:|
| `transfer_cost_reconstructions` | **0** |
| reconstruction lots | **0** |
| `transactions` | **172** |
| `cost_basis_evidence` | **14** |
| `assets` | **52** |
| `fx_events` | **0** |
| migrations | **53** |

Zero-write precondition satisfied. Re-verified after build/install (`AK`).

## C. Installed Build

| Item | Value |
|---|---|
| `buildId` | `0.4.0+d8510b9eb475` |
| commit | `d8510b9eb4754df3d8df91b139c458b75df2ce7d` (`gitDirty: false`) |
| installer | 44,310,200 B · SHA-256 `40088316b0507435161c7f1a4eb6d7b81473e9bf061cc9cedf83bf163593023e` |
| packaged exe | 12,136,960 B · SHA-256 `f566d7a60f2681dc4f711657a7c9a3664eae9763766962b688f88dbe0c248950` |
| runtime manifest SHA | `df0b3bc10b190857…` |
| API bundle | `4ed2850a…8953cf` (**unchanged** — backend untouched) |
| frontend dist | `247479a75ce64457…` (4 files) |
| toolchain | node v24.21.0 · pnpm 12.4.2 · rustc 1.98.1 · cargo 1.98.1 · tauri CLI 2.12.4 · win32/x64 |
| `/health` | 200 |
| `/ready` | 200, `migrations { applied: 53, expected: 53, status: up_to_date }` |

## D. Existing Server Evidence

Session on the previous build (`HV01`): zero `evidence-gaps`, zero `transfer-evidence`, zero `preview`, zero
`confirm`. Session on this build (15:35 local onward): the only matches for the evidence routes are the four
`[_RouterExplorer] Mapped …` lines at boot; **zero requests**.

So the server has never seen this flow from the UI. That is the premise for building a client-side trace.

---

## E. Client Preview Call Graph

Exact path, button → wire:

```
[UI] TransferCostPreviewView
  <button type="button" data-testid="transfer-cost-preview-button"
          onClick={() => beginPreviewAttempt(onGenerate)}>
        apps/atlas-app/src/features/portfolio/components/TransferCostPreviewView.tsx
  ↓
[TRACE] beginPreviewAttempt()            src/lib/client-trace.ts
        emits PREVIEW_BUTTON_CLICKED, creates previewTraceId
  ↓
[PROP] onGenerate(traceId)
  ↓
[HANDLER] TransferCostPreviewSection.handleGenerate(traceId)
        PREVIEW_HANDLER_ENTERED → target guard →
        PREVIEW_BLOCKED (missing_target) | PREVIEW_GATE_PASSED
        → PREVIEW_MUTATION_STARTED
  ↓
[HOOK] useTransferCostPreview().mutateAsync(traceId)
        features/portfolio/hooks.ts  (react-query, retry:false)
  ↓
[API WRAPPER] portfolioApi.previewTransferCost(portfolioId, gapId, traceId)
        PREVIEW_API_CALL_STARTED (authenticated=true)
        PREVIEW_HTTP_REQUEST_DISPATCHED (POST, route pattern)
  ↓
[CLIENT] apiClient.post(...)             packages/api-client (shared, unmodified)
        injects Authorization from the session token provider
  ↓
[TRANSPORT] fetch(`${apiUrl}/api/v1/portfolios/:id/performance/transfer-evidence/:gapId/preview`)
        apiUrl = http://127.0.0.1:3001 (DESKTOP_LOCAL_OWNER)
  ↓
[BACKEND] PerformanceController.previewTransferCost (unmodified)
  ↑
[RESPONSE] PREVIEW_HTTP_RESPONSE_RECEIVED status=200 | PREVIEW_HTTP_ERROR category=…
        → PREVIEW_MUTATION_SUCCESS | PREVIEW_MUTATION_ERROR
```

Every arrow is now observable except the two inside `packages/api-client` (intentionally not instrumented to avoid
changing the shared web/mobile client).

## F. Tauri/WebView Context

- Tauri v2 + WebView2; renderer assets are embedded **compressed** in the exe (plain string search cannot verify UI
  content — documented in BUILD-01).
- New Rust command `append_client_trace(line: String)` in `src-tauri/src/client_trace.rs`, registered in `lib.rs`.
- The shell writes `CLIENT_TRACE_SESSION_STARTED` during `run()` setup, so a session is identifiable even if the
  renderer never boots.
- The renderer calls `invoke` only when `getRuntimeConfig().isTauri`; outside Tauri it degrades to `console.debug`
  (never throws, never blocks the flow).

## G. Trace Design

| Aspect | Decision |
|---|---|
| Identifier | `previewTraceId` = `pv-<base36 time>-<counter>` per attempt |
| Events | `CLIENT_TRACE_APP_READY`, `PREVIEW_UI_RENDERED`, `PREVIEW_BUTTON_CLICKED`, `PREVIEW_HANDLER_ENTERED`, `PREVIEW_GATE_PASSED`, `PREVIEW_BLOCKED`, `PREVIEW_MUTATION_STARTED`, `PREVIEW_API_CALL_STARTED`, `PREVIEW_HTTP_REQUEST_DISPATCHED`, `PREVIEW_HTTP_RESPONSE_RECEIVED`, `PREVIEW_HTTP_ERROR`, `PREVIEW_MUTATION_SUCCESS`, `PREVIEW_MUTATION_ERROR` |
| Correlation | the same `traceId` flows through click → handler → mutation → API → response |
| Storage | append-only `client-trace.log`; last 200 entries kept in memory for the panel |
| Failure mode | sink errors are swallowed; observability never breaks the user flow |

## H. Privacy/Sensitive Data Boundary

- **Allow-list** of field keys only: `ticker, gap, portfolio, route, status, durationMs, category, reason,
  authenticated, method, stage, action, buildId, routeHash`.
- **Deny-list** applied even to allow-listed callers: keys matching `token|authorization|cookie|password|secret|
  fingerprint|cpf|email` are dropped.
- Values flattened (no newlines → no forged event lines) and truncated to 120 chars.
- **Never logged:** tokens, cookies, full fingerprints, request/response bodies, financial amounts.
- Tests assert that a caller passing `token`, `authorization`, `cookie`, `password`, `fingerprint` and a raw
  `payload` produces a line with none of them.

## I. Log Rotation

### Client trace (new)

- `client-trace.log`, append-only.
- When it reaches 1 MiB → renamed to `client-trace.log.1` (single previous file, bounded).
- One event per line, max 4,096 chars per line, CR/LF flattened in Rust (`client_trace.rs`).

### API log (fixed — `§56`)

Before: `runtime.rs` opened `api.log` with `truncate(true)` on **every** start; the >2 MB rotation never applied to
normal sessions, so a 318 KB session was destroyed on the previous restart.

After:

```rust
if api_log_path exists && len > 0 {
    rename(api.log → api.log.<epoch_seconds>);
    prune archived api.log.<digits> keeping 3;
}
create new empty api.log
```

`api.log.old` (legacy, 25/11) is excluded from pruning and left untouched.

**Live verification after reinstall:**

| File | Size |
|---|---:|
| `api.log` (new session) | 0 → 68,383 B and growing |
| `api.log.1795718099` (previous session, **preserved**) | 221,397 B |
| `api.log.old` (legacy) | 2,515,159 B (untouched) |

A restart no longer erases the evidence of what the user just did.

## J. UI Trace Panel

`PreviewDiagnosticsPanel` — a native `<details>` (keyboard accessible), rendered **only** when
`runtimeMode === 'DESKTOP_LOCAL_OWNER'` (the pilot/owner desktop). It shows:

- the current `previewTraceId`;
- nine stages with ✓/— (`Botão renderizado`, `Clique recebido`, `Handler executado`, `Gate liberado`,
  `Mutation iniciada`, `API chamada`, `Request enviada`, `Response recebida`, `Sucesso`);
- `Último erro` (event + sanitised fields);
- the last 8 raw trace lines.

No sensitive data (§H). In `REMOTE_AUTHENTICATED` (web) it renders nothing.

## K. Button Event

- `data-testid="transfer-cost-preview-button"` + `data-preview-button="true"` + `data-preview-state={state}`.
- `type="button"` (audited: no `<form>` ancestor, no anchor nesting).
- `onClick={beginPreviewAttempt(onGenerate)}` → emits `PREVIEW_BUTTON_CLICKED` **before** invoking the handler.
- `disabled` while `isLoading` — React will not dispatch clicks on a disabled button (`§31`, `§46`).
- `PREVIEW_UI_RENDERED` is emitted once per mounted target (`§7.1`), independent of any click.

## L. Handler Event

`TransferCostPreviewSection.handleGenerate(traceId)` emits `PREVIEW_HANDLER_ENTERED` with
`portfolio`/`gap` short prefixes and the live `route` (hash). A missing target emits
`PREVIEW_BLOCKED reason=missing_target` — never a generic "failed" (`§17`).

## M. Gate Event

`PREVIEW_GATE_PASSED` is emitted only after the target resolves. There is **no financial gate** in front of the
preview: persistence eligibility is irrelevant to reading a preview. The confirmation gate (HOTFIX-01) remains
downstream and untouched.

## N. Mutation Event

`PREVIEW_MUTATION_STARTED` immediately before `mutateAsync(traceId)`; the promise settles into
`PREVIEW_MUTATION_SUCCESS` or `PREVIEW_MUTATION_ERROR` (with `classifyPreviewError` category). `retry: false`
preserved, so one click = at most one request per attempt.

## O. API Wrapper Event

`portfolioApi.previewTransferCost` emits `PREVIEW_API_CALL_STARTED` with `authenticated=true`, `method=POST`, the
route pattern and short ids. The same shared `apiClient` is used (no ad-hoc fetch), so the auth/session behavior is
identical to every other mutation.

## P. HTTP Dispatch Event

`PREVIEW_HTTP_REQUEST_DISPATCHED` is emitted immediately before `apiClient.post(...)` — the closest point the app
can observe without modifying the shared `packages/api-client` transport.

## Q. Response Event

`PREVIEW_HTTP_RESPONSE_RECEIVED status=200 durationMs=…` on success; `PREVIEW_HTTP_ERROR category=… status=…
durationMs=…` on failure. Categories: `auth`, `http_status`, `connection_refused`, `timeout`, `parse`,
`tauri_transport`, `unknown` (`§23`).

## R. Error Event

`PREVIEW_MUTATION_ERROR` closes the chain with the same category, so a failure is attributed to a stage rather than
to "the app". Unhandled rejections are not swallowed: the `.catch` both traces and lets the existing UI error state
render.

## S. Route/Form/Overlay Audit

| Audit | Result |
|---|---|
| `<form>` ancestor (accidental submit/reload) | **none** — asserted `not.toContain('<form')` |
| `type` attribute | `type="button"` |
| anchor nesting / overlay intercept | button is outside any `<a>`; asserted `</a>` precedes it when an anchor exists |
| disabled state | `disabled=""` while loading; label changes to `Gerando prévia…` |
| pointer-events / z-index | not used; the button is a normal document-flow element inside a `Card` |
| route change before dispatch | the handler records the live route; no `navigate()` exists in the preview path |

## T. Tauri-Specific Audit

- `invoke('append_client_trace')` guarded by `isTauri`; browser harness uses `console.debug`.
- `invoke` failures are caught and ignored — telemetry cannot break preview.
- The Rust sink is append + rotate; it never touches the database or the API.
- The session marker is written by the shell before the WebView loads, so a renderer crash still leaves a trace.

## U. Root Cause Classification

**Not yet classifiable — no human attempt occurred on this build.** The instrumentation is what makes it
classifiable. Mapping to `§52`:

| Trace stops at | Verdict the next attempt would produce |
|---|---|
| no `PREVIEW_BUTTON_CLICKED` | `…CLIENT_CLICK_NOT_RECEIVED` |
| click, no `PREVIEW_HANDLER_ENTERED` | `…CLIENT_EVENT_HANDLER_FAILURE` |
| handler, no `PREVIEW_GATE_PASSED` | `…CLIENT_PREVIEW_GATE_BLOCKED` |
| gate, no `PREVIEW_MUTATION_STARTED` | `…CLIENT_MUTATION_DISPATCH_FAILURE` |
| mutation, no `PREVIEW_API_CALL_STARTED` | `…CLIENT_API_WRAPPER_NOT_INVOKED` |
| API call, no `PREVIEW_HTTP_REQUEST_DISPATCHED` | `…CLIENT_HTTP_TRANSPORT_PRE_DISPATCH_FAILURE` |
| dispatched, nothing in `api.log` | `…CLIENT_SERVER_TRANSPORT_GAP` |
| server 200, no UI result | `…CLIENT_RESPONSE_HANDLING_FAILURE` |

Current evidence: the trace file contains only `SESSION_STARTED` + `APP_READY`; the API log contains only boot route
mappings. So the client never even rendered the transfer detail in this session.

## V. Fix

| Change | Layer | Financial impact |
|---|---|---|
| `client_trace.rs` + `append_client_trace` + session marker | Rust shell (observability) | none |
| `api.log` archive instead of truncate + prune 3 | Rust shell (observability) | none |
| `client-trace.ts` (events, sanitisation, ring buffer) | renderer lib | none |
| Event wiring in view / section / api wrapper / hooks | renderer | none |
| `PreviewDiagnosticsPanel` | renderer (pilot only) | none |
| Button gets canonical test id + state attributes | renderer | none |

No endpoint, DTO, policy, engine, migration or repository touched. The packaged API bundle hash is **identical** to
the previous build (`4ed2850a…`), independently confirming zero backend change.

---

## W. Unit Tests

`tests/app/app-23d-r3b-r3-hv02-client-preview-trace.test.tsx` — **15 tests**:

- one sanitised line per event; forbidden fields dropped; newline injection flattened; ring buffer bounded at 200;
- `beginPreviewAttempt` emits the click **before** the handler and returns the shared trace id;
- error classification for auth / connection-refused / http-status / parse / timeout / tauri / unknown;
- short id prefixes.

## X. UI Tests

- button is a real `<button type="button">` with `data-testid="transfer-cost-preview-button"` and
  `data-preview-state`;
- not inside a form, not nested in an anchor;
- disabled while loading (`Gerando prévia…`);
- diagnostics panel hidden outside owner mode; rendered with observed/unobserved stages inside it;
- no `Bearer`/`token=`/`fingerprint` in the panel output.

## Y. Network Mock Tests

With the authenticated client mocked: 200 emits `API_CALL → HTTP_DISPATCHED → HTTP_RESPONSE(status 200)`;
409 emits `… → HTTP_ERROR(category=http_status, status=409)` and rethrows; a refused connection emits
`category=connection_refused`. `postMock` called exactly once per attempt.

## Z. HOTFIX-02 Regression

`app-23d-r3b-r3-hotfix02-evidence-entrypoint.test.tsx` 9/9 PASS — the entrypoint card, identical destinations and
the preserved disclosure are unchanged.

## AA. HOTFIX-01 Regression

`app-23d-r3b-r3-hotfix01-confirmation-gate.test.tsx` 31/31 PASS — confirmation gate untouched.

## AB. BUILD-01 Regression

`tests/build/build-provenance.test.ts` 18/18 PASS; `verify-build-provenance --scope=all` → **exit 0**.

## AC. R3A Regression

`app-23d-r3a-workbench.test.tsx` 5/5 PASS.

## AD. R3 Regression

`app-23d-r3-confidence-ui.test.tsx` 4/4 PASS.

## AE. R15 Regression

`app-23c-r4a-r15-foreign-performance-history-ux` 7/7 + `…-hotfix01-entrypoint` 3/3 PASS.

## AF. Fiscal Regression

`pnpm test:tax-engine --maxWorkers=4` → **79 files / 829 tests PASS**. No tax file touched.

## AG. Typecheck

`pnpm typecheck` → **29/29 tasks successful** (app included, after aligning `getLatestPreviewTraceId` with
`noUncheckedIndexedAccess`).

## AH. Architecture

`tests/architecture/dependency-boundaries.test.ts` → **15/15 PASS**. New code imports only React, `@atlas/ui` and
`@tauri-apps/api/core`.

## AI. Pilot Build

`pnpm build:pilot` (clean tree, `d8510b9eb475`) — every gate PASS.

| Step | Duration |
|---|---:|
| clean generated package output | 2.9 s |
| prisma generate | 15.4 s |
| build `packages/database` | 42.5 s |
| verify workspace | 1.2 s |
| package desktop runtime | 279.9 s |
| tauri build (frontend + NSIS) | 502.8 s |
| write/verify installer provenance | 3.2 s |
| **TOTAL** | **847.8 s** |

Built renderer contains `transfer-cost-preview-button`, `preview-diagnostics` and `CLIENT_TRACE_APP_READY`.

## AJ. Provenance

`npx tsx scripts/verify-build-provenance.ts --scope=all` → **exit 0** (workspace, packaged, installer, installed).

## AK. Owner Zero-Write Recheck

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts → exit 2
reconstructions 0 · lots 0 · transactions 172 · evidence 14 · assets 52 · fx_events 0 · migrations 53
```

`APP_23D_R3B_R3_HV02_UNAUTHORIZED_OWNER_WRITE` — not triggered.

## AL. Human Retest Instructions

1. Open Atlas (`0.4.0+d8510b9eb475`, running).
2. **Carteira → Rentabilidade**.
3. **Do not expand** the disclosure. Click **Ver pendências históricas** on the visible card.
4. **Transferências → ITSA4 → Ver detalhes da transferência**.
5. Click **Pré-visualizar reconstrução**.
6. Stop (validation complete).

Then run:

```
npx tsx scripts/verify-hv02-trace.ts
```

(or inspect manually)

- `%LOCALAPPDATA%\Atlas\client-trace.log` — the chain with one `trace=` id;
- `%LOCALAPPDATA%\Atlas\api.log` — an authenticated `POST …/preview 200`;
- the collapsible **Diagnóstico da prévia** panel in the app.

## AM. Expected Trace Sequence

```
PREVIEW_UI_RENDERED
PREVIEW_BUTTON_CLICKED        trace=pv-…
PREVIEW_HANDLER_ENTERED       trace=pv-…
PREVIEW_GATE_PASSED           trace=pv-…
PREVIEW_MUTATION_STARTED      trace=pv-…
PREVIEW_API_CALL_STARTED      trace=pv-… authenticated=true method=POST
PREVIEW_HTTP_REQUEST_DISPATCHED trace=pv-… method=POST
PREVIEW_HTTP_RESPONSE_RECEIVED  trace=pv-… status=200 durationMs=…
PREVIEW_MUTATION_SUCCESS      trace=pv-…
```

Partial sequences are themselves the diagnosis (`U`).

## AN. Final Verdict

> ### `APP_23D_R3B_R3_HV02_CLIENT_PREVIEW_TRACE_IMPLEMENTED`
> ### `APP_23D_R3B_R3_HV02_ZERO_OWNER_WRITE_VALIDATED`
> ### `APP_23D_R3B_R3_HV02_READY_FOR_HUMAN_TRACE`

### Failure verdicts — none triggered

`APP_23D_R3B_R3_HV02_CLIENT_CLICK_NOT_RECEIVED`, `…CLIENT_EVENT_HANDLER_FAILURE`,
`…CLIENT_PREVIEW_GATE_BLOCKED`, `…CLIENT_MUTATION_DISPATCH_FAILURE`, `…CLIENT_API_WRAPPER_NOT_INVOKED`,
`…CLIENT_HTTP_TRANSPORT_PRE_DISPATCH_FAILURE`, `…CLIENT_SERVER_TRANSPORT_GAP`,
`…CLIENT_RESPONSE_HANDLING_FAILURE`, `…UNAUTHORIZED_OWNER_WRITE`.

### The honest sentence

> We stopped guessing. From now on, the client says where it stopped — even when the server hears nothing.
>
> The trace file already proves the shell and the renderer are alive on this build. What it does not yet prove is
> the only thing that was ever missing: that a human walked to the button and clicked it.

---

## Appendix — Evidence commands

| Purpose | Command |
|---|---|
| Owner gate | `npx tsx scripts/r3b-r3a-postwrite-gate.ts` → exit 2 |
| New tests | `npx vitest run --config vitest.app.config.ts tests/app/app-23d-r3b-r3-hv02-client-preview-trace.test.tsx` (15) |
| Regressions | app 89 · ui 11 · build 18 · arch 15 · api 3 · db 5 · tax 829 |
| Typecheck | `pnpm typecheck` (29/29) |
| Rust check | `cargo check --manifest-path apps/atlas-app/src-tauri/Cargo.toml --lib` |
| Build | `pnpm build:pilot` (847.8 s, all gates PASS) |
| Install | `Atlas_0.4.0_x64-setup.exe /S` → 0 |
| Provenance | `--scope=all` → exit 0 |
| Rotation proof | `api.log.1795718099` (221,397 B) preserved after restart |
| Trace proof | `client-trace.log` with `CLIENT_TRACE_SESSION_STARTED` + `CLIENT_TRACE_APP_READY` |
