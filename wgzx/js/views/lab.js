// 虚拟实验室视图(#/lab, #/lab/<expId>) · 五段式: 器材/操作/现象/数据/报告
// 依赖(公共层已就绪): W.h/W.icon/W.toast/W.go/W.store/W.recordLabRun/W.addWrongQuestion/W.bumpActivity
// 数据: window.WGZX_LAB(由 loader 在进入路由前加载)
;(function () {
  'use strict'

  var W = window.W
  if (!W.views) W.views = {}

  function LB() { return window.WGZX_LAB || { experiments: [], renderers: {} } }
  function findExp(id) {
    var list = LB().experiments
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]
    return null
  }
  function kpTitle(uid) {
    var hit = W.data && W.data.getKP && W.data.getKP(uid)
    return hit && hit.kp ? hit.kp.title : ''
  }

  // ---------- 每实验的参数计算(真实公式, 与渲染器/数据表共用) ----------
  var CALC = {
    'lab-phy-01': function (v) { var I = v.U / 10; return { I: I, P: v.U * I } },
    'lab-phy-02': function (v) { var F = (v.G + 0.5) / 3; return { F: F, h: 0.10, eta: (v.G / (v.G + 0.5)) * 100 } },
    'lab-phy-03': function (v) { var Vpai = 100 * (v.Vdip / 100); var Fb = v.rho * 9.8 * (Vpai / 1000); return { Fbuoy: Fb, Fshow: Math.max(0, 1.2 - Fb) } },
    'lab-phy-04': function (v) { return { I: v.U / v.R } },
    'lab-phy-05': function (v) { return { rho: v.m / v.V } },
    'lab-chem-01': function (v) { return { rate: v.heat * v.mass * 1.6 } },
    'lab-chem-02': function (v) { return { clarity: Math.min(100, 40 * v.refilter + v.settle * 0.5) } },
    'lab-chem-03': function (v) { return { pct: (v.m / (v.m + v.V)) * 100 } },
    'lab-chem-04': function (v) {
      var d = ['', '析出红色固体(Fe 置换 Cu)', '析出银白色固体(Cu 置换 Ag)', '无明显现象(Cu 不如 Fe 活泼)', '剧烈析出银白色固体(Fe 置换 Ag)']
      return { result: d[Math.min(4, Math.max(1, v.pair))] || '' }
    },
    'lab-bio-01': function (v) { var obj = [10, 40, 100][Math.min(2, Math.max(0, v.objective))] || 10; return { total: obj * 10, cells: Math.max(1, Math.round(2400 / (obj * obj))) } },
    'lab-bio-02': function (v) {
      var ok = v.water === 1 && v.temp >= 15 && v.temp <= 35
      return { germ: ok ? Math.max(0, Math.round(92 - Math.abs(25 - v.temp) * 1.8)) : 0 }
    },
    'lab-bio-03': function (v) { return { starch: Math.min(100, v.light * 14) } },
    // ---- 3D 实验台配套实验 ----
    'lab-phy-06': function (v) { var I = v.U / (v.R1 + v.R2); return { I: I, U1: I * v.R1, U2: I * v.R2, Rt: v.R1 + v.R2 } },
    'lab-phy-07': function (v) { var I1 = v.U / v.R1, I2 = v.U / v.R2; return { I: I1 + I2, I1: I1, I2: I2, Rt: (v.R1 * v.R2) / (v.R1 + v.R2) } },
    'lab-phy-08': function (v) {
      var I = v.U / (6 + v.Rp)
      var strength = I * v.N * (v.core ? 1 : 0.15)
      return { I: I, pins: Math.min(24, Math.round(strength / 55)), strength: strength }
    },
    'lab-phy-09': function (v) {
      var f = 10, u = v.u
      if (Math.abs(u - f) < 0.01) return { v: Infinity, nature: '不成像(u=f)', m: 0 }
      var vv = (f * u) / (u - f)
      if (vv > 0) return { v: vv, nature: vv > u ? '倒立、放大的实像' : '倒立、缩小的实像', m: vv / u }
      return { v: -vv, nature: '正立、放大的虚像', m: Math.abs(vv) / u }
    },
    'lab-phy-10': function (v) { var F2 = (v.F1 * v.L1) / v.L2; return { F2: F2, mom1: v.F1 * v.L1, mom2: F2 * v.L2 } },
    'lab-chem-05': function (v) { return { rate: v.hcl * 1.4, turbid: Math.min(100, v.co2 * 22 + v.hcl * 8) } },
    'lab-chem-06': function (v) {
      var left = Math.max(0, v.naoh - v.hcl)
      return { left: left, color: left > 0.05 ? '红色(碱性)' : '无色(中性/酸性)', temp: 22 + v.hcl * 1.6 }
    },
    'lab-chem-07': function (v) {
      var d = ['', '析出红色固体(Fe 置换 Cu)', '析出银白色固体(Cu 置换 Ag)', '无明显现象(Cu 不如 Fe 活泼)', '剧烈析出银白色固体(Fe 置换 Ag)']
      return { result: d[Math.min(4, Math.max(1, v.pair))] || '' }
    },
    'lab-chem-08': function (v) { return { na2co3: v.co2 * 0.9 } },
    'lab-chem-09': function (v) { var m = v.phosphorus * 0.5 + v.o2 * 1.2; return { before: m, after: m, delta: 0 } },
    'lab-bio-04': function (v) { var obj = [10, 40, 100][Math.min(2, Math.max(0, v.objective))] || 10; return { total: obj * 10, cells: Math.max(1, Math.round(2400 / (obj * obj))) } },
  }

  // ---------- 步骤错误模式的中文操作标签 ----------
  var WRONG_LABELS = {
    'ammeter-parallel': '把电流表并联在小灯泡两端', 'voltmeter-series': '把电压表串联进电路',
    'rheostat-min': '滑片放在最小阻值处就闭合开关', 'over-voltage': '让灯泡长时间在 2 倍额定电压下工作',
    'fast-pull': '沿斜上方快速拉动弹簧测力计', 'touch-bottom': '把物块压到烧杯底部再读数',
    'ammeter-reverse': '电流表正负接线柱接反', 'balance-mid-measure': '游码没归零就开始调平天平',
    'read-high': '俯视凹液面读体积', 'skip-check': '跳过气密性检查直接装药品',
    'no-cotton': '试管口不放棉花', 'mouth-up': '试管口朝上倾斜固定', 'collect-early': '刚冒气泡就开始收集',
    'stop-first': '先熄灭酒精灯再移出导管', 'paper-gap': '滤纸随意放入漏斗不压紧',
    'liquid-over': '滤液直接倒到滤纸边缘以上', 'no-stir': '蒸发时不搅拌干等',
    'code-left': '左盘放砝码右盘放药品', 'look-up': '仰视量筒刻度读数',
    'dirty-metal': '金属丝不打磨直接使用', 'few-seeds': '每个培养皿只放 1 粒种子',
    'folded': '表皮随手放入不展平', 'drop-cover': '盖玻片水平直接按下',
    'skip-dark': '省略黑暗处理直接实验', 'direct-heat': '盛酒精的小烧杯直接加热',
    // 3D 实验台配套实验
    'switch-closed-wire': '连接电路时闭合开关', 'one-group': '只测一组数据就下结论',
    'series-node': '把两电阻首尾顺次连接(接成串联)', 'no-rheostat': '不用滑动变阻器直接闭合开关',
    'coil-too-few': '研究电流影响时同时改变匝数', 'height-mismatch': '烛焰、透镜、光屏中心不在同一高度',
    'lens-close': '把蜡烛移到焦点以内还去光屏上找实像', 'screen-miss': '光屏上没像就断定不成像',
    'lever-unbalanced': '杠杆没调平就直接挂钩码', 'lever-move-nut': '实验过程中移动平衡螺母',
    'funnel-above': '长颈漏斗下端在液面以上', 'use-h2so4': '用稀硫酸代替稀盐酸制 CO₂',
    'co2-collect-down': '用向下排空气法收集二氧化碳', 'co2-limewater-first': '不先收集就通入石灰水',
    'phenol-acid': '把酚酞滴入盐酸中判断中和', 'excess-hcl': '一次倒入大量稀盐酸',
    'metal-dirty': '金属表面不打磨直接插入溶液', 'tube-mix': '把三种溶液倒入同一支试管',
    'co2-no-check': '只看颜色不褪就断定没有反应', 'naoh-open': '氢氧化钠溶液敞口久置后直接使用',
    'balance-open': '反应容器敞口放在天平上称量', 'phosphorus-too-much': '白磷取用过多',
    'objective-first': '直接用高倍镜寻找物像', 'coarse-high': '高倍镜下使用粗准焦螺旋',
  }

  /** 生成 0..n-1 的随机排列 */
  function shuffledIdx(n) {
    var a = []
    for (var i = 0; i < n; i++) a.push(i)
    for (var j = n - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)); var t = a[j]; a[j] = a[k]; a[k] = t }
    return a
  }

  // ==================== 列表页 ====================

  W.views.lab = function (rootEl, view, ctx) {
    if (view.id) { renderExp(rootEl, view.id, ctx); return }
    document.title = '虚拟实验室 · 温故知新'
    var exps = LB().experiments
    if (!exps.length) {
      rootEl.appendChild(W.ui.emptyState('flask', '实验室数据未加载', '请刷新页面重试'))
      return
    }

    var filter = 'all'
    var listBox = W.h('div', { class: 'subject-grid mt-2' })

    var seg = W.h('div', { class: 'seg', role: 'group', 'aria-label': '按学科筛选' })
    var defs = [{ v: 'all', label: '全部 (' + exps.length + ')' }, { v: 'physics', label: '物理' }, { v: 'chemistry', label: '化学' }, { v: 'biology', label: '生物' }]
    var segBtns = []
    function paintSeg() { for (var i = 0; i < segBtns.length; i++) segBtns[i].classList.toggle('active', segBtns[i].__v === filter) }
    for (var d = 0; d < defs.length; d++) {
      (function (dd) {
        var b = W.h('button', { class: 'seg-item', type: 'button', onclick: function () { filter = dd.v; paintSeg(); renderList() } }, dd.label)
        b.__v = dd.v; segBtns.push(b); seg.appendChild(b)
      })(defs[d])
    }

    function renderList() {
      listBox.innerHTML = ''
      for (var i = 0; i < exps.length; i++) {
        (function (exp) {
          if (filter !== 'all' && exp.slug !== filter) return
          var prog = W.store.labProgress[exp.id]
          var best = prog && prog.bestScore ? prog.bestScore + ' 分' : ''
          var runs = prog && prog.runs ? prog.runs + ' 次' : ''
          listBox.appendChild(W.h('div', {
            class: 'card card-hover subject-card', role: 'link', tabindex: 0,
            onclick: function () { W.go('lab', { id: exp.id }) },
            onkeydown: function (e) { if (e.key === 'Enter') W.go('lab', { id: exp.id }) },
          },
            W.ui.subjectIcon({ icon: exp.slug === 'physics' ? 'atom' : exp.slug === 'chemistry' ? 'flask' : 'leaf', color: exp.slug === 'physics' ? '#0f766e' : exp.slug === 'chemistry' ? '#b45309' : '#12853d' }, 21),
            W.h('div', { class: 'flex-1' },
              // 标题行: 「3D」徽章置于标题前、与标题同行(标题多行时在自身盒内折行), 不塞进 h3 内部(避免标题在徽章下方错位折行)
              W.h('div', { class: 'row-wrap', style: { gap: '6px' } },
                exp['3d'] ? W.ui.badge('3D', 'primary') : null,
                W.h('h3', { style: exp['3d'] ? { flex: '1 1 0', minWidth: '0' } : null }, exp.title)),
              W.h('div', { class: 'desc' }, exp.intro),
              W.h('div', { class: 'meta-row' }, W.h('span', {}, exp.subject + ' · ' + exp.chapterName + ' · ' + exp.steps.length + ' 步')),
              // 徽章行可换行: 考核形式徽章较长, 不换行会把网格列(min-content)撑爆导致整页横向溢出
              W.h('div', { class: 'row-wrap mt-1', style: { gap: '6px' } },
                W.ui.badge(exp.subject, 'badge-soft'),
                exp['3d'] ? W.ui.badge('可 3D 操作', 'info') : null,
                W.ui.badge(exp.examForm, 'badge-soft'),
                best ? W.ui.badge('最佳 ' + best, 'badge-success') : null,
                runs ? W.ui.badge('已做 ' + runs, 'badge-info') : null,
              ),
            ),
            W.icon('chevron-right', 16),
          ))
        })(exps[i])
      }
    }

    rootEl.appendChild(W.h('h1', { class: 'section-title', style: { fontSize: '22px' } }, W.icon('flask', 20), '虚拟实验室'))
    rootEl.appendChild(W.h('p', { class: 'muted small', style: { margin: '6px 0 0' } }, '理化生 ' + exps.length + ' 个实验 · 五段式: 摆器材 → 分步操作 → 看现象(参数化计算) → 记数据 → 出报告(可打印) · 带「3D」徽章的实验可在 3D 实验台操作 · 错误操作会计入错题本(错因: 实验操作)'))
    var to3d = W.h('div', { class: 'row-wrap', style: { marginTop: '10px' } },
      W.ui.btn('进入 3D 实验台', { variant: 'primary', icon: 'layers', onClick: function () { W.go('lab3d') } }),
      W.ui.btn('自由探究台', { variant: 'outline', icon: 'sparkles', onClick: function () { W.go('lab3d', { id: 'free-chem' }) } }))
    rootEl.appendChild(to3d)
    rootEl.appendChild(seg)
    rootEl.appendChild(listBox)
    paintSeg()
    renderList()
  }

  // ==================== 实验详情(五段式) ====================

  function renderExp(rootEl, expId, ctx) {
    var exp = findExp(expId)
    if (!exp) {
      document.title = '虚拟实验室 · 温故知新'
      rootEl.appendChild(W.ui.emptyState('flask', '未找到该实验', '实验编号有误或内容尚未收录',
        W.ui.btn('返回实验室', { variant: 'primary', icon: 'arrow-left', onClick: function () { W.go('lab') } })))
      return
    }
    document.title = exp.title + ' · 虚拟实验室'
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    var state = {
      placed: {},        // 器材区已放置 apparatusId → true
      stepIdx: 0,         // 当前步骤
      stepDone: [],       // 每步: 'ok' | 'wrong' | 'skipped'
      stepWrongCount: [], // 每步错误次数
      rows: [],           // 数据区记录行
      finished: false,
    }
    for (var i = 0; i < exp.steps.length; i++) { state.stepDone.push(''); state.stepWrongCount.push(0) }

    // ---------- 头部 ----------
    rootEl.appendChild(W.h('div', { class: 'row-wrap' },
      W.h('button', { class: 'btn btn-outline btn-sm', onclick: function () { W.go('lab') } }, W.icon('arrow-left', 14), '返回列表'),
      W.ui.badge(exp.subject, 'badge-soft'),
      W.ui.badge(exp.examForm, 'badge-primary'),
      reduced ? W.ui.badge('动效已降低', 'badge-soft') : null,
      exp['3d'] ? W.ui.btn('进入 3D 实验台', { variant: 'primary', size: 'sm', icon: 'layers', onClick: function () { W.go('lab3d', { id: exp.id }) } }) : null,
    ))
    rootEl.appendChild(W.h('h1', { class: 'section-title', style: { fontSize: '22px', margin: '10px 0 4px' } }, W.icon('flask', 20), exp.title))
    rootEl.appendChild(W.h('p', { class: 'muted small' }, exp.intro + ' · ' + exp.examNote))
    // 关联知识点(正向入口)
    var kpRow = W.h('div', { class: 'row-wrap lab-kp-row', style: { marginTop: '6px' } })
    for (var k = 0; k < exp.kpIds.length; k++) {
      (function (uid) {
        var t = kpTitle(uid)
        kpRow.appendChild(W.h('a', {
          href: '#/k/' + encodeURIComponent(uid), class: 'badge badge-soft',
          style: { textDecoration: 'none', cursor: 'pointer' },
          title: t ? '知识点: ' + t : '查看关联知识点',
        }, W.icon('book-open', 13), t ? t.slice(0, 18) : '关联知识点'))
      })(exp.kpIds[k])
    }
    rootEl.appendChild(kpRow)

    // ---------- 1. 器材区 ----------
    var sec1 = W.h('section', { class: 'card mt-3', 'aria-label': '器材区' })
    sec1.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px' } }, W.icon('layers', 16), '① 器材 · 点选放置'))
    var targetList = exp.apparatus.filter(function (a) {
      for (var s = 0; s < exp.steps.length; s++) {
        var req = exp.steps[s].require || []
        if (req.indexOf(a.id) >= 0) return true
      }
      return false
    })
    sec1.appendChild(W.h('p', { class: 'muted small' }, '目标器材 ' + targetList.length + ' 件: ' + targetList.map(function (a) { return a.name }).join(' · ')))

    var benchBox = W.h('div', { class: 'lab-bench', role: 'list', 'aria-label': '已放置器材' })
    var poolBox = W.h('div', { class: 'lab-pool', role: 'list', 'aria-label': '器材池' })
    function paintApparatus() {
      benchBox.innerHTML = ''
      poolBox.innerHTML = ''
      var placedCount = 0
      for (var i = 0; i < exp.apparatus.length; i++) {
        (function (a) {
          var inUse = !!state.placed[a.id]
          if (inUse) placedCount++
          var el = W.h('button', {
            class: 'lab-app ' + (inUse ? 'on' : ''), type: 'button',
            role: 'listitem', 'aria-pressed': inUse ? 'true' : 'false',
            onclick: function () { state.placed[a.id] = !state.placed[a.id]; paintApparatus(); paintSteps() },
          }, W.icon(inUse ? 'check-circle' : 'plus', 14), a.name)
          ;(inUse ? benchBox : poolBox).appendChild(el)
        })(exp.apparatus[i])
      }
      if (!placedCount) benchBox.appendChild(W.h('span', { class: 'muted small' }, '尚未放置: 从下方器材池点选器材放上台面'))
      if (placedCount === exp.apparatus.length) benchBox.appendChild(W.h('span', { class: 'small', style: { color: 'var(--success)' } }, '器材已备齐'))
    }
    sec1.appendChild(W.h('div', { class: 'field-label' }, '台面(已放置)'))
    sec1.appendChild(benchBox)
    sec1.appendChild(W.h('div', { class: 'field-label', style: { marginTop: '8px' } }, '器材池'))
    sec1.appendChild(poolBox)
    rootEl.appendChild(sec1)

    // ---------- 2. 操作区 ----------
    var sec2 = W.h('section', { class: 'card mt-2', 'aria-label': '操作区' })
    sec2.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px' } }, W.icon('clipboard-list', 16), '② 分步操作'))
    sec2.appendChild(W.h('p', { class: 'muted small' }, '按引导完成每步; 可跳步(按丢分计)、撤销上一步、重置整个实验'))

    var stepListBox = W.h('div', { class: 'lab-steps' })
    var actionBox = W.h('div', { class: 'lab-action mt-2' })
    sec2.appendChild(stepListBox)
    sec2.appendChild(actionBox)
    // 按钮行可换行(窄屏 4 个按钮并排会溢出卡片); 「生成报告」需给出反馈并滚到报告区, 否则用户看不到任何变化
    var toolRow = W.h('div', { class: 'row-wrap mt-2' },
      W.h('button', { class: 'btn btn-outline btn-sm', onclick: function () { if (state.stepIdx > 0) { state.stepIdx--; paintSteps() } } }, W.icon('arrow-left', 13), '上一步'),
      W.h('button', { class: 'btn btn-outline btn-sm', onclick: function () {
        if (state.stepIdx < exp.steps.length - 1) { if (!state.stepDone[state.stepIdx]) { state.stepDone[state.stepIdx] = 'skipped' } state.stepIdx++; paintSteps() }
      } }, '跳过本步', W.icon('chevron-right', 13)),
      W.h('button', { class: 'btn btn-outline btn-sm', onclick: function () {
        for (var i = 0; i < state.stepDone.length; i++) state.stepDone[i] = ''
        state.stepIdx = 0
        state.placed = {}
        paintApparatus(); paintSteps()
        W.toast('实验已重置', 'info')
      } }, W.icon('refresh', 13), '重置'),
      W.h('button', { class: 'btn btn-primary btn-sm', onclick: function () { finish(false); scrollToReport() } }, W.icon('check', 13), '生成报告'),
    )
    sec2.appendChild(toolRow)
    rootEl.appendChild(sec2)

    function paintSteps() {
      stepListBox.innerHTML = ''
      for (var i = 0; i < exp.steps.length; i++) {
        (function (i2) {
          var st = exp.steps[i2]
          var mark = state.stepDone[i2]
          stepListBox.appendChild(W.h('div', {
            class: 'lab-step' + (i2 === state.stepIdx ? ' cur' : '') + (mark === 'ok' ? ' ok' : mark === 'wrong' ? ' bad' : mark === 'skipped' ? ' skip' : ''),
            role: 'listitem',
          },
            W.h('span', { class: 'lab-step-no' }, mark === 'ok' ? '✓' : mark === 'wrong' ? '×' : String(i2 + 1)),
            W.h('div', { class: 'flex-1' },
              W.h('div', { class: 'lab-step-text' }, st.text),
              i2 === state.stepIdx && st.guide ? W.h('div', { class: 'muted small', style: { marginTop: '3px' } }, '引导: ' + st.guide) : null,
              i2 === state.stepIdx ? renderAction(st, i2) : null,
            ),
          ))
        })(i)
      }
      actionBox.innerHTML = ''
    }

    /** 当前步骤的操作面板: require 检查 + 操作选择(正确 + 陷阱) */
    function renderAction(st, idx) {
      var box = W.h('div', { class: 'lab-action-box' })
      // 器材检查
      var missing = (st.require || []).filter(function (id) { return !state.placed[id] })
      if ((st.require || []).length) {
        var names = missing.map(function (id) {
          for (var i = 0; i < exp.apparatus.length; i++) if (exp.apparatus[i].id === id) return exp.apparatus[i].name
          return id
        })
        box.appendChild(W.h('div', { class: 'small', style: { color: missing.length ? 'var(--warning)' : 'var(--success)', fontWeight: '600', margin: '6px 0' } },
          missing.length ? '还需放置: ' + names.join(' · ') : '本步器材已备齐'))
      }
      // 操作选择(随机排序): 正确 + 陷阱
      var wrongKeys = Object.keys(st.wrongs || {})
      var opts = [{ ok: true, label: '按规范操作' }]
      for (var w = 0; w < wrongKeys.length; w++) opts.push({ ok: false, key: wrongKeys[w], label: WRONG_LABELS[wrongKeys[w]] || wrongKeys[w] })
      var order = shuffledIdx(opts.length)
      var row = W.h('div', { class: 'row-wrap' })
      for (var o = 0; o < order.length; o++) {
        (function (op) {
          row.appendChild(W.h('button', {
            class: 'btn btn-outline btn-sm', type: 'button',
            disabled: missing.length ? true : null,
            onclick: function () { doOperate(st, idx, op) },
          }, op.label))
        })(opts[order[o]])
      }
      box.appendChild(row)
      if (missing.length) box.appendChild(W.h('p', { class: 'muted small', style: { marginTop: '4px' } }, '先到「①器材区」把所需器材放上台面, 才能执行本步操作'))
      return box
    }

    function doOperate(st, idx, op) {
      if (op.ok) {
        if (!state.stepDone[idx]) state.stepDone[idx] = 'ok'
        W.toast('第 ' + (idx + 1) + ' 步完成', 'success')
        setTimeout(function () {
          var next = idx + 1
          while (next < exp.steps.length && state.stepDone[next]) next++
          state.stepIdx = Math.min(next, exp.steps.length - 1)
          paintSteps()
        }, 350)
      } else {
        var wrong = st.wrongs[op.key]
        state.stepWrongCount[idx]++
        if (!state.stepDone[idx]) state.stepDone[idx] = 'wrong'
        // 错误弹层: 错因 + 正确做法 + 关联易错点 → 写错题本
        var kpNames = (wrong.errKpIds || []).map(function (uid) { var t = kpTitle(uid); return t ? '《' + t + '》' : '' }).filter(Boolean).join('、')
        var body = W.h('div', { class: 'col', style: { gap: '10px' } },
          W.h('div', {}, W.h('b', { style: { color: 'var(--danger)' } }, '错因: '), W.h('span', {}, wrong.why)),
          W.h('div', {}, W.h('b', { style: { color: 'var(--success)' } }, '正确做法: '), W.h('span', {}, wrong.fix)),
          kpNames ? W.h('div', { class: 'small muted' }, '关联易错点: ' + kpNames) : null,
        )
        W.modal({
          title: '操作错误 · 已记入错题本',
          content: body, wide: true, okText: '我知道了',
          onOk: function () { paintSteps() },
          onClose: function () { paintSteps() },
        })
        W.addWrongQuestion({
          subject: exp.subject, topic: exp.title, qType: '实验操作',
          stem: '【实验操作·' + exp.title + '】' + st.text,
          answer: wrong.fix, analysis: '错因: ' + wrong.why + (kpNames ? ' | 关联: ' + kpNames : ''),
          userAnswer: '错误操作: ' + op.label, errTag: '实验操作',
        })
      }
    }

    // ---------- 3. 现象区 ----------
    var sec3 = W.h('section', { class: 'card mt-2', 'aria-label': '现象区' })
    sec3.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px' } }, W.icon('eye', 16), '③ 现象(调参数, 实时计算)'))
    var paramVals = {}
    var sliders = []
    var canvas = W.h('canvas', { class: 'lab-canvas', 'aria-label': '实验现象图', role: 'img' })
    var readout = W.h('div', { class: 'lab-readout', 'aria-live': 'polite' })
    var formulaEl = W.h('p', { class: 'muted small' }, exp.sim.formula)

    function draw() {
      var cw = canvas.clientWidth || 480
      var ch = Math.max(220, Math.min(300, cw * 0.52))
      var dpr = window.devicePixelRatio || 1
      canvas.width = cw * dpr; canvas.height = ch * dpr
      canvas.style.height = ch + 'px'
      var g = canvas.getContext('2d')
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      var calcFn = CALC[exp.id]
      var calc = calcFn ? calcFn(paramVals) : {}
      var renderer = LB().renderers[exp.sim.renderer]
      if (renderer) {
        try { renderer(canvas, exp, paramVals, calc) } catch (e) { console.warn('渲染器异常:', e) }
      } else {
        g.clearRect(0, 0, cw, ch); g.fillStyle = '#999'; g.font = '13px sans-serif'; g.fillText('渲染器缺失: ' + exp.sim.renderer, 16, 30)
      }
      // 读数回显
      readout.innerHTML = ''
      var shown = 0
      for (var key in calc) {
        if (shown++ >= 4) break
        readout.appendChild(W.h('span', { class: 'lab-read-chip' }, key + ' = ' + (typeof calc[key] === 'number' ? (Math.abs(calc[key]) >= 100 ? calc[key].toFixed(0) : calc[key].toFixed(2)) : calc[key])))
      }
    }

    for (var pi = 0; pi < exp.sim.params.length; pi++) {
      (function (p) {
        paramVals[p.id] = p.def
        var out = W.h('output', { class: 'lab-param-val', 'aria-live': 'polite' }, String(p.def))
        var slider = W.h('input', {
          type: 'range', min: String(p.min), max: String(p.max), step: String(p.step), value: String(p.def),
          'aria-label': p.label + '(' + (p.unit || '') + ')',
        })
        slider.addEventListener('input', function () {
          paramVals[p.id] = Number(slider.value)
          out.textContent = slider.value
          draw()
        })
        sliders.push(slider)
        sec3.appendChild(W.h('div', { class: 'lab-param' },
          W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
            W.h('label', { class: 'small', for: slider.id = ('labp-' + p.id) }, W.h('b', {}, p.label)),
            out),
          slider,
          p.unit && p.unit.length > 2 ? W.h('p', { class: 'muted', style: { fontSize: '11.5px', margin: '2px 0 0' } }, p.unit) : null,
        ))
      })(exp.sim.params[pi])
    }
    sec3.appendChild(readout)
    sec3.appendChild(canvas)
    sec3.appendChild(formulaEl)
    rootEl.appendChild(sec3)

    // ---------- 4. 数据区 ----------
    var sec4 = W.h('section', { class: 'card mt-2', 'aria-label': '数据区' })
    sec4.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px' } }, W.icon('bar-chart', 16), '④ 数据记录'))
    var tableBox = W.h('div', { class: 'lab-table-wrap' })
    var dataNote = W.h('p', { class: 'muted small' })
    sec4.appendChild(tableBox)
    sec4.appendChild(dataNote)
    var dataBtns = W.h('div', { class: 'row mt-1' },
      W.h('button', { class: 'btn btn-primary btn-sm', onclick: function () { recordRow() } }, W.icon('plus', 13), '记录一组'),
      W.h('button', { class: 'btn btn-outline btn-sm', onclick: function () { exportCsv() } }, W.icon('download', 13), '导出 CSV'),
    )
    sec4.appendChild(dataBtns)
    rootEl.appendChild(sec4)

    function allCols() {
      return exp.dataCols.map(function (c) { return c.key })
    }
    function recordRow() {
      var calcFn = CALC[exp.id]
      var calc = calcFn ? calcFn(paramVals) : {}
      var row = {}
      var cols = exp.dataCols
      for (var i = 0; i < cols.length; i++) {
        var key = cols[i].key
        row[key] = key in paramVals ? paramVals[key] : (key in calc ? calc[key] : '')
      }
      state.rows.push(row)
      paintTable()
      W.toast('已记录第 ' + state.rows.length + ' 组数据', 'success')
    }
    function paintTable() {
      tableBox.innerHTML = ''
      if (!state.rows.length) {
        tableBox.appendChild(W.h('p', { class: 'muted small' }, '尚无记录: 调整「③现象区」参数后点「记录一组」'))
        dataNote.textContent = ''
        return
      }
      var cols = exp.dataCols
      var table = W.h('table', { class: 'lab-table' })
      var head = W.h('tr')
      head.appendChild(W.h('th', {}, '#'))
      for (var i = 0; i < cols.length; i++) head.appendChild(W.h('th', {}, cols[i].label))
      head.appendChild(W.h('th', {}, ''))
      table.appendChild(head)
      var sum = {}
      for (var r = 0; r < state.rows.length; r++) {
        (function (row, ri) {
          var tr = W.h('tr')
          tr.appendChild(W.h('td', {}, String(ri + 1)))
          for (var c = 0; c < cols.length; c++) {
            var key = cols[c].key
            var v = row[key]
            tr.appendChild(W.h('td', {}, typeof v === 'number' ? (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2)) : String(v == null ? '' : v)))
            if (typeof v === 'number') sum[key] = (sum[key] || 0) + v
          }
          tr.appendChild(W.h('td', {}, W.h('button', { class: 'icon-btn', 'aria-label': '删除第 ' + (ri + 1) + ' 行', onclick: function () { state.rows.splice(ri, 1); paintTable() } }, W.icon('trash', 13))))
          table.appendChild(tr)
        })(state.rows[r], r)
      }
      // 平均行(auto 列)
      if (state.rows.length > 1) {
        var avg = W.h('tr', { class: 'lab-avg' })
        avg.appendChild(W.h('td', {}, '均值'))
        for (var a = 0; a < cols.length; a++) {
          var kk = cols[a].key
          if (sum[kk] != null && typeof sum[kk] === 'number' && sum[kk] !== 0) {
            avg.appendChild(W.h('td', {}, (sum[kk] / state.rows.length).toFixed(2)))
          } else avg.appendChild(W.h('td', {}, ''))
        }
        avg.appendChild(W.h('td', {}, ''))
        table.appendChild(avg)
      }
      tableBox.appendChild(table)
      dataNote.textContent = '共 ' + state.rows.length + ' 组' + (state.rows.length > 1 ? ' · auto 列已求平均' : ' · 再记一组可自动求平均')
    }
    function exportCsv() {
      if (!state.rows.length) { W.toast('暂无数据可导出', 'error'); return }
      var cols = exp.dataCols
      var lines = [cols.map(function (c) { return c.label }).join(',')]
      for (var i = 0; i < state.rows.length; i++) {
        lines.push(cols.map(function (c) { var v = state.rows[i][c.key]; return v == null ? '' : String(v) }).join(','))
      }
      try {
        var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
        var a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = exp.title + '-数据.csv'
        document.body.appendChild(a); a.click()
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove() }, 500)
      } catch (e) {
        console.warn('CSV 导出失败', e)
        W.toast('导出失败: ' + (e && e.message), 'error')
      }
    }
    paintTable()

    // ---------- 5. 报告区 ----------
    var sec5 = W.h('section', { class: 'card mt-2', 'aria-label': '报告区' })
    sec5.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px' } }, W.icon('printer', 16), '⑤ 实验报告'))
    var reportBox = W.h('div', { class: 'lab-report' })
    sec5.appendChild(reportBox)
    sec5.appendChild(W.h('div', { class: 'row mt-2 no-print' },
      W.h('button', { class: 'btn btn-primary btn-sm', onclick: function () { finish(false) } }, W.icon('check', 13), '生成/刷新报告'),
      W.h('button', { class: 'btn btn-outline btn-sm', onclick: function () { window.print() } }, W.icon('printer', 13), '打印报告'),
    ))
    rootEl.appendChild(sec5)

    function computeScore() {
      var lost = []
      for (var i = 0; i < exp.steps.length; i++) {
        var m = state.stepDone[i]
        if (m !== 'ok') lost.push(exp.steps[i].id)
      }
      var score = Math.round(((exp.steps.length - lost.length) / exp.steps.length) * 100)
      return { lost: lost, score: score }
    }

    /** 滚到报告区(避开吸顶头部) */
    function scrollToReport() {
      var hdr = document.querySelector('.site-header')
      var top = sec5.getBoundingClientRect().top + window.scrollY - (hdr ? hdr.offsetHeight : 60) - 12
      try { window.scrollTo({ top: Math.max(0, top), behavior: reduced ? 'auto' : 'smooth' }) } catch (e) { window.scrollTo(0, Math.max(0, top)) }
    }

    /** record=false: 仅刷新报告内容(如进入页面时的预览), 不计入「已做 N 次」与活动统计 */
    function finish(silent, record) {
      var res = computeScore()
      // 报告内容
      reportBox.innerHTML = ''
      var reportEl = W.h('div', { class: 'lab-report-body' })
      reportEl.appendChild(W.h('h3', { class: 'lab-report-title' }, '实验报告: ' + exp.title))
      reportEl.appendChild(W.h('p', {}, W.h('b', {}, '实验目的: '), exp.report.aim))
      reportEl.appendChild(W.h('p', {}, W.h('b', {}, '实验器材: '), exp.apparatus.map(function (a) { return a.name }).join('、')))
      var stepsEl = W.h('ul', { class: 'lab-report-steps' })
      for (var i = 0; i < exp.steps.length; i++) {
        var m = state.stepDone[i]
        var tag = m === 'ok' ? '[完成]' : m === 'wrong' ? '[有误]' : m === 'skipped' ? '[跳过]' : '[未做]'
        stepsEl.appendChild(W.h('li', {}, tag + ' ' + exp.steps[i].text))
      }
      reportEl.appendChild(W.h('p', { style: { marginTop: '8px' } }, W.h('b', {}, '实验步骤: ')))
      reportEl.appendChild(stepsEl)
      reportEl.appendChild(W.h('p', { style: { marginTop: '8px' } }, W.h('b', {}, '实验数据: ')))
      if (state.rows.length) {
        var t = W.h('table', { class: 'lab-table lab-print-table' })
        var th = W.h('tr')
        for (var c = 0; c < exp.dataCols.length; c++) th.appendChild(W.h('th', {}, exp.dataCols[c].label))
        t.appendChild(th)
        for (var r = 0; r < state.rows.length; r++) {
          var tr = W.h('tr')
          for (var c2 = 0; c2 < exp.dataCols.length; c2++) {
            var v = state.rows[r][exp.dataCols[c2].key]
            tr.appendChild(W.h('td', {}, typeof v === 'number' ? String(Math.round(v * 100) / 100) : String(v == null ? '' : v)))
          }
          t.appendChild(tr)
        }
        reportEl.appendChild(t)
      } else {
        reportEl.appendChild(W.h('p', { class: 'muted small' }, '(未记录数据)'))
      }
      reportEl.appendChild(W.h('p', { style: { marginTop: '8px' } }, W.h('b', {}, '实验结论: '), exp.report.conclusion))
      reportEl.appendChild(W.h('p', {}, W.h('b', {}, '误差分析: '), exp.report.errorAnalysis))
      reportEl.appendChild(W.h('p', { class: 'lab-score-line' }, W.h('b', {}, '操作评分: '), res.score + ' / 100 分(' + (exp.steps.length - res.lost.length) + '/' + exp.steps.length + ' 步骤规范完成)'))
      reportBox.appendChild(reportEl)

      if (record !== false) {
        W.recordLabRun(exp.id, res.score, res.lost)
        W.bumpActivity('quizzes')
      }
      state.finished = true
      if (!silent) {
        W.toast('报告已生成 · 评分 ' + res.score + ' 分' + (res.lost.length ? '(' + res.lost.length + ' 个步骤不完整)' : '(全步骤规范)'), res.lost.length ? 'info' : 'success', 3600)
      }
    }

    // 初始绘制
    paintApparatus()
    paintSteps()
    finish(true, false) // 初始只渲染报告预览, 不记录一次「运行」
    // 尺寸变化时重绘现象
    var onResize = W.debounce ? W.debounce(draw, 200) : draw
    window.addEventListener('resize', onResize)
    ctx.addCleanup(function () { window.removeEventListener('resize', onResize) })
    setTimeout(draw, 30)
  }
})()
