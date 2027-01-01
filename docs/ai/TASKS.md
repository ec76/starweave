# AI task backlog

Small, well-scoped tasks for Claude Code and Codex. Tags: `[claude]`, `[codex]`,
`[either]`, `[owner]` (Eric, by hand). Tick a task in the PR that finishes it.
Larger features stay in GitHub Issues; link the issue when a task comes from one.

Each task lists the files to touch and how to verify. Run the validation commands
in `AGENTS.md` before opening a PR.

## Pastoral Pointers

- [x] [codex] Switch the existing Day 1 devotional to YouTube with its portrait cover.

- [x] [codex] Prepare January Episode 1 under Watch → Devotionals and verify
      the cover and full playback on mobile and desktop.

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
- [x] **A6 `[codex]` SQL-login runtime-permission verification.** SQL-login
      equivalents of `database/verification/password-runtime-*.sql` for local use.
- [x] **A7 `[claude]` Design the hosted demo/dev site.** Done:
      [ADR 0003](../adr/0003-hosted-demo-on-render-and-azure-sql-free.md) (Render
      free web service plus a new Azure SQL free-offer database; Postgres port
      rejected) and the owner guide [`hosted-demo-setup.md`](hosted-demo-setup.md).
- [x] **A7a `[owner]` Hosted demo cloud setup** (done 2026-12-03; replace the
      Render-generated `ADMIN_AUTH_SECRET` before enabling sign-in), parts 1 and 2 of
      [`hosted-demo-setup.md`](hosted-demo-setup.md): Azure subscription, $1
      budget, free-offer database, `ct_runtime` user, Render service with
      authentication closed, `RENDER_DEPLOY_HOOK_URL` GitHub secret.
- [x] **A8 `[codex]` Implement the hosted demo** (ADR 0003). Done in #46; owner verified
      live 2026-12-04 (health, articles, bootstrap email, setup, sign-in, `/admin`,
      sign-out). Depends on A7a for
      the live check only. (1) Add a CI deploy job to the Validate and Deploy
      workflow that, on a green `main` run selecting Called Together, POSTs to
      `secrets.RENDER_DEPLOY_HOOK_URL` without echoing it; extend
      `scripts/deployment-decisions.mjs` and its tests if selection changes.
      (2) Let the operator CLIs (migrate, bootstrap) target the demo database from
      the owner's machine without overwriting `.env.local`, for example an
      explicit env-file argument; they must keep refusing hosted environments.
      (3) Document part 3 of `hosted-demo-setup.md` with exact commands
      (migrate, apply and postcheck `password-runtime-permissions.sql` for
      `ct_runtime`, bootstrap, enable authentication). (4) Decide on a bounded
      retry for Azure SQL resume error 40613 in `server/database.ts`, with tests,
      or record why not. Update `docs/development-guide.md` and README. Verify: CI
      green; owner sees `/api/health` ok, then setup, sign-in and sign-out on the
      Render URL. Claude reviews (touches CI and SQL).
- [x] **A9 `[codex]` Remove Azure deployment.** Done by Claude; gate met by A5
      and [ADR 0002](../adr/0002-retire-azure-hosting.md). Delete the Static Web Apps and
      App Service jobs, rename `build:azure`, update README, AGENTS.md and the
      development guide. Gate, both required: (1) A5 verified, and (2) either A8
      verified as the Called Together replacement **or** an explicit owner decision,
      recorded in an ADR, to retire hosted Called Together. A5 alone is not enough.
      Removing only the Static Web Apps job after A5 is allowed as a separate PR.
