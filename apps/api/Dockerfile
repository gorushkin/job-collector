FROM node:22.12.0-alpine AS base

WORKDIR /workspace
RUN npm install -g pnpm@10.19.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/admin/package.json apps/admin/package.json

FROM base AS build
RUN pnpm install --frozen-lockfile --filter api... --filter admin...
COPY apps/api apps/api
COPY apps/admin apps/admin
RUN pnpm --filter api build \
  && pnpm --filter admin build

FROM base AS production-deps
RUN pnpm install --prod --frozen-lockfile --filter api...

FROM node:22.12.0-alpine AS api
ENV NODE_ENV=production
ENV ADMIN_DIST_PATH=/workspace/apps/admin/dist
WORKDIR /workspace
COPY --from=production-deps /workspace/node_modules ./node_modules
COPY --from=production-deps /workspace/apps/api/node_modules ./apps/api/node_modules
COPY apps/api/package.json ./apps/api/package.json
COPY --from=build /workspace/apps/api/dist ./apps/api/dist
COPY --from=build /workspace/apps/admin/dist ./apps/admin/dist
USER node
EXPOSE 3000
CMD ["node", "apps/api/dist/main.js"]

FROM build AS migrate
CMD ["pnpm", "--filter", "api", "db:migrate"]
