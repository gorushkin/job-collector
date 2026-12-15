FROM node:22.12.0-alpine AS base

WORKDIR /workspace
RUN npm install -g pnpm@10.19.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/collector-api/package.json apps/collector-api/package.json

FROM base AS build
RUN pnpm install --frozen-lockfile --filter @job-hunter/collector-api...
COPY apps/collector-api apps/collector-api
RUN pnpm --filter @job-hunter/collector-api build

FROM base AS production-deps
RUN pnpm install --prod --frozen-lockfile --filter @job-hunter/collector-api...

FROM node:22.12.0-alpine AS api
ENV NODE_ENV=production
WORKDIR /workspace
COPY --from=production-deps /workspace/node_modules ./node_modules
COPY --from=production-deps /workspace/apps/collector-api/node_modules ./apps/collector-api/node_modules
COPY apps/collector-api/package.json ./apps/collector-api/package.json
COPY --from=build /workspace/apps/collector-api/dist ./apps/collector-api/dist
USER node
EXPOSE 3000
CMD ["node", "apps/collector-api/dist/main.js"]

FROM build AS migrate
CMD ["pnpm", "--filter", "@job-hunter/collector-api", "db:migrate"]
