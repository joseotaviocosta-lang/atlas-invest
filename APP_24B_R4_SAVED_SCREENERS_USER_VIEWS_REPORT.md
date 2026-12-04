# PROJECT ATLAS — APP-24B-R4

# SAVED SCREENERS & USER VIEWS

- **Fase:** `APP-24B-R4`
- **Modo:** implementação + migration 62 + pilot build. **Zero provider refresh, zero mutação financeira.**
- **Owner DB:** `atlas_local` @ 5434 (PostgreSQL 18 embarcado no pilot instalado)
- **Migrations:** **62/62**
- **Installed pilot:** `0.4.0+6555ee3a280c`
- **Executado em:** `2026-12-04`

## Status

> ### `APP_24B_R4_SAVED_SCREENERS_IMPLEMENTED`
> ### `APP_24B_R4_USER_VIEWS_PERSISTENCE_IMPLEMENTED`
> ### `APP_24B_R4_VIEW_URL_STATE_INTEGRATED`
> ### `APP_24B_R4_VIEW_DIRTY_STATE_IMPLEMENTED`
> ### `APP_24B_R4_EXPLICIT_VIEW_UPDATE_VALIDATED`
> ### `APP_24B_R4_USER_ISOLATION_VALIDATED`
> ### `APP_24B_R4_ZERO_PROVIDER_CALLS_VALIDATED`
> ### `APP_24B_R4_ZERO_POSITION_CREATION_VALIDATED`
> ### `APP_24B_R4_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24B_R4_READY_FOR_HUMAN_UX_VALIDATION`

O Radar já sabia filtrar. A R4 transforma combinações recorrentes em **atalhos persistentes nomeados**, sem transformar filtro em recomendação e sem tocar em carteira, mercado ou financeiro.

---

## A. Executive Summary

A camada de descoberta ganhou **Views salvas** por usuário:

- salvar a combinação atual de filtros/ordenação com nome;
- reaplicar com um clique, reconstruindo a URL canônica;
- renomear, atualizar explicitamente e excluir;
- detecção semântica da view ativa;
- estado “modificado” quando um filtro muda depois de aplicar uma view;
- limite de 20 views por usuário;
- nomes únicos por usuário, case-insensitive;
- zero chamadas ao provedor, zero snapshots, zero sinais, zero posição e zero mutação financeira.

A view guarda **critérios**. Nunca resultados, tickers, scores congelados ou cotações.

## B. Baseline

Antes da fase:

| Métrica | Valor |
|---|---|
| Transactions | **172** |
| Transfer reconstructions | **1** |
| Transfer lots | **3** |
| Migrations | **61/61** |
| Snapshots | **549** |
| Attention signals | **283** |
| Saved views | **0** |

Estados preservados:

- `APP_24B_R3_ADVANCED_SCREENERS_IMPLEMENTED`
- `APP_24B_R3_HUMAN_UX_VALIDATED`
- `APP_24B_R3_COMPLETE`
- `APP_24E_R2_HUMAN_UX_VALIDATED`
- `APP_24E_R2_COMPLETE`
- `APP_24D_R1_COMPLETE`
- `APP_24C_R2_HUMAN_VALIDATION_PARTIAL_PROVIDER_LIMITED`
- `APP_23D_R3B_R3A_R3_HV02_REAL_DOCUMENT_PENDING_OWNER_AVAILABILITY`

## C. Existing Screener State

Auditoria confirmou que o Radar já tinha a fonte canônica do estado em `apps/atlas-app/src/features/assets/screener-model.ts`:

- `query`, `scope`, `sort`, `sector`, `confidence`;
- `minMarketScore`, `highlightOnly`;
- `freshness`, `recentChange`, `hasPeers`;
- `parseScreenerState` / `screenerStateToParams`;
- presets puros (`TOP_SCORE`, `MOMENTUM`, `RECENT_CHANGE`, `WATCHING`, `EXTERNAL`).

A R4 reutiliza exatamente esse estado. Não há engine paralelo, score novo ou ranking novo.

