# PROJECT ATLAS — APP-26A
# PROVENTOS FOUNDATION & MONTHLY INCOME DASHBOARD — DISCOVERY REPORT

**Fase:** `DISCOVERY + CONTRACT + READ-ONLY REFERENCE MODEL`  
**Escopo:** `RECEBIDOS + PROVISIONADOS + HISTÓRICO + COMPARATIVOS`  
**Data de Referência:** `2026-12-14`  
**Banco Auditado (Read-Only):** `127.0.0.1:5434/atlas_local`  
**Chamadas a Providers Externos:** `0`  
**Alterações em Código de Produção / Migrations / Owner DB:** `0`  
**Git Push:** `NOT_EXECUTED`

---

## A. Executive Summary

A auditoria técnica e de dados do **Project Atlas** para a frente **Proventos** concluiu que:

1. **O que existe hoje:** O Atlas já possui eventos de proventos **realizados/recebidos** no ledger (`Transaction` com `type IN ('DIVIDEND', 'JCP', 'FII_INCOME')`), replay determinístico histórico no `@atlas/portfolio-engine`, exportação Excel com aba `Proventos`, motor fiscal anual em `@atlas/tax-engine`, e uma camada inicial de inteligência de renda (`GetPortfolioIncomeUseCase` + `@atlas/portfolio-strategy` + `PortfolioIncomeSection`).
2. **Principais lacunas:**
   - **Zero suporte a proventos provisionados/confirmados antes do pagamento:** não há tabela, entidade, status (`ANNOUNCED`/`ENTITLED`/`PAYABLE`/`PAID`), nem datas corporativas (`declaredDate`, `recordDate` / Data COM, `exDate`, `paymentDate`).
   - **Agregadores dispersos:** 4 consumidores distintos (`PortfolioReplayEngine`, `@atlas/portfolio-strategy`, `@atlas/tax-engine`, `portfolio-export.mapper`) agregam proventos com regras divergentes (ex.: `portfolio-export.mapper` fixa `withholdingTax: null` e `netAmount = grossAmount`, ignorando `transactions.taxes`; `GetAnnualInvestmentIncomeSummaryUseCase` não repassa `tx.taxes` e aplica alíquota estatutária de JCP; `GetPortfolioIncomeUseCase` ignora retenções e rejeita datas futuras).
   - **Histórico BRL vazio no Owner DB:** o banco real (`127.0.0.1:5434/atlas_local`) contém **172 transações** (160 em BRL de `2019-11-28` a `2026-11-14`), mas apenas **1 evento de provento** no total — e este é **USD** (`CRM`, Avenue, `2026-09-10`, USD 0.40 bruto / USD 0.12 IR). Há **0 proventos BRL recebidos** e **0 proventos provisionados** persistidos no banco, embora o extrato oficial XP (`historico_30_11_2026.pdf`, auditado em APP-25A-B-R1) comprove **R$ 1.609,01** em 25 proventos provisionados (`INCOME_RECEIVABLE`), incluindo 5 com pagamento `Indefinido`.
3. **Arquitetura selecionada:** **Opção C (Híbrido Canônico)** — eventos de proventos com ciclo de vida append-only (`income_event_revisions` + projeção canônica por `identityKey`), vinculados via `paidTransactionId` à transação imutável no ledger quando pagos, e um único motor puro compartilhado (`packages/income-engine`) alimentando Dashboard, Exportação Excel, Tax Engine e Reconciliação XP.

---

## B. Product Goal

Construir a frente própria de **Proventos** capaz de responder com precisão auditável:

- **Quanto minha carteira está me pagando por mês?** (proventos efetivamente recebidos — bruto, IR retido, líquido)
- **Quanto já está confirmado para receber nos próximos dias/meses?** (proventos provisionados com direito comprovado)
- Com suporte a histórico mensal (Jan–Dez), histórico anual, TTM, comparativos (MoM, mesmo mês YoY, YTD YoY), calendário futuro de pagamentos confirmados, ranking de maiores pagadores e composição por tipo (`DIVIDEND`, `JCP`, `FII_INCOME`, `OTHER_INCOME`).

**Política de MVP:** `ESTIMADO = OUT OF SCOPE`. Nunca apresentar projeções probabilísticas como direito adquirido.

---

## C. Current Atlas Support

