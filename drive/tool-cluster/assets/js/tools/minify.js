/* =====================================================
 * Fuo Tools · E8 · CSS / JS 压缩与美化（slug: minify）
 * CSS：状态机扫描（字符串 / url() 原样保留；以 /*! 开头的重要注释保留）；
 * JavaScript：词法扫描器（字符串 / 模板串 / 正则识别）轻量压缩与缩进美化。
 * 纯浏览器本地计算：无网络请求、无 eval、语义保守处理。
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

  /* ---------- 字节统计（按 UTF-8 计） ---------- */
  function byteLen(s) {
    try { return new Blob([s]).size; } catch (e) { return s.length; }
  }

  /* ---------- 出错位置换算（字符索引 → 行 / 列） ---------- */
  function posOf(src, idx) {
    var line = 1, last = -1, k;
    for (k = 0; k < idx && k < src.length; k++) {
      if (src.charAt(k) === '\n') { line++; last = k; }
    }
    return { line: line, col: idx - last };
  }

  /* =====================================================
   * CSS 状态机扫描
   * 产出 token：{t:'ws'|'com'|'str'|'url'|'ch', v, imp?, nlA?, nlB?}
   * 字符串、url() 内容原样保留；以 /*! 开头的注释标记 imp；括号配平校验。
   * ===================================================== */
  function cssScan(src) {
    var toks = [], i = 0, n = src.length, braceStack = [];
    function fail(idx, msg) {
      var p = posOf(src, idx);
      throw new Error('第 ' + p.line + ' 行第 ' + p.col + ' 列：' + msg);
    }
    while (i < n) {
      var ch = src.charAt(i);
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === '\f') {
        var ws0 = i;
        while (i < n && /\s/.test(src.charAt(i))) i++;
        toks.push({ t: 'ws', v: src.slice(ws0, i) });
        continue;
      }
      if (ch === '/' && src.charAt(i + 1) === '*') {
        var c0 = i;
        i += 2;
        var closed = false;
        var imp = src.charAt(i) === '!';
        while (i < n) {
          if (src.charAt(i) === '*' && src.charAt(i + 1) === '/') { i += 2; closed = true; break; }
          i++;
        }
        if (!closed) fail(c0, 'CSS 注释未闭合');
        var j = i, nlA = false;
        while (j < n && (src.charAt(j) === ' ' || src.charAt(j) === '\t')) j++;
        if (src.charAt(j) === '\r' || src.charAt(j) === '\n') nlA = true;
        var pt = toks.length ? toks[toks.length - 1] : null;
        var nlB = !!(pt && pt.t === 'ws' && pt.v.indexOf('\n') !== -1);
        toks.push({ t: 'com', v: src.slice(c0, i), imp: imp, nlA: nlA, nlB: nlB });
        continue;
      }
      if (ch === '"' || ch === "'") {
        var s0 = i;
        i++;
        var qEnd = false;
        while (i < n) {
          var c = src.charAt(i);
          if (c === '\\') { i += 2; continue; }
          if (c === ch) { i++; qEnd = true; break; }
          i++;
        }
        if (!qEnd) fail(s0, '字符串未闭合');
        toks.push({ t: 'str', v: src.slice(s0, Math.min(i, n)) });
        continue;
      }
      if ((ch === 'u' || ch === 'U') && src.substr(i, 4).toLowerCase() === 'url(' &&
          (i === 0 || !/[-\w]/.test(src.charAt(i - 1)))) {
        var u0 = i;
        i += 4;
        var uEnd = false;
        while (i < n) {
          var uc = src.charAt(i);
          if (uc === '"' || uc === "'") {
            var q2 = uc;
            i++;
            while (i < n && src.charAt(i) !== q2) {
              if (src.charAt(i) === '\\') i++;
              i++;
            }
            if (i < n) i++;
          } else if (uc === ')') { i++; uEnd = true; break; }
          else i++;
        }
        if (!uEnd) fail(u0, 'url(...) 未闭合');
        toks.push({ t: 'url', v: src.slice(u0, i) });
        continue;
      }
      if (ch === '{') { braceStack.push(i); toks.push({ t: 'ch', v: '{' }); i++; continue; }
      if (ch === '}') {
        if (!braceStack.length) fail(i, "多余的 '}'");
        braceStack.pop();
        toks.push({ t: 'ch', v: '}' });
        i++;
        continue;
      }
      toks.push({ t: 'ch', v: ch });
      i++;
    }
    if (braceStack.length) fail(braceStack[braceStack.length - 1], "未闭合的 '{'");
    return toks;
  }

  /* 下一个有意义 token 的首字符（跳过空白与普通注释） */
  function cssNextChar(toks, k) {
    for (var j = k + 1; j < toks.length; j++) {
      var t = toks[j];
      if (t.t === 'ws' || t.t === 'com') continue;
      return t.v.charAt(0);
    }
    return '';
  }

  var CSS_WORD = /[-\w#@.\\%]/;

  /* ---------- CSS 压缩 ---------- */
  function cssMinify(src) {
    var toks = cssScan(src);
    var out = '', last = '';
    function endsSpace() { return out.charAt(out.length - 1) === ' '; }
    for (var k = 0; k < toks.length; k++) {
      var tk = toks[k];
      if (tk.t === 'ws') {
        if (!out || !CSS_WORD.test(last)) continue;               /* 前面不是词字符：直接删 */
        var nx = cssNextChar(toks, k);
        if (!nx || endsSpace()) continue;
        /* 两边都是词字符（或后跟 '('，如 and (）→ 保留一个空格 */
        if (CSS_WORD.test(nx) || nx === '(') out += ' ';
        continue;
      }
      if (tk.t === 'com') {
        if (tk.imp) { out += tk.v; last = tk.v.charAt(tk.v.length - 1); }
        else {
          /* 删除注释：若两侧都是词字符（且未已有空格）补一个空格，避免标识符粘连 */
          var nx2 = cssNextChar(toks, k);
          if (out && !endsSpace() && CSS_WORD.test(last) && nx2 && CSS_WORD.test(nx2)) out += ' ';
        }
        continue;
      }
      if (tk.t === 'str' || tk.t === 'url') {
        out += tk.v;
        last = tk.v.charAt(tk.v.length - 1);
        continue;
      }
      if (tk.v === ';') {
        var nx3 = cssNextChar(toks, k);
        /* 块末分号 / 连续分号 / 块首分号 / 结尾分号：删除 */
        if (!out || last === '{' || last === ';' || !nx3 || nx3 === '}' || nx3 === ';') continue;
        out += ';';
        last = ';';
        continue;
      }
      out += tk.v;
      last = tk.v;
    }
    return out;
  }

  /* ---------- CSS 美化（{ } ; 换行缩进，2 空格） ---------- */
  function cssBeautify(src) {
    var toks = cssScan(src);
    var out = '', depth = 0, last = '';
    function ind() { var s = ''; for (var k = 0; k < depth; k++) s += '  '; return s; }
    function atNl() { return !out || out.charAt(out.length - 1) === '\n'; }
    function put(s) { if (atNl()) out += ind(); out += s; }
    for (var k = 0; k < toks.length; k++) {
      var tk = toks[k];
      if (tk.t === 'ws') {
        /* 词字符与词字符 / '(' 之间保留一个空格（@media screen and (…)、margin: 0 auto、属性值等） */
        var nc2 = cssNextChar(toks, k);
        if (out && nc2 && out.charAt(out.length - 1) !== ' ') {
          var keep = (CSS_WORD.test(last) && (CSS_WORD.test(nc2) || nc2 === '(')) ||
                     (last === ':' && CSS_WORD.test(nc2));
          if (keep) out += ' ';
        }
        continue;
      }
      if (tk.t === 'com') {
        if (tk.nlB && !atNl()) out += '\n';                 /* 独立成行的注释保持独立 */
        if (atNl()) put(tk.v);
        else if (out.charAt(out.length - 1) === ' ') out += tk.v;
        else out += ' ' + tk.v;                             /* 与代码同行的注释保持原位 */
        if (tk.nlA) out += '\n';                            /* 注释后源码有换行就换行 */
        last = '/';
        continue;
      }
      if (tk.t === 'str' || tk.t === 'url') {
        put(tk.v);
        last = tk.v.charAt(tk.v.length - 1);
        if (tk.t === 'url') {
          var nc = cssNextChar(toks, k);
          if (nc && CSS_WORD.test(nc) && out.charAt(out.length - 1) !== ' ') out += ' ';
        }
        continue;
      }
      var v = tk.v;
      if (v === '{') {
        if (atNl()) put('{');
        else {
          var tail = out.charAt(out.length - 1);
          out += (tail === ' ' || tail === '(' || tail === '[' ? '' : ' ') + '{';
        }
        out += '\n';
        depth++;
        last = '{';
      } else if (v === '}') {
        if (!atNl()) out += '\n';
        depth--;
        put('}');
        out += '\n';
        last = '}';
      } else if (v === ';') {
        put(';');
        out += '\n';
        last = ';';
      } else {
        put(v);
        last = v;
      }
    }
    if (!out) return '';
    return out.replace(/\s+$/, '') + '\n';
  }

  /* =====================================================
   * JavaScript 词法扫描器
   * token：{t:'ws'|'line'|'com'|'str'|'tmpl'|'re'|'id'|'num'|'punct', v, nlA?, nlB?}
   * 识别单/双引号字符串、模板字符串（含 ${} 嵌套）、正则字面量、多字符运算符；
   * 括号配平校验并给出出错位置。
   * ===================================================== */
  var JS_KW_RE = {
    return: 1, typeof: 1, instanceof: 1, in: 1, of: 1, new: 1, delete: 1,
    void: 1, case: 1, do: 1, else: 1, yield: 1, await: 1, throw: 1
  };

  var JS_PUNCTS = [
    '>>>=', '...', '===', '!==', '>>>', '**=', '<<=', '>>=', '&&=', '||=', '??=',
    '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--',
    '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>',
    '{', '}', '(', ')', '[', ']', ';', ',', '.', ':', '?', '~',
    '+', '-', '*', '/', '%', '&', '|', '^', '<', '>', '!', '='
  ];

  function jsScan(src) {
    var toks = [], i = 0, n = src.length;
    var lastSig = null;
    var tmplStack = [];      /* 每层 ${ } 表达式内的 { } 深度 */
    var bracketStack = [];   /* 括号配平：{ k:'{'|'('|'[', at:索引 } */
    function fail(idx, msg) {
      var p = posOf(src, idx);
      throw new Error('第 ' + p.line + ' 行第 ' + p.col + ' 列：' + msg);
    }

    /* 扫描模板文本片段：start 为 token 起点（开 ` 或 ${ 表达式的收 }） */
    function scanTmplText(start) {
      while (i < n) {
        var c = src.charAt(i);
        if (c === '\\') { i += 2; continue; }
        if (c === '`') { i++; toks.push({ t: 'tmpl', v: src.slice(start, i) }); return 'done'; }
        if (c === '$' && src.charAt(i + 1) === '{') {
          i += 2;
          toks.push({ t: 'tmpl', v: src.slice(start, i) });
          return 'expr';
        }
        i++;
      }
      fail(start, '模板字符串未闭合');
    }

    /* 正则字面量前的 '/' 是否按正则处理（启发式） */
    function regexAllowed() {
      var t = lastSig;
      if (!t) return true;
      if (t.t === 'id') return !!JS_KW_RE[t.v];
      if (t.t === 'num' || t.t === 'str' || t.t === 're') return false;
      if (t.t === 'tmpl') return t.v.charAt(t.v.length - 1) === '{'; /* 以 ${ 结尾 = 表达式起点 */
      if (t.t === 'punct') {
        if (t.v === ')') {
          /* 找匹配的 '('：其前若是 if/while/for/with → 允许正则（if (x) /re/…） */
          var depth = 1, j, m;
          for (j = toks.length - 1; j >= 0; j--) {
            var tt = toks[j];
            if (tt.t !== 'punct') continue;
            if (tt.v === ')') depth++;
            else if (tt.v === '(') {
              depth--;
              if (depth === 0) {
                for (m = j - 1; m >= 0; m--) {
                  var pt2 = toks[m];
                  if (pt2.t === 'ws' || pt2.t === 'line' || pt2.t === 'com') continue;
                  if (pt2.t === 'id' && (pt2.v === 'if' || pt2.v === 'while' || pt2.v === 'for' || pt2.v === 'with')) return true;
                  return false;
                }
                return true;
              }
            }
          }
          return false;
        }
        if (t.v === ']') return false;
        return true; /* 其它运算符 / '}' 之后按正则处理 */
      }
      return true;
    }

    function pushSig(tk) {
      var prev = toks.length ? toks[toks.length - 1] : null;
      if (prev && ((prev.t === 'ws' && prev.v.indexOf('\n') !== -1) ||
                   prev.t === 'line' ||
                   (prev.t === 'com' && prev.v.indexOf('\n') !== -1))) tk.nlB = true;
      toks.push(tk);
      lastSig = tk;
    }

    while (i < n) {
      var ch = src.charAt(i);
      /* 空白 */
      if (/\s/.test(ch)) {
        var w0 = i;
        while (i < n && /\s/.test(src.charAt(i))) i++;
        toks.push({ t: 'ws', v: src.slice(w0, i) });
        continue;
      }
      /* 行注释 */
      if (ch === '/' && src.charAt(i + 1) === '/') {
        var l0 = i;
        while (i < n && src.charAt(i) !== '\n' && src.charAt(i) !== '\r') i++;
        toks.push({ t: 'line', v: src.slice(l0, i) });
        continue;
      }
      /* 块注释 */
      if (ch === '/' && src.charAt(i + 1) === '*') {
        var b0 = i;
        i += 2;
        var bclosed = false;
        while (i < n) {
          if (src.charAt(i) === '*' && src.charAt(i + 1) === '/') { i += 2; bclosed = true; break; }
          i++;
        }
        if (!bclosed) fail(b0, '块注释未闭合');
        var q = i, nlA = false;
        while (q < n && (src.charAt(q) === ' ' || src.charAt(q) === '\t')) q++;
        if (src.charAt(q) === '\r' || src.charAt(q) === '\n') nlA = true;
        var pv = toks.length ? toks[toks.length - 1] : null;
        var nlB = !!(pv && pv.t === 'ws' && pv.v.indexOf('\n') !== -1);
        toks.push({ t: 'com', v: src.slice(b0, i), nlA: nlA, nlB: nlB });
        continue;
      }
      /* 字符串 */
      if (ch === '"' || ch === "'") {
        var s0 = i;
        i++;
        var okQ = false;
        while (i < n) {
          var c2 = src.charAt(i);
          if (c2 === '\\') { i += 2; continue; }
          if (c2 === '\n' || c2 === '\r') fail(s0, '字符串未闭合（遇到未转义的换行）');
          if (c2 === ch) { i++; okQ = true; break; }
          i++;
        }
        if (!okQ) fail(s0, '字符串未闭合');
        pushSig({ t: 'str', v: src.slice(s0, i) });
        continue;
      }
      /* 模板字符串（含 ${} 嵌套） */
      if (ch === '`') {
        i++;
        var r1 = scanTmplText(i - 1);
        if (r1 === 'expr') tmplStack.push(0);
        lastSig = toks[toks.length - 1];
        continue;
      }
      /* '}'：结束 ${ } 表达式 → 回到模板文本 */
      if (ch === '}' && tmplStack.length && tmplStack[tmplStack.length - 1] === 0) {
        tmplStack.pop();
        i++;
        var r2 = scanTmplText(i - 1);
        if (r2 === 'expr') tmplStack.push(0);
        lastSig = toks[toks.length - 1];
        continue;
      }
      /* '/'：正则或除法 */
      if (ch === '/' && regexAllowed()) {
        var r0 = i;
        i++;
        var inCls = false, okR = false;
        while (i < n) {
          var rc = src.charAt(i);
          if (rc === '\\') { i += 2; continue; }
          if (rc === '\n' || rc === '\r') fail(r0, '正则表达式未闭合');
          if (inCls) {
            if (rc === '[') inCls = true;
            else if (rc === ']') inCls = false;
            i++;
            continue;
          }
          if (rc === '[') { inCls = true; i++; continue; }
          if (rc === '/') { i++; okR = true; break; }
          i++;
        }
        if (!okR) fail(r0, '正则表达式未闭合');
        while (i < n && /[a-zA-Z]/.test(src.charAt(i))) i++; /* flags */
        pushSig({ t: 're', v: src.slice(r0, i) });
        continue;
      }
      /* 标识符 / 关键字 */
      if (/[A-Za-z_$]/.test(ch)) {
        var a0 = i;
        while (i < n && /[A-Za-z0-9_$]/.test(src.charAt(i))) i++;
        pushSig({ t: 'id', v: src.slice(a0, i) });
        continue;
      }
      /* 数字（含 0x1F、1e-5、.5） */
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src.charAt(i + 1) || ''))) {
        var d0 = i;
        while (i < n) {
          var dc = src.charAt(i);
          if (/[0-9a-fA-FxXoObB._]/.test(dc)) { i++; continue; }
          if ((dc === '+' || dc === '-') && i > d0 && /[eE]/.test(src.charAt(i - 1))) { i++; continue; }
          break;
        }
        pushSig({ t: 'num', v: src.slice(d0, i) });
        continue;
      }
      /* 多字符运算符（最长匹配） */
      var matched = '';
      for (var p = 0; p < JS_PUNCTS.length; p++) {
        var pv2 = JS_PUNCTS[p];
        if (src.substr(i, pv2.length) === pv2) { matched = pv2; break; }
      }
      if (!matched) fail(i, '无法识别的字符 ' + ch);
      if (matched === '{') {
        if (tmplStack.length) tmplStack[tmplStack.length - 1]++;
        bracketStack.push({ k: '{', at: i });
      } else if (matched === '(') {
        bracketStack.push({ k: '(', at: i });
      } else if (matched === '[') {
        bracketStack.push({ k: '[', at: i });
      } else if (matched === '}') {
        if (tmplStack.length) tmplStack[tmplStack.length - 1]--; /* 表达式内的对象字面量收尾 */
        if (!bracketStack.length || bracketStack[bracketStack.length - 1].k !== '{') fail(i, "'}' 没有匹配的 '{'");
        bracketStack.pop();
      } else if (matched === ')') {
        if (!bracketStack.length || bracketStack[bracketStack.length - 1].k !== '(') fail(i, "')' 没有匹配的 '('");
        bracketStack.pop();
      } else if (matched === ']') {
        if (!bracketStack.length || bracketStack[bracketStack.length - 1].k !== '[') fail(i, "']' 没有匹配的 '['");
        bracketStack.pop();
      }
      pushSig({ t: 'punct', v: matched });
      i += matched.length;
    }
    if (tmplStack.length) fail(n, '模板字符串表达式未闭合');
    if (bracketStack.length) {
      var ub = bracketStack[bracketStack.length - 1];
      fail(ub.at, "未闭合的 '" + ub.k + "'");
    }
    return toks;
  }

  function jsNextSig(toks, k) {
    for (var j = k + 1; j < toks.length; j++) {
      var t = toks[j];
      if (t.t === 'ws' || t.t === 'line' || t.t === 'com') continue;
      return t;
    }
    return null;
  }

  /* ---------- JS 轻量压缩：去注释与行首尾空白、合并空行，保留换行（保 ASI 安全） ---------- */
  function jsMinify(src) {
    var toks = jsScan(src);
    var out = '', atStart = true, pendingSpace = false, prevSig = null;
    for (var k = 0; k < toks.length; k++) {
      var tk = toks[k];
      if (tk.t === 'ws') {
        if (tk.v.indexOf('\n') !== -1) {
          if (!atStart) { out += '\n'; atStart = true; }
          pendingSpace = false;
        } else pendingSpace = true;
        continue;
      }
      if (tk.t === 'line') continue; /* 行注释删除，其后换行由后续空白 token 承担 */
      if (tk.t === 'com') {
        /* 删除块注释：两侧都是标识符/数字且中间无空白（a、注释、b 紧贴）时补一个空格，避免粘连 */
        var nt = jsNextSig(toks, k);
        if (out && !atStart && prevSig && (prevSig.t === 'id' || prevSig.t === 'num') &&
            nt && (nt.t === 'id' || nt.t === 'num') &&
            out.charAt(out.length - 1) !== ' ') pendingSpace = true;
        continue;
      }
      if (atStart) { out += tk.v; atStart = false; }
      else if (pendingSpace) { out += ' ' + tk.v; }
      else out += tk.v;
      pendingSpace = false;
      prevSig = tk;
    }
    if (!out) return '';
    return out.replace(/[ \t]+$/, '') + (out.charAt(out.length - 1) === '\n' ? '' : '\n');
  }

  /* ---------- JS 美化：{ } 缩进换行、';' 断句；字符串/模板/正则原样 ---------- */
  var JS_SAMELINE = { ')': 1, ']': 1, ',': 1, ';': 1, '.': 1, '(': 1, '=>': 1 };
  var JS_SAMELINE_KW = { else: 1, catch: 1, finally: 1, while: 1 };

  function jsBeautify(src) {
    var toks = jsScan(src);
    var sig = [], k;
    for (k = 0; k < toks.length; k++) if (toks[k].t !== 'ws') sig.push(toks[k]);
    var out = '', depth = 0;
    function ind() { var s = ''; for (var q = 0; q < depth; q++) s += '  '; return s; }
    function atNl() { return !out || out.charAt(out.length - 1) === '\n'; }
    function put(s) { if (atNl()) out += ind(); out += s; }
    function spaceBetween(prev, tok) {
      var pv = prev.v, nv = tok.v;
      if (pv === '(' || pv === '[' || pv === '.' || pv === '?.') return false;
      if (nv === ')' || nv === ']' || nv === ',' || nv === ';' || nv === '.' || nv === '(' || nv === ':' || nv === '?.') return false;
      if (nv === '[' && (pv === ']' || pv === ')' || prev.t === 'id' || prev.t === 'num' || prev.t === 'str' || prev.t === 're' || prev.t === 'tmpl')) return false; /* 成员访问 list[0] */
      if (pv === '!' || pv === '~') return false;
      if (prev.t === 'com') return true; /* 行内注释后留一个空格 */
      return true;
    }
    for (var m = 0; m < sig.length; m++) {
      var tk = sig[m];
      var prev = m > 0 ? sig[m - 1] : null;
      var nxt = m + 1 < sig.length ? sig[m + 1] : null;
      /* 行注释：到行尾，必然断行 */
      if (tk.t === 'line') {
        if (atNl()) put(tk.v);
        else out += ' ' + tk.v;
        out += '\n';
        continue;
      }
      /* 块注释：独立成行的保持独立（前后源码有换行就换行），同行的保持原位 */
      if (tk.t === 'com') {
        if (tk.nlB && !atNl()) out += '\n';
        if (atNl()) put(tk.v);
        else if (out.charAt(out.length - 1) === ' ') out += tk.v;
        else out += ' ' + tk.v;
        if (tk.nlA) out += '\n';
        continue;
      }
      var v = tk.v;
      if (tk.t === 'punct' && v === '{') {
        if (atNl()) put('{');
        else {
          var tail = out.charAt(out.length - 1);
          out += (tail === ' ' || tail === '(' || tail === '[' ? '' : ' ') + '{';
        }
        out += '\n';
        depth++;
        continue;
      }
      if (tk.t === 'punct' && v === '}') {
        if (!atNl()) out += '\n';
        depth--;
        put('}');
        /* }) / }; / }, / }. / } else { / } catch / } while 等保持同行 */
        if (nxt && ((nxt.t === 'punct' && JS_SAMELINE[nxt.v]) ||
                    (nxt.t === 'id' && JS_SAMELINE_KW[nxt.v]))) continue;
        out += '\n';
        continue;
      }
      if (tk.t === 'punct' && v === ';') {
        put(';');
        if (nxt && nxt.t === 'punct' && (nxt.v === ')' || nxt.v === ';')) continue; /* for(;;) 不断行 */
        out += '\n';
        continue;
      }
      /* 通用 token：源码有换行则断行（保留 ASI 语义），否则按需加一个空格 */
      if (tk.nlB && !atNl()) out += '\n';
      if (atNl()) put(v);
      else if (prev && spaceBetween(prev, tk)) out += ' ' + v;
      else out += v;
    }
    if (!out) return '';
    return out.replace(/[ \t]+$/gm, '').replace(/\s+$/, '') + '\n';
  }

  /* =====================================================
   * 工具界面
   * ===================================================== */
  var BIG_INPUT = 200 * 1024; /* 约 200KB 以上提示 */

  var NOTE_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 4.2 21.4 19.6H2.6Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/><path d="M12 10.2v3.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><circle cx="12" cy="16.6" r="1.05" fill="currentColor"/></svg>';
  var ERR_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>';

  function render(body) {
    var mode = 'css'; /* css | js */

    /* ---------- 分段切换 ---------- */
    var tabs = h('div', 'tc-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', '语言');
    var tabCss = h('button', null, 'CSS');
    var tabJs = h('button', null, 'JavaScript');
    [tabCss, tabJs].forEach(function (b) {
      b.type = 'button';
      b.setAttribute('role', 'tab');
      tabs.appendChild(b);
    });
    tabCss.addEventListener('click', function () { setMode('css'); });
    tabJs.addEventListener('click', function () { setMode('js'); });

    /* ---------- 模式说明 ---------- */
    var note = h('div', 'tc-alert is-warn');
    note.innerHTML = NOTE_SVG; /* 静态图标，非用户输入 */
    var noteText = h('span');
    note.appendChild(noteText);

    /* ---------- 输入 ---------- */
    var input = document.createElement('textarea');
    input.className = 'tf-area grow';
    input.spellcheck = false;
    input.setAttribute('aria-label', '代码输入');

    /* ---------- 操作 ---------- */
    var minBtn = makeBtn('压缩', true);
    var fmtBtn = makeBtn('美化');
    minBtn.addEventListener('click', function () { run(true); });
    fmtBtn.addEventListener('click', function () { run(false); });

    /* ---------- 输出区 ---------- */
    var outWrap = h('div');
    outWrap.setAttribute('aria-live', 'polite');
    var errAlert = h('div', 'tc-alert is-err');
    errAlert.hidden = true;
    errAlert.innerHTML = ERR_SVG; /* 静态图标，非用户输入 */
    var errText = h('span');
    errAlert.appendChild(errText);
    var stats = h('p', 'tf-msg');
    var out = h('pre', 'tf-out mono');
    var copyBtn = makeBtn('复制结果');
    var reuseBtn = makeBtn('用作输入');
    var outBtnRow = btnRow(copyBtn, reuseBtn);
    outWrap.appendChild(errAlert);
    outWrap.appendChild(stats);
    outWrap.appendChild(out);
    outWrap.appendChild(outBtnRow);

    function setMode(m) {
      mode = m;
      tabCss.setAttribute('aria-selected', m === 'css' ? 'true' : 'false');
      tabJs.setAttribute('aria-selected', m === 'js' ? 'true' : 'false');
      if (m === 'css') {
        noteText.textContent = 'CSS 压缩按状态机扫描：字符串与 url() 内容原样保留，/*! ... */ 重要注释保留；删除普通注释、多余空白、块末分号并合并连续分号。全部在浏览器本地完成。';
        input.placeholder = '粘贴 CSS，例如：\n/*! 保留的重要注释 */\n.box {\n  /* 普通注释会被删掉 */\n  background: url(https://example.com/a.png) no-repeat;\n  content: "字符串里的 // 与 {} 不会被破坏";\n}';
      } else {
        noteText.textContent = '轻量压缩：去掉注释、行首行尾空白与空行，但保留换行以保证安全（避免破坏自动分号插入）；字符串、模板字符串与正则字面量原样保留。需要极限体积请使用 esbuild / terser。';
        input.placeholder = '粘贴 JavaScript，例如：\n// 注释会被删掉\nfunction greet(name) {\n  const msg = `你好, ${name}`; // 模板串原样保留\n  return msg; /* 块注释 */\n}';
      }
      errAlert.hidden = true;
    }
    tabCss.setAttribute('aria-selected', 'true');
    tabJs.setAttribute('aria-selected', 'false');
    setMode('css');

    /* ---------- 主流程 ---------- */
    function run(minify) {
      errAlert.hidden = true;
      stats.textContent = '';
      out.textContent = '';
      var src = input.value;
      if (!src.replace(/^\s+|\s+$/g, '')) {
        stats.textContent = '请先粘贴 ' + (mode === 'css' ? 'CSS' : 'JavaScript') + ' 代码。';
        return;
      }
      var big = src.length > BIG_INPUT;
      var result = '';
      try {
        if (mode === 'css') result = minify ? cssMinify(src) : cssBeautify(src);
        else result = minify ? jsMinify(src) : jsBeautify(src);
      } catch (e) {
        /* 不吞异常：把位置信息展示出来 */
        errText.textContent = '处理失败：' + (e && e.message ? e.message : String(e));
        errAlert.hidden = false;
        return;
      }
      out.textContent = result;
      var a = byteLen(src), b = byteLen(result);
      var pct = a > 0 ? Math.round((1 - b / a) * 1000) / 10 : 0;
      var trend = pct > 0 ? '减少 ' + pct + '%' : (pct < 0 ? '增加 ' + (-pct) + '%' : '体积相同');
      stats.textContent = '原始 ' + a + ' 字节 → 结果 ' + b + ' 字节，' + trend +
        (big ? ' · 内容较大，处理可能稍慢' : '');
    }

    copyBtn.addEventListener('click', function () {
      copyText(out.textContent, function (good) {
        miniToast(good ? '已复制到剪贴板' : '复制失败，请手动选择');
      });
    });
    reuseBtn.addEventListener('click', function () {
      if (!out.textContent) { miniToast('暂无结果可带入'); return; }
      input.value = out.textContent;
      miniToast('已把结果作为新输入');
    });

    /* ---------- 组装 ---------- */
    body.appendChild(tabs);
    body.appendChild(note);
    body.appendChild(input);
    body.appendChild(btnRow(minBtn, fmtBtn));
    body.appendChild(outWrap);
  }

  /* ---------- 登记（tool-page.js v9 合并 FUO_TOOL_DEFS 后调用 render） ---------- */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.minify = {
    name: 'CSS / JS 压缩与美化',
    tone: 'tone-amber',
    desc: '浏览器本地压缩或格式化 CSS 与 JavaScript，显示体积变化，不上传代码',
    svg: '<path d="M4 4.5h16M4 19.5h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="M8.5 8.5l3.5 3.5 3.5-3.5M8.5 15.5l3.5-3.5 3.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    render: render
  };
})();