- [x] **A10 `[owner]` Azure cleanup checklist** (`docs/ai/azure-cleanup-checklist.md`).
      Gate met 2026-12-03: A9 merged (#42) and its `main` run was green with only the
      Cloudflare deploy (ADR 0002). Azure deletes the disabled subscription on 2027-01-01.
      Done 2026-12-04: Cost Management showed $0 (step 5).

## Housekeeping

- [x] **H1 `[codex]` Untrack `apps/storybook/debug-storybook.log`** and ignore
      `debug-storybook.log`.
- [x] **H2 `[either]` Triage the 8 TODO/FIXME/HACK comments** into GitHub Issues
      or remove them (`git grep -n -E "TODO|FIXME|HACK"`). Done 2026-12-04: no
      markers in tracked files or their history outside `docs/ai`; no issues needed.
      The 8 were likely in the OneDrive copy or ignored files (see H3).
- [x] **H3 `[owner]` Retire the OneDrive copy** after confirming `C:\dev\starweave`
      has your stashes, local branches and uncommitted work. Done 2026-12-04: every
      branch, stash and commit of the old copy exists here; no TODO/FIXME/HACK in its
      source (only generated `.turbo` output); OneDrive uninstalled.
- [x] **H4 `[codex]` Documentation follow-ups from A3/A4.**
      `apps/called-together/docs/email-delivery.md` (~line 88) still names only
      `WEBSITE_*` as the hosted check: point it to `server/hosting.ts`. In
      `docs/development-guide.md` ("Local SQL Server without Azure", step 1), add how
      to generate `ADMIN_AUTH_SECRET`:
      `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`,
      and note that the setup page sends an 8-digit code to Mailpit. Verify: `npm run format:check`.
- [x] **H5 `[owner]` Delete merged branches.** Done 2026-12-04: deleted 28 local
      and 27 remote branches after checking each one's PR (all merged) or that it had
      no commits outside `main`; removed a stale worktree in `%TEMP%`. Consider
      enabling GitHub's "Automatically delete head branches" setting.
- [x] **H6 `[codex]` Stop `.claude/` changes from redeploying the website.** The
      #42 `main` run redeployed because `.claude/commands/codex-brief.md` counted as
      an "unclassified build/deployment input". Treat `.claude/` (and root
      `CLAUDE.md`) as documentation in `documentation()` in
      `scripts/deployment-decisions.mjs`, add a case to
      `scripts/deployment-decisions.test.mjs`, and update the selection table in
      `docs/development-guide.md`. Verify:
      `node --test scripts/deployment-decisions.test.mjs`.
- [x] **H7 `[codex]` Post-A8 documentation cleanup.** `AGENTS.md` (~line 19) still
      says Called Together has no hosted environment until A8: point it to the Render
      demo and ADR 0003. In `docs/ai/hosted-demo-setup.md` part 3, offer the portal's
      "Add your client IPv4 address" as the simple firewall path beside `az`, pass
      `--email "..." --name "..."` directly instead of `Read-Host` variables (the
      prompt text is a question, not the value), and say `.env.demo` needs all
      `SQL_*` plus the Resend settings before bootstrap. Fix the pre-existing
      `0001?0007` in `docs/development-guide.md` (~line 379). Verify:
      `npm run format:check`.
- [x] **H8 `[owner]` Vercel GitHub app.** Done 2026-12-04: access removed. PRs show a queued `vercel` check suite.
      Remove the app's access to `ec76/starweave` in GitHub settings unless Vercel is
      used.
- [x] **H9 `[codex]` Don't deploy for local developer scripts.** The #54 `main`
      run deployed both apps for `scripts/local-runtime-permissions.mjs`, an
      "unclassified build/deployment input". Treat local-only operator scripts
      (`scripts/local-database.mjs`, `scripts/local-runtime-permissions.mjs` and
      their `*.test.mjs`) as non-deployable in `scripts/deployment-decisions.mjs`;
      keep root `package.json` and CI/packaging scripts as deploy triggers. Add cases
      to `scripts/deployment-decisions.test.mjs` and update the selection table in
      `docs/development-guide.md`. Verify: `node --test scripts/*.test.mjs`.
- [x] **H10 `[codex]` Explain what account actions do to sign-in.** Every
      successful account action except create (assign or revoke role, revoke
      sessions, enable, disable) deletes all of that account's sessions
      (`AuthManageAccount` in migration 0007; `database/admin-auth.md` "Role
      changes revoke affected sessions"), so an Administrator who changes their
      own roles is signed out without warning. In `AccountManagement`
      (`apps/called-together/app/admin/admin-views.tsx`, the per-account form) add
      helper text scoped to each action, and say "you" when the account is the
      signed-in Administrator's own (pass `session.userId` from
      `app/admin/accounts/page.tsx`). Assign/revoke role and revoke sessions: the
      account is signed out on every device and can sign in again straight away.
      Disable: signed out and cannot sign in until another Administrator
      re-enables it (SQL refuses to disable the last active Administrator).
      Enable: any existing sessions are cleared and the person signs in afresh.
      Show assigned roles with an Edit roles button. In the dialog, preselect
      the assigned roles, show one sign-out note, and save the selected set
      atomically. Reject stale edits and preserve the last active Administrator.
      Keep the design-system touch targets and typography. Cover the own-account
      dialog and disable warning, and update `admin-views.stories.tsx`.
      Verify with the repository validation and SQL migration checks.

- [x] **H11 `[claude]` #67 Caret characters in the demo admin name.** Guard
      merged (#73); stored name corrected on the demo by 0013 (#80, owner
      confirmed 2026-12-06). Closed 2026-12-07 as not reproduced: the
      documented `npm.cmd` command passes the name cleanly on PowerShell 5.1
      with npm 11.19.1, so the docs are unchanged.
- [x] **H12 `[claude]` #68 Admin header on small screens.** Done on
      `claude/admin-header-and-name`: one breadcrumb at every width (Called
      Together / Dashboard / page); below `md` an Account menu holds the name and
      Sign out; below `sm` only the page name sits beside Menu, and the drawer
      has a "Called Together home" link. Owner checks 320, 390 and 768px.
- [x] **H13 `[claude]` [#142](https://github.com/ec76/starweave/issues/142)
      Playwright smoke tests.** Root `@playwright/test` (Chromium). For `apps/web`
      and Pastoral Pointers: serve `out/`, visit every sitemap page at 390 and
      1280px, fail on console, page or hydration errors, check internal links;
      plus the Quote band and Watch "Show all". Runs in Validate and Deploy
      without counting as a deploy input (H6, H9). No screenshot diffs; Called
      Together later.
- [ ] **H14 `[claude]` [#153](https://github.com/ec76/starweave/issues/153)
      Called Together sitemap and robots.** `app/sitemap.ts` lists the home
      page and published articles (`listPublishedArticles`) per request, plus
      a site URL setting and `app/robots.ts` (disallow `/admin`, `/api`).
      Owner decides first whether the demo should be indexed. Precedes the
      Called Together Playwright suite.
- [ ] **H15 `[claude]` [#155](https://github.com/ec76/starweave/issues/155)
      Validate only what a PR changes.** Keep the required `Validate` job
      but skip steps: Turborepo `--affected` for lint, types, tests and
      builds; gate browser tests, Called Together packaging and Storybook on
      the affected packages; Prettier on changed files; root config runs
      everything; pushes to `main` stay full. Files:
      `.github/workflows/validate-deploy.yml`,
      `scripts/deployment-decisions.mjs` (+ test), `docs/development-guide.md`.

## Called Together editorial milestone ([#23](https://github.com/ec76/starweave/issues/23))

Decisions from the 2026-12-04 review are in the comments on #23 and #26–#30,
`apps/called-together/GLOSSARY.md` and
[app ADR 0001](../../apps/called-together/docs/adr/0001-tiptap-json-article-body.md).
Work in this order; one issue per branch.

- [x] **E1 `[claude]` #26 Review and approve author profiles.** Includes the
      self-approval fix in `domain/accounts.ts` (`requireIndependentApprover`) and
      `server/account-policy.test.ts`. Done on `claude/profile-approval` (migration
      0009, `/admin/reviews`); `10-profiles.sql` passed on a disposable database
      2026-12-04; concurrency probes 11–17 passed 2026-12-05.
- [x] **E1a `[claude]` Make saving and submitting an author profile obvious.**
      Done on `claude/profile-save-feedback` (`ProfileWorkspace`). Owner feedback 2026-12-05 on the demo: it wasn't clear the profile saved.
      Before this task, a save in `app/admin/profiles/profile-editor.tsx` only changed a small
      status line ("Profile saved. Revision retained.") and locked the form; the new
      revision was missing from the history until the "Continue editing" link
      reloaded the page, and `ReviewStatus` (passed `dirty || saved`) then said
      "Save your edits before submitting." with Submit disabled. Refresh the
      server data in place with `router.refresh()`; no full page reload and no
      manual reload link. `profiles/page.tsx` keys `ProfileEditor` by
      `latestRevisionId`, so the refresh remounts it and clears editor-local
      state: keep the success feedback outside the keyed editor (or carry it
      across the remount) so it survives. Acceptance, checked in a test. After Save,
      with no reload: an alert names the new revision and has focus, and the history
      lists it. If no other revision is awaiting review, "Submit revision N for
      review" is enabled; if one is (`openSubmissionId` set), the awaiting-review
      state stays visible and Submit stays blocked, as today. After Submit, with no
      reload: an alert confirms the submission and has focus, the review status shows
      it awaiting review, and Submit is gone. The reload/continue links are removed or
      reworded accordingly. Follow the design standards; update the editor test and
      stories. Depends on #64 (shared CSRF token, so save and submit never hit a stale
      token). Do before E3, which reuses this pattern for articles.
- [x] **E1b `[claude]` #69 One autosaved draft per profile; approved-only history.**
      Owner decisions 2026-12-05 are in #69 and also apply to articles (E2–E5).
      First app ADR 0002 (accepted; #74, with the glossary), superseding
      revision-per-save; then migration,
      autosave API, status UI and the history modal with "Copy into draft".
      Do before E2.
- [x] **E1c `[claude]` #70 Navigation attention markers.** #99: Profile reviews
      count for Approvers and an EditNote icon on Author profiles when the
      Writer's own draft has Changes requested; read per request by
      `server/admin/attention.ts`, required `attention` prop on `AdminShell`.
- [ ] **E1c-count `[either]` Cheaper attention lookups.** Each admin page makes 1–2
      extra procedure calls; the count reuses the full `review_list`. Add a
      `attention` action returning both values in one call (migration), and let
      `/admin/reviews` and `/admin/profiles` reuse data they already load. Files:
      `server/admin/attention.ts`, `server/profiles/repository.ts`, a new migration.
      Optional; not before articles need their own counts (E3–E5).
- [x] **E1d `[claude]` #71 Administrator author picker and Add author.** Design
      agreed 2026-12-06 (app ADR 0003, #82); spec #83, built as tickets in order:
      #84 picker with server search (#89, migration 0015), #85 unique Author
      names (#93, migration 0016), #86 Add author creates a Guest Author (#95,
      migration 0017, with an `author_added` Activity Event). All on the demo.
- [ ] **E1d-review `[codex]` Independent review of migrations 0016 and 0017.** Merged
      after Claude reviews only (owner low on Codex tokens). Read
      `apps/called-together/database/migrations/0016_unique_author_names.sql`,
      `0017_add_guest_author.sql` (only `add_author` and the Activity Event
      constraints differ from 0016) and the unique-names and Add author sections of
      `database/verification/profiles.integration.sql`; report findings as a GitHub
      issue. Optional; do before E2.
- [ ] **E1e `[claude]` #96 Switching profiles drops unsaved or refused edits.** The
      author picker and Add author navigate with `router.push`, remounting the
      editor. Owner triages first (flush, warn or both). Files:
      `app/admin/profiles/profile-workspace.tsx`, `use-autosave.ts`, `page.tsx`.
- [ ] **E1d-local `[owner]` Rebuild local `called_together`.** Its history records an
      early 0014 by mistake. 0016–0018 were applied in place (0 pending), so a
      rebuild is optional; drop the disposable `ct_*_migration_test` databases
      when convenient.
- [x] **E2a `[claude]` #27 slice 1: Article Draft schema and server operations.**
      Merged as #109 (`86edc06`): 0018, `dbo.ArticleOperation`, body validator,
      slugs, API. 0018 applied locally and on the demo, with the demo `EXECUTE` grant done.
      See `database/article-drafts.md` (Editor contract).
- [x] **E2b `[claude]` #27 slice 2: shared article renderer.**
      `app/articles/article-body.tsx` (`<ArticleBody body>`) parses the body
      itself and draws only the allowed elements; `parseArticleBody` now also
      returns the typed `document`. `server/public-articles.ts` parses stored
      bodies (fails closed). Not yet used by a page: E2c (preview) and E4 (public
      page) wire it in. `isArticleBody` is now used only by its own tests.
- [x] **E2c `[claude]` #27 slice 3: article list, editor and private preview.**
      `app/admin/articles/`: list and search, create dialog, Tiptap editor
      (`article-body-editor.tsx`, schema limited to the version 1 elements) and
      `[id]/preview`. Autosave is the generic `app/admin/use-autosave.ts`
      (`useDraftAutosave`); the profile hook wraps it. "Articles" nav for Writers.
      Stacked on E2b (#111). No Submit control until E3.
- [ ] **E2d `[either]` Article clean-ups found in #112 review.** Share one
      article layout between `app/articles/article-views.tsx` (`ArticlePreview`)
      and `app/admin/articles/draft-preview.tsx` (best done in E4); move
      `logProfileFailure` (`server/profiles/log.ts`) and `panelSx`
      (`app/admin/profiles/profile-revision.tsx`) to shared admin modules; delete
      the unused `isArticleBody` from `domain/editorial.ts` and its tests.
- [x] **E3 `[claude]` #28 Submit articles and request revisions.** Done in #114
      (0019 applied locally and on the demo 2026-12-09; Codex reviewed, findings
      fixed in `a0f176e`). Submitted Version, withdraw on edit, Request changes
      with feedback language, `/admin/article-reviews`.
- [ ] **E4 `[claude]` #29 Approve and immediately publish articles.** Atomic
      approval of the submitted snapshot and publication, full body on
      `/articles/[slug]`, sharing metadata. Self-approval counts submitter and
      draft contributors. From #114: allow only `submitted → approved` on a
      Submitted Version's Status (`ArticleRevisions_Submitted` trigger in 0019
      allows any); `ArticleReviewDecisions` already accepts `approved`; add the
      Approve control to `app/admin/article-reviews/article-review.tsx`.
- [ ] **E6 `[claude]` Rename "Revision" storage to "Version" (owner decision
      2026-12-09).** The glossary says Submitted Version / Approved Version; the
      database still says `ArticleRevisions`, `AuthorProfileRevisions`,
      `RevisionId`, `RevisionNumber`, `@ExpectedRevisionId`. New migration renaming
      tables, columns and procedure parameters for articles and profiles, plus
      `server/profiles/*`, `domain/profiles.ts` and `app/admin/profiles/*` names.
      Its own PR, after E4 (#29) to avoid conflicts; Codex reviews the SQL.
- [ ] **E5 `[codex]` #30 Revise published articles without changing live content.**
      Approved-versions history with Copy into draft. Claude reviews (SQL).

## Pastoral Pointers (`apps/heather-crews-ministry`)

Design agreed 2026-12-09 (PR #116). Vocabulary in
`apps/heather-crews-ministry/GLOSSARY.md`; content leads in
`docs/recording-candidates.md`; approved text in `docs/approved-copy.md`.

- [x] **P1 `[claude]` v1 spec and tickets.** Spec #117, tickets #118–#130;
      #118 scaffold and first Sermon merged in #131.
- [x] **P7 `[claude]` v1 tickets #119–#130.** Merged in #133 (2026-12-10);
      live on workers.dev.
- [ ] **P2 `[owner]` Confirm recording candidates.** Tick rows in
      `docs/recording-candidates.md`, starting with the Courthouse Road services
      marked unclear; ask Heather about "To Be Content" (2016) and her final Keene
      Sermon (June 2014); fill the Locations marked _?_.
- [ ] **P3 `[owner]` Photo originals.** Photos are in `content/photos/` (#126).
      Ask for originals of "Effective Communication" (IMG_3009) and the Keene 2014
      sermon photo, and confirm the Keene photo's JVL Expressions credit. The green
      "Heather HQ.jpg" headshot stays out until confirmed recent.
- [ ] **P4 `[either]` Find missing recordings.** Coleman/Santa Anna SDA (TX);
      Cultivate "interview 1" (WeCultivate.org, Vimeo); the Vimeo ID of the 2019
      "Building Bridges Back to God" Sermon in Spectrum's Monday Meditation; any
      recording of the 2021 NAD revitalization training. Update
      `docs/recording-candidates.md`.
- [x] **P5 `[owner]` Before launch: email alias.** Add `invite@pastoralpointers.com`
      as an alias of Heather's Google Workspace mailbox.
- [x] **P6 `[owner]` At launch: move DNS to Cloudflare.** Change the name servers
      at Squarespace Domains (registration stays there); copy the four MX
      records, SPF and the `google._domainkey` DKIM record exactly; send a test
      email afterwards.
- [ ] **P8 `[owner]` Content checks with Heather.** Draft Topics
      (`content/topics.json`, tags in `content/sermons/`, `content/presentations/`);
      Position years and conferences (`content/positions/`); "Pray the Scriptures"
      (`content/works/`) and its typos; titles of the two Newport News Sermons
      (dated 2022-05-21, 2025-11-29); the sermon start time of "Pray and Do Not Lose
      Heart" (`startSeconds`); which Courthouse Road recordings form Series; more
      places she has spoken; Yale SDA as a Position?
- [x] **P9 `[claude]` Connect pastoralpointers.com.** Done 2026-12-10: custom
      domains attached in the Cloudflare dashboard (see `docs/development-guide.md`).
- [x] **P10 `[either]` Next.js 16.5.1.** All three apps pin 16.5.1 on
      `codex/p10-next-16-5`. Full local validation passed.
- [x] **P11 `[either]` Drop the announcement Devotional.** Done 2026-12-17:
      file removed; `skippedVideoIds` in `operators/import-devotionals.ts` keeps a
      re-import from bringing it back.
- [ ] **P12 `[claude]` Rotating Quotes on the homepage.** Spec in [#140](https://github.com/ec76/starweave/issues/140);
      band live 2026-12-17 (#141) with 4 Quotes. Left: Heather's Sheet decisions
      (38 candidates), then approved Quotes in a content-only PR.
- [x] **P13 `[claude]` Four articles and article pages.** Merged in #145
      (2026-12-17): 20 Years In, Visitation, Preaching Online, Quitting; Work
      `summary`; photos in Work text; paper-sheet pages with Pull Quotes.
- [x] **P14 `[owner]` "Prayer and Fellowship on Zoom".** Merged in #149
      (2026-12-17): question 3 dropped, Zoom photo added; a lone landscape
      photo in a Work spans the column uncropped.
- [ ] **P15 `[owner]` Article checks with Heather.** In `content/works/`: the
      typo fixes listed in #145 and #149 ("organic" for "organize" is a guess),
      estimated dates (2019, 2020, 2022; the Zoom article's 2020-03 comes from
      its photo), the seven `summary` lines and the six Pull Quotes (`> >`
      lines); the "VL Expressions" credit in `content/photos/twenty-years-in.json`;
      that the people in `content/photos/zoom-hangout.jpg` are fine to show.
