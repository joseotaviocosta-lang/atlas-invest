# PROJECT ATLAS — APP-24B-R3-HOTFIX-01

# PRESET ACTIVE-STATE SYNCHRONIZATION

- **Phase:** `APP-24B-R3-HOTFIX-01`
- **Mode:** Production frontend fix + tests + new pilot build. **No API, URL, score, provider or financial changes.**
- **Installed build:** `0.4.0+4bda104ce713`
- **Migrations:** **60/60**
- **Captured at:** `2026-11-30T15:00–15:35-03:00`

## Status

> ### `APP_24B_R3_PRESET_ACTIVE_STATE_SYNCHRONIZED`
> ### `APP_24B_R3_PRESET_ACTIVE_STATE_TESTED`
> ### `APP_24B_R3_MULTI_PRESET_ACTIVE_STATE_VALIDATED`
> ### `APP_24B_R3_URL_PRESET_REHYDRATION_VALIDATED`
> ### `APP_24B_R3_ZERO_PROVIDER_CALLS_RECERTIFIED`
> ### `APP_24B_R3_ZERO_POSITION_CREATION_RECERTIFIED`
> ### `APP_24B_R3_ZERO_FINANCIAL_MUTATION_RECERTIFIED`
> ### `APP_24B_R3_HOTFIX01_READY_FOR_HUMAN_VALIDATION`

The bug is fixed. The **human chip check** and the **human URL refresh** remain pending — they cannot be automated.

---

## A. Executive Summary

The active chip was calculated by **exact full-state equality** against the preset's default state. Adding `sector=Finance` or `minScore=80` changed the full state, so the chip lost its highlight even though `scope=UNOWNED` was still true.

The fix separates the **essential criterion** of each preset from the exact state. Advanced filters now refine a preset without erasing its active visual state.

## B. Human Bug Evidence

Observed by the owner:

1. click **Fora da carteira** → scope `UNOWNED`;
2. add **Setor = Finance** and **Score ≥ 80**;
3. dropdown remains `Fora da carteira`; results remain external only;
4. but the chip `Fora da carteira` is no longer highlighted.

Classification: `APP_24B_R3_PRESET_ACTIVE_STATE_VISUAL_DESYNC` — not a filter state loss.

## C. Root Cause

The old helper computed:

```ts
candidate = { ...DEFAULT_SCREENER_STATE, ...preset.patch }
active = candidate.scope === state.scope
      && candidate.sort === state.sort
      && candidate.sector === state.sector
      && ... // every field
```

With `sector=Finance` or `minScore=80`, the candidate (default sector/empty score) no longer matched, so the chip returned inactive. A non-empty search also forced `null`.

## D. Existing Preset Model

Presets remain only combinations of existing filters/sorts:
- `TOP_SCORE` → `sort=MARKET_SCORE_DESC`;
- `MOMENTUM` → `sort=MOMENTUM_DESC`;
- `RECENT_CHANGE` → `recent=WITH_HISTORY` + `sort=RECENT_CHANGE_DESC`;
- `WATCHING` → `scope=WATCHING`;
- `EXTERNAL` → `scope=UNOWNED`.

No new engine, filter or URL parameter.

## E. Active-State Semantics

New pure helpers in `screener-model.ts`:

```ts
isPresetActive(id, state): boolean
getActivePresetIds(state): ScreenerPresetId[]
```

No component duplicates the criteria.

## F. Fora da Carteira

Active while `scope === 'UNOWNED'`, regardless of sector/confidence/minScore/freshness/recent/peers/highlight/query.

## G. Acompanhando

Active while `scope === 'WATCHING'`, regardless of compatible advanced filters.

## H. Momentum

Active while `sort === 'MOMENTUM_DESC'`, regardless of advanced filters.

## I. Maior Score

Active while `sort === 'MARKET_SCORE_DESC'` (canonical default).

## J. Mudanças Recentes

Essential criterion: `recentChange !== 'ALL'` **or** `sort === 'RECENT_CHANGE_DESC'`. The chip survives a different sort while the recent filter remains active.

## K. Multi-Preset Active State

Chips are independent dimensions, not radio buttons:

- `scope=UNOWNED` + default sort → **Fora da carteira + Maior score** active;
- `scope=UNOWNED` + `sort=MOMENTUM_DESC` → **Fora da carteira + Momentum** active;
- `scope=WATCHING` + default sort → **Acompanhando + Maior score** active;
- `recent=UP` + `sort=MOMENTUM_DESC` → **Mudanças recentes + Momentum** active.

This reflects the real state; incompatible dimensions are never both active (e.g., UNOWNED and WATCHING cannot coexist).

## L. Reset

`Limpar filtros` writes the default state; only the default `Maior score` criterion remains active; query params are empty.

## M. URL Hydration

`parseScreenerState` + `getActivePresetIds` reconstruct the chips:

- `?scope=UNOWNED&sector=Finance&minScore=80` → External active (+ Maior score, since sort is default);
- `?sort=MOMENTUM_DESC&sector=Finance` → Momentum active, sector preserved;
- URL params are unchanged by the hotfix.

