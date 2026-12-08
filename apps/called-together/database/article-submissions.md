# Article Submissions (migration 0019, #28)

Writers submit an Article's Draft for review; Approvers read exactly what was
submitted and request changes with feedback (app ADR 0002, as author profiles
since 0012). Approval and publication arrive with #29. Terms follow
`apps/called-together/GLOSSARY.md`.

## Schema

- **Submitted Version:** Submit copies the Draft into an unchangeable
  Submitted Version. It is stored as a new `dbo.ArticleRevisions` row
  (`Status='submitted'`), now with its `Slug`; the storage names keep
  "Revision" until the rename that follows #28. The `ArticleRevisions_Submitted`
  trigger refuses any change to a Submitted Version's content (53320); only
  `Status` may change, at approval (#29 should limit it to `approved`).
- `dbo.ArticleSubmissions`: one row per Submission (each Submitted Version is
  submitted once).
- `dbo.ArticleSubmissionContributors`: the Draft Contributors copied at submit,
  for the Self-approval rule.
- `dbo.ArticleSubmissionWithdrawals`: a Submission withdrawn by an edit
  (`edited`; `copied` is for Copy into draft, #30).
- `dbo.ArticleReviewDecisions`: one decision per Submission. Feedback is
  required for `changes_requested`, with the language it is written in
  (`FeedbackLanguage`, English or Spanish, the Article's by default). `approved`
  is allowed by the schema for #29.
- `Articles.OpenSubmissionId`: the Submission awaiting review, or NULL.
- All four tables are append-only (`_Immutable` triggers, 53320).
- New Activity Event `article_withdrawn`. `article_submitted`,
  `changes_requested` and `article_withdrawn` name the Article and the Submitted
  Version, with the Submission as `CorrelationId`.
- The 0001 `ReviewDecisions` table is not used for articles.

## `dbo.ArticleOperation` (replaced in place; the EXECUTE grant is kept)

`create`, `read`, `autosave`, `search` and `submit` need the Writer role;
`review_list`, `review_read` and `request_changes` need the Approver role.

| Action            | Notes                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `submit`          | Owner or Administrator. The Draft token must match and nothing may be awaiting review (53309). Needs a title, summary, address and a body with text or an image (53300; an emptied editor's blank paragraph does not count); a Draft identical to the Published Version is refused (53300). Returns the Submission, its Submitted Version (`versionId`) and the new token. |
| `autosave`        | As in 0018, and an open Submission is withdrawn in the same transaction (record and `article_withdrawn` event). The result shape is unchanged.                                                                                                                                                                                                                             |
| `read`            | Adds `openSubmissionId` and, when changes were requested on the latest Submission, its feedback, language, reviewer and time. The feedback stays through edits until the writer submits again.                                                                                                                                                                             |
| `review_list`     | Every open Submission, oldest first, with the Submitted Version's title.                                                                                                                                                                                                                                                                                                   |
| `review_read`     | Four result sets: the Article; the open Submission's Submitted Version (none when nothing awaits review); its contributors; every Submission with its decision or withdrawal, newest first.                                                                                                                                                                                |
| `request_changes` | `@SubmissionId` and `@ExpectedRevisionId` must be the open Submission and its Submitted Version (53309), so an edit and a decision cannot both win. Feedback 1–4000 characters; `@FeedbackLanguage` `en` or `es` (53300). The owner, submitter or a contributor needs Administrator and Writer (53303); the decision records `SelfReview`.                                 |

A decision changes the Draft's Status, so its token changes: an editor open at
the time is asked to reload on its next save, as with profiles.

## Rollout

Apply 0019 before deploying the app that uses it. The new app on the old
database fails only submit and review actions, cleanly; the old app on the new
database keeps working (unchanged parameters and autosave result). No new grant
is needed.

## Disposable verification

`articles.integration.sql` (`30-articles.sql`) now also checks submissions
(53628–53647). After `31`–`33`, run the edit-versus-decision race: run
`34-article-race-prepare.sql` once, `35-article-race-capture.sql` in two
connections, then `36-article-race-edit.sql` in one and
`37-article-race-decide.sql` in the other together, and
`38-article-race-check.sql` in a capture connection. Exactly one wins; the other
gets 53309.
