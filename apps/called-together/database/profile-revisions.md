# Author profile revisions and drafts

Issue #25 adds migration `0008`; applied migrations remain unchanged. Accounts
and editorial actors retain their existing binding. `Authors` is the stable
ownership/slug record; public display names never change the account name or
credentials. A Writer creates a profile through `/admin/profiles`. The server
uses the authenticated session, never form-supplied actor or ownership fields.
Administrator plus Writer may select another profile with the author picker.
Migration `0015` (#84) adds a `search` action: a
case-insensitive "contains" match on each Author's current Draft name (or the
Published name when the Draft name is blank; never the stale `Authors` copy), 20 per
page in name order, with Guest and own-profile flags and a `hasMore` column on
every row saying whether another page exists (one result set, so fixtures can
capture it with `INSERT … EXEC`). Only Administrator plus Writer may search.
The admin profiles API serves it as `GET /api/admin/profiles?q=&page=`.
The app no longer calls the unpaged `list` action. `0015` kept it for the
rollout, and `0016` removes it. The app sends `@Query` only for `search`, so other
profile operations also work against a database without `0015`.

`dbo.AuthorProfileOperation` rechecks activated, verified, invited, enabled
accounts, session expiry, Writer and ownership under the account administration
lock. Administrator alone has no access. Reads and history use the same gate.
Every Save appends an immutable `AuthorProfileRevisions` content snapshot with
the saving actor, their name at save time and SQL UTC timestamp. This snapshot is
also the record of the save action; failed operations leave no snapshot. The
latest revision ID is the concurrency token, including the initial null token.
An old token fails with conflict rather than overwriting history. Concurrent
creation with a null profile ID resolves existing ownership before comparing
the token. Existing legacy author records without revisions can be explicitly
saved by their owner or an Administrator with Writer.

`ApprovedProfileRevisionId` is separate from the latest saved revision. #25
provided no approval endpoint or public directory; #26 adds review (below). The public article
view reads only the selected approved snapshot. The migration retains attribution
already exposed by an approved, unarchived publication as a clearly labelled
legacy snapshot; it does not invent a saving actor or approve other legacy
profiles. Other legacy content is retained as a private initial snapshot so its
owner can inspect and edit it without reconstructing their profile. Direct
changes to old `Authors` content columns cannot change anonymous
attribution. Future approval work must update the approved pointer through its
own authorized, audited transaction. Until then new profiles remain private.

## Review and approval (#26, migration 0009)

A Writer submits the exact latest saved revision (its ID is the concurrency
token). `AuthorProfileSubmissions` records the revision, submitter and time;
`Authors.OpenProfileSubmissionId` names the one submission awaiting review. The
writer may keep saving while it waits, but cannot submit again until an Approver
decides. A revision is submitted at most once, so resubmission after feedback
requires a new save.

Approvers find pending profiles at `/admin/reviews`, which also lists every
reviewed profile with its latest decision, newest first, 25 per page (migrations
0010 and 0011), so completed reviews and their history can always be reopened. Approvers either request changes
(feedback required) or approve (feedback optional). `AuthorProfileReviewDecisions`
records the decision, feedback, reviewer and time. The decision names both the
submission and the inspected revision; a decided, replaced or mismatched
submission fails with 53309. Approval is publication: in the same transaction it
sets `ApprovedProfileRevisionId`, closes the submission and appends a
`profile_approved` activity event. It never selects a revision older than the
current public one. A failure rolls back all three.

Self-approval: when the Approver owns the profile or created the submitted
revision, both decisions require Administrator, Writer and Approver (SQL 53303
otherwise; `requireIndependentApprover` in `domain/accounts.ts` applies the same
rule before the call). The decision row records `SelfReview`, and a self-approval
event carries `Reason='self_approval'`. Administrator alone grants nothing.

Saves, submissions and decisions append `profile_saved`, `profile_submitted`,
`profile_changes_requested` and `profile_approved` events, with `AuthorId` and
`ProfileRevisionId`. Submissions and decisions are immutable (53320). The
migrations alter `AuthorProfileOperation` and `AuthListActivity` in place, so the
existing `EXECUTE` grants still apply and no new grant is needed.

Runtime access requires an owner-reviewed object-level `EXECUTE` grant on
`dbo.AuthorProfileOperation` to the existing runtime principal, using the same
deployment permission process as account procedures. Do not grant direct table
reads/writes on `Authors` or `AuthorProfileRevisions`, schema-wide execute, or
database roles. No runtime permission or Azure changes are made by this work.
The existing public `SELECT dbo.PublicArticles` grant continues through ownership
chaining. Existing password-only permission scripts describe their older baseline;
do not replay them as a profile permission migration.

## One autosaved draft (#69, migration 0012)

[App ADR 0002](../docs/adr/0002-single-autosaved-draft.md) replaces revision-per-save.
Sections above describe 0008–0011; where they differ, this section wins.

