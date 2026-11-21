# PROJECT ATLAS — APP-23C-R1
# Avenue Real Document Discovery: Monthly Statement & Trade Confirmation

**Data:** 2026-11-20  
**Fase:** APP-23C-R1  
**Status do Gate:** `APP_23C_R1_AVENUE_REAL_ADAPTER_READY_FOR_HUMAN_PREVIEW`  
**Escopo:** Descoberta estrutural, dicionário de campos, impressão digital (fingerprint), algoritmo de pareamento e parser determinístico para as duas famílias documentais reais da Avenue Securities LLC / Apex Clearing Corporation.

---

## 1. Contexto e Amostras Reais

Até a APP-23G-R1, o suporte à Avenue mantinha o status `DISCOVERY_REQUIRED` em razão da ausência de documentos reais emitidos pela instituição. Na presente fase, foram inspecionadas duas amostras reais fornecidas pelo usuário:

1. **Investment Account Statement mensal da Avenue (`Stmt_20261031.pdf`)**
   - Período: Outubro/2026 (6 páginas);
   - Emitente comercial: Avenue Securities LLC;
   - Custodiante / Clearing: Apex Clearing Corporation & Velocity Clearing LLC;
   - Conteúdo: Resumo da conta (Page 1), Resumo de Posições (Page 2), Atividade da Conta com Proventos e Retenções (Page 3), Caixa e Equivalentes de Caixa (Page 4) e Disclosures regulatórios (Pages 5–6).

2. **Transaction Confirmation real Avenue / Apex (`Doc_101579_CONFIRMATION...pdf`)**
   - Data do evento: 14/08/2026 (2 páginas);
   - Emitente clearing: Apex Clearing Corporation;
   - Escritório de atendimento: Avenue Securities LLC;
   - Conteúdo: Confirmação de execução de ordem de compra fracionada de STNE (StoneCo Ltd - Class A), contendo trade date, settlement date, quantidade fracionária, preço unitário, principal, taxas, valor líquido, número de negócio (`Trade#`), CUSIP e moeda nativa (USD).

Ambas as amostras reais foram armazenadas no diretório local `private-samples/avenue/`, expressamente blindadas no `.gitignore` para assegurar que nenhum dado pessoal ou financeiro real seja comitado no repositório.

---

## 2. Inspeção Técnica e Estrutura dos Arquivos PDF

### 2.1 Avenue Investment Account Statement (`Stmt_20261031.pdf`)

A análise de baixo nível da árvore de objetos do PDF revelou:
- **Streams e Compressão:** O documento possui streams comprimidos via `/FlateDecode`.
- **Codificação de Texto:** O documento **não** utiliza texto simples ASCII/Latin1 (`(...) Tj`), mas sim códigos de caracteres de 2 bytes em hexadecimal (`<0001> Tj`) mapeados através de tabelas `/ToUnicode` CMaps incorporadas (objetos 74 e 79, `/Adobe-Identity-UCS`).
- **Arquitetura de Extração:** A extração textual fiel requer a descompressão dos streams com `zlib.inflateSync`, a leitura e parse das tabelas `beginbfrange...endbfrange` dos CMaps e a decodificação dos pares hexadecimais para UTF-8.
- **Topologia de Páginas:**
  - **Página 1:** Cabeçalho da Avenue (`customer@avenue.us`, `2601 Bayshore DR.`), dados do investidor, saldos consolidados (`Total Cash & Cash Equivalents: $ 1.67`, `Securities: 1,997.01`, `Total Priced Portfolio: 1,997.01`) e sumário de proventos (`Taxable dividends: $ 0.40`, `Non-resident tax paid: $ 0.12`).
  - **Página 2 — Portfolio Summary:** Tabela de posições em custódia no fechamento do mês (`XP`, `BRK.B`, `CRM`, `JNJ`, `STNE`, `GOOGL`, `DIS`), contendo descrição, símbolo, quantidade, preço de mercado e valor de mercado.
  - **Página 3 — Account Activity:** Movimentações do período contendo seção `DIVIDENDS AND INTEREST`:
    - `09/10/2026 | Retenção Impostos sobre Dividendos CRM | $ 0.12` (Débito)
    - `09/10/2026 | Crédito dividendos CRM | $ 0.40` (Crédito)
  - **Página 4 — Cash & Cash Equivalents:** Detalhamento do saldo em caixa: `JP Morgan U.S Government Money Market: $ 1.67`, `Apex Cash: $ 0.00`, `Velocity Cash: $ 0.00`.
  - **Páginas 5–6 — Disclosures:** Disposições legais e termos de custódia (SIPC, Apex, Velocity, Avenue).

