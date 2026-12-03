# Handoff

Updated: 2026-12-03 by Claude Code (A5 verified, A9 Azure deployment removed)

## Current state

- Repository lives at `C:\dev\starweave`. The OneDrive copy is untouched until the
  owner retires it (TASKS H3).
- Shared AI context: `AGENTS.md` (source of truth), `CLAUDE.md`, `docs/ai/`,
  `docs/adr/` (0001 leave Azure, 0002 retire Azure hosting), `.claude/` settings,
  commands and formatter hook.
- `apps/web` deploys only to Cloudflare: https://starweave-web.eric-crews.workers.dev
  (A5, #41, verified 2026-12-03). Called Together has no hosted environment until A8.
- The Azure subscription is disabled (free credit expired) and is deleted on
  2027-01-01. Its data is disposable (owner decision, ADR 0002).
- Merged today: #36 A1, #37 H1, #38 A4, #39 A3 (local SQL Server and Mailpit in
  Docker, verified end to end by the owner), #41 A5.

## In progress

| Task | Owner  | Branch                       | Notes                                                            |
| ---- | ------ | ---------------------------- | ---------------------------------------------------------------- |
| A9   | Claude | `claude/remove-azure-deploy` | PR removes the Azure jobs; after merge, confirm `main` is green. |

## Next

1. Owner: A10 Azure cleanup ([checklist](azure-cleanup-checklist.md)), mainly the
   GitHub secret/variables and the Entra deployment app.
2. Claude: A7, design the hosted demo (ADR 0003). The Azure SQL free offer needs
   an active Azure subscription, so weigh it against a Postgres port. Detect the
   chosen host in `server/hosting.ts`, or set `DEPLOY_ENV=hosted` there (the match
   is exact).
3. Either: H4, a small documentation follow-up (TASKS.md).

## Owner prerequisites

| Prerequisite                                                                              | Needed by | Status                   |
| ----------------------------------------------------------------------------------------- | --------- | ------------------------ |
| Docker Desktop installed                                                                  | A3        | Done                     |
| GitHub secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit) and `CLOUDFLARE_ACCOUNT_ID` | A5        | Done                     |
| Decision: replace or retire hosted Called Together                                        | A9, A10   | Done: retired (ADR 0002) |

Update the status here when a prerequisite is met; never record secret values.

## Owner checklists

- Azure cleanup (A10): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
