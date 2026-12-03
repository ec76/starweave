# Starweave: set up a Claude + OpenAI Codex workflow and a plan to move off Azure

You're joining an active project called **Starweave**. Until now it has been built with OpenAI (ChatGPT + Codex). From here on, **both Claude Code and Codex** will work on it. I pay $20/month for each, so both have tight usage limits. Your job has four parts:

1. Understand the project.
2. Set up shared AI context so either tool can pick up work from the other.
3. Design a split of work that gets the most out of both budgets.
4. Plan the move off Azure, whose free access is ending, to free development hosting. If Starweave reaches production, we'll pay for cloud services then.

Repo: GitHub. Local path: `C:\Users\ericc\OneDrive\Desktop\Code\Project 1\starweave`

## Ground rules

- **Phase 0 is read-only.** Don't change files until I approve the plan at Checkpoint 1.
- **Never delete, stop or change anything in Azure.** Give me checklists and I'll run them myself.
- **Never commit secrets.** If you find committed secrets or connection strings, flag them right away and list where they are.
- Ask before installing global tools, editing CI/CD workflows, or adding paid services.
- Be economical with tokens. Use the Explore subagent for wide searches. Read excerpts, not whole large files. Don't re-read files you've already summarized.
- Work on a branch named `claude/ai-setup`. Use small commits with clear messages.

## Phase 0: Discovery (read-only)

Write a short report covering:

1. **Stack and structure:** languages, frameworks, package managers, how to build, run and test, and the main folders. Note anything broken or unclear.
2. **Existing AI context:** any `AGENTS.md`, `CLAUDE.md`, `.codex/`, `.github/copilot-instructions.md`, prompt files or notes Codex left behind. Summarize the conventions they set up.
3. **Azure inventory:** find every Azure dependency. Check:
   - SDK packages (`Azure.*`, `@azure/*`)
   - Bicep/ARM/Terraform files
   - `azure.yaml` (azd)
   - GitHub Actions workflows that deploy to Azure
   - `appsettings*.json`, `.env*`, `local.settings.json`
   - connection strings, Key Vault references, App Service / Functions / Static Web Apps / Azure SQL / Cosmos / Storage / Service Bus / Entra ID (auth) / App Insights usage

   Put the results in a table with these columns: service | what Starweave uses it for | where in the code | how hard it is to replace.

4. **Repo health:** test coverage, lint/format setup, open TODOs, and whether the OneDrive location causes problems (synced `node_modules`/`bin`/`obj`/`.git`, file locks, slow builds). If it does, recommend moving the repo out of OneDrive.

## Phase 1: Proposal → CHECKPOINT 1 (stop and wait for my approval)

Propose the following:

**A. Shared context for both tools**

- Make `AGENTS.md` the single source of truth, since Codex reads it. Add a short `CLAUDE.md` that imports it with `@AGENTS.md` and adds only Claude-specific notes.
- Keep both files lean: build/test commands, architecture map, coding conventions, and "don't do" rules. Every line costs tokens in every session.
- Add a `docs/ai/` folder containing:
  - `HANDOFF.md`: current state, what's in progress, what's next, and which tool owns which task. Each tool updates it at the end of a session.
  - `TASKS.md`: a backlog of small, well-scoped tasks, each tagged `[claude]`, `[codex]` or `[either]`.
  - `DECISIONS.md`: a short log of architecture decisions.
- Branch naming: `claude/*` and `codex/*`. Every change goes through a PR. The other tool reviews it when that's worth the tokens.

**B. Division of labor between the two budgets**
Recommend which tool does what, given this codebase. My starting idea, which you can push back on:

- **Claude Code:** planning, architecture, multi-file refactors, the Azure migration design, debugging hard problems, and reviewing Codex PRs.
- **Codex:** well-specified implementation tasks from `TASKS.md`, tests, boilerplate, and Codex cloud tasks running in parallel against GitHub while Claude's limit recovers.
- **Rotation:** when one tool hits its usage limit, the other picks up from `HANDOFF.md`.

Give me concrete habits that make each budget last longer, for example:

- `/clear` between tasks
- plan mode before big changes
- choosing the right model for each task
- subagents for searching
- avoiding pasted logs
- scoping tasks to a few files

**C. Claude Code tooling**
Suggest a small set of setup items. Only include ones that clearly pay for themselves:

- `.claude/settings.json` permissions, so safe commands (build, test, lint, git status/diff) don't ask every time
- custom commands or skills, e.g. `/handoff` (update HANDOFF.md and summarize the session), `/next-task` (pick and scope the next task from TASKS.md), `/review-pr <n>`, `/codex-brief` (turn a planned task into a self-contained prompt I can paste into Codex)
- subagents, e.g. a code reviewer and a test writer
- hooks, e.g. run the formatter/linter after edits
- GitHub integration through the `gh` CLI or MCP
- any plugins worth adding

**D. Leaving Azure**
For each Azure service in the inventory:

- Recommend a **free** replacement for development. Prefer running it locally first (Docker Compose for databases and queues, emulators, local auth), then free hosted tiers for anything that has to be online. Candidates include GitHub Actions/Pages, Vercel/Netlify/Cloudflare, Supabase/Neon, and Fly/Render.
- **Check each provider's current free-tier terms on the web before recommending it.** These change often. Note sleep/idle behavior, quotas, and credit-card requirements.
- Recommend putting cloud services behind interfaces/config, so going to a paid production cloud later (Azure again, or anything else) is a config change, not a rewrite.
- Give me a migration order, starting with whatever unblocks local development.
- Give me an **Azure cleanup checklist** for me to run myself:
  1. export or back up data first
  2. list resources and resource groups
  3. remove GitHub deployment secrets and workflows that target Azure
  4. delete resources
  5. confirm billing shows $0
- Note the risks and anything we'd lose.

End Phase 1 with a numbered plan, rough effort per item, and which tool should do each item. **Then stop and wait for my approval.**

## Phase 2: Implement the approved setup

After I approve:

- Create or update the AGENTS.md/CLAUDE.md files, `docs/ai/`, `.claude/` settings, commands, subagents and hooks.
- Fill `TASKS.md` with the migration work, broken into small tasks tagged by tool.
- Write the first `HANDOFF.md`.
- Open a PR with a summary.

## Phase 3: Start the migration → CHECKPOINT 2

- Do the first migration task yourself (usually: local dev runs with no Azure dependency).
- Write the next two or three tasks as ready-to-paste Codex prompts using `/codex-brief`.
- Update `HANDOFF.md`, then stop and report:
  - what's done
  - what I need to do by hand (accounts, secrets, Azure cleanup)
  - what to give Codex next