### 2.2 Avenue / Apex Transaction Confirmation (`Doc_101579_CONFIRMATION...pdf`)

- **Streams e Compressão:** Streams comprimidos via `/FlateDecode`, com fontes `/F1` a `/F4`.
- **Codificação de Texto:** Operadores padrão de texto PDF `[(...)] TJ` com strings legíveis diretamente após descompressão `zlib`.
- **Topologia:**
  - Cabeçalho: `Account Number: 6AU-69434`, `Account cleared by Apex Clearing Corporation`, `OFFICE SERVING YOU: AVENUE SECURITIES LLC`.
  - Tabela de Operação: Linhas estruturadas com colunas alinhadas:
    - `Acct Type: 1` (Cash account)
    - `B/S: B` (Buy)
    - `Trade Date: 08/14/26`
    - `Settle Date: 08/17/26`
    - `QTY: 2.53778`
    - `SYM: STNE`
    - `PRICE: 9.5477000`
    - `Principal: 24.23`
    - `COMM: 0.00`
    - `Tran Fee: 0.00`
    - `Add'l Fees: 0.00`
    - `Tag Number: O2227`
    - `Net Amount: 24.23`
    - `Trade#: AVA0817`
    - `Desc: ***STONECO LTD CLASS A COMMON SHARES`
    - `CUSIP: G85158106`
    - `Currency: USD`

---

## 3. Dicionário de Campos e Mapeamento Canônico

| Fonte Documental | Campo no Documento | Tipo Canônico Atlas | Semântica e Regras de Negócio |
|---|---|---|---|
| **Trade Confirmation** | `Trade#` (ex: `AVA0817`) | `externalId` | Identificador único de execução fornecido pela Apex Clearing. Usado na idempotência primária. |
| **Trade Confirmation** | `B/S: B` / `B/S: S` | `operation` | `B` mapeia para `BUY`; `S` mapeia para `SELL`. |
| **Trade Confirmation** | `Trade Date: 08/14/26` | `tradeDate` | Data civil `YYYY-MM-DD` (`2026-08-14`). |
| **Trade Confirmation** | `Settle Date: 08/17/26` | `settlementDate` | Data civil de liquidação `YYYY-MM-DD` (`2026-08-17`). |
| **Trade Confirmation** | `QTY: 2.53778` | `quantity` | Quantidade fracionária exata (`Quantity` decimal string, zero floats). |
| **Trade Confirmation** | `SYM: STNE` | `ticker` | Código do ativo negociado. |
| **Trade Confirmation** | `PRICE: 9.5477000` | `unitPrice` | Preço unitário de execução em USD. |
| **Trade Confirmation** | `COMM` + `Tran Fee` + `Add'l Fees` | `fees` | Soma exata de emolumentos/taxas (`0.00`). |
| **Trade Confirmation** | `Net Amount: 24.23` | `amount` / validação | Valor financeiro total líquido da operação. |
| **Trade Confirmation** | `CUSIP: G85158106` | `notes` / metadata | Identificador CUSIP do título norte-americano. |
| **Trade Confirmation** | `Currency: USD` | `currency` | Moeda nativa da custódia (`USD`). |
| **Trade Confirmation** | `Account Number: 6AU-69434` | `accountLabel` | Identificador da conta de custódia na Apex Clearing. |
| **Statement (Activity)** | `DIVIDEND / Crédito dividendos` | `operation: DIVIDEND` | Evento de provento em dinheiro (`amount = 0.40`). |
| **Statement (Activity)** | `DIVIDEND / Retenção Impostos` | `taxes` (Withholding) | Retenção tributária no exterior (`taxes = 0.12`). **FOREIGN_WITHHOLDING**, nunca IRRF. |
| **Statement (Activity)** | `09/10/2026` | `tradeDate` | Data de crédito/débito do provento civil `YYYY-MM-DD`. |
| **Statement (Activity)** | `CRM` | `ticker` | Ativo pagador (Salesforce Inc). |
| **Statement (Summary)** | `Portfolio Summary (Page 2)` | `AvenuePositionSnapshot` | Posição em custódia no fechamento. **NÃO É TRADE**. Não gera `BUY`. |
| **Statement (Cash)** | `Cash & Cash Equivalents (Page 4)` | `AvenueCashSnapshot` | Saldo de caixa no fechamento. **NÃO É DEPÓSITO**. Não gera `DEPOSIT`. |
| **Statement (Totals)** | `Taxable dividends $0.40` | Metadata de reconciliação | Total consolidado do mês. Usado exclusivamente para validar a soma dos eventos da Page 3. |

