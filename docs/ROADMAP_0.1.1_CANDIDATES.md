# ROADMAP E BACKLOG CANDIDATO — ATLAS 0.1.1 & ALÉM

## 1. Contexto e Filosofia de Evolução

Com o lançamento estável da versão `0.1.0` do **Atlas Invest** (commit executável `eca0ba9`, tag `v0.1.0`), o produto ingressou em sua fase de **Operações de Produto e Monitoramento de Campo** (APP-18A).

A política de evolução do Atlas é regida pelo princípio fundamental:
> **OBSERVE → RECORD → TRIAGE → PRIORITIZE**

Nenhuma funcionalidade é desenvolvida por impulso ou sem fundamentação empírica de uso real. O release `0.1.0` permanece em **Strict Release Freeze**; as melhorias e correções mapeadas neste documento formam a base para o ciclo de planejamento da versão de manutenção e melhoria de qualidade de vida `0.1.1` e marcos futuros.

---

## 2. Critérios de Triagem e Classificação de Severidade

Os itens recebidos do campo são categorizados segundo a matriz de severidade:

- **P0 — Critical (Data Integrity / Safety / Blockers):**
  - Perda de dados, corrupção de ledger, bypass de isolamento, cálculo financeiro errôneo, crash impedindo inicialização.
  - *SLA:* Hotfix imediato.
  - *Estado em 0.1.0:* **ZERO ocorrências.**

- **P1 — High (Core Flow Impairment):**
  - Quebra de fluxo essencial (backup, restore, importação de CSV canônico) sem workaround plausível.
  - *Estado em 0.1.0:* **ZERO ocorrências.**

- **P2 — Medium (Degraded Experience / Significant Edge Case):**
  - Falha em cenário secundário com workaround conhecido; lentidão excessiva em hardware homologado.
  - *Estado em 0.1.0:* **ZERO ocorrências.**

- **P3 — Low / Quality of Life (Minor Defect / Usability Polish):**
  - Inconveniência visual, tolerância a pequenas variações de entrada (ex: espaços em branco em cabeçalhos CSV), feedback de estado aprimorado.

- **P4 — Trivial / Cosmetic (Copy / Documentation):**
  - Textos de ajuda, clareza de mensagens informativas sobre provedores externos (ex: BRAPI offline).

---

## 3. Matriz de Priorização (Impacto vs. Frequência vs. Risco)

| ID | Descrição | Categoria | Impacto | Frequência | Risco de Regressão | Prioridade | Versão Alvo |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **CAND-001** | Normalização de espaços em branco (`.trim()`) em cabeçalhos de importação CSV (`ATLAS-0.1.0-INC-002`) | Bugfix (P3) | Médio | Alta (arquivos de terceiros) | Muito Baixo | **Alta** | **0.1.1** |
| **CAND-002** | Refinamento do texto explicativo quando a BRAPI estiver offline/degradada (`ATLAS-0.1.0-INC-001`) | UX/Copy (P4) | Baixo | Média (dependência externa) | Quase Nulo | **Alta** | **0.1.1** |
| **CAND-003** | Atalho direto na UI para abrir a pasta de backups no Windows Explorer (`shell.openPath`) | UX Polish | Baixo | Média | Muito Baixo | **Média** | **0.1.1** |
| **CAND-004** | Micro-animação/indicador textual de progresso durante inicialização em HD mecânico lento (>10s) | UX Polish | Médio | Baixa (apenas HDDs) | Baixo | **Média** | **0.1.1** |
| **CAND-005** | Botão de cópia rápida de ticker (`Copy to clipboard`) na tabela de ativos e carteira | Usabilidade | Baixo | Alta | Muito Baixo | **Baixa** | **0.1.1** |
| **CAND-006** | Exportação consolidada de posições da carteira em formato Excel (.xlsx) / CSV tabular completo | Feature Request | Alto | Média | Baixo | **Backlog** | **0.2.0** |
| **CAND-007** | Assinatura de código comercial (EV Code Signing) para eliminação completa do SmartScreen no Windows | Distribuição | Alto | Alta (todos os fresh installs) | Nulo (infra/build) | **Backlog** | **0.2.0** |
| **CAND-008** | Integração direta B3 via CEI/Área do Investidor (OAuth / API Governamental) | Feature Request | Alto | Alta | Alto (segurança/escopo) | **Backlog** | **Futuro (1.0+)** |

