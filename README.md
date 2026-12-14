# drop-vault-lite
a small store for limited in-game offer drops. A drop has a fixed number of units and opens at a set time. Players reserve units for a short window, and the purchase completes only when the payment provider confirms it.

## Run it

Requires Docker.

```bash
docker compose up --build            # postgres + api on http://localhost:3000 (re-seeds demo data on every start)
docker compose run --rm api-test     # test suite against a separate dropvault_test database
```

- API: http://localhost:3000/api/v1 · **Swagger UI: http://localhost:3000/docs** (the hand-written contract `docs/api/openapi.yaml`)

_The web app (http://localhost:8080) and the mock payment provider (http://localhost:4000) are being added._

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

These are throwaway local credentials defined in `docker-compose.yml`, not secrets.

## What we cut

- Refund delivery relies on the PSP retrying the webhook. If the PSP's retries run out, or the mock PSP restarts and loses its in-memory retry queue, the order stays REFUND_PENDING and nothing retries it. It is visible in My purchases and can be found with one query (status = REFUND_PENDING). Cut: a durable outbox with a background refund retry.
