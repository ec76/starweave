<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

## Starweave repository conventions

Starweave ([ec76/starweave](https://github.com/ec76/starweave)) is a generic
monorepo for independent applications with their own pages and deployments.
Preserve workspace package names such as `@repo/ui` and the current `apps/web`
and `apps/storybook` paths unless a task explicitly changes them.
`apps/web` deploys its static export to Cloudflare (`apps/web/wrangler.jsonc`,
worker `starweave-web`). The Called Together demo runs on Render with the Azure
SQL free offer ([ADR 0003](docs/adr/0003-hosted-demo-on-render-and-azure-sql-free.md)).
The previous Azure hosting was retired ([ADR 0002](docs/adr/0002-retire-azure-hosting.md)).

- Run commands from the repository root using Node.js 24 and npm 11 (11.19.1 or later).
  Install fresh clones with `npm ci`; preserve version requirements and the lockfile.
- Website pages live in `apps/web/app`. Shared Material UI components live in
  their own directories under `packages/ui/src`, with colocated `*.stories.tsx`
  and `*.test.tsx` files. Use the existing theme and `renderWithProviders` helper.
- Use Prettier's root configuration and keep generated output untracked.
  Do not add tests solely for static text or test Material UI implementation details.
- Validate changes with `npm run format`, `npm run format:check`, `npm run lint`,
  `npm run check-types`, `npm test`, `npm run build:web`, and
  `npm run build-storybook`. Verify `apps/web/out/index.html` exists. After
  changing a static app, also run `npm run test:e2e` (Playwright, after its builds).
  For `apps/heather-crews-ministry`, also run `npm run build:heather-crews-ministry`
  and `npm run verify:heather-crews-ministry`.
  On PowerShell with script execution disabled, use `npm.cmd` instead of `npm`.
- Next.js uses static export and transpiles `@repo/ui`; preserve both settings.
  Report features requiring a server before changing application behavior.
- Use a feature branch and PR to `main`. The combined Validate and Deploy
  workflow validates PRs and deploys successful main builds using `web-static`.
  The runner builds; Cloudflare uploads the prebuilt export. Keep token values
  out of logs and source. Do not commit, push, or change hosting resources
  unless requested.

- Called Together visual work follows [the design standards](docs/called-together-design-system.md); keep brand tokens and content in apps/called-together.

## Architecture map

- `apps/web`: static-export test site. `apps/called-together`: Next.js standalone
  server; `app/` routes, `server/` server-only logic (SQL in `server/database.ts`),
  `domain/` pure logic, `operators/` CLIs (migrate, bootstrap), `database/migrations/`
  T-SQL. `apps/heather-crews-ministry`: Pastoral Pointers static export; `content/`
  JSON, `catalogue/` schema and queries, `app/` pages, `components/` UI, `seo/`
  metadata and sitemap, `photos/` sizes, `invite/` email helpers, `operators/` maintainer CLIs. `packages/ui`: shared MUI components. `scripts/`: packaging and CI deploy selection.
- Long-form reference: `docs/development-guide.md`. Read only the section you need.

## AI workflow (Claude Code and Codex)

- Both tools share this file. Start a session by reading `docs/ai/HANDOFF.md`;
  pick work from `docs/ai/TASKS.md` (tagged `[claude]`, `[codex]`, `[either]`).
- Branches: `claude/<topic>` or `codex/<topic>`, one task per branch, PR to `main`.
- End every session by updating `docs/ai/HANDOFF.md` (state, in progress, next, owner)
  and ticking finished tasks in `docs/ai/TASKS.md`.
- Record architecture decisions as ADRs in `docs/adr/` (see `docs/agents/domain.md`).
- Never paste secrets, `.env.local` contents or connection details into prompts, PRs or logs.

## Agent skills

Use Matt Pocock's skills (`mattpocock-skills`) whenever one fits the task, such as
`implement`, `tdd`, `pr`, `code-review` and `domain-modeling`; repo skills
(`handoff`, `next-task`, `codex-brief`, `process-pr-review`) keep their workflows.

### Issue tracker

Track issues and specs in GitHub Issues for `ec76/starweave`.
Read `docs/agents/issue-tracker.md` before tracker operations.

### Triage labels

Use the five default triage labels.
Read `docs/agents/triage-labels.md` before triaging issues.

### Domain docs

Use multi-context domain documentation.
Read `docs/agents/domain.md` before exploring domain concepts or decisions.
