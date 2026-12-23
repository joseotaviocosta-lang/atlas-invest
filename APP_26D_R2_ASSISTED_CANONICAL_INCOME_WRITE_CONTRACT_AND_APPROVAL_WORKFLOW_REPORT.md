# APP-26D-R2 — Assisted Canonical Income Write Contract & Approval Workflow

> PUSH: `NOT_EXECUTED` · `OWNER_ASSISTED_WRITE_AUTHORIZATION=NOT_GRANTED` · `OWNER_FINANCIAL_WRITE=NOT_EXECUTED` · `AUTO_WRITE=DISABLED`

## A. Executive Summary
Contrato completo de revisão/aprovação assistida implementado e provado em scratch: domínio de candidatos + classificação temporal explícita, API no bundle oficial, fila de revisão em `/proventos` validada em browser real, escrita canônica guardada/atômica/idempotente **somente em scratch DB**. Owner DB intacto (193/291/65, hashes idênticos, dashboard exato). **Veredito: `APP_26D_R2_ASSISTED_CANONICAL_WRITE_TECHNICALLY_VALIDATED` + `APP_26D_R2_READY_FOR_HUMAN_VALIDATION`** (sem HUMAN_VALIDATED nesta fase).

## B. R1 Closure Baseline
R1/HV01 Classe A preservada (auth query-param, stocks schema, isolamento por símbolo, matcher endurecido, idempotência/restart reais). Nada reaberto.

## C. Scope and Authorization
Implementação + testes scratch + preview read-only Owner. Sem aprovação real, sem escrita financeira Owner, sem migration no Owner, sem AUTO_WRITE, sem push.

## D. Non-Goals
Sem bulk approval, sem auto-write, sem criação de transações de recebimento, sem correção de FESA4, sem migração Owner.

## E. Repository Discovery
`provider-reconciliation.ts` (matcher + proposedStatus), `run-income-provider-dry-run.use-case.ts` (fora do bundle na R1), repositórios append-only existentes, `CanonicalIncomeController` read-only, `/proventos`+`ProventosDashboard`, bundle esbuild. Detalhe: `hv-logs/app-26d-r2-discovery.json`.

## F. Owner DB Baseline
PG18.6 `127.0.0.1:5434/atlas_local`: tx=193, rev=291, mig=65, FESA4=600, obs=206, runs=11. Hashes tx `be2fc813…`, rev `02b92b2d…` (idênticos HV01→R2).

## G. Previous Projected Delta Audit
**BUG SEMÂNTICO CONFIRMADO no cálculo legado:** `provider-reconciliation.ts` atribui `proposedStatus=PAYABLE` sempre que `paymentDate` existe, sem comparar com `referenceDate`, e soma o net de todos os NEWs em `projectedReceivableDeltaNet` — inclusive eventos com pagamento já vencido e sem liquidação comprovada. Reconciliação exata dos componentes (`hv-logs/app-26d-r2-previous-delta-audit.json`, 206 observações, ref 2026-12-18):

| Componente | Valor BRL |
|---|---:|
| entitledReceivableNet (ENTITLED_FUTURE_PAYMENT aprováveis) | 242.071898 |
| futureRecordAnnouncedNet (Data COM futura, estimativa) | 237.465548 |
| pastDueUnconfirmedNet (pagamento vencido, sem liquidação) | 8509.9671178 |
| **Total legado** | **8989.5045638** ✓ |

A correção R2 **não** altera o matcher legado (congelado HV01) — a camada de candidatos reclassifica temporalmente e bloqueia a promoção indevida; regressão específica em `tests/api/app-26d-r2-assisted-candidate.test.ts`.

## H. Temporal Classification Contract
`classifyTemporalIncome` (§11 A–F): FUTURE_RECORD_DATE / ENTITLED_PAYMENT_DATE_UNKNOWN / ENTITLED_FUTURE_PAYMENT / PAST_DUE_UNCONFIRMED_PAYMENT / HISTORICAL_PAYMENT_CONFIRMED / INSUFFICIENT_TEMPORAL_EVIDENCE. Distribuição real (ref 2026-12-18): PAST_DUE=145, ENTITLED_PAYMENT_DATE_UNKNOWN=55, ENTITLED_FUTURE=3, FUTURE_RECORD=3.

