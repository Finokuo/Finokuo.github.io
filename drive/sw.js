/* =====================================================
 * Fuo Tools · Service Worker（PWA 离线壳，scope = /drive/）
 *
 * 策略：
 *   · 页面导航（navigate）→ 网络优先，断网回退缓存
 *   · 静态资源（css/js/png/json/svg，同源 GET）→ 缓存优先 + 后台更新
 *   · Supabase API（跨域）与 auth 请求一律直连，不缓存
 *   · 版本升级：新 CACHE_NAME 自动清旧缓存
 * v1.2.0：预缓存工具页，安装后 24 个工具断网可用；manifest 增加 7 个应用快捷方式；预缓存单项 15 秒超时
 * 注册：sidebar.js 统一注册（仅 https / localhost）
 * ===================================================== */
(function () {
  'use strict';

  var CACHE = 'fuo-shell-v19';
  var SHELL = [
    '/drive/',
    '/drive/index.html',
    '/drive/assets/css/style.css',
    '/drive/assets/css/accent.css',
    '/drive/assets/js/config.js',
    '/drive/assets/js/sidebar.js',
    '/drive/assets/js/wgzx-nav.js',
    '/drive/assets/js/palette.js',
    '/drive/assets/js/theme.js',
    '/drive/assets/js/fx.js',
    '/drive/assets/js/app.js',
    '/drive/assets/vendor/supabase.min.js',
    // v0.8：办公集 / 回收站 / 公开页
    '/drive/office/',
    '/drive/office/assets/office.css',
    '/drive/office/assets/office-store.js',
    '/drive/office/todo/',
    '/drive/office/todo/assets/todo.css',
    '/drive/office/todo/assets/todo.js',
    '/drive/office/habit/',
    '/drive/office/habit/assets/habit.css',
    '/drive/office/habit/assets/habit.js',
    '/drive/office/pomodoro/',
    '/drive/office/pomodoro/assets/pomodoro.css',
    '/drive/office/pomodoro/assets/pomodoro.js',
    '/drive/recycle/',
    '/drive/n/',
    // v1.2：开发集（tool-cluster）——目录页、24 个工具页、共享资源与新增工具脚本
    '/drive/tool-cluster/',
    // v1.4：头牌应用「豆沙包 IDE」（单文件 745KB，离线可用）
    '/drive/tool-cluster/doushabao/',
    '/drive/tool-cluster/json/',
    '/drive/tool-cluster/color/',
    '/drive/tool-cluster/password/',
    '/drive/tool-cluster/textstats/',
    '/drive/tool-cluster/timestamp/',
    '/drive/tool-cluster/base64/',
    '/drive/tool-cluster/uuid/',
    '/drive/tool-cluster/diff/',
    '/drive/tool-cluster/regex/',
    '/drive/tool-cluster/qrcode/',
    '/drive/tool-cluster/hash/',
    '/drive/tool-cluster/url/',
    '/drive/tool-cluster/imgcom/',
    '/drive/tool-cluster/jwt/',
    '/drive/tool-cluster/radix/',
    '/drive/tool-cluster/lorem/',
    '/drive/tool-cluster/cors/',
    '/drive/tool-cluster/tokens/',
    '/drive/tool-cluster/regex-explain/',
    '/drive/tool-cluster/docker/',
    '/drive/tool-cluster/mdtable/',
    '/drive/tool-cluster/minify/',
    '/drive/tool-cluster/mock/',
    '/drive/tool-cluster/naming/',
    '/drive/tool-cluster/sqlfmt/',
    '/drive/tool-cluster/cron/',
    '/drive/tool-cluster/gitignore/',
    '/drive/tool-cluster/httpstatus/',
    '/drive/tool-cluster/json2ts/',
    '/drive/tool-cluster/regex-replace/',
    '/drive/tool-cluster/contrast/',
    '/drive/tool-cluster/textclean/',
    '/drive/tool-cluster/assets/css/tool.css',
    '/drive/tool-cluster/assets/js/tool-page.js',
    '/drive/tool-cluster/assets/js/ai-client.js',
    '/drive/tool-cluster/assets/js/tools/patches.js',
    '/drive/tool-cluster/assets/js/tools/cors.js',
    '/drive/tool-cluster/assets/js/tools/tokens.js',
    '/drive/tool-cluster/assets/js/tools/regex-explain.js',
    '/drive/tool-cluster/assets/js/tools/docker.js',
    '/drive/tool-cluster/assets/js/tools/mdtable.js',
    '/drive/tool-cluster/assets/js/tools/minify.js',
    '/drive/tool-cluster/assets/js/tools/mock.js',
    '/drive/tool-cluster/assets/js/tools/naming.js',
    '/drive/tool-cluster/assets/js/tools/sqlfmt.js',
    '/drive/tool-cluster/assets/js/tools/cron.js',
    '/drive/tool-cluster/assets/js/tools/gitignore.js',
    '/drive/tool-cluster/assets/js/tools/httpstatus.js',
    '/drive/tool-cluster/assets/js/tools/json2ts.js',
    '/drive/tool-cluster/assets/js/tools/regex-replace.js',
    '/drive/tool-cluster/assets/js/tools/contrast.js',
    '/drive/tool-cluster/assets/js/tools/textclean.js',
    '/drive/manifest.json'
  ];

  /* 预缓存单项超时：任何一个请求长时间不返回（慢网络、宿主异常）都不能拖住整个安装；
   * 超时项按失败处理（allSettled），首次访问后仍会由「网络优先 / 缓存优先」策略在运行期补缓存 */
  var PRECACHE_TIMEOUT_MS = 15000;
  function addWithTimeout(cache, url) {
    return Promise.race([
      cache.add(url),
      new Promise(function (_, reject) {
        setTimeout(function () { reject(new Error('precache timeout: ' + url)); }, PRECACHE_TIMEOUT_MS);
      }),
    ]);
  }

  /* 安装：预缓存核心壳 */
  self.addEventListener('install', function (e) {
    e.waitUntil(
      caches.open(CACHE).then(function (c) {
        return Promise.allSettled(SHELL.map(function (u) { return addWithTimeout(c, u); }));
      }).then(function () { return self.skipWaiting(); })
    );
  });

  /* 激活：清掉本应用旧版本缓存。
   * 只清理 fuo 前缀（fuo-shell-v* 及历史命名），同源其它应用的缓存——
   * 如并入本包的温故知新离线壳 wg-static-*——一律保留（v1.1.2）。 */
  self.addEventListener('activate', function (e) {
    e.waitUntil(
      caches.keys().then(function (keys) {
        return Promise.all(keys.map(function (k) {
          return (k !== CACHE && k.indexOf('fuo') === 0) ? caches.delete(k) : null;
        }));
      }).then(function () { return self.clients.claim(); })
    );
  });

  function isStatic(url) {
    return /\.(css|js|mjs|png|jpg|jpeg|gif|svg|webp|ico|json|woff2?|webmanifest)(\?|$)/i.test(url.pathname);
  }

  self.addEventListener('fetch', function (e) {
    var req = e.request;
    if (req.method !== 'GET') return;

    var url = new URL(req.url);
    if (url.origin !== location.origin) return; // Supabase 等跨域直连

    /* 页面导航：网络优先，断网回退 */
    if (req.mode === 'navigate') {
      e.respondWith(
        fetch(req).then(function (res) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
          return res;
        }).catch(function () {
          return caches.match(req).then(function (hit) {
            if (hit) return hit;
            /* 断网回退链：本页缓存 → 开发集目录页（/drive/tool-cluster 前缀的页面）→ 工作台首页 */
            if (url.pathname.indexOf('/drive/tool-cluster/') === 0) {
              return caches.match('/drive/tool-cluster/').then(function (cluster) {
                return cluster || caches.match('/drive/index.html');
              });
            }
            return caches.match('/drive/index.html');
          });
        })
      );
      return;
    }

    /* 静态资源：缓存优先 + 后台更新（stale-while-revalidate） */
    if (isStatic(url)) {
      e.respondWith(
        caches.match(req).then(function (hit) {
          var fetcher = fetch(req).then(function (res) {
            if (res && res.ok) {
              var copy = res.clone();
              caches.open(CACHE).then(function (c) { c.put(req, copy); });
            }
            return res;
          }).catch(function () { return hit; });
          return hit || fetcher;
        })
      );
    }
    /* 其余同源 GET（如切页 hash）不拦截 */
  });
})();
