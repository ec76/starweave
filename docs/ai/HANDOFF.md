# Handoff

Updated: 2026-12-03 by Codex (A5 Cloudflare deployment)

## Current state

- Repository now lives at `C:\dev\starweave` (moved out of OneDrive). The OneDrive
  copy is untouched until the owner retires it (TASKS H3).
- Shared AI context: `AGENTS.md` (source of truth), `CLAUDE.md`, `docs/ai/`,
  `docs/adr/0001-leave-azure-for-free-dev-hosting.md`, `.claude/` settings,
  commands and formatter hook.
- Azure still deploys `apps/web` and Called Together from `main`.
- A5 adds a parallel Cloudflare Workers static assets deployment for `apps/web`
  on `codex/web-cloudflare`. Live verification follows merge.

## In progress

| Task | Owner | Branch                       | Notes                                                                                                       |
| ---- | ----- | ---------------------------- | ----------------------------------------------------------------------------------------------------------- |
| A3   | Codex | `codex/local-database-setup` | Setup starts SQL Server and Mailpit, applies migrations, and optionally bootstraps the first administrator. |

A1 merged in #36 and adds `SQL_AUTH=sql-password` (local SQL login), loopback-only certificate
trust, root `compose.yaml` (SQL Server 2025 Developer) and a development-guide
section "Local SQL Server without Azure". A4 merged in #38 and supplies the shared
hosted-environment guard reused by A3.

A3 passed the disposable Docker check on Windows. Initial setup delivered one
Mailpit notification, setup without bootstrap succeeded on the same database,
and migration status reported zero pending migrations.

## Next

1. Claude: review the A3 SQL and operator flow.
2. Owner: run the end-to-end local HTTPS admin login check using the development guide.
3. Owner: add the two Cloudflare repository secrets before merging A5, then
   verify the `*.workers.dev` URL after the first successful deployment.

Ready-to-paste Codex briefs live in [`docs/ai/briefs/`](briefs/).

## Owner prerequisites

| Prerequisite                                                                              | Needed by       | Status                   |
| ----------------------------------------------------------------------------------------- | --------------- | ------------------------ |
| Docker Desktop installed                                                                  | A3              | Done                     |
| GitHub secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit) and `CLOUDFLARE_ACCOUNT_ID` | A5 verification | Pending (not configured) |
| Decision: replace or retire hosted Called Together                                        | A9, A10         | Pending (decide at A7)   |

Update the status here when a prerequisite is met; never record secret values.

## Owner checklists

### Install Docker Desktop (Windows 11 Home)

1. Open PowerShell **as Administrator** and run `wsl --install`. Restart when asked.
2. Run `winget install -e --id Docker.DockerDesktop` (or download the installer
   from docker.com). Docker Desktop is free for personal use.
3. Start Docker Desktop, accept the terms, keep "Use WSL 2" enabled. Sign-in is optional.
4. In a new terminal: `docker run --rm hello-world` should print "Hello from Docker!".

### Azure cleanup (only after TASKS A9 is merged and the new sites work)

1. Back up data: in Azure Data Studio or SSMS, export the SQL database as a
   `.bacpac` (or `SqlPackage /a:Export`). Save the App Service settings straight
   to a private file outside the repository. The values may be secrets, so the
   command prints nothing to the terminal (PowerShell):

   ```powershell
   $backup = Join-Path $HOME "azure-backup"
   New-Item -ItemType Directory -Force $backup | Out-Null
   az webapp config appsettings list --name called-together-dev-ec76 --resource-group rg-called-together-dev --output json |
     Out-File -Encoding utf8 (Join-Path $backup "called-together-appsettings.json")
   ```

   Do not open or paste this file into an AI session.

2. List what exists: `az group list -o table` and `az resource list -o table`.
   Expect `rg-my-web-project` and `rg-called-together-dev`; note any SQL server
   in another group.
3. In GitHub settings, delete the secret
   `AZURE_STATIC_WEB_APPS_API_TOKEN_VICTORIOUS_BUSH_002C17210` and the variables
   `CALLED_TOGETHER_AZURE_CLIENT_ID`, `_TENANT_ID`, `_SUBSCRIPTION_ID`. In Entra ID,
   delete the GitHub deployment app registration and its federated credential.
4. Delete resources: `az group delete -n <group>` for each group from step 2.
5. In Cost Management, confirm the current period shows $0; check again next month.
