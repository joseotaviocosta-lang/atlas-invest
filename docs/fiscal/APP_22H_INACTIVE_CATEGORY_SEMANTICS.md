# APP-22H — Semântica de categoria inativa na apuração mensal (PILOT-011)

## 1. Pergunta

> Uma categoria FII sem evento tributável no mês deve participar do cálculo de
> completude mensal e exigir comprovação de IRRF?

Resposta: **não**. A exigência de retenção é *event-scoped* (nasce de uma
alienação na competência); um saldo de prejuízo acumulado não é atividade
tributável do mês.

## 2. Evidência real 10/2026 (read-only)

| item | valor |
| --- | --- |
| Alienações de FII | 0 |
| Compras de FII | 9 (IRIM11 ×2, SNAG11, SNCI11, SNEL11 ×2, SNFZ11 ×2, VGIP11) |
| Rendimentos de FII | 0 |
| Prejuízo FII de abertura | R$ 145,17 |
| Prejuízo FII de fechamento | R$ 145,17 |
| IRRF de FII | inexistente (não há venda) |
| Alienações de ações | 3 (SAPR4 07/10; ITSA4, JHSF3 08/10) |

## 3. Como a categoria era ativada (antes)

`packages/tax-engine/src/liability.ts`:

1. `keys = buckets ∪ openingLossByKey` — a categoria é materializada **apenas**
   para não perder o saldo (`// Ensure categories that only carry an opening loss
   are still reported.`).
2. O issue era adicionado de forma **incondicional** à existência de evento:

```ts
if (components?.withholding?.ratePercentage !== undefined &&
    withholdingAvailable.isZero() && !blocked) {
  issues.add('MISSING_REQUIRED_WITHHOLDING');
}
```

Resultado: categoria inativa (sem venda) → `withholdingAvailable = 0` →
`MISSING_REQUIRED_WITHHOLDING` → `PARTIAL` → mês `PARTIAL`.

## 4. Regra de atividade (canônica, agora explícita)

`TaxCategoryMonthlyResult.hasActivity` (`liability-types.ts`):

> `true` somente quando a competência teve ao menos um evento fiscal relevante
> (`SALE` ou `INCOME`). Categoria materializada apenas por saldo de abertura é
> **inativa**.

O mesmo critério já existia, de forma implícita, na composição 6015
(`equity-6015-composition.ts`, `fiiComponent`): categoria sem atividade não
bloqueia a composição. A camada mensal agora usa exatamente a mesma regra
(`monthly-category-activity.ts`), sem duplicação.

## 5. Correções

1. **Engine (`liability.ts`)** — a exigência de IRRF passa a ser *sale-scoped*:

```ts
if (components?.withholding?.ratePercentage !== undefined &&
    bucket.hasSales && ...) { issues.add('MISSING_REQUIRED_WITHHOLDING'); }
```

Nenhum valor monetário, alíquota, base, compensação ou retenção aplicada mudou.

2. **Agregação mensal (`get-monthly-tax-liability.use-case.ts`)** — status e
   issues do mês passam a ser derivados das linhas canônicas efetivamente
   apresentadas (após a substituição da linha de fundação de ações pela linha
   canônica do 4G, APP-22G-R2). Categoria inativa conta como resolvida;
   competência sem nenhuma categoria ativa é `NO_ACTIVITY` (nunca `COMPLETE`
   fabricado).

3. **UI** — a linha inativa permanece visível (é a origem do saldo), mas sem
   fingir apuração: alíquota/ganho/compensação/IRRF como `—` e a legenda
   `Sem operações tributáveis no mês`. O saldo continua no card de prejuízos.

## 6. O que permanece estrito

- Venda de FII sem IRRF canônico → `MISSING_REQUIRED_WITHHOLDING` → `PARTIAL`,
  `taxDue = null` (fail-closed preservado).
- Venda de FII com IRRF canônico → resultado normal (`COMPLETE`).
- `null` (desconhecido/não determinado) ≠ `"0"` (zero conhecido) ≠
  `NOT_APPLICABLE` (sem evento que exigisse o dado).
- Saldo de prejuízo FII preservado e transportado entre meses sem atividade.
- Nenhuma regra fiscal, alíquota, matcher, base de custo, pool ou migration
  alterada.
