# ── Stage 0: gosu ────────────────────────────────────────────────────────────
# Rebuild gosu with a current Go toolchain so the runtime image ships no stale
# Go stdlib (Debian's apt gosu is built with an old Go that trips CVE scanners).
# The binary and its runtime behaviour are identical to the apt package.
# On CN networks pass: --build-arg SKIP_GOSU_BUILD=1 (uses apt gosu in stage 4)
# and/or --build-arg GOPROXY=https://goproxy.cn,direct
FROM golang:1.25-alpine AS gosu-build
ARG SKIP_GOSU_BUILD=0
ARG GOPROXY=https://proxy.golang.org,direct
ENV GOPROXY=${GOPROXY}
RUN mkdir -p /out && \
    if [ "$SKIP_GOSU_BUILD" = "1" ]; then \
      printf '#!/bin/sh\nexec "$@"\n' > /out/gosu && chmod +x /out/gosu; \
    else \
      CGO_ENABLED=0 GOBIN=/out go install github.com/tianon/gosu@latest || \
      (GOPROXY=https://goproxy.cn,direct CGO_ENABLED=0 GOBIN=/out go install github.com/tianon/gosu@latest); \
    fi

# ── Stage 1: shared ──────────────────────────────────────────────────────────
FROM node:24-alpine AS shared-builder
ARG NPM_REGISTRY=
RUN if [ -n "$NPM_REGISTRY" ]; then npm config set registry "$NPM_REGISTRY"; fi
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
RUN npm ci --workspace=shared
COPY shared/ ./shared/
RUN npm run build --workspace=shared

# ── Stage 2: client ──────────────────────────────────────────────────────────
FROM node:24-alpine AS client-builder
ARG NPM_REGISTRY=
RUN if [ -n "$NPM_REGISTRY" ]; then npm config set registry "$NPM_REGISTRY"; fi
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY client/package.json ./client/
RUN npm ci --workspace=client
COPY --from=shared-builder /app/shared/dist ./shared/dist
COPY client/ ./client/
RUN npm run build --workspace=client

# ── Stage 3: server ──────────────────────────────────────────────────────────
# --ignore-scripts skips native builds (better-sqlite3); they happen in the production stage.
FROM node:24-alpine AS server-builder
ARG NPM_REGISTRY=
RUN if [ -n "$NPM_REGISTRY" ]; then npm config set registry "$NPM_REGISTRY"; fi
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
RUN npm ci --workspace=server --ignore-scripts
COPY --from=shared-builder /app/shared/dist ./shared/dist
COPY server/ ./server/
RUN npm run build --workspace=server

# ── Stage 4: production runtime ──────────────────────────────────────────────
FROM node:24-trixie-slim
WORKDIR /app

# Workspace manifests only — source never enters this stage.
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node shared/package.json ./shared/
COPY --chown=node:node server/package.json ./server/

ARG USE_CN_MIRROR=0
ARG SKIP_GOSU_BUILD=0
ARG NPM_REGISTRY=
ARG TARGETARCH
# Pin the amd64 static extractor release (KDE CDN). Override to pick up a newer build.
ARG KITINERARY_STATIC_URL=https://cdn.kde.org/ci-builds/pim/kitinerary/release-26.04/linux/kitinerary-extractor-x86_64-26.04.3.tgz
RUN arch="${TARGETARCH:-amd64}" && \
    if [ -n "$NPM_REGISTRY" ]; then npm config set registry "$NPM_REGISTRY"; fi && \
    if [ "$USE_CN_MIRROR" = "1" ]; then \
      sed -i 's|deb.debian.org|mirrors.aliyun.com|g; s|security.debian.org|mirrors.aliyun.com|g' /etc/apt/sources.list.d/debian.sources 2>/dev/null || \
      sed -i 's|deb.debian.org|mirrors.aliyun.com|g; s|security.debian.org|mirrors.aliyun.com|g' /etc/apt/sources.list 2>/dev/null || true; \
    fi && \
    apt-get update && \
    apt-get install -y --no-install-recommends tzdata dumb-init wget ca-certificates python3 build-essential \
      $(if [ "$arch" = "arm64" ]; then echo libkitinerary-bin; fi) \
      $(if [ "$SKIP_GOSU_BUILD" = "1" ]; then echo gosu; fi) && \
    npm ci --workspace=server --omit=dev && \
    # Drop wrong-arch / unused native optional deps pulled in by pdfjs → canvas.
    # Keep the host-arch gnu binary: PDFParse.getText fails without @napi-rs/canvas.
    case "$arch" in arm64) keep=canvas-linux-arm64-gnu ;; *) keep=canvas-linux-x64-gnu ;; esac && \
    if [ -d node_modules/@napi-rs ]; then \
      find node_modules/@napi-rs -maxdepth 1 -type d -name 'canvas-*' ! -name "$keep" -exec rm -rf {} +; \
    fi && \
    # pdfjs: text extract uses the modern build only — drop legacy/browser/type trees.
    rm -rf node_modules/pdfjs-dist/legacy \
           node_modules/pdfjs-dist/web \
           node_modules/pdfjs-dist/types \
           node_modules/pdfjs-dist/image_decoders \
           node_modules/pdfjs-dist/wasm && \
    # swagger-ui: source maps are unused at runtime.
    find node_modules/swagger-ui-dist -name '*.map' -delete 2>/dev/null || true && \
    # better-sqlite3: native .node is already built; drop compile inputs.
    rm -rf node_modules/better-sqlite3/deps node_modules/better-sqlite3/src && \
    # Strip docs / yarn / node headers that ship with the base image.
    rm -rf /usr/local/include /opt/yarn-v1.22.22 \
           /usr/local/bin/yarn /usr/local/bin/yarnpkg /usr/local/bin/corepack && \
    find node_modules -type f \( -name '*.md' -o -name 'CHANGELOG*' -o -name 'LICENSE*' \) -delete 2>/dev/null || true && \
    if [ "$arch" = "arm64" ]; then \
      ln -sf "$(find /usr/lib -name kitinerary-extractor -type f | head -1)" /usr/local/bin/kitinerary-extractor; \
    else \
      if wget -qO /tmp/kitinerary.tgz "$KITINERARY_STATIC_URL" \
        && mkdir -p /tmp/kitinerary \
        && tar -xzf /tmp/kitinerary.tgz -C /tmp/kitinerary \
        && install -m 755 /tmp/kitinerary/bin/kitinerary-extractor /usr/local/bin/kitinerary-extractor; then \
        rm -rf /tmp/kitinerary /tmp/kitinerary.tgz; \
      else \
        echo "WARN: static kitinerary download failed — falling back to apt libkitinerary-bin"; \
        rm -rf /tmp/kitinerary /tmp/kitinerary.tgz; \
        apt-get install -y --no-install-recommends libkitinerary-bin && \
        ln -sf "$(find /usr/lib -name kitinerary-extractor -type f | head -1)" /usr/local/bin/kitinerary-extractor; \
      fi; \
    fi && \
    apt-get purge -y python3 build-essential && \
    apt-get autoremove -y && \
    rm -rf /var/lib/apt/lists/* /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx && \
    chown -R node:node /app/node_modules /app/package.json /app/package-lock.json /app/shared /app/server

# gosu: compiled in stage 0, or from apt when SKIP_GOSU_BUILD=1 (CN builds).
COPY --from=gosu-build /out/gosu /usr/local/bin/gosu-built
RUN if [ "$SKIP_GOSU_BUILD" = "1" ]; then \
      cp -f /usr/bin/gosu /usr/local/bin/gosu && chmod +x /usr/local/bin/gosu; \
    else \
      mv /usr/local/bin/gosu-built /usr/local/bin/gosu; \
    fi && rm -f /usr/local/bin/gosu-built

ENV XDG_CACHE_HOME=/tmp/kf6-cache
# Prevent Qt from probing for a display in headless containers (arm64 apt binary).
ENV QT_QPA_PLATFORM=offscreen
# Fixed path for both amd64 (static binary) and arm64 (symlink to apt binary).
# Override with KITINERARY_EXTRACTOR_PATH if you install it elsewhere.
ENV KITINERARY_EXTRACTOR_PATH=/usr/local/bin/kitinerary-extractor

# Includes compiled migrate-encryption.js under dist/scripts (no tsx at runtime).
COPY --chown=node:node --from=server-builder /app/server/dist ./server/dist
# Runtime data assets read from server/assets at runtime: airports.json (flight
# transport search) and atlas/*.geojson.gz (Atlas country/region map). The build
# only emits dist, so these must be copied explicitly or the features silently
# degrade to empty in the image.
COPY --chown=node:node --from=server-builder /app/server/assets ./server/assets
# The in-app help pages (/help) read this straight from disk at runtime, so the
# docs always match the version running. Without it, wikiService falls back to
# fetching the GitHub wiki, which tracks main and needs network access.
COPY wiki ./wiki
# tsconfig-paths/register reads this at runtime to resolve MCP SDK paths.
COPY --chown=node:node server/tsconfig.json ./server/
# Admin recovery script (node server/reset-admin.js) for locked-out installs.
COPY --chown=node:node server/reset-admin.js ./server/reset-admin.js
COPY --chown=node:node --from=shared-builder /app/shared/dist ./shared/dist
COPY --chown=node:node --from=client-builder /app/client/dist ./server/public
COPY --chown=node:node --from=client-builder /app/client/public/fonts ./server/public/fonts

# Only chown the writable runtime dirs — never chown -R /app (that duplicates ~400MB of layers).
RUN mkdir -p /app/data/logs /app/uploads/files /app/uploads/covers /app/uploads/avatars /app/uploads/photos && \
    ln -s /app/uploads /app/server/uploads && \
    ln -s /app/data /app/server/data && \
    chown -R node:node /app/data /app/uploads

ENV NODE_ENV=production
ENV PORT=3000
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
# Preflight: if the app code is missing, a volume was almost certainly mounted
# over /app (it hides the image's node_modules + dist). Fail with actionable
# guidance instead of a cryptic "Cannot find module 'tsconfig-paths/register'".
# cd into server/ so tsconfig-paths/register finds tsconfig.json and ../node_modules resolves correctly.
CMD ["sh", "-c", "if [ ! -f /app/server/dist/index.js ] || [ ! -d /app/node_modules/tsconfig-paths ]; then echo 'FATAL: TREK application files are missing from the image.'; echo 'A volume is likely mounted over /app, which hides the app code.'; echo 'Mount ONLY your data and uploads dirs: -v ./data:/app/data -v ./uploads:/app/uploads'; echo 'Do NOT mount a volume at /app. See the Troubleshooting section of the README.'; exit 1; fi; chown -R node:node /app/data /app/uploads 2>/dev/null || true; cd /app/server && exec gosu node node --require tsconfig-paths/register dist/index.js"]
