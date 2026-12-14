# AI_LOG.md

The prompts given to Claude Code, word for word and in order.
From prompt 2 on, entries are added automatically by the `UserPromptSubmit` hook
(`.claude/hooks/log-prompt.sh`). Prompt 1 was written before the hook existed and was copied in by hand.
Answers given in Claude's question dialogs are written down as decisions in `docs/adr/`.

### 2026-12-14 · session 1 · prompt 1 (copied by hand)

````text
I have PRD /Users/yauhenis/Development/drop-vault-lite/docs/AC10_FullStack_DropVault_Lite_Candidate_Brief.pdf

Read PRD and we build plan.  

I want to create SDD with plant uml diagrams and API documented

Build it with docker compose

Do not writ all at once. I want t plan together. Ask questions. 

At first will have to prepare AI workflow. And store all descisions.
````

**Answers in the question dialog (session 1):** decisions stored as ADRs plus DECISIONS.md · AI_LOG kept by a hook ·
workflow rules in CLAUDE.md · Claude commits after approval.

### 2026-12-14 13:58 · session `c74726b6`

````text
create feature branch and commit. After I approve you push branch and create PR. lets name branches like DVL-00000-task-short-description

main branch should always be prod version and never broken
````

### 2026-12-14 13:59 · session `c74726b6`

````text
lets check you have access/right for my github and you can create PR and etc
````

### 2026-12-14 14:04 · session `c74726b6`

````text
check now
````

### 2026-12-14 14:04 · session `c74726b6`

````text
yes
````

### 2026-12-14 14:14 · session `c74726b6`

````text
now lets plan and create SDD.
- plantuml and API documentation
- OpenApi schema (after data model is approved)
 ask questions.
````

**Answers in the question dialogs (added by hand, SDD planning):**
- Round 1: PostgreSQL · atomic conditional UPDATE · lazy expiry + sweeper · late success → take stock again, else refund
- Round 2: **NestJS** (Claude had suggested Fastify) · **Prisma** (Claude had suggested Kysely) · session cookie · mock PSP as a separate service
- Round 3: `available` counter + CHECK · OpenAPI **both** design-first YAML and generated-and-diffed · `.puml` + committed SVG · npm workspaces monorepo
- Data model: failed payment releases the hold at once · one ACTIVE hold per player per offer · username + password · `games` table

### 2026-12-14 14:35 · session `c74726b6`

````text
<ide_opened_file>The user opened the file /Users/yauhenis/Development/drop-vault-lite/docs/adr/0009-data-model-rules.md in the IDE. This may or may not be related to the current task.</ide_opened_file>
I want to have an idempotencyKey on each offer/unit/sku we sell so we use it in transactions/requests to avoit reserving/buying same thing twice
````

**Answers in the question dialog (added by hand, idempotency):** key per request (`Idempotency-Key` header), not per unit · stored as a column on the resource (`reservations`/`orders`)

### 2026-12-14 14:41 · session `c74726b6`

````text
<ide_opened_file>The user opened the file /Users/yauhenis/Development/drop-vault-lite/docs/sdd/README.md in the IDE. This may or may not be related to the current task.</ide_opened_file>
commit. I will double check and review in PR
````

### 2026-12-14 14:50 · session `c74726b6`

````text
merge and checkout to main and update localy
````

### 2026-12-14 14:53 · session `c74726b6`

````text
lets continue with DVL-00003-openapi: the hand-written OpenAPI spec and the remaining SDD sections.
````

**Answers in the question dialogs (added by hand, API):**
- API: `/api/v1` + `POST /orders` · RFC 9457 problem+json · **cursor** pagination (Claude had suggested limit/offset) ·
  live stock: *"I want to have websockets and get updates in real time so that I dont see stale state"* (Claude had suggested polling)
- WebSockets: Socket.IO gateway · events: offer stock, drop opened, my reservation/order · AsyncAPI 3.0 file · after-commit hints

### 2026-12-14 15:12 · session `c74726b6`

````text
commit and continue with part B
````

**Answers in the question dialog (added by hand, deployment/testing):** nginx one origin · Jest · HTTP + real Postgres proof tests · compose `api-test` service with `dropvault_test`

### 2026-12-14 15:20 · session `c74726b6`

````text
commit, push and create PR
````

### 2026-12-14 15:30 · session `c74726b6`

