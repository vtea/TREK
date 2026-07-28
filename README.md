<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-trek-light.gif" />
  <source media="(prefers-color-scheme: light)" srcset="docs/logo-trek-dark.gif" />
  <img src="docs/logo-trek-dark.gif" alt="TREK" height="96" />
</picture>

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/subtitle-light.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/subtitle-dark.png" />
  <img src="docs/subtitle-dark.png" alt="你的行程。你的计划。你的服务器。" height="28" />
</picture>

自托管、实时协作的旅行规划器 — 内置地图、预算、行李清单、旅行日志与 AI 能力。

<br />

<a href="https://demo.liketrek.com"><img alt="Demo" src="https://img.shields.io/badge/Demo-try-111827?style=for-the-badge" /></a>
&nbsp;
<a href="https://hub.docker.com/r/mauriceboe/trek"><img alt="Docker" src="https://img.shields.io/badge/Docker-ready-2496ED?style=for-the-badge" /></a>
&nbsp;
<a href="https://discord.gg/NhZBDSd4qW"><img alt="Discord" src="https://img.shields.io/badge/Discord-join-5865F2?style=for-the-badge" /></a>
&nbsp;
<a href="https://kanban.pakulat.org/shared/I4wxF6inOOMB0C6hH6kQm3efyNxFjwyI"><img alt="Roadmap" src="https://img.shields.io/badge/Roadmap-view-0EA5E9?style=for-the-badge" /></a>
<br />
<a href="https://ko-fi.com/mauriceboe"><img alt="Ko-fi" src="https://img.shields.io/badge/Ko--fi-support-FF5E5B?style=for-the-badge" /></a>
&nbsp;
<a href="https://www.buymeacoffee.com/mauriceboe"><img alt="BMAC" src="https://img.shields.io/badge/BMAC-support-FFDD00?style=for-the-badge" /></a>
<br />
<a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-AGPL_v3-6B7280?style=flat-square" /></a>
<a href="https://github.com/liketrek/TREK/releases"><img alt="Latest Release" src="https://img.shields.io/github/v/release/liketrek/trek?include_prereleases&style=flat-square&color=6B7280" /></a>
<a href="https://hub.docker.com/r/mauriceboe/trek"><img alt="Docker Pulls" src="https://img.shields.io/docker/pulls/mauriceboe/trek?style=flat-square&color=6B7280" /></a>
<a href="https://github.com/liketrek/TREK"><img alt="Stars" src="https://img.shields.io/github/stars/liketrek/trek?style=flat-square&color=6B7280" /></a>

</div>

---

<div align="center">

<img src="https://github.com/mauriceboe/trek-media/releases/download/readme-assets/TREK1.gif" alt="TREK — 60 秒导览" width="100%" />

</div>

<br />

<div align="center">
  <a href="docs/screenshots/dashboard.png"><img src="docs/screenshots/dashboard.png" alt="仪表盘" width="49%" /></a>
  <a href="docs/screenshots/trip-planner.png"><img src="docs/screenshots/trip-planner.png" alt="行程规划 · 日程与路线" width="49%" /></a>
  <a href="docs/screenshots/journey.png"><img src="docs/screenshots/journey.png" alt="旅行日志" width="49%" /></a>
  <a href="docs/screenshots/budget.png"><img src="docs/screenshots/budget.png" alt="费用 · 分摊结算" width="49%" /></a>
  <a href="docs/screenshots/atlas.png"><img src="docs/screenshots/atlas.png" alt="地图集 · 到访国家" width="49%" /></a>
  <a href="docs/screenshots/vacay.png"><img src="docs/screenshots/vacay.png" alt="假期规划" width="49%" /></a>
  <a href="docs/screenshots/collections.png"><img src="docs/screenshots/collections.png" alt="收藏 · 地点列表" width="49%" /></a>
  <a href="docs/screenshots/admin.png"><img src="docs/screenshots/admin.png" alt="管理面板" width="49%" /></a>
</div>

---

## 功能概览

<picture>
  <source media="(max-width: 700px)" srcset="docs/tiles/grid-mobile.svg" />
  <img src="docs/tiles/grid-desktop.svg" alt="TREK 功能一览" width="100%" />
</picture>

