# Atlas Universal Investment Import Template (APP-23D)

Formato oficial de importação manual do Atlas. É um **transporte** — não é
backup, não é extrato da corretora e não é um segundo motor de importação.
Todos os dados passam pelo mesmo fluxo: `detect → parse → normalize → preview →
validate → dedupe → confirm`.

## 1. Arquivos

| Formato | Nome | Observação |
| --- | --- | --- |
| XLSX | `Atlas_Importacao_Investimentos.xlsx` | recomendado (abas Operacoes/Instrucoes/Listas/Exemplos) |
| CSV | `Atlas_Importacao_Investimentos.csv` | somente a aba Operacoes (cabeçalho) |

Baixe em **Importar → Modelo de importação do Atlas**. O horário local de
download não importa: o arquivo é idêntico para todos.

## 2. Versão do layout

`template_version = 1` é obrigatório em todas as linhas. O parser falha fechado
quando a versão não é suportada (`UNSUPPORTED_TEMPLATE_VERSION`). Mudanças
incompatíveis exigem uma nova versão; nunca reinterpretamos uma coluna existente.

## 3. Colunas

Obrigatórias:

| Coluna | Conteúdo |
| --- | --- |
| `template_version` | `1` |
| `institution` | `NUBANK`, `AVENUE`, `B3` ou nome exato da corretora |
| `account` | nome da conta no Atlas |
| `date` | data civil `YYYY-MM-DD` |
| `event_type` | `BUY`, `SELL`, `DIVIDEND`, `DEPOSIT`, `WITHDRAWAL`, `FEE` |
| `asset` | ticker/símbolo |
| `exchange` | `B3` para ativos brasileiros; obrigatória no exterior (ex.: `NASDAQ`) |
| `currency` | `BRL` ou `USD` |
| `quantity` | decimal com ponto (ex.: `0.5`) |
| `unit_price` | decimal com ponto |
| `gross_amount` | valor bruto |
| `fees` | custos na moeda nativa |

Opcionais: `asset_type` (STOCK/ETF, usado para criar ativo estrangeiro), `settlement_date`, `withholding`, `withholding_kind`, `net_amount`,
`external_id`, `description`, `source_reference`, `notes`.

Colunas desconhecidas são ignoradas e reportadas; colunas duplicadas são
rejeitadas. A ordem das colunas não importa.

## 4. Decimais e datas

- Formato oficial: ponto decimal, sem separador de milhar (`1050.00`).
- `1,23`, `NaN`, `Infinity` e `1e3` são rejeitados (`INVALID_DECIMAL`).
- Datas apenas `YYYY-MM-DD`; `01/02/2026` ou `2026-02-30` são rejeitados
  (`INVALID_DATE`). Nada de interpretação ambígua de locale.

## 5. Instituição, conta e ativo

- A instituição é **preservada**; não é derivada do arquivo nem da B3.
- A conta é resolvida por nome exato no portfólio; mais de uma conta compatível
  vira `AMBIGUOUS`/revisão — nunca se escolhe a primeira.
- O ativo nunca é criado a partir do template quando a identidade é insuficiente
  (ticker + exchange + currency). Ativo brasileiro não é duplicado por
  instituição: posições se separam por conta.

## 6. Matriz de capacidade (hoje)

| Evento | Prévia | Confirmar (Brasil) | Confirmar (Exterior) | Tributo |
| --- | --- | --- | --- | --- |
| BUY / SELL | sim | **sim** (BRL) | **sim** (USD/estrangeiro) | motor BR apenas para BRL; exterior `FOREIGN_TAX_UNSUPPORTED` |
| DIVIDEND sem retenção | sim | **sim** (BRL) | não | motor BR existente |
| DIVIDEND com retenção | sim | não (IRRF) | **sim** (USD, `FOREIGN_WITHHOLDING`) | exterior `FOREIGN_TAX_UNSUPPORTED` |
| DEPOSIT / WITHDRAWAL / FEE | sim | **sim** (nativo) | **sim** (nativo) | fora do escopo |
| FX | sim (unsupported) | não | não | `FX_EVENT_GAP` |
| CORPORATE_ACTION | sim (unsupported) | não | não | `CORPORATE_ACTION_GAP` |

A jurisdição fiscal é derivada de exchange + moeda (APP-23E). Operações
estrangeiras de compra/venda são persistidas com moeda nativa e quantidade
fracionária; sset_type é obrigatório apenas quando o ativo ainda não existe
(sem ele, a linha fica em revisão e nada é criado). Ativos fora de BVMF/B3 nunca
entram no 4G, FII ou DARF 6015 — a posição existe, o tributo brasileiro não.
Proventos estrangeiros e qualquer linha com retenção continuam prévia-apenas.

## 7. Retenção

`withholding` + `withholding_kind = FOREIGN_WITHHOLDING` (nunca IRRF). Qualquer
linha com retenção é prévia-apenas: o Atlas não grava provento descartando a
retenção (`DO NOT LOSE DATA`).

## 8. Duplicidade e proveniência

- `source = ATLAS_UNIVERSAL_TEMPLATE`; `source_reference` livre (ex.:
  “Avenue statement 2026-10”).
- Um trade do template e o mesmo trade vindo de um arquivo B3 colidem na chave
  econômica e aparecem como `POSSIBLE_DUPLICATE`; divergência de valor vira
  `CONFLICTING_SOURCE`. Nada é mesclado automaticamente.
- `external_id` é opcional e ajuda a idempotência por fonte.

## 9. Confirmação

Somente linhas `READY` são gravadas. Linhas `UNSUPPORTED`/`INVALID` aparecem no
recibo como não importadas. Nada é confirmado automaticamente: a prévia é
obrigatória.

## 10. Exemplos

A aba `Exemplos` traz linhas sintéticas (Brasil, exterior e dividendo), sempre
rotuladas `EXEMPLO — REMOVER ANTES DE IMPORTAR`. A aba `Operacoes` nasce vazia:
exemplos nunca são importáveis por acidente.

## 11. Adapters futuros

Parser Nubank e parser Avenue devem produzir `CanonicalInvestmentImportRow` e
seguir o mesmo caminho — sem gerar XLSX para depois reler. O template é
transporte; o normalizador é o contrato.

## 12. Fora de escopo

Open Finance, conexão bancária, APIs proprietárias, tributação internacional,
conversão cambial fiscal, eventos corporativos estrangeiros e PDFs próprios.
