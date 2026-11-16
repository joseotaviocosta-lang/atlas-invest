# Project Atlas — Release Notes v0.2.0

Data de Lançamento: 16 de Novembro de 2026  
Versão: `0.2.0`  
Canal: Estável (`stable`)  
Plataforma Alvo: Windows x64 (Windows 10 1909+ / Windows 11)  
Baseline Anterior: `0.1.1` (`v0.1.1`)

---

## 1. Destaques da Versão 0.2.0

O Atlas `0.2.0` consolida o primeiro ciclo de expansão funcional do produto após o congelamento estável da linha 0.1.x, entregando três novas capacidades solicitadas por investidores e validadas em campo controlado, sem romper as garantias estritas de determinismo patrimonial, isolamento de rede loopback e integridade transacional.

---

## 2. Novas Funcionalidades

### 2.1. Exportação de Carteira para Excel (.xlsx) Canônica
- **Motor de Exportação Puro:** Gera planilhas nativas em formato OpenXML `.xlsx` diretamente a partir do estado canônico derivado da carteira, sem duplicação de regras ou divergência de saldos.
- **Auditoria e Transparência:** Exporta colunas estruturadas contendo Ticker, Tipo de Ativo, Quantidade, Custo Médio, Custo Total, Preço Atual, Valor de Mercado, Ganho/Perda Não Realizado e Alocação Percentual.
- **Segurança e Anti-Formula Injection:** Sanitização rigorosa de células contra injeção de fórmulas (escape automático de caracteres `=`, `+`, `-`, `@`, `\t`, `\r`).
- **Performance:** Geração instantânea comprovada em benchmark (< 300ms para 1.000 posições).
- **Offline First:** Opera localmente sem dependência de internet ou servidores de terceiros.

### 2.2. Indicadores Fundamentalistas Descritivos
- **Contexto Informativo de Mercado:** Exibição de múltiplos de valuation (P/L, P/VP, Dividend Yield, ROE e Valor de Mercado) diretamente no modal de detalhes do ativo.
- **Neutralidade Absoluta:** O Atlas não emite recomendações, preços-alvo ou ratings; os múltiplos são estritamente descritivos e informativos.
- **Matriz de Estados Canônica:** Tratamento honesto e auditável para os estados de cotação e fundamentos:
  - `FRESH`: dado sincronizado e recente da fonte;
  - `CACHED`: dado em cache dentro do período de validade;
  - `STALE`: dado desatualizado exibido com badge visual discreto;
  - `UNAVAILABLE`: ausência de dado indicada estritamente por travessão (`—`), nunca por zero (`0,00`).
- **Resiliência e Cache Offline:** Persistência local que assegura disponibilidade mesmo em caso de falha de conexão ou instabilidade do provedor de cotações.

### 2.3. Cópia Rápida de Ticker (Quick Ticker Copy)
- **Facilidade Operacional:** Botão de cópia rápida posicionado junto aos tickers na Tabela de Posições, Modal de Detalhes e Radar de Cotações.
- **Acessibilidade Completa:** Suporte integral a navegação por teclado, leitor de tela (`aria-label`) e feedback visual acessível de confirmação.

---

## 3. Compatibilidade e Atualização

- **Upgrade Suave a partir da 0.1.1:** O instalador detecta automaticamente a instalação anterior e preserva todos os dados de usuários, carteiras, transações e backups.
- **Zero Schema Change:** Mantidas exatamente as 50 migrations canônicas do banco de dados relacional PostgreSQL local.
- **Compatibilidade Retroativa de Backups:** Backups gerados nas versões `0.1.0` e `0.1.1` permanecem 100% restauráveis e compatíveis.

---

## 4. Segurança e Privacidade

- **Loopback Enforced:** A API (`127.0.0.1:3001`) e o banco de dados (`127.0.0.1:5434`) permanecem estritamente restritos à interface loopback local, sem exposição para rede local (`0.0.0.0`) ou internet.
- **Sanitização de Logs:** Logs operacionais e diagnósticos não contêm senhas, tokens de autenticação ou payloads confidenciais do investidor.
- **Isolamento Anti-Enumeração:** Acesso a rotas ou recursos não autorizados retorna invariavelmente `404 Not Found`.

---

## 5. Limitações Conhecidas

- Aplicação não assinada digitalmente com certificado EV (`UNSIGNED_ACCEPTED_FOR_CONTROLLED_DISTRIBUTION`).
- Sem sincronização em nuvem ou suporte a dispositivos móveis.
- Sem integração automatizada direta com a B3 (CEI/Área do Investidor); requer importação via extratos suportados.
