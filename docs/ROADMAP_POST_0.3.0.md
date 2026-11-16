# Project Atlas — Roadmap Pós-0.3.0

**Data de Atualização:** 16 de Novembro de 2026  
**Status da Versão Atual:** `Atlas 0.3.0 Estável` (`APP_21A_0_3_0_FIELD_RELEASE_HEALTHY`)  
**Decisão Operacional:** `HOLD` (Sem necessidade de patch `0.3.1`)

---

## 1. Princípio Orientador

O planejamento de produto pós-0.3.0 baseia-se estritamente nas evidências reais coletadas em campo durante a fase APP-21A, respeitando os pilares fundamentais do Project Atlas:
- Livro-razão (ledger) append-only como única fonte da verdade patrimonial;
- Cálculos com precisão arbitrária estrita (zero floats IEEE 754);
- Isolamento seguro em ambiente local (loopback first: API `127.0.0.1:3001`, DB `127.0.0.1:5434`);
- Honestidade analítica e fiscal (Bens e Direitos puramente pelo custo histórico de aquisição);
- Princípio: `OBSERVE → MEASURE → TRIAGE → DECIDE`.

---

## 2. Must Fix (Defeitos / Correções Imediatas)

*Nenhum defeito impeditivo identificado em campo.*  
A versão 0.3.0 opera com zero incidentes P0, P1 ou P2 registrados. Nenhuma versão corretiva `0.3.1` é necessária no momento.

---

## 3. Should Improve (Melhorias Ergonômicas e Refinamentos)

1. **Filtros Temporais na Exportação Excel:** Opção de selecionar intervalos de datas para limitar o volume exportado na aba Movimentações.
2. **Metadados Adicionais no Excel:** Inclusão de notas explicativas nas células de cabeçalho sobre a metodologia de apuração.
3. **Múltiplos Fundamentalistas Complementares:** Avaliar inclusão cuidadosa de EV/EBITDA e Margem Líquida quando disponibilizados com integridade pela fonte de mercado.

---

## 4. Candidate Features (Próximo Minor Release — Linha 0.4.0)

1. **Aprimoramento do Módulo IRPF Anual:**
   - Suporte a cadastro explícito de CNPJ de fontes pagadoras / administradoras de FIIs para agilizar transcrição para o programa gerador da declaração da RFB.
   - Exportação estruturada do Relatório de Apoio IRPF em PDF amigável para impressão e arquivamento contábil.
2. **Relatório de Apoio Mensal para DARF de Renda Variável:**
   - Extensão da visualização fiscal para apuração mensal consolidada de operações comuns e day-trade, compensação de prejuízos acumulados e cálculo de DARF com código 6015.
3. **Resumo Gerencial Consolidado no Excel:**
   - Inclusão opcional de uma aba de síntese com alocação percentual por classe de ativos (Ações, FIIs, Tesouro Direto, ETFs).

---

## 5. Later (Evoluções de Médio / Longo Prazo)

1. **Sincronização Direta com a B3 (Área do Investidor):**
   - Investigação de arquitetura segura para importação automática via credenciais locais ou integrações autenticadas, com auditoria de privacidade estrita.
2. **Certificação Digital e Assinatura de Código (Code Signing EV):**
   - Assinatura oficial do instalador Windows para eliminar avisos SmartScreen em distribuições públicas amplas.
3. **Atlas Multiplataforma (Mobile / Tablet Local):**
   - Extensão do cliente móvel com sincronização segura ponto a ponto na rede local privada.
