# Foreign cash & FX foundation (APP-23G)

## 1. Semântica

| Fato | Ledger | Efeito em posição | Fiscal |
| --- | --- | --- | --- |
| `DEPOSIT` | tipo `DEPOSIT`, moeda nativa, sem ativo | nenhum | fora do escopo |
| `WITHDRAWAL` | tipo `WITHDRAWAL` | nenhum | fora do escopo |
| `FEE` | tipo `FEE` | nenhum | fora do escopo |
| `FX` (BRL↔USD) | **sem tipo canônico** | nenhum | fora do escopo |
| Dividendos | `DIVIDEND` (+ retenção em `taxes`) | nenhum | isolado (foreign) |

Caixa **não** é um ativo fictício: não existe ticker `USD`/`CASH`. Depósitos,
retiradas e tarifas são eventos value-only na moeda nativa, com o mesmo
`accountId` da custódia.

## 2. Saldo derivado

O saldo **não é persistido**: `PortfolioReadModelMapper.deriveCashBalances()`
soma os eventos de caixa por `accountId + currency` (`INFLOW` soma, `OUTFLOW`
subtrai) e expõe no `GET /portfolios/:id/state`:

- `cashBalances`: `{ accountId, currency, balance }[]` — nunca consolidado entre
  moedas;
- `cashTotalsByCurrency`: `{ currency, balance }[]` — totais por moeda.

Dividendos **não** entram no saldo derivado (evita dupla contagem: o rendimento
já é um evento próprio). Sem saldo inicial persistido, o saldo começa em zero na
inception do ledger; um statement futuro que traga saldo final exigirá
reconciliação (`CASH_SNAPSHOT_DISCOVERY_REQUIRED`).

## 3. Importação

`DEPOSIT`, `WITHDRAWAL` e `FEE` são confirmáveis pelo Modelo do Atlas quando
trazem conta, data, moeda e valor. Requisitos: `gross_amount` obrigatório; ativo
opcional. Idempotência pela impressão digital de caixa
(`portfolio+account+tipo+data+valor+moeda`), independente de `external_id`.

## 4. FX — decisão

FX **não** é representável com fidelidade hoje. Um evento BRL→USD precisa de
dois lados (moeda/valor de origem e destino), taxa, data e tarifa; o ledger atual
tem uma única moeda por transação e nenhum campo para o segundo lado. Alongar
`amount`/`conversionRatio` para isso seria sobrecarga semântica (proibida).

Portanto: **FX permanece prévia-apenas** (`UNSUPPORTED_EVENT`). Proposta mínima
para fase futura (migração **não autorizada** nesta fase):

```
fx_events
  id, portfolio_id, account_id,
  from_currency, from_amount,
  to_currency, to_amount,
  fx_rate (opcional, informado),
  event_date, fee_amount (opcional), fee_currency (opcional),
  source, source_reference, external_id, notes, created_at
```

Alternativa: estender `transactions` com `from_currency/from_amount/to_*` —
rejeitada por transformar a tabela do ledger em duas entidades distintas.

## 5. Isolamento

Eventos de caixa não alteram quantidade, custo médio, rendimentos nem a projeção
fiscal brasileira (não são `SALE`/`INCOME`; permanecem `CASH_FLOW`). Nenhum
somatório BRL+USD é produzido.

## 6. Dedupe

- Caixa: chave econômica `conta + data + tipo + valor + moeda` (fonte fora).
- FX (quando existir): `conta + data + from(cur/valor) + to(cur/valor)`; taxa
  divergente = `CONFLICTING_SOURCE`.
- Sem merge automático.

## 7. Proveniência

`source = ATLAS_UNIVERSAL_TEMPLATE` (futuro `AVENUE_INVESTMENT_STATEMENT`),
`source_reference` e `external_id` preservados.

## 8. Limitações

- Sem saldo snapshot/reconciliação; saldo é derivado de eventos desde zero.
- Sem FX, sem remessas entre contas, sem conta bancária externa fictícia.
- Sem efeito de caixa automático em BUY/SELL (o modelo não infere saldo de
  negociação).
- Sem tributo internacional.
