# Project Atlas — Roadmap Pós-0.2.0

Data de Atualização: 16 de Novembro de 2026  
Status da Versão Atual: `Atlas 0.2.0 Estável` (`APP_20A_0_2_0_FIELD_RELEASE_HEALTHY`)

---

## 1. Princípio Orientador

O planejamento de escopo pós-0.2.0 baseia-se estritamente nas evidências reais de campo coletadas durante a fase APP-20A, respeitando os pilares fundamentais do Project Atlas:
- Livro-razão (ledger) como única fonte da verdade patrimonial;
- Cálculos com precisão arbitrária estrita (zero floats);
- Isolamento seguro em ambiente local (loopback first);
- Honestidade analítica e zero dados inventados ou fictícios.

---

## 2. Must Fix (Defeitos / Correções Imediatas)

*Nenhum defeito impeditivo identificado em campo.*  
A versão 0.2.0 opera com zero incidentes P0, P1 ou P2 registrados. Nenhuma versão corretiva `0.2.1` é necessária no momento.

---

## 3. Should Improve (Melhorias Ergonômicas e Refinamentos)

1. **Atalhos de Teclado Globais:** Facilitar alternância entre as 5 abas principais (`Hoje`, `Carteira`, `Mercado`, `Fiscal`, `IA`) sem depender exclusivamente do mouse.
2. **Indicador de Status do Provedor de Mercado:** Visibilidade mais explícita sobre a última sincronização bem-sucedida de cotações macro e indicadores de mercado no cabeçalho ou rodapé.
3. **Melhorias de Dica em Células do Excel:** Adicionar metadados descritivos nos cabeçalhos das colunas exportadas explicando a fórmula contábil de cada indicador.

---

## 4. Candidate Features (Próximo Minor Release — Linha 0.3.0)

1. **Expansão Contábil do Excel Export:**
   - Adição de aba suplementar para Proventos recebidos e provisionados no período.
   - Adição de aba suplementar para Histórico cronológico de transações da carteira.
   - Manutenção rigorosa de paridade contábil com o Replay Engine e proteção anti-injection.
2. **Relatório Consolidado de IRPF / Bens e Direitos:**
   - Geração de extrato estruturado para declaração anual de ajuste de IRPF baseado no custo de aquisição acumulado em 31/12.
   - Integração com as regras já estabelecidas no `@atlas/tax-engine`.
3. **Refinamento de Múltiplos Fundamentalistas:**
   - Inclusão gradual de EV/EBITDA e Margem Líquida para ativos do tipo Ação quando providos de forma auditável e confiável pela fonte de dados.

---

## 5. Later (Evoluções de Médio / Longo Prazo)

1. **Sincronização Direta com B3:**
   - Investigação de integrações seguras via APIs institucionais ou Open Finance, sujeita a viabilidade técnica e garantia de custódia local de credenciais.
2. **Certificação Digital e Assinatura de Código (Code Signing EV):**
   - Eliminação de alertas SmartScreen do Windows para distribuição pública ampla em larga escala.
3. **Atlas Multiplataforma (Mobile / Tablet Local):**
   - Extensão do cliente nativo local com sincronização segura ponto a ponto na rede doméstica.
