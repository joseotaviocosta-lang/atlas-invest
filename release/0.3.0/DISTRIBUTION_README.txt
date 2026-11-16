================================================================================
PROJECT ATLAS — STABLE RELEASE 0.3.0
================================================================================

Product: Atlas Desktop
Version: 0.3.0 (Stable)
Target OS: Windows 10/11 x64 (Standalone Installer)
Release Date: 2026-11-16
Architecture: x86_64-pc-windows-msvc

INSTALLER ARTIFACT:
- File: Atlas_0.3.0_x64-setup.exe
- Size: 44,017,922 bytes
- SHA-256: FE118A677E7E51BDFB785889F9EF3097943416B3E136D4896F96B2F0FD8971E0

INTEGRITY VERIFICATION:
PowerShell:
  Get-FileHash .\Atlas_0.3.0_x64-setup.exe -Algorithm SHA256

Command Prompt:
  certutil -hashfile Atlas_0.3.0_x64-setup.exe SHA256

SUMMARY OF CAPABILITIES IN 0.3.0:
1. Multi-Sheet Excel Engine (Posições, Proventos, Movimentações)
2. Documento de Suporte e Conferência IRPF Anual (Read Model Determinístico)
3. Ergonomia e Atalhos Globais de Teclado (Ctrl+1..5, Ctrl+E, Esc) com Input Safety Guard
4. Continuidade de Segurança: Loopback Only (127.0.0.1), Zero-Float, Append-Only Ledger

DISTRIBUTION POLICY:
- Self-contained standalone NSIS installer including private local Node/API runtime.
- Database runs locally on isolated loopback port 5434.
- Automated migrations (50 schema migrations applied).
================================================================================
