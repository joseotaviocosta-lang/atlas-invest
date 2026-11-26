# PROJECT ATLAS — APP-23D-R3B-R3-HOTFIX-05

# PREVIEW STATE VS CLIENT TRACE RECONCILIATION — OBSERVABILITY HOTFIX · ZERO-WRITE

- **Phase:** `APP-23D-R3B-R3-HOTFIX-05`
- **Mode:** Observability hotfix (audit tooling only). **Zero financial writes. Zero product-source changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed build:** `0.4.0+94f0dcc6d399` (commit `94f0dcc6d399fdf3a87272a1c3de1c8005e6d5f6`)
- **Frontend fingerprint:** `9d290a644be95698d739eada41d7d6b07800cb843983b2dd1d686ba7f3941974`
- **Window:** `main` · **Session:** `cs-33bcf3e9-e5d9-44e7-a8f5-a1ada2b37965`
- **Migration:** `53/53`
- **Executed at:** `2026-11-26T19:28–19:42-03:00` (America/São_Paulo)

**Verdicts:**

- `APP_23D_R3B_R3_HOTFIX05_PREVIEW_TRACE_RECONCILIATION_FIXED`
- `APP_23D_R3B_R3_HOTFIX05_NAVIGATION_CLASSIFIER_FIXED`
- `APP_23D_R3B_R3_HOTFIX05_ZERO_OWNER_WRITE_VALIDATED`
- `APP_23D_R3B_R3_HV02_AUTHENTICATED_PREVIEW_TRACE_VALIDATED`
- `APP_23D_R3B_R3_HV04_R1_FRONTEND_NAVIGATION_TRACE_VALIDATED`
- `APP_23D_R3B_R3_HOTFIX02_EVIDENCE_ENTRYPOINT_VALIDATED`

---

## A. Executive Summary

**The UI was right; the observer was blind.**

The preview genuinely executed. The client trace genuinely recorded it. The server genuinely answered. The only
thing wrong was the classifier that read the trace: it still parsed lines with the pre-HV04-R1 shape
(`event=… trace=…`), so once `session/build/fnv/win/route` were inserted between those fields **every line failed to
parse** and the tool concluded *"the preview button was never clicked"* while the screen showed
`Prévia pronta (efêmera)`.

Reconciled facts:

| Source | Evidence |
|---|---|
| Client trace (`client-trace.log`, 7,321 B) | 8 lines with `trace=pv-mwy4g416-1`: click → handler → gate → mutation → API call → HTTP dispatch → **response status=200 durationMs=4457** → mutation success |
| Server (`api.log`) | `POST …/transfer-evidence/evg_3e4ae2299545c8e8/preview **200** - 4410ms` at `22:26:09.522Z` |
| UI | `Prévia pronta (efêmera)`, ref `37ed1cbc6698`, projected values as reported |
| Time alignment | client response `22:26:09.525Z` vs server `22:26:09.522Z` — **3 ms apart** |

The second contradiction (**navigation**) was a semantic bug: the user opened ITSA4 directly from the workbench
list (`Ver detalhes da transferência`), never touching the `Transferências` segmented filter. The classifier
treated that optional click as a mandatory precondition and stopped at exit 3 even with the detail route mounted,
loaded, the preview view mounted and the UI rendered.

Both defects were fixed in **audit tooling only**. No product code, no financial logic, no rebuild, no reinstall.
The historical trace was **not** rewritten (`§48`).

---

## B. Starting Owner Gate

```
npx tsx scripts/r3b-r3a-postwrite-gate.ts → exit 2
APP_23D_R3B_R3A_HUMAN_CONFIRMATION_NOT_FOUND
```

`reconstructions 0 · lots 0 · transactions 172 · evidence 14 · assets 52 · fx_events 0 · migrations 53`.
Re-verified after the work (`AO`). `§5` satisfied before any inspection.

## C. Observed UI Preview State (as reported)

`Prévia pronta (efêmera)` · ref `37ed1cbc6698` · qty `1.000,54` · remaining cost `R$ 8.084,36` · average `R$ 8,08` ·
market value `R$ 13.057,05` · unrealized `R$ 4.972,68` · consumed `R$ 1.616,00` · sale gain `R$ 1.604,00` ·
cost `Incompleta → Conhecida` · confidence `Parcial → Parcial` · gap `Evidência pendente` · checkbox unchecked ·
`Confirmar custo declarado` disabled.

Every one of those values is derived from the preview response payload; none is computed by the client
(`mapTransferCostPreview` is a pure formatter).

## D. Preview Reference

