# Handoff

Updated: 2026-12-09 by Claude Code (Pastoral Pointers #118, PR #131)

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
- Demo database: migrations 0001–0019 applied (0019 on 2026-12-09; no new grant
  needed). Always confirm
  `npm run db:status:called-together -- --env-file=.env.demo` reports 0 pending
  before testing; it is read-only. The free-offer database pauses when idle:
  `ETIMEOUT` usually means wake it and retry.
- #28 closed by #114 (0019, `database/article-submissions.md`): Submit for
  review, withdraw on edit, `/admin/article-reviews` (Request changes only;
  approval is #29). Storage keeps `ArticleRevisions` until E6. Not yet clicked
  through in a browser against SQL.
- **Pastoral Pointers** (`apps/heather-crews-ministry`, pastoralpointers.com):
  spec #117, tickets #118–#130. #118 merged (#131): static export with Home,
  Watch and Sermon pages, a content catalogue (JSON + zod, errors name the file),
  click-to-load YouTube player. `npm run build:heather-crews-ministry` then
  `verify:heather-crews-ministry`; dev on port 3002. Not in CI or deployed yet (#119).
- Review loop: when the owner says a PR was reviewed, use `process-pr-review`.
- Local dev: Docker SQL `called_together` at 0019; `db:*` take
  `--env-file=.env.local` (relative to `apps/called-together`). HTTPS dev server:
  `npm run dev --workspace=called-together -- --experimental-https` (port 3001);
  Mailpit at http://127.0.0.1:8025. Fixture runs: fresh `*_migration_test`
  database, `SQL_DATABASE=<db> … migrate --apply`, then `db:prepare-verification`
  scripts (`10-profiles`, `30-articles`, races `31`–`33` and `34`–`38`) via `sqlcmd -I`.
- Auto mode refuses some database writes; the owner runs them with `!`.

## In progress

| Task                 | Owner | Branch | Notes                       |
| -------------------- | ----- | ------ | --------------------------- |
| #96 lost edits (E1e) | owner | —      | Triage: flush, warn or both |

## Next

1. Owner: click through #28 on the demo (Writer submits, Approver requests
   changes, Writer resubmits; editing while submitted withdraws). Triage #96.
2. Claude: Pastoral Pointers P7, `/mattpocock-skills:implement-spec #117`
   (#119 deploy and #120 visual identity first). Owner: P2 and P3 content.
3. Claude: E4 #29 approve and publish (notes in TASKS E4); fold in E2d. E6 follows E4.

## Owner checklists

- Azure cleanup (A10): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
- Hosted demo operations: [`hosted-demo-setup.md`](hosted-demo-setup.md).
- Prerequisites (Docker, Cloudflare secrets, Render and Azure SQL): all done.
