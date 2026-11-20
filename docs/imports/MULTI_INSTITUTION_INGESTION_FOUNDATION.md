# APP-23A — Multi-institution ingestion foundation

Status: `FOUNDATION` — contracts, capability catalogue, detector and preview
vocabulary. **No parser for Nubank or Avenue exists in this phase**, by design.

## 1. Official capabilities (discovery)

| Institution | Source | What it provides | Format | Notes |
| --- | --- | --- | --- | --- |
| B3 (Área do Investidor) | Manual export | posições, movimentações, negociações, rendimentos, extratos, informações por instituição | PDF, XLSX | API existe apenas no modelo **B2B**; não há API pessoal gratuita |
| Nubank | Notas de negociação; nota padrão Sinacor sob solicitação; extratos | bolsa, CDB, Tesouro Direto, LCI/LCA, fundos | PDF | Notas de CDB individuais; Caixinhas **não** aparecem na B3 |
| Avenue | Extrato da conta de investimentos, notas, relatórios mensais de rendimentos e de ganhos de capital, relatório anual | ações/ETFs (inclusive fracionários), dividendos, custos, saldo | PDF | Conta em USD; retenção estrangeira |

Caixinhas/cofrinhos: a B3 informa que aplicações automáticas não são
disponibilizadas na Área do Investidor → `NUBANK_CAIXINHA` é fonte independente,
`DISCOVERY_REQUIRED`.

## 2. Architecture decisions

### 2.1 Institution ≠ Source ≠ Market

- **Institution** = quem custodia (Nubank, Avenue).
- **Source** = documento/transporte que produziu a evidência (export B3, nota
  Nubank, extrato Avenue).
- **Market** = bolsa (B3).

A B3 é `MARKET_INFRASTRUCTURE`. Um export da B3 pode descrever posições
custodiadas no Nubank: a instituição de custódia vem do **campo do documento**
(`custodyInstitutionSource: 'DOCUMENT_FIELD'`), nunca do emissor do arquivo.
Fontes Nubank/Avenue têm custódia fixa (`FIXED`).

### 2.2 Nubank vs NuInvest

Uma única instituição (`NUBANK`). "NuInvest" e "Nu Pagamentos" são aliases.
Criar `NUINVEST` duplicaria a mesma custódia e dividiria posições. A decisão é
aplicada por `resolveCanonicalInstitution()`; rótulos desconhecidos retornam
`null` (nunca são adivinhados).

### 2.3 B3 API

`B3_API` permanece `NOT_AVAILABLE_TO_PERSONAL_PILOT` (modelo B2B). O produto não
oferece conexão automática e o hub não exibe botão "Conectar".

### 2.4 Idempotência e dedupe entre fontes

- Identidade de arquivo: `filename + source + SHA-256 + instituição + conta +
  período + parserVersion` (já previsto pelo pipeline existente; `IntegrationRun`
  registra `fileName`/`source`/`provider`).
- Identidade canônica de transação: fingerprint SHA-256 existente
  (`canonicalFingerprint` / `probableMatchKey`).
- **Cross-source**: `crossSourceMatchKey()` monta a chave econômica sem a fonte —
  o mesmo trade reportado pela B3 e pela nota Nubank colide e é classificado como
  `POSSIBLE_DUPLICATE` (valores idênticos) ou `CONFLICTING_SOURCE` (valores
  divergentes). **Nenhum merge automático**: a detecção apenas reporta.

### 2.5 Preview-first

`file → detect → parse → normalize → preview → validate → confirm`. Nenhum
import grava no ledger nesta fase. `detectImportSource()` é deliberadamente
conservador: documentos Nubank/Avenue retornam `DISCOVERY_REQUIRED`, nunca
"detectado"; formatos desconhecidos retornam `UNSUPPORTED_FORMAT`.

### 2.6 Moeda e precisão

