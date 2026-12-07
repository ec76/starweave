# Handoff

Updated: 2026-12-07 by Claude Code (#86 Add author merged; #71 complete on the demo)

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
- #71 (spec #83) is complete: #84 picker (#89, 0015), #85 unique names (#93,
  0016), #86 Add author (#95, 0017). Add author creates a Guest Author (no
  owning Account) for Administrator+Writer, records the creator as a Draft
  Contributor and logs an `author_added` Activity Event (owner decision on #95,
  app ADR 0003; 0017 widens the Activity Event constraints). See
  `database/profile-revisions.md`. 0016/0017 were reviewed by Claude only.
- Review loop: when the owner says a PR was reviewed, use the
  `process-pr-review` skill (all three comment sources, open findings only,
  SQL fixture on a disposable database, replies after the push).
- Local dev: Docker SQL `called_together` has a broken migration history (an
  early 0014 recorded by mistake on 2026-12-06); rebuild it before local
  migrations. `.env.local` is parked as `.env.local.off`: pass
  `--env-file=.env.local.off` to `db:*`/`verify:sql`. HTTPS dev server on port
  3001; local admin `admin@example.invalid` via Mailpit (http://127.0.0.1:8025).
  Fixture runs: fresh `*_migration_test` database, `migrate --apply`, then
  `profiles.integration.sql` via `sqlcmd -I`; old `ct_*` test databases can go.
- Auto mode refuses some database writes; the owner runs them with `!`.

## In progress

| Task                 | Owner        | Branch | Notes                            |
| -------------------- | ------------ | ------ | -------------------------------- |
| #67 runbook (H11)    | Claude/owner | —      | Docs wait for a reproduced cause |
| #96 lost edits (E1e) | owner        | —      | Triage: flush, warn or both      |

## Next

1. Owner: `main` deployed `57191d7` (green). Smoke-test Add author on the demo
   (guest opens with the Guest chip; a taken name shows on Name; Activity
   `author_added` names you). Triage #96; close #71/#83 if satisfied.
2. Claude: #70 navigation attention markers (E1c), then E2 #27 articles; #96 once
   triaged.
3. Codex (optional, when tokens allow): E1d-review of 0016 and 0017.

## Owner checklists

- Azure cleanup (A10): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
- Hosted demo operations: [`hosted-demo-setup.md`](hosted-demo-setup.md).
- Prerequisites (Docker, Cloudflare secrets, Render and Azure SQL): all done.
