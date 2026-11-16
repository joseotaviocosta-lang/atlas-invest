# Project Atlas — Relatório de Integração e Resolução de Identidade Fiscal no Relatório Anual de IRPF (APP-21D)

**Status:** APPROVED / READY  
**Fase:** APP-21D (0.4.0 FISCAL IDENTITY RESOLUTION, ANNUAL IRPF READ MODEL ENRICHMENT & API INTEGRATION)  
**Branch:** `feature/0.4.0-fiscal-reporting-expansion`  
**Data:** 16 de Novembro de 2026  
**Versão Base Congelada:** 0.3.0 (`v0.3.0`)  
**Banco de Dados:** 51 migrations (Sem novas migrations)  

---

## 1. Sumário Executivo

A fase **APP-21D** concluiu com sucesso a integração da fundação de dados fiscais (introduzida na APP-21C) ao pipeline de geração do **Relatório de Apoio e Conferência ao IRPF**. 

Os objetivos centrais alcançados incluem:
1. **Eliminação dos Placeholders Provisórios:** Remoção completa da lógica legada que utilizava o ticker do ativo (ex.: `"PETR4"`, `"HGLG11"`) como `payerId` ou `payerDocument` no relatório anual de proventos e posições.
2. **Matriz de Resolução de Papel Fiscal por Contexto (`ReportingFiscalContext`):**
   - **Bens e Direitos (Custódia):**
     - Ações / BDRs: `ISSUER` (Emissor).
     - FIIs: `FUND` (o próprio fundo imobiliário).
     - Renda Fixa / Tesouro Direto: `TREASURY_ENTITY` ou `ISSUER`.
   - **Rendimentos Isentos e Tributação Exclusiva (Proventos):**
     - Dividendos / JCP de Ações: `PAYING_SOURCE` com fallback para `ISSUER`.
     - Rendimentos de FII: `PAYING_SOURCE` ou `FUND_ADMINISTRATOR` (Administradora do Fundo). **Regra Inegociável:** Rendimentos de FII **nunca** utilizam o CNPJ do fundo (`FUND`), em estrita conformidade com a Instrução Normativa da Receita Federal.
     - BDRs: `BRAZILIAN_CUSTODIAN` com fallback para `ISSUER`.
3. **Resolução em Lote (Bulk Resolution):** Criação do serviço `FiscalIdentityResolverService` que busca em batch as identidades fiscais ativas para todos os ativos participantes, eliminando por completo o risco de queries N+1 no banco de dados.
4. **Isolamento de Tenant e Precedência de Resolução:**
   - Precedência estrita: `USER_ENTERED (confirmado)` > `CANONICAL_INTERNAL` > `PROVIDER_ENRICHED`.
   - Overrides manuais criados pelo Investidor A são visíveis única e exclusivamente pelo Investidor A; o Investidor B utiliza o catálogo canônico global sem qualquer vazamento de dados entre usuários.
5. **Segurança contra CNPJs Falsos (Zero Fake CNPJs):**
   - Na ausência de identidade fiscal cadastrada, o campo de documento é mantido como `null`/`undefined`.
   - Gera aviso não-bloqueante (`warning: 'MISSING_FISCAL_IDENTITY'`) e marca o status do item como `REQUIRES_CONFIRMATION` (ou o pacote como `PARTIAL`), permitindo ao usuário auditar a declaração sem causar erro 500 ou travar a emissão.
6. **Pureza Matemática e Desacoplamento:** O pacote `@atlas/tax-engine` permanece 100% puro, sem qualquer importação de `@prisma/client`, banco de dados ou NestJS.

---

## 2. Arquitetura da Solução

```
[ HTTP GET /api/v1/portfolios/:portfolioId/tax/annual-reporting?taxYear=... ]
                             │
                             ▼
     [ GetAnnualTaxReportingPackageUseCase (NestJS) ]
                             │
       ┌─────────────────────┴─────────────────────┐
       ▼                                           ▼
[ FiscalIdentityResolverService ]       [ GetAnnualInvestmentIncomeSummaryUseCase ]
       │                                           │ (Resolve CNPJ/Razão Social
       ├─► fiscalRepo.findByAssetIds(...)          │  via FiscalIdentityResolverService)
       │   (Bulk query: tenant + canonical)        │
       └─► Catalog fallback (B3 registry)          │
                             │                     │
                             └──────────┬──────────┘
                                        ▼
                   [ AnnualTaxReportingEngine (Pure Domain) ]
                                        │
             (Bens e Direitos + Rendimentos Isentos + Trib. Exclusiva)
                                        │
                                        ▼
                  [ AnnualTaxReportingPackageDTO (JSON) ]
```

