# The API, the Game Server, the content management and the web application, each as a target. The context is the repository.
FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS base
WORKDIR /app

FROM base AS source
# The exact version is in package.json, and pnpm refuses another one.
COPY package.json /tmp/package.json
RUN npm install --global "$(node -p 'require("/tmp/package.json").packageManager.split("+")[0]')"
WORKDIR /repository
COPY . .

FROM source AS build-api
RUN pnpm install --frozen-lockfile --filter '@knit-arcade/api...' \
  && pnpm --filter @knit-arcade/api build \
  && pnpm --filter @knit-arcade/api deploy --prod --legacy /out

FROM source AS build-game-server
RUN pnpm install --frozen-lockfile --filter '@knit-arcade/game-server...' \
  && pnpm --filter @knit-arcade/game-server build \
  && pnpm --filter @knit-arcade/game-server deploy --prod --legacy /out

FROM source AS build-cms
RUN pnpm install --frozen-lockfile --filter '@knit-arcade/cms...' \
  && pnpm --filter @knit-arcade/cms build \
  && pnpm --filter @knit-arcade/cms deploy --prod --legacy /out

FROM source AS build-web
RUN pnpm install --frozen-lockfile --filter '@knit-arcade/web...' \
  && pnpm --filter @knit-arcade/web build \
  && pnpm --filter @knit-arcade/web exec sh ../../infrastructure/docker/take-maps.sh dist/client/assets /maps \
  && pnpm --filter @knit-arcade/web deploy --prod --legacy /out

# Only for the error tracking. No image has them.
FROM scratch AS maps
COPY --from=build-web /maps /

FROM base AS runtime
ARG COMMIT
ENV NODE_ENV=production RELEASE=$COMMIT
LABEL org.opencontainers.image.revision=$COMMIT
# Nothing needs a package manager at run time.
RUN rm -r /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
USER 1000:1000

FROM runtime AS api
COPY --from=build-api /out/package.json ./
COPY --from=build-api /out/node_modules ./node_modules
COPY --from=build-api /out/dist ./dist
CMD ["node", "dist/main.mjs"]

FROM runtime AS game-server
COPY --from=build-game-server /out/package.json ./
COPY --from=build-game-server /out/node_modules ./node_modules
COPY --from=build-game-server /out/dist ./dist
CMD ["node", "dist/main.mjs"]

FROM runtime AS cms
COPY --from=build-cms /out/package.json ./
COPY --from=build-cms /out/node_modules ./node_modules
COPY --from=build-cms /out/dist ./dist
CMD ["node", "node_modules/srvx/bin/srvx.mjs", "--prod", "-s", "../client", "dist/server/server.js"]

FROM runtime AS web
COPY --from=build-web /out/package.json ./
COPY --from=build-web /out/node_modules ./node_modules
COPY --from=build-web /out/dist ./dist
COPY infrastructure/games/production.json ./games.json
ENV GAME_MANIFESTS_FILE=/app/games.json
CMD ["node", "node_modules/srvx/bin/srvx.mjs", "--prod", "-s", "../client", "dist/server/server.js"]
