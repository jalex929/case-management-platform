# One container serves the API and the built Angular app (DECISIONS.md 2026-12-02).
# Build: install everything, build contracts + web. Run: the Fastify API with STATIC_DIR.
FROM node:24.22.3-slim AS build
WORKDIR /app
# better-sqlite3 compiles from source when no prebuilt binary matches, which needs Python and a C++ toolchain.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24.22.3-slim
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    DEMO_RESET_MINUTES=60 \
    STATIC_DIR=/app/apps/web/dist/web/browser \
    DB_FILE=/tmp/cmp/demo.db
# The API runs TypeScript through tsx, so it keeps the installed dependencies from the build stage.
COPY --from=build /app /app
USER node
EXPOSE 8080
CMD ["npm", "start", "-w", "api"]