---

## 4. Análise de Invariantes, Gaps Estruturais e Decisões de Design

### Invariante 1: Dualidade de Identificadores de Conta
- **Evidência documental:**
  - O Statement mensal exibe: `AVENUE ACCOUNT NUMBER: 025847080` (código de cliente na corretora introdutora Avenue Securities LLC).
  - A Trade Confirmation exibe: `Account Number: 6AU-69434` (código da conta de custódia na clearing Apex Clearing Corporation).
- **Decisão:** O adapter suporta ambos os formatos (`025847080` e `6AU-69434`) na identificação de contas da instituição `AVENUE`. Ao resolver a conta no Atlas, qualquer um dos identificadores pode ser associado à conta Avenue do investidor.

### Invariante 2: Ausência de Bolsa (`exchange`) no Documento (Fail-Closed)
- **Evidência documental:** Nem o Statement nem a Trade Confirmation informam o exchange (`NASDAQ`, `NYSE`, `BATS`, etc.) nas linhas de operação ou custódia. A confirmação informa o CUSIP (`G85158106`) e a descrição textual (`***STONECO LTD CLASS A COMMON SHARES`).
- **Decisão:** No Atlas, a chave canônica de ativos estrangeiros é composta por `exchange:ticker:currency`. O adapter **NUNCA ADIVINHA** a bolsa (ex: assumir cegamente NASDAQ).
  - Se o ativo puder ser resolvido unicamente no catálogo existente ou via mapeamento de usuário, o status é resolvido;
  - Caso contrário, a linha é marcada como `NEEDS_REVIEW` com o warning `UNKNOWN_EXCHANGE`.

### Invariante 3: Pareamento de Proventos e Retenções no Exterior
- **Evidência documental:** No Statement (Page 3), o provento aparece desmembrado em duas linhas sob a mesma data:
  1. `DIVIDEND 09/10/2026 C Retenção Impostos sobre Dividendos CRM $ 0.12`
  2. `DIVIDEND 09/10/2026 C Crédito dividendos CRM $ 0.40`
- **Decisão:**
  - O parser agrupa deterministicamente eventos com a chave `(tradeDate, ticker, accountLabel)`.
  - Emite um único candidato de provento contendo `grossAmount = 0.40`, `taxes = 0.12` e `netAmount = 0.28`.
  - A retenção é categorizada estritamente como `FOREIGN_WITHHOLDING`. É terminantemente proibido mapear essa retenção como `IRRF` ou direcioná-la para qualquer motor fiscal brasileiro (DARF 6015 / IRPF).

### Invariante 4: Distinção entre Snapshots de Posição/Caixa e Eventos de Ledger
- **Evidência documental:** As páginas 2 (Portfolio Summary) e 4 (Cash & Equivalents) do Statement trazem snapshots de posições e caixa no fechamento de 31/10/2026.
- **Decisão:** O parser extrai essas seções como estruturas dedicadas (`AvenuePositionSnapshot` e `AvenueCashSnapshot`) para fins de auditoria e reconciliação. **É expressamente proibido converter essas posições em ordens de `BUY` ou saldos de caixa em ordens de `DEPOSIT`**.

### Invariante 5: Política de Imutabilidade e Zero Confirmação Automática
- **Decisão:** O presente adapter opera em regime de visualização preliminar (`PREVIEW_ONLY`). Nenhuma transação real de arquivos Avenue é gravada automaticamente na carteira do investidor sem revisão e autorização expressa em ambiente produtivo.
- **Banco de Dados:** O schema de persistência permanece estritamente em **52 migrations** (`NO_SCHEMA_CHANGE`).