## D. Saved View Model

```text
RadarSavedView
- id
- userId (derivado do principal autenticado)
- name
- normalizedName (interno; nunca exposto)
- state (JSONB)
- schemaVersion = 1
- createdAt
- updatedAt
```

O DTO público expõe apenas:

```text
{ id, name, schemaVersion, state, createdAt, updatedAt }
```

`userId` e `normalizedName` nunca saem da API.

## E. Schema / Migration

Preferência adotada: tabela dedicada `radar_saved_views`.

Migration **62**: `20261204120000_add_radar_saved_views`.

Constraints:

- PK `id` UUID;
- FK `user_id -> users(id)` `ON DELETE CASCADE`;
- `UNIQUE (user_id, normalized_name)`;
- índice `(user_id, updated_at DESC)`;
- `state` JSONB validado pela aplicação;
- `schema_version` inteiro, default `1`.

**Pre-migration backup (owner DB real):**

| Campo | Valor |
|---|---|
| filename | `atlas_backup_atlas_local_pre_app24b_r4_2026-12-04T11-52-54-503Z.sql` |
| size | **20.931.448 bytes** |
| SHA-256 | **`fa78a4f8d4bdc101ee180f7987a51e932152691841dbfc70f1f75632c1c6aada`** |

Após a migration: **62/62**.

## F. State Serialization

Persistido em JSONB e validado por Zod estrito no servidor:

| Campo | Regra |
|---|---|
| `query` | string, trim, máx. 80 |
| `scope` | `ALL \| OWNED \| UNOWNED \| HIGHLIGHTS \| WATCHING` |
| `sort` | 8 ordenações canônicas do Radar |
| `sector` | string, trim, máx. 120 |
| `confidence` | `ALL \| HIGH \| MEDIUM \| LOW \| INSUFFICIENT_DATA` |
| `minMarketScore` | número 0–100 ou `null` (limiar de UI, não valor financeiro) |
| `highlightOnly` | boolean |
| `freshness` | `ALL \| FRESH \| STALE \| UNKNOWN` |
| `recentChange` | `ALL \| WITH_HISTORY \| UP \| DOWN \| INSUFFICIENT` |
| `hasPeers` | `ALL \| WITH \| WITHOUT` |

Campos extras são rejeitados com `400 VALIDATION.INVALID_INPUT`. Uma view nunca armazena lista de tickers, scores, quotes, posição ou resultado.

Estado default é permitido para salvar (documentado), ainda que raramente útil.

## G. Name Validation

- trim obrigatório;
- 1–60 caracteres;
- string vazia rejeitada;
- `normalizedName = trim().normalize('NFC').toLowerCase()`;
- unicidade por usuário, case-insensitive.

Portanto:

```text
Finance >=80
finance >=80
```

não coexistem. Duplicata retorna `409 RADAR.SAVED_VIEW_NAME_CONFLICT`.

## H. Ownership / Isolation

- `userId` vem exclusivamente de `@CurrentPrincipal()`;
- payload com `userId` é rejeitado pelo schema estrito;
- listagem filtra por usuário;
- `PUT`/`DELETE` de outro usuário retornam **404** (`RADAR.SAVED_VIEW_NOT_FOUND`), nunca 403;
- nenhum endpoint aceita `taxSubjectId`, `portfolioId` ou identificador de outro usuário.

Teste de isolamento em PostgreSQL real cobre User A x User B.

## I. CRUD API

Endpoints mínimos implementados:

| Método | Rota | Resposta |
|---|---|---|
| GET | `/api/v1/radar/views` | `{ data: SavedView[] }` |
| POST | `/api/v1/radar/views` | `201 { data: SavedView }` |
| PUT | `/api/v1/radar/views/:id` | `200 { data: SavedView }` |
| DELETE | `/api/v1/radar/views/:id` | `200 { data: { deleted: true } }` |

