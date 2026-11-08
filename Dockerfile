# One image runs the web app (default command), the worker and migrations; see infra/compose.prod.yaml.
FROM node:26.13.0-slim

# Node 26 no longer bundles corepack; install the exact pnpm the lockfile was written with.
RUN npm install -g pnpm@10.28.0

WORKDIR /app
COPY . .
# ponytail: dev dependencies stay in the image because `next build` needs them; split a runtime stage if size matters.
RUN pnpm install --frozen-lockfile \
  && NEXT_TELEMETRY_DISABLED=1 pnpm --filter @cool-events/web build \
  && mkdir -p /var/lib/cool-events/media \
  && chown node:node /var/lib/cool-events/media

ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
USER node
WORKDIR /app/apps/web
EXPOSE 3210
CMD ["node_modules/.bin/next", "start", "-p", "3210"]
