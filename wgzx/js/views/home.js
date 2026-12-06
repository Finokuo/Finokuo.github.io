// 温故知新静态版 · 首页: Hero(搜索+倒计时) / 进度统计 / 学科宫格 / 今日温故 / 今日任务 / 功能入口
;(function () {
  'use strict'

  const W = window.W
  if (!W.views) W.views = {} // 兜底: 视图注册表须在 app.js 之前就绪

  function resolveGoals(settings) {
    const g = settings && settings.dailyGoals
    return {
      kps: (g && g.kps) || 5,
      quizzes: (g && g.quizzes) || 3,
      recalls: (g && g.recalls) || 5,
    }
  }

  function todayActivity() {
    return W.store.activityDays[W.todayStr()] || { minutes: 0, kps: 0, quizzes: 0, recalls: 0 }
  }

  function heroSection(ctx) {
    const examDate = W.store.settings.examDate || W.defaultExamDate()
    const days = W.daysUntil(examDate)
    const label = W.store.settings.examLabel || '深圳中考倒计时'
    const yearOfExam = examDate.slice(0, 4) // 年份由考试日期派生, 不再硬编码(随年份自动滚动)
    const search = W.h('input', {
      type: 'search',
      placeholder: '搜索知识点、学科、章节、标签…',
      'aria-label': '搜索知识点',
      onkeydown: function (e) {
        if (e.key === 'Enter' && e.target.value.trim()) W.go('search', { q: e.target.value.trim() })
      },
    })

    const countdown = W.h(
      'div',
      { class: 'card card-pad-sm countdown-card', style: { minWidth: '150px', cursor: 'pointer' }, onclick: function () { W.ai.openSettings() }, title: '点击设置中考日期(默认按深圳中考 ' + yearOfExam + ' 年 6 月 26 日—28 日, 过期自动顺延下一年)' },
      W.h('div', { class: 'countdown-num' }, days != null && days >= 0 ? days : '—'),
      W.h('div', { class: 'countdown-label' }, label + ' · ' + examDate.slice(5)),
    )

    return W.h(
      'div',
      { class: 'hero' },
      W.h('div', { class: 'row-wrap', style: { justifyContent: 'space-between' } },
        W.h(
          'div',
          { style: { flex: '0 1 auto', minWidth: '240px' } },
          W.h('h1', {}, '温故而知新'),
          W.h('p', { class: 'hero-sub' }, '7~9 年级九大学科复习平台: 知识点精讲 · 闪卡复习 · AI 答疑 · 智能出题 · 错题本 · 背诵打卡。数据全部保存在本机浏览器, 无需注册。'),
        ),
        countdown,
      ),
      W.h('div', { class: 'hero-search' }, W.h('span', { class: 'search-ico' }, W.icon('search', 18)), search),
      W.h(
        'div',
        { class: 'hero-badges' },
        W.ui.badge('九学科全覆盖', 'badge-primary'),
        W.ui.badge('适配 ' + yearOfExam + ' 深圳中考', 'badge-danger'),
        W.ui.badge('离线可用', 'badge-success'),
        W.ui.badge('进度自动保存', 'badge-info'),
      ),
    )
  }

  function progressSection(ctx) {
    const learned = Object.keys(W.store.learned).length
    const favs = Object.keys(W.store.favorites).length
    const due = W.selectDueUids(W.store.srs).length
    const pendingWrong = W.selectPendingWrong().length

    function statCard(num, label, icon, onClick) {
      const el = W.ui.card(W.h('div', { class: 'stat-num' }, String(num)), W.h('div', { class: 'stat-label' }, W.icon(icon, 13), label), { __cls: 'card-hover card-pad-sm stat-card' })
      el.addEventListener('click', onClick)
      el.setAttribute('role', 'button')
      el.setAttribute('tabindex', '0')
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() }
      })
      return el
    }

    return W.h(
      'div',
      { class: 'stat-grid mt-2' },
      statCard(learned, '已学知识点', 'check-circle', function () { W.go('stats') }),
      statCard(favs, '收藏夹', 'heart', function () { W.go('favorites') }),
      statCard(due, '今日到期复习', 'refresh', function () { W.go('review') }),
      statCard(pendingWrong, '待攻克错题', 'book-x', function () { W.go('wrongbook') }),
    )
  }

  // ---------- 新用户摸底诊断引导(C4) ----------
  var DIAG_DISMISS_MS = 7 * 24 * 60 * 60 * 1000

  /** 是否应展示诊断引导卡: 从未标记已学 && 未完成诊断 && 距「暂不」超过 7 天 */
  function shouldShowDiagGuide() {
    var s = W.store.settings || {}
    if (Object.keys(W.store.learned).length !== 0) return false
    if (s.diagDone || s.sprintPlan) return false
    return Date.now() - (s.diagDismissedAt || 0) > DIAG_DISMISS_MS
  }

  /** 懒加载诊断模块并打开覆盖层(加载失败 toast 提示, 不静默) */
  function openDiag() {
    if (W.diag && W.diag.isOpen && W.diag.isOpen()) return
    W.loadScript('js/diag.js')
      .then(function () {
        if (!W.diag || !W.diag.start) throw new Error('诊断模块未正确加载')
        W.diag.start()
      })
      .catch(function (e) {
        console.error('诊断模块加载失败:', e)
        W.toast('诊断模块加载失败: ' + ((e && e.message) || '请检查网络后重试'), 'error', 5000)
      })
  }

  function diagGuideCard() {
    // 引导卡仅首页出现, 样式走内联(diag.css 只随诊断覆盖层懒加载)
    var card = W.h(
      'div',
      {
        class: 'card', role: 'region', 'aria-label': '摸底诊断',
        style: { display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', padding: '16px 18px', borderLeft: '4px solid var(--primary)' },
      },
      W.h('div', { class: 'ico-wrap', style: { width: '42px', height: '42px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: '0', background: 'var(--primary-soft)', color: 'var(--primary)' } }, W.icon('target', 22)),
      W.h(
        'div',
        { class: 'flex-1', style: { minWidth: '220px' } },
        W.h('h3', { style: { fontSize: '16px' } }, '10 题摸底, 生成你的冲刺路线'),
        W.h('p', { class: 'muted', style: { fontSize: '13px', marginTop: '2px' } }, '九科按中考分值抽题 · 约 3 分钟 · 零 AI 调用, 结果只保存在本机; 诊断后首页会给出薄弱科目与每日复习建议'),
      ),
      W.h(
        'div',
        { class: 'row-wrap', style: { gap: '8px', marginLeft: 'auto' } },
        W.ui.btn('开始诊断', { variant: 'primary', icon: 'play', onClick: openDiag }),
        W.ui.btn('暂不', {
          variant: 'ghost', onClick: function () {
            W.setSettings({ diagDismissedAt: Date.now() })
            W.toast('已暂缓, 7 天后可再次从首页开始诊断', 'info')
          },
        }),
      ),
    )
    return W.h('div', { class: 'mt-2' }, card)
  }

  /** 冲刺路线横条: 有 sprintPlan 且弱科非空时显示; 弱科为空显示「基础扎实」 */
  function sprintBar() {
    var plan = W.store.settings && W.store.settings.sprintPlan
    if (!plan) return null
    var weak = (plan.weakSlugs || []).map(function (slug) { return W.data.getSubject(slug) }).filter(Boolean)
    var examDate = W.store.settings.examDate || W.defaultExamDate()
    var days = W.daysUntil(examDate)
    var dayText = days != null && days >= 0 ? '距中考 ' + days + ' 天' : '中考日期已设置'

    var redoBtn = W.ui.btn('重新诊断', {
      variant: 'ghost', size: 'sm', icon: 'refresh', title: '清除本次诊断结果并重新摸底',
      onClick: function () { W.setSettings({ diagDone: false }); openDiag() },
    })

    var body
    if (weak.length) {
      var chips = W.h('div', { class: 'row-wrap', style: { gap: '8px', marginLeft: 'auto' } })
      for (var i = 0; i < weak.length; i++) {
        ;(function (s) {
          chips.appendChild(
            W.ui.btn(s.name + ' ' + (plan.scores && plan.scores[s.slug] != null ? plan.scores[s.slug] + '%' : ''), {
              variant: 'outline', size: 'sm', icon: 'chevron-right', title: '进入' + s.name + '复习',
              onClick: function () { W.go('subject', { slug: s.slug }) },
            }))
        })(weak[i])
      }
      body = W.h(
        'div',
        { class: 'row-wrap', style: { justifyContent: 'space-between', rowGap: '10px' } },
        W.h(
          'div',
          { class: 'flex-1', style: { minWidth: '220px' } },
          W.h('div', { style: { fontWeight: '700', fontSize: '14.5px' } },
            W.icon('target', 16), ' 冲刺路线: ' + weak.map(function (s) { return s.name }).join(' · ') + ' — ' + dayText),
          W.h('div', { class: 'muted small', style: { marginTop: '2px' } }, '每天建议复习 3 个薄弱章节, 优先攻克正确率最低的科目; 点击科目直达'),
        ),
        chips,
      )
    } else {
      body = W.h(
        'div',
        { class: 'row-wrap', style: { justifyContent: 'space-between' } },
        W.h('div', { style: { fontWeight: '700', fontSize: '14.5px' } }, W.icon('check-circle', 16), ' 摸底结果: 各科基础扎实, 按今日温故推进即可'),
      )
    }
    return W.h('div', { class: 'mt-2' }, W.ui.card(body, W.h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: weak.length ? '2px' : '6px' } }, redoBtn), { __cls: 'sprint-bar' }))
  }

  function subjectGrid(ctx) {
    const grid = W.h('div', { class: 'subject-grid' })
    for (const s of W.data.subjects) {
      // 骨架/全量通用统计(索引模式首屏无 kp 明细, 也能显示进度)
      const st = W.data.subjectStats(s.slug)
      const pct = st.kpCount ? (st.learnedCount / st.kpCount) * 100 : 0

      grid.appendChild(
        W.h(
          'div',
          {
            class: 'card card-hover subject-card',
            onclick: function () { W.go('subject', { slug: s.slug }) },
            role: 'link',
            tabindex: 0,
            onkeydown: function (e) { if (e.key === 'Enter') W.go('subject', { slug: s.slug }) },
          },
          W.ui.subjectIcon(s, 21),
          W.h(
            'div',
            { class: 'flex-1' },
            W.h('h3', {}, s.name),
            W.h('div', { class: 'desc' }, s.description),
            W.h(
              'div',
              { class: 'meta-row' },
              W.h('span', {}, s.chapters.length + ' 章 · ' + st.kpCount + ' 知识点'),
            ),
            W.h('div', { class: 'row', style: { marginTop: '6px', gap: '8px' } },
              W.h('div', { style: { flex: '1' } }, W.ui.progress(pct, s.color)),
              W.h('span', { class: 'small muted', style: { whiteSpace: 'nowrap' } }, st.learnedCount + '/' + st.kpCount),
            ),
          ),
        ),
      )
    }
    return grid
  }

  function dailySection(ctx, rerender) {
    // 与学科宫格同一范式: 等宽并置卡(3/2/1 列随断点), 摘要由 CSS line-clamp 统一控制
    const box = W.h('div', { class: 'today-grid' })
    function render() {
      box.innerHTML = ''
      const items = W.data.dailyItems()
      if (items.length) {
        for (const item of items) {
          box.appendChild(
            W.ui.kpCard(item, {
              noWatch: false,
              snippet: item.kp.content,
            }),
          )
        }
      } else if (W.data.indexMode) {
        // 索引模式: 学科明细后台加载中, 显示骨架(加载完成 storeEmit 触发重绘)
        W.data.startBackgroundLoad()
        for (let i = 0; i < 3; i++) {
          box.appendChild(W.h('div', { class: 'card card-pad-sm' }, W.h('div', { class: 'skeleton', style: { height: '20px', marginBottom: '8px' } }), W.h('div', { class: 'skeleton', style: { height: '14px', width: '70%' } })))
        }
        box.appendChild(W.h('p', { class: 'small muted', style: { gridColumn: '1 / -1' } }, '学科数据后台加载中, 已就绪 ' + W.data.loadedKpCount() + ' / ' + W.data.totalKp + ' 个知识点…'))
      }
    }
    render()
    const unsub = W.storeSubscribe(render)
    ctx.addCleanup(unsub)

    const more = W.h(
      'button',
      { class: 'section-more', onclick: function () { W.go('review') } },
      '开始复习',
      W.icon('chevron-right', 14),
    )
    return { box: box, more: more }
  }

  function questSection(ctx) {
    const goals = resolveGoals(W.store.settings)
    const act = todayActivity()

    function questRow(icon, title, desc, done) {
      return W.h(
        'div',
        { class: 'quest-row' },
        W.h('div', { class: W.cls('quest-ico', done && 'done') }, W.icon(done ? 'check-circle' : icon, 17)),
        W.h(
          'div',
          { class: 'quest-main' },
          W.h('h4', {}, title),
          W.h('p', {}, desc),
        ),
        W.h('span', { class: W.cls('badge', done ? 'badge-success' : 'badge-soft') }, done ? '已完成' : '进行中'),
      )
    }

    const grace = W.streakInGrace()
    return W.ui.card(
      questRow('circle', '学习知识点', '今日已学 ' + (act.kps || 0) + ' / ' + goals.kps + ' 个', (act.kps || 0) >= goals.kps),
      questRow('clipboard-list', '练习题目', '今日已练 ' + (act.quizzes || 0) + ' / ' + goals.quizzes + ' 题', (act.quizzes || 0) >= goals.quizzes),
      questRow('brain', '主动回忆', '今日闪卡自评/讲解 ' + (act.recalls || 0) + ' / ' + goals.recalls + ' 次', (act.recalls || 0) >= goals.recalls),
      grace
        ? W.h('p', { class: 'small', style: { color: 'var(--warning)', fontWeight: '600' } }, '昨天没学但前天学了: 连击保留中, 今天学一次就连上, 别断哦')
        : null,
      W.h('div', { class: 'row mt-1', style: { justifyContent: 'space-between', fontSize: '12.5px' } },
        W.h('span', { class: 'muted' }, '连续学习 ' + W.store.streak + ' 天 · 今日时长 ' + W.fmtMinutes(act.minutes || 0)),
        W.h('button', { class: 'section-more', onclick: function () { W.go('quiz') } }, '去练习', W.icon('chevron-right', 14)),
      ),
    )
  }

  function featureGrid(ctx) {
    function feat(icon, title, desc, hash, tint) {
      const el = W.h(
        'div',
        {
          class: 'card card-hover feature-card',
          onclick: function () { W.go(hash) },
          role: 'link',
          tabindex: 0,
          onkeydown: function (e) { if (e.key === 'Enter') W.go(hash) },
        },
        W.h('div', { class: 'ico-wrap', style: tint ? { background: tint.bg, color: tint.fg } : {} }, W.icon(icon, 19)),
        W.h('h3', {}, title),
        W.h('p', {}, desc),
      )
      return el
    }
    return W.h(
      'div',
      { class: 'feature-grid mt-2' },
      feat('sparkles', 'AI 出题', '智能组卷, 选择/填空/大题', 'quiz'),
      feat('layers', '闪卡复习', '间隔重复, 今日到期 ' + W.selectDueUids(W.store.srs).length + ' 张', 'review'),
      feat('flask', '虚拟实验室', '理化生 12 个实验, 五段式操作评分', 'lab'),
      feat('eye', '看图理解', '分子/细胞/光路/地球运动, 15 个交互动画', 'view'),
      feat('message', '模拟面试', '道法说理/实验口述/英语问答, AI 评分', 'mock'),
      feat('target', '专项突破', '新中考政策 · 理化实验 · 道法开卷 · 体育', 'special'),
      feat('book-open-check', '背诵打卡', '古诗文 + 历史/生物要点', 'recite'),
      feat('printer', '组卷打印', '自定义试卷, 一键打印', 'paper'),
    )
  }

  W.views.home = function (rootEl, view, ctx) {
    const daily = dailySection(ctx)

    rootEl.appendChild(heroSection(ctx))
    rootEl.appendChild(progressSection(ctx))
    // C4: 新用户诊断引导卡 / 已诊断用户的冲刺路线横条(紧跟进度区)
    if (shouldShowDiagGuide()) rootEl.appendChild(diagGuideCard())
    var sprint = sprintBar()
    if (sprint) rootEl.appendChild(sprint)

    rootEl.appendChild(
      W.ui.sectionTitle('book-open', '九大学科',
        W.h('button', { class: 'section-more', onclick: function () { W.go('textbook') } }, '按课本浏览', W.icon('chevron-right', 14))),
    )
    rootEl.appendChild(subjectGrid(ctx))

    rootEl.appendChild(W.ui.sectionTitle('clock', '今日温故', daily.more))
    rootEl.appendChild(daily.box)

    rootEl.appendChild(W.ui.sectionTitle('target', '今日任务'))
    rootEl.appendChild(questSection(ctx))

    rootEl.appendChild(W.ui.sectionTitle('graduation', '学习工具'))
    rootEl.appendChild(featureGrid(ctx))

    // 订阅 store 变化刷新任务/进度区(整段重绘, 简单可靠)
    const unsub = W.storeSubscribe(
      W.debounce(function () {
        W.app.render()
      }, 400),
    )
    ctx.addCleanup(unsub)
  }
})()
