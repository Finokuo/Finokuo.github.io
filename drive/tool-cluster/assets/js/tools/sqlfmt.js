/* =====================================================
 * Fuo Tools · SQL 格式化（slug: sqlfmt）
 * SQL 美化（子句换行 / 缩进 / 关键字大小写）与压缩；
 * 保留字符串字面量、标识符引号与注释，不做语义改写。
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
    try {
      var blob = new Blob([text], { type: 'application/sql;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      return true;
    } catch (e) { return false; }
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
      t = setTimeout(function () { fn.apply(self, args); }, ms || 120);
    };
  }

  /* =====================================================
   * 关键字与多词子句表
   * ===================================================== */
  /* 保留字 / 数据类型：格式化时按选项统一大小写；不在此表内的 word 一律视为标识符，不改写 */
  var KEYWORDS = {};
  [
    'SELECT', 'FROM', 'WHERE', 'GROUP', 'BY', 'HAVING', 'ORDER', 'LIMIT', 'OFFSET', 'FETCH', 'NEXT', 'ROWS', 'ONLY',
    'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'TABLE', 'INDEX',
    'VIEW', 'TRIGGER', 'PROCEDURE', 'FUNCTION', 'DATABASE', 'SCHEMA', 'SEQUENCE', 'MATERIALIZED', 'TEMPORARY',
    'JOIN', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'OUTER', 'CROSS', 'NATURAL', 'ON', 'USING', 'AS', 'AND', 'OR', 'NOT',
    'IN', 'EXISTS', 'BETWEEN', 'LIKE', 'ILIKE', 'REGEXP', 'RLIKE', 'IS', 'NULL', 'TRUE', 'FALSE', 'UNKNOWN',
    'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'DISTINCT', 'ALL', 'ANY', 'SOME', 'UNION', 'EXCEPT', 'INTERSECT',
    'WITH', 'RECURSIVE', 'RETURNING', 'CONFLICT', 'NOTHING', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'UNIQUE',
    'CHECK', 'DEFAULT', 'CONSTRAINT', 'CASCADE', 'RESTRICT', 'AUTO_INCREMENT', 'IDENTITY', 'GRANT', 'REVOKE',
    'COMMIT', 'ROLLBACK', 'SAVEPOINT', 'BEGIN', 'START', 'TRANSACTION', 'DECLARE', 'IF', 'ELSEIF', 'WHILE', 'LOOP',
    'FOR', 'OVER', 'PARTITION', 'WINDOW', 'RANGE', 'UNBOUNDED', 'PRECEDING', 'FOLLOWING', 'CURRENT', 'ROW', 'ASC',
    'DESC', 'NULLS', 'FIRST', 'LAST', 'CAST', 'CONVERT', 'COLLATE', 'ESCAPE', 'INTERVAL', 'EXTRACT', 'POSITION',
    'SUBSTRING', 'TRIM', 'OVERLAY', 'COALESCE', 'NULLIF', 'LATERAL', 'REPLACE', 'IGNORE', 'LOW_PRIORITY',
    'HIGH_PRIORITY', 'DELAYED', 'QUICK', 'STRAIGHT_JOIN', 'FORCE', 'USE', 'EXPLAIN', 'ANALYZE', 'DESCRIBE', 'SHOW',
    'LOCK', 'UNLOCK', 'TABLES', 'PRIVILEGES', 'FLUSH', 'KILL', 'OPTIMIZE', 'REPAIR', 'LOAD', 'DATA', 'INFILE',
    'OUTFILE', 'DUPLICATE', 'MODIFY', 'CHANGE', 'ADD', 'COLUMN', 'RENAME', 'TO', 'AFTER', 'BEFORE', 'ENGINE',
    'CHARSET', 'CHARACTER', 'COMMENT', 'ZEROFILL', 'UNSIGNED', 'SIGNED', 'PRECISION', 'VARYING',
    'INT', 'INTEGER', 'BIGINT', 'SMALLINT', 'TINYINT', 'MEDIUMINT', 'DECIMAL', 'NUMERIC', 'FLOAT', 'DOUBLE', 'REAL',
    'BIT', 'BOOL', 'BOOLEAN', 'DATE', 'TIME', 'DATETIME', 'TIMESTAMP', 'YEAR', 'CHAR', 'VARCHAR', 'NVARCHAR',
    'NCHAR', 'TEXT', 'BLOB', 'CLOB', 'JSON', 'JSONB', 'UUID', 'SERIAL', 'ENUM', 'BINARY', 'VARBINARY'
  ].forEach(function (k) { KEYWORDS[k] = 1; });

  /* 多词子句：贪心最长匹配（4 → 2 词）。键用空格连接的大写形式 */
  var MULTI = {};
  [
    'LEFT OUTER JOIN', 'RIGHT OUTER JOIN', 'FULL OUTER JOIN', 'NATURAL LEFT JOIN', 'NATURAL RIGHT JOIN',
    'LEFT JOIN', 'RIGHT JOIN', 'FULL JOIN', 'INNER JOIN', 'CROSS JOIN', 'NATURAL JOIN', 'STRAIGHT_JOIN',
    'GROUP BY', 'ORDER BY', 'PARTITION BY', 'INSERT INTO', 'DELETE FROM', 'ON CONFLICT', 'DO NOTHING',
    'UNION ALL', 'WITH RECURSIVE', 'CREATE TABLE', 'CREATE INDEX', 'CREATE VIEW', 'CREATE OR REPLACE',
    'ALTER TABLE', 'DROP TABLE', 'DROP INDEX', 'PRIMARY KEY', 'FOREIGN KEY', 'NOT NULL', 'IS NULL', 'IS NOT NULL',
    'CHARACTER SET', 'NULLS FIRST', 'NULLS LAST', 'ON DUPLICATE', 'KEY UPDATE', 'FOR UPDATE', 'LOCK IN',
    'SHARE MODE', 'DO UPDATE', 'ON DUPLICATE KEY UPDATE', 'IF NOT EXISTS', 'IF EXISTS', 'OR REPLACE', 'ADD COLUMN', 'DROP COLUMN',
    'MODIFY COLUMN', 'CHANGE COLUMN', 'RENAME TO', 'RENAME COLUMN', 'SET NULL', 'SET DEFAULT', 'NO ACTION'
  ].forEach(function (k) { MULTI[k] = 1; });

  /* 顶格换行的主子句 */
  var CLAUSE_TOP = {};
  ['SELECT', 'FROM', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT', 'OFFSET', 'FETCH', 'INSERT INTO',
   'VALUES', 'UPDATE', 'SET', 'DELETE FROM', 'WITH', 'WITH RECURSIVE', 'UNION', 'UNION ALL', 'EXCEPT', 'INTERSECT',
   'ON CONFLICT', 'ON DUPLICATE KEY UPDATE', 'RETURNING', 'WINDOW', 'CREATE TABLE', 'CREATE INDEX', 'CREATE VIEW',
   'CREATE OR REPLACE', 'ALTER TABLE', 'DROP TABLE', 'DROP INDEX', 'TRUNCATE', 'REPLACE INTO'
  ].forEach(function (k) { CLAUSE_TOP[k] = 1; });

  /* 换行 + 缩进一级的 JOIN 类 */
  var CLAUSE_JOIN = {};
  ['JOIN', 'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'FULL JOIN', 'LEFT OUTER JOIN', 'RIGHT OUTER JOIN',
   'FULL OUTER JOIN', 'CROSS JOIN', 'NATURAL JOIN', 'NATURAL LEFT JOIN', 'NATURAL RIGHT JOIN', 'STRAIGHT_JOIN'
  ].forEach(function (k) { CLAUSE_JOIN[k] = 1; });

  /* 逗号换行的子句（其余子句的列表保持单行） */
  var COMMA_BREAK = { 'SELECT': 1, 'SET': 1, 'VALUES': 1 };

  /* 函数型关键字：虽属保留字，但语法上是函数，后面紧跟括号不加空格 */
  var FUNC_KW = {
    COALESCE: 1, NULLIF: 1, CAST: 1, CONVERT: 1, EXTRACT: 1,
    POSITION: 1, SUBSTRING: 1, TRIM: 1, OVERLAY: 1
  };

  /* 其后紧跟表名的子句：表名后的括号是列清单，需要空格（INSERT INTO t (a, b)） */
  var TABLE_CLAUSES = {
    'INSERT INTO': 1, 'REPLACE INTO': 1, 'UPDATE': 1, 'DELETE FROM': 1, 'CREATE TABLE': 1,
    'ALTER TABLE': 1, 'DROP TABLE': 1, 'TRUNCATE': 1, 'CREATE INDEX': 1, 'CREATE VIEW': 1, 'TABLE': 1
  };

  var ID_START = /[A-Za-z_\u0080-\uFFFF]/;
  var ID_PART = /[A-Za-z0-9_\u0080-\uFFFF$@]/;
  var DIGIT = /[0-9]/;

  /* =====================================================
   * 词法分析：切分为 token，保留原始字面量
   * token: { type: 'ws'|'comment'|'string'|'ident'|'number'|'word'|'punct', value: string }
   * dialect: 'ansi' | 'mysql' | 'postgres' | 'tsql'
   * ===================================================== */
  function tokenize(sql, dialect) {
    var toks = [], i = 0, n = sql.length, err = '';
    var backslashEscape = dialect === 'mysql'; /* MySQL 默认支持反斜杠转义 */
    while (i < n) {
      var ch = sql.charAt(i), j;
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v') {
        j = i + 1;
        while (j < n && /\s/.test(sql.charAt(j))) j++;
        toks.push({ type: 'ws', value: sql.slice(i, j) });
        i = j;
      } else if (ch === '-' && sql.charAt(i + 1) === '-') {
        j = sql.indexOf('\n', i);
        if (j === -1) j = n;
        toks.push({ type: 'comment', value: sql.slice(i, j) });
        i = j;
      } else if (ch === '/' && sql.charAt(i + 1) === '*') {
        j = sql.indexOf('*/', i + 2);
        if (j === -1) { toks.push({ type: 'comment', value: sql.slice(i) }); err = '块注释 /* 未闭合'; i = n; }
        else { toks.push({ type: 'comment', value: sql.slice(i, j + 2) }); i = j + 2; }
      } else if (ch === '#' && !ID_PART.test(sql.charAt(i + 1) || '')) {
        /* # 注释（MySQL）；#temp 这类临时表名仍按标识符处理 */
        j = sql.indexOf('\n', i);
        if (j === -1) j = n;
        toks.push({ type: 'comment', value: sql.slice(i, j) });
        i = j;
      } else if (ch === "'" || ch === '"' || ch === '`') {
        var quote = ch, buf = ch;
        j = i + 1;
        var closed = false;
        while (j < n) {
          var c = sql.charAt(j);
          if (backslashEscape && c === '\\' && j + 1 < n) { buf += sql.slice(j, j + 2); j += 2; continue; }
          if (c === quote) {
            if (sql.charAt(j + 1) === quote) { buf += quote + quote; j += 2; continue; } /* '' 转义 */
            buf += quote; j++; closed = true; break;
          }
          buf += c; j++;
        }
        if (!closed) err = err || (quote === "'" ? '字符串 \' 未闭合' : '引号 ' + quote + ' 未闭合');
        /* MySQL 中双引号是字符串；其余方言是标识符。统一按原样保留，仅用于区分「不改写大小写」 */
        toks.push({ type: quote === "'" || (quote === '"' && dialect === 'mysql') ? 'string' : 'ident', value: buf });
        i = j;
      } else if (ch === '[' && dialect === 'tsql') {
        j = sql.indexOf(']', i);
        if (j === -1) { toks.push({ type: 'ident', value: sql.slice(i) }); err = err || '方括号 [ 未闭合'; i = n; }
        else { toks.push({ type: 'ident', value: sql.slice(i, j + 1) }); i = j + 1; }
      } else if (DIGIT.test(ch) || (ch === '.' && DIGIT.test(sql.charAt(i + 1) || ''))) {
        j = i;
        while (j < n && /[0-9a-fA-FxX._]/.test(sql.charAt(j))) j++;
        /* 科学计数法：1e-5 / 1.5E+3 */
        if (j < n && (sql.charAt(j) === 'e' || sql.charAt(j) === 'E')) {
          var k = j + 1;
          if (sql.charAt(k) === '+' || sql.charAt(k) === '-') k++;
          if (DIGIT.test(sql.charAt(k) || '')) { j = k; while (j < n && DIGIT.test(sql.charAt(j))) j++; }
        }
        toks.push({ type: 'number', value: sql.slice(i, j) });
        i = j;
      } else if (ID_START.test(ch)) {
        j = i + 1;
        while (j < n && ID_PART.test(sql.charAt(j))) j++;
        /* T-SQL 的 @变量 / @@系统变量 */
        var word = sql.slice(i, j);
        toks.push({ type: 'word', value: word, upper: word.toUpperCase() });
        i = j;
      } else {
        toks.push({ type: 'punct', value: ch });
        i++;
      }
    }
    return { toks: toks, err: err };
  }

  /* ---------- token 辅助 ---------- */
  function isWord(t) { return t.type === 'word'; }

  /* 从下标 k 起，跳过 ws / comment，取下一个有效 token 的下标；找不到返回 -1 */
  function nextMeaningful(toks, k) {
    for (var i = k; i < toks.length; i++) {
      if (toks[i].type !== 'ws' && toks[i].type !== 'comment') return i;
    }
    return -1;
  }

  /* 贪心匹配多词关键字：返回 { text, len }（len 为消耗的 word 数量），未匹配返回 null */
  function matchMulti(toks, k) {
    if (!isWord(toks[k])) return null;
    var words = [], idx = [], i = k;
    while (i < toks.length && words.length < 4) {
      if (toks[i].type === 'ws' || toks[i].type === 'comment') { i++; continue; }
      if (!isWord(toks[i])) break;
      words.push(toks[i].upper);
      idx.push(i);
      i++;
    }
    for (var len = words.length; len >= 2; len--) {
      var key = words.slice(0, len).join(' ');
      if (MULTI[key]) {
        /* 消耗的原始 token 区间（含中间的 ws/comment） */
        var endIdx = idx[len - 1];
        return { text: key, from: k, to: endIdx };
      }
    }
    return null;
  }

  function applyCase(word, mode) {
    if (mode === 'upper') return word.toUpperCase();
    if (mode === 'lower') return word.toLowerCase();
    if (mode === 'capitalize') return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    return word;
  }

  /* ---------- 空格规则：prev / cur 为有效 token ---------- */
  function needSpace(prev, cur) {
    if (!prev) return false;
    var pv = prev.value, cv = cur.value;
    if (cur.type === 'punct') {
      if (cv === ',' || cv === ')' || cv === ';' || cv === '.') return false;
      if (cv === '(') {
        /* 函数调用 / 分组：标识符或函数型关键字紧邻括号不加空格；
           关键字后的括号加空格，如 IN ( 、VALUES ( ；表名后的列清单括号也加空格 */
        if (prev.type === 'ident' || prev.type === 'number') return false;
        if (prev.type === 'word') {
          var u = prev.upper;
          if (prev._tableName) return true; /* INSERT INTO t (a, b)：表名后的列清单括号 */
          if (!KEYWORDS[u]) return false;   /* count(...) */
          if (FUNC_KW[u]) return false;     /* COALESCE(...) */
          return true;
        }
        return true;
      }
      return true;
    }
    if (prev.type === 'punct') {
      if (pv === '(' || pv === '.' || pv === '~') return false;
      return true;
    }
    return true;
  }

  /* =====================================================
   * 格式化
   * opts: { indent: '2'|'4'|'tab', kwCase: 'upper'|'lower'|'capitalize'|'keep' }
   * 返回 { out, err, stats }
   * ===================================================== */
  function formatSql(sql, opts) {
    var lex = tokenize(sql, opts.dialect);
    var toks = lex.toks, err = lex.err;
    var unit = opts.indent === 'tab' ? '\t' : new Array((opts.indent | 0) + 1).join(' ');

    var lines = [];          /* 已输出行 */
    var cur = '';            /* 当前行缓冲 */
    var needNl = false;      /* 下次输出前是否换行 */
    var nextIndent = 0;      /* 换行后的缩进层级 */
    var depth = 0;           /* 子查询括号深度 */
    var subqStack = [];      /* 每层括号是否子查询 */
    var groupDepth = 0;      /* 分组括号深度（非子查询，如函数参数、列清单）：其内不做子句换行 */
    var expectTable = false; /* 下一个标识符是否处于表名位置 */
    var caseStack = [];      /* CASE 嵌套层级 */
    var clause = '';         /* 当前子句名（大写） */
    var prev = null;         /* 上一个输出的有效 token */

    var stats = { keywords: 0, statements: 0, comments: 0 };

    function indentStr(level) {
      var s = '';
      for (var i = 0; i < level; i++) s += unit;
      return s;
    }

    function pushTok(text, tok) {
      if (needNl) {
        if (cur.replace(/\s+$/, '') !== '') lines.push(cur.replace(/\s+$/, ''));
        cur = indentStr(nextIndent);
        needNl = false;
      } else if (cur !== '' && !/^\s*$/.test(cur) && needSpace(prev, tok)) {
        cur += ' ';
      } else if (cur === '') {
        cur = indentStr(nextIndent);
      }
      cur += text;
    }

    function requestNl(level) {
      needNl = true;
      nextIndent = level;
    }

    /* 输出一个关键字或标识符 token */
    function emitWord(tok) {
      var isKw = !!KEYWORDS[tok.upper];
      var text = isKw ? applyCase(tok.value, opts.kwCase) : tok.value;
      if (isKw) stats.keywords++;
      pushTok(text, tok);
      prev = tok;
      /* 表名位置：标识符（表名）而非关键字时，标记其后的括号需要空格 */
      if (expectTable) {
        if (!isKw) tok._tableName = true;
        expectTable = false;
      }
    }

    function emitRaw(text, tok) { pushTok(text, tok); prev = tok; }

    /* 主循环 */
    var i = 0, n = toks.length;
    while (i < n) {
      var t = toks[i];

      /* 空白：仅用于判断「原本是否有换行」，不直接输出 */
      if (t.type === 'ws') { i++; continue; }

      /* 注释：独立成行 */
      if (t.type === 'comment') {
        stats.comments++;
        var isLineComment = t.value.charAt(0) !== '/';
        pushTok(t.value.trim(), t);
        prev = t;
        requestNl(depth);
        i++;
        continue;
      }

      /* ---------- 括号 ---------- */
      if (t.type === 'punct' && t.value === '(') {
        var peek = nextMeaningful(toks, i + 1);
        var isSub = peek !== -1 && isWord(toks[peek]) &&
                    (toks[peek].upper === 'SELECT' || toks[peek].upper === 'WITH');
        subqStack.push(isSub);
        if (!isSub) groupDepth++;
        emitRaw('(', t);
        if (isSub) {
          depth++;
          clause = '';
          requestNl(depth);
        }
        i++;
        continue;
      }

      if (t.type === 'punct' && t.value === ')') {
        var wasSub = subqStack.pop();
        if (wasSub) {
          depth = Math.max(0, depth - 1);
          requestNl(depth);
        } else {
          groupDepth = Math.max(0, groupDepth - 1);
        }
        emitRaw(')', t);
        if (wasSub) clause = '';
        i++;
        continue;
      }

      /* ---------- 分号：语句结束 ---------- */
      if (t.type === 'punct' && t.value === ';') {
        emitRaw(';', t);
        stats.statements++;
        if (cur.replace(/\s+$/, '') !== '') lines.push(cur.replace(/\s+$/, ''));
        cur = '';
        lines.push('');        /* 语句之间空一行 */
        needNl = false;
        nextIndent = 0;
        depth = 0;
        subqStack = [];
        groupDepth = 0;
        expectTable = false;
        caseStack = [];
        clause = '';
        prev = null;
        i++;
        continue;
      }

      /* ---------- 逗号：按子句决定是否换行（分组括号内一律不换行） ---------- */
      if (t.type === 'punct' && t.value === ',') {
        emitRaw(',', t);
        if (groupDepth === 0 && COMMA_BREAK[clause]) {
          requestNl(depth + (clause === 'VALUES' ? 0 : 1));
        }
        i++;
        continue;
      }

      /* ---------- 关键字（含多词子句） ---------- */
      if (isWord(t)) {
        var multi = matchMulti(toks, i);
        var key = multi ? multi.text : t.upper;
        var firstTok = t;

        if (CLAUSE_TOP[key]) {
          /* 分组括号内（CAST(x AS INT)、EXTRACT(YEAR FROM d)）不做子句换行，也不改写当前子句 */
          if (groupDepth === 0) {
            requestNl(depth);
            clause = key;
            if (TABLE_CLAUSES[key]) expectTable = true;
          }
          /* 多词子句整体输出，中间保留单空格 */
          if (multi) {
            emitPhrase(multi, key);
            i = multi.to + 1;
          } else {
            emitWord(t);
            i++;
          }
          continue;
        }

        if (CLAUSE_JOIN[key]) {
          if (groupDepth === 0) {
            requestNl(depth + 1);
            clause = key;
          }
          if (multi) { emitPhrase(multi, key); i = multi.to + 1; }
          else { emitWord(t); i++; }
          continue;
        }

        if (key === 'AND' || key === 'OR') {
          if (groupDepth === 0) requestNl(depth + 1 + caseStack.length);
          emitWord(t);
          i++;
          continue;
        }

        if (key === 'ON' || key === 'USING') {
          /* 紧跟 JOIN 同行 */
          emitWord(t);
          i++;
          continue;
        }

        if (key === 'CASE') {
          caseStack.push(1);
          emitWord(t);
          i++;
          continue;
        }

        if (key === 'WHEN' || key === 'ELSE') {
          if (caseStack.length && groupDepth === 0) requestNl(depth + 1 + caseStack.length);
          emitWord(t);
          i++;
          continue;
        }

        if (key === 'THEN') {
          emitWord(t);
          i++;
          continue;
        }

        if (key === 'END') {
          var lvl = caseStack.length ? caseStack.length - 1 : 0;
          if (caseStack.length) {
            if (groupDepth === 0) requestNl(depth + 1 + lvl);
            caseStack.pop();
          }
          emitWord(t);
          i++;
          continue;
        }

        /* 普通 word：区分关键字与标识符 */
        if (multi) {
          /* 未归类但属多词组合（如 NOT NULL / IS NULL）：整体按关键字处理 */
          emitPhrase(multi, key);
          i = multi.to + 1;
          continue;
        }
        emitWord(firstTok);
        i++;
        continue;
      }

      /* ---------- 其余：字符串 / 标识符 / 数字 / 符号 ---------- */
      emitRaw(t.value, t);
      i++;
    }

    if (cur.replace(/\s+$/, '') !== '') lines.push(cur.replace(/\s+$/, ''));

    /* 收尾：去掉首尾多余空行，语句间最多保留一个空行 */
    while (lines.length && lines[0] === '') lines.shift();
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    var compact = [];
    for (var L = 0; L < lines.length; L++) {
      if (lines[L] === '' && compact.length && compact[compact.length - 1] === '') continue;
      compact.push(lines[L]);
    }
    if (!stats.statements && compact.length) stats.statements = 1;

    return { out: compact.join('\n'), err: err, stats: stats };

    /* 输出多词子句：逐词按大小写规则输出，词间单空格 */
    function emitPhrase(m, upperKey) {
      var parts = upperKey.split(' ');
      var idx = 0;
      for (var p = m.from; p <= m.to; p++) {
        if (toks[p].type !== 'word') continue;
        var word = parts[idx] || toks[p].upper;
        var text = opts.kwCase === 'keep' ? toks[p].value : applyCase(word, opts.kwCase);
        stats.keywords++;
        pushTok(text, toks[p]);
        prev = toks[p];
        idx++;
      }
    }
  }

  /* =====================================================
   * 压缩：单行输出，去掉注释（行注释会吞掉后续内容）
   * ===================================================== */
  function compressSql(sql, opts) {
    var lex = tokenize(sql, opts.dialect);
    var toks = lex.toks, err = lex.err;
    var out = '', prev = null, removed = 0;
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (t.type === 'ws') continue;
      if (t.type === 'comment') { removed++; continue; }
      var text;
      if (t.type === 'word') {
        var isKw = !!KEYWORDS[t.upper];
        text = isKw ? applyCase(t.value, opts.kwCase) : t.value;
      } else {
        text = t.value;
      }
      if (prev && needSpace(prev, t)) out += ' ';
      out += text;
      prev = t;
    }
    return { out: out, err: err, stats: { removedComments: removed } };
  }

  /* =====================================================
   * 仅转换关键字大小写（保持原有排版）
   * ===================================================== */
  function recaseSql(sql, opts) {
    var lex = tokenize(sql, opts.dialect);
    var toks = lex.toks, err = lex.err;
    var out = '', count = 0;
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (t.type === 'word' && KEYWORDS[t.upper]) {
        out += applyCase(t.value, opts.kwCase);
        count++;
      } else {
        out += t.value;
      }
    }
    return { out: out, err: err, stats: { keywords: count } };
  }

  /* =====================================================
   * 工具界面
   * ===================================================== */
  var SAMPLE = [
    'select u.id, u.username, u.email, count(o.id) as order_count, sum(o.total) as total_spent',
    'from users u left join orders o on o.user_id = u.id and o.status = \'paid\'',
    'where u.active = 1 and u.created_at >= \'2026-01-01\' and (u.role = \'admin\' or u.role = \'owner\')',
    'group by u.id, u.username, u.email having count(o.id) > 3 order by total_spent desc limit 50;',
    '',
    'insert into audit_log (user_id, action, payload) values (1, \'login\', \'{"ip":"1.2.3.4"}\'), (2, \'logout\', null);'
  ].join('\n');

  function render(body) {
    var mode = 'format';   /* format | compress | recase */

    var inArea = makeArea('grow', '在此粘贴 SQL…');
    inArea.value = SAMPLE;

    var dialectSel = makeSelect([
      ['ansi', '标准 SQL'], ['mysql', 'MySQL / MariaDB'], ['postgres', 'PostgreSQL'], ['tsql', 'SQL Server']
    ], 'ansi');
    var indentSel = makeSelect([['2', '2 空格'], ['4', '4 空格'], ['tab', 'Tab']], '2');
    var caseSel = makeSelect([
      ['upper', '关键字大写'], ['lower', '关键字小写'], ['capitalize', '首字母大写'], ['keep', '保持原样']
    ], 'upper');

    var modeTabs = h('div', 'tc-tabs');
    modeTabs.setAttribute('role', 'tablist');
    modeTabs.setAttribute('aria-label', '处理模式');
    var modeBtns = {};
    [['format', '格式化'], ['compress', '压缩为单行'], ['recase', '仅转换大小写']].forEach(function (m) {
      var b = h('button', null, m[1]);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', m[0] === mode ? 'true' : 'false');
      b.addEventListener('click', function () { setMode(m[0]); });
      modeTabs.appendChild(b);
      modeBtns[m[0]] = b;
    });

    var optRow = h('div');
    optRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px 18px;align-items:flex-end';
    optRow.appendChild(fieldRow('方言', dialectSel));
    var indentWrap = fieldRow('缩进', indentSel);
    optRow.appendChild(indentWrap);
    optRow.appendChild(fieldRow('关键字', caseSel));

    var fmtBtn = makeBtn('格式化', true);
    var copyBtn = makeBtn('复制结果');
    var dlBtn = makeBtn('下载 .sql');
    var sampleBtn = makeBtn('载入示例');
    var clearBtn = makeBtn('清空');

    var out = h('pre', 'tf-out mono');
    out.setAttribute('aria-live', 'polite');
    var msg = h('p', 'tf-msg');
    var errEl = h('p', 'tf-msg is-err');

    function currentOpts() {
      return { dialect: dialectSel.value, indent: indentSel.value, kwCase: caseSel.value };
    }

    function regen() {
      var src = inArea.value;
      out.textContent = '';
      msg.textContent = '';
      errEl.textContent = '';
      if (!src.replace(/^\s+|\s+$/g, '')) { msg.textContent = '等待输入…'; return; }
      var o = currentOpts(), res;
      try {
        if (mode === 'compress') res = compressSql(src, o);
        else if (mode === 'recase') res = recaseSql(src, o);
        else res = formatSql(src, o);
      } catch (e) {
        errEl.textContent = '解析失败：' + (e && e.message ? e.message : '未知错误');
        return;
      }
      out.textContent = res.out;
      if (res.err) errEl.textContent = '提示：' + res.err + '（已按原样保留到输出）';
      var parts = [];
      if (mode === 'format') {
        parts.push(res.stats.statements + ' 条语句');
        parts.push(res.stats.keywords + ' 个关键字');
        if (res.stats.comments) parts.push(res.stats.comments + ' 处注释');
        parts.push(res.out.split('\n').length + ' 行');
      } else if (mode === 'compress') {
        parts.push(src.length + ' → ' + res.out.length + ' 字符');
        if (res.stats.removedComments) parts.push('已移除 ' + res.stats.removedComments + ' 处注释');
      } else {
        parts.push('已转换 ' + res.stats.keywords + ' 个关键字');
        parts.push('排版未改动');
      }
      msg.textContent = parts.join(' · ');
    }

    var onInput = debounce(regen, 120);
    inArea.addEventListener('input', onInput);
    [dialectSel, indentSel, caseSel].forEach(function (s) {
      s.addEventListener('change', regen);
    });

    function setMode(m) {
      mode = m;
      for (var k in modeBtns) {
        if (Object.prototype.hasOwnProperty.call(modeBtns, k)) {
          modeBtns[k].setAttribute('aria-selected', k === m ? 'true' : 'false');
        }
      }
      indentWrap.hidden = m !== 'format';
      fmtBtn.textContent = m === 'format' ? '格式化' : (m === 'compress' ? '压缩' : '转换大小写');
      regen();
    }

    fmtBtn.addEventListener('click', regen);
    copyBtn.addEventListener('click', function () {
      if (!out.textContent) { miniToast('没有可复制的内容'); return; }
      copyText(out.textContent, function (good) {
        miniToast(good ? '已复制到剪贴板' : '复制失败，请手动选择');
      });
    });
    dlBtn.addEventListener('click', function () {
      if (!out.textContent) { miniToast('没有可下载的内容'); return; }
      miniToast(downloadText('formatted.sql', out.textContent) ? '已开始下载 formatted.sql' : '下载失败');
    });
    sampleBtn.addEventListener('click', function () { inArea.value = SAMPLE; regen(); });
    clearBtn.addEventListener('click', function () { inArea.value = ''; regen(); inArea.focus(); });

    body.appendChild(modeTabs);
    body.appendChild(inArea);
    body.appendChild(optRow);
    body.appendChild(btnRow(fmtBtn, copyBtn, dlBtn, sampleBtn, clearBtn));
    body.appendChild(out);
    body.appendChild(msg);
    body.appendChild(errEl);

    setMode('format');
  }

  /* ---------- 登记 ---------- */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.sqlfmt = {
    name: 'SQL 格式化',
    tone: 'tone-violet',
    desc: 'SQL 美化与压缩：子句换行缩进、关键字大小写转换，保留字符串与注释',
    svg: '<ellipse cx="12" cy="6" rx="7.5" ry="3.2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M4.5 6v6c0 1.8 3.4 3.2 7.5 3.2s7.5-1.4 7.5-3.2V6" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M4.5 12v6c0 1.8 3.4 3.2 7.5 3.2s7.5-1.4 7.5-3.2v-6" stroke="currentColor" stroke-width="1.8" fill="none"/>',
    render: render
  };
})();
