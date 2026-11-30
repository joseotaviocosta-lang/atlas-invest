# PROJECT ATLAS — APP-24E-R2

# BRIEFING PERSONALIZATION

- **Phase:** `APP-24E-R2`
- **Mode:** Feature implementation + tests + migration 61 + pilot build. **Read-only for facts, scores, signals and financial data.**
- **Installed build:** `0.4.0+c5c58cef32f3`
- **Migrations:** **61/61**
- **Captured at:** `2026-11-30T15:00–17:15-03:00`

## Status

> ### `APP_24E_R2_BRIEFING_PERSONALIZATION_IMPLEMENTED`
> ### `APP_24E_R2_DENSITY_PREFERENCES_IMPLEMENTED`
> ### `APP_24E_R2_FOCUS_PREFERENCES_IMPLEMENTED`
> ### `APP_24E_R2_WATCHLIST_PRIORITY_IMPLEMENTED`
> ### `APP_24E_R2_NEWS_PRIORITY_IMPLEMENTED`
> ### `APP_24E_R2_OPTIONAL_SECTION_PREFERENCES_IMPLEMENTED`
> ### `APP_24E_R2_ATTENTION_PREFERENCE_PRECEDENCE_VALIDATED`
> ### `APP_24E_R2_MARKET_SCORE_IMMUTABILITY_VALIDATED`
> ### `APP_24E_R2_ZERO_PROVIDER_CALLS_VALIDATED`
> ### `APP_24E_R2_ZERO_POSITION_CREATION_VALIDATED`
> ### `APP_24E_R2_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24E_R2_READY_FOR_HUMAN_UX_VALIDATION`

The owner can now choose **how** to consume the already-produced intelligence. Facts, scores, signals, portfolio state and financial data are untouched. Human UX validation remains pending.

---

## A. Executive Summary

A preferência do briefing virou uma camada de **apresentação pura**:

- densidade **Compacto / Padrão / Detalhado**;
- foco **Equilibrado / Minha carteira / Descobertas**;
- prioridade de **watchlist**;
- prioridade de **notícias** (equilibrado / carteira / acompanhados);
- blocos opcionais (**Descobertas externas**, **Notícias importantes**, **Acompanhando**);
- seções essenciais sempre visíveis: **Resumo**, **O que mudou**, **Radar — destaques** e **Qualidade dos dados**;
- Settings com card próprio e persistência por usuário;
- defaults idênticos ao Today anterior.

## B. Baseline

Owner DB before the feature session:

- transactions **172**, reconstructions **1**, lots **3**;
- catalog **24** / quoted **15** / eligible **15**;
- snapshots **453**, attention signals **278** (from explicit prior analyses);
- watchlist **0**;
- briefing preferences row **0** (defaults apply);
- migrations **61/61** after the new migration.

## C. Today Current Architecture

`DailyBriefing` already consumes only read models: valuation, Radar (owned + external), news, watchlist, catalog summary and server-filtered attention signals. R2 adds a **preferences read model** and a pure projection on top; no new data engine and no duplicate Radar.

## D. Preference Model

| Field | Values | Default |
|---|---|---|
| density | COMPACT / STANDARD / DETAILED | STANDARD |
| focus | BALANCED / OWNED / DISCOVERY | BALANCED |
| watchlistPriorityEnabled | boolean | true |
| newsPriority | BALANCED / OWNED / WATCHLIST | BALANCED |
| showExternalDiscoveries | boolean | true |
| showImportantNews | boolean | true |
| showWatching | boolean | true |

## E. Density

| Density | changes | highlights | external | news | watching |
|---|---|---|---|---|---|
| Compacto | 3 | 3 | 2 | 4 | 3 |
| Padrão | 5 | 5 | 3 | 7 | all |
| Detalhado | 8 | 8 | 5 | 10 | 10 |

Limits are presentation-only; they never alter the underlying arrays. “Detalhado” is bounded, not a wall of text.

## F. Focus

- **Equilibrado:** highlights → external → news → watching.
- **Minha carteira:** highlights → news → watching → external; owned items rise in highlights/news presentation.
- **Descobertas:** external → highlights → watching → news; external universe may be used for the discovery block.

Focus changes order/priority, never `marketScore`.

## G. Watchlist Priority

When enabled, watchlisted assets rise in the Today presentation of highlights/external (and the watchlist block), while the displayed `marketScore` remains the canonical value. It is not a score boost and never changes eligibility.

