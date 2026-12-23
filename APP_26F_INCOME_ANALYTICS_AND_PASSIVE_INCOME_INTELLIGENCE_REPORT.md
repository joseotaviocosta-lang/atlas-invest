# APP-26F — Income Analytics & Passive Income Intelligence

## A. Classificação final
`APP_26F_ENTRY_BLOCKED_BY_PENDING_OWNER_HOMOLOGATION` — gate de entrada (§2) não satisfeito. **Nenhuma implementação foi iniciada.** `OWNER_HUMAN_ACCEPTANCE=PENDING` preservado.

## B. Gate de entrada
Documentação reconciliada (relatórios 26E/HV01-final closure, R2, R1, 26E, 26D-R2-HV01 + checklist H01–H08 + artefatos de encerramento). Verificação material em 21/12/2026:
- Inspeção visual da Visão geral pelo proprietário: satisfatória (registrada; não comprova operações pessoais).
- **Não existe manifestação posterior explícita** de aceitação funcional: nenhum artefato posterior ao checkpoint registra execução pessoal.
- Scratch ao vivo: H04-A (TESTFII11, R$ 100) e H07-A (TESTSTK3) seguem **sem decisão** (`applicationStatus=null`, `latestDecision=null`); em `income_candidate_decisions` da carteira de homologação existem apenas os 2 smokes técnicos da APP-26E (18/12). Portanto as operações pessoais continuam pendentes.
- Consequência mandatória da spec (§2): preservar resultados técnicos, não repetir os 60 testes W, não recriar candidatos/fixtures, não executar ações em nome do proprietário, apresentar somente as operações pendentes e **STOP**.

## C. Baseline
Owner `atlas_local`@5434 cluster `7705050434893272804`: 193/291/65/206/11, FESA4 600 — idêntico ao baseline histórico (capturado somente-leitura; detalhes em `hv-logs/app-26f-baseline-before.json`). Instalador estável 0.4.0 confere (44.117.123 bytes, SHA-256 `5F65368A…`). Nenhuma alteração legítima posterior detectada.

## D–Z. Demais seções
Não aplicáveis nesta sessão: arquitetura, contratos, qualidade, média, evolução, ranking, composição, concentração, yields, metas, calendário, moedas, cache, exportação, experiência desktop, testes IA/Tauri, empacotamento — **não implementados** por bloqueio de gate. Os artefatos analíticos (§33) não foram gerados porque produzi-los implicaria fabricar evidência de trabalho não executado; constam apenas `entry-gate.json`, `baseline-before.json` e este relatório.

## Respostas obrigatórias (resumo honesto)
1. **Não** — homologação formal anterior continua PENDING (H04/H07/H08 do proprietário).
2. Não (subaba Análises não implementada).
3. Sim, permanece um único motor (nada foi alterado).
4–6. N/A (não implementado; reconciliações da 26E preservadas).
7–11. N/A.
12–14. N/A (nenhum indicador novo calculado).
15. Sim, FESA4 preservado (nenhuma escrita).
16. Sim (nenhuma alteração).
17. N/A. 18–20. N/A (calendário atual da 26E permanece como está).
21. Sim (nada incorporado).
22–23. N/A.
24–25. N/A (sem mudanças de cache nesta fase).
26. Sim (verificado no gate; nenhum processo residual).
27. Não (bundle inalterado).
28. N/A. 29. **Sim** (baseline idêntico). 30. **Sim**.
31. Não. 32. Não. 33. Não.
34. Sim — todos os testes IA01–IA40 e W novos permanecem NOT_PROVEN/NOT_EXECUTED (fase não iniciada).
35. Sim — o blocker é o gate de homologação pendente (não material/financeiro).
36. Não há candidato APP-26F. Vigente: `release/app-26e-hv01-r2-owner-candidate/Atlas-Proventos-HV01-R2.exe`.
37. Nenhum indicador analítico novo disponível.
38. Todos (não implementado).
39. Não — pronta apenas a **retomada** após homologação.
40. Sim, APP-26F permanece não implementada (somente o gate foi avaliado).

