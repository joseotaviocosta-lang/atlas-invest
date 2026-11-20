# APP-23C — Avenue international ingestion discovery

Status: `FOUNDATION` — contracts and boundaries only. **No Avenue parser exists**;
every Avenue source remains `DISCOVERY_REQUIRED` and `FOREIGN_TAX_UNSUPPORTED`.

## 1. Princípio

Avenue ≠ B3 · USD ≠ BRL · foreign withholding ≠ IRRF · foreign asset ≠
BRAZILIAN_EQUITY. Nada de Avenue pode entrar em 4G, FII, DARF 6015 ou qualquer
apuração brasileira atual.

## 2. O que a fundação já entrega

- `packages/import-engine/src/foreign-ingestion.ts` (puro, sem I/O):
  - `FOREIGN_EVENT_KINDS` (`BUY`, `SELL`, `DIVIDEND`, `WITHHOLDING`,
    `CASH_DEPOSIT`, `CASH_WITHDRAWAL`, `FX`, `FEE`, `CORPORATE_ACTION`) com
    mapeamento explícito para o ledger (`FOREIGN_EVENT_LEDGER_MAPPING`);
  - `buildForeignPreviewRow()` preservando quantidade/preço/gross/fees/
    withholding/net **verbatim** e moeda nativa;
  - `foreignAssetKey()` / `resolveForeignAsset()` — identidade por
    `exchange + ticker + currency`, sem criar ativo e sem ambiguidade silenciosa;
  - `foreignTradeMatchKey()` / `foreignDividendMatchKey()` reutilizando o
    contrato APP-23A, sempre na moeda nativa;
  - `FOREIGN_INGESTION_GAPS` + notas para os buracos conhecidos.
- UI: card Avenue em `Em preparação`, explicando USD/investimentos
  internacionais e que o cálculo tributário internacional não está disponível.
  Sem “Conectar”, sem API, sem “Suportado”.

## 3. Eventos → ledger

| Evento estrangeiro | Tipo canônico | Observação |
| --- | --- | --- |
| BUY / SELL | `BUY` / `SELL` | moeda e preço nativos |
| DIVIDEND | `DIVIDEND` | gross/withholding/net no preview; persistência só do valor |
| FEE | `FEE` | moeda nativa preservada |
| CASH_DEPOSIT | `DEPOSIT` | remessa/funding, não é compra de ativo |
| CASH_WITHDRAWAL | `WITHDRAWAL` | idem |
| WITHHOLDING | **nenhum** | `FOREIGN_WITHHOLDING`, nunca IRRF |
| FX (BRL→USD) | **nenhum** | `FX_EVENT_GAP` |
| CORPORATE_ACTION | **nenhum** | `CORPORATE_ACTION_GAP` (split/merger/spin-off) |

## 4. Identidade do ativo

`Asset(ticker, exchange, currency)` é o contrato atual (unique `(ticker,
exchange)`). Para o exterior, a fundação exige **exchange explícita**:

- `NASDAQ:AAPL:USD` ≠ `NYSE:AAPL:USD`;
- ticker sozinho **nunca** resolve;
- sem par exato → `UNKNOWN_SECURITY`/`UNKNOWN_EXCHANGE` e **nenhum ativo é criado**;
- CUSIP/ISIN não existe no schema → `SECURITY_IDENTIFIER_GAP` (documentado, sem
  migration).

Tipos existentes cobrem `STOCK`, `ETF`, `FIXED_INCOME`, `FUND`, `CASH`.
Ativos estrangeiros reutilizam esses tipos com `currency`/`exchange` estrangeiros;
não foram criados novos tipos.

## 5. Moeda e FX

- Conta Avenue é `USD`; valores permanecem em USD na ingestão.
- `ForeignFxMetadata` (`fxRate`, `fxRateDate`, `fxSource`, `convertedAmount`,
  `convertedCurrency`) é **opcional** e **derivado**: nunca obrigatório, nunca
  usado como chave de dedupe, nunca substitui o valor original.
- `Money(amount, currency)` do domínio já suporta a moeda; nenhum modelo novo.

## 6. Quantidades e datas

- Quantidades `NUMERIC(38,18)` — `0.5` e `0.123456` preservados sem arredondar.
- `date`/`settlementDate` são datas civis `YYYY-MM-DD` do documento; nenhuma
  conversão de fuso que desloque o dia.

## 7. Dividendos e withholding estrangeiro

