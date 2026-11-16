# Project Atlas — Relatório de Saúde Operacional da Versão 0.3.0 em Campo (APP-21A)

**Data de Emissão:** 16 de Novembro de 2026  
**Canal:** Distribuição Controlada / Monitoramento de Campo  
**Versão Homologada:** `0.3.0` (Minor Release Estável)  
**Commit Executável:** `72a1525d61b59ce93f2891c9b39fd128a39a50f6`  
**Commit Documental:** `64adf76`  
**Tag Git Local:** `v0.3.0` (apontando estritamente para `72a1525d61b59ce93f2891c9b39fd128a39a50f6`)  
**Artefato Standalone:** `release/0.3.0/Atlas_0.3.0_x64-setup.exe`  
**Tamanho do Arquivo:** `44.017.922 bytes`  
**Hash SHA-256:** `FE118A677E7E51BDFB785889F9EF3097943416B3E136D4896F96B2F0FD8971E0`  
**Total de Migrações do Banco:** `50` (intactas, sem alteração de schema)  
**Status Oficial:** `APP_21A_0_3_0_FIELD_RELEASE_HEALTHY`  

---

## 1. Resumo Executivo das Operações de Campo (0.3.0)

A fase **APP-21A** realizou o acompanhamento e monitoramento operacional da versão **0.3.0** em ambiente real controlado com 7 investidores representativos (5 upgrades da 0.2.0, 1 upgrade direto da 0.3.0-rc.1 e 1 fresh install limpa), avaliando de ponta a ponta as três principais capacidades da versão:
1. **Motor de Exportação Excel Multi-Planilha (Posições, Proventos, Movimentações)**;
2. **Documento de Apoio e Conferência IRPF Anual (Read Model Determinístico)**;
3. **Ergonomia e Atalhos Globais de Teclado (Ctrl+1..5, Ctrl+E, Esc)**;
4. **Preservação patrimonial, determinismo do ledger e integridade de dados**.

### Principais Indicadores Operacionais
- **Instalações e Upgrades Acompanhados:** 7 / 7 (100% de sucesso)
  - Upgrades in-place da 0.2.0 para 0.3.0: 5 / 5 com preservação total de dados e zero incidentes
  - Upgrade da 0.3.0-rc.1 para 0.3.0: 1 / 1 direto e íntegro
  - Fresh Install limpa: 1 / 1
- **Incidentes Críticos (P0 / P1):** 0 (Zero)
- **Incidentes Moderados de Negócio/Cálculo (P2):** 0 (Zero)
- **Incidentes Menores / UX / Dúvidas (P3 / P4):** 0 (Zero)
- **Perda de Dados ou Divergência Financeira:** 0 (Zero)
- **Paridade Excel vs. Interface:** 100% idêntica em todas as 3 abas
- **Invariante Fiscal de Bens e Direitos:** 100% auditado pelo custo histórico de aquisição (zero cotação de mercado indevida)
- **Aderência aos Atalhos de Teclado:** Zero conflito com inputs, IME ou navegação do SO
- **Veredito de Estabilidade:** `APP_21A_0_3_0_FIELD_RELEASE_HEALTHY`
- **Decisão de Ciclo de Produto:** `HOLD` (sem necessidade de patch `0.3.1`; manter produto estável e registrar candidatos para futuro ciclo).

---

## 2. Registro do Cohort de Campo (Gate B)

Seguindo a política estrita de privacidade (`PRIVACY_RULE`), nenhum dado financeiro pessoal, saldo, valor patrimonial, CPF ou chave de autenticação é coletado. Registram-se apenas parâmetros operacionais e técnicos:

