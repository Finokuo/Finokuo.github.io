// 温故知新静态版 · 学习进度状态(与 React 版共用 localStorage key "wengu-progress-v1")
// 迁移规则: 原版是 zustand persist, 存储形状为 { state: {...}, version: 0 } —— 这里保持一致,
// 旧用户的学习进度/错题本/背诵打卡/连击天数在静态版中无缝延续。
;(function () {
  'use strict'

  const W = window.W

  const KEY = 'wengu-progress-v1'

  // ---------- SRS 间隔重复(FSRS 简化版: 稳定性 st + 难度 df, 替代 Leitner 五盒) ----------
  // 记忆状态: st 稳定性(单位: 天, 即「记住率恰好降到目标值」的间隔) / df 难度 1~10 / reps 复习次数。
  // 评级映射: good=会了(Good) / fuzzy=模糊(Hard) / bad=不会(Again)。
  // 旧记录兼容: 只有 box 无 st 时按 box 推导 {1:0.5, 2:1, 3:2, 4:4, 5:7}, df=5, reps=box —— 不丢老用户进度。
  const SRS_AGAIN_MS = 10 * 60 * 1000
  const SRS_MAX_DAYS = 365
  const DAY_MS = 24 * 60 * 60 * 1000
  const LEGACY_BOX_ST = { 1: 0.5, 2: 1, 3: 2, 4: 4, 5: 7 }
  /** 目标记住率 → 间隔系数: 85% 冲刺(间隔更短) / 90% 默认 / 95% 长期(间隔更长) */
  const RETENTION_FACTOR = { 0.85: 0.9, 0.9: 1.0, 0.95: 1.15 }

  W.TARGET_RETENTION_OPTIONS = [0.85, 0.9, 0.95]

  /** 当前生效的目标记住率(默认 0.9) */
  W.targetRetention = function () {
    const r = Number(W.store.settings.targetRetention)
    return RETENTION_FACTOR[r] ? r : 0.9
  }

  /** 目标记住率对应的间隔系数 */
  W.retentionFactor = function (targetRetention) {
    const r = Number(targetRetention != null ? targetRetention : W.store.settings.targetRetention)
    return RETENTION_FACTOR[r] || 1.0
  }

  /** 把上一轮记录(可能为旧版 Leitner 记录)规整为 { st, df, reps }; 新卡(无记录)st=0/reps=0 */
  function srsStateOf(prev) {
    if (!prev) return { st: 0, df: 5, reps: 0, box: 1 }
    const box = Math.min(5, Math.max(1, prev.box || 1))
    const st = typeof prev.st === 'number' ? prev.st : (LEGACY_BOX_ST[box] || 0.5)
    const df = typeof prev.df === 'number' ? prev.df : 5
    const reps = typeof prev.reps === 'number' ? prev.reps : box
    return { st: st, df: df, reps: reps, box: box }
  }

  /** 间隔天数 → 旧 UI 兼容的盒子档位(1~5): 新卡=1, <1天=2, <3天=3, <10天=4, ≥10天=5 */
  function boxOfDays(days) {
    if (days < 1) return 2
    if (days < 3) return 3
    if (days < 10) return 4
    return 5
  }

  /**
   * 推进一张卡片的记忆状态(FSRS 简化规则):
   *   首次 good → st=1; 之后 good: st*=2.5 / fuzzy: st=max(0.5, st*1.2) / bad: st=0(due=now+10min)
   *   df 调整 good −0.4 / fuzzy +0.3 / bad +0.8, 夹在 1~10
   *   间隔天数 = st(已含增长倍率) × 目标记住率系数, 上限 365 天
   * 返回 { st, df, reps, box, due, lastAt }
   */
  W.nextSRSCard = function (prev, rating, now) {
    now = now || Date.now()
    const cur = srsStateOf(prev)
    let st
    let df
    if (rating === 'bad') {
      st = 0
      df = cur.df + 0.8
    } else if (rating === 'fuzzy') {
      st = cur.st > 0 ? Math.max(0.5, cur.st * 1.2) : 0.5
      df = cur.df + 0.3
    } else {
      st = cur.st > 0 ? cur.st * 2.5 : 1
      df = cur.df - 0.4
    }
    df = Math.min(10, Math.max(1, Math.round(df * 100) / 100))
    const reps = cur.reps + 1
    if (rating === 'bad') {
      return { st: 0, df: df, reps: reps, box: 1, due: now + SRS_AGAIN_MS, lastAt: now }
    }
    const days = Math.min(SRS_MAX_DAYS, st * W.retentionFactor())
    return { st: Math.round(st * 1000) / 1000, df: df, reps: reps, box: boxOfDays(days), due: now + Math.max(SRS_AGAIN_MS, days * DAY_MS), lastAt: now }
  }

  /** 毫秒间隔 → 人话: <1 小时显示分钟, <48 小时显示小时, 否则显示天 */
  W.fmtInterval = function (ms) {
    ms = Math.max(0, ms || 0)
    if (ms < 60 * 60 * 1000) return Math.max(1, Math.round(ms / 60000)) + ' 分钟'
    if (ms < 48 * 60 * 60 * 1000) return Math.max(1, Math.round(ms / 3600000)) + ' 小时'
    return Math.max(1, Math.round(ms / DAY_MS)) + ' 天'
  }

  W.selectDueUids = function (srs, now) {
    now = now || Date.now()
    return Object.keys(srs || {})
      .filter(function (uid) { return srs[uid].due <= now })
      .sort(function (a, b) { return srs[a].due - srs[b].due })
  }

  /** 错题稳定 id: FNV-1a x2(与 React 版一致, 同题跨端幂等) */
  W.wrongQuestionId = function (subject, qType, stem) {
    const src = subject + '|' + qType + '|' + stem
    let h1 = 0x811c9dc5
    let h2 = 0x01000193
    for (let i = 0; i < src.length; i++) {
      const c = src.charCodeAt(i)
      h1 ^= c; h1 = Math.imul(h1, 0x01000193) >>> 0
      h2 ^= c + i; h2 = Math.imul(h2, 0x85ebca6b) >>> 0
    }
    return 'wq-' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')
  }

  // ---------- 填空题判分归一化(与 React 版一致) ----------
  W.normalizeFillAnswer = function (s) {
    return String(s == null ? '' : s)
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/[。．.;；]+$/g, '')
      .trim()
  }

  function fillEquals(user, correct) {
    const u = W.normalizeFillAnswer(user)
    const c = W.normalizeFillAnswer(correct)
    if (!u) return false
    if (u === c) return true
    const cParts = correct.split(/[；;/]/).map(W.normalizeFillAnswer).filter(Boolean)
    if (cParts.length > 1) {
      const uParts = user.split(/[；;/]/).map(W.normalizeFillAnswer).filter(Boolean)
      return uParts.length === cParts.length && uParts.every(function (p, i) { return p === cParts[i] })
    }
    return false
  }

  /** 判题: qType 选择/填空/大题; picked 选项下标; written 文本 */
  W.gradeQuestion = function (qType, q, picked, written) {
    if (qType === '选择') {
      if (q.options && q.options.length === 4) {
        if (picked === undefined || picked === null) return 'unanswered'
        return ['A', 'B', 'C', 'D'][picked] === q.answer ? 'correct' : 'wrong'
      }
      if (!written || !written.trim()) return 'unanswered'
      return fillEquals(written, q.answer) ? 'correct' : 'wrong'
    }
    if (qType === '填空') {
      if (!written || !written.trim()) return 'unanswered'
      return fillEquals(written, q.answer) ? 'correct' : 'wrong'
    }
    return 'self'
  }

  // ---------- Store ----------
  const store = {
    learned: {},
    favorites: {},
    ratings: {},
    srs: {},
    kpUpdated: {},
    wrongQuestions: {},
    activityDays: {},
    recitations: {},
    settings: {},
    lastStudyDate: null,
    streak: 0,
    // v2 新增(向后兼容: 旧数据无这些字段时用空对象, load 按字段合并)
    flashcards: {},    // 自定义闪卡(fid → {front, back, source, kpIds, box, due, lastAt, createdAt, reps})
    labProgress: {},  // 虚拟实验室成绩(expId → {bestScore, runs, lostSteps, lastAt})
    mockReports: {},  // 模拟面试报告(rid → {sceneId, setId, persona, answers, report, createdAt})
    aiQuota: null,     // 服务端返回的 AI 剩余额度(仅 UX 展示, 真实账本在服务端)
    errBackfilledAt: 0, // 错因标签回填时间戳(0 = 未回填; 旧数据首次加载时按规则补填一次)
  }

  const listeners = []
  let saveTimer = null

  function load() {
    try {
      const raw = localStorage.getItem(KEY)
      if (!raw) return
      const parsed = JSON.parse(raw)
      const s = parsed && parsed.state ? parsed.state : parsed
      if (!s || typeof s !== 'object') return
      for (const k of ['learned', 'favorites', 'ratings', 'srs', 'kpUpdated', 'wrongQuestions', 'activityDays', 'recitations', 'settings', 'flashcards', 'labProgress', 'mockReports']) {
        if (s[k] && typeof s[k] === 'object') store[k] = s[k]
      }
      if (s.aiQuota && typeof s.aiQuota === 'object') store.aiQuota = s.aiQuota
      if (typeof s.lastStudyDate === 'string') store.lastStudyDate = s.lastStudyDate
      if (typeof s.streak === 'number') store.streak = s.streak
      if (typeof s.errBackfilledAt === 'number') store.errBackfilledAt = s.errBackfilledAt
    } catch (e) {
      // 数据损坏时不再完全静默: 保留可诊断线索, 且给出一次性提示
      console.warn('进度数据读取失败, 已重置:', e)
    }
  }

  /**
   * 错因标签一次性回填: 旧版错题无 errTag 字段, 首次加载按规则归类(旧记录无作答时长,
   * 仅「未作答」会判为审题), 之后写入 errBackfilledAt 不再重复执行。
   */
  function backfillErrTags() {
    if (store.errBackfilledAt) return
    let filled = 0
    for (const id of Object.keys(store.wrongQuestions)) {
      const q = store.wrongQuestions[id]
      if (q && !q.errTag) {
        q.errTag = W.classifyErrTag(q)
        filled++
      }
    }
    store.errBackfilledAt = Date.now()
    if (filled) console.info('错因标签已按规则回填 ' + filled + ' 条旧错题')
    save()
  }

  let saveFailedNotified = false
  function save() {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(function () {
      try {
        // 保持 zustand persist 形状, 双向兼容
        localStorage.setItem(KEY, JSON.stringify({ state: store, version: 0 }))
        saveFailedNotified = false
      } catch (e) {
        // 存储配额满: 禁止静默吞掉(否则学习进度无声丢失) —— toast 提示 + 引导导出
        console.error('进度保存失败(本地存储已满?):', e)
        if (!saveFailedNotified) {
          saveFailedNotified = true
          try {
            W.toast('本地存储已满, 最新进度无法保存! 请到「统计」页导出数据备份, 或清理浏览器数据', 'error', 7000)
          } catch (e2) { /* ignore */ }
        }
      }
    }, 120)
  }

  /** 导出全部进度为 JSON 文件(存储满时的备份出路) */
  W.exportStore = function () {
    try {
      var blob = new Blob([JSON.stringify({ state: store, version: 0 }, null, 2)], { type: 'application/json' })
      var a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = '温故知新-学习数据-' + W.shanghaiDateStr() + '.json'
      document.body.appendChild(a)
      a.click()
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove() }, 600)
      return true
    } catch (e) {
      console.error('导出失败:', e)
      // 兜底: 控制台直接输出, 用户可复制
      console.log(JSON.stringify(store))
      W.toast('导出文件失败, 已将数据打印到浏览器控制台(F12 查看)', 'error', 6000)
      return false
    }
  }

  function emit() {
    for (const fn of listeners) {
      try { fn() } catch (e) { console.error(e) }
    }
  }

  // 数据层懒加载合并后通知视图刷新(不写 store, 仅触发订阅回调)
  W.storeEmit = emit

  W.store = store

  W.storeSubscribe = function (fn) {
    listeners.push(fn)
    return function () {
      const i = listeners.indexOf(fn)
      if (i >= 0) listeners.splice(i, 1)
    }
  }

  /** 日期差: b - a 的天数(上海时区日历日, 输入 YYYY-MM-DD) */
  function dayGap(a, b) {
    if (!a || !b) return 99
    const pa = a.split('-').map(Number)
    const pb = b.split('-').map(Number)
    const ta = Date.UTC(pa[0], pa[1] - 1, pa[2])
    const tb = Date.UTC(pb[0], pb[1] - 1, pb[2])
    return Math.round((tb - ta) / 86400000)
  }

  /* 断签宽限: 昨天没学、前天学了 → 连击保留一天不清零(防止偶忘清零挫伤积极性);
     隔两天及以上仍正常归零重新累计 */
  function touchStreak() {
    const today = W.todayStr()
    if (store.lastStudyDate === today) return
    const gap = dayGap(store.lastStudyDate, today)
    if (gap === 1) {
      store.streak = store.streak + 1
    } else if (gap === 2) {
      // 宽限一天: 连击数保持不变
    } else {
      store.streak = 1
    }
    store.lastStudyDate = today
  }

  /** 宽限中(昨天没学但前天学了): 首页可提示「补上今天, 连击不断」 */
  W.streakInGrace = function () {
    if (!store.lastStudyDate) return false
    const gap = dayGap(store.lastStudyDate, W.todayStr())
    return gap === 2 && store.streak > 0
  }

  function bumpActivity(kind, n) {
    n = n || 1
    const today = W.todayStr()
    const cur = store.activityDays[today] || { minutes: 0, kps: 0, quizzes: 0, recites: 0, recalls: 0 }
    cur[kind] = (cur[kind] || 0) + n
    store.activityDays[today] = cur
    touchStreak()
  }

  W.bumpActivity = bumpActivity

  W.toggleLearned = function (uid) {
    const now = Date.now()
    if (uid in store.learned) delete store.learned[uid]
    else { store.learned[uid] = now; bumpActivity('kps') }
    store.kpUpdated[uid] = now
    save(); emit()
  }

  W.toggleFavorite = function (uid) {
    const now = Date.now()
    if (uid in store.favorites) delete store.favorites[uid]
    else store.favorites[uid] = now
    store.kpUpdated[uid] = now
    save(); emit()
  }

  W.setRating = function (uid, rating) {
    store.ratings[uid] = rating
    store.kpUpdated[uid] = Date.now()
    save(); emit()
  }

  /** 主动复习: 自评 + SRS 推进 + 主动回忆计数 */
  W.reviewKP = function (uid, rating) {
    const now = Date.now()
    store.ratings[uid] = rating
    store.srs[uid] = W.nextSRSCard(store.srs[uid], rating, now)
    store.kpUpdated[uid] = now
    if (rating === 'good' && !(uid in store.learned)) { store.learned[uid] = now; bumpActivity('kps') }
    bumpActivity('recalls')
    save(); emit()
  }

  // ---------- 错因标签(六类, 纯规则归类, 零 AI) ----------
  // 概念 / 计算 / 审题 / 记忆 / 实验操作 / 表达
  W.WRONG_ERR_TAGS = ['概念', '计算', '审题', '记忆', '实验操作', '表达']

  var CALC_STEM_RE = /[+\-−×÷=/%]|计算|求/
  var NUM_RE = /\d/

  /** 作答文本是否为空/未作答 */
  function isBlankAnswer(s) {
    var t = String(s == null ? '' : s).trim()
    return !t || t === '未作答' || t === '(未作答)'
  }

  /**
   * 错因自动归类(规则):
   *   1. q.errTag 非空直接用(lab/visual/mock 等场景已人工标注)
   *   2. userAnswer 为空/「未作答」, 或 作答时长 durationMs>0 且 <5000ms → 审题
   *   3. 选择/填空 且 题干含数字运算符(+−-×÷=/% 或「计算」「求」) 且 userAnswer 与 answer 均含数字 → 计算
   *      (选择题的 userAnswer 是字母, 调用方需同时传 userAnswerText/answerText 选项原文, 否则按字母判定)
   *   4. 填空题 → 记忆; 其余 → 概念
   */
  W.classifyErrTag = function (q) {
    q = q || {}
    if (q.errTag) return q.errTag
    if (isBlankAnswer(q.userAnswer)) return '审题'
    if (typeof q.durationMs === 'number' && q.durationMs > 0 && q.durationMs < 5000) return '审题'
    var qt = q.qType
    if (qt === '填空' || qt === '选择') {
      var stem = String(q.stem || '')
      var hasOp = CALC_STEM_RE.test(stem)
      var uaNum = NUM_RE.test(String(q.userAnswerText || q.userAnswer || ''))
      var ansNum = NUM_RE.test(String(q.answerText != null ? q.answerText : (q.answer == null ? '' : q.answer)))
      if (hasOp && uaNum && ansNum) return '计算'
    }
    if (qt === '填空') return '记忆'
    return '概念'
  }

  /** 错题记录的展示用错因(空则「综合」, 仅可能出现在未经回填的异常数据上) */
  W.errTagOf = function (q) {
    var t = q && q.errTag
    return t && W.WRONG_ERR_TAGS.indexOf(t) >= 0 ? t : (t || '综合')
  }

  W.addWrongQuestion = function (q) {
    const now = Date.now()
    const id = q.id || W.wrongQuestionId(q.subject, q.qType, q.stem)
    const existing = store.wrongQuestions[id]
    if (existing) {
      existing.userAnswer = q.userAnswer
      existing.wrongCount = (existing.wrongCount || 1) + 1
      existing.lastWrongAt = now
      existing.reviewStage = 0 // 又错了: 巩固周期从头计
      existing.lastReviewAt = now
      existing.updatedAt = now
      if (typeof q.durationMs === 'number') existing.durationMs = q.durationMs
      // 存量记录补填错因标签: 新标注优先, 否则按规则归类(旧记录无 errTag 时)
      if (!existing.errTag) existing.errTag = W.classifyErrTag(Object.assign({}, existing, { errTag: q.errTag || '' }))
    } else {
      const errTag = W.classifyErrTag(q)
      store.wrongQuestions[id] = {
        id: id,
        subject: q.subject,
        topic: q.topic || '',
        qType: q.qType,
        difficulty: q.difficulty || '中等',
        stem: q.stem,
        options: q.options,
        figure: q.figure,
        answer: q.answer,
        analysis: q.analysis,
        userAnswer: q.userAnswer || '',
        // 错因标签(六类): 场景标注优先(lab/visual/mock), 否则按作答行为自动归类
        errTag: errTag,
        durationMs: typeof q.durationMs === 'number' ? q.durationMs : undefined,
        wrongCount: 1,
        resolved: false,
        reviewStage: 0, // 艾宾浩斯巩固轮次(0~4 → 1/2/4/7/15 天)
        lastReviewAt: now,
        createdAt: q.createdAt || now,
        lastWrongAt: now,
        updatedAt: now,
      }
    }
    touchStreak()
    save(); emit()
    return id
  }

  W.setWrongResolved = function (id, resolved) {
    const cur = store.wrongQuestions[id]
    if (!cur) return
    cur.resolved = resolved
    cur.updatedAt = Date.now()
    save(); emit()
  }

  W.removeWrongQuestion = function (id) {
    delete store.wrongQuestions[id]
    save(); emit()
  }

  W.addActivityMinutes = function (minutes) {
    if (!minutes || minutes <= 0) return
    const today = W.todayStr()
    const cur = store.activityDays[today] || { minutes: 0, kps: 0, quizzes: 0, recites: 0, recalls: 0 }
    cur.minutes = (cur.minutes || 0) + minutes
    store.activityDays[today] = cur
    touchStreak()
    save(); emit()
  }

  W.setRecitation = function (itemId, patch) {
    const cur = store.recitations[itemId] || { itemId: itemId, status: 'todo', checkins: [], updatedAt: 0 }
    for (const k in patch) cur[k] = patch[k]
    cur.itemId = itemId
    cur.updatedAt = Date.now()
    store.recitations[itemId] = cur
    touchStreak()
    save(); emit()
  }

  W.checkinRecitation = function (itemId) {
    const cur = store.recitations[itemId] || { itemId: itemId, status: 'todo', checkins: [], updatedAt: 0 }
    const today = W.todayStr()
    if ((cur.checkins || []).indexOf(today) >= 0) return false
    if (cur.status === 'todo') cur.status = 'learning'
    cur.checkins = (cur.checkins || []).concat([today]).sort()
    cur.updatedAt = Date.now()
    store.recitations[itemId] = cur
    bumpActivity('recites')
    save(); emit()
    return true
  }

  W.setSettings = function (patch) {
    for (const k in patch) store.settings[k] = patch[k]
    store.settings.settingsAt = Date.now()
    save(); emit()
  }

  // ---------- 自定义闪卡(B2 视图/B3 面试产出; 复用同一套 FSRS 间隔) ----------
  function flashcardId(front, back) {
    return 'fc-' + W.wrongQuestionId('flashcard', String(front).slice(0, 60), String(back).slice(0, 60))
  }

  /** 加入闪卡: {front, back, source: 'view'|'mock'|'lab', kpIds?} → fid(重复内容返回已有 id) */
  W.addFlashcard = function (input) {
    if (!input || !String(input.front || '').trim() || !String(input.back || '').trim()) return null
    const id = flashcardId(input.front, input.back)
    if (store.flashcards[id]) {
      store.flashcards[id].lastAt = Date.now()
      save()
      return { id: id, existed: true }
    }
    store.flashcards[id] = {
      id: id,
      front: String(input.front).slice(0, 300),
      back: String(input.back).slice(0, 500),
      source: input.source || 'custom',
      kpIds: Array.isArray(input.kpIds) ? input.kpIds.slice(0, 6) : [],
      box: 1,
      due: Date.now(),
      lastAt: Date.now(),
      createdAt: Date.now(),
      reps: 0,
    }
    save(); emit()
    return { id: id, existed: false }
  }

  W.removeFlashcard = function (id) {
    delete store.flashcards[id]
    save(); emit()
  }

  /** 自评闪卡: rating 'good'|'fuzzy'|'again', 走与知识点同一套 FSRS 间隔(完整透传记忆状态) */
  W.reviewFlashcard = function (id, rating) {
    const fc = store.flashcards[id]
    if (!fc) return
    store.flashcards[id] = Object.assign(fc, W.nextSRSCard({ st: fc.st, df: fc.df, reps: fc.reps, box: fc.box, due: fc.due, lastAt: fc.lastAt }, rating))
    bumpActivity('recalls')
    save(); emit()
  }

  W.selectDueFlashcards = function (now) {
    now = now || Date.now()
    return Object.keys(store.flashcards)
      .map(function (id) { return store.flashcards[id] })
      .filter(function (fc) { return fc.due <= now })
      .sort(function (a, b) { return a.due - b.due })
  }

  // ---------- 虚拟实验室成绩 ----------
  /** 记录一次实验: scorePercent 0~100, lostSteps 丢分步骤 id 数组 */
  W.recordLabRun = function (expId, scorePercent, lostSteps) {
    const cur = store.labProgress[expId] || { bestScore: 0, runs: 0, lostSteps: [], lastAt: 0 }
    cur.runs += 1
    cur.bestScore = Math.max(cur.bestScore || 0, Math.round(scorePercent) || 0)
    const seen = {}
    for (const s of cur.lostSteps || []) seen[s] = true
    for (const s of lostSteps || []) seen[s] = true
    cur.lostSteps = Object.keys(seen)
    cur.lastAt = Date.now()
    store.labProgress[expId] = cur
    save(); emit()
  }

  // ---------- 模拟面试报告 ----------
  /** 保存报告(仅保留最近 30 份) → rid */
  W.saveMockReport = function (input) {
    if (!input || !input.report) return null
    const now = Date.now()
    const rid = 'mr-' + W.wrongQuestionId('mock', input.setId || input.sceneId || '', String(now))
    store.mockReports[rid] = {
      rid: rid,
      sceneId: input.sceneId,
      setId: input.setId,
      persona: input.persona || 'standard',
      answers: input.answers || [],
      report: input.report,
      createdAt: now,
    }
    // 上限 30 份: 删最旧
    const rids = Object.keys(store.mockReports).sort(function (a, b) {
      return store.mockReports[a].createdAt - store.mockReports[b].createdAt
    })
    while (rids.length > 30) delete store.mockReports[rids.shift()]
    save(); emit()
    return rid
  }

  // ---------- AI 配额展示(仅 UX 预展示; 真实账本在服务端) ----------
  /** 记录服务端返回的剩余额度: setAiQuota('chat', {remaining, resetAt}) */
  W.setAiQuota = function (feature, q) {
    if (!feature || !q || typeof q.remaining !== 'number') return
    const day = W.todayStr()
    if (!store.aiQuota || store.aiQuota.day !== day) store.aiQuota = { day: day, features: {} }
    store.aiQuota.features[feature] = { remaining: q.remaining, resetAt: q.resetAt || null }
    save()
    document.dispatchEvent(new CustomEvent('wgzx-ai-quota'))
  }

  W.aiQuotaOf = function (feature) {
    if (!store.aiQuota || store.aiQuota.day !== W.todayStr()) return null
    return (store.aiQuota.features || {})[feature] || null
  }

  /** 错题选择器: 未攻克(按最近错误时间倒序) / 已攻克 */
  W.selectPendingWrong = function () {
    return Object.keys(store.wrongQuestions)
      .map(function (id) { return store.wrongQuestions[id] })
      .filter(function (q) { return !q.resolved })
      .sort(function (a, b) { return b.lastWrongAt - a.lastWrongAt })
  }

  W.selectResolvedWrong = function () {
    return Object.keys(store.wrongQuestions)
      .map(function (id) { return store.wrongQuestions[id] })
      .filter(function (q) { return q.resolved })
      .sort(function (a, b) { return b.updatedAt - a.updatedAt })
  }

  // ---------- 错题重练排程(艾宾浩斯: 1/2/4/7/15 天五轮) ----------
  W.WRONG_STAGE_DAYS = [1, 2, 4, 7, 15]

  /** 某道错题的下次重练到期时间(旧记录无轮次字段时按第 1 轮计) */
  W.wrongReviewDueAt = function (q) {
    const stage = typeof q.reviewStage === 'number' ? q.reviewStage : 0
    const days = W.WRONG_STAGE_DAYS[Math.min(Math.max(stage, 0), W.WRONG_STAGE_DAYS.length - 1)]
    const base = q.lastReviewAt || q.lastWrongAt || q.createdAt || 0
    return base + days * 24 * 60 * 60 * 1000
  }

  /** 今日到期该重练的错题(未攻克 + 已到期) */
  W.selectDueWrongReview = function (now) {
    now = now || Date.now()
    return Object.keys(store.wrongQuestions)
      .map(function (id) { return store.wrongQuestions[id] })
      .filter(function (q) { return !q.resolved && W.wrongReviewDueAt(q) <= now })
      .sort(function (a, b) { return W.wrongReviewDueAt(a) - W.wrongReviewDueAt(b) })
  }

  /**
   * 错题重练提交: passed=true 进入下一轮间隔(满 5 轮自动归入已攻克);
   * passed=false 记一次错误并从第 1 轮重新开始。
   * 返回 'graduated' | 'passed' | 'failed'
   */
  W.retestWrong = function (id, passed, userAnswer) {
    const q = store.wrongQuestions[id]
    if (!q) return null
    const now = Date.now()
    q.lastReviewAt = now
    if (userAnswer != null && userAnswer !== '') q.userAnswer = userAnswer
    if (passed) {
      const stage = typeof q.reviewStage === 'number' ? q.reviewStage : 0
      q.reviewStage = stage + 1
      if (q.reviewStage >= W.WRONG_STAGE_DAYS.length) {
        q.resolved = true
        q.updatedAt = now
        save(); emit()
        return 'graduated'
      }
    } else {
      q.wrongCount = (q.wrongCount || 1) + 1
      q.reviewStage = 0
      q.lastWrongAt = now
    }
    q.updatedAt = now
    save(); emit()
    return passed ? 'passed' : 'failed'
  }

  load()
  // 旧版错题(无 errTag)按规则一次性回填错因标签
  backfillErrTags()
})()
