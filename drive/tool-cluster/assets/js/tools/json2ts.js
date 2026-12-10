/* =====================================================
 * Fuo Tools · JSON → TypeScript 类型（slug: json2ts）
 * 递归推断 JSON 结构 → interface / type 定义。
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

  /* ---------- 类型模型 ----------
   * 节点形态：
   *   { k:'prim', name:'string' }
   *   { k:'arr',  elem:<节点> }
   *   { k:'obj',  props:{ key: { node:<节点>, optional:bool } }, order:[key...] }
   *   { k:'union', items:[<节点>...] }
   * -------------------------------- */
  var PRIM_ORDER = ['string', 'number', 'boolean', 'null'];

  function prim(name) { return { k: 'prim', name: name }; }

  function unionKey(node) {
    if (node.k === 'prim') return 'p:' + node.name;
    if (node.k === 'arr') return 'a[' + unionKey(node.elem) + ']';
    if (node.k === 'obj') {
      return 'o{' + node.order.map(function (k) {
        return JSON.stringify(k) + (node.props[k].optional ? '?' : '') + ':' + unionKey(node.props[k].node);
      }).join(',') + '}';
    }
    return 'u(' + node.items.map(unionKey).sort().join('|') + ')';
  }

  /* 合并两个节点为「最宽兼容」类型 */
  function mergeNode(a, b) {
    if (!a) return b;
    if (!b) return a;
    if (unionKey(a) === unionKey(b)) return a;

    /* 拆开 union 后逐个合并，避免 union 爆炸 */
    var la = a.k === 'union' ? a.items : [a];
    var lb = b.k === 'union' ? b.items : [b];
    var pool = la.concat(lb);
    var out = [];
    var seen = {};
    pool.forEach(function (n) {
      var key = unionKey(n);
      if (seen[key]) return;
      /* 尝试与已有项合并（对象/数组） */
      for (var i = 0; i < out.length; i++) {
        if (out[i].k === n.k && (n.k === 'obj' || n.k === 'arr')) {
          out[i] = mergeNode(out[i], n);
          seen[unionKey(out[i])] = true;
          return;
        }
      }
      seen[key] = true;
      out.push(n);
    });

    /* 排序：原始类型按固定序，对象/数组在后 */
    out.sort(function (x, y) {
      var rx = x.k === 'prim' ? PRIM_ORDER.indexOf(x.name) : 99;
      var ry = y.k === 'prim' ? PRIM_ORDER.indexOf(y.name) : 99;
      if (rx !== ry) return rx - ry;
      return unionKey(x) < unionKey(y) ? -1 : 1;
    });

    if (out.length === 1) return out[0];
    return { k: 'union', items: out };
  }

  /* JSON 值 → 类型节点 */
  function infer(value) {
    if (value === null) return prim('null');
    var t = typeof value;
    if (t === 'string') return prim('string');
    if (t === 'number') return prim('number');
    if (t === 'boolean') return prim('boolean');
    if (Array.isArray(value)) {
      if (!value.length) return { k: 'arr', elem: null };   /* 空数组：any[] */
      var elem = null;
      value.forEach(function (v) { elem = mergeNode(elem, infer(v)); });
      return { k: 'arr', elem: elem };
    }
    if (t === 'object') {
      var props = {};
      var order = [];
      Object.keys(value).forEach(function (k) {
        order.push(k);
        props[k] = { node: infer(value[k]), optional: false };
      });
      return { k: 'obj', props: props, order: order };
    }
    return prim('any');
  }

  /* 合并两个对象节点：缺失的键标为可选 */
  function mergeObj(a, b) {
    var props = {};
    var order = a.order.slice();
    a.order.forEach(function (k) { props[k] = { node: a.props[k].node, optional: a.props[k].optional }; });
    b.order.forEach(function (k) {
      if (props[k]) {
        props[k].node = mergeNode(props[k].node, b.props[k].node);
      } else {
        order.push(k);
        props[k] = { node: b.props[k].node, optional: true };
      }
    });
    /* a 中有、b 中没有的键 → 可选 */
    a.order.forEach(function (k) {
      if (!b.props[k]) props[k].optional = true;
    });
    return { k: 'obj', props: props, order: order };
  }

  /* mergeNode 对同类对象/数组走专门的合并 */
  var _baseMerge = mergeNode;
  mergeNode = function (a, b) {
    if (a && b && a.k === 'obj' && b.k === 'obj') return mergeObj(a, b);
    if (a && b && a.k === 'arr' && b.k === 'arr') {
      if (!a.elem || !b.elem) return { k: 'arr', elem: a.elem || b.elem };
      return { k: 'arr', elem: _baseMerge(a.elem, b.elem) };
    }
    return _baseMerge(a, b);
  };

  /* ---------- 命名 ---------- */
  function pascal(str) {
    var s = String(str).replace(/[^A-Za-z0-9]+/g, ' ').trim();
    if (!s) return 'Item';
    var out = s.split(/\s+/).map(function (w) {
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join('');
    if (/^[0-9]/.test(out)) out = 'T' + out;
    return out;
  }

  function singularize(name) {
    if (/ies$/i.test(name) && name.length > 3) return name.slice(0, -3) + 'y';
    if (/(s|ses|xes|zes|ches|shes)$/i.test(name) && name.length > 3) {
      if (/ses$/i.test(name) || /xes$/i.test(name) || /zes$/i.test(name) ||
          /ches$/i.test(name) || /shes$/i.test(name)) return name.slice(0, -2);
      return name.slice(0, -1);
    }
    return name;
  }

  /* ---------- 渲染 ---------- */
  var TS_KEYWORDS = {
    'break': 1, 'case': 1, 'catch': 1, 'class': 1, 'const': 1, 'continue': 1,
    'debugger': 1, 'default': 1, 'delete': 1, 'do': 1, 'else': 1, 'enum': 1,
    'export': 1, 'extends': 1, 'false': 1, 'finally': 1, 'for': 1, 'function': 1,
    'if': 1, 'import': 1, 'in': 1, 'instanceof': 1, 'new': 1, 'null': 1,
    'return': 1, 'super': 1, 'switch': 1, 'this': 1, 'throw': 1, 'true': 1,
    'try': 1, 'typeof': 1, 'var': 1, 'void': 1, 'while': 1, 'with': 1,
    'as': 1, 'implements': 1, 'interface': 1, 'let': 1, 'package': 1,
    'private': 1, 'protected': 1, 'public': 1, 'static': 1, 'yield': 1,
    'any': 1, 'boolean': 1, 'constructor': 1, 'declare': 1, 'get': 1,
    'module': 1, 'require': 1, 'number': 1, 'set': 1, 'string': 1,
    'symbol': 1, 'type': 1, 'from': 1, 'of': 1
  };

  var IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

  function propKey(k) {
    return IDENT_RE.test(k) ? k : JSON.stringify(k);
  }

  function typeRef(node) {
    if (!node) return 'any';
    if (node.k === 'prim') return node.name;
    if (node.k === 'arr') return node.elem ? typeRef(node.elem) + '[]' : 'any[]';
    if (node.k === 'union') return node.items.map(typeRef).join(' | ');
    return 'object';   /* obj 由生成器展开，此处不会走到 */
  }

  /* 生成器：收集 interface 定义并输出 */
  function generate(root, opts) {
    var indent;
    if (opts.indent === 'tab') indent = '\t';
    else {
      var w = parseInt(opts.indent, 10);
      indent = new Array((w > 0 && w <= 16 ? w : 2) + 1).join(' ');
    }
    var decls = [];
    var used = {};
    var stats = { interfaces: 0, props: 0, optional: 0, unions: 0 };

    function uniqName(base) {
      var name = base;
      var n = 2;
      while (used[name]) { name = base + n; n++; }
      used[name] = true;
      return name;
    }

    /* 需要括号包裹的数组元素（union 或含数组的对象引用） */
    function arrElemRef(node, hint) {
      var ref;
      if (node.k === 'obj') {
        ref = register(node, hint);
      } else if (node.k === 'union') {
        stats.unions++;
        ref = node.items.map(function (it) {
          if (it.k === 'obj') return register(it, hint);
          if (it.k === 'arr') return (it.elem ? arrElemRef(it.elem, hint) : 'any') + '[]';
          return typeRef(it);
        }).join(' | ');
      } else {
        ref = typeRef(node);
      }
      if (node.k === 'union' || node.k === 'arr') return '(' + ref + ')';
      return ref;
    }

    var hintName = opts.rootName || 'Root';

    function register(node, hint) {
      if (node.k !== 'obj') return typeRef(node);
      var name = uniqName(pascal(hint));
      var decl = { name: name, props: [], node: node };
      decls.push(decl);
      stats.interfaces++;
      node.order.forEach(function (k) {
        var p = node.props[k];
        var child = p.node;
        var t;
        if (child.k === 'obj') {
          t = register(child, k);
        } else if (child.k === 'arr') {
          if (!child.elem) t = 'any[]';
          else if (child.elem.k === 'obj') t = register(child.elem, singularize(k)) + '[]';
          else t = arrElemRef(child.elem, singularize(k)) + '[]';
        } else if (child.k === 'union') {
          stats.unions++;
          t = child.items.map(function (it) {
            if (it.k === 'obj') return register(it, singularize(k));
            if (it.k === 'arr') {
              if (!it.elem) return 'any[]';
              if (it.elem.k === 'obj') return register(it.elem, singularize(k)) + '[]';
              return arrElemRef(it.elem, singularize(k)) + '[]';
            }
            return typeRef(it);
          }).join(' | ');
        } else {
          t = typeRef(child);
        }
        decl.props.push({ key: k, type: t, optional: p.optional });
        stats.props++;
        if (p.optional) stats.optional++;
      });
      return name;
    }

    var rootRef;
    if (root.k === 'obj') {
      rootRef = register(root, hintName);
    } else if (root.k === 'arr') {
      /* 根数组：元素用「根名 + Row」，把根名留给顶层别名 */
      if (!root.elem) rootRef = 'any[]';
      else if (root.elem.k === 'obj') rootRef = register(root.elem, hintName + 'Row') + '[]';
      else rootRef = arrElemRef(root.elem, hintName + 'Row') + '[]';
    } else {
      rootRef = typeRef(root);
    }

    /* 根不是对象时，用 type 别名包一层 */
    if (root.k !== 'obj') {
      var aliasName = uniqName(pascal(hintName));
      decls.push({
        name: aliasName, props: null,
        alias: rootRef
      });
      stats.interfaces++;
      rootRef = aliasName;
    }

    /* 输出 */
    var kw = opts.syntax === 'type' ? 'type' : 'interface';
    var exp = opts.export ? 'export ' : '';
    var ro = opts.readonly ? 'readonly ' : '';
    var lines = [];

    decls.forEach(function (d) {
      if (lines.length) lines.push('');
      if (d.props === null) {
        lines.push(exp + 'type ' + d.name + ' = ' + d.alias + ';');
        return;
      }
      if (kw === 'type') {
        lines.push(exp + 'type ' + d.name + ' = {');
      } else {
        lines.push(exp + 'interface ' + d.name + ' {');
      }
      d.props.forEach(function (p) {
        lines.push(indent + ro + propKey(p.key) + (p.optional ? '?' : '') + ': ' + p.type + ';');
      });
      lines.push(kw === 'type' ? '};' : '}');
    });

    return {
      text: lines.join('\n') + '\n',
      rootName: rootRef,
      stats: stats
    };
  }

  /* ---------- JSON 解析（带位置提示） ---------- */
  function parseJson(text) {
    var trimmed = text.replace(/^\uFEFF/, '').trim();
    if (!trimmed) return { err: '请输入 JSON' };
    try {
      return { value: JSON.parse(trimmed) };
    } catch (e) {
      var msg = e && e.message ? e.message : String(e);
      var at = msg.match(/position\s+(\d+)/i);
      if (at) {
        var pos = parseInt(at[1], 10);
        var before = trimmed.slice(0, pos);
        var lines = before.split('\n');
        return { err: 'JSON 解析失败：第 ' + lines.length + ' 行第 ' + (lines[lines.length - 1].length + 1) + ' 列 — ' + msg };
      }
      return { err: 'JSON 解析失败：' + msg };
    }
  }

  /* ---------- 样例 ---------- */
  var SAMPLE = '{\n' +
    '  "id": 1024,\n' +
    '  "name": "Fuo Tools",\n' +
    '  "active": true,\n' +
    '  "tags": ["dev", "local"],\n' +
    '  "owner": {\n' +
    '    "login": "finokuo",\n' +
    '    "since": 2024\n' +
    '  },\n' +
    '  "metrics": [\n' +
    '    { "name": "pv", "value": 1200 },\n' +
    '    { "name": "uv", "value": 380, "unit": "人" }\n' +
    '  ],\n' +
    '  "note": null\n' +
    '}';

  /* ---------- 界面 ---------- */
  function render(body) {
    var inArea = makeArea('粘贴 JSON 对象，或 JSON 数组（数组元素作为多个样本，用于推断可选字段）');
    inArea.value = SAMPLE;
    inArea.style.minHeight = '200px';

    var rootIn = makeInput('Root', 'Root');
    var syntaxSel = makeSelect([['interface', 'interface'], ['type', 'type']], 'interface');
    var indentSel = makeSelect([['2', '2 空格'], ['4', '4 空格'], ['tab', 'Tab']], '2');

    var exportChk = makeChk('export', true);
    var roChk = makeChk('readonly', false);

    function makeChk(label, checked) {
      var wrap = h('label', 'tf');
      wrap.style.cssText = 'flex-direction:row;align-items:center;gap:6px;cursor:pointer';
      var c = document.createElement('input');
      c.type = 'checkbox';
      c.checked = !!checked;
      wrap.appendChild(c);
      wrap.appendChild(h('span', 'tf-label mono', label));
      wrap.__input = c;
      return wrap;
    }

    var outArea = makeArea('');
    outArea.readOnly = true;
    outArea.style.minHeight = '220px';
    outArea.style.fontFamily = 'var(--mono, ui-monospace, monospace)';

    var msg = h('p', 'tf-msg');
    var statLine = h('p', 'tf-msg');

    function currentOpts() {
      return {
        rootName: (rootIn.value || 'Root').trim() || 'Root',
        syntax: syntaxSel.value,
        indent: indentSel.value,
        export: exportChk.__input.checked,
        readonly: roChk.__input.checked
      };
    }

    function regen() {
      msg.textContent = '';
      msg.className = 'tf-msg';
      statLine.textContent = '';
      var text = inArea.value;
      var p = parseJson(text);
      if (p.err) {
        msg.textContent = p.err;
        msg.className = 'tf-msg is-err';
        outArea.value = '';
        return;
      }
      var root = infer(p.value);
      var r = generate(root, currentOpts());
      outArea.value = r.text;
      statLine.textContent = '生成 ' + r.stats.interfaces + ' 个类型 · ' + r.stats.props + ' 个字段' +
        (r.stats.optional ? ' · ' + r.stats.optional + ' 个可选' : '') +
        (r.stats.unions ? ' · ' + r.stats.unions + ' 处联合类型' : '');
    }

    var copyBtn = makeBtn('复制', true);
    var dlBtn = makeBtn('下载 .d.ts', false);
    var sampleBtn = makeBtn('填入样例', false);
    var clearBtn = makeBtn('清空', false);
    var swapBtn = makeBtn('结果 → 输入', false);

    copyBtn.addEventListener('click', function () {
      if (!outArea.value) return;
      copyText(outArea.value, function (ok) {
        msg.textContent = ok ? '已复制到剪贴板' : '复制失败，请手动选中复制';
        msg.className = ok ? 'tf-msg is-ok' : 'tf-msg is-err';
      });
    });
    dlBtn.addEventListener('click', function () {
      if (!outArea.value) return;
      downloadText('types.d.ts', outArea.value);
    });
    sampleBtn.addEventListener('click', function () { inArea.value = SAMPLE; regen(); });
    clearBtn.addEventListener('click', function () { inArea.value = ''; outArea.value = ''; regen(); });
    swapBtn.addEventListener('click', function () {
      if (!outArea.value) return;
      inArea.value = outArea.value;
      msg.textContent = '已把类型定义放回输入框，可继续编辑（注意：输出不是 JSON，仅供查看）';
      msg.className = 'tf-msg';
    });

    [inArea, rootIn].forEach(function (el) { el.addEventListener('input', regen); });
    [syntaxSel, indentSel, exportChk.__input, roChk.__input].forEach(function (el) {
      el.addEventListener('change', regen);
    });

    /* ---------- 组装 ---------- */
    var optRow = h('div');
    optRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px 18px;align-items:flex-end';
    optRow.appendChild(fieldRow('根名称', rootIn));
    optRow.appendChild(fieldRow('语法', syntaxSel));
    optRow.appendChild(fieldRow('缩进', indentSel));
    optRow.appendChild(exportChk);
    optRow.appendChild(roChk);

    var outWrap = h('label', 'tf');
    outWrap.appendChild(h('span', 'tf-label mono', 'TypeScript'));
    outWrap.appendChild(outArea);

    body.appendChild(fieldRow('JSON', inArea));
    body.appendChild(optRow);
    body.appendChild(btnRow(copyBtn, dlBtn, sampleBtn, clearBtn));
    body.appendChild(outWrap);
    body.appendChild(statLine);
    body.appendChild(msg);

    regen();
  }

  /* ---------- 登记 ---------- */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.json2ts = {
    name: 'JSON → TypeScript 类型',
    tone: 'tone-teal',
    desc: '把 JSON 推断为 TypeScript interface，支持嵌套、联合类型与可选字段',
    svg: '<path d="M8 4.5c-2 0-2.5 1-2.5 2.2v2.1c0 .9-.6 1.4-1.5 1.4v1.6c.9 0 1.5.5 1.5 1.4v2.1c0 1.2.5 2.2 2.5 2.2M16 4.5c2 0 2.5 1 2.5 2.2v2.1c0 .9.6 1.4 1.5 1.4v1.6c-.9 0-1.5.5-1.5 1.4v2.1c0 1.2-.5 2.2-2.5 2.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    render: render
  };
})();
