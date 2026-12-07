---
name: process-pr-review
description: Process review feedback on a starweave pull request. Use when a PR has been reviewed (by Codex, the owner or anyone), or a review summary is pasted.
---

Work through every review finding on one PR: verify it, fix or decline it, prove the fix, and answer the reviewer.

The PR is the one named, else the current branch's (`gh pr view --json number`).

## 1. Collect every finding

Reviews arrive in three places, and a pasted summary is only partial. Read all three:

```sh
gh pr view <n> --json reviews --jq '.reviews[] | "\(.author.login) \(.state): \(.body)"'
gh pr view <n> --json comments --jq '.comments[] | "\(.author.login): \(.body)"'   # Codex posts here
gh api repos/ec76/starweave/pulls/<n>/comments --jq '.[] | "\(.id) \(.path):\(.line // .original_line)\n\(.body)\n---"'
```

Done when every finding is in one numbered list with its source (review, conversation comment, or inline thread id), severity and file.

## 2. Verify and decide

Check each claim against the code at the PR's head, not the reviewer's word. Give each finding one verdict:

- **Fix**: the claim holds.
- **Decline**: it doesn't hold, or it conflicts with the ticket, an ADR or `AGENTS.md`. Write the reason, quoting the ticket or rule.
- **Ask the owner**: it's a product or scope decision (spec wording, rollout timing, data on the demo).

Done when every finding has a verdict. Ask the owner about all the "ask" items together, in one message, before starting fixes they affect.

## 3. Fix, test-first

Run the `tdd` skill. Take one finding at a time: write a test at the highest seam that sees the behaviour, watch it go **red**, then fix until it's green. Findings that only change visuals or config (touch targets, keys, docs) need no new test.

- A finding that touches SQL, a migration or the database fixtures follows [sql-fixture.md](sql-fixture.md).
- A migration may be edited only while it is unapplied everywhere shared. Once it's applied on the demo, fix forward with a new migration.
- If the fix changes how code and migration roll out, re-check both orders: new app on the old database, and old app on the new database.

Done when every Fix finding is green (or has a stated reason for no test) and the validation commands in `AGENTS.md` all pass.

## 4. Commit and push

Codex shares this checkout. Stage the files you changed by name, and leave other uncommitted edits (often `docs/ai/HANDOFF.md`) out. Commit with one bullet per finding addressed, end with the attribution line, and push.

## 5. Answer the reviewer

Write replies only after the push, and copy each SHA from `git log --oneline -n <count>` output in this step. A SHA typed from memory or written before the commit existed will be wrong. If a posted reply names the wrong commit, correct it in place with `gh api -X PATCH repos/ec76/starweave/issues/comments/<id> -F body=@<file>`.

- **Inline thread:** reply in the thread with `gh api repos/ec76/starweave/pulls/<n>/comments/<id>/replies -f body=...`.
- **Review or conversation comment:** post one `gh pr comment <n> --body-file <file>` that takes each finding in order: "fixed in `<sha>`" plus the test that proves it, or the decline reason.
- If the fixes change the PR's rollout or risk, update its **Merge Danger** section with `gh pr edit <n> --body-file`.

Done when every finding from step 1 has a public answer.

## 6. Report

Tell the owner what was fixed, what was declined and why, what still needs their decision, the CI status (`gh pr checks <n>`), and any rollout steps that changed.