---

## 5. Matriz de Detecção (Fingerprint)

```typescript
export function detectAvenueLayout(content: string | Buffer): AvenueLayoutDetectionResult {
  // 1. Confirmação Apex / Avenue:
  //    Contém "Apex Clearing Corporation" ou "AVENUE SECURITIES LLC"
  //    E colunas "Acct Type", "B/S", "Trade Date", "Settle Date", "Net Amount", "Trade#"
  // 2. Extrato Mensal Avenue:
  //    Contém "AVENUE ACCOUNT NUMBER" ou "customer@avenue.us" ou "2601 Bayshore DR."
  //    E seções "Portfolio Summary" ou "Account Activity" ou "Total Cash & Cash Equivalents"
}
```

---

## 6. Veredito da Fase R1

A inspeção detalhada das duas famílias documentais comprovou a viabilidade técnica completa de parsing estruturado sem adição de bibliotecas externas pesadas e com total respeito às regras fiscais e financeiras do Project Atlas.

Veredito da descoberta: **`APP_23C_R1_AVENUE_REAL_ADAPTER_READY_FOR_HUMAN_PREVIEW`**.

---

## 7. Reconciliação Semântica e Achados da Homologação Humana (APP-23C-R1D / PILOT-013)

Após a homologação humana real na APP-23C-R1C, foram identificados e retificados três pontos semânticos cruciais:

### PILOT-013A — Resolução de Período do Extrato e Decodificação ToUnicode Multi-Font
- **Diagnóstico:** No extrato mensal (`Stmt_20261031.pdf`), o período constava explicitamente no cabeçalho como `October 01, 2026 - October 31, 2026`. Entretanto, a decodificação de baixo nível do PDF mesclava todos os CMaps em um mapa único sem rastreamento de fontes ativas (`/F6` e `/F7`), o que colidia códigos CID e corrompia os caracteres do cabeçalho.
- **Solução Implementada:**
  1. O extrator textual PDF agora rastreia dinamicamente a fonte ativa por bloco de texto (`/F... Tf`), associando cada glyph hex ao seu respectivo CMap ToUnicode.
  2. Implementação da função pura `parseAvenueStatementPeriod`, com dicionário exaustivo de meses em inglês (`January` a `December`), validação de datas civis via `LocalDate` (`2026-10-01` e `2026-10-31`), verificação de ordem cronológica (`startDate <= endDate`) e formatação pt-BR padronizada (`01/10/2026 a 31/10/2026`).

### PILOT-013B — Discriminação Estrita de Saldos de Abertura vs. Fechamento (Zero Mistura)
- **Diagnóstico:** O extrato real Avenue traz na página 1 a tabela `ACCOUNT SUMMARY` com colunas duplas: `OPENING BALANCE` (à esquerda) e `CLOSING BALANCE` (à direita). O parser anterior capturava o primeiro valor encontrado em cada linha, consumindo valores de abertura (caixa `$ 1.39`, títulos `$ 2,182.59`, patrimônio `$ 2,183.98`) sob o título de "Posições e Caixa de Fechamento (Snapshot)". Na página 2, contudo, a soma das posições de custódia era exatamente `$ 1,997.01` (fechamento), gerando divergência conceitual visível.
- **Solução Implementada:**
  1. O modelo `AvenueStatementSummaryTotals` foi enriquecido para distinguir explicitamente:
     - `openingCash` (`"1.39"`), `openingSecuritiesValue` (`"2182.59"`), `openingTotalEquity` (`"2183.98"`);
     - `closingCash` (`"1.67"`), `closingSecuritiesValue` (`"1997.01"`), `closingTotalEquity` (`"1998.68"`).
  2. Todos os campos e getters de fechamento (`totalCash`, `securitiesValue`, `netAccountBalance`, `closingTotalEquity`) consomem **exclusivamente** os valores de fechamento.
  3. A UI do card de snapshot renderiza os indicadores de fechamento com honestidade semântica total e apresenta nota contextual discriminando os valores de abertura para conferência completa pelo investidor.

