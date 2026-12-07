# Handoff

Updated: 2026-12-07 by Claude Code (#70 attention markers merged as #99; #67 closed)

## Current state

- Repo at `C:\dev\starweave`. Shared AI context: `AGENTS.md` (source of truth),
  `CLAUDE.md`, `docs/ai/` (briefs in `docs/ai/briefs/`), `docs/adr/`, `.claude/`.
  Codex and Claude share one checkout: give Codex its own worktree
  (`git worktree add ../starweave-codex main`).
- `apps/web` deploys to Cloudflare (https://starweave-web.eric-crews.workers.dev).
  Called Together demo runs on Render (https://called-together-demo.onrender.com,
  ADR 0003) with the Azure SQL free offer; a green `main` run calls the Render
  deploy hook. SQL firewall admits only Render; the owner adds a temporary rule
  for migrations. Old Azure subscription is deleted on 2027-01-01 (ADR 0002).
- Demo database: migrations 0001–0017 applied (owner, 2026-12-07). Always confirm
  `npm run db:status:called-together -- --env-file=.env.demo` reports 0 pending
  before testing; it is read-only. The free-offer database pauses when idle:
  `ETIMEOUT` usually means wake it and retry.
- #71 (spec #83) complete: picker, unique names, Add author (0015–0017).
- #70 merged (#99, `4918553`), no migration: admin navigation shows a count on
  Profile reviews for Approvers and an EditNote icon on Author profiles when the
  Writer's own draft has Changes requested (not Guest Authors). Read per request,
  no polling, so a decision shows on the Writer's next page load. Owner tested it
  locally. Adds `@mui/icons-material` 9.5 to `apps/called-together`.
- #67 closed as not reproduced: the documented `npm.cmd` bootstrap passes
  names cleanly (PowerShell 5.1, npm 11.19.1); the `^` guard (#73) stays.
- Review loop: when the owner says a PR was reviewed, use the
  `process-pr-review` skill (all three comment sources, open findings only,
  SQL fixture on a disposable database, replies after the push).
- Local dev: Docker SQL `called_together` is at 0017 (0016/0017 applied in place
  2026-12-07; the early-0014 record remains, rebuild optional, TASKS E1d-local).
  `.env.local` is active again; `db:*` take `--env-file=.env.local` (relative to
  `apps/called-together`). HTTPS dev server:
  `npm run dev --workspace=called-together -- --experimental-https` (port 3001);
  Mailpit at http://127.0.0.1:8025. Fixture runs: fresh `*_migration_test`
  database, `migrate --apply`, then `profiles.integration.sql` via `sqlcmd -I`.
- Auto mode refuses some database writes; the owner runs them with `!`.

## In progress

| Task                 | Owner | Branch | Notes                       |
| -------------------- | ----- | ------ | --------------------------- |
| #96 lost edits (E1e) | owner | —      | Triage: flush, warn or both |

## Next

1. Owner: confirm the `main` run for `4918553` is green and Render redeployed;
   check the markers on the demo (no database step). Triage #96.
2. Claude: E2 #27 articles (one autosaved draft, Tiptap, reuse `use-autosave.ts`);
   #96 once triaged.
3. Codex (optional, when tokens allow): E1d-review of 0016 and 0017.

## Owner checklists

- Azure cleanup (A10): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
- Hosted demo operations: [`hosted-demo-setup.md`](hosted-demo-setup.md).
- Prerequisites (Docker, Cloudflare secrets, Render and Azure SQL): all done.
