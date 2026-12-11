# Vestibular Clinic: one image serving the API and the built web app.
#   docker build -t vestibular-clinic .
# See deploy/docker-compose.yml for a complete setup with Postgres.

# ---- build: install, fetch eye-tracker assets, build the web app
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/engine/package.json packages/engine/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY packages packages
COPY apps apps
COPY scripts scripts
RUN npm run vision-assets && npm run build -w @vcp/web

# ---- runtime: production dependencies, server source, built web app
FROM node:22-bookworm-slim
ENV NODE_ENV=production PORT=8787 WEB_DIST=/app/apps/web/dist
# pg_dump / pg_restore for `npm run backup` (client 16 matches the Postgres 16 server below)
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/engine/package.json packages/engine/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev -w @vcp/api -w @vcp/engine --include-workspace-root && npm cache clean --force
COPY packages/engine packages/engine
COPY apps/api apps/api
COPY --from=build /app/apps/web/dist apps/web/dist
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
WORKDIR /app/apps/api
CMD ["npx", "tsx", "src/server.ts"]
