FROM rust:1.94.0-bookworm@sha256:365468470075493dc4583f47387001854321c5a8583ea9604b297e67f01c5a4f AS engine
WORKDIR /source
RUN rustup target add wasm32-unknown-unknown && cargo install wasm-bindgen-cli --version 0.2.130 --locked
COPY Cargo.toml Cargo.lock ./
COPY src/lib.rs src/lib.rs
COPY crates/ crates/
COPY assets/ assets/
COPY web/scripts/build-wasm.sh web/scripts/build-wasm.sh
RUN sh web/scripts/build-wasm.sh

FROM node:26.13.1-bookworm-slim@sha256:0042e17d232a87a2cd485be1da7900fca4d10a4ad11b29e9285da1d2e54798c9 AS node
FROM node AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates && rm -rf /var/lib/apt/lists/*
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/server/ server/
COPY web/src/backup-format.ts src/backup-format.ts
COPY web/scripts/build-server.mjs scripts/build-server.mjs
COPY --from=engine /source/web/public/engine/ public/engine/
RUN node scripts/build-server.mjs && npm prune --omit=dev --no-audit --no-fund && \
    node -e "new (require('better-sqlite3'))(':memory:').close()"

FROM node AS runtime
WORKDIR /app
COPY --from=build /app/node_modules/ node_modules/
COPY --from=build /app/server-dist/ server-dist/
COPY web/package.json ./
ENV NODE_ENV=production DOJO_BIND=0.0.0.0 DB_PATH=/data/dojo.sqlite PORT=8787
USER 1000:1000
EXPOSE 8787
CMD ["node", "server-dist/index.mjs"]
