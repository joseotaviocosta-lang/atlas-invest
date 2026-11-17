# Project Atlas — Release Notes 0.4.0-rc.1

## 0.4.0 Release Candidate 1 — Fiscal Data Foundation, Paying-Source Identities & Reporting Enhancements

Data de Homologação: 16 de Novembro de 2026  
Status: RELEASE_CANDIDATE  
Versão do Banco de Dados: 51 Migrations (1 Nova Migration Idempotente e Append-Only)

---

### Visão Geral

O Atlas 0.4.0-rc.1 consolida a expansão das capacidades fiscais, rastreabilidade de proveniência de fontes pagadoras/administradoras de fundos, enriquecimento declaratório do Relatório de Apoio ao IRPF, exportação e impressão em padrão A4, completude fiscal com gestão de overrides manuais e filtros temporais avançados na exportação multi-sheet em Excel.

---

### Principais Capacidades da Linha 0.4.0

#### 1. Fundação Canônica de Dados Fiscais e Proveniência (`asset_fiscal_profiles`)
- Registro tipado e auditável de identidades fiscais por ativo (`AssetFiscalIdentity`):
  - Papel fiscal formal: `ISSUER` (Emissor de Ações), `FUND` (Fundo de Investimento), `FUND_ADMINISTRATOR` (Administradora de Fundos) e `PAYING_SOURCE` (Fonte Pagadora Genérica).
  - Validação estrita de formato de CNPJ no `@atlas/domain` (14 dígitos com validação algorítmica de dígitos verificadores) e camadas limpas de UI.
  - Rastreabilidade de proveniência de dados (`SYSTEM`, `TAX_REPORT`, `USER_OVERRIDE`, `FNET_B3`).
  - Isolamento de multi-tenancy: suporte a perfis globais do sistema e overrides estritamente isolados por `userId`.
  - Migration 51 (`20261116174500_add_asset_fiscal_profiles`): tabela append-only com índice único `(tenant_id, asset_id, fiscal_role)`.

#### 2. Enriquecimento Declaratório do Relatório IRPF Anual
- Resolução e injeção automática de CNPJ e Razão Social canônica da fonte pagadora nas seções do relatório anual:
  - **Bens e Direitos:** Discriminação do CNPJ da administradora ou emissor diretamente na descrição do bem em 31/12.
  - **Rendimentos Isentos e Sujeitos à Tributação Exclusiva:** Preenchimento automático de `payerId` (CNPJ formatado) e `payerName` (Razão Social).
  - Indicadores transparentes de completude: `COMPLETE` quando todos os ativos possuem fontes pagadoras conhecidas e `PARTIAL` quando pendentes.

#### 3. Apresentação Imprimível em Formato A4 e Exportação PDF Nativas
- Layout de impressão formal via `@media print` e acionamento seguro por `window.print()`.
- Formatação A4 padronizada com margens otimizadas, quebra de página inteligente (`page-break-inside: avoid`), cabeçalhos de conferência IRPF e notas de rodapé de responsabilidade.
- Compatibilidade nativa com o gerador de PDF do Windows/Edge WebView2 sem inclusão de bibliotecas pesadas de geração no cliente.

#### 4. Gestão de Completude Fiscal e Overrides Manuais
- Painel visual de diagnóstico de completude fiscal com listagem de ativos com identificação fiscal ausente ou pendente.
- Modal seguro de override manual (`FiscalIdentityOverrideModal`) com validação de CNPJ em tempo real, seleção de papéis fiscais canônicos e persistência com isolamento de tenant.

#### 5. Filtro Temporal Opcional na Exportação Multi-Sheet em Excel (.xlsx)
- Seletor de período (`fromDate` / `toDate`) na exportação da planilha multi-sheet.
- Filtragem retrocompatível e determinística aplicada sobre a aba de **Movimentações** (e proventos quando aplicável), preservando o snapshot patrimonial de **Posições** em custódia.

---

### Compatibilidade e Governança

- **Banco de Dados (51 Migrations):** Migration 51 aplicada com sucesso, retrocompatível com a linha 0.3.0 e zero breaking changes DDL.
- **Precisão Arbitrária e Invariantes:** Zero floats IEEE 754 em todos os cálculos contábeis; Decimal.js estritamente encapsulado no `@atlas/domain`.
- **Ledger Imutável:** Histórico imutável de transações mantido como Source of Truth indiscutível.
- **Isolamento de Segurança:** Execução 100% offline, binding restrito a `127.0.0.1` (portas 3001 e 5434), zero vazamento de segredos em builds e diagnósticos.
