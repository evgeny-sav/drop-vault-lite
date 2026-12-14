#!/usr/bin/env bash
# Lint the API contracts in Docker (no local installs): OpenAPI via Redocly, AsyncAPI via the AsyncAPI CLI.
set -euo pipefail
api="$(cd "$(dirname "$0")/../docs/api" && pwd)"
docker run --rm -v "$api":/spec redocly/cli lint --config /spec/redocly.yaml /spec/openapi.yaml /spec/psp-openapi.yaml
# entrypoint override: turn analytics off, then validate (fails on errors)
docker run --rm -v "$api":/app/spec --entrypoint sh asyncapi/cli -c \
  "asyncapi config analytics --disable >/dev/null 2>&1; asyncapi validate /app/spec/asyncapi.yaml --fail-severity error"
