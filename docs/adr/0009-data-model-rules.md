# 0009. Data model rules

- **Status:** accepted
- **Date:** 2026-12-14

## Context
Open questions from the data-model review. See [`docs/sdd/README.md` §4](../sdd/README.md#4-data-model).

## Options considered and decisions
1. **Failed payment:** release the hold at once, or keep it until expiry and allow a retry.
   → **Release at once.** Order `FAILED`, reservation `RELEASED`, units back in stock. One reservation = one payment attempt (`orders.reservation_id` unique).
2. **Holds per player:** several `ACTIVE` reservations per offer, or only one.
   → **One `ACTIVE` reservation per player per offer** (partial unique index). One player can't drain a drop 3 units at a time.
3. **Login:** username and password, or choosing a player with no password.
   → **Username + password**, seeded with bcrypt hashes. Test logins are listed in the README.
4. **Games:** a `games` table, or a text field on offer.
   → **`games` table**, with the filter list served by the API.

## Trade-off accepted
- After a failed payment the player must reserve again, and may lose the units to someone else. Stock is freed fast during a hot drop.
- The one-hold rule goes beyond what the brief asks; it doesn't affect the 200-parallel test (200 different players).
