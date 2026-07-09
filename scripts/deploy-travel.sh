#!/usr/bin/env bash
# Deploy TREK from the travel branch: pull latest code, build a local image, run via Compose.
#
# Usage:
#   ./scripts/deploy-travel.sh [--deploy-dir PATH] [--branch NAME] [--remote URL]
#
# See README "从 travel 分支本地构建部署" or run with --help.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE_DIR="${SCRIPT_DIR}/deploy"

# vtea fork — always used unless --remote / TREK_GIT_REMOTE overrides
DEFAULT_GIT_REMOTE="https://github.com/vtea/TREK.git"
DEFAULT_GIT_BRANCH="travel"
DEFAULT_GITHUB_SLUG="vtea/TREK"

DEPLOY_DIR="${HOME}/trek-deploy"
BRANCH="$DEFAULT_GIT_BRANCH"
REMOTE=""
IMAGE_TAG="trek:travel-local"
NO_PULL=0
SKIP_BUILD=0
BUILD_ONLY=0
FRESH_CLONE=0
SOURCE_DIR=""
NO_INSTALL_DOCKER=0
NO_DOCKER_MIRROR=0

# CN VPS: Go/npm/apt mirrors + skip compiling gosu (use apt gosu). Set TREK_CN_BUILD=0 to disable.
TREK_CN_BUILD="${TREK_CN_BUILD:-1}"

GIT_SHA=""
HEALTH_URL="http://localhost:3000/api/health"
HEALTH_TIMEOUT=60

log() { printf '[deploy] %s\n' "$*"; }
warn() { printf '[deploy] WARN: %s\n' "$*" >&2; }
die() { printf '[deploy] ERROR: %s\n' "$*" >&2; exit 1; }

# Run as root when already root; otherwise prefix with sudo.
maybe_sudo() {
  if [[ "$(id -u)" -eq 0 ]]; then
    "$@"
  else
    sudo "$@"
  fi
}

url_reachable() {
  local url="$1"
  command -v curl >/dev/null 2>&1 || return 1
  curl -fsSL --connect-timeout 5 --max-time 15 -o /dev/null "$url" 2>/dev/null
}

usage() {
  cat <<'EOF'
Usage: deploy-travel.sh [OPTIONS]

Pull the latest code from vtea/TREK (travel branch), build a local Docker image, and start/update via Compose.
Git clone is tried first; if blocked, downloads branch zip from GitHub.

Options:
  --deploy-dir PATH   Deployment root (default: ~/trek-deploy)
  --remote URL        Git remote (default: vtea/TREK fork)
  --branch NAME       Git branch (default: travel)
  --image TAG         Local image tag for compose (default: trek:travel-local)
  --no-pull           Skip git update; rebuild from existing .build/repo
  --source-dir PATH   Build from a local checkout (rsync) instead of git/zip
  --skip-build        Skip docker build; only compose up (quick restart)
  --build-only        Build image only; do not start containers
  --fresh-clone       Delete .build/repo and clone again
  --no-install-docker Do not auto-install/start Docker when missing
  --no-docker-mirror  Do not configure Docker Hub registry mirrors
  -h, --help          Show this help

Deploy directory layout:
  docker-compose.yml            synced from repo each run
  docker-compose.override.yml   local image override (created once)
  .env                          secrets (created once with ENCRYPTION_KEY)
  .trek-deploy.conf             git remote + branch (created on first run)
  data/ uploads/                persistent volumes
  .build/repo/                  source tree for docker build (git or zip)
EOF
}

github_slug_from_remote() {
  local url="${1%/}"
  if [[ "$url" =~ github\.com[:/]+([^/]+)/([^/.]+)(\.git)?$ ]]; then
    printf '%s/%s' "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}"
    return 0
  fi
  printf '%s' "$DEFAULT_GITHUB_SLUG"
}

github_zip_urls() {
  local slug="$1" branch="$2"
  printf '%s\n' \
    "https://codeload.github.com/${slug}/zip/refs/heads/${branch}" \
    "https://github.com/${slug}/archive/refs/heads/${branch}.zip"
}

download_file() {
  local url="$1" dest="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --connect-timeout 30 --max-time 600 "$url" -o "$dest"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$dest" "$url"
  else
    return 1
  fi
}

fetch_branch_sha() {
  local slug="$1" branch="$2"
  local api_url="https://api.github.com/repos/${slug}/commits/${branch}"
  local tmp json sha
  tmp="$(mktemp)"
  if ! download_file "$api_url" "$tmp"; then
    rm -f "$tmp"
    return 1
  fi
  json="$(cat "$tmp")"
  rm -f "$tmp"
  if command -v python3 >/dev/null 2>&1; then
    sha="$(python3 -c "import json,sys; print(json.load(sys.stdin)['sha'][:7])" <<<"$json" 2>/dev/null || true)"
  else
    sha="$(printf '%s' "$json" | grep -o '"sha": "[a-f0-9]\{40\}"' | head -1 | grep -o '[a-f0-9]\{40\}' | cut -c1-7)"
  fi
  [[ -n "$sha" ]] || return 1
  printf '%s' "$sha"
}

ensure_unzip() {
  command -v unzip >/dev/null 2>&1 && return 0
  log "Installing unzip..."
  if command -v apt-get >/dev/null 2>&1; then
    maybe_sudo apt-get update -qq && maybe_sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq unzip
  elif command -v dnf >/dev/null 2>&1; then
    maybe_sudo dnf install -y unzip
  elif command -v yum >/dev/null 2>&1; then
    maybe_sudo yum install -y unzip
  fi
  command -v unzip >/dev/null 2>&1
}

parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --deploy-dir)   DEPLOY_DIR="$2"; shift 2 ;;
      --branch)       BRANCH="$2"; shift 2 ;;
      --remote)       REMOTE="$2"; shift 2 ;;
      --image)        IMAGE_TAG="$2"; shift 2 ;;
      --no-pull)      NO_PULL=1; shift ;;
      --source-dir)   SOURCE_DIR="$2"; shift 2 ;;
      --skip-build)   SKIP_BUILD=1; shift ;;
      --build-only)   BUILD_ONLY=1; shift ;;
      --fresh-clone)  FRESH_CLONE=1; shift ;;
      --no-install-docker) NO_INSTALL_DOCKER=1; shift ;;
      --no-docker-mirror) NO_DOCKER_MIRROR=1; shift ;;
      -h|--help)      usage; exit 0 ;;
      *)              die "Unknown option: $1 (use --help)" ;;
    esac
  done
}

