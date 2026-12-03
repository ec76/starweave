# Handoff

Updated: 2026-12-03 by Claude Code (session: PR #36 review fixes)

## Current state

- Repository now lives at `C:\dev\starweave` (moved out of OneDrive). The OneDrive
  copy is untouched until the owner retires it (TASKS H3).
- Shared AI context: `AGENTS.md` (source of truth), `CLAUDE.md`, `docs/ai/`,
  `docs/adr/0001-leave-azure-for-free-dev-hosting.md`, `.claude/` settings,
  commands and formatter hook.
- Azure still deploys `apps/web` and Called Together from `main`.

## In progress

| Task | Owner  | Branch                           | Notes                                                                                       |
| ---- | ------ | -------------------------------- | ------------------------------------------------------------------------------------------- |
| A1   | Claude | `claude/local-sql-without-azure` | PR #36 (targets `main`): all Codex findings fixed; owner merge pending; live DB check in A3 |

A1 adds `SQL_AUTH=sql-password` (local SQL login), loopback-only certificate
trust, root `compose.yaml` (SQL Server 2025 Developer) and a development-guide
section "Local SQL Server without Azure".

## Next

1. PR #35 is merged. The [PR #36 review](https://github.com/ec76/starweave/pull/36#pullrequestreview-6172674853)
   and [password parsing follow-up](https://github.com/ec76/starweave/pull/36#pullrequestreview-6172677322)
   are addressed (replies on each thread). Owner: review and merge PR #36, install
   Docker Desktop (below), and delete the merged `claude/ai-setup` branch.
2. Codex, ready-to-paste briefs in `docs/ai/briefs/`: H1 now. A5 can be written
   now, but its deployment cannot be verified until the Cloudflare secrets in
   "Owner prerequisites" exist. A4 after the A1 PR merges.
3. After Docker works: A3 local database (generate its brief with `/codex-brief A3`).

## Owner prerequisites

| Prerequisite                                                                              | Needed by       | Status                   |
| ----------------------------------------------------------------------------------------- | --------------- | ------------------------ |
| Docker Desktop installed                                                                  | A3              | Pending                  |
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
