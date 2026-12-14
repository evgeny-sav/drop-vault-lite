# 0008. SDD, diagrams and API contract

- **Status:** accepted
- **Date:** 2026-12-14

## Options considered
- **Diagrams:** `.puml` plus committed SVG / `.puml` only / PlantUML proxy URLs.
- **OpenAPI:** design-first YAML / code-first (`@nestjs/swagger`) / both.

## Decision
- SDD in `docs/sdd/`. PlantUML sources in `docs/sdd/diagrams/*.puml`, rendered to committed SVG by an npm script using the `plantuml/plantuml` Docker image (no local Java needed).
- **OpenAPI, both ways:** `docs/api/openapi.yaml` is hand-written and approved **after the data model** and before the code. The API also generates a spec from `@nestjs/swagger` decorators, and a test/CI step diffs the generated spec against the YAML, so docs and code can't drift apart. Swagger UI is served at `/docs`.

## Trade-off accepted
Keeping two specs and diffing them is more work than either one alone. In exchange the contract is reviewed before code exists and is proven to match afterwards.
The SVGs must be re-rendered whenever a `.puml` changes; the npm script makes that one command.
