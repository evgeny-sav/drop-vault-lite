# 0003. Inventory and concurrency

- **Status:** accepted
- **Date:** 2026-12-14

## Context
Invariant 1: `stock >= 0` and `sold + reserved <= stock` under any concurrency.
Required test: 200 parallel reserves by different players on a 20-unit offer give exactly 20 successes.

## Options considered
1. **Atomic conditional UPDATE.** Check and decrement in one statement. No lock is held across round-trips.
2. **`SELECT … FOR UPDATE`.** Lock the row, check in TS, then update. Every request on a hot offer waits in line, and the check lives in app code.
3. **Optimistic version column.** Under 200 racing requests most of them retry. Poor fit for a hot drop.
4. **Redis Lua script.** Fast, but a second source of truth.

## Decision
Option 1, written with Prisma. The offer row keeps `stock`, `available`, `reserved` and `sold`. The reserve is one statement:

```ts
prisma.offer.updateMany({
  where: { id, opensAt: { lte: now }, available: { gte: qty } },
  data:  { available: { decrement: qty }, reserved: { increment: qty } },
}) // count === 0 -> 409 (sold out / not open)
```

It runs in the same transaction as the `reservation` insert, so the 1–3 units are all-or-nothing.
A **DB CHECK** constraint is a backstop: `available >= 0 AND reserved >= 0 AND sold >= 0 AND available + reserved + sold = stock`.
Every stock move (reserve, expire, convert, late re-take) is a single conditional `updateMany` like this one.

## Trade-off accepted
- `available` is stored data that could be derived. The CHECK constraint keeps it consistent, and storing it is what lets Prisma express the condition.
- A request that loses the race gets an immediate 409 rather than queuing. That's correct for a drop: no waiting in line.
- The CHECK constraint catches negative or inconsistent counters, **not lost updates**. A check-then-write version
  (read `available`, then write an absolute value) keeps the counters consistent while overselling. Correctness rests on
  the decrement being **relative and conditional in one statement**. Verified by mutation: swapping in check-then-write
  made proof test 1 fail with 186 "successful" reservations for 20 units.
