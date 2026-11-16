# Project Atlas — Registro de Release Estável v0.2.0

Data de Homologação: 16 de Novembro de 2026  
Status Oficial: `APP_19F_STABLE_0_2_0_READY`

---

## 1. Identidade e Rastreabilidade do Release

- **Versão:** `0.2.0`
- **Canal:** `stable`
- **Tag Git:** `v0.2.0` (annotated tag)
- **Commit do Executável Homologado:** `a7053c706de692e2c86dbd199029644c8326f336`
- **Tag Object Hash:** `86c6dfee054679364843080b3686661ae4648497`
- **Tag Message:** `Atlas 0.2.0 stable release`
- **Branch:** `feature/0.2.0-core-expansion`
- **Git Push:** `NOT_EXECUTED` (restrição operacional cumprida rigorosamente)
- **Baseline Anterior:** `0.1.1` (`749fc4bdf9e359993aea1ba795b0fb74fd1806a0`, tag `v0.1.1`)

---

## 2. Artefato Binário de Instalação

- **Arquivo:** `Atlas_0.2.0_x64-setup.exe`
- **Caminho:** `release/0.2.0/Atlas_0.2.0_x64-setup.exe`
- **Tamanho Exato:** `44.002.419 bytes` (~41,96 MiB)
- **SHA-256:** `C4587065403F8CD82D9E66A2DE977376B8F85842CDC4ECB71AF66B8E64E42FF4`
- **Assinatura:** `UNSIGNED_ACCEPTED_FOR_CONTROLLED_DISTRIBUTION`
- **Empacotador:** NSIS Standalone Installer (compressão sólida LZMA)

---

## 3. Banco de Dados e Migrations

- **Total de Migrations:** 50 migrations versionadas em `packages/database/prisma/migrations`
- **Status de Schema:** `NO_SCHEMA_CHANGE` (zero alteração DDL ou migração necessária)
- **Isolamento de Portas:** Produção/Desktop em `127.0.0.1:5434`, Testes em `127.0.0.1:5433`

---

## 4. Totais e Cobertura de Testes Automatizados

- **Suíte Desktop Completa (`test:app`):** 36 arquivos de teste, **349 testes aprovados** (0 falhas)
- **Motor de Exportação Excel (`tests/import-engine`):** 11 testes aprovados (1.000 posições exportadas em < 250ms)
- **Provedor e Cache de Fundamentos (`tests/market-data`):** 16 testes aprovados
- **Testes de Integração API (`tests/api`):** 7 testes aprovados (4 fundamentos, 3 exportação Excel com 401/404 anti-enumeração)
- **Precisão e Drill de Backup/Restore (`tests/database`):** 5 testes aprovados (100% integridade do ledger, zero data loss)
- **Verificação de Compilação Tauri / Rust:** `cargo check` aprovado com 0 erros

---

## 5. Homologação de Atualização e Transição em Campo

- **Upgrade 0.1.1 → 0.2.0:** Testado com preservação integral de usuários, sessões, carteiras, ativos, transações e histórico de auditoria.
- **Transição 0.2.0-rc.1 → 0.2.0:** Binário compilado com substituição exata de strings de versão e paridade funcional 1:1.
- **Incidentes Operacionais:** Zero P0, zero P1, zero P2.
- **Integridade Transacional:** Zero corrupção, zero perda de dados.
- **Segurança de Rede:** Exposição restrita estritamente a loopback `127.0.0.1`.

---

## 6. Limitações Conhecidas

- Aplicação não assinada por certificado EV público (aceita para distribuição controlada com aviso SmartScreen padrão).
- Sem sincronização em nuvem ou suporte mobile multiplataforma.
- Múltiplos fundamentalistas são descritivos e informativos, sem recomendação de investimento.
