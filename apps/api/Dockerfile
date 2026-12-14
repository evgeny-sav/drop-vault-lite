# Build context: repository root (npm workspaces share one lockfile).
FROM node:22-alpine AS build
WORKDIR /app

# 1. Dependencies only (cached while package files don't change).
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN npm ci --no-audit --no-fund -w @dropvault/api -w @dropvault/shared

# 2. Sources, Prisma client, compile.
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
# The hand-written OpenAPI contract, served by Swagger UI at /docs (ADR-0008).
COPY docs/api /app/docs/api
WORKDIR /app/apps/api
RUN npx prisma generate && npm run build

# Runtime keeps dev dependencies on purpose: `prisma migrate deploy` and the TypeScript seed (tsx) run at start,
# and the same image runs the test suite (api-test service).
ENV NODE_ENV=production
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=3s --start-period=20s --retries=10 \
  CMD wget -qO- http://127.0.0.1:3000/api/v1/health || exit 1
# Migrate, re-seed the demo data (wipe + seed on every start, ADR-0014), then serve.
CMD ["sh", "-c", "npx prisma migrate deploy && npx tsx prisma/seed.ts && node dist/main.js"]
