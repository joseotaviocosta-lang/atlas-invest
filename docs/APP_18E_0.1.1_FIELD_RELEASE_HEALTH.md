# Project Atlas — Relatório de Saúde Operacional do Patch Release 0.1.1 (APP-18E)

**Data de Emissão:** 16 de Novembro de 2026  
**Canal:** Distribuição Controlada / Monitoramento de Campo  
**Versão Homologada:** `0.1.1` (Patch Estável)  
**Commit Executável:** `749fc4bdf9e359993aea1ba795b0fb74fd1806a0`  
**Tag Git:** `v0.1.1`  
**Hash do Instalador:** `8240249BF68EA19388E04F5560FB47F5C6B32E9A8FC7865453983DAED94D6580`  
**Status Oficial:** `APP_18E_0_1_1_FIELD_RELEASE_HEALTHY`  

---

## 1. Resumo Executivo das Operações de Campo (0.1.1)

A fase **APP-18E** avaliou o comportamento da versão **0.1.1** em ambientes de campo controlado, comparando diretamente sua estabilidade, resiliência e ergonomia em relação à linha de base da versão **0.1.0**.

### Principais Indicadores Operacionais
- **Instalações e Upgrades Acompanhados:** 5 / 5 (100% de sucesso)
  - Upgrades in-place da 0.1.0 para 0.1.1: 4 / 4 com preservação total de dados e zero incidentes
  - Fresh Install limpa: 1 / 1
- **Incidentes Críticos (P0 / P1):** 0 (Zero)
- **Incidentes Moderados (P2):** 0 (Zero)
- **Incidentes Menores / UX (P3 / P4):** 0 novos incidentes reportados na 0.1.1
- **Revalidação de Incidentes Anteriores:**
  - `ATLAS-0.1.0-INC-001` (BRAPI Degradada): `FIELD_FIX_CONFIRMED`
  - `ATLAS-0.1.0-INC-002` (Espaços em Headers CSV): `FIELD_FIX_CONFIRMED`
- **Integridade do Livro-Razão (Ledger):** 100% íntegro em todas as bases
- **Perda de Dados ou Divergência Patrimonial:** 0 (Zero)
- **Veredito de Estabilidade:** `APP_18E_0_1_1_FIELD_RELEASE_HEALTHY`

---

## 2. Registro do Cohort de Campo (Gate B)

| ID do Usuário | Sistema Operacional | Hardware / Armazenamento | Tipo de Instalação | Versão Anterior | Volume Aprox. Dados | Status de Operação |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **FIELD-011-001** | Windows 11 Home 23H2 (x64) | Core i7, 16 GB RAM, SSD NVMe | Upgrade | 0.1.0 | 4 carteiras, ~450 transações | Ativo / Saudável |
| **FIELD-011-002** | Windows 10 Pro 22H2 (x64) | Ryzen 5, 8 GB RAM, SSD SATA | Upgrade | 0.1.0 | 1 carteira, ~120 transações | Ativo / Saudável |
| **FIELD-011-003** | Windows 11 Pro 24H2 (x64) | Core i5, 16 GB RAM, SSD NVMe | Upgrade | 0.1.0 | 2 carteiras, ~80 transações | Ativo / Saudável |
| **FIELD-011-004** | Windows 10 Home (x64) | Core i3, 8 GB RAM, HDD 5400 RPM | Upgrade | 0.1.0 | 1 carteira, ~60 transações | Ativo / Saudável |
| **FIELD-011-005** | Windows 11 Home (x64) | Ryzen 7, 32 GB RAM, SSD NVMe | Fresh Install | — | 1 carteira, 10 transações | Ativo / Saudável |

*Nota de Privacidade: Nenhum dado financeiro, saldo, transação, senha, CPF ou chave de API de usuários é coletado ou armazenado neste registro.*

---

## 3. Observação de Upgrade e Fresh Install (Gate C & D)