## I. Future Record Date Semantics
PETR4 recordDate 2026-12-21 > preview 2026-12-18 → FUTURE_RECORD_DATE → status proposto ANNOUNCED, bucket `futureRecordAnnouncedNet` separado, **nunca** direito adquirido nem qty atual como entitlement definitivo. Guard provado (S02 scratch + unit).

## J. Historical Payment Semantics
paymentDate passada + CONFIRMED (sem evidência de liquidação) → PAST_DUE_UNCONFIRMED_PAYMENT → **bloqueado** para PAYABLE/PAID. Nenhum PAID fabricado, nenhum transactionId criado.

## K. MXRF11 Candidate Audit
NEWs 2026-11-16 (record 2026-10-30) e 2026-12-14 (record 2026-11-30): em 2026-12-18 são PAST_DUE_UNCONFIRMED → bloqueados (R$ 117,80 no bucket past-due). Ausência canônica provada (cobertura até 2026-10-15), mas ausência ≠ liquidação nem pendência comprovada. Os 11 conflicts permanecem fail-closed (tier 50 vs B3 100).

## L. Financial Impact Breakdown
`buildFinancialImpactBreakdown`: entitledReceivable / futureAnnounced / pastDueUnconfirmed / confirmedReceived / revisionDelta / blockedConflict — nunca somados num único "a receber". Aprováveis reais: **4** (1 entitled-future R$ 242,07 PETR4 payment 2026-12-23 + 3 future-record R$ 237,47); bloqueados: 202 (145 past-due, 31 conflicts no full, 99 no-entitlement na amostra controlada, 3 invalid, demais informativos).

## M. Decimal Precision
Money/Quantity (@atlas/domain, Decimal.js) em todo cálculo; strings decimais canônicas; zero float/parseFloat nos caminhos R2.

## N. Provider Coverage Contract
Último sync run explícito: 3/47 com cobertura, 44 `PROVIDER_SYMBOL_REJECTED` ("coverage unavailable", causa comercial UNKNOWN) — nunca zero eventos. Distinto de completude canônica (26B-R2) e de liquidação individual.

