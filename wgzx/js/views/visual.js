// 看图理解视图(#/view, #/view/<visId>) · 交互画布 + 参数滑块 + 标注开关 + 播放 + 小测 + 闪卡
// 数据: window.WGZX_VISUALS(由 loader 在进入路由前加载)
;(function () {
  'use strict'

  var W = window.W
  if (!W.views) W.views = {}

  function VI() { return window.WGZX_VISUALS || { items: [], renderers: {} } }
  function findItem(id) {
    var list = VI().items
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]
    return null
  }

  // ==================== 列表页 ====================

  W.views.view = function (rootEl, view, ctx) {
    if (view.id) { renderItem(rootEl, view.id, ctx); return }
    document.title = '看图理解 · 温故知新'
    var items = VI().items
    if (!items.length) {
      rootEl.appendChild(W.ui.emptyState('eye', '视图数据未加载', '请刷新页面重试'))
      return
    }
    var filter = 'all'
    var listBox = W.h('div', { class: 'subject-grid mt-2' })
    var seg = W.h('div', { class: 'seg', role: 'group', 'aria-label': '按学科筛选' })
    var subjectNames = []
    for (var i = 0; i < items.length; i++) if (subjectNames.indexOf(items[i].subject) < 0) subjectNames.push(items[i].subject)
    var defs = [{ v: 'all', label: '全部 (' + items.length + ')' }].concat(subjectNames.map(function (s) { return { v: s, label: s } }))
    var segBtns = []
    function paintSeg() { for (var b = 0; b < segBtns.length; b++) segBtns[b].classList.toggle('active', segBtns[b].__v === filter) }
    for (var d = 0; d < defs.length; d++) {
      (function (dd) {
        var btn = W.h('button', { class: 'seg-item', type: 'button', onclick: function () { filter = dd.v; paintSeg(); renderList() } }, dd.label)
        btn.__v = dd.v; segBtns.push(btn); seg.appendChild(btn)
      })(defs[d])
    }
    function renderList() {
      listBox.innerHTML = ''
      for (var i = 0; i < items.length; i++) {
        (function (it) {
          if (filter !== 'all' && it.subject !== filter) return
          var inSrs = W.store.flashcards && Object.keys(W.store.flashcards).some(function (fid) {
            var fc = W.store.flashcards[fid]
            return fc.front === it.flashcard.front
          })
          listBox.appendChild(W.h('div', {
            class: 'card card-hover subject-card', role: 'link', tabindex: 0,
            onclick: function () { W.go('view', { id: it.id }) },
            onkeydown: function (e) { if (e.key === 'Enter') W.go('view', { id: it.id }) },
          },
            W.ui.subjectIcon({ icon: 'eye', color: { 化学: '#b45309', 生物: '#12853d', 物理: '#0f766e', 地理: '#af6005', 数学: '#c22920' }[it.subject] || '#666' }, 21),
            W.h('div', { class: 'flex-1' },
              W.h('h3', {}, it.title),
              W.h('div', { class: 'desc' }, it.oneLiner),
              W.h('div', { class: 'row-wrap mt-1', style: { gap: '6px' } },
                W.ui.badge(it.subject, 'badge-soft'),
                W.ui.badge(it.params.length + ' 个参数', 'badge-soft'),
                W.ui.badge(it.quiz.length + ' 道小测', 'badge-soft'),
                inSrs ? W.ui.badge('已在闪卡库', 'badge-success') : null,
              ),
            ),
            W.icon('chevron-right', 16),
          ))
        })(items[i])
      }
    }
    rootEl.appendChild(W.h('h1', { class: 'section-title', style: { fontSize: '22px' } }, W.icon('eye', 20), '看图理解'))
    rootEl.appendChild(W.h('p', { class: 'muted small', style: { margin: '6px 0 0' } }, '把抽象原理变成可调参数的交互动画: 分子 / 细胞 / 光路 / 磁场 / 等高线 / 地球运动 / 函数图像…调参数、开标注、看原理, 还有即时小测'))
    rootEl.appendChild(seg)
    rootEl.appendChild(listBox)
    paintSeg()
    renderList()
  }

  // ==================== 详情页 ====================

  function renderItem(rootEl, visId, ctx) {
    var item = findItem(visId)
    if (!item) {
      document.title = '看图理解 · 温故知新'
      rootEl.appendChild(W.ui.emptyState('eye', '未找到该视图', '编号有误或内容尚未收录',
        W.ui.btn('返回列表', { variant: 'primary', icon: 'arrow-left', onClick: function () { W.go('view') } })))
      return
    }
    document.title = item.title + ' · 看图理解'
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // 顶部
    rootEl.appendChild(W.h('div', { class: 'row-wrap' },
      W.h('button', { class: 'btn btn-outline btn-sm', onclick: function () { W.go('view') } }, W.icon('arrow-left', 14), '返回列表'),
      W.ui.badge(item.subject, 'badge-soft'),
      reduced && item.playback ? W.ui.badge('已暂停自动播放(减少动效)', 'badge-soft') : null,
    ))
    rootEl.appendChild(W.h('h1', { class: 'section-title', style: { fontSize: '22px', margin: '10px 0 4px' } }, W.icon('eye', 20), item.title))
    rootEl.appendChild(W.h('p', { class: 'muted small', style: { lineHeight: '1.8' } }, item.oneLiner))

    // 课本锚点(对应课本哪句话)
    var anchorRow = W.h('div', { class: 'row-wrap mt-1' })
    var anchorBtn = W.h('button', { class: 'badge badge-soft', type: 'button', style: { border: 'none', cursor: 'pointer' } }, W.icon('book-open', 13), '对应课本哪句话?')
    anchorBtn.addEventListener('click', function () {
      W.modal({ title: '对应课本位置', content: W.h('p', { style: { lineHeight: '1.9' } }, item.bookAnchor), cancelText: '知道了' })
    })
    anchorRow.appendChild(anchorBtn)
    // 关联知识点
    for (var k = 0; k < item.kpIds.length; k++) {
      (function (uid) {
        var hit = W.data.getKP(uid)
        anchorRow.appendChild(W.h('a', {
          href: '#/k/' + encodeURIComponent(uid), class: 'badge badge-soft',
          style: { textDecoration: 'none', cursor: 'pointer' },
        }, W.icon('graduation', 13), hit && hit.kp ? hit.kp.title.slice(0, 16) : '知识点'))
      })(item.kpIds[k])
    }
    rootEl.appendChild(anchorRow)

    // 画布
    var canvas = W.h('canvas', { class: 'vis-canvas', role: 'img', 'aria-label': item.title + ' 交互图' })
    rootEl.appendChild(canvas)

    // 参数滑块
    var vals = {}
    for (var p = 0; p < item.params.length; p++) {
      (function (param) {
        vals[param.id] = param.def
        var out = W.h('output', { class: 'vis-param-val', 'aria-live': 'polite' }, String(param.def))
        var slider = W.h('input', {
          type: 'range', min: String(param.min), max: String(param.max), step: String(param.step), value: String(param.def),
          'aria-label': param.label + (param.unit ? '(' + param.unit + ')' : ''),
        })
        slider.addEventListener('input', function () {
          vals[param.id] = Number(slider.value)
          out.textContent = slider.value
          draw()
        })
        rootEl.appendChild(W.h('div', { class: 'vis-param' },
          W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
            W.h('label', { class: 'small', style: { fontWeight: '600' } }, param.label),
            out),
          slider,
          param.unit && String(param.unit).length > 2 && param.unit.indexOf('(') < 0
            ? W.h('p', { class: 'muted', style: { fontSize: '11.5px', margin: '2px 0 0' } }, param.unit) : null,
        ))
      })(item.params[p])
    }

    // 标注开关
    var anns = {}
    if (item.annotations && item.annotations.length) {
      var annRow = W.h('div', { class: 'row-wrap', 'aria-label': '标注开关' })
      for (var a = 0; a < item.annotations.length; a++) {
        (function (ann) {
          anns[ann.id] = ann.def
          var cb = W.h('input', { type: 'checkbox', id: 'ann-' + item.id + '-' + ann.id })
          cb.checked = ann.def
          cb.addEventListener('change', function () { anns[ann.id] = cb.checked; draw() })
          annRow.appendChild(W.h('label', { class: 'vis-ann', for: cb.id }, cb, W.h('span', {}, ann.label)))
        })(item.annotations[a])
      }
      rootEl.appendChild(annRow)
    }

    // 播放控制
    var playState = { playing: false, t: 0, raf: null }
    if (item.playback) {
      var playBtn = null
      function paintPlayBtn() {
        playBtn.innerHTML = ''
        playBtn.appendChild(W.icon(playState.playing ? 'pause' : 'play', 14))
        playBtn.appendChild(document.createTextNode(playState.playing ? '暂停' : '播放'))
      }
      playBtn = W.h('button', { class: 'btn btn-primary btn-sm', type: 'button', 'aria-label': '播放/暂停' })
      playBtn.addEventListener('click', function () {
        playState.playing = !playState.playing
        paintPlayBtn()
        if (playState.playing) tick()
      })
      paintPlayBtn()
      var ctrlRow = W.h('div', { class: 'row mt-1', role: 'group', 'aria-label': '播放控制' },
        playBtn,
        W.h('button', { class: 'btn btn-outline btn-sm', type: 'button', 'aria-label': '单步', onclick: function () { playState.t += 1 / 60; draw() } }, W.icon('chevron-right', 14), '单步'),
        W.h('button', { class: 'btn btn-outline btn-sm', type: 'button', 'aria-label': '慢放', onclick: function () {
          playState.t += 1 / 240; draw()
        } }, W.icon('clock', 14), '慢放'),
        W.h('button', { class: 'btn btn-outline btn-sm', type: 'button', 'aria-label': '复位', onclick: function () { playState.t = 0; draw() } }, W.icon('refresh', 14), '复位'),
      )
      rootEl.appendChild(ctrlRow)
    }

    // 绘制
    function draw() {
      var cw = canvas.clientWidth || 480
      var ch = Math.max(230, Math.min(310, cw * 0.5))
      var dpr = window.devicePixelRatio || 1
      canvas.width = cw * dpr; canvas.height = ch * dpr
      canvas.style.height = ch + 'px'
      var g = canvas.getContext('2d')
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      var renderer = VI().renderers[item.renderer]
      if (renderer) {
        try { renderer(canvas, item, vals, { annotations: anns, t: playState.t }) } catch (e) { console.warn('渲染器异常:', e) }
      } else {
        g.fillStyle = '#999'; g.font = '13px sans-serif'; g.fillText('渲染器缺失: ' + item.renderer, 16, 30)
      }
    }
    function tick() {
      if (!playState.playing) return
      playState.t += 1 / 60
      draw()
      playState.raf = requestAnimationFrame(tick)
    }
    var onResize = W.debounce ? W.debounce(draw, 200) : draw
    window.addEventListener('resize', onResize)
    ctx.addCleanup(function () {
      window.removeEventListener('resize', onResize)
      if (playState.raf) cancelAnimationFrame(playState.raf)
      playState.playing = false
    })
    setTimeout(draw, 30)

    // 即时小测
    var quizSec = W.h('section', { class: 'card mt-2', 'aria-label': '即时小测' })
    quizSec.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px' } }, W.icon('brain', 16), '即时小测(2 题)'))
    for (var q = 0; q < item.quiz.length; q++) {
      (function (qz, qi) {
        var answered = false
        var box = W.h('div', { class: 'vis-quiz' })
        box.appendChild(W.h('p', { class: 'vis-quiz-q' }, (qi + 1) + '. ' + qz.q))
        var optRow = W.h('div', { class: 'row-wrap' })
        var whyEl = W.h('p', { class: 'vis-quiz-why', hidden: true })
        for (var oi = 0; oi < qz.options.length; oi++) {
          (function (opt, oIdx) {
            var b = W.h('button', { class: 'btn btn-outline btn-sm', type: 'button', disabled: null }, opt)
            b.addEventListener('click', function () {
              if (answered) return
              answered = true
              var correct = oIdx === qz.answer
              b.className = 'btn btn-sm ' + (correct ? 'btn-primary' : 'btn-danger-outline')
              W.toast(correct ? '答对了!' : '答错了, 已记入错题本', correct ? 'success' : 'error')
              if (correct) {
                W.bumpActivity('quizzes')
              } else {
                W.addWrongQuestion({
                  subject: item.subject, topic: item.title, qType: '选择',
                  stem: '【看图理解·' + item.title + '】' + qz.q,
                  answer: qz.options[qz.answer], analysis: qz.why,
                  userAnswer: opt, errTag: '记忆',
                })
                W.bumpActivity('quizzes')
              }
              whyEl.hidden = false
              whyEl.textContent = (correct ? '√ ' : '× ') + qz.why
            })
            optRow.appendChild(b)
          })(qz.options[oi], oi)
        }
        box.appendChild(optRow)
        box.appendChild(whyEl)
        quizSec.appendChild(box)
      })(item.quiz[q], q)
    }
    rootEl.appendChild(quizSec)

    // 底部操作: 加入闪卡(= 加入今日任务: 当日到期进复习流)
    var actRow = W.h('div', { class: 'row mt-2' })
    actRow.appendChild(W.ui.btn('加入闪卡(今日复习)', {
      variant: 'primary', icon: 'heart',
      onClick: function () {
        var r = W.addFlashcard({ front: item.flashcard.front, back: item.flashcard.back, source: 'view', kpIds: item.kpIds })
        if (r && r.existed) W.toast('这张卡已在你的闪卡库, 今天就到复习期', 'info')
        else W.toast('已加入闪卡库: 今日复习会出现这张卡(正面=现象, 背面=原理)', 'success', 4200)
      },
    }))
    actRow.appendChild(W.ui.btn('回到列表', { variant: 'outline', icon: 'arrow-left', onClick: function () { W.go('view') } }))
    rootEl.appendChild(actRow)
  }
})()