## H. News Priority

Reuses the existing `PRIMARY > RELATED` relationships and owned/watch/radar context:

- **Equilibrado:** owned primary > watch primary > radar primary;
- **Priorizar carteira:** owned primary strongest;
- **Priorizar acompanhados:** watch primary strongest.

MENTIONED remains outside the principal briefing. Dedup is preserved by `collapseNewsEvents`.

## I. Optional Sections

Owner may hide:
- Descobertas fora da carteira;
- Notícias importantes;
- Acompanhando.

## J. Required Sections

Never hideable:
- Resumo patrimonial;
- O que mudou (can be compacted, never removed);
- Radar — destaques;
- Qualidade dos dados when there is a real issue.

## K. Personalization Projection

`apps/atlas-app/src/features/briefing/briefing-personalization.ts` is pure and returns:
- `limits`;
- `show`;
- `sectionOrder`;
- `ownedFirst` / `discoveryFirst`;
- `newsPriority`;
- `watchlistPriority`.

It never mutates source data; it returns projections/limits.

## L. Attention Precedence

Order remains:
1. server eligibility/delivery;
2. APP-24D attention preferences/mutes;
3. R2 presentation.

The Today attention list is fetched already filtered server-side. R2 never receives raw/muted signals and cannot resurrect them. The changes helper only concatenates the delivered signals with editorial changes.

## M. MarketScore Integrity

Selectors may reorder by focus/watchlist, but the `marketScore` values, confidence and components are copied unchanged. Tests assert the values before/after sorting. Global Radar ranking remains `marketScore`-based.

## N. News Dedup

`selectBriefingNews` still uses `collapseNewsEvents`, canonical relation and MENTIONED exclusion. Personalization only changes the limit and priority mode; no duplicate news and no MENTIONED in the principal briefing.

## O. Empty States

Existing honest states remain:
- “Nenhuma mudança relevante…”;
- “Nenhum destaque no Radar agora.”;
- “Nenhum ativo externo elegível no momento.”;
- “Nenhuma notícia relevante…”;
- no activity is invented.

## P. Settings UX

New **Briefing** tab in Settings with `BriefingPreferencesCard`:
- density/focus/news priority selects;
- watchlist priority checkbox;
- optional block checkboxes;
- **Salvar preferências**;
- **Restaurar padrão**;
- explicit note: settings change presentation only, not scores/signals/financial data.

## Q. Persistence

New table `briefing_preferences` (one row per user). Missing row → exact defaults, so no backfill and no silent behavior change.

## R. API

- `GET /api/v1/briefing/preferences`
- `PUT /api/v1/briefing/preferences`

Subject comes exclusively from the authenticated principal; the strict Zod body rejects `userId` and unknown fields. `PUT` is idempotent.

## S. Migration

- **Migration 61** `20261130200000_add_briefing_preferences` (additive).
- No reusable generic JSON/preferences store existed; the attention table holds only signal toggles, so a dedicated settings table is justified.
- **Pre-migration backup:**
  - file `backups/atlas_backup_atlas_local_2026-11-30T18-58-12-062Z.sql`
  - size **20,407.86 KB**
  - SHA-256 `7206f3dff394470a0169bf93d34818efc9fd9d10ed473dbbe82b5f24e4427aec`
- Applied to owner DB **5434** and test DB **5433**.
- `/ready` now **61/61**.

## T. Performance

- Today adds exactly **one** preferences GET; all briefing data is already loaded.
- No N+1, no new market/news/provider call.
- Settings save is one upsert.

## U. Tests

- New `tests/app/app-24e-r2-briefing-personalization.test.ts` — **11 tests**: defaults, compact/detailed limits, focus order, required/optional sections, limits, merge dedup, owned/discovery priority, watchlist priority, news priority modes, news dedup/MENTIONED, zero provider, pure-module guard.
- `tests/app/app-24e-daily-briefing.test.tsx` — **10 tests**, including optional block hide and defaults.
- `tests/api/briefing-preferences.test.ts` — **4 tests**: defaults, persistence, idempotency, invalid enum/userId rejection, financial invariants.
- `tests/api/attention-preferences.test.ts` — **10 tests** (precedence/regression).
- R3 screeners/Radar/attention/briefing targeted suites green.
- Settings navigation/maturity — **10 tests** green.

## V. Regressions

