# Project Atlas — Discovery Arquitetural e Escopo da Versão 0.3.0 (APP-20B)

**Data de Emissão:** 16 de Novembro de 2026  
**Status Oficial:** `APP_20B_0_3_0_SCOPE_READY`  
**Baseline Estável de Origem:** `Atlas 0.2.0` (`a7053c706de692e2c86dbd199029644c8326f336`, tag `v0.2.0`)  
**Estratégia de Branching Recomendada:** `feature/0.3.0-reporting-expansion`  

---

## 1. Contexto e Motivação dos Usuários de Campo

Durante a monitoria de campo controlado da versão 0.2.0 (APP-20A), 100% dos usuários demonstraram autonomia (`NO_HELP`) e aprovação da exportação para Excel e múltiplos fundamentalistas. No entanto, o caso de uso predominante que emergiu de forma espontânea foi o **Apoio Contábil e Fiscal**:
1. Investidores e seus contadores precisam conferir proventos recebidos ao longo do ano para preenchimento de informes de rendimentos isentos e tributação exclusiva (JCP, Dividendos, Rendimentos de FII).
2. O histórico cronológico de movimentações é necessário para auditabilidade de eventos societários e compras/vendas.
3. A declaração anual de ajuste de IRPF exige a discriminação do custo histórico de aquisição em 31/12 (Bens e Direitos), sem mistura com cotações de mercado.

---

## 2. Auditoria da Arquitetura Atual de Exportação Excel

O motor `@atlas/import-engine` (`packages/import-engine/src/excel-export.ts`) foi construído com as seguintes invariantes inegociáveis:
- **`ONE_SOURCE_OF_TRUTH`**: Zero cálculo financeiro ou derivação paralela dentro do motor Excel. Os dados vêm prontos e auditados dos read models da API/Engines.
- **`DECIMAL_SAFETY`**: Valores monetários e quantitativos são convertidos via strings canônicas para formatos numéricos do ExcelJS com máscaras explícitas (`R$ #,##0.00`, `0.00%`).
- **`ZERO_FORMULA_INJECTION`**: Sanitização automática prefixando aspas simples (`'`) em strings iniciadas por `=`, `+`, `-`, `@`, `\t` ou `\r`.
- **`PURE_CORE`**: O motor opera puramente em memória, retornando `Buffer` / `Uint8Array`.

### Como Expandir para Multi-Sheet sem Regressão
Atualmente, o método `exportPortfolioPositionsToExcelBuffer` gera uma única planilha chamada `"Posições"`. A extensão proposta (`exportPortfolioMultiSheetToExcelBuffer`) preserva a planilha `"Posições"` como a primeira aba (idêntica ao contrato da 0.2.0) e adiciona subsequentemente:
- Aba 2: `"Proventos"` (Dividendos, JCP e Rendimentos de FII);
- Aba 3: `"Movimentações"` (Histórico do livro-razão cronológico).

---

## 3. Investigação dos Candidates (CAND-030-001 a CAND-030-004)

### 3.1. CAND-030-001: Aba de Proventos no Excel
- **Disponibilidade no Domínio:** A entidade `IncomeTransaction` do `@atlas/domain` (`packages/domain/src/ledger/transaction.ts`) modela expressamente os tipos `'DIVIDEND' | 'JCP' | 'FII_INCOME'` com `tradeDate`, `assetId`, `amount: Money` e `currency`.
- **Disponibilidade no Tax Engine:** O pacote `@atlas/tax-engine/annual-irpf/annual-investment-income-engine.ts` já discrimina proventos tributáveis e isentos.
- **Contrato de Colunas Proposto:**
  1. `Data` (`YYYY-MM-DD` / formatada)
  2. `Ticker`
  3. `Tipo de Provento` (`DIVIDEND` -> Dividendo, `JCP` -> Juros s/ Capital Próprio, `FII_INCOME` -> Rendimento FII)
  4. `Valor Bruto (R$)`
  5. `IR Retido na Fonte (R$)` (aplicável a JCP com alíquota padrão de 15% conforme apuração fiscal do ledger)
  6. `Valor Líquido (R$)`
  7. `Fonte / Custodiante` (nome da instituição onde o crédito ocorreu)
