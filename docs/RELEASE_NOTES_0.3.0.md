# Notas de Lançamento — Project Atlas 0.3.0 (Estável)

**Data de Lançamento:** 16 de Novembro de 2026  
**Versão:** `0.3.0`  
**Tag:** `v0.3.0`  
**Alvo da Tag:** `72a1525d61b59ce93f2891c9b39fd128a39a50f6` (Commit Executável)  
**Status:** ESTÁVEL (STABLE RELEASE)

---

## 1. Visão Geral

A versão **Atlas 0.3.0** representa uma grande evolução funcional nas capacidades analíticas, fiscais e operacionais do produto para o investidor brasileiro, consolidando o motor de exportação multi-planilha em formato aberto Excel (OpenXML), a visualização anual de suporte para IRPF (Bens e Direitos e Rendimentos) e atalhos globais de teclado integrados à experiência desktop de alta produtividade.

---

## 2. Principais Novidades e Recursos

### 2.1 Multi-Sheet Excel Engine (`Posições`, `Proventos`, `Movimentações`)
- Gera arquivos `.xlsx` nativos contendo três abas integradas:
  1. **Posições:** Visão consolidada de custódia com ticker, classe de ativo, quantidade, custo médio unitário, custo total histórico, valor de mercado atualizado (quando disponível) e resultado não-realizado.
  2. **Proventos:** Histórico completo de dividendos, juros sobre capital próprio (JCP) e rendimentos recebidos, categorizados por ativo, data de pagamento e valor líquido.
  3. **Movimentações:** Registro integral de transações com data do negócio, tipo de operação (`BUY`, `SELL`, `SPLIT`, etc.), quantidade, preço unitário, taxas e valor líquido.
- Proteção nativa contra injeção de fórmulas (escape de prefixos `=`, `+`, `-`, `@`).
- Alinhamento de tipos estritamente decimais (sem float) e formatação monetária padrão BRL (`R$ #,##0.00`).

### 2.2 Documento de Suporte e Conferência IRPF Anual
- Integração da leitura analítica anual baseada no motor `@atlas/tax-engine`.
- **Bens e Direitos:** Posições em 31/12 do ano-calendário pelo **custo histórico de aquisição** em conformidade com as regras da Receita Federal do Brasil (RFB) — nunca utilizando valor de mercado.
- **Rendimentos:** Consolidação de rendimentos isentos e não tributáveis (dividendos) e sujeitos à tributação exclusiva/definitiva (JCP).
- Transparência jurídica: Aviso claro de que se trata de documento de suporte e conferência, cabendo a responsabilidade final da declaração ao contribuinte.

### 2.3 Ergonomia e Atalhos Globais de Teclado
- Navegação instantânea pelas 5 abas canônicas:
  - `Ctrl + 1`: Hoje (`/today`)
  - `Ctrl + 2`: Carteira (`/portfolio`)
  - `Ctrl + 3`: Mercado (`/market`)
  - `Ctrl + 4`: Fiscal (`/tax`)
  - `Ctrl + 5`: IA (`/ai`)
- Ações rápidas:
  - `Ctrl + E`: Exportar Carteira (Excel Multi-Sheet)
  - `Esc`: Fechar modais / cancelar operações
- **Input Safety Guard:** Prevenção contra disparo acidental de atalhos durante digitação em campos de entrada (`input`, `textarea`, `select`).

---

## 3. Segurança, Integridade e Arquitetura

- **Isolamento de Rede:** Loopback estrito `127.0.0.1:3001` (API) e `127.0.0.1:5434` (PostgreSQL local). Zero exposição pública ou `0.0.0.0`.
- **Precisão Arbitrária:** Cálculos e totalizadores utilizam `decimal.js` encapsulado pelo domínio. Ponto flutuante IEEE 754 proibido em dados financeiros.
- **Ledger Append-Only:** 50 migrações intactas no banco de dados. Transações do ledger permanecem estritamente imutáveis.
- **Backup e Restauração:** Compatibilidade garantida entre versões `0.1.x`, `0.2.x` e `0.3.0`.

---

## 4. Artefato de Distribuição

- **Instalador Standalone:** `release/0.3.0/Atlas_0.3.0_x64-setup.exe`
- **Tamanho:** `44.017.922 bytes`
- **SHA-256:** `FE118A677E7E51BDFB785889F9EF3097943416B3E136D4896F96B2F0FD8971E0`
- **Assinatura:** `UNSIGNED_CONTROLLED_RELEASE`
