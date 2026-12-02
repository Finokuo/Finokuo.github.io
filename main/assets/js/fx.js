/* =====================================================
 * Fuo Tools · 页面特效
 * 1) 卡片光斑跟随鼠标（--mx / --my CSS 变量）
 * 2) 滚动入场动画（IntersectionObserver + [data-reveal]）
 * 3) Hero 仪表盘悬停 3D 后仰（v0.9.7）+ 点击深仰缓回（v0.9.8）
 *    v6：悬停后仰 MAX 6°→10°、点击深仰倍率 1.8→2.2（点击最大 22°），交互更明显
 * 无 JS 时页面正常显示（.fx 类由本脚本添加）。
 * 特效均可由设置键关闭（fuo-settings: fxSpot / fxReveal；倾斜同挂 fxSpot）。
 * ===================================================== */
(function () {
  'use strict';

  document.documentElement.classList.add('fx');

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

  /* ---------- 鼠标光斑跟随 ---------- */
  function initSpotlight() {
    if (!settingOn('fxSpot', true)) return; // 设置里关闭了光斑跟随
    // 触屏设备没有鼠标悬浮，跳过
    if (window.matchMedia && window.matchMedia('(hover: none)').matches) return;
    var cards = document.querySelectorAll(
      '.feature-card, .step, .cta-banner, .tool-chip, .card, .tool'
    );
    Array.prototype.forEach.call(cards, function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        card.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });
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

  /* ---------- Hero 仪表盘悬停 3D 后仰（v0.9.7）+ 点击深仰缓回（v0.9.8） ----------
   * 指针悬停 .hero-visual .mock 时，指针所在位置轻微向后仰（recede）：
   *   · rotateX = -ny·2·MAX（指针在上半 → 顶边向后倒；CSS 正 rotateX = 顶边远离视线）
   *   · rotateY =  nx·2·MAX（指针在右半 → 右边向后倒；CSS 正 rotateY = 右边远离视线）
   * v0.9.8 点击：按下时后仰角 ×2.2 深仰（快速压入 kPress 0.30），
   *   松开后 900ms 内以 kRelease 0.05 缓慢恢复到悬停角/归零——「慢释放」回弹感；
   *   pointerdown preventDefault + setPointerCapture 防图片拖拽/丢事件。
   * rAF + lerp 平滑；离开复位；系统减少动效 / 触屏无悬浮不启用；
   * 与光斑同挂 fxSpot 开关；纯 transform 不加阴影（光预算治理约定） */
  function initHeroTilt() {
    var visual = document.querySelector('.hero-visual');
    var mock = visual && visual.querySelector('.mock');
    if (!mock || mock.dataset.tiltBound) return;
    if (reduced || !settingOn('fxSpot', true)) return;
    if (window.matchMedia && window.matchMedia('(hover: none)').matches) return;
    mock.dataset.tiltBound = '1';   // 守卫全过后才标记，环境能力变化（如后接鼠标）后可重绑

    var MAX = 10;                   // 最大后仰角（deg）——v6：6→10，悬停后仰更明显
    var pressK = 2.2;               // 按下时深仰倍率：后仰角 ×2.2（最多 22°，v6：1.8→2.2）
    var kFollow = 0.16;             // 常规跟随插值系数
    var kPress = 0.30;              // 按下压入：快速响应
    var kRelease = 0.05;            // 松开缓慢恢复：约 0.9s 收敛，明显「慢」于跟随
    var releaseHold = 900;          // 松开后的缓慢恢复窗口（ms）
    var raf = 0;
    var rx = 0, ry = 0;             // 当前角度（逐帧插值）
    var tx = 0, ty = 0;             // 目标角度（悬停基础值，未乘深仰倍率）
    var live = false;               // 指针是否在元素上
    var pressing = false;           // 是否按住（深仰中）
    var slowUntil = 0;              // 松开缓慢恢复窗口截止时间

    function frame(now) {
      raf = 0;
      var k = pressing ? kPress : (now < slowUntil ? kRelease : kFollow);
      var ex = pressing ? tx * pressK : tx;   // 按住时目标角加深，松开自然回落
      var ey = pressing ? ty * pressK : ty;
      rx += (ex - rx) * k;
      ry += (ey - ry) * k;
      mock.style.transform =
        'perspective(1000px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';
      if (live || Math.abs(ex - rx) > 0.05 || Math.abs(ey - ry) > 0.05) {
        raf = requestAnimationFrame(frame);
      } else {
        mock.style.transform = '';  // 完全归位后清内联样式，避免常驻合成层
      }
    }

    function kick() { if (!raf) raf = requestAnimationFrame(frame); }

    mock.addEventListener('pointerenter', function () { live = true; });
    mock.addEventListener('pointermove', function (e) {
      var r = mock.getBoundingClientRect();
      var nx = (e.clientX - r.left) / r.width - 0.5;   // -0.5 ~ 0.5
      var ny = (e.clientY - r.top) / r.height - 0.5;
      tx = -ny * MAX * 2;
      ty = nx * MAX * 2;
      kick();
    });
    mock.addEventListener('pointerdown', function (e) {
      pressing = true; slowUntil = 0;
      try { e.preventDefault(); } catch (err) { /* 老浏览器忽略 */ } // 防截图拖拽/选中
      try { mock.setPointerCapture(e.pointerId); } catch (err) { /* 不支持则依赖 pointerup 落点 */ }
      kick();
    });
    function release() {
      if (!pressing) return;
      pressing = false;
      slowUntil = performance.now() + releaseHold;   // 进入缓慢恢复窗口
      kick();
    }
    mock.addEventListener('pointerup', release);
    mock.addEventListener('pointercancel', release);
    mock.addEventListener('pointerleave', function () {
      live = false; tx = 0; ty = 0; pressing = false;
      kick();
    });
  }
  window.FUO_TILT_BIND = initHeroTilt; // 幂等重绑钩子（悬停能力变化 / 调试）

  function boot() {
    initSpotlight();
    initReveal();
    initHeroTilt();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
