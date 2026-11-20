# Personal Pilot Test Log — Atlas 0.4.0

> Uso pessoal real. Registrar apenas observações reais, sem inventar.
> Formato: | ID | Area | Action | Expected | Observed | Severity | Status |

## Status (APP-22C)

- `ATLAS_SCOPE_VALIDATION = PASS`
- `PERSONAL_PILOT_INSTALL = PASS`
- `PERSONAL_PILOT_FIRST_BOOT = PASS`
- `PERSONAL_USE = ACTIVE`
- `PRODUCT_SCOPE_CONTAMINATION = NONE`
- `PRE_EXISTING_TEST_DEBT = OPEN` (inventário em `docs/APP_22B_ATLAS_REVALIDATION_AND_PERSONAL_PILOT.md`, seção L; separado dos findings de uso)

## Sessões de observação

| ID | Area | Action | Expected | Observed | Severity | Status |
|---|---|---|---|---|---|---|
| PILOT-000 | Runtime | Relançamento após restart do servidor | App inicia e `/ready` ok 51/51 | Processo novo ativo, `/ready` ok, migrations 51/51 up_to_date (3º boot consistente: drill, install, pós-restart) | — | OBSERVED |
| PILOT-001 | UX | Hoje: dashboard compacto, hierárquico e navegável | 1º viewport responde estado/alertas/ações; detalhes sob demanda | Página excessivamente longa, conteúdo solto, histórico totalmente expandido, controles inconsistentes | P3 | R1_READY_FOR_USER_HOMOLOGATION |
| PILOT-002 | NEWS / UX / PRODUCT_BUG | Notícias acessíveis e link "Abrir documento" funcional | Notícias visíveis sem scroll profundo; clique abre documento oficial ou mostra feedback + Copiar link | Notícias escondidas dentro do Radar exigindo scroll; `window.open` direto é no-op no WebView Tauri (sem plugin opener/command nativo) — clique parecia não fazer nada | P3 | CLOSED — validado pelo humano: subaba Notícias acessível/clara, abrir matéria/documento PASS (browser externo), marcar como visto PASS |
| PILOT-003 | RADAR / PRODUCT_BUG | Radar produz Top 5 Geral/FIIs com cobertura explicável | Com dados suficientes, ações e FIIs ranqueados; cobertura > 0% com fórmula documentada | Top 5 Geral/FIIs vazios, Cobertura 0%: (1) filtro `status === 'VALUED'` excluía 100% das posições com cotação STALE (noites/fins de semana); (2) `Variação Dia` fabricada de unrealized/10; (3) sem BRAPI token, FIIs/ações sem histórico+fundamentos caíam para LOW/INSUFFICIENT — sempre corretamente fora do Top 5, mas sem explicação visível | P3 | CLOSED — validado pelo humano: atualizar análise PASS, coverage coerente, D-1 não zera elegíveis, empty states coerentes |
| PILOT-004 | RADAR / UX / INFORMATION_ARCHITECTURE | Segmentação explícita Geral/Ações/FIIs | Geral mistura consolidada; Ações somente ações; FIIs somente FIIs; coverage por classe; empty states por classe | Top 5 Geral incluía FIIs com Top 5 FIIs ao lado, sem visão só-ações — redundância e falta de clareza sobre onde olhar somente ações | P3 | CLOSED — validado pelo humano: Geral consolidado PASS, Ações somente-ações PASS, FIIs somente-FIIs PASS; segmentação clara e adequada |
| PILOT-005 | FISCAL / COST BASIS / PRODUCT_BUG | Apuração mensal bloqueada após correção da base de custo; UI não explica como revalidar | Evidências persistidas e vinculadas; gate lê evidências; apuração recalcula/refresh explica próximo passo | ITSA4/JHSF3/SAPR4 com custo pré-28/11/2019 não comprovado; após registrar comprovações, `Apuração Bloqueada (Fail-Closed)` persiste sem orientar revalidação | P2 | READY_FOR_USER_HOMOLOGATION |
| PILOT-006 | FISCAL / COST BASIS / UX / PRODUCT_BUG | Base de Custo mostra "Cobertura Completa (Regularizado)" 100% enquanto Apuração lista ITSA4/JHSF3/SAPR4 como custo histórico não comprovado | Custódia atual e histórico fiscal separados; chips com faltam-X; deep-link por venda; sem "regularizado" global com pendência | Tela media cobertura da posição atual (ITSA4 1000.54/1000.54 = 100%) mas o gate fiscal exige cobertura pré-venda (1200.54: faltam 200; JHSF3 faltam 200; SAPR4 faltam 800) — contradição aparente | P2 | READY_FOR_USER_HOMOLOGATION |

| PILOT-007 | FISCAL / COST BASIS EVIDENCE / PRODUCT_BUG | Clicar em Validar numa evidência REVIEW_REQUIRED não produz efeito perceptível (status permanece Aguardando validação) | Validar avança REVIEW_REQUIRED para VERIFIED; UI atualiza; blocker recalcula; erro sempre visível | JHSF3: evidência de 200 criada (Aguardando validação); clique em Validar sem mudança perceptível | P2 | READY_FOR_USER_HOMOLOGATION |
| PILOT-008 | FISCAL / MONTHLY ASSESSMENT / PRODUCT_BUG | Base de Custo mostra as 3 vendas regularizadas mas a Apuração Mensal segue bloqueada | Sem cost blockers após validação: a cobrança de custo some; qualquer bloqueio restante é de regra fiscal e explicitado | As 3 evidências foram validadas (v2 VERIFIED), costBasisBlockers = 0, mas a Apuração ainda dizia Bloqueado atribuindo o motivo a 'custo de aquisição incompleto' | P2 | READY_FOR_USER_HOMOLOGATION |
| PILOT-009 | FISCAL / RULE COVERAGE | Ações brasileiras não possuem rule-set de produção canônico; Apuração Mensal resolve MISSING_RULE_SET | Regra oficial verificada, versionada e vigente registrada no registry canônico; competência coberta calcula sem MISSING_RULE_SET | Fontes oficiais confirmadas (15%/20%, isenção R$ 20k art. 59 IN 1.585/2015, IRRF 0,005%/1%, DARF 6015); porém o engine canônico 4B agrupa por (categoria, moeda) sem dimensão common/day-trade — registrar a regra agora produziria imposto legalmente incorreto | P2 | BLOCKED — MATRIZ DE REGIME/ELEIÇÕES (decisão de arquitetura pendente) |

## APP-22E-R1 — rebuild, reinstall e homologação humana (2026-11-18)

- Build: `release/personal-pilot/Atlas_0.4.0_personal-pilot_x64-setup.exe` (44.113.817 bytes, SHA256 `EDFED7B676D4CD8B5D0373797226455091D160FD31184F2BFEE9C7F3DEE15731`, source `46500c6`, buildId `0.4.0+46500c689f39`). Stable oficial intacto (`STABLE_ARTIFACT_UNTOUCHED`, 44.117.123 bytes, `5F65…C9898`).
- Backup pré-reinstall do owner DB: `backups/atlas_backup_atlas_dev_pre22R1_2026-11-18.sql` (176.454 bytes, SHA256 `9FB96D35…906`, 138 tabelas/cópias, sidecar `.sha256`).
- Reinstalação in-place silenciosa concluída sem apagar dados (pg_data + 28 backups preservados); DB segue 51/51; nenhuma migration adicional.
- First boot: app abre (respondendo), `/ready` 200, 51/51 `up_to_date` → `APP_22E_R1_FIRST_BOOT_PASS`.
- Sessão/carteiras existentes: preservadas por construção (mesmo pg_data); confirmação visual pendente do humano.
- Itens humanos pendentes (J–S do APP-22E-R1, sem auto-PASS): cobertura D-1, Top 5 Geral, Top 5 FIIs, Atualizar análise, subtab Notícias, filtros, Abrir documento (gate crítico), feedback de link, Marcar como visto, restart + checks visuais (T).
- PILOT-002/PILOT-003 permanecem `READY_FOR_USER_HOMOLOGATION` — fechamento (`CLOSED`) somente após confirmação humana (PASS/PARTIAL/FAIL por finding).