| Camada | Artefato / Arquivo | O que já faz | Lacunas identificadas |
| --- | --- | --- | --- |
| Domínio | `packages/domain/src/ledger/transaction.ts` | Define `IncomeTransaction` (`DIVIDEND`, `JCP`, `FII_INCOME`), `amount: Money`, `taxes?: Money` (APP-23F), `tradeDate`, `settlementDate?`. | Sem `status`, `declaredDate`, `recordDate`, `exDate`, `paymentDate`, `eligibleQuantity`, `amountPerShare`. |
| Persistência | `packages/database/prisma/schema.prisma` | Persiste `Transaction` na tabela `transactions` (colunas `NUMERIC(38,18)`). | Nenhuma tabela de `income_events`, `receivables` ou `cash_balances`. |
| Portfolio Engine | `packages/portfolio-engine/src/dispatcher.ts` | `incomeHandler` registra `IncomeEvent` e `IncomeSummary` segregados por moeda; `replayPortfolio(asOfDate)` reconstrói quantidade histórica em qualquer data. | Não propaga `tx.taxes`; `IncomeEvent.status` é `CostBasisStatus` (`KNOWN`), não status de pagamento; sem provisionados. |
| Portfolio Strategy | `packages/portfolio-strategy/src/income.ts` | `aggregateIncomeTotals`, `bucketIncomeByMonth`, `rankIncomeRows`, `incomeShareBp`. | Ignora retenção/líquido; sem provisionados, sem YoY/TTM, sem quality status. |
| API Read Models | `apps/api/src/application/portfolios/get-portfolio-income.use-case.ts` | Endpoint `GET /api/v1/portfolios/:portfolioId/income-intelligence` (Phase 5R-D). | Rejeita `endDate > today`; apenas bruto; sem provisionados ou comparativos anuais. |
| Excel Export | `apps/api/src/modules/portfolios/portfolio-export.mapper.ts`, `packages/import-engine/src/excel-export.ts` | Aba `Proventos` em `GET /api/v1/portfolios/:portfolioId/export/excel`. | Fixa `withholdingTax: null` e `netAmount = grossAmount`; sem `eligibleQuantity`, `recordDate`, `status`. |
| Tax Engine | `packages/tax-engine/src/annual-irpf/annual-investment-income-engine.ts` | Classificação fiscal anual BR (Dividendos 2025/2026 Lei 15.270, JCP 15%/17.5%, FII isenção). | `GetAnnualInvestmentIncomeSummaryUseCase` não repassa `tx.taxes`; consome apenas pagos BR. |
| Importers | `packages/import-engine/src/b3-movement.ts`, `b3-xlsx.ts`, `avenue-adapter.ts` | Avenue importa `DIVIDEND` USD com `taxes`. | B3 Movimentação classifica `DIVIDENDO`/`JCP`/`RENDIMENTO` como `CASH_ONLY` (ignorados no confirm); B3 `Proventos a Receber` (`B3_EVENTS`) tem `isSupported: false`. |
| UI Existente | `apps/web/src/app/(app)/portfolio/income/page.tsx`, `PortfolioIncomeSection.tsx`, `AnnualInvestmentIncomeSection.tsx` | Listagem de histórico de proventos e tabelas de renda histórica no web. | Sem dashboard mensal/anual unificado, sem gráficos Jan–Dez, sem provisionados/calendário, sem tela dedicada em `apps/atlas-app`. |

---

## D. Existing Income Transaction Types

- **Tipos de provento canônicos:** `DIVIDEND`, `JCP`, `FII_INCOME` (3 dos 18 tipos em `TRANSACTION_TYPES`).
- **Tipos correlatos (NÃO são provento):**
  - `AMORTIZATION`: retorno de capital — reduz `totalCost` da posição e emite `CashFlowEvent(CAPITAL_RETURN)`.
  - `DEPOSIT`, `WITHDRAWAL`: fluxos externos de caixa.
  - `FEE`, `TAX`: despesas operacionais / pagamentos de tributos.
  - `BONUS`, `SPLIT`, `REVERSE_SPLIT`, `SUBSCRIPTION`, `RECEIPT_CONVERSION`, `OPENING_POSITION`: eventos de custódia/ações corporativas.

---

## E. Existing Storage Model

- **Tabela única atual:** `transactions` (`packages/database/prisma/schema.prisma`, linhas 206–253).
- **Colunas usadas por proventos:** `id`, `portfolio_id`, `account_id`, `asset_id`, `type`, `trade_date` (`@db.Date`), `settlement_date` (`@db.Date`, nullable), `amount` (`NUMERIC(38,18)`), `taxes` (`NUMERIC(38,18)`, nullable), `currency`, `source`, `provider`, `external_id`, `notes`, `created_at`.
- **Invariante append-only:** `TransactionRepository` permite somente `create` e `createMany` (proibido `update`/`delete`). Deduplicação via `@@unique([portfolioId, provider, externalId])`.
- **Tabelas ausentes:** nenhuma tabela para `income_events`, `income_event_revisions`, `income_receivables` ou `cash_balances`.

---

## F. Existing Excel Proventos Export

Auditado diretamente em `apps/api/src/modules/portfolios/portfolio-export.mapper.ts` (`mapLedgerTransactionsToExportIncomes`) e `packages/import-engine/src/excel-export.ts` (`buildIncomesWorksheet`):

- **Rota:** `GET /api/v1/portfolios/:portfolioId/export/excel?fromDate=&toDate=`
- **Aba:** `Proventos` (Sheet 2 de 3: `Posições`, `Proventos`, `Movimentações`).
- **Colunas atuais (7):**
  1. `Data` (`tx.tradeDate`)
  2. `Ticker`
  3. `Tipo de Provento` (`Dividendos`, `Juros s/ Capital Próprio`, `Rendimento de FII`)
  4. `Valor Bruto` (`tx.amount.amount`)
  5. `IR Retido` (**hardcoded `null`** em `portfolio-export.mapper.ts:68`)
  6. `Valor Líquido` (**hardcoded `tx.amount.amount`** em `portfolio-export.mapper.ts:69`)
  7. `Instituição / Conta`