- Ordenação: `updated_at DESC`, depois `name ASC`.
- Nome duplicado: `409`.
- Limite: `20` por usuário (`409 RADAR.SAVED_VIEW_LIMIT_REACHED`).
- Estado/schema inválido no read: falha fechada (`RADAR.SAVED_VIEW_STATE_INVALID` / `RADAR.SAVED_VIEW_SCHEMA_UNSUPPORTED`), sem reparo silencioso.

## J. Apply View

Aplicar view:

- escreve exatamente a URL canônica equivalente ao estado;
- recalcula resultados localmente sobre o read model atual;
- **0** chamadas a `opportunity-radar/refresh`;
- **0** chamadas a provider;
- **0** invalidações de Radar, valuation, watchlist ou sinais.

## K. URL Integration

A URL permanece a fonte do estado do screener. A view é apenas um atalho.

- `apply` usa `screenerStateToParams(canonicalScreenerState(view.state))` sem base residual;
- refresh do navegador reconstrói o mesmo screener;
- query key/cache do Radar não muda;
- não há `viewId` na URL, preservando a equivalência canônica pedida.

## L. Active View Detection

Detecção **semântica**, não igualdade ingênua de strings:

- normaliza defaults implícitos via round-trip canônico;
- compara os 10 campos de critério;
- marca “ativa” apenas quando o estado atual é semanticamente igual à view salva;
- após refresh, a view só aparece ativa se houver match real.

## M. Dirty State

- após aplicar uma view, ela é lembrada em memória (`lastAppliedId`);
- mudar qualquer filtro sem salvar faz a view deixar de ser “ativa”;
- a UI mostra `Finance >=80 · modificado (não salvo)`;
- a view salva permanece intacta;
- nenhum auto-save é executado.

## N. Explicit Update

`Atualizar view` só habilita quando o estado atual difere da view e só grava após clique explícito.

- `PUT` atualiza apenas `name` e/ou `state`;
- estado igual é idempotente (sem bump de `updatedAt`);
- renomear para o mesmo nome é idempotente;
- alterar filtros nunca altera a view silenciosamente.

## O. Delete

- confirmação explícita em modal;
- hard delete aceitável e documentado: a view não é evento financeiro nem histórico auditável;
- excluir remove apenas o atalho;
- Radar, watchlist, attention, market catalog, snapshots e carteira não são alterados;
- exclusão repetida retorna 404.

## P. UX

Local: imediatamente abaixo dos presets do Radar, em uma barra compacta.

Controles:

- **Views salvas** (dropdown);
- **Salvar filtros atuais** (com 0 views) / **Salvar view atual**;
- **Aplicar** ao selecionar;
- **Atualizar view**;
- **Renomear**;
- **Excluir**;
- contador `n/20`;
- badge textual `· ativa` / `· modificado`;
- empty state `Nenhuma view salva.`

Sem nova linha inteira de controles e sem poluir a primeira dobra.

## Q. Limits

- **20 views por usuário**;
- excedente retorna `409` com código claro;
- `create` verifica contagem e a constraint única é a barreira de concorrência para nomes;
- views são poucas: listagem em uma query, sem N+1.

## R. Tests

### Suite dedicada

`tests/app/app-24b-r4-saved-screeners.test.ts` — **10/10**

Cobre: salvamento do estado real, serialização apenas de critérios, URL canônica, refresh, defaults, active/dirty, troca entre views, nomes e validação, rejeição de estado inválido, zero provider.

`tests/api/app-24b-r4-saved-views-api.test.ts` — **11/11**

Cobre: autenticação, create/list, rejeição de `userId`, nome case-insensitive, update idempotente, update explícito de estado, isolamento User A/B com 404, delete, ordenação, limite 20, schema não suportado fail-closed e invariantes de snapshots/sinais/financeiro.

### Gates executados