### PILOT-013C — Separação entre Conta de Custódia e Instituição
- **Diagnóstico:** Na Confirmação de Operação, o identificador de conta da clearing Apex (`6AU-69434`) era exibido na UI sob o campo "Instituição: 6AU-69434", pois a pipeline de prévia consultava `accountLabel` antes de `normalizedInstitution` quando `brokerLabel` estava ausente.
- **Solução Implementada:**
  1. Os candidatos de Confirmação e Extrato Avenue agora definem expressamente `brokerLabel` (`'AVENUE SECURITIES LLC'`), `normalizedInstitution` (`'AVENUE'`) e preservam a conta em `accountLabel` (`'6AU-69434'` ou `'025847080'`).
  2. O dicionário `DOCUMENT_LABEL_ALIASES` no motor de custódia reconhece os aliases da Apex Clearing e Velocity Clearing mapeando-os deterministicamente para `AVENUE`.
  3. A pipeline do caso de uso prioriza `brokerLabel` e `normalizedInstitution` na resolução de identidade documental de custódia.
  4. A UI do cabeçalho da prévia passa a renderizar a instituição como `Avenue` e adiciona coluna visual dedicada `Conta de Custódia` para exibir claramente o identificador da conta do investidor.

Veredito da retificação: **`APP_23C_R1D_AVENUE_STATEMENT_FIX_READY_FOR_HUMAN_RETEST`**.

---

## 8. Semântica de Dividendos no Preview e Eliminação de Colunas de Trade (APP-23C-R1E / PILOT-014)

Durante a homologação humana do `Stmt_20261031.pdf` corrigido na APP-23C-R1D, a linha de dividendos de `CRM` foi reconhecida, porém a tabela genérica de operações exibiu colunas de negociação (`Qtd = 0` e `Preço Unit. = USD 0,00`).

### PILOT-014 — Foreign Dividend Preview Uses Trade Columns
- **Princípio Financeiro:** Dividendos não são trades; não possuem quantidade negociada nem preço unitário. Exibir `0` ou `USD 0,00` é enganoso e viola o princípio de que zero é um valor econômico real, enquanto a ausência de aplicação de um conceito deve ser apresentada como `—` (não aplicável).
- **Evidência Econômica Real:**
  - Evento: `DIVIDEND` para `CRM`
  - Bruto: `USD 0.40`
  - Retenção no exterior: `USD 0.12`
  - Líquido: `USD 0.28`
- **Solução Implementada:**
  1. **Motor de Ingestão e Adaptador Avenue:**
     - O contrato `NormalizedCandidate` agora declara formalmente `withholding` e `netAmount`.
     - O adaptador Avenue (`parseAvenueStatement`) preenche `withholding` (`"0.12"`), `netAmount` (`"0.28"`) e `amount` (`"0.40"`).
     - O caso de uso `PreviewPortfolioImportUseCase` preserva os campos de provento `withholding` e `netAmount` no modelo retornado pela API para qualquer operação de dividendo.
  2. **Renderização Orientada à Semântica do Evento (`ImportPreviewSection.tsx`):**
     - Criadas funções de apresentação puras `renderPreviewQuantity`, `renderPreviewUnitPrice` e `formatWithholdingDisplay`.
     - Para operações de renda (`DIVIDEND`, `JCP`, etc.) e movimentações de caixa/FX:
       - Coluna **Qtd**: renderiza estritamente `—` (`preview-qty-na`), eliminando qualquer `0` espúrio.
       - Coluna **Preço Unit.**: renderiza estritamente `—` (`preview-unit-price-na`), eliminando qualquer `USD 0,00`.
     - Na área de detalhes da operação, um bloco dedicado exibe:
       `Bruto USD 0,40 · Retenção no exterior USD 0,12 · Líquido USD 0,28`.
     - Distinção estrita entre ausência de retenção (`—` / não informado) e retenção conhecida igual a zero (`USD 0,00`).
     - A retenção é taxativamente rotulada como **`Retenção no exterior`**, nunca `IRRF`.
     - Operações de `BUY` (ex.: STNE) e `SELL` continuam renderizando sua quantidade e preço unitário reais sem qualquer regressão.

Veredito da fase: **`APP_23C_R1E_FOREIGN_DIVIDEND_PREVIEW_READY_FOR_HUMAN_RETEST`**.
