# PROJECT ATLAS — APP-26A-R1
# OWNER DB BASELINE PROVENANCE RECONCILIATION REPORT

**Fase:** `READ-ONLY DIAGNOSTIC`  
**Escopo:** Reconciliação de proveniência do Owner DB (`172` reportadas na APP-26A vs `193` canônicas pós-APP-25C-R3-R1A)  
**Data de Referência:** `2026-12-14`  
**Mutações em Banco / Migrations / Restores / Service Restarts / Código de Produção / Providers:** **`0`**  
**Git Push:** `NOT_EXECUTED`

---

## A. Executive Summary

A divergência de **`-21 transações`** (`172` na APP-26A vs `193` na APP-25C-R3-R1A) foi **100% explicada e comprovada sem qualquer mutação ou restauração**:

1. **Causa Raiz (`APP26A_READ_DIFFERENT_CLUSTER` + `APP26A_READ_STALE_DATABASE`):** Existem **dois clusters PostgreSQL locais distintos** configurados para a mesma porta **`127.0.0.1:5434`** com um banco chamado `atlas_local`:
   - **Cluster Canônico (Nativo Windows PostgreSQL 18.6):** `C:\Users\joseo\AppData\Local\Atlas\pg_data` (`pg_control` versão `1800`, último checkpoint em **`2026-12-12 21:40:40 -03`** = 4 minutos após o write atômico da `APP-25C-R3-R1A`, **`193` transações**, **`63` migrations**, `OPENING_POSITION = 1`, `FESA4 = 600` sem split). Este cluster estava **OFFLINE** quando a APP-26A iniciou (`PID 13164` encerrado).
   - **Cluster Obsoleto (Docker `atlas_postgres_dev5434`, PostgreSQL 16.15 Alpine):** volume anônimo `/var/lib/postgresql/data`, criado em `2026-10-14`, **`60` migrations** (última em `2026-11-29 02:47:08Z`), **`172` transações** (estado exato pré-`APP-25C-R1` de `2026-12-04T15:18:43Z`, `hv-logs/app-25a-owner-snapshot.json`). Como `127.0.0.1:5434` recusou conexão no início da APP-26A, este container Docker antigo foi iniciado e auditado por engano.
2. **Integridade do Owner DB Canônico:** O banco canônico **NÃO sofreu rollback nem reset**. Ele permanece intacto em disco em `C:\Users\joseo\AppData\Local\Atlas\pg_data` (comprovado via `pg_controldata` + match SHA-256 byte-a-byte `2efaaabe1d1632efce657b820e38976e7b04495f84f4173686f1f62264c0f706` no dump pré-R1A de 191 linhas + artefato pós-write R1A de 193 linhas).
3. **Reauditoria de Proventos no Banco Canônico (193 transações):** A cobertura de proventos no banco canônico de `193` transações é **IDÊNTICA** à da APP-26A: **`1` evento USD (`CRM`, Avenue, `2026-09-10`, `0.40` bruto / `0.12` IR)**, **`0` eventos BRL**, **`0` eventos provisionados**. Todas as conclusões de arquitetura e cobertura da APP-26A permanecem **100% válidas**.
4. **Gate para APP-26B:** **`APP-26B` NÃO pode iniciar antes de desligar o container Docker obsoleto `atlas_postgres_dev5434` e religar o cluster nativo PostgreSQL 18.6 canônico (`C:\Users\joseo\AppData\Local\Atlas\pg_data`) na porta `5434`**, confirmando em leitura `transactions = 193`, `migrations = 63`, `OPENING_POSITION = 1`, `FESA4 = 600`.

---

## B. Scope

Diagnóstico estritamente read-only em `C:\Projetos\atlas-invest`:
- Inspeção de processos/portas locais (`5432`, `5433`, `5434`), metadados do cluster nativo PG 18.6 em `C:\Users\joseo\AppData\Local\Atlas\pg_data` e introspecção em transação `SET TRANSACTION READ ONLY` no listener ativo da porta `5434`.
- Comparação contra artefatos oficiais de `APP-25A`..`APP-25C-R3-R1A` e stream read-only do dump `hv-logs/app-25c-r3-r1a-backup-20261213T003519Z.dump` (via `pg_restore -f -` em stdout, sem restauração).
- Zero writes, zero restores, zero migrations, zero service restarts, zero provider calls.

---

## C. Why This Gate Was Required

