# Fronteira de classificação fiscal de ativos estrangeiros (APP-23E)

## 1. Caminho atual (antes)

```
Transaction → assetId → asset.type → resolveTaxAssetCategory(type) → categoria fiscal
```

`packages/tax-engine/src/asset-classification.ts` mapeia `STOCK → BRAZILIAN_EQUITY`
sem consultar exchange, moeda ou jurisdição. Um `AAPL` (NASDAQ, USD) entraria no
motor 4G/DARF como se fosse ação brasileira.

## 2. Risco

- Compra/venda estrangeira geraria ganho tributável brasileiro fabricado.
- Ações de FII/6015 seriam contaminadas.
- Nenhum dado persistido distinguia os universos fiscais.

## 3. Regra de isolamento (canônica)

`packages/domain/src/ledger/tax-jurisdiction.ts`:

| Exchange | Moeda | Jurisdição |
| --- | --- | --- |
| BVMF, B3, Bovespa (normalizados) | qualquer | `BRAZIL` |
| qualquer outra exchange explícita | qualquer | `FOREIGN` |
| ausente/vazia | qualquer | `UNKNOWN` |

- **Instituição e conta nunca participam** da decisão: uma corretora brasileira
  pode custodiar ativo estrangeiro.
- **Moeda sozinha nunca decide**: USD sem exchange é `UNKNOWN`.
- `UNKNOWN` falha fechado: não é brasileiro.

`isForeignOrUnknownTaxAsset()` exclui o ativo de todo motor fiscal brasileiro;
`isBrazilianTaxAsset()` (BVMF/B3) mantém os ativos legítimos elegíveis.

## 4. Ponto de aplicação (routing, não cálculo)

`apps/api/src/application/fiscal/tax-jurisdiction.filter.ts` filtra as transações
**antes** de qualquer projeção:

- `get-monthly-tax-liability` (4B, 4G e composição 6015);
- `get-monthly-tax-state`;
- `get-tax-input-readiness`;
- `get-annual-investment-income-summary`;
- `get-annual-position-report`.

Transações sem ativo (depósito, retirada, taxa) permanecem: não têm categoria.
Ativos fora de `BRAZIL` não geram categoria, bucket de prejuízo nem liability — e
também não degradam o status do mês brasileiro.

## 5. Compatibilidade

- Ativos B3 reais usam exchange `BVMF` e moeda `BRL` → `BRAZIL` (sem regressão).
- Custódia Nubank de ativo B3 continua brasileira (a instituição é irrelevante).
- Nenhuma fórmula de 4G, FII, 6015, IRPF ou alta renda foi alterada.

## 6. Decisão de schema

**`NO_SCHEMA_CHANGE`** — `Asset.exchange` + `Asset.currency` já são persistidos e
suficientes para provar a jurisdição. Não foi criada coluna de jurisdição: ela é
derivada, determinística e testada, evitando divergência entre campo e regra.

## 7. Persistência de operações estrangeiras

Compra/venda estrangeira é persistida no ledger canônico com moeda nativa e
quantidade fracionária; o replay/custo operam na moeda do ativo (sem conversão
BRL). Ela **não** entra no fiscal brasileiro, por construção.

## 8. Withholding estrangeiro

Continua sem campo persistido (`FOREIGN_WITHHOLDING_PERSISTENCE_GAP`): o preview
preserva gross/withholding/net, mas a confirmação de provento com retenção fica
bloqueada. Nunca há descarte silencioso nem conversão para IRRF.

## 9. Gaps remanescentes

- Caixa USD (`CASH_MODEL_GAP`), remessas/FX (`FX_EVENT_GAP`), eventos
  corporativos estrangeiros (`CORPORATE_ACTION_GAP`), identificador ISIN/CUSIP.
- Relatórios anuais estrangeiros e qualquer cálculo tributário internacional
  permanecem fora de escopo.
