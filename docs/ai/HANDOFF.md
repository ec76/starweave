# Handoff

Updated: 2027-01-01 by Codex (January Episode 1 verified locally)

## Current state

- January Episode 1 is prepared on `codex/january-episode-1`. The Watch
  page lists it under Devotionals with the full self-hosted MP4 and cover.
  All 232 app tests, the static build and export verification passed. Chrome
  showed the poster and played all 63.25 seconds with audio at 390px and 1280px.
  Eric owns review and merge to main. After Cloudflare deploys the validated
  main build, confirm playback on the public Watch page.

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
- #28 (Submit for review, `/admin/article-reviews`) not yet clicked through.
- **Pastoral Pointers** (`apps/heather-crews-ministry`): live at
  https://pastoralpointers.com (worker `pastoral-pointers`, own CI target).
  Navy look C; Watch has card categories (Series, Sermons, Presentations,
  Devotionals, Interviews) with "Show all"; Topic list is a draft. Home rotates
  Quotes (#141; `content/quotes/`, 4 live); Devotionals are not Quotes.
  Read (#145): every Work needs a `summary`; article pages are a paper sheet
  with Pull Quotes (`> >`), `#` points and `![caption](photo:slug)` blocks (a
  lone landscape photo spans the column uncropped, #149); dev
  caches content, so restart after editing a Work. Dev:
  `npm run dev:heather-crews-ministry` at **http**://localhost:3002.
- Clip maker (#147): `npm run clip:heather-crews-ministry -- draft|render`
  (needs `ffmpeg`, `ffprobe`, `yt-dlp`; output in ignored `.clips/`). Paused:
  four definitions need a `closingQuote`; `…-11m45s` has a caption to split.
- Browser smoke tests (#152, H13): `npm run test:e2e` runs Playwright
  (Chromium) on both static exports at 390/1280px after their builds; also in
  Validate. Every test fails on console, page or HTTP errors. Guide: Testing.
- Local dev: Docker SQL `called_together` at 0019; `db:*` take
  `--env-file=.env.local`; HTTPS, Mailpit and fixture runs (`*_migration_test`,
  `db:prepare-verification` 10, 30, 31–38) per `docs/development-guide.md`.

## In progress

| Task                 | Owner | Branch | Notes                                         |
| -------------------- | ----- | ------ | --------------------------------------------- |
| #96 lost edits (E1e) | owner | —      | Triage: flush, warn or both                   |
| P12 Quotes (#140)    | owner | —      | Heather reviews 38 candidates (rows 1–3 live) |
| P15 article checks   | owner | —      | Heather: check #145/#149 edits, Zoom photo OK |
| H14 sitemap (#153)   | owner | —      | Decide: index the demo? `lastModified` date?  |

## Next

1. Owner: share the Quote Sheet with Heather; send Claude her decisions. Claude
   adds approved Quotes to `content/quotes/` (content-only PR), closes #140/P12.
2. Owner: P15 article checks with Heather (with P8); click through #28 on the
   demo; triage #96.
3. Claude: E4 #29 approve and publish (TASKS E4; fold in E2d), or H14 #153
   Called Together sitemap once the owner answers its two questions.

Owner checklists: [Azure cleanup (A10)](azure-cleanup-checklist.md),
[hosted demo operations](hosted-demo-setup.md).
