---
description: Turn a TASKS.md task into a self-contained prompt to paste into Codex
argument-hint: <task id, e.g. A5>
---

Write a Codex prompt for task $ARGUMENTS from `docs/ai/TASKS.md`.

Investigate only as much as needed (excerpts, not whole files), then output one
fenced Markdown block that Codex can run without this conversation:

- **Goal** in one or two sentences, and the task ID.
- **Branch:** `codex/<topic>` from `main`.
- **Context:** the facts Codex needs, with exact file paths and line references.
- **Change:** numbered steps; name files to edit and files not to touch.
- **Constraints:** relevant `AGENTS.md` rules, no secrets in code or logs, no hosting-resource changes.
- **Verify:** the exact commands from `AGENTS.md` plus task-specific checks.
- **Finish:** save this brief verbatim to `docs/ai/briefs/<task id>.md` and commit it
  with the change, open a PR to `main`, tick the task in `docs/ai/TASKS.md`, and
  update `docs/ai/HANDOFF.md`.

Keep the brief under 60 lines. Don't write or commit the brief file yourself: Codex
commits it in its own PR, so the brief arrives with the change it produced.
