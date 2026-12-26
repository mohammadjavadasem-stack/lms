FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /app

FROM base AS builder
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pip make g++ git ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
RUN pnpm install --frozen-lockfile --filter @lms/api...
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api
RUN pnpm --filter @lms/shared build
RUN pnpm --filter @lms/api exec prisma generate
RUN pnpm --filter @lms/api build
RUN pnpm --filter @lms/api --prod deploy /deploy

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg openssl ca-certificates wget \
    && rm -rf /var/lib/apt/lists/*
RUN mkdir -p /tmp/lms-recordings && chown -R node:node /tmp/lms-recordings /app
COPY --from=builder --chown=node:node /deploy/node_modules ./node_modules
COPY --from=builder --chown=node:node /deploy/package.json ./package.json
COPY --from=builder --chown=node:node /app/apps/api/dist ./dist
COPY --from=builder --chown=node:node /app/apps/api/prisma ./prisma
USER node
EXPOSE 4000
CMD ["node", "dist/src/main.js"]
