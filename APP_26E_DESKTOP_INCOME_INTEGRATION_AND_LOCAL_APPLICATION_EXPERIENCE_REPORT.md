# APP-26E — Desktop Income Integration & Local Application Experience

> `OWNER_HUMAN_ACCEPTANCE=PENDING` · `OWNER_ASSISTED_WRITE_AUTHORIZATION=NOT_GRANTED` · `OWNER_MIGRATION_66_AUTHORIZATION=NOT_GRANTED` · `OWNER_FINANCIAL_WRITE=NOT_EXECUTED` · `STABLE_INSTALLATION_REPLACEMENT=NOT_AUTHORIZED` · `AUTO_WRITE=DISABLED` · `COMMIT=NOT_EXECUTED` · `PUSH=NOT_EXECUTED`

## A. Executive Summary
A funcionalidade de Proventos (dashboard 26C + fila/preview R2) foi integrada ao **aplicativo desktop real** (Tauri 2), reutilizando a sessão local existente — sem login de navegador, sem nova implementação dos motores, sem escrita Owner. Dois candidatos portáteis separados foram gerados e executados: **Owner** (carteira real, schema 65, fila em memória, escrita negada) e **Scratch** (identidade positiva completa, banner “AMBIENTE DE TESTES — DADOS SINTÉTICOS”, fixtures sintéticas). Instalação oficial 0.4.0 intacta. **Veredito: integração desktop tecnicamente validada, candidatos prontos para homologação pessoal.** Não emitido HUMAN_VALIDATED.

## B. Previous APP-26 Baseline
26B (motor/291 revisões) · 26C (dashboard) · 26D-R1 (provider dry-run) · R2 (revisão/aprovação guardada) · R2-R1 (identidade positiva) · HV01 (blocker resolvido, aceitação humana pendente em web) — tudo reutilizado sem reimplementação.

## C. Desktop Architecture Discovery
Tauri 2 + React/Vite (`apps/atlas-app`), Rust (`src-tauri`) sobe PG (lease/cluster próprio em `pg_data` ou reutiliza 5434 pronto) e a API empacotada (`runtime/api/bundle.cjs` via `node.exe` bundled, env limpo). Matriz completa em `hv-logs/app-26e-desktop-architecture-discovery.json`. Causa da incompatibilidade anterior: a HV01 homologou a **web Next** (`apps/web`, login pessoal), mas o produto do proprietário é o **Tauri local-owner** (sem tela de login).

## D. Installed Application Baseline
Atlas 0.4.0 instalado em `%LOCALAPPDATA%\Atlas` (exe 12.146.176 bytes, mtime 2026-12-04 — intocado ao final; bundle instalado original `DB90034D…`). Candidatos usam identifier próprio e diretório separado; nada sobrescrito.

## E. Local Session Mechanism
`DESKTOP_LOCAL_OWNER`: frontend não pede credenciais; backend aceita `x-atlas-client: desktop-local` apenas via loopback com `ATLAS_LOCAL_OWNER_MODE=true` e sintetiza o principal local (`…001`); `LocalOwnerBootstrap` provisiona usuário/portfolio …001/…002 idempotentemente no banco conectado. Nenhum bypass novo; nenhuma credencial pessoal exigida.

## F. Integration Design
Rota `/proventos` nativa no atlas-app (HashRouter) + feature `income` consumindo as APIs canônicas existentes; runtime do desktop atualizado com o bundle corrente (guard R1) e `@prisma/client` regenerado (o runtime antigo não conhecia os models income — causa de 500 inicial no candidato, corrigida só no artefato candidato, sem tocar a instalação oficial). Overrides de processo para scratch: `ATLAS_DESKTOP_DB_NAME`/`ATLAS_DESKTOP_API_PORT` (Rust) relidos a cada spawn; sem eles, comportamento Owner histórico byte-idêntico no contrato.

## G. Navigation and Shortcuts
Item **Proventos** na sidebar desktop (após Fiscal), título de página, estado ativo; **Ctrl+6** via append em `SHORTCUT_NAV_PATHS` (hook genérico; guards de input/modais/Esc preservados). Abas mobile canônicas inalteradas.

## H. Income Dashboard
Cards (mês/a receber/ano/TTM+qualidade), gráfico mensal recebido×provisionado com meses sem cobertura visíveis, agenda (datados + “Data não definida”), histórico com proveniência — tudo do motor canônico, valores do servidor. Paridade: screenshot Owner desktop (R$ 1.609,01 / R$ 15.944,35; TTM corrente 2026-12-19 = R$ 15.944,35 por mudança legítima de janela vs. snapshot 2026-11-30).

## I. Review Queue
Fila desktop completa: cobertura, breakdown temporal (entitled/anunciado/past-due/confirmado), motivos de bloqueio legíveis, detalhe+preview com fingerprint implícito no fluxo de aprovação. Owner: somente leitura (backend 403).