`37ed1cbc6698` is 12 hexadecimal characters, exactly the shape of `fingerprintShort`
(`expectedLedgerFingerprint.slice(0, 12)`) rendered under "Referência da prévia".

- The value is produced **only** from a materialised preview object, therefore it is corroborative evidence that a
  response existed.
- It is **not persisted** by the backend (the preview is ephemeral/read-only), so it cannot be matched in a table.
  It was treated as corroboration, never as primary proof (`§11`, `§32`).
- Primary proof is the conjunction client-trace 200 + server 200 below.

## E. HV02 Contradictory Verdict

`verify-hv02-trace.ts` returned `CLIENT_CLICK_NOT_RECEIVED` with the message
*"No PREVIEW_BUTTON_CLICKED in client-trace.log — the preview button was never clicked in a recorded session."*

That message was false. Root cause in `V`.

## F. Navigation Classifier Contradiction

It returned `APP_23D_R3B_R3_HV05_TRANSFER_FILTER_NOT_SELECTED` while the same session recorded
`EVIDENCE_WORKBENCH_ROUTE_MOUNTED`, `TRANSFER_EVIDENCE_ROUTE_MOUNTED`, `TRANSFER_EVIDENCE_DETAIL_LOADED`
(`ticker=ITSA4`, `status=200`), `TRANSFER_COST_PREVIEW_VIEW_MOUNTED` and `PREVIEW_UI_RENDERED`.

Root cause in `W`.

## G. Client Trace Files

| File | Size | mtime (local) | Note |
|---|---:|---|---|
| `client-trace.log` | 7,321 B | `19:26:09` | current session, contains the full chain |
| `client-trace.log.1` | absent | — | rotation never reached 1 MiB |
| `api.log` | 1,284,485 B | `19:28:30` | contains the preview request |
| `api.log.1795727080` | 525,598 B | `18:03:50` | previous session (HV04-R1 install) |
| `api.log.1795718099` | 221,397 B | `15:06:48` | earlier session |
| `api.log.old` | 2,515,159 B | 25/11 | legacy, untouched |

Collection was performed **before** any restart (`§8`, `§9`).

## H. Rotated Client Trace

Not applicable: the file is far below the 1 MiB rotation threshold, so the chain lives entirely in the current
file. The classifier reads both files anyway (oldest first), which is verified by test (`Z`).

## I. API Log Files

`api.log` (current) holds the request. The two archived sessions and the legacy `.old` were also searched; only the
current file contains a preview request. Rotation is working as designed by HV02 (no truncation).

## J. Server Preview Request Search

```
2026-11-26T22:26:09.522Z  POST /api/v1/portfolios/00000000-0000-4000-8000-000000000002/performance/transfer-evidence/evg_3e4ae2299545c8e8/preview 200 - 4410ms
```

Excluded: `[_RouterExplorer] Mapped …` boot lines (`§25`). Authenticated request (the route is behind
`JwtAuthGuard`; a 200 implies a valid session).

## K. Server Response Status

**200**. Duration 4,410 ms. Gap `evg_3e4ae2299545c8e8` — the canonical ITSA4 transfer gap.

## L. UI State Production Path

```
handleGenerate(traceId)                        (TransferCostPreviewSection)
  → mutateAsync(traceId)                       (useTransferCostPreview — react-query)
    → portfolioApi.previewTransferCost(...)    (authenticated apiClient.post)
      → POST …/preview → 200
        → mutation.data = { data: RawTransferCostPreview }
          → mapTransferCostPreview(data)       (pure formatter, @atlas/ui)
            → preview.previewState = 'READY'
              → state = 'READY' → badge "Prévia pronta (efêmera)"
```

**Impossibility check (`§16`):** there is **no** code path that renders `Prévia pronta (efêmera)` without a
materialised `RawTransferCostPreview`. `preview` is derived exclusively from `useMutation.data`; a fresh
`useMutation` instance starts with `data === undefined`, so a remount cannot resurrect an old preview. Cached
server state is not involved (the preview is a mutation, not a query). Therefore the state shown in the UI **is**
structural proof that a response was received.

## M. Preview Button Call Graph