- **Colunas ausentes em relação ao contrato alvo:** `Quantidade-base (Elegível)`, `Valor por Unidade`, `Data COM`, `Ex-Date`, `Status (Recebido / Provisionado)`.
- **Regra arquitetural futura:** Dashboard e Excel **DEVEM** consumir o mesmo motor de agregação (`packages/income-engine`), eliminando cálculo paralelo.

---

## G. Existing Tax Integration

Auditado em `packages/tax-engine/src/annual-irpf/annual-investment-income-engine.ts` e `apps/api/src/application/fiscal/get-annual-investment-income-summary.use-case.ts`:

- **Escopo estrito Brasil:** `GetAnnualInvestmentIncomeSummaryUseCase` filtra apenas ativos onde `isBrazilianTaxAsset(asset) === true` (fail-closed contra proventos estrangeiros).
- **Regras implementadas no Tax Engine:**
  - `DIVIDEND`: isento até 2025 (`R-DIV-2025`); a partir de 2026 aplica Lei 15.270/2025 (`R-DIV-2026`, limite mensal > R$ 50.000/pagador => 10% IRRF, salvo evidência de transição `R-DIV-TRANSITION`).
  - `JCP`: tributação exclusiva na fonte (`R-JCP-2025` = 15%; `R-JCP-2026` = 17,5% quando `withheldTaxAmount` não é informado explicitamente).
  - `FII_INCOME`: isento (`R-FII-EXEMPT`) quando critérios de elegibilidade verificados; caso contrário `REQUIRES_CONFIRMATION`.
- **Lacuna:** `GetAnnualInvestmentIncomeSummaryUseCase` ainda não encaminha `tx.taxes` para `withheldTaxAmount`.
- **Separação de domínios (Regra 33/85):** o motor de proventos NUNCA infere alíquota tributária estatutária; apenas registra `withholdingTax` efetivamente comprovado na fonte. Regras tributárias permanecem isoladas em `@atlas/tax-engine`.

---

## H. Existing Performance Integration

Auditado em `packages/performance-engine/src/position-performance.ts`, `packages/performance-engine/src/index.ts` e `apps/api/src/application/performance/get-foreign-performance.use-case.ts`:

- **Doméstico (TWR):** `toPositionCapitalFlow` classifica explicitamente `DIVIDEND`, `JCP` e `FII_INCOME` como **não sendo fluxos externos** (`return null`). Como o Atlas não mantém um caixa operacional automático, o TWR doméstico mede retorno de preço/capital sem duplicar proventos.
- **Internacional (Avenue/USD):** `GetForeignPerformanceUseCase` agrega `DIVIDEND` USD separadamente (`gross`, `withholding`, `net`) usando `incomeTx.taxes`.
- **Prevenção de dupla contagem:** proventos provisionados (não pagos) nunca devem entrar em retorno realizado nem em fluxo de caixa de performance.

---

## I. Existing XP Reconciliation Integration

Auditado em `apps/api/src/application/portfolio-audit/patrimony-reconciliation.ts` e `scripts/app-25a-b-r1-xp-atlas-reconcile.ts`:

- A reconciliação patrimonial XP × Atlas já define o bucket explícito `INCOME_RECEIVABLE` (`PatrimonyRowKind = 'INCOME'`), separado de `POSITION` e `CASH_OR_BALANCE`.
- **Caso real documentado (`historico_30_11_2026.pdf`):**
  - Total XP Proventos Provisionados: **R$ 1.609,01** distribuídos em **25 lançamentos** (ISAE4, VIVT3, PETR4, TAEE11, FLRY3, HYPE3, COGN3, EGIE3).
  - Desses 25 lançamentos, **5 possuem data de pagamento `Indefinido`** (4 de HYPE3 @ R$ 58,50 e 1 de EGIE3 @ R$ 152,37).
- **Conexão de produto:** o novo módulo de Proventos **DEVE** ser a fonte canônica futura do bucket `INCOME_RECEIVABLE` (`receivableBalance = sum(provisioned not paid)`), sem nunca duplicar valor com posição de ativo ou saldo em caixa.
- **Auditoria de Caixa (Cash Model):** o Atlas hoje **não** possui tabela de saldo em caixa operacional (`hasCashBalanceTable: false`, `0` transações `DEPOSIT`/`WITHDRAWAL`/`FEE`/`TAX` em `atlas_local`). Portanto, ao transicionar `PROVISIONED -> PAID`, `receivableBalance` diminui e `receivedIncome` aumenta; a integração com saldo de caixa operacional fica documentada para fase futura de Cash Ledger.

---

## J. Owner DB Income Inventory

Auditoria estritamente **read-only** executada em `127.0.0.1:5434/atlas_local` (`scripts/app-26a-income-owner-db-audit.ts`, artefato `hv-logs/app-26a-income-data-coverage.json`):