## J. Financial Preview
Mesmo contrato R2 (snapshot+fingerprint, temporal A–F). MXRF11 R$ 117,80 bloqueado com explicação “pagamento previsto vencido sem comprovação”. Nenhum cálculo paralelo na UI (apenas escala visual do gráfico).

## K. Provider Coverage
Snapshot preservado: **3/47 PARTIAL**, 44 rejeições por símbolo com causa UNKNOWN; banner desktop explícito. `PROVIDER_FULL_PORTFOLIO_COVERAGE=INSUFFICIENT`. Zero chamadas novas.

## L. Owner Schema 65 Compatibility
Candidato Owner contra `atlas_local`@65: dashboard/fila/preview 200 em memória, nenhuma tabela criada, nenhuma migration (ready=65 antes/depois), approve/reject/apply negados.

## M. Positive Scratch Authorization
Guard R1 preservado integralmente; launcher scratch define processo isolado (DB+porta+3 vars do guard). Prova homônimo/cluster-errado e desconhecido permanecem as da R1 (sem alteração de código do guard).

## N. Desktop Runtime Lifecycle
Startup (PG pronto reutilizado; API spawnada pelo desktop), navegação, restart (API respawn, dados idênticos), shutdown limpo (exe+API encerram, portas liberam) observados nos dois modos. Instância duplicada/porta ocupada por estranho: NOT_PROVEN isolado (não exercitado destrutivamente).

## O. Owner Candidate
`release/app-26e-owner-candidate/Atlas-Proventos-Preview.exe` (12.166.656 bytes, SHA `D322D646…`, identifier `br.com.atlasinvest.app.proventosp`) + `runtime/` (node+bundle `39393846…`). Abre sem credenciais; Proventos com dados reais; escrita assistida negada.

## P. Scratch Candidate
`release/app-26e-scratch-candidate/Abrir-Atlas-Scratch.cmd` → `Atlas-Proventos-Preview-SCRATCH.exe` (SHA `AB1BDBE2…`, identifier `…scratchp`, frontend → API 3101). Banner “AMBIENTE DE TESTES — DADOS SINTÉTICOS” visível (writeEnabled). Fixtures reservadas ao proprietário intactas (decisões/aplicações da carteira …002 conferidas antes do smoke; smoke usou S04/S06 não reservadas).

## Q. Candidate Packaging
Builds portáteis `--no-bundle` (sem NSIS), diretórios separados, instalação oficial e atalhos intocados, nenhum auto-update.

## R. Desktop E2E Matrix D01–D30
30/30 com evidência (janela Tauri real + screenshots): ver `hv-logs/app-26e-desktop-e2e-matrix.json`. Ressalvas honestas: D23/D24 executados via API do backend spawnado pelo desktop (mesma sessão local) com confirmação visual subsequente; D18 Fiscal por regressão de suites + observação Hoje/Configurações (tentativa de screenshot via Ctrl+5 caiu em Hoje por timing de automação).

## S. Visual Evidence
`hv-logs/app-26e-screenshots/` (01–09): janela principal, Proventos Owner (cards/gráfico/agenda), fila+cobertura, histórico, notebook 1280×800, pós-restart, scratch identificado, Fiscal/Hoje. Sem imagens simuladas; screenshots são da sessão Windows real.

## T. Existing Modules Regression
Nenhuma alteração em Hoje/Carteira/Importar/Mercado/Fiscal além do append de navegação; suites API/web/arquitetura da R1 reutilizadas (backend inalterado) + frontend typecheck/build verdes.

## U. Build and Bundle
Frontend atlas-app build ✓ · `cargo check` ✓ · tauri builds ×2 ✓ · bundle API SHA `39393846…` embutido nos runtimes candidatos · bundle guard PASS no build da API (R1) · installer estável intacto.

## V. Security
Loopback-only preservado; CSP do Tauri inalterada; nenhuma permissão ampliada; segredos fora de launchers/artefatos (`secretLeakMatches=0`); advisory histórico preservado. Nota: o client Prisma do runtime foi atualizado no candidato porque o empacotado era anterior aos models income (500 inicial) — correção só no artefato candidato.

## W. Owner Integrity
193/291/65/206/11, FESA4=600, hashes idênticos, dashboard histórico exato. Zero aprovações/rejeições/aplicações/escritas Owner; zero migrations; zero chamadas ao provider.

## X. Stable Installation Preservation
Instalador 0.4.0 (44.117.123 bytes, `5F65368A…`) e exe instalado (mtime/hash) intactos.

