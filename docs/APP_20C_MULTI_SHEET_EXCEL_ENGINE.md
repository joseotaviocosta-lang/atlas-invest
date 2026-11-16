# PROJECT ATLAS — APP-20C

## 0.3.0 MULTI-SHEET EXCEL ENGINE — POSIÇÕES, PROVENTOS & MOVIMENTAÇÕES

---

### 1. Resumo Executivo e Status da Fase

- **Fase de Origem:** `APP_20B_0_3_0_SCOPE_READY`
- **Fase Atual:** `APP-20C`
- **Status Homologado:** `APP_20C_MULTI_SHEET_EXCEL_ENGINE_READY`
- **Branch Ativa:** `feature/0.3.0-reporting-expansion`
- **Versão de Produto:** `0.2.0` (inalterada; sem bump de versão nesta fase)
- **Tag Estável Anterior:** `v0.2.0`
- **Banco de Dados:** 50 migrations intactas (`NO_SCHEMA_CHANGE`)
- **Git Push:** `NOT_EXECUTED` (proibição estrita cumprida)

---

### 2. Arquitetura do Workbook Multi-Sheet

O engine de exportação Excel em `@atlas/import-engine` (`packages/import-engine/src/excel-export.ts`) foi expandido a partir da base pura da `0.2.0` para gerar workbooks analíticos contendo três abas ordenadas canonicamente:

1. **Aba 1: `Posições`**
   - Mantém 100% de compatibilidade estrutural e visual com a versão estável `0.2.0`.
   - Cabeçalhos: Ticker, Nome do Ativo, Classe, Quantidade, Preço Médio (R$), Custo Total (R$), Cotação Atual (R$), Posição Atual (R$), Ganho / Perda (R$), Rentabilidade (%), Instituição / Custódia.
   - Preserva linhas de título com metadados do investidor, timestamp de geração, congelamento de painéis (`frozen panes`) e autofiltro.

2. **Aba 2: `Proventos`**
   - Modela proventos creditados/anunciados (`DIVIDEND`, `JCP`, `FII_INCOME`).
   - Cabeçalhos: Data Com, Data de Pagamento, Ticker, Nome do Ativo, Tipo de Provento, Quantidade Base, Valor Bruto (R$), IR Retido (R$), Valor Líquido (R$), Instituição / Corretora.
   - Mapeamento semântico de tipos:
     - `DIVIDEND` -> `Dividendo`
     - `JCP` -> `Juros sobre Capital Próprio`
     - `FII_INCOME` -> `Rendimento FII`
   - Formatação explícita com duas casas decimais monetárias e autofiltro.

3. **Aba 3: `Movimentações`**
   - Modela o histórico transacional auditável do Transaction Ledger (append-only source of truth).
   - Cabeçalhos: Data do Pregão, Data de Liquidação, Ticker, Nome do Ativo, Operação, Quantidade, Preço Unitário (R$), Valor Total (R$), Taxas / Custos (R$), Instituição / Corretora.
   - Mapeamento semântico de operações:
     - `BUY` -> `Compra`
     - `SELL` -> `Venda`
     - `DIVIDEND` -> `Dividendo`
     - `JCP` -> `Juros sobre Capital Próprio`
     - `FII_INCOME` -> `Rendimento FII`
     - `SPLIT` -> `Desdobramento`
     - `REVERSE_SPLIT` -> `Grupamento`
     - `BONUS` -> `Bonificação`
     - `AMORTIZATION` -> `Amortização`
     - `TRANSFER_IN` -> `Transferência (Entrada)`
     - `TRANSFER_OUT` -> `Transferência (Saída)`

---

### 3. Invariantes de Negócio e Princípios Inegociáveis

1. **One Source of Truth (Zero Recalculation):**
   - O exporter opera estritamente como serializador in-memory (`ExcelJS`). Ele **NÃO** calcula preço médio, rentabilidade, IR nem posições. Ele consome diretamente os Value Objects e DTOs já derivados pelo `PortfolioEngine` e `TransactionLedger`.
2. **Imutabilidade e Segurança Decimal:**
   - O exporter opera com strings decimais sanitizadas e converte para número apenas no momento da escrita na célula com formato monetário `R$ #,##0.00` ou numérico `#,##0.00000000`, evitando qualquer desvio ou float impreciso no domínio.
3. **Proteção Contra Formula Injection (CSV/Excel Injection):**
   - A função `sanitizeExcelText` é aplicada em todos os campos textuais de todas as 3 abas (tickers, nomes de ativos, nomes de corretoras, rótulos de tipo de evento). Prefixos como `=`, `+`, `-`, `@`, `\t`, `\r` são prefixados com apóstrofo `'`.
4. **Tratamento de Datas Civis UTC / Timezone Safe:**
   - Datas econômicas (`tradeDate`, `settlementDate`, `paymentDate`, `declaredDate`) no padrão `YYYY-MM-DD` são convertidas diretamente para string legível `DD/MM/YYYY` sem passagem por `new Date(string)` em timezone local, prevenindo off-by-one de fuso horário.
5. **Determinismo Absoluto na Ordenação:**
   - **Proventos:** Ordenação canônica por `(paymentDate ASC, ticker ASC, type ASC, grossAmount ASC)`.
   - **Movimentações:** Ordenação canônica por `(tradeDate ASC, createdAt ASC, sortKey ASC)`.

---

### 4. Cobertura de Testes e Benchmarks

- **Suíte de Testes da APP-20C:** `tests/import-engine/app-20c-multi-sheet-excel.test.ts` (13 testes, 100% aprovados).
  - Teste de backward compatibility: buffers gerados sem `incomes`/`transactions` contêm exatamente 1 worksheet.
  - Teste de 3 worksheets: verificação estrita de nomes `Posições`, `Proventos`, `Movimentações` e ordem de índices.
  - Teste de sanitização contra Formula Injection: `=SUM(...)`, `@EXTERN(...)`, `+100` escapados em todas as 3 abas.
  - Teste de ordenação determinística de proventos e movimentações.
  - Teste de integridade de datas timezone-safe (`2026-05-15` -> `15/05/2026`).
  - Teste de tolerância a payloads parciais ou vazios (criação correta dos cabeçalhos mesmo sem registros).
  - **Volume Benchmark (Gate T):** Exportação de 50 posições, 500 proventos e 1.000 movimentações concluída em **1.476ms** (tamanho: 52.83 KB), bem abaixo do teto de 2.000ms.
- **Regressão Global do Import Engine:** 25 arquivos de teste, 270/270 testes aprovados (`pnpm test:import-engine`).
- **Regressão Global do Desktop App:** 36 arquivos de teste, 349/349 testes aprovados (`pnpm test:app`).
- **Verificação de Tipos TypeScript:** `@atlas/import-engine` e `@atlas/api` com zero erros de tipo (`tsc --noEmit`).

---

### 5. Auditoria de Governança

- **Branch:** `feature/0.3.0-reporting-expansion`
- **Product Version:** `0.2.0`
- **Prisma Migrations:** 50 migrações intactas.
- **Git Push:** `NOT_EXECUTED`.
