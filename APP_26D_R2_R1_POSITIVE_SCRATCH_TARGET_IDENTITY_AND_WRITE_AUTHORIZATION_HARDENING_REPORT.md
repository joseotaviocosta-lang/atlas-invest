# APP-26D-R2-R1 — Positive Scratch Target Identity & Write Authorization Hardening

> `OWNER_HUMAN_ACCEPTANCE=PENDING` · `OWNER_ASSISTED_WRITE_AUTHORIZATION=NOT_GRANTED` · `OWNER_MIGRATION_66_AUTHORIZATION=NOT_GRANTED` · `OWNER_FINANCIAL_WRITE=NOT_EXECUTED` · `AUTO_WRITE=DISABLED` · `COMMIT=NOT_EXECUTED` · `PUSH=NOT_EXECUTED`

## A. Executive Summary
Hotfix focada resolvendo o único blocker da HV01 (`SCRATCH_TARGET_IDENTITY_GUARD_INSUFFICIENT`): o guard negativo (`DB != atlas_local`) foi substituído por **identidade positiva verificada** — flag exata + nome do scratch explicitamente configurado + cluster esperado explicitamente provisionado (`system_identifier`) + probe da conexão viva a cada operação + revalidação dentro da transação de escrita + presença do schema 66. Provado em unit (G01–G32), integração positiva no scratch, negação em banco desconhecido real, negação homônima em **segundo cluster real**, e atomicidade pré-commit por fault injection. Owner intacto. **`APP_26D_R2_R1_READY_TO_RESUME_HV01`**.

## B. R2 and HV01 Baseline
R2 tecnicamente validada; HV01 Classificação C com blocker único de identidade scratch; aceitação humana PENDING (H01–H08 intocados).

## C. Scope and Authorization
Somente o contrato de autorização (§7.1). Nenhuma alteração em matcher/temporal/autoridade/UI redesign/cobertura; nenhuma chamada ao provider; nenhuma escrita Owner.

## D. Blocker Reproduction
ANTES: teste de caracterização HV01 6/6 sobre o código vulnerável — `env=true` + `atlas_totally_unknown_db` → `isWriteEnabled()=true`. Evidência: `hv-logs/app-26d-r2-r1-blocker-reproduction-before.txt`.

## E. Root Cause
Autorização por exclusão (`db !== 'atlas_local'` lido da DATABASE_URL): nenhuma identidade positiva, nenhuma prova de cluster/ambiente, nenhuma revalidação transacional, materialização de candidatos sem gate.

## F. Authorization Path Inventory
Matriz completa em `hv-logs/app-26d-r2-r1-authorization-path-inventory.json`: approve/reject/apply + materialização (upsert) eram caminhos mutáveis sob o guard fraco; list/detail/preview permanecem read-only.

## G. Identity Design Alternatives
Nome apenas (rejeitado: homônimo em outro cluster passa) · **nome + system_identifier provisionado (selecionado)** · role/RLS dedicada (rejeitado por escopo) · marcador do cliente (rejeitado: autoafirmado). Clones via dump ganham novo system_identifier → DENY (desejado); mesmo cluster multi-DB → nome distingue.

## H. Selected Positive Scratch Identity Contract
`allowed ⟺ flag==='true' ∧ ATLAS_ASSISTED_WRITE_SCRATCH_DB configurado∧válido∧≠atlas_local ∧ ATLAS_ASSISTED_WRITE_SCRATCH_CLUSTER_ID configurado∧válido ∧ current_database()===config ∧ ≠atlas_local ∧ pg_control_system()===config ∧ schema66 presente`. Apply revalida dentro da tx. Esperado atual: DB `atlas_r2_scratch`, cluster `7705050434893272804` (5434).

## I. Configuration Validation
Ausente/vazia/whitespace/padded/maiúscula/hífen/wildcard → DENY; flag `1/yes/on/TRUE` → DENY (match exato apenas `'true'`); incompleto → DENY sem fallback.

## J. Actual Database Identity
Probe por operação via repositório assistido: `current_database()` + `pg_control_system()` na conexão viva (sem cache); falha → `IDENTITY_QUERY_FAILED` → 403.

## K. Environment and Cluster Identity
system_identifier explicitamente provisionado por variável de processo (nunca derivado da conexão autorizada); divergência → `CLUSTER_IDENTITY_MISMATCH`.

## L. Absolute Owner Veto
`atlas_local` vetado nas duas pontas (configurado ou efetivo), sem override, sem bypass para R3. Owner pilot final sem nenhuma flag (default DENY).

## M. Schema Compatibility
Escritas exigem as 3 tabelas #66 (probe `information_schema`); schema 65 → `SCHEMA_INCOMPATIBLE` para escrita, leitura preservada (§Y). Nenhuma auto-migration.

## N. Centralized Authorization Guard
`evaluateAssistedWriteAuthorization` + `authorizeWrite()` únicos em `assisted-income-candidates.use-case.ts`; controllers/UI sem regra própria; erro público sempre genérico 403 `ASSISTED_WRITE_DISABLED` (motivos internos não expostos).

