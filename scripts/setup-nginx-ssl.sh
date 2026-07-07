#!/usr/bin/env bash
# Configure host Nginx + Let's Encrypt SSL for TREK (reverse proxy to localhost:3000).
#
# Usage:
#   ./scripts/setup-nginx-ssl.sh
#   ./scripts/setup-nginx-ssl.sh --domain trek.example.com --email admin@example.com
#
# See docs/docker-compose-deploy.md §8.1

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE_DIR="${SCRIPT_DIR}/deploy"

DEPLOY_DIR="${HOME}/trek-deploy"
DOMAIN=""
EMAIL=""
UPSTREAM="127.0.0.1:3000"
INCLUDE_WWW=0
STAGING=0
DRY_RUN=0
NO_INSTALL=0
ENV_MODE=""   # ask | yes | no

log() { printf '[nginx-ssl] %s\n' "$*"; }
warn() { printf '[nginx-ssl] WARN: %s\n' "$*" >&2; }
die() { printf '[nginx-ssl] ERROR: %s\n' "$*" >&2; exit 1; }

maybe_sudo() {
  if [[ "$(id -u)" -eq 0 ]]; then
    "$@"
  else
    sudo "$@"
  fi
}

usage() {
  cat <<'EOF'
Usage: setup-nginx-ssl.sh [OPTIONS]

Configure host Nginx as a TLS reverse proxy for TREK with Let's Encrypt auto-renewal.

Interactive (default): prompts for domain, email, optional www subdomain, and .env update.

Options:
  --domain NAME       Domain name (e.g. trek.example.com)
  --email ADDRESS     Let's Encrypt notification email
  --deploy-dir PATH   TREK deploy directory for .env (default: ~/trek-deploy)
  --upstream HOST:PORT  TREK upstream (default: 127.0.0.1:3000)
  --www               Include www.<domain> in certificate and server_name
  --staging           Use Let's Encrypt staging (for testing)
  --dry-run           Print actions without applying changes
  --no-install        Do not install nginx/certbot packages
  --yes-env           Update .env without prompting
  --no-env            Skip .env update
  -h, --help          Show this help

Prerequisites:
  - Linux VPS with sudo
  - TREK running via Docker Compose (recommended before or after this script)
  - Domain A record pointing to this server's public IP
  - Firewall allows TCP 80 and 443
EOF
}

parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --domain)      DOMAIN="$2"; shift 2 ;;
      --email)       EMAIL="$2"; shift 2 ;;
      --deploy-dir)  DEPLOY_DIR="$2"; shift 2 ;;
      --upstream)    UPSTREAM="$2"; shift 2 ;;
      --www)         INCLUDE_WWW=1; shift ;;
      --staging)     STAGING=1; shift ;;
      --dry-run)     DRY_RUN=1; shift ;;
      --no-install)  NO_INSTALL=1; shift ;;
      --yes-env)     ENV_MODE="yes"; shift ;;
      --no-env)      ENV_MODE="no"; shift ;;
      -h|--help)     usage; exit 0 ;;
      *)             die "Unknown option: $1 (use --help)" ;;
    esac
  done
}

validate_domain() {
  local d="$1"
  [[ -n "$d" ]] || return 1
  [[ "$d" != *"://"* ]] || return 1
  [[ "$d" != *"/"* ]] || return 1
  [[ "$d" != *" "* ]] || return 1
  [[ "$d" =~ ^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$ ]]
}

validate_email() {
  local e="$1"
  [[ "$e" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]]
}

prompt_interactive() {
  if [[ -z "$DOMAIN" ]]; then
    local input
    while true; do
      read -rp "请输入域名 (例如 trek.example.com): " input
      input="${input#https://}"
      input="${input#http://}"
      input="${input%%/*}"
      input="${input%% *}"
      if validate_domain "$input"; then
        DOMAIN="$input"
        break
      fi
      warn "域名格式无效，请重新输入"
    done
  fi

  if [[ -z "$EMAIL" ]]; then
    if [[ "$STAGING" -eq 1 ]]; then
      read -rp "Let's Encrypt 通知邮箱 (staging 可留空): " EMAIL
      EMAIL="${EMAIL:-}"
    else
      while true; do
        read -rp "Let's Encrypt 通知邮箱: " EMAIL
        if validate_email "$EMAIL"; then
          break
        fi
        warn "邮箱格式无效，请重新输入"
      done
    fi
  fi

  if [[ "$INCLUDE_WWW" -eq 0 && -t 0 ]]; then
    local ans
    read -rp "是否同时为 www.${DOMAIN} 申请证书? [y/N]: " ans
    case "${ans,,}" in
      y|yes) INCLUDE_WWW=1 ;;
    esac
  fi

  if [[ -z "$ENV_MODE" && -t 0 ]]; then
    local env_file="${DEPLOY_DIR}/.env"
    if [[ -f "$env_file" ]]; then
      local ans
      read -rp "是否更新 ${env_file} (APP_URL / ALLOWED_ORIGINS / FORCE_HTTPS)? [Y/n]: " ans
      case "${ans,,}" in
        n|no) ENV_MODE="no" ;;
        *)    ENV_MODE="yes" ;;
      esac
    else
      ENV_MODE="no"
      warn "未找到 ${env_file}，跳过 .env 更新"
    fi
  elif [[ -z "$ENV_MODE" ]]; then
    ENV_MODE="no"
  fi
}

