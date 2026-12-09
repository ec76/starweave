# Article Drafts (migration 0018, #27)

Each Article has one autosaved **Draft** (app ADR 0002), as author profiles do since 0012. Terms follow `apps/called-together/GLOSSARY.md`.

## Schema

- `dbo.ArticleDrafts`: the Draft, one row per Article. Every field may be blank;
  Submit (#28) checks completeness. `RowVersion` is the autosave token.
- `dbo.ArticleDraftContributors`: who changed the Draft since its last approval
  (Self-approval rule, #29).
- `Articles.Slug` is now the **Published** slug only: NULL until first
  publication (`CK_Articles_PublishedSlug`), unique when set. The Draft's slug is
  `ArticleDrafts.Slug`.
- `dbo.ArticleSlugs` holds every Article's current slugs (Draft and Published),
  kept by the `ArticleDrafts_Slugs` and `Articles_Slugs` triggers. A slug another
  Article holds is refused with 53313. An Article's own Draft and Published slug
  may match. Former Slugs (#102) are not held here.
- `article_created` Activity Events name the Article but no revision.
- `ArticleRevisions` is unchanged and remains the store of Approved Versions.

Existing Articles each got a Draft from their latest revision (slug kept,
Changes requested carried over when that revision's latest decision asked for
changes; a revision awaiting review was not carried, as article submissions only
arrive in #28). Unpublished Articles lost their `Articles.Slug`, which moved to the
Draft.

## `dbo.ArticleOperation`

One procedure for every article action, with the same session, role and lock
checks as `dbo.AuthorProfileOperation`. Every action here needs the Writer role.
Migration 0019 adds submission and review actions: see
[article-submissions.md](article-submissions.md).

| Action     | Who                                                                           | Notes                                                                                                                                                                                  |
| ---------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create`   | Writer with a profile Draft (53312 otherwise); any Author needs Administrator | Language and Author are fixed from now on.                                                                                                                                             |
| `read`     | Owner (the Author's Account) or Administrator                                 | The Draft plus the Published slug, title and time.                                                                                                                                     |
| `autosave` | Owner or Administrator                                                        | Token must match (53309). `@SlugMode`: `keep`, `set` (`@Slug`) or `generate` (`@SlugCandidates`, a JSON array tried in order). A taken slug keeps the old one and returns `slugError`. |
| `search`   | Own Articles; Administrator sees all                                          | Matches Draft or Published title or slug, or the Author's Draft or approved name; 20 per page.                                                                                         |

### Editor contract (`POST /api/admin/articles`, `action=autosave`)

- **Every autosave sends the whole Draft.** Each field the form leaves out is
  saved as blank, so the editor never sends only the field that changed.
- **The first slug is the editor's to ask for.** The server does not generate a
  slug on its own: while the Draft has no slug, the editor sends
  `slugMode=generate` with each autosave that has a title, and Regenerate does
  the same. Without a title, `generate` keeps the slug and returns
  `slugError=untitled`.
- Generation tries the title, then title + Author name, then title + Author
  name + year, then that with `-2` to `-99`. When all are taken the slug is kept
  and `slugError=taken` is returned.
- Any edit returns a Changes requested Draft to Editing (app ADR 0002).
- Every action takes the `CalledTogether:accounts:administration` lock with
  profile edits and role changes, so saves queue behind each other briefly; a
  wait over 5 seconds returns 53503 (HTTP 503) and the editor retries.
- Only `dbo.ArticleOperation` creates Articles, always with a Draft and no
  Published slug; the schema does not enforce either.

Errors: 53300 invalid input, 53303 forbidden, 53309 conflict, 53312 no author
profile, 53313 slug taken (trigger backstop), 53503 busy.

## Owner step: runtime permission

`dbo.ArticleOperation` is a new procedure, so the runtime principal needs an
owner-reviewed object-level grant after 0018 is applied, locally and on the demo.
Grant nothing else: no table access, schema-wide execute or roles.

```sql
GRANT EXECUTE ON OBJECT::dbo.ArticleOperation TO [<runtime principal>];
```

## Disposable verification

`database/verification/articles.integration.sql` runs on a migrated
`*_migration_test` database with no Article Drafts, after
`profiles.integration.sql` or on its own. `npm run db:prepare-verification`
writes it as `30-articles.sql`, followed by the two-connection autosave race
`31-article-capture.sql`, `32-article-autosave.sql` (both connections) and
`33-article-check.sql`.
