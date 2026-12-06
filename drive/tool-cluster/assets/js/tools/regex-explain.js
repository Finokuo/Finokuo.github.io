/* =====================================================
 * Fuo Tools · 正则解释器（E4）· tools/regex-explain.js
 * -----------------------------------------------------
 * 自带递归下降的 JavaScript 正则解析器，覆盖：
 *   字面字符 / . / 转义（\d \D \w \W \s \S \b \B \n \t \r \f \v \0
 *   \xHH \uHHHH \u{…} \cX、反向引用 \1–\9 与 \k<name>）
 *   字符类 [...]（范围、取反、类内转义、\p{…} Unicode 属性类）
 *   锚点 ^ $、量词 * + ? {n} {n,} {n,m}（惰性 ?；占有量词给出中文报错）
 *   分组：捕获 / 命名 (?<name>…) / 非捕获 (?:…) /
 *         环视 (?=…) (?!…) (?<=…) (?<!…)；交替 |
 * 解析失败给出精确到字符位置的中文错误说明与修复建议。
 * 输出：分段解释 / 分组一览 / 匹配结果与高亮 / 风险提示。
 * 纯本地运行、ES5 风格、无框架；输入即时解析（120ms 防抖）。
 * ===================================================== */
(function () {
  'use strict';

  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};

  /* ---------- 私有小工具函数（等价 tool-page.js 的同名私有函数） ---------- */
  function h(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function debounce(fn, ms) {
    var t = null;
    return function () {
      if (t) clearTimeout(t);
      t = setTimeout(fn, ms);
    };
  }

  function toast(text) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, 1600);
  }

  var ICONS = {
    ok: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="m8.5 12.2 2.4 2.4 4.6-5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    warn: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 4 21 19.5H3Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/><path d="M12 10.2v4" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="12" cy="16.9" r="0.9" fill="currentColor"/></svg>',
    err: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>'
  };

  function alertEl(level, title, body) {
    var d = h('div', 'tc-alert ' + level);
    d.innerHTML = ICONS[level === 'is-warn' ? 'warn' : (level === 'is-err' ? 'err' : 'ok')];
    var box = h('div');
    box.style.minWidth = '0';
    var b = h('b', null, title);
    b.style.display = 'block';
    box.appendChild(b);
    box.appendChild(h('span', null, body));
    d.appendChild(box);
    return d;
  }

  function charOf(code) {
    if (code >= 0xD800 && code <= 0xDFFF) return '（代理区码点，单写无效）';
    if (code < 32 || (code >= 127 && code < 160)) return '（不可见字符）';
    return '「' + String.fromCharCode(code) + '」';
  }

  function hex2(n) {
    var s = n.toString(16).toUpperCase();
    while (s.length < 2) s = '0' + s;
    return s;
  }

  /* =====================================================
   * 一、递归下降解析器
   * 节点：{ type: 'seq'|'alt'|'piece'|'lit'|'dot'|'anchor'|'esc'|'class'|'group'|'quant', ... }
   * 出错：抛 { parseError:true, pos, msg, hint }（pos 为 0 起下标）
   * ===================================================== */
  var SHORT_DESC = {
    d: '任意一个数字（0–9）',
    D: '任意一个非数字字符',
    w: '任意一个单词字符（字母、数字或下划线）',
    W: '任意一个非单词字符（字母、数字、下划线以外）',
    s: '任意一个空白字符（空格、制表符、换行符等）',
    S: '任意一个非空白字符'
  };
  var CTRL_DESC = { n: '换行符（LF）', t: '制表符（Tab）', r: '回车符（CR）', f: '换页符（FF）', v: '垂直制表符（VT）', 0: 'NUL 空字符' };

  function parseRegex(src, flagsStr) {
    var i = 0;
    var groupCount = 0;
    var groups = [];             /* { num, name, raw, start } */
    var nameSet = {};
    var flagsU = flagsStr.indexOf('u') !== -1;
    var pendingNamedRefs = [];
    var backrefNodes = [];

    function fail(pos, msg, hint) {
      throw { parseError: true, pos: pos, msg: msg, hint: hint || '' };
    }
    function peek(off) { return src.charAt(i + (off || 0)); }

    /* ---- 交替 / 序列 ---- */
    function parseAlt() {
      var branches = [parseSeq()];
      while (peek() === '|') { i++; branches.push(parseSeq()); }
      if (branches.length === 1) return branches[0];
      return { type: 'alt', branches: branches };
    }

    function parseSeq() {
      var pieces = [];
      while (i < src.length) {
        var c = peek();
        if (c === '|' || c === ')') break;
        pieces.push(parsePiece());
      }
      return { type: 'seq', pieces: pieces };
    }

    /* ---- 片段 = 原子 + 可选量词 ---- */
    function parsePiece() {
      var atom = parseAtom();
      var q = null;
      var c = peek();
      if (c === '*' || c === '+' || c === '?') {
        q = { type: 'quant', kind: c, min: c === '*' || c === '?' ? 0 : 1, start: i, end: i + 1 };
        i++;
      } else if (c === '{') {
        q = tryQuantBrace();
      }
      if (q) {
        if (peek() === '?') { q.lazy = true; q.end = i + 1; i++; }
        else if (peek() === '+') {
          fail(q.start,
            '第 ' + (q.start + 1) + ' 个字符起是占有量词 ' + src.slice(q.start, i + 1) + '，JavaScript 正则不支持占有量词（*+ / ++ / ?+ / {n}+）',
            '去掉量词后面的 +；若想减少回溯，可以改写成更精确的匹配或用环视断言辅助');
        }
        q.raw = src.slice(q.start, q.end);
      }
      return { type: 'piece', atom: atom, quant: q };
    }

    /* {n} {n,} {n,m}；不是量词形状的 { 按字面处理（与引擎一致） */
    function tryQuantBrace() {
      var st = i;
      var rest = src.slice(i);
      var m = /^\{(\d+)(?:,(\d*))?\}/.exec(rest);
      if (m) {
        var min = parseInt(m[1], 10);
        var max;
        if (m[2] === undefined) max = min;
        else if (m[2] === '') max = undefined;
        else max = parseInt(m[2], 10);
        if (max !== undefined && max < min) {
          fail(st, '量词 ' + m[0] + ' 的下限 ' + min + ' 大于上限 ' + max, '把较小的数字放在前面，如 {' + max + ',' + min + '}');
        }
        i += m[0].length;
        return { type: 'quant', kind: '{', min: min, max: max, start: st, end: i };
      }
      if (/^\{[\d,]*$/.test(rest)) {
        fail(st, '第 ' + (st + 1) + ' 个字符 `{` 缺少闭合的 `}`',
          '补上 } 组成量词（如 {' + rest.replace('{', '') + '}）；若想匹配字面上的 {，请转义为 \\{');
      }
      if (/^\{\d/.test(rest) && rest.indexOf('}') !== -1) {
        fail(st, '第 ' + (st + 1) + ' 个字符 `{` 处的量词格式无效：{ 之后只能是数字、逗号与 }',
          '若想匹配字面上的 {，请转义为 \\{');
      }
      return null; /* 字面 { */
    }

    /* ---- 原子 ---- */
    function parseAtom() {
      var c = peek();
      var st = i;
      if (c === '(') return parseGroup();
      if (c === '[') return parseClass();
      if (c === '.') { i++; return { type: 'dot', start: st, end: i }; }
      if (c === '^' || c === '$') { i++; return { type: 'anchor', kind: c, start: st, end: i }; }
      if (c === '\\') return parseEscape(false);
      if (c === '*') fail(i, '第 ' + (i + 1) + ' 个字符 `*` 是量词，前面缺少要重复的内容', '量词要跟在可重复项之后，如 a*、\\d*、(ab)+');
      if (c === '+') fail(i, '第 ' + (i + 1) + ' 个字符 `+` 是量词，前面缺少要重复的内容', '量词要跟在可重复项之后，如 a+、\\d+、(ab)+');
      if (c === '?') fail(i, '第 ' + (i + 1) + ' 个字符 `?` 是量词，前面缺少要重复的内容', '量词要跟在可重复项之后，如 colou?r、\\d?');
      /* ) 由上层拦截，{ } ] 在无配对时按字面处理（与引擎一致） */
      i++;
      return { type: 'lit', ch: c, start: st, end: i };
    }

    /* ---- 分组 ---- */
    function parseGroup() {
      var st = i; /* ( 处 */
      var kind = 'cap';
      var name = null, lookDir = '', lookNeg = false;
      if (peek(1) === '?') {
        var c2 = peek(2);
        if (c2 === ':') { kind = 'nc'; i += 3; }
        else if (c2 === '=') { kind = 'look'; lookDir = 'ahead'; i += 3; }
        else if (c2 === '!') { kind = 'look'; lookDir = 'ahead'; lookNeg = true; i += 3; }
        else if (c2 === '<') {
          var c3 = peek(3);
          if (c3 === '=') { kind = 'look'; lookDir = 'behind'; i += 4; }
          else if (c3 === '!') { kind = 'look'; lookDir = 'behind'; lookNeg = true; i += 4; }
          else {
            var j = src.indexOf('>', i + 3);
            if (j === -1) {
              fail(st, '第 ' + (st + 1) + ' 个字符开始的命名分组缺少 `>`（(?<name>… 形式）', '写成 (?<year>\\d{4}) 这样：名字以 > 结束');
            }
            name = src.slice(i + 3, j);
            if (!name) fail(st, '命名分组的名字为空：`(?<>`', '在 (?< 与 > 之间写上名字，如 (?<year>…)');
            if (/^[0-9]/.test(name)) fail(st, '分组名「' + name + '」以数字开头', '分组名要以字母、下划线或 $ 开头，如 (?<year2>…)');
            if (/[()\[\]{}<>|\\\/,\s]/.test(name)) fail(st, '分组名「' + name + '」含有非法字符', '分组名只能包含字母、数字、下划线、$（以及 Unicode 文字）');
            if (nameSet[name]) fail(st, '分组名「' + name + '」重复定义', '每个命名分组只能用一个名字');
            nameSet[name] = true;
            kind = 'named';
            i = j + 1; /* 跳过 >，指向分组内容首字符 */
          }
        } else if (c2 === '') {
          fail(st, '第 ' + (st + 1) + ' 个字符 `(?` 后缺少分组类型', '可用写法：(?:…) 非捕获、(?=…) (?!…) 先行断言、(?<=…) (?<!…) 后行断言、(?<name>…) 命名分组');
        } else {
          var mInline = /^\(\?([a-zA-Z]*)[:)]/.exec(src.slice(i, i + 14));
          if (mInline && mInline[1]) {
            fail(st, '第 ' + (st + 1) + ' 个字符开始是内联标志写法（' + mInline[0].slice(0, 2) + '…）：JavaScript 正则不支持 (?i) / (?i:…) 这类内联标志',
              '请用页面上方的标志复选框（g / i / m / s / u）设置标志，或使用 new RegExp(源码, 标志)');
          }
          if (c2 === 'P') {
            fail(st, 'PCRE 风格的命名分组 (?P<name>…) 不被 JavaScript 支持', 'JavaScript 写法是 (?<name>…)');
          }
          fail(st, '无法识别的分组写法 `(?' + c2 + '…`', '支持的写法：(?:…) 非捕获、(?=…) (?!…) 先行断言、(?<=…) (?<!…) 后行断言、(?<name>…) 命名分组');
        }
      } else {
        i++; /* ( */
      }
      var contentStart = i;
      var body = parseAlt();
      if (peek() !== ')') {
        fail(st, '未闭合的分组：第 ' + (st + 1) + ' 个字符 `(` 没有对应的 `)`', '给分组补上闭合的 )');
      }
      i++;
      var node = { type: 'group', kind: kind, name: name, lookDir: lookDir, lookNeg: lookNeg, body: body, start: st, end: i };
      if (kind === 'cap' || kind === 'named') {
        groupCount++;
        node.num = groupCount;
        groups.push({ num: groupCount, name: name, raw: src.slice(contentStart, i - 1), start: st });
      }
      return node;
    }

    /* ---- 字符类 ---- */
    function parseClass() {
      var st = i;
      i++;
      var neg = false;
      if (peek() === '^') { neg = true; i++; }
      var items = [];
      var closed = false;
      var rangeErr = null;
      while (i < src.length) {
        if (peek() === ']') { i++; closed = true; break; }
        var lo = parseClassAtom();
        if (peek() === '-' && peek(1) !== '' && peek(1) !== ']') {
          i++;
          var hi = parseClassAtom();
          if (lo.kind === 'char' && hi.kind === 'char') {
            if (lo.code > hi.code) rangeErr = { lo: lo.ch, hi: hi.ch };
            items.push({ kind: 'range', lo: lo.ch, hi: hi.ch });
          } else {
            items.push(lo);
            items.push({ kind: 'char', ch: '-', code: 45 });
            items.push(hi);
          }
        } else {
          items.push(lo);
        }
      }
      if (!closed) {
        fail(st, '未闭合的字符类：第 ' + (st + 1) + ' 个字符 `[` 没有对应的 `]`', '在字符类结尾补上 ]；若要匹配字面上的 [，请转义为 \\[');
      }
      if (rangeErr) {
        fail(st, '字符类范围 ' + rangeErr.lo + '-' + rangeErr.hi + ' 顺序颠倒：起始字符的码点应小于结束字符',
          '写成 [' + rangeErr.hi + '-' + rangeErr.lo + ']，或检查两端是否写反');
      }
      return { type: 'class', neg: neg, items: items, start: st, end: i };
    }

    function parseClassAtom() {
      if (peek() === '\\') return { kind: 'esc', node: parseEscape(true) };
      var ch = peek();
      i++;
      return { kind: 'char', ch: ch, code: ch.charCodeAt(0) };
    }

    /* ---- 转义 ---- */
    function parseEscape(inClass) {
      var st = i;
      i++; /* \ */
      var c = peek();
      if (c === '') {
        fail(st, '第 ' + (st + 1) + ' 个字符 `\\` 是转义符，但已是表达式结尾，缺少被转义的字符', '在 \\ 后补上字符，如 \\d、\\. 或 \\\\');
      }
      function node(sub, extra) {
        var n = { type: 'esc', sub: sub, start: st, end: i };
        if (extra) { for (var k in extra) { if (Object.prototype.hasOwnProperty.call(extra, k)) n[k] = extra[k]; } }
        return n;
      }
      if (SHORT_DESC[c]) { i++; return node('shorthand', { ch: c }); }
      if (inClass && c === 'b') { i++; return node('backspace'); }
      if (!inClass && (c === 'b' || c === 'B')) { i++; return node('boundary', { neg: c === 'B' }); }
      if (CTRL_DESC[c] !== undefined) { i++; return node('ctrl', { ch: c }); }
      if (c === 'c') {
        if (i + 1 < src.length && /[A-Za-z]/.test(src.charAt(i + 1))) {
          var L = src.charAt(i + 1);
          i += 2;
          return node('ctrlesc', { ch: L });
        }
        fail(st, '控制字符转义 \\c 后需要跟一个英文字母', '写成 \\cA 到 \\cZ（匹配 Ctrl+ 对应字母 的控制字符）');
      }
      if (c === 'x') {
        var mx = /^[0-9a-fA-F]{2}/.exec(src.slice(i + 1));
        if (!mx) fail(st, '十六进制转义 \\x 后需要 2 个十六进制数字', '写成 \\xHH，如 \\x41 表示字符 A');
        i += 3;
        return node('hex', { code: parseInt(mx[0], 16) });
      }
      if (c === 'u') {
        if (peek(1) === '{') {
          var mu = /^\{([0-9a-fA-F]{1,6})\}/.exec(src.slice(i + 1));
          if (!mu) {
            fail(st, '未闭合或格式错误的 \\u{…}：花括号里只能是 1 到 6 位十六进制数字', '写成 \\u{4E2D}（表示字符「中」）这样的形式');
          }
          var cp = parseInt(mu[1], 16);
          if (cp > 0x10FFFF) fail(st, '\\u{' + mu[1] + '} 的码点超过 Unicode 上限（U+10FFFF）', '检查十六进制位数是否多写');
          i += 1 + mu[0].length;
          return node('codepoint', { code: cp });
        }
        var mu4 = /^[0-9a-fA-F]{4}/.exec(src.slice(i + 1));
        if (!mu4) fail(st, 'Unicode 转义 \\u 后需要 4 个十六进制数字', '写成 \\uHHHH（如 \\u4E2D 表示「中」），或用 \\u{…} 码点写法');
        i += 5;
        return node('uni', { code: parseInt(mu4[0], 16) });
      }
      if ((c === 'p' || c === 'P') && peek(1) === '{') {
        var close = src.indexOf('}', i + 2);
        if (close === -1) fail(st, '未闭合的 ' + c + '{…}：缺少 `}`', '写成 \\p{L}、\\p{Lu}、\\p{Script=Han} 等形式');
        var inner = src.slice(i + 2, close);
        i = close + 1;
        return node('prop', { ch: c, name: inner });
      }
      if ((c === 'p' || c === 'P') && peek(1) !== '{') {
        i++;
        return node('literal', { ch: c, note: '（注意：' + c + ' 后面没有 {…}，无法组成 Unicode 属性类 \\p{L}，因此按字面字符处理）' });
      }
      if (c === 'k' && peek(1) === '<') {
        var closeK = src.indexOf('>', i + 2);
        if (closeK === -1) fail(st, '未闭合的 \\k<…>：缺少 `>`', '写成 \\k<name>，引用命名分组捕获的内容');
        var kn = src.slice(i + 2, closeK);
        if (!flagsU) {
          i++;
          return node('literal', { ch: 'k', note: '（\\k<name> 命名反向引用需要 u 标志；当前未勾选 u，引擎按字面 k 处理）' });
        }
        i = closeK + 1;
        pendingNamedRefs.push({ name: kn, pos: st });
        return node('namedref', { name: kn });
      }
      if (!inClass && c >= '1' && c <= '9') {
        i++;
        var bn = node('backref', { num: +c });
        backrefNodes.push(bn);
        return bn;
      }
      if (inClass && c >= '0' && c <= '9') {
        i++;
        return node('octal', { code: parseInt(c, 8) });
      }
      i++;
      return node('literal', { ch: c });
    }

    /* ---- 顶层 ---- */
    var root = parseAlt();
    if (i < src.length) {
      fail(i, '第 ' + (i + 1) + ' 个字符 `)` 没有配对的 `(`', '删掉多余的 )，或为它补上对应的 (');
    }
    pendingNamedRefs.forEach(function (r) {
      if (!nameSet[r.name]) {
        fail(r.pos, '反向引用 \\k<' + r.name + '> 引用了不存在的分组名「' + r.name + '」', '检查分组名拼写，或先定义 (?<' + r.name + '>…)');
      }
    });
    backrefNodes.forEach(function (bn) {
      if (bn.num > groupCount) bn.missing = true;
    });
    return { root: root, groups: groups, groupCount: groupCount };
  }

  /* =====================================================
   * 二、分段解释行（含层级缩进）
   * ===================================================== */
  function quantTarget(src, atom) {
    var t = src.slice(atom.start, atom.end);
    if (t.length > 14) t = t.slice(0, 13) + '…';
    return t;
  }

  function quantRow(q, src, atom, depth) {
    var head = '「' + quantTarget(src, atom) + '」';
    var t;
    if (q.kind === '*') t = head + '连续出现 0 次或更多次';
    else if (q.kind === '+') t = head + '连续出现 1 次或更多次';
    else if (q.kind === '?') t = head + '出现 0 次或 1 次（可有可无）';
    else if (q.max === undefined) t = head + '至少连续出现 ' + q.min + ' 次';
    else if (q.min === q.max) t = head + '恰好连续出现 ' + q.min + ' 次';
    else t = head + '连续出现 ' + q.min + ' 到 ' + q.max + ' 次';
    if (q.kind === '{' && q.min === q.max) return { raw: q.raw, chip: '量词', tone: 'is-warn', depth: depth, text: t };
    return {
      raw: q.raw, chip: '量词', tone: 'is-warn', depth: depth,
      text: t + '；' + (q.lazy ? '惰性（非贪婪）：在满足条件的前提下尽量少匹配' : '贪婪：在满足条件的前提下尽量多匹配')
    };
  }

  function escRowText(a, flagsStr) {
    var flagsU = flagsStr.indexOf('u') !== -1;
    switch (a.sub) {
      case 'shorthand': return SHORT_DESC[a.ch];
      case 'boundary': return a.neg ? '非单词边界：当前位置不能处于 \\w 与非 \\w 字符的交界处（不消耗字符）' : '单词边界：\\w 与非 \\w 字符的交界位置（不消耗字符，如空格、行首、标点与字母之间）';
      case 'ctrl': return CTRL_DESC[a.ch];
      case 'backspace': return '退格符（\\b 在字符类内表示退格 \\x08；单词边界含义只在类外生效）';
      case 'hex': return '十六进制转义：码点 0x' + hex2(a.code) + ' 的字符' + charOf(a.code);
      case 'uni': return 'Unicode 转义：码点 U+' + a.code.toString(16).toUpperCase() + ' 的字符' + charOf(a.code);
      case 'codepoint': return 'Unicode 码点转义：U+' + a.code.toString(16).toUpperCase() + ' 的字符' + charOf(a.code) + (flagsU ? '' : '（未勾选 u 标志时部分引擎按字面字符处理，建议勾选 u）');
      case 'ctrlesc': return '控制字符 Ctrl+' + a.ch.toUpperCase() + '（码点 0x' + a.code.toString(16).toUpperCase() + '）';
      case 'octal': return '字符类内的数字转义：按八进制码点 ' + a.code + ' 的字符处理（建议改用 \\xNN 写法更明确）';
      case 'backref': return '反向引用：再次匹配第 ' + a.num + ' 个捕获组捕获到的内容' + (a.missing ? '（注意：当前正则没有第 ' + a.num + ' 个分组，非 u 模式下可能被当作八进制或字面数字）' : '');
      case 'namedref': return '命名反向引用：再次匹配分组「' + a.name + '」捕获到的内容';
      case 'prop': return 'Unicode 属性类：匹配' + (a.ch === 'P' ? '不属于' : '属于') + ' Unicode 属性「' + a.name + '」的字符' + (flagsU ? '' : '（需要勾选 u 标志；未勾选时引擎按字面字符处理）');
      case 'literal': return '转义的字面字符「' + a.ch + '」：\\ 让它失去特殊含义、按字面匹配' + (a.note || '');
      default: return '转义序列';
    }
  }

  function escShortText(a) {
    switch (a.sub) {
      case 'shorthand': return { d: '数字', D: '非数字', w: '单词字符', W: '非单词字符', s: '空白字符', S: '非空白字符' }[a.ch] || a.ch;
      case 'ctrl': return CTRL_DESC[a.ch];
      case 'backspace': return '退格符';
      case 'hex': case 'uni': case 'codepoint': return '码点 ' + a.code + ' 的字符';
      case 'ctrlesc': return '控制字符 Ctrl+' + a.ch.toUpperCase();
      case 'octal': return '八进制码点 ' + a.code + ' 的字符';
      case 'prop': return 'Unicode 属性 ' + a.name;
      case 'literal': return '字符「' + a.ch + '」';
      default: return '转义';
    }
  }

  function escRow(a, flagsStr, depth) {
    var chip = (a.sub === 'shorthand') ? '字符类' : (a.sub === 'boundary' ? '锚点' : '转义');
    var tone = (chip === '字符类' || chip === '锚点') ? 'is-ok' : 'is-ok';
    return { raw: escRaw(a), chip: chip, tone: tone, depth: depth, text: escRowText(a, flagsStr) };
  }

  function escRaw(a) {
    return srcGlobal.slice(a.start, a.end);
  }
  var srcGlobal = '';

  function classText(a) {
    if (!a.items.length) return '空字符类：不匹配任何字符（永远失败）';
    var parts = a.items.map(function (it) {
      if (it.kind === 'char') return it.ch;
      if (it.kind === 'range') return it.lo + ' 到 ' + it.hi;
      if (it.kind === 'esc') return escShortText(it.node);
      return '?';
    });
    var list = parts.join('、');
    return a.neg ? '否定字符类：匹配一个不在集合内的字符（集合：' + list + '）' : '匹配一个集合内的字符（' + list + '）';
  }

  function groupText(a) {
    if (a.kind === 'look') {
      var dir = a.lookDir === 'ahead' ? '先行' : '后行';
      var pol = a.lookNeg ? '否定' : '肯定';
      var where = a.lookDir === 'ahead' ? '当前位置的右侧' : '当前位置的左侧';
      var cond = a.lookNeg ? '若' + where + '不能匹配这段内容，则断言通过' : '若' + where + '能匹配这段内容，则断言通过';
      return dir + '断言（' + pol + '）：' + cond + '；断言只做检查、不消耗字符';
    }
    if (a.kind === 'nc') return '非捕获分组：把内部内容作为一个整体（可整体加量词），但不占用捕获组编号';
    if (a.kind === 'named') return '命名捕获分组「' + a.name + '」（第 ' + a.num + ' 个捕获组）：匹配内容可用 $' + a.num + ' 或 $<' + a.name + '> 引用';
    return '捕获分组（第 ' + a.num + ' 组）：匹配内容可在替换中用 $' + a.num + ' 引用，也可参与反向匹配';
  }

  function atomRow(a, flagsStr, depth) {
    switch (a.type) {
      case 'lit': return { raw: a.ch, chip: '字面量', tone: '', depth: depth, text: '字面字符「' + a.ch + '」：原样匹配这个字符' };
      case 'dot': return { raw: '.', chip: '字面量', tone: '', depth: depth, text: '任意一个字符（默认不包括换行符；勾选 s 标志后也包括换行符）' };
      case 'anchor': return {
        raw: a.kind, chip: '锚点', tone: '', depth: depth,
        text: a.kind === '^' ? '行首锚点：默认匹配整个文本的开头；勾选 m 标志后匹配每一行的开头' : '行尾锚点：默认匹配整个文本的结尾；勾选 m 标志后匹配每一行的结尾'
      };
      case 'esc': return escRow(a, flagsStr, depth);
      case 'class': return { raw: srcGlobal.slice(a.start, a.end), chip: '字符类', tone: 'is-ok', depth: depth, text: classText(a) };
      default: return { raw: srcGlobal.slice(a.start, a.end), chip: '字面量', tone: '', depth: depth, text: '匹配片段' };
    }
  }

  function walkBody(node, depth, flagsStr, rows) {
    if (!node) return;
    if (node.type === 'seq') { walkSeq(node, depth, flagsStr, rows); return; }
    if (node.type === 'alt') {
      node.branches.forEach(function (b, idx) {
        if (idx > 0) {
          rows.push({ raw: '|', chip: '交替', tone: 'is-warn', depth: depth, text: '或：左边分支匹配失败时，换右边分支尝试（从左到右、先到先得）' });
        }
        walkBody(b, depth, flagsStr, rows);
      });
    }
  }

  function walkSeq(node, depth, flagsStr, rows) {
    var run = null; /* 连续普通字面量 / 连续转义字面量 的合并显示 */
    function flushRun() {
      if (!run) return;
      var raw = srcGlobal.slice(run.start, run.end);
      if (run.kind === 'lit') {
        rows.push({ raw: raw, chip: '字面量', tone: '', depth: depth, text: '字面文本「' + raw + '」：按原样逐字符匹配' });
      } else {
        var names = '';
        for (var ci = 0; ci < run.chars.length; ci++) names += '「' + run.chars[ci] + '」';
        rows.push({ raw: raw, chip: '转义', tone: 'is-ok', depth: depth, text: '转义的字面字符' + names + '：\\ 让这些字符失去特殊含义、按字面匹配' });
      }
      run = null;
    }
    node.pieces.forEach(function (p) {
      var a = p.atom;
      var isPlainLit = a.type === 'lit';
      var isEscLit = a.type === 'esc' && a.sub === 'literal';
      if (!p.quant && (isPlainLit || isEscLit)) {
        var kind = isPlainLit ? 'lit' : 'esc';
        if (run && run.kind === kind && run.end === a.start) {
          run.end = a.end;
          run.chars.push(a.ch);
          return;
        }
        flushRun();
        run = { kind: kind, start: a.start, end: a.end, chars: [a.ch] };
        return;
      }
      flushRun();
      emitAtom(p, depth, flagsStr, rows);
    });
    flushRun();
  }

  function emitAtom(p, depth, flagsStr, rows) {
    var a = p.atom;
    if (a.type === 'group') {
      rows.push({ raw: srcGlobal.slice(a.start, a.end), chip: '分组', tone: 'is-ok', depth: depth, text: groupText(a) });
      walkBody(a.body, depth + 1, flagsStr, rows);
      if (p.quant) rows.push(quantRow(p.quant, srcGlobal, a, depth + 1));
      return;
    }
    if (a.type === 'esc' && a.sub === 'literal' && p.quant) {
      rows.push({ raw: srcGlobal.slice(a.start, a.end), chip: '转义', tone: 'is-ok', depth: depth, text: escRowText(a, flagsStr) });
      rows.push(quantRow(p.quant, srcGlobal, a, depth + 1));
      return;
    }
    rows.push(atomRow(a, flagsStr, depth));
    if (p.quant) rows.push(quantRow(p.quant, srcGlobal, a, depth + 1));
  }

  function buildRows(ast, src, flagsStr) {
    srcGlobal = src;
    var rows = [];
    walkBody(ast.root, 0, flagsStr, rows);
    return rows;
  }

  /* =====================================================
   * 三、风险检测
   * ===================================================== */
  function flexible(q) {
    return !!q && (q.kind === '*' || q.kind === '+' || (q.kind === '{' && (q.max === undefined || q.min !== q.max)));
  }

  function visit(node, fn) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'piece') { fn(node); visit(node.atom, fn); return; }
    if (node.type === 'seq') { node.pieces.forEach(function (p) { visit(p, fn); }); return; }
    if (node.type === 'alt') { node.branches.forEach(function (b) { visit(b, fn); }); return; }
    if (node.type === 'group') { fn(node); visit(node.body, fn); return; }
    if (node.type === 'class') {
      fn(node);
      node.items.forEach(function (it) { if (it.kind === 'esc') visit(it.node, fn); });
      return;
    }
    fn(node);
  }

  /* 分支可能的首字符集合（any=true 表示包含无法枚举的字符类） */
  function firstSet(node, acc) {
    if (!node || node.type !== 'seq' && node.type !== 'alt') { if (node) atomFirst(node, acc); return; }
    if (node.type === 'alt') { node.branches.forEach(function (b) { firstSet(b, acc); }); return; }
    for (var k = 0; k < node.pieces.length; k++) {
      var p = node.pieces[k];
      if (p.atom.type === 'group' && p.atom.kind === 'look') continue; /* 零宽，跳过 */
      if (p.atom.type === 'anchor') continue;
      if (p.atom.type === 'esc' && p.atom.sub === 'boundary') continue;
      atomFirst(p.atom, acc);
      var minQ = p.quant ? (p.quant.kind === '{' ? (p.quant.min || 0) : (p.quant.kind === '+' ? 1 : 0)) : 1;
      if (minQ > 0) return; /* 该片段必然出现，后续片段不影响首字符 */
    }
  }
  function atomFirst(a, acc) {
    if (a.type === 'lit') { acc.chars.push(a.ch); return; }
    if (a.type === 'esc' && a.sub === 'literal') { acc.chars.push(a.ch); return; }
    if (a.type === 'group') { firstSet(a.body, acc); return; }
    acc.any = true; /* dot / 字符类 / 简写 / 属性类 / 反向引用等：无法精确枚举 */
  }

  function branchOverlap(b1, b2) {
    var s1 = { chars: [], any: false }, s2 = { chars: [], any: false };
    firstSet(b1, s1);
    firstSet(b2, s2);
    if (s1.any || s2.any) return !!(s1.any && s2.any); /* 一边可枚举则不提示，减少误报 */
    for (var i = 0; i < s1.chars.length; i++) {
      if (s2.chars.indexOf(s1.chars[i]) !== -1) return true;
    }
    return false;
  }

  function canEmpty(node) {
    if (!node) return true;
    if (node.type === 'seq') {
      return node.pieces.every(function (p) {
        var minQ = p.quant ? (p.quant.kind === '{' ? (p.quant.min || 0) : (p.quant.kind === '+' ? 1 : 0)) : 1;
        return minQ === 0 || canEmptyAtom(p.atom);
      });
    }
    if (node.type === 'alt') return node.branches.some(canEmpty);
    return false;
  }
  function canEmptyAtom(a) {
    if (a.type === 'group') return a.kind === 'look' ? true : canEmpty(a.body);
    if (a.type === 'anchor' || (a.type === 'esc' && a.sub === 'boundary')) return true;
    return false;
  }

  function findNestedRisk(root) {
    var found = false;
    function wPiece(p, inQ) {
      if (found || !p) return;
      var a = p.atom;
      if (inQ && flexible(p.quant)) { found = true; return; }
      if (a.type === 'group') {
        if (a.kind === 'look') { wBody(a.body, false); return; }
        if (flexible(p.quant)) {
          if (canEmpty(a.body)) { found = true; return; }
          if (hasAmbiguousAlt(a.body)) { found = true; return; }
        }
        wBody(a.body, inQ || flexible(p.quant));
      }
    }
    function hasAmbiguousAlt(node) {
      var hit = false;
      function w(n) {
        if (hit || !n) return;
        if (n.type === 'alt') {
          for (var x = 0; x < n.branches.length; x++) {
            for (var y = x + 1; y < n.branches.length; y++) {
              if (branchOverlap(n.branches[x], n.branches[y])) { hit = true; return; }
            }
          }
          n.branches.forEach(w);
        } else if (n.type === 'seq') { n.pieces.forEach(function (p) { if (p.atom.type === 'group' && p.atom.kind !== 'look') w(p.atom.body); }); }
      }
      w(node);
      return hit;
    }
    function wBody(node, inQ) {
      if (found || !node) return;
      if (node.type === 'seq') { node.pieces.forEach(function (p) { wPiece(p, inQ); }); return; }
      if (node.type === 'alt') {
        if (inQ && hasAmbiguousAlt(node)) { found = true; return; }
        node.branches.forEach(function (b) { wBody(b, false); });
        return;
      }
    }
    wBody(root, false);
    return found;
  }

  function topAnchors(root) {
    var res = { start: false, end: false };
    var branches = root.type === 'alt' ? root.branches : [root];
    branches.forEach(function (b) {
      if (b.type !== 'seq' || !b.pieces.length) return;
      var f = b.pieces[0], l = b.pieces[b.pieces.length - 1];
      if (f.atom.type === 'anchor' && f.atom.kind === '^' && !f.quant) res.start = true;
      if (l.atom.type === 'anchor' && l.atom.kind === '$' && !l.quant) res.end = true;
    });
    return res;
  }

  function detectRisks(ast, src, flagsStr, text, parseOk) {
    var flagsU = flagsStr.indexOf('u') !== -1;
    var risks = [];
    var nested = findNestedRisk(ast.root);
    var hasDotStar = false, hasBoundary = false, hasProp = false, hasCodepoint = false;
    visit(ast.root, function (n) {
      if (n.type === 'piece' && n.atom.type === 'dot' && (n.quant && (n.quant.kind === '*' || n.quant.kind === '+'))) hasDotStar = true;
      if (n.type === 'esc' && n.sub === 'boundary') hasBoundary = true;
      if (n.type === 'esc' && n.sub === 'prop') hasProp = true;
      if (n.type === 'esc' && n.sub === 'codepoint') hasCodepoint = true;
    });
    if (nested) {
      risks.push({
        level: 'is-warn', title: '灾难性回溯风险',
        body: '分组与量词嵌套（如 (a+)+、(a|a)*、(a*)* 这类写法）：同一位置存在多种拆分方式，一旦匹配失败，引擎会指数级地尝试所有组合，文本稍长就可能卡死页面。建议简化内层结构、限定重复次数，或把内层改成互斥的明确写法。为此，测试文本较长（超过 30 字符）时本页会跳过实际匹配。'
      });
    }
    if (hasDotStar && text.length > 1000) {
      risks.push({
        level: 'is-warn', title: '贪婪 .* / .+ 用在长文本上',
        body: '测试文本约 ' + text.length + ' 字符：贪婪的 .*/.+ 会先吞掉大段文本再逐字回退，性能开销较大。可考虑惰性写法 .*?，或换用更具体的字符类（如 [^\\n]*、\\S+）。'
      });
    }
    if (hasProp && !flagsU) {
      risks.push({ level: 'is-warn', title: '\\p{…} 需要 u 标志', body: '当前未勾选 u 标志，\\p{…} 会被引擎按字面字符（如 p{L}）处理。请勾选 u 后再使用 Unicode 属性类。' });
    }
    if (hasCodepoint && !flagsU) {
      risks.push({ level: 'is-warn', title: '\\u{…} 需要 u 标志', body: '未勾选 u 标志时，\\u{…} 码点写法在部分引擎里按字面字符处理。建议勾选 u 标志，或改用 \\uHHHH 四位写法。' });
    }
    if (hasBoundary && !flagsU && text && /[^\x00-\x7f]/.test(text)) {
      risks.push({
        level: 'is-warn', title: '\\b 边界遇到非 ASCII 文本',
        body: '测试文本含中文等非 ASCII 字符，而 \\b 的“单词边界”基于 ASCII 的 \\w 定义，中文每个字符之间都可能算边界，结果常与预期不符。可勾选 u 标志并结合 \\p{…} 属性类（如 \\p{L}）改写。'
      });
    }
    if (parseOk && src.length >= 5) {
      var an = topAnchors(ast.root);
      if (!an.start || !an.end) {
        risks.push({
          level: 'is-ok', title: '未同时锚定 ^ 与 $',
          body: (!an.start ? '开头没有 ^；' : '') + (!an.end ? '结尾没有 $；' : '') + '匹配的是文本中任意位置的片段（部分匹配）。若想要求整段文本完全匹配，请在两端加上 ^ 与 $。'
        });
      }
    }
    if (!risks.length) {
      risks.push({ level: 'is-ok', title: '未检测到常见风险', body: '未发现嵌套量词、贪婪 .* 长文本、缺锚点、\\b 与 Unicode 文本冲突等常见问题。' });
    }
    return { risks: risks, nested: nested };
  }

  /* =====================================================
   * 四、工具定义
   * ===================================================== */
  var EXAMPLES = [
    { label: '日期', pat: '^(\\d{4})-(\\d{2})-(\\d{2})$', flags: { g: true }, text: '今天是 2026-01-31，上次发布是 2025-12-05。' },
    { label: '邮箱', pat: '[\\w.+-]+@[\\w-]+\\.[\\w.]+', flags: { g: true }, text: '联系 finokuo@example.com 或 admin42@mail.test.org，备用 f.k+tag@sub.test.org' },
    { label: '价格', pat: '(?<=\\$)\\d+(\\.\\d{2})?', flags: { g: true }, text: '书 $59.00，键盘 $129.5，鼠标 $39.99 元，键盘罩 ¥49.00' },
    { label: '网址', pat: 'https?://[^\\s"\']+', flags: { g: true }, text: '主页 https://fuo.example.com/docs 与 http://test.org/path?a=1，请勿引用 "https://x.y"' },
    { label: '回溯', pat: '(a+)+$', flags: {}, text: 'aaaaab' }
  ];

  var MAX_TEXT = 20000;   /* 高亮/匹配的文本上限 */
  var MAX_MATCHES = 500;   /* 最多收集的匹配数 */
  var SHOW_MATCHES = 200;  /* 最多表格展示的匹配数 */

  var refs = {}; /* 供 accept() 使用 */

  function makeSection(parent, title) {
    var head = h('span', 'tf-label mono', title);
    head.style.marginTop = '4px';
    var box = h('div');
    box.style.display = 'flex';
    box.style.flexDirection = 'column';
    box.style.gap = '8px';
    parent.appendChild(head);
    parent.appendChild(box);
    return { head: head, box: box };
  }

  function showSection(s, on) {
    s.head.hidden = !on;
    s.box.hidden = !on;
  }

  window.FUO_TOOL_DEFS['regex-explain'] = {
    name: '正则解释器',
    tone: 'tone-rose',
    desc: '把正则逐段拆成字符类、量词、断言、分组等可读结构，并标出匹配位置',
    svg: '<path d="M4.5 6h9.5M4.5 10h6.5M4.5 14h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><circle cx="16" cy="14" r="4" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="m18.9 16.9 2.1 2.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',

    render: function (body) {
      /* ---- 输入区 ---- */
      var patIn = document.createElement('input');
      patIn.type = 'text';
      patIn.className = 'tf-input mono';
      patIn.placeholder = '正则表达式（不带两侧斜杠），如 ^(\\d{4})-(\\d{2})-(\\d{2})$';
      patIn.autocomplete = 'off';
      patIn.spellcheck = false;

      var flagDefs = [['g', 'g 全局'], ['i', 'i 忽略大小写'], ['m', 'm 多行'], ['s', 's 点号跨行'], ['u', 'u Unicode'], ['y', 'y 粘性']];
      var flags = {};
      var flagWrap = h('div');
      flagWrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center;min-height:36px';
      var flagLab = h('span', 'tf-label mono', '标志');
      flagWrap.appendChild(flagLab);
      flagDefs.forEach(function (f) {
        var l = h('label');
        l.style.cssText = 'display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;min-height:36px';
        var box = document.createElement('input');
        box.type = 'checkbox';
        box.setAttribute('aria-label', f[1]);
        l.appendChild(box);
        l.appendChild(h('span', null, f[1]));
        flagWrap.appendChild(l);
        flags[f[0]] = box;
      });
      function flagStr() {
        var s = '';
        flagDefs.forEach(function (f) { if (flags[f[0]] && flags[f[0]].checked) s += f[0]; });
        return s;
      }

      var ta = document.createElement('textarea');
      ta.className = 'tf-area grow mono';
      ta.spellcheck = false;
      ta.placeholder = '输入测试文本，匹配位置会逐个列出并高亮…';

      /* ---- 示例标签 ---- */
      var exLab = h('span', 'tf-label mono', '示例正则');
      var tabs = h('div', 'tc-tabs');
      tabs.setAttribute('role', 'tablist');
      tabs.setAttribute('aria-label', '示例正则一键填入');
      var exBtns = [];
      EXAMPLES.forEach(function (ex, idx) {
        var b = h('button', null, ex.label);
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
        b.addEventListener('click', function () {
          patIn.value = ex.pat;
          ta.value = ex.text;
          flagDefs.forEach(function (f) { flags[f[0]].checked = !!ex.flags[f[0]]; });
          exBtns.forEach(function (x) { x.setAttribute('aria-selected', 'false'); });
          b.setAttribute('aria-selected', 'true');
          update();
          toast('已填入「' + ex.label + '」示例');
        });
        exBtns.push(b);
        tabs.appendChild(b);
      });

      /* ---- 按钮区 ---- */
      var parseBtn = h('button', 'tbtn is-primary', '重新解析');
      parseBtn.type = 'button';

      var openBtn = h('button', 'tc-link', '');
      openBtn.type = 'button';
      openBtn.style.minHeight = '36px';
      openBtn.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M5 12h13M13 6.5 18.5 12 13 17.5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      openBtn.appendChild(document.createTextNode('正则测试器'));
      openBtn.addEventListener('click', function () {
        if (window.FUO_TOOL_GO) window.FUO_TOOL_GO('regex', patIn.value, '已带入正则表达式');
      });

      var aiBtn = h('button', 'tbtn', '用 AI 逐段讲解');
      aiBtn.type = 'button';
      aiBtn.hidden = true;
      var aiNote = h('span', null, '点击后会把正则与测试文本发送给站点 AI 服务');
      aiNote.style.cssText = 'font-size:12px;color:var(--muted);align-self:center';
      aiNote.hidden = true;

      /* ---- 结果区 ---- */
      var results = h('div');
      results.setAttribute('role', 'region');
      results.setAttribute('aria-label', '解析结果');
      results.setAttribute('aria-live', 'polite');
      results.style.display = 'flex';
      results.style.flexDirection = 'column';
      results.style.gap = '12px';

      var statusMsg = h('p', 'tf-msg', '');
      statusMsg.hidden = true;
      var errAlert = alertEl('is-err', '解析失败', '');
      errAlert.hidden = true;
      var errPos = h('pre', 'tf-out mono', '');
      errPos.hidden = true;

      var segSec = makeSection(results, '分段解释（按结构层级缩进）');
      var grpSec = makeSection(results, '分组一览');
      var matchSec = makeSection(results, '匹配结果');
      var hlSec = makeSection(results, '测试文本高亮');
      var riskSec = makeSection(results, '风险提示');
      var aiSec = makeSection(results, 'AI 讲解');
      aiSec.head.hidden = true;
      aiSec.box.hidden = true;
      var aiTouched = false; /* AI 已输出过后不再随重新解析隐藏 */

      var allSections = [segSec, grpSec, matchSec, hlSec, riskSec];
      function hideAllSections() {
        allSections.forEach(function (s) { showSection(s, false); });
        if (!aiTouched) { aiSec.head.hidden = true; aiSec.box.hidden = true; }
      }

      /* ---- 主流程 ---- */
      function update() {
        statusMsg.hidden = true;
        errAlert.hidden = true;
        errPos.hidden = true;
        hideAllSections();
        segSec.box.innerHTML = '';
        grpSec.box.innerHTML = '';
        matchSec.box.innerHTML = '';
        hlSec.box.innerHTML = '';
        riskSec.box.innerHTML = '';

        var pat = patIn.value;
        if (!pat) {
          statusMsg.textContent = '输入正则表达式后即时解析（无需点击按钮）；也可以先点上方示例。';
          statusMsg.hidden = false;
          return;
        }
        var fl = flagStr();
        var ast;
        try {
          ast = parseRegex(pat, fl);
        } catch (e) {
          if (e && e.parseError) {
            errAlert.hidden = false;
            errAlert.querySelector('span').textContent = e.msg + (e.hint ? '。修复建议：' + e.hint : '');
            var line1 = pat, line2 = '';
            for (var k = 0; k < (e.pos || 0) && k < 500; k++) line2 += ' ';
            line2 += '⌃';
            errPos.textContent = '/' + line1 + '/' + fl + '\n' + line2 + '\n第 ' + ((e.pos || 0) + 1) + ' 个字符处出错';
            errPos.hidden = false;
            return;
          }
          throw e;
        }

        /* 引擎兜底（解析器放行、引擎不认的生僻写法） */
        var re;
        try { re = new RegExp(pat, fl); }
        catch (e2) {
          errAlert.hidden = false;
          errAlert.querySelector('span').textContent = '浏览器引擎不接受这个正则：' + (e2 && e2.message ? e2.message : '语法错误');
          return;
        }

        var rows = buildRows(ast, pat, fl);
        rows.forEach(function (r) {
          var row = h('div', 'tc-row');
          var b = h('b');
          b.style.cssText = 'display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap' + (r.depth ? ';margin-left:' + (r.depth * 14) + 'px' : '');
          var code = h('code', 'mono', r.raw);
          code.style.whiteSpace = 'pre-wrap';
          b.appendChild(code);
          b.appendChild(h('span', 'tc-chip ' + (r.tone || ''), r.chip));
          row.appendChild(b);
          row.appendChild(h('span', null, r.text));
          segSec.box.appendChild(row);
        });
        showSection(segSec, true);

        /* 分组一览 */
        if (ast.groups.length) {
          var tw = h('div', 'tc-table-wrap');
          var tbl = h('table', 'tc-table');
          var thead = h('thead');
          var trh = h('tr');
          ['组号', '名称', '内容', '说明'].forEach(function (t) { trh.appendChild(h('th', null, t)); });
          thead.appendChild(trh);
          tbl.appendChild(thead);
          var tb = h('tbody');
          ast.groups.forEach(function (g) {
            var tr = h('tr');
            tr.appendChild(h('td', 'mono', '$' + g.num));
            tr.appendChild(h('td', null, g.name || '—'));
            var tdC = h('td');
            tdC.appendChild(h('code', 'mono', g.raw));
            tr.appendChild(tdC);
            tr.appendChild(h('td', null, '第 ' + (g.start + 1) + ' 个字符开始的' + (g.name ? '命名' : '') + '捕获组，可被 $' + g.num + (g.name ? ' 或 $<' + g.name + '>' : '') + ' 引用'));
            tb.appendChild(tr);
          });
          tbl.appendChild(tb);
          tw.appendChild(tbl);
          grpSec.box.appendChild(tw);
          showSection(grpSec, true);
        } else {
          grpSec.box.appendChild(h('p', 'tf-msg', '这个正则没有捕获分组（没有裸的 ( … )）。'));
          showSection(grpSec, true);
        }

        /* 匹配 + 高亮 + 风险 */
        var rawText = ta.value;
        var truncated = rawText.length > MAX_TEXT;
        var text = truncated ? rawText.slice(0, MAX_TEXT) : rawText;
        var riskRes = detectRisks(ast, pat, fl, text, true);
        var skipMatch = riskRes.nested && text.length > 30;

        var matchMsg = h('p', 'tf-msg', '');
        matchMsg.hidden = true;
        matchSec.box.appendChild(matchMsg);

        var matches = [];
        if (text) {
          if (skipMatch) {
            matchSec.box.appendChild(alertEl('is-warn', '已跳过实际匹配',
              '检测到灾难性回溯风险且测试文本较长（' + text.length + ' 字符 > 30），为避免页面卡死，本页不再执行真实匹配。请把测试文本缩短到 30 字符以内，或先按风险提示改写正则。'));
          } else {
            try {
              if (re.global || re.sticky) {
                var m;
                re.lastIndex = 0;
                var guard = 0;
                while ((m = re.exec(text)) !== null) {
                  matches.push({ index: m.index, end: m.index + m[0].length, text: m[0], groups: Array.prototype.slice.call(m, 1) });
                  if (m[0].length === 0) re.lastIndex++;
                  if (matches.length >= MAX_MATCHES) break;
                  if (++guard > 100000) break;
                }
              } else {
                var m1 = re.exec(text);
                if (m1) matches.push({ index: m1.index, end: m1.index + m1[0].length, text: m1[0], groups: Array.prototype.slice.call(m1, 1) });
              }
            } catch (e3) { /* 忽略运行期异常 */ }
          }
        }

        if (!skipMatch && text) {
          if (matches.length) {
            matchMsg.hidden = false;
            matchMsg.textContent = '✓ 找到 ' + matches.length + ' 处匹配' + (re.global || re.sticky ? '' : '（未勾选 g，仅显示第一处）') + (truncated ? '（文本已截断为前 ' + MAX_TEXT + ' 字符）' : '');
            var mtw = h('div', 'tc-table-wrap');
            var mtbl = h('table', 'tc-table');
            var mthead = h('thead');
            var mtrh = h('tr');
            ['#', '匹配内容', '位置（起–止）', '捕获组'].forEach(function (t) { mtrh.appendChild(h('th', null, t)); });
            mthead.appendChild(mtrh);
            mtbl.appendChild(mthead);
            var mtb = h('tbody');
            var shown = Math.min(matches.length, SHOW_MATCHES);
            for (var mi = 0; mi < shown; mi++) {
              var mm = matches[mi];
              var tr = h('tr');
              tr.appendChild(h('td', 'mono', String(mi + 1)));
              var tdT = h('td');
              tdT.appendChild(h('code', 'mono', mm.text === '' ? '(空匹配)' : mm.text));
              tr.appendChild(tdT);
              tr.appendChild(h('td', 'mono', mm.index + '–' + mm.end));
              var tdG = h('td');
              if (ast.groups.length) {
                var parts = [];
                ast.groups.forEach(function (g, gi) {
                  var v = mm.groups[gi];
                  parts.push('$' + g.num + (g.name ? '（' + g.name + '）' : '') + ' = ' + (v === undefined || v === '' ? (v === '' ? '""' : '—') : v));
                });
                tdG.textContent = parts.join('；');
              } else {
                tdG.textContent = '（无捕获组）';
              }
              tr.appendChild(tdG);
              mtb.appendChild(tr);
            }
            mtbl.appendChild(mtb);
            mtw.appendChild(mtbl);
            matchSec.box.appendChild(mtw);
            if (matches.length > SHOW_MATCHES) {
              matchSec.box.appendChild(h('p', 'tf-msg', '匹配数量较多，仅列出前 ' + SHOW_MATCHES + ' 处（共收集 ' + matches.length + ' 处）。'));
            }
          } else {
            matchMsg.hidden = false;
            matchMsg.textContent = '未找到匹配：测试文本中没有任何位置能对上这个正则。';
          }
        } else if (!text) {
          matchMsg.hidden = false;
          matchMsg.textContent = '填写测试文本后，这里会列出每处匹配的位置、内容与捕获组。';
        }
        showSection(matchSec, true);

        /* 高亮 */
        var hlBox = h('div', 'mono');
        hlBox.style.cssText = 'white-space:pre-wrap;word-break:break-all;font-size:12.5px;line-height:1.9;padding:10px 12px;border:1px solid var(--border);border-radius:10px;background:var(--field-bg);max-height:320px;overflow:auto';
        if (text) {
          var frag = document.createDocumentFragment();
          var last = 0;
          matches.forEach(function (mm) {
            if (mm.index > last) frag.appendChild(document.createTextNode(text.slice(last, mm.index)));
            if (mm.text.length) {
              var sp = h('span', null, mm.text);
              sp.style.cssText = 'background:rgba(250,204,21,0.30);border-radius:3px;box-shadow:0 0 0 1px rgba(250,204,21,0.45);padding:1px 0';
              frag.appendChild(sp);
            }
            last = Math.max(last, mm.end);
          });
          frag.appendChild(document.createTextNode(text.slice(last)));
          hlBox.appendChild(frag);
        } else {
          hlBox.textContent = '（无测试文本）';
        }
        hlSec.box.appendChild(hlBox);
        if (truncated) {
          hlSec.box.appendChild(alertEl('is-warn', '测试文本过长', '测试文本超过 ' + MAX_TEXT + ' 字符，高亮与匹配仅针对前 ' + MAX_TEXT + ' 字符（共 ' + rawText.length + ' 字符）。'));
        }
        showSection(hlSec, true);

        /* 风险提示 */
        riskRes.risks.forEach(function (r) {
          riskSec.box.appendChild(alertEl(r.level, r.title, r.body));
        });
        showSection(riskSec, true);

        statusMsg.hidden = false;
        statusMsg.textContent = '✓ 解析成功：' + rows.length + ' 个片段 · ' + ast.groups.length + ' 个捕获组 · 标志 ' + (fl || '无') + ' · 语法结构已通过本地解析器校验';
      }

      var scheduleUpdate = debounce(update, 120);
      patIn.addEventListener('input', scheduleUpdate);
      ta.addEventListener('input', scheduleUpdate);
      flagDefs.forEach(function (f) { flags[f[0]].addEventListener('change', scheduleUpdate); });
      parseBtn.addEventListener('click', function () { update(); });

      /* AI 按钮：仅在 FUO_AI 探测可用后显示（沙盒无后端 → 保持隐藏） */
      if (window.FUO_AI && typeof window.FUO_AI.available === 'function') {
        window.FUO_AI.available().then(function (ok) {
          if (ok) { aiBtn.hidden = false; aiNote.hidden = false; }
        }).catch(function () { /* ignore */ });
      }
      var aiOut = h('pre', 'tf-out mono', '');
      aiOut.hidden = true;
      var aiAlert = alertEl('is-err', 'AI 讲解失败', '');
      aiAlert.hidden = true;
      aiSec.box.appendChild(aiAlert);
      aiSec.box.appendChild(aiOut);
      aiBtn.addEventListener('click', function () {
        var pat = patIn.value;
        if (!pat) { toast('请先输入正则表达式'); return; }
        aiBtn.disabled = true;
        aiBtn.textContent = 'AI 讲解中…';
        aiAlert.hidden = true;
        var task = '请逐段解释下面这个 JavaScript 正则表达式每个部分的含义（字符类、量词、断言、分组、锚点、交替、转义），并指出潜在风险。';
        var content = '正则：/' + pat + '/' + flagStr() + '\n\n测试文本：' + ta.value.slice(0, 800);
        window.FUO_AI.explain(task, content).then(function (reply) {
          aiOut.textContent = String(reply || '');
          aiOut.hidden = false;
          aiTouched = true;
          aiSec.head.hidden = false;
          aiSec.box.hidden = false;
          aiBtn.disabled = false;
          aiBtn.textContent = '用 AI 逐段讲解';
        }, function (err) {
          aiAlert.hidden = false;
          aiAlert.querySelector('span').textContent = 'AI 请求失败：' + (err && err.message ? err.message : '未知错误') + '。本页的本地解析与匹配不受影响。';
          aiTouched = true;
          aiSec.head.hidden = false;
          aiSec.box.hidden = false;
          aiBtn.disabled = false;
          aiBtn.textContent = '用 AI 逐段讲解';
        });
      });

      /* ---- 组装 ---- */
      function fieldRow(labelText, inputEl) {
        var wrap = h('label', 'tf');
        wrap.appendChild(h('span', 'tf-label mono', labelText));
        wrap.appendChild(inputEl);
        return wrap;
      }
      var btnRow = h('div', 'tbtn-row');
      btnRow.appendChild(parseBtn);
      btnRow.appendChild(openBtn);
      btnRow.appendChild(aiBtn);
      btnRow.appendChild(aiNote);

      body.appendChild(fieldRow('正则表达式', patIn));
      body.appendChild(flagWrap);
      body.appendChild(exLab);
      body.appendChild(tabs);
      body.appendChild(fieldRow('测试文本', ta));
      body.appendChild(btnRow);
      body.appendChild(statusMsg);
      body.appendChild(errAlert);
      body.appendChild(errPos);
      body.appendChild(results);

      /* 默认填入「日期」示例 */
      patIn.value = EXAMPLES[0].pat;
      ta.value = EXAMPLES[0].text;
      flagDefs.forEach(function (f) { flags[f[0]].checked = !!EXAMPLES[0].flags[f[0]]; });
      update();

      refs.patIn = patIn;
      refs.update = update;
    },

    /* 链式跳转：把带过来的正则填入输入框并立即解析 */
    accept: function (body, input) {
      if (!refs.patIn) return;
      refs.patIn.value = String(input == null ? '' : input);
      if (refs.update) refs.update();
      toast('已带入正则表达式');
    }
  };
})();
