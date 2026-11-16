# Project Atlas — Discovery Técnica & Escopo Pós-0.3.0 (APP-21B)
## Relatório Fiscal Imprimível, Identificação de Fontes Pagadoras & Definição do Próximo Minor

**Data de Emissão:** 16 de Novembro de 2026  
**Status da Versão Atual:** `Atlas 0.3.0 Estável` (`APP_21A_0_3_0_FIELD_RELEASE_HEALTHY`)  
**Decisão da Discovery:** `APP_21B_0_4_0_SCOPE_READY`  
**Escopo Recomendado:** Linha `0.4.0` (Option B — Balanced: Relatório Fiscal Imprimível/PDF + Catálogo de Fontes Pagadoras com Override Manual Seguro + Filtro Temporal no Excel)

---

## 1. Resumo Executivo & Contexto de Campo (APP-21A)

A homologação e monitoramento de campo da versão **0.3.0** (APP-21A) demonstraram estabilidade absoluta com zero incidentes (P0/P1/P2/P3/P4) entre os investidores acompanhados. A decisão foi de manter o produto em **HOLD**, sem necessidade de patch `0.3.1`.

Paralelamente, os investidores indicaram com alta frequência duas necessidades complementares para a preparação do IRPF:
1. **REQ-030-01 (Frequência: 3/7):** Exportação/impressão amigável do Relatório de Apoio ao IRPF para envio em PDF ou papel a contadores.
2. **REQ-030-02 (Frequência: 4/7):** Identificação fiscal explícita (CNPJ da fonte pagadora, administradora de FII ou emissor de ações) para agilizar o preenchimento no Programa Gerador da Declaração (PGD IRPF) da Receita Federal do Brasil.

O objetivo da **APP-21B** é avaliar a viabilidade arquitetural, o impacto de persistência e a estratégia de dados dessas capacidades antes de qualquer implementação executável.

---

## 2. Princípio de Produto Inegociável: Apoio e Conferência

O Atlas preserva seu posicionamento estrito:
> **"DOCUMENTO DE SUPORTE E CONFERÊNCIA"**  
> O produto **NUNCA** atua como gerador de arquivo de transmissão da Receita Federal (RFB), não se conecta a contas `gov.br`, não transmite declarações e não gera obrigações fiscais sem auditoria e confirmação do contribuinte. O Atlas organiza dados determinísticos calculados pelo seu próprio Replay Engine a partir do livro-razão (ledger) local imutável.

---

## 3. Mapeamento da Arquitetura Atual de Apoio ao IRPF (Gate C)

O fluxo de dados da capacidade de apoio ao IRPF segue o padrão limpo em camadas estabelecido no projeto:

```text
[Transaction Ledger (DB)] + [Asset Metadata (DB)]
         ↓
[GetAnnualPositionReportUseCase] + [GetAnnualInvestmentIncomeSummaryUseCase] + [GetAnnualCapitalMarketSummaryUseCase]
         ↓
[buildAnnualTaxReportingPackage() (@atlas/tax-engine)]
         ↓
[GetAnnualTaxReportingPackageUseCase (NestJS)]
         ↓
[AnnualTaxReportingReadModel (API REST /api/v1/tax/annual/:year)]
         ↓
[AnnualIrpfSupportReport.tsx (React UI / Tauri Desktop)]
```

### Análise dos Componentes Existentes:
1. **Motor (@atlas/tax-engine):** O `AnnualTaxReportingEngine` já possui estrutura de dados com os campos `payerId` (documento/CNPJ) e `payerName` (razão social).
2. **Caso de Uso (API):** Em `get-annual-investment-income-summary.use-case.ts`, o campo `payerId` é atualmente preenchido provisoriamente com o ticker do ativo (`asset.ticker`) ou UUID do ativo por ausência de CNPJ no modelo `Asset`.
3. **Interface (UI):** O componente `AnnualIrpfSupportReport.tsx` renderiza tabelas detalhadas para Bens e Direitos, Rendimentos Isentos e Rendimentos Sujeitos à Tributação Exclusiva, mas sem otimização de CSS para impressão em formato A4.

---

## 4. Auditoria de Imprimibilidade & Estratégia de PDF (Gates D, E & F)

