# 0002. Tech stack and repository layout

- **Status:** accepted
- **Date:** 2026-12-14

## Context
The brief fixes React + TypeScript and Node.js + TypeScript, and wants it to run in 3 commands or fewer. Everything else is our choice.

## Options considered
- **Database:** PostgreSQL / SQLite / PostgreSQL + Redis.
- **Backend:** Fastify / Express / NestJS.
- **DB access:** Kysely / raw `pg` / Prisma / Drizzle.
- **Layout:** npm workspaces monorepo / separate folders.

## Decision
- **PostgreSQL 16.** Real row-level concurrency, atomic conditional updates, unique and CHECK constraints.
- **NestJS.** Its modules (offers, reservations, checkout, webhooks, auth) map onto the SDD components, and `@nestjs/swagger` is available.
- **Prisma** for schema, migrations and queries. Hand-edited migration SQL adds what Prisma can't model (CHECK constraints, partial indexes).
- **npm workspaces monorepo:** `apps/api`, `apps/web` (React + Vite), `apps/psp` (mock provider), `packages/shared`.
- **docker compose** runs postgres, api, web and psp.

## Trade-off accepted
- NestJS is heavier than Fastify for a 2–4 h task: more boilerplate and decorators, but a clear structure.
- Prisma can't do arithmetic in a WHERE clause (`sold + reserved + qty <= stock`), so the stock model uses an `available` counter (see ADR-0003). It also ships an engine binary, which needs `binaryTargets` set for Alpine/Debian images.
- SQLite was rejected because a single writer would make the 200-parallel test prove nothing. Redis was rejected because it adds a second source of truth that must be kept in sync.