| Métrica | Valor Real (Owner DB) |
| --- | --- |
| Total de Carteiras / Contas / Ativos | 5 carteiras / 6 contas / 69 ativos |
| Total de Transações no Ledger | **172** (`2019-11-28` a `2026-11-14`) |
| Transações BRL no Ledger | **160** (149 `BUY`, 8 `SELL`, 3 `TRANSFER_IN`) |
| Transações USD no Ledger | **12** (10 `BUY`, 1 `SPLIT`, 1 `DIVIDEND`) |
| **Total de Eventos de Proventos (Geral)** | **1** |
| **Total de Proventos BRL (`DIVIDEND`/`JCP`/`FII_INCOME`)** | **0** |
| **Total de Proventos USD (`DIVIDEND`)** | **1** (`CRM`, NYSE, `2026-09-10`, bruto `0.4` USD, IR `0.12` USD, fonte `CSV:AVENUE`) |
| Anos cobertos (Geral / BRL) | `["2026"]` (USD) / `[]` (BRL) |
| Evento mais antigo / mais recente | `2026-09-10` / `2026-09-10` (USD) |
| SHA-256 dos registros de proventos (baseline) | `eb3f917802bdba2ff7b7fd77faade41d24a470021970dfa32824cb64dc4be20d` |

**Completude de campos no único evento existente (CRM USD):**
- Presentes (1/1): `tradeDate`, `amount`, `taxes`, `externalId`, `provider`, `notes`.
- Ausentes (0/1): `settlementDate`, `quantity`, `unitPrice`, `recordDate`, `exDate`, `declaredDate`, `status`.

---

## K. Historical Coverage

**Matriz de Cobertura — Carteira Brasil (BRL):**

| Ano | Dividendos (BRL) | JCP (BRL) | FII (BRL) | Completeness |
| --- | --- | --- | --- | --- |
| 2019 | 0 | 0 | 0 | `INSUFFICIENT_DATA` |
| 2020 | 0 | 0 | 0 | `INSUFFICIENT_DATA` |
| 2021 | 0 | 0 | 0 | `INSUFFICIENT_DATA` |
| 2022 | 0 | 0 | 0 | `INSUFFICIENT_DATA` |
| 2023 | 0 | 0 | 0 | `INSUFFICIENT_DATA` |
| 2024 | 0 | 0 | 0 | `INSUFFICIENT_DATA` |
| 2025 | 0 | 0 | 0 | `INSUFFICIENT_DATA` |
| 2026 | 0 | 0 | 0 | `INSUFFICIENT_DATA` |

**Matriz de Cobertura — Carteira Internacional (USD, fora do escopo BRL):**

| Ano | Dividendos (USD) | JCP (USD) | FII (USD) | Completeness |
| --- | --- | --- | --- | --- |
| 2026 | 1 (USD 0.40 bruto / 0.12 IR) | 0 | 0 | `PARTIAL` |

**Nota crítica (Regra 101):** A ausência de proventos BRL no banco **NÃO** significa que o investidor recebeu R$ 0,00 — significa que os importadores B3 atuais (`B3_MOVEMENT` descarta proventos como `CASH_ONLY` e `B3_EVENTS` não é suportado) ainda não ingeriram o histórico de proventos brasileiros.

---

## L. Provisioned Coverage

- **Eventos provisionados/futuros no Owner DB:** `0` (`hasProvisionedEntityInDb: false`, `futureDatedIncomeTransactionsInDb: 0`).
- **Evidência local externa (XP PDF 2026-11-30):** 25 proventos provisionados somando **R$ 1.609,01**, sendo 20 com data de pagamento definida (entre `2026-12-07` e `2028-12-20`) e 5 com data `Indefinido`.
- **Conclusão:** O Atlas hoje **não** possui dados internos para provisionar pagamentos futuros automaticamente sem importação de extrato oficial (B3 Proventos a Receber / corretora) ou integração com provedor corporativo oficial (APP-26D).

---

## M. Received vs Provisioned Semantics

| Conceito de Produto | Estados Canônicos | Definição Rigorosa | Entra em Recebido? | Entra em Provisionado / Receivable? |
| --- | --- | --- | --- | --- |
| `RECEBIDO` | `PAID` | Pagamento/liquidação efetiva registrada no ledger. | **SIM** | **NÃO** |
| `PROVISIONADO` | `ENTITLED`, `PAYABLE` | Evento oficial com direito comprovado (quantidade elegível > 0 na Data COM ou extrato oficial de custódia), ainda não pago. | **NÃO** | **SIM** |
| *(Não provisionado)* | `ANNOUNCED` | Anúncio corporativo sem comprovação de custódia/direito (fail-closed). | **NÃO** | **NÃO** |
| *(Cancelado)* | `CANCELLED` | Evento revogado/cancelado pela emissora. | **NÃO** | **NÃO** |
| `ESTIMADO` | *(Out of scope)* | Projeção estatística/histórica. **Proibido no MVP.** | **NÃO** | **NÃO** |

---

## N. Eligibility-Date Quantity

- **Regra:** `eligibleQuantity` deve ser calculada na **Data COM (`recordDate`)** via `PortfolioReplayEngine.replay({ portfolioId, transactions, asOfDate: recordDate })`, **nunca** usando a quantidade atual da carteira.
- **Ações corporativas:** o `PortfolioReplayEngine` já trata deterministicamente `SPLIT`, `REVERSE_SPLIT`, `BONUS`, `SUBSCRIPTION`, `TRANSFER_IN`/`TRANSFER_OUT`, `RECEIPT_CONVERSION` e `OPENING_POSITION` até `asOfDate`.
- **Custo desconhecido (caso FESA4):** posições com `costBasisStatus === 'INCOMPLETE'` (ex.: `OPENING_POSITION` sem `totalCost`) possuem `quantity` exata e válida para elegibilidade de proventos. Base de custo e direito a provento são domínios independentes.

