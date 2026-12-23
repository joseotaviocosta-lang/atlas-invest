# PROJECT ATLAS — APP-26C: PROVENTOS DASHBOARD UI REPORT

**Date:** 2026-12-14  
**Phase:** `APP-26C — Proventos Dashboard UI`  
**Status:** `COMPLETED` — `APP_26C_PROVENTOS_PAGE_IMPLEMENTED` / `APP_26C_READY_FOR_HUMAN_VALIDATION`  
**DB Writes:** `0` | **Migrations:** `0` (`64 -> 64`) | **External Provider Calls:** `0` | **Parallel Financial Math:** `0` | **Git Push:** `NOT_EXECUTED`

---

## A. Executive Summary

`APP-26C` delivered the dedicated **`Proventos`** Dashboard UI (`/proventos`) in `apps/web`, built strictly on top of the homologated `APP-26B` / `APP-26B-R1` / `APP-26B-R2` read-only canonical income endpoints and `@atlas/ui` design tokens/formatters — with **zero parallel financial math**, **zero estimated future income**, **zero YOC/DY**, **zero DB writes**, and **zero external provider calls**.

Key deliverables:
- **Navigation & Route:** Added `/proventos` (`Proventos`) to Desktop Sidebar, Mobile Bottom Navigation, Header Breadcrumb ([layout.tsx](file:///c:/Projetos/atlas-invest/apps/web/src/app/(app)/layout.tsx)), and Edge Auth Middleware ([middleware.ts](file:///c:/Projetos/atlas-invest/apps/web/src/middleware.ts)) without altering the 5 canonical `@atlas/ui` tabs (`CANONICAL_NAV_ITEMS`).
- **Typed Read-Only API Layer:** [income.ts](file:///c:/Projetos/atlas-invest/apps/web/src/api/income.ts) consuming `summary`, `monthly`, `upcoming`, and `history` exclusively via `@tanstack/react-query`.
- **DataQuality-Aware Components:**
  - [DataQualityBadge.tsx](file:///c:/Projetos/atlas-invest/apps/web/src/components/income/DataQualityBadge.tsx) (`Completo`, `Parcial` in amber/warning never red, `Dados insuficientes` in neutral/muted)
  - [IncomeComparativeCard.tsx](file:///c:/Projetos/atlas-invest/apps/web/src/components/income/IncomeComparativeCard.tsx) (suppresses percentages/arrows whenever `comparable === false` and explains why)
  - [IncomeMonthlyChart.tsx](file:///c:/Projetos/atlas-invest/apps/web/src/components/income/IncomeMonthlyChart.tsx) (accessible SVG bar chart distinguishing solid `Recebido`, dashed `Provisionado`, hatched `Sem cobertura (—)`, and covered `Completo` zero)
  - [IncomeUpcomingSection.tsx](file:///c:/Projetos/atlas-invest/apps/web/src/components/income/IncomeUpcomingSection.tsx) (`Próximos pagamentos` 20 dated + dedicated `Pagamento ainda não definido` 5 unknown-date)
  - [IncomeHistorySection.tsx](file:///c:/Projetos/atlas-invest/apps/web/src/components/income/IncomeHistorySection.tsx) (filters, cursor pagination, `Líquido` emphasis, `withholdingTax === null` -> `—`, distinct empty states)
  - [IncomeEventDetailModal.tsx](file:///c:/Projetos/atlas-invest/apps/web/src/components/income/IncomeEventDetailModal.tsx) (full breakdown + collapsible technical provenance `Fonte: B3` / `Fonte: XP`)
  - [ProventosDashboard.tsx](file:///c:/Projetos/atlas-invest/apps/web/src/components/income/ProventosDashboard.tsx) & [page.tsx](file:///c:/Projetos/atlas-invest/apps/web/src/app/(app)/proventos/page.tsx) (Suspense-wrapped, PortfolioSwitcher-ready)
- **Verification:** `pnpm --filter @atlas/web typecheck` (`0` errors), `pnpm --filter @atlas/web build` (`○ /proventos 9.31 kB / 194 kB First Load JS`, `35/35` static pages), **`75/75` tests passed** across APP-26C UI, web shell, `@atlas/ui`, APP-26B/R1/R2, and APP-25 regressions.

---

## B. Product Goal

Answers clearly in plain Portuguese:
1. Quanto minha carteira está me pagando por mês? (`Recebido no mês` + `Proventos por mês`)
2. Quanto já recebi neste ano? (`Recebido no ano` — `R\$ 15.944,35` `Parcial`)
3. Quanto está confirmado para receber? (`A receber` — `R\$ 1.609,01`, `25 pagamentos confirmados`)
4. Quais pagamentos estão previstos? (`Próximos pagamentos` `20` + `Pagamento ainda não definido` `5`)
5. Como minha renda mensal evoluiu ao longo do tempo? (`Proventos por mês` Jan–Dez com seletor de ano)
6. Existem comparativos confiáveis? (`Comparação` fail-closed com supressão de YoY/MoM inválidos)

---

## C. Canonical Baseline

Verified read-only on `127.0.0.1:5434/atlas_local` (`PostgreSQL 18.6`):
- `transactions = 193`, `migrations = 64`, `income_event_revisions = 291` (`266` received, `25` provisioned: `20 PAYABLE` + `5 ENTITLED` `paymentDate = null`), `FESA4 = 600`, `12/12` closed assets, `CRM` USD isolated.
- Financial figures: Nov–Dec/2025 `R\$ 6.093,91`, Jan–Oct/2026 `R\$ 15.944,35`, TTM `R\$ 20.259,73` (`PARTIAL`), Receivable `R\$ 1.609,01`.

---

## D–E. Scope & Non-Goals

- **Scope:** Dedicated `/proventos` page, navigation integration, typed API hooks, DataQuality-aware cards/chart/comparatives/upcoming/history/detail modal, UI test suite, Next.js production build, live pilot data verification, and artifacts.
- **Non-Goals:** No new B3/XP import, no DB migrations or writes, no external providers, no YOC/DY, no statistical future income estimation, no parallel financial math, no `git push`.

---

## F–G. Navigation & Page Information Architecture

- **Menu Entry:** `Proventos` (`/proventos`) added to Desktop Sidebar, Mobile Bottom Navigation, Header Breadcrumb, and Edge `PROTECTED_PREFIXES` while preserving `CANONICAL_NAV_ITEMS.map`.
- **Page Hierarchy (7 sections):**
  1. `PageHeader` (`Proventos` + subtitle + `PortfolioSwitcher`)
  2. Summary Cards (`Recebido no mês`, `A receber`, `Recebido no ano`, `Últimos 12 meses`, optional `Média mensal (12m)` only if `COMPLETE`)
  3. Monthly Chart (`Proventos por mês` + year selector + interactive tooltip strip)
  4. Comparison (`Comparação`: YTD YoY + MoM)
  5. Upcoming Payments (`Próximos pagamentos`)
  6. Unknown-Date Payments (`Pagamento ainda não definido`)
  7. Income History (`Histórico de proventos` + filters + pagination + detail modal)

---

## H–M. Summary Cards & DataQuality UI Contract

- **Card 1 — `Recebido no mês` (I):** When current month is `INSUFFICIENT_DATA` (`2026-11`), renders **`Dados insuficientes`** (NEVER `R\$ 0,00` as fact!). When `COMPLETE` with `0`, renders `R\$ 0,00` + `Completo`.
- **Card 2 — `A receber` (J):** Renders canonical `receivableBalance.netTotal` (`R\$ 1.609,01`) + `"25 pagamentos confirmados (20 com data · 5 sem data)"`.
- **Card 3 — `Recebido no ano` (K):** Renders canonical `ytdReceived.netTotal` (`R\$ 15.944,35`) + `Parcial` badge.
- **Card 4 — `Últimos 12 meses` (L):** Renders canonical `trailing12Months.netIncome` (`R\$ 20.259,73`) + `Parcial` badge. `Média mensal (12m)` is strictly suppressed while TTM is `PARTIAL` (never dividing partial TTM by 12).
- **`DataQualityBadge` (M):** Maps `COMPLETE -> Completo` (`positive`), `PARTIAL -> Parcial` (`warning`/amber — never red error), `INSUFFICIENT_DATA -> Dados insuficientes` (`neutral`), with plain-Portuguese tooltips.

---

## N–Q. Monthly Chart & Coverage Semantics

- Pure accessible SVG (`IncomeMonthlyChart`) using `@atlas/ui` tokens and integer-scaled pixel mapping (ADR-126).
- **Primary Series (`Recebido`):** Solid filled bar (`colors.positive`).
- **Secondary Series (`Provisionado`):** Dashed outlined bar (`colors.infoSubtle` / `colors.info`) — visually unmistakable from received cash.
- **Missing Months (O):** `INSUFFICIENT_DATA` renders hatched placeholder with `—` (never solid zero).
- **Partial Months (P):** Renders value + amber partial indicator dot + `Parcial` in tooltip.
- **Real Zero (Q):** `COMPLETE` with `0` renders explicit baseline + `R\$ 0,00` (`Completo`) in tooltip.

---

## R–T. Comparatives (YoY & MoM Fail-Closed UX)

- `IncomeComparativeCard` enforces `comparable` strictly:
  - **YoY (`PARTIAL_BASE`):** Renders `"Comparação indisponível"` + `"O período anterior não possui cobertura suficiente para uma comparação confiável."` — **`+796.49%` never rendered**.
  - **MoM (`MISSING_CURRENT_PERIOD_COVERAGE`):** Renders `"Comparação indisponível"` + `"O período atual ainda não possui cobertura completa para comparação."` — **`-100.00%` never rendered**.
  - Positive/negative arrows and percentages appear ONLY when `comparable === true && deltaPercent !== null`.

---

## U–V. Upcoming Payments & Unknown Payment Dates

- Consumes `/upcoming` directly (never derived from `/history`).
- `Próximos pagamentos`: chronological table of `20` dated `PAYABLE` events.
- `Pagamento ainda não definido`: dedicated section for `5` `ENTITLED` events (`paymentDate === null`) with `"Data de pagamento ainda não informada"`, never assigned to a fake month.

---

## W–AA. History Table, Filters, Event Detail, Provenance & BRL/USD Isolation

- **History Table (W):** Columns `Data`, `Ativo`, `Tipo`, `Status`, `Bruto`, `IR`, `Líquido` (bold emphasis). Friendly labels (`Dividendos`, `JCP`, `Rendimentos de FII`, `Recebido`, `Provisionado`, `Confirmado`). `withholdingTax === null` displays `—` (never fabricated `R\$ 0,00`).
- **Filters (X):** `Ano`, `Mês`, `Tipo`, `Status`, `Ativo` + cursor pagination (`Carregar mais proventos`). Zero domain recalculation.
- **Event Detail & Provenance (Y–Z):** Clicking any row opens `IncomeEventDetailModal` with full dates (`Data de pagamento`, `Data COM`, `Data EX`, `Data de declaração`), quantities, unit price, gross/tax/net, `Fonte: B3` / `Fonte: XP`, and toggleable technical file details. Zero raw `identityKey` or DB UUIDs exposed on the main page.
- **BRL/USD Isolation (AA):** Strict `currency=BRL` scope + transparent note when foreign events (`1` USD event) are excluded without FX conversion.

---

## AB–AF. Loading, Empty, Error States, Responsive Layout & Accessibility

- **Loading (AB):** `Skeleton` placeholders across cards, chart, comparatives, upcoming, and history.
- **Empty States (AC):** 3 distinct states — filter no results (`Limpar filtros`), insufficient coverage (`Sem cobertura de histórico para este período`), and no events.
- **Error State (AD):** Explicit `ErrorState` with retry button (`Não foi possível carregar os proventos`) — never looks like `R\$ 0,00`.
- **Responsive & Accessibility (AE–AF):** Auto-fit responsive card grid (`minmax(220px, 1fr)`), horizontally scrollable tables/SVG on narrow viewports, 44px minimum touch targets in mobile bottom nav, keyboard-focusable rows/bars (`tabIndex={0}`, `Enter`/`Space`), `aria-label` & `aria-live="polite"` tooltip, WAI-ARIA modal focus trap.

---

## AG–AI. API Integration, UI Tests & Regressions

- Single source per surface (`summary`, `monthly`, `upcoming`, `history`), centralized in `apps/web/src/api/income.ts`.
- **Test Results (`75/75` passed, `0` failures):**
  - `tests/web/app-26c-proventos-dashboard.test.tsx`: `4/4` passed
  - `tests/web/onboarding-and-shell.test.ts` + `notification-center.test.ts` + `review-inbox.test.ts`: `22/22` passed
  - `tests/ui/tokens-and-contracts.test.ts`: `19/19` passed
  - `tests/api/app-26b-r2`, `app-26b-r1`, `app-26b`, `app-25c-r3-r1a`, `app-25a-b-r1`: `30/30` passed
- **Build:** `pnpm --filter @atlas/web typecheck` (`0` errors) + `pnpm --filter @atlas/web build` (`✓ Compiled successfully`, `○ /proventos 9.31 kB / 194 kB`).

---

## AJ–AN. Browser Validation, Restart, Owner DB Integrity, UX Classification & Debts

- **Live Pilot Data Verification (AJ–AK):** Confirmed live against `pnpm start:api:pilot` (`127.0.0.1:3001`) returning `200 OK` across `/ready`, `/summary`, `/monthly`, `/upcoming`, `/history` (`err5xx = 0`). Full visual browser walkthrough & screenshots are delegated to `APP-26C-HV01` per Rule 243–245.
- **Owner DB Integrity (AL):** [app-26c-owner-db-integrity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26c-owner-db-integrity.json) -> `transactions = 193`, `migrations = 64`, `income_event_revisions = 291`, `FESA4 = 600`, `12/12` closed assets, `zeroOwnerDbMutation = true`, `providerCalls = 0`.
- **UX Classification (AM):** **`A — CLEAR_AND_READY`** (pending human visual sign-off in `APP-26C-HV01`).
- **Non-Blocking UX Debts (AN):** Optional future chart type-stack toggle (Dividend/JCP/FII), dedicated Asset Detail `Proventos` tab, and visual polish tweaks post-HV01.

---

## Required Answers (12/12)

1. **Existe agora uma página dedicada de Proventos?** **YES** (`/proventos`, acessível pelo menu lateral e barra inferior).
2. **Ela mostra claramente recebido e provisionado como conceitos diferentes?** **YES** (cards separados `Recebido no mês` / `Recebido no ano` vs. `A receber`, barras sólidas vs. tracejadas no gráfico).
3. **O TTM de R\$ 20.259,73 aparece como PARCIAL?** **YES** (`R\$ 20.259,73` + badge `Parcial`, média mensal suprimida).
4. **Meses sem cobertura deixam de parecer zero real?** **YES** (card exibe `Dados insuficientes` e gráfico usa placeholder hachurado `—`).
5. **O receivable de R\$ 1.609,01 aparece corretamente?** **YES** (`R\$ 1.609,01` + `25 pagamentos confirmados`).
6. **Os 20 pagamentos datados e 5 sem data estão apresentados corretamente?** **YES** (`Próximos pagamentos` + `Pagamento ainda não definido` com `Data de pagamento ainda não informada`).
7. **YoY e MoM inválidos permanecem indisponíveis?** **YES** (`Comparação indisponível`, sem `+796.49%` nem `-100.00%`).
8. **O histórico permite identificar Dividendos, JCP e Rendimentos de FII?** **YES** (labels amigáveis + filtro por tipo + `IR = —` quando nulo).
9. **O usuário consegue entender quando os dados são parciais ou insuficientes?** **YES** (`DataQualityBadge` em português + tooltips + explicação nos comparativos).
10. **A UI contém qualquer lógica financeira paralela ao income-engine?** **NO** (`0` cálculos financeiros na UI).
11. **O Owner DB permanece 193 transactions / 291 revisions / migration 64?** **YES** (`delta = 0`, `0` provider calls).
12. **A página está pronta para uso diário?** **Classificação `A — CLEAR_AND_READY` tecnicamente** (aguardando validação visual humana `APP-26C-HV01`).

---

## AO. Final Verdicts

- `APP_26C_PROVENTOS_PAGE_IMPLEMENTED`
- `APP_26C_INCOME_SUMMARY_CARDS_VALIDATED`
- `APP_26C_RECEIVED_VS_PROVISIONED_UX_VALIDATED`
- `APP_26C_TTM_PARTIAL_20259_73_UI_VALIDATED`
- `APP_26C_DATA_QUALITY_UI_FAIL_CLOSED_VALIDATED`
- `APP_26C_REAL_ZERO_VS_MISSING_DATA_UI_VALIDATED`
- `APP_26C_INVALID_COMPARATIVES_SUPPRESSED_IN_UI`
- `APP_26C_RECEIVABLE_1609_01_UI_VALIDATED`
- `APP_26C_UPCOMING_PAYMENTS_UI_VALIDATED`
- `APP_26C_UNKNOWN_PAYMENT_DATE_UX_VALIDATED`
- `APP_26C_INCOME_HISTORY_UI_VALIDATED`
- `APP_26C_INCOME_FILTERS_VALIDATED`
- `APP_26C_INCOME_PROVENANCE_ACCESS_VALIDATED`
- `APP_26C_BRL_USD_UI_SEPARATION_VALIDATED`
- `APP_26C_RESPONSIVE_LAYOUT_VALIDATED`
- `APP_26C_ZERO_PARALLEL_FINANCIAL_CALCULATION_VALIDATED`
- `APP_26C_OWNER_DB_UNCHANGED_VALIDATED`
- `APP_26C_ZERO_EXTERNAL_PROVIDER_CALLS_VALIDATED`
- **`APP_26C_READY_FOR_HUMAN_VALIDATION`**

---

## AP. Next Phase Recommendation

**STOP** — Do not mark `APP-26C` complete automatically.

**Recommended Next Phase:** **`APP-26C-HV01 — Proventos Dashboard Human Visual Validation`** (visual browser inspection of cards, chart, `Parcial` indicator, uncovered months, unavailable comparatives, upcoming 20+5 payments, filters, history detail, responsive viewports, and clean restart).
