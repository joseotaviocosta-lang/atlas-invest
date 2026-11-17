# Project Atlas — Release Notes 0.4.0

## 0.4.0 Stable — Fiscal Data Foundation, Paying-Source Identities & Reporting Enhancements

Data de Lançamento: 17 de Novembro de 2026  
Status: STABLE  
Versão do Banco de Dados: 51 Migrations (Upgrade Seguro a partir da 0.3.0)

---

### Visão Geral

O Atlas 0.4.0 estabelece uma nova fundação para a gestão e conferência fiscal de investimentos, introduzindo identidades fiscais canônicas (CNPJ de emissores e administradoras), enriquecimento declaratório do Relatório de Apoio ao IRPF, exportação e impressão em padrão A4, completude fiscal com gestão de overrides manuais e filtros temporais avançados na exportação multi-sheet em Excel.

---

### Principais Capacidades da Linha 0.4.0

#### 1. Fundação Canônica de Dados Fiscais e Proveniência (`asset_fiscal_profiles`)
- Registro tipado e auditável de identidades fiscais por ativo (`AssetFiscalIdentity`):
  - Papel fiscal formal: `ISSUER` (Emissor de Ações), `FUND` (Fundo de Investimento), `FUND_ADMINISTRATOR` (Administradora de Fundos) e `PAYING_SOURCE` (Fonte Pagadora Genérica).
  - Validação algorítmica de CNPJ no `@atlas/domain` (14 dígitos, verificação de dígitos verificadores, rejeição de sequências repetidas) reutilizada de forma pura pela API e UI.
  - Rastreabilidade de proveniência de dados (`SYSTEM`, `TAX_REPORT`, `USER_OVERRIDE`, `FNET_B3`).
  - Isolamento estrito de multi-tenancy: suporte a perfis globais do sistema e overrides estritamente isolados por investidor autenticado.
  - Migration 51 (`20261116174500_add_asset_fiscal_profiles`): tabela append-only com índice único `(tenant_id, asset_id, fiscal_role)`.

#### 2. Enriquecimento Declaratório do Relatório IRPF Anual
- Resolução e injeção automática de CNPJ e Razão Social canônica da fonte pagadora nas seções do relatório anual:
  - **Bens e Direitos:** Discriminação do CNPJ da administradora ou emissor diretamente na descrição do bem em 31/12 calculada estritamente pelo custo histórico de aquisição.
  - **Rendimentos Isentos e Sujeitos à Tributação Exclusiva:** Preenchimento automático de `payerId` (CNPJ formatado) e `payerName` (Razão Social).
  - Indicadores transparentes de completude: `COMPLETE` quando todos os ativos possuem fontes pagadoras conhecidas e `PARTIAL` quando pendentes.

#### 3. Apresentação Imprimível em Formato A4 e Exportação PDF Nativas
- Layout de impressão formal via `@media print` e acionamento seguro por `window.print()` / `Ctrl+P`.
- Formatação A4 padronizada com margens otimizadas, quebra de página inteligente (`page-break-inside: avoid`), cabeçalhos de conferência IRPF e notas de rodapé de responsabilidade.
- Compatibilidade nativa com o gerador de PDF do Windows/Edge WebView2 sem bibliotecas adicionais no cliente.

#### 4. Gestão de Completude Fiscal e Overrides Manuais
- Painel visual de diagnóstico de completude fiscal com listagem de ativos com identificação fiscal pendente.
- Modal seguro de override manual (`FiscalIdentityOverrideModal`) com validação de CNPJ em tempo real, seleção de papéis fiscais canônicos e persistência com isolamento de tenant.

#### 5. Filtro Temporal Opcional na Exportação Multi-Sheet em Excel (.xlsx)
- Seletor de período (`fromDate` / `toDate`) na exportação da planilha multi-sheet (Todo Histórico, Ano Atual, Ano Anterior, Personalizado).
- Filtragem retrocompatível e determinística aplicada sobre **Movimentações** e **Proventos**, preservando o snapshot patrimonial de **Posições** em custódia.

---

### Limitações Conhecidas e Transparência Legal

- **Instalador Autônomo Não-Assinado:** Instalador standalone Windows x64 com binários locais em loopback (`UNSIGNED_CONTROLLED_RELEASE`).
- **Natureza do Relatório IRPF:** Instrumento estritamente de conferência e suporte contábil. O Atlas **não** realiza transmissão direta à Receita Federal do Brasil (RFB).
- **Sem Integração Automática B3 Direta:** Dados continuam sendo importados via arquivos locais e extratos suportados.
- **Cobertura de CNPJ:** Ativos sem cobertura canônica no seed regulatório dependem de confirmação/override manual pelo usuário.
- **Snapshot de Posições no Excel:** O filtro de datas no Excel se aplica a transações e proventos; a aba Posições reflete a custódia atual.
