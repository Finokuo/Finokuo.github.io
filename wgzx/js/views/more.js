// 温故知新静态版 · 全部功能页(#/more): 顶栏放不下的入口都在这里
// 四组宫格(复用 .feature-grid / .card.card-hover.feature-card): 学与记 / 练与测 / 实验与探究 / AI 助手
// 路由项渲染为 <a href="#/xxx">(可中键/新标签打开, Tab/Enter 自然可达); 动作项(打开 AI 面板等)为 <button>
;(function () {
  'use strict'

  const W = window.W
  if (!W.views) W.views = {}

  var SITE = window.WGZX_SITE_CONFIG || {}
  var FEATURES = SITE.features || {}

  /** 功能开关: site-config.features.<key> === false → 该项「即将上线」禁用态 */
  function featOn(key) {
    return !key || FEATURES[key] !== false
  }

  /** 图标底色: 全部走主题变量, 暗色模式自动适配 */
  var TINT = {
    primary: { background: 'var(--primary-soft)', color: 'var(--primary)' },
    success: { background: 'var(--success-soft)', color: 'var(--success)' },
    warning: { background: 'var(--warning-soft)', color: 'var(--warning)' },
    danger: { background: 'var(--danger-soft)', color: 'var(--danger)' },
    info: { background: 'var(--info-soft)', color: 'var(--info)' },
    neutral: { background: 'var(--muted)', color: 'var(--muted-fg)' },
  }
  // 卡片以 <a>/<button> 渲染时覆盖其默认样式, 与普通 .card 视觉一致
  var LINK_STYLE = { color: 'inherit', textDecoration: 'none' }
  var BTN_STYLE = { color: 'inherit', font: 'inherit', textAlign: 'left', appearance: 'none' }

  /** 页首标题(与 study.js 的 pageHead 同款排法) */
  function pageHead(title, sub) {
    return W.h(
      'div',
      { style: { marginBottom: '16px' } },
      W.h('h1', { class: 'section-title', style: { fontSize: '22px', margin: '0' } }, W.gridIcon ? W.gridIcon(20) : W.icon('menu', 20), title),
      sub ? W.h('p', { class: 'muted', style: { fontSize: '13.5px', marginTop: '5px', marginBottom: '0' } }, sub) : null,
    )
  }

  // ---------- 动作型入口(非路由) ----------
  /** 打开小知 AI 面板: 优先公开方法 W.ai.openPanel(ai.js); 兜底点击 #ai-root 内已有浮动按钮 */
  function openAiPanel() {
    if (W.ai && typeof W.ai.openPanel === 'function') {
      W.ai.openPanel()
      return
    }
    var fab = document.querySelector('#ai-root .ai-fab')
    if (fab) fab.click()
    else W.toast('AI 助手暂不可用', 'error')
  }

  function openAiSettings() {
    if (W.ai && typeof W.ai.openSettings === 'function') W.ai.openSettings()
    else openAiPanel()
  }

  /** 知识诊断: W.diag 可用则直接开始; 否则回首页并提示 */
  function startDiag() {
    if (W.diag && typeof W.diag.start === 'function') {
      W.diag.start()
      return
    }
    W.go('home')
    W.toast('首页可开始 10 题摸底', 'info')
  }

  // ---------- 动态计数(与首页/各页同一套选择器) ----------
  function dueCount() {
    return W.selectDueUids(W.store.srs).length
  }
  function favCount() {
    return Object.keys(W.store.favorites).length
  }
  function pendingWrongCount() {
    return W.selectPendingWrong().length
  }

  // ---------- 功能卡 ----------
  /**
   * item: { kind | onClick, icon, tint, title, desc, badge?, badgeVariant?, feature? }
   * - 路由项 → <a href="#/xxx">; 动作项(onClick) → <button type="button">
   * - feature 关闭(site-config.features 为 false) → 不可点 <div aria-disabled="true"> + 「即将上线」徽章
   */
  function featureCard(item) {
    var disabled = !featOn(item.feature)
    var badgeText = disabled ? '即将上线' : item.badge
    var badgeEl = badgeText ? W.ui.badge(badgeText, disabled ? 'badge-soft' : item.badgeVariant) : null
    var tint = disabled ? TINT.neutral : TINT[item.tint] || TINT.primary
    // 完整可访问名称: 标题 + 徽章/计数 + 一句话说明
    var ariaLabel = [item.title, badgeText, item.desc].filter(Boolean).join('，')

    var kids = [
      W.h(
        'div',
        { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' } },
        W.h('div', { class: 'ico-wrap', style: tint }, W.icon(item.icon, 19)),
        badgeEl,
      ),
      W.h('h3', {}, item.title),
      W.h('p', {}, item.desc),
    ]

    if (disabled) {
      return W.h('div', { class: 'card feature-card', 'aria-disabled': 'true', 'aria-label': ariaLabel, style: { opacity: '0.6', cursor: 'default' } }, kids)
    }
    if (item.onClick) {
      return W.h('button', { type: 'button', class: 'card card-hover feature-card', onclick: item.onClick, 'aria-label': ariaLabel, style: BTN_STYLE }, kids)
    }
    return W.h('a', { href: W.app.hashFor(item.kind), class: 'card card-hover feature-card', 'aria-label': ariaLabel, style: LINK_STYLE }, kids)
  }

  // ---------- 分组定义(kind 均为 app.js 已注册路由) ----------
  function groups() {
    var fav = favCount()
    var pending = pendingWrongCount()
    return [
      {
        icon: 'book-open',
        title: '学与记',
        hint: '把知识装进脑子',
        items: [
          { kind: 'textbook', icon: 'book-open', tint: 'primary', title: '课本浏览', desc: '按学科 → 册 → 章节逐层浏览, 每个知识点配精讲与例题' },
          { kind: 'recite', icon: 'book-open-check', tint: 'success', title: '背诵打卡', desc: '古诗文 + 历史脉络 + 生物要点, 朗读、挖空自测、打卡' },
          { kind: 'special', icon: 'target', tint: 'warning', title: '专项突破', desc: '新中考政策 · 理化实验操作 · 道法开卷速查 · 体育' },
          { kind: 'favorites', icon: 'heart', tint: 'danger', title: '我的收藏', desc: '知识点页点 ♥ 收藏, 重要内容随时回看', badge: fav > 0 ? '已收藏 ' + fav : '', badgeVariant: 'badge-primary' },
        ],
      },
      {
        icon: 'clipboard-list',
        title: '练与测',
        hint: '用题目检验记忆',
        items: [
          { kind: 'quiz', icon: 'sparkles', tint: 'primary', title: 'AI 出题', desc: '按学科、范围、难度定制自测题, 答错自动进错题本' },
          { kind: 'review', icon: 'layers', tint: 'info', title: '闪卡复习', desc: '间隔重复 + 主动回忆, 自评驱动复习计划', badge: '今日到期 ' + dueCount() + ' 张', badgeVariant: 'badge-info' },
          { kind: 'paper', icon: 'printer', tint: 'neutral', title: '组卷打印', desc: '自定义题型组合与题量, 一键打印纸质试卷' },
          { kind: 'wrongbook', icon: 'book-x', tint: 'danger', title: '错题本', desc: '自动收录错题, 五轮巩固 + 同类题 / 变式题', badge: pending > 0 ? '待攻克 ' + pending : '全部攻克', badgeVariant: pending > 0 ? 'badge-danger' : 'badge-success' },
          { kind: 'stats', icon: 'bar-chart', tint: 'info', title: '学习统计', desc: '学习时长热力图、各科进度、考试倒计时' },
          { onClick: startDiag, icon: 'brain', tint: 'warning', title: '知识诊断', desc: '10 题快速摸底, 定位薄弱知识点', badge: '新', badgeVariant: 'badge-danger' },
        ],
      },
      {
        icon: 'flask',
        title: '实验与探究',
        hint: '看见原理',
        items: [
          { kind: 'lab', feature: 'lab', icon: 'flask', tint: 'warning', title: '虚拟实验室', desc: '理化生 12 个实验: 摆器材 → 分步操作 → 看现象 → 出报告, 按步骤评分' },
          { kind: 'lab3d', feature: 'lab3d', icon: 'atom', tint: 'info', title: '3D 实验台', desc: '三维视角搭器材做实验; WebGL 不可用时自动回退 2D 实验室', badge: '新', badgeVariant: 'badge-danger' },
          { kind: 'view', feature: 'view', icon: 'eye', tint: 'success', title: '看图理解', desc: '分子 / 细胞 / 光路 / 地球运动, 15 个可调参数的交互动画' },
          { kind: 'mock', feature: 'mock', icon: 'message', tint: 'primary', title: '模拟面试', desc: '道法说理 / 实验口述 / 英语问答, 逐题作答 AI 评分' },
        ],
      },
      {
        icon: 'sparkles',
        title: 'AI 助手',
        hint: '小知随时在线',
        items: [
          { onClick: openAiPanel, icon: 'sparkles', tint: 'primary', title: 'AI 答疑 / 找错因', desc: '随时向小知提问; 练习做错时一键分析错在哪一步、怎么避免' },
          { onClick: openAiSettings, icon: 'settings', tint: 'neutral', title: 'AI 服务设置', desc: '站点内置后端或自定义 OpenAI 兼容端点, 配置只保存在本机' },
        ],
      },
    ]
  }

  function groupSection(g) {
    return W.h(
      'section',
      { class: 'more-group', 'aria-label': g.title },
      W.ui.sectionTitle(g.icon, g.title, W.h('span', { class: 'muted small' }, g.hint)),
      W.h('div', { class: 'feature-grid' }, g.items.map(featureCard)),
    )
  }

  // ---------- 视图 ----------
  W.views.more = function (rootEl, view, ctx) {
    rootEl.appendChild(pageHead('全部功能', '顶栏放不下的，都在这里'))
    var page = W.h('div', { class: 'more-page' })
    groups().forEach(function (g) {
      page.appendChild(groupSection(g))
    })
    rootEl.appendChild(page)

    var version = SITE.version || W.VERSION
    rootEl.appendChild(
      W.h(
        'p',
        { class: 'muted small', style: { marginTop: '28px', textAlign: 'center' } },
        W.icon('check-circle', 14),
        ' 温故知新 ' + version + ' · 离线可用 · 进度保存在本机',
      ),
    )
  }
})()
