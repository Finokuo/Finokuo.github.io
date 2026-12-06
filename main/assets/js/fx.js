/* =====================================================
 * Fuo Tools · 页面特效
 * 1) 卡片光斑跟随鼠标（--mx / --my CSS 变量）
 * 2) 滚动入场动画（IntersectionObserver + [data-reveal]）
 * 3) Hero 仪表盘悬停 3D 后仰（v0.9.7）+ 点击深仰缓回（v0.9.8）
 *    v6：悬停后仰 MAX 6°→10°、点击深仰倍率 1.8→2.2（点击最大 22°），交互更明显
 *    v7：移动端降级 + 帧率保护 + 减少动效静态 Hero
 *        · C2 视口 < 768px：启动时判定，不绑定 Hero 后仰与卡片光斑（不监听 resize）
 *        · C3 帧率监视：连续 3 个 1s 窗口平均 FPS < 30 → html.fx-low 低功耗（会话级）
 *        · C4 prefers-reduced-motion：html.fx-reduced 静态 Hero，跳过光斑/后仰绑定
 * 无 JS 时页面正常显示（.fx 类由本脚本添加）。
 * 特效均可由设置键关闭（fuo-settings: fxSpot / fxReveal；倾斜同挂 fxSpot）。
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

  /* ---------- C4：系统减少动效 → 静态 Hero（html.fx-reduced，CSS 侧停装饰动画） ---------- */
  if (reduced) docEl.classList.add('fx-reduced');

  /* ---------- C3：帧率保护（低功耗模式 html.fx-low） ----------
   * rAF 循环累计帧数，每满 1 秒结算一次窗口平均 FPS；
   * 连续 3 个窗口（约 3 秒）平均 < 30 FPS → 进入低功耗：
   *   html 落 fx-low 类 + sessionStorage['fuo-fx-low']='1'
   *   （本次会话内后续页面直接进入低功耗、不再监视），监视器停止。
   * 页面隐藏（visibilitychange）时暂停并清零统计，重新可见再启动；
   * 循环内无对象分配、无 setInterval。
   * reduced 或启动时已有 fuo-fx-low 标记时不启动监视。
   * 低功耗下 JS 不绑定/停止 spotlight 与 tilt（运行中进入时立即结束后仰帧循环并归位）。 */
  var LOW_KEY = 'fuo-fx-low';
  var fxLow = false;
  var tiltStop = null;   // initHeroTilt 注册：低功耗时结束后仰帧循环并归位
  var spotStop = null;   // initSpotlight 注册：低功耗时解绑光斑监听

  function applyLow() {
    fxLow = true;
    docEl.classList.add('fx-low');
    try { sessionStorage.setItem(LOW_KEY, '1'); } catch (e) { /* 隐私模式忽略 */ }
    if (spotStop) { spotStop(); spotStop = null; }
    if (tiltStop) { tiltStop(); tiltStop = null; }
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
    if (window.innerWidth < 768) return;    // C2：移动端视口不绑定（启动时一次性判定，不监听 resize）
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

  /* ---------- Hero 仪表盘悬停 3D 后仰（v0.9.7）+ 点击深仰缓回（v0.9.8） ----------
   * 指针悬停 .hero-visual .mock 时，指针所在位置轻微向后仰（recede）：
   *   · rotateX = -ny·2·MAX（指针在上半 → 顶边向后倒；CSS 正 rotateX = 顶边远离视线）
   *   · rotateY =  nx·2·MAX（指针在右半 → 右边向后倒；CSS 正 rotateY = 右边远离视线）
   * v0.9.8 点击：按下时后仰角 ×2.2 深仰（快速压入 kPress 0.30），
   *   松开后 900ms 内以 kRelease 0.05 缓慢恢复到悬停角/归零——「慢释放」回弹感；
   *   pointerdown preventDefault + setPointerCapture 防图片拖拽/丢事件。
   * rAF + lerp 平滑；离开复位；系统减少动效 / 触屏无悬浮 / 低功耗 / 移动端视口不启用；
   * 与光斑同挂 fxSpot 开关；纯 transform 不加阴影（光预算治理约定） */
  function initHeroTilt() {
    var visual = document.querySelector('.hero-visual');
    var mock = visual && visual.querySelector('.mock');
    if (!mock || mock.dataset.tiltBound) return;
    if (reduced || fxLow) return;        // C4/C3：减少动效 / 低功耗 → 不绑定
    if (!settingOn('fxSpot', true)) return;
    if (window.innerWidth < 768) return;  // C2：移动端视口不绑定（启动时判定；后仰数学与参数不动）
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

    /* C3：运行中进入低功耗 → 立即结束后仰帧循环并归位（由 applyLow 调用） */
    tiltStop = function () {
      if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
      live = false; pressing = false; slowUntil = 0;
      rx = 0; ry = 0; tx = 0; ty = 0;
      mock.style.transform = '';   // 归位并释放常驻合成层
    };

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
    // 本会话此前页面已判定过低功耗：直接进入低功耗（不绑定特效、不再监视）
    var flagged = false;
    try { flagged = sessionStorage.getItem(LOW_KEY) === '1'; } catch (e) { /* 忽略 */ }
    if (flagged && !fxLow) applyLow();

    initSpotlight();
    initReveal();
    initHeroTilt();
    initMonitor();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
