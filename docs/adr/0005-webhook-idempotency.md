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
  If it succeeds the order is `PAID`. Otherwise the order is `REFUNDED`: the mock PSP is told to refund, and the player sees it in My purchases.
- **Failed:** the order becomes `FAILED`, and an `ACTIVE` reservation is `RELEASED` at once (ADR-0009).

## Trade-off accepted
A late payer may be refunded when the units were resold. That's preferable to overselling. The webhook signature check is optional in the brief and is tracked separately.
