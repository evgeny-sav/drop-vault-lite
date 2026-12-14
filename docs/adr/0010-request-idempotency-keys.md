# 0010. Idempotency keys on reserve and checkout requests

- **Status:** accepted
- **Date:** 2026-12-14

## Context
A double-click or a network retry must not reserve or buy twice. The data model already blocks duplicates
(one ACTIVE hold per player per offer, one order per reservation, unique webhook event id), but a retried request
then gets a 409, and the client can't tell "your first try succeeded" from "you were refused".
Stock is pooled (N identical units), and numbered stock is out of scope (brief §7).

## Options considered
- **Scope:** a key per request / a key per unit (numbered stock, out of scope) / only a SKU code on the offer (identifies offers, doesn't stop duplicates).
- **Storage:** a column on the resource / a generic `idempotency_keys` table that stores and replays responses (Stripe style).

## Decision
- A required `Idempotency-Key` header (client-generated UUID, one per user action) on `POST /api/v1/reservations` and `POST /api/v1/orders` (checkout; path set in ADR-0011).
- Stored as `idempotency_key` on `reservations` and `orders`, with `UNIQUE (player_id, idempotency_key)`, and inserted in the
  same transaction as the stock change.
- Retry with the same key → `200` with the existing resource in its current state. Same key with a different body → `422`.
- Webhooks keep their own provider event id (ADR-0005).

## Trade-off accepted
- A retry doesn't replay the original response byte for byte; it returns the resource's current state, which is more useful anyway (e.g. EXPIRED).
- The key is only scoped to these two endpoints. Any new POST endpoint needs its own key column, unlike a generic table.