## O. Candidate Domain
`packages/income-engine/src/assisted-candidate.ts`: candidateId determinístico, identidade econômica, temporal, approvable+blockingReasons, evaluationVersion. Materialização persistida só em scratch (Migration #66); no Owner a avaliação é em memória (tabelas ausentes → fail-safe read-only).

## P. Candidate Lifecycle
PENDING_REVIEW (derivado) → BLOCKED | APPROVED/REJECTED (decisões append-only) → STALE (fingerprint diverge) → APPLIED (application row) | APPLY_FAILED (409 sem escrita parcial). Sem transição implícita para APPLIED.

## Q. Approval Contract
`POST approve {snapshotFingerprint, idempotencyKey}` — boolean genérico insuficiente por contrato; aprovação vincula snapshot exato + portfolio + candidate + actor. Replay idempotente provado.

## R. Preview Snapshot
`buildPreviewSnapshot` + SHA-256 estável (stableStringify): candidato, portfolio, fingerprint da observação, versão de avaliação, quantidades/valores/status propostos, referenceDate.

## S. Stale Preview
Qualquer mudança material altera o fingerprint → approve/apply rejeitam (409 STALE_PREVIEW/APPROVAL_REQUIRED). Provado em unit + HTTP scratch.

## T. Source Authority
B3=100 > CVM=90 > Broker=80 > brapi=50 > Manual=30 preservados. Aprovação humana não contorna tier superior; SOURCE_CONFLICT bloqueado na API (409) e na UI (botão desabilitado).

## U. Blocked Candidate Policy
Bloqueados: SOURCE_CONFLICT, AMBIGUOUS_MATCH, UNRESOLVED_ASSET, NO_ENTITLEMENT, INVALID_PROVIDER_EVENT, UNSUPPORTED_INCOME_TYPE, PAST_DUE sem liquidação, INSUFFICIENT_TEMPORAL_EVIDENCE, preview stale.

## V. Persistence Architecture
Migration #66 aditiva: `income_assisted_candidates` (cache derivado), `income_candidate_decisions` (append-only), `income_candidate_applications` (append-only; uniques `(portfolio,candidate)` e `(portfolio,idempotency_key)` como barreira final).

## W. Migration Decision
#66 necessária (auditoria de decisões/aplicações + idempotência não cabem nas tabelas R1 sem violar append-only/isolamento). Validada **exclusivamente** em `atlas_r2_scratch` (deploy limpo 66/66). Owner permanece 65. Rollback scratch = DROP DATABASE.

## X. Guarded Canonical Write
Fluxo §37 implementado no use-case + `commitApplication` transacional: lock FOR UPDATE na linha do candidato → checagem de duplicidade de identidade → insert revisão (revisionNumber=max+1) → insert application, **na mesma transação**. Falha em qualquer gate = zero escrita.

## Y. Atomicity
Revisão e aplicação atômicas por construção (single `$transaction`); impossível revisão órfã ou APPLIED sem revisão.

## Z. Concurrency
Provado em scratch: dois applies concorrentes (mesma aprovação, chaves distintas) → exatamente 1 APPLIED + 1 rejeitado; retry retorna resultado existente. Barreira final = unique constraints, não lock em memória.

## AA. Idempotency
Mesma chave → replay consistente (ALREADY_APPLIED, mesmo revisionId); mesma chave com payload divergente → 409 (decision conflict). Resposta perdida após commit é recuperável via retry.

## AB. Crash Recovery
Falha pré-commit → rollback integral; pós-commit → retry idempotente; restart → decisões persistidas revalidadas por fingerprint. Sem rollback destrutivo; correções futuras via revisão append-only.

## AC. Portfolio Isolation
Ownership via principal autenticado (`findByIdAndUserId`), anti-enumeração 404; candidate/approval de outro portfolio → 404/409. Provado (wrong portfolio 404 no E2E).

## AD. Runtime Integration
Controller+use-case registrados em `PortfoliosModule`/`ApplicationModule`; DI via tokens (`INCOME_*_REPOSITORY`) em `DatabaseModule`. Bundle esbuild mudou (10.185.207 → 10.246.070 bytes; SHA `52EE2923…`) contendo as rotas — fora do grafo na R1, dentro na R2.

## AE. API Contract
GET lista/cobertura/detalhe-preview; POST approve/reject/apply (gate). Erros: 401 não autenticado, 403 `ASSISTED_WRITE_DISABLED`, 404 anti-enumeração, 409 bloqueado/stale/approval-required.

## AF. Owner Write Disabled Gate
Default fail-closed: exige `ATLAS_ASSISTED_INCOME_WRITE=true` **e** DB ≠ `atlas_local`. Provado: scratch sem env → approve/apply 403; Owner pilot sem env → gate idêntico por construção + DB guard estrutural.

## AG. Scratch Runtime
`atlas_r2_scratch` @5434 explícito; seed exige URL contendo o nome (script aborta caso contrário); pilot scratch com env ligado serviu todo o E2E HTTP.

## AH. Review Queue UI
Seção "Revisão de proventos" em `/proventos`: cobertura, breakdown server-side, lista com temporal/bloqueios, detalhe com preview, approve→apply individual (confirm explícito, anti double-click via busy state), reject auditável. Sem bulk/auto-approve.

## AI. Coverage UI
Banner "Cobertura parcial do provedor — 7 de 8 ativos consultados com sucesso. 1 sem atualização confirmada (cobertura indisponível — não é ausência de proventos)."

## AJ. Candidate Detail
Fonte/tier, datas (declaração/COM/pagamento ou `—`), qty histórica, rawRate, bruto/líquido formatados, estado proposto, identidade, motivos de bloqueio em linguagem legível.

## AK. Approval UX
Modalidade individual com confirmação; nunca pré-selecionada; aprovação dispara apply apenas após decisão persistida vinculada ao fingerprint exibido.

## AL. Rejection UX
Rejeição auditável sem apagar observação nem alterar canônico; nova evidência material gera novo candidateId via fingerprint de avaliação (reavaliação rastreável).

## AM. Responsive Validation
Desktop 1440×900 ✓ e mobile 390×844 ✓ com screenshots reais em browser (login real via UI). Notebook 1280×800 não capturado separadamente — dívida não-bloqueante registrada (layout responsivo herdado).

## AN. Scratch Financial Tests
S01 entitled-future PAYABLE ✓ · S02 future-record ANNOUNCED ✓ · S03 past-due bloqueado ✓ · S04 payment-null ENTITLED ✓ · S05 conflict 409 ✓ · S06 revision append rev2 ✓ · S07 ambiguous ✓ · S08 no-entitlement ✓ · S17 USD bloqueado ✓ · concorrência ✓ · stale ✓ · idempotência ✓ · wrong-portfolio 404 ✓. Saídas: `hv-logs/app-26d-r2-scratch-e2e-output.txt`, `...-concurrency-output.txt`.

## AO. Real Owner Read-Only Preview
Auditoria sobre 206 observações persistidas (0 chamadas ao provedor, 0 aprovações): breakdown §G/L, 4 aprováveis hipotéticos (nenhum aprovado). Artefato: `hv-logs/app-26d-r2-real-owner-preview.json`.

## AP. Post-Write Reconciliation
Em scratch: summary pós-apply reflete a revisão (200, valores consistentes); UI consome projeção canônica existente — nenhum segundo saldo.

## AQ. Regression Matrix
67/67 API (R2 8 + R1B 22 + R1A 11 + R1 4 + discovery 4 + R0 3 + 26B 15) · 26C web 4/4 · arquitetura income-boundaries 7/7 · typechecks income-engine/database/API/web PASS · bundle guard PASS.

## AR. Bundle Validation
`apps/api/dist/bundle.cjs` 10.246.070 bytes, SHA-256 `52EE2923DBC048C3CCA4664DB75AA771BA9CFF389F2C5B7F635B32E6A4355A14`; pilot Owner (PID 27892) ready=200 e rota nova responde 401 (existe); pilots scratch serviram E2E completo.

## AS. Security
`secretLeakMatches=0` pré/pós; token nunca ao frontend; R1A query-param/redaction preservados; advisory de rotação de reports antigos mantido (sem rotação automatizada).

## AT. Owner Integrity
tx=193 · rev=291 · mig=65 · FESA4=600 · hashes idênticos ao baseline HV01 · obs=206/runs=11 inalterados.

## AU. Dashboard Parity
A receber R$ 1.609,01 · YTD R$ 15.944,35 · TTM R$ 20.259,73 · quality PARTIAL (ref 2026-11-30) — idêntico.

## AV. Stable Release Preservation
Instalador 0.4.0 intacto: 44.117.123 bytes, SHA `5F65368A…` (conferido nesta fase).

## AW. Blocking Issues
Nenhum bloqueador §108–123 disparou.

## AX. Non-Blocking Debts
1. Notebook 1280×800 sem screenshot dedicado (desktop+mobile cobertos).
2. Cobertura do provedor 3/47 (limite do plano do token) — fila exibe honestamente; desenho de re-tentativa cabe à HV.
3. Advisory de rotação do token para reports locais antigos.
4. Warning pré-existente de trailing whitespace em arquivos não-R2 (`git diff --check` global) — intocado.

## AY. Required Answers (1–42, com evidência)
1. **Não.** Os R$ 8.989,5045638 somavam NEWs PAYABLE/ENTITLED sem comparar paymentDate à referência; R$ 8.509,97 eram past-due não confirmados (§G).
2. **242.071898 entitled + 237.465548 future-announced + 8509.9671178 past-due = 8989.5045638** (reconciliação exata).
3. **145** candidatos com pagamento previsto vencido (past-due temporal; inclui bloqueados por outcome).
4. **0** com liquidação individual comprovada (nenhum PAID/settlement evidence nas observações do provedor).
5. **3** com Data COM futura.
6. **58** temporalmente entitled (3 future-payment + 55 payment-unknown), dos quais aprovável apenas 1 por outcome/entitlement.
7. **4** aprováveis (1 PAYABLE entitled-future + 3 ANNOUNCED future-record).
8. **202** bloqueados: outcomes bloqueados (conflict/ambiguous/invalid/no-entitlement), 145 past-due sem liquidação, insuficiência temporal/financeira.
9. **Sim, classificados em R2 como PAST_DUE_UNCONFIRMED bloqueados** (R$ 117,80 em past-due, não PAYABLE/PAID).
10. **Sim** — PETR4 futuros permanecem ANNOUNCED sem entitlement definitivo.
11. **Sim** — banner + endpoint de cobertura (3/47 real; 7/8 no seed scratch).
12. **Sim** — `PROVIDER_SYMBOL_REJECTED` = cobertura indisponível ≠ zero eventos.
13. **Sim** — fingerprint SHA-256 do snapshot exato obrigatório em approve/apply.
14. **Sim** — fingerprint divergente → 409 fail-closed (provado).
15. **Não** — aprovação é por candidate+snapshot+portfolio; reuso/replay seguro apenas idempotente.
16. **Não** — bloqueado na API (409) e UI.
17. **Não** — tier 50 nunca sobrescreve 80/100 silenciosamente (fail-closed).
18. **Sim** — matcher R1B intacto (identidade por datas; AMBIGUOUS=0 real).
19. **Sim** — revisionNumber monotônico append-only (S06 rev2 provado).
20. **Sim** — exatamente uma revisão (concorrência provada).
21. **Sim** — retry retorna ALREADY_APPLIED mesmo revisionId.
22. **Sim** — tx atômica + replay pós-commit + persistência entre restarts (AB).
23. **Sim** — mesma transação; unique constraints.
24. **Sim** — controller/use-case no bundle (bytes/SHA mudaram).
25. **Sim** — E2E HTTP completo via `start-api-pilot.cjs`→bundle.
26. **Sim** — gate duplo env+DB, default disabled (403 provado).
27. **Sim** — browser real com screenshots desktop/mobile + detalhe.
28. **Sim** — fluxo completo via API e via UI em scratch.
29. **Não** — zero transações criadas (paidTransactionId sempre null).
30. **Não** — zero aprovações reais no Owner.
31. **Não** — zero escritas financeiras no Owner (hashes idênticos).
32. **Sim** — Migration #66 necessária para decisões/aplicações auditáveis.
33. **Sim** — aplicada só em `atlas_r2_scratch`.
34. **Sim** (65) · 35. **Sim** (193) · 36. **Sim** (291) · 37. **Sim** (600).
38. **Sim** — paridade exata API/agregado/hash.
39. **Não** — `secretLeakMatches=0`.
40. **Sim** — bytes/SHA conferidos idênticos.
41. **Sim** — pronta para homologação humana separada (HV em scratch primeiro).
42. **Não**, além das dívidas não-bloqueantes (AX) — autorização Owner continua `NOT_GRANTED` por desenho.

## AZ. Final Verdicts
`APP_26D_R2_ASSISTED_CANONICAL_WRITE_TECHNICALLY_VALIDATED` · `APP_26D_R2_READY_FOR_HUMAN_VALIDATION` (+ todos os verdicts §101–106 nos artefatos). `OWNER_ASSISTED_WRITE_AUTHORIZATION=NOT_GRANTED` · `OWNER_FINANCIAL_WRITE=NOT_EXECUTED` · `AUTO_WRITE=DISABLED` · `PUSH=NOT_EXECUTED` · `COMMIT_NOT_EXECUTED` (worktree com 210+ alterações preexistentes; separação total não comprovadamente segura para commit seletivo — apenas arquivos R2 listados no log são desta fase).

## BA. Human Validation Readiness
Pronta para `APP-26D-R2-HV01` (operando inicialmente em scratch). Qualquer autorização de migration/escrita Owner deve ser solicitada separadamente ao proprietário. STOP.
