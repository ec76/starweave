# Handoff

Updated: 2026-12-06 by Claude Code (#71 design agreed; spec #83 and tickets #84–#86)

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
- Merged 2026-12-05/06: E1 review (#63) through E1b (#76), page error logging
  (#77), 0013 caret name fix (#80), #71 design docs (#82). E1b demo walk-through
  passed. #67 stays open for the PowerShell runbook item (cause not reproduced).
- #71 design (grill-with-docs, 2026-12-06): Add author creates a Guest Author
  (no account), managed by Administrators who are also Writers; Author names
  unique across Draft and Published names, ignoring case and spacing (app
  ADR 0003, glossary). Spec #83; tickets #84 → #85 → #86 (native blockers).
  Before #85 reaches the demo, list duplicate Author names there; ask the owner
  before any demo data reset.
- Local dev: Docker SQL (`called_together`, rebuilt 2026-12-06 with the runner).
  HTTPS dev server on port 3001 via `process.loadEnvFile('.env.local.off')`;
  local admin `admin@example.invalid` via Mailpit (http://127.0.0.1:8025).
  Local `called_together` still has 0013 pending (no-op). Disposable
  `ct_*_migration_test` and `ct_a6_verification` databases can be dropped.
- Auto mode refuses some database writes; the owner runs them with `!` (Bash
  syntax) or in PowerShell with `npm.cmd`. Account actions sign the account out
  by design; H10 adds the warning.

## In progress

| Task                             | Owner        | Branch | Notes                                                    |
| -------------------------------- | ------------ | ------ | -------------------------------------------------------- |
| #67 runbook (H11)                | Claude/owner | —      | Docs wait for a reproduced cause                         |
| #71 author picker, guest bylines | Claude       | —      | Spec #83; next ticket #84, then #85, #86 (one at a time) |

## Next

1. Claude: `/clear`, then `/mattpocock-skills:implement 84` (author picker);
   then #85 and #86 in fresh sessions. #70 (nav markers) and E2 after.
2. Owner: on the demo, check the header at 320, 390, 768 and 1440px, 200% text
   and keyboard (#72, #73, #75). Optionally migrate local `called_together`.
3. Codex: H10 (account-action sign-in warnings and role editor) is ready for
   PR review on `codex/h10-account-sign-in-warnings`. Apply migration 0014
   before using the role editor.

## Owner checklists

- Azure cleanup (A10): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
- Hosted demo operations: [`hosted-demo-setup.md`](hosted-demo-setup.md).
- Prerequisites (Docker, Cloudflare secrets, Render and Azure SQL): all done.
