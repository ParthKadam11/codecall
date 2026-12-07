FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
# Re-link workspace packages after full source copy (pnpm symlinks break otherwise).
RUN pnpm install --frozen-lockfile \
  && pnpm --filter @codecall/shared build \
  && test -f packages/shared/dist/index.js \
  && test -f packages/shared/dist/index.d.ts \
  && pnpm --filter @codecall/server build \
  && pnpm --filter @codecall/web build \
  && pnpm --filter @codecall/server deploy --prod /deploy

# Production API - pruned server + shared runtime deps only (no web/dev toolchain).
FROM node:22-bookworm-slim AS server
WORKDIR /app
ENV NODE_ENV=production
ENV DATA_DIR=/data
ENV PORT=8787
ENV HOST=0.0.0.0
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=build /deploy ./
RUN mkdir -p /data
VOLUME ["/data"]
EXPOSE 8787
CMD ["node", "dist/index.js"]

FROM caddy:2-alpine AS web
COPY --from=build /app/apps/web/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile
