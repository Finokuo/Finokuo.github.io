// 温故知新静态版 · Hash 路由与应用启动
;(function () {
  'use strict'

  const W = window.W

  const app = (W.app = {
    depth: 0, // 离开首页的层级(返回按钮态)
    stack: [], // 会话内导航栈(hash 序列; 后退检测 + 返回按钮真实性)
    current: function () { return this._view || { kind: 'home' } },
  })

  W.views = W.views || {}

  // 页面标题: 未匹配时视图可自行设置 document.title, render 末尾兜底
  const TITLE_MAP = {
    home: '温故而知新 · 初中全科复习',
    subject: '课本 · 温故知新',
    chapter: '课本 · 温故知新',
    kp: '知识点 · 温故知新',
    search: '搜索 · 温故知新',
    textbook: '按课本浏览 · 温故知新',
    quiz: '智能出题 · 温故知新',
    review: '闪卡复习 · 温故知新',
    wrongbook: '错题本 · 温故知新',
    stats: '学习统计 · 温故知新',
    paper: '组卷打印 · 温故知新',
    recite: '背诵打卡 · 温故知新',
    favorites: '我的收藏 · 温故知新',
    special: '专项突破 · 温故知新',
    lab: '虚拟实验室 · 温故知新',
    view: '看图理解 · 温故知新',
    mock: '模拟面试 · 温故知新',
    'mock-run': '模拟面试 · 温故知新',
    'mock-report': '面试报告 · 温故知新',
    more: '全部功能 · 温故知新',
    lab3d: '3D 实验台 · 温故知新',
    notfound: '页面不存在 · 温故知新',
  }

  // 按需加载的视图模块(kind → loader.js 的 VIEW_ASSETS 组)
  const DYNAMIC_KINDS = ['lab', 'view', 'mock', 'mock-run', 'mock-report', 'more', 'lab3d']

  // ---------- hash 解析 ----------
  // #/                          → home
  // #/s/<slug>                  → subject
  // #/c/<uid>                   → chapter
  // #/k/<uid>                   → kp
  // #/search/<q>                → search
  // #/lab[/<expId>]             → lab(虚拟实验室)
  // #/view[/<visId>]            → view(看图理解)
  // #/mock | #/mock/run/<setId> | #/mock/report/<rid> → mock 系列
  // #/<view>                    → review/quiz/wrongbook/stats/paper/recite/textbook/favorites/special
  // 其余                        → notfound(不再静默回首页)
  app.parse = function (hash) {
    const h = (hash || location.hash || '#/').replace(/^#\/?/, '')
    if (!h) return { kind: 'home' }
    const seg = h.split('/')
    switch (seg[0]) {
      case 's': return { kind: 'subject', slug: decodeURIComponent(seg[1] || '') }
      case 'c': return { kind: 'chapter', uid: decodeURIComponent(seg[1] || '') }
      case 'k': return { kind: 'kp', uid: decodeURIComponent(seg[1] || '') }
      case 'search': return { kind: 'search', q: decodeURIComponent(seg.slice(1).join('/') || '') }
      case 'lab': return { kind: 'lab', id: seg[1] ? decodeURIComponent(seg[1]) : '' }
      case 'lab3d': return { kind: 'lab3d', id: seg[1] ? decodeURIComponent(seg[1]) : '' }
      case 'view': return { kind: 'view', id: seg[1] ? decodeURIComponent(seg[1]) : '' }
      case 'mock':
        if (seg[1] === 'run') return { kind: 'mock-run', setId: decodeURIComponent(seg[2] || '') }
        if (seg[1] === 'report') return { kind: 'mock-report', id: decodeURIComponent(seg[2] || '') }
        return { kind: 'mock' }
      case 'review': case 'quiz': case 'wrongbook': case 'stats':
      case 'paper': case 'recite': case 'textbook': case 'favorites': case 'special': case 'more':
        return { kind: seg[0] }
      default: return { kind: 'notfound', path: h }
    }
  }

  app.hashFor = function (kind, params) {
    params = params || {}
    switch (kind) {
      case 'home': return '#/'
      case 'subject': return '#/s/' + encodeURIComponent(params.slug || '')
      case 'chapter': return '#/c/' + encodeURIComponent(params.uid || '')
      case 'kp': return '#/k/' + encodeURIComponent(params.uid || '')
      case 'search': return '#/search/' + encodeURIComponent(params.q || '')
      case 'lab': return params.id ? '#/lab/' + encodeURIComponent(params.id) : '#/lab'
      case 'lab3d': return params.id ? '#/lab3d/' + encodeURIComponent(params.id) : '#/lab3d'
      case 'view': return params.id ? '#/view/' + encodeURIComponent(params.id) : '#/view'
      case 'mock-run': return '#/mock/run/' + encodeURIComponent(params.setId || '')
      case 'mock-report': return '#/mock/report/' + encodeURIComponent(params.id || '')
      default: return '#/' + kind
    }
  }

  /** 编程式导航: W.go('kp', {uid}) / W.go('home') */
  W.go = function (kind, params) {
    const hash = app.hashFor(kind, params)
    if (location.hash === hash) app.render()
    else location.hash = hash
  }

  // ---------- 会话内导航栈 ----------
  /** hash 变化时维护栈: 前进 push / 站内后退 pop(新 hash 与倒数第二条一致) */
  function pushStack(hash) {
    if (app.stack.length >= 2 && app.stack[app.stack.length - 2].hash === hash) {
      app.stack.pop()
      return
    }
    const top = app.stack[app.stack.length - 1]
    if (top && top.hash === hash) return
    app.stack.push({ hash: hash })
    if (app.stack.length > 60) app.stack.shift()
  }
  /** 是否有站内可返回的层级(刷新后清零, 与浏览器历史无关, 真实反映站内栈) */
  app.stackDepth = function () { return Math.max(0, app.stack.length - 1) }

  /** 顶部返回按钮: 有站内层级则回退, 否则回首页 */
  app.back = function () {
    if (app.stackDepth() > 0 && history.length > 1) {
      history.back()
      // 兜底: 400ms 内未发生 hash 变化则回首页(浏览器历史耗尽/外链进入)
      const before = location.hash
      const timer = setTimeout(function () {
        if (location.hash === before) location.hash = '#/'
      }, 400)
      const clear = function () { clearTimeout(timer); window.removeEventListener('hashchange', clear) }
      window.addEventListener('hashchange', clear)
    } else {
      location.hash = '#/'
    }
  }

  app.matchesNav = function (view, key) {
    if (!view) return key === 'home'
    if (key === 'home') return view.kind === 'home' || view.kind === 'subject' || view.kind === 'chapter' || view.kind === 'kp' || view.kind === 'search'
    if (key === 'mock') return view.kind === 'mock' || view.kind === 'mock-run' || view.kind === 'mock-report'
    return view.kind === key
  }

  // ---------- 渲染 ----------
  let cleanups = []
  let renderSeq = 0 // 动态加载竞态: 只认最新一次 render

  function showModuleSkeleton(rootEl, view) {
    const kindLabel = { lab: '实验室数据', view: '交互视图', mock: '面试题库' }[view.kind] || '模块'
    const box = W.h('div', { class: 'col mt-3', style: { gap: '12px' } })
    for (let i = 0; i < 4; i++) {
      box.appendChild(
        W.h('div', { class: 'skeleton', style: { height: i === 0 ? '120px' : '56px', opacity: String(1 - i * 0.15) } }),
      )
    }
    rootEl.appendChild(W.h('div', { class: 'muted small mt-2', 'aria-live': 'polite' }, '正在加载' + kindLabel + '…'))
    rootEl.appendChild(box)
  }

  function showModuleError(rootEl, view) {
    rootEl.innerHTML = ''
    rootEl.appendChild(
      W.ui.emptyState(
        'alert',
        '模块加载失败',
        '网络异常或资源缺失。请检查网络后重试。',
        W.ui.btn('重试', { variant: 'primary', icon: 'refresh', onClick: function () { app.render() } }),
      ),
    )
  }

  app.render = function () {
    const main = document.getElementById('main')
    const view = app.parse()
    app._view = view
    const seq = ++renderSeq

    // 清理上一视图的订阅
    for (const fn of cleanups) { try { fn() } catch (e) { /* ignore */ } }
    cleanups = []

    // 导航栈 + 首页层级
    pushStack(location.hash)
    app.depth = view.kind === 'home' ? 0 : Math.max(1, app.stackDepth())
    if (view.kind === 'home') app.depth = 0

    // 清空并挂载
    main.innerHTML = ''
    const rootEl = W.ui.viewRoot()
    main.appendChild(rootEl)

    const titleBefore = document.title
    const ctx = {
      addCleanup: function (fn) { cleanups.push(fn) },
    }

    const renderer = W.views[view.kind]
    try {
      if (renderer) {
        renderer(rootEl, view, ctx)
      } else if (DYNAMIC_KINDS.indexOf(view.kind) >= 0) {
        // 新模块按路由动态加载: 骨架 → 加载完成重渲染 → 竞态只认最新
        showModuleSkeleton(rootEl, view)
        W.loadView(view.kind)
          .then(function () { if (seq === renderSeq) app.render() })
          .catch(function (e) {
            console.warn('模块加载失败:', view.kind, e)
            if (seq === renderSeq) showModuleError(rootEl, view)
          })
      } else {
        rootEl.appendChild(
          W.ui.emptyState(
            'search',
            '页面不存在',
            '地址「#/' + W.esc(view.path || '') + '」没有对应的页面。可能链接过期或输入有误。',
            W.ui.btn('回首页', { variant: 'primary', icon: 'home', onClick: function () { W.go('home') } }),
          ),
        )
      }
    } catch (e) {
      console.error('view render error:', e)
      rootEl.innerHTML = ''
      rootEl.appendChild(W.ui.errorCard('页面渲染出错: ' + (e && e.message ? e.message : e)))
    }

    // 卡片逐行入场: 同步渲染的卡片立即排布; 之后 2.5s 内异步出现的卡片区(懒加载模块/异步数据)出现即入场
    if (W.ui.staggerCards) {
      try {
        W.ui.staggerCards(rootEl)
        const stopWatch = W.ui.watchStagger(rootEl)
        ctx.addCleanup(stopWatch)
      } catch (e) { /* 入场动效失败不影响内容展示 */ }
    }

    // 同步标题(视图自行设置的优先)
    if (document.title === titleBefore) {
      document.title = TITLE_MAP[view.kind] || '温故知新'
    }

    // 更新头部/底部 + 回到顶部
    W.renderHeader()
    window.scrollTo({ top: 0 })
  }

  // ---------- 启动 ----------
  function boot() {
    // 数据层最小集: 全量数据(旧版)或学科索引(v2 懒加载版)至少其一存在
    var hasFull = !!(window.WGZX_DATA && WGZX_DATA.subjects && WGZX_DATA.subjects.length)
    var idx = window.WGZX_SUBJECT_INDEX
    var hasIndex = !!(idx && idx.subjects && idx.subjects.length)
    if (!hasFull && !hasIndex) {
      document.getElementById('main').innerHTML =
        '<div class="error-card" style="margin-top:20px">' + W.iconSvg('alert', 18) + '<div>数据加载失败: 未找到学科数据(data/*.js)。请确认解压时保留了完整目录结构。</div></div>'
      return
    }

    // 清理旧版残留: GLM4 直连探测缓存(v2 已删除前端直连, 该键不再使用)
    try { localStorage.removeItem('wgzx-ai-glm4-probe-v1') } catch (e) { /* ignore */ }

    // 真离线: 注册静态版 SW(https/http 同源; file:// 自动跳过)
    if (W.registerSW) W.registerSW()

    // 深链兼容: 旧版 PWA 快捷方式 ?view=quiz → hash 路由
    const q = new URLSearchParams(location.search).get('view')
    if (q && ['review', 'quiz', 'wrongbook', 'stats', 'paper', 'recite', 'textbook', 'favorites', 'special', 'lab', 'view', 'mock', 'more', 'lab3d'].indexOf(q) >= 0) {
      location.replace(location.pathname + '#/' + q)
    }

    W.startTimeTracker()
    W.ai.initPanel()
    W.renderFooter()

    window.addEventListener('hashchange', app.render)
    app.render()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot)
  } else {
    boot()
  }
})()
