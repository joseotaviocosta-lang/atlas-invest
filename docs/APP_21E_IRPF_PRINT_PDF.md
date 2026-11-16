# Project Atlas — Relatório de Layout A4 de Impressão e PDF do Relatório de Apoio IRPF (APP-21E)

**Status:** APPROVED / READY  
**Fase:** APP-21E (0.4.0 PRINTABLE IRPF SUPPORT REPORT, A4 PRINT LAYOUT & PDF WORKFLOW)  
**Branch:** `feature/0.4.0-fiscal-reporting-expansion`  
**Data:** 16 de Novembro de 2026  
**Versão Base Congelada:** 0.3.0 (`v0.3.0`)  
**Banco de Dados:** 51 migrations (Sem novas migrations)  

---

## 1. Sumário Executivo

A fase **APP-21E** introduziu com sucesso a camada de apresentação imprimível do **Relatório de Apoio ao IRPF**, já enriquecido na APP-21D com identidades fiscais auditáveis (CNPJs canônicos, fontes pagadoras e administradoras DTVM).

Seguindo estritamente as diretrizes arquiteturais definidas no discovery:
- **Zero bibliotecas de PDF programático em Node/Chromium headless:** Toda a geração para papel ou PDF é orientada por `@media print` nativo e acionamento padrão de `window.print()`, compatível com o diálogo nativo do Windows/WebView2 (*Microsoft Print to PDF*).
- **Entrada Visual e Acessibilidade:** Botão proeminente *"Imprimir / Salvar em PDF"* localizado no cabeçalho do relatório com badge de atalho (`Ctrl+P`), atributos ARIA e foco acessível.
- **Atalho de Teclado Contextual (`Ctrl+P`):** Integrado ao hook central `useGlobalKeyboardShortcuts`, com proteção estrita contra foco em inputs/textareas (`isEditableElement`) e ativação exclusivamente quando o relatório IRPF estiver renderizado na tela.
- **Folha de Estilos de Impressão (`@media print`):**
  - Formato A4 retrato com margens milimétricas balanceadas (`12mm 10mm 15mm 10mm`).
  - Ocultação rigorosa de toda a casca interativa (*desktop sidebar*, *mobile bottom navigation*, cabeçalho de aplicação, seletores de ano, filtros de seção, botões de ação e tooltips).
  - Exibição de cabeçalho formal de documento com identificação do Project Atlas, ano-base, exercício fiscal, timestamp legível de geração e contadores de integridade.
  - Formatação visual canônica de CNPJ (`XX.XXX.XXX/XXXX-XX`) via `formatCnpj`, com exibição limpa de `"Não informado"` para pendências (nunca zeros ou tickers).
  - Repetição de cabeçalhos de tabela em quebras de página (`thead { display: table-header-group; }`) e proteção contra linhas ou títulos órfãos (`page-break-inside: avoid`).
  - Destaque legível para avisos e banners de relatório parcial (`PARTIAL`), preservando transparência auditável em preto-e-branco.
  - Aviso legal canônico de conferência e não-transmissão presente e legível no documento.

---

## 2. Arquitetura da Apresentação de Impressão

```
[ AnnualTaxReportingReadModel (API) ]
                │
                ▼
  [ AnnualIrpfSupportReport (React UI) ]
   ├── Tela Normal (Dark Theme / Interativo)
   │     ├── Filtros de Seção, Seletores, Botão "Imprimir / Salvar em PDF (Ctrl+P)"
   │     └── Visualização paginada por aba
   │
   └── @media print (Folha A4 / Alto Contraste)
         ├── Cabeçalho Formal do Documento (Atlas, Ano, Exercício, Métricas)
         ├── Ocultação da Chrome (Sidebar, Header, Nav, Botões)
         ├── Expansão de Todas as Seções (.irpf-print-section)
         ├── CNPJs Canônicos Formatados (formatCnpj)
         ├── thead { display: table-header-group }
         └── Aviso Legal e Banners de Auditoria (Zero Ocultação)
```

---

## 3. Segurança e Privacidade no Documento Impresso

1. **Ausência de Metadados Técnicos:** O documento impresso não expõe tokens JWT, IDs internos do banco de dados (UUIDs de tenant/user), paths de filesystem do servidor ou logs.
2. **Dados Pessoais Não Inventados:** Não foram adicionados CPFs fictícios, endereços ou nomes arbitrários; apenas dados patrimoniais auditáveis derivados das transações financeiras.
3. **100% Offline:** O layout de impressão e exportação para PDF não depende de fontes remotas, CDNs ou conexões de rede ativas.

---

## 4. Homologação e Testes Realizados

1. **Testes Unitários e Visuais de Aplicação:**
   - `tests/app/app-21e-irpf-print-report.test.tsx`: **7/7 PASS**
     - Botão de impressão com hint de atalho `Ctrl+P` e ARIA labels.
     - Desativação do botão durante loading, erro ou ausência de viewModel.
     - Cabeçalho formal exclusivo de impressão com ano, exercício, timestamp e métricas.
     - Formatação canônica de CNPJ para Ações (Petrobras `33.000.167/0001-01`), FII na custódia (`11.728.688/0001-47`) e Administradora nos proventos (`61.809.182/0001-30`).
     - Tratamento seguro de CNPJ faltante (`"Não informado"` e aviso `MISSING_FISCAL_IDENTITY`).
     - Disclaimer legal formal presente no documento.
     - Todas as seções envelopadas com `.irpf-print-section` para expansão no papel.
2. **Atalhos de Teclado e Ergonomia:**
   - `tests/app/app-20f-keyboard-shortcuts.test.tsx`: **8/8 PASS**
     - Suporte a `Ctrl+P` disparando clique no botão de impressão.
     - Proteção contra acionamento quando o foco está em inputs ou textareas.
     - Zero regressão para `Ctrl+1..5`, `Ctrl+E` e repetição de teclas.
3. **Regressões das Fases Anteriores:**
   - APP-21D (API de Identidades Fiscais): `tests/fiscal-api/app-21d-fiscal-identity-reporting.test.ts` (6/6 PASS).
   - APP-20E (Apresentação Inicial IRPF): `tests/app/app-20e-irpf-support-report.test.tsx` (3/3 PASS).
   - APP-20C (Engine Excel Multi-Sheet): `tests/import-engine/app-20c-multi-sheet-excel.test.ts` (13/13 PASS).
   - APP-20D (Integração Desktop Excel): `tests/api/app-20d-multi-sheet-export-api.test.ts` (3/3 PASS) e `tests/app/app-20d-desktop-ux.test.tsx` (3/3 PASS).
   - Tax Engine Regressão: `tests/tax-engine/annual-position-fixtures.test.ts` (25/25 PASS).
4. **Compilação e Tipagem:**
   - `pnpm --filter @atlas/app build`: **PASS** (Zero erros de compilação ou TypeScript).

---

## 5. Limitações Conhecidas

- **Numeração de Páginas ("Página X de Y"):** Depende exclusivamente do diálogo nativo de impressão do sistema operacional ou do WebView2 (*Headers and Footers* do driver de impressão do Windows). Não foram introduzidos hacks JavaScript não-canônicos nem contadores manuais imprecisos, preservando a integridade da renderização.
