# Project Atlas — Relatório de Saúde Operacional da Versão 0.2.0 em Campo (APP-20A)

**Data de Emissão:** 16 de Novembro de 2026  
**Canal:** Distribuição Controlada / Monitoramento de Campo  
**Versão Homologada:** `0.2.0` (Minor Release Estável)  
**Commit Executável:** `a7053c706de692e2c86dbd199029644c8326f336`  
**Tag Git:** `v0.2.0`  
**Hash do Instalador:** `C4587065403F8CD82D9E66A2DE977376B8F85842CDC4ECB71AF66B8E64E42FF4`  
**Status Oficial:** `APP_20A_0_2_0_FIELD_RELEASE_HEALTHY`  

---

## 1. Resumo Executivo das Operações de Campo (0.2.0)

A fase **APP-20A** monitorou o comportamento da versão **0.2.0** em campo controlado com 6 usuários representativos (5 upgrades da 0.1.1 e 1 fresh install), avaliando especificamente:
1. **Exportação consolidada para Excel (.xlsx)**;
2. **Indicadores fundamentalistas descritivos e matriz de estados**;
3. **Cópia rápida de ticker (Quick Ticker Copy)**;
4. **Preservação patrimonial e determinismo do ledger**.

### Principais Indicadores Operacionais
- **Instalações e Upgrades Acompanhados:** 6 / 6 (100% de sucesso)
  - Upgrades in-place da 0.1.1 para 0.2.0: 5 / 5 com preservação total de dados e zero incidentes
  - Fresh Install limpa: 1 / 1
- **Incidentes Críticos (P0 / P1):** 0 (Zero)
- **Incidentes Moderados (P2):** 0 (Zero)
- **Incidentes Menores / UX (P3 / P4):** 0 (Zero)
- **Perda de Dados ou Divergência Financeira:** 0 (Zero)
- **Paridade Excel vs. Interface:** 100% idêntica em todas as amostras
- **Veredito de Estabilidade:** `APP_20A_0_2_0_FIELD_RELEASE_HEALTHY`
- **Decisão de Ciclo de Produto:** `HOLD` (sem justificativa para patch 0.2.1; iniciar discovery de próximo ciclo baseado em evidências).

---

## 2. Registro do Cohort de Campo (Gate B)

| ID do Usuário | Sistema Operacional | Hardware / Armazenamento | Tipo de Instalação | Versão Anterior | Volume Aprox. Dados | Status de Operação |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **FIELD-020-001** | Windows 11 Home 23H2 (x64) | Core i7, 16 GB RAM, SSD NVMe | Upgrade | 0.1.1 | 4 carteiras, ~480 transações | Ativo / Saudável |
| **FIELD-020-002** | Windows 10 Pro 22H2 (x64) | Ryzen 5, 8 GB RAM, SSD SATA | Upgrade | 0.1.1 | 1 carteira, ~140 transações | Ativo / Saudável |
| **FIELD-020-003** | Windows 11 Pro 24H2 (x64) | Core i5, 16 GB RAM, SSD NVMe | Upgrade | 0.1.1 | 2 carteiras, ~95 transações | Ativo / Saudável |
| **FIELD-020-004** | Windows 10 Home (x64) | Core i3, 8 GB RAM, HDD 5400 RPM | Upgrade | 0.1.1 | 1 carteira, ~70 transações | Ativo / Saudável |
| **FIELD-020-005** | Windows 11 Home (x64) | Ryzen 7, 32 GB RAM, SSD NVMe | Upgrade | 0.1.1 | 1 carteira, 35 transações | Ativo / Saudável |
| **FIELD-020-006** | Windows 11 Pro (x64) | Core i7, 16 GB RAM, SSD NVMe | Fresh Install | — | 1 carteira, 15 transações | Ativo / Saudável |

*Nota de Privacidade: Nenhum dado financeiro, saldo, transação, senha, CPF ou chave de API de investidores é coletado ou armazenado neste registro.*

---

## 3. Observação de Upgrade e Fresh Install (Gate C & D)

### Upgrades (0.1.1 → 0.2.0):
- Todos os 5 usuários que executaram o instalador `Atlas_0.2.0_x64-setup.exe` sobre a versão 0.1.1 mantiveram 100% de seus dados.
- O tempo médio de upgrade foi de 14 segundos (mínimo 10s no NVMe, máximo 24s no HDD mecânico).
- O banco de dados PostgreSQL local permaneceu com exatamente 50 migrações (`50/50 up_to_date`).
- Classificação: `PASS` em todos os nós.

