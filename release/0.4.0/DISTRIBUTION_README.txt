================================================================================
PROJECT ATLAS — STABLE RELEASE 0.4.0
================================================================================

Product: Atlas Desktop
Version: 0.4.0 (Stable)
Target OS: Windows 10/11 x64 (Standalone Installer)
Release Date: 2026-11-17
Architecture: x86_64-pc-windows-msvc

INSTALLER ARTIFACT:
- File: Atlas_0.4.0_x64-setup.exe
- Size: 44,117,123 bytes
- SHA-256: 5F65368ACA8BA71E73AA224F22712C614DB08E69AED762FBF6C2369E4CCF9898

INTEGRITY VERIFICATION:
PowerShell:
  Get-FileHash .\Atlas_0.4.0_x64-setup.exe -Algorithm SHA256

Command Prompt:
  certutil -hashfile Atlas_0.4.0_x64-setup.exe SHA256

SUMMARY OF CAPABILITIES IN 0.4.0:
1. Fundação Canônica de Dados Fiscais e Proveniência (asset_fiscal_profiles)
   - Validação algorítmica de CNPJ no @atlas/domain (14 dígitos, verificação de DVs).
   - Separação estrita de papéis: ISSUER, FUND, FUND_ADMINISTRATOR, PAYING_SOURCE.
   - Suporte a perfis canônicos globais e overrides manuais confirmados pelo usuário.
   - Isolamento estrito de tenancy por usuário.
2. Relatório de Apoio ao IRPF com Identidades Fiscais Reais
   - Bens e Direitos: discriminação do CNPJ da administradora ou emissor.
   - Rendimentos: preenchimento automático de CNPJ e Razão Social da fonte pagadora.
   - Transparência total de completude (status COMPLETE vs PARTIAL).
3. Apresentação Imprimível A4 e PDF Nativo
   - Layout responsivo para impressão (@media print) e diálogo nativo (window.print() / Ctrl+P).
4. Gestão de Completude Fiscal
   - Painel de completude e fluxo de confirmação e revogação de overrides manuais.
5. Exportação Multi-Sheet Excel com Filtro Temporal Opcional
   - Filtros de período (histórico, ano atual, ano anterior, personalizado) sobre Movimentações e Proventos.
   - Aba de Posições preservada estritamente como snapshot atual de custódia.
6. Continuidade de Segurança e Confiabilidade
   - Zero floats IEEE 754 em todos os cálculos contábeis.
   - Ledger de Transações imutável como Single Source of Truth.
   - Execução 100% offline, binding restrito a 127.0.0.1 (API 3001, DB 5434).

DISTRIBUTION POLICY:
- Self-contained standalone NSIS installer including private local Node/API runtime.
- Database runs locally on isolated loopback port 5434.
- Automated migrations (51 schema migrations applied).
- Signing status: UNSIGNED_CONTROLLED_RELEASE.
================================================================================
