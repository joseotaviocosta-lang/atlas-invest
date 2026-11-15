# Project Atlas — Runbook de Suporte Operacional do Piloto

Este runbook interno define procedimentos operacionais, checklist de resolução de incidentes e níveis de severidade para suporte técnico às versões desktop do Atlas (`0.1.0` estável e participantes do piloto).

---

## 1. Níveis de Severidade e SLA

| Severidade | Definição | Exemplo de Incidente |
|---|---|---|
| **P0 — Crítico (Perda / Risco de Dados)** | Corrupção de banco, perda involuntária de transações, falha de backup. | Banco não abre após reboot, arquivos do ledger apagados. |
| **P1 — Alto (Bloqueio Total da Aplicação)** | Aplicação não abre, tela branca perpétua, processo em crash loop. | WebView2 falha ao inicializar, porta da API permanentemente bloqueada. |
| **P2 — Médio (Funcionalidade Principal Comprometida)** | Carteira não computa posições, importação CSV falha em arquivo válido. | Falha no endpoint de importação, cálculo de imposto interrompido. |
| **P3 — Baixo (Funcionalidade Secundária)** | News monitor falhou, sincronização de cotações em background pausou. | Provedor de notícias com timeout, cache expirado. |
| **P4 — Cosmético (Melhorias e Ajustes)** | Texto truncado, alinhamento visual, label não intuitivo. | Tipografia desalinhada em janela de alta resolução. |

---

## 2. Localização dos Artefatos e Logs no Windows

Os dados e logs da aplicação residem nos seguintes diretórios do perfil do usuário:

- **Logs do Tauri / Shell Desktop**:
  `%LOCALAPPDATA%\br.com.atlasinvest.app\logs\Atlas.log`
- **Logs do Servidor / API Privada**:
  `%LOCALAPPDATA%\Atlas\api.log`
- **Logs do Monitor de Notícias**:
  `%LOCALAPPDATA%\Atlas\logs\news-monitor.log`
- **Logs do PostgreSQL Local**:
  `%LOCALAPPDATA%\Atlas\pg.log` e `%LOCALAPPDATA%\Atlas\pg_data\server.log`
- **Banco de Dados PostgreSQL**:
  `%LOCALAPPDATA%\Atlas\pg_data\`
- **Backups Verificados (.sql + .sha256)**:
  `%LOCALAPPDATA%\Atlas\_up_\runtime\api\backups\`

---

## 3. Checklist de Diagnóstico Rápido

### Cenário 1: O aplicativo não abre ou fecha imediatamente
1. Verifique se há processos órfãos em execução:
   ```powershell
   Get-Process -Name *atlas-app*, *node*, *postgres*
   ```
2. Inspecione o final do log principal:
   ```powershell
   Get-Content "$env:LOCALAPPDATA\br.com.atlasinvest.app\logs\Atlas.log" -Tail 40
   ```
3. Se houver erro de single-instance ou mutex travado, encerre processos órfãos:
   ```powershell
   Stop-Process -Name atlas-app, node -Force
   ```

### Cenário 2: A tela fica em "Preparando banco de dados local..."
1. Verifique se o PostgreSQL na porta `5434` conseguiu subir:
   ```powershell
   Test-NetConnection -ComputerName 127.0.0.1 -Port 5434
   ```
2. Se a porta estiver recusando conexão, verifique se existe um arquivo de trava obsoleto (`postmaster.pid`):
   ```powershell
   Test-Path "$env:LOCALAPPDATA\Atlas\pg_data\postmaster.pid"
   ```
3. Se o processo anterior foi encerrado forçadamente pelo Windows sem apagar o arquivo de PID, o mecanismo automático de `pg_bootstrap.rs` limpa o arquivo no boot seguinte. Se necessário remover manualmente:
   ```powershell
   Remove-Item "$env:LOCALAPPDATA\Atlas\pg_data\postmaster.pid" -Force
   ```

### Cenário 3: Erro "Falha de conexão com a API na porta 3001"
1. Verifique se a API está escutando na porta:
   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:3001/ready" -Method Get
   ```
2. Inspecione os últimos registros de bootstrap no arquivo `%LOCALAPPDATA%\Atlas\api.log`.
3. Verifique se outra aplicação local no computador do usuário está ocupando a porta `3001`.

### Cenário 4: Falha na importação de arquivo CSV
1. Verifique se o arquivo segue a codificação UTF-8 e formato RFC-4180.
2. Certifique-se de que a primeira linha contém os nomes canônicos das colunas:
   `data,ativo,operacao,quantidade,preco,moeda`
3. Se o usuário estiver tentando importar extratos brutos com formatos de corretora não mapeados, oriente-o a converter para as colunas canônicas do Atlas.

---

## 4. Procedimento de Restauração de Dados (Disaster Recovery)

Se houver necessidade de restaurar uma cópia de segurança a partir de um arquivo `.sql` de backup:

1. **Encerre o Atlas completamente**:
   Confirme que `atlas-app.exe`, `node.exe` e `postgres.exe` na porta 5434 não estão ativos.
2. **Localize o arquivo de backup e valide o checksum**:
   ```powershell
   $sql = "C:\Users\<Usuario>\AppData\Local\Atlas\_up_\runtime\api\backups\<nome_do_backup>.sql"
   $sha = "C:\Users\<Usuario>\AppData\Local\Atlas\_up_\runtime\api\backups\<nome_do_backup>.sql.sha256"
   $hash = (Get-FileHash -Path $sql -Algorithm SHA256).Hash
   $expected = (Get-Content $sha).Split(" ")[0]
   if ($hash -ne $expected) { Write-Error "Checksum inválido! Arquivo corrompido." }
   ```
3. **Inicie o PostgreSQL local manualmente em modo isolado**:
   ```powershell
   & "C:\Program Files\PostgreSQL\18\bin\postgres.exe" -D "$env:LOCALAPPDATA\Atlas\pg_data"
   ```
4. **Restaure o banco de dados**:
   ```powershell
   $env:PGPASSWORD = "atlas"
   & "C:\Program Files\PostgreSQL\18\bin\dropdb.exe" -h 127.0.0.1 -p 5434 -U atlas atlas_local
   & "C:\Program Files\PostgreSQL\18\bin\createdb.exe" -h 127.0.0.1 -p 5434 -U atlas atlas_local
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h 127.0.0.1 -p 5434 -U atlas -d atlas_local -f $sql
   ```
5. **Finalize o PostgreSQL manual e abra o Atlas normalmente**.

---

## 5. Procedimento de Atualização Manual de Versão

1. O investidor deve fechar o Atlas.
2. É recomendável gerar previamente uma cópia da pasta `%LOCALAPPDATA%\Atlas\_up_\runtime\api\backups\`.
3. Executar o novo instalador (ex.: `Atlas_0.1.1_x64-setup.exe`).
4. O instalador NSIS substitui o executável e o bundle da API mantendo o diretório `pg_data` intacto.
5. Ao iniciar a nova versão, o serviço executará automaticamente eventuais migrações de banco pendentes no schema `public`.