- `AuthorProfileDrafts` holds each profile's one mutable draft: content, `Status`
  (`editing`, `submitted`, `changes_requested`) and a `rowversion` token. Autosave
  (`@Action='autosave'`) and Copy into draft (`copy_to_draft`) send the token they
  last saw (`@ExpectedRowVersion`, null only for a first save); a stale token fails
  with 53309 and changes nothing. Autosaves create no revision and no event. Blank
  fields are stored as NULL. `save` now fails with 53300 so old pages reload.
- Submit (`submit`) checks the token, validates the content, refuses a draft that
  matches the public version (53300; compared with a binary collation, so a
  capitalization fix counts as a change), and appends an immutable snapshot to
  `AuthorProfileRevisions` (`Source='save'`). The submission points at that
  snapshot, so reviewers decide exactly what was submitted, and approval
  publishes it. An approved snapshot is an **Approved Version**.
- Any autosave or copy while a submission is open withdraws it in the same
  transaction: `AuthorProfileSubmissionWithdrawals` (immutable) records who and
  why, a `profile_withdrawn` event names the withdrawn snapshot, and the
  submission can no longer be decided (53309).
- The server applies the editor's full submit rules (HTTPS photo URL without
  credentials, alt text) to the stored draft whose token it submits, so SQL
  snapshots exactly the content that was validated.
- When the shared account lock is not granted within 5 seconds the procedure
  fails with 53503 (HTTP 503). That is temporary, so the editor offers Retry
  rather than Reload.
- `AuthorProfileDraftContributors` lists every account that changed the draft
  since the last approval; submit copies it to `AuthorProfileSubmissionContributors`
  (immutable). Self-approval now means owner, submitter or contributor. Approval
  clears the draft's set.
- `copy_to_draft` accepts only an approved (or legacy published) version of the
  same profile and appends `profile_copied_to_draft`.
- Migration: each draft starts from the latest revision. An open submission of
  that revision stays open (status `submitted`); an open submission of an older
  revision is withdrawn (`Reason='migration'`, system `profile_withdrawn` event
  with `Reason='cutover'`). `changes_requested` carries over only if that
  decision was on the latest revision. Contributors are the savers of revisions
  after the approved one. Nothing stored is rewritten or deleted.
- The procedure is replaced with `CREATE OR ALTER`, so the existing `EXECUTE`
  grant still applies; the new tables need no grant.

## Disposable verification

Use the existing `db:prepare-verification` command and two explicitly selected
empty `_migration_test` databases described in `verification/README.md`. It also
prepares `10-profiles.sql`. Run that script **after** `09-final.sql` only in the
dedicated normal target. It checks first autosave, trimmed and blank fields,
stale tokens, all eight role combinations, ownership, contributors, draft
privacy, failure rollback, submit snapshots, nothing-to-submit, the review loop
(submit, request changes, edit, resubmit), withdrawal by edit, Copy into draft,
self-approval as owner, submitter and contributor, atomic approval and live
role/disable/session rechecks. Unlike scripts 01–09, script 10 deliberately
commits fictional fixtures so denied procedures can roll back independently;
it requires empty stores and leaves fixtures for inspection. It cannot be rerun
in that populated target. There are no real credentials or deliverable addresses.

Concurrency probes use two connections to that same disposable target; temp
tables keep each connection's captured values.

- **Autosave:** run `11-profile-capture.sql` in **both**, then
  `12-profile-autosave.sql` in both at once: exactly one succeeds and the other
  reports SQL 53309. `13-profile-check.sql` confirms one write and no revision.
- **Approval:** run `14-approval-prepare.sql` once (it autosaves and submits),
  `15-approval-capture.sql` in both, then `16-approval-approve.sql` in both at
  once: one succeeds, the other reports 53309. `17-approval-check.sql` must show
  one decision, one `profile_approved` event and the submitted snapshot public.
- **Edit versus approval:** run `18-race-prepare.sql` once, `19-race-capture.sql`
  in both, then `20-race-edit.sql` in one and `21-race-approve.sql` in the other
  at once. Exactly one wins; `22-race-check.sql` confirms either a decision or a
  withdrawal, never both, and no open submission. Steps 18–22 can be repeated
  with fresh connections (each prepare saves a unique name), so both outcomes
  can be observed.

Never use these probes on a live database.

## Verification completed November 17, 2026

Resumed at check 05 on `sql-called-together-dev-ec76.database.windows.net`,
using the existing Azure CLI developer user. Exact targets were
`ct_editorial_migration_test` and `ct_bootstrap_migration_test`. Before execution,
the main target had versions 1–8 matching all source filenames/checksums, no
rollback probes and zero open transactions; bootstrap had no user objects.

Checks 05 and 06 each passed twice, requiring public error 51998 and the exact
synthetic migration diagnostic with original error 52050. Check 07 held the
session lock; the competing CLI apply exited 1 with SQL 51000. Check 08 released
that lock with unchanged history. Unlocked CLI apply and status each exited 0,
with zero pending migrations. Check 09 passed before fixture creation.

Check 10 passed persistence, authorization, role matrix, immutability, rollback
and public projection assertions. Both connections captured the same head and
four retained revisions in check 11. Concurrent check 12 saves produced one
success and one exact SQL 53309 stale-save rejection. Check 13 in both sessions
confirmed five revisions and the same new head. Final inspection confirmed
unchanged migration history including timestamps, no rollback probe residue,
zero open transactions and an empty bootstrap database. Fictional fixtures were
retained. No migrations were newly applied, and no databases were reset or dropped.

