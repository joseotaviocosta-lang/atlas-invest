# APP-22G-R1 — Regime dimension: feasibility audit & blocking decision

Status: **BLOCKED — design decision required before implementation**
Verdict: `APP_22G_R1_MATCHER_GAP_BLOCKED`
Date: 2026-11-19 · Product 0.4.0 · 51 migrations · no schema change

This document records what was audited, what is already supported, and the two precise
gaps that make a "just add the regime dimension" implementation unsafe right now.

---

## 1. What is already supported (no gap)

| Requirement | Finding | Evidence |
|---|---|---|
| IRRF classified by regime in storage | **Supported.** `tax_withholding_input_records.withholding_category` already distinguishes `EQUITY_NORMAL` / `EQUITY_DAY_TRADE` (4G.2B.0) | `schema.prisma` `TaxWithholdingInputRecord`; AGENTS §64 |
| Fiscal loss balances persisted per regime | **Not persisted at all** — losses are replay-derived per request (`replayMonthlyTaxLiability` replays competences in memory). Adding a regime dimension is an engine change, not a migration | `get-monthly-tax-liability.use-case.ts` `computeFromContext`; `liability.ts` |
| `tax_carry_forward_entries` | Different concept (minimum-DARF carry-forward), unrelated to fiscal losses | `schema.prisma` model comment (ADR-279) |
| Frozen day-trade matcher exists | `classifyEquityTradesForTax(executions)` → legs with `classification`, `quantity`, `grossAmount` | `packages/tax-engine/src/equity-day-trade.ts` |
| Per-leg cost allocation rule exists | Proportional to quantity over `canonicalRealized.costBasisRemoved`, fail-closed on unknown cost | `equity-monthly-fiscal-replay.service.ts` `buildSellLegs` (~446–488) |
| Equity production knowledge exists | `BR-EQUITY-NORMAL` / `BR-EQUITY-DAY-TRADE`, 15/20, IRRF 0,005/1, separate pools/buckets, `effectiveFrom 2015-09-01`, sourced | `packages/tax-engine/src/equity-production-tax.ts` |

**Conclusion:** there is **no schema gap** (`APP_22G_R1_SCHEMA_GAP_BLOCKED` does not apply) and no
lack of fiscal knowledge. The blockers are the two below.

## 2. Gap A — the matcher needs `institutionId`, the canonical projection has no such dimension

`EquityExecution.institutionId` is **required** by the frozen matcher, and day-trade identity is
defined per intermediary (AGENTS §60: same asset + same day + **same institution**; missing
institution must block). `projectFiscalEvents` (the function that builds the canonical
`FiscalEvent[]` consumed by `calculateMonthlyTaxLiability`) receives only `transactions`; it has
no institution data.

Consequence: to label events with a regime in the canonical path, the projection must gain an
`institutionByAccountId` input plumbed from the API use case, and must **fail closed**
(quality issue) whenever the institution is unknown for an equity SELL. Without that, any
day-trade classification in the canonical path would be a heuristic — forbidden by §9/§11.

## 3. Gap B — election semantics exist in 4G and do not exist in the canonical engine

In an **exempt month** (gross sales ≤ R$ 20.000,00), the 4G engine does **not** silently
carry a normal loss forward: it requires an explicit persisted election
(`DECLARE_FOR_CARRYFORWARD` / `DO_NOT_DECLARE`) and otherwise reports `ELECTION_REQUIRED`
(IN RFB 1.585/2015 art. 59 §1º; AGENTS §60).

`liability.ts` has no election concept: it always adds a generated loss to the closing balance.
Therefore, for exempt months with a normal loss, the canonical engine would produce a
**materially different carry-forward** than the 4G engine and than the law.

§51/§55 require **three-way parity** (official-rule oracle = `equity-production-tax` = canonical
engine) before enabling production. With Gap B, parity is unreachable without modelling the
election lifecycle inside the canonical engine — which is not a "dimension", it is a new fiscal
subsystem.

## 4. Why implementing anyway was rejected

Two candidate designs exist, both architecture-level, neither safe to improvise:

**Option 1 — extend the canonical engine** (regime bucket + elections + institution plumbing).
Touches `liability.ts`, `liability-types.ts`, `rules.ts`, `projection.ts`, the API use case,
read model and UI, and duplicates the election/leg-splitting logic that already exists in 4G —
directly contradicting this phase's §3 ("não criar segundo motor tributário") and §11 ("uma
única classificação").

**Option 2 — converge: canonical equity category delegated to the 4G engine** (single
classification, single engine, no duplicated rules). This is the architecturally correct path,
but it changes what the API's `categories` block *means* for `BRAZILIAN_EQUITY` and interacts
with `totalTaxDue` aggregation (6015 composition), so it needs an explicit product/architecture
decision and its own parity proof.

Choosing between them is a product decision with tax-consequence surface. Doing it silently
inside a "add a field" task would be exactly the failure mode this phase was created to avoid.

## 5. Recommended next phase (unblocks PILOT-009)

1. **Decide Option 2** (recommended): the 4G equity engine is the single authority for
   `BRAZILIAN_EQUITY`; the canonical monthly read model sources that category from the 4G read
   (per regime), keeping FII untouched.
2. If Option 1 is preferred instead: add regime to the bucket key **and** institution plumbing
   **and** the exempt-month election lifecycle, behind a dedicated ADR, with the §78 fixture
   matrix and three-way parity before any UI exposure.
3. Register the rules only after the chosen design proves parity — never before.
4. Remove `MISSING_RULE_SET` only for competences where the chosen design computes.

## 6. Guarantees preserved in this phase

No product code changed, no rule registered, no migration (51), ledger/evidence/loss balances
untouched, `MISSING_RULE_SET` still fail-closed. Real 10/2026 was only read (3 equity SELLs on
07–08/10, 9 FII BUYs, **zero day trades**), confirming that a "works this month" rule would be
correct by accident, not by construction.
