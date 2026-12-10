/* =====================================================
 * Fuo Tools · 色彩对比度检查（slug: contrast）
 * WCAG 2.1 相对亮度与对比度计算 → AA / AAA 四档判定 + 实时预览。
 * 纯浏览器本地计算：无网络请求、无依赖、无 eval。
 * ===================================================== */
(function () {
  'use strict';

  /* ---------- 基础小工具 ---------- */
  function h(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function makeBtn(text, primary) {
    var b = h('button', 'tbtn' + (primary ? ' is-primary' : ''), text);
    b.type = 'button';
    return b;
  }

  function btnRow() {
    var r = h('div', 'tbtn-row');
    for (var i = 0; i < arguments.length; i++) r.appendChild(arguments[i]);
    return r;
  }

  function fieldRow(labelText, inputEl) {
    var wrap = h('label', 'tf');
    wrap.appendChild(h('span', 'tf-label mono', labelText));
    wrap.appendChild(inputEl);
    return wrap;
  }

  function makeInput(placeholder, value) {
    var i = document.createElement('input');
    i.type = 'text';
    i.className = 'tf-input';
    i.spellcheck = false;
    if (placeholder) i.placeholder = placeholder;
    if (value != null) i.value = value;
    return i;
  }

  function copyText(text, done) {
    function ok() { done && done(true); }
    function fail() { done && done(false); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, function () { legacy(); });
    } else legacy();
    function legacy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
        document.body.appendChild(ta);
        ta.select();
        var good = document.execCommand('copy');
        document.body.removeChild(ta);
        good ? ok() : fail();
      } catch (e) { fail(); }
    }
  }

  /* ---------- 颜色解析 ---------- */
  var NAMED = {
    black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000',
    blue: '#0000ff', gray: '#808080', grey: '#808080', silver: '#c0c0c0',
    yellow: '#ffff00', orange: '#ffa500', purple: '#800080', navy: '#000080',
    teal: '#008080', maroon: '#800000', lime: '#00ff00', aqua: '#00ffff',
    fuchsia: '#ff00ff', olive: '#808000'
  };

  function clamp255(n) { return n < 0 ? 0 : n > 255 ? 255 : Math.round(n); }

  /* 支持 #RGB / #RGBA / #RRGGBB / #RRGGBBAA / rgb() / rgba() / 常见颜色名 */
  function parseColor(str) {
    if (str == null) return null;
    var s = String(str).trim().toLowerCase();
    if (!s) return null;
    if (NAMED[s]) s = NAMED[s];

    if (s.charAt(0) === '#') {
      var hex = s.slice(1);
      if (/^[0-9a-f]{3}$/.test(hex)) {
        return {
          r: parseInt(hex.charAt(0) + hex.charAt(0), 16),
          g: parseInt(hex.charAt(1) + hex.charAt(1), 16),
          b: parseInt(hex.charAt(2) + hex.charAt(2), 16)
        };
      }
      if (/^[0-9a-f]{4}$/.test(hex)) {
        return {
          r: parseInt(hex.charAt(0) + hex.charAt(0), 16),
          g: parseInt(hex.charAt(1) + hex.charAt(1), 16),
          b: parseInt(hex.charAt(2) + hex.charAt(2), 16)
        };
      }
      if (/^[0-9a-f]{6}$/.test(hex)) {
        return {
          r: parseInt(hex.substr(0, 2), 16),
          g: parseInt(hex.substr(2, 2), 16),
          b: parseInt(hex.substr(4, 2), 16)
        };
      }
      if (/^[0-9a-f]{8}$/.test(hex)) {
        return {
          r: parseInt(hex.substr(0, 2), 16),
          g: parseInt(hex.substr(2, 2), 16),
          b: parseInt(hex.substr(4, 2), 16)
        };
      }
      return null;
    }

    var m = s.match(/^rgba?\(\s*([^)]+)\s*\)$/);
    if (m) {
      var parts = m[1].split(/[\s,/]+/).filter(function (x) { return x !== ''; });
      if (parts.length < 3) return null;
      function ch(v, pctBase) {
        if (/%$/.test(v)) return clamp255(parseFloat(v) / 100 * (pctBase || 255));
        return clamp255(parseFloat(v));
      }
      var r = ch(parts[0]), g = ch(parts[1]), b = ch(parts[2]);
      if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
      return { r: r, g: g, b: b };
    }
    return null;
  }

  function toHex(c) {
    function hx(n) { var s = n.toString(16); return s.length < 2 ? '0' + s : s; }
    return '#' + hx(c.r) + hx(c.g) + hx(c.b);
  }

  /* ---------- WCAG 2.1 相对亮度与对比度 ---------- */
  function channelLuminance(v) {
    var s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }

  function relativeLuminance(c) {
    return 0.2126 * channelLuminance(c.r) +
           0.7152 * channelLuminance(c.g) +
           0.0722 * channelLuminance(c.b);
  }

  function contrastRatio(a, b) {
    var la = relativeLuminance(a);
    var lb = relativeLuminance(b);
    var hi = Math.max(la, lb);
    var lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  /* 四档判定 */
  var LEVELS = [
    { key: 'bodyAA',  label: '正文 AA',  need: 4.5, desc: '常规字号正文' },
    { key: 'bodyAAA', label: '正文 AAA', need: 7,   desc: '常规字号正文' },
    { key: 'largeAA', label: '大字号 AA', need: 3,   desc: '≥18pt 或 ≥14pt 粗体' },
    { key: 'largeAAA', label: '大字号 AAA', need: 4.5, desc: '≥18pt 或 ≥14pt 粗体' }
  ];

  function evaluate(ratio) {
    return LEVELS.map(function (lv) {
      return { key: lv.key, label: lv.label, need: lv.need, desc: lv.desc, pass: ratio >= lv.need };
    });
  }

  /* 调整建议：给出达标所需的最小变化方向 */
  function advise(fg, bg, need) {
    var ratio = contrastRatio(fg, bg);
    if (ratio >= need) return null;
    var lf = relativeLuminance(fg);
    var lb = relativeLuminance(bg);
    var hi = Math.max(lf, lb), lo = Math.min(lf, lb);
    /* 要达标：把较暗一侧压暗到 targetLo，或把较亮一侧提亮到 targetHi */
    var targetLo = (hi + 0.05) / need - 0.05;
    var targetHi = need * (lo + 0.05) - 0.05;
    var darkSide = lo === lf ? '前景' : '背景';

    if (targetLo <= 0 && targetHi > 1) {
      return { dir: 'none', text: '当前配色无论压暗还是提亮都无法达到 ' + need + ':1，请更换颜色' };
    }
    if (targetLo > 0) {
      return {
        dir: lo === lf ? 'fg' : 'bg',
        text: '压暗' + darkSide + '：把' + darkSide + '相对亮度从 ' + lo.toFixed(4) +
              ' 降到 ' + targetLo.toFixed(4) + ' 以下'
      };
    }
    return {
      dir: lo === lf ? 'bg' : 'fg',
      text: darkSide + '已接近纯黑，只能提亮另一侧：把相对亮度从 ' + hi.toFixed(4) +
            ' 提到 ' + targetHi.toFixed(4) + ' 以上'
    };
  }

  /* ---------- 预设配色 ---------- */
  var PRESETS = [
    { name: 'Teal on Dark', fg: '#2dd4bf', bg: '#07080a' },
    { name: '朱红 on 米白', fg: '#c22920', bg: '#faf9f6' },
    { name: '白 on Teal', fg: '#ffffff', bg: '#0d9488' },
    { name: '灰 on 白（不达标）', fg: '#9ca3af', bg: '#ffffff' },
    { name: '黑 on 白', fg: '#000000', bg: '#ffffff' },
    { name: '白 on 黑', fg: '#ffffff', bg: '#000000' }
  ];

  /* ---------- 界面 ---------- */
  function render(body) {
    var fgIn = makeInput('#RRGGBB / rgb(r, g, b)', '#2dd4bf');
    var bgIn = makeInput('#RRGGBB / rgb(r, g, b)', '#07080a');
    fgIn.style.fontFamily = 'var(--mono, ui-monospace, monospace)';
    bgIn.style.fontFamily = 'var(--mono, ui-monospace, monospace)';

    function makePicker(value) {
      var p = document.createElement('input');
      p.type = 'color';
      p.value = value;
      p.style.cssText = 'width:44px;height:34px;padding:0;border:1px solid var(--line, rgba(128,128,128,.3));border-radius:8px;background:none;cursor:pointer';
      return p;
    }
    var fgPick = makePicker('#2dd4bf');
    var bgPick = makePicker('#07080a');

    var msg = h('p', 'tf-msg');
    var ratioBox = h('div');
    ratioBox.style.cssText = 'display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;padding:6px 0';
    var ratioNum = h('span', 'mono');
    ratioNum.style.cssText = 'font-size:34px;font-weight:700;letter-spacing:-0.02em';
    var ratioLabel = h('span', null, '对比度');
    ratioLabel.style.cssText = 'font-size:13px;color:var(--text-dim, #888)';
    ratioBox.appendChild(ratioNum);
    ratioBox.appendChild(ratioLabel);

    var levelBox = h('div');
    levelBox.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px';

    var preview = h('div');
    preview.style.cssText = 'border-radius:10px;padding:18px 20px;border:1px solid var(--line, rgba(128,128,128,.25));margin-top:4px';

    var adviceLine = h('p', 'tf-msg');
    var hexLine = h('p', 'tf-msg mono');

    var presetRow = h('div');
    presetRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px';

    function regen() {
      msg.textContent = '';
      msg.className = 'tf-msg';
      adviceLine.textContent = '';
      hexLine.textContent = '';
      levelBox.textContent = '';
      preview.textContent = '';

      var fg = parseColor(fgIn.value);
      var bg = parseColor(bgIn.value);
      if (!fg) {
        msg.textContent = '前景色无法解析：' + fgIn.value;
        msg.className = 'tf-msg is-err';
        ratioNum.textContent = '—';
        return;
      }
      if (!bg) {
        msg.textContent = '背景色无法解析：' + bgIn.value;
        msg.className = 'tf-msg is-err';
        ratioNum.textContent = '—';
        return;
      }

      var ratio = contrastRatio(fg, bg);
      ratioNum.textContent = ratio.toFixed(2) + ':1';
      hexLine.textContent = '前景 ' + toHex(fg) + ' · 背景 ' + toHex(bg) +
        ' · 相对亮度 ' + relativeLuminance(fg).toFixed(4) + ' / ' + relativeLuminance(bg).toFixed(4);

      /* 取色器同步 */
      fgPick.value = toHex(fg);
      bgPick.value = toHex(bg);

      evaluate(ratio).forEach(function (lv) {
        var card = h('div');
        card.style.cssText = 'border:1px solid var(--line, rgba(128,128,128,.25));border-radius:10px;padding:10px 12px';
        var top = h('div');
        top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px';
        top.appendChild(h('b', null, lv.label));
        var badge = h('span', 'mono', lv.pass ? '通过' : '未通过');
        badge.style.cssText = 'font-size:11px;padding:2px 8px;border-radius:999px;border:1px solid ' +
          (lv.pass ? 'var(--ok, #22c55e)' : 'var(--danger, #ef4444)') + ';color:' +
          (lv.pass ? 'var(--ok, #22c55e)' : 'var(--danger, #ef4444)');
        top.appendChild(badge);
        card.appendChild(top);
        var sub = h('div', 'mono', '需 ≥ ' + lv.need + ':1 · ' + lv.desc);
        sub.style.cssText = 'font-size:11.5px;margin-top:6px;color:var(--text-dim, #888)';
        card.appendChild(sub);
        levelBox.appendChild(card);
      });

      /* 预览 */
      preview.style.background = toHex(bg);
      preview.style.color = toHex(fg);
      var big = h('p', null, '大字号样例 Aa 123');
      big.style.cssText = 'font-size:24px;font-weight:700;margin:0 0 8px';
      preview.appendChild(big);
      var mid = h('p', null, '粗体小号 18.66px 样例文字');
      mid.style.cssText = 'font-size:18.66px;font-weight:700;margin:0 0 8px';
      preview.appendChild(mid);
      var normal = h('p', null, '常规正文样例：对比度决定了文字在背景上是否清晰可读。WCAG 2.1 要求常规正文至少达到 4.5:1，大字号至少 3:1。');
      normal.style.cssText = 'font-size:14px;line-height:1.7;margin:0';
      preview.appendChild(normal);

      /* 建议：取未达标的最高一档 */
      var failed = evaluate(ratio).filter(function (l) { return !l.pass; });
      if (failed.length) {
        var hardest = failed[0];
        var adv = advise(fg, bg, hardest.need);
        if (adv) {
          adviceLine.textContent = '「' + hardest.label + '」未达标（需 ' + hardest.need + ':1）— ' + adv.text;
          adviceLine.className = 'tf-msg is-err';
        }
      } else {
        adviceLine.textContent = '四档标准全部通过';
        adviceLine.className = 'tf-msg is-ok';
      }
    }

    /* 预设 */
    PRESETS.forEach(function (p) {
      var b = makeBtn(p.name, false);
      b.addEventListener('click', function () {
        fgIn.value = p.fg;
        bgIn.value = p.bg;
        regen();
      });
      presetRow.appendChild(b);
    });

    var swapBtn = makeBtn('交换前景 / 背景', false);
    var copyBtn = makeBtn('复制结果', true);
    var clearBtn = makeBtn('清空', false);

    swapBtn.addEventListener('click', function () {
      var t = fgIn.value;
      fgIn.value = bgIn.value;
      bgIn.value = t;
      regen();
    });
    copyBtn.addEventListener('click', function () {
      var text = '前景 ' + toHex(parseColor(fgIn.value) || { r: 0, g: 0, b: 0 }) +
        ' / 背景 ' + toHex(parseColor(bgIn.value) || { r: 0, g: 0, b: 0 }) +
        ' → ' + ratioNum.textContent;
      copyText(text, function (ok) {
        msg.textContent = ok ? '已复制：' + text : '复制失败';
        msg.className = ok ? 'tf-msg is-ok' : 'tf-msg is-err';
      });
    });
    clearBtn.addEventListener('click', function () {
      fgIn.value = '';
      bgIn.value = '';
      regen();
    });

    [fgIn, bgIn].forEach(function (el) { el.addEventListener('input', regen); });
    fgPick.addEventListener('input', function () { fgIn.value = fgPick.value; regen(); });
    bgPick.addEventListener('input', function () { bgIn.value = bgPick.value; regen(); });

    /* ---------- 组装 ---------- */
    function colorField(label, input, picker) {
      var wrap = h('div', 'tf');
      wrap.appendChild(h('span', 'tf-label mono', label));
      var row = h('div');
      row.style.cssText = 'display:flex;gap:8px;align-items:center';
      input.style.flex = '1';
      row.appendChild(input);
      row.appendChild(picker);
      wrap.appendChild(row);
      return wrap;
    }

    var presetWrap = h('div', 'tf');
    presetWrap.appendChild(h('span', 'tf-label mono', '预设'));
    presetWrap.appendChild(presetRow);

    body.appendChild(colorField('前景色', fgIn, fgPick));
    body.appendChild(colorField('背景色', bgIn, bgPick));
    body.appendChild(presetWrap);
    body.appendChild(btnRow(swapBtn, copyBtn, clearBtn));
    body.appendChild(ratioBox);
    body.appendChild(hexLine);
    body.appendChild(levelBox);
    body.appendChild(adviceLine);
    body.appendChild(preview);
    body.appendChild(msg);

    regen();
  }

  /* ---------- 登记 ---------- */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.contrast = {
    name: '色彩对比度检查',
    tone: 'tone-amber',
    desc: 'WCAG 2.1 对比度计算与 AA / AAA 达标判定，附实时预览',
    svg: '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 3.5v17" stroke="currentColor" stroke-width="1.8"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor"/>',
    render: render
  };
})();