- **Status de Viabilidade:** `READY` (zero schema change).

### 3.2. CAND-030-002: Aba de Histórico de Transações no Excel
- **Disponibilidade no Banco e API:** A tabela `transactions` e o caso de uso `ListTransactionsUseCase` (`apps/api/src/application/transactions/list-transactions.use-case.ts`) já fornecem a listagem integral e append-only do ledger para qualquer carteira autenticada.
- **Ordenação Canônica Obrigatória:** Ordenação em 3 níveis `(tradeDate ASC, createdAt ASC, id ASC)` para garantir determinismo e reprodutibilidade idêntica.
- **Contrato de Colunas Proposto:**
  1. `Data do Negócio`
  2. `Ticker`
  3. `Operação` (`BUY`, `SELL`, `SPLIT`, `BONUS`, `AMORTIZATION`, etc.)
  4. `Quantidade`
  5. `Preço Unitário (R$)`
  6. `Valor Total (R$)`
  7. `Taxas / Custos (R$)`
  8. `Instituição / Corretora`
  9. `Origem` (`MANUAL`, `CSV`, `B3_EXTRATO`)
- **Campos Proibidos:** IDs internos do Prisma (UUIDs de banco), tokens, hashes ou dados do investidor.
- **Status de Viabilidade:** `READY` (zero schema change).

### 3.3. CAND-030-003: Relatório de Apoio ao IRPF (Bens e Direitos & Rendimentos)
- **Descoberta Crítica no Repositório:** O Atlas **já possui** o motor fiscal completo em `@atlas/tax-engine/src/annual-irpf/` (`annual-position-engine.ts`, `annual-investment-income-engine.ts`, `annual-tax-reporting-engine.ts`) e o endpoint `/api/v1/fiscal/annual/:calendarYear/review-package/export` no backend!
- **Limitação Atual no Desktop:** O frontend desktop possui uma aba básica em `TaxRoute.tsx` (`Declaração Anual DIRPF`), mas atualmente só exporta CSV preliminar ou JSON e não gera relatório consolidado em Excel/PDF para entrega direta ao contador.
- **Definição de Fronteira Legal (Escopo Seguro):** O relatório é formalmente definido como:
  > **`DOCUMENTO DE SUPORTE E CONFERÊNCIA IRPF`**
  - **NÃO É** um arquivo de transmissão oficial da Receita Federal.
  - **NÃO TRANSMITE** declarações nem gera DARFs não homologadas.
  - Informa claramente `Status de Prontidão` (`COMPLETE`, `PARTIAL`, `BLOCKED`) e os motivos de bloqueio caso haja ativos com custo anterior desconhecido (`UNKNOWN_COST_BASIS`).
- **Status de Viabilidade:** `READY_FOR_INTEGRATION` (reutilização das engines fiscais existentes, zero cálculo novo).

### 3.4. CAND-030-004: Atalhos Globais de Teclado
- **Escopo:** Adição de atalhos rápidos (`Ctrl+E` para exportar Excel na tela de carteira, `Esc` para fechar modais, `Ctrl+1` a `Ctrl+5` para navegar entre as 5 abas canônicas).
- **Status de Viabilidade:** `LOW_COST_REFINEMENT`.

---

## 4. Matriz de Capacidades Fiscais e Riscos Legais (Gate G)