deploy_conf_file() {
  echo "${DEPLOY_DIR}/.trek-deploy.conf"
}

normalize_git_remote() {
  local url="${1%/}"
  # git clone accepts both; strip trailing slash to avoid odd paths
  printf '%s' "$url"
}

load_deploy_git_config() {
  local conf
  conf="$(deploy_conf_file)"
  [[ -f "$conf" ]] || return 0
  local _saved_remote="$REMOTE"
  local _saved_branch="$BRANCH"
  # shellcheck disable=SC1090
  source "$conf"
  if [[ -z "$_saved_remote" && -n "${TREK_GIT_REMOTE:-}" ]]; then
    REMOTE="$(normalize_git_remote "$TREK_GIT_REMOTE")"
  fi
  if [[ -z "$_saved_branch" || "$_saved_branch" == "$DEFAULT_GIT_BRANCH" ]]; then
    if [[ -n "${TREK_GIT_BRANCH:-}" ]]; then
      BRANCH="$TREK_GIT_BRANCH"
    fi
  fi
}

save_deploy_git_config() {
  local conf
  conf="$(deploy_conf_file)"
  cat > "$conf" <<EOF
# Git source (default: vtea/TREK travel branch)
TREK_GIT_REMOTE=${REMOTE}
TREK_GIT_BRANCH=${BRANCH}
EOF
  log "Git source: ${REMOTE} @ ${BRANCH}"
}

resolve_git_source() {
  local remote_cli="$REMOTE"
  local branch_cli="$BRANCH"

  load_deploy_git_config

  if [[ -n "$remote_cli" ]]; then
    REMOTE="$(normalize_git_remote "$remote_cli")"
  elif [[ -n "$REMOTE" ]]; then
    REMOTE="$(normalize_git_remote "$REMOTE")"
  elif [[ -n "${TREK_GIT_REMOTE:-}" ]]; then
    REMOTE="$(normalize_git_remote "$TREK_GIT_REMOTE")"
  else
    REMOTE="$DEFAULT_GIT_REMOTE"
  fi

  if [[ -n "$branch_cli" ]]; then
    BRANCH="$branch_cli"
  fi
  BRANCH="${BRANCH:-$DEFAULT_GIT_BRANCH}"

  mkdir -p "$DEPLOY_DIR"
  save_deploy_git_config
}

detect_os() {
  case "$(uname -s)" in
    Darwin) echo darwin ;;
    Linux)  echo linux ;;
    *)      echo unknown ;;
  esac
}

docker_cli_available() {
  command -v docker >/dev/null 2>&1
}

docker_daemon_ready() {
  docker info >/dev/null 2>&1
}

docker_compose_available() {
  docker compose version >/dev/null 2>&1
}

wait_for_docker_daemon() {
  local timeout="${1:-120}"
  local elapsed=0
  log "Waiting for Docker daemon (timeout ${timeout}s)..."
  while ! docker_daemon_ready; do
    sleep 2
    elapsed=$((elapsed + 2))
    if [[ "$elapsed" -ge "$timeout" ]]; then
      return 1
    fi
  done
  log "Docker daemon is ready"
  return 0
}

ensure_homebrew() {
  if command -v brew >/dev/null 2>&1; then
    return 0
  fi
  if [[ "$NO_INSTALL_DOCKER" -eq 1 ]]; then
    return 1
  fi
  if ! command -v curl >/dev/null 2>&1; then
    warn "curl is required to install Homebrew"
    return 1
  fi
  log "Homebrew not found — installing (non-interactive)..."
  NONINTERACTIVE=1 /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  if [[ -x /opt/homebrew/bin/brew ]]; then
    eval "$(/opt/homebrew/bin/brew shellenv)"
  elif [[ -x /usr/local/bin/brew ]]; then
    eval "$(/usr/local/bin/brew shellenv)"
  fi
  command -v brew >/dev/null 2>&1
}

install_docker_linux() {
  if [[ "$NO_INSTALL_DOCKER" -eq 1 ]]; then
    return 1
  fi

  local tried=0
  local methods=()

  # Prefer mirrors that are actually reachable (common issue on CN cloud VPS).
  if url_reachable "https://download.docker.com/linux/"; then
    methods+=(official)
  else
    warn "download.docker.com unreachable — skipping official installer"
  fi
  if url_reachable "https://mirrors.aliyun.com/docker-ce/linux/"; then
    methods+=(aliyun)
  fi
  if command -v apt-get >/dev/null 2>&1; then
    methods+=(distro)
  elif command -v dnf >/dev/null 2>&1 || command -v yum >/dev/null 2>&1; then
    methods+=(distro)
  fi
  if [[ ${#methods[@]} -eq 0 ]]; then
    methods+=(official)
  fi

  for method in "${methods[@]}"; do
    tried=1
    log "Trying Docker install: ${method}..."
    case "$method" in
      official)
        if command -v curl >/dev/null 2>&1 && curl -fsSL https://get.docker.com | sh; then
          start_docker_linux
          if docker_cli_available && docker_daemon_ready; then return 0; fi
        fi
        warn "Official get.docker.com install did not produce a running daemon"
        ;;
      aliyun)
        if install_docker_ce_aliyun; then
          start_docker_linux
          if docker_cli_available && docker_daemon_ready; then return 0; fi
        fi
        warn "Aliyun Docker CE mirror install failed"
        ;;
      distro)
        if install_docker_distro_packages; then
          start_docker_linux
          if docker_cli_available && docker_daemon_ready; then return 0; fi
        fi
        warn "Distribution package install failed"
        ;;
    esac
  done

  [[ "$tried" -eq 1 ]] || warn "No Docker install method was available"
  return 1
}

