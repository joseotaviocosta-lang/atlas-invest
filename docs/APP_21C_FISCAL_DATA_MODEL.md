# APP-21C: Fiscal Data Model, Paying-Source Registry & Provenance Foundation

- **Product Phase**: 0.4.0 Foundation (Phase APP-21C)
- **Active Stable**: Atlas 0.3.0 (Commit `72a1525d61b59ce93f2891c9b39fd128a39a50f6`)
- **Status**: Ready / Implemented
- **Schema Migration**: 51 (`20261116174500_add_asset_fiscal_profiles`)

---

## 1. Visão Geral e Propósito

A fase APP-21C estabelece os alicerces canônicos de modelagem fiscal de ativos no Project Atlas para a futura linha `0.4.0`.

A partir dos testes de campo da versão `0.3.0` (APP-21A e APP-21B), identificou-se que relatórios fiscais impressos/exportados e conferências de IRPF exigem identificação precisa de pessoas jurídicas responsáveis (emissores, administradores fiduciários e fontes pagadoras de rendimentos), com separação de responsabilidades e suporte a overrides pelo investidor.

A implementação cumpre as seguintes invariantes inegociáveis:
1. **Zero Floats**: Nenhuma lógica monetária ou fiscal utiliza floats.
2. **Cardinalidade 1:N**: Um único ativo pode possuir múltiplos papéis fiscais distintos (ex.: FII possui o CNPJ do fundo para custódia e o CNPJ da administradora para informes de rendimentos).
3. **Validação Módulo 11**: CNPJs são validados com o algoritmo oficial da Receita Federal e canonicamente formatados como strings de 14 dígitos.
4. **Resolução de Precedência**: Dados inseridos/confirmados pelo usuário têm precedência sobre os dados regulatórios canônicos do sistema, que por sua vez têm precedência sobre enriquecimentos automáticos de provedores.
5. **Isolamento e Tenancy**: Perfis canônicos são compartilhados (`userId = null`); overrides de usuário são estritamente isolados pelo `userId`.
6. **Desacoplamento do Tax Engine**: O `@atlas/tax-engine` não possui dependência de banco de dados ou Prisma.

---

## 2. Tipos de Domínio (`@atlas/domain`)

Localização: `packages/domain/src/fiscal/asset-fiscal-identity.ts`

### 2.1 Papéis Fiscais (`FiscalEntityRole`)
- `ISSUER`: Emissor do ativo financeiro (ações ordinárias/preferenciais, debêntures, notas).
- `FUND`: CNPJ do próprio fundo de investimento (FII, FIA, ETF).
- `FUND_ADMINISTRATOR`: Administradora fiduciária responsável pelo informe de rendimentos.
- `PAYING_SOURCE`: Fonte pagadora primária de proventos/dividendos/juros.
- `BRAZILIAN_CUSTODIAN`: Custodiante ou instituição depositária brasileira (BDRs).
- `TREASURY_ENTITY`: Secretaria do Tesouro Nacional / entidade soberana.

### 2.2 Fontes de Proveniência (`FiscalDataSource`)
- `CANONICAL_INTERNAL`: Cadastro regulatório interno auditado.
- `PROVIDER_ENRICHED`: Provedor terceiro de dados de mercado.
- `USER_ENTERED`: Entrada manual informada pelo investidor.

### 2.3 Entidade e Resolução
- `AssetFiscalIdentity`: Entidade imutável encapsulando a identidade fiscal de um ativo.
- `validateCnpj(cnpj: string): boolean`: Validação estrita por módulo 11.
- `sanitizeCnpj(cnpj: string): string`: Sanitização removendo caracteres não-numéricos e validando tamanho canônico (14 dígitos).
- `formatCnpj(cnpj: string): string`: Formatação canônica `XX.XXX.XXX/YYYY-ZZ`.
- `resolveEffectiveFiscalIdentity(profiles, role, userId)`: Função determinística pura que calcula a identidade fiscal efetiva seguindo a cadeia de precedência.

---

