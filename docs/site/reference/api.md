# HTTP 接口

::: warning 内部接口
这些接口服务于同仓库的前端，前后端同版本发布，**不承诺跨版本兼容**。参数与校验以 `lib/core.js` 为准；升级后如遇字段变化，先看该文件的对应分支。
:::

## 鉴权

除 `/api/health`、`/api/auth/*` 与静态资源外，所有接口都要求已登录：

- 浏览器：`HttpOnly` 会话 cookie，由 `/api/auth/verify` 下发
- 脚本：带上同一个 cookie，或首次登录后保存的 `x-tm-device` 设备头

未登录返回 `401`，形状为 `{ "error": "..." }`。

## 端点一览

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/health` | 存活探测与版本号 |
| POST | `/api/auth/start` | 提交邮箱，发送验证码 |
| POST | `/api/auth/verify` | 提交验证码，换取会话 |
| POST | `/api/auth/logout` | 退出并清理会话 |
| GET | `/api/session` | 当前会话与用户信息 |
| GET | `/api/state` | 前端首屏所需的状态快照 |
| GET/POST | `/api/settings` | 读取/保存设置（TMDB、语言等） |
| GET | `/api/stats` | 观看统计 |
| GET | `/api/calendar` | 追剧日历 |
| GET | `/api/continue` | 继续观看列表 |
| GET | `/api/season` | 某季的分集与状态 |
| POST | `/api/season/watch` | 批量标记 / 取消已看 |
| GET | `/api/meta` | 单条影视元数据 |
| POST | `/api/meta/batch` | 批量元数据 |
| POST | `/api/trakt` | 转发 Trakt 读请求 |
| POST | `/api/action` | 收藏、待看、评分等写操作 |
| GET | `/api/poster` | 海报代理与缓存 |
| GET | `/api/backdrops` | 剧照代理与缓存 |
| GET | `/api/avatar` | 头像代理 |
| GET | `/api/export` | 导出 CSV / JSON |
| POST | `/api/restore` | 恢复备份 |
| GET | `/api/backup` | 生成完整备份 |
| POST | `/api/backup/dav/test` | 测试 WebDAV 连接 |
| POST | `/api/backup/dav` | 保存 WebDAV 配置 |
| POST | `/api/backup/dav/run` | 立即备份一次 |
| GET | `/api/backup/dav/files` | 列出远端备份 |
| POST | `/api/backup/dav/upload` | 上传备份 |
| POST | `/api/backup/dav/delete` | 删除远端备份 |

## `GET /api/health`

不需要登录。

```json
{ "ok": true, "version": "2.7.0" }
```

用它确认线上跑的是不是新版本。

## `GET /api/settings`

```json
{
  "version": "2.7.0",
  "provider": "tmdb",
  "lang": "zh-CN",
  "langSource": "env",
  "tmdb": { "configured": true, "preview": "abcd…1234", "source": "saved" }
}
```

| 字段 | 说明 |
| --- | --- |
| `provider` | `tmdb` 表示已启用 TMDB 元数据，否则回落 Trakt |
| `langSource` | `env` 表示被 `TMDB_LANG` 锁定，前端会禁用语言切换 |
| `tmdb.source` | `env`（环境变量）或 `saved`（设置页保存） |
| `tmdb.preview` | key 的脱敏预览，永远不返回完整 key |

## `POST /api/season/watch`

分集标记的核心接口，单集、多选、整季都走它。

```json
{
  "ids": { "trakt": 261150 },
  "season": 1,
  "action": "watch",
  "episodes": [1, 2, 3],
  "when": "released",
  "times": { "1": "2026-11-02T04:00:00.000Z" },
  "tz": -480,
  "includePrevious": false
}
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `ids` | 是 | 剧集标识，支持 `trakt` / `tmdb` / `imdb` / `slug` |
| `season` | 是 | 季号，从 0 开始（特别篇是 0） |
| `action` | 是 | `watch` 或 `unwatch` |
| `episodes` | 是 | 集号数组 |
| `when` | 否 | `now` / `released` / `custom` / `unknown`，默认 `now` |
| `times` | 否 | 按集号指定 ISO 时间，优先级高于 `when` |
| `at` | 否 | `when: "custom"` 时的统一时间 |
| `tz` | 否 | 客户端时区偏移（分钟），服务端兜底换算 |
| `includePrevious` | 否 | 整季标记时是否补标之前未标记的集 |

响应给出计数，前端据此提示：

```json
{ "added": 3, "existing": 0, "skipped": 0, "removed": 0 }
```

- `skipped`：没有首播日的集会被跳过，不计入 `added`
- `failed`：`true` 表示整体失败，`errors` 里是上游错误

::: tip 时间为什么是数组 + 映射
不同集的首播日不同，`times` 允许每集自带时间；只传 `when` 时服务端按 `tz` 折算首播日的本地中午。
:::

## `POST /api/trakt`

把请求转发给 Trakt，用于前端需要而上层接口没封装的读操作。

```json
{ "method": "GET", "path": "/shows/261150/progress/watched?_=1732700000000" }
```

`path` 以 `/` 开头。加时间戳参数可以绕过 Trakt 的 CDN 缓存，刚写完就读的场景需要它。

## 错误约定

| 状态码 | 含义 |
| --- | --- |
| `400` | 参数缺失或格式不对，`error` 说明哪个字段 |
| `401` | 未登录或会话过期 |
| `409` | 与 Trakt 现有状态冲突（如重复标记） |
| `429` | 触发 Trakt 速率限制，稍后重试 |
| `502` | 上游 Trakt / TMDB 失败，`error` 带原因 |
