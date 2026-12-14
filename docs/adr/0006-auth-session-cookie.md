# 0006. Authentication

- **Status:** accepted
- **Date:** 2026-12-14

## Options considered
1. **Server session + httpOnly cookie** holding a random token.
2. **JWT bearer token** held in the SPA.

## Decision
Option 1. `POST /auth/login` checks a seeded player's credentials, creates a `sessions` row and sets an httpOnly, SameSite=Lax cookie
(`Secure` when `COOKIE_SECURE=true`). The cookie holds 32 random bytes (base64url), and the `sessions` row is keyed by their SHA-256, so
the raw token is never stored. The cookie is **not signed**: an unguessable random token that's only stored hashed gains nothing from a
signature. An unknown username is checked against a dummy bcrypt hash, so it's rejected as slowly as a wrong password.
A Nest guard resolves the player. "My purchases" always filters by the session's player id and never takes a player id from the client.

## Trade-off accepted
Stateful: one DB lookup per request. In exchange we get logout and revocation, and the token is never readable by JS.
