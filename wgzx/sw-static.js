/* 「温故知新」静态版 Service Worker(真离线, 带版本化缓存键)
 * 版本机制(核心): VERSION 常量与 data/site-config.js 的 version 同步递增 ——
 *   - install 预缓存 key = 路径 + '?swv=' + VERSION(版本变 → key 变 → 重新拉网络)
 *   - activate 只清理本应用自身前缀(wg-* / wg-static-*)的旧版本缓存;
 *     不触碰同源其它应用的缓存(并入 Fuo Tools 时 drive 的离线壳 fuo-shell-* 必须保留)
 *   - 浏览器请求(无论带不带业务参数 ?v=)统一按「路径 + swv key」匹配
 *   - sw-register.js 用 site-config 版本注册本文件(?swv=...), SW 脚本 URL 变化
 *     触发浏览器更新检测 → 新 SW 安装 → 新缓存集
 * 部署位置无关(子目录安全, Fuo Tools 并入适配):
 *   - 预缓存清单与导航壳键全部使用「相对本 SW 脚本」的路径, 部署在域名根(wgrzx.space.zhipuaidemo.cn/)
 *     或子目录(finokuo.cc.cd/wgzx/)均可; 应用根目录由 ROOT(= 本 SW 所在目录)统一推导
 * 策略:
 *   - 页面导航: network-first → 缓存壳(离线可打开)
 *   - 同源静态资源(含懒加载学科数据/模块): cache-first(键含版本, 版本变更自动换新)
 *   - /api/ GET: stale-while-revalidate; POST/AI: 直接放行(离线由前端降级 UI 兜底)
 */
const VERSION = 'wg-static-v2.19'
const PRECACHE = VERSION + '-precache'
const RUNTIME = VERSION + '-runtime'
const LEGACY_PREFIXES = ['wg-v1', 'wg-v2', 'wg-v3', 'wg-static-v1', 'wg-static-v2', 'wg-static-v2.1']
/** 本应用自有缓存前缀(activate 只清理这些, 不动同源其它应用的缓存) */
const OWN_CACHE = /^wg(-static)?-/
/** 应用根目录 = 本 SW 脚本所在目录(根部署 → '/', 子目录部署 → '/wgzx/'); 一切路径据此推导 */
const ROOT = new URL('./', self.location.href).href
const ROOT_PATH = new URL(ROOT).pathname

/** 预缓存清单(应用壳最小集, 学科明细懒加载后进 RUNTIME)。路径相对本 SW 脚本解析 → 子目录部署同样成立 */
const PRECACHE_PATHS = [
  './', 'css/style.css',
  'js/core.js', 'js/store.js', 'js/data.js', 'js/loader.js', 'js/ui.js',
  'js/ai.js', 'js/header.js', 'js/footer.js', 'js/app.js', 'js/sw-register.js',
  'js/views/home.js', 'js/views/browse.js', 'js/views/study.js',
  'js/views/special.js', 'js/views/notfound.js',
  'data/subjects-core.js', 'data/site-config.js', 'data/subject-index.js',
  'data/kp-links.js', 'data/special.js', 'data/recite.js',
  'data/lab.js', 'data/visuals.js', 'data/mock-bank.js',
  'js/views/lab.js', 'js/views/visual.js', 'js/views/mock.js',
  'css/lab.css', 'css/visual.css', 'css/mock.css',
  'js/views/more.js',
  // 3D 实验台轻量件(引擎/反应库/视图); three.min.js 约 600KB 不预缓存, 首次进入后进运行时缓存
  'js/lab3d/reactions.js', 'js/lab3d/engine.js', 'js/views/lab3d.js', 'css/lab3d.css',
  'manifest.webmanifest',
]

/** 版本化缓存键: 任意请求 → pathname + '?swv=VERSION'(业务 ?v= 参数被剥离) */
function vKey(request) {
  const url = new URL(request.url)
  return url.origin + url.pathname + '?swv=' + VERSION
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      const hasLegacy = keys.some((k) => LEGACY_PREFIXES.some((p) => k.startsWith(p)) && !k.startsWith(VERSION))
      if (hasLegacy) self.skipWaiting()
      const cache = await caches.open(PRECACHE)
      // 逐个缓存, 单项失败不阻塞整体(如某模块文件尚未发布)
      await Promise.all(
        PRECACHE_PATHS.map((p) =>
          cache.add(new Request(p + '?swv=' + VERSION, { cache: 'reload' })).catch(() => {}),
        ),
      )
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // 只清掉本应用自身前缀的旧版本缓存(wg-* / wg-static-*);
      // 同源其它应用的缓存(如 Fuo Tools drive 的 fuo-shell-*)一律不动
      const keys = await caches.keys()
      const stale = keys.filter((k) => OWN_CACHE.test(k) && !k.startsWith(VERSION))
      await Promise.all(stale.map((k) => caches.delete(k)))
      await self.clients.claim()
      if (stale.length > 0) {
        const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        for (const w of wins) {
          // 仅刷新落在本应用目录内的窗口, 不打扰同站其它页面
          if (new URL(w.url).pathname.startsWith(ROOT_PATH)) w.navigate(w.url).catch(() => {})
        }
      }
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
})

/** 同源静态资源(排除 API 与页面导航) */
function isStaticAsset(url) {
  if (url.origin !== self.location.origin) return false
  if (url.pathname.startsWith('/api/')) return false
  if (url.pathname.startsWith('/_next/')) return true // 平台静态资源(文件名带 hash)
  return /\.(?:css|js|json|woff2?|png|jpg|jpeg|svg|webp|ico)$/.test(url.pathname) ||
    url.pathname.endsWith('/manifest.webmanifest')
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // 1. 页面导航: network-first → 缓存壳
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(request)
          if (res.ok) {
            const cache = await caches.open(PRECACHE)
            cache.put(ROOT + '?swv=' + VERSION, res.clone()).catch(() => {})
          }
          return res
        } catch {
          const cached =
            (await caches.match(vKey(request))) ||
            (await caches.match(ROOT + '?swv=' + VERSION))
          if (cached) return cached
          return new Response('离线且无缓存', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        }
      })(),
    )
    return
  }

  // 2. 同源静态资源(含懒加载学科数据/模块): cache-first(版本化键)
  if (isStaticAsset(url)) {
    event.respondWith(
      (async () => {
        const key = vKey(request)
        const cached = await caches.match(key)
        if (cached) return cached
        try {
          const res = await fetch(request)
          if (res.ok && res.status === 200) {
            const cache = await caches.open(RUNTIME)
            cache.put(key, res.clone())
          }
          return res
        } catch {
          return new Response('', { status: 504 })
        }
      })(),
    )
    return
  }

  // 3. 同源 API GET: stale-while-revalidate
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(RUNTIME)
        const cached = await cache.match(request)
        const network = fetch(request)
          .then(async (res) => {
            if (res.ok) cache.put(request, res.clone())
            return res
          })
          .catch(() => null)
        if (cached) return cached
        const res = await network
        if (res) return res
        return new Response(JSON.stringify({ error: '当前离线, 该内容未缓存过' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        })
      })(),
    )
  }
})