## Operações pessoais ainda pendentes (para destravar)
1. Histórico (Owner): filtrar PETR4, conferir totalizadores, exportar XLSX e abri-lo.
2. Revisão (Owner): PETR4 → detalhe → Escape; confirmar somente-leitura.
3. Scratch H04-A: TESTFII11 aplicar → esperado **R$ 155,00 → R$ 255,00**.
4. Scratch H07-A: TESTSTK3 rejeitar → impacto zero.
5. Aceitação geral (H08) + dívida de nomenclatura dos segmentos, se aceita.

## Próxima etapa
Com a manifestação explícita e H04/H07 reconciliados (155→255; REJECTED sem impacto), retomar esta fase a partir da arquitetura/contratos (§§4–33) com prompt próprio de implementação. Código, fixtures e worktree permanecem como estão.

STOP.

---

## INDEPENDENT READ-ONLY DEVELOPMENT AUTHORIZATION AND IMPLEMENTATION

### A. Autorização expressa e superação do gate anterior
O proprietário formalizou a **Opção B — Liberação independente da APP-26F**: desenvolvimento somente-leitura autorizado independentemente da homologação pessoal pendente de H04-A/H07-A/H08. O bloqueio anterior (APP_26F_ENTRY_BLOCKED_BY_PENDING_OWNER_HOMOLOGATION) fica preservado no histórico acima e é superado por APP_26F_INDEPENDENT_READ_ONLY_ANALYTICS_DEVELOPMENT_AUTHORIZED_BY_OWNER. Isso não executa H04/H07, não fabrica aprovação humana, não homologa 26D-R2/26E e não autoriza escrita real, migration 66 ou substituição da estável.

### B. Estados preservados
APP-26D-R2 TECHNICALLY_VALIDATED (aceitação Owner PENDING) · APP-26E TECHNICALLY_VALIDATED (inspeção visual SATISFACTORY; aceitação PENDING) · APP-26F Development GRANTED/Read-Only AUTHORIZED · Owner Assisted Write NOT_GRANTED · Migration 66 NOT_GRANTED · AUTO_WRITE DISABLED · Stable Replacement NOT_AUTHORIZED. Nenhum HUMAN_VALIDATED emitido.

### C. Baseline inicial
Owner atlas_local@5434 cluster 7705050434893272804, schema 65: 193/291/65/206/11, FESA4 600 — somente leitura, idêntico ao baseline-before do gate (artefatos app-26f-baseline-*.json).

