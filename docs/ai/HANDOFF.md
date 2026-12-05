# Handoff

Updated: 2026-12-04 by Claude Code (E1 #26 profile review and approval)

## Current state

- Repository lives at `C:\dev\starweave`. OneDrive is uninstalled (H3); its old
  folder holds nothing missing here and can be deleted.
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
  no longer deploy (H6 #52, H9 #58). Render deployed `84bed47` (#58); cost $0.
- Brief workflow (#57): `/codex-brief` prints the brief only; Codex saves it to
  `docs/ai/briefs/<id>.md` in its own PR. `/handoff` starts a fresh branch when
  the current one is merged. Codex and Claude shared one checkout this session:
  give Codex its own worktree (`git worktree add ../starweave-codex main`).
- Local runtime-permission check (A6, #54): `npm run db:runtime-permissions:called-together`
  (passed 2026-12-04). Local scripts need `apps/called-together/.env.local` (or `.off`).
- Merged 2026-12-03/04: #44 A7, #45 npm range, #46 A8, #48 H7, #49–#50 briefs and
  A10, #51 H4, #52 H6, #53 handoff, #54 A6, #55 handoff, #56 H9 brief, #57 brief
  workflow, #58 H9. Owner 2026-12-04: merged branches deleted (H5), Vercel
  removed (H8). H2/H3: no TODO/FIXME/HACK in source here or in the OneDrive copy.
- #23 reviewed 2026-12-04: decisions on the issues, `GLOSSARY-MAP.md`, app ADR 0001.
  Matt Pocock's skills are plugins in Claude Code and Codex; stashes dropped.
- E1 (#26) on `claude/profile-approval`: migration 0009 (profile submissions and
  review decisions, profile activity events), review actions in
  `dbo.AuthorProfileOperation`, `/admin/reviews` for Approvers, self-approval rule
  in `requireIndependentApprover`. 0009 is applied to the owner's local
  `called_together`; `10-profiles.sql` passed on disposable `e1_migration_test`.

## In progress

- Draft PR for E1 (#26) awaiting review and merge.
- Codex reviewed PR #63 at `82a056f` (6 inline comments). Claude addressed them:
  design-standard headings, 12px panels and 44px links; shared
  `reviewIndependence` policy; migration 0010 lists recent decisions so Approvers
  can reopen completed reviews; a public-reader test for attribution after
  approval. Concurrency probes 11–17 passed on `e1_migration_test` (2026-12-05).
- Codex re-reviewed `f9adf1e` and found older reviews fell out of the latest-50
  list. Migration 0011 replaces it with a paged index of every reviewed profile
  (latest decision, 25 per page, Newer/Older links). 0011 is not yet applied or
  run against SQL: the owner applies it locally and re-runs the fixture.

## Next

1. Owner: apply 0011 locally and verify the paged index on a disposable
   database (commands in the E1 session), then mark #63 ready and merge.
2. Owner, after merge: on the Render demo, apply 0009–0011 (`db:migrate -- --apply`
   with the demo env file) and grant `ct_runtime` EXECUTE on
   `dbo.AuthorProfileOperation`. `password-runtime-permissions.sql` never granted it,
   so profile pages probably fail on the demo today.
3. Claude: E2 (#27) next; E3–E5 follow the review pattern set by E1.
4. Auto mode refuses `sa`/root `.env` database work and `db:migrate --apply`;
   the owner runs those with `!` (commands in the E1 session).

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