start_docker_linux() {
  if command -v systemctl >/dev/null 2>&1; then
    maybe_sudo systemctl enable --now docker 2>/dev/null || true
  elif command -v service >/dev/null 2>&1; then
    maybe_sudo service docker start 2>/dev/null || true
  fi
  ensure_docker_group_membership
}

ensure_docker_group_membership() {
  if [[ "$(id -u)" -eq 0 ]]; then
    return 0
  fi
  if docker_daemon_ready; then
    return 0
  fi
  if id -nG "$USER" 2>/dev/null | grep -q '\bdocker\b'; then
    return 0
  fi
  maybe_sudo usermod -aG docker "$USER" 2>/dev/null || true
  warn "Added ${USER} to the docker group — run 'newgrp docker' or log in again if docker still denies access"
  if command -v sg >/dev/null 2>&1; then
    sg docker -c "docker info" >/dev/null 2>&1 || true
  fi
}

install_docker_ce_aliyun() {
  [[ -f /etc/os-release ]] || return 1
  # shellcheck disable=SC1091
  . /etc/os-release
  local id="${ID:-}"
  local codename="${VERSION_CODENAME:-}"
  local arch

  case "$id" in
    ubuntu|debian) ;;
    *) return 1 ;;
  esac
  [[ -n "$codename" ]] || return 1
  command -v apt-get >/dev/null 2>&1 || return 1
  arch="$(dpkg --print-architecture 2>/dev/null || uname -m)"

  log "Installing Docker CE from Aliyun mirror (${id} ${codename})..."
  maybe_sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL "https://mirrors.aliyun.com/docker-ce/linux/${id}/gpg" -o /tmp/docker-ce.gpg.asc || return 1

  local signed_by
  if command -v gpg >/dev/null 2>&1; then
    maybe_sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg /tmp/docker-ce.gpg.asc
    signed_by="signed-by=/etc/apt/keyrings/docker.gpg"
  else
    maybe_sudo mv /tmp/docker-ce.gpg.asc /etc/apt/keyrings/docker.asc
    signed_by="signed-by=/etc/apt/keyrings/docker.asc"
  fi
  rm -f /tmp/docker-ce.gpg.asc

  echo "deb [arch=${arch} ${signed_by}] https://mirrors.aliyun.com/docker-ce/linux/${id} ${codename} stable" \
    | maybe_sudo tee /etc/apt/sources.list.d/docker-ce.list >/dev/null

  maybe_sudo apt-get update -qq || return 1
  maybe_sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
    docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin || return 1
  docker_cli_available
}

install_docker_distro_packages() {
  if command -v apt-get >/dev/null 2>&1; then
    log "Installing Docker from distribution packages (docker.io)..."
    maybe_sudo apt-get update -qq || return 1
    maybe_sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker.io || return 1
    maybe_sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
      docker-compose-plugin 2>/dev/null || \
    maybe_sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
      docker-compose-v2 2>/dev/null || true
    docker_cli_available
    return
  fi
  if command -v dnf >/dev/null 2>&1; then
    log "Installing Docker from distribution packages (dnf)..."
    maybe_sudo dnf install -y docker docker-compose-plugin 2>/dev/null || \
    maybe_sudo dnf install -y docker 2>/dev/null || return 1
    return 0
  fi
  if command -v yum >/dev/null 2>&1; then
    log "Installing Docker from distribution packages (yum)..."
    maybe_sudo yum install -y docker 2>/dev/null || return 1
    return 0
  fi
  return 1
}

start_docker_macos() {
  if [[ -d "/Applications/Docker.app" ]]; then
    log "Starting Docker Desktop..."
    open -a Docker 2>/dev/null || true
    wait_for_docker_daemon 90 && return 0
  fi
  if command -v colima >/dev/null 2>&1; then
    log "Starting Colima..."
    colima start --cpu 2 --memory 4 --disk 60 2>/dev/null || colima start 2>/dev/null || true
    wait_for_docker_daemon 60 && return 0
  fi
  return 1
}

install_docker_macos() {
  if [[ "$NO_INSTALL_DOCKER" -eq 1 ]]; then
    return 1
  fi
  ensure_homebrew || return 1

  if [[ ! -d "/Applications/Docker.app" ]] && ! brew list --cask docker >/dev/null 2>&1; then
    log "Installing latest Docker Desktop via Homebrew..."
    brew install --cask docker
  fi

  if start_docker_macos; then
    return 0
  fi

  warn "Docker Desktop not ready — falling back to Colima + Docker CLI..."
  brew install colima docker
  colima start --cpu 2 --memory 4 --disk 60 2>/dev/null || colima start
  wait_for_docker_daemon 90
}

install_docker_compose_linux() {
  if [[ "$NO_INSTALL_DOCKER" -eq 1 ]]; then
    return 1
  fi
  log "docker compose plugin missing — installing..."
  if command -v apt-get >/dev/null 2>&1; then
    maybe_sudo apt-get update -qq
    maybe_sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker-compose-plugin 2>/dev/null || \
    maybe_sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker-compose-v2 2>/dev/null || \
    return 1
  elif command -v dnf >/dev/null 2>&1; then
    maybe_sudo dnf install -y docker-compose-plugin
  elif command -v yum >/dev/null 2>&1; then
    maybe_sudo yum install -y docker-compose-plugin 2>/dev/null || return 1
  else
    return 1
  fi
  docker_compose_available
}

