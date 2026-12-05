# ADR 0002: One autosaved draft per author profile and article; approved versions as history

Status: Proposed (2026-12-05)

Supersedes the revision-per-save model from #26 (E1) and the `Revision` entry in
`GLOSSARY.md`. Amends the context of [ADR 0001](0001-tiptap-json-article-body.md)
(the body format itself is unchanged).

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
- **Submit.** Submitting sets the status to `submitted` and records a
  **Submission** holding the draft token at that moment. There is no Save button:
  the only button submits for review.
- **Withdrawal.** Any change to a `submitted` draft sets its status back to
  `editing` and records a **withdrawn** event on the open submission. That
  submission can no longer be decided.
- **Review.** An Approver decides an open submission only if the draft token still
  matches the one the submission recorded. **Changes requested** sets the draft
  status to `changes_requested` and keeps the feedback. The next edit sets it to
  `editing`.
- **Approval and publication.** Approval copies the draft into a new unchangeable
  **Approved Version**, makes that version public (publication at approval, as
  before), and sets the draft back to `editing` with the same content.
- **History.** The history shows Approved Versions only, newest first, in a dialog
  rather than on the page. The writer can **Copy into draft**, which replaces the
  draft's content with that version's content and sets the status to `editing`.
- **Activity.** Activity events record submitted, withdrawn, changes requested and
  approved, plus copy into draft, against the draft and, for approval, the Approved
  Version. Autosaves are not events.
- **Unchanged:** the self-approval rule (`requireIndependentApprover`), Approver and
  Writer roles, publication at the moment of approval, and the article body format
  (ADR 0001).

## Existing data

Nothing already stored is rewritten or deleted.

- **Author profiles (migrations 0008–0011):**
  - The latest revision's content becomes the draft.
  - Approved revisions become the Approved Versions, keeping their ids, so existing
    activity events still resolve.
  - An open submission becomes status `submitted`.
  - A latest decision of changes requested becomes `changes_requested`.
  - Other past revisions stay stored for audit but are not shown.
- **Articles:** `ArticleRevisions` rows that are or were published become Approved
  Versions. A draft is created from the latest revision. ADR 0001's rule still
  holds: Approved Versions are never rewritten in place.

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
  Revision** to **Published Version**.
  Tasks E2–E5 and issues #27–#30 are updated to this model before E2 starts.
