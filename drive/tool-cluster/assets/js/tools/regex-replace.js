/* =====================================================
 * Fuo Tools · 正则替换批处理（slug: regex-replace）
 * 正则 + 替换模板 → 实时预览命中数、替换结果与逐条明细。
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

  /* ---------- 核心：逐条替换 ----------
   * 不用 String.replace，因为需要收集每一处命中的明细。
   * 手工扫描并展开替换模板。
   * ------------------------------------ */
  function expandTemplate(tpl, match, groups, named) {
    /* match: { text, start, end, index }；groups: 捕获组数组（undefined 表示未参与） */
    var out = '';
    for (var i = 0; i < tpl.length; i++) {
      var c = tpl.charAt(i);
      if (c !== '$') { out += c; continue; }
      var n = tpl.charAt(i + 1);
      if (n === '$') { out += '$'; i++; continue; }
      if (n === '&') { out += match.text; i++; continue; }
      if (n === '`') { out += match.before; i++; continue; }
      if (n === "'") { out += match.after; i++; continue; }
      if (n === '<') {
        var close = tpl.indexOf('>', i + 2);
        if (close === -1) { out += c; continue; }
        var nm = tpl.slice(i + 2, close);
        if (named && Object.prototype.hasOwnProperty.call(named, nm)) {
          out += named[nm] == null ? '' : named[nm];
        }
        i = close;
        continue;
      }
      if (n >= '0' && n <= '9') {
        var two = tpl.substr(i + 1, 2);
        var num, len;
        if (/^\d\d$/.test(two) && parseInt(two, 10) < groups.length + 1 && parseInt(two, 10) > 0) {
          /* 两位数：仅当该编号确实存在时按两位解析（$10 优先于 $1 + "0"） */
          num = parseInt(two, 10);
          len = 2;
        } else {
          num = parseInt(n, 10);
          len = 1;
        }
        if (num === 0) { out += '$' + n; i++; continue; }
        if (num <= groups.length) {
          var g = groups[num - 1];
          out += g == null ? '' : g;
          i += len;
          continue;
        }
        out += c;
        continue;
      }
      out += c;
    }
    return out;
  }

  /* 执行替换，返回 { ok, err, result, hits:[{index,text,replaced,line}] } */
  function runReplace(text, pattern, flags, tpl, limit) {
    if (!pattern) return { ok: false, err: '请输入正则表达式' };
    var re;
    try {
      re = new RegExp(pattern, flags);
    } catch (e) {
      return { ok: false, err: '正则无效：' + (e && e.message ? e.message : String(e)) };
    }
    /* 无标志等同于 String.replace 默认行为：只替换第一处 */
    var global = flags.indexOf('g') !== -1;    var hits = [];
    var out = '';
    var pos = 0;
    var guard = 0;
    var MAX = limit || 20000;

    while (pos <= text.length) {
      re.lastIndex = pos;
      var m = re.exec(text);
      if (!m) break;
      if (m[0].length === 0) {
        /* 零宽匹配：输出前缀 + 替换文本，再消耗一个字符避免死循环 */
        out += text.slice(pos, m.index) + expandTemplate(tpl, {
          text: m[0], before: text.slice(0, m.index), after: text.slice(m.index)
        }, m.slice(1), m.groups);
        if (m.index < text.length) out += text.charAt(m.index);
        pos = m.index + 1;
        if (++guard > MAX) return { ok: false, err: '匹配次数过多，已中止' };
        if (!global) { out += text.slice(pos); pos = text.length + 1; }
        continue;
      }
      out += text.slice(pos, m.index);
      var rep = expandTemplate(tpl, {
        text: m[0],
        before: text.slice(0, m.index),
        after: text.slice(m.index + m[0].length)
      }, m.slice(1), m.groups);
      out += rep;
      hits.push({
        index: m.index,
        text: m[0],
        replaced: rep,
        line: text.slice(0, m.index).split('\n').length
      });
      pos = m.index + m[0].length;
      if (++guard > MAX) return { ok: false, err: '匹配次数过多，已中止' };
      if (!global) break;
    }
    if (pos <= text.length) out += text.slice(pos);
    return { ok: true, result: out, hits: hits };
  }

  /* ---------- 样例 ---------- */
  var SAMPLE_TEXT =
    '2026-01-05  INFO  user=alice  cost=120ms\n' +
    '2026-01-06  WARN  user=bob    cost=3500ms\n' +
    '2026-02-11  ERROR user=carol  cost=88ms\n' +
    '2026-02-14  INFO  user=dave   cost=940ms';
  var SAMPLE_PATTERN = '(\\d{4})-(\\d{2})-(\\d{2})';
  var SAMPLE_TPL = '$3/$2/$1';

  /* ---------- 界面 ---------- */
  function render(body) {
    var patIn = makeInput('正则表达式，如 (\\d{4})-(\\d{2})-(\\d{2})', SAMPLE_PATTERN);
    patIn.style.fontFamily = 'var(--mono, ui-monospace, monospace)';

    var tplIn = makeInput('替换模板，如 $3/$2/$1；$& 整个匹配；$$ 字面 $', SAMPLE_TPL);
    tplIn.style.fontFamily = 'var(--mono, ui-monospace, monospace)';

    var flagDefs = [['g', 'g 全局'], ['i', 'i 忽略大小写'], ['m', 'm 多行'], ['s', 's 点号匹配换行'], ['u', 'u Unicode']];
    var flagBoxes = {};
    var flagRow = h('div');
    flagRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center';
    flagDefs.forEach(function (d) {
      var wrap = h('label');
      wrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:13px';
      var c = document.createElement('input');
      c.type = 'checkbox';
      c.checked = d[0] === 'g';
      wrap.appendChild(c);
      wrap.appendChild(h('span', 'mono', d[1]));
      flagRow.appendChild(wrap);
      flagBoxes[d[0]] = c;
    });

    var textArea = makeArea('待处理文本');
    textArea.value = SAMPLE_TEXT;
    textArea.style.minHeight = '150px';

    var outArea = makeArea('');
    outArea.readOnly = true;
    outArea.style.minHeight = '150px';

    var msg = h('p', 'tf-msg');
    var statLine = h('p', 'tf-msg');
    var detailBox = h('div');
    detailBox.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:260px;overflow:auto';

    var detailHead = h('p', 'tf-label mono', '替换明细');
    detailHead.style.display = 'none';

    function currentFlags() {
      return flagDefs.map(function (d) {
        return flagBoxes[d[0]].checked ? d[0] : '';
      }).join('');
    }

    function regen() {
      msg.textContent = '';
      msg.className = 'tf-msg';
      statLine.textContent = '';
      detailBox.textContent = '';
      detailHead.style.display = 'none';

      var r = runReplace(textArea.value, patIn.value, currentFlags(), tplIn.value);
      if (!r.ok) {
        msg.textContent = r.err;
        msg.className = 'tf-msg is-err';
        outArea.value = '';
        return;
      }
      outArea.value = r.result;
      var n = r.hits.length;
      if (!n) {
        statLine.textContent = '没有命中任何内容';
        return;
      }
      statLine.textContent = '命中 ' + n + ' 处' +
        (currentFlags().indexOf('g') === -1 ? '（未开启 g，仅替换第一处）' : '');
      detailHead.style.display = '';
      r.hits.slice(0, 200).forEach(function (hit, i) {
        var row = h('div');
        row.style.cssText = 'border:1px solid var(--line, rgba(128,128,128,.25));border-radius:8px;padding:8px 10px;font-size:12.5px;line-height:1.6';
        row.appendChild(h('div', 'mono', '#' + (i + 1) + ' · 第 ' + hit.line + ' 行 · 位置 ' + hit.index));
        var a = h('div');
        a.style.cssText = 'word-break:break-all;color:var(--text-dim, #888)';
        a.appendChild(h('span', 'mono', '原文 '));
        a.appendChild(h('code', null, hit.text));
        row.appendChild(a);
        var b = h('div');
        b.style.cssText = 'word-break:break-all';
        b.appendChild(h('span', 'mono', '替换 '));
        b.appendChild(h('code', null, hit.replaced === '' ? '（删除）' : hit.replaced));
        row.appendChild(b);
        detailBox.appendChild(row);
      });
      if (n > 200) {
        var more = h('p', 'tf-msg', '仅显示前 200 处，共 ' + n + ' 处');
        detailBox.appendChild(more);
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
      downloadText('replaced.txt', outArea.value);
    });
    useBtn.addEventListener('click', function () {
      if (!outArea.value) return;
      textArea.value = outArea.value;
      regen();
    });
    sampleBtn.addEventListener('click', function () {
      patIn.value = SAMPLE_PATTERN;
      tplIn.value = SAMPLE_TPL;
      textArea.value = SAMPLE_TEXT;
      flagBoxes.g.checked = true;
      regen();
    });
    clearBtn.addEventListener('click', function () {
      patIn.value = '';
      tplIn.value = '';
      textArea.value = '';
      outArea.value = '';
      regen();
    });

    [patIn, tplIn, textArea].forEach(function (el) { el.addEventListener('input', regen); });
    flagDefs.forEach(function (d) {
      flagBoxes[d[0]].addEventListener('change', regen);
    });

    /* ---------- 组装 ---------- */
    var flagWrap = h('div', 'tf');
    flagWrap.appendChild(h('span', 'tf-label mono', '标志位'));
    flagWrap.appendChild(flagRow);

    var outWrap = h('label', 'tf');
    outWrap.appendChild(h('span', 'tf-label mono', '替换结果'));
    outWrap.appendChild(outArea);

    body.appendChild(fieldRow('正则', patIn));
    body.appendChild(fieldRow('替换为', tplIn));
    body.appendChild(flagWrap);
    body.appendChild(fieldRow('文本', textArea));
    body.appendChild(btnRow(copyBtn, dlBtn, useBtn, sampleBtn, clearBtn));
    body.appendChild(outWrap);
    body.appendChild(statLine);
    body.appendChild(msg);
    body.appendChild(detailHead);
    body.appendChild(detailBox);

    regen();
  }

  /* ---------- 登记 ---------- */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS['regex-replace'] = {
    name: '正则替换批处理',
    tone: 'tone-rose',
    desc: '正则批量替换：实时预览命中、替换结果与逐条明细',
    svg: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="m14.5 9.5 3 3-3 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    render: render
  };
})();
