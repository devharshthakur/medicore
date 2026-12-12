FROM ghcr.io/voidzero-dev/vite-plus:1.10.0 AS base
RUN sudo mkdir -p /app && sudo chown vp:vp /app
WORKDIR /app

FROM base AS prune
COPY --chown=vp:vp . .
RUN vp dlx turbo@2.11.14 prune @medcore/web @medcore/api @medcore/db @medcore/seed --docker

FROM base AS workspace
ENV CI=true
COPY --from=prune --chown=vp:vp /app/out/json/ .
RUN vp node -e "const fs = require('node:fs'); const p = require('./package.json'); delete p.scripts.prepare; fs.writeFileSync('package.json', JSON.stringify(p, null, 2));"
RUN vp install --frozen-lockfile
COPY --from=prune --chown=vp:vp /app/out/full/ .

FROM workspace AS build
RUN vp exec turbo run build --filter=@medcore/web --filter=@medcore/api

FROM workspace AS migrate
WORKDIR /app/packages/db
CMD ["vp", "run", "db:migrate"]

FROM workspace AS seed
WORKDIR /app
CMD ["vp", "run", "@medcore/seed#seed", "--bootstrap"]

FROM node:26.15.0-bookworm-slim AS web
WORKDIR /app
ENV NODE_ENV=production NITRO_HOST=0.0.0.0 NITRO_PORT=3000
COPY --from=build --chown=node:node /app/apps/web/.output ./.output
USER node
CMD ["node", ".output/server/index.mjs"]

FROM node:26.15.0-bookworm-slim AS api
WORKDIR /app
ENV NODE_ENV=production NITRO_HOST=0.0.0.0 NITRO_PORT=8000
COPY --from=build --chown=node:node /app/apps/api/.output ./.output
USER node
CMD ["node", ".output/server/index.mjs"]