---

## O. Dates Contract

Todas as datas econômicas utilizam `LocalDate` (`YYYY-MM-DD`, imunes a fuso horário):

1. `declaredDate`: data de aprovação/anúncio oficial.
2. `recordDate` (**Data COM**): última data em que a custódia garante direito ao provento. Única data válida para `eligibleQuantity`.
3. `exDate` (**Data EX**): primeiro pregão sem direito ao provento.
4. `paymentDate`: data efetiva (para `PAID`) ou prevista (para `PROVISIONED`) de pagamento. Se ausente em evento provisionado, classificar explicitamente como `CONFIRMED_PAYMENT_DATE_UNKNOWN` — nunca forçar um mês.

---

## P. Gross / Tax / Net Contract

- **Aritmética:** exclusivamente `Decimal.js` encapsulado via `@atlas/domain` (`Money`, `Quantity`). Proibido JS `number`/float.
- **Fórmulas:**
  - `grossAmount = eligibleQuantity × amountPerShare` (quando baseado em valor unitário) ou `grossAmount` explícito.
  - Se `withholdingTax !== null`: `netAmount = grossAmount - withholdingTax`.
  - Se `withholdingTax === null`: `netAmount = grossAmount` (**nunca inferir IRRF** no motor de proventos).
- **Precisão e Arredondamento:**
  - Armazenamento/cálculo interno: `NUMERIC(38,18)` (até 18 casas decimais, sem arredondamento intermediário).
  - Exibição monetária: 2 casas decimais (`HALF_UP` apenas na fronteira de apresentação).
  - Exibição de valor por ação/cota: 4 casas decimais.
  - IR retido: valor exato registrado pela fonte.

---

## Q. Event Identity

Identidade determinística estável (`identityKey`) composta por SHA-256 de:

`portfolioId | accountId | assetId | incomeType | entitlementDate (recordDate ?? exDate ?? paymentDate ?? declaredDate) | sourceIdentity`

Permite que o mesmo evento evolua de `ANNOUNCED -> ENTITLED -> PAYABLE -> PAID` (ou receba atualização de `paymentDate`/`amountPerShare`) mantendo a mesma identidade lógica sem duplicidade.

---

## R. Idempotency

- Reimportar o mesmo `(identityKey, status, revision)` é um no-op determinístico.
- Para eventos `PAID`, a unicidade no ledger continua garantida por `@@unique([portfolioId, provider, externalId])` + vínculo 1:1 via `paidTransactionId`.

---

## S. Provisioned → Paid Transition

- Quando o pagamento ocorre, uma nova revisão append-only com `status = 'PAID'` e `paidTransactionId` é gravada sob o mesmo `identityKey`.
- Na projeção canônica:
  - `receivableBalance` reduz exatamente pelo valor do evento (ex.: `150 -> 0`).
  - `received` aumenta exatamente pelo valor pago (ex.: `+150`).
  - Contagem de eventos canônicos permanece inalterada (**zero double count**).

---

## T. Monthly Aggregation

- **Série Recebida:** agrupada pelo mês de `paymentDate` (apenas `status === 'PAID'`).
- **Série Provisionada:** separada, agrupada pelo mês previsto de `paymentDate` (apenas `status IN ('ENTITLED', 'PAYABLE')` com `paymentDate !== null`).
- **Sem data de pagamento:** eventos `CONFIRMED_PAYMENT_DATE_UNKNOWN` entram em `receivableBalance` e em lista própria no calendário, nunca em um mês arbitrário.
- **Campos por mês (Jan–Dez):** `dividendsGross`, `jcpGross`, `jcpTax`, `jcpNet`, `fiiIncome`, `otherIncome`, `grossTotal`, `taxTotal`, `netTotal`, `eventCount`, `dataQuality`.

---

## U. Annual Aggregation

Por ano calendário (`received` apenas):
- `year`, `priorYear`, `totalReceivedGross`, `totalReceivedTax`, `totalReceivedNet`, `monthlyAverageNet`, `highestMonth`, `lowestMonth`, `ytdReceivedNet`, `dataQuality`.

---

## V. TTM

Janela móvel dos últimos 12 meses calendário (`Trailing 12 Months`, somente `received`):
- `windowStart`, `windowEnd`, `grossIncome`, `taxTotal`, `netIncome`, `monthlyAverageNet` (`netIncome / 12`), `payingAssetsCount`, `contributionByAsset`, `dataQuality`.

---

## W. Comparatives

Todos os comparativos operam **estritamente sobre `received` vs `received`** (nunca misturando `provisioned`):
- **MoM:** mês atual vs mês anterior.
- **Same Month YoY:** ex.: `Dez/2026 vs Dez/2025`.
- **YTD YoY:** `YTD atual vs mesmo período do ano anterior`.
- **Guarda anti-crescimento enganoso:** se qualquer período comparado tiver qualidade `PARTIAL` ou `INSUFFICIENT_DATA`, `comparable = false` e `deltaPercent = null`.

