/* =====================================================
 * Fuo Tools · 文本清洗（slug: textclean）
 * 按行去重 / 排序 / 去空行 / 去首尾空白 / 统一换行符 /
 * 批量增删前后缀 / 加行号 / 大小写转换。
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

  function makeArea(placeholder) {
    var ta = document.createElement('textarea');
    ta.className = 'tf-area';
    ta.spellcheck = false;
    if (placeholder) ta.placeholder = placeholder;
    return ta;
  }

  function makeSelect(options, value) {
    var s = document.createElement('select');
    s.className = 'tf-input';
    options.forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0];
      op.textContent = o[1];
      if (o[0] === value) op.selected = true;
      s.appendChild(op);
    });
    return s;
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

  function downloadText(name, text) {
    var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ---------- 排序比较器 ---------- */
  var collator = null;
  function getCollator() {
    if (!collator && typeof Intl !== 'undefined' && Intl.Collator) {
      try { collator = new Intl.Collator(undefined, { numeric: false, sensitivity: 'variant' }); } catch (e) { collator = null; }
    }
    return collator;
  }

  var SORTS = {
    none: null,
    asc: function (a, b) {
      var c = getCollator();
      return c ? c.compare(a, b) : (a < b ? -1 : a > b ? 1 : 0);
    },
    desc: function (a, b) {
      var c = getCollator();
      return c ? c.compare(b, a) : (b < a ? -1 : b > a ? 1 : 0);
    },
    numAsc: function (a, b) {
      var na = parseFloat(a.replace(/[^\d.\-]/g, ''));
      var nb = parseFloat(b.replace(/[^\d.\-]/g, ''));
      if (isNaN(na) && isNaN(nb)) return a < b ? -1 : a > b ? 1 : 0;
      if (isNaN(na)) return 1;
      if (isNaN(nb)) return -1;
      return na - nb;
    },
    numDesc: function (a, b) {
      var na = parseFloat(a.replace(/[^\d.\-]/g, ''));
      var nb = parseFloat(b.replace(/[^\d.\-]/g, ''));
      if (isNaN(na) && isNaN(nb)) return a < b ? -1 : a > b ? 1 : 0;
      if (isNaN(na)) return 1;
      if (isNaN(nb)) return -1;
      return nb - na;
    },
    lenAsc: function (a, b) { return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0); },
    lenDesc: function (a, b) { return b.length - a.length || (a < b ? -1 : a > b ? 1 : 0); },
    natural: function (a, b) {
      var c = null;
      if (typeof Intl !== 'undefined' && Intl.Collator) {
        try { c = new Intl.Collator(undefined, { numeric: true, sensitivity: 'variant' }); } catch (e) { c = null; }
      }
      return c ? c.compare(a, b) : (a < b ? -1 : a > b ? 1 : 0);
    }
  };

  var CASES = {
    none: null,
    upper: function (s) { return s.toUpperCase(); },
    lower: function (s) { return s.toLowerCase(); },
    title: function (s) {
      return s.replace(/\b([a-zA-Z])([a-zA-Z']*)/g, function (m, f, r) {
        return f.toUpperCase() + r.toLowerCase();
      });
    },
    sentence: function (s) {
      return s.replace(/(^\s*[a-zA-Z])|([.!?。！？]\s+[a-zA-Z])/g, function (m) {
        return m.toUpperCase();
      });
    }
  };

  /* ---------- 核心清洗管线 ----------
   * 固定顺序：统一换行 → 去空行 → 去首尾空白 → 删指定字符
   *          → 删前后缀 → 大小写 → 去重 → 排序 → 加前后缀 → 加行号
   * ------------------------------------ */
  function clean(text, o) {
    var stats = { inLines: 0, outLines: 0, blankRemoved: 0, dupRemoved: 0, trimmed: 0, changed: 0 };
    var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    stats.inLines = lines.length;

    /* 1. 去空行 */
    if (o.removeBlank) {
      var before = lines.length;
      lines = lines.filter(function (l) { return l.trim() !== ''; });
      stats.blankRemoved = before - lines.length;
    }

    /* 2. 去首尾空白 */
    if (o.trim) {
      lines = lines.map(function (l) {
        var t = l.trim();
        if (t !== l) stats.trimmed++;
        return t;
      });
    }

    /* 3. 删除指定字符（按字符类解析，保留 a-z / \s 等区间与转义语义） */
    if (o.removeChars) {
      var rc = o.removeChars;
      /* ] 必须转义；开头的 ^ 视为要删除的字面字符而非取反 */
      var cls = rc.replace(/\]/g, '\\]').replace(/^\^/, '\\^');
      var re = null;
      try { re = new RegExp('[' + cls + ']', 'g'); } catch (e) { re = null; }
      if (re) lines = lines.map(function (l) { return l.replace(re, ''); });
      else stats.badCharClass = true;
    }

    /* 4. 删除前缀 / 后缀 */
    if (o.stripPrefix) {
      lines = lines.map(function (l) {
        return l.indexOf(o.stripPrefix) === 0 ? l.slice(o.stripPrefix.length) : l;
      });
    }
    if (o.stripSuffix) {
      lines = lines.map(function (l) {
        var i = l.lastIndexOf(o.stripSuffix);
        return i !== -1 && i + o.stripSuffix.length === l.length ? l.slice(0, i) : l;
      });
    }

    /* 5. 大小写 */
    var caseFn = CASES[o.caseMode || 'none'];
    if (caseFn) lines = lines.map(caseFn);

    /* 6. 去重（保留首次出现） */
    if (o.dedupe) {
      var seen = Object.create(null);
      var out = [];
      lines.forEach(function (l) {
        var key = o.dedupeIgnoreCase ? l.toLowerCase() : l;
        if (seen[key]) { stats.dupRemoved++; return; }
        seen[key] = true;
        out.push(l);
      });
      lines = out;
    }

    /* 7. 排序 */
    var cmp = SORTS[o.sort || 'none'];
    if (cmp) lines = lines.slice().sort(cmp);

    /* 8. 添加前缀 / 后缀 */
    if (o.addPrefix) lines = lines.map(function (l) { return o.addPrefix + l; });
    if (o.addSuffix) lines = lines.map(function (l) { return l + o.addSuffix; });

    /* 9. 加行号 */
    if (o.lineNumbers) {
      var width = String(lines.length).length;
      var start = o.lineStart || 1;
      var pad = o.linePad || '0';
      lines = lines.map(function (l, i) {
        var n = String(i + start);
        while (n.length < width) n = (pad === '0' ? '0' : ' ') + n;
        return n + (o.lineSep == null ? '. ' : o.lineSep) + l;
      });
    }

    stats.outLines = lines.length;
    return { text: lines.join('\n'), lines: lines, stats: stats };
  }

  /* ---------- 样例 ---------- */
  var SAMPLE = [
    '  item10  ',
    'item2',
    '',
    'Item3',
    'item2',
    '   ',
    'item1',
    'ITEM10'
  ].join('\n');

  /* ---------- 界面 ---------- */
  function render(body) {
    var inArea = makeArea('粘贴需要清洗的文本，每行一条');
    inArea.value = SAMPLE;
    inArea.style.minHeight = '160px';

    var outArea = makeArea('');
    outArea.readOnly = true;
    outArea.style.minHeight = '160px';

    var sortSel = makeSelect([
      ['none', '不排序'],
      ['asc', '字典升序'],
      ['desc', '字典降序'],
      ['natural', '自然序（item2 在 item10 前）'],
      ['numAsc', '数值升序'],
      ['numDesc', '数值降序'],
      ['lenAsc', '长度升序'],
      ['lenDesc', '长度降序']
    ], 'none');

    var caseSel = makeSelect([
      ['none', '不转换'],
      ['upper', '全大写'],
      ['lower', '全小写'],
      ['title', '首字母大写'],
      ['sentence', '句首大写']
    ], 'none');

    var removeCharsIn = makeInput('如 0-9 或 \\s，留空不处理', '');
    var stripPreIn = makeInput('要删除的前缀', '');
    var stripSufIn = makeInput('要删除的后缀', '');
    var addPreIn = makeInput('要添加的前缀', '');
    var addSufIn = makeInput('要添加的后缀', '');
    var lineSepIn = makeInput('行号分隔符', '. ');
    var lineStartIn = makeInput('起始行号', '1');
    lineStartIn.type = 'number';
    lineStartIn.style.maxWidth = '110px';

    function makeChk(label, checked) {
      var wrap = h('label');
      wrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:13px';
      var c = document.createElement('input');
      c.type = 'checkbox';
      c.checked = !!checked;
      wrap.appendChild(c);
      wrap.appendChild(h('span', 'mono', label));
      wrap.__input = c;
      return wrap;
    }

    var chkBlank = makeChk('去空行', true);
    var chkTrim = makeChk('去首尾空白', true);
    var chkDedupe = makeChk('去重', true);
    var chkDedupeCI = makeChk('去重忽略大小写', false);
    var chkLineNo = makeChk('加行号', false);
    var chkPad = makeChk('行号补零', true);

    var chkRow = h('div');
    chkRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center';
    [chkBlank, chkTrim, chkDedupe, chkDedupeCI, chkLineNo, chkPad].forEach(function (c) {
      chkRow.appendChild(c);
    });

    var msg = h('p', 'tf-msg');
    var statLine = h('p', 'tf-msg');

    function currentOpts() {
      var start = parseInt(lineStartIn.value, 10);
      return {
        removeBlank: chkBlank.__input.checked,
        trim: chkTrim.__input.checked,
        dedupe: chkDedupe.__input.checked,
        dedupeIgnoreCase: chkDedupeCI.__input.checked,
        sort: sortSel.value,
        caseMode: caseSel.value,
        removeChars: removeCharsIn.value,
        stripPrefix: stripPreIn.value,
        stripSuffix: stripSufIn.value,
        addPrefix: addPreIn.value,
        addSuffix: addSufIn.value,
        lineNumbers: chkLineNo.__input.checked,
        lineStart: isNaN(start) ? 1 : start,
        lineSep: lineSepIn.value,
        linePad: chkPad.__input.checked ? '0' : ' '
      };
    }

    function regen() {
      msg.textContent = '';
      msg.className = 'tf-msg';
      var text = inArea.value;
      if (!text) {
        outArea.value = '';
        statLine.textContent = '';
        return;
      }
      var r = clean(text, currentOpts());
      outArea.value = r.text;
      var s = r.stats;
      var parts = ['输入 ' + s.inLines + ' 行 → 输出 ' + s.outLines + ' 行'];
      if (s.blankRemoved) parts.push('去空行 ' + s.blankRemoved);
      if (s.dupRemoved) parts.push('去重 ' + s.dupRemoved);
      if (s.trimmed) parts.push('修剪 ' + s.trimmed + ' 行');
      statLine.textContent = parts.join(' · ');
      if (r.stats.badCharClass) {
        msg.textContent = '「删除字符」的写法无法解析为字符类，已跳过该步';
        msg.className = 'tf-msg is-err';
      } else if (s.inLines > 500000) {
        msg.textContent = '文本超过 50 万行，处理可能稍慢，建议分批';
        msg.className = 'tf-msg';
      }
    }

    var copyBtn = makeBtn('复制结果', true);
    var dlBtn = makeBtn('下载结果', false);
    var useBtn = makeBtn('结果 → 输入', false);
    var sampleBtn = makeBtn('填入样例', false);
    var clearBtn = makeBtn('清空', false);

    copyBtn.addEventListener('click', function () {
      if (!outArea.value) return;
      copyText(outArea.value, function (ok) {
        msg.textContent = ok ? '已复制到剪贴板' : '复制失败，请手动选中复制';
        msg.className = ok ? 'tf-msg is-ok' : 'tf-msg is-err';
      });
    });
    dlBtn.addEventListener('click', function () {
      if (!outArea.value) return;
      downloadText('cleaned.txt', outArea.value);
    });
    useBtn.addEventListener('click', function () {
      if (!outArea.value) return;
      inArea.value = outArea.value;
      regen();
    });
    sampleBtn.addEventListener('click', function () { inArea.value = SAMPLE; regen(); });
    clearBtn.addEventListener('click', function () {
      inArea.value = '';
      outArea.value = '';
      regen();
    });

    var allInputs = [inArea, removeCharsIn, stripPreIn, stripSufIn, addPreIn, addSufIn, lineSepIn, lineStartIn];
    allInputs.forEach(function (el) { el.addEventListener('input', regen); });
    [sortSel, caseSel].forEach(function (el) { el.addEventListener('change', regen); });
    [chkBlank, chkTrim, chkDedupe, chkDedupeCI, chkLineNo, chkPad].forEach(function (c) {
      c.__input.addEventListener('change', regen);
    });

    /* ---------- 组装 ---------- */
    var optRow1 = h('div');
    optRow1.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px 18px;align-items:flex-end';
    optRow1.appendChild(fieldRow('排序', sortSel));
    optRow1.appendChild(fieldRow('大小写', caseSel));
    optRow1.appendChild(fieldRow('删除字符', removeCharsIn));

    var optRow2 = h('div');
    optRow2.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px 18px;align-items:flex-end';
    optRow2.appendChild(fieldRow('删前缀', stripPreIn));
    optRow2.appendChild(fieldRow('删后缀', stripSufIn));
    optRow2.appendChild(fieldRow('加前缀', addPreIn));
    optRow2.appendChild(fieldRow('加后缀', addSufIn));

    var optRow3 = h('div');
    optRow3.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px 18px;align-items:flex-end';
    optRow3.appendChild(fieldRow('行号分隔', lineSepIn));
    optRow3.appendChild(fieldRow('起始行号', lineStartIn));

    var chkWrap = h('div', 'tf');
    chkWrap.appendChild(h('span', 'tf-label mono', '处理项'));
    chkWrap.appendChild(chkRow);

    var outWrap = h('label', 'tf');
    outWrap.appendChild(h('span', 'tf-label mono', '结果'));
    outWrap.appendChild(outArea);

    body.appendChild(fieldRow('文本', inArea));
    body.appendChild(chkWrap);
    body.appendChild(optRow1);
    body.appendChild(optRow2);
    body.appendChild(optRow3);
    body.appendChild(btnRow(copyBtn, dlBtn, useBtn, sampleBtn, clearBtn));
    body.appendChild(outWrap);
    body.appendChild(statLine);
    body.appendChild(msg);

    regen();
  }

  /* ---------- 登记 ---------- */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.textclean = {
    name: '文本清洗',
    tone: 'tone-green',
    desc: '按行去重、排序、去空行、统一换行符、批量增删前后缀',
    svg: '<path d="M4 6.5h16M4 12h10M4 17.5h13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="m17 14 2.5 2.5L23 13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    render: render
  };
})();
