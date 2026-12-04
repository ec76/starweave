---
description: End the session by updating docs/ai/HANDOFF.md and TASKS.md
---

End this session so Codex or a fresh Claude session can continue.

1. Run `git status --short` and `git log --oneline main..HEAD` to see this session's work.
   If you are on `main`, or this branch's PR is already merged
   (`gh pr list --head <branch> --state merged`), first `git switch main`,
   `git pull` and create a fresh `claude/handoff-<topic>` branch: never add
   commits to a squash-merged branch.
2. Update `docs/ai/HANDOFF.md`: the "Updated" line (today, "Claude Code"), current
   state, the in-progress table (task, owner, branch, notes) and the next 1–3 steps.
   Keep it under 60 lines; replace stale content instead of appending.
3. Tick finished tasks in `docs/ai/TASKS.md`; add newly discovered small tasks
   with a tool tag and the files to touch.
4. Never include secrets, `.env.local` values or connection details.
5. Reply with a summary of at most five lines: done, in progress, what the owner
   must do by hand, and what to hand to Codex.
6. If the first "Next" step is a `[codex]` task, offer to run `/codex-brief <id>`
   now, before the handoff PR merges. The brief needs no commit of its own:
   Codex saves it in its PR.

$ARGUMENTS
