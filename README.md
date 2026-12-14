# drop-vault-lite
a small store for limited in-game offer drops. A drop has a fixed number of units and opens at a set time. Players reserve units for a short window, and the purchase completes only when the payment provider confirms it.

## What we cut

- Refund delivery relies on the PSP retrying the webhook. If the PSP's retries run out, or the mock PSP restarts and loses its in-memory retry queue, the order stays REFUND_PENDING and nothing retries it. It is visible in My purchases and can be found with one query (status = REFUND_PENDING). Cut: a durable outbox with a background refund retry.
