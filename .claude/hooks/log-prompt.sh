#!/usr/bin/env bash
# UserPromptSubmit hook: appends every user prompt, verbatim, to AI_LOG.md.
# Required by the brief: "the main prompts you gave Claude, word for word and in order".
set -euo pipefail

input="$(cat)"
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
log="$root/AI_LOG.md"

prompt="$(printf '%s' "$input" | jq -r '.prompt // empty')"
session="$(printf '%s' "$input" | jq -r '.session_id // "unknown"' | cut -c1-8)"
[ -z "$prompt" ] && exit 0
# Messages from Claude's own helper agents (subagent hand-backs) arrive as prompts too; they are not the user's words.
case "$prompt" in
  '<agent-message'*|'<system-reminder'*) exit 0 ;;
esac

{
  printf '\n### %s · session `%s`\n\n' "$(date '+%Y-%m-%d %H:%M')" "$session"
  printf '````text\n%s\n````\n' "$prompt"
} >> "$log"

exit 0
