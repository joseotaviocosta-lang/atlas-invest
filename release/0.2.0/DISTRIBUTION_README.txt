================================================================================
PROJECT ATLAS — VERSAO ESTAVEL 0.2.0
================================================================================

Este pacote contem a versao estavel 0.2.0 do Project Atlas para Windows x64.

CONTEUDO:
- Atlas_0.2.0_x64-setup.exe: Instalador desktop standalone.
- checksums.sha256: Hash de verificacao SHA-256.
- RELEASE_NOTES_0.2.0.md: Notas de lancamento oficiais da versao 0.2.0.

VERIFICACAO DE INTEGRIDADE:
No PowerShell:
  Get-FileHash -Path .\Atlas_0.2.0_x64-setup.exe -Algorithm SHA256
Deve corresponder a:
  C4587065403F8CD82D9E66A2DE977376B8F85842CDC4ECB71AF66B8E64E42FF4

INSTRUCOES DE INSTALACAO:
1. Execute Atlas_0.2.0_x64-setup.exe.
2. Em caso de upgrade da versao 0.1.1 ou 0.2.0-rc.1, feche a aplicacao anterior antes de instalar.
3. Seus dados, carteiras, transacoes e configuracoes serao integralmente preservados.
4. O Atlas opera estritamente em ambiente local (127.0.0.1) com banco de dados dedicado.

SEGURANCA:
- Distribuicao controlada nao assinada (UNSIGNED_ACCEPTED_FOR_CONTROLLED_DISTRIBUTION).
- Zero exposicao LAN/WAN.
- Zero calculos em nuvem.
================================================================================