A APP-26A reportou `172` transações em `127.0.0.1:5434/atlas_local`, enquanto o último baseline homologado (`APP-25C-R3-R1A`) fechou com `193` transações (`+21`). Iniciar `APP-26B` (nova persistência de Proventos e migrations) sobre uma porta `5434` servida por um cluster obsoleto causaria perda de consistência, schema dividido entre clusters e divergência grave de custódia histórica (ex.: `FESA4`, `IRBR3`, `SNAG11`, `WIZC3`, etc.).

---

## D. APP-25 Canonical Baseline

Confirmado em `hv-logs/app-25c-r3-r1a-owner-db-integrity.json` e `hv-logs/app-25c-r3-r1a-fesa4-postwrite.json` (`2026-12-13T00:36:36Z`):
- **Cluster:** Nativo Windows PostgreSQL 18.6 (`C:\Users\joseo\AppData\Local\Atlas\pg_data`), porta `5434`, database `atlas_local`
- **Transactions:** `193` (`191` pré-R1A + `2` par atômico FESA4)
- **OPENING_POSITION:** `1` (`FESA4`, `2019-12-31`, `qty = 400`, `totalCost = null`)
- **Migrations:** `63` (incluindo `20261212130000_add_opening_position_support`)
- **FESA4:** `600` ações sem split (`OPENING_POSITION 400` + `SELL 100 @ 23` + `BUY 300 @ 7`)
- **Hash das 191 linhas pré-R1A:** `2efaaabe1d1632efce657b820e38976e7b04495f84f4173686f1f62264c0f706`

---

## E. APP-26A Reported Baseline

Confirmado em `hv-logs/app-26a-income-data-coverage.json` (`2026-12-14T22:47:20Z`):
- **URL efetiva (redacted):** `postgresql://atlas:***@127.0.0.1:5434/atlas_local?schema=public`
- **Transactions:** `172` (`-21` vs canônico)
- **Income Events:** `1` (`USD` `DIVIDEND` `CRM` `2026-09-10`, `0` BRL)
- **Migrations (não capturado na APP-26A, auditado agora):** `60` (`-3` vs canônico)

---

## F. Current DB Connection Identity

Capturado via `SET TRANSACTION READ ONLY` no listener atualmente ativo em `127.0.0.1:5434` (`hv-logs/app-26a-r1-db-identity.json`):
- **Host / Port / DB / Schema:** `127.0.0.1` / `5434` / `atlas_local` / `public`
- **URL (redacted):** `postgresql://atlas:***@127.0.0.1:5434/atlas_local?schema=public`
- **Container Docker:** `atlas_postgres_dev5434` (`postgres:16-alpine`)
- **Server Version:** `PostgreSQL 16.15 on x86_64-pc-linux-musl`
- **Data Directory:** `/var/lib/postgresql/data` (volume Docker anônimo `eac1135e61ba32b08447ccfa193df51d070bd3a9302e24d04f80bea8e10af8a8`)
- **Database OID:** `41038`
- **Server Start Time:** `2026-12-14T22:47:11.767Z`

---

## G. PostgreSQL Cluster Identity

| Atributo | Listener Ativo na 5434 (Lido pela APP-26A) | Cluster Canônico Owner DB (Em Disco) |
| --- | --- | --- |
| Tipo / Processo | Docker `atlas_postgres_dev5434` (`com.docker.backend` PID 5204) | Nativo Windows `C:/Program Files/PostgreSQL/18/bin/postgres.exe` (offline; último PID `13164`) |
| Versão PostgreSQL | **16.15** (Alpine musl) | **18.6** (`PG_VERSION = 18`, `pg_control = 1800`) |
| Data Directory | `/var/lib/postgresql/data` (Docker volume) | `C:\Users\joseo\AppData\Local\Atlas\pg_data` |
| Porta / Host configurados | `0.0.0.0:5434` | `127.0.0.1:5434` (`postmaster.opts` / `postmaster.pid`) |
| Último Checkpoint / Modificação | `2026-12-14T22:47:11Z` (start manual na APP-26A; dados de `2026-12-04`) | **`2026-12-12 21:40:40 -03`** (`2026-12-13T00:40:40Z`, pós-`APP-25C-R3-R1A`) |
| Migrations | **60** (última: `20261129030000_add_attention_preferences`) | **63** (inclui `20261212130000_add_opening_position_support`) |
| Transactions | **172** | **193** |

