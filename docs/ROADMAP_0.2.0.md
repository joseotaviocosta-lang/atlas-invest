# ATLAS INVEST — ROADMAP E PLANEJAMENTO DE VERSÃO (0.2.0)

**Versão Alvo:** `0.2.0` (Minor Release)  
**Versão Estável Atual:** `0.1.1`  
**Data do Planejamento:** 16 de Novembro de 2026  
**Status:** ESCOPO FECHADO & PRONTO PARA IMPLEMENTAÇÃO (Fase APP-19A)  

---

### 1. OBJETIVO DO RELEASE 0.2.0

> *"Capacitar o investidor a exportar suas posições consolidadas em planilhas Excel formatadas e visualizar indicadores fundamentalistas descritivos essenciais, com máxima conveniência de navegação e sem abrir mão da arquitetura local-first e determinística do Atlas."*

---

### 2. PILARES DE ESCOPO APROVADOS

#### Pilar 1: Exportação Consolidada de Posições em Excel (`.xlsx`)
- **Problema do Investidor:** Necessidade de compartilhar posições patrimoniais com contadores (IRPF) ou realizar análises personalizadas sem comprometer a segurança da base local.
- **Solução Técnica:**
  - Exportador limpo e desacoplado utilizando a biblioteca `exceljs` (já existente no monorepo).
  - Endpoint dedicado ou serviço no client desktop gerando a planilha `.xlsx` com formatação nativa de moedas e percentuais.
  - Colunas canônicas: Ticker, Nome, Classe, Quantidade, Custo Médio, Custo Total, Cotação Atual, Valor de Mercado, Ganho/Perda Não Realizado, Rentabilidade (%) e Peso (%).
  - Zero duplicação de cálculo financeiro: consumo direto do Replay Engine.

#### Pilar 2: Indicadores Fundamentalistas Descritivos (Mercado)
- **Problema do Investidor:** Falta de contexto financeiro básico (múltiplos de preço e proventos) ao inspecionar ativos na tela de Mercado.
- **Solução Técnica:**
  - Exibição de bloco descritivo com P/L, P/VP e Dividend Yield nos detalhes de ativos.
  - Consumo via pipeline existente de inteligência BRAPI (`BrapiIntelligenceFetcher`).
  - Cache resiliente offline e política rigorosa de honestidade visual: valores ausentes exibem o travessão (`—`) e o Atlas nunca emite recomendações ou pontuações morais.

#### Pilar 3: Ergonomia Desktop — Cópia Rápida de Ticker
- **Problema do Investidor:** Fricção para selecionar e copiar tickers de ativos com precisão de mouse.
- **Solução Técnica:**
  - Botão de cópia rápida com feedback visual ("Copiado!") nas tabelas de Posições e Mercado, utilizando a API segura de clipboard do navegador/Tauri.

---

### 3. NON-GOALS DO RELEASE 0.2.0

- Sem conexão B3 direta via credenciais de investidor.
- Sem nova modelagem de dados no Prisma (0 novas migrações, schema baseline 50 mantido).
- Sem robôs ou scores de recomendação de compra/venda.
- Sem exportação de histórico completo de transações ou DARF em Excel nesta primeira versão minor.
- Sem suporte a sincronização em nuvem ou mobile.

---

### 4. SEQUÊNCIA DE FASES DE IMPLEMENTAÇÃO

A implementação da versão `0.2.0` será dividida em 5 fases sequenciais, testáveis e homologáveis:

```mermaid
flowchart TD
  APP19A["APP-19A: Discovery & Scope (CONCLUÍDA)"] --> APP19B["APP-19B: Excel Export Engine & Backend Service"]
  APP19B --> APP19C["APP-19C: Fundamentals Integration & Market Intelligence Contract"]
  APP19C --> APP19D["APP-19D: Desktop UX (Export Button, Fundamentals UI & Copy Ticker)"]
  APP19D --> APP19E["APP-19E: End-to-End Homologation, Freeze & 0.2.0 Release Candidate"]
  APP19E --> APP19F["APP-19F: Stable Tagging & Controlled Release Operations"]
```

1. **APP-19B — Excel Export Engine & Service:**
   - Criação do serviço puramente funcional de geração de arquivos `.xlsx` consumindo dados de posições consolidadas.
   - Suíte de testes unitários validando cabeçalhos, precisão decimal e ausência de segredos.
2. **APP-19C — Fundamentals Provider & Caching Contract:**
   - Exposição dos múltiplos P/L, P/VP e DY do `BrapiIntelligenceFetcher` via rota estruturada na API local.
   - Testes de tolerância a nulos, modo offline e expiração de cache.
3. **APP-19D — Desktop UI & Ergonomia:**
   - Botão *"Exportar para Excel"* no card de Posições na Carteira com download / save dialog seguro.
   - Bloco descritivo de Indicadores Fundamentalistas nos modais/detalhes da tela de Mercado.
   - Botão de cópia rápida de ticker nas tabelas.
4. **APP-19E — Homologação Integrada & Release Candidate:**
   - Build do instalador desktop `Atlas_0.2.0-rc.1_x64-setup.exe`.
   - Testes de upgrade in-place `0.1.1 → 0.2.0` com integridade de dados e 50/50 migrações.
   - Verificação em runtime real.
5. **APP-19F — Promoção Estável 0.2.0 & Governança:**
   - Criação da tag oficial `v0.2.0`, manifesto e pacote de distribuição controlada em `release/0.2.0/`.

---

### 5. RECOMENDAÇÃO DE ESTRATÉGIA DE BRANCH

- A branch `feature/phase-4l1-contextual-tax-intelligence-foundation` acumulou as fases de transição desde a 4L até a estabilização do release 0.1.1.
- **Recomendação:** Para iniciar a implementação da 0.2.0 (Fase APP-19B), é altamente recomendado criar uma branch limpa dedicada a partir da tag estável `v0.1.1`:
  `git checkout -b feature/0.2.0-core-expansion v0.1.1`
- Esta decisão deve ser validada na abertura da APP-19B sem execuções automáticas nesta fase de discovery.
