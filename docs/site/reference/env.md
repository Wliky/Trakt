# 环境变量

`server.js` 启动时会自动加载同目录的 `.env`，优先级为：**进程环境变量 > `.env` > 代码默认值**。

## Node / Docker

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `PORT` | `8787` | 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址，只给本机用就设 `127.0.0.1` |
| `DATA_DIR` | `./data` | 数据目录，存放 `db.json` |
| `COOKIE_SECURE` | `auto` | `true` 时会话 cookie 只走 HTTPS；`false` 用于内网 HTTP 调试 |
| `TRAKT_CLIENT_ID` | 内置网页版值 | 只有换成自己的 Trakt 应用时才需要覆盖 |
| `TRAKT_API_BASE` | 官方地址 | 覆盖 Trakt API 域名，一般只用于自建代理 |
| `TRAKT_AUTH_BASE` | 官方地址 | 覆盖 Trakt 认证域名 |
| `TRAKT_USER_AGENT` | 内置值 | 请求 Trakt 时使用的 UA |
| `TMDB_API_KEY` | 空 | TMDB v3 Key，与 `TMDB_TOKEN` 二选一 |
| `TMDB_TOKEN` | 空 | TMDB v4 Read Access Token，优先于 `TMDB_API_KEY` |
| `TMDB_LANG` | `zh-CN` | 影视信息语言；设置后会**锁定**界面里的语言选项 |
| `ENV_FILE` | `.env` | 指定 env 文件路径，设为 `none` 关闭自动加载 |

::: tip 关于 COOKIE_SECURE
`auto` 会根据请求协议判断。反代把 HTTPS 终止在前端时，后端看到的是 HTTP，容易误判成 `false`，导致浏览器不回传 cookie。这种情况请显式设 `COOKIE_SECURE=true`。
:::

## Cloudflare Workers

Workers 没有 `.env`，非敏感值写在 `wrangler.toml` 的 `[vars]`：

```toml
[vars]
COOKIE_SECURE = "true"
TMDB_LANG = "zh-CN"
# TRAKT_API_BASE = "https://..."
# TRAKT_AUTH_BASE = "https://..."
```

敏感值用 secret，不要写进文件：

```bash
npx wrangler@latest secret put TMDB_API_KEY
npx wrangler@latest secret put TMDB_TOKEN
```

| 变量 | 说明 |
| --- | --- |
| `DB` | D1 绑定名，代码里按这个名字取库，改名要同步改 `wrangler.toml` |
| `ASSETS` | 静态资源绑定，指向 `public/` |
| `COOKIE_SECURE` | Workers 默认 `true`，本地 `wrangler dev` 调试可临时设 `false` |

## 配置示例

最小可用（本机）：

```bash
PORT=8787
DATA_DIR=./data
```

带 TMDB 与反向代理：

```bash
DATA_DIR=/var/lib/trakt
COOKIE_SECURE=true
TMDB_API_KEY=你的_v3_key
TMDB_LANG=zh-CN
```

## 相关

- 三种部署方式：[部署](/guide/deploy)
- 变量改了不生效：[排错](/reference/troubleshooting)
