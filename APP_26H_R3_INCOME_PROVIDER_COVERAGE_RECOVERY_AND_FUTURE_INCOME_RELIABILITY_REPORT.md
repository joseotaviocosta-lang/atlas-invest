# APP-26H-R3 — Income Provider Coverage Recovery & Future Income Reliability

## A. Sumário executivo
Fundação de cobertura de proventos validada: modelo puro de status/matching/dedupe, endpoint `GET income/coverage`, painel desktop e folha XLSX "Cobertura de Proventos" (13ª). Cobertura externa real medida: **206 observações BRAPI em apenas 3 tickers** (HGLG11/MXRF11/PETR4) de 39 ativos BRL no escopo — gaps explícitos por ativo (4 NONE: B3SA3/MRFG3/PRIO3/ROXO34). Nenhuma escrita, nenhuma chamada autenticada; pagos canônicos invariantes (2025 R$ 6.093,91 · 2026 R$ 15.944,35 · histórico R$ 22.038,26).

## B. Autorização
`APP_26H_R3_INDEPENDENT_INCOME_COVERAGE_DEVELOPMENT_AUTHORIZED_BY_OWNER` + pesquisa documental pública. Sem autorização de escrita financeira/assistida/schema/mercado; gates preservados.

## C. Baseline
Owner schema **67** (pós R1-B): 193/291/206/11, mercado 52449/110, FESA4 600, taxonomia aplicada (SNAG/SNFZ FIAGRO, SNID FI_INFRA, SNEL FII), 35 pendências BRAPI preservadas.

## D/E. Arquitetura atual e providers existentes
Observações append-only (`income_event_observations`, fingerprint único por portfólio) + sync runs (somente DRY_RUN até aqui: fetched 206, matched 0, conflicts históricos) + workflow assistido (migration 66 aplicada, guard bloqueado por env). Fontes: arquivos B3/XP/Avenue (canônicos), provider comercial BRAPI (observações). B3-integration (cliente autenticado) existe no repo e **não** foi exercitada.

## F/G/H/I. Cobertura, estados, proveniência, gross/net
Matriz por ativo (BRL 39): 35 com pago canônico, 3 com provider, 0 completos autoritativos, 35 parciais, 4 sem cobertura. USD (7): 1 com pago, 0 provider, 6 sem cobertura. Estados: PAID_CONFIRMED só com evidência (match EXACT/STRONG a evento RECEIVED corrobora); futuro=ANNOUNCED/ELIGIBLE_FUTURE; passado sem evidência=PAST_DUE_UNCONFIRMED (116 observações históricas não corroboradas — contagem de observações, não de eventos econômicos únicos). Gross/net: observações BRAPI classificadas UNKNOWN/GROSS com cautela; nenhuma conversão gross→net.

## J/K/L/M/N. Matching, dedupe, futuros, past-due, conflitos
Matching determinístico por campos (assetId obrigatório p/ STRONG+; ticker-only máx WEAK). Dedupe por identidade econômica/providerEventId — **limitação medida**: observações históricas multi-run não colapsam (duplicatesAvoided=0 hoje) porque campos variam entre runs; matching por evento trata a corroboração. Conflitos atuais: 0 após corroboração.

## O/P/Q. B3, BRAPI, outros
BRAPI dividendos (doc oficial): rotas v2 `/stocks/dividends` e `/fii/dividends` com data-com/ex/paymentDate/rate/label; **403 FEATURE_NOT_AVAILABLE no Gratuito** nas rotas v2 (exemplos oficiais). Yahoo: sem API oficial — não recomendado. B3 oficial permanece a fonte canônica via arquivos já importados.

## R/S/T. BRL, USD, FIAGRO/FI-Infra
Segregação BRL/USD preservada (linhas USD nunca somadas). Taxonomia aplicada consumida na matriz (SNAG/SNFZ FIAGRO, SNID FI_INFRA) sem alterar tipos de rendimento — diferença R$ 6,26 (tipo≠classe) preservada.

## U/V. Métricas e cobertura temporal
Mensal TTM: Jan-Out/2026 PARTIAL, Nov-Dez INSUFFICIENT_DATA (sem zeros fabricados). Futuros observados: 59 observações classificadas futuras (bruto, pré-dedupe multi-run — limitação explícita).

## W/X. Workflow assistido e scratch
Guard preservado (403 de mercado verificado; assisted sem env continua bloqueado — suítes existentes verdes). Validações sintéticas do modelo (status/matching/dedupe/matriz/gates) em testes unitários; fixtures H04-A/H07-A intocadas.

## Y/Z/AA. UI, XLSX, segurança
Painel "Cobertura de proventos por fonte" com denominadores e gaps; XLSX 13 folhas (download real + parse-back: resumo 35/39, futuros 59, past-due 116). Gate DATABASE_URL explícito no launcher piloto (recusa boot em DB divergente — testado) e paridade Prisma Client testada (delegate do modelo novo presente no client gerado; runtime do candidato atualizado).

## AB. DATABASE_URL gate
`ATLAS_EXPECTED_DATABASE` validado no `start-api-pilot.cjs` antes de carregar o bundle (exit 1 em atlas_dev simulado).

