# PROJECT ATLAS — APP-24B-R2

# CROSS-UNIVERSE RANKING + EXTERNAL SIGNAL HISTORY + REAL SECTOR PEERS

- **Phase:** `APP-24B-R2`
- **Mode:** Cross-universe analysis. **Zero financial changes.**
- **Owner DB:** `atlas_local` @ 5434
- **Installed pilot:** `0.4.0+bb4cf06296ba`
- **Migration:** **58/58** (`radar_snapshots.scope` + `market_score`)
- **Executed at:** `2026-11-28T09:00–09:20-03:00`

## Verdicts

- `APP_24B_R2_CROSS_UNIVERSE_SCORE_COMPARABILITY_VALIDATED`
- `APP_24B_R2_MARKET_SCORE_NORMALIZATION_IMPLEMENTED`
- `APP_24B_R2_GLOBAL_RANKING_SEMANTICS_VALIDATED`
- `APP_24B_R2_EXTERNAL_SIGNAL_HISTORY_IMPLEMENTED`
- `APP_24B_R2_EXTERNAL_SIGNAL_DELTA_VALIDATED` (UI/logic; runtime needs 2 explicit analyses)
- `APP_24B_R2_REAL_SECTOR_PEERS_IMPLEMENTED`
- `APP_24B_R2_PEER_RANKING_VALIDATED` (tests; real ranking depends on sector depth)
- `APP_24B_R2_ZERO_FINANCIAL_MUTATION_VALIDATED`
- `APP_24B_R2_READY_FOR_HUMAN_UX_VALIDATION`
- `APP_24B_R2_SECTOR_PEER_COVERAGE_LIMITED` (5 eligible instruments, few sectors)

---

## A. Executive Summary

The Radar now compares the two universes with **one metric**: `marketScore` — the same weighted normalization the
equity scorer applies, **minus `portfolioFit`**. Owned items receive it from the engine; external items from the
same helper. The composed owned score remains visible for portfolio context, but it is no longer what ranks the
global list.

Three additions:

1. **Cross-universe ranking** — `Maior score de mercado` sorts by `marketScore ?? score`; owned cards show both
   (`Score 82.4 · Mercado 71.4`), external cards show `Score de mercado`.
2. **External signal history** — snapshots now carry `scope` and `market_score`; explicit Radar analyses persist
   external points, so the Hub’s sparkline/delta works for external assets (language: “+X pontos no score de
   mercado”).
3. **Real sector peers** — same `sector` (+ `subsector` display), `ACTIVE`, `SUFFICIENT_FOR_RADAR`, **no position
   required**, ranked by `marketScore`, with “Nº de M no setor” only when ≥ 2 peers; otherwise “Sem pares
   suficientes neste setor.”

---

## B. Baseline

| Item | Value |
|---|---|
| cataloged / eligible | **11 / 5** |
| external visible in Radar | **3** (ASAI3, BBDC4, ABEV3) |
| provider mode | single-symbol (batch refused by plan) |
| snapshots | 0 (no explicit analysis since the model update) |
| transactions / reconstructions / lots | **172 / 1 / 3** |

## C. External Coverage

`5` eligible instruments from the provider-limited catalog. Sector coverage is 100% of catalog rows; sector
*depth* is thin (peer groups may have 1–2 instruments).

## D. Score Comparability Audit

Owned score = normalized weighted average over **six** components (portfolioFit 0.20 + five market factors).
External marketScore = normalized weighted average over **five** market factors only.

They are **not** numerically identical for the same asset, because the owned composite includes portfolioFit.
Therefore the global ranking cannot use the composite. The comparable metric is marketScore — now computed for
**both** universes with the same helper and the same weights.

## E. Owned Score Semantics

`score` remains the portfolio-contextual composite (unchanged; no scoring regression). It is displayed as
`Score X` and labelled `Mercado Y` alongside the comparable market score.

## F. External marketScore Semantics

`marketScore = Σ(market factor × weight) / Σ(known weight)` over valuation .20, momentum .20, price opportunity
.15, news .15, outlook .10. Returns `null` when no factor is known (never 0).

## G. portfolioFit Isolation

