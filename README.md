# drop-vault-lite
a small store for limited in-game offer drops. A drop has a fixed number of units and opens at a set time. Players reserve units for a short window, and the purchase completes only when the payment provider confirms it.

## Run it

Requires Docker.

```bash
docker compose up --build            # open http://localhost:8080 (web), api :3000, mock PSP :4000; re-seeds demo data on start
docker compose run --rm api-test     # test suite against a separate dropvault_test database
```

- API: http://localhost:3000/api/v1 · **Swagger UI: http://localhost:3000/docs** (the hand-written contract `docs/api/openapi.yaml`)

- Mock payment provider: http://localhost:4000. Checkout sends you to its pay page with **Succeed** / **Fail** buttons and a
  *deliver the webhook twice* box (the store still creates one order). Start with `PSP_FAIL_REFUNDS=true docker compose up` to see a
  failed refund leave an order `REFUND_PENDING`.

- Live updates: Socket.IO at `ws://localhost:3000/socket.io` (events in `docs/api/asyncapi.yaml`). Stock changes and drop openings
  go to everyone; a player's reservation and order changes go only to that player's sockets (session cookie on the handshake).

- **Web app: http://localhost:8080** (React, Redux Toolkit + redux-saga, React Router, MUI). Log in with a test login below.
  Drops (search, game/category filters, opening date range, "live now", countdowns, live stock), reserve 1–3 units with a hold countdown,
  checkout on the mock PSP, an order page that follows the webhook result, and My purchases.

## Test logins

Seeded on every start by [`apps/api/prisma/seed.ts`](apps/api/prisma/seed.ts). No registration needed.

| Player | Username | Password |
|---|---|---|
| Alice | `alice` | `alice123` |
| Bob | `bob` | `bob123` |

Each player sees only their own purchases (enforced on the server).

### Local database (development only)

| | |
|---|---|
| Host / port | `localhost:5432` |
| User / password | `dropvault` / `dropvault` |
| Databases | `dropvault` (app), `dropvault_test` (tests) |
| URL | `postgresql://dropvault:dropvault@localhost:5432/dropvault` |

These are throwaway local credentials defined in `docker-compose.yml`, not secrets. The same goes for the webhook signing secret shared by api and psp (`PSP_WEBHOOK_SECRET`, default `dev-webhook-secret-change-me`).

## What we cut

- Refund delivery relies on the PSP retrying the webhook. If the PSP's retries run out, or the mock PSP restarts and loses its in-memory retry queue, the order stays REFUND_PENDING and nothing retries it. It is visible in My purchases and can be found with one query (status = REFUND_PENDING). Cut: a durable outbox with a background refund retry.
- One api instance: live events use an in-process bus, so scaling out would need the Socket.IO Redis adapter (ADR-0012).
- No browser end-to-end test: the proofs are api HTTP tests against real Postgres; the web app has unit and saga tests and was checked by hand.
- No list of my active holds: a hold shows on the drop page where it was made; after a refresh it simply expires if unpaid.
- The OpenAPI-generated-vs-hand-written diff (ADR-0008) is not automated; the hand-written contract is the source of truth.
