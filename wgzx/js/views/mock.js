// 模拟面试 · 视图层: 场景选择(W.views.mock) / 作答(W.views['mock-run']) / 报告(W.views['mock-report'])
// ------------------------------------------------------------------
// 设计核心: 题目与评分点预置本地(data/mock-bank.js, 零 AI 消耗); 学生作答全程本地;
// 交卷后仅一次 POST /api/ai/mock-grade; AI 不可用(429/网络/超时/格式异常)→本地自评兜底。
// 语音输入仅调用本机 SpeechRecognition 转文字, 不上传不留存。
;(function () {
  'use strict'

  var W = window.W
  if (!W.views) W.views = {}

  var HOME_TITLE = '温故知新 · 初中全科复习'
  var STORE_KEY = 'wengu-progress-v1'

  // 会话级人设记忆(默认「标准」, 场景选择页点击人设卡后更新; 深链直入作答页时按默认人设)
  var chosenPersona = 'standard'

  // ==================== 题库访问 ====================

  function bank() { return window.WGZX_MOCK || null }

  function findSet(setId) {
    var b = bank()
    if (!b || !setId) return null
    var scenes = b.scenes || []
    for (var i = 0; i < scenes.length; i++) {
      var sets = scenes[i].sets || []
      for (var j = 0; j < sets.length; j++) {
        if (sets[j].id === setId) return { scene: scenes[i], set: sets[j] }
      }
    }
    return null
  }

  function personaById(id) {
    var b = bank()
    if (b && b.personas && b.personas[id]) return b.personas[id]
    return { id: 'standard', name: '标准', strictness: 0.8, desc: '按中考标准给分' }
  }

  /** strictness → 3/4/5 格(0.6→3, 0.8→4, 0.95→5) */
  function personaBlocks(p) {
    return Math.max(1, Math.min(5, Math.round((p.strictness || 0.8) / 0.2)))
  }

  function levelBadgeCls(level) { return level === '进阶' ? 'badge-warning' : 'badge-success' }

  function countAnswer(text, scene) {
    var t = String(text == null ? '' : text).trim()
    if (!t) return 0
    if (scene && scene.id === 'mock-eng') return t.split(/\s+/).filter(Boolean).length
    return t.replace(/\s+/g, '').length
  }

  function unitName(scene) { return scene && scene.id === 'mock-eng' ? '词' : '字' }

  function questionMap(set) {
    var m = {}
    var qs = (set && set.questions) || []
    for (var i = 0; i < qs.length; i++) m[qs[i].id] = qs[i]
    return m
  }

  // ==================== 报告存取(优先公共契约, 缺失时本地兜底) ====================

  /** 首屏冷读: 公共层未实现 W.saveMockReport 时, 自己从 localStorage 恢复报告索引 */
  function ensureReportsLoaded() {
    var st = W.store
    if (!st) return
    if (st.mockReports && Object.keys(st.mockReports).length) return
    try {
      var raw = localStorage.getItem(STORE_KEY)
      if (!raw) return
      var box = JSON.parse(raw)
      var mr = box && box.state && box.state.mockReports
      if (mr && typeof mr === 'object') st.mockReports = mr
    } catch (e) { /* 损坏时静默忽略 */ }
  }

  function ridOf(src) {
    var h = 0x811c9dc5
    for (var i = 0; i < src.length; i++) {
      h ^= src.charCodeAt(i)
      h = Math.imul(h, 0x01000193) >>> 0
    }
    return 'mr-' + h.toString(16).padStart(8, '0')
  }

  /** 保存一场面试报告 → rid(优先 W.saveMockReport 契约; 未注册时走本地等价实现) */
  function saveReport(payload) {
    var at = payload.createdAt || Date.now()
    if (typeof W.saveMockReport === 'function') {
      try {
        var rid0 = W.saveMockReport({ sceneId: payload.sceneId, setId: payload.setId, persona: payload.persona, answers: payload.answers, report: payload.report })
        if (rid0) return rid0
      } catch (e) { /* 契约层异常时退回本地实现 */ }
    }
    var st = W.store
    if (!st.mockReports) st.mockReports = {}
    var rid = ridOf(payload.sceneId + '|' + payload.setId + '|' + payload.persona + '|' + at)
    var base = rid
    var n = 1
    while (st.mockReports[rid]) rid = base + '-' + (n++)
    st.mockReports[rid] = {
      sceneId: payload.sceneId,
      setId: payload.setId,
      persona: payload.persona,
      answers: payload.answers,
      report: payload.report,
      createdAt: at,
    }
    // 双写 localStorage(保持 wengu-progress-v1 的 zustand persist 形状)
    try {
      var raw = localStorage.getItem(STORE_KEY)
      var box = raw ? JSON.parse(raw) : null
      if (!box || typeof box !== 'object') box = { state: {}, version: 0 }
      if (!box.state || typeof box.state !== 'object') box.state = {}
      box.state.mockReports = st.mockReports
      localStorage.setItem(STORE_KEY, JSON.stringify(box))
    } catch (e) { /* 存储满时忽略 */ }
    return rid
  }

  function allReports() {
    ensureReportsLoaded()
    var mr = (W.store && W.store.mockReports) || {}
    var out = []
    for (var k in mr) {
      var r = mr[k]
      if (r && r.report) out.push({ rid: k, sceneId: r.sceneId, setId: r.setId, persona: r.persona, answers: r.answers, report: r.report, createdAt: r.createdAt || 0 })
    }
    out.sort(function (a, b) { return b.createdAt - a.createdAt })
    return out
  }

  // ==================== 小工具 ====================

  function unknownView(icon, title, hint) {
    return W.ui.emptyState(icon, title, hint, W.ui.btn('返回模拟面试', { variant: 'primary', onClick: function () { W.go('mock') } }))
  }

  function fmtSecs(s) {
    var m = Math.floor(s / 60)
    var ss = s % 60
    return String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0')
  }

  function spinner(size) {
    var el = W.icon('loader', size || 18)
    el.style.animation = 'mkSpin 0.9s linear infinite'
    return el
  }

  function scoreColor(total, max) {
    var pct = max ? (total / max) * 100 : 0
    if (pct >= 80) return 'var(--success)'
    if (pct >= 60) return 'var(--warning)'
    return 'var(--danger)'
  }

  function kpTitle(uid) {
    try {
      if (W.data && W.data.getKP) {
        var c = W.data.getKP(uid)
        if (c && c.kp) return c.kp.title
      }
    } catch (e) { /* ignore */ }
    return ''
  }

  /** 漏答要点 → 闪卡背面: 同题要点框架 + 关联知识点名 */
  function flashBackFor(q, set) {
    var parts = []
    if (q && q.points && q.points.length) parts.push('同题要点框架: ' + q.points.join('；'))
    var names = []
    var kps = (set && set.kpIds) || []
    for (var i = 0; i < kps.length; i++) {
      var t = kpTitle(kps[i])
      if (t) names.push('《' + t + '》')
    }
    if (names.length) parts.push('关联知识点: ' + names.join('、'))
    if (!parts.length) parts.push('对照评分点重说一遍, 补上细节与例子。')
    return parts.join('。')
  }

  function addFlashcardSafe(opts) {
    if (typeof W.addFlashcard === 'function') {
      try { W.addFlashcard(opts); return true } catch (e) { return false }
    }
    return false
  }

  // ==================================================================
  // 视图 1: #/mock 场景选择 + 历史报告
  // ==================================================================
  W.views.mock = function (rootEl, view, ctx) {
    document.title = '模拟面试 · 温故知新'
    ctx.addCleanup(function () { document.title = HOME_TITLE })

    var b = bank()
    if (!b || !b.scenes || !b.scenes.length) {
      rootEl.appendChild(unknownView('alert', '题库未加载', 'mock-bank.js 未加载或格式异常, 请刷新页面重试。'))
      return
    }

    var activeSceneId = null // 当前展开的场景
    var selSetId = null // 已选套题

    var container = W.h('div', {})
    rootEl.appendChild(container)

    function render() {
      container.innerHTML = ''

      // ---- 页头 + 说明卡 ----
      container.appendChild(W.h('h1', { class: 'section-title', style: { fontSize: '22px', margin: '0 0 12px' } }, W.icon('graduation', 20), '模拟面试'))
      container.appendChild(
        W.ui.card(
          W.h('h3', { style: { fontSize: '15.5px', marginBottom: '6px' } }, '什么是模拟面试?'),
          W.h('p', { class: 'muted', style: { fontSize: '13.5px', lineHeight: '1.8', marginBottom: '10px' } },
            '面向深圳中考口头表达的实战训练: 道法情境说理、实验步骤口述、英语自我介绍与问答、综合自述 1 分钟。像真实面试一样逐题作答、接受追问, 交卷后获得逐题评分、漏答要点与改写建议。'),
          W.h('div', { class: 'row-wrap', style: { gap: '6px' } },
            W.ui.badge('题目预置本地', 'badge-success'),
            W.ui.badge('交卷仅一次 AI 评分', 'badge-primary'),
            W.ui.badge('AI 不可用自动转自评', 'badge-info'),
            W.ui.badge('语音仅本机转文字, 不上传不保存', 'badge-soft'),
          ),
          { __cls: 'card-pad-sm' },
        ),
      )

      // ---- 场景卡 ----
      container.appendChild(W.ui.sectionTitle('target', '选择场景'))
      var grid = W.h('div', { class: 'mk-grid' })
      for (var i = 0; i < b.scenes.length; i++) {
        grid.appendChild(sceneCard(b.scenes[i]))
      }
      container.appendChild(grid)

      // ---- 展开面板: 难度/套题 + 人设 + 开始 ----
      if (activeSceneId) {
        var sc = null
        for (var k = 0; k < b.scenes.length; k++) if (b.scenes[k].id === activeSceneId) sc = b.scenes[k]
        if (sc) container.appendChild(scenePanel(sc))
      }

      // ---- 历史报告 ----
      container.appendChild(W.ui.sectionTitle('history', '历史报告'))
      container.appendChild(historySection())
    }

    function sceneCard(sc) {
      var qTotal = 0
      for (var i = 0; i < sc.sets.length; i++) qTotal += (sc.sets[i].questions || []).length
      var active = sc.id === activeSceneId
      var btn = W.h(
        'button',
        {
          class: W.cls('mk-scene-card', active && 'on'),
          type: 'button',
          'aria-pressed': active ? 'true' : 'false',
          'aria-expanded': active ? 'true' : 'false',
          onclick: function () {
            if (activeSceneId === sc.id) { activeSceneId = null; selSetId = null }
            else { activeSceneId = sc.id; selSetId = null }
            render()
          },
        },
        W.h('div', { class: 'mk-scene-ico' }, W.icon(sc.icon || 'message', 22)),
        W.h('div', { class: 'flex-1' },
          W.h('h3', {}, sc.name),
          W.h('p', { class: 'mk-scene-desc' }, sc.desc),
          W.h('div', { class: 'meta-row', style: { marginTop: '8px' } },
            sc.sets.length + ' 套 · ' + qTotal + ' 题 · 每套约 8—10 分钟'),
        ),
        W.icon(active ? 'chevron-down' : 'chevron-right', 16),
      )
      return btn
    }

    function scenePanel(sc) {
      var panel = W.h('div', { class: 'card mk-panel' })

      // 难度 × 套题
      var levels = sc.levels || {}
      var levelNames = Object.keys(levels)
      for (var li = 0; li < levelNames.length; li++) {
        var lv = levelNames[li]
        var setIds = levels[lv] || []
        var row = W.h('div', { class: 'mk-level-row' })
        row.appendChild(W.h('div', { class: 'mk-level-head' }, W.ui.badge(lv, levelBadgeCls(lv))))
        var setGrid = W.h('div', { class: 'mk-set-grid' })
        for (var si = 0; si < setIds.length; si++) {
          var sid = setIds[si]
          var st = null
          for (var j = 0; j < sc.sets.length; j++) if (sc.sets[j].id === sid) st = sc.sets[j]
          if (!st) continue
          setGrid.appendChild(setCard(st))
        }
        row.appendChild(setGrid)
        panel.appendChild(row)
      }

      // 人设三选一
      panel.appendChild(W.h('div', { class: 'mk-level-head', style: { marginTop: '4px' } }, '选择面试官人设'))
      var personaRow = W.h('div', { class: 'mk-persona-row', role: 'group', 'aria-label': '选择面试官人设' })
      var ids = ['gentle', 'standard', 'stress']
      for (var pi = 0; pi < ids.length; pi++) {
        personaRow.appendChild(personaCard(personaById(ids[pi])))
      }
      panel.appendChild(personaRow)

      // 开始
      var ready = !!selSetId
      var hint = ready
        ? '已选 ' + setNameOf(sc, selSetId) + ' · 面试官「' + personaById(chosenPersona).name + '」, 逐题作答约 8—10 分钟。'
        : '先选一套题(人设默认「标准」, 可改选), 再开始面试。'
      panel.appendChild(
        W.h('div', { class: 'mk-start-row' },
          W.h('div', { class: 'muted', style: { fontSize: '12.5px', lineHeight: '1.7', flex: '1 1 240px' } }, hint),
          W.ui.btn('开始面试', {
            variant: 'primary', size: 'lg', icon: 'play', disabled: !ready,
            onClick: function () {
              if (!selSetId) return
              W.go('mock-run', { setId: selSetId })
            },
          }),
        ),
      )
      return panel
    }

    function setNameOf(sc, sid) {
      for (var i = 0; i < sc.sets.length; i++) if (sc.sets[i].id === sid) return sc.sets[i].name || sid
      return sid
    }

    function setCard(st) {
      var sel = st.id === selSetId
      return W.h(
        'button',
        {
          class: W.cls('mk-set-card', sel && 'on'),
          type: 'button',
          'aria-pressed': sel ? 'true' : 'false',
          onclick: function () { selSetId = st.id; render() },
        },
        W.h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center', gap: '6px' } },
          W.h('span', { style: { fontWeight: 700, fontSize: '14px' } }, st.name || st.id),
          sel ? W.icon('check-circle', 16) : null,
        ),
        W.h('div', { class: 'muted', style: { fontSize: '12.5px', marginTop: '3px' } },
          st.intro || ('一套 ' + (st.questions || []).length + ' 题')),
        W.h('div', { class: 'row-wrap', style: { gap: '5px', marginTop: '8px' } },
          W.ui.badge(st.level, levelBadgeCls(st.level)),
          W.ui.badge((st.questions || []).length + ' 题', 'badge-soft'),
        ),
      )
    }

    function personaCard(p) {
      var sel = p.id === chosenPersona
      var blocks = W.h('span', { class: 'mk-blocks', 'aria-hidden': 'true' })
      var filled = personaBlocks(p)
      for (var i = 1; i <= 5; i++) blocks.appendChild(W.h('span', { class: W.cls('mk-block', i <= filled && 'on') }))
      return W.h(
        'button',
        {
          class: W.cls('mk-persona-card', sel && 'on'),
          type: 'button',
          'aria-pressed': sel ? 'true' : 'false',
          onclick: function () { chosenPersona = p.id; render() },
        },
        W.h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center' } },
          W.h('span', { style: { fontWeight: 700 } }, p.name + '面试官'),
          blocks,
        ),
        W.h('div', { class: 'muted', style: { fontSize: '12.5px', marginTop: '5px' } }, p.desc),
      )
    }

    function historySection() {
      var list = allReports()
      if (!list.length) {
        return W.ui.emptyState('history', '还没有面试记录', '完成第一场模拟面试后, 评分报告会保存在这里(仅存本机)。')
      }
      var box = W.h('div', { class: 'mk-history' })
      for (var i = 0; i < list.length; i++) box.appendChild(historyItem(list[i]))
      return box
    }

    function historyItem(r) {
      var found = findSet(r.setId)
      var scene = found ? found.scene : null
      var set = found ? found.set : null
      var rep = r.report || {}
      var label = (scene ? scene.name : '模拟面试') + (set ? ' · ' + set.name : '')
      var el = W.h(
        'button',
        { class: 'mk-hist-item', type: 'button', onclick: function () { W.go('mock-report', { id: r.rid }) } },
        W.h('div', { class: 'flex-1', style: { minWidth: '0', textAlign: 'left' } },
          W.h('div', { class: 'row-wrap', style: { gap: '6px', alignItems: 'center' } },
            W.h('span', { style: { fontWeight: 700, fontSize: '14px' } }, label),
            set ? W.ui.badge(set.level, levelBadgeCls(set.level)) : null,
            W.ui.badge('面试官·' + personaById(r.persona).name, 'badge-info'),
            rep.localOnly ? W.ui.badge('离线自评', 'badge-danger') : null,
          ),
          W.h('div', { class: 'muted', style: { fontSize: '12.5px', marginTop: '4px' } }, W.fmtDateTime(r.createdAt)),
        ),
        W.h('div', { class: 'mk-hist-score', style: { color: scoreColor(rep.total, rep.maxTotal || 100) } },
          (Number(rep.total) || 0) + '/' + (Number(rep.maxTotal) || 100)),
      )
      return el
    }

    render()
    var unsub = W.storeSubscribe(function () {
      if (container.isConnected) render()
    })
    ctx.addCleanup(unsub)
  }

  // ==================================================================
  // 视图 2: #/mock/run/<setId> 作答页(严格单题流程)
  // ==================================================================
  W.views['mock-run'] = function (rootEl, view, ctx) {
    var found = findSet(view && view.setId)
    if (!found || !found.set || !found.set.questions || !found.set.questions.length) {
      document.title = '模拟面试 · 温故知新'
      ctx.addCleanup(function () { document.title = HOME_TITLE })
      rootEl.appendChild(unknownView('info', '未找到这套面试题', '链接可能已失效, 请返回重新选择场景与套题。'))
      return
    }

    var scene = found.scene
    var set = found.set
    var qs = set.questions
    var persona = personaById(chosenPersona)

    document.title = scene.name + ' · 模拟面试'
    ctx.addCleanup(function () { document.title = HOME_TITLE })

    var idx = 0
    var phase = 'q' // q | fu | done | grading | fallback
    var answers = [] // [{qid, text, followup:{qid,text,skipped}|null}]
    var followup = null // 本题抽中的追问
    var seconds = 0
    var gradeError = null // 兜底原因
    var fallbackState = null // {checks:{qid:[bool]}, stars:{qid:n}}
    var doneNav = false // 已跳转报告页, 放弃提示不再生效

    // ---------- 计时器(只显示, 不催促) ----------
    var timerEl = null
    var timer = setInterval(function () {
      seconds++
      if (timerEl && timerEl.isConnected) timerEl.textContent = fmtSecs(seconds)
    }, 1000)

    // ---------- 语音输入(仅本机识别为文字) ----------
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition
    var rec = null
    var recActive = false
    var recFatal = false
    var recBase = ''
    var curTextarea = null // 当前作答框(渲染时更新)
    var micPainters = [] // 语音按钮原位重绘(不整页重渲染, 避免打断输入)

    function paintMicAll() {
      for (var i = micPainters.length - 1; i >= 0; i--) {
        var it = micPainters[i]
        if (it.btn && it.btn.isConnected) it.fn()
        else micPainters.splice(i, 1)
      }
    }

    function stopVoice() {
      recActive = false
      if (rec) { try { rec.stop() } catch (e) { /* ignore */ } }
      paintMicAll()
    }

    function startVoice() {
      if (!SR || recFatal || recActive) return
      rec = new SR()
      rec.lang = scene.lang || (scene.id === 'mock-eng' ? 'en-US' : 'zh-CN')
      rec.continuous = true
      rec.interimResults = true
      recBase = curTextarea && curTextarea.value ? String(curTextarea.value).replace(/\s+$/, '') + ' ' : ''
      rec.onresult = function (e) {
        var finalTxt = ''
        var interim = ''
        for (var i = e.resultIndex; i < e.results.length; i++) {
          var r = e.results[i]
          if (r.isFinal) finalTxt += r[0].transcript
          else interim += r[0].transcript
        }
        if (finalTxt) recBase += finalTxt + ' '
        if (curTextarea && curTextarea.isConnected) {
          curTextarea.value = (recBase + interim).replace(/\s+$/, '')
          curTextarea.dispatchEvent(new Event('input', { bubbles: true }))
        }
      }
      rec.onerror = function (e) {
        var err = e && e.error
        if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') {
          recFatal = true
          stopVoice()
          W.toast('无法使用麦克风, 请用文字作答', 'error')
        }
      }
      rec.onend = function () {
        // 浏览器静音后可能自动停止: 用户未主动停时续听
        if (recActive) {
          try { rec.start() } catch (e) { recActive = false; paintMicAll() }
        }
      }
      try {
        rec.start()
        recActive = true
      } catch (e) {
        recActive = false
        W.toast('语音识别启动失败, 请用文字作答', 'error')
      }
      paintMicAll()
    }

    function voiceStatus() {
      if (!SR || recFatal) return 'unsupported'
      return recActive ? 'on' : 'idle'
    }

    // ---------- 离开保护 ----------
    var onBeforeUnload = function (e) {
      if (answers.length && !doneNav) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)

    function confirmGiveUp() {
      W.confirm({
        title: '放弃本次作答?',
        message: '离开后本次作答将放弃, 不会保存。确定要离开吗?',
        okText: '放弃作答',
        danger: true,
        onOk: function () { stopVoice(); W.go('mock') },
      })
    }

    // ---------- 渲染 ----------
    var container = W.h('div', {})
    rootEl.appendChild(container)

    function topbar() {
      var stepLabel = phase === 'done' || phase === 'grading' || phase === 'fallback'
        ? '共 ' + qs.length + ' 题'
        : '第 ' + (idx + 1) + '/' + qs.length + ' 题'
      timerEl = W.h('span', { class: 'mk-timer' }, W.icon('clock', 13), fmtSecs(seconds))
      return W.h(
        'div',
        { class: 'card card-pad-sm mk-topbar' },
        W.h('div', { class: 'row-wrap', style: { gap: '8px', alignItems: 'center' } },
          W.h('span', { style: { fontWeight: 700, fontSize: '14px' } }, stepLabel),
          W.ui.badge(scene.name, 'badge-soft'),
          W.ui.badge(set.level, levelBadgeCls(set.level)),
          W.ui.badge('面试官·' + persona.name, 'badge-info'),
          phase === 'fallback' ? W.ui.badge('离线兜底模式', 'badge-danger') : null,
        ),
        W.h('div', { class: 'row', style: { gap: '10px', alignItems: 'center' } },
          W.h('div', { class: 'mk-top-progress' }, W.ui.progress((Math.min(idx, qs.length) / qs.length) * 100)),
          timerEl,
          W.h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: confirmGiveUp }, W.icon('x', 14), '放弃'),
        ),
      )
    }

    function questionCard(q, compact) {
      var label = scene.id === 'mock-lab' ? '口述题' : scene.id === 'mock-eng' ? 'Topic' : '情境题'
      return W.h(
        'div',
        { class: 'card' + (compact ? ' card-pad-sm' : '') },
        W.h('div', { class: 'row-wrap', style: { gap: '6px', marginBottom: '8px' } },
          W.ui.badge('第 ' + (idx + 1) + ' 题 · ' + label, 'badge-primary'),
          W.ui.badge('建议 ' + q.wordLimit + ' ' + unitName(scene) + '左右', 'badge-soft'),
        ),
        W.h('div', { class: 'mk-q-text' }, q.q),
      )
    }

    function answerArea(q, opts) {
      opts = opts || {}
      var limit = q.wordLimit || 150
      var ta = W.h('textarea', {
        class: 'textarea mk-answer',
        'aria-label': (opts.label || '作答输入框') + ', 建议 ' + limit + ' ' + unitName(scene) + '左右',
        placeholder: opts.placeholder || (scene.id === 'mock-eng'
          ? 'Type your answer here…（可用下方语音输入说英语）'
          : '在这里写下你的口头作答…（可用下方语音输入, 像面试一样说出来）'),
        rows: 5,
      })
      curTextarea = ta

      var count = W.h('span', { class: 'mk-count', 'aria-live': 'polite' }, '建议 ' + limit + ' ' + unitName(scene) + '左右')
      function paintCount() {
        var n = countAnswer(ta.value, scene)
        if (n <= 0) {
          count.textContent = '建议 ' + limit + ' ' + unitName(scene) + '左右'
          count.className = 'mk-count'
        } else if (n >= limit) {
          count.textContent = n + ' / ' + limit + ' ' + unitName(scene) + ', 已超出建议上限, 表达宜精炼'
          count.className = 'mk-count is-over'
        } else if (n >= limit * 0.8) {
          count.textContent = n + ' / ' + limit + ' ' + unitName(scene) + ', 已接近建议上限'
          count.className = 'mk-count is-warn'
        } else {
          count.textContent = n + ' / ' + limit + ' ' + unitName(scene)
          count.className = 'mk-count'
        }
      }
      ta.addEventListener('input', paintCount)

      // 语音按钮: 短按切换开关; 长按(>260ms)按住说话、松开停止
      var micBtn = W.h('button', { class: 'btn btn-secondary mk-voice-btn', type: 'button' })
      function paintMic() {
        var vs = voiceStatus()
        micBtn.className = W.cls('btn btn-secondary mk-voice-btn', vs === 'on' && 'on')
        if (vs === 'unsupported') micBtn.disabled = true
        else micBtn.disabled = false
        micBtn.setAttribute('aria-pressed', vs === 'on' ? 'true' : 'false')
        micBtn.title = vs === 'unsupported' ? '当前浏览器不支持语音输入, 请用文字作答' : (vs === 'on' ? '停止聆听' : '语音输入(短按开关, 长按说话)')
        micBtn.innerHTML = ''
        micBtn.appendChild(W.icon(vs === 'unsupported' ? 'volume-x' : vs === 'on' ? 'volume' : 'message', 16))
        micBtn.appendChild(document.createTextNode(vs === 'unsupported' ? '不支持语音输入' : vs === 'on' ? '正在聆听, 点击停止' : '语音输入'))
      }
      paintMic()
      micPainters.push({ btn: micBtn, fn: paintMic })
      if (voiceStatus() !== 'unsupported') {
        var holdTimer = null
        var held = false
        var suppressClick = false
        micBtn.addEventListener('pointerdown', function () {
          held = false
          holdTimer = setTimeout(function () { held = true; startVoice() }, 260)
        })
        function endHold() {
          if (holdTimer) { clearTimeout(holdTimer); holdTimer = null }
          if (held) { held = false; suppressClick = true; stopVoice() }
        }
        micBtn.addEventListener('pointerup', endHold)
        micBtn.addEventListener('pointercancel', endHold)
        micBtn.addEventListener('pointerleave', function () { if (holdTimer) { clearTimeout(holdTimer); holdTimer = null } })
        micBtn.addEventListener('click', function () {
          if (suppressClick) { suppressClick = false; return }
          if (recActive) stopVoice()
          else startVoice()
        })
      }

      var card = W.ui.card(
        W.h('span', { class: 'field-label' }, opts.label || '你的作答'),
        ta,
        W.h('div', { class: 'row-wrap', style: { justifyContent: 'space-between', gap: '8px', marginTop: '8px' } },
          W.h('div', { class: 'row-wrap', style: { gap: '8px', alignItems: 'center' } }, micBtn,
            W.h('span', { class: 'mk-privacy' }, W.icon('info', 12), '语音仅在本机转为文字, 不上传不保存')),
          count,
        ),
      )
      paintCount()
      // 聚焦输入框(键盘/读屏友好), 不滚动
      try { ta.focus({ preventScroll: true }) } catch (e) { ta.focus() }
      return card
    }

    function followupCard(fu, q) {
      return W.h(
        'div',
        { class: 'card mk-followup' },
        W.h('div', { class: 'row-wrap', style: { gap: '6px', marginBottom: '8px' } },
          W.ui.badge('面试官追问', 'badge-warning'),
          W.ui.badge('可跳过, 跳过会标注', 'badge-soft'),
        ),
        W.h('div', { class: 'mk-q-text', style: { fontSize: '16px' } }, fu.q),
        W.h('div', { class: 'muted', style: { fontSize: '12.5px', marginTop: '8px' } },
          '原题: ' + q.q.slice(0, 60) + (q.q.length > 60 ? '…' : '')),
      )
    }

    function phaseQuestion() {
      var q = qs[idx]
      container.appendChild(questionCard(q, false))
      container.appendChild(answerArea(q, { label: '你的作答' }))
      container.appendChild(
        W.h('div', { class: 'row-wrap', style: { justifyContent: 'flex-end', gap: '10px' } },
          W.ui.btn('提交本题', { variant: 'primary', icon: 'check', size: 'lg', onClick: function () { submitQuestion(q) } }),
        ),
      )
    }

    function submitQuestion(q) {
      var text = curTextarea ? String(curTextarea.value || '') : ''
      if (!text.trim()) {
        W.toast('还没有作答内容, 请先写下或说出你的观点', 'error')
        return
      }
      stopVoice()
      var pool = q.followups || []
      followup = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null
      if (followup) {
        answers.push({ qid: q.id, text: text, followup: null })
        phase = 'fu'
      } else {
        answers.push({ qid: q.id, text: text, followup: null })
        advance()
      }
      render()
    }

    function phaseFollowup() {
      var q = qs[idx]
      container.appendChild(questionCard(q, true))
      container.appendChild(followupCard(followup, q))
      container.appendChild(answerArea(q, { label: '追问作答', placeholder: '回答面试官的追问…(可留空跳过)' }))
      container.appendChild(
        W.h('div', { class: 'row-wrap', style: { justifyContent: 'flex-end', gap: '10px' } },
          W.ui.btn('跳过追问', { variant: 'ghost', icon: 'x', onClick: function () { submitFollowup(true) } }),
          W.ui.btn('提交追问', { variant: 'primary', icon: 'check', onClick: function () { submitFollowup(false) } }),
        ),
      )
    }

    function submitFollowup(skip) {
      var text = curTextarea ? String(curTextarea.value || '') : ''
      stopVoice()
      if (!skip && !text.trim()) {
        W.toast('追问还没有作答, 不想说可点「跳过追问」', 'info')
        return
      }
      var a = answers[answers.length - 1]
      if (a) a.followup = skip ? { qid: followup.id, text: '', skipped: true } : { qid: followup.id, text: text }
      advance()
      render()
    }

    function advance() {
      followup = null
      idx++
      phase = idx >= qs.length ? 'done' : 'q'
    }

    function phaseDone() {
      var list = W.h('div', { class: 'card' })
      list.appendChild(W.h('h3', { style: { fontSize: '16px', marginBottom: '10px' } }, '作答完成'))
      for (var i = 0; i < qs.length; i++) {
        var a = answers[i] || {}
        var fuLabel = !a.followup ? '无追问' : (a.followup.skipped ? '追问已跳过' : '追问已作答')
        list.appendChild(
          W.h('div', { class: 'mk-done-row' },
            W.icon('check-circle', 15),
            W.h('span', {}, '第 ' + (i + 1) + ' 题 · 已作答 ' + countAnswer(a.text, scene) + ' ' + unitName(scene) + ' · ' + fuLabel),
          ),
        )
      }
      list.appendChild(
        W.h('p', { class: 'muted', style: { fontSize: '12.5px', marginTop: '10px' } },
          '点击下方按钮后, 将发起一次 AI 评分请求(约 10～30 秒); AI 不可用时自动转入本地自评, 作答不会丢失。'),
      )
      container.appendChild(list)
      container.appendChild(
        W.h('div', { class: 'row-wrap', style: { justifyContent: 'center', marginTop: '4px' } },
          W.ui.btn('生成评分报告', { variant: 'primary', size: 'lg', icon: 'sparkles', onClick: startGrading }),
        ),
      )
    }

    // ---------- 评分: 一次请求 + 一次自动重试(配额受限不重试), 失败即本地兜底 ----------
    function apiAnswers() {
      return answers.map(function (a) {
        var o = { qid: a.qid, text: a.text }
        if (a.followup && !a.followup.skipped) o.followup = { qid: a.followup.qid, text: a.followup.text }
        return o
      })
    }

    function gradeOnce(payload) {
      if (location.protocol === 'file:') return Promise.resolve({ fileMode: true })
      if (typeof fetch !== 'function') return Promise.resolve({ fileMode: true })
      return fetch('/api/ai/mock-grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(45000) : undefined,
      }).then(function (res) {
        return res.text().then(function (txt) {
          var j = null
          try { j = JSON.parse(txt) } catch (e) { j = null }
          if (!res.ok) {
            var err = new Error((j && j.error) || ('请求失败(' + res.status + ')'))
            err.status = res.status
            err.quotaExhausted = !!(j && (j.quotaExhausted || j.quotaExhausted === true))
            err.deviceLimited = !!j.deviceLimited
            err.resetAt = j && j.resetAt
            throw err
          }
          if (!j || !j.report) throw new Error('评分服务返回了空数据')
          return j
        })
      })
    }

    function normalizeReport(rep) {
      if (!rep || typeof rep !== 'object') throw new Error('empty report')
      var total = Number(rep.total)
      if (!isFinite(total)) throw new Error('bad total')
      var per = Array.isArray(rep.perQuestion) ? rep.perQuestion : []
      if (!per.length) throw new Error('bad perQuestion')
      var out = {
        maxTotal: 100,
        total: Math.max(0, Math.min(100, Math.round(total))),
        summary: String(rep.summary || ''),
        perQuestion: [],
        exprIssues: [],
        rewriteHints: [],
      }
      for (var i = 0; i < per.length; i++) {
        var p = per[i] || {}
        out.perQuestion.push({
          qid: String(p.qid || ('q' + (i + 1))),
          score: Math.max(0, Math.round(Number(p.score) || 0)),
          maxScore: Math.max(1, Math.round(Number(p.maxScore) || 30)),
          hits: (Array.isArray(p.hits) ? p.hits : []).map(String),
          misses: (Array.isArray(p.misses) ? p.misses : []).map(String),
          comment: String(p.comment || ''),
        })
      }
      if (Array.isArray(rep.exprIssues)) out.exprIssues = rep.exprIssues.map(String)
      if (Array.isArray(rep.rewriteHints)) {
        for (var k = 0; k < rep.rewriteHints.length; k++) {
          var h = rep.rewriteHints[k] || {}
          out.rewriteHints.push({ qid: String(h.qid || ''), hint: String(h.hint || '') })
        }
      }
      return out
    }

    function startGrading() {
      phase = 'grading'
      gradeError = null
      render()
      var payload = { sceneId: scene.id, setId: set.id, persona: persona.id, answers: apiAnswers() }
      gradeOnce(payload)
        .catch(function (e) {
          if (e && (e.quotaExhausted || e.deviceLimited)) throw e // 配额/设备受限: 重试无意义
          return gradeOnce(payload) // 瞬时故障: 仅一次自动重试
        })
        .then(function (j) {
          if (j && j.fileMode) throw new Error('file') // file:// 直开: 直接走本地自评
          var report = normalizeReport(j.report)
          var rid = saveReport({ sceneId: scene.id, setId: set.id, persona: persona.id, answers: answers, report: report })
          W.bumpActivity('recalls')
          doneNav = true
          var remain = j.quota && Number(j.quota.remaining)
          if (isFinite(remain)) W.toast('AI 评分完成, 本功能剩余额度约 ' + remain + ' 次', 'success', 2600)
          else W.toast('AI 评分完成', 'success')
          W.go('mock-report', { id: rid })
        })
        .catch(function (e) {
          phase = 'fallback'
          gradeError = explainError(e)
          fallbackState = { checks: {}, stars: {} }
          for (var i = 0; i < qs.length; i++) fallbackState.checks[qs[i].id] = (qs[i].points || []).map(function () { return false })
          W.toast('AI 评分不可用, 已切换本地自评', 'info', 2600)
          render()
        })
    }

    function explainError(e) {
      var err = e || {}
      if (err.quotaExhausted) {
        var t = Date.parse(err.resetAt)
        return '本设备的评分额度已用完' + (isFinite(t) ? '(' + W.fmtDateTime(t) + ' 后重置)' : '')
      }
      if (err.deviceLimited) return '当前设备的评分次数受限'
      if (err.message === 'file') return '当前以本地文件方式打开页面, 无法连接评分服务'
      if (err.name === 'TimeoutError' || err.name === 'AbortError') return '评分请求超时(45 秒)'
      if (err.message === '评分服务返回了空数据' || err.message === 'bad total' || err.message === 'bad perQuestion') return '评分服务返回了异常数据'
      return '网络不可用或评分服务暂时无法访问'
    }

    function phaseGrading() {
      var box = W.h('div', { class: 'card', style: { textAlign: 'center' } },
        W.h('div', { class: 'row', style: { justifyContent: 'center', gap: '10px', marginBottom: '12px' } },
          spinner(20),
          W.h('span', { style: { fontWeight: 700 } }, '面试官正在打分…约 10～30 秒')),
        W.ui.skeleton(18, '100%'),
        W.h('div', { style: { height: '10px' } }),
        W.ui.skeleton(14, '86%'),
        W.h('div', { style: { height: '10px' } }),
        W.ui.skeleton(14, '70%'),
        W.h('p', { class: 'muted', style: { fontSize: '12.5px', marginTop: '14px' } },
          '你的全部作答已暂存本地内存, 请勿离开本页; 评分失败会自动转入本地自评模式, 作答不会丢失。'),
      )
      container.appendChild(box)
    }

    // ---------- 本地自评兜底 ----------
    function phaseFallback() {
      container.appendChild(
        W.h('div', { class: 'card mk-fallback-head' },
          W.icon('alert', 18),
          W.h('div', {},
            W.h('div', { style: { fontWeight: 700 } }, '离线兜底模式 · 本地自评'),
            W.h('div', { class: 'muted', style: { fontSize: '13px', marginTop: '4px' } },
              'AI 评分不可用(' + (gradeError || '未知原因') + ')。请逐题勾选你「说到了」的要点, 并给自己的表达打星; 系统按勾选比例生成本地报告。'),
          ),
        ),
      )
      for (var i = 0; i < qs.length; i++) {
        container.appendChild(fallbackCard(qs[i], i, answers[i]))
      }
      container.appendChild(
        W.h('div', { class: 'row-wrap', style: { justifyContent: 'center', marginTop: '4px' } },
          W.ui.btn('生成自评报告', { variant: 'primary', size: 'lg', icon: 'check-circle', onClick: buildLocalReport }),
        ),
      )
    }

    function fallbackCard(q, i, a) {
      var checks = fallbackState.checks[q.id]
      var stars = fallbackState.stars[q.id] || 0

      var head = W.h('div', { class: 'row-wrap', style: { justifyContent: 'space-between', gap: '8px' } },
        W.h('span', { style: { fontWeight: 700 } }, '第 ' + (i + 1) + ' 题 · 你说到了哪些?'),
        starRow(q),
      )

      var list = W.h('div', { class: 'mk-check-list' })
      for (var p = 0; p < (q.points || []).length; p++) {
        list.appendChild(checkRow(q, p, checks))
      }

      var ansTip = a && a.text
        ? '你的作答摘要: ' + String(a.text).slice(0, 60) + (String(a.text).length > 60 ? '…' : '')
        : '(本题未作答)'
      return W.h(
        'div',
        { class: 'card card-pad-sm' },
        W.h('div', { class: 'mk-q-text', style: { fontSize: '15px', marginBottom: '8px' } }, q.q),
        head,
        list,
        W.h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '8px' } }, ansTip),
      )
    }

    function checkRow(q, pIdx, checks) {
      var label = W.h(
        'label',
        { class: 'mk-check-row' },
        W.h('input', { type: 'checkbox', checked: checks[pIdx] ? true : null, onchange: function (e) { checks[pIdx] = e.target.checked } }),
        W.h('span', {}, (q.points || [])[pIdx] || ''),
      )
      return label
    }

    function starRow(q) {
      var box = W.h('span', { class: 'mk-stars', role: 'group', 'aria-label': '本题表达自评星' })
      function paint(n) {
        box.innerHTML = ''
        for (var s = 1; s <= 5; s++) {
          box.appendChild(starBtn(q, s, n))
        }
      }
      function starBtn(q, s, cur) {
        return W.h(
          'button',
          {
            class: W.cls('mk-star-btn', s <= cur && 'on'),
            type: 'button',
            'aria-label': s + ' 星',
            'aria-pressed': cur === s ? 'true' : 'false',
            onclick: function () { fallbackState.stars[q.id] = (fallbackState.stars[q.id] === s ? 0 : s); paint(fallbackState.stars[q.id]) },
          },
          W.icon('star', 17),
        )
      }
      paint(fallbackState.stars[q.id] || 0)
      return box
    }

    function buildLocalReport() {
      var per = []
      var n = qs.length
      var base = Math.floor(100 / n)
      var total = 0
      for (var i = 0; i < n; i++) {
        var q = qs[i]
        var maxScore = i === 0 ? 100 - base * (n - 1) : base
        var checks = fallbackState.checks[q.id] || []
        var pts = (q.points || []).length || 1
        var hitsN = 0
        var hits = []
        var misses = []
        for (var p = 0; p < (q.points || []).length; p++) {
          if (checks[p]) { hitsN++; hits.push((q.points)[p]) }
          else misses.push((q.points)[p])
        }
        var score = Math.round(maxScore * (hitsN / pts))
        var stars = fallbackState.stars[q.id] || 0
        per.push({
          qid: q.id,
          score: score,
          maxScore: maxScore,
          hits: hits,
          misses: misses,
          comment: stars ? '自评 · 表达 ' + stars + '/5 星' : '自评',
        })
        total += score
      }
      var report = {
        maxTotal: 100,
        total: Math.min(100, total),
        summary: '离线自评报告(AI 不可用, 按勾选比例估分; 建议联网后重练一套获得 AI 逐题点评)。',
        perQuestion: per,
        exprIssues: [],
        rewriteHints: [],
        localOnly: true,
      }
      var rid = saveReport({ sceneId: scene.id, setId: set.id, persona: persona.id, answers: answers, report: report })
      W.bumpActivity('recalls')
      doneNav = true
      W.go('mock-report', { id: rid })
    }

    function render() {
      container.innerHTML = ''
      timerEl = null
      micPainters = []
      container.appendChild(topbar())
      if (phase === 'q') phaseQuestion()
      else if (phase === 'fu') phaseFollowup()
      else if (phase === 'done') phaseDone()
      else if (phase === 'grading') phaseGrading()
      else if (phase === 'fallback') phaseFallback()
    }

    render()

    ctx.addCleanup(function () {
      clearInterval(timer)
      stopVoice()
      if (rec) { rec.onresult = null; rec.onerror = null; rec.onend = null }
      window.removeEventListener('beforeunload', onBeforeUnload)
    })
  }

  // ==================================================================
  // 视图 3: #/mock/report/<rid> 报告页
  // ==================================================================
  W.views['mock-report'] = function (rootEl, view, ctx) {
    document.title = '面试报告 · 温故知新'
    ctx.addCleanup(function () { document.title = HOME_TITLE })

    ensureReportsLoaded()
    var rec = (W.store.mockReports || {})[view && view.id]
    if (!rec || !rec.report) {
      rootEl.appendChild(unknownView('info', '报告不存在或已过期', '报告可能已被清理, 返回重选一套面试题吧。'))
      return
    }

    var found = findSet(rec.setId)
    var scene = found ? found.scene : null
    var set = found ? found.set : null
    var persona = personaById(rec.persona)
    var rep = rec.report
    var qmap = set ? questionMap(set) : {}
    var totalMisses = 0
    for (var mi = 0; mi < (rep.perQuestion || []).length; mi++) totalMisses += ((rep.perQuestion[mi].misses) || []).length

    // ---------- 头部: 总分 + 元信息 ----------
    function header() {
      var head = W.h('div', { class: 'card mk-report-head' })
      head.appendChild(
        W.h('div', { class: 'row-wrap', style: { gap: '6px', marginBottom: '12px' } },
          rep.localOnly ? W.ui.badge('离线兜底模式 · 自评', 'badge-danger') : W.ui.badge('AI 评分报告', 'badge-primary'),
          W.ui.badge(scene ? scene.name : '模拟面试', 'badge-soft'),
          set ? W.ui.badge(set.name, 'badge-soft') : null,
          set ? W.ui.badge(set.level, levelBadgeCls(set.level)) : null,
          W.ui.badge('面试官·' + persona.name, 'badge-info'),
        ),
      )
      var bigScore = W.h('span', { class: 'mk-score-big', style: { color: scoreColor(rep.total, rep.maxTotal) } }, String(Number(rep.total) || 0))
      head.appendChild(
        W.h('div', { class: 'row', style: { gap: '14px', alignItems: 'flex-end', flexWrap: 'wrap' } },
          W.h('div', { class: 'row', style: { alignItems: 'baseline', gap: '6px' } },
            bigScore,
            W.h('span', { class: 'muted', style: { fontSize: '15px' } }, '/ ' + (Number(rep.maxTotal) || 100) + ' 分')),
          W.h('div', { class: 'flex-1', style: { minWidth: '200px' } },
            W.ui.progress(((Number(rep.total) || 0) / (Number(rep.maxTotal) || 100)) * 100, scoreColor(rep.total, rep.maxTotal), true),
            W.h('p', { class: 'muted', style: { fontSize: '12.5px', marginTop: '6px' } },
              '面试时间: ' + W.fmtDateTime(rec.createdAt || Date.now()) + ' · 逐题按命中要点折算得分'),
          ),
        ),
      )
      if (rep.summary) {
        head.appendChild(W.h('p', { class: 'mk-summary' }, W.icon('message', 14), String(rep.summary)))
      }
      return head
    }

    // ---------- 逐题卡 ----------
    function answerOf(qid) {
      var arr = rec.answers || []
      for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].qid === qid) return arr[i]
      return null
    }

    function hitRow(text) {
      return W.h('li', { class: 'mk-hit' }, W.icon('check-circle', 15), W.h('span', {}, text))
    }

    function missRow(text, q) {
      var li = W.h('li', { class: 'mk-miss' }, W.icon('x', 15), W.h('span', { class: 'flex-1' }, text))
      li.appendChild(
        W.h('button', {
          class: 'btn btn-ghost btn-sm mk-mini-btn', type: 'button',
          title: '把这条要点加入闪卡',
          onclick: function () {
            var ok = addFlashcardSafe({
              front: '面试要点: ' + text,
              back: flashBackFor(q, set),
              source: 'mock',
              kpIds: (set && set.kpIds) || [],
            })
            W.toast(ok ? '已加入闪卡' : '闪卡功能未就绪', ok ? 'success' : 'error')
          },
        }, W.icon('plus', 13), '加入闪卡'),
      )
      return li
    }

    function perQuestionCard(pq, i) {
      var q = qmap[pq.qid] || null
      var a = answerOf(pq.qid)
      var card = W.h('div', { class: 'card card-pad-sm mk-perq' })

      card.appendChild(
        W.h('div', { class: 'row-wrap', style: { justifyContent: 'space-between', gap: '8px', alignItems: 'center', marginBottom: '8px' } },
          W.h('span', { style: { fontWeight: 700 } }, '第 ' + (i + 1) + ' 题 · 得分 ' + (Number(pq.score) || 0) + '/' + (Number(pq.maxScore) || 0)),
          W.h('span', { class: 'muted', style: { fontSize: '12.5px' } },
            a && a.followup ? (a.followup.skipped ? '追问已跳过' : '追问已作答') : ''),
        ),
      )
      if (q) card.appendChild(W.h('div', { class: 'mk-q-text', style: { fontSize: '14.5px', marginBottom: '10px' } }, q.q))
      card.appendChild(W.ui.progress(((Number(pq.score) || 0) / Math.max(1, Number(pq.maxScore) || 1)) * 100, scoreColor(pq.score, pq.maxScore)))

      if ((pq.hits || []).length) {
        var ul1 = W.h('ul', { class: 'mk-point-list' })
        for (var h = 0; h < pq.hits.length; h++) ul1.appendChild(hitRow(pq.hits[h]))
        card.appendChild(W.h('div', { class: 'mk-point-block mk-point-hits' }, W.h('div', { class: 'mk-point-title' }, '命中的要点'), ul1))
      }
      if ((pq.misses || []).length) {
        var ul2 = W.h('ul', { class: 'mk-point-list' })
        for (var m = 0; m < pq.misses.length; m++) ul2.appendChild(missRow(pq.misses[m], q))
        card.appendChild(W.h('div', { class: 'mk-point-block mk-point-misses' }, W.h('div', { class: 'mk-point-title' }, '漏答的要点(可加入闪卡)'), ul2))
      }
      if (pq.comment) {
        card.appendChild(W.h('p', { class: 'mk-comment' }, W.icon('lightbulb', 14), String(pq.comment)))
      }
      return card
    }

    // ---------- 表达问题 / 改写建议 ----------
    function exprCard() {
      var issues = rep.exprIssues || []
      if (!issues.length) return null
      var card = W.h('div', { class: 'card card-pad-sm' }, W.h('div', { style: { fontWeight: 700, marginBottom: '8px' } }, W.icon('alert', 15), '表达问题(逐条)'))
      var ul = W.h('ul', { class: 'mk-expr-list' })
      for (var i = 0; i < issues.length; i++) ul.appendChild(W.h('li', {}, W.icon('alert', 13), W.h('span', {}, String(issues[i]))))
      card.appendChild(ul)
      return card
    }

    function rewriteCard() {
      var hints = rep.rewriteHints || []
      if (!hints.length) return null
      var card = W.h('div', { class: 'card card-pad-sm' },
        W.h('div', { style: { fontWeight: 700, marginBottom: '4px' } }, W.icon('refresh', 15), '重说建议'),
        W.h('p', { class: 'muted', style: { fontSize: '12.5px', marginBottom: '8px' } }, '重说结构建议, 不是标准答案——按框架用自己的话重新说一遍。'),
      )
      for (var i = 0; i < hints.length; i++) {
        var q = qmap[hints[i].qid]
        card.appendChild(
          W.h('div', { class: 'mk-hint-row' },
            W.h('div', { class: 'muted', style: { fontSize: '12.5px' } },
              q ? '第 ' + ((set.questions.indexOf(q) + 1) || '') + ' 题: ' + String(q.q).slice(0, 40) + (String(q.q).length > 40 ? '…' : '') : '题目 ' + hints[i].qid),
            W.h('div', {}, String(hints[i].hint)),
          ),
        )
      }
      return card
    }

    // ---------- 底部操作 ----------
    function actionsCard() {
      function addAllMisses() {
        if (!totalMisses) return
        var okN = 0
        var per = rep.perQuestion || []
        for (var i = 0; i < per.length; i++) {
          var q = qmap[per[i].qid] || null
          var misses = per[i].misses || []
          for (var m = 0; m < misses.length; m++) {
            if (addFlashcardSafe({ front: '面试要点: ' + misses[m], back: flashBackFor(q, set), source: 'mock', kpIds: (set && set.kpIds) || [] })) okN++
          }
        }
        W.toast(okN ? '已加入 ' + okN + ' 张闪卡' : '闪卡功能未就绪', okN ? 'success' : 'error')
      }

      function recordWrong() {
        var per = rep.perQuestion || []
        var n = 0
        for (var i = 0; i < per.length; i++) {
          var pq = per[i]
          var misses = pq.misses || []
          if (!misses.length) continue
          var q = qmap[pq.qid] || null
          var a = answerOf(pq.qid)
          var ansText = a && a.text ? String(a.text) : ''
          W.addWrongQuestion({
            subject: (set && set.subject) || (scene && scene.subject) || '综合',
            topic: (scene ? scene.name : '模拟面试') + (set && set.name ? ' · ' + set.name : ''),
            qType: '面试表达',
            stem: '【模拟面试】' + (q ? q.q : '题目 ' + pq.qid),
            answer: '要点: ' + misses.join('；'),
            analysis: '面试官点评: ' + (pq.comment || String(rep.summary || '').slice(0, 80)),
            userAnswer: ansText.slice(0, 60),
            errTag: '表达',
          })
          n++
        }
        if (n) W.toast('已记入错题本 ' + n + ' 条', 'success')
        else W.toast('本次没有漏答要点, 无需记录', 'info')
      }

      return W.h(
        'div',
        { class: 'card card-pad-sm no-print' },
        W.h('div', { class: 'row-wrap', style: { gap: '10px', justifyContent: 'center' } },
          W.ui.btn('漏答要点全部加入闪卡(' + totalMisses + ')', { variant: 'secondary', icon: 'plus', disabled: !totalMisses, onClick: addAllMisses }),
          W.ui.btn('把本次表达问题记入错题本', { variant: 'secondary', icon: 'alert', disabled: !totalMisses, onClick: recordWrong }),
        ),
        W.h('div', { class: 'row-wrap', style: { gap: '10px', justifyContent: 'center', marginTop: '10px' } },
          W.ui.btn('再来一场', { variant: 'primary', icon: 'refresh', onClick: function () { W.go('mock') } }),
          W.ui.btn('打印报告', { variant: 'outline', icon: 'printer', onClick: function () { window.print() } }),
        ),
      )
    }

    // ---------- 组装 ----------
    rootEl.appendChild(header())
    rootEl.appendChild(W.ui.sectionTitle('target', '逐题点评'))
    var per = rep.perQuestion || []
    for (var i = 0; i < per.length; i++) rootEl.appendChild(perQuestionCard(per[i], i))

    var expr = exprCard()
    if (expr) {
      rootEl.appendChild(W.ui.sectionTitle('eye', '表达问题'))
      rootEl.appendChild(expr)
    }
    var rw = rewriteCard()
    if (rw) {
      rootEl.appendChild(W.ui.sectionTitle('lightbulb', '重说建议'))
      rootEl.appendChild(rw)
    }
    rootEl.appendChild(W.h('div', { style: { height: '6px' } }))
    rootEl.appendChild(actionsCard())
  }
})()
