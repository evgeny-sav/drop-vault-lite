# 0015. NestJS 12 (ESM) with Vitest instead of Jest

- **Status:** accepted (replaces the test-runner part of ADR-0013)
- **Date:** 2026-12-14

## Context
While scaffolding, the latest NestJS (12.6.3) turned out to be **ESM-only** (`"type": "module"`). ADR-0013 chose Jest,
whose ESM support still needs `--experimental-vm-modules`, and Nest's DI also needs TypeScript decorator metadata under test.

## Options considered
1. **NestJS 11 (CommonJS) + Jest:** proven combination, one major version behind.
2. **NestJS 12 + Vitest:** ESM throughout. Vitest runs ESM natively, and `unplugin-swc` emits the decorator metadata.
3. **NestJS 12 + Jest in ESM mode:** keeps both earlier choices, but is the most fragile (mocks and fake timers behave differently under ESM).

## Decision
Option 2. The api is an ESM TypeScript package (`module: NodeNext`, `.js` import suffixes), built with `tsc`, and tested with
**Vitest 5 + unplugin-swc**, with `vite` installed explicitly as a peer. Everything else in ADR-0013 stands
(HTTP-level tests with supertest against a real Postgres, the `api-test` compose service).
Also part of this scaffold: **Prisma 7.10.1** (newest stable; npm `latest` currently points to an 8.0 release candidate) with the
`prisma-client` generator (ESM output in `src/generated/prisma`, git-ignored) and the `@prisma/adapter-pg` driver adapter.

## Trade-off accepted
- Fewer NestJS examples use ESM + Vitest than CJS + Jest. A smoke test (`test/health.test.ts`) proves the pipeline end to end:
  SWC metadata → Nest DI → Prisma → Postgres.
- Fake time in tests comes from our injected `Clock`, not from the runner, so the change of runner doesn't affect the proof tests.
