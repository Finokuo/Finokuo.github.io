// 温故知新静态版 · 数据访问层
// v2 双模式:
//   全量模式(旧版/file://): WGZX_DATA.subjects 已含全部明细 → 原逻辑
//   索引模式(线上): 首屏仅 WGZX_SUBJECT_INDEX(章节级骨架), 明细按需懒加载合并,
//     章节知识点 uid 按 `${chapterUid}-${n}` 规则推导, 骨架期统计/复习/搜索全部可用
;(function () {
  'use strict'

  const W = window.W

  const GRADE_ORDER = ['七年级上册', '七年级下册', '八年级上册', '八年级下册', '九年级上册', '九年级下册', '中考专题']

  const data = {
    subjects: [], // 学科列表(骨架或全量, 含 chapters)
    bySlug: {},
    kpIndex: new Map(), // uid -> { kp, chapter, subject, prevUid, nextUid }(仅已加载学科)
    allKps: [], // 已加载学科的知识点上下文
    totalKp: 0,
    totalChapters: 0,
    gradeOrder: GRADE_ORDER,
    indexMode: false, // true = 首屏骨架模式(明细渐进到达)
  }

  function gradeRank(grade) {
    const i = GRADE_ORDER.indexOf(grade)
    return i < 0 ? 99 : i
  }

  /** 章节骨架 uid → 知识点 uid 数组(推导: `${chapterUid}-n`) */
  function chapterKpUids(ch) {
    if (ch.kps && ch.kps.length) return ch.kps.map(function (k) { return k.uid })
    const n = ch.kpCount || 0
    const out = []
    for (let i = 1; i <= n; i++) out.push(ch.uid + '-' + i)
    return out
  }

  function isSkeletonChapter(ch) {
    return !(ch.kps && ch.kps.length)
  }

  /** 某学科是否已加载明细 */
  function subjectLoaded(s) {
    return !!(s && s.chapters && s.chapters.length && s.chapters[0].kps && s.chapters[0].kps.length)
  }

  // ---------- 构建(全量 或 索引骨架) ----------
  function build() {
    const raw = (window.WGZX_DATA && window.WGZX_DATA.subjects) || []
    const idx = (window.WGZX_SUBJECT_INDEX && window.WGZX_SUBJECT_INDEX.subjects) || []

    data.kpIndex = new Map()
    data.allKps = []
    data.bySlug = {}
    data.totalKp = 0
    data.totalChapters = 0

    if (raw.length > 0) {
      // 全量模式
      data.indexMode = false
      const sorted = raw.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0) })
      data.subjects = sorted
      buildKpsFor(sorted)
    } else if (idx.length > 0) {
      // 索引骨架模式
      data.indexMode = true
      const sorted = idx.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0) })
      data.subjects = sorted
      for (const s of sorted) {
        data.bySlug[s.slug] = s
        data.totalChapters += s.chapters.length
        data.totalKp += s.kpCount || 0
        sortChapters(s)
      }
    }
  }

  function sortChapters(s) {
    s.chapters.sort(function (a, b) {
      const g = gradeRank(a.grade) - gradeRank(b.grade)
      return g !== 0 ? g : (a.order || 0) - (b.order || 0)
    })
  }

  /** 为已含明细的学科列表建索引(kpIndex/allKps/前后链) */
  function buildKpsFor(subjects) {
    data.bySlug = data.bySlug || {}
    for (const s of subjects) {
      data.bySlug[s.slug] = s
      data.totalChapters += (s.chapters || []).length
      sortChapters(s)
      let prev = null
      for (const ch of s.chapters) {
        if (isSkeletonChapter(ch)) continue
        for (const kp of ch.kps) {
          const ctx = { kp: kp, chapter: ch, subject: s, prevUid: prev ? prev.uid : null, nextUid: null }
          if (prev && data.kpIndex.has(prev.uid)) data.kpIndex.get(prev.uid).nextUid = kp.uid
          data.kpIndex.set(kp.uid, ctx)
          data.allKps.push(ctx)
          prev = kp
        }
      }
    }
  }

  /** 懒加载回调: 把已 push 进 WGZX_DATA 的学科明细合并进数据层(loader.js 调用) */
  W.data = data
  data.onSubjectLoaded = function (slug) {
    const raw = (window.WGZX_DATA && window.WGZX_DATA.subjects) || []
    const fresh = raw.filter(function (s) { return s.slug === slug })[0]
    if (!fresh) return
    const cur = data.bySlug[slug]
    if (!cur || subjectLoaded(cur)) return
    data.totalChapters -= cur.chapters.length
    // 替换骨架为明细, 保序合并(索引与全量 uid 一致)
    for (let i = 0; i < data.subjects.length; i++) {
      if (data.subjects[i].slug === slug) data.subjects[i] = fresh
    }
    data.bySlug[slug] = fresh
    data.totalChapters += fresh.chapters.length
    buildKpsFor([fresh])
    // 通知视图刷新(统计/复习渐进更新)
    if (W.storeEmit) W.storeEmit()
    else if (W.storeSubscribe) {
      try { document.dispatchEvent(new CustomEvent('wgzx-data-loaded')) } catch (e) { /* ignore */ }
    }
  }

  /** 首页/复习视图触发: 后台顺序加载全部学科(一次一个, 不并发轰炸; 已加载跳过) */
  let bgLoading = false
  data.startBackgroundLoad = function () {
    if (bgLoading || !data.indexMode || !W.loadAllSubjects) return
    bgLoading = true
    const slugs = data.subjects.map(function (s) { return s.slug })
    let i = 0
    function next() {
      if (i >= slugs.length) return
      const slug = slugs[i++]
      if (W.subjectLoaded(slug)) return next()
      W.loadSubject(slug)
        .catch(function (e) { console.warn('学科明细加载失败:', slug, e) })
        .then(next)
    }
    next()
  }

  /** 已加载明细的知识点数(骨架期渐进计数) */
  data.loadedKpCount = function () {
    return data.allKps.length
  }

  // ---------- 学科/章节/知识点 ----------
  W.data.getSubject = function (slug) { return data.bySlug[slug] || null }

  /** uid → slug(规则: uid 首段即 slug; slug 无连字符) */
  W.data.slugOfUid = function (uid) {
    const m = String(uid || '').match(/^([a-z]+)-/)
    return m ? m[1] : ''
  }

  W.data.getChapter = function (uid) {
    for (const s of data.subjects) {
      for (const ch of s.chapters) if (ch.uid === uid) return { chapter: ch, subject: s }
    }
    return null
  }

  W.data.getKP = function (uid) { return data.kpIndex.get(uid) || null }

  W.data.chapterKPCount = function (ch) {
    if (ch.kps && ch.kps.length) return ch.kps.length
    return ch.kpCount || 0
  }

  /** 章节/学科的知识点 uid 列表(骨架模式按规则推导) */
  W.data.kpUidsOf = function (ch) { return chapterKpUids(ch) }

  /** 学科统计(骨架/全量通用): {kpCount, learnedCount, dueCount, loaded} */
  W.data.subjectStats = function (slug) {
    const s = data.bySlug[slug]
    if (!s) return { kpCount: 0, learnedCount: 0, dueCount: 0, loaded: false }
    const learned = W.store.learned
    const srs = W.store.srs
    let learnedCount = 0
    let dueCount = 0
    let now = Date.now()
    let kpCount = 0
    for (const ch of s.chapters) {
      const uids = chapterKpUids(ch)
      kpCount += uids.length
      for (const uid of uids) {
        if (uid in learned) learnedCount++
        const card = srs[uid]
        if (card && card.due <= now) dueCount++
      }
    }
    return { kpCount: kpCount, learnedCount: learnedCount, dueCount: dueCount, loaded: subjectLoaded(s) }
  }

  /** 学习进度百分比(某学科/章节) */
  W.data.learnedCount = function (kps) {
    let n = 0
    for (const kp of kps) if (kp.uid in W.store.learned) n++
    return n
  }

  // ---------- 搜索(标题命中全量收集, 其余截断; 渐进加载学科) ----------
  /** 标题命中上限与内容命中上限 */
  const SEARCH_TITLE_CAP = 120
  const SEARCH_OTHER_CAP = 60

  W.data.search = function (q, slug) {
    q = (q || '').trim()
    if (!q) return []
    const ql = q.toLowerCase()
    const byTitle = []
    const byOther = []
    for (const ctx of data.allKps) {
      if (slug && ctx.subject.slug !== slug) continue
      const inTitle = ctx.kp.title.toLowerCase().indexOf(ql) >= 0
      const inTags = ctx.kp.tags.some(function (t) { return t.toLowerCase().indexOf(ql) >= 0 })
      const inContent = ctx.kp.content.toLowerCase().indexOf(ql) >= 0
      if (!inTitle && !inTags && !inContent) continue
      let snippet = ''
      if (inContent) {
        const idx = ctx.kp.content.toLowerCase().indexOf(ql)
        const start = Math.max(0, idx - 24)
        snippet = (start > 0 ? '…' : '') + ctx.kp.content.slice(start, idx + q.length + 40) + (idx + q.length + 40 < ctx.kp.content.length ? '…' : '')
      } else {
        snippet = ctx.kp.content.slice(0, 76) + '…'
      }
      // 标题命中全量收集(不截断 → 排序永远在前), 标签/内容命中截断
      if (inTitle) {
        byTitle.push({ kp: ctx.kp, chapter: ctx.chapter, subject: ctx.subject, snippet: snippet, inTitle: true })
      } else if (byOther.length < SEARCH_OTHER_CAP) {
        byOther.push({ kp: ctx.kp, chapter: ctx.chapter, subject: ctx.subject, snippet: snippet, inTitle: false })
      }
    }
    // 标题优先 → 难度; 标题命中若超上限截断(极端情况)
    byTitle.sort(function (a, b) { return a.kp.difficulty - b.kp.difficulty })
    byOther.sort(function (a, b) { return a.kp.difficulty - b.kp.difficulty })
    return byTitle.slice(0, SEARCH_TITLE_CAP).concat(byOther)
  }

  /** 搜索完成度(骨架期提示「其余学科加载中」): 全部学科已加载才为 true */
  W.data.searchComplete = function () {
    if (!data.indexMode) return true
    return data.allKps.length >= data.totalKp
  }

  /** 片段高亮: 返回 HTML(内部已转义) */
  W.data.highlight = function (text, q) {
    const safe = W.esc(text)
    if (!q) return safe
    const eq = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return safe.replace(new RegExp('(' + eq + ')', 'gi'), '<mark>$1</mark>')
  }

  // ---------- 每日一学(确定性, 上海时区日期) ----------
  W.data.dailyItems = function (dateStr) {
    dateStr = dateStr || W.shanghaiDateStr()
    const total = data.allKps.length
    if (!total) return []
    const h = W.seededRandom(dateStr)
    const picks = [h % total]
    const b = (h * 7 + 13) % total
    const c = (h * 31 + 101) % total
    if (picks.indexOf(b) < 0) picks.push(b)
    if (picks.indexOf(c) < 0) picks.push(c)
    let fill = 0
    while (picks.length < Math.min(3, total)) {
      if (picks.indexOf(fill) < 0) picks.push(fill)
      fill++
    }
    return picks.map(function (i) { return data.allKps[i] })
  }

  // ---------- 随机知识点 ----------
  W.data.random = function (count, filter) {
    filter = filter || {}
    let pool = data.allKps
    if (filter.chapters && filter.chapters.length) {
      const set = new Set(filter.chapters)
      pool = pool.filter(function (c) { return set.has(c.chapter.uid) })
    } else if (filter.slugs && filter.slugs.length) {
      const set = new Set(filter.slugs)
      pool = pool.filter(function (c) { return set.has(c.subject.slug) })
    }
    if (filter.exclude && filter.exclude.length) {
      const set = new Set(filter.exclude)
      pool = pool.filter(function (c) { return !set.has(c.kp.uid) })
    }
    const shuffled = pool.slice()
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const t = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = t
    }
    return shuffled.slice(0, count)
  }

  // ---------- 教材版本(懒加载 editions.js) ----------
  W.data.editions = function (slug) {
    const catalog = (window.WGZX_EDITIONS || []).find(function (e) { return e.slug === slug })
    return catalog ? catalog.editions : []
  }
  /** 教材版本数据就绪(未加载则触发懒加载并回调) */
  W.data.ensureEditions = function (cb) {
    if (window.WGZX_EDITIONS) { if (cb) cb(true); return }
    if (W.loadEditions) {
      W.loadEditions().then(function () { if (cb) cb(true) }).catch(function () { if (cb) cb(false) })
    } else if (cb) cb(false)
  }

  // ---------- 背诵目录 ----------
  W.data.reciteItems = function () { return window.WGZX_RECITE || [] }

  build()
})()
