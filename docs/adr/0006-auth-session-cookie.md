# 0006. Authentication

- **Status:** accepted
- **Date:** 2026-12-14

## Options considered
1. **Server session + signed httpOnly cookie.**
2. **JWT bearer token** held in the SPA.

## Decision
Option 1. `POST /auth/login` checks a seeded player's credentials, creates a `sessions` row and sets an httpOnly, SameSite=Lax cookie.
A Nest guard resolves the player. "My purchases" always filters by the session's player id and never takes a player id from the client.

## Trade-off accepted
Stateful: one DB lookup per request. In exchange we get logout and revocation, and the token is never readable by JS.