O preview carrega `grossAmount`, `withholding` (+ `withholdingKind:
'FOREIGN_WITHHOLDING'`) e `netAmount` exatamente como no documento, sem
recálculo. O ledger de proventos guarda um único valor e **não** possui campo de
retenção estrangeira → `FOREIGN_WITHHOLDING_PERSISTENCE_GAP`. O modelo anual
brasileiro (`withheldTaxAmount`/IRRF) **não** é reutilizado para o exterior.

## 8. Caixa

`CASH` existe como tipo de ativo, mas o ledger não modela saldo de caixa como
posição. A fundação **não** cria asset fictício `USD`; registra
`CASH_MODEL_GAP` para fase futura. Extrato com saldo continua legível como
informativo, sem virar posição.

## 9. Remessas e FX

`CASH_DEPOSIT`/`CASH_WITHDRAWAL` representam funding; a conversão BRL→USD em si
(funding + exchange + fees) não tem tipo canônico — `FX_EVENT_GAP`. Nunca vira
BUY de security.

## 10. Isolamento fiscal

- `isBrazilianTaxClassificationEligible()` retorna `false` para qualquer
  combinação Avenue.
- Toda linha estrangeira carrega `taxStatus: 'FOREIGN_TAX_UNSUPPORTED'`.
- A operação Avenue não altera a Apuração Mensal brasileira (validado por
  regressão de 10/2026).

## 11. Dedupe

`statement + trade confirmation` do mesmo pedido → `POSSIBLE_DUPLICATE`;
preço/valor divergente → `CONFLICTING_SOURCE`; sem merge e sem escrita. A chave
usa moeda nativa; BRL convertido nunca participa.

## 12. Schema

`NO_SCHEMA_CHANGE`. Gaps documentados (sem migration):

| Gap | Situação |
| --- | --- |
| `Account.reference` | não necessário até documento real |
| `Asset.securityIdentifier` (ISIN/CUSIP) | `SECURITY_IDENTIFIER_GAP` |
| Retenção estrangeira persistida | `FOREIGN_WITHHOLDING_PERSISTENCE_GAP` |
| Saldo de caixa USD | `CASH_MODEL_GAP` |
| Evento de FX/remessa | `FX_EVENT_GAP` |
| Eventos corporativos estrangeiros | `CORPORATE_ACTION_GAP` |
| `IntegrationRun.fileSha256/parserVersion` | só com parser real |

## 13. Desconhecidos (exigem amostra)

- Se o extrato Avenue separa posições, transações e caixa em seções distintas.
- Como a conta é identificada (número, apelido, últimos dígitos).
- Semântica exata de fees (por ordem vs mensal) e de withholding (linha própria
  vs líquido).
- Se o relatório de rendimentos traz gross e withholding separados.
- Data usada para o câmbio (trade date vs settlement).

## 14. Amostras necessárias (APP-23C-R1)

1. Extrato de um mês (pode ser parcial/anônimo; não é necessário saldo total).
2. Uma confirmação/nota de ordem.
3. Relatório mensal de rendimentos.

A fase R1 começa por fingerprint de layout, dicionário de campos, semântica de
datas/moeda/ticker/exchange/fees/withholding, versão do parser, fixture sintética
anonimizada, preview e validação humana — sem escrita no ledger.

## 14b. Persistência (APP-23E)

Compra e venda estrangeiras passaram a ser persistidas no ledger canônico pelo Modelo do Atlas (moeda nativa, frações exatas, ativo por exchange+ticker+currency). A jurisdição é derivada de exchange+moeda e a operação nunca entra nos motores brasileiros. Proventos com retenção e eventos de caixa seguem prévia-apenas. O parser Avenue real continua DISCOVERY_REQUIRED.

## 14c. Mapeamento de seções do extrato (preparação)

| Seção futura | Destino |
| --- | --- |
| Posições | ativo/quantidade (exchange+ticker+currency) |
| Ordens/negociações | BUY/SELL |
| Rendimentos | DIVIDEND com bruto/retenção/líquido |
| Caixa | DEPOSIT/WITHDRAWAL/FEE (saldo derivado) |
| Remessas/câmbio | FX — prévia-apenas até existir modelo de dois lados |
| Ajustes corporativos | não suportados |

## 15. Fora de escopo

Motor de imposto estrangeiro, IRPF internacional, lógica cambial fiscal,
calculadora de ganho de capital, imposto americano, Open Finance e qualquer
conector automático.
