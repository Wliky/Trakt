# 存储结构

两套运行时，两套存储，行为一致但物理位置不同。

## Node / Docker

单个 JSON 文件：`$DATA_DIR/db.json`，默认 `./data/db.json`。

| 内容 | 说明 |
| --- | --- |
| 会话 | 会话标识与过期时间 |
| 账号令牌 | Trakt 的 access / refresh token（**明文**） |
| 设备令牌 | 长期设备标识，用于恢复会话 |
| 设置 | TMDB key、展示语言、主题偏好等 |
| WebDAV 配置 | 地址、账号、路径、计划与保留份数 |
| 备份任务进度 | 分段采集的游标，中断后可续 |
| 元数据缓存 | 影视标题、海报路径等，带过期时间 |

::: danger 这个文件等于账号
`db.json` 里的令牌可以直接操作用户的 Trakt 账号。不要提交、不要打包、不要共享，备份它等同备份账号凭据。
:::

### 重置

```bash
# 只清会话（保留设置与缓存）
rm data/db.json
```

删掉后重启进程会重建空库，需要重新登录一次。想彻底重来就连缓存一起清掉（同一个文件）。

## Cloudflare Workers

D1 数据库，绑定名 `DB`，库名默认 `Trakt`，表结构在 `schema.sql`。

```bash
npx wrangler@latest d1 execute Trakt --file=./schema.sql --remote -y
# 或本地
npm run db:init
```

| 特性 | 说明 |
| --- | --- |
| 表结构 | 由 `schema.sql` 定义，可重复执行 |
| 缓存 | 同样落在 D1，由每分钟的 Cron 分批清理过期项 |
| 备份进度 | 落库，跨请求保留 |
| 迁移 | 换库只需改 `wrangler.toml` 的 `database_id`，然后重跑建表 |

### 查看数据

```bash
npx wrangler@latest d1 execute Trakt --command "select count(*) from sessions" --remote
```

表名与字段以 `schema.sql` 为准。

## 备份文件

对外导出的格式是 `trakt-backup` v1，纯 JSON：

```json
{
  "format": "trakt-backup",
  "version": 1,
  "createdAt": "2026-11-28T02:00:00.000Z",
  "watched": [],
  "ratings": [],
  "watchlist": [],
  "collection": [],
  "lists": [],
  "lang": "zh-CN"
}
```

- 不含任何令牌与密码
- 恢复时按条目去重，已存在的跳过
- 单文件上限 20 MB（WebDAV 上传）

## 媒体缓存

海报与剧照通过 `/api/poster`、`/api/backdrops` 代理，命中缓存时直接返回，未命中再去 TMDB / Trakt 拉取并落库。这样做的原因：

- 避免把 TMDB key 暴露给浏览器
- 减少上游请求，绕开速率限制
- 图片地址变化时前端不用跟着改

缓存有效期到了会被后台任务清理，不会无限增长。