ensure_docker() {
  local os
  os="$(detect_os)"

  if ! docker_cli_available || ! docker_daemon_ready; then
    if docker_cli_available && ! docker_daemon_ready; then
      log "Docker is installed but the daemon is not running — trying to start it..."
      case "$os" in
        darwin) start_docker_macos || true ;;
        linux)
          if command -v systemctl >/dev/null 2>&1; then
            maybe_sudo systemctl start docker 2>/dev/null || true
          elif command -v service >/dev/null 2>&1; then
            maybe_sudo service docker start 2>/dev/null || true
          fi
          ;;
      esac
    fi

    if ! docker_daemon_ready; then
      log "Docker not available — attempting automatic installation..."
      case "$os" in
        darwin) install_docker_macos || die "Failed to install/start Docker on macOS. Install Docker Desktop manually: https://docs.docker.com/desktop/setup/install/mac-install/" ;;
        linux)  install_docker_linux || die "Failed to install Docker on Linux. If download.docker.com is blocked, the script tries Aliyun mirror and distro packages — ensure apt can reach your mirror. Manual: apt install docker.io docker-compose-plugin" ;;
        *)      die "Unsupported OS ($(uname -s)) — install Docker manually: https://docs.docker.com/get-docker/" ;;
      esac
    fi
  fi

  if ! docker_daemon_ready; then
    wait_for_docker_daemon 30 || die "Docker daemon is not running. Start Docker Desktop or run: colima start / sudo systemctl start docker"
  fi

  if ! docker_compose_available; then
    case "$os" in
      linux)
        install_docker_compose_linux || die "docker compose is required — install the compose plugin for your distro"
        ;;
      darwin)
        die "docker compose is missing — reinstall or restart Docker Desktop"
        ;;
      *)
        die "docker compose is required"
        ;;
    esac
  fi

  log "Docker $(docker version --format '{{.Client.Version}}' 2>/dev/null || echo unknown), Compose $(docker compose version --short 2>/dev/null || echo unknown)"
}

preflight() {
  command -v git >/dev/null 2>&1 || die "git is required"
  ensure_docker

  if docker info 2>/dev/null | grep -qi 'rootless'; then
    : # rootless is fine
  fi
  if command -v snap >/dev/null 2>&1 && snap list docker 2>/dev/null | grep -q docker; then
    warn "Docker installed via snap may fail with no-new-privileges in compose."
    warn "See wiki/Troubleshooting.md — use official Docker CE or adjust compose security opts."
  fi

  mkdir -p "${DEPLOY_DIR}/data" "${DEPLOY_DIR}/uploads" "${DEPLOY_DIR}/.build"
  DEPLOY_DIR="$(cd "${DEPLOY_DIR}" && pwd)"
  # Compose runs the app as uid 1000 (node) on a read_only rootfs; bind mounts
  # must be writable on the host or SQLite fails with SQLITE_READONLY.
  if chown -R 1000:1000 "${DEPLOY_DIR}/data" "${DEPLOY_DIR}/uploads" 2>/dev/null; then
    :
  elif command -v sudo >/dev/null 2>&1 && sudo chown -R 1000:1000 "${DEPLOY_DIR}/data" "${DEPLOY_DIR}/uploads"; then
    :
  else
    warn "Could not chown data/uploads to uid 1000 — run: sudo chown -R 1000:1000 ${DEPLOY_DIR}/data ${DEPLOY_DIR}/uploads"
    warn "Without this, admin reset (reset-admin-docker.sh) and DB writes may fail."
  fi
  log "Deploy directory: ${DEPLOY_DIR}"
}

write_override() {
  local override_file="${DEPLOY_DIR}/docker-compose.override.yml"
  cat > "$override_file" <<EOF
# Local image override — managed by scripts/deploy-travel.sh
services:
  app:
    image: ${IMAGE_TAG}
EOF
  log "Wrote ${override_file} (image: ${IMAGE_TAG})"
}

sync_override_image() {
  local override_file="${DEPLOY_DIR}/docker-compose.override.yml"
  if [[ ! -f "$override_file" ]]; then
    write_override
    return
  fi
  if grep -q "image: ${IMAGE_TAG}" "$override_file" 2>/dev/null; then
    return
  fi
  if grep -q '^[[:space:]]*image:' "$override_file"; then
    if [[ "$(uname -s)" == "Darwin" ]]; then
      sed -i '' "s|^[[:space:]]*image:.*|    image: ${IMAGE_TAG}|" "$override_file"
    else
      sed -i "s|^[[:space:]]*image:.*|    image: ${IMAGE_TAG}|" "$override_file"
    fi
    log "Updated image in ${override_file} → ${IMAGE_TAG}"
  else
    write_override
  fi
}

ensure_env() {
  local env_file="${DEPLOY_DIR}/.env"
  if [[ -f "$env_file" ]]; then
    return
  fi

  local key=""
  local github_slug
  github_slug="$(github_slug_from_remote "${REMOTE:-$DEFAULT_GIT_REMOTE}")"
  if command -v openssl >/dev/null 2>&1; then
    key="$(openssl rand -hex 32)"
  else
    die "Missing ${env_file} and openssl not found — create .env with ENCRYPTION_KEY (openssl rand -hex 32)"
  fi

  if [[ -f "${TEMPLATE_DIR}/.env.example" ]]; then
    cp "${TEMPLATE_DIR}/.env.example" "$env_file"
    if [[ "$(uname -s)" == "Darwin" ]]; then
      sed -i '' "s|^ENCRYPTION_KEY=.*|ENCRYPTION_KEY=${key}|" "$env_file"
      sed -i '' "s|^TREK_GITHUB_REPO=.*|TREK_GITHUB_REPO=${github_slug}|" "$env_file"
    else
      sed -i "s|^ENCRYPTION_KEY=.*|ENCRYPTION_KEY=${key}|" "$env_file"
      sed -i "s|^TREK_GITHUB_REPO=.*|TREK_GITHUB_REPO=${github_slug}|" "$env_file"
    fi
  else
    cat > "$env_file" <<EOF
ENCRYPTION_KEY=${key}
TZ=UTC
ALLOWED_ORIGINS=
APP_URL=
TREK_GITHUB_REPO=${github_slug}
EOF
  fi
  log "Created ${env_file} with a new ENCRYPTION_KEY"
  warn "Review ${env_file} — set TZ, ALLOWED_ORIGINS, APP_URL as needed."
}

ensure_deploy_dir() {
  sync_override_image
  ensure_env

  if [[ -f "${DEPLOY_DIR}/data/travel.db" ]]; then
    log "Existing database detected — migrations run automatically at startup."
  fi
}

repo_dir() {
  echo "${DEPLOY_DIR}/.build/repo"
}

