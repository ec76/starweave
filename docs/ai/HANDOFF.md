# Handoff

Updated: 2026-12-03 by Codex (A5 Cloudflare deployment)

## Current state

- Repository lives at `C:\dev\starweave`. The OneDrive copy is untouched until the
  owner retires it (TASKS H3).
- Shared AI context: `AGENTS.md` (source of truth), `CLAUDE.md`, `docs/ai/`,
  `docs/adr/0001-leave-azure-for-free-dev-hosting.md`, `.claude/` settings,
  commands and formatter hook.
- Azure still deploys `apps/web` and Called Together from `main`.
- Merged today: #36 A1 (local SQL login, `compose.yaml`), #37 H1, #38 A4
  (`server/hosting.ts` hosted-environment guard), #39 A3
  (`npm run db:setup:called-together`, SQL Server and Mailpit in Docker).
- A3 was verified end to end by the owner on 2026-12-03: a fresh local setup reached the admin
  login (setup code from Mailpit, then password sign-in at `https://localhost:3001/admin`).
  Local steps: development guide, "Local SQL Server without Azure".

## In progress

| Task | Owner | Branch                 | Notes                                                                        |
| ---- | ----- | ---------------------- | ---------------------------------------------------------------------------- |
| A5   | Codex | `codex/web-cloudflare` | PR #41 tracks Cloudflare retries independently and awaits live verification. |

## Next

1. Owner: add the Cloudflare secrets below before merging PR #41, then verify
   the `*.workers.dev` URL after the first successful deployment. Ready-to-paste
   briefs live in [`docs/ai/briefs/`](briefs/).
2. Claude: A7, design the hosted demo (ADR 0002). Detect the chosen host in
   `server/hosting.ts`, or set `DEPLOY_ENV=hosted` there (the match is exact).
3. Either: H4, a small documentation follow-up (TASKS.md).

## Owner prerequisites

| Prerequisite                                                                              | Needed by       | Status                   |
| ----------------------------------------------------------------------------------------- | --------------- | ------------------------ |
| Docker Desktop installed                                                                  | A3              | Done                     |
| GitHub secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit) and `CLOUDFLARE_ACCOUNT_ID` | A5 verification | Pending (not configured) |
| Decision: replace or retire hosted Called Together                                        | A9, A10         | Pending (decide at A7)   |

Update the status here when a prerequisite is met; never record secret values.

## Owner checklists

- Azure cleanup (A10, only after A9): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
