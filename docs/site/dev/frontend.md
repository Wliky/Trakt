# 前端

没有打包器、没有框架、没有构建产物。`public/` 里的文件就是线上跑的文件。

## 文件职责

| 文件 | 内容 |
| --- | --- |
| `index.html` | 外壳、图标、四个 `?v=` 缓存串 |
| `app.js` | 路由、页面渲染、API 调用、交互逻辑 |
| `ui.js` | 通用组件与小工具（`esc`、`toast`、对话框、选择器） |
| `i18n.js` | 中英文词典与 `t()` |
| `backup.js` | 备份/恢复面板的独立逻辑 |
| `tokens.css` | 设计令牌：颜色、间距、字号、圆角、阴影 |
| `styles.css` | 组件样式，全部引用令牌，不写死颜色 |

## 路由

hash 路由，格式固定：

```text
#/dashboard
#/detail?type=show&trakt=261150&s=1
#/detail?type=episode&trakt=261150&s=1&e=3
```

- 参数从 `location.hash` 解析，刷新不会 404（服务端只认 `/`）
- 页面注册在 `PAGES` 上，`PAGES.detail` 这类函数返回 HTML 字符串或直接写 DOM
- 切换页面时替换 `#view` 的内容并调用挂载函数绑事件

## 渲染方式

整页渲染：每次换页把 HTML 字符串塞进容器。局部渲染：页面内部的更新只重画相关节点，比如分集表格的 `paintEpisodeManager()`。

::: tip 为什么要区分
整页重绘会丢焦点、丢滚动位置、打断用户正在勾选的多选状态。凡是高频操作（勾选、标记）都只重画当前格或当前区块。
:::

## 乐观更新

写操作统一模式：

```js
// 1. 先改本地状态并重绘，用户立刻看到结果
const snapshot = new Map(state);
applyChange();
paint();
try {
  await post('/api/season/watch', payload);
} catch (e) {
  state = snapshot;   // 2. 失败回滚
  paint();
  toast(e.message, true);
}
```

Trakt 的写请求要 1~3 秒，等返回再刷新会让人以为没生效。回滚必须完整，否则界面会停在错误状态。

## 缓存串

`index.html` 里有 4 处 `?v=yyyyMMddHHmm`（`tokens.css`、`styles.css`、`favicon.svg`、`app.js`），`app.js` 里还有 `window.__TM_VERSION__` 同值。改了前端就必须换这 5 个，否则浏览器继续用旧脚本。

设置页会把 `__TM_VERSION__` 与服务端 `APP_VERSION` 并排显示，版本对不上就是缓存或没重启。

## 样式约定

- 颜色、间距、字号一律用 `var(--...)`，不在组件里写十六进制
- 深浅色由 `html[data-theme]` 切换，令牌里两套值
- 响应式断点覆盖桌面与手机两档，多选栏、表格在窄屏下要保证无横向滚动

新增颜色必须先加进 `tokens.css`，`npm run check` 会扫描样式里的裸色值。

## 国际化

`i18n.js` 里按 key 存两份文案，`t('settings.title')` 取当前语言。语言来自 `/api/settings` 的 `lang`，与 TMDB 语言共用同一个值——切一次，界面文案和影视标题同时变。

## 改动检查清单

- 新增页面：注册到 `PAGES`，加路由解析，补 i18n key
- 新增接口调用：统一走封装的 `fetch`，带 `apiHeaders()`
- 改了样式：确认浅色/深色都看过，窄屏不溢出
- 发版前：换 5 处缓存串，跑 `npm run check`