## AC. Prisma parity
Teste de paridade lê o client gerado e confirma delegates (`assetTaxonomyClassificationRecord`, `incomeEventObservationRecord`); candidato traz client atualizado embutido.

## AD/AE. Regressões e matriz H301-H380
Suítes: cobertura/taxonomia/econômico verdes, ingestão/analytics verdes, typechecks PASS, bundle guard PASS, diff-check PASS. NOT_PROVEN: dedupe multi-run efetivo em dados reais, executor B3 autenticado, cobertura USD por provider, rotas v2 no plano local (403 esperado no Gratuito — não executado).

## AF/AG. Preservação e candidato
Owner intacto (193/291/206/11, mercado 52449/110, FESA4 600, taxonomia aplicada, 35 pendências). Candidato: `release/app-26h-r3-owner-candidate/Atlas-Income-Coverage-Preview.exe` (hash no manifesto).

## AH/AI. Plano R3-R1 (não executado) e readiness 26I
Provider BRAPI (se o plano permitir dividends; Gratuito→403 nas v2), escopo 39 BRL priorizando abertos, batch=1, teto proposto 60 HTTP, breaker/Retry-After, escrita só em observations/sync_runs via serviço canônico, recibo completo — autorização provider-specific nova. **APP-26I: READY_WITH_LIMITATIONS** (gaps explícitos, sem false-PAID; cobertura externa real baixa).

## AJ/AK. Limitações e roadmap
Dedupe multi-run, USD sem provider, plano BRAPI, B3 autenticado não exercitado. Próximas: R3-R1 (recuperação real, se autorizada), 26I (projeções sobre fatos anunciados separados), 26J/K/L — nenhuma iniciada.

## AL. Classificação final
`APP_26H_R3_INCOME_COVERAGE_FOUNDATION_VALIDATED` · `APP_26H_R3_FUTURE_INCOME_EVENT_MODEL_VALIDATED` · `APP_26H_R3_PAID_VS_ANNOUNCED_SEPARATION_VALIDATED` · `APP_26H_R3_PROVIDER_COVERAGE_RECONCILED` · `APP_26H_R3_ASSISTED_WRITE_REMAINS_BLOCKED` · `APP_26H_R3_REAL_PROVIDER_RECOVERY_READY_FOR_EXPLICIT_OWNER_AUTHORIZATION` · `APP_26H_R3_READY_FOR_OWNER_INSPECTION` · `APP_26H_R3_TECHNICALLY_VALIDATED_WITH_DOCUMENTED_LIMITATIONS`. `OWNER_HUMAN_ACCEPTANCE=PENDING`.

## Required Answers (1-70)
1. 39 BRL + 7 USD no escopo de cobertura. 2. BRL 35; USD 1. 3. BRL 3 tickers (206 obs). 4. 0 completos autoritativos. 5. 35 PARCIAL (BRL). 6. BRL 4 NONE; USD 6 NONE. 7. 59 observações futuras classificadas (bruto). 8. 116 past-due não corroborados (observações). 9. 0 conflitos após corroboração. 10. 0 evitadas hoje (limitação multi-run). 11. BRAPI observações + arquivos B3/XP/Avenue. 12. B3 (arquivos). 13. BRAPI sim (token); B3 arquivos não. 14. BRAPI/B3 BRL. 15. Nenhum atual p/ USD. 16-18. BRAPI (FII via rota própria; FIAGRO/FI-Infra como FII/fundos — sem campo nativo). 19. BRAPI v2 lista futuros por paymentDate. 20. Parcial (rate por ação; natureza UNKNOWN). 21. Não no modelo novo. 22. Bloqueado por desenho (paidEvidence/match). 23. ANNOUNCED/ELIGIBLE_FUTURE. 24. PAST_DUE_UNCONFIRMED. 25. CANCELLED explícito. 26. Campos determinísticos (asset+tipo+datas+valores). 27. Identidade econômica/providerEventId. 28. assetId+tipo+datas+valor+moeda (canônica: identityKey existente). 29. BRL 36 sem cobertura completa. 30. Sem provider; plano; USD sem fonte. 31. Jan-Out PARTIAL, Nov-Dez insuficiente. 32. TTM parcial rotulado. 33. Sim. 34. Sim. 35-37. FIAGRO/FIAGRO/FI_INFRA aplicados. 38. Sim 600. 39. Sim null. 40-42. Sim invariantes. 43-45. Sim. 46-51. Não (zero escritas/chamadas). 52. Sim. 53. Sim (gate testado). 54. Sim (bloqueio testado). 55. Sim. 56. Sim. 57. Nenhum FAIL. 58. Dedupe multi-run, B3 autenticado, USD provider. 59-60. Candidato no manifesto. 61. BRAPI (se plano permitir) ou B3 arquivos. 62. 39 BRL. 63. 60 HTTP proposto. 64. Nenhum dentro da cota (sem contratação). 65. Quota/concorrência do plano. 66. Somente observations/sync_runs. 67. Provider-specific nova. 68. READY_WITH_LIMITATIONS. 69. Cobertura externa baixa; USD sem fonte; dedupe multi-run. 70. Classe A com limitações (acima).
