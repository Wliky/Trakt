# 架构

一份业务代码，两个运行时入口。

```text
server.js（Node http）        worker.js（fetch + cron）
        │                              │
        ├──────────► lib/core.js ◄─────┤
        │               │              │
   store-node.js    lib/http.js    store-d1.js
        │                              │
   data/db.json                    D1（bindings.DB）
```

## 目录

| 路径 | 职责 |
| --- | --- |
| `server.js` | Node 入口：静态文件、路由、进程内定时器 |
| `worker.js` | Workers 入口：fetch 处理、Cron 触发 |
| `lib/core.js` | 路由表与全部业务逻辑，两个入口共用 |
| `lib/http.js` | 请求/响应抽象，抹平 Node 与 Workers 的差异 |
| `lib/store-node.js` | JSON 文件存储 |
| `lib/store-d1.js` | D1 存储 |
| `lib/art.js` | 海报、剧照、头像的代理与缓存 |
| `lib/dav.js` | WebDAV 客户端 |
| `lib/backup-job.js` | 分段备份任务与进度持久化 |
| `lib/schedule.js` | 备份计划的时间计算（无副作用，纯函数） |
| `lib/version.js` | `APP_VERSION` 单一来源 |
| `public/` | 前端，无构建 |
| `schema.sql` | D1 表结构 |
| `scripts/` | 检查、冒烟、建库与部署脚本 |

## 一次请求怎么走

```text
HTTP 请求
  → http.js 归一化（方法、路径、cookie、body）
  → core.js 路由匹配
  → 鉴权（会话 cookie / x-tm-device）
  → store 取出 Trakt 令牌
  → 调 Trakt / TMDB
  → 必要时写缓存、写观看记录
  → 响应（JSON 或图片流）
```

关键约束：`core.js` 里不出现 `fs`、`process`、`Buffer` 这类 Node 专有 API，也不直接 `fetch` 上游，所有平台差异都收在 `http.js` 和 store 里。这是同一份代码能跑在两种运行时的前提。

## 存储适配

两侧实现同一组读写语义：

| 能力 | Node | Workers |
| --- | --- | --- |
| 键值读写 | 内存 + 文件落盘 | D1 表 |
| 会话 | 同一 JSON 文件 | 独立表 |
| 缓存 | 带过期时间的条目 | 同一张表，Cron 清理 |
| 任务进度 | 落文件 | 落表 |

`store-node.js` 的写入是「读 → 改 → 整文件写」，所以并发写要靠单进程串行；`store-d1.js` 用 SQL 保证原子性。

## 调度

- **Node**：进程内 `setInterval`，进程不在就不跑
- **Workers**：`[triggers] crons = ["* * * * *"]`，每分钟检查有没有到期的备份或待清理缓存

`schedule.js` 只做纯计算：给定配置和当前时间，算出上一次、下一次、是否到期。时间按配置里的固定偏移折算，月末用 `Math.min(day, lastDay)` 兜底，所以 31 号在小月会自动落到月末。

## 缓存策略

| 对象 | 位置 | 过期 |
| --- | --- | --- |
| 影视元数据 | 存储层 | 300 秒 |
| 图片 | 存储层 + 浏览器 | 较长，地址带 fingerprint |
| Trakt 进度 | 不缓存 | 前端用时间戳参数强制回源 |

写操作之后立刻读是这类应用最容易出问题的地方：Trakt 的读接口在 CDN 后面，刚写完可能返回旧快照。前端的做法是带一个 `_=Date.now()` 参数，服务端转发时原样传给上游。

## 为什么不引入依赖

- Node 侧只用 `node:http`、`node:fs`、`node:crypto`，没有 `npm install` 环节，部署环境只要能跑 Node
- 前端用原生 DOM，没有打包器，改完刷新即可
- 代价是要自己写路由、组件与响应式更新，收益是十年后这套代码大概率还能直接跑

## 相关

- 前端结构：[前端](/dev/frontend)
- 检查与测试：[测试与检查](/dev/testing)
