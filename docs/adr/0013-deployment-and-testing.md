# 0013. Deployment topology and test setup

- **Status:** accepted; test runner superseded by [ADR-0015](0015-nestjs12-esm-vitest.md) (Vitest instead of Jest)
- **Date:** 2026-12-14

## Options considered
- **Web serving:** nginx with one origin (SPA plus a proxy for `/api` and `/socket.io`) / Vite dev server / separate origins with CORS.
- **Test runner:** Jest / Vitest.
- **Proof-test level:** HTTP + real Postgres / service level + real Postgres.
- **Test DB:** a compose test service with a `dropvault_test` database / Testcontainers.

## Decision
- **nginx, one origin** (`localhost:8080`). It serves the production SPA build and proxies `/api` and `/socket.io` (WebSocket upgrade) to `api:3000`.
  The PSP stays on its own origin (`localhost:4000`), like a real provider.
- ~~**Jest**~~ → **Vitest**, see ADR-0015.
- **HTTP-level proof tests**: the app runs in-process, called with supertest, against a real Postgres. `Clock` and `PspClient` are replaced with fakes.
- **`api-test` compose service** (profile `test`) uses the `dropvault_test` database in the same postgres container. Reviewers and CI run the same command:
  `docker compose run --rm api-test`.

## Trade-off accepted
- Reviewers run the production build, not hot reload. Local dev can still use `vite dev` outside compose.
- The tests share the postgres container with the running app (a separate database). They're isolated by name rather than by container.
- HTTP-level tests are slower than service calls, but they also cover the session guard, validation and the error mapping.
