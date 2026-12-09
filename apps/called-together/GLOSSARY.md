# Called Together

Called Together is a small-staff publication: staff write articles and author
profiles, others review them, and **Approved Versions** appear publicly.

## People and roles

**Account**:
A person's sign-in identity for the editorial workspace.
_Avoid_: User (in prose), login

**Administrator**:
A role that manages **Accounts** and role assignments; on its own it grants no
writing or approval.
_Avoid_: Admin (as a role name), superuser

**Writer**:
A role that may create and edit their own **Articles** and **Author Profile**;
an **Administrator** who is also a **Writer** may edit any of them.
_Avoid_: Editor, contributor

**Approver**:
A role that reviews **Submissions** and records **Review Decisions**.
_Avoid_: Reviewer (as a role name), editor

**Invitation**:
An **Administrator**'s offer of an **Account** to a named person, accepted by
completing account setup.
_Avoid_: Signup, registration

## Content

**Author**:
The public identity credited on an **Article**. An **Author** either has an
owning **Account** or is a **Guest Author**.
_Avoid_: User

**Guest Author**:
An **Author** with no owning **Account**, added and managed by **Administrators**
who are also **Writers**.
Guest authors are planned in [#71](https://github.com/ec76/starweave/issues/71);
see [ADR 0003](docs/adr/0003-guest-authors-and-unique-author-names.md).

**Author Profile**:
The public information about an **Author** (name, biography, photo, affiliation).
An **Author**'s name, in its **Draft** or **Published Version**, is used by no other
**Author**; names that differ only in letter case or spacing count as the same.
_Avoid_: Bio, user profile

**Article**:
A piece of writing with a stable slug and language, with one **Draft** and its
**Approved Versions**. Its language and its **Author** are chosen when it is created
and never change; a translation is a separate **Article**. The **Account** of its
**Author** owns it.
_Avoid_: Post, story

**Slug**:
The web address of an **Article**. It is part of the **Draft**, so a change reaches
visitors only through **Publication**. No two **Articles** use the same slug in their
**Draft** or **Published Version**.
_Avoid_: URL, permalink, path

**Former Slug**:
A slug an **Article**'s **Published Version** used before an approved slug change.
Visitors to it are redirected to the current slug. It is not reserved: when another
**Article** publishes on it, the redirect ends. A slug that was only ever in a
**Draft** never becomes a **Former Slug**.
_Avoid_: Old URL, alias

**Draft**:
The one editable working copy of an **Article** or **Author Profile**. **Autosave** keeps it
current; it is never public. See [ADR 0002](docs/adr/0002-single-autosaved-draft.md).
_Avoid_: Revision, working version

**Draft Status**:
Where a **Draft** stands: Editing, Submitted for review, or Changes requested.
Editing a submitted **Draft** returns it to Editing.
_Avoid_: State, stage

**Autosave**:
Automatically saving edits to the **Draft**. Autosaves are not kept as history.
_Avoid_: Save (as a writer action)

**Submitted Version**:
The unchangeable copy of the **Draft** captured when a writer submits it: what
the **Approver** reads and decides on. Shown by when it was submitted, not by
number. The database still stores it in `ArticleRevisions` and
`AuthorProfileRevisions` until those are renamed.
_Avoid_: Revision, snapshot

**Approved Version**:
A **Submitted Version** once an **Approver** approves it. **Approved Versions**
are the only history shown to visitors.
_Avoid_: Revision

## Workflow

**Submission**:
A request for review of an unchangeable copy of the **Draft** at the time it was
submitted. Editing the **Draft** withdraws the **Submission**.
_Avoid_: Request, proposal

**Review Decision**:
An **Approver**'s outcome for a **Submission**: approved or changes requested,
with optional feedback.
_Avoid_: Verdict, sign-off

**Self-approval**:
Approving a **Submission** when the **Approver** owns the **Article** or
**Author Profile**, submitted it, or was a **Draft Contributor** to the submitted
copy. Only an **Administrator** with both **Writer** and **Approver** roles can
self-approve, and each instance is recorded.
_Avoid_: Auto-approval

**Publication**:
Making an **Approved Version** the public one; it happens at the moment of approval,
with no separate publish step. An **Article** can be approved only when its
**Author**, including a **Guest Author**, has a **Published Version** of their
**Author Profile**.
_Avoid_: Deploy, release, go live

**Published Version**:
The **Approved Version** visitors currently see; it stays public while the **Draft** is
edited, submitted or reviewed.
_Avoid_: Live version, current version

**Activity Event**:
An unchangeable record of who submitted a **Draft**, withdrew a **Submission**,
made a **Review Decision**, or copied an **Approved Version** into the **Draft**,
and when. **Autosaves** are not **Activity Events**.
_Avoid_: Audit log entry, history row

**Draft Contributor**:
An **Account** whose **Autosave** or use of Copy into draft changed the **Draft**
since its last approval. Contributors to the submitted copy are subject to the
**Self-approval** rule.
_Avoid_: Editor (as a role), co-author
