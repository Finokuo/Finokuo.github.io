/* =====================================================
 * Fuo Tools · Cron 表达式生成器（slug: cron）
 * 双向：可视化生成 5 字段 Cron；解析任意表达式给出中文释义；
 * 计算未来若干次执行时间。支持标准 5 字段、含年份 6 字段、
 * Quartz 6 / 7 字段与 @daily 等宏。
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

  function makeInput(placeholder, width) {
    var el = document.createElement('input');
    el.type = 'text';
    el.className = 'tf-input mono';
    el.spellcheck = false;
    if (placeholder) el.placeholder = placeholder;
    if (width) el.style.width = width;
    return el;
  }

  function makeSelect(opts, value) {
    var s = document.createElement('select');
    s.className = 'tf-input';
    s.style.width = 'auto';
    opts.forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0];
      op.textContent = o[1];
      s.appendChild(op);
    });
    if (value != null) s.value = value;
    return s;
  }

  function makeArea(cls, placeholder) {
    var ta = document.createElement('textarea');
    ta.className = 'tf-area' + (cls ? ' ' + cls : '');
    ta.spellcheck = false;
    if (placeholder) ta.placeholder = placeholder;
    return ta;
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

  var toastEl = null;
  function miniToast(text) {
    if (!toastEl) toastEl = document.getElementById('toast');
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.hidden = false;
    clearTimeout(miniToast._t);
    miniToast._t = setTimeout(function () { toastEl.hidden = true; }, 1600);
  }

  /* =====================================================
   * 字段定义
   * ===================================================== */
  var MONTH_NAMES = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
  var DOW_NAMES = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };
  var DOW_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  /* 标准 5 字段 */
  var STD_FIELDS = [
    { key: 'min',  label: '分钟', min: 0, max: 59 },
    { key: 'hour', label: '小时', min: 0, max: 23 },
    { key: 'dom',  label: '日',   min: 1, max: 31 },
    { key: 'mon',  label: '月',   min: 1, max: 12, names: MONTH_NAMES },
    { key: 'dow',  label: '周',   min: 0, max: 7,  names: DOW_NAMES, wrap7: true }
  ];

  /* ---------- 宏 ---------- */
  var MACROS = {
    '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *',
    '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *'
  };

  /* =====================================================
   * 字段解析
   * 返回 { any, set, step, raw, err }
   * ===================================================== */
  function toNum(tok, f) {
    var s = String(tok).trim().toUpperCase();
    if (f.names && f.names[s] != null) return f.names[s];
    if (!/^\d+$/.test(s)) return NaN;
    return parseInt(s, 10);
  }

  function parseField(raw, f) {
    var res = { any: false, set: null, step: 0, raw: raw, err: '' };
    var s = String(raw).trim();
    if (s === '' || s === '*' || s === '?') { res.any = true; return res; }

    var set = {};
    var parts = s.split(',');
    for (var p = 0; p < parts.length; p++) {
      var part = parts[p].trim();
      if (!part) { res.err = '存在空片段'; return res; }

      var step = 1, range = part;
      var slash = part.indexOf('/');
      if (slash !== -1) {
        range = part.slice(0, slash).trim();
        var stepStr = part.slice(slash + 1).trim();
        if (!/^\d+$/.test(stepStr)) { res.err = '步长「' + stepStr + '」不是正整数'; return res; }
        step = parseInt(stepStr, 10);
        if (step < 1) { res.err = '步长必须 ≥ 1'; return res; }
        res.step = step;
      }

      var lo, hi;
      if (range === '*' || range === '') {
        lo = f.min; hi = f.max;
      } else {
        var dash = range.indexOf('-');
        if (dash !== -1) {
          lo = toNum(range.slice(0, dash), f);
          hi = toNum(range.slice(dash + 1), f);
          if (isNaN(lo) || isNaN(hi)) { res.err = '区间「' + range + '」含非法值'; return res; }
        } else {
          lo = toNum(range, f);
          if (isNaN(lo)) { res.err = '「' + range + '」不是合法值'; return res; }
          hi = slash !== -1 ? f.max : lo;   /* 5/10 表示从 5 起每 10 */
        }
      }

      if (f.wrap7 && lo === 7 && hi === 7) { lo = hi = 0; }   /* 周日 7 → 0 */
      if (lo < f.min || hi > f.max || lo > hi) {
        res.err = '「' + part + '」超出范围（' + f.min + '-' + f.max + '）';
        return res;
      }
      for (var v = lo; v <= hi; v += step) {
        set[f.wrap7 && v === 7 ? 0 : v] = true;
      }
    }
    res.set = set;
    return res;
  }

  function inSet(field, v) {
    if (field.any) return true;
    return field.set && field.set[v] === true;
  }

  /* =====================================================
   * 表达式解析：识别字段数并推断布局
   * ===================================================== */
  var LAYOUTS = {
    std5:   { label: '标准 5 字段（分 时 日 月 周）', order: ['min', 'hour', 'dom', 'mon', 'dow'] },
    year6:  { label: '含年份 6 字段（分 时 日 月 周 年）', order: ['min', 'hour', 'dom', 'mon', 'dow', 'year'] },
    quartz6:{ label: 'Quartz 6 字段（秒 分 时 日 月 周）', order: ['sec', 'min', 'hour', 'dom', 'mon', 'dow'] },
    quartz7:{ label: 'Quartz 7 字段（秒 分 时 日 月 周 年）', order: ['sec', 'min', 'hour', 'dom', 'mon', 'dow', 'year'] }
  };

  var FIELD_DEF = {
    sec:  { key: 'sec',  label: '秒',  min: 0, max: 59 },
    min:  { key: 'min',  label: '分钟', min: 0, max: 59 },
    hour: { key: 'hour', label: '小时', min: 0, max: 23 },
    dom:  { key: 'dom',  label: '日',  min: 1, max: 31 },
    mon:  { key: 'mon',  label: '月',  min: 1, max: 12, names: MONTH_NAMES },
    dow:  { key: 'dow',  label: '周',  min: 0, max: 7, names: DOW_NAMES, wrap7: true },
    year: { key: 'year', label: '年',  min: 1970, max: 2199 }
  };

  function detectLayout(parts) {
    if (parts.length === 5) return 'std5';
    if (parts.length === 7) return 'quartz7';
    if (parts.length === 6) {
      var last = parts[5].trim();
      /* 末位像年份（4 位数或 > 59）→ 分 时 日 月 周 年；否则 Quartz（秒在前） */
      var nums = last.match(/\d+/g) || [];
      var looksYear = false;
      for (var i = 0; i < nums.length; i++) {
        if (parseInt(nums[i], 10) > 59) { looksYear = true; break; }
      }
      return looksYear ? 'year6' : 'quartz6';
    }
    return '';
  }

  function parseExpr(expr, forcedLayout) {
    var src = String(expr).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    var res = { ok: false, err: '', src: src, layout: '', fields: {}, order: [], macro: '' };
    if (!src) { res.err = '请输入 Cron 表达式'; return res; }

    var lower = src.toLowerCase();
    if (MACROS[lower]) {
      res.macro = lower;
      src = MACROS[lower];
    }

    var parts = src.split(' ');
    if (parts.length < 5 || parts.length > 7) {
      res.err = '字段数不对：应为 5、6 或 7 个字段，当前 ' + parts.length + ' 个';
      return res;
    }

    var layout = forcedLayout && LAYOUTS[forcedLayout] && LAYOUTS[forcedLayout].order.length === parts.length
      ? forcedLayout
      : detectLayout(parts);
    if (!layout) { res.err = '无法识别字段布局'; return res; }

    var order = LAYOUTS[layout].order;
    for (var i = 0; i < order.length; i++) {
      var def = FIELD_DEF[order[i]];
      var f = parseField(parts[i], def);
      if (f.err) { res.err = def.label + '字段：' + f.err; return res; }
      /* Quartz 里日/周常用 ? 互斥，此处已按「任意」处理 */
      res.fields[order[i]] = f;
    }
    res.layout = layout;
    res.order = order;
    res.parts = parts;
    res.ok = true;
    return res;
  }

  /* =====================================================
   * 中文释义
   * ===================================================== */
  function sortedKeys(set) {
    if (!set) return [];
    return Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
  }

  function listCn(arr, fmt) {
    return arr.map(fmt).join('、');
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* 连续区间压缩：1,2,3,4,5 → "1 至 5"；非连续则逐项列举 */
  function contText(keys, fmt) {
    if (keys.length > 2) {
      var cont = true;
      for (var i = 1; i < keys.length; i++) {
        if (keys[i] !== keys[i - 1] + 1) { cont = false; break; }
      }
      if (cont) return fmt(keys[0]) + '至' + fmt(keys[keys.length - 1]);
    }
    return listCn(keys, fmt);
  }

  function describe(parsed) {
    var F = parsed.fields;
    var parts = [];

    var min = F.min, hour = F.hour, dom = F.dom, mon = F.mon, dow = F.dow;

    /* 月份 */
    if (!mon.any) {
      parts.push('每年 ' + contText(sortedKeys(mon.set), function (v) { return v + ' 月'; }));
    }

    /* 日期 / 星期（日与周同时限定时为「或」关系） */
    var domAny = dom.any, dowAny = dow.any;
    var domText = contText(sortedKeys(dom.set), function (v) { return v + ' 日'; });
    var dowText = contText(sortedKeys(dow.set), function (v) { return DOW_CN[v]; });
    if (!domAny && !dowAny) {
      parts.push('每月 ' + domText + ' 或每' + dowText);
    } else if (!domAny) {
      parts.push('每月 ' + domText);
    } else if (!dowAny) {
      parts.push('每' + dowText);
    } else {
      parts.push('每天');
    }

    /* 时间 */
    var minKeys = min.any ? null : sortedKeys(min.set);
    var hourKeys = hour.any ? null : sortedKeys(hour.set);
    var timeText;

    if (hourKeys && minKeys) {
      if (minKeys.length === 1 && hourKeys.length === 1) {
        timeText = pad2(hourKeys[0]) + ':' + pad2(minKeys[0]);
      } else if (minKeys.length === 1) {
        timeText = listCn(hourKeys, function (v) { return pad2(v) + ':' + pad2(minKeys[0]); });
      } else if (hourKeys.length === 1) {
        timeText = pad2(hourKeys[0]) + ' 点的 ' + listCn(minKeys, function (v) { return v + ' 分'; });
      } else {
        timeText = listCn(hourKeys, function (v) { return v + ' 点'; }) + ' 的 ' +
                   listCn(minKeys, function (v) { return v + ' 分'; });
      }
    } else if (hourKeys) {
      timeText = listCn(hourKeys, function (v) { return v + ' 点'; }) + '整点（每分钟）';
    } else if (minKeys) {
      var stepForm = min.raw.match(/^(\d+)\/(\d+)$/);     /* 5/10：从 5 分起每 10 分 */
      var starForm = min.raw.match(/^\*\/(\d+)$/);         /* 星号加斜杠加数字：每 N 分 */
      if (stepForm) {
        timeText = '从 ' + stepForm[1] + ' 分起每隔 ' + stepForm[2] + ' 分钟';
      } else if (starForm) {
        timeText = '每隔 ' + starForm[1] + ' 分钟';
      } else if (minKeys.length === 1) {
        timeText = '每小时的 ' + minKeys[0] + ' 分';
      } else {
        timeText = '每小时的 ' + listCn(minKeys, function (v) { return v + ' 分'; });
      }
    } else {
      timeText = '每分钟';
    }

    /* 秒（Quartz）：并入时间描述，不额外加逗号 */
    if (F.sec && !F.sec.any) {
      var secKeys = sortedKeys(F.sec.set);
      timeText += '（第 ' + contText(secKeys, function (v) { return v + ' 秒'; }) + '）';
    }
    parts.push(timeText);

    /* 年份 */
    if (F.year && !F.year.any) {
      parts.push('仅限 ' + contText(sortedKeys(F.year.set), function (v) { return String(v); }) + ' 年');
    }

    return parts.join('，') + '执行';
  }

  /* =====================================================
   * 未来执行时间
   * ===================================================== */
  function matchDay(F, d) {
    var domOk = inSet(F.dom, d.getDate());
    var dowOk = inSet(F.dow, d.getDay());
    if (F.dom.any && F.dow.any) return true;
    if (F.dom.any) return dowOk;
    if (F.dow.any) return domOk;
    return domOk || dowOk;    /* 两者都限定 → 或 */
  }

  function nextRuns(parsed, count, from) {
    var F = parsed.fields;
    var hasSec = !!F.sec;
    var unit = hasSec ? 1000 : 60000;
    var t = new Date(from.getTime());
    if (hasSec) { t.setMilliseconds(0); t = new Date(t.getTime() + 1000); }
    else { t.setSeconds(0, 0); t = new Date(t.getTime() + 60000); }

    var out = [], guard = 0, MAX = 400000;
    while (out.length < count && guard++ < MAX) {
      if (F.year && !inSet(F.year, t.getFullYear())) {
        t = new Date(t.getFullYear() + 1, 0, 1, 0, 0, 0, 0);
        if (t.getFullYear() > 2200) break;
        continue;
      }
      if (!inSet(F.mon, t.getMonth() + 1)) {
        t = new Date(t.getFullYear(), t.getMonth() + 1, 1, 0, 0, 0, 0);
        continue;
      }
      if (!matchDay(F, t)) {
        t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 0, 0, 0, 0);
        continue;
      }
      if (!inSet(F.hour, t.getHours())) {
        t = new Date(t.getFullYear(), t.getMonth(), t.getDate(), t.getHours() + 1, 0, 0, 0);
        continue;
      }
      if (!inSet(F.min, t.getMinutes())) {
        t = new Date(t.getFullYear(), t.getMonth(), t.getDate(), t.getHours(), t.getMinutes() + 1, 0, 0);
        continue;
      }
      if (hasSec && !inSet(F.sec, t.getSeconds())) {
        t = new Date(t.getTime() + 1000);
        continue;
      }
      out.push(new Date(t.getTime()));
      t = new Date(t.getTime() + unit);
    }
    return { list: out, truncated: out.length < count };
  }

  function fmtTime(d, withSec) {
    var s = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' +
            pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (withSec) s += ':' + pad2(d.getSeconds());
    return s + '  ' + DOW_CN[d.getDay()];
  }

  /* =====================================================
   * 生成器：五个字段的「模式 + 参数」
   * ===================================================== */
  var MODES = [['every', '每'], ['list', '指定'], ['range', '区间'], ['step', '步长']];
  var MODE_HINT = {
    every: '不填',
    list:  '逗号分隔，如 0,30',
    range: '如 9-18',
    step:  '如 5（生成 */5）'
  };

  function buildFieldUI(f) {
    var modeSel = makeSelect(MODES, 'every');
    var valIn = makeInput(MODE_HINT.every, '160px');
    valIn.disabled = true;
    var hint = h('span', 'mono');
    hint.style.cssText = 'font-size:12px;color:var(--text-3);min-width:64px';
    hint.textContent = '*';

    function current() {
      var m = modeSel.value, v = valIn.value.replace(/\s+/g, '');
      if (m === 'every') return '*';
      if (m === 'list') return v || '*';
      if (m === 'range') return v || '*';
      return (v ? '*/' + v : '*');
    }

    function sync() {
      var m = modeSel.value;
      valIn.disabled = m === 'every';
      valIn.placeholder = MODE_HINT[m];
      hint.textContent = current();
    }
    modeSel.addEventListener('change', sync);
    valIn.addEventListener('input', sync);

    var row = h('div');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center';
    row.appendChild(h('span', 'tf-label mono', f.label));
    row.appendChild(modeSel);
    row.appendChild(valIn);
    row.appendChild(hint);
    row.style.cssText += ';padding:6px 0;border-bottom:1px solid var(--border-1)';

    return { row: row, current: current, sync: sync, mode: modeSel, val: valIn };
  }

  /* ---------- 常用预设 ---------- */
  var PRESETS = [
    ['每分钟', '0 * * * *'],
    ['每 5 分钟', '*/5 * * * *'],
    ['每 15 分钟', '*/15 * * * *'],
    ['每小时', '0 * * * *'],
    ['每天 9:00', '0 9 * * *'],
    ['每天 0:00', '0 0 * * *'],
    ['工作日 9:00', '0 9 * * 1-5'],
    ['每周一 9:00', '0 9 * * 1'],
    ['每月 1 号 0:00', '0 0 1 * *'],
    ['每季度首日', '0 0 1 1,4,7,10 *']
  ];

  /* =====================================================
   * 工具界面
   * ===================================================== */
  function render(body) {
    var tab = 'build';

    /* ---------- 标签 ---------- */
    var tabs = h('div', 'tc-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', '模式');
    var tabBtns = {};
    [['build', '生成'], ['parse', '解析 / 执行时间']].forEach(function (t) {
      var b = h('button', null, t[1]);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', t[0] === tab ? 'true' : 'false');
      b.addEventListener('click', function () { setTab(t[0]); });
      tabs.appendChild(b);
      tabBtns[t[0]] = b;
    });

    /* ================= 生成面板 ================= */
    var buildPane = h('div');
    var fuis = STD_FIELDS.map(buildFieldUI);
    var fieldBox = h('div');
    fuis.forEach(function (f) { fieldBox.appendChild(f.row); });
    buildPane.appendChild(fieldBox);

    var presetWrap = h('div');
    presetWrap.appendChild(h('span', 'tf-label mono', '常用预设'));
    var presetRow = h('div');
    presetRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px';
    PRESETS.forEach(function (p) {
      var b = makeBtn(p[0]);
      b.addEventListener('click', function () { setExpr(p[1]); miniToast('已填入：' + p[1]); });
      presetRow.appendChild(b);
    });
    presetWrap.appendChild(presetRow);
    presetWrap.style.marginTop = '12px';
    buildPane.appendChild(presetWrap);

    var genOut = h('pre', 'tf-out mono');
    var genMsg = h('p', 'tf-msg');
    var copyGenBtn = makeBtn('复制表达式');
    var goParseBtn = makeBtn('查看执行时间', true);
    buildPane.appendChild(btnRow(copyGenBtn, goParseBtn));
    buildPane.appendChild(genOut);
    buildPane.appendChild(genMsg);

    /* ================= 解析面板 ================= */
    var parsePane = h('div');
    var exprIn = makeInput('0 9 * * 1-5', '260px');
    var layoutSel = makeSelect([
      ['auto', '自动识别'], ['std5', '标准 5 字段'], ['year6', '含年份 6 字段'],
      ['quartz6', 'Quartz 6 字段'], ['quartz7', 'Quartz 7 字段']
    ], 'auto');
    var countSel = makeSelect([['5', '未来 5 次'], ['10', '未来 10 次'], ['20', '未来 20 次']], '5');
    var parseOptRow = h('div');
    parseOptRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px 18px;align-items:flex-end';
    parseOptRow.appendChild(fieldRow('表达式', exprIn));
    parseOptRow.appendChild(fieldRow('字段布局', layoutSel));
    parseOptRow.appendChild(fieldRow('执行时间', countSel));
    parsePane.appendChild(parseOptRow);

    var macroRow = h('div');
    macroRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px';
    Object.keys(MACROS).forEach(function (m) {
      var b = makeBtn(m);
      b.addEventListener('click', function () { exprIn.value = m; regenParse(); });
      macroRow.appendChild(b);
    });
    parsePane.appendChild(h('span', 'tf-label mono', '宏'));
    parsePane.appendChild(macroRow);

    var parseOut = h('pre', 'tf-out mono');
    var parseMsg = h('p', 'tf-msg');
    var parseErr = h('p', 'tf-msg is-err');
    var runsWrap = h('div', 'tc-table-wrap');
    var runsTable = h('table', 'tc-table');
    runsWrap.appendChild(runsTable);
    runsWrap.hidden = true;
    var parseBtn = makeBtn("解析", true);
    parsePane.appendChild(btnRow(parseBtn));
    parsePane.appendChild(parseOut);
    parsePane.appendChild(parseMsg);
    parsePane.appendChild(parseErr);
    parsePane.appendChild(runsWrap);

    /* ---------- 生成逻辑 ---------- */
    function currentExpr() {
      return fuis.map(function (f) { return f.current(); }).join(' ');
    }

    function regenBuild() {
      var e = currentExpr();
      genOut.textContent = e;
      var p = parseExpr(e, 'std5');
      genMsg.textContent = p.ok ? describe(p) : ('表达式不合法：' + p.err);
      genMsg.className = p.ok ? 'tf-msg' : 'tf-msg is-err';
    }

    /* 把一个 5 字段表达式回填到生成器（解析失败时原样留在输出里） */
    function setExpr(e) {
      var parts = e.split(/\s+/);
      if (parts.length !== 5) { miniToast('仅支持 5 字段表达式回填'); return; }
      for (var i = 0; i < 5; i++) {
        var f = fuis[i], raw = parts[i];
        f.mode.value = 'every';
        f.val.value = '';
        if (raw === '*' || raw === '?') { /* 保持 every */ }
        else if (raw.indexOf('/') !== -1) {
          f.mode.value = 'step';
          f.val.value = raw.slice(raw.indexOf('/') + 1);
        } else if (raw.indexOf('-') !== -1 && raw.indexOf(',') === -1) {
          f.mode.value = 'range';
          f.val.value = raw;
        } else {
          f.mode.value = 'list';
          f.val.value = raw;
        }
        f.sync();
      }
      regenBuild();
    }

    /* ---------- 解析逻辑 ---------- */
    function regenParse() {
      parseOut.textContent = '';
      parseMsg.textContent = '';
      parseErr.textContent = '';
      runsWrap.hidden = true;
      while (runsTable.firstChild) runsTable.removeChild(runsTable.firstChild);

      var forced = layoutSel.value === 'auto' ? '' : layoutSel.value;
      var p = parseExpr(exprIn.value, forced);
      if (!p.ok) { parseErr.textContent = p.err; return; }

      parseOut.textContent = describe(p);
      var layoutLabel = LAYOUTS[p.layout].label + (p.macro ? '（由 ' + p.macro + ' 展开）' : '');
      var detail = p.order.map(function (k) {
        var f = p.fields[k];
        return FIELD_DEF[k].label + '=' + (f.any ? '每' : sortedKeys(f.set).join(','));
      }).join('  ');
      parseMsg.textContent = layoutLabel + ' ｜ ' + detail;

      /* 执行时间 */
      var n = parseInt(countSel.value, 10) || 5;
      var r = nextRuns(p, n, new Date());
      if (!r.list.length) {
        parseErr.textContent = '在可预见的范围内没有匹配的执行时间（请检查年份或字段取值）。';
        return;
      }
      var thead = h('thead');
      var hr = h('tr');
      hr.appendChild(h('th', null, '#'));
      hr.appendChild(h('th', null, '执行时间'));
      thead.appendChild(hr);
      runsTable.appendChild(thead);
      var tbody = h('tbody');
      r.list.forEach(function (d, i) {
        var tr = h('tr');
        tr.appendChild(h('td', 'mono', String(i + 1)));
        tr.appendChild(h('td', 'mono', fmtTime(d, !!p.fields.sec)));
        tbody.appendChild(tr);
      });
      runsTable.appendChild(tbody);
      runsWrap.hidden = false;
      if (r.truncated) parseMsg.textContent += ' ｜ 仅算出 ' + r.list.length + ' 次（超出可扫描范围）';
    }

    /* ---------- 事件 ---------- */
    fuis.forEach(function (f) {
      f.mode.addEventListener('change', regenBuild);
      f.val.addEventListener('input', regenBuild);
    });
    copyGenBtn.addEventListener('click', function () {
      copyText(genOut.textContent, function (good) {
        miniToast(good ? '已复制：' + genOut.textContent : '复制失败，请手动选择');
      });
    });
    goParseBtn.addEventListener('click', function () {
      exprIn.value = genOut.textContent;
      layoutSel.value = 'auto';
      setTab('parse');
    });
    exprIn.addEventListener('input', regenParse);
    layoutSel.addEventListener('change', regenParse);
    countSel.addEventListener('change', regenParse);
    parseBtn.addEventListener("click", regenParse);

    function setTab(id) {
      tab = id;
      for (var k in tabBtns) {
        if (Object.prototype.hasOwnProperty.call(tabBtns, k)) {
          tabBtns[k].setAttribute('aria-selected', k === id ? 'true' : 'false');
        }
      }
      buildPane.style.display = id === 'build' ? '' : 'none';
      parsePane.style.display = id === 'parse' ? '' : 'none';
      if (id === 'parse') regenParse(); else regenBuild();
    }

    body.appendChild(tabs);
    body.appendChild(buildPane);
    body.appendChild(parsePane);

    exprIn.value = '0 9 * * 1-5';
    setTab('build');
  }

  /* ---------- 登记 ---------- */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.cron = {
    name: 'Cron 表达式生成器',
    tone: 'tone-amber',
    desc: '可视化生成 Cron 表达式，反向解析含义并计算未来执行时间',
    svg: '<circle cx="12" cy="12.5" r="8" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 8v4.6l3 1.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="M9.5 2.5h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
    render: render
  };
})();
