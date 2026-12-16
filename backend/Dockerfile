# syntax=docker/dockerfile:1.7
FROM rust:1-bookworm AS builder
WORKDIR /app
COPY . .
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/app/target \
    cargo build --release && cp target/release/aje-api /aje-api

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 aje \
    && mkdir -p /data/uploads && chown -R aje /data
COPY --from=builder /aje-api /usr/local/bin/aje-api
USER aje
ENV BIND_ADDR=0.0.0.0:8080 UPLOAD_DIR=/data/uploads RUST_LOG=aje_api=info,tower_http=info
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD curl -fsS http://localhost:8080/api/health || exit 1
CMD ["aje-api"]