source_has_dockerfile() {
  [[ -f "$(repo_dir)/Dockerfile" ]]
}

try_git_sync() {
  local repo
  repo="$(repo_dir)"

  if ! command -v git >/dev/null 2>&1; then
    return 1
  fi

  if [[ ! -d "$repo/.git" ]]; then
    log "Cloning ${REMOTE} (branch: ${BRANCH}) → ${repo}"
    if git clone --branch "$BRANCH" --depth 1 "$REMOTE" "$repo" 2>/dev/null; then
      return 0
    fi
    warn "git clone failed"
    rm -rf "$repo"
    return 1
  fi

  log "Updating ${repo} via git (branch: ${BRANCH})"
  git -C "$repo" remote set-url origin "$REMOTE" 2>/dev/null || git -C "$repo" remote add origin "$REMOTE"
  if git -C "$repo" fetch --depth 1 origin "$BRANCH" 2>/dev/null \
    && git -C "$repo" checkout "$BRANCH" 2>/dev/null \
    && git -C "$repo" reset --hard "origin/${BRANCH}" 2>/dev/null; then
    return 0
  fi
  warn "git fetch/reset failed"
  return 1
}

sync_repo_via_zip() {
  local repo slug tmpdir zip_path extract_root url
  repo="$(repo_dir)"
  slug="$(github_slug_from_remote "$REMOTE")"

  ensure_unzip || die "unzip is required for zip fallback — install unzip and retry"

  tmpdir="$(mktemp -d)"
  zip_path="${tmpdir}/source.zip"
  trap 'rm -rf "$tmpdir"' RETURN

  log "Fetching ${slug}@${BRANCH} as zip (git unavailable or blocked)..."
  local downloaded=0
  while IFS= read -r url; do
    log "Trying ${url}"
    if download_file "$url" "$zip_path" && [[ -s "$zip_path" ]]; then
      downloaded=1
      break
    fi
    warn "Download failed: ${url}"
  done < <(github_zip_urls "$slug" "$BRANCH")
  [[ "$downloaded" -eq 1 ]] || return 1

  unzip -q "$zip_path" -d "${tmpdir}/extract"
  extract_root="$(find "${tmpdir}/extract" -mindepth 1 -maxdepth 1 -type d | head -1)"
  [[ -n "$extract_root" && -f "${extract_root}/Dockerfile" ]] || return 1

  rm -rf "$repo"
  mv "$extract_root" "$repo"

  GIT_SHA="$(fetch_branch_sha "$slug" "$BRANCH" || true)"
  if [[ -z "$GIT_SHA" ]]; then
    GIT_SHA="zip-$(date -u +%Y%m%d-%H%M)"
  fi
  printf '%s\n' "$GIT_SHA" > "${repo}/.source-sha"
  log "Source extracted from zip at ${GIT_SHA} (${BRANCH})"
  return 0
}

sync_repo_via_local() {
  local repo src
  repo="$(repo_dir)"
  src="$(cd "$SOURCE_DIR" && pwd)"
  [[ -f "${src}/Dockerfile" ]] || die "--source-dir must point at a TREK repo root (missing Dockerfile): ${src}"

  mkdir -p "$(dirname "$repo")"
  rm -rf "$repo"
  mkdir -p "$repo"

  if command -v rsync >/dev/null 2>&1; then
    rsync -a --delete \
      --exclude node_modules \
      --exclude .git \
      --exclude data \
      --exclude uploads \
      --exclude client/dist \
      --exclude '*/dist' \
      --exclude .build \
      "${src}/" "${repo}/"
  else
    die "rsync is required for --source-dir (install rsync and retry)"
  fi

  if command -v git >/dev/null 2>&1 && git -C "$src" rev-parse --short HEAD >/dev/null 2>&1; then
    GIT_SHA="local-$(git -C "$src" rev-parse --short HEAD)"
  else
    GIT_SHA="local-$(date -u +%Y%m%d-%H%M)"
  fi
  printf '%s\n' "$GIT_SHA" > "${repo}/.source-sha"
  log "Source synced from local directory: ${src} (${GIT_SHA})"
}

sync_repo() {
  local repo
  repo="$(repo_dir)"

  if [[ "$FRESH_CLONE" -eq 1 && -d "$repo" ]]; then
    log "Removing existing build cache: ${repo}"
    rm -rf "$repo"
  fi

  if [[ -n "$SOURCE_DIR" ]]; then
    sync_repo_via_local
    return
  fi

  if [[ "$NO_PULL" -eq 1 ]]; then
    source_has_dockerfile || die "--no-pull requires existing source in ${repo}"
    log "Skipping source update (--no-pull)"
    if [[ -d "$repo/.git" ]]; then
      GIT_SHA="$(git -C "$repo" rev-parse --short HEAD)"
    elif [[ -f "${repo}/.source-sha" ]]; then
      GIT_SHA="$(tr -d '[:space:]' < "${repo}/.source-sha")"
    else
      GIT_SHA="cached"
    fi
    log "Using cached source (${GIT_SHA})"
    return
  fi

  if try_git_sync; then
    GIT_SHA="$(git -C "$repo" rev-parse --short HEAD)"
    log "Source at commit: ${GIT_SHA} (${BRANCH}) via git"
    return
  fi

  warn "git sync failed — falling back to zip download"
  sync_repo_via_zip || die "Failed to fetch source via git and zip. Check network: ${DEFAULT_GITHUB_SLUG}@${BRANCH}"
}

sync_compose() {
  local repo src dst
  repo="$(repo_dir)"
  src="${repo}/docker-compose.yml"
  dst="${DEPLOY_DIR}/docker-compose.yml"
  [[ -f "$src" ]] || die "Missing ${src} — is this a TREK repository?"
  cp "$src" "$dst"
  log "Synced docker-compose.yml from repo"
}

docker_hub_reachable() {
  command -v curl >/dev/null 2>&1 || return 1
  local code
  code="$(curl -sS --connect-timeout 5 --max-time 12 -o /dev/null -w "%{http_code}" \
    "https://registry-1.docker.io/v2/" 2>/dev/null || echo "000")"
  [[ "$code" == "401" || "$code" == "200" ]]
}

