# 排错

按症状查。每条都给出「先确认什么」，避免一上来就重装。

## 页面打不开

| 检查 | 做法 |
| --- | --- |
| 进程在跑 | `curl -s http://127.0.0.1:8787/api/health` |
| 端口冲突 | 换 `PORT=9000` 再试 |
| 只监听了回环 | 远程访问需要 `HOST=0.0.0.0` |
| 反代没转发 | 检查 upstream 与 `Host` 头 |

## 白屏或样式错乱

- 打开设置页底部看**服务端版本**与**前端构建号**是否一致
- 不一致 → 强制刷新（Ctrl/Cmd + Shift + R）
- 仍不一致 → 服务端没重启，重启进程
- 只有部分样式错 → 看 `index.html` 里 `?v=` 缓存串是否都换了（共 4 处）

## 登录相关

### 一直跳回登录页

1. 浏览器是否禁用了 cookie
2. 站点是 HTTPS 但 `COOKIE_SECURE=false`，或反过来
3. 反代没透传 `X-Forwarded-Proto`，后端误判协议
4. 会话超过 180 天，重新收一次验证码

### 收不到验证码

Trakt 侧的问题，先确认官方网页版能否收到。频繁请求会被限流，等几分钟。

### 401 但刚登录过

`data/db.json` 被删、被覆盖，或 Docker 的 `./data` 没挂载到持久卷，容器重建后会话就没了。

## 图片不显示

| 现象 | 原因 |
| --- | --- |
| 全部海报裂 | TMDB key 失效或被限流；去设置页重新校验 |
| 部分裂 | 该条目本身没有图，属正常 |
| 裂且控制台 502 | 上游不可达，检查网络与 `TRAKT_API_BASE` 是否被改坏 |

图片走 `/api/poster` 代理，浏览器里看不到 TMDB 的真实地址，属预期行为。

## 数据对不上

- **统计少了几条**：聚合有 300 秒缓存，等一会或刷新
- **月份归属差一天**：按本地时区折算，跨时区正常
- **超过 5000 条不显示**：单类上限 50 页 / 5000 条，按年分次查看
- **刚标记的没进统计**：同上，缓存未过期

## 备份失败

| 提示 | 处理 |
| --- | --- |
| 连接失败 | 地址要带 `https://`，别带 `webdav/` 之类多余路径 |
| 401 / 403 | 用应用专用密码；部分网盘要求开启 WebDAV 权限 |
| 413 或超 20 MB | 数据太大，先按类型分批导出，或调大保留策略后重试 |
| 上传成功但没清理旧文件 | 只清理本应用命名的文件，手工命名的不会删 |
| 状态一直是「进行中」 | 大账号在分段采集，等下一次触发继续 |

## 部署相关

### Workers 部署报 Cron 错误

`Trigger configuration ... only partially updated` 表示账户 Cron 数量已满（免费账户上限 5 个）。代码已上线，去别的 Worker 删掉多余 cron 再重跑。

### Workers 报 D1 相关错误

- `wrangler.toml` 里 `database_id` 还是占位符 → 跑 `node scripts/deploy-cf.mjs`
- 表不存在 → `npx wrangler@latest d1 execute Trakt --file=./schema.sql --remote -y`

### 部署成功但还是旧页面

`/api/health` 看版本号；再看 `index.html` 的 `app.js?v=`。两者都新还要硬刷，是浏览器缓存。CI 里的冒烟就是专门抓这个的。

## 文档站

文档站是独立流水线，只在 `docs/site/` 变更时触发。本地预览：

```bash
cd docs/site
npm install
npm run dev
```

首次发布需要在仓库 **Settings → Pages → Source** 选择 **GitHub Actions**，否则 `deploy-pages` 会报找不到 Pages 站点。

## 还是不行

带上这些信息再看代码：

- `/api/health` 的输出
- 设置页底部的版本行
- 浏览器控制台的首条报错
- 部署方式（本机 / Docker / Workers）