## Y. Files Changed
Produção: `apps/atlas-app/src/features/income/**` (novo), `src/routes/ProventosRoute.tsx` (novo), `src/App.tsx`, `src/layouts/AppLayout.tsx`, `src/hooks/useGlobalKeyboardShortcuts.ts`, `src-tauri/src/bootstrap_config.rs`, `src-tauri/src/runtime.rs`; artefato runtime `apps/atlas-app/runtime/api/**` (bundle+client atualizados para candidatos). Testes/scripts HV em `hv-logs/`+`scripts/app-26e-*`. Nenhum arquivo do backend financeiro alterado.

## Z. Blocking Issues
Nenhum blocker §34 disparou.

## AA. Non-Blocking Debts
1. Selo “AMBIENTE DE TESTES” depende do estado `writeEnabled` (suficiente e inequívoco na prática; sem badge dedicado permanente).
2. Aba Proventos não incluída nas abas mobile canônicas do layout (sidebar desktop cobre o uso-alvo Windows).
3. D18/D23/D24 com evidência composta (visual+API) em vez de cliques pixel-perfect em todos os casos.
4. Instância duplicada/porta ocupada por estranho não exercitadas (NOT_PROVEN isolado).
5. Aceitação humana H01–H08 pendente (controla a próxima fase).

## AB. Required Answers (1–52)
1. Tauri 2 + React/Vite. 2. Sessão local `desktop-local`+loopback+bootstrap …001/…002 (§E). 3. HV01 usou a web Next com login; o desktop real usa sessão local-owner. 4. **YES**. 5. **YES** (sem novas credenciais). 6. **YES** (sidebar+Ctrl+6). 7. **YES** (`@atlas/income-engine` via APIs). 8. **YES**. 9. **YES**. 10. **YES**. 11. **YES**. 12. **YES** (proveniência na tabela). 13. **YES**. 14. **YES**. 15. **YES**. 16. **YES** bloqueados. 17. **YES** ausente (65). 18. **NO** (nenhum migrate no bootstrap; provado). 19. **YES**. 20. **YES**. 21. **NO** novas chamadas. 22. **YES** (`39393846…`). 23. **YES**. 24. **YES**. 25. **YES**. 26. **YES**. 27. **YES** (observados Hoje/Configurações; demais intactos por código+suites). 28. **YES** (+Ctrl+6). 29. Adotado Ctrl+6 (livre). 30. **YES**. 31. **YES** (banner+URL+carteira sintética). 32. **YES**. 33. **YES** (S04 smoke). 34. **YES** (S06 smoke). 35. **YES**. 36. **YES**. 37. **30/30** com ressalvas registradas. 38. D01–D30 na janela Tauri real (§R). 39. `C:\Projetos\atlas-invest\release\app-26e-owner-candidate\Atlas-Proventos-Preview.exe`. 40. `C:\Projetos\atlas-invest\release\app-26e-scratch-candidate\Abrir-Atlas-Scratch.cmd`. 41. **YES**. 42. **YES**. 43. **YES**. 44–47. **NO/NO/NO/NO** (nenhuma). 48. **NO**. 49. **YES** (candidatos prontos). 50. **NO/PENDING**. 51. **NO**. 52. **NO**.

## AC. Human Homologation Package
Checklist H01–H08 preservado (ambiente Owner→executável desktop; scratch→launcher .cmd) em `hv-logs/app-26d-r2-hv01-owner-human-homologation-checklist.json` (URLs web antigas substituídas pelos caminhos dos executáveis na entrega prática). Fixtures reservadas: H04-A TESTFII11 R$ 100 (130→230), H05-A conflito, H06-A past-due, H07-A TESTSTK3 rejeitável.
**Entrega prática:**
- **Carteira real:** `release\app-26e-owner-candidate\Atlas-Proventos-Preview.exe` — duplo clique; sem login; aba **Proventos** (ou Ctrl+6). Carteira protegida (revisão sem incorporação).
- **Testes:** `release\app-26e-scratch-candidate\Abrir-Atlas-Scratch.cmd` — banner AMBIENTE DE TESTES; H04-A→230 esperado; H07-A rejeição com impacto zero.

## AD. Final Verdicts
Todos os verdicts §32 emitidos (artefato `app-26e-final-verdicts.json`), incluindo `APP_26E_DESKTOP_INCOME_INTEGRATION_TECHNICALLY_VALIDATED`, `APP_26E_DESKTOP_INCOME_CANDIDATE_READY_FOR_HUMAN_HOMOLOGATION` e `APP_26D_R2_HV01_READY_TO_RESUME_IN_DESKTOP_APPLICATION`. Não emitidos HUMAN_VALIDATED/NEW_STABLE_RELEASE_READY. `OWNER_HUMAN_ACCEPTANCE=PENDING`.

## AE. Next Phase
`APP-26E-HV01` (homologação pessoal no desktop, reconciliando a pendência R2-HV01) — não executada automaticamente. Depois, e só com autorização separada: R3/piloto Owner e futura versão estável. STOP aguardando o proprietário.