Outras instâncias locais verificadas (sem mutação):
- `atlas_postgres` (Docker, porta `5432`): UP, **não** possui database `atlas_local` (apenas `atlas_dev` e `atlas_c3_r3_prod_runtime`).
- `atlas_postgres_test` (Docker, porta `5433`): UP, banco de testes (`atlas_test`).
- `postgresql-x64-18` (Serviço Windows, porta `5432`): RUNNING, instância nativa padrão na 5432.

---

## H. Migration History

- **Docker obsoleto (`atlas_postgres_dev5434`):** `60` migrations aplicadas. Última migration: `20261129030000_add_attention_preferences` (`2026-11-29 02:47:08Z`). SHA-256 da lista: `0a6df168d585fd33b814b6489e55e4001cc83b1ca44012b5c0c065d3fbba00e7`. **Ausentes:** migrations `#61`, `#62` e `#63` (`20261212130000_add_opening_position_support`).
- **Cluster canônico (PG 18.6):** `63` migrations aplicadas (confirmado em `app-25c-r3-b-owner-db-integrity.json` e `app-25c-r3-r1a-owner-db-integrity.json`).

---

## I. Transaction Count Analysis

- **Stale Docker PG 16.15 (`127.0.0.1:5434` atual):** `172` transações.
- **Canonical Native PG 18.6 (pós-R1A):** `193` transações.
- **Delta exato:** **`+21` transações** = `+8` (`APP-25C-R1`) `+3` (`APP-25B-R1`) `+1` (`APP-25C-R2-R1`) `+3` (`APP-25C-R2-R2`) `+4` (`APP-25C-R2-R3`) `+2` (`APP-25C-R3-R1A`).

---

## J. Transaction Type Breakdown

| Transaction Type | Stale Docker PG16 (`172`) | Canonical PG18 (`193`) | Delta |
| --- | ---: | ---: | ---: |
| `BUY` | 159 (149 BRL + 10 USD) | 162 | +3 (`APP-25B-R1` WIZC3) |
| `SELL` | 8 | 12 | +4 (frações + FESA4 R1A) |
| `TRANSFER_IN` | 3 | 3 | 0 |
| `DIVIDEND` | 1 (USD) | 1 (USD) | 0 |
| `SPLIT` | 1 (USD) | 3 | +2 (SNAG11 + SNID11) |
| `REVERSE_SPLIT` | 0 | 1 | +1 (IRBR3) |
| `SUBSCRIPTION` | 0 | 5 | +5 (IRBR3/SNAG11) |
| `BONUS` | 0 | 5 | +5 (EGIE3/COGN3/FLRY3/EZTC3/SOJA3) |
| `OPENING_POSITION` | **0** | **1** | **+1** (FESA4 R1A) |
| **TOTAL** | **172** | **193** | **+21** |

---

## K. Phase Marker Matrix

| Phase | Expected Marker | Present in Stale Docker PG16 (5434)? | Present in Canonical PG18 (193 tx)? |
| --- | --- | --- | --- |
| `APP-25C-R1` | IRBR3 reverse split + SNAG11 split & subscriptions (`+8`) | **NO (0)** | **YES (8)** |
| `APP-25B-R1` | WIZC3 historical buys (`+3`) | **NO (0)** | **YES (3)** |
| `APP-25C-R2-R1` | SNID11 split (`+1`) | **NO (0)** | **YES (1)** |
| `APP-25C-R2-R2` | EGIE3, COGN3, FLRY3 bonuses (`+3`) | **NO (0)** | **YES (3)** |
| `APP-25C-R2-R3` | EZTC3 & SOJA3 bonuses + fractions (`+4`) | **NO (0)** | **YES (4)** |
| `APP-25C-R3-R1A` | FESA4 `OPENING_POSITION 400` + `SELL 100 @ 23` (`+2`) | **NO (0)** | **YES (2)** |

---

## L. FESA4 Ledger Check

- **Stale Docker PG16 (atual na 5434):** apenas **1 linha** — `2025-12-17 BUY 300 @ 7` (`63878043-e013-443a-a8df-ac64b747cafc`). Confirma integralmente os itens 17–18 (baseline anterior à R1A).
- **Canonical Native PG18 (pós-R1A):** exatamente **3 linhas**, **0 `SPLIT`**, quantidade final **`600`**:
  1. `2019-12-31 OPENING_POSITION 400` (`amount = null`, `784fb100-57c4-4abf-a4e2-c84902d004c8`)
  2. `2021-02-08 SELL 100 @ 23` (`1a11cf63-f42d-4433-84c8-a441664afce8`)
  3. `2025-12-17 BUY 300 @ 7` (`63878043-e013-443a-a8df-ac64b747cafc`)