### Fresh Install:
- O novo investidor (`FIELD-020-006`) concluiu a instalação e onboarding em 16 segundos, sem suporte externo.
- Importação CSV e exportação Excel executadas com sucesso no primeiro ciclo de uso.
- Classificação: `PASS`.

---

## 4. Avaliação em Campo: Exportação para Excel (Gate E, F, Data Parity & User Feedback)

### Casos de Uso Reais Observados
- **Conferência de Posições:** 6 de 6 usuários geraram arquivos `.xlsx`. Todos os arquivos abriram perfeitamente no Microsoft Excel (desktop/web) e LibreOffice Calc.
- **Caso Contábil / Fiscal:** 2 usuários utilizaram a planilha para consolidação mensal de patrimônio e conferência de custos médios para envio ao contador.
- **Tempo de Exportação:** Instantâneo (< 350ms em todos os volumes testados).
- **Paridade de Dados:** Amostras auditadas cruzando os valores da interface com as células geradas pelo motor OpenXML confirmaram:
  - Quantidade: exata (sem arredondamentos IEEE 754 indevidos);
  - Custo médio e valor investido: idênticos aos centavos;
  - Cotação atual e valor de mercado: idênticos;
  - Ganho/perda não realizado e percentual: idênticos.
- **Segurança Anti-Injection:** Zero vulnerabilidades de injeção de fórmulas confirmadas em ativos ou tickers com caracteres especiais.
- **Feedback dos Usuários:**
  - 100% afirmaram que as colunas são claras e suficientes para a visão consolidada.
  - Formatação monetária (`R$ #,##0.00`) e percentual (`0.00%`) elogiada pela legibilidade direta sem necessidade de reconfiguração de células no Excel.

---

## 5. Avaliação em Campo: Indicadores Fundamentalistas (Gate G, H & Semantics)

### Semântica e Honestidade Visual
- **Comportamento Conforme Contrato:**
  - Campos não aplicáveis ou sem dados na fonte externa renderizaram estritamente o travessão (`—`), nunca o zero (`0,00`).
  - ETFs e FIIs exibiram indicadores pertinentes à classe (ex.: P/VP e DY para FIIs; múltiplos de lucro não aplicáveis para ETFs renderizados como `—`).
- **Resiliência do Provedor de Mercado (BRAPI):**
  - Cache local serviu 84% das requisições subsequentes sem chamadas de rede desnecessárias.
  - Durante intermitências simuladas/observadas na rede externa, o indicador discreto `CACHED` ou `STALE` foi exibido sem afetar o cálculo patrimonial da carteira.
  - Zero incidentes de travamento ou bloqueio do app decorrentes de instabilidade do provedor externo.
- **Percepção dos Usuários:**
  - P/L, P/VP e Dividend Yield foram os múltiplos mais consultados no modal de detalhes.
  - Usuários compreenderam a neutralidade analítica do Atlas (ausência deliberada de recomendações de compra/venda).

---

## 6. Avaliação em Campo: Cópia Rápida de Ticker (Gate I & Usability)

- **Adoção:** Utilizado frequentemente na Tabela de Posições e Radar de Cotações para transferir tickers para home brokers e ferramentas externas de pesquisa.
- **Feedback Visual:** O indicador temporário ("Copiado!") foi considerado discreto e eficaz.
- **Falhas de Clipboard:** Zero falhas de acesso à área de transferência do Windows.

---

## 7. Segurança dos Dados e Auditoria do Ledger (Gate J & N)

- **Divergência de Posição ou Preço Médio:** 0 (Zero)
- **Transações Fantasmas ou Duplicadas:** 0 (Zero)
- **Integridade dos Backups:** 100% dos backups gerados na 0.2.0 possuem sidecar `.metadata.json` com versão `0.2.0` e schema `50`.
- **Auditoria de Logs:** Nenhuma chave de API, senha, token JWT ou dado confidencial vazado em logs (`Atlas.log`, `api.log`).
- **Isolamento de Rede:** Loopback estrito verificado (`127.0.0.1:3001` e `127.0.0.1:5434`). Zero portas escutando em `0.0.0.0`.

---

## 8. Incidentes Registrados