```
<button data-testid="transfer-cost-preview-button"
        onClick={() => beginPreviewAttempt(onGenerate)}>     TransferCostPreviewView
  → beginPreviewAttempt(handler)                                                                  client-trace
      emits PREVIEW_BUTTON_CLICKED, creates previewTraceId, calls handler
  → onGenerate === handleGenerate                                                      TransferCostPreviewSection
      PREVIEW_HANDLER_ENTERED → target guard → PREVIEW_GATE_PASSED
      → PREVIEW_MUTATION_STARTED → mutateAsync(traceId)
  → useTransferCostPreview.mutationFn(traceId)                                                  hooks.ts
  → portfolioApi.previewTransferCost(portfolioId, gapId, traceId)                                api.ts
      PREVIEW_API_CALL_STARTED → PREVIEW_HTTP_REQUEST_DISPATCHED
      → apiClient.post(...) → PREVIEW_HTTP_RESPONSE_RECEIVED / PREVIEW_HTTP_ERROR
  → PREVIEW_MUTATION_SUCCESS / ERROR
```

One handler, one mutation, one transport. There is no legacy or duplicate path (`§19` verified: `handleGenerate` is
the only `onGenerate`; `previewTransferCost` has a single caller).

## N. Trace Event Call Sites

| Event | Emitted by |
|---|---|
| `PREVIEW_BUTTON_CLICKED` | `beginPreviewAttempt` (view `onClick`) |
| `PREVIEW_HANDLER_ENTERED` / `_GATE_PASSED` / `_BLOCKED` | `TransferCostPreviewSection.handleGenerate` |
| `PREVIEW_MUTATION_STARTED` / `_SUCCESS` / `_ERROR` | same handler, around `mutateAsync` |
| `PREVIEW_API_CALL_STARTED` / `HTTP_REQUEST_DISPATCHED` / `HTTP_RESPONSE_RECEIVED` / `HTTP_ERROR` | `portfolioApi.previewTransferCost` |

All are on the real path used by the button — confirmed by the live trace itself.

## O. Preview Trace ID Lifecycle

`pv-mwy4g416-1`, created by `beginPreviewAttempt` **before** the click event is emitted, carried verbatim through
all 8 attempt lines, never regenerated, never lost on rerender (it lives in the handler closure for the duration of
the attempt).

## P. Trace Queue

The bounded startup queue (50) applies only until `CLIENT_TRACE_BRIDGE_PONG`. In this session:
`PING 21:04:39.243Z` → `PONG 21:04:39.263Z`, i.e. **20 ms after boot**, more than an hour before the click. The
preview events were therefore written directly, not queued. No overflow, no reorder (`§24`, `§25`).

## Q. Trace Rotation

The file never crossed the 1 MiB threshold; rotation is not implicated in this incident. Reading order for
classifiers is defined as `client-trace.log.1` → `client-trace.log` (oldest first) and covered by test.

## R. Classifier File Coverage

`verify-hv02-trace.ts` **already read both files** (`client-trace.log`, `client-trace.log.1`). File coverage was
*not* the cause. The cause was line parsing.

## S. Classifier Session Selection

Before: the HV02 tool searched the whole concatenated stream for the last `PREVIEW_BUTTON_CLICKED` — which is
fine in principle but meaningless when every line fails to parse. There was also no protection against a **newer
idle session shadowing** an earlier valid attempt.

After: lines are grouped by `clientSessionId`; the classifier prefers the session that **contains an attempt**
(latest such session), and only falls back to the latest session when none has one. The navigation classifier
prefers the session with the **furthest progress** (score over stages), tie-broken by recency.

## T. Session Shadowing

Covered by fixtures in `tests/build/trace-classifiers.test.ts`:

- session A with a complete preview chain + session B (later) containing only `APP_READY` → classifier selects
  **A** and validates (both preview and navigation classifiers). ✅

## U. Navigation Filter Semantics

The workbench exposes a per-gap link (`Ver detalhes da transferência`) that navigates **directly** to the detail
route. Selecting the `Transferências` segmented filter is therefore an optional browsing action, not a structural
precondition: the mounted detail route with `ticker=ITSA4` + `READY` + `DETAIL_LOADED` is strictly stronger
evidence that the user is inside the transfer domain.

The actual session confirms this path:

```
22:17:53  EVIDENCE_WORKBENCH_ROUTE_MOUNTED
22:18:12  CLIENT_ROUTE_CHANGED  from=…/evidence-gaps?gap=evg_1e14… to=…/transfer-evidence/evg_3e4…
22:18:12  TRANSFER_EVIDENCE_ROUTE_MOUNTED  gap=evg_3e4… (ticker resolved later)
```

No `EVIDENCE_WORKBENCH_FILTER_SELECTED` — the user never touched the filter, and never needed to.

## V. Root Cause — HV02

**`APP_23D_R3B_R3_HOTFIX05_PREVIEW_HANDLER_TRACE_GAP`** — no: the handler emitted correctly.

The proven cause is a **parser/format mismatch in the audit tool**, classified as
`APP_23D_R3B_R3_HOTFIX05_TRACE_SESSION_SELECTION_BUG` in spirit but precisely:

