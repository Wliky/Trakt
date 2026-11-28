# 快速开始

## 环境要求

| 项 | 要求 |
| --- | --- |
| Node | 18 以上，推荐 22 LTS |
| 依赖 | 无。不需要 `npm install` |
| 数据库 | 无。Node 版就是一个 JSON 文件 |
| 网络 | 能访问 `trakt.tv`；用 TMDB 元数据时还要能访问 `api.themoviedb.org` |

## 启动

```bash
git clone https://github.com/Wliky/Trakt.git
cd Trakt
cp .env.example .env     # 可选，不改也能跑
node server.js
```

看到监听日志后打开 <http://localhost:8787>。

::: tip 换端口
`PORT=9000 node server.js`，或写进 `.env`。监听地址默认 `0.0.0.0`，只想本机访问就设 `HOST=127.0.0.1`。
:::

## 首次登录

1. 页面会跳到登录页，填写 Trakt 账号的邮箱
2. 去邮箱取 6 位验证码，填回来
3. 登录成功后进入概览页

不需要在 Trakt 后台创建应用，也不需要 Client ID / Secret。原理见[登录与账号](/guide/login)。

## 跑通之后做三件事

### 1. 选数据源

默认全部走 Trakt 的元数据（标题、简介、海报）。想要更全的中文标题、剧照和背景图，在**设置 → 媒体数据源**里粘一个 TMDB key：

- v3 API Key（32 位十六进制）或 v4 Read Access Token 都可以
- 保存时会当场校验，失败会直接报错
- key 只存在服务端，不出现在任何前端响应里

### 2. 调外观

**设置 → 外观与语言**：主题（跟随系统 / 深色 / 浅色）、语言（中文 / English）、沉浸背景（来源剧照 + 遮罩强度）。

语言是全局的：界面文案和影视标题共用同一个 `TMDB_LANG` 设置，切一次两边同时变。

### 3. 配一次备份

**设置 → 备份与恢复**里可以：

- 下载完整 JSON 备份到本机
- 填 WebDAV 地址后按天 / 周 / 月自动上传，保留份数可配

详见[备份与恢复](/guide/backup)。

## 验证服务正常

```bash
curl http://localhost:8787/api/health
# {"ok":true,"version":"2.7.0",...}
```

`/api/health` 不需要登录，返回服务端版本。版本号与 `package.json` 不一致说明跑的是旧进程。

## 下一步

- 部署到长期在线的机器：[部署](/guide/deploy)
- 了解每个环境变量的作用：[环境变量](/reference/env)
- 遇到问题：[排错](/reference/troubleshooting)