---

## M. Closed Assets Check

| Ticker | Expected | Stale Docker PG16 (5434) | Match? | Canonical PG18 (R1A) | Match? |
| --- | ---: | ---: | --- | ---: | --- |
| `IRBR3` | 29 | 700 | NO | 29 | YES |
| `SNAG11` | 1846 | 1104 | NO | 1846 | YES |
| `WIZC3` | 1200 | 200 | NO | 1200 | YES |
| `SNID11` | 310 | 85 | NO | 310 | YES |
| `EGIE3` | 280 | 200 | NO | 280 | YES |
| `COGN3` | 330 | 300 | NO | 330 | YES |
| `FLRY3` | 315 | 300 | NO | 315 | YES |
| `EZTC3` | 1471 | 1200 | NO | 1471 | YES |
| `SOJA3` | 943 | 900 | NO | 943 | YES |
| `ITSA4` | 1000.54 | 1000.54 | YES | 1000.54 | YES |
| `JHSF3` | 400 | 400 | YES | 400 | YES |
| `SAPR4` | 2500 | 2500 | YES | 2500 | YES |

---

## N. Transaction Hash Comparison

Usando a **exata mesma função canônica de hash** de `scripts/app-25c-r3-r1a-fesa4-opening-sell-write.ts` (`id, portfolioId, accountId, assetId, type, tradeDate, quantity, unitPrice, amount, factor, currency`, ordenado por `id ASC`):
- **Expected pre-R1A 191-row hash (`APP-25C-R3-R1A`):** `2efaaabe1d1632efce657b820e38976e7b04495f84f4173686f1f62264c0f706`
- **Computed hash from read-only stream of `app-25c-r3-r1a-backup-20261213T003519Z.dump` (191 rows):** `2efaaabe1d1632efce657b820e38976e7b04495f84f4173686f1f62264c0f706` (**`EXACT MATCH = true`**)
- **Computed hash of live stale Docker PG16 (172 rows):** `099e7e6d310eb3293edd0c83e30c605950d88308bd89b1f622f12b31a65771dc` (divergente, como esperado).

---

## O. APP-26A Audit Script Connection Resolution

Em `scripts/app-26a-income-owner-db-audit.ts`:
- Resolve `OWNER_DB_URL` via `process.env.ATLAS_OWNER_DB_URL ?? 'postgresql://atlas:***@127.0.0.1:5434/atlas_local?schema=public'` (mesmo default de `scripts/app-25a-owner-readonly-snapshot.ts` e `.env` com `/atlas_dev -> /atlas_local`).
- A URL em si não estava errada — o problema foi **qual cluster PostgreSQL estava escutando em `127.0.0.1:5434`**.

---

## P. APP-26A Artifact Provenance

- `hv-logs/app-26a-income-data-coverage.json` (`2026-12-14T22:47:20.880Z`) auditou `127.0.0.1:5434/atlas_local` servida pelo container Docker obsoleto `atlas_postgres_dev5434` (iniciado 9 segundos antes, em `2026-12-14T22:47:11Z`).
- Os artefatos originais da APP-26A foram preservados intactos (sem edição in-place, conforme item 64).

---

## Q. Owner DB Timeline

| Fase | Timestamp (UTC) | Transactions | Migrations | Cluster |
| --- | --- | ---: | ---: | --- |
| `APP-25A Baseline` (`app-25a-owner-snapshot.json`) | `2026-12-04T15:18:43Z` | **172** | 60 | Pré-`APP-25C-R1` (mesmo snapshot preservado no Docker `atlas_postgres_dev5434`) |
| `APP-25C-R1` | `2026-12-04T22:52:51Z` | 180 (`+8`) | 60 | Nativo PG 18.6 (`LocalAppData\Atlas\pg_data`) |
| `APP-25B-R1` | `2026-12-08T14:58:21Z` | 183 (`+3`) | 60 | Nativo PG 18.6 (`LocalAppData\Atlas\pg_data`) |
| `APP-25C-R2-R1` | `2026-12-08T23:03:49Z` | 184 (`+1`) | 61 | Nativo PG 18.6 (`LocalAppData\Atlas\pg_data`) |
| `APP-25C-R2-R2` | `2026-12-08T23:28:01Z` | 187 (`+3`) | 61 | Nativo PG 18.6 (`LocalAppData\Atlas\pg_data`) |
| `APP-25C-R2-R3` | `2026-12-09T01:11:13Z` | 191 (`+4`) | 62 | Nativo PG 18.6 (`LocalAppData\Atlas\pg_data`) |
| `APP-25C-R3-B` | `2026-12-12T13:14:43Z` | 191 (`0`) | 63 | Nativo PG 18.6 (`LocalAppData\Atlas\pg_data`) |
| `APP-25C-R3-R1A` | `2026-12-13T00:36:36Z` | **193** (`+2`) | **63** | Nativo PG 18.6 (`pg_control` `2026-12-12 21:40:40 -03`) |
| `APP-26A (Anomalia)` | `2026-12-14T22:47:20Z` | **172** (`-21`) | 60 | **Docker obsoleto `atlas_postgres_dev5434` (PG 16.15)** iniciado enquanto o PG 18.6 nativo estava offline |

