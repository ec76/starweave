# Handoff

Updated: 2026-12-08 by Claude Code (#27 done: #111 renderer, #112 editor)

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
- Demo database: migrations 0001–0018 applied (0018 on 2026-12-08, with the owner's
  `EXECUTE` grant on `dbo.ArticleOperation` to `ct_runtime` verified). Always confirm
  `npm run db:status:called-together -- --env-file=.env.demo` reports 0 pending
  before testing; it is read-only. The free-offer database pauses when idle:
  `ETIMEOUT` usually means wake it and retry.
- #27 closed (no migration after 0018). #111: shared renderer
  `app/articles/article-body.tsx` (parses, then draws only version 1 elements);
  the public API parses stored bodies. #112: `/admin/articles` list and create,
  `[id]` editor (Tiptap 3, schema = version 1 elements; whole-Draft autosave per
  the Editor contract in `database/article-drafts.md`), `[id]/preview` (noindex).
  Autosave is generic (`app/admin/use-autosave.ts`, retries 503 by itself); the
  profile hook wraps it. No Submit control yet (#28). Not yet clicked through in a
  browser against SQL.
- Review loop: when the owner says a PR was reviewed, use `process-pr-review`.
- Local dev: Docker SQL `called_together` is at 0018 (0 pending). The app uses the
  `.env.local` login, so it needs no runtime grant; the early-0014 record remains
  (rebuild optional, TASKS E1d-local).
  `.env.local` is active again; `db:*` take `--env-file=.env.local` (relative to
  `apps/called-together`). HTTPS dev server:
  `npm run dev --workspace=called-together -- --experimental-https` (port 3001);
  Mailpit at http://127.0.0.1:8025. Fixture runs: fresh `*_migration_test`
  database, `SQL_DATABASE=<db> … migrate --apply`, then `db:prepare-verification`
  scripts (`10-profiles`, `30-articles`, race `31`–`33`) via `sqlcmd -I`.
- Auto mode refuses some database writes; the owner runs them with `!`.

## In progress

| Task                 | Owner | Branch | Notes                       |
| -------------------- | ----- | ------ | --------------------------- |
| #96 lost edits (E1e) | owner | —      | Triage: flush, warn or both |

## Next

1. Codex: E3 #28, submit articles and request revisions (new migration; add
   Submit to `app/admin/articles/article-editor.tsx` using the hook's
   `adopt`/`stop`, as `profile-editor.tsx` does). Claude reviews the SQL.
2. Owner: click through the article editor on the demo once Render deploys
   (create, title → address, each toolbar element, two tabs, preview); triage #96.
3. Claude: E4 #29 after E3; fold in E2d (shared article layout).

## Owner checklists

- Azure cleanup (A10): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
- Hosted demo operations: [`hosted-demo-setup.md`](hosted-demo-setup.md).
- Prerequisites (Docker, Cloudflare secrets, Render and Azure SQL): all done.