- Moeda nativa preservada em conta, ativo e transação (BRL/USD).
- Nenhuma conversão destrutiva USD→BRL; FX é derivado, opcional e posterior.
- Quantidades decimais exatas (38,18) — ações fracionárias suportadas.
- Datas civis `YYYY-MM-DD`, sem deslocamento de fuso.

### 2.7 Isolamento fiscal

Ativos estrangeiros **nunca** entram em `BRAZILIAN_EQUITY` (4G), FII ou DARF
6015. `isBrazilianTaxClassificationEligible()` barra fonte estrangeira ou
instituição fora do Brasil; o parser futuro deve falhar fechado
(`FOREIGN_TAX_UNSUPPORTED`). Sem motor de imposto estrangeiro nesta fase.

## 3. Source catalogue (authoritative)

`packages/import-engine/src/institution-sources.ts`

| id | família | emissor | status | taxStatus |
| --- | --- | --- | --- | --- |
| `B3_INVESTOR_EXPORT` | B3_MANUAL_EXPORT | B3 | FOUNDATION | BR_EXISTING_ENGINE |
| `B3_API` | B3_API | B3 | NOT_AVAILABLE_TO_PERSONAL_PILOT | BR_EXISTING_ENGINE |
| `GENERIC_CSV` | GENERIC_CSV | B3 | FOUNDATION | BR_EXISTING_ENGINE |
| `NUBANK_TRADE_NOTE` | NUBANK_DOCUMENT | NUBANK | DISCOVERY_REQUIRED | BR_EXISTING_ENGINE |
| `NUBANK_FIXED_INCOME_NOTE` | NUBANK_DOCUMENT | NUBANK | DISCOVERY_REQUIRED | OUT_OF_SCOPE |
| `NUBANK_INVESTMENT_STATEMENT` | NUBANK_DOCUMENT | NUBANK | DISCOVERY_REQUIRED | OUT_OF_SCOPE |
| `NUBANK_CAIXINHA` | NUBANK_DOCUMENT | NUBANK | DISCOVERY_REQUIRED | OUT_OF_SCOPE |
| `AVENUE_INVESTMENT_STATEMENT` | AVENUE_DOCUMENT | AVENUE | DISCOVERY_REQUIRED | FOREIGN_TAX_UNSUPPORTED |
| `AVENUE_TRADE_CONFIRMATION` | AVENUE_DOCUMENT | AVENUE | DISCOVERY_REQUIRED | FOREIGN_TAX_UNSUPPORTED |
| `AVENUE_INCOME_REPORT` | AVENUE_DOCUMENT | AVENUE | DISCOVERY_REQUIRED | FOREIGN_TAX_UNSUPPORTED |
| `AVENUE_CAPITAL_GAINS_REPORT` | AVENUE_DOCUMENT | AVENUE | DISCOVERY_REQUIRED | FOREIGN_TAX_UNSUPPORTED |
| `AVENUE_ANNUAL_REPORT` | AVENUE_DOCUMENT | AVENUE | DISCOVERY_REQUIRED | FOREIGN_TAX_UNSUPPORTED |

## 4. Capability matrix

