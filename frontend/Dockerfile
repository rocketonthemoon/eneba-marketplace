# syntax=docker/dockerfile:1
# Frontend image: builds the Vite SPA and serves it via unprivileged Nginx
# with a same-origin /api/ reverse proxy to the backend. Build from repo root
# to match CI's container job (docker build -f frontend/Dockerfile -t eneba-web .).
# Base images are pinned by digest; Dependabot proposes updates.

FROM node:26.15.0-alpine@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e AS build
WORKDIR /src/frontend
ARG VITE_API_URL=/api
ARG VITE_SENTRY_DSN=
ENV VITE_API_URL=${VITE_API_URL} \
    VITE_SENTRY_DSN=${VITE_SENTRY_DSN}
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Unprivileged Nginx listens on port 8080 and runs as non-root UID 101.
FROM nginxinc/nginx-unprivileged:1.31.7-alpine-slim@sha256:a8cb0f33d51fa107c96fd2bd3a71aaf564ec131e9d2bdf8700944f0ed8b170d7
USER 0
RUN apk upgrade --no-cache
COPY --from=build /src/frontend/dist /usr/share/nginx/html
COPY frontend/security-headers.conf /etc/nginx/security-headers.conf
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
USER 101:101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
