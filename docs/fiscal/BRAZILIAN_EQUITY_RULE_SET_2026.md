# Brazilian Equity (Ações) — Rule-Set Verification 2026 (APP-22G / PILOT-009)

Status: **BLOCKED — rule NOT registered**

Reason: the canonical monthly liability engine (`@atlas/tax-engine` `liability.ts`, used by
`GetMonthlyTaxLiabilityUseCase`) has **no common/day-trade dimension**. Registering a
`BRAZILIAN_EQUITY` rule there would produce legally incorrect tax for any month containing a
day trade. Per APP-22G §14/§80 the phase stops before registering the rule.

- Product: `0.4.0` (personal pilot) · Migrations: `51` · App version ≠ rule version
- Jurisdiction: `BR` · Competence analysed: `2026-10`
- Verified: 2026-11-19

---

## 1. Sources consulted (official first)

| # | Source | Used for |
|---|---|---|
| S1 | Receita Federal — *Bolsa de Valores* (gov.br/receitafederal/…/renda-variavel/bolsa-de-valores-1) | 15% common / 20% day trade; day-trade definition; IRRF is an anticipation; deductibility of brokerage/emoluments |
| S2 | Receita Federal — *Demonstrativo de Apuração de Ganhos* | Monthly, per-month, separate computation; monthly exemption when total sales **≤ R$ 20.000,00** |
| S3 | Receita Federal — *Manual MIR / Rendimentos do Capital* (rev. 2026-03) | Exemption applies to **market à vista de ações**, "para o conjunto de ações"; explicitly excludes **day trade**, ETF de índice, resgates de fundos, exercício de opções, termo; Renda Variável is filed in separate modalities: **Operações Comuns**, **Day-Trade**, **FII/FIAGRO**, with **separate IRRF** |
| S4 | Receita Federal — *Retenções* (rev. 2025-11-19) | IRRF **1% day trade** on the day's net result; IRRF **0,005% common** on the sale value; day-trade IRRF offset only up to December of the same calendar year; common IRRF deduct/offset + annual adjustment |
| S5 | IN RFB nº 1.585/2015 (DOU 02/09/2015, p. 37 — LexML urn `…:instrucao.normativa:2015-08-31;1585`) | Art. 56 §3º (expenses), 57 (15%), 59 (R$ 20k exemption), 63 (0,005%), 65 (day trade 20%, IRRF 1%, §8º–§9º offset window) |
| S6 | Lei nº 11.033/2004, art. 2º (base legal das alíquotas e do IRRF) | Legal foundation cited by S1/S3/S5 |

Secondary sources were consulted only to cross-check wording and were **not** used as authority.

## 2. Rules verified (for competence 2026-10)

| Rule | Value | Device | Effective from |
|---|---|---|---|
| Common operations — rate | **15%** on the monthly net gain | Lei 11.033/2004 art. 2º, II; IN 1.585/2015 art. 57 | 2015-09-01 |
| Day trade — rate | **20%** on the monthly net gain | Lei 11.033/2004 art. 2º, I; IN 1.585/2015 art. 65 | 2015-09-01 |
| Monthly exemption | Gross sales of **ações à vista** in the month **≤ R$ 20.000,00** → gain exempt | IN 1.585/2015 art. 59; S2/S3 | 2015-09-01 |
| Exemption scope | Excludes **day trade**, ETF de índice, resgates de fundos, exercício de opções, termo | S3 (Manual MIR 2026) | — |
| Exemption base | **Total monthly sales (gross alienações)**, not profit, not net-of-fees, per asset class set ("conjunto de ações") | S2/S3 | — |
| IRRF common | **0,005%** on the sale value; anticipation, deductible/compensable | IN 1.585/2015 art. 63; S4 | 2015-09-01 |
| IRRF day trade | **1%** on the day's net result; offset only **until December** of the same year | IN 1.585/2015 art. 65 §§8º–9º; S4 | 2015-09-01 |
| Loss compensation | Common losses ↔ common gains; day-trade losses ↔ day-trade gains only; no cross-category | IN 1.585/2015 art. 64/65; S3 (separate modalities) | 2015-09-01 |
| Payment code | **DARF 6015** (ganhos líquidos em renda variável — PF) | S2/S3/S4 | — |
| Deadline | Last **business day** of the month following the gain | S1/S4 | — |
| FII isolation | FII is a distinct regime (own rate/pool); never merged with ações | S3 ("Operações com FII/FIAGRO" modality) | — |