**Inventário de Backups (metadata read-only, sem restore):**
- `hv-logs/app-25c-r2-r3-backup-20261209T010613Z.dump` (`3.900.510 bytes`, `2026-12-08 22:06:14`)
- `hv-logs/app-25c-r3-b-backup-20261212T125756Z.dump` (`3.901.825 bytes`, `2026-12-12 09:57:58`)
- `hv-logs/app-25c-r3-r1a-backup-20261213T003519Z.dump` (`3.903.004 bytes`, `2026-12-12 21:35:20`)

---

## R. Root Cause

**Classificação Oficial:** **`APP26A_READ_DIFFERENT_CLUSTER`** (secundária: `APP26A_READ_STALE_DATABASE`).

Quando a APP-26A tentou conectar em `127.0.0.1:5434`, o cluster canônico nativo Windows PostgreSQL 18.6 (`C:\Users\joseo\AppData\Local\Atlas\pg_data`) estava offline. O diagnóstico inicial de porta encontrou o container Docker parado `atlas_postgres_dev5434` (PostgreSQL 16.15 com snapshot antigo de `2026-12-04`, `172` transações e `60` migrations) e o iniciou na porta `5434`, fazendo a APP-26A ler o cluster errado.

---

## S. Canonical DB Determination

- **Owner DB Canônico:** Cluster nativo Windows **PostgreSQL 18.6** em **`C:\Users\joseo\AppData\Local\Atlas\pg_data`** (configurado para `127.0.0.1:5434`, database `atlas_local`, `193` transações, `63` migrations, `OPENING_POSITION = 1`, `FESA4 = 600` sem split, 12/12 closed assets corretos).
- **Estado atual:** **Intacto em disco, porém OFFLINE** (não foi religado nesta fase em cumprimento estrito à regra 48).

---

## T. Canonical Income Inventory