## APP-22E-R2 — segmentação Geral|Ações|FIIs + rebuild (2026-11-18)

- Engine aditivo: `stockItems`, `stockCoveragePercent`, `totalStockEligible/Ranked` (mesmo universo/floor/comparador; sem rescoring; `v2.3.1` preservada).
- UI: segmented control `Geral|Ações|FIIs` (default Geral), coverage por classe, empty states por classe (sem-dados vs abaixo-do-critério), classificação canônica por `assetType`.
- Testes novos: engine 5 + UI 8 + terminologia; controller `app-16f` tornado hermético (mock BRAPI + `findByIds`) após expor flakiness de rede real.
- Gate: market-data 528 ✓, app 407 ✓, typechecks/api/app/market-data ✓, `cargo check` ✓, `dependency-boundaries` 15/15 ✓.
- Artefato: `release/personal-pilot/Atlas_0.4.0_personal-pilot_x64-setup.exe` (44.115.457 bytes, SHA256 `40F10A3E…451EB`, source `129aac2`, buildId `0.4.0+129aac24998f`). Stable oficial intacto (`5F65…C9898`).
- Backup pré-reinstall: `backups/atlas_backup_atlas_dev_pre22R2_2026-11-18.sql` (176.454 bytes, SHA256 `E83283AC…C9F133`, sidecar `.sha256`).
- Reinstalação in-place silenciosa concluída sem apagar dados (pg_data preservado); DB segue 51/51; nenhuma migration adicional.
- First boot: app abre e responde (PID 32212), `/ready` 200, 51/51 `up_to_date` → `APP_22E_R2_FIRST_BOOT_PASS`.
- PILOT-004 registrado como `READY_FOR_USER_HOMOLOGATION`. Itens humanos: Geral mix, Ações somente-ações, FIIs somente-FIIs (sem exigir resultados artificiais).

## Validação humana — `RADAR_AND_NEWS_HUMAN_VALIDATED` (2026-11-18)

- PILOT-002 `CLOSED`: Notícias acessível/clara, abrir documento PASS (browser externo), read-state PASS.
- PILOT-003 `CLOSED`: atualizar análise PASS, coverage coerente, D-1 não zera elegíveis, empty states coerentes.
- PILOT-004 `CLOSED`: Geral consolidado PASS, Ações somente-ações PASS, FIIs somente-FIIs PASS.
- Bloco Radar/Notícias encerrado — sem nova rodada sem nova evidência de uso. Próximo finding real: `PILOT-005`. Pilot segue em uso normal.

## APP-22F — revalidação fiscal pós-remediação de custo (2026-11-18)

- Causa raiz confirmada em 2 camadas: (1) `TAX_COST_EVIDENCE_ENRICHMENT_ENABLED` ausente no env limpo do app instalado → gate nunca lia evidências (`NOT_EVALUATED` permanente) — PRODUCT_BUG, corrigido via `extra_vars` no `runtime.rs`; (2) evidências VERIFIED cobrem só o remainder pós-venda (ITSA4 1000.54/1200.54, JHSF3 400/600, SAPR4 2500/3300) → PARTIAL — USER_ACTION_STILL_REQUIRED para 200/200/800.
- Semântica preservada: integral coverage exigida, fail-closed intacto, sem custo inventado, sem threshold alterado, sem migration.
- API: `costBasisBlockers` + `costEvidenceEnrichment` aditivos na liability (derivados do trace já computado, sem novas queries).
- UI: painel por ativo (`TICKER — falta comprovação… (venda em DD/MM/AAAA)`), `Ver pendência(s)` com deep-link `?tab=evidence&assetId=&action=regularize`, `Recarregar apuração` (refetch real), tickers do Darf derivados (sem lista hardcoded).
- Testes: gate 4 (api) + recovery 7 (app); regressões fiscal-api/app-15j/ui/typechecks/cargo verdes.
- Artefato: `release/personal-pilot/Atlas_0.4.0_personal-pilot_x64-setup.exe` (44.113.231 bytes, SHA256 `3C106830…CC2949`, source `5cfd3fc`, buildId `0.4.0+5cfd3fcfa375`). Stable oficial intacto (`5F65…C9898`).
- Backup pré-reinstall do owner DB (`atlas_local`, o DB real do app instalado): `backups/atlas_backup_atlas_local_pre22F_2026-11-18.sql` (987.691 bytes, SHA256 `87FB512C…692932`, sidecar `.sha256`).
- Reinstalação in-place silenciosa concluída sem apagar dados; DB segue 51/51; nenhuma migration adicional.
- First boot: app abre e responde (PID 30844), `/ready` 200, 51/51 `up_to_date`; `api.log` registra `[Atlas API] Tax cost evidence enrichment: ENABLED`; evidências preservadas (4 VERIFIED + 4 REVIEW_REQUIRED).
- Classificação final: PRODUCT_BUG do gate morto corrigido e verificado no binário instalado; bloqueio remanescente de outubro/2026 = USER_ACTION_STILL_REQUIRED (faltam 200 ITSA4 + 200 JHSF3 + 800 SAPR4, mesmas unidades/lotes já evidenciados).

## APP-22F-R1 — custódia atual vs histórico fiscal de vendas (PILOT-006, 2026-11-18)

- Root cause provada por código: `assess()` media cobertura da posição **atual** (`replayPortfolio` sem `asOf`); o gate fiscal (`evidence-cost-enrichment`) resolve sobre a posição **pré-venda** (`previousCivilDate(tradeDate)`). Dois universos distintos apresentados como se fossem um só.
- Semântica preservada: nenhum ledger, regra fiscal, FIFO/custo médio, evidência ou loss carryforward alterado. `NO_SCHEMA_CHANGE` (51 migrations).
- API: `GET .../cost-evidence/assessment` agora retorna `{ custody: {...} | null, disposals: [...], taxCost }`; `disposals` usa o mesmo matcher day-trade congelado do gate (remainder NORMAL; day-trade nunca exige evidência). `costBasisBlockers` ganham `transactionId/requiredQuantity/missingQuantity` (mesmos números do trace do gate, sem recálculo client-side).
- UI (app instalado): painel mensal mostra `ITSA4 — faltam 200 ações (venda em 08/10/2026)` com `Ver pendência` levando a `?tab=evidence&assetId=&saleId=&action=regularize`; Base de Custo separa `Custódia atual` de `Histórico fiscal — vendas já realizadas` com `Regularizar venda` por evento (modal pré-preenche só o missing); chips `ITSA4 — 200 ações pendentes`; card perde o "100% Auditada" global (`Custódia 100% • Histórico fiscal: 3 pendências`); copy `28/11/2019`/DIRPF-2020-como-regra removida (histórico importado da B3 + exemplos de documentos idôneos); web adaptada ao mesmo contrato (custody/disposals).
- Casos cobertos: current-complete/sale-incomplete, current+sale complete, current incomplete sem vendas, fully-sold (custody null + pendência visível), rebuy sem apagar pendência, multi-sale, multi-account, partial save, decimais fracionárias, deep-link saleId, fail-closed em over-coverage/evidência não-VERIFIED/pós-venda.
- Testes: api 22F (4+9+17+tax-cost-enrichment 27) ✓; app 22F-R1 (15) + regularization/cost-evidence/fiscal-workflows/app-15j ✓; full app 423 ✓; web 670 ✓; tax-engine 815 ✓; fiscal-api 88 ✓; database persistence 6 ✓; typechecks api/app/ui/web ✓; architecture fiscal gates ✓ (2 falhas pré-existentes fora do escopo: 5S-A web copy, 5Q-I controller copy).
- Classificação: PRODUCT_BUG de UX/read-model (nada fiscal recalculado). PILOT-005 permanece `READY_FOR_USER_HOMOLOGATION` (usuário completa 200/200/800 manualmente); PILOT-006 `READY_FOR_USER_HOMOLOGATION` (rebuild/reinstall concluído; artefato abaixo).
- Artefato: `release/personal-pilot/Atlas_0.4.0_personal-pilot_x64-setup.exe` (44.122.388 bytes, SHA256 `1343D9A0…9BFE7B`, source `5cefbbab53d7`, buildId `0.4.0+5cefbbab53d7`). Stable oficial intacto (`5F65…C9898`).
- Backup pré-reinstall do owner DB (`atlas_local`): `backups/atlas_backup_atlas_local_pre22FR1_2026-11-18.sql` (994.129 bytes, SHA256 `1DF95BB6…F57E67`, sidecar `.sha256`).
- Reinstalação in-place silenciosa concluída sem apagar dados; DB segue 51/51; nenhuma migration adicional.
- First boot: app abre e responde (PID 12572), `/ready` 200, 51/51 `up_to_date`; `api.log` registra `[Atlas API] Tax cost evidence enrichment: ENABLED`; evidências preservadas (4 VERIFIED + 4 REVIEW_REQUIRED); novo contrato `custody/disposals` confirmado no bundle instalado (`disposal-list`, `fiscal-pending-chips`, `saleId` deep-link).