````text
<pasted_content id="8d1e">
Scope cut: implement only what's above (502 on refund failure, REFUND_PENDING, the PSP retries the webhook). Don't build an outbox, a refund retry job, or persistent retries in the mock PSP. Write this down as a cut in three places, with the same wording:
- ADR-0005, "Trade-off accepted"
- DECISIONS.md, the webhooks section
- the README, under "What we cut" (create the heading if it's missing)

Wording:
"Refund delivery relies on the PSP retrying the webhook. If the PSP's retries run out, or the mock PSP restarts and loses its in-memory retry queue, the order stays REFUND_PENDING and nothing retries it. It is visible in My purchases and can be found with one query (status = REFUND_PENDING). Cut: a durable outbox with a background refund retry."
</pasted_content id="8d1e">
````

**Note (added by hand):** the prompt above was a pasted scope-cut instruction. It added `REFUND_PENDING`, a `502` on refund failure and PSP webhook retries to the design,
and recorded the cut with the same wording in ADR-0005, DECISIONS.md and README.

### 2026-12-14 15:33 · session `c74726b6`

````text
commit and push
````

### 2026-12-14 15:35 · session `c74726b6`

````text
merge and checkout to main and update localy
````

### 2026-12-14 15:36 · session `c74726b6`

````text
lets continue with DVL-00004-scaffold
````

**Answers in the question dialog (added by hand, scaffold):** Node 22 + .nvmrc · **re-seed on every start** (Claude had suggested seeding only if empty) · shared types generated from openapi.yaml · ESLint + Prettier

### 2026-12-14 15:43 · session `c74726b6`

````text
commit and continue with part 2
````

### 2026-12-14 15:46 · session `c74726b6`

````text
makesure we use typescript
````

**Answer in the question dialog (added by hand, scaffold):** NestJS 12 is ESM-only; Claude suggested Nest 11 + Jest; user chose **NestJS 12 + Vitest**.

### 2026-12-14 15:52 · session `c74726b6`

````text
cant see docker compose. please add docker compose.
````

### 2026-12-14 15:56 · session `c74726b6`

````text
document user:password
````

### 2026-12-14 15:57 · session `c74726b6`

````text
open swagget in browser
````

### 2026-12-14 15:59 · session `c74726b6`

````text
check that login works
````

### 2026-12-14 16:00 · session `c74726b6`

````text
commit and continue with DVL-00005-auth
````

**Answer in the question dialog (added by hand, auth):** request validation with class-validator DTOs (feeds the code-generated spec diff of ADR-0008)

### 2026-12-14 16:05 · session `c74726b6`

````text
commit, push and create PRs
````

### 2026-12-14 16:11 · session `c74726b6`

````text
I have merged PRs. Do checkout to main and update localy
````

### 2026-12-14 16:14 · session `c74726b6`

````text
yes, create the PR
````

### 2026-12-14 16:15 · session `c74726b6`

````text
merged. checkout to main and update localy
````

### 2026-12-14 16:15 · session `c74726b6`

````text
lets continue with DVL-00006-reservations
````

### 2026-12-14 16:21 · session `c74726b6`

````text
commit, push and create PR
````

### 2026-12-14 16:24 · session `c74726b6`

````text
run tests make sure no failed tests
````

### 2026-12-14 16:28 · session `c74726b6`

````text
merge. checkout to main and update localy
````

### 2026-12-14 16:28 · session `c74726b6`

````text
lets continue with DVL-00007-catalog: GET /offers with search, filters, live-only, cursor paging and serverTime, plus GET /games. The UI needs these.
````

### 2026-12-14 16:30 · session `c74726b6`

````text
commit, push and create PR
````

### 2026-12-14 16:32 · session `c74726b6`

````text
merge. checkout to main and update localy
and continue with DVL-00008-checkout
````

### 2026-12-14 16:44 · session `c74726b6`

````text
commit, push and create PR
````

### 2026-12-14 16:46 · session `c74726b6`

````text
merge. checkout to main and update localy
````

### 2026-12-14 16:47 · session `c74726b6`

````text
црфе ыш туче?црфе шы туче?so what we have next?
````

### 2026-12-14 16:47 · session `c74726b6`

````text
lets continue with DVL-00009-realtime
````

### 2026-12-14 16:49 · session `c74726b6`

````text
yes, build it as planned
````

### 2026-12-14 16:53 · session `c74726b6`

````text
commit, push and create PR
````

### 2026-12-14 16:54 · session `c74726b6`

````text
merge. checkout to main and update localy
````

### 2026-12-14 16:58 · session `c74726b6`

````text
lets continue with DVL-00010-web. Use React Redux Redux-saga Router-dom Material-UI (ReactMUI)
ask questions

folders structure like here described https://dev.to/pramod_boda/recommended-folder-structure-for-react-2025-48mc
````

### 2026-12-14 16:59 · session `c74726b6`

_Removed (by hand): the hook logged a helper agent's report (a summary of the folder-structure article) as if it were a user prompt. Not the user's words; see docs/ai-mistakes.md #6. The hook now skips such messages._

**Answers in the question dialog (added by hand, web):** Redux slice, sagas and API calls live **inside each feature** (store/ only combines them) · **unit + saga tests** (Vitest + React Testing Library + redux-saga-test-plan) · **dark gaming theme** · **3 PRs** (skeleton + login; catalog + live updates; reserve → checkout → order → purchases)


### 2026-12-14 17:01 · session `c74726b6`

````text
yes, build it and fix the hook
````

### 2026-12-14 17:09 · session `c74726b6`

````text
commit, push and create PR
````

### 2026-12-14 17:10 · session `c74726b6`

````text
merge. checkout to main and update localy
````

### 2026-12-14 17:10 · session `c74726b6`

````text
lets continue with DVL-00011-web-catalog and all the rest in one PR. I have no time left.  just 20 mins
````

### 2026-12-14 17:19 · session `c74726b6`

````text
merge. checkout to main and update localy
````

### 2026-12-14 17:19 · session `c74726b6`

````text
yes, commit, push and create PR
````

### 2026-12-14 17:20 · session `c74726b6`

````text
merged. checkout to main and update localy
````

### 2026-12-14 17:20 · session `c74726b6`

````text
docker compose down
````

### 2026-12-14 17:21 · session `c74726b6`

````text
make sure all tests run and all works
````

### 2026-12-14 17:24 · session `c74726b6`

````text
export this claude session and commit to repo
````
