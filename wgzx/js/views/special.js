// 温故知新静态版 · 专项突破视图(2026 深圳中考)
// 五个板块: 政策速览 / 学科专项 / 道法开卷速查 / 体育中考 / 闯关练习
// 数据源: public/data/special.js(window.WGZX_SPECIAL)
;(function () {
  'use strict'

  var W = window.W
  if (!W.views) W.views = {}

  var LETTERS = ['A', 'B', 'C', 'D']

  function SP() { return window.WGZX_SPECIAL || {} }

  // ---------- 共享小组件(与 study.js 同范式, 本视图内私有) ----------

  function pageHead(icon, title, sub) {
    return W.h(
      'div',
      { style: { marginBottom: '16px' } },
      W.h('h1', { class: 'section-title', style: { fontSize: '22px', margin: '0' } }, W.icon(icon, 20), title),
      sub ? W.h('p', { class: 'muted', style: { fontSize: '13.5px', marginTop: '5px', marginBottom: '0' } }, sub) : null,
    )
  }

  /** seg 选择组 */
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
        var b = W.h('button', { class: 'seg-item', type: 'button', onclick: function () { cur = it.v; paint(); onChange(it.v) } }, it.label)
        b.__v = it.v
        el.appendChild(b)
      })(items[i])
    }
    paint()
    return el
  }

  function fieldBlock(label, control, hint) {
    return W.h('div', { class: 'field' }, W.h('span', { class: 'field-label' }, label), control,
      hint ? W.h('span', { class: 'muted', style: { fontSize: '12px' } }, hint) : null)
  }

  function shuffle(arr, notEqualTo) {
    var out = arr.slice()
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1))
      var t = out[i]; out[i] = out[j]; out[j] = t
    }
    if (notEqualTo && out.length > 1) {
      var same = true
      for (var k = 0; k < out.length; k++) if (out[k] !== arr[k]) { same = false; break }
      if (same) { var h = out[0]; out[0] = out[1]; out[1] = h }
    }
    return out
  }

  /** 章节按名称关键词查找(理化实验操作通关等专题章) */
  function findChapter(slug, keyword) {
    var s = W.data.getSubject(slug)
    if (!s) return null
    for (var i = 0; i < s.chapters.length; i++) {
      if (s.chapters[i].name.indexOf(keyword) >= 0) return { chapter: s.chapters[i], subject: s }
    }
    return null
  }

  // ---------- 1. 政策速览 ----------

  function policyTab(state) {
    var sp = SP()
    var p = sp.policy || {}
    var kids = []

    // 倒计时 + 总分双卡(年份/日期由配置派生, 过期自动顺延, 不再硬编码 2026)
    var examDate = W.store.settings.examDate || W.defaultExamDate()
    var days = W.daysUntil(examDate)
    var yearOfExam = examDate.slice(0, 4)
    kids.push(
      W.h(
        'div',
        { class: 'stat-grid' },
        W.ui.card(
          W.h('div', { class: 'stat-num', style: { color: 'var(--primary)' } }, days != null && days >= 0 ? String(days) : '—'),
          W.h('div', { class: 'stat-label' }, W.icon('calendar', 13), (p.city || '深圳') + ' ' + yearOfExam + '中考 · ' + (p.examDates || '')),
          { __cls: 'card-pad-sm' },
        ),
        W.ui.card(
          W.h('div', { class: 'stat-num' }, String(p.totalScore || 630)),
          W.h('div', { class: 'stat-label' }, W.icon('target', 13), '中考总分(分)'),
          { __cls: 'card-pad-sm' },
        ),
        W.ui.card(
          W.h('div', { class: 'stat-num', style: { color: 'var(--danger)' } }, '20'),
          W.h('div', { class: 'stat-label' }, W.icon('flask', 13), '理化实验操作(物理10+化学10)'),
          { __cls: 'card-pad-sm' },
        ),
        W.ui.card(
          W.h('div', { class: 'stat-num', style: { color: 'var(--warning)' } }, '14'),
          W.h('div', { class: 'stat-label' }, W.icon('play', 13), '体育过程性评价(分)'),
          { __cls: 'card-pad-sm' },
        ),
      ),
    )

    // 政策事实清单
    var factRows = W.h('div', { class: 'list-card' })
    var facts = p.facts || []
    for (var i = 0; i < facts.length; i++) {
      ;(function (f) {
        factRows.appendChild(
          W.h('div', { class: 'spec-fact-row' },
            W.h('span', { class: 'spec-fact-k' }, W.icon('check-circle', 14), f.k),
            W.h('span', { class: 'flex-1', style: { lineHeight: '1.7' } }, f.v),
          ),
        )
      })(facts[i])
    }
    kids.push(
      W.ui.card(
        W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
          W.h('h3', { style: { fontSize: '15px', margin: '0' } }, yearOfExam + ' 年' + (p.city || '') + '中考政策速览'),
          W.ui.badge(yearOfExam + ' 新中考', 'badge-danger')),
        W.h('div', { class: 'mt-1' }, factRows),
      ),
    )

    // 理化实验操作通关入口(链接到学科「中考实验操作通关」章)
    var labs = [
      { slug: 'physics', name: '物理实验操作', icon: 'atom', color: '#0f766e', kw: '实验操作通关' },
      { slug: 'chemistry', name: '化学实验操作', icon: 'flask', color: '#b45309', kw: '实验操作通关' },
    ]
    var labCards = W.h('div', { class: 'stat-grid' })
    for (var li = 0; li < labs.length; li++) {
      ;(function (lab) {
        var hit = findChapter(lab.slug, lab.kw)
        var kpList = (hit && hit.chapter.kps) || []
        var titles = kpList.map(function (kp) { return kp.title.replace(/^实验操作·/, '') })
        var preview = titles.slice(0, 3).join(' · ') + (titles.length > 3 ? ' 等 ' + titles.length + ' 个实验' : '')
        var cardEl = W.h(
          'div',
          {
            class: 'card card-hover spec-lab-card',
            onclick: function () { if (hit) W.go('chapter', { uid: hit.chapter.uid }) },
            role: 'link',
            tabindex: 0,
            onkeydown: function (e) { if (e.key === 'Enter' && hit) W.go('chapter', { uid: hit.chapter.uid }) },
          },
          W.h('div', { class: 'ico-wrap', style: { background: lab.color + '1a', color: lab.color } }, W.icon(lab.icon, 20)),
          W.h('div', { class: 'flex-1', style: { minWidth: '0' } },
            W.h('h3', { style: { fontSize: '15px', margin: '0 0 4px' } }, lab.name + '通关 · 10 分'),
            W.h('div', { class: 'muted small', style: { lineHeight: '1.7' } }, preview || '实验操作专题内容'),
            W.h('div', { class: 'row-wrap mt-1', style: { gap: '6px' } },
              W.ui.badge('操作步骤', 'badge-soft'), W.ui.badge('评分要点', 'badge-soft'), W.ui.badge('易扣分', 'badge-soft')),
          ),
          W.icon('chevron-right', 16),
        )
        labCards.appendChild(cardEl)
      })(labs[li])
    }
    kids.push(
      W.ui.sectionTitle('flask', '理化实验操作(各 10 分, 共 20 分)', W.ui.badge('知识点内含步骤/评分/扣分点', 'badge-info')),
      labCards,
    )

    // 新模块入口: 虚拟实验室 / 看图理解 / 模拟面试(独立模块, 按路由动态加载)
    kids.push(
      W.ui.sectionTitle('graduation', '动手练 · 新工具'),
      W.h(
        'div',
        { class: 'stat-grid' },
        W.h('a', { href: '#/lab', class: 'card card-hover spec-lab-card', style: { textDecoration: 'none', color: 'inherit' } },
          W.h('div', { class: 'ico-wrap', style: { background: 'rgba(180,83,9,0.1)', color: '#b45309' } }, W.icon('flask', 20)),
          W.h('div', { class: 'flex-1', style: { minWidth: '0' } },
            W.h('h3', { style: { fontSize: '15px', margin: '0 0 4px' } }, '虚拟实验室'),
            W.h('div', { class: 'muted small', style: { lineHeight: '1.7' } }, '物理 5 · 化学 4 · 生物 3 个实验: 摆器材→分步操作→看现象→记数据→出报告, 按步骤评分'))),
        W.h('a', { href: '#/view', class: 'card card-hover spec-lab-card', style: { textDecoration: 'none', color: 'inherit' } },
          W.h('div', { class: 'ico-wrap', style: { background: 'rgba(15,118,110,0.1)', color: '#0f766e' } }, W.icon('eye', 20)),
          W.h('div', { class: 'flex-1', style: { minWidth: '0' } },
            W.h('h3', { style: { fontSize: '15px', margin: '0 0 4px' } }, '看图理解'),
            W.h('div', { class: 'muted small', style: { lineHeight: '1.7' } }, '分子/细胞/光路/磁场/等高线/地球运动…15 个可调参数的交互动画, 看见原理'))),
        W.h('a', { href: '#/mock', class: 'card card-hover spec-lab-card', style: { textDecoration: 'none', color: 'inherit' } },
          W.h('div', { class: 'ico-wrap', style: { background: 'rgba(194,41,32,0.08)', color: 'var(--primary)' } }, W.icon('message', 20)),
          W.h('div', { class: 'flex-1', style: { minWidth: '0' } },
            W.h('h3', { style: { fontSize: '15px', margin: '0 0 4px' } }, '模拟面试'),
            W.h('div', { class: 'muted small', style: { lineHeight: '1.7' } }, '道法说理 · 实验口述 · 英语问答 · 综合自述: 逐题作答, AI 按评分点打分出报告'))),
      ),
    )

    if (p.note) {
      kids.push(
        W.ui.card(
          W.h('div', { class: 'small', style: { display: 'flex', gap: '8px', alignItems: 'flex-start', background: 'var(--warning-soft)', borderRadius: '10px', padding: '10px 12px', color: 'var(--fg)' } },
            W.icon('info', 15), W.h('span', { style: { lineHeight: '1.8' } }, p.note)),
          { __cls: 'mt-2' },
        ),
      )
    }
    return kids
  }

  // ---------- 2. 学科专项突破 ----------

  function topicsTab(state) {
    var sp = SP()
    var groups = sp.specialTopics || []
    if (!groups.length) return [W.ui.emptyState('info', '暂无专项数据', 'data/special.js 加载异常')]
    if (!state.topicSlug) state.topicSlug = groups[0].slug

    var seg = segGroup(groups.map(function (g) { return { v: g.slug, label: g.subject } }), state.topicSlug, function (v) { state.topicSlug = v; state.rerender() })

    var group = null
    for (var i = 0; i < groups.length; i++) if (groups[i].slug === state.topicSlug) group = groups[i]
    var grid = W.h('div', { class: 'spec-topic-grid' })
    var topics = (group && group.topics) || []
    for (var ti = 0; ti < topics.length; ti++) {
      ;(function (topic) {
        var refs = W.h('div', { class: 'row-wrap', style: { gap: '6px', marginTop: '10px' } })
        for (var ri = 0; ri < (topic.refs || []).length; ri++) {
          ;(function (ref) {
            refs.appendChild(W.h('button', {
              class: 'badge badge-soft spec-ref-badge', type: 'button', title: '检索「' + ref + '」相关知识点',
              onclick: function () { W.go('search', { q: ref }) },
            }, W.icon('search', 11), ref))
          })(topic.refs[ri])
        }
        grid.appendChild(
          W.ui.card(
            W.h('div', { class: 'row', style: { justifyContent: 'space-between', gap: '8px' } },
              W.h('h3', { style: { fontSize: '15.5px', margin: '0' } }, topic.name),
              W.ui.badge('专项', 'badge-primary')),
            W.h('p', { class: 'small', style: { margin: '8px 0 0', lineHeight: '1.85', whiteSpace: 'pre-wrap' } }, topic.method),
            refs,
          ),
        )
      })(topics[ti])
    }

    return [
      fieldBlock('学科', seg, '按题型/模型/方法横向聚合, 与章节学习互补; 点标签可检索站内相关知识点'),
      grid,
    ]
  }

  // ---------- 3. 道法开卷速查 ----------

  function daoFaTab(state) {
    var sp = SP()
    var dd = sp.daoFaOpen || {}
    var entries = dd.entries || []
    if (!entries.length) return [W.ui.emptyState('info', '暂无速查数据', '')]

    var filterInput = W.h('input', { type: 'search', class: 'input', placeholder: '输入关键词筛选, 如「友谊」「宪法」「创新」…', 'aria-label': '筛选道法速查条目' })
    filterInput.value = state.daoFilter
    filterInput.addEventListener('input', function () {
      state.daoFilter = filterInput.value.trim()
      renderList()
    })

    var listWrap = W.h('div', { class: 'mt-2' })
    function renderList() {
      listWrap.innerHTML = ''
      var q = state.daoFilter.toLowerCase()
      var list = entries.filter(function (e) {
        if (!q) return true
        var hay = (e.keys || []).join(',') + ' ' + e.point + ' ' + e.ask
        return hay.toLowerCase().indexOf(q) >= 0
      })
      if (!list.length) {
        listWrap.appendChild(W.ui.emptyState('search', '没有匹配的条目', '换个关键词试试, 如「权利」「梦想」'))
        return
      }
      var stack = W.h('div', { class: 'list-stack' })
      for (var i = 0; i < list.length; i++) {
        ;(function (e) {
          var keyChips = W.h('div', { class: 'row-wrap', style: { gap: '5px' } })
          for (var k = 0; k < (e.keys || []).length; k++) keyChips.appendChild(W.ui.badge(e.keys[k], 'badge-primary'))
          stack.appendChild(
            W.ui.card(
              W.h('div', { class: 'row-wrap', style: { gap: '6px', alignItems: 'center' } }, keyChips,
                W.h('span', { class: 'muted small', style: { marginLeft: 'auto' } }, e.ask)),
              W.h('p', { style: { margin: '8px 0 0', fontSize: '14px', lineHeight: '1.85' } }, e.point),
            ),
          )
        })(list[i])
      }
      listWrap.appendChild(stack)
    }
    renderList()

    return [
      W.ui.card(
        W.h('div', { class: 'small', style: { display: 'flex', gap: '8px', alignItems: 'flex-start', background: 'var(--info-soft)', borderRadius: '10px', padding: '10px 12px' } },
          W.icon('lightbulb', 15), W.h('span', { style: { lineHeight: '1.8' } }, dd.intro || '')),
        W.h('div', { class: 'mt-2' }, filterInput),
      ),
      listWrap,
    ]
  }

  // ---------- 4. 体育中考 ----------

  function sportsTab(state) {
    var sp = SP()
    var sports = sp.sports || {}
    var kids = []

    // 4.1 过程性评价自检
    var proc = sports.process || {}
    var parts = proc.parts || []
    var check = state.sportsCheck
    var procCards = W.h('div', { class: 'spec-topic-grid' })
    var totalEst = 0
    var totalFull = 0
    for (var pi = 0; pi < parts.length; pi++) {
      ;(function (part, pidx) {
        var doneN = 0
        var itemRows = W.h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' } })
        for (var ii = 0; ii < (part.items || []).length; ii++) {
          ;(function (item, idx) {
            var key = pidx + '-' + idx
            var cb = W.h('input', { type: 'checkbox' })
            cb.checked = !!check[key]
            cb.addEventListener('change', function () {
              check[key] = cb.checked
              state.rerender()
            })
            itemRows.appendChild(
              W.h('label', { class: 'checkbox-row', style: { alignItems: 'flex-start' } }, cb,
                W.h('span', { style: { lineHeight: '1.65' } },
                  W.h('b', { style: { fontSize: '13.5px' } }, item.name),
                  W.h('span', { class: 'muted small', style: { display: 'block' } }, item.hint))),
            )
            if (check[key]) doneN++
          })(part.items[ii], ii)
        }
        var n = (part.items || []).length || 1
        var est = Math.round((part.score || 0) * doneN / n)
        totalEst += est
        totalFull += part.score || 0
        procCards.appendChild(
          W.ui.card(
            W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
              W.h('h3', { style: { fontSize: '14.5px', margin: '0' } }, part.name),
              W.h('span', { class: 'badge ' + (doneN >= n ? 'badge-success' : 'badge-warning') }, '自检约 ' + est + ' / ' + part.score + ' 分')),
            itemRows,
          ),
        )
      })(parts[pi], pi)
    }
    kids.push(
      W.ui.sectionTitle('target', '过程性评价自检(共 14 分)',
        W.ui.badge('自检约 ' + totalEst + ' / ' + totalFull + ' 分', totalEst >= totalFull ? 'badge-success' : 'badge-warning')),
      procCards,
    )
    if (proc.note) {
      kids.push(W.h('p', { class: 'muted small', style: { margin: '8px 0 0' } }, W.icon('info', 12), ' ' + proc.note))
    }

    // 4.2 现场考试
    var field = sports.field || {}
    var fieldCards = W.h('div', { class: 'stat-grid' })
    var cats = field.cats || []
    for (var ci = 0; ci < cats.length; ci++) {
      ;(function (cat) {
        fieldCards.appendChild(
          W.ui.card(
            W.h('h3', { style: { fontSize: '14.5px', margin: '0 0 6px' } }, cat.name),
            W.h('div', { class: 'small', style: { color: 'var(--muted-fg)', lineHeight: '1.7' } }, cat.items),
            W.h('p', { class: 'small', style: { margin: '8px 0 0', lineHeight: '1.75' } }, W.icon('lightbulb', 12), ' ' + cat.tip),
          ),
        )
      })(cats[ci])
    }
    kids.push(
      W.ui.sectionTitle('play', '现场考试(三大类 16 小项选 3)', null),
      fieldCards,
    )
    if (field.note) kids.push(W.h('p', { class: 'muted small', style: { margin: '8px 0 0' } }, W.icon('info', 12), ' ' + field.note))

    // 4.3 通识题库(互动练习)
    var quiz = state.sportsQuiz
    var qList = sports.quiz || []
    var quizCard = null
    if (quiz.on && qList.length) {
      var q = qList[quiz.idx]
      var head = W.h(
        'div',
        { class: 'quiz-progress-row' },
        W.h('div', { style: { flex: '1' } }, W.ui.progress((quiz.idx / qList.length) * 100)),
        W.h('span', { class: 'small', style: { whiteSpace: 'nowrap', fontWeight: '600' } }, '第 ' + (quiz.idx + 1) + ' / ' + qList.length + ' 题'),
      )
      var opts = W.h('div', { class: 'quiz-options' })
      for (var oi = 0; oi < (q.options || []).length; oi++) {
        ;(function (idx2, text) {
          var b = W.h('button', {
            class: 'quiz-option', type: 'button',
            onclick: function () { if (!quiz.judged) { quiz.picked = idx2; paintOpts() } },
          }, W.h('span', { class: 'opt-letter' }, LETTERS[idx2]), W.h('span', { class: 'flex-1' }, text))
          b.__oi = idx2
          opts.appendChild(b)
        })(oi, q.options[oi])
      }
      function paintOpts() {
        for (var p = 0; p < opts.children.length; p++) {
          var b = opts.children[p]
          b.classList.toggle('picked', !quiz.judged && b.__oi === quiz.picked)
          b.classList.toggle('correct', quiz.judged && LETTERS[b.__oi] === q.answer)
          b.classList.toggle('wrong', quiz.judged && b.__oi === quiz.picked && LETTERS[b.__oi] !== q.answer)
          if (quiz.judged) b.disabled = true
        }
      }
      paintOpts()
      var panel = W.h('div', { class: 'quiz-analysis', style: quiz.judged ? {} : { display: 'none' } })
      if (quiz.judged) {
        panel.appendChild(W.h('span', { class: 'badge ' + (quiz.lastRight ? 'badge-success' : 'badge-danger'), style: { marginRight: '8px' } }, quiz.lastRight ? '答对了' : '答错了'))
        panel.appendChild(W.h('div', { style: { fontWeight: '700' } }, '正确答案: ' + q.answer))
        panel.appendChild(W.h('div', { class: 'muted', style: { fontSize: '13px', marginTop: '4px' } }, q.explain))
      }
      var foot = null
      if (!quiz.judged) {
        foot = W.ui.btn('提交', { variant: 'primary', icon: 'check', onClick: function () {
          if (quiz.picked == null) { W.toast('请先选择答案', 'error'); return }
          var right = LETTERS[quiz.picked] === q.answer
          quiz.lastRight = right
          if (right) quiz.correct++
          else quiz.wrong++
          quiz.judged = true
          state.rerender()
        } })
      } else {
        foot = W.ui.btn(quiz.idx + 1 >= qList.length ? '查看成绩' : '下一题', { variant: 'primary', icon: 'chevron-right', onClick: function () {
          if (quiz.idx + 1 >= qList.length) { quiz.on = false; quiz.finished = true }
          else { quiz.idx++; quiz.picked = null; quiz.judged = false }
          state.rerender()
        } })
      }
      quizCard = W.ui.card(head,
        W.h('div', { class: 'quiz-stem' }, q.q), opts, panel,
        W.h('div', { class: 'mt-3 row', style: { justifyContent: 'space-between' } },
          W.ui.btn('退出练习', { variant: 'ghost', onClick: function () { quiz.on = false; quiz.finished = false; state.rerender() } }),
          foot))
    } else if (quiz.finished) {
      quizCard = W.ui.card(
        W.h('div', { style: { textAlign: 'center', padding: '12px 0' } },
          W.h('div', { style: { color: 'var(--primary)' } }, W.icon('trophy', 36)),
          W.h('h3', { style: { margin: '8px 0 0' } }, '通识练习完成'),
          W.h('p', { class: 'muted', style: { marginTop: '6px' } }, '答对 ' + quiz.correct + ' 题 · 答错 ' + quiz.wrong + ' 题 · 得分率 ' + Math.round(quiz.correct / Math.max(1, quiz.correct + quiz.wrong) * 100) + '%'),
          W.h('div', { class: 'row mt-2', style: { justifyContent: 'center' } },
            W.ui.btn('再练一轮', { variant: 'primary', icon: 'refresh', onClick: startQuiz }))),
      )
    } else {
      quizCard = W.ui.card(
        W.h('div', { class: 'row-wrap', style: { justifyContent: 'space-between' } },
          W.h('div', {},
            W.h('h3', { style: { fontSize: '15px', margin: '0 0 4px' } }, '体育通识考试练习(过程性评价 · 2 分)'),
            W.h('p', { class: 'muted small', style: { margin: '0' } }, qList.length + ' 道健康与运动常识题: 热身与损伤处理、科学锻炼、营养睡眠、项目规则')),
          W.ui.btn('开始练习', { variant: 'primary', icon: 'play', onClick: startQuiz })),
      )
    }
    function startQuiz() {
      var s = state.sportsQuiz
      s.on = true
      s.finished = false
      s.idx = 0
      s.picked = null
      s.judged = false
      s.correct = 0
      s.wrong = 0
      state.rerender()
    }
    kids.push(W.ui.sectionTitle('brain', '体育通识题库', null), quizCard)

    return kids
  }

  // ---------- 5. 闯关练习(排序闯关) ----------

  function gamesTab(state) {
    var sp = SP()
    var games = sp.games || {}
    var kids = []

    var kindSeg = segGroup(
      [
        { v: 'chem', label: '化学实验流程' },
        { v: 'history', label: '历史时间线' },
      ],
      state.gameKind,
      function (v) { state.gameKind = v; state.gameLevel = -1; state.rerender() },
    )
    kids.push(fieldBlock('关卡类型', kindSeg, '按正确顺序依次点击条目; 全对得一星, 通关计入今日练习'))

    var levels = (state.gameKind === 'chem' ? games.chemOrder : games.historyOrder) || []

    if (state.gameLevel >= 0 && levels[state.gameLevel]) {
      kids.push(orderGameBoard(state, levels[state.gameLevel]))
      return kids
    }

    // 关卡列表
    var grid = W.h('div', { class: 'spec-topic-grid' })
    for (var i = 0; i < levels.length; i++) {
      ;(function (lv, idx) {
        var n = state.gameKind === 'chem' ? (lv.steps || []).length : (lv.items || []).length
        var starred = !!state.stars[state.gameKind + ':' + idx]
        grid.appendChild(
          W.h(
            'div',
            {
              class: 'card card-hover spec-level-card',
              onclick: function () { startLevel(state, idx) },
              role: 'button',
              tabindex: 0,
              onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startLevel(state, idx) } },
            },
            W.h('div', { class: 'row', style: { justifyContent: 'space-between', gap: '8px' } },
              W.h('h3', { style: { fontSize: '14.5px', margin: '0' } }, '第 ' + (idx + 1) + ' 关 · ' + lv.title),
              starred ? W.icon('star', 17) : W.icon('circle', 16)),
            W.h('p', { class: 'muted small', style: { margin: '6px 0 0', lineHeight: '1.7' } }, (lv.intro || '') + ' · 共 ' + n + ' 项排序'),
          ),
        )
      })(levels[i], i)
    }
    if (!levels.length) grid.appendChild(W.ui.emptyState('dice', '暂无关卡', ''))
    kids.push(grid)
    return kids
  }

  function startLevel(state, idx) {
    state.gameLevel = idx
    state.gamePlaced = []
    state.gameChecked = false
    state.gamePool = null // 惰性生成
    state.rerender()
  }

  function orderGameBoard(state, lv) {
    var isChem = state.gameKind === 'chem'
    var entries = (isChem ? lv.steps : (lv.items || []).map(function (it) { return it.label })) || []
    var correct = entries
    if (!state.gamePool) {
      state.gamePool = shuffle(entries, true)
    }
    var pool = state.gamePool
    var placed = state.gamePlaced
    var checked = state.gameChecked

    var head = W.h(
      'div',
      { class: 'row-wrap', style: { justifyContent: 'space-between', marginBottom: '12px' } },
      W.h('div', {},
        W.h('h2', { style: { fontSize: '17px', margin: '0' } }, lv.title),
        W.h('p', { class: 'muted small', style: { margin: '4px 0 0' } }, lv.intro || '')),
      W.ui.btn('返回关卡', { variant: 'ghost', size: 'sm', onClick: function () { state.gameLevel = -1; state.gamePool = null; state.rerender() } }),
    )

    // 已排区
    var slotBox = W.h('div', { class: 'spec-order-slots' })
    for (var i = 0; i < correct.length; i++) {
      var label = placed.length > i ? placed[i] : null
      var ok = null
      if (checked && label != null) ok = label === correct[i]
      var slot = W.h(
        'div',
        { class: W.cls('spec-order-slot', label != null && 'filled', checked && ok === true && 'ok', checked && ok === false && 'bad') },
        W.h('span', { class: 'spec-order-no' }, String(i + 1)),
        label != null ? W.h('span', { class: 'spec-order-label' }, label) : W.h('span', { class: 'muted small' }, '…'),
        checked && label != null && !isChem
          ? W.h('span', { class: 'muted small', style: { marginLeft: 'auto', whiteSpace: 'nowrap' } }, yearLabel(lv, label))
          : null,
        label != null && !checked
          ? W.h('button', {
              class: 'icon-btn', type: 'button', title: '移除', 'aria-label': '移除第 ' + (i + 1) + ' 项',
              onclick: function () {
                var k = placed.indexOf(label)
                if (k >= 0) { placed.splice(k, 1); state.rerender() }
              },
            }, W.icon('x', 13))
          : null,
      )
      slotBox.appendChild(slot)
    }

    // 待选区
    var poolBox = W.h('div', { class: 'spec-order-pool' })
    var rest = pool.filter(function (x) { return placed.indexOf(x) < 0 })
    if (!rest.length) {
      poolBox.appendChild(W.h('p', { class: 'muted small', style: { textAlign: 'center', width: '100%', margin: '0' } }, checked ? '已判分' : '已全部排好, 点「检查答案」'))
    }
    for (var r = 0; r < rest.length; r++) {
      ;(function (item) {
        poolBox.appendChild(
          W.h('button', { class: 'spec-order-chip', type: 'button', onclick: function () { if (!checked) { placed.push(item); state.rerender() } } }, item),
        )
      })(rest[r])
    }

    var actions = W.h('div', { class: 'row-wrap mt-2', style: { justifyContent: 'center' } })
    if (!checked && placed.length === correct.length) {
      actions.appendChild(W.ui.btn('检查答案', { variant: 'primary', icon: 'check', onClick: function () {
        state.gameChecked = true
        var allRight = true
        for (var i2 = 0; i2 < correct.length; i2++) if (placed[i2] !== correct[i2]) { allRight = false; break }
        if (allRight) {
          state.stars[state.gameKind + ':' + state.gameLevel] = true
          W.bumpActivity('quizzes', 1)
          W.toast('全对! 摘得一星, 已计入今日练习', 'success')
        } else {
          W.toast('有排错的项, 看看红色标记再试一次', 'error')
        }
        state.rerender()
      } }))
      actions.appendChild(W.ui.btn('重来', { variant: 'outline', icon: 'refresh', onClick: function () { state.gamePlaced = []; state.gamePool = null; state.gameChecked = false; state.rerender() } }))
    }

    // 结果横幅
    if (checked) {
      var rightN = 0
      for (var i3 = 0; i3 < correct.length; i3++) if (placed[i3] === correct[i3]) rightN++
      var allRight2 = rightN === correct.length
      actions.appendChild(
        W.ui.btn(allRight2 ? '再玩一次' : '再试一次', { variant: allRight2 ? 'primary' : 'outline', icon: 'refresh', onClick: function () { startLevel(state, state.gameLevel) } }),
      )
      var levels = (state.gameKind === 'chem' ? (SP().games || {}).chemOrder : (SP().games || {}).historyOrder) || []
      if (allRight2 && state.gameLevel + 1 < levels.length) {
        actions.appendChild(W.ui.btn('下一关', { variant: 'primary', icon: 'chevron-right', onClick: function () { startLevel(state, state.gameLevel + 1) } }))
      }
      return [
        head,
        W.ui.card(
          W.h('div', { class: 'row-wrap', style: { justifyContent: 'space-between' } },
            W.h('span', { class: 'badge ' + (allRight2 ? 'badge-success' : 'badge-warning'), style: { fontSize: '13px' } },
              allRight2 ? '★ 全对通过' : '对了 ' + rightN + ' / ' + correct.length),
            W.h('span', { class: 'muted small' }, isChem ? '正确流程即评分顺序' : '按时间先后排列')),
          W.h('div', { class: 'mt-2' }, slotBox),
          W.h('div', { class: 'mt-2' }, poolBox),
          actions,
        ),
      ]
    }

    return [
      head,
      W.ui.card(
        W.h('p', { class: 'muted small', style: { margin: '0 0 10px' } }, isChem
          ? '按正确操作顺序点击下方步骤条目, 排错了可点 × 移除'
          : '按时间先后顺序点击下方事件条目(年份判分后显示), 排错了可点 × 移除'),
        slotBox,
        W.h('div', { class: 'mt-2' }, poolBox),
        actions,
      ),
    ]
  }

  function yearLabel(lv, label) {
    var items = lv.items || []
    for (var i = 0; i < items.length; i++) {
      if (items[i].label === label) {
        var y = items[i].year
        if (y == null) return ''
        return y < 0 ? '公元前 ' + Math.abs(y) + ' 年左右' : String(y) + ' 年'
      }
    }
    return ''
  }

  // ---------- 视图入口 ----------

  W.views.special = function (rootEl, view, ctx) {
    var state = {
      tab: 'policy',
      topicSlug: '',
      daoFilter: '',
      sportsCheck: {},
      sportsQuiz: { on: false, finished: false, idx: 0, picked: null, judged: false, correct: 0, wrong: 0 },
      gameKind: 'chem',
      gameLevel: -1,
      gamePool: null,
      gamePlaced: [],
      gameChecked: false,
      stars: {},
      rerender: function () { render() },
    }

    var TABS = [
      { v: 'policy', label: '政策速览', icon: 'info' },
      { v: 'topics', label: '学科专项', icon: 'sigma' },
      { v: 'daofa', label: '道法开卷', icon: 'scale' },
      { v: 'sports', label: '体育中考', icon: 'play' },
      { v: 'games', label: '闯关练习', icon: 'dice' },
    ]

    function tabBody() {
      if (state.tab === 'topics') return topicsTab(state)
      if (state.tab === 'daofa') return daoFaTab(state)
      if (state.tab === 'sports') return sportsTab(state)
      if (state.tab === 'games') return gamesTab(state)
      return policyTab(state)
    }

    function render() {
      rootEl.innerHTML = ''
      rootEl.appendChild(
        pageHead('target', '专项突破', (W.store.settings.examDate || W.defaultExamDate()).slice(0, 4) + ' 深圳中考政策对齐 · 按题型/模型横向冲刺 · 道法开卷速查 · 体育 14 分自检与闯关练习'),
      )
      rootEl.appendChild(
        W.ui.card(segGroup(TABS.map(function (t) { return { v: t.v, label: t.label } }), state.tab, function (v) { state.tab = v; render() })),
      )
      var parts = tabBody()
      for (var i = 0; i < parts.length; i++) {
        if (parts[i]) rootEl.appendChild(parts[i])
      }
      rootEl.appendChild(W.h('div', { class: 'mt-2' }))
    }

    render()
  }
})()
