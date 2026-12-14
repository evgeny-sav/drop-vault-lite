# 0014. Scaffold: Node version, shared types, linting, seed strategy

- **Status:** accepted
- **Date:** 2026-12-14

## Options considered
- **Node:** 22 LTS / 20 (past end of life).
- **Shared DTO types:** generated from `docs/api/openapi.yaml` / hand-written in `packages/shared`.
- **Lint and format:** ESLint + Prettier / Biome / `tsc` strict only.
- **Seed:** relative times, seed only if empty / **re-seed on every start** / fixed timestamps.

## Decision
- **Node 22 LTS**: `node:22` images, `.nvmrc` = 22, `engines.node >= 22`.
- **Types generated** by `openapi-typescript` into `packages/shared/src/openapi.ts` (committed). `packages/shared` is **type-only**:
  apps use `import type` and nothing ships at runtime. `npm run gen:types` regenerates it, and `gen:check` fails if it's out of date.
- **ESLint (flat config, typescript-eslint) + Prettier** at the root. Markdown docs are excluded from Prettier, since they're written by hand.
- **Re-seed on every start:** the api container wipes the demo data and seeds again on each `docker compose up`.
  Opening times are relative to start time (some live, some opening within minutes, the rest over the coming days), so every demo
  has a drop that opens while you watch. The tests use their own `dropvault_test` database and are unaffected.

## Trade-off accepted
- Restarting the stack loses all reservations, orders and sessions. Fine for a demo store, and it's stated in the README.
- The generated types file is committed, so it shows in diffs, but the SPA's types always match the approved contract.
