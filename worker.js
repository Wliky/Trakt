import { handleRequest, runDueBackups } from './lib/core.js';
import { D1Store } from './lib/store-d1.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handleRequest(request, { store: new D1Store(env.DB), env });
    }
    return env.ASSETS.fetch(request);
  },

  // 每分钟推进一次到期任务；分页进度持久化后由后续触发继续。
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runDueBackups({ store: new D1Store(env.DB), env }));
  },
};
