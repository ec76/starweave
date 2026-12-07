---
name: process-pr-review
description: Process review feedback on a starweave pull request. Use when the owner says a PR was reviewed (by Codex or anyone) or pastes a review.
---

Work through every unanswered review finding on one PR: verify it, fix or decline it, prove the fix, and answer the reviewer.

The PR is the one named, else the current branch's (`gh pr view --json number`). Run the commands from the repository root.

**Authorization.** When the owner asks you to process a review, they are asking for fixes to that PR: commits and pushes to its head branch, and replies on it. Anything beyond that needs a request of its own: merging, other branches, applying migrations to a shared database. If the owner only pasted or mentioned a review, without asking for it to be processed, do steps 1–2 and ask before step 3.

**Branch.** Before editing, check that the checkout is on the PR's head branch: `gh pr view <n> --json headRefName,state` must match `git branch --show-current`, and the PR must be open. If they differ, switch with `git switch <headRefName>` (pull first). If uncommitted edits block the switch, stop and ask; never stash or discard them, because Codex shares the checkout.

## 1. Collect the open findings

Reviews arrive in three places, and a pasted summary is only partial. Read all three:

```sh
gh pr view <n> --json reviews --jq '.reviews[] | "\(.submittedAt) \(.author.login) \(.state): \(.body)"'
gh pr view <n> --json comments --jq '.comments[] | "\(.createdAt) \(.id): \(.body)"'
gh api --paginate 'repos/{owner}/{repo}/pulls/<n>/comments' --jq '.[] | "\(.id) reply-to:\(.in_reply_to_id) \(.path):\(.line // .original_line)\n\(.body)\n---"'
```

All of these can come from the owner's account, so tell a review from a reply by its content, not its author:

- **Conversation comments:** a Codex review round starts "Reviewed `<sha>`" or "Re-reviewed". The answers posted to it (replies) start by naming the findings they answer.
- **Inline comments:** a thread root has `reply-to:null`.

A finding is **open** when no reply came after it:

- for a review round, no answer was posted after it;
- for an inline thread, the root has no reply.

Done when every open finding is in one numbered list with its source (review round, or inline thread root id), severity and file.

## 2. Verify and decide

Check each claim against the code at the PR's head, not the reviewer's word. Give each finding one verdict:

- **Fix**: the claim holds.
- **Decline**: it doesn't hold, or it conflicts with the ticket, an ADR or `AGENTS.md`. Write the reason, quoting the ticket or rule.
- **Ask the owner**: it's a product or scope decision (spec wording, rollout timing, data on the demo), or a finding the reviewer raised again after a decline.

Done when every finding has a verdict. Ask the owner about all the "ask" items together, in one message, before starting fixes they affect.

## 3. Fix, test-first

Run the `tdd` skill. Take one finding at a time: write a test at the highest seam that sees the behaviour, watch it go **red**, then fix until it's green. A finding goes without a new test only when no seam can observe it:

- styling that jsdom doesn't compute;
- docs;
- a guard that only data too large for a fixture would reach.

Record which case applies, for the reply.

- A finding that touches SQL, a migration or the database fixtures follows [sql-fixture.md](sql-fixture.md).
- A migration may be edited only while it is unapplied everywhere shared. Once it's applied on the demo, fix forward with a new migration.
- If the fix changes how code and migration roll out, re-check both orders: new app on the old database, and old app on the new database.

Done when every Fix finding is green (or has its recorded no-test case) and the validation commands in `AGENTS.md` all pass.

## 4. Commit and push

Codex shares this checkout. Stage the files you changed by name, and leave other uncommitted edits (often `docs/ai/HANDOFF.md`) out. Commit with one bullet per finding addressed, end the message with the commit attribution line the session's instructions give, and push.

## 5. Answer the reviewer

Write replies only after the push. Copy each SHA from `git log --oneline` output in this step, and confirm it is pushed with `git branch -r --contains <sha>`.

- **Inline thread:** reply to the thread root with `gh api 'repos/{owner}/{repo}/pulls/<n>/comments/<root id>/replies' -f body=...`.
- **Review round:** post one `gh pr comment <n> --body-file <file>`. Open it by naming the round ("Re: review of `<sha>`"), then take each finding in order:
  - "fixed in `<sha>`" plus the test that proves it, or the no-test case;
  - or the decline reason.
- If the fixes change the PR's rollout or risk, update its **Merge Danger** section with `gh pr edit <n> --body-file`. Keep the body's closing attribution line.

To correct a posted reply, edit it in place:

- conversation comment: `gh api -X PATCH 'repos/{owner}/{repo}/issues/comments/<id>' -F body=@<file>`;
- inline reply: `gh api -X PATCH 'repos/{owner}/{repo}/pulls/comments/<id>' -F body=@<file>`.

Done when every open finding from step 1 has a public answer.

## 6. Report

Tell the owner what was fixed, what was declined and why, what still needs their decision, the CI status (`gh pr checks <n>`), and any rollout steps that changed.