## Primeiro uso recomendado

1. abrir carteira;
2. conferir posições;
3. conferir movimentações;
4. conferir proventos;
5. testar import real conscientemente;
6. conferir Market;
7. testar Excel;
8. testar Fiscal se houver dados;
9. gerar backup;
10. anotar qualquer comportamento estranho.

## APP-22F-R2 — validação de evidência de custo e desbloqueio fiscal (PILOT-007, 2026-11-19)

- Causa raiz provada por código: `assertFitsPosition` (write path) validava a evidência candidata SOMENTE contra a custódia atual (`buildCostBasisAssessment` sobre a posição live). Para lotes de vendas (JHSF3: 200 vendidas, custódia 400 já 100% coberta), 400 + 200 > 400 disparam `COST_EVIDENCE_OVER_COVERAGE` (409) e o botão Validar nunca avança.
- Correção (sem schema, sem regra fiscal, sem ledger): (1) fallback de disposal no `verify`: se a custódia rejeitar, a mesma `assess()` usada pelo gate fiscal procura um disposal com `missingQuantity >= candidate` e permite a verificação; (2) read model passa a atribuir os lotes VERIFIED mais antigos à custódia até a posição live (prefixo exato, sem float), mantendo BLOCKED fail-closed quando não há disposal que explique o excesso.
- UI: botão Validar agora mostra estado de loading (`isLoading`) durante a mutação; erros de validação já eram exibidos (role=alert) e continuam; após sucesso a lista + assessment + monthly refazem fetch (invalidação já existente).
- Testes novos: `tests/api/app-22f-r2-disposal-scoped-verification.test.ts` (11 casos: mirror PILOT-007, over-coverage genuína bloqueada, fully-sold com custódia null, parcial 100/200, rebuy, frações exatas, reject não reduz, invalid transition, 404, tenant isolation, legacy custody-only).
- Regressão fiscal/API/app/typecheck executada; artefato stable intacto.
- PILOT-007 `READY_FOR_USER_HOMOLOGATION`. Homologação humana pendente: Fiscal → Base de Custo → selecionar JHSF3 → Validar a evidência de 200 → confirmar VERIFIED + blocker da Apuração recalculado.


## APP-22F-R3 - reconcile pós-validação: blockers reais (PILOT-008, 2026-11-19)

- Diagnóstico read-only no DB real (sem mutar evidências): as 3 vendas do pilot têm cobertura integral — `costBasisBlockers` = 0 e `missingQuantity` = 0 para ITSA4 (1200.54), JHSF3 (600) e SAPR4 (3300). A cadeia v1 REVIEW_REQUIRED -> v2 VERIFIED é aplicada corretamente (`listCurrentByScope` ignora superseded); nenhuma evidência duplicada ou stale.
- Causa raiz: divergência de LEITURA, não de cálculo. O gate canônico (4A/4B, `PRODUCTION_TAX_RULE_REGISTRY`) só possui regra VERIFIED para FII; a categoria BRAZILIAN_EQUITY resolve em `MISSING_RULE_SET` e bloqueia por fail-closed — comportamento documentado (AGENTS §53), não regressão. O engine de ações (4G) já está COMPLETE com resultado realizado apurado.
- Bug confirmado (PILOT-008): a UI atribuía QUALQUER bloqueio a "custo de aquisição documentalmente incompleto" e oferecia CTA para a Base de Custo, que estava 100% regularizada — loop sem saída para o investidor (§27 do spec).
- Correção (UI/read-model only, sem tocar regra fiscal, ledger, FIFO, IRRF, isenção ou schema): o motivo do bloqueio passa a ser derivado dos dados reais. `DarfGuidanceCard` separa `isCostBlocked` (blockers de custo do servidor) de bloqueio por regra, exibindo `darf-blocked-rule-reason` + categorias sem regra verificada e sem CTA enganoso. `MonthlyAssessmentSection` adiciona `monthly-blocked-rule-reason` e corrige a mensagem do estado vazio.
- Testes: `tests/api/app-22f-r3-post-validation-reconciliation.test.ts` (6: 3 vendas completas, revisions efetivas, unblock do caminho de ações, blocker restante é MISSING_RULE_SET e nunca custo, paridade de resultado realizado, consistência de releitura/restart) + `tests/app/app-22f-r3-block-reason-ui.test.tsx` (4: regra != custo, custo mantém CTA, seção mensal explica regra, zero blockers = sem UI de bloqueio). Fixtures de `app-15j`, `app-22f-cost-basis-revalidation` e `fiscal-workflows` atualizadas para carregar `costBasisBlockers` (um bloqueio de custo exige blockers do servidor).
- Regressão: app 427/427, tax-engine, typecheck limpos. API mantém exatamente o conjunto pré-existente documentado (14 arquivos / 42 testes, incluindo `app-16s` confirmado pré-existente fora desta mudança).
- Artefato: `release/personal-pilot/Atlas_0.4.0_personal-pilot_x64-setup.exe` (44.122.354 bytes, SHA256 `D0437835...65CFA`, source `849f224`, buildId `0.4.0+849f22415fab`). Stable oficial intacto (`5F65...C9898`).
- Backup pré-reinstall: `C:\AtlasPilotBackup\post-pilot-51\atlas_local_pre_22fr3.sql` (1.029.002 bytes, SHA `0E13DCEF...A6061`).
- Reinstalação in-place silenciosa; first boot PASS: `/ready` 200, 51/51 `up_to_date`, `Tax cost evidence enrichment: ENABLED`.
- PILOT-008 `READY_FOR_USER_HOMOLOGATION`. Homologação humana: Fiscal -> Apuração Mensal & DARF -> 10/2026 confirmar 0 pendências de custo, blocker restante (se houver) explicitado como regra fiscal, cálculo/ganho visível e prejuízo coerente.

## APP-22G - verificação do rule-set de ações brasileiras (PILOT-009, 2026-11-19)

