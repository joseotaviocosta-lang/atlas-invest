# APP-26L-R2-HV01 — Version Conflict Resolution & 0.4.1 Release Preparation

## A. Executive Summary
Conflito da tag `v0.4.0` resolvido por **versionamento 0.4.1** (metadata-only): build oficial `pnpm build:pilot`
exit 0 com provenance completa PASS, artefatos 0.4.1 gerados e hasheados, regressões focadas verdes,
API smoke read-only PASS, Owner intacto (67/193/52449). Proprietário aprovou explicitamente a build 0.4.1
nesta fase (`OWNER_0_4_1_HUMAN_ACCEPTANCE=PASS`) → commit seletivo local criado. **Sem tag v0.4.1, sem push.**
Classificação: **Classe A**.

## B. Tag Conflict
`v0.4.0` anotada pré-existente → `2211f224ce38cb1f9c4db9d1fa15303c4504f576` ("chore(release): promote Atlas 0.4.0").
Remoto nunca teve tags. Local preservada integralmente: sem mover, apagar, sobrescrever ou publicar.

## C. Version Decision
```
VERSION_CONFLICT_RESOLUTION=USE_0.4.1
TARGET_RELEASE_VERSION=0.4.1
PRESERVE_EXISTING_V0_4_0_TAG=YES
MOVE_EXISTING_TAG=NO / DELETE_EXISTING_TAG=NO / OVERWRITE_EXISTING_TAG=NO
FUTURE_TAG=v0.4.1 (não criada nesta fase)
```

## D. Source Commit
HEAD pré-bump = `84a1a80f9d439fbec7100e8fa2158bc219e63bb6` (branch `feature/0.4.0-fiscal-reporting-expansion`,
já publicada em R2). Todo o trabalho deriva deste commit sem alteração funcional.

## E. Worktree Baseline
153 entradas porcelain na auditoria: 11 tracked-modified (o bump de versão, já presente no worktree ao início
desta execução e integralmente revisado) + 142 untracked residuais (relatórios antigos, dumps, candidatos,
hv-logs, scripts não relacionados) — preservados, nenhum incluído além do escopo nomeado. Sem `git add .`/`-A`.

## F. Version Inventory (classificação)
| Ocorrência | Classe | Ação |
|---|---|---|
| `package.json`, `apps/atlas-app/package.json`, `tauri.conf.json`, `Cargo.toml`/`Cargo.lock` | PRODUCT_VERSION | 0.4.0→0.4.1 |
| `src/config/runtime.ts` (`version`), `frontend-identity.ts` (fallback appVersion), `packages/database/src/backup/index.ts` (fallback) | PRODUCT_VERSION/UI label | 0.4.0→0.4.1 |
| 3 testes (`desktop-foundation`, `release-hardening-pilot`, `hv04-r1-observability`) | PRODUCT_VERSION (expectativas) | 0.4.0→0.4.1 |
| `APP_26L_RELEASE_MANIFEST.json`, `release/0.4.0/**`, `docs/RELEASE_*_0.4.0*`, `docs/releases/ATLAS_0.4.0*`, docs APP-21/22, relatórios históricos | HISTORICAL_REFERENCE / PREVIOUS_STABLE | intactos |
| `AGENTS.md`/`README.md` (risk-engine@0.4.0 etc.), `pnpm-lock.yaml` (deps) | UNRELATED (versões de engines/deps) | intactos |
| `packages/market-data` UA `Atlas-Invest/0.4.0`, scripts históricos `app-26*-finalize`, `build-provenance-verify` hint | UNRELATED/HISTORICAL | intactos (não são fonte canônica de versão do produto; instalador deriva de `tauri.conf.json`) |
| `scripts/app-26l-finalize.cjs` (productVersion 0.4.0) | HISTORICAL (script da RC 0.4.0 já executado) | intacto |

## G. Metadata-Only Diff
`git diff HEAD` vs `84a1a80f`: **11 arquivos, 16+/16−, toda linha é troca `0.4.0→0.4.1`** (VERSION_METADATA +
expectativas de teste correspondentes). Nenhum hunk funcional/financeiro/de engines/guards/contratos.
`git diff --check` exit 0. Veredicto: sem `VERSION_ONLY_SCOPE_VIOLATION`.

