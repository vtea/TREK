#!/usr/bin/env python3
"""Patch legacy TREK Dockerfile for CN VPS builds (no golang/gosu compile, Aliyun apt)."""
from __future__ import annotations

import re
import shutil
import sys
from pathlib import Path


def patch(text: str) -> str:
    if "trek-cn-patched" in text and "SKIP_GOSU_BUILD" in text:
        return text

    # Replace golang gosu-build stage with alpine stub (never hits proxy.golang.org).
    gosu_block = re.compile(
        r"FROM golang[^\n]* AS gosu-build\n.*?(?=\n# ── Stage 1|\nFROM node:24-alpine AS shared-builder)",
        re.DOTALL,
    )
    gosu_stub = (
        "FROM alpine:3.21 AS gosu-build\n"
        "# trek-cn-patched: stub — production stage installs gosu via apt\n"
        "RUN mkdir -p /out && printf '#!/bin/sh\\nexec \"$@\"\\n' > /out/gosu && chmod +x /out/gosu\n"
    )
    if gosu_block.search(text):
        text = gosu_block.sub(gosu_stub + "\n", text, count=1)

    # npm mirror on alpine builder stages
    def inject_npm(m: re.Match[str]) -> str:
        block = m.group(0)
        if "NPM_REGISTRY" in block:
            return block
        return block.replace(
            "WORKDIR /app\n",
            "ARG NPM_REGISTRY=\n"
            'RUN if [ -n "$NPM_REGISTRY" ]; then npm config set registry "$NPM_REGISTRY"; fi\n'
            "WORKDIR /app\n",
            1,
        )

    text = re.sub(
        r"FROM node:24-alpine AS (?:shared|client|server)-builder\n",
        inject_npm,
        text,
    )

    # Production stage: Aliyun apt + apt gosu
    if "USE_CN_MIRROR" not in text:
        text = text.replace(
            "COPY server/package.json ./server/\n\nRUN apt-get update",
            (
                "COPY server/package.json ./server/\n\n"
                "ARG USE_CN_MIRROR=0\n"
                "ARG SKIP_GOSU_BUILD=0\n"
                "ARG NPM_REGISTRY=\n"
                "ARG TREK_CN_CACHEBUST=1\n"
                'RUN if [ -n "$NPM_REGISTRY" ]; then npm config set registry "$NPM_REGISTRY"; fi && \\\n'
                '    if [ "$USE_CN_MIRROR" = "1" ]; then \\\n'
                "      sed -i 's|deb.debian.org|mirrors.aliyun.com|g; s|security.debian.org|mirrors.aliyun.com|g' "
                "/etc/apt/sources.list.d/debian.sources 2>/dev/null || \\\n"
                "      sed -i 's|deb.debian.org|mirrors.aliyun.com|g; s|security.debian.org|mirrors.aliyun.com|g' "
                "/etc/apt/sources.list 2>/dev/null || true; \\\n"
                "    fi && \\\n"
                "    apt-get update"
            ),
            1,
        )
        # Legacy Dockerfiles installed libkitinerary-bin unconditionally; ensure
        # apt gosu is present when SKIP_GOSU_BUILD=1. Current Dockerfile already
        # installs gosu via $(if [ "$SKIP_GOSU_BUILD" = "1" ]; then echo gosu; fi).
        if "SKIP_GOSU_BUILD" not in text or 'echo gosu' not in text:
            text = text.replace("libkitinerary-bin &&", "libkitinerary-bin gosu &&", 1)
            text = text.replace(
                'echo libkitinerary-bin; fi) \\\n',
                'echo libkitinerary-bin; fi) \\\n'
                '      $(if [ "$SKIP_GOSU_BUILD" = "1" ]; then echo gosu; fi) \\\n',
                1,
            )

    if 'gosu-built' not in text and 'COPY --from=gosu-build /out/gosu /usr/local/bin/gosu\n' in text:
        text = text.replace(
            "COPY --from=gosu-build /out/gosu /usr/local/bin/gosu\n",
            (
                "COPY --from=gosu-build /out/gosu /usr/local/bin/gosu-built\n"
                "RUN if [ \"$SKIP_GOSU_BUILD\" = \"1\" ]; then \\\n"
                "      cp -f /usr/bin/gosu /usr/local/bin/gosu && chmod +x /usr/local/bin/gosu; \\\n"
                "    else \\\n"
                "      mv /usr/local/bin/gosu-built /usr/local/bin/gosu; \\\n"
                "    fi && rm -f /usr/local/bin/gosu-built\n"
            ),
            1,
        )
    # Fix broken self-symlink pattern from older CN patches
    text = re.sub(
        r'COPY --from=gosu-build /out/gosu /usr/local/bin/gosu\n'
        r'RUN if \[ "\$SKIP_GOSU_BUILD" = "1" \].*?ln -sf.*?/usr/local/bin/gosu;.*?fi\n',
        (
            "COPY --from=gosu-build /out/gosu /usr/local/bin/gosu-built\n"
            "RUN if [ \"$SKIP_GOSU_BUILD\" = \"1\" ]; then \\\n"
            "      cp -f /usr/bin/gosu /usr/local/bin/gosu && chmod +x /usr/local/bin/gosu; \\\n"
            "    else \\\n"
            "      mv /usr/local/bin/gosu-built /usr/local/bin/gosu; \\\n"
            "    fi && rm -f /usr/local/bin/gosu-built\n"
        ),
        text,
        count=1,
        flags=re.DOTALL,
    )

    if not text.startswith("# trek-cn-patched"):
        text = "# trek-cn-patched — auto-applied by deploy-travel.sh for CN builds\n" + text

    return text


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: patch-dockerfile-cn.py <Dockerfile>", file=sys.stderr)
        return 2
    path = Path(sys.argv[1])
    if not path.is_file():
        print(f"missing file: {path}", file=sys.stderr)
        return 1
    original = path.read_text(encoding="utf-8")
    if "go install github.com/tianon/gosu@latest" in original and "SKIP_GOSU_BUILD" not in original:
        shutil.copy2(path, path.with_suffix(path.suffix + ".bak"))
    patched = patch(original)
    if patched == original and "trek-cn-patched" not in original:
        print("warn: no changes applied", file=sys.stderr)
    path.write_text(patched, encoding="utf-8")
    if "go install github.com/tianon/gosu@latest" in patched and "SKIP_GOSU_BUILD" not in patched:
        print("error: gosu compile still present after patch", file=sys.stderr)
        return 1
    print(f"patched {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
