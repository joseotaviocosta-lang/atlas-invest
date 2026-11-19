# APP-22G-R3 — Traço de projeção: resultado canônico 4G → UI mensal

Fase: `4G → liability DTO → API → frontend mapper → components`

Escopo: **somente apresentação**. Nenhum cálculo, regra, matcher, pool, isenção ou
migration foi alterado. O resultado canônico é copiado verbatim.

## 1. Cadeia de projeção

```text
EquityMonthlyFiscalReadModel (4G)
  -> mapEquityRegimesToCategories()          apps/api/src/application/fiscal/equity-regime-category.read-model.ts
  -> GetMonthlyTaxLiabilityUseCase.execute()  apps/api/src/application/fiscal/get-monthly-tax-liability.use-case.ts
  -> GET /api/v1/fiscal/monthly/:competence/liability  (categories[] + equity)
  -> mapToMonthlyTaxLiabilityViewModel()      packages/ui/src/view-models/fiscal-liability.view-model.ts
  -> FiscalSummaryCards | MonthlyAssessmentSection | DarfGuidanceCard
```

## 2. Mapa de campos (mínimo exigido)

| 4G field | Liability DTO / API field | Frontend (VM) field | Componente |
| --- | --- | --- | --- |
| `grossSales` | `categories[].grossSales` | `grossSalesFormatted` | `MonthlyAssessmentSection` (detalhe "Alienações no mês") |
| `realizedResult` | `categories[].realizedResult` | `realizedResultFormatted` | `FiscalSummaryCards` (hero) e `MonthlyAssessmentSection` (coluna Ganho) |
| `taxableBaseBeforeLosses` | `categories[].taxableBaseBeforeLosses` | `taxableBaseBeforeLossesFormatted` | `MonthlyAssessmentSection` (detalhe "Base tributável") |
| `exemptionStatus` / `exemptionApplied` | `categories[].exemptionStatus` / `exemptionApplied` | `exemptionApplied` | `MonthlyAssessmentSection` (badge `Isenta`) e hero (subtexto) |
| `taxDue` | `categories[].taxDue` / `taxDue` (mês) | `taxDueFormatted` / `hasTaxDue` | `MonthlyAssessmentSection`, `FiscalSummaryCards`, `DarfGuidanceCard` |
| `withholdingApplied` (IRRF) | `categories[].withholdingApplied` | `withholdingAppliedFormatted` | `MonthlyAssessmentSection` (coluna IRRF) |
| `openingLossBalance` | `categories[].openingLossBalance` | `openingLossFormatted` | detalhe/diagnóstico |
| `lossApplied` | `categories[].lossApplied` | `lossAppliedFormatted` | `MonthlyAssessmentSection` (coluna Compensação) |
| `lossGenerated` | `categories[].lossGenerated` | `lossGeneratedFormatted` | detalhe/diagnóstico |
| `closingLossBalance` | `categories[].closingLossBalance` | `closingLossFormatted` | card "Prejuízos a Compensar" |
| `ruleId` | `categories[].ruleId` | `ruleId` | `MonthlyAssessmentSection` (detalhe, nunca texto principal) |
| `ruleVersion` | `categories[].ruleVersion` | `ruleVersion` | detalhe da linha |

## 3. Semântica preservada

- **Ganho realizado ≠ ganho tributável.** Em mês isento, `realizedResult = 6416` e
  `taxableBaseBeforeLosses = 0` coexistem; a UI mostra ambos (hero/tabela vs detalhe).
- **`null` ≠ `"0"`.** Categoria `PARTIAL` com `taxDue: null` renderiza `—`; zero
  autoritativo renderiza `R$ 0,00`.
- **Zero não é DARF pagável.** `hasTaxDue` exige valor estritamente não-zero; com zero,
  a UI diz `Sem imposto a recolher` / `Sem DARF Devido` e não exibe orientação de Sicalc
  nem destaca vencimento.
- **Mês parcial é declarado.** Com `status = PARTIAL`, o card de imposto usa
  `Sem imposto nas categorias completas (mês parcial)`.

## 4. Composição do mês

`categories` = linhas canônicas de FII (fundação) + linhas de regime de ações (4G).
A linha de fundação `BRAZILIAN_EQUITY` é excluída para não duplicar a apuração 4G.
A agregação mensal soma apenas líquidos já calculados; categoria sem atividade
contribui zero (a mesma regra usada pela composição 6015 para FII).