---

## X. Calendar Contract

`Próximos pagamentos` exibe **SOMENTE** eventos confirmados (`PROVISIONED`), divididos em:
1. `dated`: ordenados cronologicamente por `paymentDate ASC` (`paymentDate`, `ticker`, `incomeType`, `grossAmount`, `withholdingTax`, `netAmount`, `status`, `provenance`).
2. `unknownPaymentDate`: eventos `CONFIRMED_PAYMENT_DATE_UNKNOWN` com explicação clara.

---

## Y. History Contract

Tabela `Histórico de proventos` com colunas completas (`Período`, `Ativo`, `Tipo`, `Data COM`, `Ex-Date`, `Pagamento`, `Qtd. Elegível`, `Valor/Unidade`, `Bruto`, `IR`, `Líquido`, `Status`), drill-down de provenance por linha e filtros por `ano`, `mês`, `ativo`, `tipo`, `conta` e `status (Recebido / Provisionado)`, com paginação por cursor.

---

## Z. Data Quality

Qualidade propagada em 4 níveis (`event`, `month`, `aggregate`, `comparative`) usando os estados canônicos:
- `COMPLETE`: cobertura completa para o período/evento.
- `PARTIAL`: cobertura parcial ou campos corporativos opcionais ausentes; suprime variações percentuais enganosas.
- `INSUFFICIENT_DATA`: sem dados históricos suficientes (caso atual do Owner DB em BRL).

---

## AA. Brazilian vs International Scope

- **MVP:** estritamente `BRL` / carteira brasileira.
- **Avenue / USD:** estritamente excluído dos totais brasileiros (`excludedForeignEventsCount` reportado explicitamente). Nunca converter USD para BRL implicitamente.
- **Extensão futura:** contextos separados `Brazil (BRL)` e `International (USD)` com alternador explícito.

---

## AB. Architecture Options

| Critério | Opção A: Tudo em `transactions` | Opção B: Domínio separado sem ledger | Opção C: Híbrido Canônico (Selecionada) |
| --- | --- | --- | --- |
| Provisionado antes do pagamento | Quebra append-only / fabrica evento | Sim | **Sim (sem tocar no ledger)** |
| Idempotência e revisões auditáveis | Ruim (exige mutação) | Bom | **Excelente (revisões append-only)** |
| Preserva Ledger como Source of Truth | Sim | Quebra arquitetura Atlas | **Sim (`paidTransactionId`)** |
| Provenance completa | Limitada a `notes` | Sim | **Sim (estruturada)** |
| Integração Tax / Performance / XP | Risco de contaminação | Reescrita ampla | **Unificada via `@atlas/income-engine`** |
| Motor único UI + Excel | Não resolve dispersão | Sim | **Sim (Single Aggregation Core)** |

---

## AC. Selected Architecture

**SELECIONADA: Opção C — Híbrido Canônico (`Append-Only Income Events + Paid Transaction Projection + Pure Shared packages/income-engine`).**

- Eventos provisionados e suas revisões (`ANNOUNCED -> ENTITLED -> PAYABLE -> PAID`) residem no domínio de Income Events com provenance completa e `eligibleQuantity` derivada do `PortfolioReplayEngine(asOfDate = recordDate)`.
- Ao liquidar (`PAID`), vincula-se via `paidTransactionId` à `IncomeTransaction` imutável do ledger (garantindo zero duplicidade e preservando 100% da integridade do ledger).
- Um único pacote puro `packages/income-engine` (a ser criado na fase **APP-26B**) provê todas as agregações para Dashboard, Excel Proventos, bucket `INCOME_RECEIVABLE` da Reconciliação XP e alimentação de eventos pagos ao Tax Engine.

---

## AD. Persistence Recommendation

- **Modelo de estado:** `Append-only state transitions + canonical current projection` (Opção B/C do item 51, alinhada a `CostBasisEvidenceRecord` e `MarketQuoteRevisionRecord`).
- **Estrutura recomendada para APP-26B (sem migration em APP-26A):**
  - Tabela `income_event_revisions` (append-only) com índice único `(portfolio_id, identity_key, revision)` e `paid_transaction_id` nullable FK para `transactions(id)`.
  - Projeção determinística do estado atual por `identity_key` (ou materialização em `income_events` atualizada de forma transacional a partir das revisões).

---

## AE. API Contract

Endpoints read-only recomendados para **APP-26B** (seguindo convenção `/api/v1/portfolios/:portfolioId/*`, não implementados nesta fase):

- `GET /api/v1/portfolios/:portfolioId/income/summary?currency=BRL&referenceDate=YYYY-MM-DD&accountId=`
- `GET /api/v1/portfolios/:portfolioId/income/monthly?year=YYYY&compareYear=YYYY&currency=BRL&accountId=`
- `GET /api/v1/portfolios/:portfolioId/income/upcoming?currency=BRL&accountId=`
- `GET /api/v1/portfolios/:portfolioId/income/history?year=&month=&assetId=&incomeType=&accountId=&status=&currency=BRL&cursor=&limit=`

