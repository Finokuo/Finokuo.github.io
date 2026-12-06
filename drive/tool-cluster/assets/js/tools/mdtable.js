/* =====================================================
 * Fuo Tools · E8 · Markdown 表格生成器（slug: mdtable）
 * 粘贴 CSV / TSV（RFC 4180）或网格编辑 → 生成对齐的 Markdown 表格；
 * Markdown 表格 → CSV / TSV 反向转换。
 * 纯浏览器本地计算：无网络请求、无依赖、无 eval。
 * ===================================================== */
(function () {
  'use strict';

  /* ---------- 基础小工具（与 tool-page.js 私有函数等价的本地实现） ---------- */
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

  function debounce(fn, ms) {
    var t = 0;
    return function () {
      var self = this, args = arguments;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms || 100);
    };
  }

  /* ---------- 常量 ---------- */
  var MAX_ROWS = 200;          /* 网格行数上限 */
  var MAX_COLS = 30;           /* 网格列数上限 */
  var BIG_INPUT = 200 * 1024;  /* 约 200KB 以上提示处理稍慢 */

  /* =====================================================
   * CSV / TSV 解析（RFC 4180：带引号字段、字段内换行、"" 转义）
   * ===================================================== */
  function parseDelimited(text, delim) {
    var rows = [], row = [], field = '', inQuotes = false, started = false;
    var i = 0, n = text.length;
    if (n && text.charCodeAt(0) === 0xFEFF) i = 1; /* 去 BOM */
    while (i < n) {
      var ch = text.charAt(i);
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < n && text.charAt(i + 1) === '"') { field += '"'; i += 2; } /* "" → " */
          else { inQuotes = false; i++; }
        } else if (ch === '\r') {
          field += '\n'; /* 引号内换行保留在字段里 */
          i += (i + 1 < n && text.charAt(i + 1) === '\n') ? 2 : 1;
        } else if (ch === '\n') { field += '\n'; i++; }
        else { field += ch; i++; }
      } else if (ch === '"' && !started) {
        inQuotes = true; started = true; i++;
      } else if (ch === delim) {
        row.push(field); field = ''; started = false; i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field); rows.push(row);
        row = []; field = ''; started = false;
        i += (ch === '\r' && i + 1 < n && text.charAt(i + 1) === '\n') ? 2 : 1;
      } else {
        field += ch; started = true; i++;
      }
    }
    if (started || field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  var DELIM_CANDS = ['\t', ',', ';', '|'];

  function detectDelim(text) {
    /* 取首个非空行，在候选分隔符里选「引号外出现次数最多」的（并列取靠前：Tab→逗号→分号→竖线） */
    var lines = text.split(/\r\n|\r|\n/), line = '', k;
    for (k = 0; k < lines.length; k++) {
      if (lines[k].replace(/^\s+|\s+$/g, '') !== '') { line = lines[k]; break; }
    }
    if (!line) return ',';
    var best = '', bestCount = 0;
    for (var i = 0; i < DELIM_CANDS.length; i++) {
      var d = DELIM_CANDS[i], count = 0, inQ = false, j;
      for (j = 0; j < line.length; j++) {
        var c = line.charAt(j);
        if (c === '"') inQ = !inQ;
        else if (!inQ && c === d) count++;
      }
      if (count > bestCount) { best = d; bestCount = count; }
    }
    return best || ',';
  }

  /* =====================================================
   * Markdown 表格生成（按显示宽度对齐；CJK 等全角按 2 计）
   * ===================================================== */
  function isWide(cp) {
    return (cp >= 0x1100 && cp <= 0x115F) || (cp >= 0x2E80 && cp <= 0xA4CF) ||
           (cp >= 0xAC00 && cp <= 0xD7A3) || (cp >= 0xF900 && cp <= 0xFAFF) ||
           (cp >= 0xFE30 && cp <= 0xFE6F) || (cp >= 0xFF00 && cp <= 0xFF60) ||
           (cp >= 0xFFE0 && cp <= 0xFFE6);
  }

  function dispWidth(s) {
    var w = 0;
    for (var i = 0; i < s.length; i++) w += isWide(s.charCodeAt(i)) ? 2 : 1;
    return w;
  }

  function rep(ch, n) {
    var s = '';
    while (n-- > 0) s += ch;
    return s;
  }

  function padTo(s, w, align) {
    var gap = w - dispWidth(s);
    if (gap <= 0) return s;
    if (align === 'right') return rep(' ', gap) + s;
    if (align === 'center') { var l = Math.floor(gap / 2); return rep(' ', l) + s + rep(' ', gap - l); }
    return s + rep(' ', gap);
  }

  /* 单元格预处理：去空白 → 转义 | → 换行转 <br>（顺序固定，反向转换按同序还原） */
  function prepCell(raw, opts) {
    var s = String(raw == null ? '' : raw);
    if (opts.trim) s = s.replace(/^\s+|\s+$/g, '');
    if (opts.escapePipe) s = s.replace(/\|/g, '\\|');
    if (opts.br) s = s.replace(/\r\n|\r|\n/g, '<br>');
    return s;
  }

  function buildMarkdown(rows, opts) {
    if (!rows.length) return '';
    var r, c, colCount = 0;
    for (r = 0; r < rows.length; r++) if (rows[r].length > colCount) colCount = rows[r].length;
    if (!colCount) return '';
    /* 预处理所有单元格（缺列按空处理） */
    var cells = [];
    for (r = 0; r < rows.length; r++) {
      var line = [];
      for (c = 0; c < colCount; c++) line.push(prepCell(rows[r][c], opts));
      cells.push(line);
    }
    /* 列宽：内容最宽者，下限 3（保证分隔行至少 ---） */
    var widths = [];
    for (c = 0; c < colCount; c++) {
      var w = 3;
      for (r = 0; r < cells.length; r++) if (dispWidth(cells[r][c]) > w) w = dispWidth(cells[r][c]);
      widths.push(w);
    }
    var aligns = opts.aligns || [];
    function alignOf(c) {
      var a = aligns[c];
      return a === 'left' || a === 'center' || a === 'right' ? a : 'left';
    }
    function fmtRow(line) {
      var parts = [];
      for (var c2 = 0; c2 < colCount; c2++) parts.push(padTo(line[c2] || '', widths[c2], alignOf(c2)));
      return '| ' + parts.join(' | ') + ' |';
    }
    function sepRow() {
      var parts = [];
      for (var c2 = 0; c2 < colCount; c2++) {
        var w = widths[c2], a = aligns[c2], s;
        if (a === 'left') s = ':' + rep('-', w - 1);
        else if (a === 'right') s = rep('-', w - 1) + ':';
        else if (a === 'center') s = ':' + rep('-', w - 2) + ':';
        else s = rep('-', w);
        parts.push(s);
      }
      return '| ' + parts.join(' | ') + ' |';
    }
    var lines = [], start;
    if (opts.header) {
      lines.push(fmtRow(cells[0]));
      lines.push(sepRow());
      start = 1;
    } else {
      lines.push(sepRow()); /* 无表头：空表头行（大多数渲染器显示为无表头表格） */
      start = 0;
    }
    for (r = start; r < cells.length; r++) lines.push(fmtRow(cells[r]));
    return lines.join('\n');
  }

  /* =====================================================
   * 反向转换：Markdown 表格 → 行数组（忽略对齐分隔行，还原 \| 与 <br>）
   * ===================================================== */
  function isAlignRow(line) {
    return line.indexOf('-') !== -1 && /^[\s|:\-]+$/.test(line);
  }

  function splitMdLine(line) {
    var s = line.replace(/^\s*\|/, '').replace(/\|\s*$/, '');
    var parts = [], cur = '', i;
    for (i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === '\\' && s.charAt(i + 1) === '|') { cur += '|'; i++; }
      else if (ch === '|') { parts.push(cur); cur = ''; }
      else cur += ch;
    }
    parts.push(cur);
    return parts;
  }

  function parseMarkdownTable(text) {
    var lines = text.replace(/\r\n|\r/g, '\n').split('\n');
    var rows = [], skipped = 0, i;
    for (i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/^\s+|\s+$/g, '');
      if (!line || line.indexOf('|') === -1) continue;      /* 无管道的行直接忽略 */
      if (isAlignRow(line)) { skipped++; continue; }          /* | :---: | 对齐行 */
      var cells = splitMdLine(line), clean = [];
      for (var c = 0; c < cells.length; c++) {
        clean.push(cells[c].replace(/<br\s*\/?>/gi, '\n').replace(/^\s+|\s+$/g, ''));
      }
      rows.push(clean);
    }
    return { rows: rows, skipped: skipped };
  }

  function csvField(s, delim) {
    s = String(s == null ? '' : s);
    if (s.indexOf('"') !== -1 || s.indexOf(delim) !== -1 || /\r|\n/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  /* =====================================================
   * 工具界面
   * ===================================================== */
  function render(body) {
    var rows = [];            /* string[][]：原始单元格（两个编辑模式共享） */
    var activeTab = 'paste';  /* paste | grid | md */
    var inputBig = false;     /* 输入超过约 200KB 时提示 */

    /* ---------- 分段切换 ---------- */
    var tabs = h('div', 'tc-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', '输入方式');
    var tabBtns = {};
    [['paste', '粘贴 CSV / TSV'], ['grid', '网格编辑'], ['md', 'Markdown → CSV/TSV']].forEach(function (t) {
      var b = h('button', null, t[1]);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', t[0] === 'paste' ? 'true' : 'false');
      b.addEventListener('click', function () { switchTab(t[0]); });
      tabs.appendChild(b);
      tabBtns[t[0]] = b;
    });

    /* ---------- 面板：粘贴 ---------- */
    var pasteIn = makeArea('grow', '姓名, 年龄, 城市\n"张, 三", 28, "北京\n海淀"');
    var delimSel = document.createElement('select');
    delimSel.className = 'tf-input';
    delimSel.style.width = 'auto';
    [['auto', '自动识别'], ['tab', '制表符 Tab'], ['comma', '逗号 ,'], ['semi', '分号 ;'], ['pipe', '竖线 |']].forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0];
      op.textContent = o[1];
      delimSel.appendChild(op);
    });
    delimSel.addEventListener('change', function () { applyPaste(); });
    var toGridBtn = makeBtn('载入网格编辑');
    toGridBtn.addEventListener('click', function () {
      if (!pasteIn.value.replace(/^\s+|\s+$/g, '')) { miniToast('请先粘贴表格内容'); return; }
      applyPaste();
      if (!rows.length) { miniToast('没有解析到内容'); return; }
      switchTab('grid');
      miniToast('已载入 ' + rows.length + ' 行');
    });
    var pastePane = h('div');
    pastePane.appendChild(fieldRow('分隔符', delimSel));
    pastePane.appendChild(pasteIn);
    pastePane.appendChild(btnRow(toGridBtn));

    function currentDelim() {
      var v = delimSel.value;
      if (v === 'tab') return '\t';
      if (v === 'semi') return ';';
      if (v === 'pipe') return '|';
      if (v === 'comma') return ',';
      return detectDelim(pasteIn.value);
    }

    function applyPaste() {
      var src = pasteIn.value;
      inputBig = src.length > BIG_INPUT;
      rows = src.replace(/^\s+|\s+$/g, '') ? parseDelimited(src, currentDelim()) : [];
      regen();
    }
    var onPasteInput = debounce(applyPaste, 100);
    pasteIn.addEventListener('input', onPasteInput);

    /* ---------- 面板：网格编辑 ---------- */
    var addRowBtn = makeBtn('+ 行');
    var addColBtn = makeBtn('+ 列');
    var delRowBtn = makeBtn('− 行');
    var delColBtn = makeBtn('− 列');
    var gridOps = btnRow(addRowBtn, addColBtn, delRowBtn, delColBtn);
    var gridWrap = h('div');
    var gridPane = h('div');
    gridPane.appendChild(gridOps);
    gridPane.appendChild(gridWrap);

    function colCount() {
      var m = 0, r;
      for (r = 0; r < rows.length; r++) if (rows[r].length > m) m = rows[r].length;
      return m;
    }

    function onGridInput() {
      /* 仅更新数据与输出，不重建网格（保持焦点） */
      rows[this.getAttribute('data-r') - 0][this.getAttribute('data-c') - 0] = this.value;
      regenSoon();
    }
    var regenSoon = debounce(function () { regen(); }, 100);

    function renderGrid() {
      while (gridWrap.firstChild) gridWrap.removeChild(gridWrap.firstChild);
      var cols = colCount() || 1;
      gridWrap.style.display = 'grid';
      gridWrap.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(90px, 1fr))';
      gridWrap.style.gap = '6px';
      for (var r = 0; r < rows.length; r++) {
        for (var c = 0; c < cols; c++) {
          var cell = document.createElement('input');
          cell.className = 'tf-input';
          cell.setAttribute('data-r', r);
          cell.setAttribute('data-c', c);
          cell.setAttribute('aria-label', '第 ' + (r + 1) + ' 行第 ' + (c + 1) + ' 列');
          cell.value = rows[r][c] == null ? '' : rows[r][c];
          cell.addEventListener('input', onGridInput);
          gridWrap.appendChild(cell);
        }
      }
    }

    addRowBtn.addEventListener('click', function () {
      if (rows.length >= MAX_ROWS) { miniToast('最多 ' + MAX_ROWS + ' 行'); return; }
      if (!rows.length) rows = [];
      var line = [], c, cols = colCount() || 1;
      for (c = 0; c < cols; c++) line.push('');
      rows.push(line);
      renderGrid(); regen();
    });
    addColBtn.addEventListener('click', function () {
      var cols = colCount();
      if (cols >= MAX_COLS) { miniToast('最多 ' + MAX_COLS + ' 列'); return; }
      var r;
      if (!rows.length) rows = [['']];
      for (r = 0; r < rows.length; r++) rows[r].push('');
      renderGrid(); regen();
    });
    delRowBtn.addEventListener('click', function () {
      if (rows.length > 1) { rows.pop(); renderGrid(); regen(); }
      else miniToast('至少保留 1 行');
    });
    delColBtn.addEventListener('click', function () {
      if (colCount() <= 1) { miniToast('至少保留 1 列'); return; }
      var r;
      for (r = 0; r < rows.length; r++) if (rows[r].length) rows[r].pop();
      renderGrid(); regen();
    });

    /* ---------- 生成选项（粘贴 / 网格共用） ---------- */
    function checkRow(labelText, checked) {
      var lab = document.createElement('label');
      lab.style.cssText = 'display:inline-flex;align-items:center;gap:6px;min-height:36px;font-size:13px;color:var(--text-2);cursor:pointer;white-space:nowrap';
      var box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = checked;
      lab.appendChild(box);
      lab.appendChild(document.createTextNode(labelText));
      return { label: lab, box: box };
    }
    var optHeader = checkRow('首行为表头', true);
    var optTrim = checkRow('去首尾空白', true);
    var optEscape = checkRow('转义 | 为 \\|', true);
    var optBr = checkRow('单元格内换行 → <br>', true);
    var optRow = h('div');
    optRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center';
    optRow.appendChild(optHeader.label);
    optRow.appendChild(optTrim.label);
    optRow.appendChild(optEscape.label);
    optRow.appendChild(optBr.label);
    [optHeader, optTrim, optEscape, optBr].forEach(function (o) {
      o.box.addEventListener('change', function () { regen(); });
    });

    /* 每列对齐方式（列数变化时重建，保留已选值） */
    var alignWrap = h('div', 'tf');
    alignWrap.appendChild(h('span', 'tf-label mono', '列对齐（第 1 → N 列）'));
    var alignRow = h('div');
    alignRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
    alignWrap.appendChild(alignRow);
    alignWrap.hidden = true; /* 有数据后再显示 */
    var alignSel = [];
    var lastCols = -1;
    function syncAlignUI(cols) {
      var i;
      if (cols === lastCols) return;
      var oldVals = [];
      for (i = 0; i < alignSel.length; i++) oldVals.push(alignSel[i].value);
      lastCols = cols;
      while (alignRow.firstChild) alignRow.removeChild(alignRow.firstChild);
      alignSel = [];
      for (i = 0; i < cols; i++) {
        var s = document.createElement('select');
        s.className = 'tf-input';
        s.style.width = 'auto';
        s.setAttribute('aria-label', '第 ' + (i + 1) + ' 列对齐方式');
        [['', '第' + (i + 1) + '列 默认'], ['left', '第' + (i + 1) + '列 左'], ['center', '第' + (i + 1) + '列 中'], ['right', '第' + (i + 1) + '列 右']].forEach(function (o) {
          var op = document.createElement('option');
          op.value = o[0];
          op.textContent = o[1];
          s.appendChild(op);
        });
        s.value = oldVals[i] || '';
        s.addEventListener('change', function () { regen(); });
        alignRow.appendChild(s);
        alignSel.push(s);
      }
      alignWrap.hidden = cols <= 0;
    }

    var optsWrap = h('div');
    optsWrap.appendChild(optRow);
    optsWrap.appendChild(alignWrap);

    /* ---------- 面板：Markdown → CSV/TSV ---------- */
    var mdIn = makeArea('grow', '| 名称 | 数量 |\n| --- | ---: |\n| 苹果 | 3 |\n| 香蕉 \\| 酱 | 12 |');
    var mdFmtSel = document.createElement('select');
    mdFmtSel.className = 'tf-input';
    mdFmtSel.style.width = 'auto';
    mdFmtSel.setAttribute('aria-label', '反向输出格式');
    [['csv', 'CSV（逗号）'], ['tsv', 'TSV（制表符）']].forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0];
      op.textContent = o[1];
      mdFmtSel.appendChild(op);
    });
    mdFmtSel.addEventListener('change', function () { regen(); });
    var mdPane = h('div');
    mdPane.appendChild(fieldRow('输出格式', mdFmtSel));
    mdPane.appendChild(mdIn);

    /* ---------- 输出区 ---------- */
    var outWrap = h('div');
    outWrap.setAttribute('aria-live', 'polite');

    /* Markdown 输出块（粘贴 / 网格模式） */
    var WARN_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 4.2 21.4 19.6H2.6Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/><path d="M12 10.2v3.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><circle cx="12" cy="16.6" r="1.05" fill="currentColor"/></svg>';
    var copyMdBtn = makeBtn('复制');
    var mdOut = h('pre', 'tf-out mono');
    var outMsg = h('p', 'tf-msg');
    var warnAlert = h('div', 'tc-alert is-warn');
    warnAlert.hidden = true;
    warnAlert.innerHTML = WARN_SVG; /* 静态图标，非用户输入 */
    var warnText = h('span');
    var fixBtn = h('button', 'tc-link', '自动补齐空列');
    fixBtn.type = 'button';
    warnAlert.appendChild(warnText);
    warnAlert.appendChild(fixBtn);
    var pvLabel = h('span', 'tf-label mono', '实时预览');
    var pvWrap = h('div', 'tc-table-wrap');
    var pvTable = h('table', 'tc-table');
    pvWrap.appendChild(pvTable);
    pvWrap.hidden = true;

    var mdOutBlock = h('div');
    mdOutBlock.appendChild(btnRow(copyMdBtn));
    mdOutBlock.appendChild(mdOut);
    mdOutBlock.appendChild(outMsg);
    mdOutBlock.appendChild(warnAlert);
    mdOutBlock.appendChild(pvLabel);
    mdOutBlock.appendChild(pvWrap);

    /* CSV / TSV 输出块（反向模式） */
    var copyCsvBtn = makeBtn('复制结果');
    var csvOut = h('pre', 'tf-out mono');
    var csvMsg = h('p', 'tf-msg');
    var csvErr = h('p', 'tf-msg is-err');
    var csvOutBlock = h('div');
    csvOutBlock.appendChild(btnRow(copyCsvBtn));
    csvOutBlock.appendChild(csvOut);
    csvOutBlock.appendChild(csvMsg);
    csvOutBlock.appendChild(csvErr);

    outWrap.appendChild(mdOutBlock);
    outWrap.appendChild(csvOutBlock);
    csvOutBlock.style.display = 'none';

    /* ---------- 预览表格（纯 DOM 构建） ---------- */
    function appendCellText(td, text, useBr) {
      var parts = useBr ? text.split('<br>') : [text];
      for (var i = 0; i < parts.length; i++) {
        if (i) td.appendChild(document.createElement('br'));
        td.appendChild(document.createTextNode(parts[i]));
      }
    }

    function renderPreview(opts) {
      var cols = colCount();
      while (pvTable.firstChild) pvTable.removeChild(pvTable.firstChild);
      if (!rows.length || !cols) { pvWrap.hidden = true; return; }
      /* 预览里 \| 还原为 |，<br> 显示为换行 */
      var tbody = null, thead = null, r, c;
      for (r = 0; r < rows.length; r++) {
        var isHead = opts.header && r === 0;
        var tr = h('tr');
        if (isHead) {
          if (!thead) { thead = h('thead'); pvTable.appendChild(thead); }
          thead.appendChild(tr);
        } else {
          if (!tbody) { tbody = h('tbody'); pvTable.appendChild(tbody); }
          tbody.appendChild(tr);
        }
        for (c = 0; c < cols; c++) {
          var txt = prepCell(rows[r][c], opts).replace(/\\\|/g, '|');
          var td = h(isHead ? 'th' : 'td');
          appendCellText(td, txt, opts.br);
          tr.appendChild(td);
        }
      }
      pvWrap.hidden = false;
    }

    /* ---------- 校验：行列数是否一致 ---------- */
    function mismatchList(cols) {
      var bad = [], r;
      for (r = 0; r < rows.length; r++) {
        var d = rows[r].length - cols;
        if (d < 0) bad.push('第 ' + (r + 1) + ' 行少 ' + (-d) + ' 列');
        else if (d > 0) bad.push('第 ' + (r + 1) + ' 行多 ' + d + ' 列');
      }
      return bad;
    }

    fixBtn.addEventListener('click', function () {
      var cols = colCount(), r;
      for (r = 0; r < rows.length; r++) {
        while (rows[r].length < cols) rows[r].push('');
      }
      if (activeTab === 'grid') renderGrid();
      regen();
      miniToast('已补齐空列');
    });

    /* ---------- 主流程 ---------- */
    function currentOpts() {
      return {
        header: optHeader.box.checked,
        trim: optTrim.box.checked,
        escapePipe: optEscape.box.checked,
        br: optBr.box.checked,
        aligns: alignSel.map(function (s) { return s.value; })
      };
    }

    function regen() {
      if (activeTab === 'md') { regenReverse(); return; }
      mdOut.textContent = '';
      outMsg.textContent = '';
      warnAlert.hidden = true;
      pvWrap.hidden = true;
      while (pvTable.firstChild) pvTable.removeChild(pvTable.firstChild);
      if (!rows.length) { outMsg.textContent = '等待输入…'; return; }
      var cols = colCount();
      syncAlignUI(cols);
      var bad = mismatchList(cols);
      if (bad.length) {
        warnText.textContent = '行列数不一致：' + bad.join('；') + '。';
        warnAlert.hidden = false;
      }
      var opts = currentOpts();
      mdOut.textContent = buildMarkdown(rows, opts);
      outMsg.textContent = rows.length + ' 行 × ' + cols + ' 列' +
        (inputBig ? ' · 内容较大，处理可能稍慢' : '');
      renderPreview(opts);
    }

    function regenReverse() {
      csvOut.textContent = '';
      csvMsg.textContent = '';
      csvErr.textContent = '';
      var src = mdIn.value;
      inputBig = src.length > BIG_INPUT;
      if (!src.replace(/^\s+|\s+$/g, '')) { csvMsg.textContent = '等待输入…'; return; }
      var parsed = parseMarkdownTable(src);
      if (!parsed.rows.length) {
        csvErr.textContent = '未识别到 Markdown 表格（需至少一行包含 | 的内容）。';
        return;
      }
      var delim = mdFmtSel.value === 'tsv' ? '\t' : ',';
      var lines = [], r, c, cols = 0;
      for (r = 0; r < parsed.rows.length; r++) {
        if (parsed.rows[r].length > cols) cols = parsed.rows[r].length;
      }
      for (r = 0; r < parsed.rows.length; r++) {
        var cells = [];
        for (c = 0; c < parsed.rows[r].length; c++) cells.push(csvField(parsed.rows[r][c], delim));
        lines.push(cells.join(delim));
      }
      csvOut.textContent = lines.join('\n');
      csvMsg.textContent = parsed.rows.length + ' 行 × ' + cols + ' 列' +
        (parsed.skipped ? '，已忽略 ' + parsed.skipped + ' 行对齐分隔行' : '') +
        (inputBig ? ' · 内容较大，处理可能稍慢' : '');
    }

    var onMdInput = debounce(regen, 100);
    mdIn.addEventListener('input', onMdInput);

    /* ---------- 复制 ---------- */
    copyMdBtn.addEventListener('click', function () {
      copyText(mdOut.textContent, function (good) {
        miniToast(good ? '已复制到剪贴板' : '复制失败，请手动选择');
      });
    });
    copyCsvBtn.addEventListener('click', function () {
      copyText(csvOut.textContent, function (good) {
        miniToast(good ? '已复制到剪贴板' : '复制失败，请手动选择');
      });
    });

    /* ---------- 分段切换 ---------- */
    function switchTab(id) {
      activeTab = id;
      var k;
      for (k in tabBtns) {
        if (Object.prototype.hasOwnProperty.call(tabBtns, k)) {
          tabBtns[k].setAttribute('aria-selected', k === id ? 'true' : 'false');
        }
      }
      var isMd = id === 'md';
      pastePane.style.display = id === 'paste' ? '' : 'none';
      gridPane.style.display = id === 'grid' ? '' : 'none';
      mdPane.style.display = isMd ? '' : 'none';
      optsWrap.style.display = isMd ? 'none' : '';
      mdOutBlock.style.display = isMd ? 'none' : '';
      csvOutBlock.style.display = isMd ? '' : 'none';
      if (id === 'grid' && !rows.length) {
        rows = [['', '', ''], ['', '', ''], ['', '', '']];
      }
      if (id === 'grid') renderGrid();
      regen();
    }

    /* ---------- 组装 ---------- */
    body.appendChild(tabs);
    body.appendChild(pastePane);
    body.appendChild(gridPane);
    body.appendChild(mdPane);
    body.appendChild(optsWrap);
    body.appendChild(outWrap);
    regen();
  }

  /* ---------- 登记（tool-page.js v9 合并 FUO_TOOL_DEFS 后调用 render） ---------- */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.mdtable = {
    name: 'Markdown 表格生成器',
    tone: 'tone-green',
    desc: '粘贴 CSV/TSV 或编辑表格，生成对齐的 Markdown 表格，支持反向转换',
    svg: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M3.5 9.5h17M9.5 9.5v10M3.5 14.5h17" stroke="currentColor" stroke-width="1.8" fill="none"/>',
    render: render
  };
})();
