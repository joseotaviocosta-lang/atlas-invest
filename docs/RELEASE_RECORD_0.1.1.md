# ATLAS INVEST — REGISTRO OFICIAL DE RELEASE (RELEASE RECORD)
## Versão 0.1.1 — Patch de Manutenção & Resiliência em Campo

**Data do Registro:** 16 de novembro de 2026  
**Classificação:** Patch Release Estável (Manutenção & Resiliência)  
**Status Oficial:** RELEASE HOMOLOGADO & PRONTO PARA DISTRIBUIÇÃO CONTROLADA  
**Veredito Técnico:** `APP_18D_0_1_1_CONTROLLED_DISTRIBUTION_READY`  

---

### 1. RASTREABILIDADE TÉCNICA E GOVERNANÇA GIT

- **Branch de Trabalho:** `feature/phase-4l1-contextual-tax-intelligence-foundation`
- **Commit Executável Homologado:** `749fc4bdf9e359993aea1ba795b0fb74fd1806a0`
  - *Mensagem:* `fix(desktop): implement 0.1.1 field findings and prepare patch release`
- **Tag Git Oficial:** `v0.1.1`
  - *Tipo:* Annotated Tag (`Atlas 0.1.1 stable patch release`)
  - *Target Exato:* `749fc4bdf9e359993aea1ba795b0fb74fd1806a0` (aponta rigorosamente para o commit executável)
- **Status de Push Remoto:**
  - Branch: `NOT_PUSHED` (apenas local)
  - Tag `v0.1.1`: `LOCAL_TAG_CREATED_NOT_PUSHED`
  - Publicação Externa: `NOT_PUBLISHED`

---

### 2. IDENTIDADE DO ARTEFATO BINÁRIO

- **Nome do Instalador:** `Atlas_0.1.1_x64-setup.exe`
- **Plataforma / Arquitetura:** Windows x64 (compatível com Windows 10 e Windows 11)
- **Modo de Instalação:** CurrentUser (sem elevação UAC invasiva, sem necessidade de admin)
- **Diretório Canônico de Instalação:** `%LOCALAPPDATA%\Atlas`
- **Diretório Canônico de Dados:** `%LOCALAPPDATA%\Atlas` / `%APPDATA%\com.atlasinvest.desktop`
- **Tamanho Exato do Arquivo:** `43.992.316 bytes` (~41.95 MiB)
- **Checksum Criptográfico SHA-256:**
  ```text
  8240249BF68EA19388E04F5560FB47F5C6B32E9A8FC7865453983DAED94D6580
  ```
- **Status de Assinatura:** `UNSIGNED_ACCEPTED_FOR_CONTROLLED_DISTRIBUTION` (sem certificado comercial EV)

---

### 3. BASELINE DE DADOS E TESTES AUTOMATIZADOS

- **Baseline de Migrações (Prisma):** **50 migrações** (estritamente preservadas).
- **Novas Migrações no Patch 0.1.1:** **0 migrações** (`NO_SCHEMA_CHANGE`).
- **Suíte Consolidada de Testes Automatizados:**
  - `@atlas/import-engine`: **246/246 PASS** (incluindo testes dedicados do INC-002 e matriz de whitespace)
  - `@atlas/database`: **269/269 PASS** (integridade de foreign keys, ledger append-only e backup/restore)
  - `@atlas/app`: **337/337 PASS** (frontend desktop, componentes de maturidade e startup contextual)
  - Rust / Tauri Native (`cargo test`): **12/12 PASS** (token storage, clean environment e comando nativo)
  - **Total Geral:** **864 testes executados / 0 falhas**.

---

### 4. ESCOPO IMPLEMENTADO E HOMOLOGADO (PATCH 0.1.1)

1. **CAND-001 / INC-002 (Normalização de Cabeçalhos CSV):**
   - Aplicação automática de `.trim()` em todos os nomes de coluna de arquivos CSV na primeira linha antes de qualquer tentativa de resolução de aliases.
   - Adição de aliases multi-palavra B3 canônicos sem pontuação e sem espaços (`codigodenegociacao`, `datadonegocio`, etc.).
   - Replay em runtime real com fixture de campo: `200 OK` e zero necessidade de edição manual.
2. **CAND-002 / INC-001 (Transparência de Status BRAPI Degradação):**
   - Introdução de badge de alerta `"⚠️ BRAPI instável · cache ativo"` com tooltip nativo `"BRAPI temporariamente instável — usando cotações em cache."`.
   - Distinção explícita entre indisponibilidade do provedor externo e falha da API local do Atlas.
3. **CAND-003 (Acesso Nativo à Pasta de Backups):**
   - Botão *"Abrir pasta de backups"* no card de backup de Configurações, disparando o Explorer do Windows via comando nativo seguro (`open_backup_folder`), com proteção anti-injeção de shell e criação automática caso a pasta não exista.
4. **CAND-004 (Feedback Contextual em Discos Lentos / HDDs Mecânicos):**
   - Nota transparente e honesta exibida após 5 segundos de inicialização em discos lentos ou clusters pesados, sem timers simulados ou barras falsas de progresso.

---

### 5. PACOTE DE DISTRIBUIÇÃO CONTROLADA (`release/0.1.1/`)

O diretório de distribuição contém estritamente os seguintes arquivos validados:
1. `Atlas_0.1.1_x64-setup.exe` (executável oficial de 43.992.316 bytes)
2. `Atlas_0.1.1_x64-setup.exe.sha256` (checksum oficial SHA-256)
3. `DISTRIBUTION_README.txt` (orientações completas, requisitos e verificação)
4. `PILOT_QUICK_START.md` (guia passo a passo de primeiro acesso)
5. `RELEASE_NOTES_0.1.1.md` (notas formais de release do patch)

*Auditoria de Conteúdo:* Confirmada total ausência de `.env`, segredos, bancos de dados, logs operacionais ou dados sensíveis.

---

### 6. PROCEDIMENTO DE UPGRADE E ROLLBACK

#### Upgrade In-Place (0.1.0 → 0.1.1):
1. Fechar o Atlas.
2. (Recomendado) Confirmar backup existente em `%LOCALAPPDATA%\Atlas\backups`.
3. Executar `Atlas_0.1.1_x64-setup.exe` (upgrade in-place automático sem perda de dados).
4. Abrir o Atlas e confirmar versão `0.1.1` em Configurações.

#### Rollback Conservador:
Em caso improvável de anomalia, como a estrutura de banco permaneceu em 50 migrações (sem alterações DDL), o investidor pode reinstalar o `Atlas_0.1.0_x64-setup.exe` diretamente sobre a aplicação ou restaurar o backup SQL gerado.

---

### 7. LIMITAÇÕES CONHECIDAS MANTIDAS

- Integração B3 direta via OAuth ou Área do Investidor ainda não implementada (importação via arquivos CSV/XLSX canônicos).
- Suporte a exportação de relatórios em Excel (.xlsx) fora do escopo deste patch.
- O executável não possui assinatura digital EV (requer confirmação no SmartScreen).
- Inicialização inicial (cold boot) em discos rígidos mecânicos de 5400 RPM pode levar entre 8 a 15 segundos.