---

## AF. UX Information Architecture

- **Entrada principal:** `Proventos` (promovendo `/portfolio/income` no Web e nova rota dedicada em `apps/atlas-app`, mantendo as 5 áreas canônicas do shell).
- **Header:** título `Proventos`, subtítulo `"Acompanhe rendimentos recebidos e pagamentos já confirmados."`, badge de escopo `Carteira Brasil (BRL)` e banner de qualidade quando `dataQuality !== COMPLETE`.
- **Cards superiores (4 + 1 opcional):** `Recebido no mês`, `Provisionado no mês`, `Últimos 12 meses`, `Média mensal 12m` (+ opcional `Recebido no ano`). **Sem YOC/DY no MVP** (custo incompleto em posições como FESA4).
- **Prioridade:** página consolidada primeiro; aba `Proventos` em Asset Detail em etapa posterior.

---

## AG. Dashboard Wire Contract

Definido em `hv-logs/app-26a-income-dashboard-ux-contract.json`:
- Gráfico mensal Jan–Dez com séries separadas `Recebido` (`colors.positive`) e `Provisionado` (`colors.accent`), toggle de comparação anual (`2026 vs 2025`) com guarda de qualidade, e visão empilhada por tipo (`Dividendos`, `JCP`, `FII`, `Outros`).
- Seção `Próximos pagamentos` (somente confirmados, com subseção para data de pagamento desconhecida).
- Seção `Maiores pagadores` com drill-down para detalhe do ativo.
- Tabela `Histórico de proventos` com badges `Recebido` / `Provisionado`, filtros completos e inspeção de provenance.

---

## AH. Future Provider Integration

Somente na fase **APP-26D** (após fundação e UI prontas):
- Conectar fonte oficial/provedor corporativo (ou importadores B3 `Proventos a Receber` / `B3 Movimentação` já em APP-26B/C) gravando revisões com `provenance.sourceType`, `observedAt`, `officialEventRef` e `sourceIdentity`.
- Motor fail-closed calcula `eligibleQuantity` na Data COM via `PortfolioReplayEngine` e só promove de `ANNOUNCED` para `ENTITLED`/`PAYABLE` se `eligibleQuantity > 0`.

---

## AI. Risks

1. **Histórico BRL zerado no Owner DB:** exige ativar importação de proventos B3 (`B3_MOVEMENT` / `B3_ANNUAL_REPORT` / `B3_EVENTS`) para que o dashboard exiba dados reais passados e provisionados.
2. **Dupla contagem na transição `PROVISIONED -> PAID`:** mitigada por `identityKey` determinística e vinculação `paidTransactionId`.
3. **Divergência entre UI, Excel e Fiscal:** mitigada pela consolidação em `packages/income-engine`.
4. **Eventos sem data de pagamento (`Indefinido`):** mitigada por `CONFIRMED_PAYMENT_DATE_UNKNOWN`.
5. **Ausência de Cash Ledger:** documentada; transição de pagamento atualiza `receivableBalance` e `received` sem fabricar saldo bancário.

---

## AJ. Tests

Suíte executada com **`14 passed (14)`** (`57ms`) via `pnpm exec vitest run --config vitest.api.config.ts tests/api/app-26a-income-dashboard-discovery.test.ts`, cobrindo integralmente os requisitos 160–173:
- `160. RECEIVED` — eventos pagos contabilizados em recebidos;
- `161. PROVISIONED` — provisionados isolados, `ANNOUNCED` fail-closed, `CONFIRMED_PAYMENT_DATE_UNKNOWN` não forçado em mês;
- `162. NO DOUBLE COUNT` — transição `PROVISIONED -> PAID` (150 → 0 em provisionado, +150 em recebido) + idempotência;
- `163. JCP` — bruto R$ 100 / IR R$ 15 / líquido R$ 85 exatos + zero IR inferido quando ausente;
- `164. FII` — rendimento FII R$ 120 exato;
- `165. MONTHLY` — série mensal Jan–Dez exata;
- `166. ANNUAL` — YTD R$ 305 líquido (100 + 85 + 120) exato;
- `167. TTM` — janela 12 meses exata (bruto, líquido, média mensal, pagadores);
- `168. YoY` — YTD YoY, Same-Month YoY e MoM exatos;
- `169. MISSING HISTORY` — qualidade `PARTIAL` suprime percentual de crescimento enganoso;
- `170. ELIGIBLE QTY` — quantidade na Data COM via `PortfolioReplayEngine` (com `SPLIT` e `OPENING_POSITION` de custo desconhecido tipo FESA4);
- `171. DECIMAL` — zero drift IEEE 754;
- `172. INTERNATIONAL` — USD excluído do agregado BRL;
- `173. OWNER DB & ARTIFACTS` — validação dos 6 artefatos JSON e verificação live read-only de delta zero no Owner DB.

*(Regressão completa desnecessária em discovery pura: 0 arquivos de produção modificados e 0 migrations criadas.)*

---

## AK. Owner DB Integrity