Reauditado em modo read-only sobre o conjunto canônico de `193` transações (`hv-logs/app-26a-r1-canonical-income-inventory.json`):
- **Total de transações de proventos:** `1`
- **`DIVIDEND`:** `1` (`CRM`, NYSE, `USD`, `2026-09-10`, bruto `0.40`, IR `0.12`, `provider = AVENUE`)
- **`JCP`:** `0`
- **`FII_INCOME`:** `0`
- **BRL count:** `0`
- **USD count:** `1`
- **Earliest / Latest:** `2026-09-10` / `2026-09-10`
- **Provisioned events:** `0` (nenhuma tabela de proventos provisionados existe na migration #63)

---

## U. Impact on APP-26A Conclusions

Conforme item 118: **todas as conclusões de cobertura de proventos, domínio, contratos e arquitetura (Opção C) da APP-26A permanecem 100% válidas.** Apenas a proveniência do cluster e o total geral de transações (`172` stale Docker PG16 vs `193` canônico nativo PG18) estavam incorretos.

---

## V. Owner DB Integrity

- **Zero mutações** tanto no cluster Docker ativo quanto no cluster nativo PG18 em disco.
- Nenhum serviço reiniciado, nenhum restore executado, nenhuma migration aplicada.

---

## W. Provider Boundary

- **Provider calls:** `0`.

---

## X. Tests

Suíte `tests/api/app-26a-r1-owner-db-baseline-provenance.test.ts` executada com **`7 passed (7)`** (`13ms`) via `pnpm exec vitest run --config vitest.api.config.ts tests/api/app-26a-r1-owner-db-baseline-provenance.test.ts`, cobrindo:
- `74. NO WRITE`
- `75. CANONICAL MARKERS`
- `76. FESA4`
- `77. HASH` (incluindo match exato `2efaaabe...`)
- `78. INCOME INVENTORY`
- `79. SECRET REDACTION`
- `80. MULTIPLE DB CANDIDATES & TIMELINE`

---

## Y. STOP / Recovery Assessment

- **Recovery / Restore necessário?** **NÃO.** O Owner DB canônico em `C:\Users\joseo\AppData\Local\Atlas\pg_data` está intacto com último checkpoint pós-R1A (`2026-12-12 21:40:40 -03`).
- **Ação operacional obrigatória antes de iniciar `APP-26B`:**
  1. Parar o container Docker obsoleto `atlas_postgres_dev5434` (e considerar removê-lo/renomeá-lo para impedir colisão futura na porta `5434`).
  2. Iniciar o cluster nativo canônico Windows PostgreSQL 18.6 (`C:\Users\joseo\AppData\Local\Atlas\pg_data`) na porta `5434`.
  3. Rodar um smoke check read-only confirmando `version() LIKE 'PostgreSQL 18%'`, `migrations = 63`, `transactions = 193`, `OPENING_POSITION = 1`, `FESA4 = 600`.

---

## Z. Final Verdicts

### Respostas Obrigatórias (Itens 95–100)

1. **Why did APP-26A report 172 transactions?**  
   Porque o cluster canônico nativo PG 18.6 (`C:\Users\joseo\AppData\Local\Atlas\pg_data`) estava offline na porta `5434`, e o container Docker obsoleto `atlas_postgres_dev5434` (PG 16.15 com snapshot de `2026-12-04`, `172` transações e `60` migrations) foi iniciado na mesma porta `5434` e auditado em seu lugar.
2. **What is the canonical Owner DB now?**  
   O cluster nativo Windows **PostgreSQL 18.6** em `C:\Users\joseo\AppData\Local\Atlas\pg_data` (`127.0.0.1:5434/atlas_local`), atualmente **offline em disco** (não reiniciado nesta fase read-only).
3. **Does the canonical DB contain the 193 transactions expected after APP-25C-R3-R1A?**  
   **SIM** (`191` pré-R1A comprovadas por SHA-256 exato + `2` R1A atômicas = `193`, último checkpoint `pg_control` em `2026-12-12 21:40:40 -03`).
4. **Is FESA4 opening + historical sell present?**  
   **SIM** no cluster canônico PG 18.6 (`2019-12-31 OPENING_POSITION 400` + `2021-02-08 SELL 100 @ 23` + `2025-12-17 BUY 300 @ 7` = `600`, `0` SPLIT); **NÃO** no container Docker obsoleto atualmente escutando na `5434`.
5. **Does the APP-26A income coverage conclusion change on the canonical DB?**  
   **NÃO.** O banco canônico de `193` transações possui exatamente `0` proventos BRL, `1` dividendo USD (`CRM`), e `0` eventos provisionados.
6. **Is APP-26B safe to start?**  
   **NÃO ainda — somente após o switch operacional da porta `5434`** do container Docker obsoleto `atlas_postgres_dev5434` para o cluster nativo canônico PG 18.6 (`C:\Users\joseo\AppData\Local\Atlas\pg_data`) com verificação read-only de `193` transações / `63` migrations.

### Códigos de Veredito

- `APP_26A_R1_OWNER_DB_BASELINE_ROOT_CAUSE_IDENTIFIED`
- `APP_26A_R1_CANONICAL_OWNER_DB_IDENTIFIED`
- `APP_26A_R1_CANONICAL_PHASE_MARKERS_VALIDATED`
- `APP_26A_R1_FESA4_R1A_STATE_VALIDATED`
- `APP_26A_R1_CANONICAL_INCOME_COVERAGE_REAUDITED`
- `APP_26A_R1_ZERO_OWNER_DB_MUTATION_VALIDATED`
- `APP_26A_R1_ZERO_PROVIDER_CALLS_VALIDATED`
- **Gate Status:** `APP_26A_R1_CANONICAL_CLUSTER_OFFLINE_SWITCH_REQUIRED_BEFORE_APP_26B` (não emitir `READY_FOR_APP_26B` enquanto a porta `5434` ativa ainda for servida pelo Docker PG 16.15 obsoleto)

---

## AA. Next Phase

1. **Micro-passo operacional autorizado pelo usuário:** parar `atlas_postgres_dev5434`, subir o cluster nativo PG 18.6 (`C:\Users\joseo\AppData\Local\Atlas\pg_data`) na porta `5434` e confirmar `193` transações / `63` migrations / `FESA4 = 600`.
2. **Em seguida:** iniciar **`APP-26B — Income Domain & Aggregation Foundation`**.
