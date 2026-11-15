# Project Atlas — Release Record: Versão 0.1.0 (Estável)

Data de Homologação: 15 de Novembro de 2026  
Status Oficial: `APP_17G_CONTROLLED_DISTRIBUTION_READY`  
Veredito Anterior: `APP_17F_STABLE_0_1_0_READY`  

---

## 1. Identificação Formal do Release

| Parâmetro | Valor Homologado |
| :--- | :--- |
| **Produto** | Atlas (Atlas Invest Desktop) |
| **Versão SemVer** | `0.1.0` |
| **Commit Target** | `eca0ba9695077124c3a93f053f68a93e05dacf4e` |
| **Mensagem do Commit** | `chore(release): promote Atlas 0.1.0` |
| **Tag Git Anotada** | `v0.1.0` |
| **Alvo da Tag** | `eca0ba9695077124c3a93f053f68a93e05dacf4e` |
| **Status de Push** | `LOCAL_TAG_CREATED_NOT_PUSHED` (distribuição controlada local) |
| **Plataforma / Arquitetura** | Windows x64 (Windows 10 / Windows 11) |
| **Tipo de Build** | `release` (otimizado via Tauri v2 + Cargo) |

---

## 2. Identidade Criptográfica do Artefato

| Propriedade | Valor |
| :--- | :--- |
| **Nome do Arquivo** | `Atlas_0.1.0_x64-setup.exe` |
| **Tamanho Exato** | `43.989.948 bytes` (41.95 MiB) |
| **Algoritmo de Hash** | `SHA-256` |
| **Hash SHA-256** | `CC6BFB539BFD1A5096EAE6CC770BD72C64899F8DE10A4BB62497B8F2FF25C651` |
| **Arquivo Checksum** | `Atlas_0.1.0_x64-setup.exe.sha256` |
| **Status de Assinatura** | `UNSIGNED_ACCEPTED_FOR_CONTROLLED_DISTRIBUTION` |

---

## 3. Coerência Estrutural e Arquitetura Local-First

- **PostgreSQL Embarcado:** PostgreSQL 18 local executando estritamente em `127.0.0.1:5434`.
- **API Privada Desktop:** Node.js privado executando `bundle.cjs` em `127.0.0.1:3001`.
- **Isolamento de Rede:** Zero bindings em `0.0.0.0`; nenhuma porta ou socket exposto para a LAN ou internet pública.
- **Banco de Dados:** Schema relacional com 50 migrations DDL aplicadas e 68 tabelas verificadas.
- **Armazenamento de Segredos:** Chaves de API (BRAPI) gerenciadas exclusivamente pelo Windows Credential Manager.
- **Mecanismo de Instância Única:** Mutex Win32 nativo com restauração de janela e recuperação de processos órfãos.

---

## 4. Evidência de Testes e Homologação Técnica

- **Suíte Import Engine:** 239 testes aprovados (22 arquivos de teste).
- **Suíte Atlas App (Frontend & Desktop UI):** 335 testes aprovados (34 arquivos de teste).
- **Suíte Tauri Rust (Cargo Test):** 12 testes aprovados.
- **Drill de Recuperação de Banco (Restore Verify):** 1 drill executado com sucesso (RTO: 2.978ms, 50 migrations, 68 tabelas íntegras).
- **Total Consolidado:** **587 testes aprovados (0 falhas)**.
- **Testes de Resiliência:** 3 ciclos controlados de reinício (tempo médio: 10.4s) e teste de crash recovery (`taskkill /F`) com integridade de 100/100 transações e recuperação de locks em 10.6s.

---

## 5. Pacote de Distribuição Controlada

Estrutura preparada em `release/0.1.0/`:
- `Atlas_0.1.0_x64-setup.exe`
- `Atlas_0.1.0_x64-setup.exe.sha256`
- `DISTRIBUTION_README.txt`
- `PILOT_QUICK_START.md`
- `RELEASE_NOTES_0.1.0.md`

Auditoria de Conteúdo: **PASS** (Zero `.env`, `.git`, credenciais, logs ou dados reais de usuários presentes).

---

## 6. Limitações Conhecidas

1. **Sem Conexão B3 Direta:** Dados de mercado e cotações sincronizados via BRAPI.
2. **Entrada de Dados:** Via importação de arquivos CSV ou inserção manual no Ledger.
3. **Inicialização a Frio:** Primeiro boot após instalação/migração pode levar de 8s a 15s em discos convencionais.
4. **Exportação de Relatórios:** Exportação nativa em formato Excel (.xlsx) mapeada para releases futuros.
5. **Assinatura de Código:** Binário sem certificado comercial EV; integridade garantida via SHA-256.

---

## 7. Procedimento de Rollback de Referência

Em caso improvável de necessidade de reversão operacional:
1. O release anterior validado é o Release Candidate 2 (`0.1.0-rc.2`).
2. Não é recomendado reverter schemas de banco de dados diretamente.
3. O procedimento de disaster recovery prioritário deve utilizar o backup verificado mais recente (`.sql` + `.sha256` + `.metadata.json`) conforme documentado em `PILOT_SUPPORT_RUNBOOK.md`.