golang_proxy_reachable() {
  command -v curl >/dev/null 2>&1 || return 1
  local code
  code="$(curl -sS --connect-timeout 5 --max-time 12 -o /dev/null -w "%{http_code}" \
    "https://proxy.golang.org/" 2>/dev/null || echo "000")"
  [[ "$code" =~ ^[2345] ]]
}

should_use_cn_build() {
  case "${TREK_CN_BUILD:-1}" in
    0|false|no|OFF) return 1 ;;
    1|true|yes|ON) return 0 ;;
    auto)
      if ! docker_hub_reachable; then return 0; fi
      if ! golang_proxy_reachable; then return 0; fi
      return 1
      ;;
    *) return 0 ;;
  esac
}

append_cn_build_args() {
  local -n _args=$1
  log "CN build: goproxy.cn + npmmirror + Aliyun apt + apt gosu (skip Go compile)"
  _args+=(--build-arg "GOPROXY=https://goproxy.cn,direct")
  _args+=(--build-arg "USE_CN_MIRROR=1")
  _args+=(--build-arg "SKIP_GOSU_BUILD=1")
  _args+=(--build-arg "NPM_REGISTRY=https://registry.npmmirror.com")
  _args+=(--build-arg "TREK_CN_CACHEBUST=${GIT_SHA:-cn}")
}

dockerfile_needs_cn_patch() {
  local df="$1"
  [[ -f "$df" ]] || return 1
  if grep -q 'trek-cn-patched' "$df" 2>/dev/null; then
    return 1
  fi
  if grep -q 'SKIP_GOSU_BUILD' "$df" 2>/dev/null; then
    return 1
  fi
  grep -q 'go install github.com/tianon/gosu' "$df" 2>/dev/null
}

dockerfile_has_gosu_compile() {
  local df="$1"
  if grep -q 'trek-cn-patched' "$df" 2>/dev/null; then
    return 1
  fi
  if grep -q 'SKIP_GOSU_BUILD' "$df" 2>/dev/null; then
    return 1
  fi
  grep -q 'go install github.com/tianon/gosu' "$df" 2>/dev/null
}

run_cn_dockerfile_patch() {
  local df="$1"
  local patch_py="${SCRIPT_DIR}/deploy/patch-dockerfile-cn.py"
  if [[ -f "$patch_py" ]]; then
    python3 "$patch_py" "$df"
    return
  fi
  if [[ -f "${SCRIPT_DIR}/patch-dockerfile-cn.py" ]]; then
    python3 "${SCRIPT_DIR}/patch-dockerfile-cn.py" "$df"
    return
  fi
  command -v python3 >/dev/null 2>&1 || die "python3 required to patch Dockerfile for CN build"
  log "Applying embedded CN Dockerfile patch (copy scripts/deploy/ for standalone updates)"
  python3 - "$df" <<'PATCH_PY'
import re, shutil, sys
from pathlib import Path

def patch(text):
    if "trek-cn-patched" in text and "SKIP_GOSU_BUILD" in text:
        return text
    gosu_block = re.compile(r"FROM golang[^\n]* AS gosu-build\n.*?(?=\n# ── Stage 1|\nFROM node:24-alpine AS shared-builder)", re.DOTALL)
    gosu_stub = "FROM alpine:3.21 AS gosu-build\n# trek-cn-patched: stub — production stage installs gosu via apt\nRUN mkdir -p /out && printf '#!/bin/sh\\nexec \"$@\"\\n' > /out/gosu && chmod +x /out/gosu\n"
    if gosu_block.search(text):
        text = gosu_block.sub(gosu_stub + "\n", text, count=1)
    def inject_npm(m):
        block = m.group(0)
        if "NPM_REGISTRY" in block:
            return block
        return block.replace("WORKDIR /app\n", "ARG NPM_REGISTRY=\nRUN if [ -n \"$NPM_REGISTRY\" ]; then npm config set registry \"$NPM_REGISTRY\"; fi\nWORKDIR /app\n", 1)
    text = re.sub(r"FROM node:24-alpine AS (?:shared|client|server)-builder\n", inject_npm, text)
    if "USE_CN_MIRROR" not in text:
        text = text.replace("COPY server/package.json ./server/\n\nRUN apt-get update",
            "COPY server/package.json ./server/\n\nARG USE_CN_MIRROR=0\nARG SKIP_GOSU_BUILD=0\nARG NPM_REGISTRY=\nARG TREK_CN_CACHEBUST=1\n"
            "RUN if [ -n \"$NPM_REGISTRY\" ]; then npm config set registry \"$NPM_REGISTRY\"; fi && \\\n"
            "    if [ \"$USE_CN_MIRROR\" = \"1\" ]; then \\\n"
            "      sed -i 's|deb.debian.org|mirrors.aliyun.com|g; s|security.debian.org|mirrors.aliyun.com|g' /etc/apt/sources.list.d/debian.sources 2>/dev/null || \\\n"
            "      sed -i 's|deb.debian.org|mirrors.aliyun.com|g; s|security.debian.org|mirrors.aliyun.com|g' /etc/apt/sources.list 2>/dev/null || true; \\\n"
            "    fi && \\\n    apt-get update", 1)
        # Legacy Dockerfiles installed libkitinerary-bin unconditionally; ensure
        # apt gosu is present when SKIP_GOSU_BUILD=1. Current Dockerfile already
        # installs gosu via $(if [ "$SKIP_GOSU_BUILD" = "1" ]; then echo gosu; fi).
        if "SKIP_GOSU_BUILD" not in text or 'echo gosu' not in text:
            text = text.replace("libkitinerary-bin &&", "libkitinerary-bin gosu &&", 1)
    if 'gosu-built' not in text:
        text = text.replace("COPY --from=gosu-build /out/gosu /usr/local/bin/gosu\n",
            "COPY --from=gosu-build /out/gosu /usr/local/bin/gosu-built\n"
            "RUN if [ \"$SKIP_GOSU_BUILD\" = \"1\" ]; then \\\n"
            "      cp -f /usr/bin/gosu /usr/local/bin/gosu && chmod +x /usr/local/bin/gosu; \\\n"
            "    else \\\n"
            "      mv /usr/local/bin/gosu-built /usr/local/bin/gosu; \\\n"
            "    fi && rm -f /usr/local/bin/gosu-built\n", 1)
    text = re.sub(
        r'COPY --from=gosu-build /out/gosu /usr/local/bin/gosu\nRUN if \[ "\$SKIP_GOSU_BUILD" = "1" \].*?ln -sf.*?fi\n',
        "COPY --from=gosu-build /out/gosu /usr/local/bin/gosu-built\n"
        "RUN if [ \"$SKIP_GOSU_BUILD\" = \"1\" ]; then \\\n"
        "      cp -f /usr/bin/gosu /usr/local/bin/gosu && chmod +x /usr/local/bin/gosu; \\\n"
        "    else \\\n"
        "      mv /usr/local/bin/gosu-built /usr/local/bin/gosu; \\\n"
        "    fi && rm -f /usr/local/bin/gosu-built\n",
        text, count=1, flags=re.DOTALL)
    if not text.startswith("# trek-cn-patched"):
        text = "# trek-cn-patched — auto-applied by deploy-travel.sh for CN builds\n" + text
    return text

path = Path(sys.argv[1])
original = path.read_text(encoding="utf-8")
if "go install github.com/tianon/gosu@latest" in original and "SKIP_GOSU_BUILD" not in original:
    shutil.copy2(path, path.with_suffix(path.suffix + ".bak"))
patched = patch(original)
path.write_text(patched, encoding="utf-8")
if "go install github.com/tianon/gosu@latest" in patched and "SKIP_GOSU_BUILD" not in patched:
    sys.exit(1)
PATCH_PY
}

