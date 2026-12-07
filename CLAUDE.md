@AGENTS.md

## Claude Code notes

- Claude owns planning, architecture, multi-file refactors, hard debugging and reviews
  of Codex PRs that touch auth, SQL/migrations, CI or deployment.
- Use the Explore subagent for repo-wide searches; read file excerpts, not whole files.
- Use plan mode before changes spanning more than three files.
- Commands: `/handoff` (end of session), `/next-task` (pick from TASKS.md),
  `/codex-brief <task>` (self-contained prompt for Codex), `/process-pr-review`
  (answer a PR's review findings).
- A PostToolUse hook runs Prettier on each edited file; still run `npm run format:check`.
- The repository owner is learning agentic workflows: when first using a Claude Code
  feature in a session (skill, subagent, hook, MCP, command), explain it in 1–2 sentences.
