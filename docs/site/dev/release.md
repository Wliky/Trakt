# 发版流程

一次发版要动的地方固定，漏一处就会出现「版本对了但页面还是旧的」这类问题。

## 版本号在哪

| 位置 | 字段 | 示例 |
| --- | --- | --- |
| `package.json` | `version` | `2.7.0` |
| `lib/version.js` | `APP_VERSION` | `2.7.0` |

两处必须一致，`npm run check` 会拦。

## 缓存串在哪

格式固定为 `yyyyMMddHHmm`（取改动时的本地时间，不要用字母后缀）：

| 位置 | 数量 |
| --- | --- |
| `public/index.html` 的 `?v=` | 4 处（`tokens.css`、`styles.css`、`favicon.svg`、`app.js`） |
| `public/app.js` 的 `window.__TM_VERSION__` | 1 处 |

5 处必须同值。只改 `index.html` 会让前端构建号对不上，设置页会显示两个不同版本。

## 步骤

```bash
# 1. 改版本号与缓存串
#    package.json / lib/version.js / index.html ×4 / app.js ×1

# 2. 跑检查
npm run check
npm test

# 3. 提交
git add -A
git commit -m "feat: ..."

# 4. 推送，CI 自动部署
git push origin main
```

推送后 `.github/workflows/deploy.yml` 会执行检查 → 打包校验 → 部署 → 冒烟。冒烟不过说明线上没生效，看日志里的 SHA-256 对比。

## 发布后确认

```bash
curl -s https://你的域名/api/health
# {"ok":true,"version":"2.7.0"}
```

再看 `index.html` 里的 `app.js?v=` 是否是新串。两者都新，浏览器硬刷一次即可。

## 文档站发布

文档站是独立流水线，只跟 `docs/site/` 的改动：

```bash
cd docs/site
npm install       # 首次
npm run dev       # 本地预览 http://localhost:5173/Trakt/
npm run build     # 产物在 .vitepress/dist
```

提交 `docs/site/` 下的文件并推 `main`，`docs.yml` 会自动构建并发布到 GitHub Pages，地址 **https://wliky.github.io/Trakt/**。

::: warning 首次启用 Pages
仓库 **Settings → Pages → Source** 必须选 **GitHub Actions**，否则 `deploy-pages` 会失败。仓库不是公开的时，Pages 的访问权限还要单独设。
:::

改站点标题、导航、侧边栏、base 都在 `docs/site/.vitepress/config.mts`。部署到自定义域名时把 `BASE` 改成 `/`，并同步加 `docs/site/public/CNAME`。

## 回滚

| 场景 | 做法 |
| --- | --- |
| 代码有问题 | `git revert <commit>` 再推，走正常流水线 |
| 只想回退前端 | 换回旧缓存串并重启 |
| Workers 回滚 | `wrangler deployments list` 找到上一版，用 `wrangler rollback` |
| 文档站回滚 | revert 对应提交，Pages 会重新构建 |

::: danger 别用 force push 回滚
`main` 被强推后 CI 历史会断，正在跑的部署也可能因为检出到中间态而失败。用 revert。
:::

## 相关

- 检查项细节：[测试与检查](/dev/testing)
- 部署方式：[部署](/guide/deploy)