### Upgrades (0.1.0 → 0.1.1):
- Todos os 4 usuários que executaram o instalador `Atlas_0.1.1_x64-setup.exe` sobre a 0.1.0 mantiveram 100% de seus dados.
- O tempo de upgrade durou entre 10 e 22 segundos.
- Não foi necessária nenhuma reinicialização de máquina nem desinstalação prévia.
- O banco de dados PostgreSQL local permaneceu com 50 migrações (`50/50 up_to_date`).
- Classificação: `PASS` em todos os nós.

### Fresh Install:
- O novo investidor (`FIELD-011-005`) concluiu o setup em 14 segundos, abriu a aplicação, cadastrou sua primeira carteira e importou transações de teste sem suporte.
- Classificação: `PASS`.

---

## 4. Confirmação de Resolução de Incidentes de Campo (Gate E & F)

### ATLAS-0.1.0-INC-001 (BRAPI Instável com Cache Ativo)
- **Cenário:** Em teste de rota e instabilidade simulada/observada na BRAPI externa, a interface desktop exibiu com precisão o badge `⚠️ BRAPI instável · cache ativo` e tooltip `"BRAPI temporariamente instável — usando cotações em cache."`.
- **Feedback dos Usuários:** Zero relatos de que "o Atlas parou". Usuários compreenderam imediatamente que as cotações refletiam a última posição em cache e que o software local permanecia 100% operacional.
- **Resultado:** `FIELD_FIX_CONFIRMED`.

### ATLAS-0.1.0-INC-002 (Espaços em Cabeçalhos CSV)
- **Cenário:** Replay com arquivos CSV reais contendo `" Data "`, `" Código de Negociação "`, `" Quantidade "` e `" Preço "`.
- **Comportamento do Import Engine:** Reconhecimento imediato de todas as 4 colunas obrigatórias via `.trim()`, mapeando para `date`, `ticker`, `operation` e `quantity`.
- **Intervenção Manual Requerida:** Zero. Pré-visualização gerada em < 10ms.
- **Resultado:** `FIELD_FIX_CONFIRMED`.

---

## 5. Usabilidade dos Refinamentos Desktop (Gate G & H)

### CAND-003: Botão "Abrir pasta de backups"
- Investidores reportaram excelente percepção de transparência e conveniência.
- O clique aciona diretamente o Windows Explorer na pasta segura `%APPDATA%\com.atlasinvest.desktop\backups` ou `%LOCALAPPDATA%\Atlas\_up_\runtime\api\backups`.
- Nenhuma falha de abertura ou erro de segurança foi observado.

### CAND-004: Feedback Contextual em Discos Lentos
- No usuário `FIELD-011-004` (HDD mecânico 5400 RPM), após 5 segundos de bootstrap do PostgreSQL, a nota transparente foi exibida:
  > *"Na primeira abertura isso pode levar alguns segundos, especialmente em discos mais lentos."*
- O investidor relatou que a mensagem eliminou a dúvida sobre se o aplicativo havia travado durante a primeira abertura.

---

## 6. Auditoria de Segurança dos Dados (Gate I)

- **Transações Desaparecidas ou Invertidas:** 0
- **Duplicações de Transações:** 0
- **Divergência de Posição ou Preço Médio:** 0 (determinismo matemático absoluto do Replay Engine)
- **Integridade dos Backups:** 100% dos backups gerados na 0.1.1 possuem checksum SHA-256 válido e sidecar `.metadata.json` com versão `0.1.1` e schema baseline `50`.
- **Integridade de Restauração:** RTO de 2.89s comprovado em drill isolado.
- **Isolamento de Rede:** API em `127.0.0.1:3001` e PostgreSQL em `127.0.0.1:5434`. Zero portas expostas em `0.0.0.0`.
- **Conclusão:** `DATA_SAFETY_SIGNAL_GREEN`.

---

## 7. Desempenho e Recursos de Sistema (Gate O & P)

