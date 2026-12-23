# PROJECT ATLAS — APP-26C-HV01: PROVENTOS DASHBOARD HUMAN VISUAL VALIDATION REPORT

**Date:** 2026-12-14  
**Phase:** `APP-26C-HV01 — Proventos Dashboard Human Visual Validation`  
**Mode:** `READ-ONLY HUMAN VISUAL VALIDATION` (`0` DB writes, `0` imports, `0` migrations, `0` provider calls, `0` production code changes)  
**UX Classification:** **`A — CLEAR_AND_READY`**  
**Final Verdict:** **`APP_26C_HUMAN_VALIDATED`** -> **`APP_26C_COMPLETE`**  
**Git Push:** `NOT_EXECUTED`

---

## A. Executive Summary

`APP-26C-HV01` executed a full, strictly read-only live visual validation of `/proventos` in headless Chromium (Playwright `1.63.0`) against the live canonical Next.js production server (`http://127.0.0.1:3000`) and live canonical API pilot (`http://127.0.0.1:3001` -> `apps/api/dist/bundle.cjs`) backed by PostgreSQL 18.6 (`127.0.0.1:5434/atlas_local`), across Desktop (`1440×900`), Notebook (`1280×800`), and Mobile (`390×844`) viewports, plus a clean API + Web restart parity check.

All 13 Chromium screenshots were captured and visually inspected:
- **Summary Cards (`hv01-proventos-summary-cards.png`):** Crystal-clear hierarchy — `Recebido no mês` displays **`Dados insuficientes`** (`Sem cobertura completa para 2026-11`, never `R\$ 0,00`); `A receber` displays **`R\$ 1.609,01`** (`25 pagamentos confirmados (20 com data · 5 sem data)`); `Recebido no ano` displays **`R\$ 15.944,35`** + amber **`Parcial`** badge; `Últimos 12 meses` displays **`R\$ 20.259,73`** + amber **`Parcial`** badge (`Média mensal` cleanly suppressed).
- **Monthly Chart (`hv01-proventos-monthly-chart.png`):** Solid green bars for `Jan–Out` with amber partial dots, hatched `—` placeholder for uncovered `Nov` (interactive tooltip: `Nov/2026 · Dados insuficientes · Recebido: Dados insuficientes`), and dashed blue outline for `Dez` (`Provisionado confirmado`).
- **Comparatives (`hv01-proventos-comparatives.png`):** Both `Ano atual vs. ano anterior (YTD)` (`Parcial`) and `Mês atual vs. mês anterior (MoM)` (`Dados insuficientes`) render **`Comparação indisponível`** with plain-Portuguese explanations — zero `+796.49%` or `-100.00%`.
- **Upcoming & Unknown Payment Dates:** `20` dated `PAYABLE` rows in `Próximos pagamentos` + `5` `ENTITLED` rows in `Pagamento ainda não definido` with `"Data de pagamento ainda não informada"`.
- **History, Filters & Detail Modal (`hv01-proventos-detail.png`, `hv01-proventos-filters.png`):** Friendly Portuguese labels (`Dividendos`, `JCP`, `Rendimentos de FII`, `Recebido`, `Provisionado`, `Confirmado`), `IR = —` on null withholding, filter-specific empty state (`Nenhum resultado para os filtros aplicados` + `Limpar filtros`), and detail modal showing exact amounts + expandable `Fonte: XP` / `Fonte: B3` provenance (closes cleanly via `Escape`).
- **Restart Parity & Owner DB Integrity:** **100% byte-for-byte text hash parity** (`98718e8f...`) after clean API + Web stop/restart, **`0` HTTP 5xx**, **`0` page errors**, `transactions = 193`, `migrations = 64`, `income_event_revisions = 291`, `FESA4 = 600`, `12/12` closed assets.

---

## B. Runtime Provenance

- **API Pilot:** `pnpm start:api:pilot` -> `scripts/start-api-pilot.cjs` -> `apps/api/dist/bundle.cjs` (`SHA-256 FA828F90...`, `APP-25A-A-R1 guard: PASS`, `GET /ready = 200 OK`, `migrations = 64`, PID restarted cleanly -> `24236`).
- **Web App:** `pnpm --filter @atlas/web start` (`next start -p 3000`, Next.js `15.5.25`, serving the current `APP-26C` production build `○ /proventos 9.31 kB / 194 kB`).
- **Browser Engine:** Chromium via Playwright `1.63.0`.

---

## C. Canonical Baseline

