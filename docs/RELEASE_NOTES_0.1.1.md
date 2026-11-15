# ATLAS INVEST — NOTAS DE LANÇAMENTO (RELEASE NOTES)
## Versão 0.1.1 — Patch de Refinamentos & Resiliência em Campo

**Data:** 15 de novembro de 2026  
**Status do Release:** Release Candidate Patch / Controlled Distribution  
**Classificação:** Atualização de Manutenção e Usabilidade (Patch 0.1.1)  
**Compatibilidade com 0.1.0:** 100% retrocompatível, in-place upgrade sem perda de dados  
**Migrações de Banco de Dados:** Nenhuma migração nova (50/50 preservadas estritamente)  

---

### Visão Geral

A versão **0.1.0** estabeleceu com sucesso a primeira versão estável do Atlas Invest em ambientes Windows de produção real (Windows 10 e Windows 11, em unidades NVMe, SSD SATA e HDD mecânico). Durante o monitoramento ativo e a operação de campo controlada (APP-18A), o sistema demonstrou 0 falhas críticas (P0/P1), integridade total de dados e determinismo matemático rigoroso.

A versão **0.1.1** é um patch de refinamento de campo focado em resiliência de importação, clareza contextual e conveniência ergonômica da experiência desktop.

---

### 1. Correções & Resiliências Implementadas

#### CAND-001 / INC-002: Normalização e Tolerância a Espaços em Cabeçalhos CSV
- **Problema:** Usuários reportaram incidentes em que exportações de planilhas de corretoras ou B3 continham espaços residuais nos nomes das colunas (ex: `" Data do Negócio "`, `" Código de Negociação "`, `" Quantidade "`), causando falha de mapeamento e necessidade de edição manual do arquivo CSV.
- **Solução:** O analisador do `packages/import-engine/src/csv.ts` agora aplica `.trim()` automaticamente em todos os cabeçalhos de coluna na primeira linha antes de qualquer tentativa de resolução de aliases ou templates B3.
- **Aliases Adicionais:** Foram incorporados aliases canônicos para negociações multi-palavra B3 sem acentuação e sem espaçamento (`codigodenegociacao`, `datadonegocio`, etc.), assegurando reconhecimento instantâneo mesmo com formatos variantes.

#### CAND-002 / INC-001: Comunicação Honesta de Cotações em Degradação Parcial
- **Problema:** Quando o serviço externo BRAPI apresenta instabilidade ou timeouts momentâneos, o Atlas recorria corretamente ao cache local persistido de cotações, mas o indicador de status exibia mensagem genérica, gerando incerteza se a carteira estava totalmente desconectada.
- **Solução:** Introduzida sinalização explícita e transparente na interface desktop:
  - Header e seção de cotações exibem a etiqueta: `BRAPI instável · cache ativo`.
  - Tooltip explicativo nativo: `BRAPI temporariamente instável — usando cotações em cache.`
  - Nenhuma cotação fictícia ou número inventado é apresentado, preservando a política inegociável de honestidade visual do Atlas.

---

### 2. Melhorias Desktop

#### CAND-003: Acesso Direto à Pasta Canônica de Backups
- **Funcionalidade:** Adicionado o botão nativo **"Abrir pasta de backups"** no card de Backup Local da tela de Perfil / Configurações.
- **Segurança & Arquitetura:**
  - O comando invoca diretamente a API segura do shell Tauri (`open_backup_folder`), disparando o Explorer do Windows sem passar por interpretadores de comando ou riscos de injeção de shell (`cmd.exe`).
  - Caso o diretório canônico `%APPDATA%\com.atlasinvest.desktop\backups` ainda não exista, ele é criado automaticamente com segurança antes da abertura.

#### CAND-004: Feedback Contextual em Inicialização Lenta / Discos Rígidos Mecânicos
- **Funcionalidade:** Durante a inicialização do runtime desktop e inicialização do cluster PostgreSQL privado, caso o processo ultrapasse 5 segundos em discos mais lentos (ex: HDDs mecânicos de 5400 RPM), uma nota contextual amigável e honesta é exibida:
  > *"Na primeira abertura isso pode levar alguns segundos, especialmente em discos mais lentos."*
- **Transparência:** Nenhum timer falso ou barra de progresso simulada foi introduzido. O indicador reflete exclusivamente o tempo real decorrido de inicialização do processo.

---

### 3. Invariantes de Segurança e Arquitetura Preservados

- **Zero Migrações:** Permanece estritamente em 50 migrações (`prisma/migrations`). Nenhuma alteração de schema DDL foi aplicada.
- **Loopback Estrito:** API escuta exclusivamente em `127.0.0.1:3001` e PostgreSQL interno em `127.0.0.1:5434`. Exposição em `0.0.0.0` permanece terminantemente bloqueada.
- **Isolamento de Dados & Backups:** Backups continuam no padrão canônico com hash SHA-256 e sidecar de metadados (`.meta.json`).
- **Compatibilidade de Upgrade:** O instalador NSIS da versão 0.1.1 atualiza a versão 0.1.0 sem necessidade de desinstalação prévia, preservando intactos o banco de dados local, as contas, transações e configurações do investidor.

---

### 4. Instruções de Verificação de Integridade

- **Instalador Oficial:** `Atlas_0.1.1_x64-setup.exe`
- **Diretório Canônico de Instalação:** `%LOCALAPPDATA%\Programs\Atlas`
- **Diretório Canônico de Dados:** `%APPDATA%\com.atlasinvest.desktop`
