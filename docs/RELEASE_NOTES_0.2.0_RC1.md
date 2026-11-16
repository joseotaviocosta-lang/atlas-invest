# Project Atlas — Release Notes 0.2.0-rc.1

## Versão 0.2.0-rc.1 — Primeiro Release Candidate da Linha 0.2.0

**Data:** 16 de Novembro de 2026  
**Classificação:** Minor Release Candidate (`0.2.0-rc.1`)  
**Base Estável Anterior:** `0.1.1` (Tag `v0.1.1`, Commit executável `749fc4b`)  
**Banco de Dados:** 50 migrations (`NO_SCHEMA_CHANGE`)  
**Assinatura de Binário:** `UNSIGNED_ACCEPTED_FOR_CONTROLLED_DISTRIBUTION`  

---

### 1. Destaques da Versão (New Capabilities)

#### 1.1. Exportação de Posições Consolidadas para Excel (.xlsx)
- **Engine Canônico Puro:** Exportação tabular em formato Microsoft Excel OpenXML (`.xlsx`) via `@atlas/import-engine`.
- **Zero Recálculo Financeiro Paralelo:** As posições, quantidades, custos médios, cotações, valores de mercado e pesos percentuais são derivados estritamente do motor de precificação canônico do Atlas (`GetPortfolioValuationUseCase` e `GetPortfolioAllocationUseCase`).
- **Segurança Antifórmula (OWASP CSV/Formula Injection):** Sanitização rigorosa de caracteres de injeção de fórmulas (`=`, `+`, `-`, `@`, `\t`, `\r`) em campos textuais de ativos e carteiras.
- **Formatação Nativamente Tipada:** Células numéricas com tipos nativos e máscaras de exibição em Real (R$), percentual (%) e quantidade com separador de milhares.
- **Operação 100% Offline:** Não depende de conexões externas ou provedores de nuvem para a geração e download.

#### 1.2. Indicadores Fundamentalistas Descritivos
- **Indicadores Essenciais:** P/L (Preço sobre Lucro), P/VP (Preço sobre Valor Patrimonial), DY (Dividend Yield 12m), ROE (Retorno sobre Patrimônio Líquido) e Cap. de Mercado.
- **Semântica Honesta de Valores Ausentes:** Ausência de indicador em ativos não cobertos ou sem histórico é estritamente representada por travessão (`—`), nunca forçada para `0` ou `0.00`.
- **Resiliência de Cache e Degradação Elegante:** Estados explícitos de proveniência na interface:
  - `PROVEDOR (BRAPI)` (FRESH): Cotação/indicador atualizado do pregão.
  - `CACHE ATIVO` (CACHED): Servido do cache local em memória dentro da janela TTL.
  - `CACHE D-1+` (STALE): Cache preservado quando o provedor externo está offline ou inacessível.
  - `INDISPONÍVEL` (UNAVAILABLE): Ativo sem cobertura reportada.
- **Zero Viés ou Linguagem de Recomendação:** Apresentação estritamente descritiva. Proibição de scores, rankings, preços-alvo ou juízos de valor ("barato/caro/compra/venda").

#### 1.3. Cópia Rápida de Ticker (Quick Ticker Copy)
- **Agilidade Operacional:** Botão de cópia rápida integrado às tabelas de posições, modal de detalhe de ativos e tela de cotações de mercado.
- **Feedback Visual e Acessibilidade:** Confirmação visual imediata com ícone positivo, tooltip de status ("Ticker copiado") e suporte integral a atalhos de teclado e leitores de tela sem disparar cliques de navegação em linhas de tabelas.
- **Fallback Resiliente de Área de Transferência:** Suporte tanto para API assíncrona `navigator.clipboard` quanto para fallback legado em ambientes restritos de WebView2.

---

### 2. Compatibilidade e Integridade de Dados

- **Compatibilidade com 0.1.1:** Upgrade in-place 100% suportado. O instalador preserva integralmente o diretório de dados `%LOCALAPPDATA%\Atlas\pg_data`, histórico de transações, carteiras, contas e backups.
- **Congelamento do Schema de Persistência:** Mantém exatamente as 50 migrações rastreadas (`NO_SCHEMA_CHANGE`).
- **Invariante Long-Only & Precisão Arbitrária:** Cálculos mantêm tipos de precisão decimal arbitrária (`Money`, `Quantity`, `Percentage` encapsulando `decimal.js`).
- **Segurança de Rede Loopback:** Servidor de banco de dados (`127.0.0.1:5434`) e API local (`127.0.0.1:3001`) restritos exclusivamente à interface de loopback local.

---

### 3. O que NÃO está no Escopo da 0.2.0 (Non-Goals)

- Sem integração direta B3 (CEI/Área do Investidor por credenciais).
- Sem armazenamento em nuvem ou sincronização multi-dispositivo.
- Sem auto-update automático pela internet.
- Sem scores automatizados, recomendações ou análises preditivas de investimento.
- Sem exportação de histórico de transações em Excel multi-sheet (restrito a posições em custódia).
