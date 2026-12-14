# 0004. Reservation expiry

- **Status:** accepted
- **Date:** 2026-12-14

## Context
A hold lasts X minutes (default 5, configurable), can't be extended, and its units go back to stock on expiry.
Required test: with a controlled clock and no real waiting, an unpaid reservation expires and its units return.

## Options considered
1. **DB rows + lazy expiry + sweeper.**
2. **Sweeper only.**
3. **Lazy only.**
4. **Redis TTL keys.** The key vanishes, but the stock counter in Postgres still has to be fixed up. Rejected (ADR-0002).

## Decision
Option 1. Reservations live in Postgres with `expires_at = created_at + RESERVATION_TTL_MINUTES`.
- **Lazy:** before a reserve, checkout or webhook touches an offer, its expired `ACTIVE` reservations are released in the same transaction.
- **Sweeper:** an interval job (every few seconds) releases all expired holds, so stock comes back even with no traffic.
- **Release** is conditional (`updateMany where status = ACTIVE and expires_at <= now`), so the sweeper, lazy expiry and the webhook can race safely: exactly one of them wins.
- All time comes from an injectable `Clock`. Tests use a fake clock and call the release function directly.

## Trade-off accepted
Two places run expiry, but both share one release function. Between sweeps, an expired hold may still show as held in the UI for up to one interval; correctness doesn't depend on that because of the lazy path.
