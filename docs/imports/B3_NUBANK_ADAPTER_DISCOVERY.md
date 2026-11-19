# APP-23B — B3 / Nubank adapter discovery

Status: `FOUNDATION` — custody identity, source separation, preview enrichment.
No Nubank PDF parser exists in this phase.

## 1. Layout inventory (existing parsers)

| Layout | Existing parser | Institution field | Account field | Currency | Ready |
| --- | --- | --- | --- | --- | --- |
| B3 Negociação (XLSX, aba `Negociação`) | `parseB3NegotiationXlsx` | coluna `Instituição` → `brokerLabel` (fallback `B3` quando ausente) | sem número de conta; `accountLabel` = mesma label | `BRL` (mercado B3) | sim (FOUNDATION) |
| B3 Movimentação (XLSX, aba `Movimentação`) | `parseB3MovementXlsx` | coluna `Instituição` → `brokerLabel` (sem fallback) | sem número de conta | `BRL` | sim (FOUNDATION) |
| B3 Relatório Anual (XLSX) | `parseB3AnnualReportXlsx` | coluna `Instituição` | coluna `Conta` → `accountLabel` | `BRL` | sim (baseline) |
| CSV canônico | `parseCsv` + template | opcional (`broker`/`conta`) | opcional | declarada | sim (FOUNDATION) |
| B3 API | — | — | — | — | `NOT_AVAILABLE_TO_PERSONAL_PILOT` |
| Nubank (notas/extratos PDF) | — | — | — | — | `DISCOVERY_REQUIRED` |
| Avenue (extratos/relatórios PDF) | — | — | — | — | `DISCOVERY_REQUIRED` |

## 2. Source vs custody

- **Source** = quem emitiu o documento. Export da Área do Investidor → `B3_INVESTOR_EXPORT` (emissor `B3`, `MARKET_INFRASTRUCTURE`).
- **Custody** = quem custodia. Resolvida **exclusivamente** do campo `Instituição`/`Conta` do documento.
- A B3 nunca é custodiante: o parser de negociação usa `'B3'` como fallback quando a coluna está vazia, e esse valor é tratado como **identidade não informada**, não como custódia.

`resolveCustodyInstitution(label)` (puro, `packages/import-engine/src/custody-identity.ts`):

- normaliza case, espaços, pontuação e **apenas** sufixos societários em allow-list
  (`S.A.`, `S/A`, `LTDA`, `CTVM`, `CCTVM`, `DTVM`, `Corretora`, `Distribuidora`,
  `de`, `Valores`, `Securities`, `LLC`, `Inc`, `Corp`, `e`, `a`, `s`);
- casa por **alias exato** com o catálogo APP-23A e com labels documentais já
  observadas (`NU INVESTIMENTOS`, `NU INVEST CORRETORA DE VALORES`, `Easynvest`,
  `Avenue Securities`);
- **sem similaridade, sem score, sem fuzzy**: `Nubankk` → `null`.

Resultado tipado: `RESOLVED` (código canônico), `UNRESOLVED` (label existe, não é
canônica), `NOT_INFORMED` (sem label / apenas B3).

## 3. Account resolution (sem schema novo)

- A conta continua sendo resolvida por `accountId` explícito (`defaultAccountId`)
  ou por correspondência determinística instituição→conta
  (`matchAccountForB3Institution`), com `AMBIGUOUS` quando há mais de uma conta.
- **Nunca** há escolha automática da "primeira conta": o pipeline mantém
  `NOT_FOUND`/`AMBIGUOUS` e a UI exige revisão.
- Os layouts B3 atuais **não** trazem número de conta nas negociações/movimentações;
  o relatório anual traz `Conta`, usada apenas como label de correspondência.
  Portanto `Account.reference` **não** é necessário nesta fase.

## 4. Schema gate — decisão

`NO_SCHEMA_CHANGE`.

| Campo ausente | Necessário agora? | Motivo |
| --- | --- | --- |
| `Account.reference` | não | layouts B3 não trazem número de conta utilizável |
| `Account.type` | não | não há documento que exija distinção |
| `Institution.code` | não | código canônico é resolvido em memória pelo catálogo |
| `IntegrationRun.fileSha256` | não | idempotência já garantida por `provider + externalId` e pelo SHA-256 do preview |
| `IntegrationRun.parserVersion` | não | só faz sentido com parser novo (APP-23B-R1/23C) |

Nenhuma migration foi criada (51 mantidas).

## 5. Preview (APP-23B)

Campos aditivos no preview:

- `sourceId` (`B3_INVESTOR_EXPORT` | `GENERIC_CSV`) e
  `sourceIssuerInstitutionCode` (`B3` | `null`) — **origem**;
- `custodySummary[]` — grupos `{ institutionCode, label, rowCount,
  matchedInstitutionId, matchedAccountId, status }` — **custódia**;
- `custodyWarnings[]` — `UNKNOWN_INSTITUTION` quando o documento não informou
  custódia;
- por linha: `custodyInstitutionCode`, `custodyLabel`, `custodyStatus`.

UI do preview mostra `Origem: B3 — Área do Investidor` e `Instituição: Nubank`
(ou `Instituição não identificada` + aviso para resolver antes de confirmar).

## 6. Dedupe cross-source

O contrato APP-23A (`crossSourceMatchKey`, `findCrossSourceDuplicates`) é
reutilizado sem alteração. Um trade do export B3 e a futura nota Nubank, com a
mesma data/ativo/quantidade/valor, produzem `POSSIBLE_DUPLICATE`; valores
divergentes produzem `CONFLICTING_SOURCE`. **Nenhum merge**: a nota Nubank ainda
não é importável, então o agrupamento na UI ativa quando a segunda fonte existir
(APP-23B-R1).

## 7. Isolamento fiscal

`isBrazilianTaxClassificationEligible()` continua decidindo pela **jurisdição e
pela fonte**, nunca pela instituição: um trade B3 custodiado no Nubank permanece
elegível aos motores brasileiros porque é ativo BRL em bolsa brasileira; Avenue
permanece `FOREIGN_TAX_UNSUPPORTED`.

## 8. Desconhecidos

- Se a nota Nubank identifica a conta/custódia (número, agência, apelido).
- Se o extrato Nubank repete a instituição por linha ou apenas no cabeçalho.
- Layout do relatório anual B3 para `Conta` em todas as linhas.

## 9. Amostra real necessária

Uma **nota de negociação Nubank** (PDF) e, opcionalmente, uma nota de CDB.
Com ela: fingerprint de layout, dicionário de campos, invariantes, versão do
parser, fixture sintética anonimizada, preview e validação humana —
`APP-23B-R1 — NUBANK REAL DOCUMENT DISCOVERY`.
