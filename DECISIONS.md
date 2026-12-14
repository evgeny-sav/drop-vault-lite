# DECISIONS.md

Short summary of the required decisions. Full reasoning is in [`docs/adr/`](docs/adr/).

## 1. Inventory and concurrency
_TBD — phase 1._

## 2. Reservation expiry
_TBD — phase 1._

## 3. Webhooks: idempotency and late `succeeded` after expiry/resale
_TBD — phase 1._

## AI workflow
- **Setup:** [ADR-0001](docs/adr/0001-ai-workflow.md). CLAUDE.md sets the invariants and a plan → approve → slice → commit loop.
  A `UserPromptSubmit` hook writes every prompt to `AI_LOG.md`.
- **Where Claude was wrong and how it was caught:** _TBD — tracked in `docs/ai-mistakes.md` as it happens._
