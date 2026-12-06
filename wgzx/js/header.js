// 温故知新静态版 · 顶部导航(返回/Logo/主导航/搜索/AI/移动菜单/主题切换)
// v3: 顶栏精简为高频核心入口(首页/课本/出题/复习/实验室/错题本/统计/更多),
//     专项/看图/面试/背诵/收藏等入口移至「更多」页(#/more)——功能本身保留, 仅收起顶栏入口
;(function () {
  'use strict'

  const W = window.W

  // ---------- FuoTool 返回地址(已写入代码) ----------
  var FUOTOOL_URL = 'https://finokuo.cc.cd/'

  function goFuotool() {
    window.location.href = FUOTOOL_URL
  }

  // 顶栏精简: 只留高频核心入口, 其余(专项/看图/面试/背诵/收藏等)由「更多」页承接
  const NAV_ITEMS = [
    { key: 'home', label: '首页', icon: 'home', hash: '#/' },
    { key: 'textbook', label: '课本', icon: 'book-open', hash: '#/textbook' },
    { key: 'quiz', label: '出题', icon: 'clipboard-list', hash: '#/quiz' },
    { key: 'review', label: '复习', icon: 'layers', hash: '#/review' },
    { key: 'lab', label: '实验室', icon: 'flask', hash: '#/lab' },
    { key: 'wrongbook', label: '错题本', icon: 'book-x', hash: '#/wrongbook' },
    { key: 'stats', label: '统计', icon: 'bar-chart', hash: '#/stats' },
    // 「更多」= 全部功能页(#/more): 始终显示
    { key: 'more', label: '更多', icon: 'grid', hash: '#/more' },
  ]

  /** 桌面顶栏固定显示的常规项数, 其后追加「更多」 */
  const DESKTOP_NAV_COUNT = 7

  /** 宫格图标: core.js 图标表无 grid, 按 W.icon 同款标记内联一个 lucide layout-grid(供 more 页复用) */
  W.gridIcon = function (size) {
    const s = size || 18
    const el = document.createElement('span')
    el.className = 'ico'
    el.setAttribute('aria-hidden', 'true')
    el.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>'
    el.style.display = 'inline-flex'
    el.style.flexShrink = '0'
    return el
  }

  function navIcon(name, size) {
    return name === 'grid' ? W.gridIcon(size) : W.icon(name, size)
  }

  let searchInput = null

  function navigate(hash) {
    if (location.hash === hash) {
      W.app.render()
    } else {
      location.hash = hash
    }
  }

  function submitSearch(q) {
    q = (q || '').trim()
    if (!q) return
    navigate('#/search/' + encodeURIComponent(q))
  }

  // ---------- 主题(浅色/深色/跟随系统) ----------
  var themeMq = null
  function resolvedTheme() {
    var pref = (W.store && W.store.settings && W.store.settings.theme) || 'auto'
    if (pref === 'auto') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    }
    return pref
  }
  W.applyTheme = function () {
    document.documentElement.dataset.theme = resolvedTheme()
  }
  // 启动即应用已保存的主题(此前仅在点击切换时应用: 选了深色的用户刷新后页面回到浅色, 按钮提示却显示「深色」)
  W.applyTheme()
  function cycleTheme() {
    var pref = (W.store && W.store.settings && W.store.settings.theme) || 'auto'
    var next = pref === 'auto' ? 'light' : pref === 'light' ? 'dark' : 'auto'
    W.setSettings({ theme: next })
    W.applyTheme()
    W.toast('主题: ' + (next === 'auto' ? '跟随系统' : next === 'light' ? '浅色' : '深色'), 'success')
  }
  // 系统主题变化时(auto 模式)即时切换
  if (window.matchMedia) {
    themeMq = window.matchMedia('(prefers-color-scheme: dark)')
    var onScheme = function () {
      var pref = (W.store && W.store.settings && W.store.settings.theme) || 'auto'
      if (pref === 'auto') W.applyTheme()
    }
    if (themeMq.addEventListener) themeMq.addEventListener('change', onScheme)
    else if (themeMq.addListener) themeMq.addListener(onScheme)
  }

  // ---------- 构建与增量更新 ----------
  var built = null // { root, backBtn, navLinks[], mNavLinks[], themeBtn, menu, menuBtn }

  function buildNavLinks(useIcon) {
    return NAV_ITEMS.map(function (item) {
      const isMore = item.key === 'more'
      const children = []
      if (useIcon || isMore) children.push(navIcon(item.icon, 18))
      // 「更多」文字单独包一层: <1200px 由 CSS(.nav-link-more .nav-more-label)隐藏只留图标, aria-label 常驻
      children.push(isMore ? W.h('span', { class: 'nav-more-label' }, item.label) : document.createTextNode(item.label))
      return W.h(
        'a',
        {
          href: item.hash,
          class: isMore ? 'nav-link nav-link-more' : 'nav-link',
          'data-key': item.key,
          'aria-label': isMore ? '更多功能' : null,
          title: isMore ? '更多功能' : null,
        },
        children,
      )
    })
  }

  function buildHeader(root) {
    const view = W.app.current()

    const brand = W.h(
      'a',
      { class: 'brand', href: '#/', 'aria-label': '回到首页' },
      W.h('div', { class: 'brand-seal' }, '温'),
      W.h('div', {}, W.h('span', {}, '温故知新'), W.h('span', { class: 'brand-sub' }, '初中全科复习')),
    )

    const backBtn = W.h(
      'button',
      {
        class: 'icon-btn',
        title: '返回',
        'aria-label': '返回上一页',
        onclick: function () { W.app.back() },
      },
      W.icon('arrow-left', 19),
    )

    // 桌面导航: 前 7 项 + 「更多」(始终显示; 专项/看图/面试/背诵/收藏在「更多」页)
    const nav = W.h('nav', { class: 'nav', 'aria-label': '主导航' })
    const navLinks = buildNavLinks(false)
    navLinks.forEach(function (a, i) {
      if (i < DESKTOP_NAV_COUNT || a.dataset.key === 'more') nav.appendChild(a)
    })

    // 搜索框(桌面): 增量渲染期间 DOM 保留, 输入内容与焦点不丢
    searchInput = W.h('input', {
      type: 'search',
      placeholder: '搜索知识点…',
      'aria-label': '搜索知识点',
      onkeydown: function (e) { if (e.key === 'Enter') submitSearch(searchInput.value) },
    })
    const searchWrap = W.h(
      'div',
      { class: 'header-search desktop-only' },
      W.h('span', { class: 'search-ico' }, W.icon('search', 15)),
      searchInput,
    )

    // 主题切换
    const themeBtn = W.h(
      'button',
      { class: 'icon-btn theme-btn', title: '主题', 'aria-label': '切换浅色/深色主题', onclick: cycleTheme },
      W.icon('sun', 18),
    )

    const fuotoolBtn = W.h(
      'a',
      {
        class: 'btn btn-outline btn-sm fuotool-btn',
        title: '返回 FuoTool',
        'aria-label': '返回 FuoTool 主页',
        href: FUOTOOL_URL,
      },
      W.icon('external-link', 15),
      W.h('span', {}, 'FuoTool'),
    )
    fuotoolBtn.style.height = '36px'

    const aiBtn = W.h(
      'button',
      {
        class: 'btn btn-primary btn-sm',
        onclick: function () { W.ai.openPanel() },
        title: '小知 AI 助手',
      },
      W.icon('sparkles', 15),
      W.h('span', { class: 'ai-btn-label' }, 'AI 助手'),
    )
    aiBtn.style.height = '36px'

    // 移动菜单按钮(开合动画见 css .mobile-menu / .menu-toggle)
    const menu = W.h('div', { class: 'mobile-menu' })
    const menuInner = W.h('div', { class: 'mobile-menu-inner' })
    menu.appendChild(menuInner)

    function closeMenu() {
      menu.classList.remove('open')
      menuBtn.classList.remove('open')
      menuBtn.setAttribute('aria-label', '打开菜单')
      menuBtn.setAttribute('aria-expanded', 'false')
    }
    const menuBtn = W.h(
      'button',
      {
        class: 'icon-btn menu-toggle',
        title: '菜单',
        'aria-label': '打开菜单',
        'aria-expanded': 'false',
        onclick: function () {
          const open = menu.classList.toggle('open')
          menuBtn.classList.toggle('open', open)
          menuBtn.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单')
          menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false')
        },
      },
      W.icon('menu', 20),
    )

    // 移动菜单
    const mSearch = W.h(
      'div',
      { class: 'header-search' },
      W.h('span', { class: 'search-ico' }, W.icon('search', 15)),
      W.h('input', {
        type: 'search',
        placeholder: '搜索知识点…',
        'aria-label': '搜索知识点',
        onkeydown: function (e) {
          if (e.key === 'Enter') {
            submitSearch(e.target.value)
            closeMenu()
          }
        },
      }),
    )
    const mNav = W.h('nav', { 'aria-label': '移动端导航' })
    const mNavLinks = buildNavLinks(true)
    for (const a of mNavLinks) {
      a.className = 'mobile-nav-item nav-link-plain'
      a.addEventListener('click', closeMenu)
      mNav.appendChild(a)
    }
    const mExit = W.h(
      'button',
      {
        class: 'mobile-exit',
        onclick: function () { closeMenu(); goFuotool() },
      },
      W.icon('external-link', 16),
      '返回 FuoTool',
    )
    menuInner.appendChild(mSearch)
    menuInner.appendChild(mExit)
    menuInner.appendChild(mNav)

    const inner = W.h(
      'div',
      { class: 'header-inner' },
      W.h('div', { class: 'header-side' }, backBtn, brand),
      W.h('div', { class: 'header-side right' }, nav, searchWrap, fuotoolBtn, themeBtn, aiBtn, menuBtn),
    )

    root.appendChild(inner)
    root.appendChild(menu)

    return {
      root: root,
      backBtn: backBtn,
      navLinks: navLinks,
      mNavLinks: mNavLinks,
      themeBtn: themeBtn,
    }
  }

  /** 增量更新: 不重建 DOM, 只刷新 active/back/主题态 */
  function updateHeader(b, view) {
    b.backBtn.disabled = W.app.stackDepth() > 0 ? null : true
    for (const a of b.navLinks) a.classList.toggle('active', W.app.matchesNav(view, a.dataset.key))
    for (const a of b.mNavLinks) a.classList.toggle('active', W.app.matchesNav(view, a.dataset.key))

    var pref = (W.store && W.store.settings && W.store.settings.theme) || 'auto'
    var resolved = resolvedTheme()
    var ico = resolved === 'dark' ? 'moon' : 'sun'
    b.themeBtn.innerHTML = ''
    b.themeBtn.appendChild(W.icon(ico, 18))
    b.themeBtn.title = '主题: ' + (pref === 'auto' ? '跟随系统(' + (resolved === 'dark' ? '深色' : '浅色') + ')' : pref === 'light' ? '浅色' : '深色') + ', 点击切换'
  }

  W.renderHeader = function () {
    const root = document.getElementById('site-header')
    if (!root) return
    const view = W.app.current()

    // 增量渲染: 结构已建且未被打断 → 只刷新状态(搜索框内容/焦点/菜单开合全部保留)
    if (built && built.root === root && root.childElementCount > 0) {
      updateHeader(built, view)
      return
    }
    root.innerHTML = ''
    built = buildHeader(root)
    updateHeader(built, view)
  }
})()