- Radar/screeners, URL state, watchlist, news, attention and briefing targeted suites pass.
- R3 screeners unchanged.
- Today default behavior remains the baseline unless preferences are saved.
- Provider and financial invariants unchanged.

## W. Provider Boundary

Opening Today and saving Settings uses only GET/PUT of preferences and already-loaded read models. No `market-ingestion/refresh`, no `opportunity-radar/refresh` from R2.

The owner DB shows **explicit** coverage/analysis actions at 15:49 and 15:54 (catalog 22→24; snapshots 453; signals 278) before the final build. They are separate from R2 and explain the current counts.

## X. Financial Safety

`transactions 172 · reconstructions 1 · lots 3` — unchanged. No ledger, cost basis or tax write.

## Y. Position Safety

No position/holding/opening-position was created by R2. `annual_opening_position_inputs = 0`.

## Z. Snapshot / Attention Safety

R2 creates no snapshots and no attention signals. The current 453/278 counts come from explicit prior analyses, not from the feature.

## AA. Documentary Pending

Preserved: `APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_PENDING_OWNER_AVAILABILITY`.

## AB. Build

| Item | Value |
|---|---|
| Build | **`0.4.0+c5c58cef32f3`** |
| Installer SHA-256 | **`3145d93cca9a7295ddc73ccf817a73f681370d3fb21f2b1ad242a24da7abf22f`** |
| Installer size | 44,707,915 B |
| Stable installer | **intact** `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898` |

## AC. Provenance

`verify-build-provenance --scope=installed` → **PASS** (manifest, API bundle, build, commit, migrations 61, frontend identity, companion).

## AD. Installed Pilot

Installed and opened at `%LOCALAPPDATA%\Atlas`.

- `/ready` **200**
- database connected
- migrations **61/61**
- installed build **`0.4.0+c5c58cef32f3`**
- provenance **PASS**
- stable installer intact

## AE. Human Validation Instructions

1. Abrir **Configurações → Briefing**.
2. Confirmar defaults: Padrão, Equilibrado, watchlist on, notícias equilibradas, todos os blocos visíveis.
3. Selecionar **Compacto**, salvar e abrir **Hoje**; confirmar menos itens.
4. Voltar e selecionar **Detalhado**; confirmar mais contexto sem duplicação.
5. Testar **Minha carteira** e depois **Descobertas**; confirmar a ordem dos blocos.
6. Ativar/desativar **Priorizar acompanhados**; se houver watchlist, confirmar a subida na apresentação (sem mudar score).
7. Testar **Notícias → Priorizar acompanhados**.
8. Ocultar **Descobertas externas**, **Notícias importantes** e **Acompanhando**; confirmar que **O que mudou**, **Radar** e **Qualidade** permanecem.
9. **Restaurar padrão**.
10. Reiniciar o app e confirmar persistência.
11. Confirmar que abrir Hoje/salvar settings não fez `market-ingestion/refresh` nem `opportunity-radar/refresh`.
12. Confirmar financeiro **172 / 1 / 3**.

After validation:
`APP_24E_R2_HUMAN_UX_VALIDATED`.

## AF. Git Diff

- `packages/database/prisma/schema.prisma` + migration 61
- `packages/database/src/repositories/briefing-preference.repository.ts`
- `apps/api/src/application/briefing/*`, `apps/api/src/modules/briefing/*`
- `apps/atlas-app/src/features/briefing/*`
- `apps/atlas-app/src/routes/SettingsRoute.tsx`
- tests cited above
- this report

## AG. Commits

- `ec35630` — `feat(APP-24E-R2): personalized daily briefing presentation with server-backed preferences`
- `c5c58ce` — formatting/registration minimization
- this report (docs only)

## AH. Push

**`NOT_EXECUTED`.**

## AI. Final Verdict

> ### `APP_24E_R2_READY_FOR_HUMAN_UX_VALIDATION`

R2 changes only **order, density, focus and optional block visibility** of the Today briefing. It never changes facts, scores, signals, portfolio state or financial data. Defaults reproduce the previous Today exactly.

## AJ. Recommended Next Phase

After human UX validation:

- **`APP-24B-R4`** — saved screeners/user-defined views;
- **`APP-24D-R2`** — notification UX consolidation, if prioritized;
- **`APP-24C-R2-HV02`** — retry coverage when the provider recovers;
- **`APP-25`** — new product front, if planned.

Do not advance automatically.