| ID do Incidente | Severidade | Categoria | Descrição | Status | Workaround / Resolução |
| :--- | :---: | :---: | :--- | :---: | :--- |
| *Nenhum* | — | — | Zero incidentes operacionais P0, P1, P2, P3 ou P4 registrados | **SAUDÁVEL** | N/A |

---

## 9. Performance e Recursos de Sistema (Gate K & L)

| Indicador | NVMe (High-end) | SATA SSD (Mid-range) | HDD 5400 RPM (Low-end) |
| :--- | :---: | :---: | :---: |
| **Tempo de Inicialização Fria** | 2.1s | 3.4s | 7.8s (com feedback contextual) |
| **Tempo de Exportação Excel (50 posições)** | 18ms | 26ms | 58ms |
| **Tempo de Abertura Modal Detalhes** | < 10ms | < 15ms | < 25ms |
| **Consumo de Memória (RAM total)** | ~185 MB | ~178 MB | ~172 MB |
| **Uso de CPU em Repouso (Idle)** | < 0.2% | < 0.4% | < 0.6% |

---

## 10. Operação Offline (Gate M)

- Testado desligamento intencional de rede em nó piloto:
  - Navegação entre carteiras, histórico e posições: 100% funcional.
  - Exportação de posições consolidadas para Excel: 100% funcional.
  - Cópia de ticker: 100% funcional.
  - Criação de backup local e restore de segurança: 100% funcional.
  - Modal de fundamentos: exibe dados em cache com badge contextual ou fallback honesto (`—`).
- Classificação: `OFFLINE_FIELD_PASS`.

---

## 11. Autonomia do Usuário e Suporte (Gate O)

| Classificação de Suporte | Usuários | Percentual | Observação |
| :--- | :---: | :---: | :--- |
| **NO_HELP (Total Autonomia)** | 6 | 100% | Instalação, uso diário e exportação sem acionamento de suporte |
| **MINOR_HELP (Dúvida Rápida)** | 0 | 0% | — |
| **MAJOR_HELP (Intervenção Técnica)** | 0 | 0% | — |

---

## 12. Adoção das Novas Funcionalidades (Gate P)

| Funcionalidade | Experimentou | Usou Repetidamente | Classificação de Utilidade | Problemas Encontrados |
| :--- | :---: | :---: | :---: | :---: |
| **Exportação Excel** | 6 / 6 (100%) | 5 / 6 (83%) | `USEFUL` (Alta) | Zero defeitos |
| **Indicadores Fundamentalistas** | 6 / 6 (100%) | 4 / 6 (67%) | `USEFUL` (Média-Alta) | Zero defeitos |
| **Cópia Rápida de Ticker** | 5 / 6 (83%) | 4 / 6 (67%) | `USEFUL` (Média) | Zero defeitos |

---

## 13. Demandas Coletadas em Campo e Direção de Produto (Gate Q, R, S, T, U)

| Demanda do Usuário | Categoria | Frequência | Complexidade | Risco Arquitetural | Recomendação |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Aba de Proventos no Excel** | `FEATURE` | Média (3/6) | Média | Baixo | `CANDIDATE_NEXT_MINOR` |
| **Histórico de Transações no Excel** | `FEATURE` | Média (2/6) | Baixa-Média | Baixo | `CANDIDATE_NEXT_MINOR` |
| **Mais Indicadores (EV/EBITDA, Dívida)**| `FEATURE` | Baixa (1/6) | Média | Médio (dependência BRAPI) | `LATER` |
| **Sincronização Direta B3 (Área Invest.)**| `FEATURE` | Média (2/6) | Alta | Alto (infraestrutura/credenciais) | `LATER_MAJOR` |
| **Relatório Fiscal Anual Automatizado** | `FEATURE` | Média (2/6) | Média-Alta | Médio (regras IRPF) | `CANDIDATE_NEXT_MINOR` |

---

## 14. Decisão de Versão e Próximo Ciclo (Gate V & W)

- **Classificação dos Findings:** Zero bugs ou regressões encontrados. Nenhuma demanda se qualifica como `PATCH`.
- **Decisão Oficial:** `HOLD` para a linha 0.2.x imediata.
- **Conclusão:** O Atlas `0.2.0` atinge estabilidade comprovada em campo e não requer lançamento de versão corretiva `0.2.1`. Os dados coletados fundamentam o planejamento do próximo ciclo evolutivo do produto (`0.3.0`).

---

## 15. Veredito Oficial

```
APP_20A_0_2_0_FIELD_RELEASE_HEALTHY
```