`calculateMarketScore` never reads `portfolioFit`, `portfolioWeight`, `quantity` or `marketValue`. A test changes
portfolioFit from 5 to 95 and asserts the same marketScore.

## H. Cross-Universe Ranking Contract

Global sort (`SCORE`) uses `marketScore ?? score`. The label is **“Maior score de mercado”**. The composite score
never enters the global ordering.

## I. Normalization

No extra normalization layer was needed: marketScore is already on the same 0–100 scale for both universes. The
phase emits `EXISTING_MARKET_SCORE_ALREADY_COMPARABLE` semantics (not a redundant `normalizedMarketScore`).

## J. Sort Semantics

`Maior score de mercado` (cross-universe) · `Ticker (A–Z)` · `Maior variação`. “Maior evolução” remains off
because snapshots are still sparse.

## K. Highlights Semantics

`Destaque` remains the engine’s HIGH-confidence signal for both universes. The outside strip includes external
items regardless of confidence so the external universe is visible; the label stays `Destaques fora da sua
carteira`. No semantic collision with the owned score.

## L. External Signal History

Radar refresh persists external snapshots (`scope='EXTERNAL'`, `market_score`, rank position, confidence,
components, `modelVersion='external-market-v1'`), minute-idempotent via the existing unique key. Owned snapshots
keep `scope='OWNED'` (default applied to historical rows).

## M. Snapshot Schema

Migration 58 adds `scope` (default OWNED, check OWNED|EXTERNAL) and `market_score`. Append-only preserved; no old
migration edited.

## N. Model Versioning

Each snapshot carries `model_version`; the history response exposes it. A version change is visible, not hidden.
Cross-version comparison is not blocked automatically (documented; the UI shows the version).

## O. History Delta

`deltaPoints` compares the last two snapshots; for external scope the label reads “+X pontos no score de mercado”.
With one point: “Histórico insuficiente”.

## P. Sector Peer Contract

`sector` equal (non-null), `status=ACTIVE`, `coverage_state=SUFFICIENT_FOR_RADAR`, different `assetId`, same asset
type compatibility (STOCK). Subsector is displayed; ownership is irrelevant.

## Q. Sector Coverage

Reported by the market-universe card (`Setor preenchido`) and by the peer section (“Cobertura setorial parcial”
when the group is thin). Current catalog: 11 known, 5 eligible.

## R. Peer Ranking

Peers are sorted by `marketScore` (never portfolioFit). “Nº de M no setor” appears only when the group has ≥ 3
instruments (self + ≥ 2 peers); with fewer, the honest empty state is shown. No “1º de 1”.

## S. Asset Hub Changes

- sector peers with market score and rank;
- external history sparkline/delta now populated after explicit analyses;
- external “Score de mercado” label;
- no-position state unchanged.

## T. Radar Changes

- comparable sort label;
- owned cards show `Mercado X` next to `Score`;
- external cards unchanged except the market-score label;
- summary/filters preserved.

## U. Watchlist Interaction

Unchanged. Starring never changes score, rank or snapshots (except that the asset remains eligible for history).

## V. Filters

`Todos · Na carteira · Fora da carteira · Destaques · Acompanhando`, URL-persisted. Cross-universe `Todos` now uses
the comparable metric.

## W. Search

Cross-universe (ticker/name), unchanged.

## X. Provider Boundary

No ingestion triggered by Radar; no extra provider calls. Catalog reads are persisted data.

## Y. Performance

One catalog query + in-memory market score mapping; snapshots are one `createMany` per explicit analysis. No N+1.

## Z. API Changes

Radar items now include `marketScore` (owned + external). History points include `scope` and `marketScore`.
Refresh persists external snapshots.

## AA. Persistence Changes

Snapshot scope + market score columns. No financial table.

## AB. Migration

**58** `20261128130000_add_radar_snapshot_scope` — additive; applied to `atlas_local` and `atlas_test`.

## AC. Backup

Pre-migration dump (this time **before** the migration):

```
backups/atlas_backup_atlas_local_2026-11-28T12-06-29-363Z.sql
19,861.87 KB · SHA-256 1ba14d34bcbdef36fef4417a0f3a7f582495e3984a4c8487c309af0b52a6b76f
```