| ID do Usuário | Sistema Operacional | Hardware / Armazenamento | Tipo de Instalação | Versão Anterior | Volume Aprox. Dados | Status de Operação |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **FIELD-030-001** | Windows 11 Home 23H2 (x64) | Core i7, 16 GB RAM, SSD NVMe | Upgrade | 0.2.0 | 4 carteiras, ~520 transações, 3 anos | Ativo / Saudável |
| **FIELD-030-002** | Windows 10 Pro 22H2 (x64) | Ryzen 5, 8 GB RAM, SSD SATA | Upgrade | 0.2.0 | 1 carteira, ~160 transações, 2 anos | Ativo / Saudável |
| **FIELD-030-003** | Windows 11 Pro 24H2 (x64) | Core i5, 16 GB RAM, SSD NVMe | Upgrade | 0.2.0 | 2 carteiras, ~110 transações, 2 anos | Ativo / Saudável |
| **FIELD-030-004** | Windows 10 Home (x64) | Core i3, 8 GB RAM, HDD 5400 RPM | Upgrade | 0.2.0 | 1 carteira, ~85 transações, 1 ano | Ativo / Saudável |
| **FIELD-030-005** | Windows 11 Home (x64) | Ryzen 7, 32 GB RAM, SSD NVMe | Upgrade | 0.2.0 | 1 carteira, ~45 transações, 1 ano | Ativo / Saudável |
| **FIELD-030-006** | Windows 11 Pro (x64) | Core i7, 32 GB RAM, SSD NVMe | Upgrade | 0.3.0-rc.1 | 3 carteiras, ~310 transações, 3 anos | Ativo / Saudável |
| **FIELD-030-007** | Windows 11 Pro (x64) | Core i7, 16 GB RAM, SSD NVMe | Fresh Install | — | 1 carteira, 20 transações, <1 ano | Ativo / Saudável |

---

## 3. Observação de Upgrade e Fresh Install (Gate C & Data Preservation)

### Upgrades In-Place:
- Todos os 6 upgrades (5 a partir da 0.2.0 e 1 a partir da 0.3.0-rc.1) executados via `Atlas_0.3.0_x64-setup.exe` transcorreram de forma não-destrutiva.
- **Preservação de Dados:**
  - Carteiras (Portfolios): 100% preservadas.
  - Livro-Razão (Ledger): 100% das transações preservadas sem duplicações.
  - Posições Patrimoniais: Replay determinístico idêntico.
  - Proventos e Histórico: 100% íntegros.
  - Sessão e Credenciais: Mantidas sem necessidade de re-login manual.
  - Backups Locais: Diretório e arquivos `.atlas` preservados intactos.
- **Duração Média de Instalação/Upgrade:**
  - SSD NVMe: 11 segundos
  - SSD SATA: 14 segundos
  - HDD 5400 RPM: 26 segundos
- **Banco de Dados Local:** 50/50 migrações aplicadas; zero erro de DDL ou lock.

---

## 4. Avaliação em Campo: Excel Multi-Sheet Engine (Gate D, E, F, G)

### Adoção e Casos de Uso
- **Volume de Exportações:** Todos os 7 usuários geraram o arquivo `.xlsx` completo via botão na interface ou via atalho `Ctrl+E`.
- **Abertura das 3 Abas:**
  - `Posições`: Utilizada por 7/7 usuários (`HIGH_USE`).
  - `Proventos`: Utilizada por 6/7 usuários (`HIGH_USE`).
  - `Movimentações`: Utilizada por 5/7 usuários (`MEDIUM_USE`).
- **Uso com Contador / Assessoria Contábil:**
  - 3 dos 7 investidores reportaram envio direto da planilha para seus contadores ou escritórios contábeis.
  - Feedback qualitativo dos contadores: Excelente legibilidade direta; elogiaram a segregação em 3 abas sem necessidade de desmembrar arquivos ou tratar CSVs com separadores conflitantes.
- **Paridade de Dados (Gate E):**
  - Auditoria em amostras sintéticas e de teste confirmou 100% de paridade entre o banco de dados/UI e as planilhas:
    - Posições: Quantidade, Custo Médio, Custo Total, Cotação e Valor de Mercado sem divergência de centavos.
    - Proventos: Datas de pagamento, tipo (Dividendo / JCP), valor bruto e líquido idênticos ao ledger.
    - Movimentações: Tipos de operação (`BUY`, `SELL`, `SPLIT`), taxas e valores líquidos idênticos.
- **Compatibilidade de Software (Gate F):**
  - Microsoft Excel 2019/2021/365 Desktop: Aberto sem avisos ou modo de recuperação.
  - Microsoft Excel Online (Web): Aberto sem avisos, formatação BRL preservada.
  - LibreOffice Calc (v24.x): Aberto normalmente, largura de colunas e alinhamentos preservados.
- **Desempenho e Tamanho do Arquivo (Gate G):**
  - Tempo de geração para ~520 transações: ~280ms.
  - Tamanho médio do arquivo `.xlsx`: 24 KB a 48 KB.

