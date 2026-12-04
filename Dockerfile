# OneInsure Business Profiling Dashboard
#
#   docker build -t oneinsure-dashboard .
#   docker run -p 8080:8080 -v "$PWD/data:/app/data" oneinsure-dashboard
#
# The dataset lives in /app/data, which is a volume: rebuilding the image must never
# discard the month someone just uploaded.

FROM node:20-alpine

# dumb-init gives us correct signal handling, so SIGTERM actually stops the server
# instead of being swallowed by PID 1.
RUN apk add --no-cache dumb-init

ENV NODE_ENV=production
WORKDIR /app

# Dependencies first, so a code change does not re-run npm install.
# `npm ci` honours package-lock.json exactly — that is the point of a reproducible build.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

# Vendor the browser libraries out of node_modules (postinstall was skipped above).
COPY pipeline/vendor-assets.js ./pipeline/
RUN node pipeline/vendor-assets.js

COPY server/ ./server/
COPY pipeline/ ./pipeline/
COPY public/ ./public/

# Created empty; mount a volume over it to persist the dataset across container restarts.
RUN mkdir -p /app/data && chown -R node:node /app/data

USER node
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=4s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "server/server.js"]