server_names() {
  if [[ "$INCLUDE_WWW" -eq 1 ]]; then
    printf '%s www.%s' "$DOMAIN" "$DOMAIN"
  else
    printf '%s' "$DOMAIN"
  fi
}

certbot_domains() {
  CERTBOT_DOMAINS=("-d" "$DOMAIN")
  if [[ "$INCLUDE_WWW" -eq 1 ]]; then
    CERTBOT_DOMAINS+=("-d" "www.${DOMAIN}")
  fi
}

allowed_origins_value() {
  local origins="https://${DOMAIN}"
  if [[ "$INCLUDE_WWW" -eq 1 ]]; then
    origins="${origins},https://www.${DOMAIN}"
  fi
  printf '%s' "$origins"
}

render_template() {
  local template="$1" dest="$2"
  local server_names cert_name
  server_names="$(server_names)"
  cert_name="$DOMAIN"

  sed \
    -e "s|{{SERVER_NAMES}}|${server_names}|g" \
    -e "s|{{CERT_NAME}}|${cert_name}|g" \
    -e "s|{{UPSTREAM}}|${UPSTREAM}|g" \
    "$template" > "$dest"
}

ensure_linux() {
  case "$(uname -s)" in
    Linux) ;;
    *)
      die "此脚本仅支持 Linux VPS。macOS / Windows 请手动配置 Nginx 或使用 Caddy。"
      ;;
  esac
}

ensure_sudo() {
  if [[ "$(id -u)" -ne 0 ]] && ! sudo -n true 2>/dev/null; then
    log "需要 sudo 权限安装 Nginx / Certbot 并写入 /etc/nginx"
    sudo -v || die "无法获取 sudo 权限"
  fi
}

check_port() {
  local port="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -tln | grep -q ":${port} " && return 0
  elif command -v netstat >/dev/null 2>&1; then
    netstat -tln | grep -q ":${port} " && return 0
  fi
  return 1
}

preflight_checks() {
  log "运行前置检查..."

  if command -v curl >/dev/null 2>&1; then
    if curl -fsS --connect-timeout 3 "http://${UPSTREAM}/api/health" >/dev/null 2>&1; then
      log "TREK 健康检查通过 (http://${UPSTREAM}/api/health)"
    else
      warn "无法访问 http://${UPSTREAM}/api/health — TREK 可能尚未启动，将继续配置 Nginx"
    fi
  fi

  if check_port 80; then
    if ! command -v nginx >/dev/null 2>&1; then
      warn "端口 80 已被占用且未检测到 nginx，请确认无冲突"
    fi
  fi

  if check_port 443 && ! [[ -f "/etc/letsencrypt/live/${DOMAIN}/fullchain.pem" ]]; then
    warn "端口 443 已被占用，首次申请证书可能失败"
  fi

  if command -v curl >/dev/null 2>&1 && command -v dig >/dev/null 2>&1; then
    local resolved pub_ip
    resolved="$(dig +short "$DOMAIN" A 2>/dev/null | tail -1 || true)"
    pub_ip="$(curl -fsS --connect-timeout 5 --max-time 10 https://api.ipify.org 2>/dev/null || \
              curl -fsS --connect-timeout 5 --max-time 10 https://ifconfig.me 2>/dev/null || true)"
    if [[ -n "$resolved" && -n "$pub_ip" && "$resolved" != "$pub_ip" ]]; then
      warn "域名 ${DOMAIN} 解析为 ${resolved}，本机公网 IP 为 ${pub_ip} — DNS 可能尚未生效"
    elif [[ -n "$resolved" ]]; then
      log "DNS 解析: ${DOMAIN} -> ${resolved}"
    fi
  fi
}

confirm_install() {
  [[ "$NO_INSTALL" -eq 1 ]] && return 0
  command -v nginx >/dev/null 2>&1 && command -v certbot >/dev/null 2>&1 && return 0

  log "将安装: nginx、certbot 及 certbot nginx 插件"
  if [[ "$DRY_RUN" -eq 1 ]]; then
    log "[dry-run] 跳过安装确认"
    return 0
  fi

  local ans
  read -rp "继续安装? [Y/n]: " ans
  case "${ans,,}" in
    n|no) die "已取消安装" ;;
  esac
}

