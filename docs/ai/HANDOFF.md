# Handoff

Updated: 2026-12-07 by Claude Code (#84 author picker merged and live; review skill added)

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
- Demo database: migrations 0001–0015 applied (owner, 2026-12-07), `ct_runtime`
  has EXECUTE on `dbo.AuthorProfileOperation`. Always confirm
  `npm run db:status:called-together -- --env-file=.env.demo` reports 0 pending
  before testing; it is read-only. The free-offer database pauses when idle:
  `ETIMEOUT` usually means wake it and retry.
- Merged 2026-12-06/07: H10 account role editor and sign-in warnings (#88,
  migration 0014), #84 author picker with paged server search (#89, migration
  0015), `process-pr-review` skill (#90, #91). 0015 keeps the old unpaged
  `list` action for the rollout; #85's migration removes it.
- #71 (spec #83): #84 done. Next #85 unique Author names, then #86 Add author
  (Guest Author). Before #85 reaches the demo, list duplicate Author names
  there; ask the owner before any demo data reset.
- Review loop: when the owner says a PR was reviewed, use the
  `process-pr-review` skill (all three comment sources, open findings only,
  SQL fixture on a disposable database, replies after the push).
- Local dev: Docker SQL `called_together` has a broken migration history (an
  early 0014 recorded by mistake on 2026-12-06); rebuild it before local
  migrations. HTTPS dev server on port 3001 via
  `process.loadEnvFile('.env.local.off')`; local admin `admin@example.invalid`
  via Mailpit (http://127.0.0.1:8025). Disposable `ct_*_migration_test` and
  `ct_a6_verification` databases can be dropped.
- Auto mode refuses some database writes; the owner runs them with `!`.

## In progress

| Task                     | Owner        | Branch | Notes                                                      |
| ------------------------ | ------------ | ------ | ---------------------------------------------------------- |
| #67 runbook (H11)        | Claude/owner | —      | Docs wait for a reproduced cause                           |
| #71 author picker, Guest | Claude       | —      | #84 merged; next #85, then #86 (one at a time, SQL review) |

## Next

1. Claude: `/clear`, then `/mattpocock-skills:implement 85` (unique Author
   names; drop the transitional `list` action). Then #86, #70 and E2.
2. Owner: try the picker on the demo (search, scroll past 20, choose a profile)
   at phone and desktop widths with a long name typed; rebuild local
   `called_together`; check the header items (#72, #73, #75).
3. Codex: no task queued; E3 waits for E2.

## Owner checklists

- Azure cleanup (A10): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
- Hosted demo operations: [`hosted-demo-setup.md`](hosted-demo-setup.md).
- Prerequisites (Docker, Cloudflare secrets, Render and Azure SQL): all done.
