# One image per app, always built from the repo root: docker build --target api|web .
# turbo prune keeps only the app's workspace slice so lockfile installs stay small and cacheable.

FROM node:22-alpine AS base
RUN npm install -g pnpm@12.23.0 turbo@2.11.13
# BuildKit cache mounts shared by every build: the pnpm store and Prisma's engine downloads (its postinstall fetches
# the migration engine), so both download once instead of on every rebuild.
ENV PNPM_STORE_DIR=/pnpm-store
WORKDIR /repo

FROM base AS pruner
ARG APP
COPY . .
RUN turbo prune ${APP} --docker

FROM base AS builder
ARG APP
# Baked into the Next.js rewrite at build time; unused by the api build.
ARG API_URL=http://api:4000
ENV API_URL=${API_URL}
ENV NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1
COPY --from=pruner /repo/out/json/ .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store --mount=type=cache,id=prisma-engines,target=/root/.cache/prisma pnpm install --frozen-lockfile --store-dir /pnpm-store
COPY --from=pruner /repo/out/full/ .
RUN turbo run build --filter=${APP}

# ---- migrate: prisma migrate deploy, then the idempotent seed, then exit (compose: build arg APP=@app/db) ----
FROM base AS migrate
# Prisma's schema engine needs OpenSSL on Alpine.
RUN apk add --no-cache openssl
COPY --from=pruner /repo/out/json/ .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store --mount=type=cache,id=prisma-engines,target=/root/.cache/prisma pnpm install --frozen-lockfile --store-dir /pnpm-store
COPY --from=pruner /repo/out/full/ .
COPY --from=pruner /repo/fixtures ./fixtures
RUN pnpm --filter @app/db generate
CMD ["sh", "-c", "pnpm --filter @app/db migrate:deploy && pnpm --filter @app/db seed"]

# ---- api ----
# The apps bundle the @app/* workspace packages (tsdown), so those are devDependencies: the production install below
# brings only the real runtime externals (express, bullmq, prisma, pg, ...), not e.g. the Gemini SDK into the api.
FROM base AS api-deps
COPY --from=pruner /repo/out/json/ .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store --mount=type=cache,id=prisma-engines,target=/root/.cache/prisma pnpm install --frozen-lockfile --store-dir /pnpm-store --prod --filter api

FROM node:22-alpine AS api
WORKDIR /repo
ENV NODE_ENV=production
COPY --from=api-deps /repo/node_modules ./node_modules
COPY --from=api-deps /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /repo/apps/api/package.json ./apps/api/package.json
COPY --from=builder /repo/apps/api/dist ./apps/api/dist
USER node
EXPOSE 4000
CMD ["node", "apps/api/dist/main.mjs"]

# ---- worker ----
FROM base AS worker-deps
COPY --from=pruner /repo/out/json/ .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store --mount=type=cache,id=prisma-engines,target=/root/.cache/prisma pnpm install --frozen-lockfile --store-dir /pnpm-store --prod --filter worker

FROM node:22-alpine AS worker
WORKDIR /repo
ENV NODE_ENV=production
COPY --from=worker-deps /repo/node_modules ./node_modules
COPY --from=worker-deps /repo/apps/worker/node_modules ./apps/worker/node_modules
COPY --from=builder /repo/apps/worker/package.json ./apps/worker/package.json
COPY --from=builder /repo/apps/worker/dist ./apps/worker/dist
USER node
CMD ["node", "apps/worker/dist/main.mjs"]

# ---- web ----
FROM node:22-alpine AS web
WORKDIR /repo
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=builder --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
