# Atlas Invest — Release Notes
## Versão 0.1.0-rc.1 (Release Candidate 1)

Data: 15 de Novembro de 2026  
Canal: Desktop Standalone (Windows x64)  
Baseline: `0.1.0-pilot.1`

---

### 1. Resumo Executivo
A versão **0.1.0-rc.1** consolida os aprendizados, feedback de usuário e validações operacionais de campo obtidas no piloto inicial (`APP-17C`). O produto mantém sua arquitetura estritamente **local-first** com banco de dados isolado no computador do usuário, elevando a maturidade para o ciclo formal de **Release Candidate**.

---

### 2. O Que Mudou
- **Melhoria de Mensagens no Importador CSV (PILOT-17C-001):**
  - Células sem preço ou com valores inválidos agora exibem mensagens claras em português amigável (`Preço unitário ausente ou inválido` e `Quantidade ausente ou inválida`), eliminando a exibição de aspas vazias (`""`) ou códigos técnicos internos na tabela de pré-visualização.
- **Robustez Expandida de Cabeçalhos CSV (Gate D):**
  - Adicionado suporte a sinônimos e termos usuais do mercado financeiro brasileiro para arquivos delimitados por vírgula ou ponto e vírgula:
    - Preço: `cotacao`, `cotação`, `vl_unitario`, `vlunitario`.
    - Quantidade: `qtde`, `quantidades`.
    - Operação: `movimentacao`, `movimento`.
    - Ativo: `sigla`.
    - Custos: `taxa`, `total_taxas`.
- **Metadados Estruturados de Backup (Gate I):**
  - A rotina de backup manual em Configurações agora gera, além do arquivo `.sql` e do checksum `.sha256`, o sidecar de auditoria `.metadata.json` contendo versão do app, baseline de migrações (50/50), timestamp e tamanho, sem dados pessoais ou financeiros.
- **Feedback de Boot e Orquestração Local:**
  - Padronização das mensagens de transição durante a inicialização do runtime (preparação do PostgreSQL local na porta 5434 e checagem de integridade estrutural das 50 migrations).

---

### 3. Bugs e Inconsistências Corrigidos
- Correção de vazamento de identificador técnico `INVALID_UNIT_PRICE` diretamente na interface de preview de importação.
- Eliminação de dependência de nomenclatura rígida exclusiva para colunas de quantidade e preço em planilhas geradas por corretoras nacionais.

---

### 4. Limitações Conhecidas (Known Limitations)
- **Transparência B3:** O Atlas **NÃO** possui conexão direta de rede com os servidores da B3. Cotações de fechamento e apuração patrimonial são obtidas via provedor de mercado (BRAPI pública ou com chave própria no Windows Credential Manager). Todas as movimentações patrimoniais são inseridas sob custódia e controle exclusivo do investidor via arquivos de extrato ou lançamentos manuais.
- **Primeiro Boot:** Em discos mecânicos ou após reinicialização do sistema operacional, o primeiro boot pode levar entre 8s e 12s para garantir o lock exclusivo do PostgreSQL e verificação de schema.
- **Exportação:** Exportação de posições consolidadas em formato planilha (.xlsx/.csv) permanece mapeada no backlog de produto para releases subsequentes.

---

### 5. Procedimentos de Backup e Restauração Fail-Safe
- **Geração:** Acessar `Perfil & Configurações` → Aba `Backup` → Clicar em `Gerar Backup Local Agora`.
- **Diretório:** Arquivos gerados residem em `%LOCALAPPDATA%\Atlas\_up_\runtime\api\backups\`.
- **Validação:** Cada dump possui arquivo `.sha256` correspondente para confirmação criptográfica de integridade antes de qualquer tentativa de restauração.

---

### 6. Instruções de Atualização (Upgrade)
1. Baixe o instalador `Atlas_0.1.0-rc.1_x64-setup.exe`.
2. Execute o instalador sobre a versão existente (`0.1.0-pilot.1`).
3. O instalador substitui com segurança os binários de runtime sem afetar seu banco de dados local (`%LOCALAPPDATA%\Atlas\pg_data`) ou histórico de backups.
4. Ao abrir a aplicação, a verificação de migrations é executada automaticamente e suas carteiras, transações e configurações permanecerão exatamente no estado anterior.

---

### 7. Riscos e Mitigações
- **Downgrade de Versão:** Não é recomendado executar versões anteriores após upgrade sem antes efetuar um backup manual.
- **Isolamento de Processos:** Em caso de encerramento abrupto pelo Windows, o mecanismo interno de limpeza de `postmaster.pid` garante a liberação de porta sem intervenção manual do usuário.
