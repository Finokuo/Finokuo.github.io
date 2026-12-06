// 温故知新静态版 · 学习视图: 闪卡复习 / AI 出题 / 错题本 / 学习统计 / 组卷打印 / 背诵打卡
// 依赖: core.js / store.js / data.js / ui.js / ai.js (先加载); 经典脚本, 挂 window.W
;(function () {
  'use strict'

  const W = window.W
  if (!W.views) W.views = {}

  var LETTERS = ['A', 'B', 'C', 'D']
  var GOALS_DEFAULT = { kps: 5, quizzes: 3, recalls: 5 }

  // ================= 共享小工具 =================

  var spinKfReady = false
  function ensureSpinKF() {
    if (spinKfReady) return
    spinKfReady = true
    try {
      var st = document.createElement('style')
      st.id = 'wgzx-spin-kf'
      st.textContent = '@keyframes wgzx-spin { to { transform: rotate(360deg); } }'
      document.head.appendChild(st)
    } catch (e) { /* ignore */ }
  }

  function spinner(size) {
    ensureSpinKF()
    var el = W.icon('loader', size || 18)
    el.style.animation = 'wgzx-spin 0.9s linear infinite'
    return el
  }

  function pageHead(icon, title, sub) {
    return W.h(
      'div',
      { style: { marginBottom: '16px' } },
      W.h('h1', { class: 'section-title', style: { fontSize: '22px', margin: '0' } }, W.icon(icon, 20), title),
      sub ? W.h('p', { class: 'muted', style: { fontSize: '13.5px', marginTop: '5px', marginBottom: '0' } }, sub) : null,
    )
  }

  /** seg 选择组: items [{v,label}], 返回 el(带 getValue) */
  function segGroup(items, value, onChange) {
    var el = W.h('div', { class: 'seg', role: 'group' })
    var cur = value
    function paint() {
      for (var i = 0; i < el.children.length; i++) {
        var b = el.children[i]
        var on = b.__v === cur
        b.classList.toggle('active', on)
        b.setAttribute('aria-pressed', on ? 'true' : 'false')
      }
    }
    for (var i = 0; i < items.length; i++) {
      ;(function (it) {
        var b = W.h(
          'button',
          { class: 'seg-item', type: 'button', onclick: function () { cur = it.v; paint(); onChange(it.v) } },
          it.label,
        )
        b.__v = it.v
        el.appendChild(b)
      })(items[i])
    }
    paint()
    el.getValue = function () { return cur }
    return el
  }

  function fieldBlock(label, control, hint) {
    return W.h(
      'div',
      { class: 'field' },
      W.h('span', { class: 'field-label' }, label),
      control,
      hint ? W.h('span', { class: 'muted', style: { fontSize: '12px' } }, hint) : null,
    )
  }

  var MAX_QUESTIONS = 20

  /**
   * 数字步进器(高度自定义题量, 上限 20): [−] [输入框] [+]
   * opts: { get, set, min=1, max=20|fn(), label, onChange }
   * 返回元素带 .sync(): 外部数量变化后同步禁用态/显值(不重建 DOM, 不丢焦点)
   */
  function countStepper(opts) {
    var min = opts.min != null ? opts.min : 1
    function maxVal() { return typeof opts.max === 'function' ? opts.max() : (opts.max != null ? opts.max : MAX_QUESTIONS) }
    function clamp(v) {
      v = parseInt(v, 10)
      if (isNaN(v)) v = min
      return Math.max(min, Math.min(maxVal(), v))
    }
    var input = W.h('input', {
      type: 'number', class: 'input stepper-input', 'aria-label': opts.label || '数量',
      min: String(min), max: String(MAX_QUESTIONS), inputmode: 'numeric',
    })
    input.value = String(opts.get())
    var minusBtn = W.h('button', { class: 'stepper-btn', type: 'button', 'aria-label': '减少数量', onclick: function () { apply(opts.get() - 1) } }, W.icon('minus', 14))
    var plusBtn = W.h('button', { class: 'stepper-btn', type: 'button', 'aria-label': '增加数量', onclick: function () { apply(opts.get() + 1) } }, W.icon('plus', 14))

    function paint() {
      var cur = opts.get()
      if (document.activeElement !== input) input.value = String(cur)
      minusBtn.disabled = cur <= min || null
      plusBtn.disabled = cur >= maxVal() || null
    }
    function apply(v, fromTyping) {
      var c = clamp(v)
      if (c !== opts.get()) {
        opts.set(c)
        if (opts.onChange) opts.onChange(c)
      }
      if (fromTyping) {
        if (String(c) !== input.value) input.value = String(c)
      } else {
        input.value = String(c)
      }
      paint()
    }
    input.addEventListener('input', function () {
      if (input.value === '') return
      apply(parseInt(input.value, 10), true)
    })
    input.addEventListener('blur', function () { apply(input.value === '' ? min : parseInt(input.value, 10)) })

    var el = W.h('div', { class: 'stepper', role: 'group', 'aria-label': opts.label || '数量选择' }, minusBtn, input, plusBtn)
    el.sync = paint
    paint()
    return el
  }

  function subjectMap() {
    var m = {}
    for (var i = 0; i < W.data.subjects.length; i++) m[W.data.subjects[i].name] = W.data.subjects[i]
    return m
  }

  function gradeShort(g) {
    var map = { '七年级上册': '七上', '七年级下册': '七下', '八年级上册': '八上', '八年级下册': '八下', '九年级上册': '九上', '九年级下册': '九下' }
    return map[g] || g
  }

  function qTypeLabel(t) {
    return t === '选择' ? '选择题' : t === '填空' ? '填空题' : '大题'
  }

  function quizDiffBadge(d) {
    var map = { '简单': 'badge-success', '中等': 'badge-warning', '困难': 'badge-danger' }
    return W.h('span', { class: 'badge ' + (map[d] || 'badge-soft') }, d)
  }

  /** 配图 SVG 净化: 仅接受 <svg> 开头, 去除 script 与 on* 事件, 不合规则不渲染 */
  function safeFigure(svg) {
    if (!svg || typeof svg !== 'string') return null
    var t = svg.trim()
    if (!/^<svg[\s>]/i.test(t) || t.length > 12000) return null
    var s = t.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<\/?script[^>]*>/gi, '')
    s = s.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    if (/<script/i.test(s) || /javascript:/i.test(s)) return null
    return s
  }

  function figureBox(svg) {
    var safe = safeFigure(svg)
    return safe ? W.h('div', { class: 'figure-box', html: safe, role: 'img', 'aria-label': '题目配图' }) : null
  }

  /** 章节多选(网格复选 chips), selected: Set(uid) */
  function chapterPicker(subject, selected) {
    var wrap = W.h('div', {
      style: {
        maxHeight: '180px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: '12px',
        padding: '10px 12px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
        gap: '4px 12px', alignContent: 'start',
      },
    })
    if (!subject || !subject.chapters.length) {
      wrap.appendChild(W.h('span', { class: 'muted small' }, '该学科暂无章节数据'))
      return wrap
    }
    for (var i = 0; i < subject.chapters.length; i++) {
      ;(function (ch) {
        var cb = W.h('input', { type: 'checkbox' })
        cb.checked = selected.has(ch.uid)
        cb.addEventListener('change', function () {
          if (cb.checked) selected.add(ch.uid)
          else selected.delete(ch.uid)
        })
        wrap.appendChild(
          W.h('label', { class: 'checkbox-row', style: { fontSize: '12.5px', padding: '2px 0' } }, cb,
            W.h('span', { class: 'muted' }, gradeShort(ch.grade) + ' · ' + ch.name)),
        )
      })(subject.chapters[i])
    }
    return wrap
  }

  var BIG_CUSTOM = '__custom__'

  /** 大题题型的当前生效值(预设或自定义文本) */
  function effBigType(st) {
    return st.bigCustom ? (st.bigCustomText || '').trim() : (st.bigType || '')
  }

  /** 大题题型选择(预设/小知推荐/自定义输入) + 推荐理由行 */
  function bigTypeField(state, onSuggest) {
    var labels = state.suggestions.length
      ? state.suggestions.map(function (s) { return s.label })
      : W.bigqPresets(state.subject)
    if (!state.bigCustom && (!state.bigType || labels.indexOf(state.bigType) < 0)) state.bigType = labels[0] || ''
    var sel = W.h('select', { class: 'select', 'aria-label': '大题题型' })
    for (var i = 0; i < labels.length; i++) sel.appendChild(W.h('option', { value: labels[i] }, labels[i]))
    sel.appendChild(W.h('option', { value: BIG_CUSTOM }, '✎ 自定义题型…'))
    sel.value = state.bigCustom ? BIG_CUSTOM : state.bigType

    // 自定义题型输入行(切换显示, 不重渲染避免闪烁)
    var customRow = W.h('div', { class: 'row' },
      W.h('div', { class: 'flex-1' }, W.h('input', {
        class: 'input', maxlength: '24', placeholder: '输入自定义题型, 如「动点与最值综合」',
        value: state.bigCustomText, 'aria-label': '自定义大题题型',
      })),
    )
    var customInput = customRow.firstChild.firstChild
    customInput.addEventListener('input', function () { state.bigCustomText = customInput.value })
    function paintCustom(focus) {
      customRow.style.display = state.bigCustom ? '' : 'none'
      if (state.bigCustom && focus) customInput.focus()
    }
    sel.addEventListener('change', function () {
      if (sel.value === BIG_CUSTOM) state.bigCustom = true
      else {
        state.bigCustom = false
        state.bigType = sel.value
      }
      paintCustom(true)
    })
    paintCustom()

    var suggestBtn = W.ui.btn('小知推荐题型', { variant: 'outline', size: 'sm', icon: 'sparkles', onClick: function () { onSuggest(suggestBtn) } })
    var reason = null
    if (state.suggestions.length) {
      reason = W.h(
        'div',
        { class: 'muted', style: { fontSize: '12px', lineHeight: '1.6' } },
        state.suggestions.map(function (s) { return W.h('div', {}, '「' + s.label + '」 ' + (s.reason || '')) }),
      )
    }
    return W.h(
      'div',
      { class: 'field' },
      W.h('span', { class: 'field-label' }, '大题题型'),
      W.h('div', { class: 'row', style: { alignItems: 'flex-start' } }, W.h('div', { class: 'flex-1' }, sel), suggestBtn),
      customRow,
      reason,
    )
  }

  function dedupe(arr) {
    var out = [], seen = {}
    for (var i = 0; i < arr.length; i++) {
      if (!seen[arr[i]]) { seen[arr[i]] = true; out.push(arr[i]) }
    }
    return out
  }

  function noAiLine() {
    return W.h(
      'div',
      { class: 'small', style: { display: 'flex', gap: '6px', alignItems: 'center', background: 'var(--info-soft)', color: 'var(--info)', borderRadius: '10px', padding: '8px 12px' } },
      W.icon('info', 14),
      W.h('span', {}, '当前无 AI 服务, 将使用本机题库生成(题目来自知识点例题与要点)'),
    )
  }

  // ================= 1. 闪卡复习 =================

  W.views.review = function (rootEl, view, ctx) {
    var state = {
      phase: 'setup', // setup | study | done
      slug: '', count: 10, quick: false,
      deck: [], idx: 0, revealed: false, advancing: false,
      stats: { good: 0, fuzzy: 0, bad: 0 },
    }

    function summaryCard() {
      var learned = Object.keys(W.store.learned).length
      var favs = Object.keys(W.store.favorites).length
      var due = W.selectDueUids(W.store.srs).length
      function cell(num, label, icon, color) {
        return W.h(
          'div',
          { style: { flex: '1', minWidth: '110px', textAlign: 'center' } },
          W.h('div', { class: 'stat-num', style: color ? { color: color } : null }, String(num)),
          W.h('div', { class: 'stat-label', style: { justifyContent: 'center' } }, W.icon(icon, 13), label),
        )
      }
      return W.ui.card(
        W.h(
          'div',
          { class: 'row-wrap', style: { justifyContent: 'space-around' } },
          cell(due, '今日到期复习', 'hourglass', 'var(--danger)'),
          cell(learned, '已学知识点', 'check-circle'),
          cell(favs, '收藏', 'heart'),
          cell(W.store.streak, '连续学习天数', 'flame', 'var(--warning)'),
        ),
      )
    }

    function startSession() {
      var dueUids = W.selectDueUids(W.store.srs)
      var items = [], seen = {}
      for (var i = 0; i < dueUids.length && items.length < state.count; i++) {
        var c = W.data.getKP(dueUids[i])
        if (!c || (state.slug && c.subject.slug !== state.slug)) continue
        if (seen[c.kp.uid]) continue
        seen[c.kp.uid] = true
        items.push(c)
      }
      if (items.length < state.count) {
        var filter = { exclude: Object.keys(seen) }
        if (state.slug) filter.slugs = [state.slug]
        var extra = W.data.random(state.count - items.length, filter)
        for (var j = 0; j < extra.length; j++) {
          if (!seen[extra[j].kp.uid]) { seen[extra[j].kp.uid] = true; items.push(extra[j]) }
        }
      }
      if (!items.length) {
        W.toast('没有可复习的卡片, 先去浏览知识点再自评几次吧', 'error')
        return
      }
      state.deck = items
      state.idx = 0
      state.revealed = false
      state.stats = { good: 0, fuzzy: 0, bad: 0 }
      state.phase = 'study'
      render()
    }

    function rate(rating) {
      if (state.advancing) return
      state.advancing = true
      W.reviewKP(state.deck[state.idx].kp.uid, rating)
      state.stats[rating]++
      setTimeout(function () {
        state.advancing = false
        state.idx++
        state.revealed = false
        if (state.idx >= state.deck.length) state.phase = 'done'
        render()
      }, 180)
    }

    function ratingRow() {
      // 评级按钮副文案: 用 FSRS 预计算三档间隔(「6 天后再见」), 让自评有预期
      var prev = W.store.srs[state.deck[state.idx].kp.uid]
      var now = Date.now()
      function preview(rating) {
        var next = W.nextSRSCard(prev, rating, now)
        return W.fmtInterval(next.due - now) + '后再见'
      }
      function rbtn(label, sub, rating, icon, color) {
        return W.h(
          'button',
          { class: 'btn btn-outline rating-btn', style: { color: color }, onclick: function () { rate(rating) } },
          W.icon(icon, 18),
          W.h('span', { class: 'lbl' }, label),
          W.h('span', { class: 'sub' }, sub),
        )
      }
      return W.h(
        'div',
        { class: 'rating-row' },
        rbtn('会了', preview('good'), 'good', 'check-circle', 'var(--success)'),
        rbtn('模糊', preview('fuzzy'), 'fuzzy', 'refresh', 'var(--warning)'),
        rbtn('不会', preview('bad'), 'bad', 'x', 'var(--danger)'),
      )
    }

    function studyScreen() {
      var c = state.deck[state.idx]
      var kp = c.kp
      var remaining = state.deck.length - state.idx - 1
      var showBody = state.quick || state.revealed

      var head = W.h(
        'div',
        { class: 'row', style: { justifyContent: 'space-between', marginBottom: '12px' } },
        W.h('span', { class: 'small', style: { fontWeight: '600' } }, '第 ' + (state.idx + 1) + ' / ' + state.deck.length + ' 张 · 剩余 ' + remaining + ' 张'),
        W.ui.btn('退出', { variant: 'ghost', size: 'sm', onClick: function () { state.phase = 'setup'; render() } }),
      )

      var cardEl = W.h('div', { class: 'flashcard' })
      if (!showBody) {
        cardEl.style.cursor = 'pointer'
        cardEl.setAttribute('role', 'button')
        cardEl.setAttribute('tabindex', '0')
        cardEl.addEventListener('click', function () { state.revealed = true; render() })
        cardEl.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); state.revealed = true; render() }
        })
        cardEl.appendChild(W.ui.subjectChip(c.subject))
        cardEl.appendChild(W.h('h2', {}, kp.title))
        cardEl.appendChild(W.h('p', { class: 'hint' }, '先在心里把这个知识点完整讲一遍, 再点击显示内容'))
        cardEl.appendChild(W.ui.btn('想一想, 点击显示内容', { variant: 'primary', icon: 'eye', onClick: function () { state.revealed = true; render() } }))
      } else {
        var body = W.h('div', { class: 'body' }, W.h('p', { style: { whiteSpace: 'pre-wrap' } }, kp.content))
        if (kp.keyPoints && kp.keyPoints.length) {
          body.appendChild(
            W.h('ul', { class: 'kp-keypoint-list', style: { marginTop: '10px' } },
              kp.keyPoints.map(function (p) { return W.h('li', {}, p) })),
          )
        }
        if (kp.traps) {
          body.appendChild(
            W.h('div', { style: { marginTop: '10px', background: 'var(--warning-soft)', borderRadius: '10px', padding: '10px 12px', fontSize: '13.5px' } },
              W.h('b', {}, '易错警示: '), kp.traps),
          )
        }
        if (kp.examFocus) {
          body.appendChild(
            W.h('div', { style: { marginTop: '10px', background: 'var(--info-soft)', borderRadius: '10px', padding: '10px 12px', fontSize: '13.5px' } },
              W.h('b', {}, '中考考法: '), kp.examFocus),
          )
        }
        cardEl.appendChild(
          W.h('div', { class: 'row-wrap', style: { justifyContent: 'center' } },
            W.ui.badge(kp.title, 'badge-soft'),
            W.h('span', { class: 'muted small' }, c.subject.name + ' · ' + c.chapter.grade)),
        )
        cardEl.appendChild(body)
      }

      var wrap = W.h('div', { class: 'flashcard-wrap' }, cardEl)
      wrap.appendChild(
        W.h('div', { class: 'flashcard-meta' }, W.h('span', {}, c.chapter.name), W.ui.diffBadge(kp.difficulty), W.ui.typeBadge(kp.type)),
      )
      if (showBody) {
        wrap.appendChild(ratingRow())
        wrap.appendChild(W.h('p', { class: 'muted small', style: { textAlign: 'center', marginTop: '6px' } }, '自评后按间隔重复(FSRS)自动排期: 目标记住率 ' + Math.round(W.targetRetention() * 100) + '% · 按钮下方为预计下次复习间隔'))
      } else {
        wrap.appendChild(W.h('p', { class: 'muted small', style: { textAlign: 'center', marginTop: '6px' } }, '先回忆, 再翻面对照自评'))
      }
      return W.h('div', {}, head, wrap)
    }

    function doneScreen() {
      var s = state.stats
      var total = s.good + s.fuzzy + s.bad
      return W.h(
        'div',
        { class: 'flashcard-wrap' },
        W.ui.card(
          W.h(
            'div',
            { style: { textAlign: 'center' } },
            W.h('div', { style: { color: 'var(--primary)' } }, W.icon('trophy', 40)),
            W.h('h2', { style: { fontSize: '20px', margin: '8px 0 0' } }, '本轮复习完成!'),
            W.h('p', { class: 'muted', style: { marginTop: '6px' } }, '本轮复习 ' + total + ' 张: 会了 ' + s.good + ' · 模糊 ' + s.fuzzy + ' · 不会 ' + s.bad),
            W.h('p', { class: 'muted small', style: { marginTop: '2px' } }, '自评结果已进入间隔重复队列, 到期会自动出现在今日复习里'),
          ),
          W.h(
            'div',
            { class: 'row mt-3' },
            W.ui.btn('再来一轮', { variant: 'primary', icon: 'refresh', onClick: startSession }),
            W.ui.btn('返回', { variant: 'outline', onClick: function () { state.phase = 'setup'; render() } }),
          ),
        ),
      )
    }

    /** 目标记住率三档滑块(85% 冲刺 / 90% 默认 / 95% 长期): 写入 settings.targetRetention, 驱动 FSRS 间隔系数 */
    function retentionField() {
      var opts = W.TARGET_RETENTION_OPTIONS
      var cur = W.targetRetention()
      var idx = Math.max(0, opts.indexOf(cur))
      var readout = W.h('span', { class: 'badge badge-primary', style: { whiteSpace: 'nowrap' }, 'aria-live': 'polite' })
      var slider = W.h('input', {
        type: 'range', min: '0', max: String(opts.length - 1), step: '1',
        'aria-label': '目标记住率',
        style: { flex: '1', minWidth: '160px', height: '32px', accentColor: 'var(--primary)', cursor: 'pointer' },
      })
      function paint() {
        var v = opts[Number(slider.value)] || opts[1]
        readout.textContent = '目标记住率 ' + Math.round(v * 100) + '%'
        slider.setAttribute('aria-valuetext', readout.textContent)
      }
      slider.value = String(idx)
      slider.addEventListener('input', function () {
        paint()
        W.setSettings({ targetRetention: opts[Number(slider.value)] })
      })
      paint()
      var scale = W.h(
        'div',
        { class: 'row', style: { justifyContent: 'space-between', fontSize: '12px', color: 'var(--muted-fg)' } },
        W.h('span', {}, '85% 冲刺'), W.h('span', {}, '90% 默认'), W.h('span', {}, '95% 长期'),
      )
      return fieldBlock(
        '复习节奏',
        W.h('div', { class: 'col', style: { gap: '2px' } }, W.h('div', { class: 'row' }, slider, readout), scale),
        '间隔重复按「目标记住率」排期: 冲刺阶段调低(复习更勤), 长期积累调高(间隔更长)',
      )
    }

    function setupScreen() {
      var subjectItems = [{ v: '', label: '全部' }]
      for (var i = 0; i < W.data.subjects.length; i++) subjectItems.push({ v: W.data.subjects[i].slug, label: W.data.subjects[i].name })
      var segSubject = segGroup(subjectItems, state.slug, function (v) { state.slug = v })
      var segCount = segGroup(
        [{ v: 10, label: '10 张' }, { v: 20, label: '20 张' }, { v: 30, label: '30 张' }],
        state.count,
        function (v) { state.count = v },
      )
      var quickCb = W.h('input', { type: 'checkbox' })
      quickCb.checked = state.quick
      quickCb.addEventListener('change', function () { state.quick = quickCb.checked })

      var startBtn = W.ui.btn('开始复习', { variant: 'primary', size: 'lg', icon: 'play', onClick: startSession })
      startBtn.style.width = '100%'

      return [
        pageHead('layers', '闪卡复习', '到期卡片优先, 随机卡片补齐; 自评驱动间隔重复(FSRS), 记忆更牢固'),
        summaryCard(),
        W.ui.card(
          W.h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
            fieldBlock('学科', segSubject),
            fieldBlock('每组数量', segCount),
            retentionField(),
            W.h('label', { class: 'checkbox-row' }, quickCb, W.h('span', {}, '快闪模式(直接显示内容, 免翻面)')),
          ),
        ),
        W.h('div', { class: 'mt-3' }, startBtn),
      ]
    }

    function render() {
      rootEl.innerHTML = ''
      var parts = []
      if (state.phase === 'setup') parts = setupScreen()
      else if (state.phase === 'study') parts = [studyScreen()]
      else parts = [doneScreen()]
      for (var i = 0; i < parts.length; i++) if (parts[i]) rootEl.appendChild(parts[i])
    }

    render()
  }

  // ================= 2. 智能出题 =================

  W.views.quiz = function (rootEl, view, ctx) {
    var state = {
      phase: 'form', // form | generating | run | result
      subject: '数学', qType: '选择', difficulty: '中等', count: 5,
      bigType: '', bigCustom: false, bigCustomText: '', suggestions: [], suggesting: false,
      chapters: new Set(), note: '',
      loading: false, genDone: 0, genTotal: 0,
      questions: null, meta: null, calibNote: null,
      idx: 0, picked: null, written: '', judged: false, selfDone: false, shownAt: 0, // shownAt: 当前题展示时刻(错因归类用作答时长)
      log: [], wrongTopics: [],
    }

    // 外部跳入预填(错题本「同类题」/统计页「去重练」): {subject, topics, auto}
    var prefill = W.quizPrefill
    W.quizPrefill = null
    var prefillReq = null
    if (prefill && prefill.subject) {
      var subjNames = W.data.subjects.map(function (s) { return s.name })
      if (subjNames.indexOf(prefill.subject) >= 0) state.subject = prefill.subject
      if (prefill.topics && prefill.topics.length) prefillReq = { topics: prefill.topics }
    }

    function updateGenText() {
      var el = W.$('#quiz-gen-text', rootEl)
      if (el) el.textContent = '小知正在出题 (' + Math.min(state.genDone, state.genTotal) + '/' + state.genTotal + ')…'
    }

    function suggestBigTypes(btn) {
      if (state.suggesting) return
      state.suggesting = true
      btn.disabled = true
      btn.textContent = '小知思考中…'
      W.ai.suggestBig({ subject: state.subject })
        .then(function (sugs) {
          state.suggesting = false
          state.suggestions = sugs || []
          state.bigType = ''
          state.bigCustom = false
          state.bigCustomText = ''
          render()
          if (state.suggestions.length) W.toast('小知按校考惯例推荐了 ' + state.suggestions.length + ' 个题型', 'success')
          else W.toast('小知暂时没给出推荐, 已使用默认题型', 'error')
        })
        .catch(function (e) {
          state.suggesting = false
          state.suggestions = []
          render()
          W.toast((e && e.message) || '推荐失败, 已使用默认题型', 'error')
        })
    }

    function generate(reqOverride) {
      if (state.loading) return
      // 大题: 预设题型或自定义题型(不可为空)
      var effBig = effBigType(state)
      if (state.qType === '大题' && state.bigCustom && !effBig) {
        W.toast('请先填写自定义大题题型', 'error')
        return
      }
      var reqCount = Math.max(1, Math.min(MAX_QUESTIONS, state.count || 5))
      var subj = subjectMap()[state.subject]
      var req = { subject: state.subject, qType: state.qType, difficulty: state.difficulty, count: reqCount }
      if (state.qType === '大题' && effBig) req.bigType = effBig
      if (subj && state.chapters.size) {
        var names = []
        for (var i = 0; i < subj.chapters.length; i++) if (state.chapters.has(subj.chapters[i].uid)) names.push(subj.chapters[i].name)
        if (names.length) req.chapters = names
      }
      if (state.note.trim()) req.note = state.note.trim()
      if (reqOverride) for (var k in reqOverride) req[k] = reqOverride[k]

      state.count = reqCount
      state.loading = true
      state.phase = 'generating'
      state.genDone = 0
      state.genTotal = req.count
      render()
      W.ai.quizGenerate(req, function (done, total) {
        state.genDone = done
        state.genTotal = total
        updateGenText()
      }).then(function (res) {
        state.loading = false
        var qs = res && res.questions ? res.questions : []
        if (!qs.length) {
          W.toast('这组参数没能出好题, 换个条件再试', 'error')
          state.phase = 'form'
          render()
          return
        }
        state.questions = qs
        state.meta = { subject: req.subject, qType: req.qType, difficulty: req.difficulty, bigType: req.bigType || '' }
        state.calibNote = (res && res.calibNote) || null
        state.idx = 0
        state.picked = null
        state.written = ''
        state.judged = false
        state.selfDone = false
        state.log = []
        state.wrongTopics = []
        state.shownAt = Date.now()
        state.phase = 'run'
        render()
      }).catch(function (e) {
        state.loading = false
        W.toast((e && e.message) || '出题失败, 请稍后重试', 'error')
        state.phase = 'form'
        render()
      })
    }

    function finalize(grade) {
      var q = state.questions[state.idx]
      var meta = state.meta
      state.judged = true
      var userAnswer = ''
      // 大题允许留空(在草稿纸上完成后对照自评), 留空不算「未作答」(否则会被误判为审题错)
      if (meta.qType === '选择') userAnswer = state.picked != null ? LETTERS[state.picked] : ((state.written || '').trim() || '(未作答)')
      else userAnswer = (state.written || '').trim() || (meta.qType === '大题' ? '(草稿纸上作答)' : '(未作答)')
      if (grade === 'wrong') {
        // 选择题的作答是字母, 附带选项原文供错因归类(题干含运算符且选项含数字 → 计算错)
        var optTexts = q.options && q.options.length === 4
          ? { userAnswerText: state.picked != null ? q.options[state.picked] : '', answerText: q.options[LETTERS.indexOf(q.answer)] != null ? q.options[LETTERS.indexOf(q.answer)] : '' }
          : null
        W.addWrongQuestion(Object.assign({
          subject: meta.subject, topic: q.topic, qType: meta.qType, difficulty: meta.difficulty,
          stem: q.stem, options: q.options, figure: q.figure, answer: q.answer, analysis: q.analysis,
          userAnswer: userAnswer,
          durationMs: state.shownAt ? Date.now() - state.shownAt : 0, // 从题目展示到提交的毫秒数(错因归类: <5s 判审题)
        }, optTexts))
        state.wrongTopics.push(q.topic)
      }
      state.log.push({ q: q, grade: grade })
      W.bumpActivity('quizzes', 1) // 每道已作答题目计一次练习
      render()
    }

    function submitCurrent() {
      if (state.judged) return
      var q = state.questions[state.idx]
      var meta = state.meta
      var grade = W.gradeQuestion(meta.qType, q, state.picked, state.written)
      if (grade === 'unanswered') {
        W.toast('请先作答再提交', 'error')
        return
      }
      finalize(grade)
    }

    function revealBig() {
      if (state.judged) return
      state.judged = true
      state.selfDone = false
      render()
    }

    function selfMark(ok) {
      if (state.selfDone) return
      state.selfDone = true
      finalize(ok ? 'correct' : 'wrong')
    }

    function nextQuestion() {
      state.idx++
      state.picked = null
      state.written = ''
      state.judged = false
      state.selfDone = false
      state.shownAt = Date.now()
      if (state.idx >= state.questions.length) state.phase = 'result'
      render()
    }

    function runScreen() {
      var q = state.questions[state.idx]
      var meta = state.meta
      var N = state.questions.length
      var i = state.idx
      var useOptions = meta.qType === '选择' && q.options && q.options.length === 4
      var useInput = !useOptions && (meta.qType === '填空' || meta.qType === '选择')
      var isBig = meta.qType === '大题'

      var head = W.h(
        'div',
        { class: 'quiz-progress-row' },
        W.h('div', { style: { flex: '1' } }, W.ui.progress(((i + (state.judged && !isBig ? 1 : 0)) / N) * 100)),
        W.h('span', { class: 'small', style: { whiteSpace: 'nowrap', fontWeight: '600' } }, '第 ' + (i + 1) + ' / ' + N + ' 题'),
      )

      var card = W.h(
        'div',
        { class: 'card quiz-q-card', style: { padding: '20px' } },
        W.h(
          'div',
          { class: 'row-wrap mb-1' },
          W.ui.badge(qTypeLabel(meta.qType), 'badge-primary'),
          quizDiffBadge(meta.difficulty),
          W.h('span', { class: 'muted small', style: { marginLeft: 'auto' } }, '考点: ' + (q.topic || '综合')),
        ),
        W.h('div', { class: 'quiz-stem' }, q.stem),
      )
      var fig = figureBox(q.figure)
      if (fig) card.appendChild(fig)

      // 选择题: 选项 + 提交
      if (useOptions) {
        var opts = W.h('div', { class: 'quiz-options' })
        for (var oi = 0; oi < q.options.length; oi++) {
          ;(function (idx2, text) {
            var b = W.h(
              'button',
              {
                class: 'quiz-option',
                type: 'button',
                onclick: function () {
                  if (!state.judged) { state.picked = idx2; paintOpts() }
                },
              },
              W.h('span', { class: 'opt-letter' }, LETTERS[idx2]),
              W.h('span', { class: 'flex-1' }, text),
            )
            b.__oi = idx2
            opts.appendChild(b)
          })(oi, q.options[oi])
        }
        function paintOpts() {
          for (var p = 0; p < opts.children.length; p++) {
            var b = opts.children[p]
            b.classList.toggle('picked', !state.judged && b.__oi === state.picked)
            b.classList.toggle('correct', state.judged && LETTERS[b.__oi] === q.answer)
            b.classList.toggle('wrong', state.judged && b.__oi === state.picked && LETTERS[b.__oi] !== q.answer)
            if (state.judged) b.disabled = true
          }
        }
        paintOpts()
        card.appendChild(opts)
      }

      // 填空(或无选项的选择): 输入 + 提交
      if (useInput) {
        var input = W.h('input', { class: 'input quiz-answer-input', placeholder: '在此写下你的答案', 'aria-label': '第 ' + (i + 1) + ' 题作答' })
        if (state.judged) input.disabled = true
        input.value = state.written
        input.addEventListener('input', function () { state.written = input.value })
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submitCurrent() })
        card.appendChild(input)
      }

      // 大题: 文本区 + 对照参考答案
      if (isBig) {
        var ta = W.h('textarea', { class: 'textarea', rows: '5', placeholder: '先在草稿纸上完成, 再对照参考答案(此处可留空)', 'aria-label': '第 ' + (i + 1) + ' 题作答' })
        if (state.judged) ta.disabled = true
        ta.value = state.written
        ta.addEventListener('input', function () { state.written = ta.value })
        card.appendChild(ta)
      }

      if (!state.judged) {
        card.appendChild(
          W.h('div', { class: 'row mt-3' },
            W.ui.btn(isBig ? '对照参考答案' : '提交本题', { variant: 'primary', icon: isBig ? 'eye' : 'check', onClick: isBig ? revealBig : submitCurrent })),
        )
      } else {
        // 判定/解析面板
        var okBadge = null
        if (!isBig || state.selfDone) {
          var g = isBig ? state.log[state.log.length - 1].grade : W.gradeQuestion(meta.qType, q, state.picked, state.written)
          okBadge = W.h(
            'span',
            { class: 'badge ' + (g === 'correct' ? 'badge-success' : 'badge-danger'), style: { marginRight: '8px' } },
            g === 'correct' ? '答对了' : '答错了',
          )
        }
        var panel = W.h('div', { class: 'quiz-analysis' })
        if (okBadge) panel.appendChild(okBadge)
        if (useOptions) {
          var pickedLetter = state.picked != null ? LETTERS[state.picked] : null
          panel.appendChild(
            W.h('div', { style: { fontWeight: '700' } },
              '正确答案: ' + q.answer + (pickedLetter && pickedLetter !== q.answer ? ' · 你选了 ' + pickedLetter : pickedLetter === q.answer ? ' · 选对了' : '')),
          )
        } else if (useInput) {
          panel.appendChild(W.h('div', { style: { fontWeight: '700' } }, '参考答案: ' + q.answer))
          panel.appendChild(W.h('div', { class: 'muted', style: { fontSize: '13px' } }, '你的作答: ' + ((state.written || '').trim() || '(未作答)')))
        } else {
          panel.appendChild(W.h('div', { style: { fontWeight: '700' } }, '参考解答:'))
          panel.appendChild(W.h('div', { style: { whiteSpace: 'pre-wrap' } }, q.answer))
        }
        if (q.analysis) {
          panel.appendChild(W.h('div', { class: 'muted', style: { marginTop: '8px', fontSize: '13px', whiteSpace: 'pre-wrap', borderTop: '1px dashed var(--border)', paddingTop: '8px' } }, '解析: ' + q.analysis))
        }
        card.appendChild(panel)

        // 大题自评
        if (isBig && !state.selfDone) {
          card.appendChild(
            W.h(
              'div',
              { class: 'rating-row' },
              W.h('button', { class: 'btn btn-outline rating-btn', style: { color: 'var(--success)' }, onclick: function () { selfMark(true) } },
                W.icon('check-circle', 17), W.h('span', { class: 'lbl' }, '我答对了')),
              W.h('button', { class: 'btn btn-outline rating-btn', style: { color: 'var(--danger)' }, onclick: function () { selfMark(false) } },
                W.icon('x', 17), W.h('span', { class: 'lbl' }, '我答错了')),
            ),
          )
        } else {
          var isLast = i + 1 >= N
          var nextBtn = W.ui.btn(isLast ? '查看结果' : '下一题', { variant: 'primary', icon: isLast ? 'bar-chart' : 'chevron-right', onClick: nextQuestion })
          nextBtn.style.flex = '1'
          card.appendChild(W.h('div', { class: 'mt-3' }, nextBtn))
        }
      }

      return W.h('div', {}, head, card)
    }

    function resultCell(num, label, color) {
      return W.h(
        'div',
        { class: 'card card-pad-sm quiz-result-cell' },
        W.h('div', { class: 'num', style: { color: color } }, String(num)),
        W.h('div', { class: 'muted small', style: { marginTop: '2px' } }, label),
      )
    }

    function resultScreen() {
      var total = state.questions.length
      var correct = 0, wrong = 0
      for (var i = 0; i < state.log.length; i++) {
        if (state.log[i].grade === 'correct') correct++
        else if (state.log[i].grade === 'wrong') wrong++
      }
      var unanswered = total - state.log.length
      var score = total ? Math.round((correct / total) * 100) : 0
      var allRight = correct === total && unanswered === 0

      var card = W.h(
        'div',
        { class: 'card quiz-q-card', style: { padding: '20px' } },
        W.h(
          'div',
          { style: { textAlign: 'center' } },
          W.h('div', { style: { color: allRight ? 'var(--primary)' : 'var(--muted-fg)' } }, W.icon(allRight ? 'trophy' : 'bar-chart', 36)),
          W.h('h2', { style: { fontSize: '19px', margin: '8px 0 0' } }, allRight ? '全部答对, 太棒了!' : '本轮练习完成'),
        ),
      )
      var grid = W.h('div', { class: 'quiz-result-grid' })
      grid.appendChild(resultCell(correct, '答对', 'var(--success)'))
      grid.appendChild(resultCell(wrong, '答错', 'var(--danger)'))
      grid.appendChild(resultCell(unanswered, '未答', 'var(--muted-fg)'))
      grid.appendChild(resultCell(score + '%', '得分率', 'var(--primary)'))
      card.appendChild(grid)
      if (state.calibNote) {
        card.appendChild(W.h('p', { class: 'muted small', style: { display: 'flex', gap: '6px', alignItems: 'center' } }, W.icon('info', 13), state.calibNote))
      }
      card.appendChild(
        W.h(
          'div',
          { class: 'row-wrap mt-2' },
          W.ui.btn('再来一组', { variant: 'primary', icon: 'refresh', onClick: function () { generate() } }),
          state.wrongTopics.length
            ? W.ui.btn('错题重练', { variant: 'outline', icon: 'book-x', onClick: function () { generate({ topics: dedupe(state.wrongTopics), count: state.questions.length }) } })
            : null,
          W.ui.btn('返回设置', { variant: 'ghost', onClick: function () { state.phase = 'form'; render() } }),
        ),
      )

      var list = W.h('div', { class: 'list-stack mt-3', style: { maxWidth: '760px', margin: '18px auto 0' } })
      for (var qi = 0; qi < state.questions.length; qi++) {
        var entry = state.log[qi]
        var g = entry ? entry.grade : null
        list.appendChild(
          W.h(
            'div',
            { class: 'card card-pad-sm row', style: { gap: '10px', alignItems: 'flex-start' } },
            W.h('span', { style: { color: g === 'correct' ? 'var(--success)' : g === 'wrong' ? 'var(--danger)' : 'var(--muted-fg)', marginTop: '2px' } },
              W.icon(g === 'correct' ? 'check-circle' : g === 'wrong' ? 'x' : 'circle', 16)),
            W.h(
              'div',
              { class: 'flex-1', style: { minWidth: '0' } },
              W.h('div', { class: 'small', style: { fontWeight: '600' } }, '第 ' + (qi + 1) + ' 题 · ' + (state.questions[qi].topic || '综合')),
              W.h('div', { class: 'muted small', style: { display: '-webkit-box', WebkitLineClamp: '2', WebkitBoxOrient: 'vertical', overflow: 'hidden', marginTop: '2px' } }, state.questions[qi].stem),
            ),
          ),
        )
      }
      return [card, list]
    }

    function generatingScreen() {
      return W.h(
        'div',
        { class: 'flashcard-wrap' },
        W.ui.card(
          W.h(
            'div',
            { style: { textAlign: 'center', padding: '18px 0' } },
            W.h('div', { style: { color: 'var(--primary)', display: 'flex', justifyContent: 'center' } }, spinner(30)),
            W.h('p', { id: 'quiz-gen-text', style: { marginTop: '12px', fontWeight: '600' } }, '小知正在出题 (0/' + state.genTotal + ')…'),
            W.h('p', { class: 'muted small' }, '命题需要一点时间, 请稍候'),
          ),
        ),
        !W.ai.hasAI() ? W.h('div', { class: 'mt-2' }, noAiLine()) : null,
      )
    }

    function formScreen() {
      var subj = subjectMap()[state.subject]
      var selSubject = W.h('select', { class: 'select', 'aria-label': '学科' })
      for (var i = 0; i < W.data.subjects.length; i++) selSubject.appendChild(W.h('option', { value: W.data.subjects[i].name }, W.data.subjects[i].name))
      selSubject.value = state.subject
      selSubject.addEventListener('change', function () {
        state.subject = selSubject.value
        state.bigType = ''
        state.bigCustom = false
        state.bigCustomText = ''
        state.suggestions = []
        state.chapters.clear()
        render()
      })

      var segQType = segGroup(
        [{ v: '选择', label: '选择' }, { v: '填空', label: '填空' }, { v: '大题', label: '大题' }],
        state.qType,
        function (v) { state.qType = v; render() },
      )
      var segDiff = segGroup(
        [{ v: '简单', label: '简单' }, { v: '中等', label: '中等' }, { v: '困难', label: '困难' }],
        state.difficulty,
        function (v) { state.difficulty = v },
      )
      // 题量: 高度自定义(1~20 题任意值, 可点按也可直接输入)
      var countCtl = countStepper({
        get: function () { return state.count },
        set: function (v) { state.count = v },
        min: 1, max: MAX_QUESTIONS,
        label: '题量',
      })

      var noteInput = W.h('input', { class: 'input', placeholder: '备注: 如「侧重计算」', value: state.note, 'aria-label': '出题备注' })
      noteInput.addEventListener('input', function () { state.note = noteInput.value })

      var startBtn = W.ui.btn('开始出题', { variant: 'primary', size: 'lg', icon: 'sparkles', onClick: function () { generate() } })
      startBtn.style.width = '100%'

      var topFields = W.h(
        'div',
        { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '14px' } },
        fieldBlock('学科', selSubject),
        fieldBlock('题型', segQType),
        fieldBlock('难度', segDiff),
        fieldBlock('题量', countCtl, '可点箭头或直接输入, 最多 ' + MAX_QUESTIONS + ' 题'),
      )

      var kids = [topFields]
      if (state.qType === '大题') {
        kids.push(W.h('div', { class: 'mt-3' }, bigTypeField(state, suggestBigTypes)))
      }
      if (subj) {
        kids.push(W.h('div', { class: 'mt-3' }, fieldBlock('出题范围(可多选, 不选即全科)', chapterPicker(subj, state.chapters))))
      }
      kids.push(W.h('div', { class: 'mt-3' }, fieldBlock('备注(可选)', noteInput)))
      if (!W.ai.hasAI()) kids.push(W.h('div', { class: 'mt-3' }, noAiLine()))

      return [
        pageHead('sparkles', '智能出题', '按学科、范围、难度定制自测题; 答错的题自动进入错题本'),
        W.ui.card(W.h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, kids)),
        W.h('div', { class: 'mt-3' }, startBtn),
      ]
    }

    function render() {
      rootEl.innerHTML = ''
      var parts = []
      if (state.phase === 'form') parts = formScreen()
      else if (state.phase === 'generating') parts = [generatingScreen()]
      else if (state.phase === 'run') parts = [runScreen()]
      else parts = resultScreen()
      for (var i = 0; i < parts.length; i++) if (parts[i]) rootEl.appendChild(parts[i])
    }

    render()
    // 预填请求自动开始出题(同类题场景)
    if (prefillReq) generate(prefillReq)
  }

  // ================= 3. 错题本 =================

  /** 统计页「错因四象限」点击格子 → 预设错题本筛选({subject, errTag}) */
  var wrongbookPrefill = null

  /** 错因徽章配色(六类; 空则「综合」) */
  function errBadge(tag) {
    var t = W.errTagOf(tag ? { errTag: tag } : null)
    var cls = { '概念': 'badge-primary', '计算': 'badge-warning', '审题': 'badge-info', '记忆': 'badge-soft', '实验操作': 'badge-success', '表达': 'badge-danger' }[t] || 'badge-soft'
    return W.h('span', { class: 'badge ' + cls, title: '错因: ' + t }, '错因 · ' + t)
  }

  /** 按知识点标题找上下文(精确匹配优先, 其次互含; topic 为空返回 null) */
  function findKpByTopic(subjectName, topic) {
    topic = (topic || '').trim()
    if (!topic) return null
    var s = null
    for (var i = 0; i < W.data.subjects.length; i++) if (W.data.subjects[i].name === subjectName) { s = W.data.subjects[i]; break }
    if (!s) return null
    var fuzzy = null
    for (var ci = 0; ci < s.chapters.length; ci++) {
      var kps = s.chapters[ci].kps || []
      for (var ki = 0; ki < kps.length; ki++) {
        var kp = kps[ki]
        if (kp.title === topic) return { kp: kp, chapter: s.chapters[ci], subject: s }
        if (!fuzzy && (kp.title.indexOf(topic) >= 0 || topic.indexOf(kp.title) >= 0)) fuzzy = { kp: kp, chapter: s.chapters[ci], subject: s }
      }
    }
    return fuzzy
  }

  W.views.wrongbook = function (rootEl, view, ctx) {
    var state = { tab: 'pending', subject: '全部', errTag: '全部', expanded: {} }
    if (wrongbookPrefill) {
      state.subject = wrongbookPrefill.subject || '全部'
      state.errTag = wrongbookPrefill.errTag || '全部'
      wrongbookPrefill = null
    }
    var listWrap = null

    function allRecords() {
      return Object.keys(W.store.wrongQuestions).map(function (id) { return W.store.wrongQuestions[id] })
    }

    function records() {
      var list = state.tab === 'pending'
        ? W.selectPendingWrong()
        : state.tab === 'due'
          ? W.selectDueWrongReview()
          : W.selectResolvedWrong()
      if (state.subject !== '全部') {
        list = list.filter(function (q) { return q.subject === state.subject })
      }
      if (state.errTag !== '全部') {
        list = list.filter(function (q) { return W.errTagOf(q) === state.errTag })
      }
      return list
    }

    function subjectOptions() {
      var counts = {}
      for (var i = 0; i < allRecords().length; i++) {
        var s = allRecords()[i].subject
        counts[s] = (counts[s] || 0) + 1
      }
      return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] })
    }

    function findError(q, btn) {
      if (!W.ai.hasAI()) {
        W.toast('未配置 AI 服务: 点右上角「小知」悬浮球可以设置, 配置后即可用 AI 找错', 'error')
        return
      }
      if (btn) { btn.disabled = true; btn.textContent = '小知诊断中…' }
      W.ai.findError({
        subject: q.subject, topic: q.topic, qType: q.qType, stem: q.stem,
        options: q.options, userAnswer: q.userAnswer, answer: q.answer, analysis: q.analysis,
      }).then(function (text) {
        W.modal({
          title: '小知的错题诊断',
          content: W.h('div', { style: { whiteSpace: 'pre-wrap', lineHeight: '1.9', fontSize: '14px' } }, String(text || '')),
          cancelText: '关闭',
        })
      }).catch(function (e) {
        W.toast((e && e.message) || '诊断失败, 请稍后重试', 'error')
      }).then(function () { renderList() })
    }

    /** AI 变式题: 走小知出同考点变式; AI 不可用/配额耗尽时降级为本地同考点要点自测(功能不塌) */
    function askVariants(q) {
      if (!W.ai.hasAI()) {
        localVariants(q)
        return
      }
      W.ai.ask('我刚做错了这道' + q.subject + '题, 请出 3 道同考点的变式题(数值/情境可变, 难度梯度变化), 每题附答案与简要解析:\n' + String(q.stem || '').slice(0, 400))
    }

    /** 本地变式降级: 同考点知识点要点挖空自测(零 AI 调用) */
    function localVariants(q) {
      var qs = W.localQuiz({ subject: q.subject, topics: q.topic ? [q.topic] : [], chapters: [], qType: '填空', difficulty: '中等' }, 3)
      if (!qs.length) {
        W.toast('当前无 AI 服务, 且该考点的本地题库也用完了; 可到「出题」页把范围放宽重练', 'error', 4500)
        return
      }
      W.toast('当前为离线兜底模式: 已用本机题库生成 3 道「' + (q.topic || q.subject) + '」要点自测题', 'info', 4500)
      W.quizPrefill = null
      var box = W.h('div', { class: 'col', style: { gap: '10px' } })
      qs.forEach(function (item, i) {
        box.appendChild(
          W.h('details', { class: 'card card-pad-sm' },
            W.h('summary', { style: { cursor: 'pointer', fontWeight: '600' } }, (i + 1) + '. ' + item.stem.split('\n')[0].slice(0, 80)),
            W.h('div', { class: 'small muted mt-1', style: { whiteSpace: 'pre-wrap' } }, '答案: ' + item.answer + '\n' + (item.analysis || '')),
          ),
        )
      })
      W.modal({ title: '同考点自测(离线兜底)', content: box, cancelText: '关闭' })
    }

    /** 同类题: 跳到出题页按考点定向出题 */
    function similarQuiz(q) {
      if (!q.topic) {
        W.toast('这道题没有记录考点, 无法定向出同类题', 'error')
        return
      }
      W.quizPrefill = { subject: q.subject, topics: [q.topic], auto: true }
      W.go('quiz')
    }

    /**
     * 查前置(C3): 懒加载 data/kp-deps.js, 按考点定位知识点; 若连错 ≥2 次且前置知识点有未学 → 弹「先补《XXX》」,
     * 否则提示前置已掌握、问题在当前知识点本身。
     */
    function checkPrereq(q, btn) {
      if (btn) btn.disabled = true
      var subj = subjectMap()[q.subject]
      function failed(e) {
        if (btn) btn.disabled = false
        console.error('查前置失败:', e)
        W.toast('前置依赖数据加载失败: ' + ((e && e.message) || '请稍后重试'), 'error', 4500)
      }
      function ensureSubject() {
        return subj && !W.subjectLoaded(subj.slug) ? W.loadSubject(subj.slug) : Promise.resolve()
      }
      ensureSubject()
        .then(function () { return W.loadScript('data/kp-deps.js') })
        .then(function () {
          if (btn) btn.disabled = false
          var found = findKpByTopic(q.subject, q.topic)
          if (!found) {
            W.toast('未在知识库中找到「' + (q.topic || q.subject) + '」对应的知识点, 无法定位前置', 'error', 4000)
            return
          }
          var deps = (window.WGZX_KP_DEPS || {})[found.kp.uid] || []
          var missing = deps.filter(function (uid) { return !(uid in W.store.learned) })
          showPrereqModal(q, found, deps, missing)
        })
        .catch(failed)
    }

    function showPrereqModal(q, found, deps, missing) {
      var kp = found.kp
      var repeated = (q.wrongCount || 1) >= 2
      var modalRef = null
      var body = W.h('div', { class: 'col', style: { gap: '10px' } })
      function goKp(uid) {
        if (modalRef) modalRef.close()
        W.go('kp', { uid: uid })
      }
      function kpTitle(uid) {
        var c = W.data.getKP(uid)
        return c ? c.kp.title : uid
      }
      body.appendChild(
        W.h('p', { class: 'small', style: { color: 'var(--muted-fg)' } },
          '本题考点《' + kp.title + '》· 已错 ' + (q.wrongCount || 1) + ' 次' +
          (missing.length
            ? (repeated ? ' · 连错 2 次以上, 大概率是前置知识有缺口' : ' · 尚未连错 2 次, 以下为前置知识自查')
            : (repeated ? ' · 连错 2 次以上, 但前置知识均已掌握' : ''))),
      )
      if (!deps.length) {
        body.appendChild(W.h('p', {}, '该知识点暂未登记前置依赖, 问题在当前知识点本身, 建议重学本节后重练本题。'))
      } else if (missing.length) {
        body.appendChild(W.h('p', { style: { fontWeight: '700', fontSize: '15px' } }, '先补《' + kpTitle(missing[0]) + '》'))
        body.appendChild(W.h('p', { class: 'muted small' }, '以下 ' + missing.length + ' 个前置知识点尚未标记已学, 补齐后再回来攻克本题:'))
        var list = W.h('div', { class: 'col', style: { gap: '6px' } })
        for (var i = 0; i < missing.length; i++) {
          ;(function (uid) {
            var ctx2 = W.data.getKP(uid)
            var learnedRow = W.h('div', { class: 'row', style: { gap: '8px', padding: '6px 8px', borderRadius: '8px', background: 'var(--success-soft)', color: 'var(--success)', fontSize: '13px' } },
              W.icon('check-circle', 15), W.h('span', {}, kpTitle(uid) + ' · 已标记已学'))
            var row = W.h(
              'div',
              { class: 'row', style: { gap: '8px', flexWrap: 'wrap', borderBottom: '1px dashed var(--border)', paddingBottom: '6px' } },
              W.h('div', { class: 'flex-1', style: { minWidth: '0' } },
                W.h('div', { style: { fontWeight: '600', fontSize: '13.5px' } }, kpTitle(uid)),
                W.h('div', { class: 'muted small' }, ctx2 ? ctx2.chapter.grade + ' · ' + ctx2.chapter.name : '')),
              W.ui.btn('去看知识点', { variant: 'outline', size: 'sm', icon: 'chevron-right', onClick: function () { goKp(uid) } }),
              W.ui.btn('去标记已学', { variant: 'primary', size: 'sm', icon: 'check', onClick: function () { W.toggleLearned(uid); W.toast('已标记《' + kpTitle(uid) + '》为已学', 'success', 1600); row.replaceWith(learnedRow) } }),
            )
            list.appendChild(row)
          })(missing[i])
        }
        body.appendChild(list)
        body.appendChild(W.h('p', { class: 'muted small' }, '掌握后可在知识点页直接「标记已学」, 也可回到这里重练本题。'))
      } else {
        body.appendChild(W.h('p', { style: { fontWeight: '600' } }, '前置知识已掌握, 问题在当前知识点本身, 建议重学本节。'))
        var mastered = W.h('div', { class: 'row-wrap', style: { gap: '6px' } })
        for (var j = 0; j < deps.length; j++) mastered.appendChild(W.ui.badge(kpTitle(deps[j]), 'badge-success'))
        body.appendChild(mastered)
      }
      body.appendChild(
        W.h('div', { class: 'row-wrap', style: { marginTop: '4px' } },
          W.ui.btn('重学本节《' + kp.title + '》', { variant: 'primary', icon: 'book-open', onClick: function () { goKp(kp.uid) } }),
          W.ui.btn('重练本题', { variant: 'outline', icon: 'refresh', onClick: function () { if (modalRef) modalRef.close(); openRetest(q) } }),
        ),
      )
      modalRef = W.modal({ title: '查前置 · ' + kp.title, content: body, wide: true, cancelText: '关闭', onClose: function () { render() } })
    }

    /** 错题重练(弹窗内作答, 结果驱动艾宾浩斯排程) */
    function openRetest(q) {
      var st = { picked: null, written: '', judged: false, passed: false, graduated: false }
      var isChoice = q.qType === '选择' && q.options && q.options.length === 4
      var isBig = q.qType === '大题'
      var body = W.h('div')
      var modalRef = null

      function applyResult(passed, userAnswer) {
        var r = W.retestWrong(q.id, passed, userAnswer)
        st.judged = true
        st.passed = passed
        st.graduated = r === 'graduated'
        paint()
        if (st.graduated) W.toast('连续 5 轮巩固全部通过, 已自动归入已攻克', 'success')
        else if (passed) W.toast('本轮巩固通过, 间隔拉长进入下一轮', 'success')
      }

      function paint() {
        body.innerHTML = ''
        body.appendChild(W.h('div', { style: { whiteSpace: 'pre-wrap', fontSize: '14px', lineHeight: '1.85' } }, q.stem))
        if (isChoice && !st.judged) {
          var opts = W.h('div', { class: 'quiz-options' })
          for (var oi = 0; oi < q.options.length; oi++) {
            ;(function (idx2, text) {
              var b = W.h('button', {
                class: 'quiz-option', type: 'button',
                onclick: function () { st.picked = idx2; paint2() },
              }, W.h('span', { class: 'opt-letter' }, LETTERS[idx2]), W.h('span', { class: 'flex-1' }, text))
              b.__oi = idx2
              opts.appendChild(b)
            })(oi, q.options[oi])
          }
          function paint2() {
            for (var p = 0; p < opts.children.length; p++) {
              opts.children[p].classList.toggle('picked', opts.children[p].__oi === st.picked)
            }
          }
          body.appendChild(opts)
        }
        if (q.qType === '填空' && !st.judged) {
          var input = W.h('input', { class: 'input', placeholder: '在此写下你的答案', 'aria-label': '重练作答' })
          input.value = st.written
          input.addEventListener('input', function () { st.written = input.value })
          input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit() })
          body.appendChild(input)
        }
        if (isBig && !st.judged) {
          body.appendChild(
            W.h('div', { class: 'quiz-analysis', style: { marginTop: '10px' } },
              W.h('div', { style: { fontWeight: '700' } }, '参考解答(先自己完成再对照):'),
              W.h('div', { style: { whiteSpace: 'pre-wrap', fontSize: '13.5px' } }, q.answer)),
          )
        }
        if (!st.judged) {
          var foot = W.h('div', { class: 'row-wrap mt-2', style: { justifyContent: 'flex-end' } })
          if (isBig) {
            foot.appendChild(W.ui.btn('我又错了', { variant: 'danger-outline', icon: 'x', onClick: function () { applyResult(false, st.written) } }))
            foot.appendChild(W.ui.btn('我对了', { variant: 'primary', icon: 'check-circle', onClick: function () { applyResult(true, st.written) } }))
          } else {
            foot.appendChild(W.ui.btn('提交', { variant: 'primary', icon: 'check', onClick: submit }))
          }
          body.appendChild(foot)
        } else {
          var panel = W.h('div', { class: 'quiz-analysis' },
            W.h('span', { class: 'badge ' + (st.passed ? 'badge-success' : 'badge-danger'), style: { marginRight: '8px' } }, st.passed ? (st.graduated ? '毕业了! 已攻克' : '本轮通过') : '又错了, 重新计时'))
          if (isChoice) panel.appendChild(W.h('div', { style: { fontWeight: '700' } }, '正确答案: ' + q.answer + (st.picked != null && LETTERS[st.picked] !== q.answer ? ' · 你选了 ' + LETTERS[st.picked] : '')))
          else if (!isBig) panel.appendChild(W.h('div', { style: { fontWeight: '700' } }, '参考答案: ' + q.answer))
          if (q.analysis) panel.appendChild(W.h('div', { class: 'muted', style: { fontSize: '13px', marginTop: '6px', whiteSpace: 'pre-wrap' } }, '解析: ' + q.analysis))
          body.appendChild(panel)
        }
      }

      function submit() {
        if (st.judged) return
        var grade = W.gradeQuestion(q.qType, { options: q.options, answer: q.answer }, st.picked, st.written)
        if (grade === 'unanswered') { W.toast('请先作答再提交', 'error'); return }
        applyResult(grade === 'correct', st.picked != null ? LETTERS[st.picked] : st.written)
      }

      modalRef = W.modal({
        title: '错题重练 · ' + (q.topic || q.subject),
        content: body,
        cancelText: '关闭',
        onClose: function () { render() },
      })
      paint()
    }

    function recordCard(q) {
      var subj = subjectMap()[q.subject]
      var open = !!state.expanded[q.id]
      var stemStyle = open
        ? { whiteSpace: 'pre-wrap', fontSize: '14px', lineHeight: '1.8' }
        : { display: '-webkit-box', WebkitLineClamp: '6', WebkitBoxOrient: 'vertical', overflow: 'hidden', whiteSpace: 'pre-wrap', fontSize: '14px', lineHeight: '1.8' }

      var toggle = null
      if (q.stem.length > 90) {
        toggle = W.h('button', { class: 'section-more', onclick: function () { state.expanded[q.id] = !open; renderList() } },
          open ? '收起' : '展开', W.icon(open ? 'chevron-down' : 'chevron-right', 12))
      }

      var retestBtn = W.ui.btn('重练本题', { variant: 'primary', size: 'sm', icon: 'refresh', onClick: function () { openRetest(q) } })
      var similarBtn = W.ui.btn('同类题', { variant: 'outline', size: 'sm', icon: 'layers', title: '按考点定向出同类题', onClick: function () { similarQuiz(q) } })
      var variantBtn = W.ui.btn('AI 变式题', { variant: 'outline', size: 'sm', icon: 'sparkles', title: '让小知出同考点变式题', onClick: function () { askVariants(q) } })
      var aiBtn = W.ui.btn('AI 找错', { variant: 'ghost', size: 'sm', icon: 'sparkles', onClick: function () { findError(q, aiBtn) } })
      var prereqBtn = W.ui.btn('查前置', { variant: 'ghost', size: 'sm', icon: 'layers', title: '检查本题考点的前置知识点是否已掌握', onClick: function () { checkPrereq(q, prereqBtn) } })
      var resolveBtn = state.tab !== 'resolved'
        ? W.ui.btn('标记攻克', { variant: 'secondary', size: 'sm', icon: 'check-circle', onClick: function () { W.setWrongResolved(q.id, true); W.toast('已标记攻克, 继续保持', 'success'); render() } })
        : W.ui.btn('恢复练习', { variant: 'secondary', size: 'sm', icon: 'refresh', onClick: function () { W.setWrongResolved(q.id, false); W.toast('已恢复到待攻克', 'success'); render() } })
      var delBtn = W.ui.btn('删除', {
        variant: 'danger-outline', size: 'sm', icon: 'trash',
        onClick: function () {
          W.confirm({
            title: '删除错题', message: '删除后无法恢复, 确定删除这道错题吗?', okText: '删除', danger: true,
            onOk: function () { W.removeWrongQuestion(q.id); W.toast('已删除', 'success'); render() },
          })
        },
      })

      var stageN = (typeof q.reviewStage === 'number' ? q.reviewStage : 0) + 1
      return W.ui.card(
        W.h(
          'div',
          { class: 'row-wrap' },
          subj ? W.ui.subjectChip(subj) : W.ui.badge(q.subject, 'badge-soft'),
          errBadge(q.errTag),
          q.topic ? W.ui.badge(q.topic, 'badge-primary') : null,
          W.ui.badge(qTypeLabel(q.qType), 'badge-soft'),
          quizDiffBadge(q.difficulty),
          W.h('span', { class: 'badge badge-warning' }, '错 ' + (q.wrongCount || 1) + ' 次'),
          W.h('span', { class: 'badge ' + (stageN > W.WRONG_STAGE_DAYS.length ? 'badge-success' : 'badge-info') }, '巩固第 ' + Math.min(stageN, W.WRONG_STAGE_DAYS.length) + '/' + W.WRONG_STAGE_DAYS.length + ' 轮'),
          W.h('span', { class: 'muted small', style: { marginLeft: 'auto' } }, W.fmtDate(q.lastWrongAt)),
        ),
        W.h('div', { class: 'mt-1', style: stemStyle }, q.stem),
        toggle,
        W.h('div', { class: 'muted small mt-1' }, '你的作答: ' + (q.userAnswer || '(未作答)') + ' · 正确答案: ' + q.answer),
        W.h('div', { class: 'row-wrap mt-2', style: { rowGap: '6px' } }, retestBtn, similarBtn, variantBtn, aiBtn, prereqBtn, resolveBtn, delBtn),
      )
    }

    function renderList() {
      if (!listWrap) return
      listWrap.innerHTML = ''
      var list = records()
      if (!list.length) {
        var filtering = state.subject !== '全部' || state.errTag !== '全部'
        var emptyHint = filtering
          ? '当前筛选(' + [state.subject !== '全部' ? state.subject : null, state.errTag !== '全部' ? '错因 ' + state.errTag : null].filter(Boolean).join(' · ') + ')下没有错题, 试试切换学科、错因或上方标签'
          : state.tab === 'pending'
            ? '去出题页做几道题, 答错的题会自动收进错题本'
            : state.tab === 'due'
              ? '到期的错题重练后会出现在这里(1/2/4/7/15 天五轮巩固)'
              : '把待攻克的错题标记攻克后, 会自动归档到这里'
        listWrap.appendChild(
          W.ui.emptyState(
            'book-x',
            filtering ? '没有符合条件的错题' : state.tab === 'pending' ? '没有待攻克的错题' : state.tab === 'due' ? '今天没有到期的错题' : '还没有已攻克的错题',
            emptyHint,
            filtering
              ? W.ui.btn('清除筛选', { variant: 'primary', onClick: function () { state.subject = '全部'; state.errTag = '全部'; render() } })
              : state.tab === 'pending' ? W.ui.btn('去出题', { variant: 'primary', onClick: function () { W.go('quiz') } }) : null,
          ),
        )
        return
      }
      var stack = W.h('div', { class: 'list-stack' })
      for (var i = 0; i < list.length; i++) stack.appendChild(recordCard(list[i]))
      listWrap.appendChild(stack)
    }

    function clearResolved() {
      var list = W.selectResolvedWrong()
      if (!list.length) {
        W.toast('没有已攻克的错题', 'error')
        return
      }
      W.confirm({
        title: '清空已攻克',
        message: '将删除 ' + list.length + ' 道已攻克的错题记录, 无法恢复。确定清空吗?',
        okText: '清空', danger: true,
        onOk: function () {
          for (var i = 0; i < list.length; i++) W.removeWrongQuestion(list[i].id)
          W.toast('已清空 ' + list.length + ' 道已攻克错题', 'success')
          render()
        },
      })
    }

    function render() {
      rootEl.innerHTML = ''
      var all = allRecords()
      var pendingN = 0
      var dueN = 0
      for (var i = 0; i < all.length; i++) {
        if (!all[i].resolved) {
          pendingN++
          if (W.wrongReviewDueAt(all[i]) <= Date.now()) dueN++
        }
      }
      var resolvedN = all.length - pendingN

      rootEl.appendChild(pageHead('book-x', '错题本', '自动收录错题 · 错因六类自动归类 · 艾宾浩斯五轮巩固(1/2/4/7/15 天) · 重练/同类题/查前置'))

      var sel = W.h('select', { class: 'select', style: { maxWidth: '150px' }, 'aria-label': '按学科筛选' })
      var names = ['全部'].concat(subjectOptions())
      for (var j = 0; j < names.length; j++) sel.appendChild(W.h('option', { value: names[j] }, names[j]))
      sel.value = state.subject
      sel.addEventListener('change', function () { state.subject = sel.value; renderList() })

      // 错因筛选 chips(全部 + 六类, 带数量)
      var errCounts = {}
      var allForErr = allRecords()
      for (var ei = 0; ei < allForErr.length; ei++) {
        var et = W.errTagOf(allForErr[ei])
        errCounts[et] = (errCounts[et] || 0) + 1
      }
      var errItems = [{ v: '全部', label: '全部' }]
      for (var ti = 0; ti < W.WRONG_ERR_TAGS.length; ti++) {
        var tag = W.WRONG_ERR_TAGS[ti]
        errItems.push({ v: tag, label: tag + (errCounts[tag] ? ' ' + errCounts[tag] : '') })
      }
      var errSeg = segGroup(errItems, state.errTag, function (v) { state.errTag = v; renderList() })
      errSeg.setAttribute('aria-label', '按错因筛选')

      var tabSeg = segGroup(
        [
          { v: 'pending', label: '待攻克 ' + pendingN },
          { v: 'due', label: '到期重练 ' + dueN },
          { v: 'resolved', label: '已攻克 ' + resolvedN },
        ],
        state.tab,
        function (v) { state.tab = v; renderList() },
      )

      var wrongPaperBtn = W.ui.btn('生成错题卷', {
        variant: 'outline', size: 'sm', icon: 'printer', title: '把待攻克错题按题型组卷打印',
        disabled: !pendingN || null,
        onClick: function () { W.paperPrefill = 'wrong'; W.go('paper') },
      })

      rootEl.appendChild(
        W.ui.card(
          W.h(
            'div',
            { class: 'row-wrap', style: { justifyContent: 'space-between' } },
            W.h('span', { class: 'small', style: { fontWeight: '600' } }, '共 ' + all.length + ' 道错题 · 待攻克 ' + pendingN + (dueN ? ' · 今日到期 ' + dueN : '')),
            W.h('div', { class: 'row-wrap', style: { rowGap: '6px' } }, wrongPaperBtn,
              resolvedN ? W.ui.btn('清空已攻克', { variant: 'danger-outline', size: 'sm', icon: 'trash', onClick: clearResolved }) : null),
          ),
          W.h('div', { class: 'row-wrap mt-2' }, tabSeg, sel),
          W.h('div', { class: 'mt-2 small muted', style: { marginBottom: '4px' } }, '按错因筛选:'),
          errSeg,
        ),
      )

      listWrap = W.h('div', { class: 'mt-2' })
      rootEl.appendChild(listWrap)
      renderList()
    }

    render()
    var unsub = W.storeSubscribe(W.debounce(function () {
      if (rootEl.isConnected) render()
    }, 300))
    ctx.addCleanup(unsub)
  }

  // ================= 4. 学习统计 =================

  W.views.stats = function (rootEl, view, ctx) {
    function dateKey(d) {
      var m = String(d.getMonth() + 1).padStart(2, '0')
      var day = String(d.getDate()).padStart(2, '0')
      return d.getFullYear() + '-' + m + '-' + day
    }

    function statCard(num, label, icon, color) {
      return W.ui.card(
        W.h('div', { class: 'stat-num', style: color ? { color: color } : null }, String(num)),
        W.h('div', { class: 'stat-label' }, W.icon(icon, 13), label),
        { __cls: 'card-pad-sm' },
      )
    }

    function heatLevel(score) {
      if (score <= 0) return 0
      if (score >= 40) return 4
      if (score >= 20) return 3
      if (score >= 8) return 2
      return 1
    }

    function heatCard() {
      var heat = W.h('div', { class: 'heatmap mt-2' })
      var now = new Date()
      var t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      var monday = new Date(t0)
      monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
      for (var w = 16; w >= 0; w--) {
        var col = W.h('div', { class: 'heatmap-col' })
        for (var i = 0; i < 7; i++) {
          var d = new Date(monday)
          d.setDate(d.getDate() - w * 7 + i)
          if (d > t0) {
            col.appendChild(W.h('div', { class: 'heatmap-cell', style: { visibility: 'hidden' } }))
            continue
          }
          var key = dateKey(d)
          var a = W.store.activityDays[key] || {}
          var score = (a.minutes || 0) + (a.kps || 0) + (a.quizzes || 0) + (a.recites || 0) + (a.recalls || 0)
          var lv = heatLevel(score)
          col.appendChild(W.h('div', { class: W.cls('heatmap-cell', lv ? 'l' + lv : ''), title: key + (score > 0 ? ' · 学习活动 ' + score : ' · 未学习') }))
        }
        heat.appendChild(col)
      }
      var legend = W.h('div', { class: 'row mt-1', style: { justifyContent: 'flex-end', gap: '5px', fontSize: '11px', color: 'var(--muted-fg)' } }, '少')
      for (var l = 1; l <= 4; l++) legend.appendChild(W.h('span', { class: 'heatmap-cell l' + l }))
      legend.appendChild(W.h('span', {}, '多'))
      return W.ui.card(
        W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
          W.h('h3', { style: { fontSize: '15px', margin: '0' } }, '学习热力图'),
          W.h('span', { class: 'muted small' }, '近 17 周 · 颜色越深学习越多')),
        heat, legend,
      )
    }

    /** 章节已学/总数(骨架模式按 uid 规则推导: 学科明细未加载时统计页也不崩, 明细到达后自动精确) */
    function chapterProgress(ch) {
      var uids = W.data.kpUidsOf(ch)
      var learned = 0
      for (var i = 0; i < uids.length; i++) if (uids[i] in W.store.learned) learned++
      return { total: uids.length, learned: learned }
    }

    function masteryCard() {
      var rows = W.h('div', { class: 'mt-1' })
      for (var i = 0; i < W.data.subjects.length; i++) {
        var s = W.data.subjects[i]
        var total = 0, learned = 0
        for (var ci = 0; ci < s.chapters.length; ci++) {
          var p = chapterProgress(s.chapters[ci])
          total += p.total
          learned += p.learned
        }
        var pct = total ? (learned / total) * 100 : 0
        rows.appendChild(
          W.h(
            'div',
            { class: 'mastery-row' },
            W.h('div', { class: 'mastery-ico', style: { background: s.color } }, s.name.slice(0, 1)),
            W.h(
              'div',
              { class: 'mastery-main' },
              W.h('div', { class: 'row1' }, W.h('span', { style: { fontWeight: '600' } }, s.name), W.h('span', { class: 'muted' }, learned + ' / ' + total)),
              W.ui.progress(pct, s.color),
            ),
          ),
        )
      }
      return W.ui.card(W.h('h3', { style: { fontSize: '15px', margin: '0' } }, '各科掌握度'), rows)
    }

    // 学科 × 年级 掌握度热力图(颜色随进度加深, 点击格子进入学科)
    function masteryHeatCard() {
      var grades = W.data.gradeOrder
      var SHORT = { '七年级上册': '七上', '七年级下册': '七下', '八年级上册': '八上', '八年级下册': '八下', '九年级上册': '九上', '九年级下册': '九下', '中考专题': '专题' }
      var table = W.h('table', { class: 'mastery-heat-table' })
      var headRow = W.h('tr', {}, W.h('th', { style: { fontSize: '11px' } }, '学科/年级'))
      for (var gi = 0; gi < grades.length; gi++) headRow.appendChild(W.h('th', {}, SHORT[grades[gi]] || grades[gi]))
      table.appendChild(headRow)
      for (var si = 0; si < W.data.subjects.length; si++) {
        ;(function (s) {
          var tr = W.h('tr', {}, W.h('th', {}, s.name))
          for (var gj = 0; gj < grades.length; gj++) {
            ;(function (grade, short) {
              var total = 0, learned = 0
              for (var ci = 0; ci < s.chapters.length; ci++) {
                var ch = s.chapters[ci]
                if (ch.grade !== grade) continue
                var cp = chapterProgress(ch)
                total += cp.total
                learned += cp.learned
              }
              var td = W.h('td')
              if (total > 0) {
                var pct = Math.round((learned / total) * 100)
                td.appendChild(
                  W.h('div', {
                    class: 'mastery-heat-cell' + (pct === 0 ? ' l0' : ''),
                    style: pct > 0 ? { background: s.color, opacity: 0.25 + 0.75 * pct / 100 } : null,
                    title: s.name + ' · ' + short + ' : 已学 ' + learned + ' / ' + total + ' (' + pct + '%), 点击进入学科',
                    onclick: function () { W.go('subject', { slug: s.slug }) },
                  }, pct === 0 ? '·' : String(pct)),
                )
              }
              tr.appendChild(td)
            })(grades[gj], SHORT[grades[gj]] || grades[gj])
          }
          table.appendChild(tr)
        })(W.data.subjects[si])
      }
      return W.ui.card(
        W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
          W.h('h3', { style: { fontSize: '15px', margin: '0' } }, '学科 × 年级掌握度热力图'),
          W.h('span', { class: 'muted small' }, '颜色越深掌握越多 · 点击格子直达学科')),
        W.h('div', { class: 'mastery-heat mt-2' }, table),
      )
    }

    // 错因四象限: 6 类错因 × 9 学科热力矩阵(颜色深浅按数量) + 规则化结论洞察(零 AI)
    function errMatrixCard() {
      var tags = W.WRONG_ERR_TAGS
      var subjects = W.data.subjects
      var all = Object.keys(W.store.wrongQuestions).map(function (id) { return W.store.wrongQuestions[id] })

      var card = W.ui.card(
        W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
          W.h('h3', { style: { fontSize: '15px', margin: '0' } }, '错因四象限'),
          W.h('span', { class: 'muted small' }, all.length ? '共 ' + all.length + ' 道错题 · 颜色越深错得越多 · 点击格子筛选错题本' : '错因 × 学科')),
      )
      if (!all.length) {
        card.appendChild(
          W.ui.emptyState('target', '还没有错题, 无法归因', '去出题页做几道题: 错题会按「概念 / 计算 / 审题 / 记忆 / 实验操作 / 表达」六类自动归类, 这里会给出针对性的改进建议',
            W.ui.btn('去出题', { variant: 'primary', icon: 'sparkles', onClick: function () { W.go('quiz') } })))
        return card
      }

      // 计数: matrix[tag][subjectName] / tagTotal[tag] / agg[tag]['subject|topic']
      var matrix = {}, tagTotal = {}, agg = {}
      var max = 0
      for (var i = 0; i < all.length; i++) {
        var q = all[i]
        var t = W.errTagOf(q)
        matrix[t] = matrix[t] || {}
        matrix[t][q.subject] = (matrix[t][q.subject] || 0) + 1
        tagTotal[t] = (tagTotal[t] || 0) + 1
        if (max < matrix[t][q.subject]) max = matrix[t][q.subject]
        if (q.topic) {
          agg[t] = agg[t] || {}
          var key = q.subject + '|' + q.topic
          agg[t][key] = (agg[t][key] || 0) + 1
        }
      }

      var table = W.h('table', { class: 'mastery-heat-table', 'aria-label': '错因与学科交叉统计' })
      var headRow = W.h('tr', {}, W.h('th', { style: { fontSize: '11px' } }, '错因/学科'))
      for (var si = 0; si < subjects.length; si++) headRow.appendChild(W.h('th', {}, subjects[si].name.replace('道德与法治', '道法')))
      headRow.appendChild(W.h('th', {}, '合计'))
      table.appendChild(headRow)
      for (var ti = 0; ti < tags.length; ti++) {
        ;(function (tag) {
          var tr = W.h('tr', {}, W.h('th', { scope: 'row' }, tag))
          for (var sj = 0; sj < subjects.length; sj++) {
            ;(function (s) {
              var n = (matrix[tag] && matrix[tag][s.name]) || 0
              var td = W.h('td')
              td.appendChild(
                W.h('div', {
                  class: 'mastery-heat-cell' + (n ? '' : ' l0'),
                  style: n ? { background: s.color, opacity: String(0.3 + 0.7 * (n / max)) } : null,
                  role: n ? 'button' : null,
                  tabindex: n ? '0' : null,
                  title: tag + '错 · ' + s.name + ': ' + n + ' 道' + (n ? ', 点击筛选错题本' : ''),
                  onclick: n ? function () { wrongbookPrefill = { subject: s.name, errTag: tag }; W.go('wrongbook') } : null,
                  onkeydown: n ? function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wrongbookPrefill = { subject: s.name, errTag: tag }; W.go('wrongbook') } } : null,
                }, n ? String(n) : '·'),
              )
              tr.appendChild(td)
            })(subjects[sj])
          }
          tr.appendChild(W.h('td', { class: 'small', style: { fontWeight: '700', textAlign: 'center', whiteSpace: 'nowrap' } }, String(tagTotal[tag] || 0)))
          table.appendChild(tr)
        })(tags[ti])
      }
      card.appendChild(W.h('div', { class: 'mastery-heat mt-2' }, table))

      // 结论性洞察(纯规则模板)
      var insights = errInsights(all, agg)
      var box = W.h('div', { class: 'mt-2', style: { display: 'flex', flexDirection: 'column', gap: '8px' } })
      box.appendChild(W.h('div', { class: 'small', style: { fontWeight: '700' } }, '结论性洞察'))
      for (var ii = 0; ii < insights.length; ii++) {
        ;(function (ins) {
          box.appendChild(
            W.h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '10px', padding: '8px 10px', borderRadius: '10px', background: ins.primary ? 'var(--primary-soft)' : 'var(--muted)', fontSize: '13px', lineHeight: '1.6' } },
              W.h('span', { style: { color: ins.primary ? 'var(--primary)' : 'var(--muted-fg)', marginTop: '2px' } }, W.icon(ins.primary ? 'lightbulb' : 'info', 15)),
              W.h('div', { class: 'flex-1', style: { minWidth: '0' } }, ins.text),
              ins.action ? W.ui.btn(ins.action.label, { variant: 'outline', size: 'sm', icon: ins.action.icon, onClick: ins.action.onClick }) : null,
            ),
          )
        })(insights[ii])
      }
      card.appendChild(box)
      return card
    }

    /** 该错因下聚合最高的 subject|topic(含章节名, 学科已加载时可取到) */
    function topTopicOf(agg, tag) {
      var m = agg && agg[tag]
      if (!m) return null
      var best = null
      for (var k in m) if (!best || m[k] > m[best]) best = k
      if (!best) return null
      var parts = best.split('|')
      var found = findKpByTopic(parts[0], parts[1])
      return { subject: parts[0], topic: parts[1], n: m[best], chapter: found ? found.chapter.name : '' }
    }

    var ERR_HINTS = {
      '审题': '每题读两遍题干再作答, 未作答也算审题错',
      '计算': '先列公式再代数, 算完回代检验',
      '记忆': '用背诵打卡 + 闪卡间隔复习巩固',
      '实验操作': '到虚拟实验室按步骤重做实验, 逐步纠正丢分操作',
      '表达': '用模拟面试练习口述表达, 按「结论 + 依据 + 联系实际」作答',
    }

    /** 规则化洞察: 最高占比错因 ≥35% 给针对性结论; 否则给分散型总结; 其余 ≥20% 的错因附简短建议 */
    function errInsights(list, agg) {
      var total = list.length
      var counts = {}
      for (var i = 0; i < list.length; i++) { var t = W.errTagOf(list[i]); counts[t] = (counts[t] || 0) + 1 }
      var ranked = Object.keys(counts)
        .map(function (t) { return { tag: t, n: counts[t], pct: Math.round((counts[t] / total) * 100) } })
        .sort(function (a, b) { return b.n - a.n })
      var out = [{ text: '错因占比: ' + ranked.map(function (r) { return r.tag + ' ' + r.pct + '%' }).join(' · ') + '(共 ' + total + ' 道)', primary: false }]

      function actionFor(tag, focus) {
        if (tag === '概念' && focus) {
          return { label: '去重练', icon: 'refresh', onClick: function () { W.quizPrefill = { subject: focus.subject, topics: [focus.topic], auto: true }; W.go('quiz') } }
        }
        if (tag === '计算' && focus) {
          return { label: '去重练', icon: 'refresh', onClick: function () { W.quizPrefill = { subject: focus.subject, topics: [focus.topic], auto: true }; W.go('quiz') } }
        }
        if (tag === '记忆') return { label: '去背诵', icon: 'book-open-check', onClick: function () { W.go('recite') } }
        if (tag === '实验操作') return { label: '去实验室', icon: 'flask', onClick: function () { W.go('lab') } }
        if (tag === '表达') return { label: '去模拟面试', icon: 'message', onClick: function () { W.go('mock') } }
        if (tag === '审题') return { label: '去错题本重练', icon: 'book-x', onClick: function () { wrongbookPrefill = { subject: '全部', errTag: '审题' }; W.go('wrongbook') } }
        return null
      }

      var top = ranked[0]
      if (top && top.pct >= 35) {
        var focus = topTopicOf(agg, top.tag)
        var text
        if (top.tag === '概念') {
          text = '概念错占 ' + top.pct + '% → 建议: 概念错集中在' + (focus ? focus.subject + (focus.chapter ? '《' + focus.chapter + '》' : '') : '多个章节') +
            ', 先重刷《' + (focus ? focus.topic : '对应知识点') + '》' + (focus ? '(' + focus.n + ' 道错题)' : '')
        } else {
          text = top.tag + '错占 ' + top.pct + '% → 建议: ' + ERR_HINTS[top.tag] +
            (focus && (top.tag === '计算' || top.tag === '审题') ? '; 最集中在 ' + focus.subject + '《' + focus.topic + '》(' + focus.n + ' 道)' : '')
        }
        out.push({ text: text, primary: true, action: actionFor(top.tag, focus) })
      } else if (top) {
        out.push({ text: '错因分布较分散(最高为 ' + top.tag + ' ' + top.pct + '%) → 建议: 逐类对照 —— 概念错重学知识点, 计算错先列公式再代数, 审题错读两遍题干, 记忆错用背诵打卡与闪卡巩固', primary: true })
      }
      for (var r = 1; r < ranked.length; r++) {
        if (ranked[r].pct < 20) break
        out.push({ text: ranked[r].tag + '错占 ' + ranked[r].pct + '% → ' + (ERR_HINTS[ranked[r].tag] || '重学对应知识点后重练同类题'), primary: false, action: actionFor(ranked[r].tag, topTopicOf(agg, ranked[r].tag)) })
      }
      return out
    }

    // 薄弱板块自动归因: 错题最多考点 Top5 + 进度最低章节 Top5
    function weakCard() {
      var wrongAgg = {}
      var allWrong = W.selectPendingWrong()
      for (var i = 0; i < allWrong.length; i++) {
        var w = allWrong[i]
        if (!w.topic) continue
        var key = w.subject + '|' + w.topic
        wrongAgg[key] = wrongAgg[key] || { subject: w.subject, topic: w.topic, n: 0 }
        wrongAgg[key].n++
      }
      var wrongTop = Object.keys(wrongAgg)
        .map(function (k) { return wrongAgg[k] })
        .sort(function (a, b) { return b.n - a.n })
        .slice(0, 5)

      var chList = []
      for (var s2 = 0; s2 < W.data.subjects.length; s2++) {
        var subj = W.data.subjects[s2]
        for (var c2 = 0; c2 < subj.chapters.length; c2++) {
          var ch = subj.chapters[c2]
          var cp = chapterProgress(ch)
          if (cp.total < 6) continue
          chList.push({ subject: subj, chapter: ch, learned: cp.learned, total: cp.total, ratio: cp.learned / cp.total })
        }
      }
      var chTop = chList.sort(function (a, b) { return a.ratio - b.ratio }).slice(0, 5)

      function weakRow(rank, main, sub, action) {
        return W.h('div', { class: 'weak-row' },
          W.h('span', { class: 'weak-rank' }, String(rank)),
          W.h('div', { class: 'flex-1', style: { minWidth: '0' } },
            // 标题最多两行(窄屏章节名较长, 单行省略会把年级信息截掉)
            W.h('div', { style: { fontWeight: '600', fontSize: '13px', display: '-webkit-box', WebkitLineClamp: '2', WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' } }, main),
            W.h('div', { class: 'muted small' }, sub)),
          action)
      }

      var body = W.h('div')
      if (!wrongTop.length && !chTop.length) {
        body.appendChild(W.ui.emptyState('target', '还没有足够的数据归因', '做几道题(错题会记录考点)或把学过的知识点标记「已学」, 这里就会自动列出最该补的板块'))
      } else {
        if (wrongTop.length) {
          body.appendChild(W.h('div', { class: 'small', style: { fontWeight: '700', margin: '6px 0 2px' } }, '错题最多的考点(去重练)'))
          for (var t1 = 0; t1 < wrongTop.length; t1++) {
            ;(function (w, rank) {
              body.appendChild(weakRow(rank, w.subject + ' · ' + w.topic, '待攻克错题 ' + w.n + ' 道',
                W.ui.btn('去重练', {
                  variant: 'outline', size: 'sm', icon: 'refresh',
                  onClick: function () { W.quizPrefill = { subject: w.subject, topics: [w.topic], auto: true }; W.go('quiz') },
                })))
            })(wrongTop[t1], t1 + 1)
          }
        }
        if (chTop.length) {
          body.appendChild(W.h('div', { class: 'small', style: { fontWeight: '700', margin: '14px 0 2px' } }, '进度最低的章节(欠账最多)'))
          for (var t2 = 0; t2 < chTop.length; t2++) {
            ;(function (c, rank) {
              body.appendChild(weakRow(rank, c.subject.name + ' · ' + c.chapter.name,
                '已学 ' + c.learned + ' / ' + c.total + ' (' + Math.round(c.ratio * 100) + '%)',
                W.ui.btn('去学习', {
                  variant: 'outline', size: 'sm', icon: 'chevron-right',
                  onClick: function () { W.go('chapter', { uid: c.chapter.uid }) },
                })))
            })(chTop[t2], t2 + 1)
          }
        }
      }
      return W.ui.card(
        W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
          W.h('h3', { style: { fontSize: '15px', margin: '0' } }, '薄弱板块归因'),
          W.ui.badge('自动诊断', 'badge-danger')),
        body,
      )
    }

    function editGoals() {
      var g = W.store.settings.dailyGoals || {}
      function mkNum(label, val) {
        var input = W.h('input', { class: 'input', type: 'number', min: '1', max: '200', value: String(val || ''), 'aria-label': label })
        return W.h('label', { class: 'field' }, W.h('span', { class: 'field-label' }, label), input)
      }
      var kIn = mkNum('学习知识点(个/天)', g.kps || GOALS_DEFAULT.kps)
      var qIn = mkNum('练习题目(题/天)', g.quizzes || GOALS_DEFAULT.quizzes)
      var rIn = mkNum('主动回忆(次/天)', g.recalls || GOALS_DEFAULT.recalls)
      W.modal({
        title: '设置每日目标',
        content: W.h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, kIn, qIn, rIn),
        okText: '保存',
        onOk: function () {
          function clamp(input, d) {
            var n = Math.round(Number(input.querySelector('input').value))
            return n >= 1 && n <= 200 ? n : d
          }
          W.setSettings({
            dailyGoals: {
              kps: clamp(kIn, GOALS_DEFAULT.kps),
              quizzes: clamp(qIn, GOALS_DEFAULT.quizzes),
              recalls: clamp(rIn, GOALS_DEFAULT.recalls),
            },
          })
          W.toast('每日目标已保存', 'success')
        },
      })
    }

    function goalsCard() {
      var g = W.store.settings.dailyGoals || {}
      var goals = { kps: g.kps || GOALS_DEFAULT.kps, quizzes: g.quizzes || GOALS_DEFAULT.quizzes, recalls: g.recalls || GOALS_DEFAULT.recalls }
      var act = W.store.activityDays[W.todayStr()] || {}
      function quest(icon, title, cur, target) {
        cur = cur || 0
        var done = cur >= target
        return W.h(
          'div',
          { class: 'quest-row' },
          W.h('div', { class: W.cls('quest-ico', done && 'done') }, W.icon(done ? 'check-circle' : icon, 17)),
          W.h('div', { class: 'quest-main' }, W.h('h4', {}, title), W.h('p', {}, '今日 ' + cur + ' / ' + target)),
          W.h('span', { class: W.cls('badge', done ? 'badge-success' : 'badge-soft') }, done ? '已完成' : cur + '/' + target),
        )
      }
      return W.ui.card(
        W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
          W.h('h3', { style: { fontSize: '15px', margin: '0' } }, '今日任务'),
          W.ui.btn('编辑目标', { variant: 'ghost', size: 'sm', icon: 'pencil', onClick: editGoals })),
        quest('circle', '学习知识点', act.kps, goals.kps),
        quest('clipboard-list', '练习题目', act.quizzes, goals.quizzes),
        quest('brain', '主动回忆', act.recalls, goals.recalls),
      )
    }

    function editExamDate() {
      var input = W.h('input', { class: 'input', type: 'date', value: W.store.settings.examDate || W.defaultExamDate(), 'aria-label': '考试日期' })
      W.modal({
        title: '设置考试日期',
        content: W.h('label', { class: 'field' }, W.h('span', { class: 'field-label' }, '日期(默认按深圳中考 6 月 26 日; 其他城市可改为当地中考首日)'), input),
        okText: '保存',
        onOk: function () {
          if (!input.value) {
            W.toast('请选择日期', 'error')
            return false
          }
          W.setSettings({ examDate: input.value })
          W.toast('考试日期已保存', 'success')
        },
      })
    }

    function examCard() {
      var examDate = W.store.settings.examDate || W.defaultExamDate()
      var days = W.daysUntil(examDate)
      return W.ui.card(
        W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
          W.h('h3', { style: { fontSize: '15px', margin: '0' } }, '考试倒计时'),
          W.ui.btn('设置日期', { variant: 'ghost', size: 'sm', icon: 'calendar', onClick: editExamDate })),
        W.h(
          'div',
          { class: 'row', style: { gap: '14px' } },
          W.h('div', { class: 'stat-num', style: { fontSize: '34px' } }, days != null && days >= 0 ? String(days) : '—'),
          W.h(
            'div',
            {},
            W.h('div', { class: 'small', style: { fontWeight: '600' } }, W.store.settings.examLabel || '深圳中考倒计时'),
            W.h('div', { class: 'muted small' }, examDate + (days != null && days >= 0 ? ' · 还有 ' + days + ' 天' : '')),
          ),
        ),
      )
    }

    function build() {
      rootEl.innerHTML = ''
      // 索引模式: 学科明细后台加载(骨架期先用 uid 推导统计, 明细到达后自动重绘)
      W.data.startBackgroundLoad()
      var learnedN = Object.keys(W.store.learned).length
      var favN = Object.keys(W.store.favorites).length
      var weekMin = 0
      for (var i = 0; i < 7; i++) {
        var d = new Date()
        d.setDate(d.getDate() - i)
        var a = W.store.activityDays[dateKey(d)]
        if (a) weekMin += a.minutes || 0
      }

      rootEl.appendChild(pageHead('bar-chart', '学习统计', '你的每一分努力, 都被认真记录着'))
      rootEl.appendChild(
        W.h(
          'div',
          { class: 'stat-grid mt-2' },
          statCard(learnedN, '已学知识点', 'check-circle'),
          statCard(favN, '收藏', 'heart'),
          statCard(W.store.streak, '连续学习天数', 'flame', 'var(--warning)'),
          statCard(W.fmtMinutes(weekMin), '本周学习时长', 'clock'),
        ),
      )
      rootEl.appendChild(W.h('div', { class: 'mt-3' }, heatCard()))
      rootEl.appendChild(W.h('div', { class: 'mt-3' }, masteryCard()))
      rootEl.appendChild(W.h('div', { class: 'mt-3' }, masteryHeatCard()))
      rootEl.appendChild(W.h('div', { class: 'mt-3' }, errMatrixCard()))
      rootEl.appendChild(W.h('div', { class: 'mt-3' }, weakCard()))
      rootEl.appendChild(
        W.h('div', { class: 'mt-3', style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '12px' } }, goalsCard(), examCard()),
      )
    }

    build()
    var unsub = W.storeSubscribe(W.debounce(function () {
      if (rootEl.isConnected && W.app && W.app.render) W.app.render()
    }, 400))
    ctx.addCleanup(unsub)
  }

  // ================= 5. 组卷打印 =================

  W.views.paper = function (rootEl, view, ctx) {
    var MAX_BIG_ROWS = 8
    var state = {
      phase: 'form', // form | gen | paper
      subject: '数学', nChoice: 5, nFill: 4,
      // 大题可分多组题型, 每组独立选型(预设/小知推荐/自定义)与题量
      bigs: [{ type: '', custom: false, customText: '', count: 2 }],
      suggestions: [], suggesting: false,
      chapters: new Set(),
      paper: null, ansOpen: false, _focusCustom: -1,
    }
    var CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']

    function presetLabels() {
      return state.suggestions.length
        ? state.suggestions.map(function (s) { return s.label })
        : W.bigqPresets(state.subject)
    }
    function bigsTotal() {
      var n = 0
      for (var i = 0; i < state.bigs.length; i++) n += state.bigs[i].count
      return n
    }
    function paperTotal() { return state.nChoice + state.nFill + bigsTotal() }
    function rowBigType(row) { return row.custom ? (row.customText || '').trim() : (row.type || '') }

    function suggestBigTypes(btn) {
      if (state.suggesting) return
      state.suggesting = true
      btn.disabled = true
      btn.textContent = '小知思考中…'
      W.ai.suggestBig({ subject: state.subject })
        .then(function (sugs) {
          state.suggesting = false
          state.suggestions = sugs || []
          // 按推荐一键组好大题部分: 每个推荐题型一行, 数量取建议值且总量不超上限
          var budget = MAX_QUESTIONS - state.nChoice - state.nFill
          var rows = []
          for (var i = 0; i < state.suggestions.length && rows.length < MAX_BIG_ROWS; i++) {
            if (budget < 1) break
            var sug = state.suggestions[i]
            var c = Math.max(1, Math.min(parseInt(sug.count, 10) || 1, budget))
            rows.push({ type: sug.label, custom: false, customText: '', count: c })
            budget -= c
          }
          if (rows.length) state.bigs = rows
          render()
          if (state.suggestions.length) W.toast('小知推荐了 ' + rows.length + ' 组常考大题题型, 已自动排好', 'success')
          else W.toast('小知暂时没给出推荐, 已使用默认题型', 'error')
        })
        .catch(function (e) {
          state.suggesting = false
          state.suggestions = []
          render()
          W.toast((e && e.message) || '推荐失败, 已使用默认题型', 'error')
        })
    }

    function chapterNames() {
      var subj = subjectMap()[state.subject]
      var names = []
      if (subj && state.chapters.size) {
        for (var i = 0; i < subj.chapters.length; i++) if (state.chapters.has(subj.chapters[i].uid)) names.push(subj.chapters[i].name)
      }
      return names
    }

    /** 错题组卷: 把待攻克错题按题型组卷(到期优先, 上限 MAX_QUESTIONS), 直接进入试卷屏 */
    function buildFromWrong() {
      var due = W.selectDueWrongReview()
      var rest = W.selectPendingWrong().filter(function (q) { return due.indexOf(q) < 0 })
      var list = due.concat(rest).slice(0, MAX_QUESTIONS)
      if (!list.length) {
        W.toast('错题本里还没有待攻克的错题, 先去出题页练几道', 'error')
        return false
      }
      var groups = { '选择': [], '填空': [], '大题': [] }
      for (var i = 0; i < list.length; i++) {
        var q = list[i]
        var t = q.qType === '选择' ? '选择' : q.qType === '填空' ? '填空' : '大题'
        groups[t].push({ topic: q.topic, stem: q.stem, options: q.options, figure: q.figure, answer: q.answer, analysis: q.analysis })
      }
      var sections = []
      var order = ['选择', '填空', '大题']
      for (var j = 0; j < order.length; j++) {
        if (groups[order[j]].length) sections.push({ qType: order[j], bigType: '', questions: groups[order[j]] })
      }
      state.ansOpen = false
      state.paper = {
        subject: '错题重练',
        sections: sections,
        chapterLabel: '待攻克错题 ' + list.length + ' 道(今日到期 ' + due.length + ' 道优先)',
        date: W.todayStr(),
      }
      state.phase = 'paper'
      render()
      W.toast('已用 ' + list.length + ' 道错题组卷, 打印后离线重练', 'success')
      return true
    }

    function generate() {
      if (state.phase === 'gen') return
      // 校验: 每组大题的自定义题型必须已填写
      for (var bi = 0; bi < state.bigs.length; bi++) {
        if (state.bigs[bi].custom && !rowBigType(state.bigs[bi])) {
          W.toast('第 ' + (bi + 1) + ' 组大题的自定义题型还没填写', 'error')
          return
        }
      }
      var total = paperTotal()
      if (total <= 0) {
        W.toast('请至少选择 1 道题', 'error')
        return
      }
      if (total > MAX_QUESTIONS) {
        W.toast('总题量最多 ' + MAX_QUESTIONS + ' 题(当前 ' + total + ' 题), 请删减后再生成', 'error')
        return
      }

      var jobs = []
      if (state.nChoice > 0) jobs.push({ qType: '选择', count: state.nChoice, difficulty: '中等', label: '选择题' })
      if (state.nFill > 0) jobs.push({ qType: '填空', count: state.nFill, difficulty: '中等', label: '填空题' })
      for (var bj = 0; bj < state.bigs.length; bj++) {
        var row = state.bigs[bj]
        var t = rowBigType(row)
        jobs.push({ qType: '大题', count: row.count, difficulty: '困难', label: '「' + (t || '解答题') + '」', bigType: t || undefined })
      }

      var names = chapterNames()
      state.phase = 'gen'
      state.paper = null
      state.genLabel = jobs.length ? jobs[0].label : '题目'
      state.genCount = jobs.length ? jobs[0].count : 0
      render()

      var sections = []
      var idx = 0
      function setGen(t) {
        var el = W.$('#paper-gen-text', rootEl)
        if (el) el.textContent = t
      }
      function runJob() {
        if (idx >= jobs.length) { finish(); return }
        var job = jobs[idx]
        var req = { subject: state.subject, qType: job.qType, difficulty: job.difficulty, count: job.count }
        if (job.bigType) req.bigType = job.bigType
        if (names.length) req.chapters = names
        setGen('正在生成' + job.label + ' (0/' + job.count + ')…')
        W.ai.quizGenerate(req, function (done, t) {
          setGen('正在生成' + job.label + ' (' + Math.min(done, job.count) + '/' + job.count + ')…')
        }).then(function (res) {
          sections.push({ qType: job.qType, bigType: job.bigType || '', questions: (res && res.questions) || [] })
          idx++
          runJob()
        }).catch(function (e) {
          W.toast((e && e.message) || '组卷失败, 请稍后重试', 'error')
          state.phase = 'form'
          render()
        })
      }
      function finish() {
        var hasQ = false
        for (var i = 0; i < sections.length; i++) if (sections[i].questions.length) hasQ = true
        if (!hasQ) {
          W.toast('没能生成题目, 请稍后重试', 'error')
          state.phase = 'form'
          render()
          return
        }
        state.paper = {
          subject: state.subject,
          sections: sections.filter(function (s) { return s.questions.length }),
          chapterLabel: names.length
            ? (names.slice(0, 3).join('、') + (names.length > 3 ? ' 等 ' + names.length + ' 章' : ''))
            : '全科综合',
          date: W.todayStr(),
        }
        state.phase = 'paper'
        render()
      }
      runJob()
    }

    function formScreen() {
      var subj = subjectMap()[state.subject]
      var selSubject = W.h('select', { class: 'select', 'aria-label': '学科' })
      for (var i = 0; i < W.data.subjects.length; i++) selSubject.appendChild(W.h('option', { value: W.data.subjects[i].name }, W.data.subjects[i].name))
      selSubject.value = state.subject
      selSubject.addEventListener('change', function () {
        state.subject = selSubject.value
        state.bigs = [{ type: '', custom: false, customText: '', count: 2 }]
        state.suggestions = []
        state.chapters.clear()
        render()
      })

      // ---- 题量步进器: 选择/填空 0~20, 大题每组 1~20, 全卷合计不超 20 ----
      var steppers = []
      var totalEl = null
      var addBigBtnRef = null
      function syncAll() {
        for (var si = 0; si < steppers.length; si++) steppers[si].sync()
        if (totalEl) {
          var t = paperTotal()
          totalEl.textContent = t >= MAX_QUESTIONS
            ? '已满 ' + MAX_QUESTIONS + ' 题(上限)'
            : '共 ' + t + ' / ' + MAX_QUESTIONS + ' 题'
          totalEl.style.color = t >= MAX_QUESTIONS ? 'var(--danger)' : 'var(--primary)'
        }
        if (addBigBtnRef) addBigBtnRef.disabled = state.bigs.length >= MAX_BIG_ROWS || paperTotal() >= MAX_QUESTIONS || null
      }
      function makeStepper(get, set, min, label) {
        var st = countStepper({
          get: get,
          set: set,
          min: min,
          max: function () { return MAX_QUESTIONS - (paperTotal() - get()) },
          label: label,
          onChange: syncAll,
        })
        steppers.push(st)
        return st
      }

      var choiceStepper = makeStepper(function () { return state.nChoice }, function (v) { state.nChoice = v }, 0, '选择题数量')
      var fillStepper = makeStepper(function () { return state.nFill }, function (v) { state.nFill = v }, 0, '填空题数量')

      // ---- 大题多组行 ----
      var labels = presetLabels()
      for (var ri = 0; ri < state.bigs.length; ri++) {
        var r0 = state.bigs[ri]
        if (!r0.custom && (!r0.type || labels.indexOf(r0.type) < 0)) r0.type = labels[0] || ''
      }

      function bigRowEl(row, idx) {
        var sel = W.h('select', { class: 'select', 'aria-label': '第 ' + (idx + 1) + ' 组大题题型' })
        for (var li = 0; li < labels.length; li++) sel.appendChild(W.h('option', { value: labels[li] }, labels[li]))
        sel.appendChild(W.h('option', { value: BIG_CUSTOM }, '✎ 自定义题型…'))
        sel.value = row.custom ? BIG_CUSTOM : row.type
        sel.addEventListener('change', function () {
          if (sel.value === BIG_CUSTOM) row.custom = true
          else {
            row.custom = false
            row.type = sel.value
          }
          state._focusCustom = idx
          render()
        })
        var customInput = W.h('input', {
          class: 'input', maxlength: '24', placeholder: '输入自定义题型, 如「材料分析题」',
          value: row.customText, 'aria-label': '第 ' + (idx + 1) + ' 组自定义题型',
        })
        customInput.addEventListener('input', function () { row.customText = customInput.value })
        customInput.style.display = row.custom ? '' : 'none'
        if (state._focusCustom === idx && row.custom) {
          state._focusCustom = -1
          setTimeout(function () { customInput.focus() }, 0)
        }

        var delBtn = W.h(
          'button',
          { class: 'icon-btn', type: 'button', title: '删除该组', 'aria-label': '删除第 ' + (idx + 1) + ' 组大题', onclick: function () { state.bigs.splice(idx, 1); render() } },
          W.icon('trash', 16),
        )

        return W.h(
          'div',
          { class: 'big-row' },
          W.h(
            'div',
            { class: 'big-row-top' },
            W.h('div', { class: 'big-row-type' }, sel),
            makeStepper(function () { return row.count }, function (v) { row.count = v }, 1, '第 ' + (idx + 1) + ' 组大题数量'),
            delBtn,
          ),
          customInput,
        )
      }

      var addBigBtn = W.ui.btn('添加大题题型', { variant: 'outline', size: 'sm', icon: 'plus', onClick: function () {
        if (state.bigs.length >= MAX_BIG_ROWS) return
        state.bigs.push({ type: labels[0] || '', custom: false, customText: '', count: 1 })
        render()
      } })
      addBigBtnRef = addBigBtn
      var suggestBtn = W.ui.btn('小知推荐题型组合', { variant: 'outline', size: 'sm', icon: 'sparkles', onClick: function () { suggestBigTypes(suggestBtn) } })

      var bigKids = []
      for (var bi = 0; bi < state.bigs.length; bi++) bigKids.push(bigRowEl(state.bigs[bi], bi))
      if (!bigKids.length) {
        bigKids.push(W.h('span', { class: 'muted small' }, '当前没有大题; 点「添加大题题型」可加入, 或用小知推荐一键排好'))
      }
      if (state.suggestions.length) {
        bigKids.push(
          W.h(
            'div',
            { class: 'muted', style: { fontSize: '12px', lineHeight: '1.6' } },
            state.suggestions.map(function (s) { return W.h('div', {}, '「' + s.label + '」 ' + (s.reason || '')) }),
          ),
        )
      }

      var bigField = W.h(
        'div',
        { class: 'field' },
        W.h(
          'div',
          { class: 'row-wrap', style: { alignItems: 'center', rowGap: '6px' } },
          W.h('span', { class: 'field-label' }, '大题(可分多组题型)'),
          W.h('span', { class: 'flex-1' }),
          suggestBtn,
          addBigBtn,
        ),
        bigKids,
      )

      totalEl = W.h('div', { class: 'small', style: { textAlign: 'center', color: 'var(--primary)', fontWeight: '600' } }, '共 ' + paperTotal() + ' / ' + MAX_QUESTIONS + ' 题')

      var kids = [
        W.h(
          'div',
          { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '14px' } },
          fieldBlock('学科', selSubject),
          fieldBlock('选择题数量', choiceStepper, '可为 0'),
          fieldBlock('填空题数量', fillStepper, '可为 0'),
        ),
        W.h('div', { class: 'mt-3' }, bigField),
      ]
      if (subj) kids.push(W.h('div', { class: 'mt-3' }, fieldBlock('出题范围(可多选, 不选即全科)', chapterPicker(subj, state.chapters))))
      if (!W.ai.hasAI()) kids.push(W.h('div', { class: 'mt-3' }, noAiLine()))

      var goBtn = W.ui.btn('生成试卷', { variant: 'primary', size: 'lg', icon: 'printer', onClick: generate })
      goBtn.style.width = '100%'

      var wrongN = W.selectPendingWrong().length
      var wrongPaperBtn = W.ui.btn('用错题本组卷(待攻克 ' + wrongN + ' 道, 到期优先)', {
        variant: 'outline', icon: 'book-x', disabled: !wrongN || null,
        title: '把待攻克错题按题型排成可打印的试卷',
        onClick: function () { buildFromWrong() },
      })
      wrongPaperBtn.style.width = '100%'

      syncAll()
      return [
        pageHead('printer', '组卷打印', '自定义题型组合与题量(全卷最多 ' + MAX_QUESTIONS + ' 题), 一键打印; 打印时自动隐藏按钮与答案区'),
        W.ui.card(W.h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, kids)),
        W.h('div', { class: 'mt-3' }, totalEl),
        W.h('div', { class: 'mt-2', style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, goBtn, wrongPaperBtn),
      ]
    }

    function genScreen() {
      return W.h(
        'div',
        { class: 'flashcard-wrap' },
        W.ui.card(
          W.h(
            'div',
            { style: { textAlign: 'center', padding: '18px 0' } },
            W.h('div', { style: { color: 'var(--primary)', display: 'flex', justifyContent: 'center' } }, spinner(30)),
            W.h('p', { id: 'paper-gen-text', style: { marginTop: '12px', fontWeight: '600' } }, '正在生成' + state.genLabel + ' (0/' + state.genCount + ')…'),
            W.h('p', { class: 'muted small' }, '分题型依次命题, 请稍候'),
          ),
        ),
      )
    }

    function answerCard(p) {
      var body = W.h('div')
      if (state.ansOpen) {
        var n = 0
        for (var si = 0; si < p.sections.length; si++) {
          var sec = p.sections[si]
          for (var qi = 0; qi < sec.questions.length; qi++) {
            n++
            var ansTxt = String(sec.questions[qi].answer || '')
            if (sec.qType === '大题' && ansTxt.length > 200) ansTxt = ansTxt.slice(0, 200) + '…'
            body.appendChild(
              W.h('div', { class: 'small', style: { padding: '5px 0', borderBottom: '1px dashed var(--border)', lineHeight: '1.7' } },
                W.h('b', {}, n + '. '), ansTxt),
            )
          }
        }
      }
      return W.ui.card(
        W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
          W.h('h3', { style: { fontSize: '15px', margin: '0' } }, '答案区(打印时自动隐藏)'),
          W.ui.btn(state.ansOpen ? '隐藏答案区' : '显示答案区', {
            variant: 'outline', size: 'sm', icon: 'eye',
            onClick: function () { state.ansOpen = !state.ansOpen; render() },
          })),
        body,
        { __cls: 'no-print' },
      )
    }

    function paperScreen() {
      var p = state.paper
      var top = W.h(
        'div',
        { class: 'no-print row-wrap mb-2', style: { maxWidth: '820px', margin: '0 auto 12px' } },
        W.ui.btn('打印试卷', { variant: 'primary', icon: 'printer', onClick: function () { window.print() } }),
        W.ui.btn('重新组卷', { variant: 'outline', icon: 'refresh', onClick: function () { generate() } }),
        W.ui.btn('返回设置', { variant: 'ghost', onClick: function () { state.phase = 'form'; render() } }),
      )

      var num = 0
      var sheet = W.h('div')
      sheet.appendChild(
        W.h(
          'div',
          { style: { textAlign: 'center', marginBottom: '16px', borderBottom: '2px solid var(--fg)', paddingBottom: '12px' } },
          W.h('h2', { style: { fontSize: '20px', margin: '0' } }, '温故知新 · ' + p.subject + '练习卷'),
          W.h('div', { class: 'muted small', style: { marginTop: '6px' } }, p.date + ' · 范围: ' + p.chapterLabel),
        ),
      )

      for (var si = 0; si < p.sections.length; si++) {
        var sec = p.sections[si]
        var secTitle = sec.qType === '大题' ? (sec.bigType || '解答题') : qTypeLabel(sec.qType)
        sheet.appendChild(W.h('h3', { style: { fontSize: '15.5px', margin: '16px 0 8px' } }, CN_NUM[si] + '、' + secTitle))
        for (var qi = 0; qi < sec.questions.length; qi++) {
          num++
          var q = sec.questions[qi]
          var qEl = W.h('div', { style: { marginBottom: '14px' } })
          qEl.appendChild(W.h('div', { style: { whiteSpace: 'pre-wrap', lineHeight: '1.9', fontSize: '14.5px' } }, num + '. ' + q.stem))
          var fig = figureBox(q.figure)
          if (fig) qEl.appendChild(fig)
          if (sec.qType === '选择' && q.options && q.options.length === 4) {
            for (var oi = 0; oi < q.options.length; oi++) {
              qEl.appendChild(W.h('div', { style: { paddingLeft: '18px', lineHeight: '1.9', fontSize: '14px' } }, LETTERS[oi] + '. ' + q.options[oi]))
            }
          } else if (sec.qType === '填空') {
            qEl.appendChild(W.h('div', { style: { height: '26px', borderBottom: '1px solid var(--border-strong)', margin: '10px 0 0 18px' } }))
          } else {
            for (var li = 0; li < 3; li++) {
              qEl.appendChild(W.h('div', { style: { height: '30px', borderBottom: '1px solid var(--border)', margin: '16px 0 0 18px' } }))
            }
          }
          sheet.appendChild(qEl)
        }
      }

      var sheetCard = W.h('div', { class: 'card', style: { padding: '28px', maxWidth: '820px', margin: '0 auto' } }, sheet)
      return [top, sheetCard, W.h('div', { class: 'mt-3' }, answerCard(p))]
    }

    function render() {
      rootEl.innerHTML = ''
      var parts = []
      if (state.phase === 'form') parts = formScreen()
      else if (state.phase === 'gen') parts = [genScreen()]
      else parts = paperScreen()
      for (var i = 0; i < parts.length; i++) if (parts[i]) rootEl.appendChild(parts[i])
    }

    render()
    // 外部跳入预填(错题本「生成错题卷」)
    if (W.paperPrefill === 'wrong') {
      W.paperPrefill = null
      buildFromWrong()
    }
  }

  // ================= 6. 背诵打卡 =================

  W.views.recite = function (rootEl, view, ctx) {
    var items = W.data.reciteItems()
    var state = { subject: '全部', grade: '全部', category: '全部' }
    var listWrap = null

    var STATUS = {
      todo: { label: '未开始', badge: 'badge-soft' },
      learning: { label: '背诵中', badge: 'badge-warning' },
      recited: { label: '已背下', badge: 'badge-success' },
      mastered: { label: '默写过关', badge: 'badge-info' },
    }
    var NEXT = { todo: '开始背诵', learning: '背下来了', recited: '默写过关' }

    function clozeText(text) {
      var n = 0, out = ''
      for (var i = 0; i < text.length; i++) {
        var ch = text[i]
        if (/[\u4e00-\u9fff]/.test(ch)) {
          n++
          out += n % 5 === 0 ? '□' : ch
        } else {
          out += ch
        }
      }
      return out
    }

    function catBadge(cat) {
      var map = { '古诗词': 'badge-primary', '文言文': 'badge-warning', '历史脉络': 'badge-info', '生物要点': 'badge-success' }
      return W.h('span', { class: 'badge ' + (map[cat] || 'badge-soft') }, cat)
    }

    function openDetail(it) {
      var cloze = false
      var speaking = false
      var textEl = W.h('div', { class: 'recite-text' }, it.text)
      function paintText() { textEl.textContent = cloze ? clozeText(it.text) : it.text }

      var readBtn = W.h('button', { class: 'btn btn-outline', type: 'button' })
      function paintRead() {
        readBtn.innerHTML = ''
        readBtn.appendChild(W.icon(speaking ? 'volume-x' : 'volume', 15))
        readBtn.appendChild(document.createTextNode(speaking ? '停止朗读' : '朗读全文'))
      }
      readBtn.addEventListener('click', function () {
        if (!W.ai.speakSupported()) {
          W.toast('当前浏览器不支持语音朗读', 'error')
          return
        }
        if (speaking) {
          W.ai.stopSpeak()
          speaking = false
          paintRead()
        } else {
          speaking = true
          paintRead()
          W.ai.speak(it.text, function () { speaking = false; paintRead() })
        }
      })

      var clozeBtn = W.h('button', { class: 'btn btn-outline', type: 'button' })
      function paintCloze() {
        clozeBtn.innerHTML = ''
        clozeBtn.appendChild(W.icon(cloze ? 'eye' : 'pencil', 15))
        clozeBtn.appendChild(document.createTextNode(cloze ? '还原全文' : '挖空自测'))
      }
      clozeBtn.addEventListener('click', function () {
        cloze = !cloze
        paintText()
        paintCloze()
      })

      paintRead()
      paintCloze()
      W.modal({
        title: it.title,
        content: W.h(
          'div',
          {},
          W.h('div', { class: 'muted small mb-1' }, (it.author ? it.author + ' · ' : '') + it.subject + ' · ' + it.grade + ' · ' + it.category),
          textEl,
          W.h('div', { class: 'row-wrap mt-2 no-print' }, readBtn, clozeBtn),
        ),
        cancelText: '关闭',
        onClose: function () { if (speaking) W.ai.stopSpeak() },
      })
    }

    function reciteRow(it) {
      var rec = W.store.recitations[it.id]
      var status = rec && rec.status ? rec.status : 'todo'
      var st = STATUS[status] || STATUS.todo
      var checkins = rec && rec.checkins ? rec.checkins.length : 0

      var left = W.h(
        'div',
        { class: 'flex-1', style: { minWidth: '0' } },
        W.h(
          'div',
          { class: 'row-wrap', style: { gap: '8px' } },
          W.h('span', { style: { fontWeight: '700', cursor: 'pointer' }, title: '点击查看全文', onclick: function () { openDetail(it) } }, it.title),
          it.author ? W.h('span', { class: 'muted small' }, it.author) : null,
          catBadge(it.category),
          W.h('span', { class: 'badge badge-soft' }, gradeShort(it.grade)),
          W.h('span', { class: 'badge ' + st.badge }, st.label),
        ),
        it.brief ? W.h('div', { class: 'muted small', style: { marginTop: '4px' } }, it.brief) : null,
        checkins ? W.h('div', { class: 'muted small', style: { marginTop: '3px' } }, '打卡 ' + checkins + ' 次') : null,
      )

      var right = W.h('div', { class: 'row-wrap', style: { flexShrink: '0' } })
      right.appendChild(
        W.ui.btn('打卡', {
          variant: 'primary', size: 'sm', icon: 'check',
          onClick: function () {
            var ok = W.checkinRecitation(it.id)
            W.toast(ok ? '打卡成功, 坚持就是胜利' : '今日已打过卡', ok ? 'success' : 'error')
          },
        }),
      )
      if (NEXT[status]) {
        var nextStatus = status === 'todo' ? 'learning' : status === 'learning' ? 'recited' : 'mastered'
        right.appendChild(
          W.ui.btn(NEXT[status], {
            variant: 'outline', size: 'sm',
            onClick: function () {
              W.setRecitation(it.id, { status: nextStatus })
              W.toast(nextStatus === 'mastered' ? '恭喜, 默写过关!' : nextStatus === 'recited' ? '已标记背下来了' : '开始背诵, 加油', 'success')
            },
          }),
        )
      }
      return W.h('div', { class: 'recite-item-row' }, left, right)
    }

    function filtered() {
      return items.filter(function (it) {
        if (state.subject !== '全部' && it.subject !== state.subject) return false
        if (state.grade !== '全部' && it.grade !== state.grade) return false
        if (state.category !== '全部' && it.category !== state.category) return false
        return true
      })
    }

    /** 学科/类别选项从数据动态派生(2026 起语文+历史+生物, 道法已移出) */
    function subjectOptions() {
      var seen = [], out = []
      for (var i = 0; i < items.length; i++) {
        if (seen.indexOf(items[i].subject) < 0) { seen.push(items[i].subject); out.push(items[i].subject) }
      }
      return out
    }

    function categoryOptions() {
      var seen = [], out = []
      for (var i = 0; i < items.length; i++) {
        if (seen.indexOf(items[i].category) < 0) { seen.push(items[i].category); out.push(items[i].category) }
      }
      return out
    }

    function renderList() {
      if (!listWrap) return
      listWrap.innerHTML = ''
      var list = filtered()
      if (!list.length) {
        listWrap.appendChild(W.ui.emptyState('book-open', '没有符合条件的内容', '调整上面的筛选条件再试试'))
        return
      }
      var cardEl = W.h('div', { class: 'card list-card' })
      for (var i = 0; i < list.length; i++) cardEl.appendChild(reciteRow(list[i]))
      listWrap.appendChild(cardEl)
    }

    function headerStats() {
      var recitedN = 0, masteredN = 0
      for (var i = 0; i < items.length; i++) {
        var rec = W.store.recitations[items[i].id]
        var stt = rec && rec.status ? rec.status : 'todo'
        if (stt === 'recited' || stt === 'mastered') recitedN++
        if (stt === 'mastered') masteredN++
      }
      function cell(num, label, icon, color) {
        return W.h(
          'div',
          { style: { flex: '1', minWidth: '110px', textAlign: 'center' } },
          W.h('div', { class: 'stat-num', style: color ? { color: color } : null }, String(num)),
          W.h('div', { class: 'stat-label', style: { justifyContent: 'center' } }, W.icon(icon, 13), label),
        )
      }
      return W.ui.card(
        W.h(
          'div',
          { class: 'row-wrap', style: { justifyContent: 'space-around' } },
          cell(items.length, '篇目总数', 'layers'),
          cell(recitedN, '已背下', 'check-circle', 'var(--success)'),
          cell(masteredN, '默写过关', 'trophy', 'var(--primary)'),
          cell(W.store.streak, '连续打卡天数', 'flame', 'var(--warning)'),
        ),
      )
    }

    function render() {
      rootEl.innerHTML = ''
      rootEl.appendChild(pageHead('book-open-check', '背诵打卡', '古诗文 + 历史脉络 + 生物要点; 点击标题可查看全文、朗读与挖空自测(道法 2026 起开卷考, 速查见「专项」页)'))
      rootEl.appendChild(headerStats())

      var gradeOptions = []
      for (var gi = 0; gi < W.data.gradeOrder.length; gi++) {
        var g = W.data.gradeOrder[gi]
        for (var ii = 0; ii < items.length; ii++) {
          if (items[ii].grade === g) { gradeOptions.push(g); break }
        }
      }
      function segOf(key, opts) {
        var arr = [{ v: '全部', label: '全部' }]
        for (var i = 0; i < opts.length; i++) {
          arr.push({ v: opts[i], label: key === 'grade' ? gradeShort(opts[i]) : opts[i] })
        }
        return segGroup(arr, state[key], function (v) { state[key] = v; renderList() })
      }
      rootEl.appendChild(
        W.ui.card(
          W.h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
            fieldBlock('学科', segOf('subject', subjectOptions())),
            fieldBlock('年级', segOf('grade', gradeOptions)),
            fieldBlock('类别', segOf('category', categoryOptions())),
          ),
        ),
      )

      listWrap = W.h('div', { class: 'mt-2' })
      rootEl.appendChild(listWrap)
      renderList()
    }

    render()
    var unsub = W.storeSubscribe(W.debounce(function () {
      if (rootEl.isConnected) {
        render()
      }
    }, 250))
    ctx.addCleanup(unsub)
  }
})()