| Institution | Asset family | Best source | Parser status | Tax status |
| --- | --- | --- | --- | --- |
| Nubank | B3 listed (ações, FII, ETF, BDR) | B3 export | FOUNDATION (pipeline existente) | motores BR existentes (4G/FII/6015) |
| Nubank | CDB | Nubank note | DISCOVERY_REQUIRED | OUT_OF_SCOPE |
| Nubank | LCI/LCA | Nubank note | DISCOVERY_REQUIRED | OUT_OF_SCOPE |
| Nubank | Tesouro Direto | B3 export (quando coberto) / Nubank | DISCOVERY_REQUIRED | OUT_OF_SCOPE |
| Nubank | Fundos | Nubank document | DISCOVERY_REQUIRED | OUT_OF_SCOPE |
| Nubank | Caixinhas | Nubank (fora da B3) | DISCOVERY_REQUIRED | OUT_OF_SCOPE |
| Avenue | US equities/ETFs | Investment statement / trade confirmation | DISCOVERY_REQUIRED (foundation APP-23C: preview + identidade `exchange+ticker+currency`) | FOREIGN_TAX_UNSUPPORTED |
| Avenue | Dividendos | Income report / statement | DISCOVERY_REQUIRED (foundation APP-23C: gross/withholding/net no preview) | FOREIGN_TAX_UNSUPPORTED |
| Avenue | Ganhos de capital | Capital gains report | DISCOVERY_REQUIRED | FOREIGN_TAX_UNSUPPORTED |
| Avenue | Caixa (saldo USD) | Investment statement | DISCOVERY_REQUIRED — `CASH_MODEL_GAP` | OUT_OF_SCOPE |
| Avenue | Remessa/FX BRL→USD | — | DISCOVERY_REQUIRED — `FX_EVENT_GAP` | OUT_OF_SCOPE |
| Avenue | Eventos corporativos | — | DISCOVERY_REQUIRED — `CORPORATE_ACTION_GAP` | FOREIGN_TAX_UNSUPPORTED |

## 5. Schema audit (decision: NO_SCHEMA_CHANGE)

Já suportado hoje:

- `Institution(id, name, type, country)` e `Account(portfolioId, institutionId,
  name, currency)` — conta sempre vinculada a uma instituição e a uma carteira;
- `Asset(ticker, name, type, currency, exchange)` com unicidade
  `(ticker, exchange)` — identidade suporta `market/venue + symbol` e moeda;
- `Transaction(currency)` — moeda nativa por transação;
- quantidades/custos `NUMERIC(38,18)` — frações exatas;
- `IntegrationRun(source, provider, environment, fileName, ...)` — proveniência
  de execução;
- `Transaction.provider` + `externalId` — idempotência por arquivo/fonte.

Campos **ausentes**, deliberadamente adiados (não criar migration prematura):

| Campo | Onde faria falta | Fase |
| --- | --- | --- |
| `Account.reference` / `accountNumber` | casar conta do extrato com a conta do Atlas | APP-23B/C (com layout real) |
| `Account.type` (INVESTMENT/SAVINGS/…) | distinguir conta corrente vs investimento | APP-23B |
| `Institution.code` | identificador estável persistido | APP-23B (após dedupe de instituições existentes) |
| `Asset.securityIdentifier` (ISIN/CUSIP) | identidade além de ticker no exterior | APP-23C |
| `IntegrationRun.fileSha256` / `parserVersion` | idempotência de arquivo | APP-23B (o SHA-256 já existe no preview) |

Como o produto hoje **não ingere** nenhum documento Nubank/Avenue, nenhum
desses campos é necessário para a fundação; criá-los agora seria migração
especulativa. `Institution` também não tem unicidade por nome — deduplicar
instituições será pré-requisito da primeira importação real (APP-23B).

## 6. Unknowns requiring a real sample

- Layout exato das notas Nubank (Sinacor vs resumo) e dos extratos de CDB.
- Como o Nubank identifica a conta/custódia e se o número aparece no documento.
- Layout do extrato Avenue (posições vs transações no mesmo PDF).
- Semântica de retenção estrangeira (comentário fiscal vs valor retido).
- Representação de Tesouro Direto na B3 (posição vs movimentação vs rendimento).
- Se o export B3 inclui a instituição em todas as linhas ou apenas em algumas.

## 7. Required samples (próximas fases)

1. B3 — export de negociações (já suportado), movimentação e relatório anual.
2. Nubank — uma nota de negociação + uma nota de CDB.
3. Avenue — extrato da conta + um relatório mensal de rendimentos.

Cada parser futuro começa por: layout fingerprint, dicionário de campos,
invariantes, versão do parser, fixture sintética, preview e validação humana.

## 8. Out of scope (explicit)

- Parsers reais Nubank/Avenue.
- Importação automática/agendada de arquivos.
- Motor de imposto estrangeiro.
- Consolidação cambial (FX) de carteira.
- Caixinhas como posição de investimento.