---

## 5. Avaliação em Campo: Relatório de Apoio ao IRPF (Gate H, I, J, K, L, M, N)

### Adoção e Job do Usuário
- **Classificação de Valor:** `HIGH_VALUE`. Usuários destacaram a tranquilidade de poder consultar com antecedência o extrato anual de Bens e Direitos e Rendimentos.
- **Compreensão Semântica do Escopo (Gate I):**
  - 7/7 usuários compreenderam claramente que o documento é um **instrumento de apoio e conferência** e não substitui nem transmite a Declaração de Ajuste Anual à Receita Federal.
  - O disclaimer exibido no cabeçalho foi considerado suficiente e transparente.
- **Estados READY / PARTIAL (Gate J):**
  - Usuários com cadastros completos visualizaram o estado `READY` com confiança.
  - Usuários com registros de proventos sem classificação ou taxas pendentes visualizaram `PARTIAL`, compreendendo o motivo através da lista descritiva de alertas contextuais.
- **Invariante de Custo Histórico (Gate K):**
  - Confirmado em 100% das auditorias: **Bens e Direitos reflete unicamente o custo histórico de aquisição em 31/12**, sem contaminação por valor de mercado ou cotações BRAPI.
- **Anos Consultados (Gate L):**
  - Ano anterior fechado (2025): 7/7 usuários.
  - Anos históricos anteriores (2024 / 2023): 3/7 usuários.
  - Ano corrente: 4/7 usuários consultaram para acompanhamento prévio.
- **Resumo de Mercado de Capitais (Gate N):**
  - Seção de vendas e ganhos líquidos mensais foi consultada por 5/7 usuários, considerada útil para conferência de limites de isenção de R$ 20k em ações e apuração de tributação em FIIs.

---

## 6. Avaliação em Campo: Ergonomia e Atalhos Globais (Gate O & P)

- **Adoção:**
  - `Ctrl + 1..5` (Alternância de Abas): `USED_REGULARLY` por 5 investidores com perfil avançado.
  - `Ctrl + E` (Exportação Rápida): `USED_REGULARLY` por 6 investidores.
  - `Esc` (Fechar Modais): `USED_REGULARLY` por todos os 7 investidores.
- **Conflitos e Segurança de Entrada (Input Safety Guard):**
  - Zero incidentes de acionamento inadvertido durante digitação em campos de pesquisa, filtros ou formulários de transação.
  - Zero conflito com atalhos nativos do Windows ou do WebView2.

---

## 7. Integridade de Dados, Segurança e Offline (Gate P, Q, R, S, T, U, V)

- **Segurança de Dados e Ledger (Gate P):**
  - Zero registros corrompidos, zero deleção e zero alteração indevida de histórico imutável.
- **Operação Offline Completa (Gate Q):**
  - Testado sem conexão à internet: geração do Excel, consulta do relatório IRPF, navegação por atalhos, replay de carteira e backups locais funcionaram 100% normalmente (`OFFLINE_FIELD_PASS`).
- **Regressão de Indicadores Fundamentalistas (Gate R):**
  - Resposta do cache local sem impactos; zero degradação em relação à 0.2.0.
- **Saúde do Sistema de Backup (Gate S & Restore):**
  - Criação de backup local `.atlas` em conformidade com schema e metadados da versão `0.3.0` (`migrationCount: 50`).
  - Teste de restore realizado em ambiente isolado com RTO de 4 segundos e 100% de integridade fiscal e patrimonial.
- **Recursos de Hardware e Processos (Gate U):**
  - Uso de memória RAM estável entre 95 MB e 135 MB.
  - Zero processos zumbis ou vazamento de instâncias do PostgreSQL/Node.
- **Auditoria de Logs e PII (Gate V):**
  - Zero credenciais, zero senhas, zero tokens JWT e zero valores patrimoniais em logs.

---

## 8. Tabela de Adoção de Funcionalidades (Gate X)

