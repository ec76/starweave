# Handoff

Updated: 2026-12-06 by Claude Code (E1b and the caret name fix live on the demo)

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
- Demo database: migrations 0001–0013 applied (owner, 2026-12-06), `ct_runtime`
  has EXECUTE on `dbo.AuthorProfileOperation`. Always confirm
  `db:status -- --env-file=.env.demo` reports 0 pending before testing: the
  runner changes nothing without `--apply` or when the firewall refuses (`ELOGIN`).
- Merged 2026-12-05/06: E1 review (#63), CSRF token (#64), E1a (#66), header
  (#72, #75), bootstrap caret guard (#73), app ADR 0002 (#74), E1b one autosaved
  draft per profile (#76), page error logging (#77), glossary audit (#78), handoff
  (#79), 0013 caret name correction (#80).
- E1b on the demo: owner walk-through passed (autosave, submit, request changes,
  approve, Copy into draft). #77 logs why profile and review pages fail (error
  type, SQL number, short message) to Render's logs; that found SQL 8145 when
  0012 had not reached the demo.
- #67: 0013 changed only the exact `^Eric^ Crews^` to `Eric Crews` on the account,
  its actor and that actor's profile history (immutability triggers disabled
  only around those updates). Owner confirmed the header and history. #67 stays
  open for the PowerShell runbook item; the cause is not reproduced.
- The glossary (#78) describes the self-approval rule, activity events and the
  planned Guest Author from #71.
- Local dev: Docker SQL (`called_together`, rebuilt 2026-12-06 with the runner).
  HTTPS dev server on port 3001 via `process.loadEnvFile('.env.local.off')`;
  local admin `admin@example.invalid` via Mailpit (http://127.0.0.1:8025).
  Local `called_together` still has 0013 pending (no-op). Disposable
  `ct_*_migration_test` and `ct_a6_verification` databases can be dropped.
- Auto mode refuses some database writes; the owner runs them with `!` (Bash
  syntax) or in PowerShell with `npm.cmd`. Account actions sign the account out
  by design; H10 adds the warning.

## In progress

| Task                             | Owner        | Branch | Notes                                                 |
| -------------------------------- | ------------ | ------ | ----------------------------------------------------- |
| #67 runbook (H11)                | Claude/owner | —      | Docs wait for a reproduced cause                      |
| #71 author picker, guest bylines | Claude       | —      | Not started; begin with `/mattpocock-skills:grilling` |

## Next

1. Claude: #71 (author picker; Add author creates a guest byline, no account) or
   #70 (nav markers), then E2 (articles on app ADR 0002).
2. Owner: on the demo, check the header at 320, 390, 768 and 1440px, 200% text
   and keyboard (#72, #73, #75). Optionally migrate local `called_together`.
3. Codex: H10 (account-action sign-in warnings); `/codex-brief H10` for a prompt.

## Owner checklists

- Azure cleanup (A10): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
- Hosted demo operations: [`hosted-demo-setup.md`](hosted-demo-setup.md).
- Prerequisites (Docker, Cloudflare secrets, Render and Azure SQL): all done.
