# APP-23G-R1 — Foreign FX Event Data Model Migration

## 1. Motivação e Gap do Modelo Anterior

Na APP-23G, a fundação de caixa estrangeiro permitiu a persistência segura de depósitos (`DEPOSIT`), saques (`WITHDRAWAL`) e tarifas (`FEE`) em moeda estrangeira (USD) utilizando transações do tipo valor (`grossAmount` e `currency`).

Entretanto, identificou-se um gap estrutural no suporte a câmbio (`FX`):
- O modelo do ledger de transações (`Transaction`) é estritamente **single-currency** por transação.
- Uma operação de câmbio legítima possui **dois lados econômicos simultâneos**:
  - Uma saída de moeda de origem (ex.: `R$ 5.400,00` BRL);
  - Uma entrada de moeda de destino (ex.: `US$ 1.000,00` USD);
  - Uma taxa de conversão pactuada (ex.: `5,40` BRL/USD);
  - Uma eventual tarifa bancária/IOF em moeda explícita (ex.: `R$ 20,00` BRL ou `US$ 5,00` USD).
- Forçar uma conversão cambial na tabela `Transaction` exigiria sobrecarregar campos existentes (como `conversionRatio`), criar transações desconectadas de débito e crédito, ou adicionar ativos fictícios como tickers de moedas. Todas essas abordagens violam as diretrizes de integridade financeira do Atlas.

---

## 2. Decisão Arquitetural: Entidade Própria `FxEvent`

Optou-se pela **Opção A — Entidade própria `FxEvent`**:
1. **Isolamento de Domínio:** A tabela `transactions` permanece focada em transações e custódia de securities e eventos single-currency.
2. **Duas Pernas Nativas:** A tabela `fx_events` preserva explicitamente ambos os lados (`from_currency`, `from_amount`, `to_currency`, `to_amount`), taxa contratual e tarifa.
3. **Imutabilidade e Append-Only:** `FxEvent` é append-only; não expõe métodos de alteração ou exclusão em seu repositório.

---

## 3. Estrutura da Migration 52 (`20261120150000_add_fx_events`)

```sql
CREATE TABLE "fx_events" (
    "id" UUID NOT NULL,
    "portfolio_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "event_date" DATE NOT NULL,
    "from_currency" VARCHAR(3) NOT NULL,
    "from_amount" DECIMAL(38,18) NOT NULL,
    "to_currency" VARCHAR(3) NOT NULL,
    "to_amount" DECIMAL(38,18) NOT NULL,
    "fee_amount" DECIMAL(38,18),
    "fee_currency" VARCHAR(3),
    "rate" DECIMAL(38,18),
    "source" VARCHAR(50) NOT NULL DEFAULT 'MANUAL',
    "provider" VARCHAR(100),
    "source_reference" VARCHAR(255),
    "external_id" VARCHAR(255),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fx_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fx_events_from_amount_positive" CHECK ("from_amount" > 0),
    CONSTRAINT "fx_events_to_amount_positive" CHECK ("to_amount" > 0),
    CONSTRAINT "fx_events_rate_positive" CHECK ("rate" IS NULL OR "rate" > 0),
    CONSTRAINT "fx_events_fee_non_negative" CHECK ("fee_amount" IS NULL OR "fee_amount" >= 0),
    CONSTRAINT "fx_events_currency_pair" CHECK ("from_currency" <> "to_currency"),
    CONSTRAINT "fx_events_fee_currency_required" CHECK (
        ("fee_amount" IS NULL AND "fee_currency" IS NULL)
        OR ("fee_amount" IS NOT NULL AND "fee_currency" IS NOT NULL)
    )
);

ALTER TABLE "fx_events"
    ADD CONSTRAINT "fx_events_portfolio_id_fkey"
    FOREIGN KEY ("portfolio_id") REFERENCES "portfolios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fx_events"
    ADD CONSTRAINT "fx_events_account_id_portfolio_id_fkey"
    FOREIGN KEY ("account_id", "portfolio_id") REFERENCES "accounts"("id", "portfolio_id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "fx_events_portfolio_id_event_date_idx" ON "fx_events"("portfolio_id", "event_date");
CREATE INDEX "fx_events_account_id_idx" ON "fx_events"("account_id");
CREATE UNIQUE INDEX "fx_events_portfolio_id_provider_external_id_key"
    ON "fx_events"("portfolio_id", "provider", "external_id");
```

---

## 4. Invariantes e Regras de Conservação

1. **Conservação de Caixa Sem Dupla Contagem:**
   - O saldo de caixa não é persistido diretamente; é derivado via `PortfolioReadModelMapper.deriveCashBalances`.
   - Um evento FX debita exatamente `fromAmount` de `fromCurrency`, credita exatamente `toAmount` em `toCurrency`, e debita `feeAmount` de `feeCurrency` (quando informados).
   - Nenhuma transação fictícia de `DEPOSIT` ou `WITHDRAWAL` é criada para o FX, garantindo conservação matemática exata.
2. **Isolamento de Custódia e Custo Médio:**
   - Câmbio não altera quantidades ou posições de securities.
   - Câmbio não altera cost basis de ações ou fundos.
3. **Isolamento Fiscal:**
   - Eventos de câmbio são classificados fora do escopo de tributação de renda variável doméstica (sem impacto em DARF 6015, Lei 11.033/04 ou Lei 14.754).
4. **Convenção de Taxa (Rate):**
   - Quando informada no documento de origem, `rate` é preservada fielmente em precisão decimal arbitrária (zero floats).
   - Quando ausente, a taxa pode ser derivada no read model como `fromAmount / toAmount`, nunca gravada ficticiamente no banco.

---

## 5. Rollback e Decisão de Não-Backfill

- **Rollback:** No caso improvável de necessidade de reversão antes de existirem registros reais em produção, basta dropar a tabela `fx_events` e remover o registro correspondente em `_prisma_migrations`.
- **Decisão de Não-Backfill:** Nenhuma transação histórica dos 160 registros existentes do ledger foi reinterpretada ou alterada. A migração é estritamente aditiva.