- Fontes oficiais verificadas e registradas em `docs/fiscal/BRAZILIAN_EQUITY_RULE_SET_2026.md`: 15% operações comuns e 20% day trade (Lei 11.033/2004 art. 2º; IN RFB 1.585/2015 arts. 57/65); isenção mensal para ações à vista quando o total de alienações do mês é <= R$ 20.000,00 (IN 1.585/2015 art. 59), sem aplicação a day trade, ETF de índice, resgates, exercício de opções e termo (Manual MIR 2026); IRRF 0,005% comum (sobre o valor da venda) e 1% day trade (sobre o resultado do dia, compensável só até dezembro do mesmo ano); DARF 6015; vencimento no último dia útil do mês subsequente; FII como regime separado. Vigência: todas as regras vigentes e sem norma revogadora identificada para 2026-10.
- Nenhuma regra foi registrada. Bloqueio técnico provado por código: o caminho canônico (`packages/tax-engine/src/liability.ts`) agrupa por `(taxAssetCategory, currency)` e `STOCK -> BRAZILIAN_EQUITY` (`asset-classification.ts`), sem dimensão common/day-trade. Registrar a regra agora aplicaria 15% a ganhos de day trade, estenderia a isenção de R$ 20k a day trade, misturaria pools de IRRF (0,005% vs 1%) e permitiria compensação cruzada de prejuízos — todos vedados por norma (APP-22G §14/§80).
- O conhecimento fiscal já existe e está correto em `equity-production-tax.ts` (BR-EQUITY-NORMAL/DAY-TRADE, 15/20, IRRF 0,005/1, pools e buckets separados, vigência 2015-09-01), consumido pelo read model 4G (`equity.normal`/`equity.dayTrade` = COMPLETE em 10/2026). A lacuna é exclusivamente do registry/engine canônico 4B.
- Nota de escopo: a competência real 10/2026 tem 3 vendas de ações (SAPR4 07/10, ITSA4/JHSF3 08/10) e 9 compras de FII, sem nenhum day trade. Ou seja, a regra "funcionaria" neste mês por sorte, não por construção — motivo adicional para não registrá-la sobre classificação incompleta.
- Sem alteração de código de produto, sem migration (51), sem rebuild. `MISSING_RULE_SET` permanece o estado honesto; nenhum cálculo aproximado foi introduzido.
- PILOT-009 permanece `BLOCKED` até a dimensão common/day-trade (e pools por regime) existir no caminho canônico. PILOT-005/006/007 seguem `READY_FOR_USER_HOMOLOGATION` (custo e reconciliação de leitura completos e validados); PILOT-008 permanece `READY_FOR_USER_HOMOLOGATION` (motivo do bloqueio agora explicitado na UI).

## APP-22G-R1 - dimensão de regime: auditoria e bloqueio de decisão (PILOT-009, 2026-11-19)

- Auditoria de storage: **sem schema gap**. `tax_withholding_input_records.withholding_category` já distingue EQUITY_NORMAL/EQUITY_DAY_TRADE; prejuízos fiscais **não são persistidos** (replay por request), então a dimensão é engine-only. `tax_carry_forward_entries` é mínimo-DARF (conceito distinto) e não é afetado.
- Dois gaps reais e provados, registrados em `docs/fiscal/BRAZILIAN_EQUITY_REGIME_DIMENSION_DECISION.md`: (A) o matcher congelado exige `institutionId` por execução e `projectFiscalEvents` não possui essa dimensão — rotular regime no caminho canônico sem ela seria heurística, vedada; (B) em mês isento o 4G exige eleição persistida (`DECLARE_FOR_CARRYFORWARD` / `DO_NOT_DECLARE`, senão `ELECTION_REQUIRED`, IN 1.585/2015 art. 59 §1º), e `liability.ts` não modela eleição — logo o carryforward divergiria materialmente do 4G e da lei.
- Consequência: a paridade 3-vias exigida (§51/§55) é inalcançável sem modelar eleições no caminho canônico, o que duplicaria o motor 4G (vedado por §3/§11). Duas opções arquiteturais foram documentadas: (1) estender o engine canônico (regime + instituição + eleições) ou (2) **convergir** delegando BRAZILIAN_EQUITY ao engine 4G, mantendo uma única classificação. Recomendação: opção 2, com decisão explícita antes de implementar.
- Nenhuma regra foi registrada, nenhum código de produto alterado, sem migration (51), sem rebuild. `MISSING_RULE_SET` permanece fail-closed e honesto.
- Leitura real 10/2026 mantida read-only: 3 vendas de ações (07–08/10), 9 compras de FII, zero day trade — reforça que uma regra "funcionaria" por acidente.
- PILOT-009: `BLOCKED - MATCHER/SEMANTICS GAP (design decision required)`. Demais findings inalterados.

## APP-22G-R2 - convergência 4G canônica (PILOT-009, 2026-11-19)

- Decisão de arquitetura adotada: **4G como caminho canônico de tributação de ações** (`docs/architecture/ADR_EQUITY_TAX_ENGINE_CONVERGENCE_4G.md`, `4G_CANONICALIZED`). Nenhum segundo motor, nenhuma regra duplicada, nenhuma migration (51).
- Constatação decisiva: `equity-6015-composition.ts` **já** tratava o 4G como autoridade e excluía deliberadamente a categoria `BRAZILIAN_EQUITY` da fundação. A divergência visível era apenas do read model/UI.
- Implementação: bridge puro `mapEquityRegimesToCategories()` (`apps/api/src/application/fiscal/equity-regime-category.read-model.ts`) copia verbatim `equity.normal`/`equity.dayTrade` (gross sales, resultado, isenção, base, IRRF usado, taxa, `ruleId`, `ruleVersion`, `matchedQuantity`) para linhas canônicas com `regime: COMMON|DAY_TRADE`; a linha de fundação de ações é removida do read model (nunca duplicada). Agregação mensal soma apenas líquidos já calculados; categoria sem atividade contribui zero (mesma regra que a composição 6015 usa para FII).
- UI/VM: rótulos `Ações brasileiras — Operações comuns` e `— Day trade`; linha de day trade só aparece quando o regime teve atividade (§48/§65), sem zero fabricado.
- Prova real (10/2026, read-only): `hasMissingRuleSet = false`, `costBasisBlockers = 0`, `equityStatus = COMPLETE`, linha COMMON com gross 12.304, resultado 6.416, **EXEMPT** (≤ R$ 20.000), taxa 15%, **imposto devido 0**, `ruleId BR-EQUITY-NORMAL` v1.0.0; **nenhuma linha day trade** (zero day trade confirmado no mês); paridade `soma das linhas de regime = soma do 4G` = 0. O ganho de R$ 6.416,00 **não** gera imposto por isenção — exatamente o ponto que não podia ser assumido.
- Testes: nova suíte `app-22g-r2-equity-regime-convergence` (6: cópia verbatim, ausência de linha day trade sem atividade, segregação de buckets com day trade, mês bloqueado sem conclusão, isolamento FII, proveniência de regra). Regressão: tax-engine 815/815, app 427/427, typecheck limpo; API mantém exatamente o conjunto pré-existente (14 arquivos / 42 testes).
- Artefato: `release/personal-pilot/Atlas_0.4.0_personal-pilot_x64-setup.exe`; backup pré-reinstall `C:\AtlasPilotBackup\post-pilot-51\atlas_local_pre_22gr2.sql` (1.035.361 bytes, SHA `B13F4DB6...A0B6670`).
- PILOT-009 `READY_FOR_USER_HOMOLOGATION` após boot verificado; PILOT-008 fecha se o blocker residual desaparecer na homologação (agora desapareceu no read model, sem regra registrada e sem duplicação).

## APP-22G-R3 - projeção do resultado canônico 4G na UI mensal (PILOT-010, 2026-11-19)

- Finding humano (PILOT-010, P2, `FISCAL / READ MODEL / UI PROJECTION`): com o engine 4G retornando ganho realizado de R$ 6.416,00, isenção aplicada e imposto R$ 0,00, a tela mostrava `Ganhos Líquidos do Mês = R$ 0,00`, ganho R$ 0,00 na linha de ações e `DARF 6015 Gerado` com badge `A Recolher` de R$ 0,00.
- Gate de API real (sessão owner válida, `GET /api/v1/fiscal/monthly/2026-10/liability`, HTTP 200, 7.956 bytes): `grossSales 12304`, `realizedResult 6416`, `taxableRealizedResult 6416`, `exemptionApplied true`, `exemptionStatus EXEMPT`, `taxableBaseBeforeLosses 0`, `taxDue "0"`, `ruleId BR-EQUITY-NORMAL`, `ruleVersion 1.0.0`, nenhuma linha DAY_TRADE, `costBasisBlockers 0`, FII `closingLoss 145.17`, mês `PARTIAL` com `MISSING_REQUIRED_WITHHOLDING` (FII inativo, sem regra de produção). A API já estava correta — o defeito era exclusivamente de projeção.
- Causa raiz (três pontos, todos de apresentação):
  1. Hero `Ganhos Líquidos do Mês` lia `categories[0].taxableBaseBeforeLossesFormatted` (base tributável = 0 por isenção) em vez do resultado realizado; e `categories[0]` era a linha FII (0), não a de ações.
  2. Tabela de regime usava `cat.grossGain || cat.taxableBaseBeforeLossesFormatted`, exibindo base 0 em vez do ganho realizado.
  3. `hasTaxDue` era `data.taxDue !== null` — um DARF de R$ 0,00 era tratado como pagável, gerando `A Recolher` e orientação de pagamento Sicalc.
