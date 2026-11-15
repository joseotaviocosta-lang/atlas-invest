# Atlas Invest — Release Candidate Formal Checklist (APP-17D)
## Versão: 0.1.0-rc.1

Este documento formaliza os critérios obrigatórios de aceitação e estabilidade para a promoção da versão `0.1.0-rc.1` do Atlas Invest Desktop.

---

### Matriz de Verificação de Release Candidate

- [x] **Fresh Install:** Instalador NSIS executa sem falhas em ambiente limpo `%LOCALAPPDATA%\Atlas`.
- [x] **Upgrade In-Place:** Atualização sobre `0.1.0-pilot.1` preserva integralmente `%LOCALAPPDATA%\Atlas\pg_data` e backups.
- [x] **Persistence:** Dados do ledger, carteiras e contas persistem 100% íntegros entre encerramentos e reinicializações.
- [x] **Backup:** Rotina manual em Configurações gera dump `.sql` com checksum `.sha256` e metadados `.metadata.json`.
- [x] **Restore:** Procedimento de restauração fail-safe auditado contra base isolada sem perda ou divergência de schema (50/50 migrations).
- [x] **CSV Robustness:** Suporte a delimitadores `,` e `;`, decimais brasileiros com vírgula e aliases comuns (`cotação`, `qtde`, `sigla`, `movimentação`).
- [x] **Diagnostics:** Exportação de diagnóstico técnico sanitizado executada com sucesso.
- [x] **Redaction:** Zero segredos vazados; tokens Bearer, assinaturas JWT, senhas, CPFs e valores monetários devidamente mascarados.
- [x] **API Local:** NestJS inicializado em loopback estrito (`127.0.0.1:3001`), sem binds em `0.0.0.0`.
- [x] **DB Local:** PostgreSQL inicializado em loopback estrito (`127.0.0.1:5434`), sem exposição de portas externas.
- [x] **News Monitor:** Processo em background gerenciado pelo shell com log de status sanitizado e quiet hours.
- [x] **Shutdown:** Encerramento gracioso via UI ou atalho fecha todas as portas e encerra subprocessos sem processos órfãos.
- [x] **Uninstall:** Desinstalador remove binários e atalhos, preservando dados do investidor conforme política de custódia.
- [x] **Reinstall:** Reinstalação reconecta imediatamente ao banco existente sem exigência de recriação de carteira.
- [x] **DPI & Resoluções:** Compatível com 100%, 125%, 150% de escala e resoluções padrão (1920×1080 e 1366×768).
- [x] **Automated Tests:** 100% de aprovação nas suítes automatizadas (`import-engine`, `app`, `cargo`).
- [x] **Zero P0:** Nenhuma vulnerabilidade crítica ou risco de perda involuntária de dados.
- [x] **Zero P1:** Nenhum bloqueio de inicialização ou crash loop.
- [x] **Zero P2 Bloqueante:** Todas as funções essenciais (Ledger, Portfolio, Imports, Insights) operacionais.

---

### Veredito de Qualidade
**STATUS:** `RELEASE_CANDIDATE_READY`