install_packages() {
  [[ "$NO_INSTALL" -eq 1 ]] && return 0
  command -v nginx >/dev/null 2>&1 && command -v certbot >/dev/null 2>&1 && return 0

  if [[ "$DRY_RUN" -eq 1 ]]; then
    log "[dry-run] 将安装 nginx + certbot"
    return 0
  fi

  log "安装 Nginx 与 Certbot..."
  if command -v apt-get >/dev/null 2>&1; then
    maybe_sudo apt-get update -qq
    # env prefix: VAR=cmd does not work through maybe_sudo "$@" (bash limitation)
    maybe_sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
      nginx certbot python3-certbot-nginx
  elif command -v dnf >/dev/null 2>&1; then
    maybe_sudo dnf install -y nginx certbot python3-certbot-nginx
  elif command -v yum >/dev/null 2>&1; then
    maybe_sudo yum install -y nginx certbot python3-certbot-nginx
  else
    die "未找到 apt-get / dnf / yum，请手动安装 nginx 与 certbot"
  fi

  maybe_sudo systemctl enable nginx 2>/dev/null || true
  maybe_sudo systemctl start nginx 2>/dev/null || true
}

ensure_certbot_webroot() {
  if [[ "$DRY_RUN" -eq 1 ]]; then
    log "[dry-run] 将创建 /var/www/certbot"
    return 0
  fi
  maybe_sudo mkdir -p /var/www/certbot
}

site_config_path() {
  printf '/etc/nginx/sites-available/trek-%s' "$DOMAIN"
}

site_enabled_path() {
  printf '/etc/nginx/sites-enabled/trek-%s' "$DOMAIN"
}

install_nginx_site() {
  local template="$1"
  local available enabled tmp
  available="$(site_config_path)"
  enabled="$(site_enabled_path)"
  tmp="$(mktemp)"

  render_template "$template" "$tmp"

  if [[ "$DRY_RUN" -eq 1 ]]; then
    log "[dry-run] 将写入 ${available}"
    cat "$tmp"
    rm -f "$tmp"
    return 0
  fi

  maybe_sudo cp "$tmp" "$available"
  rm -f "$tmp"
  maybe_sudo ln -sf "$available" "$enabled"

  # Disable default site if it conflicts on port 80
  if [[ -f /etc/nginx/sites-enabled/default ]]; then
    maybe_sudo rm -f /etc/nginx/sites-enabled/default
    log "已禁用 nginx default 站点"
  fi

  maybe_sudo nginx -t
  maybe_sudo systemctl reload nginx
  log "Nginx 配置已加载: ${available}"
}

cert_exists() {
  [[ -f "/etc/letsencrypt/live/${DOMAIN}/fullchain.pem" ]]
}

obtain_certificate() {
  certbot_domains
  local -a cmd=(certbot certonly --nginx "${CERTBOT_DOMAINS[@]}")

  if [[ "$STAGING" -eq 1 ]]; then
    cmd+=(--staging)
  fi

  if [[ -n "$EMAIL" ]]; then
    cmd+=(-m "$EMAIL")
  elif [[ "$STAGING" -eq 1 ]]; then
    cmd+=(--register-unsafely-without-email)
  else
    die "生产环境必须提供 --email 或在交互模式下输入邮箱"
  fi

  cmd+=(--non-interactive --agree-tos --no-eff-email)

  if cert_exists && [[ "$STAGING" -eq 0 ]]; then
    log "证书已存在: /etc/letsencrypt/live/${DOMAIN}/ — 跳过申请"
    return 0
  fi

  if [[ "$DRY_RUN" -eq 1 ]]; then
    log "[dry-run] maybe_sudo ${cmd[*]}"
    return 0
  fi

  log "申请 Let's Encrypt 证书..."
  maybe_sudo "${cmd[@]}"
}

ensure_le_ssl_options() {
  if [[ "$DRY_RUN" -eq 1 ]]; then
    return 0
  fi

  if [[ ! -f /etc/letsencrypt/options-ssl-nginx.conf ]]; then
    maybe_sudo certbot install --cert-name "$DOMAIN" --nginx 2>/dev/null || true
  fi

  if [[ ! -f /etc/letsencrypt/options-ssl-nginx.conf ]]; then
    log "写入默认 SSL 选项..."
    maybe_sudo mkdir -p /etc/letsencrypt
    maybe_sudo tee /etc/letsencrypt/options-ssl-nginx.conf >/dev/null <<'EOF'
ssl_session_cache shared:le_nginx_SSL:10m;
ssl_session_timeout 1440m;
ssl_session_tickets off;
ssl_protocols TLSv1.2 TLSv1.3;
ssl_prefer_server_ciphers off;
ssl_ciphers "ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384";
EOF
  fi

  if [[ ! -f /etc/letsencrypt/ssl-dhparams.pem ]]; then
    log "生成 DH 参数 (首次可能较慢)..."
    maybe_sudo openssl dhparam -out /etc/letsencrypt/ssl-dhparams.pem 2048
  fi
}

