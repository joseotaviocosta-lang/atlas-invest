# Project Atlas — Guia de Início Rápido do Piloto

Bem-vindo ao **Project Atlas**! Este guia foi desenvolvido para orientar os investidores participantes do piloto fechado na instalação, primeiro uso, importação de dados e operação segura da versão desktop.

---

## 1. O que é o Project Atlas?

O **Atlas** é uma plataforma analítica para gestão patrimonial, inteligência fiscal e acompanhamento disciplinado de carteiras de investimentos (ações, FIIs, ETFs, renda fixa e ativos internacionais).

### Princípios do Piloto
- **Armazenamento 100% Local**: Seus dados financeiros, transações e posições ficam armazenados no seu computador (`%LOCALAPPDATA%\Atlas`). Nenhuma informação de saldo ou carteira é enviada a servidores em nuvem.
- **Isolamento e Privacidade**: A aplicação opera localmente (`127.0.0.1`), sem compartilhamento de dados com terceiros.
- **Analytics Descritivo e Honesto**: Sem gamificação, sem pontuação comportamental moral e sem rentabilidades simuladas irrealistas.

---

## 2. Instalação e Primeiro Acesso

### Passo 1: Executar o Instalador
1. Baixe o instalador oficial: `Atlas_0.1.0-pilot.1_x64-setup.exe`.
2. Dê duplo clique no executável. O instalador opera em modo *CurrentUser* (não requer permissões de administrador nem elevação UAC invasiva).
3. A instalação concluirá em poucos segundos e criará o atalho **Atlas** no Menu Iniciar.

### Passo 2: Abertura da Aplicação
1. Abra o **Atlas** pelo atalho do Menu Iniciar.
2. Na inicialização, a tela de preparação do banco de dados local iniciará o serviço privativo do Atlas em segundo plano.
3. No modo Desktop Local Owner, a aplicação entra diretamente na visão principal (**Hoje**), sem necessidade de cadastros externos ou verificações por e-mail na nuvem.

---

## 3. Criando sua Primeira Carteira

1. Na barra lateral (ou menu superior), selecione a aba **Carteira** (`/portfolio`).
2. Se nenhuma carteira existir, clique no botão **Nova Carteira**.
3. Defina um nome (ex.: *"Carteira Principal"*) e a moeda base (**BRL**).
4. Em seguida, adicione sua conta de custódia (ex.: sua corretora habitual, como XP, BTG, NuInvest, etc.).

---

## 4. Importando Movimentações via CSV

O Atlas suporta importação de arquivos CSV através do modelo canônico Atlas.

### Modelo de Colunas Suportadas
Crie ou exporte sua planilha com as seguintes colunas na primeira linha (separadas por vírgula):

```csv
data,ativo,operacao,quantidade,preco,moeda
2026-11-10,PETR4,COMPRA,100,38.50,BRL
2026-11-13,WEGE3,COMPRA,100,52.30,BRL
2026-11-14,VALE3,COMPRA,50,62.40,BRL
```

### Passo a Passo da Importação
1. Acesse o menu **Importações** (`/import`).
2. Selecione o arquivo CSV em seu computador.
3. Clique em **Pré-visualizar**: o Atlas validará as linhas, verificará se os ativos são válidos e detectará automaticamente eventuais transações duplicadas.
4. Clique em **Confirmar Importação**: os registros serão inseridos no Livro-Razão (Ledger) da sua carteira.

---

## 5. Transparência sobre a Integração B3

> [!IMPORTANT]
> **Aviso de Piloto:** O Project Atlas **ainda não possui conexão OAuth oficial ou homologada em produção com a Área do Investidor da B3**. 
> Recursos que mencionam provedores B3 utilizam importação manual de planilhas/extratos oficiais ou provedores simulados devidamente rotulados. Não insira sua senha do portal Gov.br ou da B3 no aplicativo.

---

## 6. Backup e Proteção dos Seus Dados

Seus dados são preciosos. Recomendamos realizar backups manuais periodicamente ou antes de atualizar o aplicativo:

1. Acesse **Configurações** (`/settings`) → Seção **Backup**.
2. Clique no botão **Criar Backup Verificado**.
3. Um arquivo de backup `.sql` acompanhado do hash criptográfico `.sha256` será gerado com segurança em:
   `%LOCALAPPDATA%\Atlas\_up_\runtime\api\backups\`
4. Você pode copiar esses arquivos para um pendrive ou pasta segura na sua nuvem pessoal.

---

## 7. Como Atualizar o Atlas

Quando uma nova versão do piloto (ex.: `0.1.0-pilot.2`) for lançada:
1. Feche o Atlas pelo botão **Fechar** ou pelo `X` da janela.
2. *(Recomendado)* Guarde uma cópia da pasta de backup descrita no item 6.
3. Execute o novo instalador recebido.
4. O instalador substituirá apenas os binários do aplicativo; seu banco de dados local (`%LOCALAPPDATA%\Atlas\pg_data`) e suas transações serão mantidos 100% intactos.
5. Abra o Atlas novamente: as novas migrations do banco rodarão automaticamente no primeiro boot.

---

## 8. Diagnóstico e Suporte Técnico

Se encontrar qualquer erro ou comportamento inesperado:
1. Acesse **Configurações** (`/settings`) → Seção **Diagnóstico**.
2. Clique em **Exportar Diagnóstico Sanitizado**.
3. O Atlas gerará um relatório JSON seguro que **NÃO contém senhas, tokens ou saldos bancários**, contendo apenas versões do sistema e os últimos erros técnicos.
4. Envie esse arquivo ao suporte do projeto para que possamos analisar e corrigir o problema.