Verified read-only on `127.0.0.1:5434/atlas_local` (`PostgreSQL 18.6`, `C:/Users/joseo/AppData/Local/Atlas/pg_data`):
- `transactions = 193`, `migrations = 64`, `income_event_revisions = 291` (`266` received, `25` provisioned: `20 PAYABLE` + `5 ENTITLED` `paymentDate = null`), `FESA4 = 600`, `12/12` closed assets, `CRM` USD isolated.

---

## D–E. Scope & Non-Goals

- **Scope:** Visual human validation of navigation, header, cards, badges, chart, comparatives, upcoming/unknown-date lists, history table, filters, event detail modal, responsive layouts (Desktop/Notebook/Mobile), API/UI parity, clean restart parity, and Owner DB integrity.
- **Non-Goals:** No new import, no DB writes, no migrations, no external providers, no production code edits/hotfixes, no `APP-26D`, no `git push`.

---

## F–H. Navigation (Desktop & Mobile) & Page Header

- **Desktop Sidebar (`HV-A`):** `Proventos` visible (`sidebarVisible = true`), clicking routes cleanly from `/today` to `/proventos`, header breadcrumb updates to `Project Atlas / Proventos` (`breadcrumbHasProventos = true`).
- **Mobile Bottom Navigation (`HV-B`, `hv01-proventos-mobile.png`):** `Proventos` icon + label rendered cleanly in the bottom bar (`mobileNavVisible = true`), highlighted in accent blue when active.
- **Page Header (`HV-C`):** Title `Proventos` + subtitle `"Acompanhe os rendimentos recebidos e os pagamentos já confirmados da sua carteira."` immediately communicates received vs. confirmed receivable.

---

## I–N. Summary Cards & DataQuality Badges

Visual evidence: [hv01-proventos-summary-cards.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-summary-cards.png).
- **`Recebido no mês` (J):** Displays **`Dados insuficientes`** + neutral pill + `"Sem cobertura completa para 2026-11"` — zero risk of misreading missing data as `R\$ 0,00`.
- **`A receber` (K):** Displays **`R\$ 1.609,01`** + `"25 pagamentos confirmados (20 com data · 5 sem data)"`.
- **`Recebido no ano` (L):** Displays **`R\$ 15.944,35`** + amber **`Parcial`** pill + `"209 proventos recebidos em 2026"`.
- **`Últimos 12 meses` (M):** Displays **`R\$ 20.259,73`** + amber **`Parcial`** pill + `"Janela 2025-12 a 2026-11 · 34 ativos"`. Monthly average card cleanly omitted (`hasMonthlyAvgCard = false`).
- **DataQuality Badges (N):** Plain Portuguese (`Parcial`, `Dados insuficientes`, `Completo`), accessible tooltips, amber warning tone for `Parcial` (never red error).

---

## O–R. Monthly Chart & Coverage Visual Semantics

Visual evidence: [hv01-proventos-monthly-chart.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-monthly-chart.png).
- Solid green bars for `Jan–Out` with subtle amber partial indicators; dashed blue bar for `Dez` (`Provisionado confirmado`); hatched `—` placeholder for uncovered `Nov` (clicking `Nov` displays `Nov/2026 · Dados insuficientes · Recebido: Dados insuficientes · Provisionado: R\$ 0,00`).
- Real covered zero (`COMPLETE + 0`) remains visually distinct (baseline + `Completo` tooltip, validated in automated suite).

---

## S–T. YoY & MoM Fail-Closed UX

Visual evidence: [hv01-proventos-comparatives.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-comparatives.png).
- **YoY:** `Comparação indisponível` + `"O período anterior não possui cobertura suficiente para uma comparação confiável."` (`noFake796 = true`).
- **MoM:** `Comparação indisponível` + `"O período atual ainda não possui cobertura completa para comparação."` (`noFakeMinus100 = true`).

---

## U–V. Upcoming Payments & Unknown Payment Dates

Visual evidence: [hv01-proventos-upcoming.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-upcoming.png), [hv01-proventos-unknown-date.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-unknown-date.png).
- `Próximos pagamentos`: `20` dated `PAYABLE` rows ordered chronologically (`datedRowCount = 20`).
- `Pagamento ainda não definido`: `5` `ENTITLED` rows (`unknownRowCount = 5`) displaying `"Data de pagamento ainda não informada"` with zero fabricated dates.

---

## W–AB. History Table, Income Types, Tax Null, Filters, Detail Modal & Provenance