- Correção (zero cálculo novo, zero regra, zero migration): `hasTaxDue` passa a exigir valor estritamente não-zero (teste decimal exato, sem float); VM expõe `exemptionApplied` e `ruleId` por categoria; hero usa o resultado realizado da linha `regime=COMMON` com subtexto `Ganho isento no mês`; tabela mostra o ganho realizado, badge `Isenta`, e linha de detalhe `Alienações no mês · Base tributável · Regra BR-EQUITY-NORMAL v1.0.0`; o zero-DARF passa a `Sem imposto a recolher` / badge `Sem DARF Devido`, sem bloco Sicalc e sem destaque de vencimento.
- Honestidade do total: quando o mês é `PARTIAL`, o card de imposto informa `Sem imposto nas categorias completas (mês parcial)` em vez de apresentar zero como total final; `null` (categoria PARTIAL) continua renderizando `—`, nunca `R$ 0,00`.
- Testes: `tests/app/app-22g-r3-canonical-tax-ui-projection.test.tsx` (9: realizado vs base independentes, zero não-pagável, positivo pagável, `null` ≠ zero, hero, linha de regime com detalhe canônico, mês `COMPLETE` sem imposto, mês de prejuízo ≠ isento, zero-DARF sem instrução de pagamento). Regressão: `test:app` 435/435; `test:tax-engine` 813/815 (as 2 falhas são asserções de ORÇAMENTO DE TEMPO de fuzz pré-existentes — 10,7s vs 10s e 70,3s vs 45s — em máquina ocupada; zero alteração em `packages/tax-engine`, nenhum invariante violado); `test:architecture` 361/363 (2 falhas pré-existentes de Fase 5 em `portfolio-contribution-insights.controller.ts` e `PortfolioOperationsSection.tsx`, arquivos não tocados); typecheck `packages/ui` e `apps/atlas-app` limpos.
- Sem regra fiscal, sem matcher, sem cost basis, sem IRRF, sem eleição, sem migrations (51) e sem alteração do 4G. Botão "Recarregar apuração": `NOT_APPLICABLE` (não existe no build e a navegação/refetch normal já é determinística).
- Artefato: `release/personal-pilot/Atlas_0.4.0_personal-pilot_x64-setup.exe` (44.131.093 bytes, SHA256 `F88E4095...08B9`, source `62aeb4c`, buildId `0.4.0+62aeb4c1fee1`; commit 94723c1 é somente teste, pós-build, sem delta de código embarcado). Stable oficial intacto (`5F65...C9898`).
- Backup pré-reinstall: `C:\AtlasPilotBackup\post-pilot-51\atlas_local_pre_22gr3_final.sql` (1.045.384 bytes, SHA `65740032...DF98D`).
- Reinstalação in-place silenciosa; first boot PASS: `/ready` 200, 51/51 `up_to_date`, `apiBundleVersion 0.4.0`.
- Paridade API/artefato reconfirmada no build instalado (sessão owner temporária, removida em seguida): `grossSales 12304`, `realizedResult 6416`, base 0, `EXEMPT`, `taxDue 0`, `BR-EQUITY-NORMAL v1.0.0`, 0 linhas day trade, FII `145.17` com `taxDue null`, 0 cost blockers, mês `PARTIAL`. Bundle empacotado contém `Ganhos Realizados no Mês`, `Ganho isento no mês`, `Sem imposto nas categorias completas`, `equity-exempt-badge` e `Sem imposto a recolher`.
- PILOT-010 `READY_FOR_USER_HOMOLOGATION`: aguarda confirmação visual humana em Fiscal -> Apuração Mensal & DARF -> 10/2026.

## APP-22H - categoria FII inativa e completude mensal (PILOT-011, 2026-11-19)

- Finding (P3): a competência 10/2026 permanecia `PARTIAL` por `MISSING_REQUIRED_WITHHOLDING` na categoria `FII`, mesmo sem nenhuma alienação de FII no mês. A categoria existia apenas para carregar o prejuízo acumulado de R$ 145,17.
- Atividade real 10/2026 (read-only): 9 compras de FII (IRIM11 ×2, SNAG11, SNCI11, SNEL11 ×2, SNFZ11 ×2, VGIP11), **zero vendas**, zero rendimentos de FII; 3 vendas de ações (SAPR4 07/10; ITSA4 e JHSF3 08/10). O saldo FII de abertura e fechamento é R$ 145,17.
- Causa raiz provada em código: `liability.ts` materializa categorias que só têm saldo de abertura (`keys = buckets ∪ openingLossByKey`) e adicionava `MISSING_REQUIRED_WITHHOLDING` de forma **incondicional** sempre que a regra declarava taxa de retenção — sem exigir evento de venda na competência. Resultado: categoria inativa virava `PARTIAL`, degradando o mês.
- Correção (sem tocar cálculo, alíquota, base, compensação, matcher, pool ou schema):
  - engine: a exigência de IRRF passa a ser *sale-scoped* (`bucket.hasSales`); venda real sem IRRF canônico continua `PARTIAL`/`taxDue null` (fail-closed preservado);
  - engine: novo sinal explícito `TaxCategoryMonthlyResult.hasActivity` (venda ou rendimento na competência), reutilizado por uma única definição de atividade (`monthly-category-activity.ts`, também usada pela composição 6015);
  - leitura mensal: status e issues do mês derivam das linhas canônicas efetivamente apresentadas (a linha de fundação de ações já substituída pelo 4G não contamina mais o mês); competência sem categoria ativa é `NO_ACTIVITY`, nunca `COMPLETE` fabricado;
  - UI: categoria inativa permanece visível (origem do saldo), com alíquota/ganho/compensação/IRRF em `—` e a legenda `Sem operações tributáveis no mês`; sem badge de isenção e sem CTA.
- Testes: `tests/tax-engine/app-22h-inactive-fii-category-status.test.ts` (14 casos: inativa com prejuízo, venda ativa sem/com IRRF, compra isolada, sem eventos, prejuízo preservado, agregação do mês, venda ativa `PARTIAL`, multi-mês sem atividade, reativação com consumo do prejuízo, sinal explícito, rendimento isolado) e `tests/app/app-22h-inactive-fii-ui.test.tsx` (4: linha inativa sem apuração fabricada, mês `COMPLETE` sem aviso de parcial, prejuízo R$ 145,17 preservado, payload legado). Regressão: app 440/440; `app-22g-r2` 6/6; `monthly-tax-liability-api` 8/8 (fixtures de fundação portadas de STOCK para FII após a canonicalização 4G); production-liability-api 8/8; tax-engine 827/829 com 2 asserções de orçamento de tempo de fuzz pré-existentes (máquina ocupada, sem alteração de engine nesses caminhos).
- Nota de ambiente: `equity-6015-composition.test.ts` falha no *setup* (FK `portfolios_user_id_fkey`, 401 e 409) de forma reprodutível nesta sessão, sem nenhuma asserção fiscal falhar (15/19 passam); os erros ocorrem em `portfolio.create`/`asset.create`, antes de qualquer código fiscal, e não são afetados por esta mudança.
- `null` (não determinado) ≠ `"0"` (zero conhecido) ≠ `NOT_APPLICABLE` (sem evento que exigisse o dado) preservados em todas as camadas. Sem regra fiscal nova, sem migration (51), sem schema change.
- PILOT-011 `READY_FOR_USER_HOMOLOGATION`: aguarda confirmação visual humana de que ações seguem corretas (R$ 6.416,00 isentos), FII mantém R$ 145,17 de prejuízo, não há falsa pendência de withholding e o mês apresenta status coerente.