## N. Implementation

- `activePresetId` (exact-state helper) removed.
- `isPresetActive` / `getActivePresetIds` added.
- `RadarRoute` uses a `Set` of active IDs and applies `variant="primary"` to every active chip.
- Preset click behavior unchanged (`applyScreenerPreset`).
- No API, filter logic, scoring or query-param changes.

## O. Tests

New `tests/app/app-24b-r3-preset-active-state.test.ts` — **12 tests**:

1. UNOWNED + sector → External active;
2. UNOWNED + minScore → External active;
3. UNOWNED + multiple filters → External active;
4. WATCHING + advanced → Acompanhando active;
5. Momentum + sector → Momentum active;
6. Momentum + UNOWNED → both active;
7. MARKET_SCORE + advanced → Maior score active;
8. recent semantics (UP / INSUFFICIENT / sort-only / ALL);
9. reset → only default Maior score; empty params;
10. URL hydration → External active;
11. Momentum URL hydration → Momentum active;
12. zero provider calls (spy `fetch`).

Existing `app-24b-r3-advanced-screeners.test.ts` updated to the semantic helpers; **11/11** green.

## P. Regressions

- new preset suite **12/12**;
- R3 screeners **11/11**;
- Radar/news relevance **16/16**;
- daily briefing + attention rules **17/17**;
- app TypeScript **PASS**;
- frontend production build **PASS**.

The old Asset Hub harness without `QueryClientProvider` remains known test debt; not expanded here.

## Q. Provider Boundary

The active-state computation is pure. Tests spy on `fetch` and observe **0 calls**. Opening/filtering/sorting the Radar still only performs normal GETs; the hotfix does not add any network call.

## R. Catalog / Snapshot / Attention Safety

- catalog **22 / 15 / 15** (unchanged by the hotfix);
- snapshots **400** (last 08:39);
- attention signals **264** (last 08:39);
- no snapshot/signal created by the hotfix.

## S. Financial Safety

`transactions 172 · reconstructions 1 · lots 3` — unchanged. No transaction, position or opening-position write.

## T. Build

| Item | Value |
|---|---|
| Build | **`0.4.0+4bda104ce713`** |
| Installer SHA-256 | **`1e1c16db4b0c58e0656446f69821c5cb6279f2f336727cfeed265383883a9815`** |
| Installer size | 44,669,876 B |
| Stable installer | **intact** `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` |

## U. Installed Pilot

Installed and opened at `%LOCALAPPDATA%\Atlas`.

- `/ready` **200**
- database connected
- migrations **60/60**
- runtime build **`0.4.0+4bda104ce713`**
- installed provenance **PASS**
- stable installer intact

## V. Human Validation Instructions

1. Open **Radar**.
2. Click **Fora da carteira**.
3. Add **Setor = Finance** and **Score mínimo ≥ 80**.
4. Confirm the **Fora da carteira** chip remains highlighted.
5. Click **Momentum**; confirm **Momentum** is highlighted (and Fora da carteira remains active if scope is still UNOWNED).
6. Apply **Fora da carteira + Finance + ≥80 + Preço relativo/Momentum**, copy the URL, perform a real page refresh.
7. Confirm the filters, chips and results are reconstructed; no `market-ingestion/refresh` or `opportunity-radar/refresh`.
8. Click **Limpar filtros**; confirm the default state.

Expected human verdicts after the checks:
`APP_24B_R3_PRESET_ACTIVE_STATE_HUMAN_VALIDATED`
`APP_24B_R3_URL_FILTER_STATE_HUMAN_VALIDATED`
`APP_24B_R3_HUMAN_UX_VALIDATED`
`APP_24B_R3_COMPLETE`

## W. Git Diff

- `apps/atlas-app/src/features/assets/screener-model.ts`
- `apps/atlas-app/src/routes/RadarRoute.tsx`
- `tests/app/app-24b-r3-preset-active-state.test.ts`
- `tests/app/app-24b-r3-advanced-screeners.test.ts`
- this report

No API, database, schema or migration changes.

## X. Commits

- `4bda104` — `fix(APP-24B-R3-HOTFIX-01): semantic preset active state survives advanced filters`
- this report (docs only)

## Y. Push

**`NOT_EXECUTED`.**

---

## Z. Final Verdict

> ### `APP_24B_R3_HOTFIX01_READY_FOR_HUMAN_VALIDATION`

The technical desync is fixed and covered by 12 focused tests. The remaining human checks are the chip highlight with advanced filters and the real page refresh. Once those pass:

`APP_24B_R3_PRESET_ACTIVE_STATE_HUMAN_VALIDATED`
`APP_24B_R3_URL_FILTER_STATE_HUMAN_VALIDATED`
`APP_24B_R3_HUMAN_UX_VALIDATED`
`APP_24B_R3_COMPLETE`

UX remains **B — FUNCTIONAL_BUT_DENSE** with `APP_24B_R3_UX_DENSITY_DEBT_ACCEPTED`.

Next phase after closure: **`APP-24E-R2 — BRIEFING PERSONALIZATION`**. No automatic advance.
