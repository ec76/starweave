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
A piece of writing with a stable slug and language, whose content lives in revisions.
_Avoid_: Post, story

**Revision**:
An unchangeable snapshot of an article or author profile, created by each Save.
_Avoid_: Draft (as a noun for a version), version, autosave

## Workflow

**Submission**:
A writer's request for review of one specific revision.
_Avoid_: Request, proposal

**Review Decision**:
An Approver's outcome for a submitted revision: approved or changes requested,
with optional feedback.
_Avoid_: Verdict, sign-off

**Self-approval**:
Approving a revision of one's own article or author profile; allowed only for an
Administrator who also holds Writer and Approver, and always recorded.
_Avoid_: Auto-approval

**Publication**:
Making an approved revision the public one; it happens at the moment of approval,
with no separate publish step.
_Avoid_: Deploy, release, go live

**Published Revision**:
The approved revision visitors currently see; it stays public while newer
revisions are saved, submitted or reviewed.
_Avoid_: Live version, current version

**Activity Event**:
An unchangeable record of who did what to which revision, and when.
_Avoid_: Audit log entry, history row