### 4.1 Auditoria do Layout Atual:
- **Ausência de CSS Print:** Atualmente não existe folha de estilo `@media print` ou classes do Tailwind `print:*` no desktop.
- **Quebras de Página:** Em tabelas longas (20+ posições ou proventos), o comando de impressão do navegador corta linhas horizontalmente e verticalmente.
- **Ruído Visual em Tela:** Elementos de navegação (barra lateral, abas de seleção de ano, botões de re-exportação e alternador de seções) aparecem desnecessariamente na saída impressa.
- **Falta de Cabeçalho Repetido:** Em documentos multipáginas, os cabeçalhos das tabelas não se repetem no topo de páginas subsequentes.

### 4.2 Matriz de Decisão de Estratégia de PDF (Gate E):

| Estratégia | Dependências Adicionais | Fidelidade Tipográfica | Suporte Offline | Complexidade de Manutenção | Risco de Bundle / Licença | Recomendação Oficial |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Opção A: Browser/WebView Print (`window.print() + @media print`)** | Zero (Nativa) | Média-Alta (com CSS A4 estruturado) | 100% Offline | Muito Baixa | Zero | **RECOMENDADA (Fase 1)** |
| **Opção B: Tauri Native Command (Plugin de Impressão do WebView2)** | Rust crate (`tauri-plugin-printer` ou custom win32) | Alta | 100% Offline | Média | Médio (compatibilidade com versões de Windows) | Descartada para MVP |
| **Opção C: Geração Programática de PDF (pdfkit / jsPDF)** | 1-2 bibliotecas NPM | Alta | 100% Offline | Alta (cálculo manual de quebras e coordenadas) | Alto (aumento de bundle, manutenção de tabelas) | Descartada (complexidade excessiva) |

### Decisão Técnica de PDF:
Adotar a **Opção A (Browser/WebView Print)** como motor primário no frontend desktop:
- Acionamento via botão explícito *"Imprimir / Salvar em PDF"* e atalho de teclado contextual;
- Folha de estilo de impressão dedicada (`@media print`) configurada para formato A4 (retrato e paisagem), com cabeçalho limpo contendo ano-calendário, exercício fiscal, timestamp técnico de geração, aviso legal e sumário;
- Supressão de elementos operacionais (`.no-print`, botões, filtros, sidebars).

### Conteúdo do Documento Imprimível:
1. **Cabeçalho:** "Relatório de Apoio e Conferência — IRPF" | Ano-Calendário: `YYYY` | Exercício: `YYYY + 1` | Gerado em: `YYYY-MM-DD HH:mm:ss`.
2. **Aviso Legal Obrigatório (Disclaimer):** Documento informativo para conferência, sem valor de recibo fiscal.
3. **Quadro Síntese:** Status de Completude (`READY` ou `PARTIAL`) com contagem de posições e proventos mapeados.
4. **Seção 1 — Bens e Direitos:** Código RFB, discriminação do ativo, quantidade em 31/12, custo histórico total em 31/12 (sempre histórico, zero cotação a mercado) e CNPJ do emissor/administrador.
5. **Seção 2 — Rendimentos Isentos e Não Tributáveis:** Dividendos e rendimentos de FIIs consolidados por fonte pagadora (Razão Social + CNPJ).
6. **Seção 3 — Rendimentos Sujeitos à Tributação Exclusiva:** Juros sobre Capital Próprio (JCP) com valores bruto, retido na fonte e líquido.
7. **Seção 4 — Resumo Anual de Renda Variável:** Ganhos líquidos e prejuízos acumulados para compensação em ações, day trade e FIIs.
8. **Rodapé:** Paginação automática (`Página X de Y`) e aviso de confidencialidade local.

---

## 5. Descoberta de Dados Fiscais & Fontes de CNPJ (Gates I, J, K, L, M, N & O)

### 5.1 Onde residem dados de CNPJ no ecossistema Atlas hoje?
A pesquisa aprofundada no repositório revelou:
1. **Banco de Dados Relacional (`packages/database/prisma/schema.prisma`):**
   - O modelo `Asset` possui apenas `(id, ticker, name, type, currency, exchange)`. **Não possui coluna para CNPJ**.
   - O modelo `Institution` possui `(id, name, type, country)`. **Não possui coluna para CNPJ**.
   - O modelo `TaxpayerIdentityRecord` armazena dados protegidos por hash HMAC do contribuinte investidor (ADR-286), não das empresas investidas.