## 3. Persistência e Banco de Dados (`@atlas/database`)

### 3.1 Migration 51
Arquivo: `packages/database/prisma/migrations/20261116174500_add_asset_fiscal_profiles/migration.sql`

Tabela criada: `asset_fiscal_profiles`
- `id`: UUID (Primary Key).
- `asset_id`: FK para `assets(id)` com `ON DELETE CASCADE`.
- `entity_role`: VARCHAR(32) indexado.
- `cnpj`: VARCHAR(14) NOT NULL.
- `legal_name`: VARCHAR(255) NOT NULL (Razão Social).
- `trade_name`: VARCHAR(255) NULL (Nome Fantasia).
- `source`: VARCHAR(32) NOT NULL (`CANONICAL_INTERNAL`, `PROVIDER_ENRICHED`, `USER_ENTERED`).
- `is_confirmed`: BOOLEAN DEFAULT true.
- `confidence_score`: NUMERIC(5, 4) DEFAULT 1.0000.
- `notes`: TEXT NULL.
- `user_id`: UUID NULL (FK para `users(id)` com `ON DELETE CASCADE`).
- `created_at`: TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.
- `updated_at`: TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP.

Índices criados:
- `asset_fiscal_profiles_asset_id_entity_role_source_user_id_key` (UNIQUE composto).
- `asset_fiscal_profiles_asset_id_entity_role_idx`.
- `asset_fiscal_profiles_asset_id_user_id_idx`.
- `asset_fiscal_profiles_cnpj_idx`.

### 3.2 Repositório Tipado
Localização: `packages/database/src/repositories/asset-fiscal-profile.repository.ts`
Implementa: `IAssetFiscalProfileRepository`
- `findByAssetId(assetId, userId?)`: Recupera perfis globais e específicos do usuário.
- `findByAssetAndRole(assetId, entityRole, userId?)`: Recupera perfis para papel específico.
- `resolveEffective(assetId, entityRole, userId?)`: Resolução atômica da identidade efetiva.
- `upsert(profile)`: Inserção/atualização idempotente.
- `delete(id, userId?)`: Exclusão protegida por ownership do usuário.

### 3.3 Serviço de Carga Regulatória
Localização: `packages/database/src/fiscal/regulatory-fiscal-seed.service.ts`
- `seedRegulatoryFiscalProfiles(prisma)`: Alimenta perfis canônicos para ativos cadastrados a partir do catálogo `PORTFOLIO_REGULATORY_REGISTRY`, atribuindo os papéis adequados (ex.: FII recebe `FUND` e `FUND_ADMINISTRATOR`, ações recebem `ISSUER` e `PAYING_SOURCE`).

---

## 4. Integração na API (`apps/api`)

- Token de injeção de dependência registrado: `ASSET_FISCAL_PROFILE_REPOSITORY = Symbol('ASSET_FISCAL_PROFILE_REPOSITORY')`.
- Registrado e exportado no `DatabaseModule` (`apps/api/src/database/database.module.ts`).
- Suporta injeção limpa em futuros casos de uso da linha `0.4.0` (relatório anual IRPF enriquecido, exportações e endpoints de gestão de perfil fiscal).

---

## 5. Garantias de Qualidade e Testes

- **Testes Unitários de Domínio**: `tests/domain/asset-fiscal-identity.test.ts` (11 testes cobrindo validação de CNPJ, sanitização, formatação, precedência de resolução e rejeição de dados espúrios).
- **Testes de Integração de Repositório**: `tests/database/asset-fiscal-profile-repository.test.ts` (4 testes ponta a ponta contra banco de dados PostgreSQL `atlas_test`, validando persistência, isolamento por usuário, precedência e seeding idempotente).
- **Tax Engine Isolation**: Suíte completa do `@atlas/tax-engine` (78 arquivos de teste, 815 testes) permanece 100% verde com zero dependência externa.
- **Backup Invariant Verification**: `packages/database/src/backup/index.ts` atualizado para baseline de 51 migrations.