## O. Transactional Write Boundary
`commitApplication` revalida DB+cluster **dentro** da `$transaction` que insere revisão+aplicação; mismatch → `TARGET_DENIED`, zero writes. Fault injection (trigger pós-insert da revisão) → rollback total 0/0, retry 1/1.

## P. Reconnect and TOCTOU Safety
Sem cache de autorização: cada approve/reject/apply re-probeia; apply re-probeia ainda na tx. Reconexão/pool novo = nova prova obrigatória.

## Q. Security Test Matrix G01–G32
`tests/api/app-26d-r2-r1-positive-scratch-target-identity.test.ts` 32/32 + harness G27–G31 (spies provam zero decisões em deny) + adversariais (probe exception, config parsing) no mesmo arquivo.

## R. Unknown Database Denial
Real: `atlas_totally_unknown_db` (schema 66 deployado, flag on, config scratch correta) → list writeEnabled=false; approve/reject/apply **403**; contagens 0/0/0.

## S. Same-Name Wrong-Environment Denial
Real: segundo cluster initdb @5435 com `atlas_r2_scratch` schema 66, system_identifier `7720792880481409044` ≠ esperado → **403** em todas as mutações. Não é mock.

## T. Owner Write Denial
Unit: configurado=atlas_local ou efetivo=atlas_local → OWNER_TARGET_FORBIDDEN. Nenhuma tentativa mutável executada contra o Owner.

## U. Positive Scratch Integration
Bundle novo: R2 E2E completo PASS (S01/S02/S06 applies, idempotência, isolamento) sob identidade positiva completa.

## V. Approve, Reject and Apply Coverage
Os três sob o guard central; materialização de candidatos só quando autorizado (caminhos read-only não persistem mais).

## W. Idempotency and Concurrency
Preservados (mesma tx/locks/uniques; E2E positivo + suíte HV01 anterior intacta nas regressões).

## X. Crash Evidence Reconciliation
HV01 provou convergência pós-commit; lacuna pré-commit fechada aqui por fault injection (rollback integral + retry). Atomicidade materialmente provada nas duas metades.

## Y. Schema 65 Read-Only Compatibility
Clone 65 com bundle novo: fila em memória 200 (9 candidatos), approve 403, summary 200, nenhuma tabela criada.

## Z. Financial Semantics Preservation
Nenhuma mudança temporal/decimal/matcher/autoridade; replay histórico 2026-12-18 permanece o da R2 (242.071898/237.465548/8509.9671178/8989.5045638); aprováveis reais inalterados (4, somente preview).

## AA. Provider Coverage Preservation
Intocada: 3/47 PARTIAL, `PROVIDER_FULL_PORTFOLIO_COVERAGE=INSUFFICIENT`; adapter/auth/matcher sem alterações; zero chamadas novas ao provider nesta hotfix.

## AB. Official Runtime Integration
Bundle 10.246.070/`52EE2923…` → **10.250.252/`39393846…`** (guard presente e exercido via pilot em scratch/desconhecido/cluster-errado/schema65/Owner).

## AC. Launcher Configuration
Variáveis são de processo (teste/scratch os define explicitamente; Owner inicia sem as três flags = DENY). Nenhuma variável User/Machine alterada; nenhum fallback automático. Doc operacional: §H + artefato runtime-provenance.

## AD. Regression Matrix
API 12 arquivos **114/114** (82 baseline + 32 R1) · web 4/4 · arquitetura 7/7 · typechecks income-engine/database/API/web PASS · bundle guard PASS.

## AE. Build and Bundle
Build oficial executado; SHA completo acima; `git diff --check` escopado R1 = 0 (warnings pré-existentes globais intocados).

## AF. Security
`secretLeakMatches=0`; system_identifier é identificador operacional não-credencial; advisory histórico preservado.

## AG. Owner Integrity
193/291/65/206/11, FESA4=600, hashes idênticos ao baseline. Zero decisões/aprovações/aplicações/escritas Owner.

## AH. Dashboard Parity
1609.01/15944.35/20259.73/PARTIAL exatos; ready 200 (migrations 65). Browser Owner real continua não executado (credenciais indisponíveis) — distinção preservada.

## AI. Stable Release Preservation
Instalador 0.4.0 intacto (44.117.123 bytes, SHA `5F65368A…`).

## AJ. Files Changed
Produção: `apps/api/src/application/portfolios/assisted-income-candidates.use-case.ts`, `packages/database/src/repositories/income-assisted.repository.ts` (+ rebuild dist/bundle). Testes: novo `app-26d-r2-r1-positive-scratch-target-identity.test.ts`, atualização do gate HV01 para o novo contrato. Scripts/artefatos HV listados no log. Nenhum outro arquivo de produção.

## AK. Blocking Issues
Nenhum. (§57 não disparou.)