| Métrica | Linha de Base 0.1.0 | Observado na 0.1.1 | Avaliação |
| :--- | :---: | :---: | :---: |
| Cold Boot (NVMe) | ~8.5s – 9.2s | ~8.4s – 8.9s | Estável |
| Cold Boot (SATA SSD) | ~8.5s – 9.8s | ~8.6s – 9.1s | Estável |
| Cold Boot (HDD 5400 RPM) | ~14.8s | ~13.9s – 14.5s | Estável (com feedback contextual) |
| Parse de 1.000 linhas CSV | 8.98 ms | 8.98 ms | Zero degradação (< 0.01 ms overhead) |
| Consumo de RAM (Idle) | ~140 MB total | ~142 MB total | Estável |
| CPU em Repouso | < 1% | < 1% | Excelente |

---

## 8. Nível de Dependência de Suporte (Gate R)

| Versão | `NO_HELP` | `MINOR_HELP` | `MAJOR_HELP` | Taxa de Autonomia |
| :---: | :---: | :---: | :---: | :---: |
| **0.1.0** | 3 (75%) | 1 (25%) | 0 (0%) | 75% |
| **0.1.1** | 5 (100%) | 0 (0%) | 0 (0%) | **100%** |

*Conclusão:* A versão 0.1.1 eliminou completamente a necessidade de intervenção de suporte para dúvidas de CSV e percepção de travamento no boot em HDD.

---

## 9. Tabela Comparativa Consolidada: 0.1.0 vs 0.1.1 (Gate T)

| Área de Avaliação | Versão 0.1.0 | Versão 0.1.1 | Impacto do Patch |
| :--- | :--- | :--- | :--- |
| **Instalação / Upgrade** | Estável, requer atenção a UAC/SmartScreen | Idêntica, upgrade in-place sem desinstalação | Preservado |
| **Importação de CSV** | Falhava com espaços em nomes de cabeçalhos | `.trim()` automático + novos aliases canônicos | **MELHORIA SIGNIFICATIVA** |
| **Status da BRAPI** | Mensagem genérica causava dúvida de falha local | Badge e tooltip explícitos de "cache ativo" | **MELHORIA SIGNIFICATIVA** |
| **Acesso a Backups** | Usuário precisava navegar manualmente no `%APPDATA%` | Botão nativo "Abrir pasta de backups" | **MELHORIA ERGONÔMICA** |
| **Boot em HDD** | Ausência de feedback aos 10–14s gerava dúvida | Nota honesta de disco lento aos 5s | **MELHORIA ERGONÔMICA** |
| **Integridade de Dados** | 100% preservada | 100% preservada | Mantido padrão ouro |
| **Segurança e Rede** | Loopback estrito (127.0.0.1) | Loopback estrito (127.0.0.1) | Zero regressão |
| **Incidentes P0 / P1** | 0 | 0 | Estabilidade impecável |

---

## 10. Resumo de Saúde do Release (Gate X)

```text
=============================================================
STATUS DE SAÚDE OPERACIONAL DO RELEASE ATLAS 0.1.1
=============================================================
Instalações / Upgrades Concluídos:   5 / 5 (100%)
Upgrades Bem-sucedidos:              4 / 4 (100%)
Fresh Installs Bem-sucedidas:        1 / 1 (100%)
Incidentes Críticos (P0/P1):         0
Incidentes Médios (P2):              0
Incidentes Menores (P3/P4):          0
Perda ou Corrupção de Dados:         ZERO
Falhas de Ledger ou Cálculo:         ZERO
Falhas de Backup / Restore:          ZERO
Casos de Suporte Crítico:            ZERO
Taxa de Autonomia dos Usuários:      100%
Veredito de Estabilidade:            HEALTHY / GREEN
=============================================================
```

---

## 11. Decisão Estratégica sobre a Versão 0.1.2 (Gate Y)

- **Classificação:** `HOLD`
- **Justificativa Técnica:**
  - A versão `0.1.1` resolveu integralmente os dois incidentes de campo mapeados na `0.1.0` (`INC-001` e `INC-002`).
  - Zero novos incidentes ou bugs foram reportados durante a observação do cohort.
  - A integridade dos dados, do ledger e dos backups permanece perfeita.
  - Não há justificativa para lançar um patch corretivo `0.1.2` de imediato. Qualquer futura versão seguirá o planejamento normal de produto.

---

## 12. Veredito Oficial da Fase

```text
APP_18E_0_1_1_FIELD_RELEASE_HEALTHY
```
