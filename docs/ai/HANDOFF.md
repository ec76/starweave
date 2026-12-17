# Handoff

Updated: 2026-12-17 by Claude Code (P13 four articles and paper-sheet article pages merged, #145)

## Current state

- Repo at `C:\dev\starweave`. Shared AI context: `AGENTS.md` (source of truth),
  `CLAUDE.md`, `docs/ai/` (briefs in `docs/ai/briefs/`), `docs/adr/`, `.claude/`.
  Give Codex its own worktree (`git worktree add ../starweave-codex main`).
  Reviews: `process-pr-review`; the owner runs refused database writes with `!`.
- `apps/web` deploys to Cloudflare (https://starweave-web.eric-crews.workers.dev).
  Called Together demo runs on Render (https://called-together-demo.onrender.com,
  ADR 0003) with the Azure SQL free offer; a green `main` run calls the Render
  deploy hook. SQL firewall admits only Render; the owner adds a temporary rule
  for migrations. Old Azure subscription is deleted on 2027-01-01 (ADR 0002).
- Demo database: migrations 0001–0019 applied (0019 on 2026-12-09). Confirm
  `npm run db:status:called-together -- --env-file=.env.demo` (read-only) shows
  0 pending before testing; `ETIMEOUT` usually means wake the paused database.
- #28 closed by #114 (0019): Submit for review, `/admin/article-reviews`
  (approval is #29). Not yet clicked through in a browser against SQL.
- **Pastoral Pointers** (`apps/heather-crews-ministry`): live at
  https://pastoralpointers.com (worker `pastoral-pointers`, own CI target).
  Navy look C; Watch has card categories (Series, Sermons, Presentations,
  Devotionals, Interviews) with "Show all"; Topic list is a draft. Home rotates
  Quotes (#141; `content/quotes/`, 4 live); Devotionals are not Quotes.
  Read (#145): every Work needs a `summary`; article pages are a paper sheet
  with Pull Quotes (`> >`), `#` points and `![caption](photo:slug)` blocks; dev
  caches content, so restart after editing a Work. Dev:
  `npm run dev:heather-crews-ministry` at **http**://localhost:3002 (the build
  fetches YouTube stills; offline builds fall back to play panels).
- Local dev: Docker SQL `called_together` at 0019; `db:*` take
  `--env-file=.env.local` (relative to `apps/called-together`). HTTPS dev server:
  `npm run dev --workspace=called-together -- --experimental-https` (port 3001);
  Mailpit at http://127.0.0.1:8025. Fixture runs: fresh `*_migration_test`
  database, `SQL_DATABASE=<db> … migrate --apply`, then `db:prepare-verification`
  scripts (`10-profiles`, `30-articles`, races `31`–`33` and `34`–`38`) via `sqlcmd -I`.

## In progress

| Task                 | Owner | Branch              | Notes                                          |
| -------------------- | ----- | ------------------- | ---------------------------------------------- |
| #96 lost edits (E1e) | owner | —                   | Triage: flush, warn or both                    |
| P12 Quotes (#140)    | owner | —                   | Heather reviews 38 candidates (rows 1–3 live)  |
| P14/P15 articles     | owner | —                   | Heather: Zoom Q3 and picture; check #145 edits |
| Clip maker (#147)    | owner | `claude/clip-maker` | Review findings fixed; owner merges            |

## Next

1. Owner: share the Quote Sheet with Heather; send Claude her decisions. Claude
   adds approved Quotes to `content/quotes/` (content-only PR), closes #140/P12.
2. Owner: P15 article checks with Heather (with P8); click through #28 on the
   demo; triage #96. Merge #147 (clip maker) once its re-review is clean.
3. Claude: E4 #29 approve and publish (TASKS E4; fold in E2d), or H13 #142
   Playwright smoke tests.

## Owner checklists

- Azure cleanup (A10): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
- Hosted demo operations: [`hosted-demo-setup.md`](hosted-demo-setup.md).
