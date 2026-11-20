# Persistência de rendimentos estrangeiros e retenção (APP-23F)

## 1. Lacuna anterior

Um `DIVIDEND` no ledger carregava apenas `amount` (valor creditado). O
`FOREIGN_WITHHOLDING` informado no documento não tinha onde ser persistido:
`Transaction.createIncome` não aceitava retenção e o mapper de leitura a
descartava. Confirmar um dividendo estrangeiro com retenção perderia dados.

## 2. Modelo atual (auditado)

| Componente | Campo persistido | Situação |
| --- | --- | --- |
| Valor bruto | `transactions.amount` (`NUMERIC(38,18)`) | já existia |
| Retenção | `transactions.taxes` (`NUMERIC(38,18)`, nullable) | coluna já existia; não era usada em income |
| Líquido | — | derivado exato `bruto − retenção` |
| Moeda | `transactions.currency` | já existia |
| Tipo de retenção | derivado: `DIVIDEND` + ativo `FOREIGN` + `taxes` ≠ 0 | APP-23E jurisdiction |
| Proveniência | `source`, `provider`, `externalId`, `notes` | já existia |

`taxes` é um campo genérico de tributos/retenções da transação (usado em SELL
para encargos), **não** é um campo de IRRF. Em `DIVIDEND` estrangeiro ele
representa `FOREIGN_WITHHOLDING`, na moeda do evento.

## 3. Decisão de schema

**`NO_SCHEMA_CHANGE`** — nenhuma migration.

- Bruto → `amount`; retenção → `taxes`; moeda → `currency`; nenhum valor é
  convertido nem perdido.
- O líquido não é persistido: é derivado exatamente (`amount − taxes`) e só é
  aceito quando coincide com o documento (ou quando o documento não informa
  líquido).
- `null` (não informado) ≠ `"0"` (zero conhecido): a coluna é nullable e o
  parser preserva a distinção.

Mudança de código (sem migration): `Transaction.createIncome` passou a aceitar
`taxes` opcional, o mapper de leitura reconstrói o campo e o caminho de
importação o preenche.

## 4. Contrato canônico

`CanonicalInvestmentImportRow` (APP-23D) + campos de renda:

- `gross_amount` (bruto), `withholding` + `withholding_kind` (retenção),
  `net_amount` (líquido), `currency`, `asset`, `account`, `institution`,
  `date`, `external_id`, `source_reference`.

Validações do parser:

| Caso | Resultado |
| --- | --- |
| bruto 10, retenção 3, líquido 7 | `READY` |
| retenção `0` conhecida, líquido = bruto | `READY` |
| retenção ausente (null) e líquido ausente | `READY` |
| retenção ausente e líquido ≠ bruto | `NEEDS_REVIEW` (`UNEXPLAINED_NET_DIFFERENCE`) |
| bruto − retenção ≠ líquido | `NEEDS_REVIEW` (`NET_MISMATCH`) |
| retenção negativa | `INVALID` (`INVALID_WITHHOLDING`) |
| retenção > bruto | `INVALID` (`WITHHOLDING_EXCEEDS_GROSS`) |
| retenção sem `FOREIGN_WITHHOLDING` | `INVALID` (`MISSING_WITHHOLDING_KIND`) |

Nenhum valor é recalculado ou sobrescrito; divergência vira revisão.

## 5. Moeda e decimais

Valores são strings decimais exatas na moeda do evento (tipicamente USD).
`10.123456` permanece `10.123456`. Sem `Number()`/float em caminho financeiro.

## 6. Dedupe

Identidade econômica = conta + ativo + data de pagamento + bruto + moeda
(`foreignDividendMatchKey`). A fonte não entra na chave. Retenções divergentes
entre fontes classificam `CONFLICTING_SOURCE` em vez de duplicata; nada é
mesclado automaticamente (`findForeignDividendDuplicates`).

## 7. Isolamento fiscal

Rendimento estrangeiro não entra em nenhum motor brasileiro (filtro de
jurisdição APP-23E aplicado antes da projeção). Dividendos/JCP/FII brasileiros
continuam idênticos. `FOREIGN_TAX_UNSUPPORTED` é status fiscal, não de importação.

## 8. UI

Preview mostra `Bruto · Retenção no exterior · Líquido` na moeda do evento;
nunca rotula a retenção como IRRF. Linhas não-BRL exibem `Exterior` e
`Fiscal não suportado`.

## 9. Limitações

- Sem cálculo de imposto internacional ou brasileiro sobre o exterior.
- Sem caixa USD (`CASH_MODEL_GAP`), remessas/FX (`FX_EVENT_GAP`), eventos
  corporativos (`CORPORATE_ACTION_GAP`), ISIN/CUSIP.
- A taxonomia da retenção é `FOREIGN_WITHHOLDING`; detalhamento (US federal,
  outros) permanece futuro.
- Parser Avenue real continua `DISCOVERY_REQUIRED`.