prepare_dockerfile_for_build() {
  local repo df bundled_df
  repo="$(repo_dir)"
  df="${repo}/Dockerfile"
  [[ -f "$df" ]] || die "Missing ${df}"

  if ! should_use_cn_build; then
    return 0
  fi

  bundled_df="${SCRIPT_DIR}/../Dockerfile"
  if [[ -f "$bundled_df" ]] && grep -q 'SKIP_GOSU_BUILD' "$bundled_df" 2>/dev/null; then
    if dockerfile_has_gosu_compile "$df"; then
      log "Replacing legacy Dockerfile with CN-ready version from script bundle"
      cp "$bundled_df" "$df"
      return 0
    fi
  fi

  if ! dockerfile_needs_cn_patch "$df"; then
    log "Dockerfile already CN-ready (SKIP_GOSU_BUILD / trek-cn-patched)"
    return 0
  fi

  log "Patching legacy Dockerfile in ${repo} (server repo lacks CN fixes — do not use cached gosu layer)"
  run_cn_dockerfile_patch "$df" || die "CN Dockerfile patch failed"

  if dockerfile_has_gosu_compile "$df" && ! grep -q 'trek-cn-patched' "$df"; then
    die "CN Dockerfile patch incomplete — still contains gosu go install"
  fi
  log "Dockerfile CN patch OK (gosu compile removed, Aliyun apt added)"
}

docker_mirror_list() {
  if [[ -n "${TREK_DOCKER_MIRRORS:-}" ]]; then
    printf '%s\n' "${TREK_DOCKER_MIRRORS//,/\\n}"
    return
  fi
  printf '%s\n' \
    "https://docker.m.daocloud.io" \
    "https://docker.1ms.run" \
    "https://docker.xuanyuan.me"
}