> the HV02 classifier's positional line regex broke when HV04-R1 enriched the trace format.

Exact code (previous revision):

```js
const match = /^(?:ts=(\S+)\s+)?event=([A-Z_]+)\s+trace=(\S+)/.exec(line);
```

HV04-R1 lines are `ts=… event=… session=… build=… fnv=… win=… route=… trace=…`, so the regex never matched →
`parsed = []` → "no click" with a message that asserted a fact the tool could not know.

## W. Root Cause — Navigation Classifier

**`APP_23D_R3B_R3_HOTFIX05_NAVIGATION_CLASSIFIER_SEMANTICS_BUG`** — the classifier required
`EVIDENCE_WORKBENCH_FILTER_SELECTED` before evaluating the detail route, contradicting the actual (and valid) UI
path. Secondary: it also used positional parsing (it happened to work, but the same class of bug was latent).

## X. Fix

| Change | Layer | Financial impact |
|---|---|---|
| `scripts/lib/trace-parse.ts` — key-based parser, all `key=value` tokens, session grouping | audit tooling | none |
| `scripts/lib/preview-trace.ts` — pure preview classifier: session selection with anti-shadowing, server reconciliation, explicit `PREVIEW_EXECUTED_TRACE_INCOMPLETE` (exit 11) | audit tooling | none |
| `scripts/verify-hv02-trace.ts` — thin CLI over the pure classifier; reads rotated + current; prints sessions/files/server evidence | audit tooling | none |
| `scripts/lib/navigation-trace.ts` — shared parser, furthest-progress session selection, **optional** filter, ITSA4 target validation | audit tooling | none |
| `tests/build/trace-classifiers.test.ts` — 16 tests | tests | none |

Wording corrected (`§31`): the CLI now distinguishes *"no click in the available trace"* from *"preview executed but
trace incomplete"*, and never asserts "never clicked" when the server proves otherwise.

No renderer, API, DTO, engine, migration or policy file was touched. **No rebuild/reinstall was required** — the
installed build already produced the evidence.

## Y. Trace Durability Tests

- Full chain (8 events) persists and is re-read by the classifier → exit 0. ✅
- Live proof: the 7,321-byte file contains the attempt written at `22:26:05–09Z` and still contains it minutes
  later, after the app continued polling.
- Trace failure cannot break the preview: writes are fire-and-forget with `catch`; the preview promise path never
  awaits the trace (`§43`).

## Z. Rotation Boundary Tests

A chain split across `client-trace.log.1` (first 4 events) and `client-trace.log` (last 4) is still classified as
validated, proving the reader concatenates oldest-first and does not lose the boundary (`§27`). ✅

## AA. Session Selection Tests

- Newer idle session must not shadow an earlier valid attempt (preview): selects the session with the click. ✅
- Navigation: selects the session with the furthest progress. ✅
- Sessions are listed in the CLI output for auditability.

## AB. Navigation Classifier Tests

- No filter, but detail + preview present → **exit 0** (new). ✅
- Filter present → exit 0. ✅
- Performance missing → `HV05_PERFORMANCE_NOT_OPENED`. ✅
- Workbench missing → `HV04_R1_WORKBENCH_NOT_OPENED`. ✅
- Filter and detail both missing → `HV05_TRANSFER_FILTER_NOT_SELECTED`. ✅
- Wrong target (JHSF3) → `HV05_UNEXPECTED_TARGET` (exit 12). ✅

## AC. HV02 Regression

`tests/build/build-provenance.test.ts` unaffected; `trace-classifiers.test.ts` 16/16; the **real** log now
classifies to `APP_23D_R3B_R3_HV02_AUTHENTICATED_PREVIEW_TRACE_VALIDATED` with exit **0**.

## AD. HV04 Regression

`tests/app/app-23d-r3b-r3-hv04-r1-observability.test.tsx` **17/17** PASS (verdict names preserved for continuity).

## AE. HOTFIX-02 Regression

`app-23d-r3b-r3-hotfix02-evidence-entrypoint.test.tsx` 9/9 PASS.

## AF. HOTFIX-01 Regression

`app-23d-r3b-r3-hotfix01-confirmation-gate.test.tsx` 31/31 PASS.

## AG. BUILD-01 Regression

`build-provenance.test.ts` 19/19 PASS; `--scope=all --require-clean` exit 0.

## AH. Financial Regression

App suite 103/103 (R3B-R1 5, R3B-R2 6, R3 confirmation 4, R3 4, R3A 5, R15 10, HV02 15, HV04-R1 17, HOTFIX-01 31,
HOTFIX-02 9 minus overlaps); UI 11/11; API confirm 3/3; DB persistence 5/5.

