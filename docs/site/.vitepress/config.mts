import { defineConfig } from 'vitepress';

/**
 * 文档站配置。
 *
 * 部署在 GitHub Pages 的项目站点下（https://wliky.github.io/Trakt/），
 * 所以 base 必须是 '/Trakt/'；换自定义域名或根路径部署时只改这一处，
 * head 里的 favicon 会跟着 BASE 走。
 *
 * 本地预览：cd docs/site && npm install && npm run dev
 */
const BASE = '/Trakt/';

export default defineConfig({
  base: BASE,
  lang: 'zh-CN',
  title: 'Trakt',
  description: '自托管的 Trakt 观影中心：观看历史、追剧进度、评分与片单，支持 Node、Docker 与 Cloudflare Workers + D1 部署',
  lastUpdated: true,
  // 文档里会提到本机地址，构建时不可能连通，放行 localhost 链接
  ignoreDeadLinks: [/^https?:\/\/localhost(:\d+)?/],
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${BASE}logo.svg` }],
    ['meta', { name: 'theme-color', content: '#0b0b0f' }],
    ['meta', { name: 'author', content: 'Wliky' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'Trakt 文档' }]
  ],
  markdown: {
    image: { lazyLoading: true },
    lineNumbers: false
  },
  themeConfig: {
    logo: '/logo.svg',
    siteTitle: 'Trakt 文档',
    nav: [
      { text: '指南', link: '/guide/getting-started', activeMatch: '^/guide/' },
      { text: '参考', link: '/reference/env', activeMatch: '^/reference/' },
      { text: '开发', link: '/dev/architecture', activeMatch: '^/dev/' }
    ],
    sidebar: {
      '/guide/': [
        {
          text: '开始',
          items: [
            { text: '指南总览', link: '/guide/' },
            { text: '快速开始', link: '/guide/getting-started' },
            { text: '部署', link: '/guide/deploy' },
            { text: '登录与账号', link: '/guide/login' }
          ]
        },
        {
          text: '功能',
          items: [
            { text: '概览与统计', link: '/guide/overview' },
            { text: '搜索', link: '/guide/search' },
            { text: '追剧日历', link: '/guide/calendar' },
            { text: '详情页与分集', link: '/guide/detail' },
            { text: '记录与导出', link: '/guide/records' },
            { text: '片单', link: '/guide/library' },
            { text: '设置', link: '/guide/settings' }
          ]
        },
        {
          text: '数据',
          items: [{ text: '备份与恢复', link: '/guide/backup' }]
        }
      ],
      '/reference/': [
        {
          text: '参考',
          items: [
            { text: '环境变量', link: '/reference/env' },
            { text: 'HTTP 接口', link: '/reference/api' },
            { text: '存储结构', link: '/reference/storage' },
            { text: '排错', link: '/reference/troubleshooting' }
          ]
        }
      ],
      '/dev/': [
        {
          text: '开发',
          items: [
            { text: '架构', link: '/dev/architecture' },
            { text: '前端', link: '/dev/frontend' },
            { text: '测试与检查', link: '/dev/testing' },
            { text: '发版流程', link: '/dev/release' }
          ]
        }
      ]
    },
    outline: { level: [2, 3], label: '本页目录' },
    docFooter: { prev: '上一篇', next: '下一篇' },
    lastUpdated: {
      text: '最后更新',
      formatOptions: { dateStyle: 'short', timeStyle: 'short' }
    },
    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '菜单',
    darkModeSwitchLabel: '主题',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    langMenuLabel: '切换语言',
    externalLinkIcon: true,
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: '搜索文档', buttonAriaLabel: '搜索文档' },
          modal: {
            displayDetails: '显示详情',
            resetButtonTitle: '清除查询',
            backButtonTitle: '返回',
            noResultsText: '没有找到结果',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭'
            }
          }
        }
      }
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/Wliky/Trakt' }],
    footer: {
      message: '零依赖 · 令牌不下发 · 数据可迁移',
      copyright: '© 2026 Wliky'
    }
  }
});