---

## 3. Matriz de Resolução de Papéis Fiscais (`ReportingFiscalContext`)

Implementada em `packages/domain/src/fiscal/asset-fiscal-identity.ts`:

| Contexto de Relatório | Tipo de Ativo (`AssetType`) | Papéis Primários / Ordem de Avaliação | Precedência de Origem |
| :--- | :--- | :--- | :--- |
| **`BENS_E_DIREITOS`** | Ações (`EQUITY`) | `['ISSUER']` | USER_ENTERED > CANONICAL > PROVIDER |
| **`BENS_E_DIREITOS`** | FII (`REAL_ESTATE_FUND`) | `['FUND']` | USER_ENTERED > CANONICAL > PROVIDER |
| **`BENS_E_DIREITOS`** | BDR (`BDR`) | `['ISSUER']` | USER_ENTERED > CANONICAL > PROVIDER |
| **`BENS_E_DIREITOS`** | Renda Fixa / Tesouro | `['TREASURY_ENTITY', 'ISSUER']` | USER_ENTERED > CANONICAL > PROVIDER |
| **`DIVIDEND`** | Ações (`EQUITY`) | `['PAYING_SOURCE', 'ISSUER']` | USER_ENTERED > CANONICAL > PROVIDER |
| **`JCP`** | Ações (`EQUITY`) | `['PAYING_SOURCE', 'ISSUER']` | USER_ENTERED > CANONICAL > PROVIDER |
| **`FII_INCOME`** | FII (`REAL_ESTATE_FUND`) | `['PAYING_SOURCE', 'FUND_ADMINISTRATOR']` *(PROIBIDO: `FUND`)* | USER_ENTERED > CANONICAL > PROVIDER |
| **`BDR_DIVIDEND`** | BDR (`BDR`) | `['BRAZILIAN_CUSTODIAN', 'PAYING_SOURCE', 'ISSUER']` | USER_ENTERED > CANONICAL > PROVIDER |

---

## 4. Dicionário Regulatório de Administradoras de FII

Atualizado em `packages/database/src/fiscal/regulatory-fiscal-seed.service.ts`:
- **CSHG / Credit Suisse Hedging-Griffo:** `61.809.182/0001-30` (ex.: HGLG11).
- **Intrag DTVM (Itaú):** `62.418.140/0001-31` (ex.: KNRI11).
- **BTG Pactual Serviços Financeiros DTVM:** `59.281.253/0001-23` (ex.: BRCR11).
- **Genial Investimentos CVM:** `27.652.684/0001-62` (ex.: MALL11, IRIM11).
- **BRL Trust DTVM:** `13.486.793/0001-42` (ex.: KCRE11).

Todos os CNPJs atendem estritamente à validação de dígitos verificadores (Módulo 11 da Receita Federal).

---

## 5. Suíte de Testes e Homologação

A validação foi executada contra a base de testes isolada (`atlas_test`, porta 5433) e suítes de domínio:
- `tests/fiscal-api/app-21d-fiscal-identity-reporting.test.ts`: **6/6 passed**
  - Autenticação obrigatória (401).
  - Resolução canônica de Ações (PETR4) para Bens e Direitos e Proventos com zero tickers como documento.
  - Separação mandatória de FII: `FUND` na custódia (`11728688000147`) e `FUND_ADMINISTRATOR` nos proventos (`61809182000130`).
  - Override manual de usuário com prioridade e isolamento multi-tenant (User A vs User B).
  - Tolerância a ativo sem identidade cadastrada (`NEW3`) gerando `MISSING_FISCAL_IDENTITY` e status `REQUIRES_CONFIRMATION` sem falha de execução.
  - Carga idempotente via seed de registro regulatório.
- `tests/fiscal-api/annual-tax-reporting-api.test.ts`: **5/5 passed**
- `tests/domain/asset-fiscal-identity.test.ts`: **13/13 passed**
- `tests/tax-engine/annual-tax-reporting-fixtures.test.ts`: **27/27 passed**
- `tests/tax-engine/annual-tax-reporting-scale.test.ts`: **3/3 passed**
- `tests/tax-engine/annual-tax-reporting-fuzz.test.ts`: **10.000 fuzz cases passed**

---

## 6. Governança e Integridade

- **Schema:** 51 migrations intactas. Nenhuma migration foi adicionada na APP-21D.
- **Versão:** `0.3.0` mantida inalterada no `package.json` de todos os pacotes.
- **UI / PDF / Impressão:** Não implementados (reservados para fases futuras).
- **Git Push:** Não executado (política local de governança).
