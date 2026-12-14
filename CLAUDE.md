# CLAUDE.md — DropVault Lite

Small store for limited in-game offer drops. Fixed stock per offer, drops open at a set time,
players reserve 1–3 units for a short window, purchase completes **only** on payment webhook.
Stack: React + TypeScript (frontend), Node.js + TypeScript (backend), run via `docker compose`.

## Invariants (never violate — these are the point of the task)

1. `stock >= 0` and `sold + reserved <= stock` for every offer, under any concurrency.
2. A multi-unit reservation is all-or-nothing (1–3 units).
3. A reservation cannot be extended or renewed. Expired → units return to stock.
4. An offer cannot be reserved before its opening time.
5. A purchase is confirmed **only** by the payment webhook, never by the browser redirect.
6. The same webhook delivered N times creates at most one order.
7. A player can only read their own purchases — enforced on the server, not the UI.
8. Time-dependent logic takes time from an injectable clock (tests use a controlled clock, no real waiting).

Any change touching inventory, reservations or webhooks must say which invariants it affects
and how they still hold.

## Workflow (how we work together)

- **Plan first.** For every step: propose a short plan → wait for the user's approval → implement.
  Never build multiple phases in one go. Ask questions when a choice is the user's to make.
- **Small slices.** One slice = one coherent change (a doc, an endpoint, a test). Run it / test it.
- **Record decisions.** Any non-trivial choice (options, choice, trade-off) gets an ADR in
  `docs/adr/NNNN-kebab-title.md` using `docs/adr/0000-template.md`. `DECISIONS.md` is the
  reviewer-facing summary and links to the ADRs; keep both in sync.
- **Docs before code.** SDD (`docs/sdd/`, PlantUML diagrams) and API contract (OpenAPI) are
  agreed before implementing the matching code. Code must match docs; if it diverges, update the doc in the same commit.
- **Branches.** `main` is production: always working, never broken, never committed to directly.
  All work happens on feature branches named `DVL-NNNNN-short-kebab-description`
  (e.g. `DVL-00001-ai-workflow-setup`; take the next free number).
- **Commits.** Claude commits on the feature branch: Conventional Commits
  (`feat:`, `fix:`, `test:`, `docs:`, `chore:`), small and real. Never squash, never rewrite history, never force-push.
  The IDE may stage files on its own: before each commit run `git reset` (unstage all), `git add -- <explicit paths>`,
  and check `git diff --cached --stat` against the message. Check `git show --stat` before pushing.
- **Push and PR.** Only after the user approves the branch: Claude pushes it and opens a PR into `main` with `gh`.
  Merge only once the build and tests pass, so `main` stays working.
- **Stacked PRs.** Prefer not to stack. If a PR is stacked on another branch, retarget it to `main`
  (`gh pr edit <n> --base main`) as soon as its base PR merges, before it can be merged into the old base branch.
  After any merge, check with `git merge-base --is-ancestor <commit> origin/main` that the work actually reached `main`.
- **AI_LOG.md** is appended automatically by the `UserPromptSubmit` hook
  (`.claude/hooks/log-prompt.sh`). Do not edit past entries. Commit it along with the slice.
- **Claude mistakes.** When the user (or a test) catches Claude being wrong, note it in
  `docs/ai-mistakes.md` (what, how caught, fix) — feeds the AI workflow section of DECISIONS.md.

## Repo map (fill in as it grows)

- `docs/adr/` — architecture decision records
- `docs/sdd/README.md` — software design document; `docs/sdd/diagrams/*.puml` → SVG via `scripts/render-diagrams.sh`
- `docs/api/openapi.yaml` (REST), `asyncapi.yaml` (Socket.IO events), `psp-openapi.yaml` (mock PSP): hand-written contracts; lint with `scripts/lint-api.sh`
- `apps/api` — NestJS store API (REST, Socket.IO gateway in `src/realtime/`) · `apps/web` — React SPA (Redux Toolkit + redux-saga, React Router, MUI; feature folders, ADR-0016) · `apps/psp` — mock payment provider (Express; pay page, signed webhooks, in-memory retries, refunds)
- `DECISIONS.md` — required decisions + AI workflow section
- `AI_LOG.md` — verbatim prompts, in order · `docs/ai/claude-session.md` — readable session export (`scripts/export-session.py`; strips tool outputs and private paths)

## Commands

Use Node 22 (`nvm use`). Run from the repo root:
- `npm install`: install all workspaces
- `npm run gen:types`: regenerate `packages/shared/src/openapi.ts` after changing `docs/api/openapi.yaml`
- `npm run typecheck` · `npm run lint` · `npm run format:check`
- `npm run lint:api-docs`: lint OpenAPI/AsyncAPI (Docker) · `npm run diagrams`: render PlantUML (Docker)
- api (in `apps/api`, needs `DATABASE_URL`): `npm run build` · `npm test` (Vitest) · `npm run db:migrate` · `npm run db:seed`
  · `npx prisma generate` (client → `src/generated/prisma`, git-ignored)
- api code is ESM: relative imports need the `.js` suffix. Constraints Prisma can't model (CHECKs, the partial unique index) live in
  hand-written migration SQL; never let a generated migration drop them.
- web (in `apps/web`): `npm run dev` (Vite on :5173, proxies to the api on :3000) · `npm test` (Vitest + RTL + redux-saga-test-plan) · `npm run build`
  · MUI 9 has no style props on components (`fontWeight=`, `alignItems=`): put them in `sx`
- psp (in `apps/psp`, no database): `npm test` (Vitest), or `npm run test:psp` from the root
- Stack: `docker compose up --build` (or `npm run up`) · tests: `docker compose run --rm api-test` (or `npm test`)
  · stop: `docker compose down` (add `-v` to drop the database volume)
