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
