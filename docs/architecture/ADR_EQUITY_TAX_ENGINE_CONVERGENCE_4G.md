# ADR — Brazilian Equity Tax Engine Convergence on 4G

Status: **ACCEPTED** (APP-22G-R2)
Date: 2026-11-19 · Product 0.4.0 · Migrations 51 (no schema change)

## Context

Two tax paths existed for Brazilian equity:

- **Path A — canonical monthly liability** (`packages/tax-engine` `liability.ts`, consumed by
  `GetMonthlyTaxLiabilityUseCase`): generic buckets keyed by `(taxAssetCategory, currency)`,
  driven by `TaxRuleSet`. It has no common/day-trade dimension, no institution context, and no
  election lifecycle.
- **Path B — equity engine "4G"** (`equity-production-tax.ts`, `equity-monthly-tax-core.ts`,
  `equity-day-trade.ts`, orchestrated by `equity-monthly-fiscal-replay.service.ts`): the frozen
  day-trade matcher (per asset + day + institution), separate normal/day-trade buckets, separate
  IRRF pools, separate loss balances, monthly exemption restricted to common operations, explicit
  compensation elections, and per-regime rule identity/version with legal provenance.

APP-22G verified the legal rules and stopped before registering a rule in Path A, because Path A
cannot represent them (documented in `docs/fiscal/BRAZILIAN_EQUITY_RULE_SET_2026.md` and
`BRAZILIAN_EQUITY_REGIME_DIMENSION_DECISION.md`).

## Problem

The monthly read model surfaced Path A's `BRAZILIAN_EQUITY` category, which resolved
`MISSING_RULE_SET` and blocked the month — while Path B already computed the correct result. Two
read models disagreed in front of the investor, and the UI blamed cost basis.

## Existing Paths

| Concern | Path A (canonical 4B) | Path B (4G equity) | Target |
|---|---|---|---|
| Classification | category only (`STOCK→BRAZILIAN_EQUITY`) | frozen matcher, per asset/day/**institution** | **4G** |
| Common / day trade | not represented | first-class regimes | **4G** |
| Institution | absent | required, authoritative | **4G** |
| Exemption | `exemptionGrossSalesThreshold` over whole category | month-wide gross sales, **common only**, equality exempt, day trade excluded | **4G** |
| IRRF | one credit per category bucket | `EQUITY_NORMAL_IRRF` / `EQUITY_DAY_TRADE_IRRF`, December terminal rule | **4G** |
| Loss pools | one per (category, currency) | `EQUITY_NORMAL` / `EQUITY_DAY_TRADE`, no cross-offset | **4G** |
| Rule provenance | `TaxRuleSet.source` (FII only) | `BR-EQUITY-NORMAL` / `BR-EQUITY-DAY-TRADE`, version `1.0.0`, `effectiveFrom 2015-09-01`, seeded legal sources | **4G** |
| Validity | effective-dated registry | effective-dated constants in the engine | **4G** |
| Output | `TaxCategoryMonthlyResult` | `EquityCategoryReadModel` per regime | **bridge** |

## Why 4G

- It already implements the verified rules exactly, in one place, with one classification.
- The 6015 composition (`equity-6015-composition.ts`) already treats 4G as authoritative and
  deliberately excludes the foundation `BRAZILIAN_EQUITY` row.
- Reusing it avoids a second tax engine — explicitly forbidden by the phase (§3, §11).

## Rejected Alternatives

1. **Extend Path A with a regime dimension.** Would require bucket regime + institution plumbing
   + the exempt-month election lifecycle, duplicating 4G. Rejected: second engine, double
   classification risk, and an unreachable parity target.
2. **Register a `BRAZILIAN_EQUITY` rule in Path A as-is.** Would tax day trade at 15%, apply the
   R$ 20k exemption to day trade, mix IRRF pools and allow cross-regime loss offset. Rejected as
   legally incorrect.
3. **New parallel registry.** Rejected: one rule source already exists and is provenanced.

## Institution Gap

`EquityExecution.institutionId` is required; day-trade identity is per intermediary (AGENTS §60:
missing institution must block). 4G obtains it from `accounts.institution_id` via
`institutionByAccountId` — the canonical relation, never inferred from ticker or UI strings.
Convergence removes the gap by construction: only 4G classifies.

## Election Gap

In an exempt month a common loss only enters carryforward with an explicit persisted election
(`DECLARE_FOR_CARRYFORWARD` / `DO_NOT_DECLARE`, otherwise `ELECTION_REQUIRED`; IN RFB 1.585/2015
art. 59 §1º). Storage already exists (`tax_compensation_elections`, §58 4G.2A.1a) and 4G consumes
it per competence. Path A has no such concept — another reason it cannot be authoritative.

## Canonical Flow

```
ledger (Transaction[])            ← unchanged, source of truth
  → 4G engine (matcher + equity monthly core + production tax)
  → EquityMonthlyFiscalReadModel (per regime, with ruleId/ruleVersion)
  → bridge: mapEquityRegimesToCategories()   ← copies verbatim, no arithmetic
  → MonthlyTaxLiabilityReadModel.categories  (foundation equity row dropped)
  → API → UI
```

The bridge (`apps/api/src/application/fiscal/equity-regime-category.read-model.ts`) performs **no**
rate, exemption, loss or IRRF computation. FII and all other categories keep the existing path.

## Compatibility

- Additive read-model fields: `regime?: 'COMMON' | 'DAY_TRADE'`, plus `ruleId`/`exemptionStatus`
  on equity rows.
- Category label per regime: `Ações brasileiras — Operações comuns` / `— Day trade`.
- Month totals are aggregated from already-computed per-category nets; a category with no
  activity contributes zero (same rule the 6015 composition uses for FII).
- No API request/response shape removed; no client-supplied values accepted.

## Migration Strategy

No schema migration (51 unchanged). No data backfill. The foundation `BRAZILIAN_EQUITY` row is
filtered out of the read model only; the underlying engine is untouched and remains available for
rollback.

## Risks

1. Month status still reflects canonical category statuses (e.g. a zero-activity FII category can
   keep the month `PARTIAL`). Pre-existing; not introduced here.
2. Equity rows now appear as `COMPLETE` with `ruleSetStatus: 'VERIFIED'` sourced from the engine
   constants — consumers must read `ruleId`/`ruleVersion` for audit, not `TaxRuleSet` registry.
3. If a future regulator changes a rate, the change belongs to the 4G constants + a new rule
   version; the bridge never carries numbers.

## Rollback

Revert the bridge usage in `GetMonthlyTaxLiabilityUseCase.execute()` (two lines) → the previous
read model is restored exactly, with no data migration and no engine change.

## Decision

**`4G_CANONICALIZED`.** Brazilian equity taxation is computed exclusively by the 4G engine; the
canonical monthly read model presents its per-regime results verbatim. No production rule was
registered in the foundation registry, no rate was duplicated, and no second equity calculator
exists.