---

## 4. Escopo Candidato da Versão 0.1.1 (Target Scope)

O release `0.1.1` é concebido estritamente como um release de **manutenção, tolerância de entrada e clareza de usuário**, sem alterações de schema ou de regras de cálculo.

### 4.1. Must-Fix (Defeitos de Tolerância e Copy)
1. **CAND-001 — Trim de Cabeçalhos no CSV (`ATLAS-0.1.0-INC-002`):**
   - *Ocorrência em 0.1.0:* Alguns softwares (e.g. exportações de NuInvest e planilhas editadas) salvam colunas com espaçamento residual, como `" Ativo "`, `" Data "`. O parser atual exige correspondência estrita no mapeamento de aliases.
   - *Solução:* Aplicar `.trim()` nas chaves durante a etapa de identificação de colunas no `import-engine`.
   - *Critério de Aceite:* CSV com cabeçalhos contendo espaços laterais deve ser importado com sucesso sem necessidade de pré-edição manual.

2. **CAND-002 — Copy Claro para Quedas Temporárias da BRAPI (`ATLAS-0.1.0-INC-001`):**
   - *Ocorrência em 0.1.0:* Em caso de timeout da BRAPI, o badge exibe "Provedor indisponível" em vermelho, gerando insegurança no usuário que pensa que o Atlas está com defeito.
   - *Solução:* Atualizar o badge para: *"BRAPI temporariamente instável (cotações em cache mantidas)"* e tooltip explicativo.
   - *Critério de Aceite:* O usuário é claramente informado de que o Atlas continua funcionando offline e que a instabilidade é do serviço externo de cotações.

### 4.2. Should-Fix (Melhorias de Usabilidade Desktop)
1. **CAND-003 — Botão "Abrir pasta no Explorer":**
   - *Justificativa:* Usuários geram backups (`.sql` + `.sha256`), mas precisam navegar manualmente até `%LOCALAPPDATA%\Atlas\backups`.
   - *Solução:* Invocar comando Tauri com path da pasta de backup via API nativa do sistema.

2. **CAND-004 — Mensagem de Carregamento Estendido em HDDs:**
   - *Justificativa:* Em máquinas com HD 5400 RPM, a subida do PostgreSQL e inicialização leva ~14.8 segundos, durante os quais a splashscreen ficava estática.
   - *Solução:* Após 5 segundos na splashscreen, exibir texto: *"Iniciando serviços locais seguros do banco de dados..."*.

### 4.3. Escopo Explicitamente Proibido para 0.1.1
- Nenhuma alteração nas migrations do Prisma (permanecem 50/50).
- Nenhuma alteração no motor de replay (`@atlas/portfolio-engine`) ou regras tributárias (`@atlas/tax-engine`).
- Nenhuma alteração nas portas de bind (`127.0.0.1:3001` e `127.0.0.1:5434`).
- Nenhuma dependência externa nova.

---

## 5. Estratégia de Branching e Release para 0.1.1

Para assegurar o isolamento do código estável e permitir a continuidade de desenvolvimentos em outras frentes:
1. **Branch Base de Manutenção:** Criar `release/0.1.x` a partir da tag `v0.1.0` quando o ciclo da 0.1.1 for autorizado.
2. **Ciclo de Desenvolvimento da 0.1.1:**
   - Implementação das correções CAND-001 a CAND-004.
   - Bateria de regressão completa (unitária, API, desktop, empacotamento NSIS).
   - Teste de upgrade in-place: `0.1.0 → 0.1.1` mantendo 100% dos dados.
3. **Distribuição Controlada:** Geração de `Atlas_0.1.1_x64-setup.exe` com seu respectivo checksum SHA-256 e release notes atualizados.
