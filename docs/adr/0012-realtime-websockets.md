# 0012. Real-time updates over WebSockets

- **Status:** accepted
- **Date:** 2026-12-14

## Context
Live stock is optional in the brief. We want players never to act on stale state: stock moving, drops opening,
and their own reservation and order changing when the webhook lands. Correctness must **not** depend on the socket.

## Options considered
- **Transport:** polling / SSE / WebSockets. **Library:** Socket.IO / native `ws`.
- **Event source:** in-process event bus after commit / Postgres `LISTEN/NOTIFY` triggers.
- **Docs:** AsyncAPI 3.0 file / an SDD section only.

## Decision
- **Socket.IO gateway** in the API (`@nestjs/platform-socket.io`), path `/socket.io`.
- Events:
  - public `offer.stock { offerId, stockLevels, at }` after every stock move
  - public `offer.opened { offerId, opensAt }` when a drop opens (from the same scheduler tick as the sweeper)
  - private `reservation.updated` and `order.updated`, sent only to room `player:{id}`. The handshake is authenticated with the session cookie, and anonymous sockets get public events only.
- Services publish to an **in-process event bus only after the DB transaction commits**, and the gateway forwards. Events are **hints**:
  REST stays the source of truth, and the client re-fetches on connect or reconnect.
- **Origin check** on the handshake (`REALTIME_ALLOWED_ORIGINS`, default the web app's origin). Browsers don't apply CORS to
  WebSockets, so without it another site could open a socket that carries the player's cookie (cross-site WebSocket hijacking).
  A handshake with no `Origin` header (same-origin polling, or a non-browser client that has no player's cookie) is allowed.
- **A socket ends with its session:** logout disconnects that session's sockets, and a private event is never sent to a socket
  whose session has expired (checked against the injectable clock); that socket is disconnected instead.
- Documented in [`docs/api/asyncapi.yaml`](../api/asyncapi.yaml) (AsyncAPI 3.0), reusing the OpenAPI schemas.

## Trade-off accepted
- A single API instance: the in-process bus doesn't fan out across instances. Scaling out would add the Socket.IO Redis adapter
  (documented, not built).
- Events can be missed while disconnected, which is why the client re-fetches on reconnect and never trusts an event over REST.
