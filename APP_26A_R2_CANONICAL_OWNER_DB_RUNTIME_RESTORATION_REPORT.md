# PROJECT ATLAS — APP-26A-R2
# CANONICAL OWNER DB RUNTIME RESTORATION REPORT

**Fase:** `OPERATIONAL RUNTIME RESTORATION — PORT 5434 SWITCH VALIDATION`  
**Data de Referência:** `2026-12-14`  
**Restores / Migrations / Financial Writes / Production Code Changes / Provider Calls:** **`0`**  
**Git Push:** `NOT_EXECUTED`

---

## A. Executive Summary

A restauração operacional controlada da porta **`127.0.0.1:5434`** foi executada com **100% de sucesso**, sem restore de dump, sem migration, sem write financeiro e sem chamada a provedor externo:

1. O container Docker obsoleto **`atlas_postgres_dev5434`** (`0db864484d6d`, `postgres:16-alpine`, `172` transações, `60` migrations) foi **parado** (`Exited (0)`) — preservado sem remoção de container nem de volume.
2. A porta `5434` foi confirmada **100% livre** (`0` listeners) antes do religamento.
3. O cluster canônico nativo Windows **PostgreSQL 18.6** (`C:\Program Files\PostgreSQL\18\bin\postgres.exe`, data directory `C:\Users\joseo\AppData\Local\Atlas\pg_data`) foi **iniciado** em `127.0.0.1:5434` (`PID 26608`).
4. A validação integral em transação **`SET TRANSACTION READ ONLY`** provou ao vivo:
   - **`version()`:** `PostgreSQL 18.6 on x86_64-windows`
   - **`data_directory`:** `C:\Users\joseo\AppData\Local\Atlas\pg_data`
   - **`database` / `schema` / `port`:** `atlas_local` / `public` / `5434`
   - **`migrations`:** **`63`** (última: `20261212130000_add_opening_position_support`)
   - **`transactions`:** **`193`** | **`OPENING_POSITION`:** **`1`**
   - **`FESA4`:** **`600`** sem split (`2019-12-31 OPENING_POSITION 400`, `2021-02-08 SELL 100 @ 23`, `2025-12-17 BUY 300 @ 7`, `0` SPLIT)
   - **Phase Markers:** **6/6 presentes** (`APP-25C-R1`, `APP-25B-R1`, `APP-25C-R2-R1`, `APP-25C-R2-R2`, `APP-25C-R2-R3`, `APP-25C-R3-R1A`)
   - **Closed Assets Smoke:** **12/12 exatos** (`allClosedMatch = true`)
   - **SHA-256 das 191 linhas pré-R1A:** `2efaaabe1d1632efce657b820e38976e7b04495f84f4173686f1f62264c0f706` (**match byte-a-byte exato** com `APP-25C-R3-R1A`)
   - **Cobertura de Proventos revalidada ao vivo:** **`0` BRL**, **`1` USD** (`CRM`, `DIVIDEND`, `2026-09-10`, `0.4` bruto / `0.12` IR), **`0` provisionados** — reconfirmando integralmente todas as conclusões e arquitetura (Opção C) da `APP-26A`.
5. Todos os gates passaram: **`APP_26A_R2_READY_FOR_APP_26B`**.

---

## B. Scope

Apenas operações de serviço/runtime na porta `5434` e validações read-only (`SET TRANSACTION READ ONLY`):
- Parar `atlas_postgres_dev5434` (sem remover container/volume).
- Iniciar cluster nativo PG 18.6 (`C:\Users\joseo\AppData\Local\Atlas\pg_data`).
- Provar identidade, baseline financeiro, markers, closed assets, inventário de proventos e conectividade do API pilot (`/ready`).
- Proibido e não executado: `pg_restore`, `pg_resetwal`, `initdb`, edição em `pg_data`, DML, migrations, código de produção, provider calls, início automático de `APP-26B`.

---

## C. Prior Root Cause

Documentada na `APP-26A-R1`: `APP26A_READ_DIFFERENT_CLUSTER` — a porta `5434` havia sido ocupada pelo container Docker obsoleto `atlas_postgres_dev5434` (PG 16.15, snapshot de `2026-12-04`, `172` tx, `60` migrations) enquanto o cluster canônico nativo PG 18.6 estava offline.

---

## D. Pre-Switch Runtime State

Registrado em `hv-logs/app-26a-r2-pre-switch-runtime.json` (`2026-12-14T23:15:50Z`):
- Porta `5434` ocupada por `atlas_postgres_dev5434` (`0db864484d6d`, `postgres:16-alpine`, `PID 5204` `com.docker.backend` + `PID 18716` `wslrelay`).
- Cluster nativo PG 18.6 (`C:\Users\joseo\AppData\Local\Atlas\pg_data`): `OFFLINE`.

