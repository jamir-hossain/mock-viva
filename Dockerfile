# Production image (VPS / any container host). Not needed for Vercel.
# Build:  docker build -t mocktalk .      Normally used through docker-compose.prod.yml.
# Stages: deps -> tools (all dependencies + source, used for one-off commands) -> build -> runner (small).

FROM node:22-slim AS base
# Same pnpm version as package.json "packageManager".
RUN npm install -g pnpm@9.7.0
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# One-off commands such as `pnpm db:indexes` run from this stage (the runner image has no pnpm or tsx).
FROM deps AS tools
COPY . .

FROM tools AS build
# next.config.ts reads this and builds a self-contained server (.next/standalone).
ENV BUILD_STANDALONE=1
RUN pnpm build

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
