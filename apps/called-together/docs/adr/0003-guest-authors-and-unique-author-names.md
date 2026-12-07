# ADR 0003: Guest authors without accounts; unique author names

Status: Accepted (2026-12-06; owner decisions in #71)

## Context

Administrators need to credit people who will never sign in, such as a guest
contributor. An **Author** has always been owned by the **Account** that created
it. Issue #71 adds an author picker and an **Add author** button for
Administrators. Picking by name raised the question of whether two authors may
share a name.

## Decision

- **Guest authors.** Add author creates a **Guest Author**: an author with no
  owning account (`Authors.ActorId` is null). Guests get no sign-in, invitation or
  email. Only **Administrators** who are also **Writers** can add or edit guests,
  the same rule that already lets them edit any profile. Guest profiles go through
  the normal draft and review flow, and the self-approval rule applies to whoever
  submitted or contributed to the draft. Converting a guest into an account-backed
  author is out of scope.
- **Who added a guest.** Adding a guest appends an `author_added` Activity Event
  naming the account that added it (owner decision on #95, 2026-12-07; the
  spec had none). A guest claims its name at once, so a mistaken guest can be
  traced to whoever added it.
- **Unique names.** An author's name, in its **Draft** or **Published Version**,
  must not match another author's Draft or Published name. Both names count
  because a rename leaves the old name public until it is approved. Matching
  ignores letter case and spacing, but accents still count. Add author, autosave,
  submit and approval enforce the rule, and an autosave with a taken name saves
  nothing until the name is changed.
- **Existing data.** The migration that adds the rule refuses to run if duplicate
  names exist. It never renames or deletes authors. Demo data is checked first,
  and any reset is a separate operator step.

## Consequences

The author list is expected to stay short, so the picker can identify an author
by name alone. Two real people with the same name are told apart by a middle
name or initial. If the publication ever grows to many authors, revisit this rule
rather than working around it.