2. **Módulo de Mercado (`packages/market-data`):**
   - No arquivo `packages/market-data/src/opportunity-radar/cvm-registry.ts`, o Atlas já mantém um **catálogo regulatório estático determinístico (`PORTFOLIO_REGULATORY_REGISTRY`)** contendo CNPJs oficiais e códigos CVM de dezenas de Companhias Abertas (ex.: PETR4, VALE3, BBAS3, B3SA3) e FIIs (ex.: HGLG11, KNRI11, MXRF11, XPLG11), auditados a partir de dados abertos da CVM e B3.
   - Esse catálogo, no entanto, é consumido atualmente pelo radar de notícias (`cvm-news.provider.ts`) e **ainda não está acoplado ao pipeline de leitura do IRPF**.

### 5.2 Matriz de Disponibilidade de Identificador Fiscal por Classe de Ativo (Gate K):

| Classe de Ativo / Rendimento | Identificador Fiscal Exigido no IRPF | Disponível no Banco Hoje? | Fonte de Enriquecimento Identificada | Confiança | Gap Identificado |
| :--- | :--- | :---: | :--- | :---: | :--- |
| **Ação (Bens e Direitos)** | CNPJ da Companhia Emissora | Não | `cvm-registry.ts` (estático) + CVM Open Data | Alta para IBOV / Média para Small Caps | Falta vinculação automática e cobertura de 100% dos tickers |
| **Ação (Dividendo / JCP)** | CNPJ da Companhia Pagadora | Não | Idem emissora | Alta | Idem |
| **FII (Bens e Direitos)** | CNPJ do Fundo de Investimento | Não | `cvm-registry.ts` (FNET / CVM) | Alta para IFIX | Idem |
| **FII (Rendimentos)** | CNPJ da Administradora / Fundo | Não | `cvm-registry.ts` + Informe de Rendimentos | Média | Distinção entre CNPJ do Fundo vs Administradora |
| **ETF Nacional** | CNPJ do Fundo de Índice | Não | B3 Open Data / Regulamento | Média | Não catalogado em `cvm-registry` |
| **BDR** | CNPJ da Instituição Custodiante | Não | B3 / Banco Depositário (ex.: Bradesco, Itaú) | Média-Baixa | Requer identificação do custodiante no Brasil |
| **Tesouro Direto** | CNPJ da Secretaria do Tesouro / Corretora | Não | Fixado (Tesouro Nacional / Instituição) | Alta | Dado institucional fixo |

### 5.3 Semântica de Fonte Pagadora (Gate J):
- **Ações:** A fonte pagadora é invariavelmente a **Companhia Emissora** (ex.: Banco do Brasil S.A. para BBAS3). A corretora/banco de custódia atua apenas como agente repassador.
- **FIIs:** Para Bens e Direitos, a Receita Federal exige o CNPJ do **Fundo**; para informe de rendimentos, exige-se o CNPJ da **Administradora do Fundo** (ou do próprio Fundo conforme o informe oficial).
- **Proibição Inegociável:** Nunca substituir o CNPJ da fonte pagadora pelo CNPJ da corretora (`broker`), exceto quando a corretora for ela própria o emissor de produto de renda fixa (ex.: CDB).

---

## 6. Decisão de Persistência e Impacto no Banco de Dados (Gate N & AA)

### Opções de Arquitetura de Dados para CNPJs:
- **Opção 1: Sem alteração de schema (`NO_SCHEMA_CHANGE`), apenas lookup em memória / catálogo estático.**
  - *Problema:* Se o investidor possuir um ativo fora do catálogo embutido (ex.: ação recém-listada ou FII menor), ele nunca poderá preencher o CNPJ, forçando o relatório a ficar permanentemente incompleto sem possibilidade de override.
- **Opção 2: Nova entidade relacional com migration de banco (`SCHEMA_CHANGE_JUSTIFIED`).**
  - Adição de suporte para metadados fiscais de ativos através de uma tabela dedicada e desacoplada: `asset_fiscal_profiles` ou colunas estruturadas, permitindo:
    1. Resolução automática via catálogo canônico interno (`CANONICAL_INTERNAL`);
    2. Enriquecimento por provedor quando disponível (`PROVIDER_ENRICHED`);
    3. Confirmação / preenchimento manual pelo investidor com precedência (`USER_ENTERED`).

