# 0005. Payment webhook: idempotency and late success

- **Status:** accepted
- **Date:** 2026-12-14

## Context
Only the webhook confirms a purchase. The same webhook may arrive more than once. A `succeeded` webhook may arrive after the reservation expired and its units were resold.

## Options considered (late success)
1. **Try to take the stock again, else refund.**
2. **Always reject and refund**, even if stock is free.
3. **Always honour.** That oversells, which breaks invariant 1. Ruled out.

## Decision
- **Dedup:** every webhook carries a provider `eventId`. It is inserted into `webhook_events` (unique), and a duplicate gets `200` and does nothing.
  The order's state change is also conditional (`where status = PENDING`), so a different event id for the same payment can't create a second order either.
- **On time:** the reservation goes `ACTIVE → CONVERTED`; stock moves `reserved -= qty, sold += qty`; the order goes `PENDING → PAID`.
- **Late success** (reservation already expired): try `available -= qty, sold += qty` with the same atomic conditional update.
  If it succeeds the order is `PAID`. Otherwise the order becomes `REFUND_PENDING` in the same transaction, and after commit the API calls the PSP refund (safe to call twice).
  If the refund succeeds, `REFUND_PENDING → REFUNDED` and the reply is `200`. If it fails, the reply is **`502`**, so the PSP retries the webhook.
- **Retrying the refund:** a repeat of a known `eventId` normally returns `DUPLICATE`. But if its order is still `REFUND_PENDING`, the refund is tried again.
  This is the only refund retry path.
- **Failed:** the order becomes `FAILED`, and an `ACTIVE` reservation is `RELEASED` at once (ADR-0009).

## Trade-off accepted
- A late payer may be refunded when the units were resold. That's preferable to overselling.
- Refund delivery relies on the PSP retrying the webhook. If the PSP's retries run out, or the mock PSP restarts and loses its in-memory retry queue, the order stays REFUND_PENDING and nothing retries it. It is visible in My purchases and can be found with one query (status = REFUND_PENDING). Cut: a durable outbox with a background refund retry.
