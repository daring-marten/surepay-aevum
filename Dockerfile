# SurePay demo image: builds the web app, then at runtime deploys + seeds
# contracts on the demo chain (see docker-compose.yml) and serves the app
# with the gasless relayer.
#
#   docker compose up --build     →  http://localhost:3000

# ---- build stage ----
FROM node:22-alpine AS build
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
# Regenerate ABIs from the committed Foundry artifacts so the frontend can
# never drift from the contracts.
COPY contracts/out/ /app/contracts/out/
RUN npm run gen-abi && npm run build

# ---- runtime stage ----
FROM node:22-alpine
WORKDIR /app/web
ENV NODE_ENV=production
COPY web/package.json web/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --from=build /app/web/dist ./dist
COPY --from=build /app/web/src/lib/abis.json ./src/lib/abis.json
COPY web/server ./server
COPY web/scripts ./scripts
COPY web/public ./public
COPY contracts/out/ /app/contracts/out/
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["docker-entrypoint.sh"]
