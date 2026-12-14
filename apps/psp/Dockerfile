# Build context: repository root (npm workspaces share one lockfile).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/psp/package.json apps/psp/
RUN npm ci --no-audit --no-fund -w @dropvault/psp -w @dropvault/shared
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/psp apps/psp
WORKDIR /app/apps/psp
RUN npm run build

# Runtime: express only (shared is type-only and erased at compile time).
FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/psp/dist ./dist
ENV NODE_ENV=production
EXPOSE 4000
HEALTHCHECK --interval=5s --timeout=3s --start-period=10s --retries=10 \
  CMD wget -qO- http://127.0.0.1:4000/health || exit 1
CMD ["node", "dist/main.js"]
