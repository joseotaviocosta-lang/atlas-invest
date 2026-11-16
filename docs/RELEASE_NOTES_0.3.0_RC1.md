# Project Atlas — Release Notes 0.3.0-rc.1

## 0.3.0 Release Candidate 1 — Reporting & Ergonomics Expansion

Data de Homologação: 16 de Novembro de 2026  
Status: RELEASE_CANDIDATE  
Versão do Banco de Dados: 50 Migrations (Zero Schema Change)

---

### Visão Geral

O Atlas 0.3.0-rc.1 consolida a expansão das capacidades de auditoria, exportação multi-sheet, apoio ao preenchimento de obrigações tributárias anuais e ergonomia desktop para investidores individuais no ecossistema local.

---

### Principais Capacidades da Linha 0.3.0

#### 1. Exportação Multi-Sheet em Planilha Excel (.xlsx)
- Exportação canônica em 3 abas integradas:
  1. **Posições:** Saldo em custódia, preço médio, valor de mercado, ganho não realizado e peso na carteira (100% retrocompatível com a 0.2.0).
  2. **Proventos:** Histórico completo de proventos recebidos (Dividendos, JCP e Rendimentos de FII) com separação de retenção tributária e fonte pagadora.
  3. **Movimentações:** Extrato cronológico exaustivo do ledger de transações (Compras, Vendas, Transferências e Eventos Societários).
- Proteção nativa contra injeção de fórmulas e ordenação determinística.

#### 2. Relatório de Suporte e Conferência IRPF
- Visão anual declaratória baseada exclusivamente no replay temporal do ledger de transações em 31 de dezembro.
- Discriminação transparente entre dados completos (`READY_FOR_REPORTING`) e parciais (`BLOCKED_BY_DEPENDENCIES` / `PARTIAL`).
- Seções dedicadas:
  - **Bens e Direitos:** Posições em 31/12 calculadas estritamente pelo custo histórico de aquisição (proibido o uso de cotações a mercado).
  - **Rendimentos Isentos e Não Tributáveis:** Dividendos e rendimentos isentos de FII.
  - **Rendimentos Sujeitos à Tributação Exclusiva/Definitiva:** JCP com retenção legal de 15%.
  - **Renda Variável Mensal:** Base tributável e consolidação de obrigações DARF 6015.
- Aviso legal explícito sinalizando a finalidade estrita de conferência e suporte contábil.

#### 3. Ergonomia e Atalhos Globais de Teclado
- Navegação instantânea por teclado:
  - `Ctrl+1` → Hoje
  - `Ctrl+2` → Carteira
  - `Ctrl+3` → Importar
  - `Ctrl+4` → Mercado
  - `Ctrl+5` → Fiscal
- Ação contextual de exportação: `Ctrl+E` para gerar a planilha da carteira ativa.
- Fechamento imediato de modais com a tecla `Esc`.
- Proteção ativa contra disparo de atalhos durante digitação em campos de texto, inputs e textareas.

---

### Compatibilidade e Governança

- **Zero Alteração de Schema:** 50 migrations versionadas preservadas sem adições ou alterações DDL.
- **Isolamento de Dados:** Funcionamento 100% offline preservado. Acesso a dados restrito à interface de loopback (`127.0.0.1`).
