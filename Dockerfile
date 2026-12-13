# syntax=docker/dockerfile:1.7

# Build on Debian for predictable native tooling, run on Alpine for size.
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --fund=false

FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NODE_ENV=production
RUN npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    SMB2GO_DATA_DIR=/data

WORKDIR /app
RUN mkdir -p /data && chown 1000:1000 /data

# Nitro bundles the server, including the SMB client, so runtime deps are not
# needed in the image.
COPY --from=build --chown=1000:1000 /app/.output ./.output
COPY --from=build --chown=1000:1000 /app/package.json ./package.json

# The runtime only needs the node binary. Removing npm/corepack cuts size and
# removes their bundled dependency trees from the attack surface.
RUN rm -rf /usr/local/lib/node_modules/npm \
           /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /usr/local/bin/yarn /usr/local/bin/pnpm

USER 1000:1000

VOLUME ["/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["node", "--disable-warning=ExperimentalWarning", ".output/server/index.mjs"]
