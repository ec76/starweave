# Handoff

Updated: 2026-12-04 by Codex (H9 implementation)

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
- The SQL firewall admits only Render's ranges (owner uses a temporary /32 rule).
  CI only sees that the Render deploy hook was accepted: check Render's dashboard.
- The old Azure subscription is disabled and is deleted on 2027-01-01 (ADR 0002).
- `.claude/**` and `CLAUDE.md` changes no longer deploy (H6, #52).
- Local runtime-permission check (A6, #54): `npm run db:runtime-permissions:called-together`
  provisions `ct_runtime_local` on Docker SQL and runs the owner template, status
  and denial probes as a real SQL login. Full run passed 2026-12-04. Outside Azure,
  server checks use the server catalog (owner) and `fn_my_permissions` (runtime),
  because `HAS_PERMS_BY_NAME` server checks return `NULL` on SQL Server 2025.
- The A6 `main` run deployed both apps (green) although no app code changed: root
  `scripts/*` count as build inputs (H9).
- Local scripts need `apps/called-together/.env.local` (sometimes parked as `.off`).
- Merged 2026-12-03/04: #44 A7, #45 npm range, #46 A8, #48 H7, #49–#50 briefs and
  A10, #51 H4, #52 H6, #53 handoff, #54 A6.

## In progress

H9 is implemented in [PR #58](https://github.com/ec76/starweave/pull/58) and awaits Claude review.

## Next

1. Owner: confirm Render built `66ebedc` (#52) in the dashboard; check the demo
   subscription's cost stays $0 after a few days; then H8 (Vercel app), H5, H3.
2. Claude: review H9's deployment selection change.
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
