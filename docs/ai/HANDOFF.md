# Handoff

Updated: 2026-12-04 by Claude Code (H2 triaged; H5, H8 done by owner)

## Current state

- Repository lives at `C:\dev\starweave`. The OneDrive copy is untouched until the
  owner retires it (TASKS H3).
- Shared AI context: `AGENTS.md` (source of truth), `CLAUDE.md`, `docs/ai/`
  (Codex briefs in `docs/ai/briefs/`), `docs/adr/` (0001 leave Azure, 0002 retire
  Azure hosting, 0003 hosted demo), `.claude/` settings, commands and formatter hook.
- `apps/web` deploys to Cloudflare: https://starweave-web.eric-crews.workers.dev.
- Called Together demo is live on Render: https://called-together-demo.onrender.com
  (ADR 0003), backed by an Azure SQL free-offer database (Central US) in a new
  pay-as-you-go subscription with a $1 budget alert. A green `main` run that
  selects Called Together calls the Render deploy hook (#46).
- Demo owner-verified 2026-12-04: migrations 0001–0008, `ct_runtime` permissions,
  health and articles APIs, bootstrap via Resend, sign-in, `/admin`, sign-out.
- SQL firewall admits only Render's ranges; CI only sees the deploy hook accepted.
- The old Azure subscription is disabled and is deleted on 2027-01-01 (ADR 0002).
- `.claude/**`, `CLAUDE.md` and the local developer scripts
  (`scripts/local-database.mjs`, `scripts/local-runtime-permissions.mjs` and tests)
  no longer deploy (H6 #52, H9 #58). The H9 merge itself redeployed both apps
  (selection logic changed); run green.
- Brief workflow (#57): `/codex-brief` prints the brief only; Codex saves it to
  `docs/ai/briefs/<id>.md` in its own PR. `/handoff` starts a fresh branch when
  the current one is merged. Codex and Claude shared one checkout this session:
  give Codex its own worktree (`git worktree add ../starweave-codex main`).
- Local runtime-permission check (A6, #54): `npm run db:runtime-permissions:called-together`
  (passed 2026-12-04). Local scripts need `apps/called-together/.env.local` (or `.off`).
- Merged 2026-12-03/04: #44 A7, #45 npm range, #46 A8, #48 H7, #49–#50 briefs and
  A10, #51 H4, #52 H6, #53 handoff, #54 A6, #55 handoff, #56 H9 brief, #57 brief
  workflow, #58 H9. Local `[gone]` branches deleted; merged branches deleted (H5).
- H2: no TODO/FIXME/HACK markers in tracked files or history; the OneDrive copy
  is the remaining place to check (H3).
- Stashes `stash@{0}` (password accounts) and `stash@{1}` (Entra foundation) are
  kept; decide whether to drop them before H3.

## In progress

None.

## Next

1. Owner: H3 (retire the OneDrive copy; grep it for TODO/FIXME/HACK first).
2. Then: review GitHub Issues for `ec76/starweave` and add new tasks here.

Owner-verified 2026-12-04: Render deployed `84bed47` (#58); demo subscription
cost $0; Vercel app access removed (H8);
merged local and remote branches deleted (H5).

## Owner prerequisites

| Prerequisite                                                                               | Needed by | Status                   |
| ------------------------------------------------------------------------------------------ | --------- | ------------------------ |
| Docker Desktop installed                                                                   | A3        | Done                     |
| GitHub secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit) and `CLOUDFLARE_ACCOUNT_ID`  | A5        | Done                     |
| Decision: replace or retire hosted Called Together                                         | A9, A10   | Done: retired (ADR 0002) |
| Azure pay-as-you-go subscription, SQL free offer, Render service, `RENDER_DEPLOY_HOOK_URL` | A7a, A8   | Done (ADR 0003)          |

Update the status here when a prerequisite is met; never record secret values.

## Owner checklists

- Azure cleanup (A10, gate met 2026-12-03): [`azure-cleanup-checklist.md`](azure-cleanup-checklist.md).
- Hosted demo operations: [`hosted-demo-setup.md`](hosted-demo-setup.md).
