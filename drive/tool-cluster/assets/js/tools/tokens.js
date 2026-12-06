/* =====================================================
 * Fuo Tools · Token 估算与上下文预算（tokens.js）
 * -----------------------------------------------------
 * E3 Token 估算器 + E2 上下文预算 + F3 AI 裁剪建议（可选），
 * 一个工具、两种模式（.tc-tabs 切换）。
 *   · 全部统计与估算在浏览器本地完成，不发任何请求；
 *   · AI 增强入口默认隐藏，仅站点接入 /api/ai 后端
 *     （FUO_AI.available() 为 true）时显示，点击后才联网；
 *   · AI 只做「哪些片段与目标无关、可删减」的裁剪建议，
 *     不宣称能精确计数 token。
 * ===================================================== */
;(function () {
  'use strict';

  /* =====================================================
   * 一、启发式系数（常量区）——估算的唯一调参处
   * -----------------------------------------------------
   * 把文本拆成 4 类可数单元，分别乘「每单元 token 系数」，
   * 低 / 基准 / 高三档给出区间。不同模型族只调整这里：
   *   · 拉丁单词  ：英文平均每词 ≈1.33 token（cl100k 常用词多合并）
   *   · CJK 汉字  ：cl100k 约 0.6~1.1；o200k（GPT-4o）更省约 0.55~0.85；
   *                 GLM / DeepSeek 等中文语料加权分词约 0.5~0.85
   *   · 数字串    ：BPE 常按约 3 位一组切分，平均每串 ≈0.5 token
   *   · 标点/符号 ：半角标点多为 1 个/个，常见组合略省，取 ≈0.5
   * 启发式误差约 ±10%~20%，精确值需对应 tokenizer 实测。
   * ===================================================== */
  var FAMILIES = [
    { id: 'gpt4o',  label: 'GPT-4o（o200k_har）',          word: [1.15, 1.30, 1.45], cjk: [0.55, 0.70, 0.85], num: [0.40, 0.50, 0.62], punct: [0.35, 0.45, 0.60] },
    { id: 'cl100k', label: 'cl100k（GPT-3.5 / GPT-4）',     word: [1.20, 1.33, 1.50], cjk: [0.60, 0.85, 1.10], num: [0.40, 0.55, 0.70], punct: [0.40, 0.55, 0.70] },
    { id: 'claude', label: 'Claude',                        word: [1.20, 1.35, 1.55], cjk: [0.60, 0.80, 1.05], num: [0.40, 0.55, 0.70], punct: [0.40, 0.55, 0.70] },
    { id: 'gemini', label: 'Gemini',                        word: [1.15, 1.30, 1.50], cjk: [0.55, 0.75, 1.00], num: [0.40, 0.50, 0.65], punct: [0.40, 0.50, 0.65] },
    { id: 'glm',    label: 'GLM / DeepSeek（中文优化）',     word: [1.15, 1.28, 1.45], cjk: [0.50, 0.65, 0.85], num: [0.40, 0.50, 0.60], punct: [0.35, 0.45, 0.60] }
  ];

  /* 模型上下文窗口（token） */
  var CONTEXT_WINDOWS = [
    { label: '8K（8,192）',      value: '8192' },
    { label: '32K（32,768）',    value: '32768' },
    { label: '128K（131,072）',  value: '131072' },
    { label: '200K（204,800）',  value: '204800' },
    { label: '1M（1,048,576）',  value: '1048576' },
    { label: '自定义…',          value: 'custom' }
  ];

  /* 片段相关性选项（value / 文案 / 颜色，用于占比条与汇总） */
  var RELEVANCE = [
    { value: 'rel',   label: '相关' },
    { value: 'bg',    label: '背景参考' },
    { value: 'irrel', label: '无关' }
  ];

  /* 占比条配色（system / 相关 / 背景 / 无关 / 历史 / 预留） */
  var SEG_COLORS = { sys: '#8b9cf7', rel: '#2dd4bf', bg: '#7aa2c9', irrel: '#f87171', history: '#f4b942', reserve: '#94a3b8' };

  var EST_DISCLAIMER = '启发式估算，误差约 ±10%~20%，精确值需对应 tokenizer 实测';

  /* ===================== 通用小函数 ===================== */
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

  function makeSelect(options, value) {
    var s = document.createElement('select');
    s.className = 'tf-input mono';
    for (var i = 0; i < options.length; i++) {
      var o = document.createElement('option');
      o.value = options[i].value;
      o.textContent = options[i].label;
      if (options[i].value === value) o.selected = true;
      s.appendChild(o);
    }
    return s;
  }

  function makeNumInput(min, value, ph, max) {
    var i = document.createElement('input');
    i.type = 'number';
    i.className = 'tf-input mono';
    i.min = String(min);
    if (max != null) i.max = String(max);
    i.step = '1';
    i.value = String(value);
    if (ph) i.placeholder = ph;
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

  function miniToast(text) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = text;
    t.hidden = false;
    clearTimeout(miniToast._t);
    miniToast._t = setTimeout(function () { t.hidden = true; }, 1600);
  }

  function debounce(fn, ms) {
    var t = 0;
    return function () {
      clearTimeout(t);
      t = setTimeout(fn, ms);
    };
  }

  function empty(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  /* 显隐控制：部分类（如 label.tf、.tc-alert）自带 display:flex，会盖过 UA 的 [hidden]，
     所以 hidden 属性与 inline display 同时设置，双保险 */
  function hideEl(el, hidden) {
    el.hidden = !!hidden;
    el.style.display = hidden ? 'none' : '';
  }

  function fmt(n) { /* 千分位 */
    n = Math.round(n);
    var neg = n < 0; if (neg) n = -n;
    var s = String(n), out = '';
    while (s.length > 3) { out = ',' + s.slice(-3) + out; s = s.slice(0, -3); }
    return (neg ? '-' : '') + s + out;
  }

  function fmtPct(x) { return (Math.round(x * 1000) / 10) + '%'; }

  function fmtMoney(v) {
    if (v >= 100) return v.toFixed(2);
    if (v >= 1) return v.toFixed(4);
    if (v >= 0.0001) return v.toFixed(6);
    return v.toPrecision(3);
  }

  function clampInt(v, min, max, dflt) {
    var n = parseInt(v, 10);
    if (isNaN(n)) return dflt;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  /* ===================== 统计与估算 ===================== */
  var RE_WORD = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;                 /* 拉丁单词（含 don't 类缩写） */
  var RE_NUM  = /[0-9]+(?:[.,][0-9]+)*/g;                       /* 数字串（3.14 / 1,000 各算一串） */
  var RE_CJK  = /[\u3040-\u30ff\u31f0-\u31ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g; /* CJK 汉字 / 假名 / 扩展 */

  /* 统计文本：字符数（总/不含空白）、行数、拉丁单词、CJK 汉字、数字串、标点/符号 */
  function countText(text) {
    text = String(text == null ? '' : text);
    var words = text.match(RE_WORD) || [];
    var nums = text.match(RE_NUM) || [];
    var cjk = text.match(RE_CJK) || [];
    var rest = text.replace(RE_WORD, '').replace(RE_NUM, '').replace(RE_CJK, '');
    var punct = rest.replace(/\s/g, '').length; /* 剩下不可归类的非空白字符 = 标点/符号（含全角标点、emoji 等） */
    return {
      chars: text.length,
      charsNoWs: text.replace(/\s/g, '').length,
      lines: text ? text.split(/\r\n|\r|\n/).length : 0,
      words: words.length,
      cjk: cjk.length,
      nums: nums.length,
      punct: punct
    };
  }

  /* 按系数估算 token：idx 0=低 / 1=基准 / 2=高 */
  function estFromCount(c, fam, idx) {
    return Math.round(c.words * fam.word[idx] + c.cjk * fam.cjk[idx] + c.nums * fam.num[idx] + c.punct * fam.punct[idx]);
  }

  function relLabel(v) {
    for (var i = 0; i < RELEVANCE.length; i++) if (RELEVANCE[i].value === v) return RELEVANCE[i].label;
    return RELEVANCE[0].label;
  }

  /* =====================================================
   * 工具定义（由 tool-page.js v9 合并进注册表）
   * ===================================================== */
  var api = {}; /* render 填充，accept / 链式跳转时调用 */

  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.tokens = {

    name: 'Token 估算与上下文预算',
    tone: 'tone-violet',
    desc: '按字符/词数估算 token 区间，拆解上下文预算占比并预警',

    /* 三行文本 + 底部三段容量条：文本 → 分段预算 */
    svg: '<path d="M4.5 5.5h15M4.5 9.5h15M4.5 13.5h9M4.5 18.5h5M11 18.5h3M16 18.5h3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',

    render: function (body) {

      /* ---------- 模式切换（.tc-tabs） ---------- */
      var tabs = h('div', 'tc-tabs');
      tabs.setAttribute('role', 'tablist');
      tabs.setAttribute('aria-label', '工具模式');
      var tabEst = h('button', null, 'Token 估算器');
      var tabBud = h('button', null, '上下文预算');
      tabEst.type = 'button'; tabBud.type = 'button';
      tabEst.setAttribute('role', 'tab');
      tabBud.setAttribute('role', 'tab');
      tabEst.id = 'tokens-tab-est';
      tabBud.id = 'tokens-tab-budget';
      var panelEst = h('div');
      var panelBud = h('div');
      panelEst.id = 'tokens-panel-est';
      panelBud.id = 'tokens-panel-budget';
      panelEst.setAttribute('role', 'tabpanel');
      panelBud.setAttribute('role', 'tabpanel');
      panelEst.setAttribute('aria-labelledby', tabEst.id);
      panelBud.setAttribute('aria-labelledby', tabBud.id);
      tabEst.setAttribute('aria-controls', panelEst.id);
      tabBud.setAttribute('aria-controls', panelBud.id);
      tabs.appendChild(tabEst);
      tabs.appendChild(tabBud);

      /* ---------- 共享：模型分词族 ---------- */
      var famSel = makeSelect(FAMILIES.map(function (f) { return { value: f.id, label: f.label }; }), FAMILIES[0].id);
      function currentFamily() {
        for (var i = 0; i < FAMILIES.length; i++) if (FAMILIES[i].id === famSel.value) return FAMILIES[i];
        return FAMILIES[0];
      }

      /* =====================================================
       * 模式一：Token 估算器
       * ===================================================== */
      var estTa = document.createElement('textarea');
      estTa.className = 'tf-area grow';
      estTa.rows = 8;
      estTa.spellcheck = false;
      estTa.placeholder = '粘贴任意中英文文本，输入即时估算…';

      var priceIn = makeNumInput(0, '', '如 2.5 = 2.5 元 / 百万 token；留空则不估算费用');

      var estResult = h('div');
      estResult.setAttribute('aria-live', 'polite');
      var estKv = h('dl', 'tc-kv');
      var estMsg = h('p', 'tf-msg', '');
      estResult.appendChild(estKv);

      var estCopy = makeBtn('复制统计结果', true);

      function kvRow(dl, k, v) {
        dl.appendChild(h('dt', null, k));
        dl.appendChild(h('dd', 'mono', v));
      }

      function readPrice() {
        var v = parseFloat(priceIn.value);
        return (isFinite(v) && v > 0) ? v : 0;
      }

      function computeEst() {
        var fam = currentFamily();
        var c = countText(estTa.value);
        empty(estKv);
        if (!c.chars) {
          estMsg.textContent = '在上方粘贴文本后即时估算（输入防抖 120ms）。';
          return;
        }
        var lo = estFromCount(c, fam, 0);
        var base = estFromCount(c, fam, 1);
        var hi = estFromCount(c, fam, 2);
        kvRow(estKv, '总字符数', fmt(c.chars));
        kvRow(estKv, '字符数（不含空白）', fmt(c.charsNoWs));
        kvRow(estKv, '行数', fmt(c.lines));
        kvRow(estKv, '拉丁单词', fmt(c.words) + ' 词');
        kvRow(estKv, 'CJK 汉字 / 假名', fmt(c.cjk) + ' 字');
        kvRow(estKv, '数字串', fmt(c.nums) + ' 串');
        kvRow(estKv, '标点 / 符号', fmt(c.punct) + ' 个');
        kvRow(estKv, 'Token 估算 · 低', '≈ ' + fmt(lo));
        kvRow(estKv, 'Token 估算 · 基准', '≈ ' + fmt(base));
        kvRow(estKv, 'Token 估算 · 高', '≈ ' + fmt(hi));
        var price = readPrice();
        if (price > 0) kvRow(estKv, '费用估算（基准 × 单价）', '≈ ' + fmtMoney(base * price / 1000000));
        estMsg.textContent = fam.label + ' · ' + EST_DISCLAIMER;
      }

      function buildEstReport() {
        var fam = currentFamily();
        var c = countText(estTa.value);
        var lo = estFromCount(c, fam, 0);
        var base = estFromCount(c, fam, 1);
        var hi = estFromCount(c, fam, 2);
        var lines = [
          'Token 估算报告（' + fam.label + '）',
          EST_DISCLAIMER + '。',
          '总字符数：' + fmt(c.chars),
          '字符数（不含空白）：' + fmt(c.charsNoWs),
          '行数：' + fmt(c.lines),
          '拉丁单词：' + fmt(c.words),
          'CJK 汉字 / 假名：' + fmt(c.cjk),
          '数字串：' + fmt(c.nums),
          '标点 / 符号：' + fmt(c.punct),
          'Token 估算区间：' + fmt(lo) + ' ~ ' + fmt(hi) + '（基准 ' + fmt(base) + '）'
        ];
        var price = readPrice();
        if (price > 0) lines.push('费用估算：≈ ' + fmtMoney(base * price / 1000000) + '（单价 ' + price + ' / 百万 token，按基准值）');
        return lines.join('\n');
      }

      estCopy.addEventListener('click', function () {
        if (!String(estTa.value || '').trim()) { miniToast('先粘贴要估算的文本'); return; }
        copyText(buildEstReport(), function (good) {
          miniToast(good ? '已复制统计结果' : '复制失败，请手动选择');
        });
      });

      /* 面板一 DOM */
      panelEst.appendChild(fieldRow('输入文本', estTa));
      panelEst.appendChild(fieldRow('每百万 token 单价（可选，留空不估算）', priceIn));
      panelEst.appendChild(btnRow(estCopy));
      panelEst.appendChild(estResult);
      panelEst.appendChild(estMsg);

      /* =====================================================
       * 模式二：上下文预算
       * ===================================================== */
      var sysTa = document.createElement('textarea');
      sysTa.className = 'tf-area';
      sysTa.rows = 4;
      sysTa.spellcheck = false;
      sysTa.placeholder = '例如：你是资深前端工程师，请只依据提供的资料回答部署问题……';

      /* ---- 资料片段列表 ---- */
      var frags = []; /* {row, nameIn, ta, sel, fileInput} */
      var fragList = h('div');

      /* 输入即时计算（120ms 防抖）。注意：必须先于下方所有 addEventListener('input', schedBud) 
         的绑定块赋值——var 提升会把未赋值的 schedBud 传给 addEventListener 而静默失效 */
      var schedBud = debounce(computeBud, 120);

      var addBtn = makeBtn('添加片段');
      var addFileBtn = makeBtn('从文件添加');

      function bindFragInput(frag) {
        frag.ta.addEventListener('input', schedBud);
        frag.sel.addEventListener('change', schedBud);
      }

      function readFileInto(frag, file) {
        if (!file) return;
        var fr = new FileReader(); /* 本地读取，不上传 */
        fr.onload = function () {
          frag.ta.value = String(fr.result == null ? '' : fr.result);
          if (!frag.nameIn.value.trim()) frag.nameIn.value = file.name;
          frag.ta.dispatchEvent(new Event('input', { bubbles: true }));
          miniToast('已读入 ' + file.name + '（本地读取，不上传）');
        };
        fr.onerror = function () { miniToast('读取文件失败'); };
        fr.readAsText(file);
      }

      function addFragment() {
        var row = h('div');
        row.style.cssText = 'margin:0 0 12px;padding:10px 12px 12px;border:1px solid var(--border);border-radius:12px';

        var nameIn = document.createElement('input');
        nameIn.type = 'text';
        nameIn.className = 'tf-input mono';
        nameIn.placeholder = '如 deploy.md / 会议纪要';

        var ta = document.createElement('textarea');
        ta.className = 'tf-area';
        ta.rows = 4;
        ta.spellcheck = false;
        ta.placeholder = '粘贴片段内容，或用下方按钮从本机文本文件读入…';

        var sel = makeSelect(RELEVANCE, 'rel');
        var loadBtn = makeBtn('从文件读入');
        var delBtn = makeBtn('删除片段');

        var fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.txt,.md,.markdown,.json,.csv,.log,.yml,.yaml,.xml,.html,.css,.js,.ts,.py,text/*';
        fileInput.style.display = 'none';

        var frag = { row: row, nameIn: nameIn, ta: ta, sel: sel, fileInput: fileInput };

        loadBtn.addEventListener('click', function () { fileInput.click(); });
        fileInput.addEventListener('change', function () {
          readFileInto(frag, fileInput.files && fileInput.files[0]);
          fileInput.value = ''; /* 允许重复选择同一文件 */
        });
        delBtn.addEventListener('click', function () {
          for (var i = 0; i < frags.length; i++) if (frags[i] === frag) { frags.splice(i, 1); break; }
          if (row.parentNode) row.parentNode.removeChild(row);
          schedBud();
        });

        row.appendChild(fieldRow('片段名称', nameIn));
        row.appendChild(fieldRow('片段内容', ta));
        row.appendChild(fieldRow('相关性', sel));
        row.appendChild(btnRow(loadBtn, delBtn));
        row.appendChild(fileInput);
        fragList.appendChild(row);
        frags.push(frag);
        bindFragInput(frag);
        return frag;
      }

      addBtn.addEventListener('click', function () { addFragment(); });
      addFileBtn.addEventListener('click', function () {
        var frag = addFragment();
        frag.fileInput.click(); /* 同一用户手势内触发选择器 */
      });

      /* ---- 对话历史 / 窗口 / 预留 ---- */
      var turnsIn = makeNumInput(0, 0, '已发生的对话往返次数', 1000000);
      var perTurnIn = makeNumInput(0, 250, '一轮新增消息的平均 token，可先用估算器测一段', 10000000);
      var winSel = makeSelect(CONTEXT_WINDOWS, '8192');
      var customIn = makeNumInput(1, 131072, '窗口大小（token）', 100000000);
      var customWrap = fieldRow('自定义窗口（token）', customIn);
      hideEl(customWrap, true);
      var reserveIn = makeNumInput(0, 1000, '为模型输出预留的 token，默认 1000', 100000000);

      winSel.addEventListener('change', function () {
        hideEl(customWrap, winSel.value !== 'custom');
        schedBud();
      });
      customIn.addEventListener('input', schedBud);
      turnsIn.addEventListener('input', schedBud);
      perTurnIn.addEventListener('input', schedBud);
      reserveIn.addEventListener('input', schedBud);
      sysTa.addEventListener('input', schedBud);

      /* ---- 结果区 ---- */
      var budResult = h('div');
      budResult.setAttribute('aria-live', 'polite');

      var legend = h('div');
      legend.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px';

      var bar = h('div', 'tc-bar');
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', '上下文构成占比条');

      var tableWrap = h('div', 'tc-table-wrap');
      var table = h('table', 'tc-table');
      tableWrap.appendChild(table);

      var alerts = h('div');
      alerts.style.cssText = 'display:grid;gap:8px;margin:12px 0';

      var growthTitle = h('p', 'tf-label mono', '上下文成本增长（每轮请求都要重发全部内容）');
      growthTitle.style.margin = '16px 0 8px';
      var growthWrap = h('div', 'tc-table-wrap');
      var growthTable = h('table', 'tc-table');
      growthWrap.appendChild(growthTable);
      var growthNote = h('p', 'tf-msg', '');
      growthNote.style.margin = '8px 0 0';

      var suggTitle = h('p', 'tf-label mono', '优化建议');
      suggTitle.style.margin = '16px 0 8px';
      var suggRows = h('div', 'tc-rows');

      var budCopy = makeBtn('复制预算报告');

      function makeChip(cls, text) {
        return h('span', 'tc-chip' + (cls ? ' ' + cls : ''), text);
      }

      function alertEl(cls, strong, text) {
        var a = h('div', 'tc-alert' + (cls ? ' ' + cls : ''));
        if (strong) a.appendChild(h('b', null, strong));
        if (text) a.appendChild(document.createTextNode(text));
        return a;
      }

      function theadOf(cols) {
        var tr = h('tr');
        for (var i = 0; i < cols.length; i++) tr.appendChild(h('th', null, cols[i]));
        var th = h('thead');
        th.appendChild(tr);
        return th;
      }

      function computeBud() {
        var fam = currentFamily();

        var sysToks = estFromCount(countText(sysTa.value), fam, 1);
        var rel = 0, bg = 0, irrel = 0, fragNonEmpty = 0;
        for (var i = 0; i < frags.length; i++) {
          var t = estFromCount(countText(frags[i].ta.value), fam, 1);
          if (t > 0) fragNonEmpty++;
          if (frags[i].sel.value === 'bg') bg += t;
          else if (frags[i].sel.value === 'irrel') irrel += t;
          else rel += t;
        }

        var turns = clampInt(turnsIn.value, 0, 1000000, 0);
        var perTurn = clampInt(perTurnIn.value, 0, 10000000, 0);
        var history = turns * perTurn;
        var reserve = clampInt(reserveIn.value, 0, 100000000, 1000);
        var win = winSel.value === 'custom' ? clampInt(customIn.value, 0, 100000000, 0) : parseInt(winSel.value, 10) || 0;

        var total = sysToks + rel + bg + irrel + history + reserve;
        function pct(x) { return total > 0 ? x / total : 0; }
        var winRatio = win > 0 ? total / win : 0;

        var segs = [
          { key: 'sys',     label: 'System 指令', v: sysToks },
          { key: 'rel',     label: '相关资料',     v: rel },
          { key: 'bg',      label: '背景参考',     v: bg },
          { key: 'irrel',   label: '无关资料',     v: irrel },
          { key: 'history', label: '对话历史',     v: history },
          { key: 'reserve', label: '预留输出',     v: reserve }
        ];

        /* 占比条 + 图例（每段一个 <i>，背景色 + flex 比例） */
        empty(bar);
        empty(legend);
        for (var s = 0; s < segs.length; s++) {
          if (segs[s].v <= 0) continue;
          var seg = document.createElement('i');
          seg.style.background = SEG_COLORS[segs[s].key];
          seg.style.flex = String(segs[s].v);
          bar.appendChild(seg);
          var chip = makeChip('', '');
          var dot = document.createElement('i');
          dot.style.cssText = 'width:10px;height:10px;border-radius:3px;display:inline-block;background:' + SEG_COLORS[segs[s].key];
          chip.appendChild(dot);
          chip.appendChild(document.createTextNode(segs[s].label + ' ' + fmtPct(pct(segs[s].v))));
          legend.appendChild(chip);
        }
        if (total <= 0) {
          var placeholderSeg = document.createElement('i');
          placeholderSeg.style.background = 'transparent';
          placeholderSeg.style.flex = '1';
          bar.appendChild(placeholderSeg);
        }

        /* 分类明细表 */
        empty(table);
        table.appendChild(theadOf(['类别', 'Token 估算', '占比', '状态']));
        var tb = h('tbody');
        function bodyRow(label, v, chip) {
          var tr = h('tr');
          var td1 = h('td', null, label);
          var td2 = h('td', null, '');
          td2.appendChild(h('code', 'mono', '≈ ' + fmt(v)));
          var td3 = h('td', null, '');
          td3.appendChild(h('code', 'mono', fmtPct(pct(v))));
          var td4 = h('td', null, '');
          td4.appendChild(chip);
          tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3); tr.appendChild(td4);
          tb.appendChild(tr);
        }
        bodyRow('System 指令', sysToks, makeChip(sysToks > 0 ? 'is-ok' : '', sysToks > 0 ? '已填写' : '未填写'));
        bodyRow('相关资料', rel, makeChip(rel > 0 ? 'is-ok' : '', rel > 0 ? '正常' : '空'));
        bodyRow('背景参考', bg, makeChip(bg > 0 ? '' : '', bg > 0 ? '留意占比' : '空'));
        bodyRow('无关资料', irrel, makeChip(irrel > 0 ? 'is-warn' : 'is-ok', irrel > 0 ? '建议删除' : '无'));
        bodyRow('对话历史', history, makeChip(pct(history) > 0.5 ? 'is-warn' : '', history > 0 ? (pct(history) > 0.5 ? '考虑压缩' : '正常') : '无'));
        bodyRow('预留输出', reserve, makeChip(reserve > 0 ? '' : 'is-warn', reserve > 0 ? '已预留' : '未预留'));
        var totalTr = h('tr');
        var ttd1 = h('td', null, '合计需求');
        var ttd2 = h('td', null, ''); ttd2.appendChild(h('code', 'mono', '≈ ' + fmt(total)));
        var ttd3 = h('td', null, '');
        ttd3.appendChild(h('code', 'mono', win > 0 ? '窗口 ' + fmtPct(winRatio) : '窗口未设置'));
        var ttd4 = h('td', null, '');
        ttd4.appendChild(makeChip(winRatio > 1 ? 'is-err' : (winRatio > 0.8 ? 'is-warn' : 'is-ok'),
          winRatio > 1 ? '超出窗口' : (winRatio > 0.8 ? '接近上限' : '健康')));
        totalTr.appendChild(ttd1); totalTr.appendChild(ttd2); totalTr.appendChild(ttd3); totalTr.appendChild(ttd4);
        tb.appendChild(totalTr);
        table.appendChild(tb);

        /* 预警（.tc-alert） */
        empty(alerts);
        if (win <= 0) {
          alerts.appendChild(alertEl('is-warn', '窗口未设置：', '请在上方选择或自定义模型上下文窗口，才能计算占比与预警。'));
        } else if (winRatio > 1) {
          alerts.appendChild(alertEl('is-err', '超出窗口：', '需求已占窗口的 ' + fmtPct(winRatio) + '（>100%），请求会被截断或直接拒绝。'));
        } else if (winRatio > 0.8) {
          alerts.appendChild(alertEl('is-warn', '接近上限：', '需求已占窗口的 ' + fmtPct(winRatio) + '（>80%），长回复可能被压缩，建议先削减上下文。'));
        }
        if (irrel > 0 && pct(irrel) > 0.3) {
          alerts.appendChild(alertEl('is-warn', '无关资料占比过高：', '无关内容占 ' + fmtPct(pct(irrel)) + '（>30%），会稀释指令信号，指令遵循与回答质量可能下降，建议删除无关内容。'));
        }
        if (history > 0 && pct(history) > 0.5) {
          alerts.appendChild(alertEl('is-warn', '对话历史占比过高：', '历史占 ' + fmtPct(pct(history)) + '（>50%），建议把早期对话总结成要点后再放入，压缩历史。'));
        }
        if (!sysTa.value.trim()) {
          alerts.appendChild(alertEl('', '提示：', '尚未填写目标与任务说明（System），没有它资料的相关性无从判断。'));
        }
        if (frags.length === 0) {
          alerts.appendChild(alertEl('', '提示：', '尚未添加资料片段——可以用「从文件添加」把本机文本文件读进来（仅本地读取）。'));
        } else if (fragNonEmpty === 0) {
          alerts.appendChild(alertEl('', '提示：', '已添加 ' + frags.length + ' 个片段，但内容都还是空的。'));
        }
        if (!alerts.firstChild) {
          alerts.appendChild(alertEl('is-ok', '预算健康：', '总需求占窗口 ' + fmtPct(winRatio) + '，各类配比暂无明显风险。'));
        }

        /* 上下文成本增长（O(T²)）：Σ ≈ T × 每轮新增 × (T+1) / 2 + T × 固定部分 */
        var fixedPart = sysToks + rel + bg + irrel + reserve; /* 每轮都重发的固定内容 + 预留输出 */
        empty(growthTable);
        growthTable.appendChild(theadOf(['对话轮数', '累计处理 token（每轮重发全部内容）']));
        var gtb = h('tbody');
        var rounds = [10, 20, 50, 100, 200];
        for (var r = 0; r < rounds.length; r++) {
          var T = rounds[r];
          var cum = T * fixedPart + perTurn * T * (T + 1) / 2;
          var gtr = h('tr');
          var gtd1 = h('td', null, ''); gtd1.appendChild(h('code', 'mono', fmt(T) + ' 轮'));
          var gtd2 = h('td', null, ''); gtd2.appendChild(h('code', 'mono', '≈ ' + fmt(cum)));
          gtr.appendChild(gtd1); gtr.appendChild(gtd2);
          gtb.appendChild(gtr);
        }
        growthTable.appendChild(gtb);
        growthNote.textContent = '每轮请求都把 System、资料与全部历史重新发送一遍：累计处理量 ≈ 轮数 × 每轮新增 × (轮数 + 1) ÷ 2 + 轮数 × 固定部分，随轮数平方级（O(T²)）增长——这就是长对话越聊越慢、越聊越贵的原因。';

        /* 优化建议：只显示当前适用的可操作条目 */
        empty(suggRows);
        var tips = [];
        if (irrel > 0) tips.push(['删除无关片段', '无关资料约 ' + fmt(irrel) + ' token（占 ' + fmtPct(pct(irrel)) + '）。与目标无关的内容直接删除，优先级最高。']);
        if (history > 0 && pct(history) > 0.3) tips.push(['总结压缩对话历史', '历史已占 ' + fmtPct(pct(history)) + '。把早期对话总结成要点放入 System，或只保留最近 N 轮原文。']);
        if (bg > 0 && pct(bg) > 0.35) tips.push(['背景资料降为摘要', '背景参考占 ' + fmtPct(pct(bg)) + '。压成一段摘要，或改为按需检索（RAG）而不是整段塞入。']);
        if (sysToks > 0 && pct(sysToks) > 0.3) tips.push(['精简 System 指令', 'System 已占 ' + fmtPct(pct(sysToks)) + '。合并重复约束、删掉冗长示例，规范类文本可挪到资料区按需引用。']);
        if (win > 0 && winRatio > 0.8) tips.push(['削减内容或换更大窗口', '总需求已达窗口的 ' + fmtPct(winRatio) + '。先按上面的建议削减，再考虑检索式注入或更大窗口的模型。']);
        if (tips.length === 0) tips.push(['当前配比健康', '各类占比暂无明显风险，可保持现状。']);
        for (var p = 0; p < tips.length; p++) {
          var rowEl = h('div', 'tc-row');
          rowEl.appendChild(h('b', null, tips[p][0]));
          rowEl.appendChild(h('span', null, tips[p][1]));
          suggRows.appendChild(rowEl);
        }
      }

      function buildBudReport() {
        var fam = currentFamily();
        var sysToks = estFromCount(countText(sysTa.value), fam, 1);
        var rel = 0, bg = 0, irrel = 0;
        for (var i = 0; i < frags.length; i++) {
          var t = estFromCount(countText(frags[i].ta.value), fam, 1);
          if (frags[i].sel.value === 'bg') bg += t;
          else if (frags[i].sel.value === 'irrel') irrel += t;
          else rel += t;
        }
        var turns = clampInt(turnsIn.value, 0, 1000000, 0);
        var perTurn = clampInt(perTurnIn.value, 0, 10000000, 0);
        var history = turns * perTurn;
        var reserve = clampInt(reserveIn.value, 0, 100000000, 1000);
        var win = winSel.value === 'custom' ? clampInt(customIn.value, 0, 100000000, 0) : parseInt(winSel.value, 10) || 0;
        var total = sysToks + rel + bg + irrel + history + reserve;
        function pc(x) { return total > 0 ? fmtPct(x / total) : '0%'; }

        var lines = [
          '上下文预算报告（' + fam.label + '，' + EST_DISCLAIMER + '）',
          '上下文窗口：' + fmt(win) + ' token',
          'System 指令：≈ ' + fmt(sysToks) + '（' + pc(sysToks) + '）',
          '相关资料：≈ ' + fmt(rel) + '（' + pc(rel) + '）',
          '背景参考：≈ ' + fmt(bg) + '（' + pc(bg) + '）',
          '无关资料：≈ ' + fmt(irrel) + '（' + pc(irrel) + '）',
          '对话历史：≈ ' + fmt(history) + '（' + pc(history) + '，' + fmt(turns) + ' 轮 × ' + fmt(perTurn) + ' token/轮）',
          '预留输出：≈ ' + fmt(reserve) + '（' + pc(reserve) + '）',
          '合计需求：≈ ' + fmt(total) + (win > 0 ? '（窗口的 ' + fmtPct(total / win) + '）' : '（窗口未设置）'),
          '',
          '预警：'
        ];
        if (win <= 0) lines.push('- 窗口未设置，无法判断是否超窗');
        else if (total / win > 1) lines.push('- 超出窗口（' + fmtPct(total / win) + '），请求会被截断或拒绝');
        else if (total / win > 0.8) lines.push('- 需求已占窗口 ' + fmtPct(total / win) + '（>80%），接近上限');
        else lines.push('- 无');
        if (irrel > 0 && pc(irrel) > 0.3) lines.push('- 无关资料占比 ' + pc(irrel) + '（>30%），建议删除无关内容');
        if (history > 0 && pc(history) > 0.5) lines.push('- 对话历史占比 ' + pc(history) + '（>50%），建议总结压缩历史');

        lines.push('', '长对话成本增长（每轮重发全部内容，O(T²)）：');
        var fixedPart = sysToks + rel + bg + irrel + reserve;
        var rounds = [10, 20, 50, 100, 200];
        for (var r = 0; r < rounds.length; r++) {
          var T = rounds[r];
          lines.push('- ' + fmt(T) + ' 轮：≈ ' + fmt(T * fixedPart + perTurn * T * (T + 1) / 2) + ' token');
        }
        lines.push('', '说明：' + EST_DISCLAIMER + '；本报告由 Fuo Tools 在浏览器本地生成。');
        return lines.join('\n');
      }

      budCopy.addEventListener('click', function () {
        copyText(buildBudReport(), function (good) {
          miniToast(good ? '已复制预算报告' : '复制失败，请手动选择');
        });
      });

      /* ---- F3：AI 裁剪建议（默认隐藏，仅站点接入 AI 后端时显示） ---- */
      var aiZone = h('div');
      hideEl(aiZone, true);
      aiZone.style.marginTop = '16px';

      var aiWarn = alertEl('', 'AI 裁剪建议（不再是纯本地处理）：', '点击按钮后会把所填的目标与资料片段发送给站点 AI 服务。AI 只负责指出哪些片段与目标无关、可删减或压缩，不会精确计数 token。');
      var aiRunBtn = makeBtn('让 AI 分析可裁剪内容');
      var aiOut = h('pre', 'tf-out mono', '');
      hideEl(aiOut, true);
      var aiErr = h('div', 'tc-alert is-err', '');
      hideEl(aiErr, true);

      aiRunBtn.addEventListener('click', function () {
        if (!window.FUO_AI || typeof window.FUO_AI.explain !== 'function') return;
        hideEl(aiErr, true);
        hideEl(aiOut, true);
        aiRunBtn.disabled = true;
        aiRunBtn.textContent = 'AI 分析中…';
        var task = '这是一个上下文裁剪建议任务：下面是准备发给大模型的目标说明与一组资料片段（含相关性标记）。' +
          '请指出哪些片段或片段内的哪些内容与目标无关、可以删除或压缩成摘要，按优先级给出可操作的裁剪建议并简述理由。' +
          '不要精确计数 token，也不要大段复述原文。';
        var parts = ['【目标与任务说明】', sysTa.value.trim() || '（未填写）', '', '【资料片段】'];
        if (frags.length === 0) {
          parts.push('（未添加片段）');
        } else {
          for (var i = 0; i < frags.length; i++) {
            parts.push('片段 ' + (i + 1) + '「' + (frags[i].nameIn.value.trim() || '未命名') + '」 · 我标记的相关性：' + relLabel(frags[i].sel.value));
            parts.push(frags[i].ta.value.trim() || '（空）');
          }
        }
        window.FUO_AI.explain(task, parts.join('\n')).then(function (reply) {
          aiOut.textContent = String(reply || '');
          hideEl(aiOut, false);
          aiRunBtn.disabled = false;
          aiRunBtn.textContent = '再次分析';
        }, function (err) {
          empty(aiErr);
          aiErr.appendChild(h('b', null, 'AI 请求失败：'));
          aiErr.appendChild(document.createTextNode(String(err && err.message ? err.message : err)));
          hideEl(aiErr, false);
          aiRunBtn.disabled = false;
          aiRunBtn.textContent = '重试 AI 分析';
        });
      });

      function showAiZone() { hideEl(aiZone, false); }
      try {
        if (window.FUO_AI && typeof window.FUO_AI.available === 'function') {
          window.FUO_AI.available().then(function (ok) { if (ok) showAiZone(); });
          document.addEventListener('fuo-ai-state', function (e) {
            if (e && e.detail && e.detail.ok) showAiZone();
          });
        }
      } catch (e) { /* ignore */ }

      aiZone.appendChild(aiWarn);
      aiZone.appendChild(btnRow(aiRunBtn));
      aiZone.appendChild(aiOut);
      aiZone.appendChild(aiErr);

      /* 面板二 DOM */
      panelBud.appendChild(fieldRow('目标与任务说明（System prompt）', sysTa));
      var fragTitle = h('p', 'tf-label mono', '文件 / 资料片段');
      fragTitle.style.margin = '14px 0 8px';
      panelBud.appendChild(fragTitle);
      panelBud.appendChild(btnRow(addBtn, addFileBtn));
      panelBud.appendChild(fragList);
      var histTitle = h('p', 'tf-label mono', '对话历史（按轮数 × 每轮平均估算）');
      histTitle.style.margin = '14px 0 8px';
      panelBud.appendChild(histTitle);
      panelBud.appendChild(fieldRow('对话轮数', turnsIn));
      panelBud.appendChild(fieldRow('每轮平均 token（新增）', perTurnIn));
      panelBud.appendChild(fieldRow('模型上下文窗口', winSel));
      panelBud.appendChild(customWrap);
      panelBud.appendChild(fieldRow('预留输出 token', reserveIn));
      panelBud.appendChild(btnRow(budCopy));
      panelBud.appendChild(budResult);
      budResult.appendChild(legend);
      budResult.appendChild(bar);
      budResult.appendChild(tableWrap);
      budResult.appendChild(alerts);
      budResult.appendChild(growthTitle);
      budResult.appendChild(growthWrap);
      budResult.appendChild(growthNote);
      budResult.appendChild(suggTitle);
      budResult.appendChild(suggRows);
      panelBud.appendChild(aiZone);

      /* ---------- 组装 + 事件 ---------- */
      body.appendChild(tabs);
      body.appendChild(fieldRow('模型分词族（两个模式共用）', famSel));
      body.appendChild(panelEst);
      body.appendChild(panelBud);

      function switchTab(which) {
        var isEst = which === 'est';
        tabEst.setAttribute('aria-selected', isEst ? 'true' : 'false');
        tabBud.setAttribute('aria-selected', isEst ? 'false' : 'true');
        panelEst.hidden = !isEst;
        panelBud.hidden = isEst;
        /* 主操作（Ctrl/⌘+Enter）跟随当前模式 */
        if (isEst) {
          estCopy.classList.add('is-primary');
          budCopy.classList.remove('is-primary');
          estCopy.setAttribute('data-main-action', '');
          budCopy.removeAttribute('data-main-action');
        } else {
          budCopy.classList.add('is-primary');
          estCopy.classList.remove('is-primary');
          budCopy.setAttribute('data-main-action', '');
          estCopy.removeAttribute('data-main-action');
        }
      }
      tabEst.addEventListener('click', function () { switchTab('est'); });
      tabBud.addEventListener('click', function () { switchTab('budget'); });

      var schedEst = debounce(computeEst, 120); /* 输入即时计算（120ms 防抖）；schedBud 已在片段区前定义 */

      estTa.addEventListener('input', schedEst);
      priceIn.addEventListener('input', schedEst);
      famSel.addEventListener('change', function () { computeEst(); computeBud(); });

      /* 初始状态：示例片段 + 立即计算一次 */
      addFragment().nameIn.value = '相关示例';
      switchTab('est');
      computeEst();
      computeBud();

      /* 暴露给 accept()（链式跳转带入文本） */
      api.switchTab = switchTab;
      api.estTa = estTa;
      api.computeEst = computeEst;
    },

    /* 链式跳转带入文本：切到估算器 → 填入 → 立即计算 */
    accept: function (body, input) {
      try {
        if (api.switchTab) api.switchTab('est');
        if (api.estTa) api.estTa.value = String(input == null ? '' : input);
        if (api.computeEst) api.computeEst();
      } catch (e) { /* ignore */ }
    }
  };
})();
