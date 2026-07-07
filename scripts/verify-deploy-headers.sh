#!/usr/bin/env bash
# Verify production/staging CSP and health after deploy.
# Usage: ./scripts/verify-deploy-headers.sh https://travel.cn2.ltd

set -euo pipefail

BASE="${1:-https://travel.cn2.ltd}"
BASE="${BASE%/}"

echo "Checking ${BASE} ..."

HEALTH="$(curl -sf "${BASE}/api/health" || true)"
if [[ "${HEALTH}" == *'"status":"ok"'* ]]; then
  echo "[ok] /api/health"
else
  echo "[FAIL] /api/health — got: ${HEALTH:-<empty>}"
  exit 1
fi

CSP="$(curl -sfI "${BASE}/" | tr -d '\r' | awk -F': ' 'tolower($1)=="content-security-policy"{print $2; exit}')"
if [[ -z "${CSP}" ]]; then
  echo "[FAIL] No Content-Security-Policy header"
  exit 1
fi

SCRIPT_SRC="$(printf '%s' "${CSP}" | sed -n "s/.*script-src \([^;]*\).*/\1/p")"
if [[ -z "${SCRIPT_SRC}" ]]; then
  echo "[FAIL] No script-src directive in CSP"
  exit 1
fi

missing=0
for token in \
  "https://webapi.amap.com" \
  "https://restapi.amap.com" \
  "https://mapplugin.amap.com" \
  "'unsafe-inline'"
do
  if [[ "${SCRIPT_SRC}" == *"${token}"* ]]; then
    echo "[ok] script-src includes ${token}"
  else
    echo "[FAIL] script-src missing ${token}"
    missing=1
  fi
done

HTML="$(curl -sf "${BASE}/")"
if [[ "${HTML}" == *"unpkg.com/leaflet"* ]]; then
  echo "[FAIL] index.html still references unpkg Leaflet CSS"
  missing=1
else
  echo "[ok] index.html has no unpkg Leaflet link"
fi

if [[ "${missing}" -ne 0 ]]; then
  echo
  echo "Redeploy the latest image (./scripts/deploy-travel.sh) and hard-refresh the browser / clear PWA caches."
  exit 1
fi

echo
echo "Deploy headers look good."
