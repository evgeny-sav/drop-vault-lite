# DECISIONS.md

Short summary of the required decisions. Full reasoning is in [`docs/adr/`](docs/adr/).

## 1. Inventory and concurrency — [ADR-0003](docs/adr/0003-inventory-concurrency.md)
- **Considered:** atomic conditional UPDATE, `SELECT … FOR UPDATE`, optimistic version, Redis Lua.
- **Chosen:** one atomic conditional update in PostgreSQL via Prisma `updateMany`
  (`where available >= qty and opens_at <= now` → `available -= qty, reserved += qty`), in the same transaction as the reservation insert.
  A DB CHECK constraint (`available + reserved + sold = stock`, all `>= 0`) makes an oversell impossible even if the app code has a bug.
- **Trade-off:** we store a derived `available` counter so Prisma can express the condition; a request that loses the race gets an immediate 409 instead of queuing.

## 2. Reservation expiry — [ADR-0004](docs/adr/0004-reservation-expiry.md)
- **Considered:** sweeper only, lazy expiry on read only, lazy + sweeper, Redis TTL.
- **Chosen:** reservations live in Postgres with `expires_at`. Expired holds are released lazily inside reserve, checkout and webhook transactions,
  and by an interval sweeper. The release is conditional on `status = ACTIVE`, so they race safely. Time comes from an injectable clock.
- **Trade-off:** two places run expiry (sharing one function); the UI may briefly show a hold that has already expired, but correctness doesn't depend on that.

## 3. Webhooks — [ADR-0005](docs/adr/0005-webhook-idempotency.md)
- **Considered (late success):** take the stock again else refund, always refund, always honour (that oversells, so it's ruled out).
- **Chosen:** dedup on the provider `eventId` (unique `webhook_events` row) plus conditional order changes (`PENDING → …`), so a duplicate never creates a second order.
  A late `succeeded` webhook tries to take the stock again atomically. If there's none left, the order becomes `REFUND_PENDING` and the PSP refund is called.
  On success the order is `REFUNDED`; on failure the webhook answers `502` so the PSP retries, and a redelivery of a `REFUND_PENDING` order retries the refund.
- **Trade-off:** a late payer may be refunded rather than served, but the store never oversells.
- **Cut:** Refund delivery relies on the PSP retrying the webhook. If the PSP's retries run out, or the mock PSP restarts and loses its in-memory retry queue, the order stays REFUND_PENDING and nothing retries it. It is visible in My purchases and can be found with one query (status = REFUND_PENDING). Cut: a durable outbox with a background refund retry.

## Other decisions
[Stack](docs/adr/0002-tech-stack.md) · [Auth](docs/adr/0006-auth-session-cookie.md) ·
[Mock PSP](docs/adr/0007-mock-psp-service.md) · [SDD and OpenAPI](docs/adr/0008-docs-sdd-openapi.md) ·
[Data model rules](docs/adr/0009-data-model-rules.md) · [Request idempotency keys](docs/adr/0010-request-idempotency-keys.md) ·
[API conventions](docs/adr/0011-api-conventions.md) · [Real-time WebSockets](docs/adr/0012-realtime-websockets.md) ·
[Deployment and testing](docs/adr/0013-deployment-and-testing.md) ·
[Scaffold, tooling and seed](docs/adr/0014-scaffold-tooling-and-seed.md) ·
[NestJS 12 + Vitest](docs/adr/0015-nestjs12-esm-vitest.md) ·
[Web app stack and structure](docs/adr/0016-web-app-stack.md)

## AI workflow
- **Setup:** [ADR-0001](docs/adr/0001-ai-workflow.md). CLAUDE.md sets the invariants and a plan → approve → slice → commit loop.
  A `UserPromptSubmit` hook writes every prompt to `AI_LOG.md`; the readable session transcript (prompts, replies, tool calls) is
  [`docs/ai/claude-session.md`](docs/ai/claude-session.md), exported with `scripts/export-session.py`. Decisions are made in Q&A rounds with Claude and recorded as ADRs.
- **How it went:** every slice was planned in chat, approved, built, tested (including mutation checks that break the code on
  purpose to prove a test can fail), then committed by Claude, pushed and opened as a PR after the user's OK. Choices the user made
  in the question dialogs are in `AI_LOG.md` and the ADRs; several overrode Claude's suggestion (NestJS over Fastify, Prisma over Kysely,
  WebSockets over polling, cursor over offset paging, NestJS 12 + Vitest over Nest 11 + Jest).
- **Where Claude was wrong and how it was caught** (all seven in [`docs/ai-mistakes.md`](docs/ai-mistakes.md)):
  - **A self-contradicting design (#2).** The SDD said a failed refund "is retried on the next delivery of the same webhook", while the
    webhook flow Claude had just drawn returns `DUPLICATE` for a repeat delivery and does nothing. Caught on review of the diagram vs the text;
    it led to the `REFUND_PENDING` state, `502` on refund failure and the explicit cut in "What we cut".
  - **A test that proved nothing (#5).** During the duplicate-webhook mutation check, Claude's patch script failed silently and the suite ran
    against unchanged code, so "tests still pass" meant nothing. Caught by reading the output; now every mutation check counts the patched
    sites before trusting a result.
  - **Process slips (#3, #4, #6):** commits mislabelled because the IDE had pre-staged files; a stacked PR merged into its old base instead of
    `main`; the prompt hook logging a helper agent's report as a user prompt. Each was fixed and turned into a rule in CLAUDE.md or the hook.
  - **A missed requirement (#7).** The brief asks for an opening-date-range filter. Claude built it in the api but left it out of the UI,
    then reported the catalog as done. Caught when the user asked for a line-by-line check against the brief; fixed in DVL-00014.
