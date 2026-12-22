# Vardiya 112 — Production / Cloud Run Staging Multi-Stage Dockerfile
# Non-root, Node 22 LTS, Vite static bundle + Express TypeScript backend (`tsx`)
# NOTE: Do NOT bake secrets or service account JSON keys into this image.
# Cloud Run provides ADC (Application Default Credentials) and Secret Manager env vars at runtime.

FROM node:22-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .

# Optional public build-time config for isolated staging frontend builds (NEVER pass secret keys as build args)
ARG VITE_APP_ENV=production
ARG VITE_API_BASE_URL_STAGING=
ARG VITE_FIREBASE_API_KEY=
ARG VITE_FIREBASE_AUTH_DOMAIN=
ARG VITE_FIREBASE_PROJECT_ID=
ARG VITE_FIREBASE_STORAGE_BUCKET=
ARG VITE_FIREBASE_MESSAGING_SENDER_ID=
ARG VITE_FIREBASE_APP_ID=
ARG VITE_FIREBASE_OAUTH_CLIENT_ID=
ARG VITE_FIREBASE_DATABASE_ID=
ARG VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY=

RUN npm run build

FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist
COPY server.ts ./server.ts
COPY delegation.ts ./delegation.ts
COPY tsconfig.json ./tsconfig.json
COPY src/types.ts ./src/types.ts
COPY src/utils ./src/utils

# Run as non-root user for Cloud Run hardening
RUN chown -R node:node /app
USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["./node_modules/.bin/tsx", "server.ts"]
