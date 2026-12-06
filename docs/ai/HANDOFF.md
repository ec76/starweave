# Handoff

Updated: 2026-12-06 by Codex (Called Together glossary audit and corrections)

## Current state

- The Called Together glossary audit and corrections are complete on
  `codex/called-together-glossary`. The glossary describes the self-approval
  rule, activity events, and the planned Guest Author from #71. #71 still
  tracks implementation of the author picker and guest bylines.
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
- E1 (#26) merged as #63 on 2026-12-05: migrations 0009–0011 (profile
  submissions, review decisions, profile activity events, paged reviewed-profile
  index), review actions in `dbo.AuthorProfileOperation`, `/admin/reviews` for
  Approvers, self-approval rule (`reviewIndependence` /
  `requireIndependentApprover`). SQL fixture and concurrency probes passed on a
  disposable database; disposable databases dropped.
- Demo updated 2026-12-05 (owner): 0009–0011 applied, `ct_runtime` granted
  EXECUTE on `dbo.AuthorProfileOperation`, temporary firewall rule removed.
  Owner submitted and approved a profile on the demo.
- Account actions (role changes, revoke sessions, enable, disable) sign the
  account out by design; H10 adds the missing warning.
- Auto mode refuses some database writes (`db:migrate --apply`, `sa` with the
  root `.env`); the owner runs those with `!` when asked. Use Bash syntax with
  `!`; the owner's terminal is PowerShell.

## In progress

