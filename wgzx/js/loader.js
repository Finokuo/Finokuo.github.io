// 温故知新静态版 · 懒加载器(按需注入 script/css + Promise 缓存 + 失败重试)
// 目的: 首屏只加载骨架(学科索引/配置/小数据), 学科明细与新模块视图进路由才加载
;(function () {
  'use strict'

  const W = (window.W = window.W || {})

  const VERSION = (function () {
    try {
      var cfg = window.WGZX_SITE_CONFIG
      if (cfg && cfg.version) return cfg.version
    } catch (e) { /* ignore */ }
    return 'v1'
  })()

  const cache = new Map() // url -> Promise<void>
  /** 已 404 确认缺失的资源(url set, 不再重试) */
  const missing = new Set()

  function injectScript(url) {
    return new Promise(function (resolve, reject) {
      var el = document.createElement('script')
      el.src = url
      el.async = true
      el.onload = function () { resolve() }
      el.onerror = function () {
        el.remove()
        reject(new Error('加载失败: ' + url))
      }
      document.head.appendChild(el)
    })
  }

  function injectCss(url) {
    return new Promise(function (resolve) {
      // css 失败不阻塞视图(仅样式缺失), 静默成功
      var el = document.createElement('link')
      el.rel = 'stylesheet'
      el.href = url
      el.onload = function () { resolve() }
      el.onerror = function () { el.remove(); resolve() }
      document.head.appendChild(el)
    })
  }

  /** 带版本查询参数的资源地址(版本变更 → 浏览器缓存自动失效) */
  function vUrl(path) {
    return path + (path.indexOf('?') >= 0 ? '&' : '?') + 'v=' + encodeURIComponent(VERSION)
  }

  /** 加载一个 script(幂等, 全局去重; 404 后缓存缺失不重试) */
  function loadScript(path) {
    var url = vUrl(path)
    if (missing.has(path)) return Promise.reject(new Error('资源不存在: ' + path))
    if (cache.has(url)) return cache.get(url)
    var p = injectScript(url).catch(function (e) {
      cache.delete(url)
      // 探测是否真的不存在(同源环境): 不存在则标记, 避免 file:// 下反复重试
      if (location.protocol !== 'file:') {
        fetch(url, { method: 'HEAD' })
          .then(function (res) {
            if (res.status === 404) missing.add(path)
          })
          .catch(function () { /* ignore */ })
      }
      throw e
    })
    cache.set(url, p)
    return p
  }

  function loadCss(path) {
    return injectCss(vUrl(path))
  }

  // ---------- 学科明细懒加载 ----------
  /** 已加载完成的学科 slug 集合 */
  var loadedSubjects = {}
  /** pending 的学科加载回调(加载完成后一次性放行) */
  var subjectWaiters = {}

  function flushSubject(slug) {
    var list = subjectWaiters[slug] || []
    delete subjectWaiters[slug]
    for (var i = 0; i < list.length; i++) list[i]()
  }

  /** 加载单个学科明细(subject-<slug>.js); 幂等, 多处并发调用只加载一次 */
  W.loadSubject = function (slug) {
    if (!slug) return Promise.resolve()
    if (loadedSubjects[slug]) return Promise.resolve()
    if (subjectWaiters[slug + ':loading']) {
      return new Promise(function (resolve) {
        (subjectWaiters[slug] = subjectWaiters[slug] || []).push(resolve)
      })
    }
    subjectWaiters[slug + ':loading'] = true
    return loadScript('data/subject-' + slug + '.js').then(
      function () {
        loadedSubjects[slug] = true
        delete subjectWaiters[slug + ':loading']
        if (W.data && W.data.onSubjectLoaded) W.data.onSubjectLoaded(slug)
        flushSubject(slug)
      },
      function (e) {
        delete subjectWaiters[slug + ':loading']
        flushSubject(slug)
        throw e
      },
    )
  }

  /** 等待某学科就绪(已加载则立即回调) */
  W.whenSubject = function (slug, fn) {
    if (loadedSubjects[slug]) { fn(); return }
    ;(subjectWaiters[slug] = subjectWaiters[slug] || []).push(fn)
  }
  W.subjectLoaded = function (slug) { return !!loadedSubjects[slug] }
  W.loadAllSubjects = function () {
    var slugs = []
    var idx = window.WGZX_SUBJECT_INDEX
    if (idx && idx.subjects) for (var i = 0; i < idx.subjects.length; i++) slugs.push(idx.subjects[i].slug)
    return Promise.all(slugs.map(function (s) { return W.loadSubject(s).catch(function () {}) }))
  }

  // ---------- 教材版本懒加载 ----------
  W.loadEditions = function () {
    if (window.WGZX_EDITIONS) return Promise.resolve()
    return loadScript('data/editions.js')
  }

  // ---------- 视图模块懒加载 ----------
  /** 视图资源组: kind → 依赖文件列表(js 按数组顺序串行加载, css 并行)。3D 库(three.min.js 约 600KB)不在此列, 由 views/lab3d.js 在 WebGL 可用时经 W.loadScript 按需加载 */
  var VIEW_ASSETS = {
    lab:  ['data/lab.js', 'js/views/lab.js', 'css/lab.css'],
    view: ['data/visuals.js', 'js/views/visual.js', 'css/visual.css'],
    mock: ['data/mock-bank.js', 'js/views/mock.js', 'css/mock.css'],
    more: ['js/views/more.js'],
    // 顺序敏感: 反应库 → 引擎 → 视图
    lab3d: ['data/lab.js', 'js/lab3d/reactions.js', 'js/lab3d/engine.js', 'js/views/lab3d.js', 'css/lab.css', 'css/lab3d.css'],
  }
  /** kind 归并(子页面复用同组资源) */
  function assetGroup(kind) {
    if (kind === 'mock-run' || kind === 'mock-report') return 'mock'
    return kind
  }
  var loadedGroups = {}

  /**
   * 加载一个视图模块的全部资源并等待就绪。
   * 约定: js 文件加载后自行注册 W.views.<kind>。
   * 返回 Promise(失败 reject, 由 app.js 显示重试界面)。
   */
  W.loadView = function (kind) {
    var group = assetGroup(kind)
    if (loadedGroups[group]) return Promise.resolve()
    var assets = VIEW_ASSETS[group]
    if (!assets) return Promise.resolve()
    var css = assets.filter(function (a) { return a.indexOf('.css') >= 0 })
    var js = assets.filter(function (a) { return a.indexOf('.css') < 0 })
    // js 串行加载(async 脚本并行注入时执行顺序不保证; 数据/引擎/视图存在依赖关系)
    var p = js.reduce(function (chain, path) {
      return chain.then(function () { return loadScript(path) })
    }, Promise.resolve())
    css.forEach(function (c) { loadCss(c) })
    return p.then(function () {
      loadedGroups[group] = true
    })
  }
  W.viewLoaded = function (kind) { return !!loadedGroups[assetGroup(kind)] }
  /** 按需加载同源脚本(供视图内延迟加载大体积资源, 如 3D 库); 已加载则直接 resolve */
  W.loadScript = loadScript
  W.loadCss = loadCss
})()
