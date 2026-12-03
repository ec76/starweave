# AI task backlog

Small, well-scoped tasks for Claude Code and Codex. Tags: `[claude]`, `[codex]`,
`[either]`, `[owner]` (Eric, by hand). Tick a task in the PR that finishes it.
Larger features stay in GitHub Issues; link the issue when a task comes from one.

Each task lists the files to touch and how to verify. Run the validation commands
in `AGENTS.md` before opening a PR.

## Azure exit ([ADR 0001](../adr/0001-leave-azure-for-free-dev-hosting.md))

- [x] **A1 `[claude]` Local SQL without Azure.** Done in #36
      (verified live in A3). Add `SQL_AUTH`
      (`managed-identity` | `azure-cli` | `sql-password`) to
      `apps/called-together/server/database.ts`; loopback-only certificate trust;
      use the shared TLS setting in `server/admin/auth.ts`; Docker Compose for SQL
      Server 2025; `.env.example` and development-guide section. Verify: unit tests.
- [x] **A2 `[owner]` Install Docker Desktop** (done 2026-12-03).
- [x] **A3 `[codex]` One-command local database.** Root scripts to start the
      container, create the database, run migrations and bootstrap an admin
      against it. Depends on A1, A2. Verify: fresh clone reaches the admin login.
- [x] **A4 `[codex]` Use host-neutral environment detection.** Files:
      `server/database.ts`, `server/admin/config.ts`, `server/admin/diagnostics.ts`,
      `operators/migrate.ts`, `operators/bootstrap-admin.ts`,
      `operators/verify-auth-sql.ts`, `app/admin/auth-test-environment.ts` and their
      tests. Web development-only features also require `NODE_ENV=development`
      and a loopback origin, but the operator CLIs (migrate, bootstrap,
      verify-auth-sql) rely on this check alone: tests must prove they still refuse
      every hosted environment. Claude reviews. Do before A8.
- [x] **A5 `[codex]` Deploy `apps/web` to Cloudflare.** Done in #41; verified
      2026-12-03 at https://starweave-web.eric-crews.workers.dev (`/` serves
      `index.html`). New CI job using `CLOUDFLARE_API_TOKEN` and
      `CLOUDFLARE_ACCOUNT_ID` secrets.
- [ ] **A6 `[codex]` SQL-login runtime-permission verification.** SQL-login
      equivalents of `database/verification/password-runtime-*.sql` for local use.
- [ ] **A7 `[claude]` Design the hosted demo/dev site.** ADR 0003: Render free web
      service plus Azure SQL free offer (or Postgres port), secrets, health check,
      cold starts. Depends on A4.
- [ ] **A8 `[codex]` Implement the hosted demo** from A7.
- [x] **A9 `[codex]` Remove Azure deployment.** Done by Claude; gate met by A5
      and [ADR 0002](../adr/0002-retire-azure-hosting.md). Delete the Static Web Apps and
      App Service jobs, rename `build:azure`, update README, AGENTS.md and the
      development guide. Gate, both required: (1) A5 verified, and (2) either A8
      verified as the Called Together replacement **or** an explicit owner decision,
      recorded in an ADR, to retire hosted Called Together. A5 alone is not enough.
      Removing only the Static Web Apps job after A5 is allowed as a separate PR.
- [ ] **A10 `[owner]` Azure cleanup checklist** (`docs/ai/azure-cleanup-checklist.md`).
      Gate met 2026-12-03: A9 merged (#42) and its `main` run was green with only the
      Cloudflare deploy (ADR 0002). Azure deletes the disabled subscription on 2027-01-01.

## Housekeeping

- [x] **H1 `[codex]` Untrack `apps/storybook/debug-storybook.log`** and ignore
      `debug-storybook.log`.
- [ ] **H2 `[either]` Triage the 8 TODO/FIXME/HACK comments** into GitHub Issues
      or remove them (`git grep -n -E "TODO|FIXME|HACK"`).
- [ ] **H3 `[owner]` Retire the OneDrive copy** after confirming `C:\dev\starweave`
      has your stashes, local branches and uncommitted work.
- [ ] **H4 `[codex]` Documentation follow-ups from A3/A4.**
      `apps/called-together/docs/email-delivery.md` (~line 88) still names only
      `WEBSITE_*` as the hosted check: point it to `server/hosting.ts`. In
      `docs/development-guide.md` ("Local SQL Server without Azure", step 1), add how
      to generate `ADMIN_AUTH_SECRET`:
      `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`,
      and note that the setup page sends an 8-digit code to Mailpit. Verify: `npm run format:check`.
- [ ] **H5 `[owner]` Delete merged branches.** Remote `claude/ai-setup` and the ~30
      local `chore/*`, `feat/*` and `codex/*` branches already merged into `main`
      (Claude can list them: `git branch --merged main`).
- [ ] **H6 `[codex]` Stop `.claude/` changes from redeploying the website.** The
      #42 `main` run redeployed because `.claude/commands/codex-brief.md` counted as
      an "unclassified build/deployment input". Treat `.claude/` (and root
      `CLAUDE.md`) as documentation in `documentation()` in
      `scripts/deployment-decisions.mjs`, add a case to
      `scripts/deployment-decisions.test.mjs`, and update the selection table in
      `docs/development-guide.md`. Verify:
      `node --test scripts/deployment-decisions.test.mjs`.
