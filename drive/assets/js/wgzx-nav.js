/* Fuo Tools · 「温故知新」导航探测（main 与 drive 共用，v1.1.2 新增）
 * ---------------------------------------------------------------
 * 背景：wgzx（温故知新静态版）可能随本包一起部署在 /wgzx/，也可能被站长整体移除、
 *       只保留独立站 https://wgrzx.space.zhipuaidemo.cn/ 。导航链接不能写死其中一种。
 * 行为：
 *   1. 链接的 href 默认指向同包内的 wgzx/index.html（无 JS 时也走本地）；
 *   2. 页面加载后后台 GET 探测该地址：HTTP 200 且响应含 wgzx 应用标记
 *      （data/subjects-core.js 脚本引用）→ 判定「本地存在」，保持本地地址；
 *      404 / 网络失败 / 被其它页面兜底（如托管平台的 SPA 回退返回 200）→ 判定「不存在」，
 *      自动把链接改指独立站（默认 https://wgrzx.space.zhipuaidemo.cn/，可用 data-wgzx-fallback 覆盖）；
 *   3. 探测尚未完成的首次点击：先阻止跳转，等探测结果出来再跳，避免用户撞到 404；
 *   4. file:// 直接双击打开离线包时不做网络探测（同包文件必然存在）。
 * 用法：
 *   静态链接：<a href="../wgzx/index.html" data-wgzx-link data-wgzx-fallback="https://wgrzx.space.zhipuaidemo.cn/">温故知新</a>
 *   动态插入的链接：window.FUO_WGZX.scan(container) 或 window.FUO_WGZX.bind(el)
 *   （绑定幂等；页面加载时会自动扫描一次全文档）
 * 可观测性：探测结束后链接会带 data-wgzx-state="local|fallback"，便于调试与自动化验证。
 */
;(function () {
  'use strict'

  /** 兜底地址单一事实源：优先读 config.js 的 PATHS.WGZX_FALLBACK，
   *  未加载 config.js 的页面（如 main/terms.html）才用下面的字面量。
   *  → 将来独立站换域名，只需改 config.js 一处。 */
  var DEFAULT_FALLBACK = (typeof PATHS !== 'undefined' && PATHS && PATHS.WGZX_FALLBACK) ||
    'https://wgrzx.space.zhipuaidemo.cn/'
  /** wgzx 入口页独有标记：Fuo Tools 自身页面不含该脚本引用，可防止 SPA 回退误判 */
  var MARKER = /subjects-core\.js/
  var probing = {}

  /** 探测本地 wgzx 是否存在（同一地址只探测一次，结果复用） */
  function probe(url) {
    if (!probing[url]) {
      probing[url] = fetch(url, { method: 'GET', cache: 'no-store', credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.text() : '' })
        .then(function (html) { return MARKER.test(html || '') })
        .catch(function () { return false })
    }
    return probing[url]
  }

  /** 把一个 <a> 接入探测（幂等） */
  function bind(a) {
    if (!a || !a.getAttribute || a.hasAttribute('data-wgzx-bound')) return
    var local = a.getAttribute('href') || ''
    var fallback = a.getAttribute('data-wgzx-fallback') || DEFAULT_FALLBACK
    if (!local) return
    a.setAttribute('data-wgzx-bound', '1')
    a.setAttribute('data-wgzx-local', local)

    // 离线包 file:// 直开：同包文件必然存在，不做网络探测
    if (window.location.protocol === 'file:') {
      a.setAttribute('data-wgzx-state', 'local')
      return
    }

    var settled = false
    probe(local).then(function (ok) {
      settled = true
      a.setAttribute('data-wgzx-state', ok ? 'local' : 'fallback')
      a.href = ok ? local : fallback
    })

    a.addEventListener('click', function (e) {
      if (settled) return // 已解析：交给浏览器按最新 href 正常跳转（含新标签打开）
      // 修饰键 / 中键点击：不拦截，保持浏览器原生的新标签行为
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      probe(local).then(function (ok) {
        window.location.href = ok ? local : fallback
      })
    })
  }

  /** 扫描容器内所有待接入的链接（默认全文档） */
  function scan(root) {
    var scope = root && root.querySelectorAll ? root : document
    var list = scope.querySelectorAll('a[data-wgzx-link]')
    for (var i = 0; i < list.length; i++) bind(list[i])
  }

  window.FUO_WGZX = { bind: bind, scan: scan, probe: probe, FALLBACK: DEFAULT_FALLBACK }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { scan() })
  } else {
    scan()
  }
})();
