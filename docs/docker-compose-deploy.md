# TREK Docker Compose 部署说明书

本文说明如何使用 Docker Compose 部署 TREK，涵盖官方镜像快速部署、本地构建镜像、环境配置、日常运维与常见问题。

---

## 1. 前置要求

| 项目 | 要求 |
|------|------|
| Docker | 20.10+，已安装并运行（`docker info` 无报错） |
| Docker Compose | v2 插件（`docker compose version`） |
| 端口 | 宿主机 3000 未被占用（可在 compose 中修改映射） |
| 磁盘 | 建议预留 ≥ 2 GB（镜像 + 数据与上传文件） |

**macOS / Windows 开发机：** 安装 [Docker Desktop](https://docs.docker.com/desktop/) 并等待菜单栏鲸鱼图标显示 Running。

**Linux 服务器：** 使用官方 apt/dnf 源安装 Docker CE，**不要**使用 snap 版 Docker（与 compose 中的 `no-new-privileges` 不兼容，容器无法启动）。

---

## 2. 部署方式概览

| 方式 | 适用场景 | 镜像来源 |
|------|----------|----------|
| **A. 官方镜像** | 生产环境、快速体验 | Docker Hub `mauriceboe/trek` |
| **B. 本地构建** | 跟踪 `travel` 开发分支、自定义修改 | 本机 `docker build` |
| **C. 部署脚本** | 自动化拉代码 + 构建 + Compose 启动 | `scripts/deploy-travel.sh` |

三种方式的数据目录结构相同，可互相迁移（只要保留 `data/` 与 `uploads/`）。

---

## 3. 方式 A：官方镜像部署（推荐生产）

### 3.1 准备部署目录

```bash
mkdir -p ~/trek-deploy && cd ~/trek-deploy
curl -fsSL -o docker-compose.yml \
  https://raw.githubusercontent.com/mauriceboe/TREK/main/docker-compose.yml
```

也可直接复制仓库根目录的 [`docker-compose.yml`](../docker-compose.yml)。

### 3.2 配置环境变量

在与 `docker-compose.yml` **同级目录**创建 `.env`：

```bash
# 生成加密密钥（务必保存，丢失后无法解密已存储的 API Key 等敏感配置）
openssl rand -hex 32
```

`.env` 示例（可参考 [`scripts/deploy/.env.example`](../scripts/deploy/.env.example)）：

```bash
ENCRYPTION_KEY=<上一步生成的 64 位十六进制字符串>
TZ=Asia/Shanghai
ALLOWED_ORIGINS=https://trek.example.com
APP_URL=https://trek.example.com

# 可选：首次启动时指定管理员（仅数据库为空时生效）
# ADMIN_EMAIL=admin@example.com
# ADMIN_PASSWORD=your-secure-password
```

> **说明：** 未设置 `ENCRYPTION_KEY` 时，首次启动会自动生成并写入 `data/.encryption_key`；生产环境建议显式配置并备份。

### 3.3 选择镜像标签

编辑 `docker-compose.yml` 中的 `image` 行：

```yaml
image: mauriceboe/trek:latest      # 始终跟随最新 release
# image: mauriceboe/trek:3        # 锁定主版本 3
# image: mauriceboe/trek:3.0.15   # 锁定具体版本
```

当前仓库默认 compose 使用 `mauriceboe/trek:dev`（开发标签），生产请改为 `latest` 或固定版本号。

### 3.4 启动

```bash
docker compose pull    # 拉取镜像（首次或更新时）
docker compose up -d   # 后台启动
```

验证：

```bash
docker compose ps
docker compose logs -f --tail 50
curl -s http://localhost:3000/api/health
```

浏览器访问 `http://localhost:3000`（或你的域名）。

### 3.5 首次登录

- 若设置了 `ADMIN_EMAIL` / `ADMIN_PASSWORD`：使用该账户登录。
- 若未设置：管理员邮箱为 `admin@trek.local`，密码打印在日志中：

```bash
docker compose logs | grep -A6 "First Run"
```

---

## 4. 方式 B：本地构建镜像 + Compose

适用于需要运行 fork / 开发分支或自行修改代码的场景。

### 4.1 构建镜像

在仓库根目录执行：

```bash
cd /path/to/TREK
export DOCKER_BUILDKIT=1
docker build -t trek:local --build-arg APP_VERSION=$(node -p "require('./package.json').version") .
```

国内网络拉取基础镜像较慢时，可加构建参数：

```bash
docker build -t trek:local \
  --build-arg APP_VERSION=$(node -p "require('./package.json').version") \
  --build-arg USE_CN_MIRROR=1 \
  --build-arg SKIP_GOSU_BUILD=1 \
  --build-arg GOPROXY=https://goproxy.cn,direct \
  --build-arg NPM_REGISTRY=https://registry.npmmirror.com \
  .
```

首次构建约 10–20 分钟，取决于网络与机器性能。

### 4.2 使用本地镜像

Compose 会自动合并同目录下的 `docker-compose.override.yml`。创建该文件：

```yaml
# docker-compose.override.yml
services:
  app:
    image: trek:local
```

参考模板：[`scripts/deploy/docker-compose.override.example.yml`](../scripts/deploy/docker-compose.override.example.yml)。

### 4.3 启动

```bash
mkdir -p data uploads
docker compose up -d
```

更新代码后重新构建并重启：

```bash
docker build -t trek:local --build-arg APP_VERSION=$(node -p "require('./package.json').version") .
docker compose up -d
```

---

## 5. 方式 C：一键部署脚本

脚本自动完成：检查 Docker → 拉取 `travel` 分支 → 构建镜像 → 生成 `.env` 与 override → `docker compose up -d`。

```bash
# 首次部署（默认目录 ~/trek-deploy）
./scripts/deploy-travel.sh --deploy-dir ~/trek-deploy

# 日常更新（拉代码 + 重建镜像 + 重启）
./scripts/deploy-travel.sh

# 仅重启，不重新构建
./scripts/deploy-travel.sh --skip-build
```

部署目录结构：

```
~/trek-deploy/
├── docker-compose.yml              # 每次从仓库同步
├── docker-compose.override.yml     # 指向本地镜像 trek:travel-local
├── .env                            # 首次自动生成 ENCRYPTION_KEY
├── .trek-deploy.conf               # 可选：自定义 Git 远程与分支
├── data/                           # SQLite 数据库、日志、密钥文件
├── uploads/                        # 用户上传文件
└── .build/repo/                    # 构建用源码（脚本管理）
```

国内 VPS 默认 `TREK_CN_BUILD=1`（镜像加速）。关闭：`TREK_CN_BUILD=0 ./scripts/deploy-travel.sh`。

更多参数：`./scripts/deploy-travel.sh --help`

---

## 6. 目录与卷说明

### 6.1 必须挂载的卷

| 宿主机路径 | 容器路径 | 内容 |
|------------|----------|------|
| `./data` | `/app/data` | SQLite 数据库、日志、`.jwt_secret`、`.encryption_key` |
| `./uploads` | `/app/uploads` | 照片、文档、封面、头像等上传文件 |

### 6.2 禁止挂载 `/app`

**切勿**将卷挂载到 `/app` 根目录。这会覆盖镜像内的应用代码，导致启动失败：

```
Cannot find module 'tsconfig-paths/register'
```

正确做法：**仅**挂载 `data` 与 `uploads` 两个目录。

### 6.3 命名卷（可选，适合 NAS / macOS 开发）

bind mount 在 macOS/Windows 上可能导致 SQLite WAL 写入异常。可改用 Docker 命名卷：

```yaml
services:
  app:
    volumes:
      - trek_data:/app/data
      - trek_uploads:/app/uploads

volumes:
  trek_data:
  trek_uploads:
```

---

## 7. 安全加固说明

官方 `docker-compose.yml` 默认启用以下选项：

| 配置 | 作用 |
|------|------|
| `read_only: true` | 容器根文件系统只读，仅卷与 `/tmp` 可写 |
| `security_opt: no-new-privileges:true` | 禁止进程通过 setuid 提权 |
| `cap_drop: [ALL]` | 丢弃全部 Linux capabilities |
| `cap_add: [CHOWN, SETUID, SETGID]` | 仅保留 entrypoint 降权到 `node` 用户所需能力 |
| `tmpfs: /tmp` | 内存临时目录（只读根文件系统所必需） |

完整变量说明见 [wiki/Environment-Variables.md](../wiki/Environment-Variables.md)。

---

## 8. 反向代理与 HTTPS

生产环境建议将 TREK 置于 Nginx / Caddy / Traefik 之后，由代理终止 TLS。

在 `.env` 或 compose 的 `environment` 中启用：

```bash
FORCE_HTTPS=true
TRUST_PROXY=1
ALLOWED_ORIGINS=https://trek.example.com
APP_URL=https://trek.example.com
```

**重要：** 代理必须在 `/ws` 路径支持 WebSocket 升级，否则实时协作失效。Nginx 示例见 [README 反向代理章节](../README.md#reverse-proxy)。

若直接通过 `http://IP:3000` 访问且无 HTTPS，登录可能报 “Access token required”，可临时设置 `COOKIE_SECURE=false`（仅限内网/实验环境）。

### 8.1 一键 Nginx + SSL 脚本

在 Linux VPS 上，可使用仓库脚本自动配置宿主机 Nginx、申请 Let's Encrypt 证书并启用自动续签：

**前置条件：**

- TREK 已通过 Docker Compose 运行（`http://127.0.0.1:3000/api/health` 可访问）
- 域名 A 记录已指向本机公网 IP
- 防火墙已放行 TCP 80、443
- 具备 `sudo` 权限

**用法：**

```bash
# 在仓库根目录或任意位置执行（脚本会定位 templates）
./scripts/setup-nginx-ssl.sh
```

交互式输入：

1. 域名（例如 `trek.example.com`）
2. Let's Encrypt 通知邮箱
3. 是否包含 `www` 子域名
4. 是否更新 `~/trek-deploy/.env`（`APP_URL`、`ALLOWED_ORIGINS`、`FORCE_HTTPS`、`TRUST_PROXY`）

非交互示例：

```bash
./scripts/setup-nginx-ssl.sh \
  --domain trek.example.com \
  --email admin@example.com \
  --yes-env
```

脚本会：

- 安装 `nginx`、`certbot`（安装前会二次确认）
- 写入 `/etc/nginx/sites-available/trek-<domain>` 并启用
- 通过 Certbot 申请证书
- 配置 `certbot.timer` 与续签后 `nginx reload` hook

若脚本更新了 `.env`，需重启 TREK 使环境变量生效：

```bash
cd ~/trek-deploy && docker compose up -d
```

**验证续签：**

```bash
sudo certbot renew --dry-run
```

**生产建议：** 可将 Compose 端口映射改为 `127.0.0.1:3000:3000`，仅通过 Nginx 对外暴露 HTTPS，避免绕过代理直接访问 3000 端口。

手动 Nginx 配置仍见 [README 反向代理章节](../README.md#reverse-proxy) 或 [wiki/Reverse-Proxy.md](../wiki/Reverse-Proxy.md)。

---

## 9. 日常运维

### 9.1 查看状态与日志

```bash
docker compose ps
docker compose logs -f
docker inspect trek --format '{{json .State.Health}}'
```

### 9.2 停止与重启

```bash
docker compose stop
docker compose start
docker compose restart
docker compose down          # 停止并删除容器（不删 data/uploads）
```

### 9.3 更新官方镜像

```bash
docker compose pull && docker compose up -d
```

数据在 `data/` 与 `uploads/` 中，更新镜像不会丢失。

### 9.4 备份

```bash
# 方式一：管理后台 Admin → Backups
# 方式二：直接复制目录
tar czf trek-backup-$(date +%Y%m%d).tar.gz data uploads .env
```

### 9.5 管理员重置（不删数据）

Compose 使用 `read_only: true`，应用以 uid **1000**（`node`）运行。宿主机 `data/` / `uploads/` 须归 **1000:1000** 所有，且重置命令须加 `-u node`，否则会出现 `SQLITE_READONLY`。

**推荐（自动修权限 + 列出已有用户 + 重置）：**

```bash
cd ~/trek-deploy
# 若仓库在本地，可直接运行脚本；也可 curl 下载后执行
bash /path/to/TREK/scripts/reset-admin-docker.sh

# 指定邮箱与密码
RESET_ADMIN_EMAIL=you@example.com RESET_ADMIN_PASSWORD='YourPass1!' \
  bash /path/to/TREK/scripts/reset-admin-docker.sh
```

**手动步骤：**

```bash
cd ~/trek-deploy
sudo chown -R 1000:1000 data uploads

# 查看已有管理员邮箱（首启未设 ADMIN_EMAIL 时多为 admin@trek.local）
docker exec -u node trek node -e "
const Database=require('better-sqlite3');
const db=new Database('/app/data/travel.db',{readonly:true});
console.log(db.prepare('SELECT email,role FROM users').all());
db.close();
"

docker exec -it -u node \
  -e TREK_DB_FILE=/app/data/travel.db \
  -e RESET_ADMIN_EMAIL=you@example.com \
  -e RESET_ADMIN_PASSWORD='YourPass1!' \
  trek node server/reset-admin.js
```

### 9.6 加密密钥轮换

```bash
docker exec -it trek node /app/server/dist/scripts/migrate-encryption.js
```

---

## 10. 常见问题

### 容器无法启动：`exec /usr/bin/dumb-init: operation not permitted`

- **原因：** Linux 上使用了 snap 版 Docker。
- **处理：** 卸载 snap，改用 [官方 Docker CE](https://docs.docker.com/engine/install/ubuntu/)，或临时移除 compose 中的 `no-new-privileges`。

### 登录失败 / Access token required

- **原因：** 通过 HTTP 访问但 Cookie 带 `Secure` 标志。
- **处理：** 配置 HTTPS 反向代理，或内网环境设置 `COOKIE_SECURE=false`。

### `reset-admin` 报错 `SQLITE_READONLY`

- **原因：** 宿主机 `data/` 属主不是 uid 1000，或用了 `docker exec` 未加 `-u node`；只读根文件系统下数据库只能写在挂载卷里。
- **处理：** `sudo chown -R 1000:1000 data uploads`，再用 [9.5 管理员重置](#95-管理员重置不删数据) 中的脚本或带 `-u node` 的命令。

### 库里只有 `trek-bot@system.local`，没有人类管理员

- **原因：** 新版迁移会插入 Collab 用的系统用户 `trek-bot`；在旧版种子逻辑里它会被算作「已有用户」，导致首启管理员账号**从未创建**（已在 `seeds.ts` 修复，新装不再出现）。
- **处理：** 不要用 `trek-bot` 当日常账号。创建你自己的管理员：

```bash
docker exec -it -u node \
  -e TREK_DB_FILE=/app/data/travel.db \
  -e RESET_ADMIN_EMAIL=v@cn2.ltd \
  -e RESET_ADMIN_PASSWORD='YourPass1!' \
  trek node server/reset-admin.js
```

若你刚把 `trek-bot` 提升为 admin，也可临时用 `trek-bot@system.local` 登录，登录后会要求改密码。

### ADMIN_EMAIL / ADMIN_PASSWORD 不生效

- **原因：** 仅在**数据库为空的首启**时生效；已有用户则忽略。
- **处理：** 用 `docker compose logs | grep "First Run"` 查随机密码，或执行 [9.5](#95-管理员重置不删数据) 中的 `reset-admin-docker.sh`。

### 构建时拉取镜像超时

- **处理：** 配置 Docker registry mirror，或使用方式 B 中的 CN build-arg；脚本部署默认已启用 `TREK_CN_BUILD=1`。

### WebSocket / 实时同步不可用

- **原因：** 反向代理未转发 `/ws` 的 Upgrade 头。
- **处理：** 参考 README 中 Nginx `/ws` 配置。

### 加密配置丢失

- **原因：** `ENCRYPTION_KEY` 变更或 `.env` 丢失。
- **处理：** 使用原密钥恢复，或参考 [Encryption-Key-Rotation](../wiki/Encryption-Key-Rotation.md)。

更多排障见 [wiki/Troubleshooting.md](../wiki/Troubleshooting.md)。

---

## 11. Fork 部署与版本检测

若你使用 fork 镜像（例如 `vtea/travelplan:latest`）而非官方 `mauriceboe/trek`，管理后台的「有可用更新」横幅默认会误报——因为它曾固定对比上游仓库。修复方式如下。

### 11.1 配置 GitHub 仓库

在与 `docker-compose.yml` 同级的 `.env` 中设置：

```bash
TREK_GITHUB_REPO=vtea/TREK
```

`docker-compose.yml` 已支持该变量（默认 `vtea/TREK`）。若暂不想维护 release/tag，可关闭检测：

```bash
TREK_VERSION_CHECK=false
```

修改后重启：

```bash
docker compose up -d
```

### 11.2 构建时写入正确 APP_VERSION

`APP_VERSION` 必须是合法 semver（与 `package.json` 一致），否则版本比较会出错，并可能出现 `vV0.0.2` 这类重复前缀显示。

推送自定义镜像时：

```bash
docker build -t vtea/travelplan:latest \
  --build-arg APP_VERSION=$(node -p "require('./package.json').version") \
  .
docker push vtea/travelplan:latest
```

使用 `scripts/deploy-travel.sh` 时，脚本已自动从 `package.json` 读取版本并传入 `APP_VERSION`。

### 11.3 发布 tag / release

版本检测会将当前 `APP_VERSION` 与 `TREK_GITHUB_REPO` 上的最新 **Release** 或 **Tag** 比较。每次推送新镜像前，建议在 GitHub 创建对应 tag（如 `v3.2.1`），与 `package.json` 版本一致。

| 场景 | 结果 |
|------|------|
| 已部署 `3.2.1`，fork 最新 tag 也是 `v3.2.1` | 不显示更新横幅 |
| 已部署 `3.2.0`，fork 有 `v3.2.1` | 提示可更新到 `v3.2.1` |
| fork 无 release/tag | 不提示更新（或设置 `TREK_VERSION_CHECK=false`） |

### 11.4 验证

登录管理后台查看横幅是否消失，或在浏览器开发者工具中检查 `GET /api/admin/version-check` 响应：

```json
{
  "current": "3.2.1",
  "latest": "3.2.1",
  "update_available": false,
  "github_repo": "vtea/TREK"
}
```

---

## 12. 快速检查清单

部署前：

- [ ] Docker 与 Compose 已安装且 daemon 运行中
- [ ] 已创建 `.env` 并设置 `ENCRYPTION_KEY`
- [ ] 仅挂载 `data` 与 `uploads`，未挂载 `/app`
- [ ] 生产环境已规划 HTTPS 与 `ALLOWED_ORIGINS` / `APP_URL`

部署后：

- [ ] `curl http://localhost:3000/api/health` 返回正常
- [ ] `docker compose ps` 显示 healthy
- [ ] 能登录并完成首次密码修改
- [ ] 若走反向代理，`/ws` 连接正常
- [ ] 若使用高德地图：`./scripts/verify-deploy-headers.sh https://你的域名` 全部 `[ok]`（CSP `script-src` 含 `restapi.amap.com` / `mapplugin.amap.com`；HTML 无 unpkg Leaflet）

---

## 相关文档

- [docker-compose.yml](../docker-compose.yml) — 官方 Compose 文件
- [README.md](../README.md) — 项目总览与反向代理示例
- [wiki/Install-Docker-Compose.md](../wiki/Install-Docker-Compose.md) — 英文安装说明
- [wiki/Environment-Variables.md](../wiki/Environment-Variables.md) — 完整环境变量
- [wiki/Updating.md](../wiki/Updating.md) — 更新指南
- [scripts/deploy-travel.sh](../scripts/deploy-travel.sh) — 自动化部署脚本