| Gate | Resultado |
|---|---|
| `pnpm --filter @atlas/database typecheck` | PASS |
| `pnpm --filter @atlas/api typecheck` | PASS |
| `pnpm --filter @atlas/app typecheck` | PASS |
| ESLint nos arquivos alterados | PASS |
| APP-24B-R3 screeners + preset active-state + R4 | **33/33** |
| API regression (attention, briefing, watchlist/market, catalog, 24C-R2, R4) | **51/51** |
| Architecture | **361 pass**, 2 falhas pré-existentes fora do escopo R4 |
| App suite completa | **770/798**, 28 falhas pré-existentes fora do escopo R4 |

As falhas residuais da suíte completa são de telas antigas (Today/import/offline/mobile/Asset Hub) e já estavam presentes no HEAD anterior à R4; nenhuma pertence ao fluxo de Views salvas.

## S. Regressions

Preservados:

- APP-24B-R3 screeners e presets;
- preset active-state;
- URL state;
- Radar e universo externo;
- watchlist;
- attention;
- Today/briefing;
- market catalog;
- APP-24C-R2;
- APP-24E-R2;
- APP-24D-R1;
- documentário.

A suíte R3 + preset + R4 passou integralmente. A API de atenção, briefing, watchlist e catálogo permaneceu verde.

## T. Provider Boundary

Salvar, listar, renomear, aplicar, atualizar e excluir **não** chamam provider.

- Nenhum `market-ingestion/refresh`.
- Nenhum `opportunity-radar/refresh`.
- Nenhuma ingestão de notícias.
- Aplicar view só escreve URL/estado local.

Teste dedicado faz stub de `fetch` e confirma zero chamadas no CRUD.

## U. Snapshot / Signal Safety

Smoke no pilot instalado, com contagem antes/depois do CRUD:

```text
BEFORE = 549 snapshots / 283 signals / 172 transactions / 1 reconstruction / 3 lots
AFTER  = 549 snapshots / 283 signals / 172 transactions / 1 reconstruction / 3 lots
```

Nenhum snapshot ou sinal foi criado/alterado.

## V. Position Safety

- Nenhuma rota de posição é chamada.
- Nenhum replay é executado.
- `GET /positions` não participa do fluxo.
- Nenhuma posição é criada; posições continuam derivadas do ledger.

## W. Financial Safety

Antes e depois:

| Métrica | Antes | Depois |
|---|---|---|
| transactions | **172** | **172** |
| reconstructions | **1** | **1** |
| lots | **3** | **3** |
| saved views (final) | 0 | 0 |

Nenhuma mutação financeira.

## X. Build

- Build ID: **`0.4.0+6555ee3a280c`**
- Commit: **`6555ee3a280ce00c88b6aa00f51d7f796ee60397`**
- Migrations esperadas/empacotadas: **62**
- Installer: `apps/atlas-app/src-tauri/target/release/bundle/nsis/Atlas_0.4.0_x64-setup.exe`
- Installer SHA-256: **`66d4bf6a43df55c68801f897c6a077239c8cdb4e616e23d711cea4d82ac62781`**
- Installer size: **44.789.224 bytes**
- Stable installer: **intacto**
  - `release/0.4.0/Atlas_0.4.0_x64-setup.exe`
  - SHA-256 **`5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898`**

`/ready` no pilot instalado: **200**.

```json
{
  "status": "ok",
  "database": "connected",
  "checks": {
    "database": "connected",
    "migrations": { "applied": 62, "expected": 62, "status": "up_to_date" }
  }
}
```

## Y. Provenance

`verify-build-provenance --scope=installed` → **PASS**

Camadas verificadas:

- manifest SHA;
- API bundle;
- buildId;
- commit;
- migrations 62;
- frontend identity;
- companion buildId.

## Z. Installed Pilot

- Instalado em `%LOCALAPPDATA%\Atlas`.
- Utiliza PostgreSQL 18 embarcado na porta 5434.
- Banco real `atlas_local` migrado para **62/62**.
- `/ready` **200**.
- Smoke real via API local owner:
  - lista inicial 0;
  - criação `Finance >=80`;
  - rename;
  - delete;
  - lista final 0.
- Segunda view `Momentum externo` criada, renomeada, listada e excluída.
- Snapshots/sinais/financeiro inalterados.