## APP-23A - fundação de ingestão multi-instituição (2026-11-19)

- Nova frente de produto (não fiscal): consolidar investimentos em Nubank/NuInvest (Brasil) e Avenue (exterior). Fase de `DISCOVERY + DOMAIN FOUNDATION + IMPORT CONTRACTS + PREVIEW INFRASTRUCTURE`; **nenhum parser real, nenhum import, zero escrita no ledger**.
- Fontes oficiais mapeadas em `docs/imports/MULTI_INSTITUTION_INGESTION_FOUNDATION.md`: export manual da Área do Investidor B3 (negociações/movimentação/relatório anual; API apenas B2B, sem acesso pessoal), notas e extratos Nubank (bolsa, CDB, Tesouro, LCI/LCA, fundos; Caixinhas fora da B3) e extratos/relatórios Avenue (conta USD, ações/ETFs fracionários, dividendos, custos, ganhos de capital).
- Arquitetura: `Institution` ≠ `ImportSource` ≠ `Market`. B3 é `MARKET_INFRASTRUCTURE` — a custódia vem do campo do documento (`custodyInstitutionSource: DOCUMENT_FIELD`), nunca do emissor. Nubank e NuInvest são a **mesma** instituição (`NUBANK`, com aliases); Avenue é custódia US em USD.
- Catálogo puro em `packages/import-engine/src/institution-sources.ts`: 3 instituições canônicas, 11 fontes tipadas com status honesto (`FOUNDATION` só para B3 export + CSV canônico; `DISCOVERY_REQUIRED` para todo Nubank/Avenue; `B3_API` = `NOT_AVAILABLE_TO_PERSONAL_PILOT`), famílias de ativos e `taxStatus` (`BR_EXISTING_ENGINE`, `OUT_OF_SCOPE`, `FOREIGN_TAX_UNSUPPORTED`).
- Detector conservador `detectImportSource()` (extensão + nome + header): CSV canônico e candidato B3 (confirmação da aba continua em `detectB3XlsxLayout`); PDFs Nubank/Avenue retornam `DISCOVERY_REQUIRED` (nunca "detectado"); desconhecido → `UNSUPPORTED_FORMAT`.
- Preview foundation: `ImportPreviewRow` (data civil, fonte, instituição, conta, ativo, evento, quantidade, preço, valor, moeda, status, warnings), `buildImportPreviewSummary()` e o vocabulário de warnings (`UNKNOWN_ASSET`, `UNKNOWN_ACCOUNT`, `UNSUPPORTED_EVENT`, `MISSING_CURRENCY`, `MISSING_COST`, `POSSIBLE_DUPLICATE`, `CONFLICTING_SOURCE`).
- Provenance e dedupe entre fontes: `crossSourceMatchKey()` (chave econômica sem a fonte, decimais normalizados) + `findCrossSourceDuplicates()` que classifica o mesmo trade visto na B3 e na nota Nubank como `POSSIBLE_DUPLICATE` (valores iguais) ou `CONFLICTING_SOURCE` (divergentes), **sem merge automático**. Fingerprint SHA-256 para auditoria.
- Isolamento fiscal: `isBrazilianTaxClassificationEligible()` barra fonte estrangeira/instituição fora do Brasil; operação Avenue nunca entra em BRAZILIAN_EQUITY/FII/6015 (`FOREIGN_TAX_UNSUPPORTED`). Nenhum motor de imposto estrangeiro.
- Schema audit: **`NO_SCHEMA_CHANGE`**. Institutions/accounts/assets/transactions já cobrem custódia, moeda nativa por conta/ativo/transação, quantidades decimais (38,18) e proveniência de execução. Campos ausentes (`Account.reference`, `Account.type`, `Institution.code`, `Asset.securityIdentifier`, `IntegrationRun.fileSha256/parserVersion`) ficam documentados para APP-23B/C, quando houver layout real — nenhuma migration especulativa (51 mantidas).
- UI: hub `Importar` ganhou o card "Fontes & Instituições" com B3 (`Disponível por arquivo`), Nubank e Avenue (`Em preparação`), descrições honestas, sem botão "Conectar" e sem afirmar suporte antes de parser validado; a cópia é pinada por teste contra o catálogo autoritativo.
- Testes: `tests/import-engine/app-23a-multi-institution-foundation.test.ts` (18) e `tests/app/app-23a-institution-sources-ui.test.tsx` (4). Regressão: import-engine 293/293, app 444/444, API de importação (CSV, B3 XLSX, movimentação) 21/21 — um teste obsoleto ("movimentação não suportada", superado pela Fase 5L) foi corrigido para o contrato atual (o layout detectado vence o `sourceType` declarado e nenhum evento vira trade). Typecheck limpo em import-engine, ui, atlas-app e api.
- Sem push. Próximas fases: APP-23B (B3/Nubank) e APP-23C (Avenue) a partir de amostras reais.

## APP-23B - custódia B3/Nubank e preview cross-source (2026-11-19)

- Objetivo: preparar o caminho `arquivo B3 → custódia real (Nubank) → conta → preview`, sem parser Nubank. Nenhuma escrita no ledger; nenhuma migration.
- Inventário dos parsers B3 existentes em `docs/imports/B3_NUBANK_ADAPTER_DISCOVERY.md`: negociação (label `Instituição`, fallback `B3`), movimentação (label, sem fallback), relatório anual (label + coluna `Conta`) e CSV canônico. Todos preservam `brokerLabel`/`normalizedInstitution`; nenhum traz número de conta utilizável.
- Identidade de custódia pura (`packages/import-engine/src/custody-identity.ts`): normalização determinística (case, espaços, pontuação e sufixos societários em allow-list) e **alias exato** — sem similaridade. `NU INVESTIMENTOS S.A. - CTVM`, `NU INVEST CORRETORA DE VALORES S.A.` e `Easynvest` → `NUBANK`; `Nubankk`/`Nu Inves` → `null`.
- B3 nunca é custodiante: o fallback `B3` do parser é tratado como custódia **não informada** (`NOT_INFORMED`), nunca como instituição. Estados: `RESOLVED` / `UNRESOLVED` (label existe, não canônica, ex. XP) / `NOT_INFORMED` (+ warning `UNKNOWN_INSTITUTION`).
- Preview enriquecido (aditivo): `sourceId` = `B3_INVESTOR_EXPORT`, `sourceIssuerInstitutionCode` = `B3`, `custodySummary[]` (código, label, linhas, conta/instituição correspondentes, status) e `custodyWarnings[]`; por linha, `custodyInstitutionCode`/`custodyLabel`/`custodyStatus`. A UI do preview mostra `Origem: B3 — Área do Investidor` e `Instituição: Nubank` (ou `Instituição não identificada` + aviso para resolver antes de confirmar).
- Account resolution mantida (explícita ou determinística por instituição; `AMBIGUOUS`/`NOT_FOUND` nunca escolhem conta automaticamente). Schema audit: **`NO_SCHEMA_CHANGE`** — `Account.reference`, `Account.type`, `Institution.code` e `IntegrationRun.fileSha256/parserVersion` não são necessários para os layouts atuais (documentado).
- Dedupe cross-source reutiliza o contrato APP-23A (`crossSourceMatchKey`/`findCrossSourceDuplicates`): trade B3 + futura nota Nubank = `POSSIBLE_DUPLICATE`; valores divergentes = `CONFLICTING_SOURCE`; sem merge. A UI de agrupamento ativa quando a segunda fonte for importável (APP-23B-R1).
- Fiscal: instituição não determina classe tributária; `isBrazilianTaxClassificationEligible` continua por jurisdição/fonte (B3+NUBANK elegível; Avenue excluída). Hub: Nubank segue `Em preparação`, agora explicando que ativos negociados na B3 podem vir pelo arquivo da Área do Investidor (sem prometer cobertura total).
- Testes: `tests/import-engine/app-23b-b3-custody-identity.test.ts` (18), `tests/app/app-23b-preview-identity.test.tsx` (3) e 2 casos novos na API B3 (label Nubank preservada; arquivo sem instituição → `UNKNOWN_INSTITUTION`). Regressão: import-engine 310/310, app 447/447, API de importação 23/23; typecheck limpo. Ledger real inalterado (160 transações antes/depois).
- Sem push. Próxima fase somente com documento real: `APP-23B-R1 — NUBANK REAL DOCUMENT DISCOVERY`.

