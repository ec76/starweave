# ADR 0002: One autosaved draft per author profile and article; approved versions as history

Status: Accepted (2026-12-05; owner decisions in #69)

Supersedes the revision-per-save model from #26 (E1), the explicit-save and
no-autosave requirements of the
[editorial spec](../../../../docs/called-together-editorial-spec.md), and the
`Revision` entry in `GLOSSARY.md`. Amends the context of
[ADR 0001](0001-tiptap-json-article-body.md) (the body format itself is unchanged).

## Context

E1 (#26) gave author profiles a new unchangeable revision on every explicit Save,
listed every revision on the page, and let a writer submit any saved revision.
E1a (#66) made each save visible, but the owner's demo check on 2026-12-05 found
the model itself unclear: writers had to think about revisions, saves and
submissions as separate things, and the page listed every revision.

The owner decided (#69):

- one draft per author profile, edited with autosave;
- the draft has a status: **Editing**, **Submitted for review** or
  **Changes requested**;
- editing a submitted draft withdraws it from review, and it must be submitted again;
- approval makes the draft the public version, and a new draft starts from it;
- history shows approved versions only;
- articles (#27–#30, E2–E5) follow the same model.

## Decision

- **Draft.** Each author profile, and each article, has exactly one **Draft**: a
  mutable working copy with a **Draft Status** (`editing`, `submitted`,
  `changes_requested`) and a concurrency token (`rowversion`).
- **Autosave.** The editor saves the draft shortly after the writer stops typing
  (debounced) and on leaving the field. Each autosave sends the token it last saw. A
  stale token, such as from another tab, is refused, and the editor asks the writer
  to reload before typing more. Autosaves are not kept as history and do not create
  activity events.
- **Submit.** There is no Save button: the only button submits for review. Submit
  first waits for any pending autosave, then sends the token it last saw. In one
  transaction the server checks that token, copies the draft into an unchangeable
  **snapshot**, records a **Submission** of that snapshot, and sets the status to
  `submitted`. A stale token is refused like a stale autosave, so a submission
  always captures what the writer last saw.
- **Withdrawal.** Any change to a `submitted` draft sets its status back to
  `editing` and records a **withdrawn** event on the open submission. That
  submission can no longer be decided.
- **Review.** An Approver decides only the open submission, and sees its snapshot.
  Because every edit withdraws the open submission in the same transaction, an
  open submission always matches the draft. **Changes requested** sets the draft
  status to `changes_requested` and keeps the feedback. The next edit sets it to
  `editing`.
- **Approval and publication.** Approval makes the submitted snapshot the
  **Approved Version** and public (publication at approval, as before), and sets
  the draft back to `editing` with the same content.
- **History.** The history shows Approved Versions only, newest first, in a dialog
  rather than on the page: a scrollable list where the writer selects a version and
  views it read-only. From there, **Copy into draft** replaces the draft's content
  with that version's content and sets the status to `editing` (a withdrawal if
  the draft was submitted).
- **Editor status.** The top of the editor always shows the Draft Status, with
  the reviewer's feedback when changes were requested, and an autosave indicator:
  "Saving…", "Saved just now" (then the time) or an error with a retry. The
  status and indicator are announced politely to assistive technology.
- **Activity.** Activity events record submitted, withdrawn, changes requested and
  approved, plus copy into draft, against the draft and, for approval, the Approved
  Version. Autosaves are not events.
- **Authorship for self-approval.** The draft keeps its **contributors**: every
  account whose autosave or Copy into draft changed it since the last approval.
  The set is not a history of content; it only says who shaped the draft. Each
  submission records its submitter and a copy of the contributor set. An Approver
  is reviewing their own work, and needs the existing self-approval exception
  (Administrator who is also a Writer, always recorded), if they own the profile
  or article, submitted it, or are among the submission's contributors. So
  changing who submits, or who edited last, cannot remove anyone's authorship.
  Approval clears the set for the next round.
- **Unchanged:** the self-approval policy (`requireIndependentApprover`), Approver and
  Writer roles, publication at the moment of approval, and the article body format
  (ADR 0001).

## Existing data

Nothing already stored is rewritten or deleted.

- **Author profiles (migrations 0008–0011):**
  - The latest revision's content becomes the draft.
  - Approved revisions become the Approved Versions, keeping their ids, so existing
    activity events still resolve.
  - An open submission carries over as status `submitted` only if it targets the
    latest revision. Today a writer can save a newer revision while an older one
    awaits review. In that case the open submission is closed as **withdrawn**,
    with an activity event, keeping its audit record. The draft starts as
    `editing` and must be submitted again.
  - A carried submission needs no binding: its revision is the latest, which is
    exactly the new draft's content.
  - Contributors are the savers of the revisions after the last approved one, up
    to and including the latest. A carried submission keeps its original
    submitter and gets that set, so the self-approval check is unchanged for work
    already awaiting review.
  - `changes_requested` carries over only if that decision was on the latest
    revision; otherwise the draft starts as `editing`.
  - Other past revisions stay stored for audit but are not shown.
- **Articles:** `ArticleRevisions` rows that are or were published become Approved
  Versions. A draft is created from the latest revision, with the same rule for
  open submissions and changes requested. ADR 0001's rule still holds: Approved
  Versions are never rewritten in place.

## Amendment (2026-12-05, #69 implementation)

The first text had each submission record the draft's `rowversion`, and a review
compared it with the draft. Implementation instead snapshots the draft at submit
(above). The guarantee is the same, reviewers decide exactly what was submitted,
but the snapshot is also what approval publishes, so the public view, review
decisions and activity events keep pointing at unchangeable rows, and no token
needs storing or binding during migration.

## Considered options

- **Keep revision-per-save and add autosave as hidden revisions.** Full audit of
  every keystroke batch, but much more data, and it keeps the revision concept the
  owner found confusing. Rejected by the owner (#69).
- **Autosave to the browser only (local storage) and keep explicit saves.** No
  schema change, but drafts would not follow the writer across devices, and the
  server would still hold revisions.
- **Lock the draft while it is submitted.** Simpler review, but the owner wants
  editing to be possible at any time, withdrawing the submission.

## Consequences

- A schema migration for profiles, a later one for articles, and a new autosave
  endpoint with token checks. E1's per-save revision UI and tests are replaced.
- Reviewers always decide exactly what the writer submitted, because any edit
  withdraws the submission before a decision can be recorded.
- Intermediate wording between approvals is not kept. This is deliberate, and the
  activity log still shows when a draft was submitted, withdrawn or decided.
- `GLOSSARY.md` replaces **Revision** with **Draft**, **Draft Status** and
  **Approved Version**, redefines **Submission**, and renames **Published
  Revision** to **Published Version**. The editorial spec marks the requirements
  this ADR supersedes. Issue #26 (the superseded profile workflow), issues #27–#30
  and tasks E2–E5 are updated to this model before E2 starts.