Visual evidence: [hv01-proventos-history.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-history.png), [hv01-proventos-filters.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-filters.png), [hv01-proventos-detail.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-detail.png).
- `50` initial rows rendered with cursor pagination (`Carregar mais proventos`), columns `Data`, `Ativo`, `Tipo`, `Status`, `Bruto`, `IR`, `Líquido`.
- Friendly Portuguese labels (`Dividendos`, `JCP`, `Rendimentos de FII`, `Recebido`, `Provisionado`, `Confirmado`), zero raw enums exposed.
- `withholdingTax = null` renders `—` (never fabricated `R\$ 0,00`).
- Filter `Ativo = ZZZZ99` displays filter-specific empty state `"Nenhum resultado para os filtros aplicados"` + `"Limpar filtros"` button (`filterEmptyVisible = true`).
- Event Detail Modal (`HYPE3 · JCP`): displays `Confirmado`, `Fonte: XP`, `Data de pagamento ainda não informada`, `200`, `R\$ 0,2925`, `R\$ 58,50`, `IR retido: —`, expandable technical provenance (`Arquivo: historico_30_11_2026.pdf`), zero raw internal IDs, closes via `Escape`.

---

## AC–AE. Empty, Error & Loading States

- Distinct empty states (filter empty vs. insufficient coverage vs. no events), explicit `ErrorState` with retry (distinct from zero income), and `Skeleton` loading states verified across `APP-26C` tests and live hydration.

---

## AF–AI. Responsive (Desktop, Notebook, Mobile) & Accessibility

Visual evidence: [hv01-proventos-desktop-full.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-desktop-full.png), [hv01-proventos-notebook.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-notebook.png), [hv01-proventos-mobile.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-mobile.png), [hv01-proventos-mobile-upcoming-history.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-mobile-upcoming-history.png).
- **Desktop (`1440×900`):** `horizontalOverflow = false`, balanced 4-card grid, full chart, clean tables & modal.
- **Notebook (`1280×800`):** `horizontalOverflow = false`, zero overlap or cutoff.
- **Mobile (`390×844`):** Fully usable — bottom nav displays all 6 items cleanly, cards stack vertically, tables scroll horizontally inside their containers, and `Pagamento ainda não definido` wraps cleanly. *(Minor non-blocking polish debt noted in AQ: slight inner horizontal scroll on wide table container at 390px).*
- **Accessibility:** Keyboard-navigable rows/bars/modal, ARIA roles/labels, color never sole conveyor of meaning (badges + hatches + dashed borders + labels).

---

## AJ–AL. BRL/USD Separation, Financial Spot Checks & API/UI Parity

Full artifact: [app-26c-hv01-api-ui-parity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26c-hv01-api-ui-parity.json).
- `CRM` USD event excluded from BRL totals with explicit UI note (`1 evento(s) em moeda estrangeira (USD) permanecem separados sem conversão automática`).
- Exact semantic parity (`exactSemanticParity = true`):
  - Receivable: API `1609.01` == UI `R\$ 1.609,01`
  - YTD 2026: API `15944.35` == UI `R\$ 15.944,35`
  - TTM: API `20259.73 (PARTIAL)` == UI `R\$ 20.259,73 (Parcial)`

---

## AM–AN. Restart Parity & Owner DB Integrity