<details>
<summary><b>查看全部功能</b></summary>

<table>
<tr>
<td width="50%" valign="top">

#### 🧭 行程规划

- **拖拽式规划器** — 将地点组织到日程中，支持排序与跨日移动
- **交互式地图** — Leaflet 或 Mapbox GL，含 3D 建筑、地形、照片标记、聚合与路线可视化
- **地点搜索** — Google Places（照片、评分、营业时间）或 OpenStreetMap（免费，无需 API Key）
- **地点导入** — 共享的 Google Maps / Naver Maps 列表，以及 GPX、KML/KMZ/GeoJSON 地图文件
- **日程笔记** — 带时间戳与图标标签的笔记，支持拖拽排序
- **路线优化** — 自动排序地点并导出到 Google Maps
- **天气预报** — 通过 Open-Meteo 提供 16 天预报（无需 Key）+ 历史气候备选
- **分类筛选** — 地图上仅显示匹配类别的标记

</td>
<td width="50%" valign="top">

#### 🧳 旅行管理

- **预订** — 航班、住宿、餐厅，含状态、确认号与附件；可从预订确认邮件和 PDF 导入（[KDE Itinerary](https://invent.kde.org/pim/kitinerary)）
- **费用** — 跟踪并分摊行程开支（Splitwise 风格）：按人/按日明细、结算、多币种
- **行李清单** — 分类、模板、成员分配、进度跟踪
- **行李重量** — 可选重量跟踪，iOS 风格分布图
- **文档管理** — 为行程 / 地点 / 预订附加文档、票据、PDF（每项 ≤ 50 MB）
- **PDF 导出** — 完整行程计划 PDF，含封面、图片与笔记

</td>
</tr>
<tr>
<td width="50%" valign="top">

#### 👥 协作

- **实时同步** — WebSocket，所有在线用户的变更即时可见
- **多人行程** — 邀请成员，基于角色的访问控制
- **邀请链接** — 一次性或可复用链接，支持过期时间
- **SSO (OIDC)** — Google、Apple、Authentik、Keycloak 或任意 OIDC 提供商
- **双因素认证** — TOTP + 备用码
- **通行密钥** — 无密码 WebAuthn 登录（指纹 / 面容 / PIN / 安全密钥），管理员可开关
- **协作套件** — 群聊、共享笔记、投票、每日签到

</td>
<td width="50%" valign="top">

#### 📱 移动端与 PWA

- **可安装** — iOS 与 Android 浏览器直接安装，无需应用商店
- **离线支持** — Service Worker 通过 Workbox 缓存瓦片、API 与上传内容
- **原生体验** — 全屏独立运行、主题状态栏、启动画面
- **触控优化** — 移动端布局，适配安全区域

</td>
</tr>
<tr>
<td width="50%" valign="top">

#### 🧩 插件（管理员可开关）

- **Lists** — 行李清单 + 待办，含模板、成员分配、可选行李重量跟踪
- **Costs** — 费用跟踪与分摊结算（谁欠谁），多币种
- **Documents** — 行程、地点与预订的文件附件
- **Collab** — 聊天、笔记、投票、逐日出席
- **Vacay** — 个人假期规划，含日历、100+ 国节假日、结转跟踪
- **Atlas** — 到访国家世界地图、愿望清单、旅行统计、连续记录、液态玻璃 UI
- **Journey** — 杂志风格旅行日志，含条目、照片（Immich/Synology）、地图、心情
- **AirTrail** — 连接自托管 AirTrail 实例，导入并同步航班到预订
- **MCP** — 通过 OAuth 2.1 将 TREK 暴露给 AI 助手

</td>
<td width="50%" valign="top">

#### 🤖 AI / MCP

- **内置 MCP 服务器** — OAuth 2.1 认证，150+ 工具、30 个资源
- **细粒度权限** — 13 个权限组、27 个 OAuth 作用域
- **全自动化** — AI 可创建行程、规划日程、生成行李清单、管理预算、标记到访国家
- **预置提示** — `trip-summary`、`packing-list`、`budget-overview`
- **插件感知** — 启用对应插件时暴露 Atlas、Collab、Vacay

</td>
</tr>
<tr>
<td colspan="2" valign="top">

#### ⚙️ 管理与自定义

- **仪表盘视图** — 卡片网格或紧凑列表 · **深色模式** — 完整主题与匹配状态栏
- **20 种语言** — EN、DE、ES、FR、IT、NL、HU、RU、ZH、ZH-TW、PL、CS、AR（RTL）、BR、ID、TR、JA、KO、UK、GR
- **管理面板** — 用户、邀请、行李模板、分类、插件、API Key、备份、GitHub 发布历史
- **通知** — 按用户偏好配置邮件（SMTP）、Webhook、ntfy 与应用内通知中心
- **自动备份** — 可配置计划与保留策略 · **单位** — °C/°F、12h/24h、地图瓦片源、默认坐标

</td>
</tr>
</table>

</details>

<br />

## 30 秒快速开始

```bash
ENCRYPTION_KEY=$(openssl rand -hex 32) docker run -d -p 3000:3000 \
  -e ENCRYPTION_KEY=$ENCRYPTION_KEY \
  -v ./data:/app/data -v ./uploads:/app/uploads mauriceboe/trek
```

打开 `http://localhost:3000`。首次启动时 TREK 会创建管理员账户 — 若设置了 `ADMIN_EMAIL`/`ADMIN_PASSWORD` 则使用该凭据，否则密码会打印到容器日志（`docker logs trek`）。

<div align="center">

&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#docker-compose-production">Docker Compose</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#helm-kubernetes">Helm / Kubernetes</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#install-as-app-pwa">安装为 PWA</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#reverse-proxy">反向代理</a>&nbsp;&nbsp;·&nbsp;&nbsp;

</div>

<br />

## 技术栈

<div align="center">

![Node.js](https://img.shields.io/badge/Node.js_22-339933?style=flat-square&logo=node.js&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS_11-E0234E?style=flat-square&logo=nestjs&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)
![React](https://img.shields.io/badge/React_19-61DAFB?style=flat-square&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-199900?style=flat-square&logo=leaflet&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

</div>

通过 WebSocket（`ws`）实现实时同步。后端 NestJS 11，状态管理 Zustand。认证支持 JWT + OAuth 2.1 + OIDC + 通行密钥（WebAuthn）+ TOTP MFA。天气数据来自 Open-Meteo（无需 Key）。地图使用 Leaflet 与 Mapbox GL。

<br />

<h2 id="docker-compose-production">Docker Compose（生产环境）</h2>

完整分步说明见 **[docs/docker-compose-deploy.md](docs/docker-compose-deploy.md)**（官方镜像、本地构建、部署脚本、运维与排障）。

<details>
<summary>完整 Compose 示例（含安全默认配置）</summary>

```yaml
services:
  app:
    image: mauriceboe/trek:latest
    container_name: trek
    read_only: true
    security_opt:
      - no-new-privileges:true
    cap_drop:
      - ALL
    cap_add:
      - CHOWN
      - SETUID
      - SETGID
    tmpfs:
      - /tmp:noexec,nosuid,size=64m
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - ENCRYPTION_KEY=${ENCRYPTION_KEY:-}   # 生成方式：openssl rand -hex 32
      - TZ=${TZ:-UTC}
      - LOG_LEVEL=${LOG_LEVEL:-info}
      - ALLOWED_ORIGINS=${ALLOWED_ORIGINS:-}
      - APP_URL=${APP_URL:-}                 # OIDC 与邮件链接所需
      # - FORCE_HTTPS=true                   # 置于 TLS 终止型反向代理之后时使用
      # - TRUST_PROXY=1
      # - OIDC_ISSUER=https://auth.example.com
      # - OIDC_CLIENT_ID=trek
      # - OIDC_CLIENT_SECRET=supersecret
      # - OIDC_DISPLAY_NAME=SSO
      # - OIDC_ADMIN_CLAIM=groups
      # - OIDC_ADMIN_VALUE=app-trek-admins
    volumes:
      - ./data:/app/data
      - ./uploads:/app/uploads
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/api/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 15s
```

然后执行：

```bash
docker compose up -d
```

**HTTPS 说明：** `FORCE_HTTPS=true` 为可选项 — 会启用 301 重定向、HSTS、CSP `upgrade-insecure-requests`，并强制 `secure` Cookie 标志。仅在 TLS 终止型反向代理之后使用。`TRUST_PROXY=1` 告知服务端前方代理层数，以便正确读取真实客户端 IP 与 `X-Forwarded-Proto`。

</details>

<br />

<h2 id="helm-kubernetes">Helm（Kubernetes）</h2>

```bash
helm repo add trek https://chart.liketrek.com
helm repo update
helm install trek trek/trek
```

配置项见 [`charts/README.md`](https://github.com/mauriceboe/TREK/blob/main/charts/README.md)。

<h2 id="install-as-app-pwa">安装为应用（PWA）</h2>

TREK 可作为渐进式 Web 应用使用 — 无需应用商店。

1. 在浏览器中打开 TREK（需要 HTTPS）
2. **iOS**：分享 ▸ *添加到主屏幕*
3. **Android**：菜单 ▸ *安装应用*（或 *添加到主屏幕*）

之后 TREK 将以全屏独立应用形式启动，并显示专属图标，体验接近原生应用。

<br />

## 从 travel 分支本地构建部署

若需跟踪 `travel` 开发分支并在本地构建镜像（而非拉取 Docker Hub 上的 release 镜像），可使用部署脚本。数据与源码分离，默认部署目录为 `~/trek-deploy`：

```bash
# 默认拉取 vtea/TREK 的 travel 分支；git 失败时自动改 zip 下载
./scripts/deploy-travel.sh --deploy-dir ~/trek-deploy

# 日常更新
./scripts/deploy-travel.sh

# 仅重启容器
./scripts/deploy-travel.sh --skip-build
```

默认 Git 源已写死为 `https://github.com/vtea/TREK.git` 的 `travel` 分支。拉代码顺序：**git clone → git fetch → GitHub zip**。

国内 VPS 构建会自动启用 `TREK_CN_BUILD=1`（默认）：Docker Hub 镜像加速、Go `goproxy.cn`、npm `npmmirror`、Debian `mirrors.aliyun.com`，并跳过编译 gosu（改用 apt 安装）。关闭：`TREK_CN_BUILD=0`

若本机未安装 Docker，脚本会尝试自动安装并启动：先检测网络可达性，再依次尝试官方源、阿里云镜像、`apt install docker.io`（适用于国内 VPS 无法访问 download.docker.com 的情况）。如需禁用：`--no-install-docker`。

更多参数：`./scripts/deploy-travel.sh --help`

<br />

## 更新

**Docker Compose：**

```bash
docker compose pull && docker compose up -d
```

**Docker run** — 复用原有卷路径：

```bash
docker pull mauriceboe/trek
docker rm -f trek
docker run -d --name trek -p 3000:3000 -v ./data:/app/data -v ./uploads:/app/uploads --restart unless-stopped mauriceboe/trek
```

> 不确定使用了哪些路径？删除容器前执行 `docker inspect trek --format '{{json .Mounts}}'`。

数据保存在挂载的 `data` 与 `uploads` 卷中 — 更新不会触及这些数据。

> [!IMPORTANT]
> **仅**挂载 data 与 uploads 目录 — `-v ./data:/app/data -v ./uploads:/app/uploads`。**切勿**在 `/app` 挂载卷。否则会覆盖镜像内的应用代码，容器启动失败并报 `Cannot find module 'tsconfig-paths/register'`。若此前挂载了 `/app`，请改为上述两个挂载；`data/` 与 `uploads/` 中的数据会保留。

<h3>轮换加密密钥</h3>

如需轮换 `ENCRYPTION_KEY`（例如从依赖 `JWT_SECRET` 派生加密的旧版本升级）：

```bash
docker exec -it trek node --import tsx scripts/migrate-encryption.ts
```

脚本会在修改前创建带时间戳的数据库备份，并提示输入旧密钥与新密钥（输入不回显）。

<h2 id="reverse-proxy">反向代理</h2>

生产环境建议将 TREK 置于 TLS 终止型反向代理之后。TREK 使用 WebSocket 实现实时同步，因此代理**必须**在 `/ws` 支持 WebSocket 升级。

Linux VPS 上一键配置 Nginx + Let's Encrypt 自动续签：[`scripts/setup-nginx-ssl.sh`](scripts/setup-nginx-ssl.sh)（说明见 [docs/docker-compose-deploy.md §8.1](docs/docker-compose-deploy.md#81-一键-nginx--ssl-脚本)）。

If you use the MCP addon, the proxy must also pass the `Mcp-Session-Id` header through in both directions on `/mcp` — Nginx and Caddy do this by default, but a proxy that strips it makes every tool call open a new session instead of reusing one. See the [Reverse Proxy wiki page](https://github.com/liketrek/TREK/wiki/Reverse-Proxy) for details.

<details>
<summary>Nginx</summary>

```nginx
server {
    listen 80;
    server_name trek.yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name trek.yourdomain.com;

    ssl_certificate     /etc/ssl/fullchain.pem;
    ssl_certificate_key /etc/ssl/privkey.pem;

    # 500 MB 以覆盖备份恢复上传（服务端上限 500 MB）。
    client_max_body_size 500m;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /ws {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 86400;
    }

    # Only needed if you use the MCP addon. Responses are Server-Sent Events,
    # so buffering must be off or tool results arrive late.
    location /mcp {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_read_timeout 3600s;
    }
}
```

</details>

<details>
<summary>Caddy</summary>

```caddy
trek.yourdomain.com {
    reverse_proxy localhost:3000
}
```

Caddy 会自动处理 TLS 与 WebSocket。

</details>

<br />

## 环境变量

<details>
<summary><b>完整参考</b></summary>

<br />

| 变量 | 说明 | 默认值 |
|----------|-------------|---------|
| **核心** | | |
| `PORT` | 服务端口 | `3000` |
| `NODE_ENV` | 运行环境（`production` / `development`） | `production` |
| `ENCRYPTION_KEY` | 静态存储密钥的加密 Key（API Key、MFA、SMTP、OIDC 等）。建议用 `openssl rand -hex 32` 生成。未设置时回退到 `data/.jwt_secret`（已有安装）或自动生成（全新安装）。 | 自动 |
| `TZ` | 日志、提醒与定时任务的时区（如 `Europe/Berlin`） | `UTC` |
| `LOG_LEVEL` | `info` = 精简用户操作日志，`debug` = 详细日志 | `info` |
| `TREK_WIKI_DIR` | 应用内帮助页（`/help`）读取文档的目录。TREK 自带 wiki 并从磁盘提供，Help 始终与当前运行版本一致 — 通常无需设置。指向自定义目录可替换文档；路径不存在时 Help 会回退到从 GitHub 拉取公开 wiki（需出站网络，且跟踪最新 release）。 | 内置 `wiki/` |
| `DEFAULT_LANGUAGE` | 无保存偏好时登录页的默认语言。优先自动检测浏览器/系统语言；此为回退值。支持：`de`、`en`、`es`、`fr`、`hu`、`nl`、`br`、`cs`、`pl`、`ru`、`zh`、`zh-TW`、`it`、`ar`、`id`、`tr`、`ja`、`ko`、`uk`、`gr` | `en` |
| `ALLOWED_ORIGINS` | CORS 与邮件链接的逗号分隔来源 | 同源 |
| `FORCE_HTTPS` | 可选。为 `true` 时：HTTP 301 重定向到 HTTPS、发送 HSTS、添加 CSP `upgrade-insecure-requests`、强制会话 Cookie 的 `secure` 标志。适用于 TLS 终止型反向代理之后。需要 `TRUST_PROXY`。 | `false` |
| `HSTS_INCLUDE_SUBDOMAINS` | 为 `true` 时：在 HSTS 头中添加 `includeSubDomains`，将 HTTPS 强制扩展到所有子域。仅在 HSTS 生效时有效（`FORCE_HTTPS=true` 或 `NODE_ENV=production`）。若兄弟子域仍使用 HTTP，请保持 `false`。 | `false` |
| `COOKIE_SECURE` | 控制 `trek_session` Cookie 的 `secure` 标志。自动推导：`NODE_ENV=production` 或 `FORCE_HTTPS=true` 时启用。应急：设为 `false` 允许纯 HTTP 会话 Cookie。生产环境不推荐。 | 自动 |
| `SESSION_DURATION` | **未勾选「记住我」**（默认）时会话有效期：设置 `trek_session` JWT 的 `exp` 并发放浏览器会话 Cookie（关闭浏览器即清除）。接受 `ms` 风格字符串：`1h`、`12h`、`7d`、`30d`、`90d`。无效值启动时警告并回退默认。 | `24h` |
| `SESSION_DURATION_REMEMBER` | **勾选「记住我」**时的会话长度：更长 JWT + 持久 `trek_session` Cookie，浏览器重启后仍有效。格式与回退行为同 `SESSION_DURATION`。 | `30d` |
| `TRUST_PROXY` | 可信反向代理层数。服务端据此从 `X-Forwarded-For` 读取客户端 IP，从 `X-Forwarded-Proto` 读取协议。生产环境默认 `1`；开发环境未设置时为关闭。 | `1` |
| `ALLOW_INTERNAL_NETWORK` | 允许出站请求访问私有/RFC-1918 IP（如局域网 Immich）。回环与链路本地地址仍被阻止。 | `false` |
| `APP_URL` | 实例的公开基础 URL（如 `https://trek.example.com`）。启用 OIDC 时必填；亦用作邮件通知链接的基础 URL。 | — |
| **OIDC / SSO** | | |
| `OIDC_ISSUER` | OpenID Connect 提供商 URL | — |
| `OIDC_CLIENT_ID` | OIDC 客户端 ID | — |
| `OIDC_CLIENT_SECRET` | OIDC 客户端密钥 | — |
| `OIDC_DISPLAY_NAME` | SSO 登录按钮显示文字 | `SSO` |
| `OIDC_ONLY` | 强制仅 SSO 模式：禁用密码登录与注册，不受管理面板设置影响。全新实例首次 SSO 登录成为管理员。 | `false` |
| `OIDC_ADMIN_CLAIM` | 用于识别管理员的 OIDC Claim | — |
| `OIDC_ADMIN_VALUE` | 授予管理员角色的 Claim 值 | — |
| `OIDC_SCOPE` | 空格分隔的 OIDC 作用域。**完全替换**默认值 — 务必包含 `openid email profile`。 | `openid email profile` |
| `OIDC_DISCOVERY_URL` | 覆盖自动构造的 OIDC Discovery 端点（如 Authentik：`.../application/o/trek/.well-known/openid-configuration`） | — |
| **初始设置** | | |
| `ADMIN_EMAIL` | 首次启动时第一个管理员的邮箱。须与 `ADMIN_PASSWORD` 同时设置。任一未设置则随机密码写入服务日志。已有用户后无效。 | `admin@trek.local` |
| `ADMIN_PASSWORD` | 首次启动时第一个管理员的密码。与 `ADMIN_EMAIL` 配对。 | 随机 |
| **其他** | | |
| `DEMO_MODE` | 启用演示模式（每小时重置数据） | `false` |
| `UNSPLASH_ACCESS_KEY` | 可选 Unsplash Access Key，用于行程封面与地点图片搜索。未设置时使用 Unsplash 未认证端点，部分数据中心/VPS IP 可能被屏蔽。免费 Key：[unsplash.com/developers](https://unsplash.com/developers)。会覆盖管理面板中设置的 Key（亦可在管理面板配置）。 | — |
| `MCP_RATE_LIMIT` | 每用户每分钟 MCP API 请求上限 | `300` |
| `MCP_MAX_SESSION_PER_USER` | 每用户最大并发 MCP 会话数；达到上限时会关闭最近最不活跃的会话以腾出名额 | `20` |

</details>

<br />

## 数据与备份

- **数据库** — SQLite，存储于 `./data/travel.db`
- **上传文件** — 存储于 `./uploads/`
- **日志** — `./data/logs/trek.log`（自动轮转）
- **备份** — 通过管理面板创建与恢复
- **自动备份** — 在管理面板配置计划与保留策略

<br />

## 数据来源

Atlas 地图的国家与下级（省/县）边界来自
[**geoBoundaries**](https://www.geoboundaries.org/)（Runfola 等，2020），采用
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。完整第三方归属见 [NOTICE.md](NOTICE.md)。

## 许可证

TREK 采用 [AGPL v3](LICENSE) 许可。可自由自托管用于个人或公司内部用途。若修改后向第三方提供网络服务，修改部分须以相同许可证开源。