## APP-23C - fundação de ingestão internacional Avenue (2026-11-19)

- Objetivo: preparar a ingestão internacional (Avenue) sem parser real: moeda nativa, ativos estrangeiros, frações, dividendos, withholding estrangeiro, caixa, remessas, preview, dedupe e isolamento fiscal brasileiro. Nenhuma escrita no ledger, nenhuma migration.
- Contratos puros em `packages/import-engine/src/foreign-ingestion.ts`: `FOREIGN_EVENT_KINDS` (BUY/SELL/DIVIDEND/WITHHOLDING/CASH_DEPOSIT/CASH_WITHDRAWAL/FX/FEE/CORPORATE_ACTION) com mapeamento explícito ao ledger; `buildForeignPreviewRow()` preserva quantidade/preço/gross/fees/withholding/net **verbatim** e `withholdingKind: FOREIGN_WITHHOLDING`; `foreignAssetKey`/`resolveForeignAsset` exigem `exchange + ticker + currency` (nunca ticker sozinho, nunca cria ativo, ambiguidade explícita); `foreignTradeMatchKey`/`foreignDividendMatchKey` reutilizam o contrato APP-23A na moeda nativa; `ForeignFxMetadata` é opcional e nunca entra na chave.
- Gaps declarados e documentados (sem schema novo): `CASH_MODEL_GAP` (saldo USD não vira asset fictício), `FOREIGN_WITHHOLDING_PERSISTENCE_GAP` (ledger de proventos não tem campo de retenção; nunca é IRRF), `SECURITY_IDENTIFIER_GAP` (sem ISIN/CUSIP; exchange obrigatória), `FX_EVENT_GAP` (remessa BRL→USD não é trade), `CORPORATE_ACTION_GAP` (split/merger/spin-off fora de escopo).
- Isolamento fiscal: toda linha estrangeira carrega `taxStatus: FOREIGN_TAX_UNSUPPORTED`; `isBrazilianTaxClassificationEligible` é `false` para qualquer combinação Avenue; nenhum dado Avenue entra em 4G/FII/6015. Instituição não determina classe tributária.
- Moeda e precisão: USD preservado ponta a ponta; BRL convertido nunca é chave de dedupe; quantidades `0.5`/`0.123456` sem arredondamento; datas civis do documento.
- UI: card Avenue continua `Em preparação`, agora com “Extratos de investimentos em USD, dividendos e operações internacionais serão suportados por arquivo.” e “Cálculo tributário internacional ainda não disponível.”, sem botão Conectar e sem promessa de imposto. Copy do futuro preview (`FOREIGN_PREVIEW_COPY`: badge `Exterior`, nota fiscal) preparada em `@atlas/ui`.
- Testes: `tests/import-engine/app-23c-avenue-foreign-foundation.test.ts` (19: compra/venda com fração, dividendo gross/withholding/net, ETF, depósito, evento corporativo não suportado, identidade por exchange, ambiguidade, isolamento de conta, dedupe statement+confirmação, conflito, USD≠BRL, FX fora da chave, gaps) e `tests/app/app-23c-avenue-card.test.tsx` (5). Regressão: import-engine 330/330, app 452/452, API de importação 23/23; typecheck limpo. Fiscal 10/2026 revalidado no build instalado: `COMPLETE`, 6.416 isentos, FII 145,17, imposto 0; ledger real inalterado.
- Documentação: `docs/imports/AVENUE_INGESTION_DISCOVERY.md` e matriz de capacidade atualizada em `docs/imports/MULTI_INSTITUTION_INGESTION_FOUNDATION.md`.
- Sem push. Próxima fase somente com amostra real: `APP-23C_R1_AVENUE_REAL_DOCUMENT_DISCOVERY` (extrato de um mês, uma confirmação de ordem e um relatório de rendimentos).

## APP-23D - modelo universal de importação de investimentos (2026-11-19)

- Objetivo: um formato oficial do próprio Atlas (CSV/XLSX) para o usuário importar manualmente operações de instituições sem integração específica, reusando o pipeline existente (`detect → parse → normalize → preview → validate → dedupe → confirm`). Nenhum parser proprietário novo; nenhuma migration.
- Contrato canônico em `packages/import-engine/src/universal-template.ts`: `CanonicalInvestmentImportRow`, versão de layout obrigatória (`template_version = 1`, falha fechada), colunas técnicas (instituição, conta, data, evento, ativo, exchange, moeda, quantidade, preço, valor bruto, fees + opcionais), ordem de colunas irrelevante, colunas desconhecidas ignoradas e duplicadas rejeitadas.
- Segurança de dados: datas apenas civis `YYYY-MM-DD` (rejeita `01/02/2026` e `2026-02-30`); decimais estritos com ponto (rejeita `1,23`, `NaN`, `Infinity`, `1e3`); nenhum cálculo financeiro no parser (valor bruto é autoritativo); geração XLSX/CSV com abas Operacoes/Instrucoes/Listas/Exemplos, exemplos sintéticos fora da aba de dados e sem macros.
- Matriz de capacidade: compra/venda e proventos **brasileiros (BRL) sem retenção** são confirmáveis pelo ledger canônico; linhas estrangeiras (AVENUE/USD), proventos com retenção, DEPOSIT/WITHDRAWAL/FEE, FX e eventos corporativos ficam **prévia-apenas** (`UNSUPPORTED`), com mensagem "Tributação internacional não suportada". Motivo provado: a projeção fiscal classifica `STOCK` como `BRAZILIAN_EQUITY` independentemente da moeda/exchange — confirmar ação estrangeira a faria entrar no 4G/DARF; e não existe campo persistido para retenção estrangeira.
- API: `sourceType = ATLAS_UNIVERSAL_TEMPLATE` (CSV ou XLSX) no preview existente, com detecção por marcador de cabeçalho (nunca por nome de arquivo); download autenticado em `GET /api/v1/imports/template?format=xlsx|csv` (`Cache-Control: private, no-store`); resolução de conta por nome exato (ambígua → revisão, nunca a primeira); nenhuma escrita na prévia.
- UI: novo card "Modelo de importação do Atlas" em Importar (Disponível, `Baixar XLSX`/`Baixar CSV`), com aviso de que é formato do Atlas — não backup nem extrato — e que a confirmação hoje cobre operações brasileiras; B3 segue disponível por arquivo; Nubank e Avenue seguem `Em preparação`.
- Testes: `tests/import-engine/app-23d-universal-investment-template.test.ts` (24: geração, versão, BUY/SELL BR, BUY/SELL estrangeiro fracionário, dividendo com gross/withholding/net, bloqueio por retenção, isolamento BRL/USD, evento não suportado, colunas fora de ordem, vazio, decimal/data inválidos, cabeçalho duplicado/ausente, 5k linhas, imutabilidade), `tests/api/app-23d-universal-template.test.ts` (9: download CSV/XLSX real, preview, confirm BR, bloqueio estrangeiro sem escrita) e `tests/app/app-23d-template-card.test.tsx` (5). Regressão: import-engine 355/355, app 457/457, API de importação 32/32; typecheck limpo.
- Documentação: `docs/imports/ATLAS_UNIVERSAL_INVESTMENT_TEMPLATE.md`.
- Sem push. Fiscal 10/2026 revalidado no build instalado; ledger real inalterado.

