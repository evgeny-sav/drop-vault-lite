"""Usage: python3 scripts/export-session.py <session.jsonl> docs/ai/claude-session.md

Readable Markdown export of a Claude Code session: user prompts, Claude's replies, one line per tool call.
Leaves out tool outputs, thinking, system context and subagent (sidechain) traffic."""
import json, os, re, sys

src, dst = sys.argv[1], sys.argv[2]
STRIP = [r'<system-reminder[^>]*>.*?</system-reminder[^>]*>', r'<ide_opened_file>.*?</ide_opened_file>',
         r'<ide_selection>.*?</ide_selection>', r'<browser_instruction>.*?</browser_instruction>', r'<[a-z_-]+-context>.*?</[a-z_-]+-context>']

def clean(t):
    for p in STRIP:
        t = re.sub(p, '', t, flags=re.S)
    return t.strip()

def tool_line(b):
    n, i = b.get('name', '?'), b.get('input') or {}
    if n == 'Bash':
        what = i.get('description') or (i.get('command', '').strip().splitlines() or [''])[0][:100]
    elif n in ('Read', 'Write', 'Edit'):
        what = re.sub(r'^.*?/drop-vault-lite/', '', i.get('file_path', ''))
    elif n == 'AskUserQuestion':
        what = ' | '.join(q.get('question', '') for q in i.get('questions', []))
    elif n == 'Agent':
        what = i.get('description', '')
    elif n.startswith('mcp__claude-in-chrome__computer'):
        what = i.get('action_summary') or i.get('action', '')
    elif n.startswith('mcp__claude-in-chrome__navigate'):
        what = i.get('url', '')
    else:
        what = ''
    short = n.replace('mcp__claude-in-chrome__', 'chrome:')
    return f'- `{short}`' + (f' — {what}' if what else '')

out = ['# Claude Code session export', '',
       'Readable export of the main Claude Code session that built this repo (session `c74726b6`).',
       'It keeps the user prompts, Claude\'s replies, and one line per tool call. Tool outputs, Claude\'s hidden reasoning,',
       'system context and helper-agent traffic are left out. The verbatim prompt log is `AI_LOG.md`.', '']
pending_tools = []

def flush():
    if pending_tools:
        out.append('<details><summary>' + f'{len(pending_tools)} tool call(s)' + '</summary>\n')
        out.extend(pending_tools)
        out.append('\n</details>\n')
        pending_tools.clear()

for line in open(src):
    try:
        d = json.loads(line)
    except Exception:
        continue
    if d.get('type') not in ('user', 'assistant') or d.get('isSidechain'):
        continue
    m = d.get('message') or {}
    c = m.get('content')
    ts = (d.get('timestamp') or '')[:16].replace('T', ' ')
    if d['type'] == 'user':
        texts = [c] if isinstance(c, str) else [b.get('text', '') for b in (c or []) if b.get('type') == 'text']
        text = clean('\n'.join(texts))
        if not text:
            continue
        flush()
        if text.startswith('This session is being continued from a previous conversation'):
            out.append(f'---\n\n_[{ts}] Context was compacted here; the session continued from a summary._\n')
            continue
        if text.startswith('<agent-message') or text.startswith('[Request interrupted'):
            continue
        out.append(f'---\n\n## 🧑 User · {ts} UTC\n\n' + '\n'.join('> ' + l for l in text.splitlines()) + '\n')
    else:
        for b in c or []:
            if b.get('type') == 'text' and b.get('text', '').strip():
                flush()
                out.append(f'### 🤖 Claude\n\n{b["text"].strip()}\n')
            elif b.get('type') == 'tool_use':
                pending_tools.append(tool_line(b))
flush()
text = '\n'.join(out) + '\n'
# Privacy: no home directory, local user name or scratch paths in a public repo.
home = os.path.expanduser('~')
text = text.replace(home + '/', '~/').replace('-' + home.strip('/').replace('/', '-') + '-', '-<home>-')
text = re.sub(r'/private/tmp/claude-[0-9]+/s/[0-9]+/scratchpad', '<scratchpad>', text)
open(dst, 'w').write(text)