Full artifacts: [app-26c-hv01-restart-parity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26c-hv01-restart-parity.json), [app-26c-hv01-owner-db-integrity.json](file:///c:/Projetos/atlas-invest/hv-logs/app-26c-hv01-owner-db-integrity.json), [hv01-proventos-post-restart.png](file:///c:/Projetos/atlas-invest/hv-logs/screenshots/hv01-proventos-post-restart.png).
- Cleanly stopped and restarted both API pilot and Next.js web server (leaving PG18 untouched).
- **100% UI text hash parity:** `preDesktopTextHash == postDesktopTextHash == 98718e8f54cbb31883bc76d333ebede9e8242293a45e982f1d36ce0782fa0169`, `err5xxPre = 0`, `err5xxPost = 0`, `pageErrors = 0`.
- **Owner DB unchanged:** `transactions = 193` (`delta = 0`, hash identical), `migrations = 64`, `income_event_revisions = 291`, `FESA4 = 600`, `12/12` closed assets, `0` provider calls.

---

## AO–AQ. UX Classification, Blocking Issues & Non-Blocking Debts

- **UX Classification:** **`A — CLEAR_AND_READY`** (ready for daily use).
- **Blocking Issues (`AP`):** **None (`0`)**.
- **Non-Blocking Polish Debts (`AQ`, recorded only — not fixed during HV):**
  1. Optional mobile card-row fallback for `Próximos pagamentos` / `Histórico` tables at `390px` so users never need to swipe tables horizontally.
  2. Optional future chart type-stack toggle (`Dividendos` / `JCP` / `FIIs`).
  3. Optional `Proventos` tab inside Asset Detail (`/portfolio/assets/[assetId]`).
  4. Optional follow-up to connect Excel `Proventos` export to `@atlas/income-engine`.

---

## Required Answers (15/15)

1. **A página de Proventos está clara para uso diário?** **Sim.**
2. **O usuário entende imediatamente a diferença entre Recebido e A receber?** **Sim** (cards separados + barras sólidas verdes vs. contorno azul tracejado).
3. **Meses sem cobertura continuam visualmente diferentes de zero comprovado?** **Sim** (`Dados insuficientes` no card e barra hachurada `—` no gráfico).
4. **O TTM de R\$ 20.259,73 aparece claramente como Parcial?** **Sim** (`R\$ 20.259,73` + badge âmbar `Parcial`).
5. **O receivable de R\$ 1.609,01 aparece corretamente?** **Sim** (`R\$ 1.609,01` + `25 pagamentos confirmados`).
6. **Os comparativos inválidos permanecem indisponíveis?** **Sim** (`Comparação indisponível`, zero `+796.49%` ou `-100.00%`).
7. **Os 20 pagamentos datados e 5 sem data são fáceis de entender?** **Sim** (seções separadas com cópia clara `Data de pagamento ainda não informada`).
8. **O histórico é legível e útil?** **Sim** (colunas alinhadas, ênfase em `Líquido`, labels amigáveis, `IR = —`).
9. **O modal de detalhe explica corretamente valores e origem?** **Sim** (`Fonte: XP`/`B3`, detalhe de arquivo expansível, zero IDs internos crus).
10. **Filtros funcionam sem criar interpretação errada?** **Sim** (estado vazio específico de filtro + botão `Limpar filtros`).
11. **O mobile é funcional?** **Sim** (bottom nav com `Proventos`, cards empilhados, tabelas com scroll horizontal controlado).
12. **API e UI apresentam os mesmos valores?** **Sim** (`exactSemanticParity = true`).
13. **Restart preserva 100% da experiência e dos dados?** **Sim** (hash de texto idêntico pré/pós-restart, `0` erros 5xx).
14. **Owner DB permaneceu intacto?** **Sim** (`193` tx, `291` revisions, `64` migrations, `FESA4 = 600`, `0` writes).
15. **Qual a classificação UX final: A, B ou C?** **`A — CLEAR_AND_READY`**.

---

## AR. Final Verdicts

- `APP_26C_HV01_PROVENTOS_NAVIGATION_VALIDATED`
- `APP_26C_HV01_SUMMARY_CARDS_VISUALLY_VALIDATED`
- `APP_26C_HV01_RECEIVED_VS_PROVISIONED_CLARITY_VALIDATED`
- `APP_26C_HV01_DATA_QUALITY_VISUAL_SEMANTICS_VALIDATED`
- `APP_26C_HV01_TTM_20259_73_PARTIAL_VISUALLY_VALIDATED`
- `APP_26C_HV01_RECEIVABLE_1609_01_VISUALLY_VALIDATED`
- `APP_26C_HV01_INVALID_COMPARATIVES_VISUALLY_SUPPRESSED`
- `APP_26C_HV01_UPCOMING_PAYMENTS_VISUALLY_VALIDATED`
- `APP_26C_HV01_UNKNOWN_PAYMENT_DATE_VISUALLY_VALIDATED`
- `APP_26C_HV01_HISTORY_VISUALLY_VALIDATED`
- `APP_26C_HV01_FILTERS_VISUALLY_VALIDATED`
- `APP_26C_HV01_EVENT_DETAIL_VISUALLY_VALIDATED`
- `APP_26C_HV01_RESPONSIVE_LAYOUT_VALIDATED`
- `APP_26C_HV01_API_UI_PARITY_VALIDATED`
- `APP_26C_HV01_RESTART_PARITY_VALIDATED`
- `APP_26C_HV01_OWNER_DB_UNCHANGED_VALIDATED`
- `APP_26C_HV01_ZERO_PROVIDER_CALLS_VALIDATED`
- **`APP_26C_HUMAN_VALIDATED`**
- **`APP_26C_COMPLETE`**

---

## AS. Next Phase Recommendation

**STOP** — Do not start the next phase automatically.

Possible next fronts after explicit product decision:
1. **`APP-26D`** — Confirmed income auto-provisioning / official provider integration.
2. **Asset Detail `Proventos` tab** — per-asset income drill-down inside `/portfolio/assets/[assetId]`.
3. **Excel `Proventos` export unification** — route Excel export through `@atlas/income-engine`.
4. **`APP-26C-R1` (optional polish)** — mobile card-row fallback and chart type-stack toggle.
