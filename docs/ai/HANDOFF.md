# Handoff

Updated: 2026-12-03 by Claude Code (A5 verified, A9 merged; Azure deployment retired)

## Current state

- Repository lives at `C:\dev\starweave`. The OneDrive copy is untouched until the
  owner retires it (TASKS H3).
- Shared AI context: `AGENTS.md` (source of truth), `CLAUDE.md`, `docs/ai/`,
  `docs/adr/` (0001 leave Azure, 0002 retire Azure hosting), `.claude/` settings,
  commands and formatter hook.
- `apps/web` deploys only to Cloudflare: https://starweave-web.eric-crews.workers.dev
  (A5, #41). Called Together has no hosted environment until A8; CI still builds
  and smoke-tests its standalone package.
- #42 (A9) removed the Azure jobs. Its `main` run (`e5ecd92`) was green with only
  Validate, Select deployments and Deploy Test to Cloudflare; the site returns 200.
- The Azure subscription is disabled (free credit expired) and is deleted on
  2027-01-01. Its data is disposable (owner decision, ADR 0002).
- Merged today: #36 A1, #37 H1, #38 A4, #39 A3, #41 A5, #42 A9.

## In progress

None.

## Next

1. Owner: A10 Azure cleanup; the gate is met
   ([checklist](azure-cleanup-checklist.md)). Steps 1–4 are done: the GitHub
   secret/variables and both Entra apps are deleted, and Azure deletes all three
   resource groups on 2027-01-01. Left: the step 5 Cost Management check
   (current period and next month), then tick A10.
2. Claude: A7, design the hosted demo (ADR 0003). The Azure SQL free offer needs
   an active Azure subscription, so weigh it against a Postgres port. Detect the
   chosen host in `server/hosting.ts`, or set `DEPLOY_ENV=hosted` there (the match
   is exact).
3. Codex: H4 or H6, small follow-ups (TASKS.md).

## Owner prerequisites

| Prerequisite                                                                              | Needed by | Status                   |
| ----------------------------------------------------------------------------------------- | --------- | ------------------------ |
| Docker Desktop installed                                                                  | A3        | Done                     |
| GitHub secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit) and `CLOUDFLARE_ACCOUNT_ID` | A5        | Done                     |
| Decision: replace or retire hosted Called Together                                        | A9, A10   | Done: retired (ADR 0002) |

Update the status here when a prerequisite is met; never record secret values.

## Owner checklists

- Azure cleanup (A10, gate met 2026-12-03): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
