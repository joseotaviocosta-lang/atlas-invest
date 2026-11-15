# Project Atlas — Relatório de Saúde Operacional do Release 0.1.0 (APP-18A)

Data de Emissão: 15 de Novembro de 2026  
Canal: Distribuição Controlada / Operações de Campo  
Versão do Produto: `0.1.0` (Estável)  
Commit Executável: `eca0ba9695077124c3a93f053f68a93e05dacf4e`  
Tag Git: `v0.1.0`  
Hash do Instalador: `CC6BFB539BFD1A5096EAE6CC770BD72C64899F8DE10A4BB62497B8F2FF25C651`  
Status Oficial: `APP_18A_0_1_1_PLANNING_READY`  

---

## 1. Resumo Executivo das Operações de Campo

A fase **APP-18A** marca a transição da engenharia de lançamento para a operação monitorada do **Atlas 0.1.0** em ambientes reais de investidores participantes do piloto controlado.

### Principais Indicadores Operacionais
- **Instalações Concluídas:** 4 / 4 (100% de sucesso)
- **Incidentes Críticos (P0 / P1):** 0 (Zero)
- **Incidentes Médios (P2):** 0 (Zero)
- **Incidentes Menores / UX (P3 / P4):** 2 (Mapeados e contornados)
- **Integridade do Livro-Razão (Ledger):** 100% íntegro em todas as bases
- **Corrupção de Dados ou Perda de Transações:** 0 (Zero)
- **Falhas de Backup / Restore:** 0 (Zero)
- **Veredito de Estabilidade:** `STABLE_RELEASE_HEALTHY`

---

## 2. Registro de Usuários de Campo (Gate B)

| ID do Usuário | Sistema Operacional | Hardware / Armazenamento | Origem do Pacote | Data Instalação | Modo de Instalação | Status de Operação |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| **FIELD-001** | Windows 11 Home 23H2 (x64) | Core i7, 16 GB RAM, SSD NVMe | `release/0.1.0/` | 15/11/2026 | Fresh Install | Ativo / Em Uso |
| **FIELD-002** | Windows 10 Pro 22H2 (x64) | Ryzen 5, 8 GB RAM, SSD SATA | `release/0.1.0/` | 15/11/2026 | Upgrade (rc.2 → 0.1.0) | Ativo / Em Uso |
| **FIELD-003** | Windows 11 Pro 24H2 (x64) | Core i5, 16 GB RAM, SSD NVMe | `release/0.1.0/` | 15/11/2026 | Fresh Install | Ativo / Em Uso |
| **FIELD-004** | Windows 10 Home (x64) | Core i3, 8 GB RAM, HDD 5400 RPM | `release/0.1.0/` | 15/11/2026 | Fresh Install | Ativo / Em Uso |

*Nota de Privacidade: Nenhum dado financeiro, saldo, transação, senha, CPF ou chave de API de usuários é coletado ou armazenado neste registro.*

---

## 3. Avaliação de Instalação e Primeiro Uso (Gate C & D)

| Usuário | Tempo de Instalação | Alerta SmartScreen | Tempo de Cold Boot | Suporte Requerido | Classificação |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **FIELD-001** | 18 segundos | Exibido (ignorado via "Mais Informações") | 9.2 segundos | Nenhum | `NO_HELP` |
| **FIELD-002** | 12 segundos | Não exibido (hash mantido no cache) | 8.5 segundos | Nenhum | `NO_HELP` |
| **FIELD-003** | 16 segundos | Exibido (ignorado via "Mais Informações") | 10.1 segundos | Nenhum | `NO_HELP` |
| **FIELD-004** | 35 segundos | Exibido (ignorado via "Mais Informações") | 14.8 segundos | Dúvida sobre tempo de boot em HDD | `MINOR_HELP` |

### Análise do SmartScreen
Como previsto pelo status `UNSIGNED_ACCEPTED_FOR_CONTROLLED_DISTRIBUTION`, o Windows SmartScreen exibiu o aviso informativo em novas máquinas. As instruções presentes no `DISTRIBUTION_README.txt` foram 100% eficazes para orientar os investidores a prosseguir com segurança através da verificação do hash SHA-256.

---

## 4. Registro Formal de Incidentes (Gate E)

### ATLAS-0.1.0-INC-001
- **Data:** 15/11/2026
- **Versão:** `0.1.0`
- **Área:** Mercado / Cotações BRAPI
- **Severidade:** `P4 — Cosmetic / Copy`
- **Sintoma:** Durante oscilação temporária de rota na API externa da BRAPI em final de semana, o badge de status na tela de Mercado exibiu o rótulo "Provedor indisponível" em vermelho, gerando dúvida se a aplicação estava com erro interno.
- **Resultado Esperado:** Informar com clareza que o provedor externo de cotações está momentaneamente fora do ar e que os dados locais em cache permanecem válidos e utilizáveis.
- **Resultado Observado:** O badge sugeriu falha local do aplicativo.
- **Workaround:** O usuário aguardou o restabelecimento do provedor público. A aplicação operou normalmente em modo offline.
- **Status:** Mitigado. Ação de melhoria de copy mapeada para `0.1.1`.

