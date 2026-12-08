# Handoff

Updated: 2026-12-08 by Claude Code (#27 slice 1 merged as #109; 0018 applied)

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
- #27 slice 1 merged (#109, `86edc06`): 0018 (`ArticleDrafts`, slug reservation,
  `Articles.Slug` now Published-only), `dbo.ArticleOperation` (create, read,
  autosave, search), body validator `domain/article-body.ts`, slugs, and
  `POST`/`GET /api/admin/articles` (no UI yet). Decisions are in the #27 body and
  the glossary. Slice 3 must follow the Editor contract in
  `database/article-drafts.md`.
- #70 (attention markers, #99) and #71 (picker, unique names, Add author) are done;
  #67 closed as not reproduced.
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

| Task                      | Owner  | Branch | Notes                              |
| ------------------------- | ------ | ------ | ---------------------------------- |
| #27 slices 2–3 (E2b, E2c) | Claude | —      | Renderer, then list/editor/preview |
| #96 lost edits (E1e)      | owner  | —      | Triage: flush, warn or both        |

## Next

1. Claude: E2b, the #27 renderer (shared element list; switch `public-articles.ts`
   to `parseArticleBody`), then E2c, the list, editor and preview.
2. Owner: triage #96 (it affects the article editor's autosave too).
3. Codex (optional): E1d-review of 0016 and 0017; E3 #28 once E2c lands.

## Owner checklists

- Azure cleanup (A10): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
- Hosted demo operations: [`hosted-demo-setup.md`](hosted-demo-setup.md).
- Prerequisites (Docker, Cloudflare secrets, Render and Azure SQL): all done.
