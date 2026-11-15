================================================================================
ATLAS INVEST — PACOTE DE DISTRIBUIÇÃO CONTROLADA
================================================================================
Produto:        Atlas
Versão:         0.1.0 (Primeira Versão Estável / Production Baseline)
Plataforma:     Windows x64 (Windows 10 / Windows 11)
Instalador:     Atlas_0.1.0_x64-setup.exe
Tamanho:        43.989.948 bytes (41.95 MiB)
SHA-256:        CC6BFB539BFD1A5096EAE6CC770BD72C64899F8DE10A4BB62497B8F2FF25C651
Canal:          Distribuição Controlada / Homologação Direta
Status:         UNSIGNED_ACCEPTED_FOR_CONTROLLED_DISTRIBUTION
Data:           15 de Novembro de 2026

--------------------------------------------------------------------------------
1. CONTEÚDO DO PACOTE
--------------------------------------------------------------------------------
- Atlas_0.1.0_x64-setup.exe        : Instalador autônomo do Atlas Invest Desktop
- Atlas_0.1.0_x64-setup.exe.sha256 : Hash criptográfico SHA-256 para verificação
- RELEASE_NOTES_0.1.0.md           : Notas detalhadas de lançamento da versão 0.1.0
- PILOT_QUICK_START.md             : Guia de início rápido, importação e backup
- DISTRIBUTION_README.txt          : Este documento de instruções e conformidade

--------------------------------------------------------------------------------
2. REQUISITOS DE SISTEMA
--------------------------------------------------------------------------------
- Sistema Operacional: Windows 10 (versão 1903+) ou Windows 11 (64-bit)
- Memória RAM: Mínimo 4 GB (recomendado 8 GB)
- Espaço em Disco: 500 MB livres no volume do perfil (%LOCALAPPDATA%)
- Dependências: Nenhuma dependência externa necessária (Node privado e PostgreSQL
  embarcado incluídos no pacote de runtime standalone)

--------------------------------------------------------------------------------
3. INSTRUÇÃO DE VERIFICAÇÃO DE INTEGRIDADE (CHECKSUM DRILL)
--------------------------------------------------------------------------------
Antes de executar o instalador, valide a integridade criptográfica no PowerShell:

  cd <pasta_onde_estao_os_arquivos>
  $calc = (Get-FileHash Atlas_0.1.0_x64-setup.exe -Algorithm SHA256).Hash
  $expected = (Get-Content Atlas_0.1.0_x64-setup.exe.sha256).Split(" ")[0]
  if ($calc -eq $expected) {
      Write-Host "INTEGRIDADE CONFIRMADA: $calc" -ForegroundColor Green
  } else {
      Write-Error "FALHA: Hash divergente! Não execute o instalador."
  }

--------------------------------------------------------------------------------
4. STATUS DE ASSINATURA DIGITAL E SMARTSCREEN (SIGNING NOTICE)
--------------------------------------------------------------------------------
Status Oficial: UNSIGNED_ACCEPTED_FOR_CONTROLLED_DISTRIBUTION

- Este instalador não possui certificado digital comercial (EV/OV) assinado por
  Autoridade Certificadora pública.
- O Windows Defender SmartScreen pode apresentar o aviso "O Windows protegeu o seu
  computador" devido à ausência de reputação prévia na nuvem da Microsoft.
- Para prosseguir com segurança: clique em "Mais informações" e em "Executar assim mesmo".
- A integridade e autenticidade do binário são formalmente atestadas pelo SHA-256
  fornecido neste manifesto e nos canais oficiais de entrega.
- Futuras distribuições públicas abertas contemplarão assinatura com certificado comercial.

--------------------------------------------------------------------------------
5. INSTRUÇÕES DE INSTALAÇÃO
--------------------------------------------------------------------------------
1. Execute Atlas_0.1.0_x64-setup.exe (duplo clique).
2. O instalador opera em modo CurrentUser (%LOCALAPPDATA%\Atlas) e não exige
   elevação de privilégios de Administrador.
3. Se estiver atualizando a partir de versões anteriores, certifique-se de que o
   Atlas esteja fechado antes de iniciar a instalação. Seus dados e banco de dados
   locais serão mantidos integralmente preservados.
4. Ao término da instalação, inicie o Atlas pelo atalho gerado na Área de Trabalho
   ou no Menu Iniciar.

--------------------------------------------------------------------------------
6. ISOLAMENTO E SEGURANÇA LOCAL-FIRST
--------------------------------------------------------------------------------
- O Atlas executa estritamente na interface de loopback (127.0.0.1:3001 para a API
  e 127.0.0.1:5434 para o banco de dados).
- Zero portas ou serviços são abertos em interfaces de rede local ou pública (0.0.0.0).
- Todos os seus dados financeiros, contas e transações residem exclusivamente no
  seu dispositivo local.

--------------------------------------------------------------------------------
7. AVISO DE DISTRIBUIÇÃO CONTROLADA
--------------------------------------------------------------------------------
Este pacote destina-se exclusivamente aos usuários e investidores autorizados.
É proibida a redistribuição pública ou espelhamento em repositórios de terceiros
sem autorização formal da equipe do Project Atlas.
================================================================================