Nenhuma validação humana de UX foi realizada nesta sessão. O pilot está pronto para o owner.

## AA. Human Validation Instructions

No build instalado:

1. abrir **Radar**;
2. montar:
   - **Fora da carteira**
   - **Finance**
   - score **≥ 80**
   - **Preço relativo**;
3. salvar como **`Finance >=80`**;
4. limpar filtros;
5. aplicar a view;
6. confirmar os mesmos resultados;
7. mudar setor/filtro;
8. confirmar que a view aparece como **modificada** e **não** foi auto-salva;
9. clicar **Atualizar view**;
10. recarregar;
11. confirmar que o estado voltou;
12. renomear;
13. excluir;
14. confirmar zero efeitos de provider/financeiro.

Segunda view:

- criar **`Momentum externo`** com `scope=UNOWNED` e `sort=MOMENTUM_DESC`;
- alternar entre as duas;
- confirmar que a URL muda, os resultados mudam e as views permanecem intactas.

Perguntas de UX a responder após o teste:

> Salvar e reaplicar uma combinação parece mais rápido do que remontá-la manualmente?

> Está claro quando uma view foi modificada mas ainda não salva?

**Respostas pendentes de validação humana do owner.** Não declarar `APP_24B_R4_HUMAN_UX_VALIDATED` sem essa evidência.

## AB. Git Diff

Commit principal: `6555ee3`.

Áreas alteradas:

- `packages/database/prisma/schema.prisma` + migration 62;
- `packages/database/src/repositories/radar-saved-view.repository.ts`;
- `apps/api/src/application/radar/*`;
- `apps/api/src/modules/radar/*`;
- `apps/api/src/app.module.ts`, `database.module.ts`, `tokens.ts`;
- `apps/atlas-app/src/features/assets/{api,hooks,screener-model}.ts`;
- `apps/atlas-app/src/features/assets/components/SavedViewsControl.tsx`;
- `apps/atlas-app/src/routes/RadarRoute.tsx`;
- testes R4 e ajustes de mocks em testes R1/R3/24A/24B;
- atualização do baseline de migrations nos testes de arquitetura (51 → 62).

## AC. Commits

| Commit | Descrição |
|---|---|
| `6555ee3` | `feat(APP-24B-R4): saved Radar screener views with per-user persistence` |
| _(este relatório)_ | `docs(APP-24B-R4): saved screeners and user views report` |

## AD. Push

`NOT_EXECUTED`

## AE. Final Verdict

> ### `APP_24B_R4_SAVED_SCREENERS_IMPLEMENTED`
> ### `APP_24B_R4_USER_VIEWS_PERSISTENCE_IMPLEMENTED`
> ### `APP_24B_R4_VIEW_URL_STATE_INTEGRATED`
> ### `APP_24B_R4_VIEW_DIRTY_STATE_IMPLEMENTED`
> ### `APP_24B_R4_EXPLICIT_VIEW_UPDATE_VALIDATED`
> ### `APP_24B_R4_USER_ISOLATION_VALIDATED`
> ### `APP_24B_R4_ZERO_PROVIDER_CALLS_VALIDATED`
> ### `APP_24B_R4_ZERO_POSITION_CREATION_VALIDATED`
> ### `APP_24B_R4_ZERO_FINANCIAL_MUTATION_VALIDATED`
> ### `APP_24B_R4_READY_FOR_HUMAN_UX_VALIDATION`

A R4 não mudou o mercado, a carteira nem o financeiro. Ela apenas evita que o owner remonte o mesmo filtro.

## AF. Recommended Next Phase

Após a homologação humana:

- `APP_24B_R4_HUMAN_UX_VALIDATED`
- `APP_24B_R4_COMPLETE`

Próximas opções (não avançar automaticamente):

1. **APP-24D-R2** — consolidação de UX de notificações.
2. **APP-24C-R2-HV02** — retomar cobertura externa quando o provider liberar.
3. **APP-25** — nova fase de produto.
