# 0007. Mock payment provider as a separate service

- **Status:** accepted
- **Date:** 2026-12-14

## Options considered
1. **Separate container** (`apps/psp`).
2. **A module inside the API.**

## Decision
Option 1. The PSP hosts the fake pay page (Succeed / Fail) and calls `POST /webhooks/payments` on the API over the network, like a real provider.
It can deliver a webhook twice on demand, to demo idempotency. The browser redirect back to the store only shows status and never confirms anything.

## Trade-off accepted
One more container and some config (URLs between services). In return, the rule that only the webhook confirms is a real network boundary that shows up in the diagrams.