## Caret name correction (#67, migration 0013)

A one-time data correction. The demo Administrator's display name was stored
with cmd.exe escape carets; bootstrap now refuses carets. 0013 changes only the
exact value `^Eric^ Crews^` (binary comparison) to `Eric Crews`: on
`AuthUsers.name` and `EditorialActors.DisplayName`, then on the history name
copies (`AuthorProfileRevisions.SavedByName`,
`AuthorProfileSubmissions.SubmittedByName`,
`AuthorProfileReviewDecisions.ReviewerName`) only where the recorded actor ID is
one of those corrected actors. Other names, including other names with carets,
are untouched. The history tables' immutability triggers are disabled only around
those updates, inside the migration transaction, and re-enabled before it
commits. No other column changes, and the migration is a no-op where the value
does not occur.

Verified on local Docker with targets and decoys: the target accounts, actors and
their saved versions, submissions and decisions were corrected; accounts named
`^` and another actor's history rows with the same text were unchanged; all
immutability triggers were enabled afterwards and a history update still failed
with 53320. The runner applied 0001–0013 to a fresh database with 0 pending.
Rollout: apply on the demo, confirm `db:status` reports 0 pending, then sign in
and check the header and review history show `Eric Crews`.

## Unique Author names (#85, migration 0016)

App ADR 0003: an Author's Draft name and Published name must not match another
Author's Draft or Published name. An Author's own two names may match, and a
pending rename keeps the old Published name reserved until approval. Names
match after `dbo.AuthorNameKey`:

- tabs, line breaks and no-break spaces become spaces;
- runs of spaces become one, and leading and trailing spaces are dropped;
- comparison ignores case but not accents (`Latin1_General_100_CI_AS`), so
  "José" and "Jose" are different names. The collation also ignores
  full-width versus half-width forms and kana type. Other Unicode spaces (such
  as a thin space) are not treated as spaces.

`dbo.AuthorNames` holds each Author's current keys and gives each key one
owner (its primary key). The `AuthorProfileDrafts_Names` and `Authors_Names`
triggers keep it in step in the same transaction as every draft write and
approval. They raise SQL 53310 when a name is taken, and the transaction
rolls back:

- an autosave saves nothing, including the other fields;
- the draft token is unchanged;
- no open submission is withdrawn.

Submit and approve re-check the name with the same error. The repository maps
53310 to one field error on Name: "Another author already uses this name.",
the same for every role. The editor shows it on the field, the autosave
indicator shows "Not saved", and the next edit sends everything again; leaving
a field without changing it does not resend the refused name. Copy into draft
may replace refused edits. Names are deleted with their Author
(`ON DELETE CASCADE`).
`Authors.DisplayName` is set at creation and never read; it is not a name.

`dbo.RebuildAuthorNames` fills the table. If names already clash it stops with
SQL 53311 listing each clashing name with its Author ids, and the migration
rolls back without renaming or deleting anything. The migration CLI prints that
list (redacted, on one line, capped at 1,000 characters); it hides every other
SQL message.

Before applying 0016 to a database with data, run the read-only
[`verification/duplicate-author-names.sql`](verification/duplicate-author-names.sql).
If it lists anything, ask the owner before renaming Authors or resetting demo data,
as a separate step.

Verified on local Docker (2026-12-07):

- migrations 0001–0016 and `10-profiles.sql` passed on a fresh disposable database;
- the fixture fails with 53473 when the draft trigger is disabled;
- a 0015 database seeded with "Jane Doe", " jane doe" and "Jané Doe" refused
  0016, listing only the first two. It stayed at 0015.

## Add author: Guest Authors (#86, migration 0017)

App ADR 0003: a Guest Author is an Author with no owning Account
(`Authors.ActorId` is null). It gets no sign-in, Invitation or email. The
`add_author` action of `dbo.AuthorProfileOperation` takes `@DisplayName` and:

- requires Administrator and Writer (53303 otherwise), as the service does;
- refuses a blank name (53300; tabs and line breaks count as spaces) and a
  taken name (53310 from the 0016 name trigger), creating nothing;
- creates the Author with a GUID slug, and a Draft in Editing holding the
  trimmed name;
- records the creator as a Draft Contributor, so the Self-approval rule covers
  them;
- appends an `author_added` Activity Event naming the acting account and the
  Author, with no profile revision (0017 widens the event constraints for it);
- returns the new id. It creates no revision or Submission.

The service also refuses a blank name ("Enter the author's name."), tabs, line
breaks and other control characters, all on the Name field. The profiles page
shows Add author beside the author picker; the dialog keeps a refused name with
the error under it, and after creation it opens `?profile=<id>`. From then on
the guest's profile is autosaved, submitted and reviewed like any other; for a
guest, the owner part of the Self-approval check is empty.

Verified on local Docker (2026-12-07):

- migrations 0001–0017 and `10-profiles.sql` passed on a fresh disposable
  database;
- the same fixture fails at its first `add_author` call on a database
  migrated only to 0016.
