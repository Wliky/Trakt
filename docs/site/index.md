---
layout: home

hero:
  name: Trakt
  text: 自托管观影中心
  tagline: 用 Trakt 账号登录，集中管理观看历史、追剧进度、评分与片单。零依赖、无构建，令牌只留在服务端。
  image:
    src: /logo.svg
    alt: Trakt
  actions:
    - theme: brand
      text: 快速开始
      link: /guide/getting-started
    - theme: alt
      text: 部署指南
      link: /guide/deploy
    - theme: alt
      text: GitHub
      link: https://github.com/Wliky/Trakt

features:
  - title: 零依赖
    details: 后端只用 Node 内置模块，前端是原生 HTML / CSS / JS，没有构建步骤，克隆下来 node server.js 就跑起来了。
  - title: 令牌不下发
    details: 登录令牌只保存在服务端，浏览器拿不到；cookie 丢了还能用长期设备令牌恢复会话。
  - title: 三种部署
    details: 本机、Docker、Cloudflare Workers + D1，三套运行时共用同一份业务代码，按条件切换存储。
  - title: 数据可迁移
    details: 版本化 JSON 备份，可手动下载，也能按天 / 周 / 月自动传到 WebDAV；恢复前先预览差异。
  - title: 双语双主题
    details: 中文与 English 全局切换，深浅色跟随系统或手动固定，影视信息与界面语言同步。
  - title: 剧集粒度操作
    details: 逐集、整季、区间批量标记或取消已看，观看时间可按现在、首播日或自定义日期写入。
---

## 它解决什么问题

Trakt 官方网页版能记录观看，但统计口径、批量操作和数据结构都不在自己手里，第三方客户端又常把令牌存进浏览器。这个项目把常用操作收进一个可以自己部署的界面：观看历史、追剧进度、评分、待看与收藏集中在一处，数据以纯文本形式落在自己的机器上。

## 30 秒跑起来

```bash
cp .env.example .env    # 可选：端口、数据目录、TMDB key
node server.js          # http://localhost:8787
```

打开页面填写 Trakt 账号邮箱，收验证码即可登录。不需要注册 OAuth 应用，也不需要在 Trakt 后台创建 Client。

## 接下来

- 先看[快速开始](/guide/getting-started)把服务跑起来
- 想换部署方式看[部署](/guide/deploy)，变量含义在[环境变量](/reference/env)
- 想接脚本或做二次开发看[HTTP 接口](/reference/api)与[架构](/dev/architecture)
