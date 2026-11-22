# PROJECT ATLAS — AVENUE REAL IMPORT PREPARATION (APP-23C-R2A)

**Status:** PREPARED / READY FOR HUMAN APPROVAL & OWNER SETUP  
**Target Phase:** APP-23C-R2  
**Document Date:** 2026-11-21  

---

## 1. OBJETIVO E ESCOPO

Este documento consolida a preparação técnica, as evidências de auditoria de ativos e os mapeamentos de conta necessários para habilitar a importação real controlada de eventos da **Avenue Securities LLC** no Project Atlas.

Na fase **APP-23C-R2A**, foram implementadas as fundações de segurança:
1. Extração estruturada de metadados de nota de corretagem (CUSIP, Trade#, datas, comissão, principal e líquido).
2. Resolução estrita de ativos com validação de bolsa (impedindo correspondência cega ou silenciosa em bolsas incorretas).
3. Resolução de contas de custódia com suporte à instituição Avenue em USD e detecção de ambiguidade.
4. Gating de confirmação unitária (*single-event confirmation*), eliminando a importação em lote precipitada de PDFs.
5. Preservação de 100% dos dados reais do investidor (**ZERO WRITES** no banco de produção durante a fase de preparação).

---

## 2. EVIDÊNCIAS DE IDENTIDADE DE ATIVOS (SECURITY IDENTITY)

Conforme a regra inegociável **"NO EXCHANGE GUESS"**, a bolsa de negociação de cada ativo jamais é inferida apenas pelo símbolo do ticker. A tabela abaixo registra a comprovação formal obtida junto a fontes primárias oficiais (SEC EDGAR e Investor Relations dos emissores):

| Ativo | Ticker | Bolsa (Exchange) | Evidência Oficial | CUSIP no Documento | Status no Atlas |
|---|---|---|---|---|---|
| **StoneCo Ltd. Class A Common Shares** | `STNE` | `NASDAQ` (Nasdaq Global Select Market) | SEC Form 20-F (CIK `0001745431`), registro oficial de negociação na Nasdaq e StoneCo IR | `G85158106` | Proposta de cadastro aprovada (Aguardando criação formal) |
| **Salesforce, Inc. Common Stock** | `CRM` | `NYSE` (New York Stock Exchange) | SEC Form 10-K, listagem oficial na NYSE e Salesforce IR | `79466L302` | Proposta de cadastro aprovada (Aguardando criação formal) |

### Regras de Resolução:
- Ticker `STNE` associado à bolsa `NASDAQ` resolve deterministicamente para o ativo cadastrado.
- Ativos de mesmo ticker registrados em outra bolsa (ex: BDR negociado na `B3`) são explicitamente classificados como `AMBIGUOUS` e **jamais** resolvidos silenciosamente.
- O CUSIP documentado (`G85158106`) atua como prova de auditoria e metadado de conferência visual.

---

## 3. MAPEAMENTO DE CONTAS E REFERÊNCIAS DOCUMENTAIS (ACCOUNT MAPPING)

A auditoria dos documentos reais da Avenue identificou dois identificadores distintos que não devem ser confundidos:

| Família Documental | Identificador no Documento | Significado Operacional | Mapeamento no Atlas |
|---|---|---|---|
| **Investment Account Statement** | `025847080` (9 dígitos) | Número da Conta de Investimento na Avenue Securities LLC (Introducing Broker) | Conta de Custódia: `Avenue Securities - Conta Investimento USD` |
| **Trade Confirmation** | `6AU-69434` (prefixo clearing) | Número da Conta de Custódia e Compensação na Apex Clearing Corporation (Clearing Broker) | Referência de Custódia vinculada à mesma conta `Avenue Securities - Conta Investimento USD` |

### Proposta de Cadastro para o Banco do Investidor (`atlas_local`):
- **Instituição:** `Avenue Securities LLC`
  - Tipo: `BROKER`
  - Jurisdição/País: `US`
- **Conta:** `Avenue Securities - Conta Investimento USD`
  - Moeda: `USD`
  - Status: `ACTIVE`
  - Carteira Alvo: `Carteira Principal` (`00000000-0000-4000-8000-000000000002`)

---

## 4. MATRIZ DE CAPACIDADES POR FAMÍLIA DOCUMENTAL

| Família Documental | Tipo de Evento | Pré-visualização (Preview) | Capacidade de Confirmação | Justificativa de Segurança |
|---|---|:---:|:---:|---|
| **Statement** | Snapshot de Posições | Sim | **Não** | Snapshots representam estado de fechamento de custódia, não trades. A importação como BUY geraria duplicação patrimonial. |
| **Statement** | Snapshot de Caixa | Sim | **Não** | Saldo de caixa em fechamento não é evento de aporte (DEPOSIT). Reconciliação é realizada por diferença de balanço. |
| **Statement** | Dividendos / Proventos | Sim | **Condicional (Fase Futura)** | Proventos são exibidos com discriminação de Bruto, Retenção no Exterior e Líquido. Gravação será liberada após validação de trades. |
| **Trade Confirmation** | Compra (`BUY`) / Venda (`SELL`) | Sim | **Unitária (Single-Event)** | Liberada estritamente para 1 evento selecionado com status `READY` (conta resolvida, ativo resolvido e bolsa comprovada). Importação em lote permanece proibida. |

---

## 5. INVARIANTES DO GATING DE CONFIRMAÇÃO UNITÁRIA

Para que uma linha de confirmação de operação seja gravada no livro-razão:
1. **Seleção Explícita:** O payload de confirmação deve informar obrigatoriamente `selectedRowNumber` identificando a linha exata pretendida.
2. **Status READY:** O candidato deve ter todas as dependências resolvidas (`assetId`, `accountId`, `exchange` comprovada, sem duplicatas e sem conflitos).
3. **Isolamento Fiscal:** A gravação persiste a transação em USD na carteira do investidor, com alocação estrita ao domínio internacional (`FOREIGN_TAX_UNSUPPORTED`), mantendo a apuração de IRPF brasileiro (Outubro/2026 e demais meses) 100% imune a contaminações.
4. **Idempotência por ExternalId:** O número da confirmação (`Trade#`, ex: `AVA0817`) é registrado como identificador externo canônico, prevenindo qualquer tentativa posterior de regravação duplicada.