| Capacidade Fiscal | Dados Disponíveis | Cálculo Existente no Repo | Risco Regulatório | Decisão para 0.3.0 |
| :--- | :---: | :---: | :---: | :---: |
| **Bens e Direitos (Custo Histórico em 31/12)** | Sim (Ledger + Replay) | Sim (`annual-position-engine.ts`) | Baixo (informativo de custo) | **INCLUIR** (Suporte Contábil) |
| **Rendimentos Isentos (Dividendos / FII)** | Sim (`IncomeTransaction`) | Sim (`annual-investment-income-engine.ts`)| Baixo (demonstrativo) | **INCLUIR** (Suporte Contábil) |
| **Rendimentos c/ Trib. Exclusiva (JCP)** | Sim (`IncomeTransaction`) | Sim (`annual-investment-income-engine.ts`)| Baixo (demonstrativo) | **INCLUIR** (Suporte Contábil) |
| **Ganhos Líquidos / Operações Comuns** | Sim (Ledger) | Sim (`annual-capital-market-summary-engine.ts`)| Médio | **INCLUIR** (Suporte Contábil) |
| **Geração Automática de DARF em Atraso** | Sim | Sim (`late-payment.ts`) | Alto | **OUT_OF_SCOPE** |
| **Transmissão Direta IRPF / Receitanet** | Não | Não | Crítico | **PROIBIDO** |

---

## 5. Avaliação de Opções de Escopo (Gate U & V)

### Opção A — Conservadora (Apenas Expansão de Planilhas)
- Multi-sheet Excel (Posições + Proventos + Movimentações).
- Atalhos de teclado.
- *Prós:* Complexidade mínima.
- *Contras:* Não atende à dor principal dos contadores sobre a posição de Bens e Direitos em 31/12.

### Opção B — Equilibrada (Recomendada Oficial)
- **Multi-sheet Excel Canônico:**
  - Posições (aba 1 - paridade 0.2.0);
  - Proventos (aba 2);
  - Movimentações (aba 3).
- **Pacote de Apoio Fiscal Anual (IRPF / Declaração Assistida):**
  - Exportação de relatório anual em Excel ou CSV estruturado com seções segregadas: Bens e Direitos (Custo em 31/12 com CNPJ quando disponível), Rendimentos Isentos e Tributação Exclusiva.
  - Indicador claro de prontidão fiscal (`COMPLETE` vs. `PARTIAL`).
- **Refinamentos Ergonômicos:**
  - Atalhos de teclado para navegação e fechamento de modais.
- *Prós:* Alto valor prático para investidor e contador; reutiliza 100% dos motores fiscais e determinísticos já testados em `packages/tax-engine`; zero criação de migrations; zero paralelismo de regras.

### Opção C — Ampla (Inclusão de Novos Fundamentals e Apuração Total)
- Tudo da Opção B + EV/EBITDA + DARF automatizada.
- *Risco:* Inclusão de dependências frágeis de APIs externas e aumento desnecessário de complexidade jurídica/fiscal.

---

## 6. Veredito de Escopo Recomendado e Meta do Release

### Frase Oficial da Versão 0.3.0
> **“Expandir o Atlas para uma ferramenta de consolidação contábil e fiscal assistida, oferecendo exportação multi-sheet de posições, proventos e movimentações, além do relatório de suporte ao IRPF (Bens e Direitos e Rendimentos), mantendo o livro-razão local como única fonte da verdade.”**

### Não-Objetivos Estritos (Non-Goals)
- Integração direta de credenciais B3 (Área do Investidor);
- Transmissão automatizada para o programa da Receita Federal;
- Recomendações automatizadas de compra/venda;
- Alterações no schema relacional de 50 migrations;
- Modificações na política de segurança de rede (loopback estrito em `127.0.0.1`).

---

## 7. Sequência de Fases Planejada para o Ciclo 0.3.0

1. **APP-20C:** Contratos Canônicos e Motor Puro de Exportação Multi-Sheet (`@atlas/import-engine`).
2. **APP-20D:** Endpoints e Integração de Proventos e Movimentações na Exportação Desktop.
3. **APP-20E:** Integração do Pacote Anual de Suporte IRPF (Bens e Direitos & Rendimentos) no Desktop.
4. **APP-20F:** Atalhos de Teclado Globais e Refinamentos de UX.
5. **APP-20G:** Release Candidate 0.3.0-rc.1, Testes E2E e Homologação.
6. **APP-20H:** Promoção para Versão Estável 0.3.0.

---

## 8. Veredito Oficial

```
APP_20B_0_3_0_SCOPE_READY
```
