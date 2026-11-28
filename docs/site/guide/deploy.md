# 部署

同一份业务代码跑在三种运行时上。先看对比，再挑一种。

## 三种方式怎么选

| | 本机 / 服务器 | Docker | Cloudflare Workers + D1 |
| --- | --- | --- | --- |
| 需要 | Node 18+ | Docker / Compose | Cloudflare 账号 |
| 数据位置 | `data/db.json` | 容器内 `/app/data`，映射到宿主机 | D1 数据库 |
| 常驻进程 | 需要 | 需要 | 不需要 |
| 定时备份 | 进程在跑才会触发 | 同左 | 平台 Cron 每分钟触发 |
| 适合 | NAS、小主机、内网 | 不想装 Node 的机器 | 无服务器、长期在线 |

::: warning 两套存储不互通
Node（含 Docker）与 Workers 的数据各存一份，切换后需要重新登录，观看记录仍以 Trakt 为准。备份文件可以在两边互相恢复。
:::

## 方式一：本机或服务器

```bash
git clone https://github.com/Wliky/Trakt.git
cd Trakt
cp .env.example .env
node server.js
```

要长期在线，用你习惯的进程管理器托管（systemd、supervisord、pm2 都行），关键是：

- 工作目录设为仓库根目录，`DATA_DIR` 指向持久化路径
- 反向代理到 `127.0.0.1:8787` 时，HTTPS 站点设 `COOKIE_SECURE=true`
- 只对本机开放时设 `HOST=127.0.0.1`，不要把 8787 直接暴露到公网

## 方式二：Docker

仓库自带 `Dockerfile` 与 `docker-compose.yml`：

```bash
cp .env.example .env        # 可选，compose 会自动读取做变量插值
docker compose up -d --build
```

默认映射 `8787:8787`，数据目录挂到 `./data`。升级：

```bash
git pull
docker compose up -d --build
```

::: tip 数据别放容器里
`./data` 挂载点是唯一需要备份的目录。删容器不影响数据，删这个目录就等于清空账号会话。
:::

## 方式三：Cloudflare Workers + D1

```bash
npx wrangler@latest login
node scripts/deploy-cf.mjs
```

脚本会依次：创建（或复用）名为 `Trakt` 的 D1 数据库 → 把 `database_id` 写进 `wrangler.toml` → 应用 `schema.sql` → 部署 Worker。

想手动控制每一步：

```bash
npx wrangler@latest d1 create Trakt      # 把返回的 uuid 填进 wrangler.toml
npm run db:init                          # 应用表结构
npx wrangler@latest deploy
```

### 变量与密钥

非敏感配置写在 `wrangler.toml` 的 `[vars]`；敏感值用 secret，不要提交到仓库：

```bash
npx wrangler@latest secret put TMDB_API_KEY
npx wrangler@latest secret put TMDB_TOKEN
```

### 定时器

`wrangler.toml` 注册了每分钟一次的 Cron，用来推进到期备份、分段采集与缓存清理。

::: warning 免费账户 Cron 上限
整个账户最多 5 个 Cron Trigger。用满后再部署会报 `Trigger configuration ... only partially updated` —— 此时代码其实已经上线，只是定时器没设上，去别的 Worker 删掉多余 cron 重跑即可。
:::

## 反向代理与 HTTPS

前面挂 Nginx / Caddy / Traefik 时：

- 转发到 `http://127.0.0.1:8787`，保留 `Host` 与 `X-Forwarded-*`
- 站点是 HTTPS，后端就设 `COOKIE_SECURE=true`，否则浏览器不会回传会话 cookie
- 内网纯 HTTP 调试设 `COOKIE_SECURE=false`

## 自动部署（可选）

推 `main` 会触发 `.github/workflows/deploy.yml`：先跑发布检查与 Worker 打包校验，再部署，最后核对线上版本、8 个静态资源的 SHA-256 与备份接口的未登录鉴权。

需要在仓库配置：

| 类型 | 名称 | 用途 |
| --- | --- | --- |
| Secret | `CLOUDFLARE_API_TOKEN` | Workers Scripts:Edit + D1:Edit |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | 账户 ID |
| 变量 | `APP_URL` | 线上地址，用于部署后冒烟；不配则跳过冒烟 |

::: tip 文档站是另一条流水线
`.github/workflows/docs.yml` 只构建本目录（`docs/site`）并发布到 GitHub Pages，与 Workers 部署互不影响，也不会因为改文档而重新部署服务。
:::

## 升级

| 方式 | 操作 |
| --- | --- |
| 本机 | `git pull` 后重启进程 |
| Docker | `git pull && docker compose up -d --build` |
| Workers | `git pull && node scripts/deploy-cf.mjs` |

升级后确认设置页底部的**服务端版本**与**前端构建号**一致，不一致通常是服务端没重启或浏览器还拿着旧缓存。
