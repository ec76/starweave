# Handoff

Updated: 2026-12-03 by Codex (session: PR #35 review)

## Current state

- Repository now lives at `C:\dev\starweave` (moved out of OneDrive). The OneDrive
  copy is untouched until the owner retires it (TASKS H3).
- Shared AI context: `AGENTS.md` (source of truth), `CLAUDE.md`, `docs/ai/`,
  `docs/adr/0001-leave-azure-for-free-dev-hosting.md`, `.claude/` settings,
  commands and formatter hook.
- Azure still deploys `apps/web` and Called Together from `main`.

## In progress

| Task  | Owner  | Branch                           | Notes                                                         |
| ----- | ------ | -------------------------------- | ------------------------------------------------------------- |
| Setup | Claude | `claude/ai-setup`                | PR #35 reviewed in GitHub. Four findings pending.             |
| A1    | Claude | `claude/local-sql-without-azure` | Stacked on #35; all checks pass; live DB check pending Docker |

A1 adds `SQL_AUTH=sql-password` (local SQL login), loopback-only certificate
trust, root `compose.yaml` (SQL Server 2025 Developer) and a development-guide
section "Local SQL Server without Azure".

## Next

1. Claude: address the [PR #35 review](https://github.com/ec76/starweave/pull/35#pullrequestreview-6172386454). Owner: review the updates before merging #35 and the A1 PR. Install Docker Desktop (below).
2. Codex, ready-to-paste briefs in `docs/ai/briefs/`: H1 now; A5 once the
   Cloudflare secrets exist; A4 after the A1 PR merges.
3. After Docker works: A3 local database (generate its brief with `/codex-brief A3`).

## Owner checklists

### Install Docker Desktop (Windows 11 Home)

1. Open PowerShell **as Administrator** and run `wsl --install`. Restart when asked.
2. Run `winget install -e --id Docker.DockerDesktop` (or download the installer
   from docker.com). Docker Desktop is free for personal use.
3. Start Docker Desktop, accept the terms, keep "Use WSL 2" enabled. Sign-in is optional.
4. In a new terminal: `docker run --rm hello-world` should print "Hello from Docker!".

### Azure cleanup (only after TASKS A9 is merged and the new sites work)

1. Back up data: in Azure Data Studio or SSMS, export the SQL database as a
   `.bacpac` (or `SqlPackage /a:Export`). Save App Service settings with
   `az webapp config appsettings list --name called-together-dev-ec76 --resource-group rg-called-together-dev`
   to a file outside the repository (it may contain secrets).
2. List what exists: `az group list -o table` and `az resource list -o table`.
   Expect `rg-my-web-project` and `rg-called-together-dev`; note any SQL server
   in another group.
3. In GitHub settings, delete the secret
   `AZURE_STATIC_WEB_APPS_API_TOKEN_VICTORIOUS_BUSH_002C17210` and the variables
   `CALLED_TOGETHER_AZURE_CLIENT_ID`, `_TENANT_ID`, `_SUBSCRIPTION_ID`. In Entra ID,
   delete the GitHub deployment app registration and its federated credential.
4. Delete resources: `az group delete -n <group>` for each group from step 2.
5. In Cost Management, confirm the current period shows $0; check again next month.