## H. Build
Comando oficial `ATLAS_ALLOW_DIRTY=1 pnpm build:pilot` (árvore com residuais; build não-release-traceable limpo
será refeito após o commit na fase futura), exit 0, 511s. Node v24.21.0, pnpm 12.4.2, Rust/Tauri 2.12.4,
target x64 MSVC/NSIS. Etapas: prisma generate (offline), database build, workspace provenance PASS,
runtime packaging, tauri build, installer provenance PASS (sha256/runtime/frontend/buildId/commit exato nas 5 camadas).
BuildId `0.4.1+84a1a80f9d43`. Log: `hv-logs/app-26l-r2-hv01-build-pilot.log`. Sem migration/provider/market sync.

## I. Regression
- Typecheck: PASS (`@atlas/app` tsc; database+API bundle compilados no pilot).
- Lint escopado: 2 erros **pré-existentes em HEAD** (imports não usados `afterEach`/`vi`, linha 1 intocada de
  `desktop-foundation.test.tsx`); 0 introduzidos. Lint full não reexecutado (resíduos gerados) → observação.
- Testes de versão focados: **39/39 PASS** (3 arquivos).
- Engines/equivalência: **22/22 PASS** (26i projeção, 26j reinvestimento, 26k metas, 26F export XLSX) +
  **29/29 PASS** (26F analytics, 26B foundation, 26B-R2 data-quality/FESA4/USD).
- Bundle guard: PASS via provenance (workspace+installer) no build oficial; suíte `vitest.build` não reexecutada.
- Prisma parity: PASS (generate offline + database build + provenance).
- Database guard: PASS por construção + smoke (explícito `atlas_local`; `.env`→`atlas_dev` nunca usado).
- Secret scan do diff: PASS. `git diff --check`: PASS.

## J. Functional Reconciliation
Suítes determinísticas puras de projeção/reinvestimento/metas/XLSX/analytics verdes sobre o código inalterado
(única mudança: strings de versão) → equivalência funcional proporcional demonstrada no nível de engines.
Valores vivos de referência do Owner (BASE 12m R$ 29.533,74; reinvest 0/50/100%; meta R$5.000→2033-03) **não**
reexecutados via endpoints autenticados nesta sessão (sem token; inputs idênticos por construção — diff metadata-only);
checagem GUI cabe ao homologador humano (item P). Smoke autenticável executado: `/health` ok, `/ready` connected
(67 aplicadas, `up_to_date`), `/docs-json` 278 rotas (contagem idêntica à 0.4.0).

## K. Owner Integrity
Read-only explícito em `atlas_local@127.0.0.1:5434` (DATABASE_URL explícita + guard `ATLAS_EXPECTED_DATABASE`),
somente SELECTs via Prisma (`hv-logs/app-26l-r2-hv01-owner-counts.cjs`): migrationsFinished=**67**,
transactions=**193**, marketQuotes=**52449** — idênticos ao baseline. Nenhum deploy/migration/write/chamada externa.
`DATABASE_DEPLOY_COMMANDS_ALLOWED=NO` respeitado.

## L. 0.4.1 Artifacts (`release/0.4.1/final/`, cópias byte-idênticas da saída do build)
```
Atlas-0.4.1-Consolidated.exe   12.193.792 B  SHA256 2DD87499D21C18CE7FD08EC96BE9FB3D603201BF2B437B1972FA8EC19B09BE07
Atlas_0.4.1_x64-setup.exe      44.971.230 B  SHA256 68D62E710DAA9B941E5136B0C860E5648CECE032D916571F4BC5720BC0507682
```
Artefatos 0.4.0 intactos: final `366FBC8B…`/`41A0FBED…`, estável anterior `5F65368A…` (rehasheados).

## M. Manifest
`APP_26L_0_4_1_RELEASE_MANIFEST.json` (atualizado com hashes/build reais desta execução): version 0.4.1,
sourceCommit 84a1a80f…, sourceVersion 0.4.0, reason=tag conflict, functionalChange=false, schemaExpected=67,
`owner041HumanAcceptance=PASS` (manifestação explícita nesta fase), tag/push pendentes (fase futura).

## N. Release Notes
`release/0.4.1/final/RELEASE_NOTES_0.4.1.md`: explica a promoção de versionamento pela tag `v0.4.0` ocupada,
sem alegar funcionalidade nova além da homologada.

