# ATLAS INVEST — CANDIDATOS E BACKLOG DE PRODUTO (0.1.2+)

**Data de Atualização:** 16 de Novembro de 2026  
**Status do Release Atual:** `0.1.1` (Estável e Saudável em Campo)  
**Decisão da Fase APP-18E:** `HOLD` (Nenhum hotfix ou patch de emergência necessário)  

---

### Visão Geral

Com a estabilização completa do patch `0.1.1`, os incidentes de cabeçalhos CSV (`INC-002`) e cópia de degradação da BRAPI (`INC-001`) foram integralmente resolvidos sem regressões.

Este documento consolida as demandas de conveniência, robustez de dados e expansões mapeadas para futuras iterações planejadas, sem urgência de curto prazo.

---

### 1. Must Fix (Defeitos Críticos ou Bloqueadores)

*Nenhum defeito crítico mapeado.*  
**Status:** `NO_0_1_2_SCOPE_YET` (Zero incidentes P0, P1 ou P2 reportados).

---

### 2. Should Fix (Melhorias de Usabilidade e Robustez de Importação)

- **CAND-012-001 (Parser de CSV com Aspas Escapadas Complexas):**
  - *Contexto:* Exportações de corretoras que incluem descrições de fundos com aspas duplas internas ou quebras de linha dentro do mesmo campo (ex: `"Fundo XP Macro \"FIC FIM\""`).
  - *Prioridade:* Média. Não bloqueou nenhum usuário do cohort atual.
- **CAND-012-002 (Feedback de Cópia Rápida de Ticker):**
  - *Contexto:* Na tela de Mercado e Carteira, adicionar botão rápido para copiar o ticker do ativo com um clique para a área de transferência.
  - *Prioridade:* Baixa.

---

### 3. Could Add (Expansões Funcionais Planejadas de Médio Prazo)

- **CAND-012-003 (Exportação de Relatórios de Carteira em Excel):**
  - Geração de planilhas formatadas (`.xlsx`) com resumo patrimonial e tabela de posições derivadas.
- **CAND-012-004 (Indicadores Fundamentalistas Básicos na Tela de Mercado):**
  - P/L, P/VP e Dividend Yield dos ativos acompanhados via BRAPI.

---

### 4. Later / Backlog Estratégico (Roadmap de Longo Prazo)

- Integração automatizada com a Área do Investidor B3.
- Certificação digital de código estendida (EV Code Signing) para eliminação de alertas do Windows SmartScreen em distribuição pública ampla.
- Sincronização multi-dispositivo cifrada ponta a ponta (E2EE Cloud Sync).
- Aplicativo mobile nativo integrado.