### D. Arquitetura existente e decisões
Motor analítico puro em @atlas/income-engine (analytics.ts) sobre a projeção canônica existente; contratos via GetCanonicalIncomeUseCase.getAnalytics (presets resolvidos no servidor); endpoints somente-leitura sob /income/analytics/*; exportação via builder existente no import-engine (exceljs já presente). Nenhum segundo motor; frontend só formata/escala visualmente. Schema 65 sem migration; scratch intocado (fixtures preservadas).

### E. Serviços analíticos implementados
buildIncomeAnalytics: KPIs (total/média/best-month/contagens/TTM fixo), séries mensal+cumulativa+anual com qualidade por mês (coverage.ts reutilizado), ranking por ativo, composição por tipo e por classe canônica (Asset.type), concentração (Top1/3/5/10, 50/80%, HHI), regularidade observada, calendário anual canônico, detalhe por ativo, metas server-computed.

### F. Contratos financeiros
Valores monetários como strings decimais exatas (Money/Quantity); participações 4dp HALF_UP; HHI/progresso 2dp; denominador zero -> null. Períodos: preset ou custom civil validado (from<=to, <=240 meses); moeda explícita por requisição.

### G. Indicadores disponíveis e indisponíveis
Disponíveis ao vivo (2026): total recebido, média registrada (denominador explícito), maior mês observado, ranking, composição, concentração, regularidade, calendário, metas. Indisponíveis fail-closed: Yield on Cost (correspondência econômica não comprovada nesta projeção; custo FESA4/desconhecido nunca vira base), Dividend Yield de mercado e por unidade (sem cotação canônica/unidade comprovadas em conjunto; nenhuma consulta externa executada).

### H. Qualidade e cobertura
COMPLETE só com prova de cobertura integral do mês; PARTIAL com observação; INSUFFICIENT_DATA sem evidência. Média completa exige todos os meses COMPLETE; registrada usa só meses com cobertura observada e é rotulada como não-projeção. Comparação anual exige dois anos completos — 2025/2026 PARTIAL -> COMPARISON_NOT_AVAILABLE com texto explícito.

### I. Integração desktop
Quinta subaba Análises entre Histórico e Revisão; filtros de período/moeda; gráficos mensal/acumulado (tabela alternativa), ranking clicável com modal e salto para o Histórico filtrado, metas editáveis, calendário clicável, exportação. Ajuste de nomenclatura da Revisão: chips agrupados (Estado operacional vs Classificação temporal) + tooltip + nota de sobreposição, sem alterar conjuntos/contadores.

### J. Exportação
GET analytics/export.xlsx (Resumo, Evolução mensal, Evolução anual, Ranking, Composição, Regularidade, Calendário, Qualidade) respeitando filtros; validada por parse-back e download real na janela Tauri.

### K. Segurança e isolamento
Endpoints sob o principal autenticado (isolamento por carteira herdado); somente leitura; nenhum provider call; guard de escrita intacto; segredos: scan dos artefatos da fase = 0 matches.

### L. Matriz A01-A40
Engine: 15 testes cobrindo IA01-IA40 agrupados (totais/reconciliação, cobertura, médias, anual não comparável, cumulativo exato, ranking, composição/classe/não-classificado, concentração/HHI, YoC válido sintético + fail-closed, DY indisponível, FESA4-like custo desconhecido, denominador zero, BRL/USD, vazio, calendário futuro/vencido/sem-data, metas+simulação, regularidade, precisão Decimal). Export parse-back 1/1. Ver regression-results.json.

### M. Matriz F01-F30
Executada na janela Tauri real via CDP (hv26f-cdp-f): navegação 5 subabas, Ctrl+6, presets, gráficos, ranking+busca, detalhe de ativo, salto ao Histórico, metas, calendário, exportação, 1440 sem overflow, restart com KPIs idênticos (owner+scratch). Ordenação do ranking não alternada (NOT_PROVEN registrado). Screenshots em hv-logs/app-26f-screenshots/.

### N. Regressões
26B foundation 8/8, coverage R2 4/4, history totals 3/3, analytics engine 15/15, export 1/1, web 26C 4/4, architecture 7/7, desktop suites 34/34, typechecks (app/api/import/income) PASS, bundle guard PASS, git diff --check (escopo) PASS.

### O. Evidências visuais
hv-logs/app-26f-screenshots/: overview 1280, last12, mensal, anual, ranking SNAG, detalhe SNAG11, salto ao histórico, metas, calendário Dez, 1440, restart owner/scratch.

### P. Reconciliação financeira
2025 R$ 6.093,91 (57) + 2026 R$ 15.944,35 (209) = R$ 22.038,26 (266); ranking e ambas as composições somam o universo; cumulativo final = total; calendário Dez/2026 futuro 134.81 / não confirmado 210.72 (referência 19/12). Referências históricas reproduzidas pela API com referenceDate; sem hardcode.

### Q. Preservação Owner
Contagens/hashes idênticos início/fim (193/291/65/206/11, FESA4 600); zero migrations/decisões/provider calls; somente leitura.

### R. Preservação scratch
Fixtures H04-A/H07-A intactas (decisão nula reconferida); nenhum consumo nesta fase; identidade positiva e schema 66 inalterados.

### S. Preservação da instalação estável
Instalador 0.4.0 confere (44.117.123 bytes, 5F65368A...). Nenhum atalho/executável oficial alterado.

### T. Aplicativo candidato
Owner: release/app-26f-owner-candidate/Atlas-Income-Analytics-Preview.exe (SHA-256 no candidate-manifest). Scratch: release/app-26f-scratch-candidate/Abrir-Atlas-Scratch.cmd. Candidatos anteriores preservados.

### U. Limitações e dívidas
DY/YoC indisponíveis por bases não comprovadas (documentado); bruto/imposto não discriminados nas fontes; cobertura provider 3/47; download XLSX sem diálogo no WebView2; ordenação do ranking não alternada na validação F (NOT_PROVEN).

### V. Classificação final
APP_26F_INDEPENDENT_READ_ONLY_ANALYTICS_DEVELOPMENT_AUTHORIZED_BY_OWNER, APP_26F_INCOME_ANALYTICS_IMPLEMENTED, APP_26F_PASSIVE_INCOME_INTELLIGENCE_TECHNICALLY_VALIDATED, APP_26F_DESKTOP_CANDIDATE_READY_FOR_OWNER_INSPECTION, APP_26F_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS. OWNER_HUMAN_ACCEPTANCE=PENDING (26D-R2/26E/26F). Nenhum HUMAN_VALIDATED emitido.

### W. Próxima etapa recomendada
Inspeção pessoal da subaba Análises pelo proprietário; depois, com prompt próprio: APP-26F-HV01 (homologação da analytics) e, separadamente, retomada das operações pessoais H04-A/H07-A da 26E.

STOP.

---

## APP-26F-HV01-R1 — Financial Semantics & Desktop UX Refinement

### A. Classificação final
APP_26F_HV01_R1_FINANCIAL_SEMANTICS_CORRECTED · APP_26F_HV01_R1_ANALYTICS_DESKTOP_UX_REFINEMENT_COMPLETE · APP_26F_HV01_R1_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS · APP_26F_HV01_R1_READY_FOR_OWNER_VISUAL_AND_FUNCTIONAL_INSPECTION · APP_26G_ECONOMIC_INTEGRATION_DISCOVERY_AVAILABLE. Aceitação humana segue PENDING em todas as frentes.

### B. Autorização e limites
Autorização independente somente-leitura preservada (Opção B). Sem escrita Owner, sem migration, sem provider, sem commit/push, sem consumo de H04-A/H07-A, sem nova fase automática.

### C. Baseline
Owner 193/291/65/206/11 FESA4 600 início=fim (somente leitura); HEAD 053f6749efdc; worktree preexistente preservado; instalador estável confere.

### D. Diagnóstico das capturas
Achados classificados em hv-logs/app-26f-hv01-r1-findings.json (F01 limitação semântica, F02/F03/F04/F07/F08/F10 UX, F05 classificação requer evidência, F06 comportamento esperado, F09 limitação semântica, F11 CONFIRMED_BUG do calendário, F12 limitação).

### E. Inventário de achados
Ver findings.json: causa do zero enganoso localizada na serialização/apresentação do calendário analítico (agregação de ausência como soma 0 sem distinguir qualidade), não no formatador global.

### F. Correção das médias
Motor: TTM COMPLETE -> total/12; PARTIAL -> total/meses cobertos com monthlyAverageKind + denominador explícitos; INSUFFICIENT -> null. Média do período idem. Card TTM exibe "média registrada ... (10 de 12 meses com registros)" e nunca média convencional sob cobertura parcial.

### G. Cobertura e qualidade
Semântica fail-closed preservada e aplicada a calendário/anual (null), gráfico mensal (hachura), acumulado (pontos tracejados), heatmap (5 estados), metas. Gate: INCOME_ANALYTICS_COVERAGE_SEMANTICS_CONSISTENT.

### H. Gráficos
Mensal profissional com eixo R$, grade, hachura, ponto parcial, inspector focável e tabela; linha acumulada com lacunas sinalizadas; anual com barras e percentChange somente quando comparável (hoje: indisponível, sem crescimento artificial).

### I. Cards
Hints encurtados com fórmulas completas em tooltip; ativos pagadores rotulado como observados; hierarquia/alturas consistentes no grid existente.

### J. Ranking
Barras horizontais + alternância tabela/gráfico/ambos, Top 5/10/20/Todos, busca, filtro por classe, ordenação (alternância exercitada: por quantidade JHSF3 primeiro), colunas meses/média registrada/situação de posição via replay canônico. Denominador da participação inalterado.

### K. Auditoria de classificação
SNAG11: nome canônico "Suno Agro Fiagro" sugere FIAGRO, mas AssetType não possui FIAGRO e não há metadado autoritativo local -> ASSET_CLASSIFICATION_REQUIRES_AUTHORITATIVE_SOURCE + CANONICAL_ASSET_TAXONOMY_REFINEMENT_REQUIRED; nenhuma reclassificação persistida/hardcoded. SNEL11 consistente com FII pelo nome canônico. Matriz por ativo no artefato.

### L. Reconciliação cruzada dos R$ 6,26
Matriz classe×tipo 2026: FII/FII_INCOME 11908.54 (159); STOCK: DIVIDEND 1581.09 (23), FII_INCOME 6.26 (3 eventos B3: IRBR3 0.55 em 17/04, PETR4 2.55 em 20/05 e 3.16 em 22/06), JCP 2448.46 (24). Ambas as dimensões somam 15944.35 — diferença legítima de dimensões, nenhum erro.

### M. Composição
Barras proporcionais + valores/percentuais/contagens por tipo e por classe; reconciliação exata com o total do universo.

### N. Concentração
Top1 12,99% · Top3 32,48% · Top5 48,93% · Top10 70,73% · 50% em 6 ativos · 80% em 14 · HHI 656,69 (formatação pt-BR por string, sem alterar o valor). Sem recomendação/classificação de risco.

### O. Heatmap
Mapa mensal ativo×mês com 5 estados distintos (símbolo+cor+texto), clique abre detalhe (valor/contagem/cobertura + salto ao Histórico), busca/classe/mostrar-todos; intervalos preservados em detalhe recolhível.

### P. Metas
Progresso indicativo (âmbar, barra limitada a 100% com número íntegro) sob base registrada; comprovado só com cobertura completa. Validações: meta <=0 ou taxa negativa -> HTTP 400; taxa zero -> sem patrimônio teórico (INVALID_HYPOTHETICAL_RATE); simulação Decimal no servidor (ex.: 2000/mês a 6% = 400000.00).

### Q. Calendário
"Calendário de proventos", grade 12 meses com alturas consistentes, recebido null -> "Dados insuficientes" (Nov/Dez-2026), futuros/não confirmados separados, sem-data em bloco próprio, candidatos fora.

### R. Auditoria transversal dos zeros
Revisados Visão geral (já correto), Agenda, Histórico (buckets com contagem explícita), Análises (mensal/acumulado/anual/ranking/detalhe/heatmap/metas/calendário), exportações (null em branco). Padrões null??0 não encontrados fora do contrato do calendário, corrigido na camada responsável (engine+apresentação).

### S. Bases econômicas para APP-26G
Matriz indicador×numerador×denominador×fonte×limitação×prontidão em economic-bases-discovery.json: YoC REQUIRES_HISTORICAL_REPLAY; renda/patrimônio REQUIRES_MARKET_DATA; DY por unidade REQUIRES_CORPORATE_ACTION_RECONCILIATION. Nenhum indicador novo implementado; indisponibilidade honesta preservada.

### T. Exportação
XLSX analítico atualizado (denominadores TTM, heatmap, nulos em branco); parse-back e download real na janela Tauri validados; reconcilia com a API.

### U. Testes financeiros
Grupos A-E executados (engine 17/17 com as novas semânticas, export 1/1, regressões focais verdes). Ver test-matrix.json.

### V. Testes funcionais
CDP na janela Tauri real do novo candidato: presets, inspector mensal, acumulado, anual sem crescimento inventado, ranking (busca/classe/ordenação/gráfico), heatmap+detalhe, metas parciais, calendário Nov/Dez sem zero comprovado, clareza de segmentos, exportação, 1440 sem overflow, restart.

### W. Validação desktop
Screenshots em hv-logs/app-26f-hv01-r1-screenshots/ correspondentes ao executável entregue (1280/1440, restart).

### X. Regressões
Foundation/coverage/totals/web26C/arquitetura/desktop suites verdes; typechecks PASS; bundle guard PASS; git diff --check (escopo) PASS. Duas expectativas de labels atualizadas para as frases vigentes da R2.

### Y. Segurança
Guard scratch intacto; Owner somente-leitura; endpoints analíticos com isolamento por principal; nenhum segredo nos artefatos (scan=0).

### Z. Preservação Owner
193/291/65/206/11 e hashes idênticos início/fim; FESA4 600; zero decisões/migrations/provider calls.

### AA. Preservação scratch
Schema 66; H04-A/H07-A não consumidas (decisão nula reconferida); nenhuma escrita scratch nesta fase.

### AB. Preservação da instalação oficial
Instalador 0.4.0 confere (44.117.123 bytes, 5F65368A...); candidatos anteriores preservados.

### AC. Bundle
Novo bundle C1A02DB9... com rotas analytics verificadas ao vivo (200/400 conforme o caso); runtime oficial via start-api-pilot/bundle.cjs.

### AD. Executáveis candidatos
Owner: release/app-26f-hv01-r1-owner-candidate/Atlas-Income-Analytics-HV01-R1.exe. Scratch: release/app-26f-hv01-r1-scratch-candidate/Abrir-Atlas-Scratch.cmd. Hashes/tamanhos no candidate-manifest.

### AE. Limitações
DY/YoC indisponíveis (bases não comprovadas); classificação FIAGRO sem fonte autoritativa local; download XLSX direto para Downloads (sem diálogo no WebView2); cobertura provider 3/47.

### AF. Dívidas técnicas
INCOME_REVIEW_SEGMENT_TEMPORAL_DIMENSION_LABEL_CLARITY mitigada na apresentação (não removida do backlog conceitual); CANONICAL_ASSET_TAXONOMY_REFINEMENT_REQUIRED registrada para a 26G.

### AG. Respostas obrigatórias (1-70)
1 SIM. 2 SIM (PENDING preservado). 3 SIM. 4 SIM (TTM /12 sob PARTIAL era inadequado). 5 SIM (engine+UI). 6 SIM (denominador explícito). 7 SIM. 8 SIM (COMPLETE+0). 9 SIM. 10 SIM (eixo/hachura/inspector/anos/acumulado nos moldes da Visão geral). 11 SIM. 12 SIM (tracejado sem interpolar). 13 SIM. 14 SIM (indisponível sem completude dupla). 15 SIM. 16 SIM (exercitada: count->JHSF3). 17 SIM (denominador do universo). 18 SIM (replay). 19 SIM investigado. 20 SIM independente. 21 NÃO comprovado localmente (sem fonte autoritativa; taxonomia sem FIAGRO). 22 SIM (futura). 23 SIM (3 eventos B3 identificados). 24 SIM (ambas 15944.35). 25 SIM. 26 SIM (656,69). 27 SIM. 28 SIM (5 estados). 29 SIM. 30 SIM (indicativo âmbar). 31 SIM (número íntegro; barra limitada). 32 SIM (servidor Decimal). 33 SIM (400 + mensagens). 34 SIM (renomeado Calendário de proventos, grade 12 meses). 35 SIM. 36 SIM. 37 SIM. 38 SIM. 39 SIM. 40 SIM. 41 SIM (parse-back). 42 SIM (janela real). 43 SIM. 44 REQUIRES_HISTORICAL_REPLAY. 45 REQUIRES_MARKET_DATA. 46 REQUIRES_CORPORATE_ACTION_RECONCILIATION. 47 SIM (null, nunca base inventada). 48 SIM. 49 SIM (CDP Tauri real). 50 SIM (candidatos HV01-R1 exercitados). 51 SIM (bundle C1A02DB9 ao vivo). 52 SIM (A-E classificados). 53 NÃO (nenhum NOT_PROVEN remanescente nos itens executados; ordenação exercitada). 54 NÃO. 55-59 SIM (193/291/65/206/11). 60 SIM. 61 SIM intactas. 62 SIM. 63 NÃO. 64 NÃO. 65 SIM intacto. 66 NÃO. 67 SIM. 68 SIM (discovery disponível, sem implementar). 69 Bases econômicas (seção S). 70 NÃO executados.

### AH. Próxima fase recomendada
Inspeção pessoal da subaba Análises refinada. Depois, com prompts próprios: APP-26F-HV01 (homologação da analytics) e APP-26G (bases econômicas/cobertura). Nada iniciado automaticamente.

STOP.
