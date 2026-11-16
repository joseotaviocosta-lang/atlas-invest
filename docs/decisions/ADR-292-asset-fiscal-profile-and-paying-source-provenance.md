# ADR-292: Asset Fiscal Profile & Paying-Source Provenance Architecture

- **Status**: Accepted
- **Context**: Project Atlas — APP-21C (0.4.0 Foundation)
- **Date**: 2026-11-16
- **Deciders**: Architecture & Core Engineering Team

---

## 1. Context & Problem Statement

A partir da linha de produto Atlas 0.3.0, observou-se nas validações de campo que o relatório de conferência anual de IRPF e o pacote de declaração fiscal necessitam de identificação estrita de fontes pagadoras, administradoras e emissores, com CNPJ canônico e razão social auditável.

No ecossistema de investimentos brasileiro (B3 / CVM / Receita Federal), a relação entre um ativo financeiro e entidades jurídicas fiscais não é 1:1:
1. Um fundo imobiliário (FII) possui CNPJ próprio para declaração em Bens e Direitos (`FUND`), enquanto seus rendimentos tributados/isentos são distribuídos e informados pelo CNPJ de sua instituição administradora (`FUND_ADMINISTRATOR` ou `PAYING_SOURCE`).
2. Uma ação (ex.: PETR4, ITUB4) possui o CNPJ da emissora (`ISSUER`) para custódia, e pode ter dividendos ou juros sobre capital próprio pagos pela própria emissora ou por escriturador/instituição financeira centralizadora (`PAYING_SOURCE`).
3. Um BDR possui custodiante nacional (`BRAZILIAN_CUSTODIAN`) e entidade emissora do lastro no exterior.
4. Títulos do Tesouro Direto possuem emissão e liquidação atreladas à Secretaria do Tesouro Nacional (`TREASURY_ENTITY`).

Além disso, os dados cadastrais fiscais podem vir de fontes heterogêneas: dados regulatórios embutidos no sistema (`CANONICAL_INTERNAL`), enriquecimento via provedores externos (`PROVIDER_ENRICHED`), ou entradas e correções diretas feitas pelo investidor (`USER_ENTERED`).

Uma abordagem ingênua adicionando colunas `cnpj` e `razao_social` diretamente na tabela `assets` causaria:
- Impossibilidade de representar múltiplos papéis fiscais para o mesmo ativo.
- Conflito entre dados globais canônicos e correções locais do usuário (falta de multi-tenancy e override).
- Degradação de rastreabilidade e histórico de proveniência dos dados.

---

## 2. Decision & Architecture

Decidimos introduzir o modelo de dados canônico **Asset Fiscal Profile** (`AssetFiscalIdentity`) com cardinalidade **1 Asset -> N Fiscal Profiles**, suportado pela tabela `asset_fiscal_profiles` e repositório tipado.

### 2.1 Papéis Fiscais Suportados (`FiscalEntityRole`)
- `ISSUER`: Emissor do ativo (ex.: companhia aberta para Ações).
- `FUND`: CNPJ do próprio fundo de investimento (FII, FIA, ETF).
- `FUND_ADMINISTRATOR`: Administrador fiduciário responsável pelo informe de rendimentos do fundo.
- `PAYING_SOURCE`: Fonte pagadora primária de proventos/rendimentos.
- `BRAZILIAN_CUSTODIAN`: Custodiante ou depositário brasileiro (ex.: BDRs).
- `TREASURY_ENTITY`: Entidade de custódia e emissão do Tesouro Nacional.

### 2.2 Proveniência e Fontes de Dados (`FiscalDataSource`)
- `CANONICAL_INTERNAL`: Tabela interna de referência regulatória (`PORTFOLIO_REGULATORY_REGISTRY`).
- `PROVIDER_ENRICHED`: Provedores terceiros de cotações/cadastros.
- `USER_ENTERED`: Entrada explícita pelo usuário na interface do produto.

### 2.3 Modelo de Precedência de Resolução
Para determinar a identidade fiscal efetiva de um ativo em determinado papel para um investidor específico:
```text
USER_ENTERED (isConfirmed = true, userId = currentUserId)
       ↓ (se ausente)
CANONICAL_INTERNAL (isConfirmed = true, userId = null)
       ↓ (se ausente)
PROVIDER_ENRICHED (userId = null)
       ↓ (se ausente)
UNRESOLVED / INCOMPLETE
```

### 2.4 Validação Estrita de CNPJ (Módulo 11)
- Representação canônica como string alfanumérica de exatamente 14 dígitos numéricos (`^\d{14}$`).
- Sanitização de pontuações (`.`, `/`, `-`).
- Rejeição imediata de CNPJs inválidos por dígitos verificadores (algoritmo oficial Módulo 11 da Receita Federal).
- Rejeição de sequências com todos os dígitos idênticos (ex.: `00000000000000`, `11111111111111`).

### 2.5 Tenancy e Isolamento no Banco de Dados
- Perfis globais canônicos possuem `userId = null` e são acessíveis a todos os usuários da aplicação.
- Overrides de usuário possuem `userId = <uuid>` e são estritamente isolados pelo principal autenticado via `TenantContext`.
- Constraint única composta `(asset_id, entity_role, source, user_id)` impedindo duplicações.

### 2.6 Desacoplamento do `@atlas/tax-engine`
- O `@atlas/tax-engine` permanece uma biblioteca pura, determinística e completamente desacoplada do Prisma e do banco de dados relacional.
- As resoluções de entidades fiscais ocorrem na camada de orquestração de aplicação (`apps/api` / `@atlas/database`), alimentando os Value Objects do domínio e do motor fiscal via DTOs/interfaces agnósticas.

---

## 3. Consequences & Non-Functional Impact

- **Schema Safety**: Migration `51` (`20261116174500_add_asset_fiscal_profiles`) adiciona uma nova tabela de forma estritamente append-only, sem qualquer alteração destrutiva ou locking em tabelas existentes.
- **Auditoria Fiscal**: Cada registro possui timestamps, `source`, `isConfirmed`, `confidenceScore` e notas de proveniência (`notes`).
- **Performance**: Índices compostos por `(asset_id, entity_role)` e `(asset_id, user_id)` garantem consultas O(1) index-scan durante montagem de relatórios.
