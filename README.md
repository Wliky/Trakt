# Trakt

自托管的 Trakt 观影中心。用 Trakt 账号登录，集中管理观看历史、待看与收藏，查看评分、观看统计和下一集进度。

本地运行不需要另装数据库、构建步骤或 `npm install`：只用 Node 内置模块，执行 `node server.js` 即可启动。

- 线上：https://trakt.wliky.workers.dev
- 仓库：https://github.com/Wliky/Trakt
- 版本：2.7.0

## 功能

- **概览**：按月、按年查看观看统计
- **搜索**：搜索全站影视，加入待看或打开详情
- **追剧**：播出日历，按天查看与标记
- **记录**：观看历史的管理与导出
- **片单**：待看与收藏的管理与导出
- **设置**：外观、语言、TMDB 与备份
- **详情页**：电影、剧集、季、分集共用一页，支持逐集与批量标记、取消已看

## 特点

- **零依赖**：后端只用 Node 内置模块，前端无构建、无框架
- **三种部署**：本机、Docker、Cloudflare Workers + D1
- **令牌不下发**：登录令牌只保存在服务端，浏览器拿不到
- **可迁移**：版本化 JSON 备份，也能定时备份到 WebDAV
- **轻量存储**：Node 版是一个 JSON 文件，Workers 版是 D1
- **双语界面**：中文与英文，深浅两套主题

## 登录

Trakt 已不支持账号密码登录。本项目复刻网页版的邮箱验证码链路，不需要注册 OAuth 应用；令牌只保存在服务端，会话 180 天有效，另有长期设备令牌可在 cookie 丢失后恢复登录。

## 部署

需要 Node 18 以上（推荐 22）。

本机：

```bash
cp .env.example .env    # 可选：端口、目录、TMDB key
node server.js          # http://localhost:8787
```

Docker（数据落在 `./data`）：

```bash
docker compose up -d --build
```

Cloudflare Workers + D1：

```bash
npx wrangler@latest login
node scripts/deploy-cf.mjs     # 建库、建表、部署
```

### 环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `PORT` / `HOST` | `8787` / `0.0.0.0` | 监听端口与地址 |
| `DATA_DIR` | `./data` | 数据目录，存 `db.json` |
| `COOKIE_SECURE` | `auto` | HTTPS 反代后设 `true`，本机 http 设 `false` |
| `TRAKT_CLIENT_ID` | 内置网页版值 | 换成自己的应用时才需要 |
| `TMDB_API_KEY` / `TMDB_TOKEN` | 空 | 可选，启用 TMDB 元数据；二选一 |
| `TMDB_LANG` | `zh-CN` | 固定显示语言（`zh-CN` / `en-US`），设置后锁定界面里的语言选项 |
| `ENV_FILE` | `.env` | 指定 env 文件，`none` 关闭自动加载 |

`server.js` 会自动加载同目录的 `.env`，优先级为环境变量 > `.env` > 代码默认值。

### 持续部署

推送到 `main` 会触发仓库自带的 GitHub Actions：先执行必跑检查与 Worker 打包校验，再部署到 Workers，核对服务端版本、八个静态资源的 SHA-256 和备份接口的未登录鉴权。需要在仓库 Secrets 里配置 `CLOUDFLARE_API_TOKEN` 与 `CLOUDFLARE_ACCOUNT_ID`。

```bash
npm run check           # 公开仓库也能执行：语法、版本、设计令牌与可靠性探测
npm run check:release   # 维护者本地完整回归，要求存在私有 tests/ 目录
```

`tests/`、`docs/` 和浏览器验收材料按项目约定保留在本地。CI 始终执行 `check`；本地部署脚本检测到完整测试目录时还会执行回归测试。设置 `APP_URL` 后，本地部署也会执行版本与资源一致性检查。

## 备份与恢复

- 导出：从记录、待看与收藏导出 CSV 或 JSON
- 备份：版本化 JSON（`trakt-backup` v1），覆盖观看历史、评分、待看、收藏、已有自定义列表与展示语言
- 恢复：先预览差异再写入，已存在的条目跳过
- 自动备份：按本地时区设置每天、每周或每月的时分；每月 29–31 日遇小月按月末执行，错过触发时补偿执行
- 大账号备份：后台持久化分页进度，后续触发继续采集；手动备份可由浏览器分段拉取。数据未拉全时不上传、不清理旧的完整备份
- 保留策略：支持只保留 1 份；只清理本应用命名的旧备份，清理失败会保留状态并重试

单类数据最多 50 页 / 5000 条，自定义列表最多 100 个；后台任务另有总分段数与体积上限，WebDAV 上传最大 20 MB。超限会明确失败，不将部分数据记为完整备份。Workers 的定时器每分钟推进任务，实际执行时间仍受平台触发与上游响应影响。

备份文件不含任何令牌与密码。

## 目录结构

```
├── server.js            Node 入口
├── worker.js            Cloudflare Workers 入口
├── lib/                 路由、登录链路、海报、存储、WebDAV
├── public/              前端（无构建：HTML + 原生 JS + CSS）
├── scripts/             Cloudflare 建库与部署
├── schema.sql           D1 表结构
└── Dockerfile / docker-compose.yml / wrangler.toml
```

## 说明

- `data/db.json` 保存明文的 access / refresh token，等同于 Trakt 账号权限，请勿提交到仓库或对外暴露端口
- Node 版数据在 `data/db.json`，Workers 版在 D1，两者不互通，切换部署方式后需重新登录
- 登录依赖 Trakt 网页版接口，Trakt 侧改版可能导致失效
- Trakt 有速率限制，批量操作与导出已自动分页
