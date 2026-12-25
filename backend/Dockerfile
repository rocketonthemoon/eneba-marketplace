# syntax=docker/dockerfile:1
# Backend image (specification/operations.md §3). Build from the repo root, so
# the migrations folder is in the context:
#   docker build -f backend/Dockerfile -t eneba-api .
# Base images are pinned by digest; Dependabot proposes updates.

FROM golang:1.27.5-alpine@sha256:8a75a689dd0c842764e6df05ff6d8a06fd2c2824f3668352f747bef28e6b39fa AS build
WORKDIR /src/backend
ENV CGO_ENABLED=0 GOTOOLCHAIN=local
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

# Distroless: no shell or package manager, runs as an unprivileged user.
FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
WORKDIR /app
COPY --from=build /out/api /app/api
COPY db/migrations /app/db/migrations
# 65532 is the image's "nonroot" user; numeric so the platform needs no lookup.
USER 65532:65532
EXPOSE 8080
# Applies pending migrations from /app/db/migrations, then serves on $PORT.
ENTRYPOINT ["/app/api"]