## AL. Non-Blocking Debts
1. Aceitação humana H01–H08 PENDING (retomada HV01).
2. Browser Owner com credenciais reais não executado.
3. Selo visual "AMBIENTE DE TESTES — SCRATCH" na UI (cosmético/operacional).
4. Cobertura provider 3/47 insuficiente (inalterada por escopo).
5. Bancos descartáveis de teste (`atlas_totally_unknown_db`, cluster temporário @5435 parado) removíveis pelo operador.

## AM. Required Answers (1–58)
1. Causa raiz: autorização por exclusão (`DB !== atlas_local` da URL), sem identidade positiva/cluster/schema/revalidação transacional.
2. **YES** — caracterização HV01 reexecutada 6/6 no código vulnerável (artefato BEFORE).
3. Ver §AJ.
4. §H (flag exata ∧ DB configurado exato ∧ cluster provisionado ∧ probe vivo ∧ schema 66 ∧ revalidação em tx; Owner sempre DENY).
5. **YES** — `ATLAS_ASSISTED_WRITE_SCRATCH_DB` obrigatório e explícito.
6. **YES** — `current_database()` na conexão efetiva, por operação.
7. **YES** — esperado vem de env provisionada externamente, nunca da conexão.
8. `pg_control_system().system_identifier` vs `ATLAS_ASSISTED_WRITE_SCRATCH_CLUSTER_ID` provisionado.
9. **NO** — desconhecido → DATABASE_IDENTITY_MISMATCH (provado em DB real).
10. **YES, bloqueado** — provado em segundo cluster real com mesmo nome.
11. **YES** → DENY (G04–G07).
12. **YES** → DENY (G15/G20/G31).
13. **YES** — veto absoluto nas duas pontas.
14. **YES** — SCHEMA_INCOMPATIBLE (G23–G25).
15. **YES** — `authorizeWrite`/`evaluateAssistedWriteAuthorization` únicos.
16–18. **YES** — os três exigem `assertWriteAuthorized()` antes de qualquer fronteira.
19. **YES** — materialização de candidatos (agora só autorizada); demais caminhos inventariados sem bypass.
20. **YES** — dentro da tx de escrita.
21. **YES** — mesma `$transaction`/conexão do Prisma.
22. **NO** — sem cache; re-probe por operação e na tx.
23. **32/32** unit/harness + integrações negativas/positivas reais.
24. Adversariais adicionais no arquivo de suíte: probe exception, gate updates, parsing estrito (total da suíte R1 = 32 testes incl. G-cases).
25. **Banco descartável real** (desconhecido) + cluster real temporário; não só harness.
26. **YES** — integração real entre dois clusters (§S).
27. **YES** — E2E completo sob identidade positiva.
28. **YES** — 1 revisão/aplicação por operação válida.
29. **YES**. 30. **YES**. 31. **YES**. 32. **YES**.
33. HV01 provava convergência pós-commit; atomicidade pré-commit era só por construção — **fechada aqui** por fault injection.
34. **Nenhuma pendência material** para a retomada (evidência completa A–D).
35. **YES**. 36. **YES** (código financeiro intocado; suites verdes). 37. **YES**.
38. **NO** — zero chamadas ao provider nesta hotfix.
39. **YES** — SHA novo exercido nos pilots.
40. **YES** — sem flags = DENY; flags são só de processo.
41–46. **YES** a todos (193/291/65/206/11/600).
47. **YES** — exato.
48. **NO**. 49. **NO**. 50. **NO** (scan 0; advisory histórico preservado).
51. **YES**. 52. **YES** — integralmente (nome+cluster+schema+tx).
53. **NO** (nenhum blocker §57; dívidas AL não-bloqueantes).
54. **YES** — mesma HV01, retomada focada (§AO).
55. **NO / PENDING**. 56. **NO**. 57. **NO**. 58. **NO**.

## AN. Final Verdicts
Todos os verdicts §53–55 emitidos (artefato `app-26d-r2-r1-final-verdicts.json`): `APP_26D_R2_R1_POSITIVE_SCRATCH_TARGET_IDENTITY_HARDENING_COMPLETE` · `APP_26D_R2_R1_HV01_SECURITY_BLOCKER_RESOLVED` · `APP_26D_R2_R1_READY_TO_RESUME_HV01`. Não emitidos HUMAN_VALIDATED/COMPLETE. `OWNER_HUMAN_ACCEPTANCE=PENDING`, `OWNER_MIGRATION_66_AUTHORIZATION=NOT_GRANTED`, `AUTO_WRITE=DISABLED`, `COMMIT/PUSH=NOT_EXECUTED`.

## AO. HV01 Resume Readiness
Retomar a **mesma** HV01 focada em: revalidar o blocker corrigido (gate positivo), identidade scratch, veto Owner, nova config de runtime, paridade financeira, ambientes Owner read-only + scratch autorizado, roteiro H01–H08 ao proprietário. Checklist humano preservado; nenhuma marcação automática. STOP — retomada não executada nesta hotfix.
