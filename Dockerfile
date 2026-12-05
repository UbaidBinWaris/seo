# syntax=docker/dockerfile:1
# SEO Studio production image, used by deploy/compose.yaml.
# No secrets are ever copied in or passed as build arguments: containers read them at start-up
# from files mounted at /run/secrets (see deploy/docker-entrypoint.sh).

ARG NODE_IMAGE=node:26-trixie-slim

FROM ${NODE_IMAGE} AS base
# Lets deploys clean up only this app's old images (deploy/server-deploy.sh).
LABEL org.opencontainers.image.title="seo-studio"
# Prisma's query engine needs OpenSSL; ca-certificates for outbound HTTPS from tools other than Node.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1

# All dependencies, dev ones included: needed to build and to run migrations.
FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
# Explicit generate: newer npm versions may skip dependency install scripts.
RUN npm ci --no-audit --no-fund && npx prisma generate

# One-shot job that applies database migrations before the app starts. Holds only the Prisma CLI,
# at the exact version in package-lock.json, instead of every dev dependency (saves ~1.5 GB).
FROM base AS migrator
COPY package-lock.json /tmp/package-lock.json
RUN version=$(node -p "require('/tmp/package-lock.json').packages['node_modules/prisma'].version") \
  && npm install --global --no-audit --no-fund "prisma@${version}" \
  && rm /tmp/package-lock.json \
  && prisma version > /dev/null # downloads the engines now, while the build still runs as root
COPY prisma ./prisma
COPY deploy/docker-entrypoint.sh /usr/local/bin/seo-entrypoint
RUN chmod 755 /usr/local/bin/seo-entrypoint
USER node
ENTRYPOINT ["seo-entrypoint"]
CMD ["prisma", "migrate", "deploy"]

FROM deps AS builder
COPY . .
RUN BUILD_STANDALONE=1 npm run build

# Small runtime image: only the standalone server and its traced dependencies.
FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY deploy/docker-entrypoint.sh /usr/local/bin/seo-entrypoint
RUN chmod 755 /usr/local/bin/seo-entrypoint
USER node
EXPOSE 3000
ENTRYPOINT ["seo-entrypoint"]
CMD ["node", "server.js"]
