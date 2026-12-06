# Called Together

Called Together is a small-staff publication: staff write articles and author
profiles, others review them, and approved versions appear publicly.

## People and roles

**Account**:
A person's sign-in identity for the editorial workspace.
_Avoid_: User (in prose), login

**Administrator**:
A role that manages accounts and role assignments; on its own it grants no
writing or approval.
_Avoid_: Admin (as a role name), superuser

**Writer**:
A role that may create and edit their own articles and author profile;
an Administrator who is also a Writer may edit any of them.
_Avoid_: Editor, contributor

**Approver**:
A role that reviews submissions and records review decisions.
_Avoid_: Reviewer (as a role name), editor

**Invitation**:
An Administrator's offer of an account to a named person, accepted by completing
account setup.
_Avoid_: Signup, registration

## Content

**Author**:
The public identity an article is attributed to, owned by one account.
_Avoid_: Byline, user

**Author Profile**:
The public information about an author (name, biography, photo, affiliation).
_Avoid_: Bio, user profile

**Article**:
A piece of writing with a stable slug and language, with one draft and its
approved versions.
_Avoid_: Post, story

**Draft**:
The one editable working copy of an article or author profile. Autosave keeps it
current; it is never public. See [ADR 0002](docs/adr/0002-single-autosaved-draft.md).
_Avoid_: Revision, working version

**Draft Status**:
Where a draft stands: Editing, Submitted for review, or Changes requested.
Editing a submitted draft returns it to Editing.
_Avoid_: State, stage

**Autosave**:
Saving the draft automatically shortly after the writer stops typing. Autosaves
are not kept as history.
_Avoid_: Save (as a writer action)

**Approved Version**:
The unchangeable copy of the draft taken when it was submitted, once an Approver
approves it. Approved versions are the only history shown.
_Avoid_: Revision

## Workflow

**Submission**:
A writer's request for review of an unchangeable copy of the draft taken at
submit. Editing the draft withdraws it.
_Avoid_: Request, proposal

**Review Decision**:
An Approver's outcome for a submission: approved or changes requested,
with optional feedback.
_Avoid_: Verdict, sign-off

**Self-approval**:
Approving one's own article or author profile; allowed only for an
Administrator who also holds Writer and Approver, and always recorded.
_Avoid_: Auto-approval

**Publication**:
Making an approved version the public one; it happens at the moment of approval,
with no separate publish step.
_Avoid_: Deploy, release, go live

**Published Version**:
The approved version visitors currently see; it stays public while the draft is
edited, submitted or reviewed.
_Avoid_: Live version, current version

**Activity Event**:
An unchangeable record of who did what to which draft or approved version, and
when. Autosaves are not activity events.
_Avoid_: Audit log entry, history row

**Draft Contributor**:
An account whose autosave or Copy into draft changed a draft since its last
approval. Contributors count as authors for the self-approval rule.
_Avoid_: Editor (as a role), co-author
