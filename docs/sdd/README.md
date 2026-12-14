# DropVault Lite — Software Design Document

| | |
|---|---|
| **Status** | Draft. Section 4 (data model) is up for review; the other sections come next |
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
_Planned: system context and container (docker compose) diagrams._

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
- `payment.succeeded` after the reservation expired → try to take the stock again; `PAID` if that works, otherwise `REFUNDED` ([ADR-0005](../adr/0005-webhook-idempotency.md)).
- `PAID`, `FAILED` and `REFUNDED` are final. A webhook for an order that is already final is stored in `webhook_events` and does nothing else.
- My purchases = the caller's `orders` (offer, quantity, `created_at`/`paid_at`, status). The filter `player_id = session.player_id` is always applied on the server.

### 4.4 Idempotency ([ADR-0010](../adr/0010-request-idempotency-keys.md))
Each kind of duplicate has one guard:

| Duplicate | Guard | Result for the caller |
|---|---|---|
| Retried `POST /reservations` (double-click, network retry) | `Idempotency-Key` header → unique `(player_id, idempotency_key)` on `reservations` | Same reservation, `200` |
| Retried `POST /checkout` | `Idempotency-Key` header → unique `(player_id, idempotency_key)` on `orders` | Same order and pay URL, `200` |
| Second checkout for the same reservation with a new key | `orders.reservation_id` unique | `409 ALREADY_CHECKED_OUT` |
| Webhook delivered again | `webhook_events.provider_event_id` PK | `200`, nothing else happens |

- The key is a client-generated UUID, **required** on both POSTs (missing → `400`). The client makes one key per user action and reuses it on retries.
- The key row is inserted in the **same transaction** as the stock update, so the key and the hold are created together or not at all.
- If two requests with the same key race, one hits the unique violation. Its transaction (stock change included) rolls back, and it returns the winner's row.
- The same key with a different body (other offer or quantity) → `422 IDEMPOTENCY_KEY_REUSED`. The request is compared against the stored columns, so no request hash is needed.
- A retry returns the resource's **current** state (e.g. a reservation that has since `EXPIRED`), not the original response.

## 5. Key flows
_Planned: sequence diagrams for reserve (with the 200-parallel race), checkout + webhook (incl. duplicate and late success), expiry._

## 6. API
_Planned: endpoint overview here; full contract in `docs/api/openapi.yaml` (written after this data model is approved)._

## 7. Deployment
_Planned: docker compose services (postgres, api, web, psp), ports, env config._

## 8. Testing strategy
_Planned: the two proof tests (no oversell under 200 parallel; expiry + duplicate webhook with a controlled clock)._