### Veredito de Banco de Dados:
`0_4_0_SCHEMA_CHANGE_JUSTIFIED`
- A inclusão de identificadores fiscais persistíveis de emissores e fundos é um requisito de integridade estrutural e de soberania local do investidor.
- Contudo, **nenhuma migration deve ser criada na fase APP-21B**. A alteração deve ser formalizada em ADR e executada estritamente na fase executável correspondente (`APP-21C`).

---

## 7. Fronteiras Arquiteturais do Tax Engine (Gate T & U)

1. **O Tax Engine Permanece Puro:**
   - O `@atlas/tax-engine` lida exclusivamente com cálculo matemático-tributário (regras de DARF, alíquotas, limites de isenção de R$ 20k, custos médios em 31/12, compensação de prejuízos).
   - O CNPJ e Razão Social são atributos **cadastrais / informacionais**, não parâmetros de cálculo.
   - O Tax Engine apenas propaga esses campos em seu Read Model (`AnnualTaxReportingItem.payerId`, `payerName`) quando fornecidos.
2. **Enriquecimento na Camada de Aplicação:**
   - A resolução do CNPJ (lookup no catálogo regulatório ou na persistência de perfil fiscal) deve residir no Use Case da API (`GetAnnualTaxReportingPackageUseCase`) ou em um serviço de domínio de enriquecimento (`AssetFiscalEnrichmentService`), preservando o Tax Engine 100% puro.

---

## 8. Avaliação de Demandas Complementares (Gate V, W, X)

1. **Filtro Temporal no Excel Multi-Sheet (REQ-030-04):**
   - *Avaliação:* Usuários com alto volume de movimentações pediram para limitar a aba `Movimentações` por intervalo de datas (ex.: ano corrente ou últimos 12 meses).
   - *Impacto Técnico:* Baixo. Pode ser implementado como query params opcionais no endpoint existente (`startDate`, `endDate`).
   - *Decisão:* Incluir como refinamento de ergonomia na linha `0.4.0`.
2. **Múltiplos Fundamentalistas Adicionais (REQ-030-05):**
   - *Avaliação:* Demanda baixa (2/7). O BRAPI provê dados inconsistentes para EV/EBITDA de empresas financeiras.
   - *Decisão:* Adiar (`SHOULD_IMPROVE` / `LATER`), evitando poluir o ciclo fiscal.
3. **Integração Direta B3 (REQ-030-03):**
   - *Avaliação:* Exige infraestrutura de consentimento, custódia de credenciais ou certificados de Open Finance.
   - *Decisão:* `LATER / SEPARATE_DISCOVERY_REQUIRED`. Não misturar com o ciclo de relatórios fiscais.

---

## 9. Matriz de Prioridade e Opções de Escopo (Gate Y, Z & Scope Recommendation)

### Matriz de Priorização:

| Candidato | Demandas | Valor de Usuário | Valor Contábil | Complexidade | Risco Arquitetural | Prioridade |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Relatório Fiscal Imprimível / PDF (A4)** | 3 / 7 | Alto | Muito Alto | Média | Baixo | **P1 (Core)** |
| **CNPJ / Identificação Fiscal de Fontes Pagadoras** | 4 / 7 | Muito Alto | Crítico | Média | Médio (Schema) | **P1 (Core)** |
| **Filtro Temporal no Excel Multi-Sheet** | 2 / 7 | Médio | Médio | Baixa | Baixo | **P2 (Ergonomia)** |
| **Múltiplos Adicionais (EV/EBITDA, Margem)** | 2 / 7 | Médio | Nulo | Baixa | Médio (Qualidade) | **P3 (Adiado)** |
| **Sincronização Direta B3** | 3 / 7 | Muito Alto | Alto | Muito Alta | Alto | **P4 (Ciclo Distinto)** |

### Opções de Escopo Avaliadas:
- **Opção A (Conservadora):** Apenas CSS de impressão e botão PDF na UI, mantendo os tickers nos lugares dos CNPJs. *(Insuficiente para atender o feedback contábil dos usuários).*
- **Opção B (Equilibrada — RECOMENDADA):** Relatório de Apoio ao IRPF totalmente imprimível em A4 com suporte a PDF nativo + Catálogo determinístico de CNPJs de fontes pagadoras/fundos com persistência para override manual + Filtro de data no Excel export.
- **Opção C (Ampla):** Opção B + expansão fundamentalista + discovery de APIs da B3. *(Escopo inflado com risco de arrastar o lançamento).*

