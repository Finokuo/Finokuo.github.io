/* =====================================================
 * Fuo Tools · 页面特效
 * 1) 卡片光斑跟随鼠标（--mx / --my CSS 变量）
 * 2) 滚动入场动画（IntersectionObserver + [data-reveal]）
 * v3：帧率保护 + 减少动效降级
 *     · C3 帧率监视：连续 3 个 1s 窗口平均 FPS < 30 → html.fx-low 低功耗（会话级）
 *     · C4 prefers-reduced-motion：html.fx-reduced，CSS 停主区极光漂移等持续动画
 * 无 JS 时页面正常显示（.fx 类由本脚本添加）。
 * 两个特效均可到 设置页 关闭（fuo-settings: fxSpot / fxReveal）。
 * ===================================================== */
(function () {
  'use strict';

  var docEl = document.documentElement;
  docEl.classList.add('fx');

  /* 设置开关兜底读取（与 settings.js 同键，无依赖、顺序无关） */
  function settingOn(key, dflt) {
    try {
      var raw = localStorage.getItem('fuo-settings');
      if (!raw) return dflt;
      var o = JSON.parse(raw);
      if (o && o[key] !== undefined) return !!o[key];
      return dflt;
    } catch (e) { return dflt; }
  }

  var reduced = false;
  try {
    reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) { /* 老浏览器忽略 */ }

  /* ---------- C4：系统减少动效 → 降级（html.fx-reduced，CSS 停极光漂移） ---------- */
  if (reduced) docEl.classList.add('fx-reduced');

  /* ---------- C3：帧率保护（与主页 fx.js 同一套轻量监视器） ----------
   * rAF 循环累计帧数，每满 1 秒结算一次窗口平均 FPS；
   * 连续 3 个窗口（约 3 秒）平均 < 30 FPS → 进入低功耗：
   *   html 落 fx-low 类 + sessionStorage['fuo-fx-low']='1'
   *   （本次会话内后续页面直接进入低功耗、不再监视），监视器停止。
   * 页面隐藏（visibilitychange）时暂停并清零统计，重新可见再启动；
   * 循环内无对象分配、无 setInterval。
   * reduced 或启动时已有 fuo-fx-low 标记时不启动监视。
   * 低功耗下 JS 不绑定/停止 spotlight（CSS 侧 .card::after/.tool::after 光斑层兜底隐藏）。 */
  var LOW_KEY = 'fuo-fx-low';
  var fxLow = false;
  var spotStop = null;   // initSpotlight 注册：低功耗时解绑光斑监听

  function applyLow() {
    fxLow = true;
    docEl.classList.add('fx-low');
    try { sessionStorage.setItem(LOW_KEY, '1'); } catch (e) { /* 隐私模式忽略 */ }
    if (spotStop) { spotStop(); spotStop = null; }
  }

  var monOn = false;                        // 监视器是否应处于运行状态
  var monRaf = 0, monFrames = 0, monT0 = 0; // 句柄 / 窗口内帧数 / 窗口起点时间戳
  var monBad = 0;                           // 连续低帧率窗口数

  function monTick(now) {
    monRaf = window.requestAnimationFrame(monTick);
    if (!monT0) { monT0 = now; return; }    // 首帧只取时间基准
    monFrames += 1;
    if (now - monT0 >= 1000) {              // 每满 1s 结算一次窗口平均 FPS
      if (monFrames * 1000 / (now - monT0) < 30) monBad += 1;
      else monBad = 0;
      monFrames = 0; monT0 = now;
      if (monBad >= 3) { enterLow(); return; }  // 连续 3 窗 < 30 → 低功耗
    }
  }

  function monStart() {
    if (monRaf || !monOn) return;
    monFrames = 0; monT0 = 0; monBad = 0;
    monRaf = window.requestAnimationFrame(monTick);
  }

  function monStop() {
    if (monRaf) { window.cancelAnimationFrame(monRaf); monRaf = 0; }
    monFrames = 0; monT0 = 0; monBad = 0;
  }

  function enterLow() {
    monOn = false;      // 监视器停止（会话内不再重启）
    monStop();
    applyLow();
  }

  function initMonitor() {
    if (fxLow || reduced) return;                       // 已低功耗 / 减少动效：不监视
    if (!window.requestAnimationFrame || !window.cancelAnimationFrame) return;
    monOn = true;
    monStart();
  }

  document.addEventListener('visibilitychange', function () {
    if (!monOn) return;
    if (document.hidden) monStop();   // 隐藏：暂停并清零统计
    else monStart();                  // 重新可见：再启动
  });

  /* 对外接口（调试 / 自检）：mode() → 'normal' | 'low' */
  window.FUO_FX = {
    mode: function () { return fxLow ? 'low' : 'normal'; },
    resetLow: function () {           // 清除状态后刷新页面生效
      fxLow = false;
      docEl.classList.remove('fx-low');
      try { sessionStorage.removeItem(LOW_KEY); } catch (e) { /* 忽略 */ }
      window.location.reload();
    },
    _debugForceLow: function () { enterLow(); }
  };

  /* ---------- 鼠标光斑跟随 ---------- */
  function initSpotlight() {
    if (!settingOn('fxSpot', true)) return; // 设置里关闭了光斑跟随
    if (reduced || fxLow) return;           // C4/C3：减少动效 / 低功耗 → 不绑定
    // 触屏设备没有鼠标悬浮，跳过
    if (window.matchMedia && window.matchMedia('(hover: none)').matches) return;
    var cards = document.querySelectorAll(
      '.feature-card, .step, .cta-banner, .tool-chip, .card, .tool'
    );
    if (!cards.length) return;
    var bound = [];
    function onMove(e) {
      var r = this.getBoundingClientRect();
      this.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      this.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }
    Array.prototype.forEach.call(cards, function (card) {
      card.addEventListener('pointermove', onMove);
      bound.push(card);
    });
    spotStop = function () {             // C3：运行中进入低功耗时解绑全部监听
      for (var i = 0; i < bound.length; i++) bound[i].removeEventListener('pointermove', onMove);
      bound.length = 0;
    };
  }

  /* ---------- 滚动入场 ---------- */
  function initReveal() {
    var els = document.querySelectorAll('[data-reveal]');
    if (!els.length) return;
    if (reduced || !settingOn('fxReveal', true) || !('IntersectionObserver' in window)) {
      // 设置关闭 / 系统减少动效 / 老浏览器：直接展示，不播入场
      Array.prototype.forEach.call(els, function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });
    Array.prototype.forEach.call(els, function (el, i) {
      if (el.tagName === 'SPAN' || el.classList.contains('tool-chip')) {
        el.style.transitionDelay = (i % 5) * 55 + 'ms'; // chips 交错入场
      } else {
        el.style.transitionDelay = (i % 3) * 70 + 'ms';
      }
      io.observe(el);
    });
  }

  function boot() {
    // 本会话此前页面已判定过低功耗：直接进入低功耗（不绑定特效、不再监视）
    var flagged = false;
    try { flagged = sessionStorage.getItem(LOW_KEY) === '1'; } catch (e) { /* 忽略 */ }
    if (flagged && !fxLow) applyLow();

    initSpotlight();
    initReveal();
    initMonitor();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
