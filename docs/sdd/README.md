# DropVault Lite — Software Design Document

| | |
|---|---|
| **Status** | Draft v1. All sections written; the code must match it |
| **Decisions** | [`docs/adr/`](../adr/) · summary in [`DECISIONS.md`](../../DECISIONS.md) |
| **Diagrams** | PlantUML sources in [`diagrams/`](diagrams/). Re-render with `scripts/render-diagrams.sh` |

## 1. Overview
DropVault Lite is a small store for limited in-game offer drops. Each offer has fixed stock and opens at a set time.
Players reserve 1–3 units for a short window (default 5 min). A purchase completes **only** when the mock payment
provider confirms it by webhook.

## 2. Goals and invariants
The invariants are listed in [`CLAUDE.md`](../../CLAUDE.md#invariants-never-violate--these-are-the-point-of-the-task).
The central one: `stock >= 0` and `sold + reserved <= stock` under any concurrency.

## 3. Architecture

### 3.1 System context
![System context](diagrams/context.svg)

### 3.2 Containers
![Containers](diagrams/containers.svg)

- **web** (nginx): serves the React SPA (React, Redux Toolkit + redux-saga, React Router, MUI; [ADR-0016](../adr/0016-web-app-stack.md)) and proxies `/api` and `/socket.io` to the api. The browser sees **one origin** (`localhost:8080`),
  so the `SameSite=Lax` session cookie works and there's no CORS ([ADR-0013](../adr/0013-deployment-and-testing.md)).
- **api** (NestJS): REST, the Socket.IO gateway, the webhook receiver and the scheduler, all in **one instance** (the in-process event bus depends on that, [ADR-0012](../adr/0012-realtime-websockets.md)).
- **psp** (mock): its pay page is opened by the browser (`localhost:4000`). It calls the api over the compose network.
- **postgres**: the `dropvault` database, plus `dropvault_test` for the tests.

### 3.3 api components
![api components](diagrams/components-api.svg)

- **StockService** is the only code that changes the `offers` stock counters. Every change is one conditional `updateMany`.
- **Clock** is injected everywhere time matters. Tests swap in a `FakeClock`.
- **EventBus** publishes only after the transaction commits. The gateway forwards events to sockets.
- **PspClient** wraps the PSP's HTTP API. Tests swap in a fake.

## 4. Data model

![ER model](diagrams/er-model.svg)

### 4.1 Tables
| Table | Purpose | Key constraints |
|---|---|---|
| `players` | 2 seeded players (and players the tests create) | `username` unique; bcrypt `password_hash` |
| `sessions` | Server-side login sessions | PK is the sha-256 of the cookie token (the raw token is never stored) |
| `games` | 2 seeded games | `name` unique |
| `offers` | A drop: price, opening time, pooled stock | `CHECK available + reserved + sold = stock`, all `>= 0` |
| `reservations` | A hold of 1–3 units for a limited time | `CHECK quantity BETWEEN 1 AND 3`; partial unique `(offer_id, player_id) WHERE status='ACTIVE'`; unique `(player_id, idempotency_key)` |
| `orders` | A payment attempt and its result; source of **My purchases** | `reservation_id` unique (one order per reservation); unique `(player_id, idempotency_key)` |
| `webhook_events` | Every webhook delivery we accepted | PK `provider_event_id`, which makes processing idempotent |

### 4.2 Stock counters
`offers` stores four counters, which always satisfy `available + reserved + sold = stock` (enforced by a DB CHECK).
Every stock move is **one conditional `updateMany`** ([ADR-0003](../adr/0003-inventory-concurrency.md)):

| Event | Guard (`where`) | Change |
|---|---|---|
| Reserve q | `opens_at <= now AND available >= q` | `available -= q, reserved += q` |
| Expire / release | reservation `status = ACTIVE` (flipped in the same tx) | `reserved -= q, available += q` |
| Paid in time | reservation `status = ACTIVE` | `reserved -= q, sold += q` |
| Paid late (re-take) | `available >= q` | `available -= q, sold += q` |

### 4.3 Lifecycles

![Reservation lifecycle](diagrams/state-reservation.svg)

![Order lifecycle](diagrams/state-order.svg)

Rules:
- Checkout is only allowed on an `ACTIVE`, unexpired reservation owned by the caller. It creates exactly one `PENDING` order.
- `payment.failed` → order `FAILED`, and if the reservation is still `ACTIVE` it becomes `RELEASED` (units return immediately).
- `payment.succeeded` after the reservation expired → try to take the stock again; `PAID` if that works, otherwise `REFUND_PENDING`, then `REFUNDED` once the PSP refund succeeds ([ADR-0005](../adr/0005-webhook-idempotency.md)).
- `PAID`, `FAILED` and `REFUNDED` are final. A webhook for an order that is already final is stored in `webhook_events` and does nothing else.
- `REFUND_PENDING` is not final: a redelivered webhook (same `eventId`) for such an order retries the refund instead of returning `DUPLICATE`.
- My purchases = the caller's `orders` (offer, quantity, `created_at`/`paid_at`, status). The filter `player_id = session.player_id` is always applied on the server.

### 4.4 Idempotency ([ADR-0010](../adr/0010-request-idempotency-keys.md))
Each kind of duplicate has one guard:

| Duplicate | Guard | Result for the caller |
|---|---|---|
| Retried `POST /api/v1/reservations` (double-click, network retry) | `Idempotency-Key` header → unique `(player_id, idempotency_key)` on `reservations` | Same reservation, `200` |
| Retried `POST /api/v1/orders` (checkout) | `Idempotency-Key` header → unique `(player_id, idempotency_key)` on `orders` | Same order and pay URL, `200` |
| Second checkout for the same reservation with a new key | `orders.reservation_id` unique | `409 ALREADY_CHECKED_OUT` |
| Webhook delivered again | `webhook_events.provider_event_id` PK | `200`, nothing else happens |

- The key is a client-generated UUID, **required** on both POSTs (missing → `400`). The client makes one key per user action and reuses it on retries.
- The key row is inserted in the **same transaction** as the stock update, so the key and the hold are created together or not at all.
- If two requests with the same key race, one hits the unique violation. Its transaction (stock change included) rolls back, and it returns the winner's row.
- The same key with a different body (other offer or quantity) → `422 IDEMPOTENCY_KEY_REUSED`. The request is compared against the stored columns, so no request hash is needed.
- A retry returns the resource's **current** state (e.g. a reservation that has since `EXPIRED`), not the original response.

## 5. Key flows

### 5.1 Reserve
![Reserve](diagrams/seq-reserve.svg)

- The stock check and decrement are **one statement**. Under READ COMMITTED, Postgres re-checks the `WHERE` against the latest row version
  after waiting for the row lock, so concurrent reserves can't both pass the check on stale data.
- "0 rows updated" can mean not open yet or sold out. A follow-up read of the offer picks `NOT_OPEN` or `SOLD_OUT` for the error. That read only picks the message; it never changes stock.
- **Lock order** is the same in every path: reservation rows, then the offer row (reserve with lazy expiry, sweeper, webhook). This prevents deadlocks.

### 5.2 Checkout and webhook
![Checkout and webhook](diagrams/seq-checkout-webhook.svg)

- The browser's return from the PSP (`303 → /orders/{id}`) only **shows** the status. The order page waits for `order.updated` or re-fetches.
- The PSP call happens **outside** the DB transaction. If it fails, the `PENDING` order is deleted and the hold stays active, so a retry with the same key can try again.
- `orders.pay_url` is stored so that a replay of `POST /orders` with the same key returns the same `payUrl`.
- The refund call to the PSP runs after commit, with the order in `REFUND_PENDING`. Success → `REFUNDED`, `200`. Failure → **`502`**, so the PSP
  redelivers the same event, which retries the refund (the PSP refund is safe to call twice).
- **Cut** ([README](../../README.md#what-we-cut)): Refund delivery relies on the PSP retrying the webhook. If the PSP's retries run out, or the mock PSP restarts and loses its in-memory retry queue, the order stays REFUND_PENDING and nothing retries it. It is visible in My purchases and can be found with one query (status = REFUND_PENDING). Cut: a durable outbox with a background refund retry.

### 5.3 Expiry and drop opening
![Expiry](diagrams/seq-expiry.svg)

The sweeper, the lazy release in reserve and the webhook all use the same `release(reservation, status)` function. It is guarded by
`WHERE status = 'ACTIVE'`, so exactly one of them wins.

## 6. API
Contracts (hand-written, design-first, linted by `scripts/lint-api.sh`):
- [`docs/api/openapi.yaml`](../api/openapi.yaml): store REST API, `/api/v1` ([ADR-0011](../adr/0011-api-conventions.md))
- [`docs/api/asyncapi.yaml`](../api/asyncapi.yaml): Socket.IO real-time events ([ADR-0012](../adr/0012-realtime-websockets.md))
- [`docs/api/psp-openapi.yaml`](../api/psp-openapi.yaml): the mock payment provider's own API ([ADR-0007](../adr/0007-mock-psp-service.md))

### 6.1 REST endpoints (`/api/v1`)
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/auth/login` | – | Sets the `dv_session` httpOnly cookie |
| POST | `/auth/logout` | session | Deletes the session |
| GET | `/me` | session | Current player |
| GET | `/me/purchases` | session | My purchases. Always filtered by the session's player, cursor paging |
| GET | `/games` | – | Filter options |
| GET | `/offers` | – | `q`, `gameId`, `category[]`, `opensFrom`, `opensTo`, `live`, cursor paging, `serverTime` |
| GET | `/offers/{id}` | – | One offer + `serverTime` |
| POST | `/reservations` | session + `Idempotency-Key` | 1–3 units, all-or-nothing. `201` new / `200` replay |
| GET | `/reservations/{id}` | session | Own only, otherwise `404` |
| POST | `/orders` | session + `Idempotency-Key` | Checkout `{ reservationId }` → `{ order, payUrl }` |
| GET | `/orders/{id}` | session | Own only. Used by the pay-return page |
| POST | `/webhooks/payments` | `X-PSP-Signature` (HMAC) | The **only** way an order leaves `PENDING` |
| GET | `/health` | – | Liveness + DB |

Errors are `application/problem+json` with a `code` (e.g. `SOLD_OUT`, `NOT_OPEN`, `RESERVATION_NOT_ACTIVE`, `IDEMPOTENCY_KEY_REUSED`).

### 6.2 Real-time events (Socket.IO, `/socket.io`)
| Event | Audience | Payload | Sent when |
|---|---|---|---|
| `offer.stock` | everyone | `offerId`, `stockLevels`, `at` | After any stock move commits |
| `offer.opened` | everyone | `offerId`, `opensAt` | Scheduler tick sees `opensAt` pass |
| `reservation.updated` | room `player:{id}` | `reservationId`, `offerId`, `status`, `at` | CONVERTED / EXPIRED / RELEASED |
| `order.updated` | room `player:{id}` | `orderId`, `status`, `at` | Webhook moves the order to PAID / FAILED / REFUND_PENDING / REFUNDED |

Events are hints sent after commit. The client re-fetches over REST on connect and reconnect, and discards events older than its last fetch (`at`).

- Implemented by `apps/api/src/realtime/` (gateway + an origin-checking Socket.IO adapter); tested in [`apps/api/test/realtime.test.ts`](../../apps/api/test/realtime.test.ts).
- The room comes from the session cookie only. A handshake from a foreign `Origin` is refused, logout disconnects the session's sockets,
  and an expired session gets no private events (invariant 7 holds on the socket as on REST).

## 7. Deployment
`docker compose up --build` starts everything. On start the api runs `prisma migrate deploy` and then **re-seeds** the demo data
(wipe + seed on every start, [ADR-0014](../adr/0014-scaffold-tooling-and-seed.md)).

| Service | Image | Host port | Notes |
|---|---|---|---|
| `web` | nginx + built SPA | 8080 | Proxies `/api`, `/socket.io` → `api:3000` |
| `api` | Node 22 + NestJS 12 (ESM) + Prisma 7 | 3000 | Swagger UI `/docs`. Healthcheck `/api/v1/health` |
| `psp` | Node 22 | 4000 | Pay page; webhook → `api:3000` |
| `postgres` | postgres:16-alpine | 5432 | `docker/postgres/init-test-db.sql` creates `dropvault_test` |
| `api-test` | same as api (profile `test`) | – | `docker compose run --rm api-test` (Vitest) |

| Env (api) | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgresql://…/dropvault` | Prisma |
| `RESERVATION_TTL_MINUTES` | `5` | Hold length (brief: configurable, default 5) |
| `SWEEP_INTERVAL_MS` | `1000` | Scheduler tick (expire holds, open drops) |
| `PSP_INTERNAL_URL` | `http://psp:4000` | api → PSP |
| `PSP_PUBLIC_URL` | `http://localhost:4000` | Used to build `payUrl` for the browser |
| `PSP_WEBHOOK_SECRET` | dev value | HMAC shared with the PSP |
| `WEB_PUBLIC_URL` | `http://localhost:8080` | `returnUrl` after payment |
| `SESSION_TTL_HOURS` | `24` | Session lifetime |

**Seed** (re-run on every start): 2 games, ~40 offers across 3 categories, 2 players: `alice`/`alice123`, `bob`/`bob123` ([README](../../README.md#test-logins)).
Opening times are relative to start time, so every demo has drops that are live, opening within a few minutes, and opening later.
A restart therefore clears reservations, orders and sessions.

## 8. Testing strategy
Vitest + SWC ([ADR-0015](../adr/0015-nestjs12-esm-vitest.md)). The Nest app boots **in-process** with real HTTP (supertest) against a **real Postgres** (`dropvault_test`, migrated before the run).
Two providers are swapped: `Clock` → `FakeClock`, `PspClient` → a fake. Run it with `docker compose run --rm api-test` ([ADR-0013](../adr/0013-deployment-and-testing.md)).

### 8.1 Proof test 1: no oversell ([`apps/api/test/proof-no-oversell.test.ts`](../../apps/api/test/proof-no-oversell.test.ts))
1. Create an offer with `stock = 20` and `opensAt` in the past, plus **200 players with sessions** (inserted directly, not via login, to keep it fast).
2. Fire **200 parallel** `POST /reservations {qty: 1}`, one per player, each with its own `Idempotency-Key`.
3. Assert exactly **20 × `201`** and **180 × `409 SOLD_OUT`**. In the DB: `available = 0`, `reserved = 20`, `sold = 0`, and 20 `ACTIVE` reservations.
4. Validated by mutation: a check-then-write `take()` makes this test fail (186 successes for 20 units), see ADR-0003.

### 8.2 Proof test 2: expiry and duplicate webhook (controlled clock, no real waiting)
Expiry half: [`apps/api/test/proof-expiry.test.ts`](../../apps/api/test/proof-expiry.test.ts) (sweeper, lazy on reserve, lazy on read, no renewal).
Duplicate-webhook half: [`apps/api/test/proof-duplicate-webhook.test.ts`](../../apps/api/test/proof-duplicate-webhook.test.ts) (same event twice, and the same event redelivered 5 times in parallel).
The mock PSP's own behaviour (signing, "deliver twice", redelivery with backoff, refunds) is tested in [`apps/psp/test/psp.test.ts`](../../apps/psp/test/psp.test.ts).

- **Expiry:** reserve 2 units → `FakeClock.advance(TTL + 1s)` → `scheduler.runOnce()` → the reservation is `EXPIRED` and `available` is back to its starting value.
- **Duplicate webhook:** reserve → checkout → post the same signed `payment.succeeded` webhook **twice** (same `eventId`).
  Both get `200` (`PROCESSED`, then `DUPLICATE`). Exactly **one** order, status `PAID`, and `sold = qty`.

### 8.3 Extra (if time allows)
Late success with stock re-taken and with no stock (`REFUND_PENDING` → `REFUNDED`; refund failure → `502` → a redelivery retries the refund), another player's purchases giving `404`, idempotent replay of reserve and checkout,
and a CI job that diffs the generated OpenAPI spec against `docs/api/openapi.yaml` ([ADR-0008](../adr/0008-docs-sdd-openapi.md)).