setup_renewal_hook() {
  local hook="/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh"
  if [[ "$DRY_RUN" -eq 1 ]]; then
    log "[dry-run] 将写入续签 hook: ${hook}"
    return 0
  fi

  maybe_sudo mkdir -p /etc/letsencrypt/renewal-hooks/deploy
  maybe_sudo tee "$hook" >/dev/null <<'EOF'
#!/bin/sh
systemctl reload nginx
EOF
  maybe_sudo chmod +x "$hook"
  log "续签 deploy hook 已配置: ${hook}"

  if command -v systemctl >/dev/null 2>&1; then
    maybe_sudo systemctl enable certbot.timer 2>/dev/null || true
    maybe_sudo systemctl start certbot.timer 2>/dev/null || true
    if systemctl is-active certbot.timer >/dev/null 2>&1; then
      log "certbot.timer 已启用 (自动续签)"
    else
      warn "certbot.timer 未运行；请确认 certbot 包已正确安装"
    fi
  fi
}

update_env_file() {
  [[ "$ENV_MODE" == "yes" ]] || return 0

  local env_file="${DEPLOY_DIR}/.env"
  [[ -f "$env_file" ]] || {
    warn "未找到 ${env_file}，跳过 .env 更新"
    return 0
  }

  local app_url origins tmp
  app_url="https://${DOMAIN}"
  origins="$(allowed_origins_value)"
  tmp="$(mktemp)"

  if [[ "$DRY_RUN" -eq 1 ]]; then
    log "[dry-run] 将更新 ${env_file}: APP_URL=${app_url}, ALLOWED_ORIGINS=${origins}, FORCE_HTTPS=true, TRUST_PROXY=1"
    return 0
  fi

  # Upsert keys; preserve other lines and comments.
  awk -v app_url="$app_url" -v origins="$origins" '
    BEGIN {
      seen_app=0; seen_origins=0; seen_force=0; seen_trust=0
    }
    /^APP_URL=/       { print "APP_URL=" app_url;       seen_app=1; next }
    /^ALLOWED_ORIGINS=/ { print "ALLOWED_ORIGINS=" origins; seen_origins=1; next }
    /^FORCE_HTTPS=/   { print "FORCE_HTTPS=true";       seen_force=1; next }
    /^TRUST_PROXY=/   { print "TRUST_PROXY=1";          seen_trust=1; next }
    { print }
    END {
      if (!seen_app)       print "APP_URL=" app_url
      if (!seen_origins)   print "ALLOWED_ORIGINS=" origins
      if (!seen_force)     print "FORCE_HTTPS=true"
      if (!seen_trust)     print "TRUST_PROXY=1"
    }
  ' "$env_file" > "$tmp"
  mv "$tmp" "$env_file"
  log "已更新 ${env_file}"
  log "请执行: cd ${DEPLOY_DIR} && docker compose up -d"
}

print_summary() {
  cat <<EOF

========================================
Nginx + SSL 配置完成
========================================
  域名:     https://${DOMAIN}
  上游:     http://${UPSTREAM}
  配置文件: $(site_config_path)

验证:
  curl -I https://${DOMAIN}/api/health
  sudo certbot renew --dry-run

EOF
  if [[ "$ENV_MODE" == "yes" && "$DRY_RUN" -eq 0 ]]; then
    printf '  重启 TREK: cd %s && docker compose up -d\n\n' "$DEPLOY_DIR"
  fi
}

main() {
  parse_args "$@"
  ensure_linux
  prompt_interactive

  validate_domain "$DOMAIN" || die "无效域名: ${DOMAIN}"
  if [[ -z "$EMAIL" && "$STAGING" -eq 0 ]]; then
    die "生产环境需要提供邮箱 (--email 或交互输入)"
  fi

  ensure_sudo
  preflight_checks
  confirm_install
  install_packages
  ensure_certbot_webroot

  # Phase 1: HTTP bootstrap for ACME
  install_nginx_site "${TEMPLATE_DIR}/nginx-trek.site.conf.bootstrap.template"

  obtain_certificate

  # Phase 2: full HTTPS config
  ensure_le_ssl_options
  install_nginx_site "${TEMPLATE_DIR}/nginx-trek.site.conf.template"

  setup_renewal_hook
  update_env_file
  print_summary
}

main "$@"
