# PROJECT ATLAS — APP-24D-R1-HV01-DIAG

# ATTENTION SIGNAL GENERATION DIAGNOSTIC

- **Phase:** `APP-24D-R1-HV01-DIAG`
- **Mode:** Read-only diagnostic. **Zero source changes, zero DB edits.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+8ecd0c68a563`
- **Migration:** **60/60**
- **Executed at:** `2026-11-29T12:45–12:55-03:00`

## Classification

> ### `APP_24D_R1_HV01_DIAG_EXPECTED_NO_SIGNAL`
> ### `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_PENDING`

No qualifying analysis event occurred, so zero signals is the **correct** outcome of the implemented rule. The
human action observed was the **market universe ingestion**, not the Radar analysis refresh. No product defect was
found in the generation path.

---

## A. Executive Summary

The new **Sinais de atenção** panel is empty because **no Radar analysis was executed**:

- `radar_snapshots = 0` (both scopes) — the analysis flow persists snapshots; zero means it never ran;
- `attention_signals = 0`;
- `api.log` has **no** `POST /opportunity-radar/refresh` at all;
- at `12:44:30` the user entered `/radar`; at `12:44:33` the API received
  `POST /api/v1/market-ingestion/refresh` (the **Atualizar universo** button), which only refreshes catalog
  coverage.

The GET `/opportunity-radar` requests (many, 12:53) explain the numbers the user saw (49 analisados, 11 no
ranking, 3 destaques, 6 fora) — they are computed on read and do **not** persist snapshots or generate signals.

The `9+` badge belongs to the **legacy Notification Center** (general Atlas notifications), not to APP-24D.

---

## B. Human Evidence

- Radar shows 49 analyzed / 11 ranked / 3 highlights / 6 outside; 11 cataloged, 10 quoted, 10 eligible.
- The attention panel says “Nenhum sinal no momento.”
- Legacy notification badge shows `9+` (unrelated).

## C. Build Identity

| Artifact | Value |
|---|---|
| buildId | `0.4.0+8ecd0c68a563` (certified hardening build) |
| API bundle | `bf8355d6a5ba7d32fcb9cd473a348821492ed612ce18693bf2b17999d9085b35` |
| frontend source fingerprint | `8f36769354b10f4dc5653e8624b1ed1b1156f9c8c6969ef10351aec3db889308` |
| `/ready` | 200 · 60/60 |

No evidence of a stale install.

## D. Owner DB Baseline

| Measure | Value |
|---|---|
| `radar_snapshots` | **0** |
| `attention_signals` | **0** (unread/seen/dismissed 0) |
| `attention_preferences` | **0** |
| `attention_asset_mutes` | **0** |
| market instruments (cataloged/eligible) | **11 / 10** |
| transactions / reconstruction / lots | **172 / 1 / 3** |

## E. Radar Snapshot State

```
SELECT scope, count(*) FROM radar_snapshots GROUP BY scope;
→ (no rows)
```

There is no OWNED snapshot and no EXTERNAL snapshot. Since snapshot persistence happens only inside the explicit
analysis path, this alone proves the analysis flow was not invoked.

## F. Attention Signal State

No rows; therefore there is nothing for the bell to deliver. This is a **generation precondition** absence, not a
delivery filter issue.

## G. UI Analysis Button Trace

`RadarRoute` header button **Atualizar análise** → `handleRefresh()` → `useOpportunityRadar().refresh()` →
`portfolioApi.refreshOpportunityRadar()` → `POST /api/v1/portfolios/:id/opportunity-radar/refresh`. The binding is
correct.

## H. HTTP Endpoint Trace

`api.log` around the human session:

- `12:44:30` route changed to `/radar` (client trace);
- `12:44:33` `POST /api/v1/market-ingestion/refresh` → 200 (1.8 s) — **Atualizar universo**;
- no `POST …/opportunity-radar/refresh` entry anywhere in the log;
- many `GET …/opportunity-radar` requests (page loads/refetches).

## I. Backend Analysis Flow

`PortfolioOpportunityRadarController.refresh` → `GetOpportunityRadarUseCase.execute({ forceRefresh: true,
persistSnapshot: true })` → `persistSnapshots(portfolioId, userId, result)` → `snapshotRepo.appendMany` +
`AttentionSignalService.buildInputs(...)` + `persist(...)`.

`withExternal(..., true)` → `GetExternalRadarUseCase.execute({ persistSnapshot: true })` →
`snapshotRepository.appendMany` + external signal generation + `EXTERNAL_DISCOVERY` for assets without a previous
snapshot.

Both hooks are present in the installed bundle.

## J. Snapshot Persistence Flow

`persistSnapshots` computes `analyzedAt` (minute precision), loads previous snapshots via
`listRecentByAssets`, appends the new snapshot batch and generates signals. It runs only when `persistSnapshot`
is true (the refresh endpoint).

## K. Attention Generation Flow

For each item: score delta (needs a previous snapshot with the **same modelVersion**), highlight enter/leave
(needs previous confidence), PRIMARY news (from the engine’s effective news events); external items without a
previous snapshot get `EXTERNAL_DISCOVERY`. Fail-open: a generation failure is caught and never breaks the analysis
(the hook logs nothing by design).

## L. External Discovery Rule

Real implementation:

```
if (persistSnapshot && externalItems.length > 0) {
  previous = snapshotRepo.listRecentByAssets(portfolioId, assetIds, analyzedAt)
  for each external item: if (!previous.has(assetId)) → EXTERNAL_DISCOVERY
  dedupKey = `external:<assetId>`
}
```

So the first explicit analysis with eligible external items would emit one discovery per asset — **if that
endpoint were called**.

## M. Eligible External Asset Matrix

10 eligible external instruments (catalog), 0 with a snapshot, 0 with a discovery signal, 0 with a dedup key.
Every one of them would produce `EXTERNAL_DISCOVERY` on the first analysis (not owned, coverage sufficient).

## N. Expected vs Actual Signals

| Scenario | Expected |
|---|---|
| No analysis executed (observed) | **0** — correct |
| First analysis with 10 eligible external | ~10 `EXTERNAL_DISCOVERY` + owned snapshots (score deltas need a second analysis) |
| Second analysis with real change | score/highlight signals if thresholds met |

Actual: 0. Expected given the absence of the event: 0 — classification A.

## O. User/Portfolio Scope

The generation path receives `userId` from the authenticated principal and `portfolioId` from the route; the
controller passes both. Not the cause.

## P. Preferences/Mutes

`attention_preferences = 0` and `attention_asset_mutes = 0` → defaults apply; nothing would be filtered even if
signals existed. Not the cause.

## Q. Delivery Query

The panel lists `GET /api/v1/attention-signals`; with zero rows it correctly renders “Nenhum sinal”. Not a delivery
gap.

## R. Dedup Key Audit

Expected external key `external:<assetId>`; no rows exist. No collision issue is observable. The score and news
keys are unchanged from the certified rules.

## S. Logs

No errors, no caught exceptions around the analysis (it was not called). The only relevant mutation is the
market-universe ingestion at `12:44:33`.

## T. Error Handling

Generation is fail-open (documented): a failure would not break the analysis, but in this case nothing was even
attempted because the analysis endpoint was not invoked.

## U. Migration Constraints

Signal table constraints (type, severity, dedup unique) match the certified schema. No insert was attempted.

## V. Build/Environment Consistency

Build, API bundle and migration state match the certified hardening build. No stale install.

## W. Financial Invariants

Read-only: transactions **172**, reconstruction **1**, lots **3**. Untouched.

## X. Diagnostic Classification

**A — `APP_24D_R1_HV01_DIAG_EXPECTED_NO_SIGNAL`.**

The implemented rule requires an explicit analysis; none occurred. Zero signals is correct behavior.

## Y. Root Cause

The human interaction refreshed the **market universe** (`Atualizar universo`), which is a different action from
the **Radar analysis** (`Atualizar análise`). Both buttons are on the same screen and share the word “Atualizar”,
which caused the wrong action to be taken. There is no defect in the generation path.

## Z. Why Existing Tests Missed It

- The API tests create attention signals **directly** through the repository, so they never exercise the
  `POST /opportunity-radar/refresh → persistSnapshots → buildInputs` chain.
- The pure rule tests validate thresholds, not the wiring.
- The Radar UI tests mock `useOpportunityRadar`, so they never assert that the “Atualizar análise” button calls the
  refresh mutation (and not the universe ingestion).

## AA. Minimal Fix Plan

No code fix is required for correctness. Recommended **UX clarification** (separate phase):
1. rename **Atualizar universo** → **Atualizar cobertura do mercado** and/or move it below the analysis CTA;
2. add a one-line hint in the empty attention panel: “Os sinais são gerados ao executar **Atualizar análise** no
   Radar.”
3. optionally make “Atualizar análise” visually primary on the Radar header.

## AB. Regression Test Plan

1. **API integration test**: with the test DB and a stubbed provider, `POST /opportunity-radar/refresh` must
   persist owned snapshots and emit one `EXTERNAL_DISCOVERY` per eligible external asset; a second refresh must not
   duplicate discovery and must not invent score deltas without a change.
2. **UI test**: render the Radar page and assert the **Atualizar análise** button invokes
   `refreshOpportunityRadar` (the analysis mutation), while the market-universe card button invokes
   `refreshMarketUniverse` — preventing future label/handler confusion.

## AC. Source Changes

**NONE.**

## AD. Git Diff

Documentation only (this report).

## AE. Commits

This report only.

## AF. Push

**`NOT_EXECUTED`.**

---

## AG. Final Verdict

> ### `APP_24D_R1_HV01_DIAG_EXPECTED_NO_SIGNAL`
> ### `APP_24D_R1_HUMAN_SIGNAL_VALIDATION_PENDING`

### Next human action (no fabrication)

1. Open **Radar** → click **Atualizar análise** (not **Atualizar universo**).
2. Expected on the first click: owned snapshots persisted and ~10 `EXTERNAL_DISCOVERY` signals; the bell badge
   becomes > 0.
3. Click **Atualizar análise** a second time later; score/highlight signals appear only with a real change.
4. Then follow the HV01 flow (seen, dismiss, preferences, mute, restart).

### UX observation (not fixed here)

`LEGACY_NOTIFICATION_CENTER_AND_ATTENTION_SIGNALS_COEXIST` — the `9+` badge is the legacy general-notification
center; APP-24D signals are a separate surface. Unifying/clarifying the two is future UX debt (APP-24E-R2 or a
dedicated phase).
