# 0011. HTTP API conventions

- **Status:** accepted
- **Date:** 2026-12-14

## Options considered
- **Shape:** `/api/v1` + `POST /orders` / `/api/v1` + `POST /reservations/{id}/checkout` / no version prefix.
- **Errors:** RFC 9457 `application/problem+json` / a custom `{ error: { code, message } }`.
- **Pagination:** limit/offset / cursor / none.

## Decision
- All endpoints under **`/api/v1`**. Checkout = **`POST /api/v1/orders { reservationId }`**, which returns the order and the PSP `payUrl`.
- Errors are **RFC 9457 problem+json** with a machine-readable `code` (e.g. `SOLD_OUT`, `NOT_OPEN`). The UI branches on `code`, never on the message text.
- **Cursor pagination** on lists: `?limit=&cursor=`, response `{ items, nextCursor }`. The cursor is an opaque base64url of the sort key
  (offers: `(opens_at, id)` ascending; purchases: `(created_at, id)` descending). No total count.
- Responses that drive countdowns include `serverTime`, so the client corrects for its own clock being off.
- Another player's resource returns `404`, not `403`, so the API doesn't reveal that it exists.
- The contract is [`docs/api/openapi.yaml`](../api/openapi.yaml), hand-written first. The spec `@nestjs/swagger` generates is diffed against it (ADR-0008).

## Trade-off accepted
- Cursors give stable paging during a live drop (no skipped or duplicate rows), but no "page N of M" and no total.
- The `/v1` prefix costs a few characters and buys room to change the API later.
