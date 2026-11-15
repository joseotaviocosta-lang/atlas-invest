# Atlas Invest — Release Notes
## Versão 0.1.0-rc.2 (Release Candidate 2)

Data: 15 de Novembro de 2026  
Canal: Desktop Standalone (Windows x64)  
Baseline: `0.1.0-rc.1`

---

### 1. Resumo Executivo
A versão **0.1.0-rc.2** foi gerada após a execução da bateria formal de aceitação da fase **APP-17E** sobre o Release Candidate 1. Esta versão implementa uma correção de segurança mandatória no socket de rede da API local, garantindo que o serviço escute estritamente na interface de loopback (`127.0.0.1:3001`), eliminando qualquer possibilidade de exposição em interfaces públicas ou de rede local (`0.0.0.0`).

---

### 2. O Que Mudou
- **Hardening de Rede — Bind Estrito a Loopback (Gate L):**
  - O endpoint HTTP da API NestJS agora vincula explicitamente a interface `127.0.0.1` em modo desktop local proprietário (`ATLAS_LOCAL_OWNER_MODE`), em conformidade estrita com o banco PostgreSQL local (já restrito a `127.0.0.1:5434`). Zero portas expostas em `0.0.0.0`.
- **Sincronização de Metadados e Manifestos:**
  - Versão atualizada uniformemente para `0.1.0-rc.2` em todos os manifestos de empacotamento, Tauri, pacotes monorepo e metadados de diagnóstico.
- **Homologação Completa dos 21 Gates:**
  - Validação comprovada de boot, ciclos de reinicialização controlada (3/3), recuperação pós-crash (kill abrupto sem perda de transações), parsing CSV de alta tolerância (delimitador `;`, vírgula decimal, sinônimos do mercado nacional), backup triplo estruturado (`.sql`, `.sha256`, `.metadata.json`), restauração isolada verificada e sanitização de logs.

---

### 3. Bugs e Inconsistências Corrigidos
- **Vulnerabilidade de Socket de Rede (Gate L):** Eliminação de bind em `0.0.0.0:3001` na API local desktop, restringindo compulsoriamente a comunicação a `127.0.0.1:3001`.

---

### 4. Limitações Conhecidas (Known Limitations)
- **Transparência B3:** O Atlas **NÃO** possui conexão direta com os servidores da B3. Cotações e apuração são obtidas via BRAPI (pública ou com chave própria do usuário armazenada no Windows Credential Manager).
- **Primeiro Boot:** Em discos mecânicos ou logo após upgrade/instalação silenciosa, o primeiro boot pode levar entre 8s e 15s para garantir locks exclusivos do PostgreSQL e integridade das 50 migrations.
- **Exportação:** Exportação para Excel (.xlsx) permanece mapeada no backlog de produto.

---

### 5. Artefato e Integridade Criptográfica
- **Arquivo:** `Atlas_0.1.0-rc.2_x64-setup.exe`
- **Tamanho:** 43.992.204 bytes (41.95 MiB)
- **SHA-256:** `DBDFD36B0371DF8FAA45ECE050CF1B5D919F436364B66B9C8C4C25D84EB78095`
- **Assinatura:** `UNSIGNED_ACCEPTED_FOR_CONTROLLED_DISTRIBUTION` (distribuição controlada de piloto/RC).

---

### 6. Instruções de Atualização (Upgrade)
1. Execute o instalador `Atlas_0.1.0-rc.2_x64-setup.exe` sobre a versão existente (`0.1.0-pilot.1` ou `0.1.0-rc.1`).
2. O instalador substitui com segurança os binários de runtime sem afetar seu banco de dados local (`%LOCALAPPDATA%\Atlas\pg_data`) ou histórico de backups.
3. As 50 migrações de banco de dados e dados cadastrados permanecem integralmente preservados.
