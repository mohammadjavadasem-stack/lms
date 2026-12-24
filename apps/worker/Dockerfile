FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /app

FROM base AS builder
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/worker/package.json ./apps/worker/
COPY apps/api/prisma ./apps/api/prisma
RUN pnpm install --frozen-lockfile --filter @lms/worker...
COPY packages/shared ./packages/shared
COPY apps/worker ./apps/worker
RUN pnpm --filter @lms/shared build
RUN pnpm --filter @lms/worker exec prisma generate --schema=../api/prisma/schema.prisma
RUN pnpm --filter @lms/worker build
RUN pnpm --filter @lms/worker --prod deploy /deploy

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
RUN mkdir -p /tmp/transcode && chown -R node:node /tmp/transcode /app
COPY --from=builder --chown=node:node /deploy/node_modules ./node_modules
COPY --from=builder --chown=node:node /deploy/package.json ./package.json
COPY --from=builder --chown=node:node /app/apps/worker/dist ./dist
USER node
CMD ["node", "dist/main.js"]