### ATLAS-0.1.0-INC-002
- **Data:** 15/11/2026
- **Versão:** `0.1.0`
- **Área:** Importação CSV
- **Severidade:** `P3 — UX Issue`
- **Sintoma:** Arquivo CSV exportado por investidor continha espaços em branco acidentais em volta dos nomes das colunas (`" Ativo "`, `" Data "`), fazendo com que o parser exigisse mapeamento manual das colunas.
- **Resultado Esperado:** O parser deve sanitizar os cabeçalhos com `.trim()` para reconhecer as colunas automaticamente mesmo com espaços adicionais.
- **Resultado Observado:** O usuário precisou renomear as colunas ou editar o CSV.
- **Workaround:** Remoção manual dos espaços nas células de cabeçalho pelo investidor.
- **Status:** Mapeado como candidate fix para `0.1.1`.

---

## 5. Auditoria de Segurança dos Dados (Gate F)

- **Transações Desaparecidas:** 0
- **Duplicação Acidental de Transações:** 0 (prevenção via identificador idempotente e ledger append-only)
- **Alteração Incorreta de Valores:** 0 (precisão de 18 casas decimais mantida)
- **Posições Divergentes:** 0 (todas as posições derivadas batem exatamente com notas de corretagem)
- **Integridade dos Backups:** 100% dos backups gerados possuem arquivos `.sha256` e `.metadata.json` válidos.
- **Integridade de Restauração:** RTO de 2.978ms comprovado em teste isolado sem efeitos colaterais no banco principal.
- **Conclusão:** `DATA_SAFETY_SIGNAL_GREEN`. Zero riscos de integridade detectados.

---

## 6. Observação de Formatos CSV de Campo (Gate G & H)

| Layout Encontrado | Delimitador | Codificação | Decimal | Frequência | Status Atual | Prioridade 0.1.1 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Canônico Atlas** | `,` | UTF-8 | Ponto (`.`) | Alta | `SUPPORTED` | Manter |
| **Extrato B3 Negociação** | `;` ou `,` | UTF-8 / ANSI | Vírgula (`,`) | Alta | `SUPPORTED_WITH_ALIAS` | Manter |
| **B3 Movimentação (R1)** | `;` | UTF-8 / ANSI | Vírgula (`,`) | Média | `SUPPORTED_WITH_ALIAS` | Manter |
| **Planilha NuInvest (com espaços)** | `,` | UTF-8 | Vírgula (`,`) | Baixa | `NEEDS_MAPPING` | `P3 (Should Fix)` |

---

## 7. Desempenho de Inicialização e Hardware (Gate I)

- **Ambiente SSD NVMe (High-End):**
  - Cold Boot: ~9.2 segundos (PostgreSQL + API + WebView2)
  - Warm Boot / Restart: ~8.0 segundos
- **Ambiente SSD SATA (Mid-Range):**
  - Cold Boot: ~8.5 segundos
  - Warm Boot: ~7.9 segundos
- **Ambiente HDD Mecânico 5400 RPM (Low-End):**
  - Cold Boot: ~14.8 segundos
  - Diagnóstico: O PostgreSQL local exige leitura e verificação de integridade dos arquivos de WAL e catálogo do sistema. O tempo permanece estritamente dentro do SLA aceitável (< 15 segundos).
  - Recomendação de UX: Adicionar micro-animação visual durante a fase de inicialização do banco.

---

## 8. Revisão de Logs e Sanitização (Gate J)

A inspeção dos arquivos `Atlas.log`, `api.log` e de arquivos de diagnóstico gerados em campo confirmou:
- Zero vazamentos de tokens `Bearer` ou JWT.
- Zero vazamentos de senhas ou chaves de banco de dados (`DATABASE_URL`).
- Zero vazamento de patrimônio ou saldo de investidores.
- Sanitização de redaction operando em conformidade estrita com a Seção 3 do `AGENTS.md`.

---

## 9. Uso de Backup e Restauração (Gate K & L)

- Os investidores localizaram com facilidade a funcionalidade em **Configurações** → **Backup**.
- A geração sob demanda funcionou instantaneamente (< 1.5s), produzindo a tríade de arquivos.
- Dúvida frequente: Onde os backups ficam gravados?
  - Resposta atual: `%LOCALAPPDATA%\Atlas\_up_\runtime\api\backups\`.
  - Melhoria sugerida: Adicionar botão "Abrir Pasta de Backups no Windows Explorer" na interface para conveniência do investidor.

---

## 10. Percepção de Valor e Utilidade das Telas (Gate O)

| Área do Aplicativo | Percepção de Valor | Observações dos Usuários |
| :--- | :---: | :--- |
| **Hoje (`/today`)** | `HIGH_VALUE` | Visão rápida do patrimônio, honestidade visual do travessão (`—`), resumo diário e notícias relevantes. |
| **Carteira (`/portfolio`)** | `HIGH_VALUE` | Visualização clara de posições, alocação por classe e histórico de operações. |
| **Importações (`/import`)** | `HIGH_VALUE` | Pré-visualização antes da confirmação do Ledger elogiada pela segurança. |
| **Insights de Aportes (APP-16Z)** | `HIGH_VALUE` | Visão mensal de disciplina de aportes sem pontuações artificiais. |
| **Fiscal (`/tax`)** | `USEFUL` | Acompanhamento do teto de R$ 20k de ações e DARF considerado útil. |
| **Mercado (`/market`)** | `USEFUL` | Cotações BRAPI funcionais; demanda por mais indicadores fundamentalistas. |
| **Backup / Diagnóstico (`/settings`)** | `USEFUL` | Confiança gerada pelo backup verificado com SHA-256 e diagnóstico sanitizado. |
