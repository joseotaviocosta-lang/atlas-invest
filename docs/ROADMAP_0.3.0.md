# Project Atlas — Roadmap Oficial da Versão 0.3.0

Data de Criação: 16 de Novembro de 2026  
Status do Ciclo: `Escopo Definido — Pronto para Implementação` (`APP_20B_0_3_0_SCOPE_READY`)  
Baseline Estável: `Atlas 0.2.0`  
Branch Planejada: `feature/0.3.0-reporting-expansion`  

---

## 1. Visão Geral e Meta do Release

O **Atlas 0.3.0** marca a evolução do software de um visualizador patrimonial consolidado para um **Assistente Completo de Apoio Contábil e Fiscal**, resolvendo a principal fricção relatada pelos investidores e seus contadores: a dificuldade de consolidar posições de fechamento de ano (31/12), proventos tributáveis e isentos, e histórico auditável de compras/vendas para a Declaração de Ajuste Anual de IRPF.

**Meta Oficial:**
> *"Expandir o Atlas para uma ferramenta de consolidação contábil e fiscal assistida, oferecendo exportação multi-sheet de posições, proventos e movimentações, além do relatório de suporte ao IRPF (Bens e Direitos e Rendimentos), mantendo o livro-razão local como única fonte da verdade."*

---

## 2. Escopo Funcional Aprovado

### 2.1. Motor de Exportação Excel Multi-Sheet Canônico
- **Aba 1 — Posições:** Preservação exata do contrato da 0.2.0 (Ticker, Tipo, Quantidade, Custo Médio, Custo Total, Preço Atual, Valor de Mercado, Ganho/Perda e Alocação).
- **Aba 2 — Proventos:** Relação detalhada de dividendos, JCP e rendimentos de FII com data, ticker, valor bruto, IR retido na fonte e valor líquido.
- **Aba 3 — Movimentações:** Extrato cronológico determinístico de todas as transações da carteira (`BUY`, `SELL`, `SPLIT`, `BONUS`, `AMORTIZATION`) ordenadas por `(tradeDate ASC, createdAt ASC, id ASC)`.
- **Garantias Técnicas:** Proteção anti-formula injection em todas as abas, formatação monetária e percentual nativa, zero I/O paralelo.

### 2.2. Relatório de Apoio ao IRPF (Declaração Assistida)
- **Foco em Bens e Direitos:** Posições em custódia no dia 31 de dezembro com quantidade e custo histórico de aquisição (nunca valor de mercado).
- **Discriminação de Rendimentos:** Segregação automática entre Rendimentos Isentos (Dividendos e FIIs) e Rendimentos Sujeitos à Tributação Exclusiva (JCP).
- **Honestidade de Prontidão:** Indicação explícita de `COMPLETE` ou `PARTIAL`, destacando eventuais posições que exijam comprovação documental anterior.
- **Formato:** Geração em planilha estruturada para fácil compartilhamento com contadores.

### 2.3. Refinamentos de UX e Ergonomia
- Atalhos de teclado globais (`Ctrl+1` a `Ctrl+5` para navegação entre abas, `Ctrl+E` para exportação, `Esc` para fechamento de modais).

---

## 3. Não-Objetivos Estritos (Non-Goals)

- **Transmissão Direta para a Receita Federal:** O Atlas não transmite declarações e não substitui o programa oficial da Receita Federal (IRPF).
- **Sincronização Direta de Credenciais com B3:** Mantida a dependência de extratos manuais ou CSVs locais para preservar segurança máxima.
- **Recomendações Financeiras:** Mantença rigorosa da postura analítica neutra.
- **Alterações de Banco de Dados:** Mantidas integralmente as 50 migrations existentes (`NO_SCHEMA_CHANGE`).

---

## 4. Sequência Operacional de Implementação

| Fase | Título | Objetivo Técnico |
|---|---|---|
| **APP-20C** | *Multi-Sheet Excel Engine* | Criar os contratos e geração pura em `@atlas/import-engine` para abas de Proventos e Movimentações. |
| **APP-20D** | *API & Desktop Multi-Sheet Integration* | Conectar endpoints de proventos/transações e botão de exportação enriquecido na UI. |
| **APP-20E** | *IRPF Support Report Integration* | Conectar o motor `@atlas/tax-engine/annual-irpf` ao frontend desktop para geração do relatório anual. |
| **APP-20F** | *Ergonomics & Keyboard Shortcuts* | Implementar atalhos globais de acessibilidade e navegação rápida. |
| **APP-20G** | *0.3.0 Release Candidate & Homologation* | Promover para `0.3.0-rc.1`, gerar instalador e validar todos os gates de integridade. |
| **APP-20H** | *0.3.0 Stable Promotion & Release* | Promover para a versão estável `0.3.0`. |