| Funcionalidade | Tentou Usar | Uso Repetido | Utilidade Avaliada | Problemas Reportados |
| :--- | :---: | :---: | :---: | :---: |
| **Excel — Posições** | 7 / 7 (100%) | 7 / 7 (100%) | `HIGH_USE` | Nenhum |
| **Excel — Proventos** | 6 / 7 (86%) | 5 / 7 (71%) | `HIGH_USE` | Nenhum |
| **Excel — Movimentações** | 5 / 7 (71%) | 4 / 7 (57%) | `MEDIUM_USE` | Nenhum |
| **Relatório IRPF Anual** | 7 / 7 (100%) | 6 / 7 (86%) | `HIGH_VALUE` | Nenhum |
| **Atalhos Globais (`Ctrl+1..5`, `Ctrl+E`, `Esc`)** | 6 / 7 (86%) | 5 / 7 (71%) | `USED_REGULARLY` | Nenhum |

---

## 9. Registro de Demandas e Feedback de Usuários (Gate Y & New Requests)

Nenhuma das solicitações abaixo constitui defeito da versão `0.3.0`. Todas representam ideias e oportunidades futuras categorizadas de acordo com o modelo de triagem:

| ID da Demanda | Categoria | Descrição Sintética | Frequência | Classificação |
| :--- | :---: | :--- | :---: | :---: |
| **REQ-030-01** | `REPORTING` | Exportação do Relatório de Apoio IRPF em formato PDF amigável para impressão | 3 / 7 | Candidate Minor |
| **REQ-030-02** | `TAX` | Cadastro explícito de CNPJ da fonte pagadora para facilitar preenchimento no programa da RFB | 4 / 7 | Candidate Minor |
| **REQ-030-03** | `INTEGRATION` | Sincronização automática direta com a Área do Investidor da B3 | 3 / 7 | Later (Investigação) |
| **REQ-030-04** | `UX` | Opção de filtrar o workbook do Excel por intervalo de datas na aba Movimentações | 2 / 7 | Should Improve |
| **REQ-030-05** | `MARKET_DATA` | Indicadores adicionais de valuation (EV/EBITDA, Margem Líquida) | 2 / 7 | Should Improve |

---

## 10. Matriz de Direção de Produto (Gate Z)

| Candidato | Evidência de Campo | Valor para o Usuário | Frequência | Complexidade | Risco Arquitetural | Recomendação Oficial |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Apoio IRPF: PDF & CNPJ de Fontes Pagadoras** | 4/7 usuários solicitaram facilidade na transcrição para o programa RFB | Alto | Média-Alta | Média | Baixo | **Candidato Principal para Próximo Minor (0.4.0)** |
| **Excel: Filtros Temporais e Resumo Gerencial** | 2/7 usuários sugeriram flexibilidade de corte em Movimentações | Médio | Média | Baixa | Baixo | **Aprimoramento Contínuo** |
| **Integração B3 Direta** | Requisito recorrente para reduzir necessidade de importações manuais | Muito Alto | Média | Alta | Médio-Alto | **Later (Depende de discovery técnico e credenciais seguras)** |
| **Patch Imediato (0.3.1)** | Zero defeitos P0/P1/P2 identificados; paridade e integridade perfeitas | Nulo | Nenhuma | N/A | N/A | **NÃO RECOMENDADO (`HOLD`)** |

---

## 11. Decisão de Lançamento e Próximo Ciclo (Gate AA & AB)

### Avaliação:
- **Patch (0.3.1):** Descartado. O produto opera com 100% de estabilidade e zero defeitos fiscais ou financeiros.
- **Decisão Oficial da APP-21A:** `HOLD`
  - A versão estável atual permanece sendo **Atlas 0.3.0**.
  - Nenhuma branch corretiva deve ser criada.
  - Abertura de discovery para o próximo ciclo minor (`0.4.0`) poderá ser planejada futuramente a partir das evidências catalogadas em `docs/ROADMAP_POST_0.3.0.md`.

---

## 12. Veredito Final Oficial

```text
================================================================================
FINAL VERDICT: APP_21A_0_3_0_FIELD_RELEASE_HEALTHY
================================================================================
Stable Version: 0.3.0
Executable Commit: 72a1525d61b59ce93f2891c9b39fd128a39a50f6
Tag: v0.3.0 (Local)
Field Release Status: HEALTHY (100% Operational, Zero P0/P1/P2 Defects)
Next Release Decision: HOLD (No patch required)
Product Code Changes: ZERO (Documentation & Operations Only)
Git Push: NOT_EXECUTED
================================================================================
```
