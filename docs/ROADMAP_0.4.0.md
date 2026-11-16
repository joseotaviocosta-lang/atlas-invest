# Project Atlas — Roadmap Linha 0.4.0 (Fiscal & Reporting Expansion)

**Data de Emissão:** 16 de Novembro de 2026  
**Status da Versão Atual:** `Atlas 0.3.0 Estável` (`APP_21A_0_3_0_FIELD_RELEASE_HEALTHY`)  
**Base de Discovery:** `APP_21B_POST_0.3.0_FISCAL_DISCOVERY.md` (`APP_21B_0_4_0_SCOPE_READY`)  
**Branch Recomendada para Desenvolvimento:** `feature/0.4.0-fiscal-reporting-expansion`

---

## 1. Visão Geral e Meta da Linha 0.4.0

A linha **0.4.0** do Project Atlas tem como meta central:
> **"Tornar o relatório anual de apoio ao IRPF do Atlas uma ferramenta executiva de excelência contábil, permitindo exportação e impressão limpas em formato PDF (A4), com identificação oficial (CNPJ) das fontes pagadoras e emissores de ativos, mantendo auditoria transparente, governança local e zero transmissão automática."**

---

## 2. Princípios de Arquitetura e Invariantes Fiscais

1. **Documento de Suporte e Conferência:** O Atlas não é um transmissor da Receita Federal; atua como organizador analítico de evidências contábeis.
2. **Custo Histórico Inegociável:** Bens e Direitos são avaliados estritamente pelo custo de aquisição acumulado em 31/12, nunca por valor de mercado.
3. **Fronteira Limpa do Tax Engine:** O motor `@atlas/tax-engine` permanece puro e responsável apenas pelos cálculos. Identificadores fiscais (CNPJ) pertencem à camada de enriquecimento e perfil cadastral.
4. **Precisão Arbitrária:** Todos os valores continuam trafegando sob tipos decimais encapsulados (`Money`, `Quantity`), com proibição estrita de floats IEEE 754.
5. **Privacidade e Isolamento:** Banco de dados local em loopback (`127.0.0.1:5434`), API local em loopback (`127.0.0.1:3001`), sem telemetria e sem dependência de nuvem.

---

## 3. Escopo Funcional Aprovado (Option B — Balanced)

### 3.1 Relatório de Apoio ao IRPF Imprimível / Salvar em PDF (A4)
- Folha de estilo de impressão especializada (`@media print`) formatada para padrão A4;
- Supressão automática de barras de navegação, cabeçalhos do app e botões interativos;
- Cabeçalho padronizado contendo dados do ano-calendário, exercício fiscal, timestamp técnico de emissão e aviso legal;
- Quebras de página controladas (`page-break-inside: avoid` em seções críticas);
- Suporte a acionamento direto via botão na interface e atalho de teclado `Ctrl + P` (contextual à rota fiscal).

### 3.2 Identificação Fiscal de Fontes Pagadoras e Emissores (CNPJ)
- Criação de entidade e tabela `asset_fiscal_profiles` via migration controlada para vincular ativos ao CNPJ do emissor (ações) e do fundo/administrador (FIIs);
- Pré-carregamento automático a partir do catálogo determinístico CVM já validado no repositório (`PORTFOLIO_REGULATORY_REGISTRY`);
- Interface para conferência e preenchimento manual seguro caso o ativo não esteja previamente catalogado;
- Enriquecimento direto das tabelas de Bens e Direitos e Rendimentos no Read Model anual.

### 3.3 Refinamento de Ergonomia no Excel Multi-Sheet
- Parâmetros opcionais de filtro por intervalo de datas para delimitação da aba `Movimentações`.

---

## 4. Non-Goals da Linha 0.4.0

- Transmissão de declaração para a Receita Federal ou autenticação `gov.br`;
- Geração de arquivos proprietários `.dec` do PGD IRPF;
- Integração direta com APIs da B3 (reservada para discovery independente futuro);
- Débito automático de DARF;
- Módulos em nuvem ou sincronização de dados via servidor externo.

---

## 5. Sequência de Fases Planejada

| Fase | Título | Objetivo Principal |
| :---: | :--- | :--- |
| **APP-21C** | *Fiscal Data Model & Paying-Source Registry* | Migration para perfil fiscal de ativos, importação do catálogo CVM determinístico e API de consulta |
| **APP-21D** | *Annual Tax API & Read Model Integration* | Resolução de CNPJs reais em `payerId` / `payerName` nas seções de Bens e Direitos e Rendimentos |
| **APP-21E** | *Printable A4 / PDF Desktop UX Integration* | Folha de estilo `@media print`, botão/atalho de impressão e layout formal multipáginas |
| **APP-21F** | *Fiscal Completeness UX & Excel Filter* | Indicadores de completude de dados fiscais e filtro opcional por data no workbook Excel |
| **APP-21G** | *0.4.0 Release Candidate & Homologation* | Promoção para `0.4.0-rc.1`, geração de instalador standalone e testes de upgrade a partir da 0.3.0 |
| **APP-21H** | *0.4.0 Stable Promotion & Release Governance* | Promoção estável `0.4.0`, criação de tag anotada `v0.4.0` e governança de release |
