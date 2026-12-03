# AI task backlog

Small, well-scoped tasks for Claude Code and Codex. Tags: `[claude]`, `[codex]`,
`[either]`, `[owner]` (Eric, by hand). Tick a task in the PR that finishes it.
Larger features stay in GitHub Issues; link the issue when a task comes from one.

Each task lists the files to touch and how to verify. Run the validation commands
in `AGENTS.md` before opening a PR.

## Azure exit ([ADR 0001](../adr/0001-leave-azure-for-free-dev-hosting.md))

- [x] **A1 `[claude]` Local SQL without Azure.** Done in
      `claude/local-sql-without-azure`; live database check happens in A3. Add `SQL_AUTH`
      (`managed-identity` | `azure-cli` | `sql-password`) to
      `apps/called-together/server/database.ts`; loopback-only certificate trust;
      use the shared TLS setting in `server/admin/auth.ts`; Docker Compose for SQL
      Server 2025; `.env.example` and development-guide section. Verify: unit tests.
- [ ] **A2 `[owner]` Install Docker Desktop** (guided steps in HANDOFF.md).
- [ ] **A3 `[codex]` One-command local database.** Root scripts to start the
      container, create the database, run migrations and bootstrap an admin
      against it. Depends on A1, A2. Verify: fresh clone reaches the admin login.
- [ ] **A4 `[codex]` Replace `WEBSITE_*` checks with `DEPLOY_ENV`.** Files:
      `server/database.ts`, `server/admin/config.ts`, `server/admin/diagnostics.ts`,
      `operators/migrate.ts`, `operators/bootstrap-admin.ts`,
      `operators/verify-auth-sql.ts`, `app/admin/auth-test-environment.ts` and their
      tests. Web development-only features also require `NODE_ENV=development`
      and a loopback origin, but the operator CLIs (migrate, bootstrap,
      verify-auth-sql) rely on this check alone: tests must prove they still refuse
      every hosted environment. Claude reviews. Do before A8.
- [ ] **A5 `[codex]` Deploy `apps/web` to Cloudflare.** New CI job alongside the
      Azure job using `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets.
      Needs owner to create the token. Verify: preview URL serves `index.html`.
- [ ] **A6 `[codex]` SQL-login runtime-permission verification.** SQL-login
      equivalents of `database/verification/password-runtime-*.sql` for local use.
- [ ] **A7 `[claude]` Design the hosted demo/dev site.** ADR 0002: Render free web
      service plus Azure SQL free offer (or Postgres port), secrets, health check,
      cold starts. Depends on A4.
- [ ] **A8 `[codex]` Implement the hosted demo** from A7.
- [ ] **A9 `[codex]` Remove Azure deployment.** Delete the Static Web Apps and
      App Service jobs, rename `build:azure`, update README, AGENTS.md and the
      development guide. Gate, both required: (1) A5 verified, and (2) either A8
      verified as the Called Together replacement **or** an explicit owner decision,
      recorded in an ADR, to retire hosted Called Together. A5 alone is not enough.
      Removing only the Static Web Apps job after A5 is allowed as a separate PR.
- [ ] **A10 `[owner]` Azure cleanup checklist** (HANDOFF.md). After A9, under the
      same gate; App Service and SQL resources stay until that gate is met.

## Housekeeping

- [x] **H1 `[codex]` Untrack `apps/storybook/debug-storybook.log`** and ignore
      `debug-storybook.log`.
- [ ] **H2 `[either]` Triage the 8 TODO/FIXME/HACK comments** into GitHub Issues
      or remove them (`git grep -n -E "TODO|FIXME|HACK"`).
- [ ] **H3 `[owner]` Retire the OneDrive copy** after confirming `C:\dev\starweave`
      has your stashes, local branches and uncommitted work.