## AI. Tax Regression

79 files / **829** tests PASS (`--maxWorkers=4`). No tax file touched.

## AJ. Typecheck

`pnpm typecheck` → **29/29**; standalone `tsc` over the modified scripts → 0 errors.

## AK. Architecture

`dependency-boundaries` → **15/15** PASS.

## AL. API Bundle Comparison

Installed bundle `4ed2850a2b1f0891ef1e66feaaf7799e34ac6fb63563b915753c04fcea8953cf` — **byte-identical** to the
previous build. No backend change, as expected for an observability-only phase (`§41`).

## AM. Pilot Build

**NOT REQUIRED.** Zero product-source changes; the installed `0.4.0+94f0dcc6d399` already contains the
instrumentation and produced the evidence. A rebuild would only churn the artifact and invalidate a valid runtime.

## AN. Provenance

`npx tsx scripts/verify-build-provenance.ts --scope=all --require-clean` → **exit 0**
(workspace, packaged, installer, installed — including `installed.frontendIdentity`).

## AO. Owner Zero-Write Recheck

`r3b-r3a-postwrite-gate.ts` → **exit 2**; 0 reconstructions, 0 lots, 172 transactions, 14 evidence rows, 52 assets,
0 FX, 53 migrations.

## AP. Stable Installer

| Check | Expected | Observed |
|---|---|---|
| size | 44,117,123 B | **44,117,123 B** |
| SHA-256 | `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` | **identical** |

## AQ. Git Status

- `HEAD` = `987dfbe` (fix) → this report committed on top.
- Product source changes: **0**
- Audit tooling + tests: 5 files, +640 / −170
- Historical logs: **untouched** (`§48`).

## AR. Commits

`987dfbe` — `fix(APP-23D-R3B-R3-HOTFIX-05): key-based trace parsing, session selection and optional filter semantics`

This report is committed separately.

## AS. Push

**`NOT_EXECUTED`.**

---

## AT. Human Retest Instructions

No reinstall needed; the current build already proves the chain. For the **next** step (still manual, still not
automated):

1. Open Atlas → **Carteira → Rentabilidade → Ver pendências históricas → ITSA4 → Ver detalhes**.
2. Click **Pré-visualizar reconstrução** once (a fresh attempt is recommended for the record).
3. Stop — **do not** tick the acknowledgement.

Then:

```
npx tsx scripts/verify-hv02-trace.ts          → expect exit 0
npx tsx scripts/r3b-r3a-postwrite-gate.ts     → expect exit 2
```

If a new attempt is made, the classifier will select it (most recent session with an attempt) and report the full
chain including `trace=pv-…`, `status=200` and the server request.

**Human retest status of the previous attempt:** already validated — same build, same session, client 200 + server
200 reconciled (`§37` no longer applies; the trace was complete, not incomplete).

## AU. Final Verdict

> ### `APP_23D_R3B_R3_HOTFIX05_PREVIEW_TRACE_RECONCILIATION_FIXED`
> ### `APP_23D_R3B_R3_HOTFIX05_NAVIGATION_CLASSIFIER_FIXED`
> ### `APP_23D_R3B_R3_HOTFIX05_ZERO_OWNER_WRITE_VALIDATED`
> ### `APP_23D_R3B_R3_HV02_AUTHENTICATED_PREVIEW_TRACE_VALIDATED`
> ### `APP_23D_R3B_R3_HV04_R1_FRONTEND_NAVIGATION_TRACE_VALIDATED`
> ### `APP_23D_R3B_R3_HOTFIX02_EVIDENCE_ENTRYPOINT_VALIDATED`

### Failure verdicts — none triggered

`…TRACE_ROTATION_READ_GAP` (no rotation), `…TRACE_QUEUE_LOSS` (bridge ready 1h before the click),
`…TRACE_WRITE_FAILURE` (all 8 lines persisted), `…PREVIEW_HANDLER_TRACE_GAP` (every stage emitted),
`…FRONTEND_BUILD_MISMATCH` (MATCH), `…TRACE_SESSION_SELECTION_BUG` (present but not the primary cause).

### The honest sentence

> The preview was real, the trace was real, the 200 was real. Only the reader was wrong — and it was wrong in the
> worst possible way: it stated, as fact, something it could not observe.
>
> A telemetry tool that cannot parse its own format must say "I cannot read this", never "it never happened".
> That is now enforced by construction: parsing is key-based, sessions are selected by evidence, and the server log
> is consulted before any absence is asserted.
