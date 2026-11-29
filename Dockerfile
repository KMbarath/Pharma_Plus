FROM node:22-alpine3.22 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine3.22 AS runtime
WORKDIR /app
ENV NODE_ENV=production CLAMAV_ENABLED=false
RUN apk add --no-cache clamav-scanner freshclam tini \
    && mkdir -p /var/lib/clamav
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/database ./database
COPY server/container-entrypoint.sh ./server/container-entrypoint.sh
EXPOSE 10000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["/bin/sh", "server/container-entrypoint.sh"]