Effective period for `2026-10`: covered — no superseding rule published for the period
(all devices above are in force and no later revoking norm was identified during verification).

## 3. What the Atlas already has (verified in code)

`packages/tax-engine/src/equity-production-tax.ts` (+ `equity-monthly-tax-core.ts`) already
implements the **correct** equity semantics, with sourced provenance:

- `EQUITY_TAX_RULE_IDS`: `BR-EQUITY-NORMAL`, `BR-EQUITY-DAY-TRADE`
- `EQUITY_TAX_RULE_VERSION = '1.0.0'`, `EQUITY_TAX_RULE_EFFECTIVE_FROM = '2015-09-01'`
- rates `15` / `20`; IRRF `0.005` / `1`; separate IRRF pools `EQUITY_NORMAL_IRRF` /
  `EQUITY_DAY_TRADE_IRRF`; separate loss buckets `EQUITY_NORMAL` / `EQUITY_DAY_TRADE`
- monthly exemption evaluated on **month-wide gross sales** of eligible equity, never on
  day trade

This module is the authority consumed by the **4G equity read model** (`equity.normal` /
`equity.dayTrade`), which for 2026-10 reports `COMPLETE` with the realised result.

## 4. The blocking gap (why no rule was registered)

The canonical monthly liability path buckets fiscal events by **`(taxAssetCategory, currency)`**
only (`liability.ts` `bucketKey`), and `STOCK` maps to a single `BRAZILIAN_EQUITY` category
(`asset-classification.ts`). Consequences if a `BRAZILIAN_EQUITY` rule were registered today:

| Dimension | Engine behaviour | Legal requirement | Result |
|---|---|---|---|
| Rate | one `components.ratePercentage` per bucket | 15% common **and** 20% day trade | day-trade gains taxed at 15% |
| Exemption | `exemptionGrossSalesThreshold` applied to whole-category `bucket.grossSales` | exemption never applies to day trade | day-trade sales wrongly exempted |
| IRRF | single `withholdingByKey` credit per bucket | 0,005% common vs 1% day trade, separate pools, day-trade window ends in December | credits mixed |
| Losses | one opening/closing balance per `(category,currency)` | normal and day-trade pools isolated | cross-compensation possible |

Evidence (file:line): `packages/tax-engine/src/liability.ts` — `bucketKey` (~line 59),
exemption (~221–233), rate (~281), withholding (~296–306); `asset-classification.ts`
`STOCK → BRAZILIAN_EQUITY`.

This matches APP-22G §14 ("se não separar corretamente: STOP") and §80.

## 5. What unblocks this phase (future, explicit)

1. Add a **regime dimension** to the canonical path (e.g. bucket `(category, operationKind,
   currency)` with `COMMON | DAY_TRADE`), fed by the already-frozen day-trade matcher
   (`classifyEquityTradesForTax`), without changing legal values.
2. Model **per-regime** exemption scope (equity common only), **per-regime** IRRF pools, and
   **per-regime** loss balances in `liability.ts`.
3. Register `BR-EQUITY` rule set(s) in `PRODUCTION_TAX_RULE_REGISTRY` carrying `ratePercentage`,
   `exemptionGrossSalesThreshold`, `withholding.ratePercentage`, `source` (S5 legal id +
   `verifiedAt`) and `effectiveFrom = 2015-09-01`.
4. Re-run the oracle/parity suite and prove `2026-10` equals the 4G equity result.

## 6. Rule-set change process (documented now, applied later)

A tax rule is immutable history. Any change requires: new official source → new `version`
(e.g. `BR-EQUITY-PF-2026-V2`) with its own `effectiveFrom` → new registry entry → tests →
`resolveTaxRuleSetForCategory` picks by date. Never edit a rule that already produced a
liability; historical liabilities must stay reproducible (`ADR-237`, `ADR-245`, `ADR-248`).

## 7. Unchanged guarantees

No rule was added, no rate was moved into a use case, no fail-closed path was removed,
no schema migration (51), ledger/evidence untouched. `MISSING_RULE_SET` for
`BRAZILIAN_EQUITY` remains the honest state for covered and uncovered competences alike.
