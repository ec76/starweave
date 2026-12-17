# Handoff

Updated: 2026-12-17 by Claude Code (P12 Quotes: band in PR #141, candidates for Heather)

## Current state

- Repo at `C:\dev\starweave`. Shared AI context: `AGENTS.md` (source of truth),
  `CLAUDE.md`, `docs/ai/` (briefs in `docs/ai/briefs/`), `docs/adr/`, `.claude/`.
  Give Codex its own worktree (`git worktree add ../starweave-codex main`).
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
- **Pastoral Pointers** (`apps/heather-crews-ministry`): v1 merged (#133; spec
  #117 and #118–#130 closed). Live at https://pastoralpointers.com
  (worker `pastoral-pointers`, own CI target; DNS on Cloudflare, mail on Google).
  Navy look C; Watch has card categories (Series, Sermons, Presentations,
  Devotionals, Interviews) with "Show all"; Topic list is a draft. Dev:
  `npm run dev:heather-crews-ministry` at **http**://localhost:3002 (the build
  fetches YouTube stills; offline builds fall back to play panels).
- Local dev: Docker SQL `called_together` at 0019; `db:*` take
  `--env-file=.env.local` (relative to `apps/called-together`). HTTPS dev server:
  `npm run dev --workspace=called-together -- --experimental-https` (port 3001);
  Mailpit at http://127.0.0.1:8025. Fixture runs: fresh `*_migration_test`
  database, `SQL_DATABASE=<db> … migrate --apply`, then `db:prepare-verification`
  scripts (`10-profiles`, `30-articles`, races `31`–`33` and `34`–`38`) via `sqlcmd -I`.
- Review loop: when the owner says a PR was reviewed, use `process-pr-review`.
  Auto mode refuses some database writes; the owner runs them with `!`.

## In progress

| Task                 | Owner | Branch             | Notes                                           |
| -------------------- | ----- | ------------------ | ----------------------------------------------- |
| #96 lost edits (E1e) | owner | —                  | Triage: flush, warn or both                     |
| P12 Quotes (#140)    | owner | `claude/pp-quotes` | PR #141 (band); Heather reviews candidate Sheet |

## Next

1. Owner: click through #28 on the demo (Writer submits, Approver requests
   changes, Writer resubmits; editing while submitted withdraws). Triage #96.
2. Owner with Heather: Pastoral Pointers content checks (TASKS P8).
3. Owner: eyeball PR #141's Quote band at localhost:3002, merge; import the
   candidate CSV into a Google Sheet for Heather. Then Claude adds approved
   Quotes to `content/quotes/` (content-only PR) and closes #140/P12.
4. Claude: E4 #29 approve and publish (notes in TASKS E4); fold in E2d. E6 follows E4.

## Owner checklists

- Azure cleanup (A10): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
- Hosted demo operations: [`hosted-demo-setup.md`](hosted-demo-setup.md).
- Prerequisites (Docker, Cloudflare secrets, Render and Azure SQL): all done.
