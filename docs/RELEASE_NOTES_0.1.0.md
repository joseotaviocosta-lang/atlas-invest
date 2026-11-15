# Atlas Invest — Release Notes
## Versão 0.1.0 (Primeira Versão Estável / Production Baseline)

Data: 15 de Novembro de 2026  
Canal: Desktop Standalone (Windows x64)  
Baseline: `0.1.0-rc.2`

---

### 1. Resumo Executivo
A versão **0.1.0** representa a primeira entrega estável do **Atlas Invest** para Windows Desktop. O produto adota uma arquitetura estritamente **local-first**, executando um banco de dados relacional PostgreSQL local e uma API local privada de alta performance empacotados em um único instalador desktop leve, rápido e resiliente.

Esta versão formaliza o encerramento do ciclo de Release Candidates (RC1 e RC2) e consolida a homologação integral dos 21 gates de engenharia da fase **APP-17F**, assegurando determinismo matemático financeiro, isolamento de dados do investidor e total soberania patrimonial.

---

### 2. Destaques da Versão Estável

- **Arquitetura 100% Local-First e Standalone Runtime:**
  - Instalação sem dependência de Docker, WSL ou configurações manuais de banco de dados.
  - Runtime privado isolado contendo Node.js embarcado, PostgreSQL 18 local (porta 5434) e API desktop privada (porta 3001).
  - Execução offline contínua: todas as operações essenciais (gestão patrimonial, importação de notas, consulta a históricos, simulações de aportes e relatórios fiscais) funcionam sem conexão à internet.

- **Segurança e Isolamento Estrito de Loopback (Zero LAN Exposure):**
  - Tanto o PostgreSQL (`127.0.0.1:5434`) quanto a API (`127.0.0.1:3001`) escutam estritamente na interface de loopback.
  - Zero binds em `0.0.0.0`, impossibilitando qualquer acesso ou varredura não-autorizada a partir da rede local ou pública.
  - Chaves de integração externa (ex.: BRAPI) armazenadas exclusivamente no cofre seguro do sistema operacional (Windows Credential Manager).
  - Logs estruturados e diagnósticos exportáveis com mascaramento automático de credenciais, senhas, tokens Bearer e valores monetários.

- **Resiliência e Recuperação Automática contra Falhas:**
  - Tolerância comprovada a desligamentos abruptos e interrupções inesperadas (crash recovery) com preservação de 100% dos dados e sem corrupção de banco.
  - Limpeza automática de arquivos de lock (`postmaster.pid`) obsoletos em caso de reinício forçado.
  - Gerenciador de instância única robusto no Windows, impedindo conflitos entre processos concorrentes.

- **Importação CSV Flexível e Tolerante:**
  - Suporte abrangente ao padrão brasileiro de arquivos: delimitadores vírgula (`,`) e ponto-e-vírgula (`;`), além de formatação decimal brasileira (`35,50`).
  - Reconhecimento automático de sinônimos e cabeçalhos comuns do mercado nacional (ex.: "Código do Ativo", "Papel", "Quantidade", "Valor Unitário").
  - Mensagens de erro e avisos de validação totalmente humanizados em português brasileiro.

- **Backup Triplo e Recuperação Verificada (Disaster Recovery):**
  - Mecanismo integrado de backup sob demanda gerando pacote triplo: dump SQL canônico (`.sql`), integridade criptográfica SHA-256 (`.sha256`) e metadados estruturados (`.metadata.json`).
  - Procedimento de restauração verificado contra banco isolado de teste (RTO comprovado inferior a 6 segundos).

- **Módulo de Investimentos Completo (Fases APP-1 a APP-16Z):**
  - Portfolio Engine determinístico com precisão arbitrária (zero floats).
  - Historical Contribution Insights & Goal Consistency (APP-16Z).
  - Simulador e comparador de cenários de aportes.
  - Linha do tempo de obrigações tributárias e inteligência fiscal contextual.
  - Monitoramento opcional de notícias e fatos relevantes em segundo plano.

---

### 3. Limitações Conhecidas e Transparência

- **Transparência B3:** O Atlas **NÃO** possui conexão direta com os servidores proprietários da B3. Cotações e dados de mercado são sincronizados via BRAPI (pública ou mediante chave do investidor).
- **Tempo de Inicialização a Frio:** Em discos mecânicos (HDD) ou após atualizações com aplicação de migrações DDL, a inicialização inicial pode levar entre 8s e 15s para garantir locks e validações estruturais do banco de dados.
- **Exportação:** Exportação direta para planilhas (.xlsx) está prevista para as próximas atualizações de produto.

---

### 4. Instruções de Instalação e Atualização

#### Instalação Limpa (Fresh Install):
1. Execute o instalador `Atlas_0.1.0_x64-setup.exe`.
2. Siga as instruções do assistente NSIS (instalação recomendada para o usuário corrente em `%LOCALAPPDATA%\Atlas`).
3. Ao concluir, marque a opção para iniciar o Atlas ou clique no atalho gerado na Área de Trabalho ou Menu Iniciar.

#### Atualização a Partir de Versões Anteriores (Pilot / RC):
1. Feche qualquer instância ativa do Atlas.
2. Execute o instalador `Atlas_0.1.0_x64-setup.exe`.
3. Os binários de aplicação e runtime serão atualizados automaticamente, preservando integralmente seu banco de dados local (`pg_data`), portfólios, transações e histórico de backups.
