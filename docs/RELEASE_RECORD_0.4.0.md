# Project Atlas — Release Record 0.4.0

## Resumo Executivo da Versão Estável 0.4.0

- **Produto:** Atlas Desktop
- **Versão:** 0.4.0 (Stable Release)
- **Data de Lançamento:** 17 de Novembro de 2026
- **Branch:** `feature/0.4.0-fiscal-reporting-expansion`
- **Commit Executável:** `2211f224ce38cb1f9c4db9d1fa15303c4504f576`
- **Tag:** `v0.4.0`
- **Banco de Dados:** 51 Migrations (Zero Pendências, Migration 51 idempotente e append-only)
- **Status de Assinatura:** `UNSIGNED_CONTROLLED_RELEASE`

---

## 1. Artefato Oficial de Distribuição

- **Instalador:** `release/0.4.0/Atlas_0.4.0_x64-setup.exe`
- **Tamanho:** `44.117.123 bytes` (~42.07 MiB)
- **SHA-256:** `5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898`
- **Manifesto:** `docs/releases/ATLAS_0.4.0_RELEASE_MANIFEST.json`
- **Notas de Release:** `docs/RELEASE_NOTES_0.4.0.md`
- **Instruções de Distribuição:** `release/0.4.0/DISTRIBUTION_README.txt`

---

## 2. Governança e Upgrade Safety da Migration 51

A versão 0.4.0 introduz formalmente a migration 51 (`20261116174500_add_asset_fiscal_profiles`):
1. **Append-Only:** A tabela `asset_fiscal_profiles` foi criada sem alterar tabelas de ledger, contas, ativos ou movimentações.
2. **Índice Único:** `(tenant_id, asset_id, fiscal_role)` garante unicidade tanto para registros de sistema (tenant nulo) quanto para overrides de usuário.
3. **Upgrade 0.3.0 $\rightarrow$ 0.4.0:** Homologado com 100% de sucesso via `tests/database/upgrade-migration-proof.test.ts`.

---

## 3. Resumo de Testes Automatizados

| Componente | Suítes / Arquivos | Testes | Status |
| :--- | :--- | :--- | :--- |
| **Typecheck** | 29 packages | N/A | **PASS** (0 erros) |
| **Domain Engine** | 12 arquivos | 100 testes | **PASS** (100%) |
| **Database & Migration Proof** | 1 arquivo | 3 testes | **PASS** (100%) |
| **Desktop Application (App)** | 42 arquivos | 376 testes | **PASS** (100%) |
| **Fiscal API & Completeness** | 2 arquivos | 11 testes | **PASS** (100%) |
| **Excel Export (Temporal & Multi-Sheet)** | 2 arquivos | 7 testes | **PASS** (100%) |

---

## 4. Limitações Conhecidas

- Sem transmissão automática ou integração direta com sistemas da Receita Federal.
- Sem integração em tempo real com o portal B3 Investidor.
- Ativos não contemplados no seed regulatório padrão exigem preenchimento manual via tela de completude.
