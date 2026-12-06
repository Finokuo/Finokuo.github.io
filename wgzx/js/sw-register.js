// 温故知新静态版 · Service Worker 注册器(真离线, 版本化)
// 注册 URL 携带 site-config 版本: 版本递增 → SW 脚本 URL 变化 → 浏览器自动检测更新。
// 仅 https/http 同源环境注册; file:// 直开自动跳过(SW 需安全上下文)。
;(function () {
  'use strict'

  const W = (window.W = window.W || {})

  function readVersion() {
    try {
      var cfg = window.WGZX_SITE_CONFIG
      if (cfg && cfg.version) return String(cfg.version)
    } catch (e) { /* ignore */ }
    return 'v1'
  }

  W.registerSW = function () {
    if (!('serviceWorker' in navigator)) return
    var secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1'
    if (!secure) return
    navigator.serviceWorker
      .register('sw-static.js?swv=' + encodeURIComponent(readVersion()))
      .then(function (reg) {
        // 发现新版本: 提示 SW 立即接管(下一轮导航生效, 不打断当前浏览)
        reg.addEventListener('updatefound', function () {
          if (reg.installing) {
            reg.installing.addEventListener('statechange', function () {
              if (reg.waiting) {
                try { reg.waiting.postMessage('SKIP_WAITING') } catch (e) { /* ignore */ }
              }
            })
          }
        })
      })
      .catch(function (e) {
        // 注册失败不影响站点使用(仅无离线能力)
        console.warn('SW 注册失败(离线功能不可用):', e && e.message)
      })
  }
})()