- **Baseline Pré-Auditoria (`127.0.0.1:5434/atlas_local`):** `totalTransactions = 172`, `totalIncomeEvents = 1`, `incomeEventsSha256 = eb3f917802bdba2ff7b7fd77faade41d24a470021970dfa32824cb64dc4be20d`.
- **Verificação Pós-Auditoria (Teste 173):** idêntica (`delta = 0`). Zero mutações executadas.

---

## AL. Final Verdicts

### Respostas Obrigatórias de Produto & Arquitetura (Itens 177–181)

1. **O que o Atlas já tem hoje relacionado a proventos?**  
   Tipos `DIVIDEND`, `JCP` e `FII_INCOME` no ledger (`Transaction` com `amount` e `taxes?`), replay histórico por `asOfDate` no `PortfolioReplayEngine`, exportação Excel com aba `Proventos`, cálculo fiscal anual em `@atlas/tax-engine`, inteligência básica de renda histórica (`GetPortfolioIncomeUseCase` + `@atlas/portfolio-strategy`), bucket `INCOME_RECEIVABLE` na reconciliação XP e importação de dividendos USD via Avenue.
2. **O que falta para entregar a tela completa?**  
   (a) Domínio e persistência append-only para proventos provisionados com ciclo de vida (`ANNOUNCED -> ENTITLED -> PAYABLE -> PAID`), datas corporativas (`declaredDate`, `recordDate`, `exDate`, `paymentDate`) e provenance; (b) motor puro compartilhado (`packages/income-engine`) com bruto/IR/líquido, mensal/anual/TTM/YoY e qualidade de dados; (c) importadores B3 para proventos recebidos e `Proventos a Receber`; (d) novos endpoints `/income/summary|monthly|upcoming|history` e unificação do Excel; (e) dashboard visual `Proventos`.
3. **O histórico atual do Owner DB é suficiente para mostrar valores reais passados?**  
   **NÃO.** O Owner DB (`atlas_local`) possui **0 proventos BRL** (apenas 1 dividendo USD da Avenue). A qualidade histórica BRL atual é `INSUFFICIENT_DATA`. É obrigatório importar o histórico de proventos B3 antes de exibir métricas históricas reais sem estado vazio/incompleto.
4. **O Atlas possui hoje dados suficientes para provisionar pagamentos futuros automaticamente sem provider externo?**  
   **NÃO.** Não há eventos corporativos futuros nem datas COM/pagamento persistidos no banco. O provisionamento sem provider externo só é possível via importação de arquivos oficiais do investidor (ex.: B3 `Proventos a Receber` / extrato XP) até a integração com provedor oficial na fase APP-26D.
5. **Arquitetura recomendada:**  
   **Opção C — Híbrido Canônico** (`income_event_revisions` append-only + projeção canônica por `identityKey` vinculada a `transactions.id` quando `PAID` + motor puro compartilhado `packages/income-engine`).

### Códigos de Veredito

- `APP_26A_CURRENT_INCOME_CAPABILITIES_MAPPED`
- `APP_26A_RECEIVED_VS_PROVISIONED_CONTRACT_DEFINED`
- `APP_26A_MONTHLY_ANNUAL_AGGREGATION_CONTRACT_VALIDATED`
- `APP_26A_PROVISIONED_TO_PAID_NO_DOUBLE_COUNT_VALIDATED`
- `APP_26A_OWNER_INCOME_DATA_COVERAGE_AUDITED`
- `APP_26A_INCOME_ARCHITECTURE_SELECTED`
- `APP_26A_INCOME_DASHBOARD_UX_CONTRACT_DEFINED`
- `APP_26A_ZERO_OWNER_DB_MUTATION_VALIDATED`
- `APP_26A_ZERO_PROVIDER_CALLS_VALIDATED`
- `APP_26A_READY_FOR_IMPLEMENTATION_DECISION`

---

## AM. Recommended Implementation Phases

1. **`APP-26B — Income Domain, Persistence & Aggregation Foundation`**
   - Criar `packages/income-engine` (pure TypeScript + Decimal.js via `@atlas/domain`).
   - Migration append-only para `income_event_revisions` + projeção canônica por `identityKey` + link `paidTransactionId`.
   - Endpoints `GET /api/v1/portfolios/:portfolioId/income/{summary,monthly,upcoming,history}`.
   - Unificar `portfolio-export.mapper.ts` (Excel Proventos), `GetAnnualInvestmentIncomeSummaryUseCase` (repassar `taxes`) e bucket `INCOME_RECEIVABLE` da reconciliação XP sobre o mesmo motor.
   - Habilitar importação de proventos B3 (recebidos + `B3_EVENTS` Proventos a Receber) para popular o histórico BRL real.
2. **`APP-26C — Proventos Dashboard UI`**
   - Implementar a tela consolidada `Proventos` (cards superiores, gráfico mensal Jan–Dez Recebido vs Provisionado, comparativo anual com guarda de qualidade, calendário `Próximos pagamentos`, maiores pagadores e tabela `Histórico de proventos` com provenance).
   - Em etapa secundária, adicionar aba `Proventos` em Asset Detail.
3. **`APP-26D — Confirmed Income Auto-Provisioning`**
   - Conectar fonte/provedor corporativo oficial com trilha de provenance completa e validação fail-closed via `PortfolioReplayEngine(asOfDate = recordDate)`.