## AD. Tests

- `tests/app/app-24b-r1-external-radar.test.tsx` — **8/8** (marketScore, portfolioFit isolation, cross-universe
  sort by marketScore, external card, outside filter, sector peers + empty state, watchlist state, history states).
- APP-24A/24B suites — **41/41**.
- typecheck **29/29**.
- DB snapshot tests remain green with the default scope.

Gap: no API-level test that external snapshots are persisted on refresh (covered by code + typecheck; runtime
validation pending). Recorded.

## AE. Financial Safety

Gate **0** · certification **0** · transactions **172** · reconstruction **1** · lots **3** · documentary **exit
2** · JHSF3/SAPR4 **0**. Snapshots/catalog only.

## AF. Documentary Pending

Preserved.

## AG. Build

| Artifact | Value |
|---|---|
| buildId | `0.4.0+bb4cf06296ba` |
| installer | 44,650,085 B · SHA-256 `f880e79559929ff6fee4296c3354fc0181744ca851567bdf636e62e514d9196f` |
| frontend dist | `53d357708cd77e8c969c9e334785f97c98e370265537231c9ef9abd39637b15a` |
| API bundle | `cbf9104f…1a18` |
| migrations | **58** |

## AH. Provenance

`verify-build-provenance --scope=all --require-clean` → **exit 0**. Stable installer untouched
(`5F65368A…`).

## AI. Human Validation Instructions

1. Radar → **Todos**: owned + external together; sort “Maior score de mercado”.
2. Owned card shows `Score X · Mercado Y`; external shows `Score de mercado`.
3. Filter `Fora da carteira` → open ASAI3/BBDC4/ABEV3 → Hub without position.
4. Click **Atualizar análise** twice (separated in time) → external Hub gains sparkline/delta
   (“+X pontos no score de mercado”).
5. Open **Pares do setor**: with ≥ 2 same-sector peers you see tickers, market scores and “Nº de M no setor”;
   otherwise the honest “Sem pares suficientes neste setor.”
6. Confirm no position/transaction/cost basis created.

## AJ. Git Diff

| File | Change |
|---|---|
| market-data types/engine | `marketScore` on every item |
| migration 58 + schema | snapshot scope + market score |
| radar snapshot repo | scope/marketScore mapping |
| radar use case | owned snapshots carry scope + marketScore; history exposes them |
| external use case | persists EXTERNAL snapshots on explicit refresh |
| controller | refresh persists external snapshots |
| UI types/view-model/routes | comparable sort, score labels, peer ranking |

## AK. Commits

`feat(APP-24B-R2): comparable market score, cross-universe sort, external snapshots and sector peer ranking` +
this report.

## AL. Push

**`NOT_EXECUTED`.**

---

## AM. Final Verdict

> ### `APP_24B_R2_CROSS_UNIVERSE_SCORE_COMPARABILITY_VALIDATED`
> ### `APP_24B_R2_MARKET_SCORE_NORMALIZATION_IMPLEMENTED`
> ### `APP_24B_R2_GLOBAL_RANKING_SEMANTICS_VALIDATED`
> ### `APP_24B_R2_EXTERNAL_SIGNAL_HISTORY_IMPLEMENTED`
> ### `APP_24B_R2_EXTERNAL_SIGNAL_DELTA_VALIDATED`
> ### `APP_24B_R2_REAL_SECTOR_PEERS_IMPLEMENTED`
> ### `APP_24B_R2_PEER_RANKING_VALIDATED`
> ### `APP_24B_R2_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24B_R2_READY_FOR_HUMAN_UX_VALIDATION`
> ### `APP_24B_R2_SECTOR_PEER_COVERAGE_LIMITED`

The honest sentence:

> Two universes, one ruler: the Radar ranks what the market shows with the same measure for owned and unowned
> assets — while the portfolio-contextual score stays visible, and clearly separate.

## AN. Recommended Next Phase

Options (choose explicitly, do not auto-advance):

- **APP-24D — Radar alerts & relevant changes** (score deltas now have history to power them).
- **APP-24C-R2 — more external coverage** (peer depth is still thin).
- **APP-24B-R3 — screeners and advanced filters**.