---

## E. Docker Cluster Identity

- **Container:** `atlas_postgres_dev5434` (`0db864484d6d`)
- **Image:** `postgres:16-alpine` (`PostgreSQL 16.15`)
- **Estado pré-switch:** `Up 28 minutes`, `0.0.0.0:5434->5432/tcp` (`172` tx, `60` migrations, `OPENING_POSITION = 0`, `FESA4 = 300`).

---

## F. Canonical Native Cluster Identity

- **Binário:** `C:\Program Files\PostgreSQL\18\bin\postgres.exe`
- **Versão:** `PostgreSQL 18.6 on x86_64-windows`
- **Data Directory:** `C:\Users\joseo\AppData\Local\Atlas\pg_data`
- **Host / Porta / DB:** `127.0.0.1` / `5434` / `atlas_local`

---

## G. Docker Stop

Executado exclusivamente `docker stop atlas_postgres_dev5434`.
- Status pós-stop: `0db864484d6d|atlas_postgres_dev5434|Exited (0)`.
- Container **NÃO removido** e volume **NÃO removido** (preservados para auditoria futura).

---

## H. Port 5434 Release

Confirmado imediatamente após `docker stop`: `PORT_5434_LISTENERS_AFTER_STOP = 0` (`127.0.0.1:5434` 100% livre).

---

## I. Native PostgreSQL Start

Iniciado com o binário e parâmetros canônicos:
`C:\Program Files\PostgreSQL\18\bin\postgres.exe -D "C:\Users\joseo\AppData\Local\Atlas\pg_data" -p 5434 -h 127.0.0.1`
- Ready check confirmado: `sistema de banco de dados está pronto para aceitar conexões` (zero migrations executadas).

---

## J. Port Ownership

Registrado em `hv-logs/app-26a-r2-process-port-ownership.json`:
- Listener único em `127.0.0.1:5434`: `postgres.exe` (`C:\Program Files\PostgreSQL\18\bin\postgres.exe`, `isNativePostgres18Owner = true`).

---

## K. PostgreSQL Version Validation

- `version()`: **`PostgreSQL 18.6 on x86_64-windows`** (`PG18 = true`).

---

## L. Data Directory Validation

- `current_setting('data_directory')`: **`C:\Users\joseo\AppData\Local\Atlas\pg_data`** (`DATA_DIR_MATCH = true`).

---

## M. Database Identity

- `current_database()`: `atlas_local`
- `current_schema()`: `public`
- `port`: `5434`
- Conexão efetiva (redacted): `postgresql://atlas:***@127.0.0.1:5434/atlas_local?schema=public`

---

## N. Migration Validation

- `_prisma_migrations` count: **`63`** (`MIG = 63`).
- Última migration: `20261212130000_add_opening_position_support`.

---

## O. Transaction Baseline Validation

- `transactions` count: **`193`** (`TX = 193`).
- Contagens auxiliares preservadas: `transfer_cost_reconstructions = 1`, `transfer_cost_reconstruction_lots = 3`, `radar_snapshots = 549`, `attention_signals = 283`, `market_quotes = 52433`, `sessions = 14`.

---

## P. OPENING_POSITION Validation

- `OPENING_POSITION` count: **`1`** (`2019-12-31`, `FESA4`, `quantity = 400`, `amount = null`).

---

## Q. FESA4 Canonical State

- Ledger real ao vivo (exatamente 3 linhas, `0` `SPLIT`):
  1. `2019-12-31` — `OPENING_POSITION` `400` (`amount = null`, `784fb100-57c4-4abf-a4e2-c84902d004c8`)
  2. `2021-02-08` — `SELL` `100 @ 23` (`1a11cf63-f42d-4433-84c8-a441664afce8`)
  3. `2025-12-17` — `BUY` `300 @ 7` (`63878043-e013-443a-a8df-ac64b747cafc`)
- Quantidade replayed sem split: **`600`**.

---

## R. Phase Marker Validation

Todos os **6/6** phase markers homologados validados ao vivo (`allPhaseMarkersPresent = true`):
- `APP-25C-R1`: presente
- `APP-25B-R1`: presente
- `APP-25C-R2-R1`: presente
- `APP-25C-R2-R2`: presente
- `APP-25C-R2-R3`: presente
- `APP-25C-R3-R1A`: presente

---

## S. Closed Assets Smoke

**12/12 exatos (`allClosedMatch = true`):**
`IRBR3 = 29`, `SNAG11 = 1846`, `WIZC3 = 1200`, `SNID11 = 310`, `EGIE3 = 280`, `COGN3 = 330`, `FLRY3 = 315`, `EZTC3 = 1471`, `SOJA3 = 943`, `ITSA4 = 1000.54`, `JHSF3 = 400`, `SAPR4 = 2500` (+ `FESA4 = 600`).

