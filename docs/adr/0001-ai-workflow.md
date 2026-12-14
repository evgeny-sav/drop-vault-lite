# 0001. AI workflow and decision recording

- **Status:** accepted
- **Date:** 2026-12-14

## Context
The brief requires Claude Code as the main tool, plus CLAUDE.md, AI_LOG.md (prompts word for word, in order),
DECISIONS.md and a real commit history. Reviewers check that the written docs match the code.

## Options considered
1. **Decisions:** one growing DECISIONS.md, or one ADR per decision with DECISIONS.md as a summary.
2. **Prompt log:** manual copy, export the sessions at the end, or a `UserPromptSubmit` hook.
3. **Claude setup:** CLAUDE.md only, or adding slash commands, quality hooks and a self-review step.
4. **Commits:** the user commits by hand, or Claude commits each slice after approval.

## Decision
- One ADR per decision in `docs/adr/`. `DECISIONS.md` summarises the 3 required decisions and the AI workflow, with links to the ADRs.
- A `UserPromptSubmit` hook (`.claude/hooks/log-prompt.sh`) adds each prompt to `AI_LOG.md` word for word.
- CLAUDE.md holds the invariants and the workflow rules (plan → approve → small slice → test → commit).
  No extra slash commands or hooks for now (kept lean for a 2–4 h budget).
- Claude commits each slice after the user approves it, using Conventional Commits. No squashing.
- Git flow: `main` = production, always working. Work goes on feature branches `DVL-NNNNN-short-description`.
  After the user approves, Claude pushes the branch and opens a PR into `main`.

## Trade-off accepted
- Hook needs `jq` on the machine. Prompts typed into Claude's question dialogs are not hook events,
  so they are written down in ADRs instead.
- No automatic typecheck hook, so Claude must run the checks itself as a workflow rule. Faster to set up, but easier to forget.