## O. Known Limitations
As mesmas 8 presentes em notas e manifesto: cobertura externa baixa; USD insuficiente; STRICT×DATED_ALLOWED;
viés positivo de backtest; dedupe multi-run parcial; 42 taxonomias legadas; 35 BRAPI pendentes; FESA4 incompleto.

## P. Proportional Human Homologation (A–J)
Técnico executado pelo agente: B (versão 0.4.1 provada em config/testes/runtime-manifest `atlasVersion 0.4.1`),
C/D/E (engines determinísticas PASS; valores vivos dependem da abertura humana), F/G (suítes de qualidade PASS,
código fail-closed inalterado), H (XLSX PASS). A/I (abrir/restart GUI) e conferência visual são atos do proprietário,
sustentados pela manifestação explícita colhida nesta fase: **"Aprovo a build 0.4.1 para publicação estável"** →
`OWNER_0_4_1_HUMAN_ACCEPTANCE=PASS`. Estados por item: A PASS_WITH_OBSERVATION, B PASS, C PASS_WITH_OBSERVATION,
D PASS_WITH_OBSERVATION, E PASS_WITH_OBSERVATION, F PASS_WITH_OBSERVATION, G PASS_WITH_OBSERVATION, H PASS,
I PASS_WITH_OBSERVATION, J PASS_WITH_OBSERVATION (sem warnings novos nos gates executados).

## Q. Commit Scope Proposal (executado após PASS)
Seletivo, arquivos nomeados: 11 de metadados de versão + `APP_26L_0_4_1_RELEASE_MANIFEST.json` +
`release/0.4.1/final/RELEASE_NOTES_0.4.1.md` + este relatório (14 arquivos). Mensagem:
`release(atlas): prepare 0.4.1 stable release`. Fora: logs/hv-logs/dumps/residuais/binários (preservados locais).

## R. Future Tag Proposal
`v0.4.1` anotada sobre o commit 0.4.1 — **não criada** (`TAG_V0_4_1_AUTHORIZATION=PENDING`).

## S. Future Push Proposal
Push normal da branch + tag isolada `v0.4.1` na fase APP-26L-R2-R1 — **não executado** (`PUSH_0_4_1_AUTHORIZATION=PENDING`).
Branch remota 0.4.0 permanece em `84a1a80f…`.

## T. Matrix HV041–HV080
HV041 PASS · HV042 PASS · HV043 PASS · HV044 PASS · HV045 PASS · HV046 PASS · HV047 PASS · HV048 PASS ·
HV049 PASS · HV050 PASS · HV051 PASS · HV052 PASS · HV053 PASS · HV054 PASS · HV055 PASS ·
HV056 PASS_WITH_OBSERVATION · HV057 PASS · HV058 PASS_WITH_OBSERVATION · HV059 PASS_WITH_OBSERVATION ·
HV060 PASS_WITH_OBSERVATION · HV061 PASS_WITH_OBSERVATION · HV062 PASS_WITH_OBSERVATION · HV063 PASS ·
HV064 PASS · HV065 PASS · HV066 PASS · HV067 PASS · HV068 PASS · HV069 PASS · HV070 PASS · HV071 PASS ·
HV072 PASS · HV073 PASS · HV074 PASS · HV075 PASS · HV076 PASS_WITH_OBSERVATION · HV077 PASS ·
HV078 PASS · HV079 PASS · HV080 PASS.
FAIL: nenhum. NOT_PROVEN (residuais honestos): lint full, suíte app completa, valores vivos autenticados da GUI.

## U. Final Classification
```
APP_26L_R2_HV01_VERSION_CONFLICT_RESOLVED
APP_26L_R2_HV01_0_4_1_METADATA_ONLY_RELEASE_VALIDATED
APP_26L_R2_HV01_0_4_1_BUILD_VALIDATED
APP_26L_R2_HV01_0_4_1_OWNER_HOMOLOGATION_PASS
APP_26L_R2_HV01_READY_FOR_EXPLICIT_0_4_1_COMMIT_TAG_PUSH_AUTHORIZATION
```
**Classe A.** Próximo gate (não executado): APP-26L-R2-R1 — commit já criado localmente nesta fase;
tag `v0.4.1` + push somente com autorização específica posterior.
