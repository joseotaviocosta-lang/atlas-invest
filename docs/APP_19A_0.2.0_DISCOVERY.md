# Project Atlas — Discovery Arquitetural e Análise de Candidates (APP-19A)

**Data:** 16 de Novembro de 2026  
**Status do Release Atual:** `0.1.1` (Estável e Saudável)  
**Objetivo:** Discovery detalhado do código existente, avaliação dos candidates de backlog e fundamentação arquitetural para o minor release `0.2.0`.

---

## 1. Linha de Base e Rastreabilidade do Código

- **Versão:** `0.1.1` (Estável)
- **Branch:** `feature/phase-4l1-contextual-tax-intelligence-foundation`
- **Commit Executável:** `749fc4bdf9e359993aea1ba795b0fb74fd1806a0`
- **Tag Oficial:** `v0.1.1`
- **Status Operacional:** `APP_18E_0_1_1_FIELD_RELEASE_HEALTHY` (Zero P0/P1/P2, 100% integridade de ledger, 100% autonomia do investidor).
- **Decisão sobre 0.1.2:** `HOLD` (Nenhum defeito residual ou emergência que demande novo patch).

---

## 2. Discovery Técnico dos Candidates Existentes

### 2.1. CAND-012-001: Aspas Escapadas Complexas no Parser CSV
- **Localização:** [packages/import-engine/src/csv.ts](file:///C:/Projetos/atlas-invest/packages/import-engine/src/csv.ts)
- **Investigação da Implementação Atual:**
  O analisador `parseCsv` em `csv.ts` é uma máquina de estados pura orientada a caracteres (char-by-char) implementada na Fase 5K:
  - Trata campos entre aspas (`inQuotes`);
  - Suporta aspas escapadas estilo RFC-4180 (`""` convertidas para `"` via `text[i + 1] === '"'`);
  - Permite delimitadores (vírgula e ponto-e-vírgula) dentro de campos entre aspas;
  - Preserva quebras de linha (`\r`, `\n`) quando dentro de aspas;
  - Rejeita aspas não fechadas com `MALFORMED_STRUCTURE`;
  - Aplica `.trim()` no nível de célula e de cabeçalho.
- **Teste com Exemplo Proposto:**
  `data;ativo;nome;quantidade\n2026-11-01;XPML11;"Fundo ""XP Malls"" FII";10`
  O parser já processa corretamente essa linha, retornando a célula como `Fundo "XP Malls" FII`.
- **Conclusão:** **`ALREADY_SUPPORTED`**.
  Não há lacuna no parser RFC-4180 para campos entre aspas normais com aspas duplas escapadas. Eventuais erros reportados em campo decorriam exclusivamente de whitespace externo nos headers (resolvido na 0.1.1 pelo `CAND-001`). O item é retirado do backlog de novas features para a 0.2.0.

---

### 2.2. CAND-012-002: Botão de Cópia Rápida de Ticker
- **Localização:** Componentes em [apps/atlas-app/src/features/portfolio/components/PositionsTable.tsx](file:///C:/Projetos/atlas-invest/apps/atlas-app/src/features/portfolio/components/PositionsTable.tsx) e [apps/atlas-app/src/features/market/components/QuotesTable.tsx](file:///C:/Projetos/atlas-invest/apps/atlas-app/src/features/market/components/QuotesTable.tsx).
- **Mapeamento de Uso:**
  Investidores frequentemente necessitam do ticker para colar no Home Broker, em ferramentas analíticas (TradingView, Status Invest) ou no buscador. Atualmente, a seleção de texto na tabela exige clique e arraste manual com precisão do mouse.
- **Infraestrutura Existente:**
  O monorepo já possui utilitário seguro de clipboard em `apps/atlas-app/src/lib/diagnostics.ts` (`navigator.clipboard.writeText`) com fallback gracioso.
- **Classificação de Valor:** `LOW_COST_HIGH_UTILITY`.
  Complexidade extremamente baixa, zero impacto em schema, zero risco de regressão financeira, alta ergonomia diária.

---

### 2.3. CAND-012-003: Exportação Consolidada de Posições em Excel (`.xlsx`)
- **Localização Atual:** Não existe exportador para Excel no produto hoje. A persistência é em PostgreSQL (`atlas_local`) e o backup é em dump SQL estruturado.
- **Caso de Uso Real (User Job):**
  1. *Declaração Anual de Imposto de Renda / Contador:* Enviar a fotografia da custódia em 31/12 ou na data atual para escrituração contábil externa.
  2. *Auditoria Pessoal & Simulações Offline:* Investidores desejam abrir seus dados em planilhas sem riscos de corrupção do banco local.
- **Fonte da Verdade e Invariantes:**
  - O exportador **NUNCA** recalcula preço médio ou posições em caminhos paralelos (`ONE_SOURCE_OF_TRUTH`).
  - Ele consome diretamente a rota canônica da API: `GET /api/v1/portfolios/:portfolioId/positions` e `GET /api/v1/portfolios/:portfolioId/state`.
  - Zero floats em cálculos: os campos já vêm como strings decimais canônicas (`decimal.js` -> JSON string) do `PortfolioReplayEngine`.
- **Descoberta de Dependências:**
  - O pacote `exceljs` (`^4.4.0`) **já está instalado** no monorepo em `packages/import-engine/package.json` (utilizado na importação de notas B3 XLSX).
  - É uma biblioteca madura, offline, sem telemetria, compatível com Node.js e bundles standalone CJS/ESM.
- **Local do Arquivo e UX:**
  - A geração deve ocorrer em memória ou diretório temporário, permitindo download direto no WebView2 ou gravação em `%LOCALAPPDATA%\Atlas\exports` com abertura automática via `explorer.exe` (reutilizando a infraestrutura segura de comando nativo do Tauri implementada na 0.1.1).
- **Contrato de Dados do MVP (Planilha Única - Posições Consolidadas):**
  - Colunas: Ticker, Nome do Ativo, Classe de Ativo, Quantidade, Custo Médio (R$), Custo Total (R$), Cotação Atual (R$), Valor de Mercado (R$), Ganho/Perda Não Realizado (R$), Rentabilidade (%), Peso na Carteira (%).
  - Metadados no cabeçalho: Nome da Carteira, Data-Base da Posição, Data/Hora da Geração.
  - Zero segredos: sem tokens, sem senhas, sem IDs internos de sessão.

---

### 2.4. CAND-012-004: Indicadores Fundamentalistas Básicos na Tela de Mercado
- **Localização:** [apps/api/src/application/portfolios/opportunity-radar/brapi-intelligence.fetcher.ts](file:///C:/Projetos/atlas-invest/apps/api/src/application/portfolios/opportunity-radar/brapi-intelligence.fetcher.ts) e [apps/atlas-app/src/features/market/components/QuotesTable.tsx](file:///C:/Projetos/atlas-invest/apps/atlas-app/src/features/market/components/QuotesTable.tsx).
- **Descoberta Técnica de Integração Externa:**
  - A API já possui o cliente `BrapiIntelligenceFetcher` configurado e operacional no módulo de oportunidade de mercado (`@atlas/market-data`).
  - O contrato `FetchedAssetIntelligence` já recebe do endpoint da BRAPI: `priceEarnings` (P/L), `priceToBook` (P/VP), `dividendYield` (DY), `returnOnEquity` (ROE), `debtToEquity`, `fiftyTwoWeekHigh`, `fiftyTwoWeekLow`.
- **Cobertura e Nulabilidade:**
  - Para Ações brasileiras (PETR4, VALE3, ITUB4): cobertura é ampla (>85%).
  - Para FIIs (HGLG11, KNIP11): o endpoint fornece `fiiPriceToBook` e `fiiDividendYield`.
  - Para BDRs e ETFs: dados de P/L e P/VP frequentemente retornam `null` ou ausentes na BRAPI gratuita.
- **Invariante de Produto:**
  - Caráter **estritamente descritivo**. O Atlas **NUNCA** atribui notas, scores de compra/venda, recomendações ou análises morais.
  - Campos ausentes devem renderizar o travessão honesto (`—`) e nunca `0.00`.
  - Cache local: se o provedor estiver instável, exibe o valor em cache ou o travessão sem travar o aplicativo.

---

## 3. Matrizes de Avaliação Cruzada e Impacto Arquitetural

### 3.1. Matriz de Valor vs. Complexidade dos Candidates

| Candidate | Valor para Usuário | Frequência de Uso | Complexidade Técnica | Risco de Regressão | Dependência Externa | Recomendação Oficial |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **CAND-012-001** (CSV Quoting) | — | — | Nula | Nulo | Nenhuma | **REMOVER (Já suportado)** |
| **CAND-012-002** (Copy Ticker) | Alta | Diária | Muito Baixa | Nulo | Nenhuma | **APROVAR para 0.2.0** |
| **CAND-012-003** (Export Excel Posições) | Muito Alta | Semanal/Mensal | Média | Baixo | `exceljs` (já no repo) | **APROVAR para 0.2.0 (Carro-Chefe)** |
| **CAND-012-004** (Indicadores Fundamentalistas) | Média-Alta | Diária/Semanal | Média | Médio | BRAPI (depende de rede/token) | **APROVAR para 0.2.0 (Modo Descritivo)** |

---

### 3.2. Avaliação de Impacto Arquitetural e Governança

| Aspecto Arquitetural | Impacto na 0.2.0 | Justificativa / Mitigação |
| :--- | :--- | :--- |
| **Banco de Dados / Schema** | `NO_SCHEMA_CHANGE` | Posições em Excel usam a view já derivada; indicadores fundamentalistas usam cache volátil ou tabela de cache já existente (`PersistedHistoricalMarketDataProvider`). 50 migrações mantidas. |
| **Dependências Externas** | Nenhuma biblioteca nova | Reutilização de `exceljs` já existente no monorepo e do client BRAPI já existente na API. |
| **Capacidade Offline** | `OFFLINE_FIRST_PRESERVED` | Exportação de Excel funciona 100% offline. Cópia de ticker funciona 100% offline. Indicadores operam com cache local e travessão honesto (`—`) quando offline. |
| **Superfície de Segurança** | Baixo risco | Exportador não inclui segredos nem IDs internos. Salva em diretório canônico via comando nativo seguro sem shell injection. |
| **Desempenho de Inicialização** | Zero impacto | Nenhuma lógica pesada adicionada ao bootstrap do banco ou do Node. |

---

## 4. Definição do Escopo Recomendado para Atlas 0.2.0

### Objetivo Oficial do Release 0.2.0:
> *"Capacitar o investidor a exportar suas posições consolidadas em planilhas Excel formatadas e visualizar indicadores fundamentalistas descritivos essenciais, com máxima conveniência de navegação e sem abrir mão da arquitetura local-first e determinística do Atlas."*

### Escopo Fechado (Três Pilares):
1. **Exportação de Posições Consolidadas em Excel (`.xlsx`):**
   - Botão *"Exportar para Excel"* na tela de Carteira (aba Visão Geral / Posições).
   - Geração de planilha estilizada no padrão visual do Atlas (cabeçalhos semânticos, formatação monetária e percentual nativa de células do Excel).
   - Dados derivados diretamente do Replay Engine oficial.
2. **Indicadores Fundamentalistas Descritivos na Tela de Mercado:**
   - Bloco descritivo com P/L, P/VP e Dividend Yield nos detalhes do ativo.
   - Cache resiliente e tratamento estrito de valores nulos (travessão `—`).
   - Política rigorosa de zero recomendação ou score moral.
3. **Cópia Rápida de Ticker:**
   - Ícone sutil ao lado do ticker nas tabelas de Posições e Cotações, copiando para a área de transferência com feedback visual de 2 segundos.

### Non-Goals Estritos de 0.2.0:
- Sem integração direta B3 via OAuth ou credenciais de corretoras.
- Sem exportação multi-abas complexa (movimentações completas ou histórico de 10 anos ficam para futuras iterações).
- Sem robôs de recomendação, buy/sell ratings ou rankings quantitativos.
- Sem sincronização em nuvem (Cloud Sync) ou multi-usuário.
- Sem aplicativo mobile nativo nesta release minor.