- Codex reviewed [PR #80](https://github.com/ec76/starweave/pull/80#issuecomment-7463503552)
  at `13d085b`. All 27 focused operator tests passed. The review calls for
  scoping migration 0013 to the affected Administrator and their history,
  preserving the actor timestamp, and verifying the signed-in demo header.
  H11 remains open for Claude and the owner. Claude fixed all three: 0013 now
  matches only the exact `^Eric^ Crews^` (binary) and corrects history rows only
  for the actors that carried it, leaves `UpdatedAt` alone, and the rollout adds
  the signed-in header check. Rerun on local Docker with targets and decoys.

- Codex reviewed [PR #76](https://github.com/ec76/starweave/pull/76#issuecomment-7451089388)
  at `e00fd7c`. All 33 focused tests passed. The review flags submit validation
  drift, rejected capitalization-only edits, premature withdrawal feedback,
  lock timeouts that force reload, and the outstanding #26–#30 and E2–E5 updates.
  Claude addressed all eight findings on the branch: submit validates the
  token-bound draft with the editor's rules, a stale submit gets the reload
  state, Draft Status is announced, `DraftSave`/`DraftSubmit` replace
  `DraftWrite`, the no-change check uses a binary collation, withdrawal shows
  as pending until the save is confirmed, lock timeouts are 53503/503 (Retry),
  and #27–#30 (comment on #26) plus TASKS E2–E5 follow ADR 0002. Fixture and
  probes rerun on local Docker.
- Codex re-reviewed `d0ccf61` in [PR #76](https://github.com/ec76/starweave/pull/76#issuecomment-7451207693).
  All 37 focused tests passed. All four spec findings are addressed. The review
  flags the remaining photo URL validation mismatch and the local migration
  checksum change. Claude fixed both: the submit rule now also requires a
  literal `https://` prefix, matching SQL (test added). Claude had hand-edited
  the local dev database's 0012 procedure and checksum, which
  `database/README.md` forbids. With the owner's approval, `called_together`
  was dropped and rebuilt with the normal runner (0001–0012) and a fresh local
  admin (`admin@example.invalid`, set up again through Mailpit). No other
  database ever had the earlier 0012, so no forward migration is needed.
- Codex re-reviewed `b88cc4f` in [PR #76](https://github.com/ec76/starweave/pull/76#issuecomment-7462911038).
  All 38 focused tests passed. No open Standards or Spec findings for the
  documented rollout. The database rebuild and migration status were reported
  by Claude.
- E1b (#69, Claude, `claude/profile-draft`): migration 0012 (draft, withdrawals,
  contributors, procedure actions `autosave`, `submit`, `copy_to_draft`; `save`
  removed), server and API, `use-autosave.ts`, editor with Draft Status and a
  single Submit button, approved-versions dialog with Copy into draft, review
  wording, activity types. App ADR 0002 amended: submit snapshots the draft
  instead of storing a token. Unit tests, lint, types and builds pass. SQL
  verified 2026-12-05 on local Docker (`ct_draft_migration_test`): migrations
  0001–0012, scripts 02–06, 09, `10-profiles.sql` and probes 11–22 pass. Both
  outcomes of the edit-versus-approval race were observed. A third database
  (`ct_legacy_migration_test`) had main's 0001–0011 plus the E1 fixture and
  four review states, then 0012. Every profile got a draft. Withdrawal,
  changes-requested and contributor carry-over matched ADR 0002, and the
  converted rows worked with the new procedure. Lock scripts 07/08 not rerun
  (unchanged). The owner tried the editor against local SQL (https dev server,
  bootstrapped local admin): autosave, submit, request changes, approve,
  approved versions with Copy into draft, and the two-tab conflict all work.
- Owner demo feedback 2026-12-05 after E1a (#66, merged): issues #67 (caret
  name), #68 (header), #69 (single autosaved draft, owner decisions; applies to
  articles too), #70 (nav markers), #71 (author picker; Add author creates a guest byline, no account).
  #72 (`claude/admin-header-and-name`) fixes #68 after Codex review: one
  breadcrumb at every width, an Account menu below `md`. #73
  (`claude/bootstrap-caret-guard`) guards #67, split out of #72.
- #64 merged 2026-12-05: one shared CSRF token per admin page. Fixes the
  intermittent "Invalid profile request" on save, submit and approve (two token
  fetches raced and replaced the cookie). Renewal timed from the request, a
  separate expiry timer, request timeout and retry.
- E1a (Claude, `claude/profile-save-feedback`): new client wrapper
  `app/admin/profiles/profile-workspace.tsx` calls `router.refresh()` after save
  or submit and shows a focused `ProfileNotice` that survives the editor's
  remount. The reload and continue links are replaced by "Discard unsaved edits".
  Unit tests and Storybook pass; not yet tried against a real Next server (local
  SQL or the demo). E3 reuses this pattern for articles.
- Codex reviewed E1a in [PR #66](https://github.com/ec76/starweave/pull/66#issuecomment-7442231261).
  All nine focused editor tests passed. The review found cases where a refreshed
  confirmation can name the wrong revision, stay pending, or disappear before focus.
  Claude fixed all three: the API now returns the saved `revisionId` and the
  `submissionId`; the notice names that revision, confirms a submission once
  it is in the history (even if already decided), and is cleared by edits only
  after it has been shown. Callbacks are required; tests share fixtures (13 pass).
  Still open: the design-system viewport, 200% text and keyboard checks.
- Codex re-reviewed `8008ec3` in [PR #66](https://github.com/ec76/starweave/pull/66#issuecomment-7442335208).
  All 13 focused editor tests passed. The individual fixes hold in those tests.
  The follow-up flags overlapping saves and submit confirmations, draft loss when
  a submit refresh brings in a newer revision, and stale copy after a fast decision.
  Claude fixed these by locking edits, Save and Submit from a successful write
  until its refreshed data confirms it. The submit confirmation now only records
  the submission. Buttons use the theme's 2.75rem minimum.

## Next

1. Owner: on the demo, check the header at 320, 390, 768 and 1440px, 200% text
   and keyboard (#72 and #73 merged 2026-12-05). Confirm and correct the stored
   name (#67); the PowerShell runbook update waits for its cause.
2. Owner: merge #75 (phone header without the page title). Codex reviewed it
   at `4d608eb` (10 shell tests passed); its one finding, a heading for the
   Author profiles error state, is fixed. #74 (app ADR 0002) merged 2026-12-05.
3. Owner: merge #76 (E1b; Codex has no open findings, CI green). Then deploy,
   apply 0012 on the demo right after the Render deploy (`hosted-demo-setup.md`)
   and repeat the editor walk-through there. Claude then ticks E1b in TASKS.
4. Codex: H10 (account-action sign-in warnings); `/codex-brief H10` for a prompt.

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
