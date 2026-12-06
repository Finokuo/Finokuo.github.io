// 温故知新静态版 · 新用户 10 题自适应诊断(懒加载: W.loadScript('js/diag.js') 后调用 W.diag.start())
// 流程: 逐科准备题池(2 简单 + 1 中等, 本机题库零 AI) → 按中考分值权重抽 10 题(每科至少 1 题)
//       → 逐题作答(连续答对 2 题升中等, 答错回简单, 仅在题池内切换) → 每科正确率 → settings.sprintPlan
;(function () {
  'use strict'

  const W = window.W
  const LETTERS = ['A', 'B', 'C', 'D']
  const TOTAL = 10
  const WEAK_LINE = 67 // 正确率低于 67% 视为薄弱
  // 深圳中考各科分值(权重): 语文120 / 数学100 / 英语100 / 物理70 / 化学50 / 历史70 / 道法50 / 生物50 / 地理50
  const WEIGHTS = { chinese: 120, math: 100, english: 100, physics: 70, chemistry: 50, history: 70, politics: 50, biology: 50, geography: 50 }
  const LEVELS = ['简单', '中等']

  let session = null // 进行中的会话(防止重复打开)

  function weightOf(slug) { return WEIGHTS[slug] || 50 }

  function shuffle(arr) {
    const a = arr.slice()
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const t = a[i]; a[i] = a[j]; a[j] = t
    }
    return a
  }

  /** 每科题池: 2 简单 + 1 中等(本机题库), 按题干去重 */
  function buildPool(subject) {
    const out = []
    const seen = new Set()
    const easy = W.localQuiz({ subject: subject.name, qType: '选择', difficulty: '简单', count: 2 }, 2)
    const mid = W.localQuiz({ subject: subject.name, qType: '选择', difficulty: '中等', count: 1 }, 1)
    const push = function (q, levelIdx) {
      if (!q || !q.options || q.options.length !== 4) return
      if (seen.has(q.stem)) return
      seen.add(q.stem)
      out.push({ q: q, levelIdx: levelIdx, level: LEVELS[levelIdx], slug: subject.slug, subjectName: subject.name, used: false })
    }
    for (const q of easy) push(q, 0)
    for (const q of mid) push(q, 1)
    return out
  }

  /** 按权重分配学科题次(每科至少 1 题, 题池不足则让出), 并轮转交错避免同学科连续 */
  function planOrder(pools, total) {
    const slugs = Object.keys(pools).filter(function (s) { return pools[s].length > 0 })
    const alloc = {}
    let used = 0
    for (const s of slugs) { alloc[s] = Math.min(1, pools[s].length); used += alloc[s] }
    while (used < total) {
      let best = null
      let bestScore = -1
      for (const s of slugs) {
        if (alloc[s] >= pools[s].length) continue
        const score = weightOf(s) / (alloc[s] + 0.5)
        if (score > bestScore) { bestScore = score; best = s }
      }
      if (!best) break
      alloc[best]++
      used++
    }
    const order = []
    const ranked = slugs.slice().sort(function (a, b) { return weightOf(b) - weightOf(a) })
    let remaining = used
    while (remaining > 0) {
      let added = 0
      for (const s of ranked) {
        const have = order.filter(function (x) { return x === s }).length
        if (have >= alloc[s]) continue
        order.push(s)
        remaining--
        added++
        if (remaining <= 0) break
      }
      if (!added) break
    }
    return order
  }

  function start() {
    if (session) return Promise.resolve(session)
    session = run()
    return session
  }

  function run() {
    const prevFocus = document.activeElement
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const overlay = W.h('div', { class: 'diag-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': '摸底诊断' })
    const panel = W.h('div', { class: 'diag-panel' })
    overlay.appendChild(panel)
    document.body.appendChild(overlay)

    const state = { phase: 'loading', pools: {}, items: [], idx: 0, level: 0, streak: 0, judged: false, results: [], failedSubjects: [] }

    // ---------- 焦点管理: 打开时聚焦首题, Tab 在覆盖层内循环, Esc 需确认 ----------
    function focusables() {
      return W.$$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', overlay)
        .filter(function (el) { return !el.disabled && el.offsetParent !== null })
    }
    function focusFirst() {
      const list = focusables()
      if (list.length) list[0].focus()
    }
    function onKey(e) {
      if (e.key === 'Escape') {
        // 退出确认弹窗打开时交给弹窗处理, 避免双重响应
        if (document.querySelector('#modal-root .modal-overlay')) return
        e.preventDefault()
        // 阻止同一事件继续冒泡到 document: 否则刚打开的确认弹窗会立刻被自己的 Esc 监听关闭
        e.stopPropagation()
        confirmQuit()
        return
      }
      if (e.key !== 'Tab') return
      const list = focusables()
      if (!list.length) { e.preventDefault(); return }
      const first = list[0]
      const last = list[list.length - 1]
      if (e.shiftKey && (document.activeElement === first || !overlay.contains(document.activeElement))) {
        e.preventDefault(); last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !overlay.contains(document.activeElement))) {
        e.preventDefault(); first.focus()
      }
    }
    function onFocusIn(e) {
      // 退出确认弹窗(#modal-root)与 toast 位于覆盖层之外, 不抢它们的焦点
      if (document.getElementById('modal-root').contains(e.target)) return
      if (!overlay.contains(e.target)) focusFirst()
    }
    overlay.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocusIn)

    function close() {
      overlay.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocusIn)
      overlay.remove()
      document.body.style.overflow = prevOverflow
      session = null
      if (prevFocus && prevFocus.focus && document.contains(prevFocus)) {
        try { prevFocus.focus() } catch (e) { /* ignore */ }
      }
      if (W.app && W.app.render) W.app.render()
    }

    function confirmQuit() {
      W.modal({
        title: '退出诊断?',
        message: state.phase === 'result' ? '诊断已完成, 退出后不会生成冲刺路线。确定退出吗?' : '当前的作答进度不会保存, 可稍后从首页重新开始。确定退出吗?',
        okText: '退出诊断', danger: true,
        onOk: close,
      })
    }

    function head(extra) {
      return W.h(
        'div',
        { class: 'diag-head' },
        W.h('div', { style: { color: 'var(--primary)' } }, W.icon('target', 22)),
        W.h('div', { class: 'flex-1', style: { minWidth: '0' } },
          W.h('div', { class: 'diag-title' }, '10 题摸底 · 冲刺路线诊断'),
          W.h('div', { class: 'muted small' }, extra || '九科按中考分值抽题 · 约 3 分钟 · 结果只保存在本机')),
        W.h('button', { class: 'btn btn-ghost diag-quit', type: 'button', 'aria-label': '退出诊断', onclick: confirmQuit }, W.icon('x', 18), '退出'),
      )
    }

    function progress() {
      const done = state.phase === 'result' ? 1 : (state.idx + (state.judged ? 1 : 0)) / Math.max(1, state.items.length)
      return W.h('div', { class: 'diag-meta' },
        W.h('div', { style: { flex: '1' } }, W.ui.progress(done * 100)),
        W.h('span', { class: 'small', style: { whiteSpace: 'nowrap', fontWeight: '600' } },
          state.phase === 'result' ? '已完成' : '第 ' + Math.min(state.idx + 1, state.items.length) + ' / ' + state.items.length + ' 题'),
      )
    }

    function setLoading(n, total, name) {
      panel.innerHTML = ''
      panel.appendChild(head('正在从本机题库准备题目…'))
      const box = W.h('div', { class: 'diag-loading', tabindex: '-1', 'aria-live': 'polite' },
        W.h('div', { style: { color: 'var(--primary)', display: 'flex', justifyContent: 'center' } }, W.icon('loader', 30)),
        W.h('p', { style: { marginTop: '12px', fontWeight: '600' } }, '正在准备题目 ' + n + '/' + total),
        W.h('p', { class: 'muted small' }, name ? '正在加载: ' + name : ''),
      )
      panel.appendChild(box)
      // 旋转动画(关键帧在 diag.css; reduced-motion 下由全局样式关闭)
      const ico = box.querySelector('.ico svg')
      if (ico) ico.style.animation = 'wgzx-diag-spin 0.9s linear infinite'
      try { box.focus() } catch (e) { /* ignore */ }
    }

    function showError(msg) {
      panel.innerHTML = ''
      panel.appendChild(head())
      panel.appendChild(
        W.ui.emptyState('alert', '题目准备失败', msg,
          W.h('div', { class: 'row', style: { justifyContent: 'center', gap: '10px' } },
            W.ui.btn('重试', { variant: 'primary', icon: 'refresh', onClick: function () { prepare() } }),
            W.ui.btn('关闭', { variant: 'outline', onClick: confirmQuit }))),
      )
      focusFirst()
    }

    async function prepare() {
      state.phase = 'loading'
      state.pools = {}
      state.failedSubjects = []
      const subjects = W.data.subjects
      for (let i = 0; i < subjects.length; i++) {
        const s = subjects[i]
        setLoading(i + 1, subjects.length, s.name)
        try {
          await W.loadSubject(s.slug)
        } catch (e) {
          console.warn('诊断: 学科明细加载失败', s.slug, e)
          state.failedSubjects.push(s.name)
          continue
        }
        try {
          state.pools[s.slug] = buildPool(s)
        } catch (e) {
          console.error('诊断: 题池生成失败', s.slug, e)
          state.failedSubjects.push(s.name)
        }
      }
      if (state.failedSubjects.length) {
        W.toast('「' + state.failedSubjects.join('、') + '」题目准备失败, 已跳过这些学科', 'error', 5000)
      }
      const order = planOrder(state.pools, TOTAL)
      if (!order.length) {
        showError('本机题库没有可用的选择题(可能学科数据未加载完整)。请检查网络后重试。')
        return
      }
      // 组题: 先按学科顺序占位, 实际取题时再按当前难度自适应选择
      state.items = order.map(function (slug) { return { slug: slug } })
      state.idx = 0
      state.level = 0
      state.streak = 0
      state.results = []
      state.phase = 'question'
      if (order.length < TOTAL) W.toast('本机题库题量有限, 本次诊断共 ' + order.length + ' 题', 'info', 3500)
      renderQuestion()
    }

    /** 从该科题池取一题: 优先当前难度档, 其次任意未用题 */
    function takeQuestion(slug) {
      const pool = state.pools[slug] || []
      let item = null
      for (const it of pool) if (!it.used && it.levelIdx === state.level) { item = it; break }
      if (!item) for (const it of pool) if (!it.used) { item = it; break }
      if (item) item.used = true
      return item
    }

    function renderQuestion() {
      const slot = state.items[state.idx]
      const item = takeQuestion(slot.slug)
      if (!item) { next(); return }
      slot.item = item
      state.judged = false
      const q = item.q
      panel.innerHTML = ''
      panel.appendChild(head())
      panel.appendChild(progress())
      panel.appendChild(
        W.h('div', { class: 'row-wrap', style: { marginTop: '2px' } },
          W.ui.badge(item.subjectName, 'badge-primary'),
          W.ui.badge(item.level, item.levelIdx ? 'badge-warning' : 'badge-success'),
          W.h('span', { class: 'muted small', style: { marginLeft: 'auto' } }, state.level ? '已升到中等难度' : '基础难度')),
      )
      const card = W.h('div', { class: 'card diag-q-card' })
      card.appendChild(W.h('div', { class: 'diag-stem', tabindex: '-1' }, q.stem))
      if (q.options && q.options.length === 4) {
        const opts = W.h('div', { class: 'diag-options', role: 'group', 'aria-label': '选项' })
        const btns = []
        for (let oi = 0; oi < q.options.length; oi++) {
          ;(function (idx2, text) {
            const b = W.h(
              'button',
              { class: 'diag-option', type: 'button', onclick: function () { if (!state.judged) answer(idx2, null) } },
              W.h('span', { class: 'diag-opt-letter' }, LETTERS[idx2]),
              W.h('span', { class: 'flex-1' }, text),
            )
            b.__oi = idx2
            btns.push(b)
            opts.appendChild(b)
          })(oi, q.options[oi])
        }
        card.appendChild(opts)
        card.__btns = btns
      } else {
        // 兜底: 无选项的题按填空作答
        const input = W.h('input', { class: 'input', placeholder: '在此写下你的答案', 'aria-label': '作答' })
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') answer(null, input.value) })
        card.appendChild(input)
        card.appendChild(W.h('div', { class: 'diag-actions' }, W.ui.btn('提交', { variant: 'primary', icon: 'check', onClick: function () { answer(null, input.value) } })))
        card.__input = input
      }
      panel.appendChild(card)
      // 打开/换题时聚焦首题(选项或题干)
      const first = card.__btns ? card.__btns[0] : (card.__input || card.querySelector('.diag-stem'))
      try { first.focus() } catch (e) { /* ignore */ }
    }

    function answer(picked, written) {
      if (state.judged) return
      const item = state.items[state.idx].item
      const q = item.q
      const grade = W.gradeQuestion('选择', q, picked, written)
      if (grade === 'unanswered') {
        W.toast('请先作答', 'error')
        return
      }
      state.judged = true
      const correct = grade === 'correct'
      state.results.push({ slug: item.slug, correct: correct })
      // 自适应: 连续答对 2 题升中等; 答错回简单(仅在题池内切换)
      if (correct) {
        state.streak++
        if (state.streak >= 2 && state.level < LEVELS.length - 1) { state.level++; state.streak = 0 }
      } else {
        state.level = 0
        state.streak = 0
      }

      const card = panel.querySelector('.diag-q-card')
      if (card && card.__btns) {
        for (const b of card.__btns) {
          const letter = LETTERS[b.__oi]
          b.classList.toggle('correct', letter === q.answer)
          b.classList.toggle('wrong', picked != null && b.__oi === picked && letter !== q.answer)
          b.disabled = true
        }
      } else if (card && card.__input) {
        card.__input.disabled = true
      }
      const progressEl = panel.querySelector('.diag-meta')
      if (progressEl) progressEl.replaceWith(progress())

      const analysis = String(q.analysis || '').replace(/\s+/g, ' ').trim()
      const fb = W.h(
        'div',
        { class: 'diag-feedback ' + (correct ? 'win' : 'lose'), 'aria-live': 'polite' },
        W.h('div', { class: 'row-wrap' },
          W.h('span', { class: 'badge ' + (correct ? 'badge-success' : 'badge-danger') }, correct ? '答对了' : '答错了'),
          W.h('span', { style: { fontWeight: '700' } }, '正确答案: ' + q.answer),
          q.topic ? W.h('span', { class: 'muted small' }, '考点: ' + q.topic) : null),
        analysis ? W.h('div', { class: 'muted' }, '解析: ' + (analysis.length > 160 ? analysis.slice(0, 160) + '…' : analysis)) : null,
        W.h('div', { class: 'diag-actions' },
          W.ui.btn(state.idx + 1 >= state.items.length ? '查看诊断结果' : '下一题', {
            variant: 'primary', icon: 'chevron-right',
            onClick: function () { next() },
          })),
      )
      if (card) card.appendChild(fb)
      const nextBtn = fb.querySelector('button')
      if (nextBtn) nextBtn.focus()
    }

    function next() {
      state.idx++
      if (state.idx >= state.items.length) {
        state.phase = 'result'
        renderResult()
        return
      }
      renderQuestion()
    }

    function renderResult() {
      const bySlug = {}
      for (const r of state.results) {
        bySlug[r.slug] = bySlug[r.slug] || { n: 0, c: 0 }
        bySlug[r.slug].n++
        if (r.correct) bySlug[r.slug].c++
      }
      const scores = {}
      for (const s in bySlug) scores[s] = Math.round((bySlug[s].c / bySlug[s].n) * 100)
      const weakSlugs = Object.keys(scores).filter(function (s) { return scores[s] < WEAK_LINE }).sort(function (a, b) { return scores[a] - scores[b] }).slice(0, 3)
      const total = state.results.length
      const correctN = state.results.filter(function (r) { return r.correct }).length

      panel.innerHTML = ''
      panel.appendChild(head())
      panel.appendChild(progress())
      panel.appendChild(
        W.ui.card(
          W.h('div', { style: { textAlign: 'center', padding: '6px 0 2px' } },
            W.h('div', { style: { color: weakSlugs.length ? 'var(--primary)' : 'var(--success)' } }, W.icon(weakSlugs.length ? 'target' : 'trophy', 38)),
            W.h('h2', { style: { fontSize: '19px', margin: '8px 0 0' } }, '诊断完成: 答对 ' + correctN + ' / ' + total),
            W.h('p', { class: 'muted small', style: { marginTop: '4px' } }, weakSlugs.length ? '以下 ' + weakSlugs.length + ' 科正确率低于 ' + WEAK_LINE + '%, 将作为冲刺路线的薄弱科目' : '各科基础扎实, 按今日温故推进即可')),
        ),
      )
      const rows = W.h('div', { class: 'card diag-q-card' })
      const ordered = W.data.subjects.filter(function (s) { return scores[s.slug] != null })
      for (const s of ordered) {
        const pct = scores[s.slug]
        rows.appendChild(
          W.h('div', { class: 'diag-score-row' },
            W.ui.subjectIcon(s, 16),
            W.h('div', { class: 'diag-score-main' },
              W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
                W.h('span', { style: { fontWeight: '600', fontSize: '13.5px' } }, s.name),
                W.h('span', { class: 'small ' + (pct < WEAK_LINE ? '' : 'muted'), style: pct < WEAK_LINE ? { color: 'var(--danger)', fontWeight: '700' } : null },
                  bySlug[s.slug].c + '/' + bySlug[s.slug].n + ' · ' + pct + '%' + (pct < WEAK_LINE ? ' · 薄弱' : ''))),
              W.ui.progress(pct, pct < WEAK_LINE ? 'var(--danger)' : s.color)),
          ),
        )
      }
      panel.appendChild(rows)
      panel.appendChild(
        W.h('div', { class: 'diag-actions' },
          W.ui.btn(weakSlugs.length ? '生成冲刺路线' : '保存摸底结果', { variant: 'primary', size: 'lg', icon: 'check-circle', onClick: function () { finish(scores, weakSlugs) } }),
          W.ui.btn('重新诊断', { variant: 'outline', icon: 'refresh', onClick: function () { prepare() } }),
        ),
      )
      panel.scrollTop = 0
      // 结果页聚焦主操作(生成冲刺路线), 而非右上角退出
      const primaryBtn = panel.querySelector('.diag-actions .btn-primary')
      try { (primaryBtn || focusables()[0]).focus() } catch (e) { /* ignore */ }
    }

    function finish(scores, weakSlugs) {
      W.setSettings({
        sprintPlan: { scores: scores, weakSlugs: weakSlugs, createdAt: Date.now(), total: state.results.length },
        diagDone: true,
      })
      W.toast(weakSlugs.length ? '诊断完成! 冲刺路线已生成, 首页查看' : '诊断完成! 各科基础扎实', 'success', 3200)
      close()
    }

    W.loadCss('css/diag.css').then(prepare, function (e) {
      // 样式加载失败不阻塞(仅缺样式), 记录后继续
      console.warn('诊断样式加载失败(继续以默认样式运行):', e)
      prepare()
    })

    return { close: close }
  }

  W.diag = {
    start: start,
    isOpen: function () { return !!session },
  }
})()