---

## T. Canonical Income Coverage Revalidation

Revalidado ao vivo em `SET TRANSACTION READ ONLY` no PG 18.6 canônico (`hv-logs/app-26a-r2-canonical-income-revalidation.json`):
- **Total income events:** `1`
- **BRL income events:** `0`
- **USD income events:** `1` (`CRM`, `DIVIDEND`, `2026-09-10`, bruto `USD 0.40`, IR `USD 0.12`, `provider = AVENUE`)
- **Provisioned events:** `0`

---

## U. APP-26A Conclusion Revalidation

Reconfirmado integralmente sem necessidade de refazer a APP-26A:
- Histórico BRL insuficiente (`0` eventos);
- Zero dados provisionados no banco;
- Arquitetura **Opção C** (Híbrido Canônico + `packages/income-engine`) intacta e válida;
- Direção da `APP-26B` 100% preservada.

---

## V. API Pilot Connectivity

O bundle `scripts/start-api-pilot.cjs` (`apps/api/dist/bundle.cjs`) inicializou conectando em `127.0.0.1:5434/atlas_local` (cluster nativo PG 18.6) sem erros e sem aplicar migrations (`0` pending migrations), com revalidação pós-teste confirmando `transactions = 193`, `migrations = 63` e `preR1a191RowsHashExactMatch = true`.

---

## W. Owner DB Integrity

- **Financial writes / migrations / restores:** `0` / `0` / `0`.
- **SHA-256 das 191 linhas pré-R1A:** `2efaaabe1d1632efce657b820e38976e7b04495f84f4173686f1f62264c0f706` (match exato com `APP-25C-R3-R1A`).
- **SHA-256 das 193 linhas canônicas completas:** registrado em `hv-logs/app-26a-r2-owner-db-integrity.json`.

---

## X. Provider Boundary

- **Provider calls:** `0`.

---

## Y. Tests

Suíte `tests/api/app-26a-r2-canonical-runtime-switch-validation.test.ts` executada com **`7 passed (7)`** (`20ms`) via `pnpm exec vitest run --config vitest.api.config.ts tests/api/app-26a-r2-canonical-runtime-switch-validation.test.ts`, cobrindo itens 82–88 (wrong cluster detection, correct cluster detection, baseline 193/63/1/FESA4 600, phase markers + closed assets, income coverage, zero write + hash, secret redaction).

---

## Z. Runtime Final State

- **Docker obsoleto (`atlas_postgres_dev5434`):** `STOPPED` (`Exited (0)`, preservado sem deleção).
- **Cluster canônico nativo PG 18.6 (`C:\Users\joseo\AppData\Local\Atlas\pg_data`):** `RUNNING` em `127.0.0.1:5434`.

---

## AA. Final Verdicts

- `APP_26A_R2_OBSOLETE_DOCKER_CLUSTER_STOPPED`
- `APP_26A_R2_PORT_5434_RELEASED_AND_REBOUND`
- `APP_26A_R2_CANONICAL_PG18_CLUSTER_STARTED`
- `APP_26A_R2_CANONICAL_CLUSTER_IDENTITY_VALIDATED`
- `APP_26A_R2_CANONICAL_OWNER_DB_193_63_VALIDATED`
- `APP_26A_R2_FESA4_CANONICAL_600_STATE_VALIDATED`
- `APP_26A_R2_ALL_CANONICAL_PHASE_MARKERS_VALIDATED`
- `APP_26A_R2_CLOSED_ASSETS_STATE_VALIDATED`
- `APP_26A_R2_CANONICAL_INCOME_COVERAGE_REVALIDATED`
- `APP_26A_R2_ZERO_OWNER_DB_FINANCIAL_MUTATION_VALIDATED`
- `APP_26A_R2_ZERO_PROVIDER_CALLS_VALIDATED`
- `APP_26A_R2_APP_26A_ARCHITECTURE_CONCLUSIONS_RECONFIRMED`
- **`APP_26A_R2_READY_FOR_APP_26B`**

---

## AB. APP-26B Readiness

A próxima fase recomendada (não iniciada nesta execução) é **`APP-26B — Income Domain & Aggregation Foundation`**, partindo explicitamente do baseline canônico comprovado ao vivo:
- Cluster: **PostgreSQL 18.6 nativo** (`C:\Users\joseo\AppData\Local\Atlas\pg_data`, `127.0.0.1:5434/atlas_local`)
- `transactions = 193` | `migrations = 63` | `OPENING_POSITION = 1` | `FESA4 = 600` (0 split)
- `income BRL = 0` | `income USD = 1` (`CRM`) | `provisioned = 0`