configure_docker_registry_mirrors() {
  local mirror
  local -a mirrors=()
  while IFS= read -r mirror; do
    [[ -n "$mirror" ]] && mirrors+=("$mirror")
  done < <(docker_mirror_list)

  [[ ${#mirrors[@]} -gt 0 ]] || return 1

  log "Configuring Docker Hub registry mirrors (${#mirrors[@]} endpoints)..."
  maybe_sudo mkdir -p /etc/docker

  if [[ -f /etc/docker/daemon.json ]] && [[ ! -f /etc/docker/daemon.json.bak.deploy ]]; then
    maybe_sudo cp /etc/docker/daemon.json /etc/docker/daemon.json.bak.deploy
  fi

  if command -v python3 >/dev/null 2>&1; then
    TREK_MIRROR_JSON="$(printf '%s\n' "${mirrors[@]}" | python3 -c "import json,sys; print(json.dumps([l.strip() for l in sys.stdin if l.strip()]))")"
    maybe_sudo env TREK_MIRROR_JSON="$TREK_MIRROR_JSON" python3 - <<'PY'
import json, os
mirrors = json.loads(os.environ["TREK_MIRROR_JSON"])
path = "/etc/docker/daemon.json"
cfg = {}
if os.path.isfile(path):
    with open(path) as f:
        try:
            cfg = json.load(f)
        except json.JSONDecodeError:
            cfg = {}
existing = cfg.get("registry-mirrors") or []
cfg["registry-mirrors"] = list(dict.fromkeys(mirrors + existing))
with open(path, "w") as f:
    json.dump(cfg, f, indent=2)
    f.write("\n")
PY
  else
    {
      printf '{\n  "registry-mirrors": [\n'
      local i m
      for i in "${!mirrors[@]}"; do
        m="${mirrors[$i]}"
        if [[ "$i" -lt $((${#mirrors[@]} - 1)) ]]; then
          printf '    "%s",\n' "$m"
        else
          printf '    "%s"\n' "$m"
        fi
      done
      printf '  ]\n}\n'
    } | maybe_sudo tee /etc/docker/daemon.json >/dev/null
  fi

  restart_docker_for_mirror
  log "Registry mirrors active — see /etc/docker/daemon.json"
}

restart_docker_for_mirror() {
  if command -v systemctl >/dev/null 2>&1; then
    maybe_sudo systemctl daemon-reload 2>/dev/null || true
    maybe_sudo systemctl restart docker
  elif command -v service >/dev/null 2>&1; then
    maybe_sudo service docker restart
  fi
  wait_for_docker_daemon 45 || die "Docker failed to restart after registry mirror configuration"
}

ensure_docker_registry_mirror() {
  if [[ "$NO_DOCKER_MIRROR" -eq 1 ]]; then
    return 0
  fi
  if docker_hub_reachable; then
    log "Docker Hub reachable — no registry mirror needed"
    return 0
  fi
  warn "Docker Hub (registry-1.docker.io) unreachable — enabling pull mirrors (typical on CN VPS)"
  configure_docker_registry_mirrors
}

DOCKERFILE_CN_PATCHED=0

docker_build_once() {
  local repo="$1" app_version="$2" image_tag="$3"
  local -a args=(
    -t "${IMAGE_TAG}"
    -t "trek:${image_tag}"
    --build-arg "APP_VERSION=${app_version}"
    -f "${repo}/Dockerfile"
  )
  if should_use_cn_build; then
    append_cn_build_args args
    args+=(--no-cache-filter gosu-build)
    if [[ "$DOCKERFILE_CN_PATCHED" -eq 1 ]]; then
      warn "CN Dockerfile was patched — using --no-cache to drop stale apt/gosu layers"
      args+=(--no-cache)
    fi
  fi
  log "docker build → ${IMAGE_TAG} (context: ${repo})"
  docker build "${args[@]}" "$repo"
}

build_image() {
  local repo
  repo="$(repo_dir)"
  local pkg_version image_tag
  pkg_version="$(node -p "require('${repo}/package.json').version")"
  image_tag="travel-${GIT_SHA}"

  export DOCKER_BUILDKIT=1
  ensure_docker_registry_mirror

  DOCKERFILE_CN_PATCHED=0
  if should_use_cn_build && dockerfile_needs_cn_patch "${repo}/Dockerfile"; then
    DOCKERFILE_CN_PATCHED=1
  fi
  prepare_dockerfile_for_build

  # Show which gosu stage will run (catch stale repo before wasting build time)
  if should_use_cn_build; then
    if dockerfile_has_gosu_compile "${repo}/Dockerfile"; then
      die "Dockerfile still compiles gosu via Go — pull latest travel branch or copy full scripts/deploy/ folder"
    fi
    log "Verified: Dockerfile will NOT call proxy.golang.org for gosu"
  fi

  log "Building image ${IMAGE_TAG} (APP_VERSION=${pkg_version}, tag=${image_tag}) — this may take several minutes"
  if docker_build_once "$repo" "$pkg_version" "$image_tag"; then
    log "Built ${IMAGE_TAG} and trek:${image_tag}"
    return 0
  fi

  if [[ "$NO_DOCKER_MIRROR" -eq 1 ]]; then
    die "docker build failed"
  fi

  warn "docker build failed (often Docker Hub timeout on CN networks) — applying mirrors and retrying..."
  configure_docker_registry_mirrors
  docker_build_once "$repo" "$pkg_version" "$image_tag" || die "docker build failed after registry mirror retry — check network or set TREK_CN_BUILD=1"
  log "Built ${IMAGE_TAG} and trek:${image_tag}"
}

compose_up() {
  log "Starting containers (docker compose up -d)"
  (cd "$DEPLOY_DIR" && docker compose up -d --remove-orphans)
}

wait_healthy() {
  local elapsed=0
  local probe=""
  if command -v curl >/dev/null 2>&1; then
    probe="curl"
  elif command -v wget >/dev/null 2>&1; then
    probe="wget"
  else
    warn "curl/wget not found — skipping HTTP health check; relying on compose healthcheck"
    sleep 20
    if docker inspect --format='{{.State.Health.Status}}' trek 2>/dev/null | grep -q healthy; then
      log "Container healthcheck passed"
      return 0
    fi
    warn "Could not verify health automatically — check http://localhost:3000 manually"
    return 0
  fi

  log "Waiting for health check (${HEALTH_URL}, timeout ${HEALTH_TIMEOUT}s)"
  while [[ "$elapsed" -lt "$HEALTH_TIMEOUT" ]]; do
    if [[ "$probe" == "curl" ]] && curl -sf "$HEALTH_URL" >/dev/null 2>&1; then
      log "Health check passed"
      return 0
    fi
    if [[ "$probe" == "wget" ]] && wget -qO- "$HEALTH_URL" >/dev/null 2>&1; then
      log "Health check passed"
      return 0
    fi
    sleep 2
    elapsed=$((elapsed + 2))
  done

  warn "Health check timed out after ${HEALTH_TIMEOUT}s"
  (cd "$DEPLOY_DIR" && docker compose logs --tail=50) || true
  die "TREK did not become healthy — see logs above"
}

print_summary() {
  cat <<EOF

────────────────────────────────────────
TREK deploy complete
  Branch:  ${BRANCH}
  Commit:  ${GIT_SHA}
  Image:   ${IMAGE_TAG}
  URL:     http://localhost:3000
  Data:    ${DEPLOY_DIR}/data
  Uploads: ${DEPLOY_DIR}/uploads

Rollback example:
  docker tag trek:travel-${GIT_SHA} ${IMAGE_TAG}
  cd ${DEPLOY_DIR} && docker compose up -d
────────────────────────────────────────
EOF
}

main() {
  parse_args "$@"
  mkdir -p "$DEPLOY_DIR"
  DEPLOY_DIR="$(cd "$DEPLOY_DIR" && pwd)"
  resolve_git_source
  log "Remote: ${REMOTE} (branch: ${BRANCH})"

  preflight
  ensure_deploy_dir

  if [[ "$SKIP_BUILD" -eq 0 ]]; then
    sync_repo
    sync_compose
    build_image
  else
    [[ -d "$(repo_dir)/.git" ]] || die "--skip-build requires a prior successful deploy"
    GIT_SHA="$(git -C "$(repo_dir)" rev-parse --short HEAD 2>/dev/null || echo unknown)"
    log "Skipping build (--skip-build), using existing image"
  fi

  if [[ "$BUILD_ONLY" -eq 1 ]]; then
    log "Build-only mode — skipping compose up"
    print_summary
    exit 0
  fi

  compose_up
  wait_healthy
  print_summary
}

main "$@"