---

## 10. Meta Conceitual & Non-Goals da Linha 0.4.0

### Meta da Linha 0.4.0:
> **"Elevar a experiência fiscal do Atlas para um padrão executivo de alta fidelidade contábil, permitindo ao investidor imprimir ou salvar em PDF seu Relatório de Apoio ao IRPF completo, com CNPJs de fontes pagadoras e emissores identificados com clareza, mantendo governança local estrita e integridade inegociável de dados."**

### Non-Goals da Linha 0.4.0:
- **NÃO** gerar arquivos de importação `.dec` da Receita Federal;
- **NÃO** realizar transmissão direta via `gov.br` ou webservices da RFB;
- **NÃO** prometer conformidade legal automática sem conferência do contribuinte;
- **NÃO** implementar débito ou recolhimento automático de DARF;
- **NÃO** iniciar integração B3 direta nesta linha;
- **NÃO** acoplar o aplicativo a serviços de nuvem ou telemetria externa.

---

## 11. Proposta de Sequência de Implementação (Gate AB)

A implementação da futura linha `0.4.0` deve ocorrer em fases modulares e estritamente testadas:

1. **APP-21C — Modelo de Dados e Catálogo Fiscal de Fontes Pagadoras:**
   - Criação da tabela/perfil fiscal de ativos (`AssetFiscalProfile`) via migration controlada;
   - Acoplamento do catálogo CVM determinístico existente (`PORTFOLIO_REGULATORY_REGISTRY`) para pré-carregamento automático;
   - Suporte a fallback seguro e override manual pelo usuário.
2. **APP-21D — Integração da API de Relatório Fiscal com Perfil de Fontes Pagadoras:**
   - Atualização do `get-annual-investment-income-summary.use-case.ts` e do Read Model para resolução de CNPJs reais;
   - Testes unitários e de integração validando ausência de regressão nos cálculos determinísticos do Tax Engine.
3. **APP-21E — Arquitetura de Impressão e PDF do Relatório IRPF:**
   - Implementação de folha de estilo de impressão especializada (`@media print` A4) no desktop;
   - Botão e atalho de impressão/PDF no `AnnualIrpfSupportReport.tsx`;
   - Formatação limpa de cabeçalhos repetidos, disclaimers e numeração de páginas.
4. **APP-21F — Refinamentos Contábeis de Ergonomia (Filtro no Excel):**
   - Suporte a filtros de datas opcionais no exportador Excel multi-sheet;
   - Gestão visual dos estados `READY`, `PARTIAL` e indicadores contextuais de pendência de dados fiscais.
5. **APP-21G — Release Candidate 0.4.0-rc.1 & Homologação Ponta a Ponta:**
   - Promoção de versão, compilação de instalador standalone e testes de upgrade a partir da 0.3.0.
6. **APP-21H — Promoção Estável 0.4.0 & Governança de Release.**

---

## 12. Governança e Veredito Final da APP-21B

- **Branch Atual:** `feature/0.3.0-reporting-expansion`
- **Recomendação de Branch para Próximo Ciclo:** `feature/0.4.0-fiscal-reporting-expansion` (a ser criada formalmente apenas no início da APP-21C).
- **Alterações de Código em Produto:** **ZERO**. Nenhum arquivo `.ts`, `.tsx`, `.rs` ou migration foi alterado.
- **Git Push:** `NOT_EXECUTED`.

```text
================================================================================
FINAL VERDICT: APP_21B_0_4_0_SCOPE_READY
================================================================================
Stable Version: 0.3.0
Executable Commit: 72a1525d61b59ce93f2891c9b39fd128a39a50f6
Tag: v0.3.0 (Local Target Confirmed)
Operational State: Discovery Concluída com Sucesso
Next Minor Scope: Definido (Relatório IRPF Imprimível/PDF + Catálogo Fiscal de CNPJs)
Schema Decision: 0_4_0_SCHEMA_CHANGE_JUSTIFIED (Programado para APP-21C)
Product Code Changes: ZERO (Documentation Only)
Git Push: NOT_EXECUTED
================================================================================
```
