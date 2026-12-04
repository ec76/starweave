# Handoff

Updated: 2026-12-04 by Claude Code (A6 review fix)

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
- Owner-verified 2026-12-04: migrations 0001–0008 applied; `ct_runtime` permissions
  applied and status-checked; `/api/health` and `/api/articles` (empty list) work;
  administrator bootstrapped via Resend; setup code, password sign-in, `/admin` and
  sign-out all work. Render sign-in flags are on.
- The SQL firewall admits only Render's Virginia ranges. Owner operators use a
  temporary /32 rule, deleted after use (done).
- After every Render deploy-hook run, check the Render dashboard: CI only sees that
  the hook was accepted, not whether Render's build succeeded.
- The old Azure subscription is disabled and is deleted on 2027-01-01 (ADR 0002).
- `.claude/**` and `CLAUDE.md` changes no longer deploy (H6, #52). The #52 `main`
  run deployed both apps once (selection script changed) and both checks passed.
- Merged 2026-12-03/04: #44 A7, #45 npm range, #46 A8, #48 H7, #49–#50 briefs and
  A10, #51 H4, #52 H6.

## In progress

- A6 (#54): Claude reviewed it and fixed two server-level checks that return
  `NULL` on SQL Server 2025. The owner template now checks the runtime login in
  the server catalog instead of under `EXECUTE AS USER`. The status script drops
  `HAS_PERMS_BY_NAME(..., 'SERVER', 'CONTROL SERVER')` and relies on
  `fn_my_permissions`. A full local run passed on 2026-12-04 (preflight, apply,
  status, all probes; final transaction count/state 0/0). Ready to merge.

## Next

1. Owner: confirm Render built `66ebedc` (#52) in the dashboard; check the demo
   subscription's cost stays $0 after a few days; then H8 (Vercel app), H5, H3.
2. Owner: merge A6 (#54). In Git Bash, Docker's CLI may need
   `/c/Program Files/Docker/Docker/resources/bin` on `PATH`.
3. Either: H2 (triage TODO/FIXME/HACK comments into GitHub Issues).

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
