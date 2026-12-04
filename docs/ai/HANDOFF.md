# Handoff

Updated: 2026-12-03 by Codex (A8 repository implementation)

## Current state

- Repository lives at `C:\dev\starweave`. The OneDrive copy is untouched until the
  owner retires it (TASKS H3).
- Shared AI context: `AGENTS.md` (source of truth), `CLAUDE.md`, `docs/ai/`,
  `docs/adr/` (0001 leave Azure, 0002 retire Azure hosting, 0003 hosted demo), `.claude/` settings,
  commands and formatter hook.
- `apps/web` deploys only to Cloudflare: https://starweave-web.eric-crews.workers.dev
  (A5, #41). Called Together has a Render demo backed by Azure SQL. The owner
  verified health and an empty public article list with sign-in closed. A8 adds
  the validated-commit deploy hook and local operators for the demo.
- #42 (A9) removed the Azure jobs. Its `main` run (`e5ecd92`) was green with only
  Validate, Select deployments and Deploy Test to Cloudflare; the site returns 200.
- The Azure subscription is disabled (free credit expired) and is deleted on
  2027-01-01. Its data is disposable (owner decision, ADR 0002).
- Merged today: #36 A1, #37 H1, #38 A4, #39 A3, #41 A5, #42 A9.
- A7 (this PR): the owner chose Render free tier plus a new Azure SQL free-offer
  database ([ADR 0003](../adr/0003-hosted-demo-on-render-and-azure-sql-free.md));
  a Postgres port was sized at 1–2 weeks and rejected. `RENDER` is already
  detected as hosted, so no app code changes are needed to start.

## In progress

A8 implementation and PR #46 review fixes are ready for CI. Owner live verification remains pending. After merge the owner runs [part 3](hosted-demo-setup.md#part-3-database-and-sign-in-after-the-a8-pr)
and verifies setup, sign-in and sign-out on Render.

## Next

1. Owner: A10 Azure cleanup; the gate is met
   ([checklist](azure-cleanup-checklist.md)). Steps 1–4 are done: the GitHub
   secret/variables and both Entra apps are deleted, and Azure deletes all three
   resource groups on 2027-01-01. Left: the step 5 Cost Management check
   (current period and next month), then tick A10.
2. Owner: verify the first A8 deployment in Render and complete part 3 of the setup guide.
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