## APP-23E - persistência de investimento estrangeiro com isolamento fiscal (2026-11-20)

- Objetivo: permitir compra/venda estrangeira no ledger canônico sem que ela entre em BRAZILIAN_EQUITY/4G/FII/DARF 6015. Persistência primeiro; tributação internacional continua fora de escopo.
- Causa raiz documentada em `docs/fiscal/FOREIGN_ASSET_TAX_CLASSIFICATION_BOUNDARY.md`: `resolveTaxAssetCategory` mapeia `STOCK → BRAZILIAN_EQUITY` sem consultar exchange/moeda; um AAPL (NASDAQ/USD) entraria no 4G.
- Fronteira canônica pura em `packages/domain/src/ledger/tax-jurisdiction.ts`: `BRAZIL` apenas para venues brasileiros (BVMF/B3/Bovespa normalizados); qualquer outra exchange explícita = `FOREIGN`; sem venue = `UNKNOWN` (falha fechado). Instituição/conta **nunca** decidem; moeda sozinha **nunca** decide.
- Aplicação (routing, não cálculo): `tax-jurisdiction.filter.ts` remove transações fora de `BRAZIL` antes da projeção em monthly liability (4B/4G/6015), monthly tax state, input readiness, resumo anual de rendimentos e relatório anual de posições. Nenhuma fórmula fiscal foi alterada.
- Persistência estrangeira: `canConfirmRow` libera BUY/SELL em qualquer moeda (com exchange válida e ativo canônico); `asset_type` (STOCK/ETF) é coluna opcional do Modelo do Atlas usada **somente** para criar ativo estrangeiro quando ticker+exchange+currency estão completos — sem tipo, a linha fica em revisão e nada é criado. Div idendo com retenção, proventos estrangeiros, caixa, FX e eventos corporativos seguem prévia-apenas.
- Preview/UX: badges `Exterior` e `Fiscal não suportado` em linhas não-BRL; o card do Modelo explica que compras/vendas internacionais podem ser registradas e que a tributação internacional não é suportada (importável ≠ tributável).
- Testes: `tests/import-engine/app-23e-foreign-jurisdiction.test.ts` (5: venues BR, venues estrangeiros, falha fechada para UNKNOWN, mesmo ticker em jurisdições distintas, labels), `tests/api/app-23e-foreign-persistence.test.ts` (5: BUY fracionário em USD com posição, SELL com replay nativo, idempotência na reimportação, mês fiscal inalterado, ativo canônico único) e `tests/app/app-23e-foreign-preview.test.tsx` (2). Regressão: import-engine 360/360, app 459/459, API 43/43; typecheck limpo em domain, import-engine, api, atlas-app e ui.
- Sem push. Fiscal 10/2026 e ledger real (160) revalidados no build instalado; nenhuma migração.

## APP-23F - rendimentos estrangeiros com retenção preservada (2026-11-20)

- Objetivo: registrar dividendo estrangeiro com bruto, retenção no exterior e líquido exatos, sem IRRF, sem conversão cambial e sem entrar no fiscal brasileiro.
- Lacuna provada: `Transaction.createIncome` só aceitava `amount`; o mapper de leitura descartava `taxes`. O `FOREIGN_WITHHOLDING` não tinha onde persistir.
- Solução **sem migration** (`NO_SCHEMA_CHANGE`): a coluna genérica `transactions.taxes` (já existente, utilizada em SELL para encargos) passa a carregar a retenção do rendimento na moeda do evento. `createIncome` aceita `taxes` opcional (valida não-negativo), o mapper persistente/leitura reconstrói o campo e o import preenche a partir de `withholding`. Bruto = `amount`; líquido = derivado exato (`amount − taxes`), nunca persistido inventado. `null` (não informado) ≠ `"0"` (zero conhecido) preservados.
- Validações do Modelo do Atlas: retenção negativa → `INVALID_WITHHOLDING`; retenção > bruto → `WITHHOLDING_EXCEEDS_GROSS`; `bruto − retenção ≠ líquido` → `NEEDS_REVIEW` (`NET_MISMATCH`); líquido diferente do bruto sem retenção informada → `NEEDS_REVIEW` (`UNEXPLAINED_NET_DIFFERENCE`); retenção sem `FOREIGN_WITHHOLDING` → `MISSING_WITHHOLDING_KIND`. Divergência nunca é recalculada nem sobrescrita.
- Dedupe: `findForeignDividendDuplicates` usa conta+ativo+data+bruto+moeda (fonte fora da chave) e classifica retenção divergente entre fontes como `CONFLICTING_SOURCE`; sem merge.
- Isolamento: rendimento estrangeiro não entra em monthly liability/4G/FII/6015 (filtro de jurisdição APP-23E); dividendos/JCP/FII brasileiros intactos; registro ≠ apuração.
- UI: preview mostra `Bruto · Retenção no exterior · Líquido` na moeda do evento, nunca "IRRF"; badges `Exterior`/`Fiscal não suportado`; card do Modelo atualizado. Tela de proventos já formata por moeda e agrega por moeda.
- Testes: `tests/import-engine/app-23f-foreign-income.test.ts` (13), `tests/api/app-23f-foreign-income.test.ts` (6: persistência USD gross/withholding/net, read-back, idempotência, null vs zero, mismatch sem escrita, sem efeito em posição/custo/fiscal) e `tests/app/app-23f-foreign-income-preview.test.tsx` (3). Regressão: import-engine 374/374, app 462/462, API 49/49, fiscal-api 11/11, portfolio-engine 302/302; typecheck limpo.
- Sem push. Fiscal 10/2026 e ledger real (160) revalidados no build instalado; nenhuma migração (51).

## APP-23G - caixa estrangeiro e fundação de FX (2026-11-20)

- Objetivo: representar caixa USD e movimentações (depósito, retirada, tarifa) sem ativo fictício, com saldo derivado por conta+moeda; FX permanece sem modelo de dois lados.
- Auditoria do modelo de caixa: `DEPOSIT`/`WITHDRAWAL` (`createCashMovement`) e `FEE` (`createExpense`) já existem no domínio, mas não havia saldo projetado. Adicionado saldo **derivado** em `GET /portfolios/:id/state` (`cashBalances` por conta+moeda e `cashTotalsByCurrency`), somando eventos de caixa (inflows − outflows) com `Money` decimal; dividendos não entram (evita dupla contagem). Sem snapshot/reconciliação (`CASH_SNAPSHOT_DISCOVERY_REQUIRED`).
- Import: `DEPOSIT`/`WITHDRAWAL`/`FEE` deixaram de ser prévia-apenas; são confirmáveis com conta, data, moeda e valor, sem ativo. Idempotência por impressão digital de caixa (portfólio+conta+tipo+data+valor+moeda) e detecção cross-source. Nenhuma posição, custo, rendimento ou categoria fiscal é criada; BRL e USD nunca se somam.
- FX: **bloqueado por schema** (`FX_SCHEMA_GAP`): o ledger tem uma única moeda por transação e nenhum campo para o segundo lado. `FX` continua `UNSUPPORTED` na prévia; proposta mínima (`fx_events` com from/to currency+amount, rate, fee, provenance) documentada em `docs/imports/FOREIGN_CASH_FX_FOUNDATION.md`, sem migração.
- UI: linha de caixa mostra `Movimentação de caixa · sem apuração tributária nesta etapa`; card do Modelo explica depósitos/retiradas/tarifas e que câmbio permanece em prévia.
- Testes: `tests/import-engine/app-23g-foreign-cash.test.ts` (11), `tests/api/app-23g-foreign-cash.test.ts` (7: depósito USD, retirada/tarifa reduzindo saldo, idempotência, BRL≠USD, mês fiscal intacto, caixa≠rendimento/ativo, FX sem escrita) e `tests/app/app-23g-cash-preview.test.tsx` (2). Regressão: import-engine 385/385, app 464/464, API 56/56; typecheck limpo.
- Sem push. Fiscal 10/2026 e ledger real (160) revalidados no build instalado; 51 migrations.

