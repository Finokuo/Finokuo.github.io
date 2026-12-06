/* =====================================================
 * Fuo Tools · API Mock 生成器（E9）· assets/js/tools/mock.js
 * 前后端并行开发：定义接口与响应 → 生成零依赖 Node/Bun mock
 * 服务脚本 / 接口定义 JSON / curl·fetch 调用示例；并提供页面内
 * 「本地模拟调用」（纯 JS 按定义复现状态码 / 响应头 / 响应体 / 延迟）。
 * 加载顺序：config → sidebar → ai-client → 本文件 → tool-page.js
 * （v9 由 tool-page.js 合并 FUO_TOOL_DEFS 后调用 render(body)）。
 * 纯原生 ES5：无框架 / 无外部库 / 无网络请求 / 无 AI / 无 setInterval。
 * 本工具只生成 mock 定义与可部署的服务脚本，不提供在线可调用的临时 URL。
 * ===================================================== */
(function () {
  'use strict';

  var STORE_KEY = 'fuo-mock-defs';
  var METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
  var STATUS_TEXT = {
    200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content',
    301: 'Moved Permanently', 302: 'Found', 304: 'Not Modified',
    400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden',
    404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict',
    422: 'Unprocessable Entity', 429: 'Too Many Requests',
    500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable'
  };

  var INFO_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 10.8V16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><circle cx="12" cy="7.4" r="1.2" fill="currentColor"/></svg>';
  var ZAP_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M13 3.5 5.5 13.5h5L11 20.5l7.5-10h-5z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/></svg>';

  /* ---------- 小工具函数（tool-page.js 内同名函数私有，这里自备等价实现） ---------- */
  function h(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function makeBtn(text, primary) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = primary ? 'tbtn is-primary' : 'tbtn';
    b.style.minHeight = '36px'; /* 触控目标 >= 36px */
    b.textContent = text;
    return b;
  }

  function miniToast(text) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = text;
    t.hidden = false;
    clearTimeout(miniToast._t);
    miniToast._t = setTimeout(function () { t.hidden = true; }, 1600);
  }

  function copyText(text, done) {
    function ok() { done && done(true); }
    function fail() { done && done(false); }
    function legacy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
        document.body.appendChild(ta);
        ta.select();
        var good = document.execCommand('copy');
        document.body.removeChild(ta);
        if (good) ok(); else fail();
      } catch (e) { fail(); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, legacy);
    } else legacy();
  }

  function copyBtn(getText, label) {
    var b = makeBtn(label || '复制');
    b.addEventListener('click', function () {
      copyText(getText(), function (good) {
        miniToast(good ? '已复制到剪贴板' : '复制失败，请手动选择');
      });
    });
    return b;
  }

  function downloadText(filename, text, mime) {
    try {
      var url = URL.createObjectURL(new Blob([text], { type: mime || 'text/plain' }));
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      miniToast('已开始下载 ' + filename);
    } catch (e) { miniToast('下载失败，请改用复制'); }
  }

  /* 多字段并排栅格（任务约定写法） */
  function grid(cols) {
    var d = h('div');
    d.style.display = 'grid';
    d.style.gridTemplateColumns = cols || 'repeat(auto-fit, minmax(160px, 1fr))';
    d.style.gap = '10px';
    return d;
  }

  /* 静态图标（inner HTML 仅此处使用，且只拼接本文件内的固定字符串，不含用户输入） */
  function iconSpan(svg) {
    var s = h('span');
    s.style.display = 'inline-flex';
    s.style.flex = 'none';
    s.innerHTML = svg;
    return s;
  }

  function methodChipClass(m) {
    if (m === 'GET') return 'is-ok';
    if (m === 'POST') return 'is-warn';
    if (m === 'DELETE') return 'is-err';
    return '';
  }

  /* ---------- 纯逻辑（页面模拟与导出共用；不触碰 DOM） ---------- */
  function toPort(p) {
    var n = Number(p);
    return (n >= 1 && n <= 65535) ? Math.round(n) : 3000;
  }

  function coerceDef(d) {
    d = (d && typeof d === 'object') ? d : {};
    return {
      method: METHODS.indexOf(d.method) >= 0 ? d.method : 'GET',
      path: typeof d.path === 'string' ? d.path : '/',
      status: d.status == null ? 200 : d.status,
      headers: typeof d.headers === 'string' ? d.headers : '',
      body: typeof d.body === 'string' ? d.body : '{}',
      delay: d.delay == null ? 0 : d.delay,
      note: typeof d.note === 'string' ? d.note : ''
    };
  }

  /* 导出 / 内嵌时统一成规整结构（status / delay 转数字） */
  function normalizeDefs(defs) {
    return (defs || []).map(function (d) {
      d = coerceDef(d);
      return {
        method: d.method,
        path: d.path,
        status: Math.min(599, Math.max(100, Number(d.status) || 200)),
        headers: d.headers,
        body: d.body,
        delay: Math.max(0, Number(d.delay) || 0),
        note: d.note
      };
    });
  }

  function validateDef(d) {
    var errors = [];
    if (!d.path || String(d.path).charAt(0) !== '/') errors.push('路径需以 / 开头');
    if (/\s/.test(String(d.path || ''))) errors.push('路径不能含空白字符');
    var st = String(d.status == null ? '' : d.status).trim();
    if (!/^[1-9][0-9]{2}$/.test(st)) errors.push('状态码需为 100-599 的整数');
    var dl = String(d.delay == null ? '' : d.delay).trim();
    if (dl !== '' && !/^[0-9]+$/.test(dl)) errors.push('延迟需为 >= 0 的整数毫秒');
    var raw = String(d.body == null ? '{}' : d.body).trim();
    if (!raw) {
      errors.push('响应体为空');
    } else {
      try { JSON.parse(raw); } catch (e) { errors.push('JSON 语法错误：' + e.message); }
    }
    String(d.headers || '').split(/\r?\n/).forEach(function (line, i) {
      if (!line.trim()) return;
      if (line.indexOf(':') < 1) errors.push('响应头第 ' + (i + 1) + ' 行需为 Key: value');
    });
    return { ok: errors.length === 0, errors: errors };
  }

  function blankDef() {
    return { method: 'GET', path: '/', status: 200, headers: '', body: '{}', delay: 0, note: '' };
  }

  function sampleDefs() {
    return [
      {
        method: 'GET', path: '/api/users', status: 200, delay: 120,
        headers: 'X-Total-Count: 42',
        body: '{\n  "code": 0,\n  "message": "ok",\n  "data": {\n    "list": [\n      { "id": 1, "name": "Alice" },\n      { "id": 2, "name": "Bob" }\n    ],\n    "page": 1,\n    "pageSize": 10,\n    "total": 42\n  }\n}',
        note: '列表分页：查询串（如 ?page=1&pageSize=10）不影响匹配'
      },
      {
        method: 'GET', path: '/api/users/:id', status: 200, delay: 80, headers: '',
        body: '{\n  "code": 0,\n  "message": "ok",\n  "data": { "id": 1, "name": "Alice", "email": "alice@example.com" }\n}',
        note: '详情：路径参数 :id 匹配任意非空段（如 /api/users/1）'
      },
      {
        method: 'POST', path: '/api/users', status: 201, delay: 150,
        headers: 'Location: /api/users/3',
        body: '{\n  "code": 0,\n  "message": "created",\n  "data": { "id": 3, "name": "Carol" }\n}',
        note: '创建：201 + Location 响应头'
      },
      {
        method: 'GET', path: '/api/orders/:id', status: 404, delay: 60, headers: '',
        body: '{\n  "code": 40401,\n  "message": "订单不存在",\n  "data": null\n}',
        note: '错误示例：业务 404 JSON'
      }
    ];
  }

  /* 路径参数示例值（:id → 1，:xxxName → alice，其余 demo 化） */
  function sampleValue(name) {
    var n = String(name || 'value').toLowerCase();
    if (n === 'id' || n.slice(-2) === 'id' || n.slice(-3) === '_id') return '1';
    if (n.indexOf('name') >= 0) return 'alice';
    if (n.indexOf('slug') >= 0) return 'demo';
    if (n.indexOf('page') >= 0) return '1';
    return 'sample-' + n;
  }

  function pathParams(d) {
    var out = [];
    String((d && d.path) || '').split('/').forEach(function (seg) {
      if (seg.charAt(0) === ':' && seg.length > 1) out.push(seg.slice(1));
    });
    return out;
  }

  function samplePath(d) {
    return String((d && d.path) || '/').split('/').map(function (seg) {
      return seg.charAt(0) === ':' ? sampleValue(seg.slice(1)) : seg;
    }).join('/');
  }

  function resolvedPath(d, params) {
    params = params || {};
    return String(d.path || '/').split('/').map(function (seg) {
      if (seg.charAt(0) !== ':') return seg;
      var k = seg.slice(1);
      return (params[k] != null && params[k] !== '') ? params[k] : sampleValue(k);
    }).join('/');
  }

  /* 页面侧解析 "Key: value" 响应头（与导出脚本同一规则） */
  function parseUserHeaders(text) {
    var out = {};
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var i = line.indexOf(':');
      if (i < 1) return;
      var k = line.slice(0, i).trim();
      var v = line.slice(i + 1).trim();
      if (k) out[k] = v;
    });
    return out;
  }

  function hasKeyCI(obj, name) {
    var k;
    for (k in obj) { if (k.toLowerCase() === name) return true; }
    return false;
  }

  /* 模拟响应头：默认 Content-Type + CORS 全量放行 + 自定义头（可覆盖） */
  function headerLines(d) {
    var out = [];
    var custom = parseUserHeaders(d.headers);
    function push(k, v) { out.push(k + ': ' + v); }
    if (!hasKeyCI(custom, 'content-type')) push('Content-Type', 'application/json; charset=utf-8');
    push('Access-Control-Allow-Origin', '*');
    push('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    push('Access-Control-Allow-Headers', '*');
    for (var k in custom) push(k, custom[k]);
    return out;
  }

  function prettyBody(text) {
    var raw = String(text == null ? '' : text).trim();
    if (!raw) return '';
    try { return JSON.stringify(JSON.parse(raw), null, 2); } catch (e) { return raw; }
  }

  /* 压成一行；非法 JSON 时降级为 JS 字符串字面量（保证拼进示例代码仍合法） */
  function oneLineJson(text) {
    var raw = String(text == null ? '' : text).trim();
    if (!raw) return '';
    try { return JSON.stringify(JSON.parse(raw)); } catch (e) { return JSON.stringify(raw); }
  }

  function shellQuote(s) {
    return "'" + String(s).replace(/'/g, "'\\''") + "'";
  }

  function buildCurl(d, base) {
    var url = base + samplePath(d);
    var hasBody = d.method === 'POST' || d.method === 'PUT' || d.method === 'PATCH';
    var L = ['curl -i -X ' + d.method + ' "' + url + '"'];
    if (hasBody) {
      var payload = oneLineJson(d.body) || '{}';
      L.push('  -H "Content-Type: application/json"');
      L.push('  -d ' + shellQuote(payload) + '  # 请求体示例，按需修改');
    }
    return L.join(' \\\n');
  }

  function buildFetch(d, base) {
    var url = base + samplePath(d);
    var hasBody = d.method === 'POST' || d.method === 'PUT' || d.method === 'PATCH';
    var L = ["fetch('" + url + "', {"];
    if (hasBody) {
      L.push("  method: '" + d.method + "',");
      L.push("  headers: { 'Content-Type': 'application/json' },");
      L.push('  body: JSON.stringify(' + (oneLineJson(d.body) || '{}') + ')  // 请求体示例，按需修改');
    } else {
      L.push("  method: '" + d.method + "'");
    }
    L.push('})');
    L.push("  .then(function (res) { console.log(res.status); return res.json(); })");
    L.push('  .then(function (data) { console.log(data); })');
    L.push('  .catch(function (err) { console.error(err); });');
    return L.join('\n');
  }

  function exampleText(d, base) {
    var L = [];
    L.push('# curl');
    L.push(buildCurl(d, base));
    L.push('');
    L.push('# JavaScript fetch（浏览器 / Node 18+）');
    L.push(buildFetch(d, base));
    return L.join('\n');
  }

  /* 导出结构（含版本标记） */
  function genExport(state, when) {
    return JSON.stringify({
      tool: 'fuo-mock',
      version: 1,
      exportedAt: when || new Date().toISOString(),
      port: toPort(state.port),
      defs: normalizeDefs(state.defs)
    }, null, 2);
  }

  /* ---------- 导出脚本的运行时（以函数源码形式内嵌；本页从不调用它） ----------
   * 约定：导出脚本顶部已定义 var PORT 与 var ROUTES，本函数以闭包引用。
   * 实现：路径参数匹配（:id → 正则）、方法匹配、延迟毫秒、状态码、自定义
   * 响应头、默认 Content-Type、统一 CORS（OPTIONS 预检 204）、未命中 404
   * JSON；Bun.serve 优先，回退 node:http。 */
  function SERVER_RUNTIME() {
    'use strict';

    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

    function corsHeaders() {
      return {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Max-Age': '86400'
      };
    }

    /* 解析 "Key: value" 形式的自定义响应头（每行一条） */
    function parseUserHeaders(text) {
      var out = {};
      String(text || '').split(/\r?\n/).forEach(function (line) {
        var i = line.indexOf(':');
        if (i < 1) return;
        var k = line.slice(0, i).trim();
        var v = line.slice(i + 1).trim();
        if (k) out[k] = v;
      });
      return out;
    }

    /* 路径模板 → 正则："/api/users/:id" 匹配 "/api/users/1"（:id 为任意非空段） */
    function compile(def) {
      var names = [];
      var src = String(def.path || '').split('/').map(function (seg) {
        if (seg.charAt(0) === ':') { names.push(seg.slice(1)); return '([^/]+)'; }
        return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }).join('/');
      return { method: def.method, regex: new RegExp('^' + src + '$'), names: names, def: def };
    }

    var COMPILED = (typeof ROUTES === 'object' && ROUTES ? ROUTES : []).map(compile);

    /* 匹配：方法一致 + 路径正则命中；返回 { def, params } */
    function matchRoute(method, pathname) {
      for (var i = 0; i < COMPILED.length; i++) {
        var c = COMPILED[i];
        if (c.method !== method) continue;
        var m = c.regex.exec(pathname);
        if (!m) continue;
        var params = {};
        for (var j = 0; j < c.names.length; j++) {
          try { params[c.names[j]] = decodeURIComponent(m[j + 1]); }
          catch (e) { params[c.names[j]] = m[j + 1]; }
        }
        return { def: c.def, params: params };
      }
      return null;
    }

    function tryJson(text) {
      try { return JSON.stringify(JSON.parse(text)); } catch (e) { return null; }
    }

    /* 合并响应头：默认 Content-Type + CORS 放行 + 自定义头（可覆盖前两者） */
    function mergeHeaders(custom) {
      var hs = { 'Content-Type': 'application/json; charset=utf-8' };
      var cors = corsHeaders();
      var k;
      for (k in cors) hs[k] = cors[k];
      custom = custom || {};
      for (k in custom) hs[k] = custom[k];
      return hs;
    }

    /* 解析一次请求 → { status, headers, body, delay } */
    function resolve(method, url) {
      var s = String(url || '');
      var q = s.indexOf('?');
      var pathname = q >= 0 ? s.slice(0, q) : s;
      if (method === 'OPTIONS') {
        /* CORS 预检：一律放行 */
        return { status: 204, headers: corsHeaders(), body: '', delay: 0 };
      }
      var hit = matchRoute(method, pathname);
      if (!hit) {
        return {
          status: 404,
          headers: mergeHeaders(),
          body: JSON.stringify({ error: 'not found', method: method, path: pathname }),
          delay: 0
        };
      }
      var d = hit.def;
      return {
        status: Math.min(599, Math.max(100, Number(d.status) || 200)),
        headers: mergeHeaders(parseUserHeaders(d.headers)),
        body: tryJson(d.body) || String(d.body == null ? '{}' : d.body),
        delay: Math.max(0, Number(d.delay) || 0)
      };
    }

    /* 启动后打印每个接口的完整 URL */
    function printRoutes() {
      var base = 'http://localhost:' + PORT;
      var pad = function (m) { return (m + '      ').slice(0, 6); };
      console.log('');
      console.log('Mock 服务已启动: ' + base + '（Ctrl+C 停止）');
      console.log('CORS 全量放行；OPTIONS 预检返回 204；未命中返回 404 JSON');
      if (!COMPILED.length) {
        console.log('暂无接口定义（ROUTES 为空）');
      } else {
        COMPILED.forEach(function (c) {
          console.log('  ' + pad(c.method) + ' ' + base + c.def.path);
        });
      }
      console.log('');
    }

    /* 启动：Bun 优先，回退 node:http */
    if (typeof Bun !== 'undefined' && typeof Bun.serve === 'function') {
      Bun.serve({
        port: PORT,
        fetch: function (req) {
          var u = new URL(req.url);
          var r = resolve(req.method, u.pathname + (u.search || ''));
          return sleep(r.delay).then(function () {
            var noBody = r.status === 204 || r.status === 304;
            return new Response(noBody ? null : r.body, { status: r.status, headers: r.headers });
          });
        }
      });
      printRoutes();
    } else {
      var http = require('http');
      http.createServer(function (req, res) {
        req.resume(); /* 丢弃请求体：mock 响应不依赖请求内容 */
        var r = resolve(req.method, req.url);
        setTimeout(function () {
          res.writeHead(r.status, r.headers);
          if (r.status === 204 || r.status === 304) return res.end();
          res.end(r.body);
        }, r.delay);
      }).listen(PORT, printRoutes);
    }
  }

  /* 生成零依赖 mock 服务脚本（接口定义以 JSON 字面量内嵌） */
  function genServerScript(defs, port, when) {
    var p = toPort(port);
    var L = [];
    L.push('/* ============================================================');
    L.push(' * API Mock 服务脚本 —— 由「Fuo Tools · API Mock 生成器」导出');
    L.push(' * 生成时间: ' + (when || new Date().toISOString()));
    L.push(' *');
    L.push(' * 【运行方法（零依赖）】');
    L.push(' *   bun  mock-server.js [端口]     # 推荐');
    L.push(' *   node mock-server.js [端口]     # Node 12+');
    L.push(' * 端口不传时默认 ' + p + '，可用命令行参数覆盖；启动后会把每个');
    L.push(' * 接口的完整 URL 打印到控制台。');
    L.push(' *');
    L.push(' * 【部署提示】');
    L.push(' * 本脚本只用标准 Web 能力（HTTP 状态码 / 响应头 / JSON / 定时器），');
    L.push(' * 可部署到任何支持 Node 或 Bun 运行时的平台——例如 EdgeOne 边缘');
    L.push(' * 函数、各类云函数 / Serverless 容器、普通 VPS 等。部署时按目标');
    L.push(' * 平台的入口约定适配文件末尾的启动段即可（具体平台 API 以其官方');
    L.push(' * 文档为准）。本工具只生成 mock 定义与可部署的服务脚本，不提供');
    L.push(' * 在线可调用的临时 URL。');
    L.push(' *');
    L.push(' * 【能力】路径参数匹配（:id → 正则）· 方法匹配 · 延迟毫秒 · 状态码 ·');
    L.push(' * 自定义响应头 · 默认 Content-Type: application/json · 统一 CORS');
    L.push(' * 放行（OPTIONS 预检返回 204）· 未命中返回 404 JSON。');
    L.push(' * ============================================================ */');
    L.push('');
    L.push('var PORT = ' + p + ';');
    L.push('var _argvPort = Number(process.argv && process.argv[2]);');
    L.push('if (_argvPort >= 1 && _argvPort <= 65535) PORT = _argvPort;');
    L.push('');
    L.push('/* 接口定义（JSON 字面量，可直接手改；headers 每行 "Key: value"；body 为 JSON 文本） */');
    L.push('var ROUTES = ' + JSON.stringify(normalizeDefs(defs), null, 2) + ';');
    L.push('');
    L.push('/* ---------- 运行时（路径参数 / 延迟 / CORS / 启动）---------- */');
    L.push(SERVER_RUNTIME.toString());
    L.push('');
    L.push('SERVER_RUNTIME();');
    return L.join('\n');
  }

  function loadState(state) {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      if (o.port != null) state.port = toPort(o.port);
      if (Object.prototype.toString.call(o.defs) === '[object Array]' && o.defs.length) {
        state.defs = o.defs.map(coerceDef);
      }
    } catch (e) { /* 损坏数据忽略，用初始状态 */ }
  }

  /* =====================================================
   * 工具注册（tool-page.js 合并后调用 render）
   * ===================================================== */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.mock = {
    name: 'API Mock 生成器',
    tone: 'tone-violet',
    desc: '定义接口与响应，生成可部署的零依赖 mock 服务脚本与调用示例',
    svg: '<rect x="3.5" y="4.5" width="17" height="6.5" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><rect x="3.5" y="13" width="17" height="6.5" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M7 7.7h.01M10 7.7h.01M13.5 16.2l3-3M16.5 16.2l-3-3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
    render: function (body) {
      var state = { port: 3000, defs: [] };
      loadState(state);
      body.innerHTML = '';

      var saveErr = false;
      var regenT = 0;
      var saveT = 0;
      var simTimer = 0;
      var paramInputs = {};
      var paramCache = {};

      /* ---- 顶部说明 ---- */
      var intro = h('div', 'tc-alert');
      intro.appendChild(iconSpan(INFO_SVG));
      var introTxt = h('span');
      introTxt.textContent = '本工具只生成 mock 定义与可部署的服务脚本，不提供在线可调用的临时 URL；以下所有生成、校验与「模拟调用」都在浏览器本地完成，不发出任何网络请求。';
      intro.appendChild(introTxt);
      body.appendChild(intro);

      /* ---- 端口 ---- */
      var portIn = h('input', 'tf-input mono');
      portIn.type = 'text';
      portIn.inputMode = 'numeric';
      portIn.value = String(state.port);
      portIn.setAttribute('aria-label', '生成脚本的默认监听端口');
      var portField = h('label', 'tf');
      portField.appendChild(h('span', 'tf-label mono', '默认端口（写入脚本常量与示例 URL；运行时可用命令行参数覆盖）'));
      portField.appendChild(portIn);
      body.appendChild(portField);

      /* ---- 顶部操作 ---- */
      var fileIn = h('input');
      fileIn.type = 'file';
      fileIn.accept = '.json,application/json';
      fileIn.hidden = true;
      body.appendChild(fileIn);

      var bSample = makeBtn('载入示例');
      var bAdd = makeBtn('新增接口');
      var bImport = makeBtn('导入 JSON');
      var bExport = makeBtn('导出 JSON');
      var topRow = h('div', 'tbtn-row');
      topRow.appendChild(bSample);
      topRow.appendChild(bAdd);
      topRow.appendChild(bImport);
      topRow.appendChild(bExport);
      body.appendChild(topRow);

      var defsMsg = h('p', 'tf-msg');
      defsMsg.setAttribute('aria-live', 'polite');
      body.appendChild(defsMsg);

      var defsHead = h('p', 'tf-label mono', '接口定义（增删 / 排序 / 实时校验）');
      body.appendChild(defsHead);

      var defsWrap = h('div');
      defsWrap.style.display = 'grid';
      defsWrap.style.gap = '10px';
      body.appendChild(defsWrap);

      /* ---- 生成输出（三个标签） ---- */
      var outHead = h('p', 'tf-label mono', '生成输出（随定义实时更新）');
      body.appendChild(outHead);

      var tabsEl = h('div', 'tc-tabs');
      tabsEl.setAttribute('role', 'tablist');
      tabsEl.setAttribute('aria-label', '生成输出');
      body.appendChild(tabsEl);

      var tabNames = ['Mock 服务脚本', '接口定义 JSON', '调用示例'];
      var tabBtns = [];
      var panels = [];
      var i;
      for (i = 0; i < 3; i++) {
        var tb = makeBtn(tabNames[i]);
        tb.removeAttribute('style'); /* 沿用 .tc-tabs button 自带 36px 高度 */
        tb.setAttribute('role', 'tab');
        tb.id = 'mock-tab-' + i;
        tb.setAttribute('aria-controls', 'mock-panel-' + i);
        tb.addEventListener('click', (function (n) {
          return function () { selectTab(n); };
        })(i));
        tabsEl.appendChild(tb);
        tabBtns.push(tb);

        var pn = h('div');
        pn.setAttribute('role', 'tabpanel');
        pn.id = 'mock-panel-' + i;
        pn.setAttribute('aria-labelledby', 'mock-tab-' + i);
        pn.style.display = 'grid';
        pn.style.gap = '10px';
        body.appendChild(pn);
        panels.push(pn);
      }

      function selectTab(n) {
        for (var k = 0; k < 3; k++) {
          tabBtns[k].setAttribute('aria-selected', k === n ? 'true' : 'false');
          panels[k].hidden = k !== n;
        }
      }

      /* 面板 1：服务脚本 */
      var scriptOut = h('pre', 'tf-out mono');
      panels[0].appendChild(scriptOut);
      var p0row = h('div', 'tbtn-row');
      p0row.appendChild(copyBtn(function () { return scriptOut.textContent; }, '复制脚本'));
      var bDownJs = makeBtn('下载 mock-server.js');
      p0row.appendChild(bDownJs);
      panels[0].appendChild(p0row);
      var p0msg = h('p', 'tf-msg');
      p0msg.setAttribute('aria-live', 'polite');
      panels[0].appendChild(p0msg);

      /* 面板 2：接口定义 JSON */
      var jsonOut = h('pre', 'tf-out mono');
      panels[1].appendChild(jsonOut);
      var p1row = h('div', 'tbtn-row');
      p1row.appendChild(copyBtn(function () { return jsonOut.textContent; }, '复制 JSON'));
      var bDownJson = makeBtn('下载 fuo-mock-defs.json');
      p1row.appendChild(bDownJson);
      panels[1].appendChild(p1row);
      var p1msg = h('p', 'tf-msg');
      p1msg.setAttribute('aria-live', 'polite');
      panels[1].appendChild(p1msg);

      /* 面板 3：调用示例 */
      var exWrap = h('div');
      exWrap.style.display = 'grid';
      exWrap.style.gap = '10px';
      panels[2].appendChild(exWrap);

      /* ---- 本地模拟调用 ---- */
      var simAlert = h('div', 'tc-alert');
      simAlert.appendChild(iconSpan(ZAP_SVG));
      var simAlertTxt = h('span');
      simAlertTxt.textContent = '本地模拟调用：选中接口并点「调用」后，页面将在浏览器内按定义复现状态码 / 响应头 / 响应体 / 延迟——这是页面内模拟，不是真实网络请求。';
      simAlert.appendChild(simAlertTxt);
      body.appendChild(simAlert);

      var simSel = h('select', 'tf-input mono');
      simSel.setAttribute('aria-label', '选择要模拟的接口');
      var bCall = makeBtn('调用', true);
      var simRow = h('div');
      simRow.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end';
      simSel.style.cssText = 'flex:1 1 220px';
      simRow.appendChild(simSel);
      simRow.appendChild(bCall);
      body.appendChild(simRow);

      var paramWrap = grid();
      body.appendChild(paramWrap);

      var reqBodyTa = h('textarea', 'tf-area mono');
      reqBodyTa.setAttribute('aria-label', '请求体 JSON（示例）');
      reqBodyTa.style.minHeight = '90px';
      var reqBodyField = h('label', 'tf');
      reqBodyField.appendChild(h('span', 'tf-label mono', '请求体 JSON（示例，随定义预填；不影响 mock 返回）'));
      reqBodyField.appendChild(reqBodyTa);
      body.appendChild(reqBodyField);
      var reqBodyMsg = h('p', 'tf-msg');
      reqBodyMsg.setAttribute('aria-live', 'polite');
      body.appendChild(reqBodyMsg);

      var simPreview = h('p', 'tf-msg');
      simPreview.setAttribute('aria-live', 'polite');
      body.appendChild(simPreview);

      var resBox = h('div');
      resBox.style.display = 'grid';
      resBox.style.gap = '10px';
      resBox.setAttribute('aria-live', 'polite');
      resBox.setAttribute('aria-label', '模拟调用结果');
      resBox.hidden = true;
      body.appendChild(resBox);

      /* ---------- 行为 ---------- */
      function saveNow() {
        try {
          localStorage.setItem(STORE_KEY, JSON.stringify({ version: 1, port: state.port, defs: state.defs }));
          saveErr = false;
        } catch (e) { saveErr = true; }
      }
      function scheduleSave() {
        clearTimeout(saveT);
        saveT = setTimeout(saveNow, 250);
      }

      function updateDefsMsg() {
        var n = state.defs.length;
        if (!n) {
          defsMsg.className = 'tf-msg';
          defsMsg.textContent = '暂无接口定义：点「载入示例」快速体验，或「新增接口」从零开始。';
          return;
        }
        var bad = 0;
        state.defs.forEach(function (d) { if (!validateDef(d).ok) bad++; });
        if (bad) {
          defsMsg.className = 'tf-msg is-err';
          defsMsg.textContent = '共 ' + n + ' 条接口 · ' + bad + ' 条定义有问题（见各条红色提示）。';
        } else if (saveErr) {
          defsMsg.className = 'tf-msg is-err';
          defsMsg.textContent = '共 ' + n + ' 条接口 · 定义有效，但 localStorage 不可写（隐私模式？），刷新后会丢失，请及时导出。';
        } else {
          defsMsg.className = 'tf-msg';
          defsMsg.textContent = '共 ' + n + ' 条接口 · 定义有效 · 已自动保存到浏览器（localStorage: ' + STORE_KEY + '）。';
        }
      }

      function buildExamples() {
        exWrap.innerHTML = '';
        if (!state.defs.length) {
          exWrap.appendChild(h('p', 'tf-msg', '暂无接口定义：先在上方添加或「载入示例」。'));
          return;
        }
        var base = 'http://localhost:' + toPort(state.port);
        state.defs.forEach(function (d, idx) {
          var block = h('div');
          block.style.cssText = 'border:1px solid var(--border);border-radius:12px;padding:12px;display:grid;gap:10px';

          var head = h('div');
          head.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap';
          head.appendChild(h('span', 'tc-chip ' + methodChipClass(d.method), d.method));
          var title = h('b', 'mono', (idx + 1) + ' · ' + d.method + ' ' + samplePath(d));
          title.style.wordBreak = 'break-all';
          head.appendChild(title);
          if (d.note) {
            var note = h('span', null, d.note);
            note.style.cssText = 'color:var(--muted);font-size:12px;flex:1 1 160px';
            head.appendChild(note);
          }
          var bCopyEx = makeBtn('复制本条示例');
          bCopyEx.addEventListener('click', function () {
            copyText(exampleText(d, base), function (good) {
              miniToast(good ? '已复制 curl 与 fetch 示例' : '复制失败，请手动选择');
            });
          });
          head.appendChild(bCopyEx);

          block.appendChild(head);
          block.appendChild(h('pre', 'tf-out mono', exampleText(d, base)));
          exWrap.appendChild(block);
        });
      }

      function updateSimPreview() {
        var d = currentDef();
        if (!d) { simPreview.textContent = ''; return; }
        var st = Math.min(599, Math.max(100, Number(d.status) || 200));
        var dl = Math.max(0, Number(d.delay) || 0);
        simPreview.textContent = '请求 ' + d.method + ' ' + resolvedPath(d, readParams()) +
          ' → 按定义模拟返回 ' + st + (STATUS_TEXT[st] ? ' ' + STATUS_TEXT[st] : '') +
          ' · 延迟 ' + dl + ' ms';
      }

      function currentDef() {
        var idx = Number(simSel.value);
        if (!state.defs.length || idx < 0 || idx >= state.defs.length) return null;
        return state.defs[idx];
      }

      function readParams() {
        var out = {};
        for (var k in paramInputs) out[k] = paramInputs[k].value;
        return out;
      }

      function buildSim() {
        var d = currentDef();
        paramWrap.innerHTML = '';
        paramInputs = {};
        if (!d) {
          reqBodyField.hidden = true;
          reqBodyMsg.textContent = '';
          updateSimPreview();
          return;
        }
        var names = pathParams(d);
        if (names.length) {
          names.forEach(function (n) {
            var inp = h('input', 'tf-input mono');
            inp.value = paramCache[n] != null ? paramCache[n] : sampleValue(n);
            inp.setAttribute('aria-label', '路径参数 :' + n + ' 的示例值');
            inp.addEventListener('input', function () {
              paramCache[n] = inp.value;
              updateSimPreview();
            });
            var f = h('label', 'tf');
            f.appendChild(h('span', 'tf-label mono', ':' + n));
            f.appendChild(inp);
            paramWrap.appendChild(f);
            paramInputs[n] = inp;
          });
        } else {
          paramWrap.appendChild(h('p', 'tf-msg', '该接口没有路径参数。'));
        }
        var hasBody = d.method === 'POST' || d.method === 'PUT' || d.method === 'PATCH';
        reqBodyField.hidden = !hasBody;
        if (hasBody) {
          reqBodyTa.value = prettyBody(d.body) || '{}';
          reqBodyMsg.textContent = '';
        }
        updateSimPreview();
      }

      function rebuildSimOptions(structural) {
        var prev = simSel.selectedIndex;
        simSel.innerHTML = '';
        if (!state.defs.length) {
          var oEmpty = h('option', null, '（无接口）');
          oEmpty.value = '';
          simSel.appendChild(oEmpty);
          simSel.disabled = true;
          bCall.disabled = true;
          if (structural) buildSim();
          updateSimPreview();
          return;
        }
        simSel.disabled = false;
        bCall.disabled = false;
        state.defs.forEach(function (d, idx) {
          var op = h('option', null, (idx + 1) + ' · ' + d.method + ' ' + (d.path || '/'));
          op.value = String(idx);
          simSel.appendChild(op);
        });
        var keep = Math.min(prev >= 0 ? prev : 0, state.defs.length - 1);
        simSel.selectedIndex = keep;
        if (structural) buildSim();
        else updateSimPreview();
      }

      function showPending(d, delay) {
        resBox.innerHTML = '';
        var chips = h('div');
        chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center';
        chips.appendChild(h('span', 'tc-chip is-warn', '调用中…（模拟延迟 ' + delay + ' ms）'));
        chips.appendChild(h('span', 'tc-chip', '页面内模拟 · 非真实网络请求'));
        resBox.appendChild(chips);
      }

      function renderSimResult(d, params, elapsed, delay) {
        resBox.innerHTML = '';
        var status = Math.min(599, Math.max(100, Number(d.status) || 200));
        var phrase = STATUS_TEXT[status] || '';

        var chips = h('div');
        chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center';
        chips.appendChild(h('span', 'tc-chip ' + (status < 400 ? 'is-ok' : 'is-err'),
          'HTTP ' + status + (phrase ? ' ' + phrase : '')));
        chips.appendChild(h('span', 'tc-chip', '耗时 ' + elapsed + ' ms' +
          (delay ? '（含模拟延迟 ' + delay + ' ms）' : '')));
        chips.appendChild(h('span', 'tc-chip is-warn', '页面内模拟 · 非真实网络请求'));
        resBox.appendChild(chips);

        var kv = h('dl', 'tc-kv');
        kv.appendChild(h('dt', null, '请求'));
        kv.appendChild(h('dd', 'mono', d.method + ' ' + resolvedPath(d, params)));
        kv.appendChild(h('dt', null, '响应头'));
        var hd = h('dd', 'mono', headerLines(d).join('\n'));
        hd.style.whiteSpace = 'pre';
        kv.appendChild(hd);
        if (d.note) {
          kv.appendChild(h('dt', null, '说明'));
          kv.appendChild(h('dd', null, d.note));
        }
        resBox.appendChild(kv);

        resBox.appendChild(h('p', 'tf-label mono', '响应体'));
        resBox.appendChild(h('pre', 'tf-out mono', prettyBody(d.body) || '（空）'));
      }

      function defBlock(d, idx) {
        var box = h('div');
        box.style.cssText = 'border:1px solid var(--border);border-radius:12px;padding:12px;display:grid;gap:10px';

        /* 头部：序号 + 方法胶囊 + 路径 + 排序/删除 */
        var head = h('div');
        head.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap';
        head.appendChild(h('span', 'tf-label mono', (idx + 1) + '.'));
        var chipEl = h('span', 'tc-chip ' + methodChipClass(d.method), d.method);
        head.appendChild(chipEl);
        var pathTxt = h('b', 'mono', d.path || '（未命名）');
        pathTxt.style.wordBreak = 'break-all';
        head.appendChild(pathTxt);
        var sp = h('span');
        sp.style.flex = '1 1 40px';
        head.appendChild(sp);
        var bUp = makeBtn('上移');
        var bDown = makeBtn('下移');
        var bDel = makeBtn('删除');
        if (idx === 0) bUp.disabled = true;
        if (idx === state.defs.length - 1) bDown.disabled = true;
        bUp.addEventListener('click', function () {
          if (idx < 1) return;
          var t = state.defs[idx - 1];
          state.defs[idx - 1] = state.defs[idx];
          state.defs[idx] = t;
          structuralChange();
        });
        bDown.addEventListener('click', function () {
          if (idx >= state.defs.length - 1) return;
          var t = state.defs[idx + 1];
          state.defs[idx + 1] = state.defs[idx];
          state.defs[idx] = t;
          structuralChange();
        });
        bDel.addEventListener('click', function () {
          state.defs.splice(idx, 1);
          structuralChange();
          miniToast('已删除第 ' + (idx + 1) + ' 条接口');
        });
        head.appendChild(bUp);
        head.appendChild(bDown);
        head.appendChild(bDel);
        box.appendChild(head);

        /* 字段 */
        var row1 = grid();
        var methodSel = h('select', 'tf-input mono');
        methodSel.setAttribute('aria-label', '请求方法');
        METHODS.forEach(function (m) {
          var op = h('option', null, m);
          op.value = m;
          if (m === d.method) op.selected = true;
          methodSel.appendChild(op);
        });
        var pathIn = h('input', 'tf-input mono');
        pathIn.type = 'text';
        pathIn.value = d.path;
        pathIn.placeholder = '/api/users/:id';
        pathIn.setAttribute('aria-label', '接口路径（支持 :param 路径参数）');
        var statusIn = h('input', 'tf-input mono');
        statusIn.type = 'number';
        statusIn.min = '100';
        statusIn.max = '599';
        statusIn.step = '1';
        statusIn.value = String(d.status == null ? 200 : d.status);
        statusIn.setAttribute('aria-label', 'HTTP 状态码');
        var delayIn = h('input', 'tf-input mono');
        delayIn.type = 'number';
        delayIn.min = '0';
        delayIn.step = '50';
        delayIn.value = String(d.delay == null ? 0 : d.delay);
        delayIn.setAttribute('aria-label', '延迟毫秒数');
        row1.appendChild(fieldOf('方法', methodSel));
        row1.appendChild(fieldOf('路径（支持 :param）', pathIn));
        row1.appendChild(fieldOf('状态码', statusIn));
        row1.appendChild(fieldOf('延迟 ms', delayIn));
        box.appendChild(row1);

        var noteIn = h('input', 'tf-input');
        noteIn.type = 'text';
        noteIn.value = d.note || '';
        noteIn.placeholder = '说明 / 备注（可选）';
        noteIn.setAttribute('aria-label', '接口说明或备注');
        box.appendChild(fieldOf('说明 / 备注', noteIn));

        var row3 = grid('repeat(auto-fit, minmax(220px, 1fr))');
        var headTa = h('textarea', 'tf-area mono');
        headTa.value = d.headers || '';
        headTa.placeholder = 'X-Total-Count: 42\nLocation: /api/users/3';
        headTa.style.minHeight = '80px';
        headTa.setAttribute('aria-label', '自定义响应头，每行 Key: value');
        var bodyTa = h('textarea', 'tf-area grow mono');
        bodyTa.value = d.body == null ? '{}' : d.body;
        bodyTa.placeholder = '{ "code": 0 }';
        bodyTa.setAttribute('aria-label', '响应 JSON 体');
        row3.appendChild(fieldOf('响应头（可选，每行 Key: value）', headTa));
        row3.appendChild(fieldOf('响应 JSON 体（实时校验）', bodyTa));
        box.appendChild(row3);

        var msg = h('p', 'tf-msg');
        msg.setAttribute('aria-live', 'polite');
        box.appendChild(msg);

        function fieldOf(labelText, ctrl) {
          var f = h('label', 'tf');
          f.appendChild(h('span', 'tf-label mono', labelText));
          f.appendChild(ctrl);
          return f;
        }

        function refreshMsg() {
          var v = validateDef(d);
          if (v.ok) {
            msg.className = 'tf-msg';
            msg.textContent = '✓ 定义有效';
          } else {
            msg.className = 'tf-msg is-err';
            msg.textContent = '✗ ' + v.errors.join('；');
          }
        }
        refreshMsg();

        function onEdit() {
          refreshMsg();
          updateDefsMsg();
          scheduleRegen();
        }

        methodSel.addEventListener('change', function () {
          d.method = methodSel.value;
          chipEl.className = 'tc-chip ' + methodChipClass(d.method);
          chipEl.textContent = d.method;
          onEdit();
        });
        pathIn.addEventListener('input', function () {
          d.path = pathIn.value;
          pathTxt.textContent = d.path || '（未命名）';
          onEdit();
        });
        statusIn.addEventListener('input', function () { d.status = statusIn.value; onEdit(); });
        delayIn.addEventListener('input', function () { d.delay = delayIn.value; onEdit(); });
        noteIn.addEventListener('input', function () { d.note = noteIn.value; onEdit(); });
        headTa.addEventListener('input', function () { d.headers = headTa.value; onEdit(); });
        bodyTa.addEventListener('input', function () { d.body = bodyTa.value; onEdit(); });

        return box;
      }

      function buildDefBlocks() {
        defsWrap.innerHTML = '';
        state.defs.forEach(function (d, idx) {
          defsWrap.appendChild(defBlock(d, idx));
        });
        if (!state.defs.length) {
          defsWrap.appendChild(h('p', 'tf-msg', '暂无接口定义。'));
        }
      }

      function regenNow() {
        scriptOut.textContent = genServerScript(state.defs, state.port);
        jsonOut.textContent = genExport(state);
        buildExamples();
        rebuildSimOptions(false);
        updateDefsMsg();
        p0msg.textContent = '保存为 mock-server.js 后运行：bun mock-server.js ' + toPort(state.port) +
          '（或 node mock-server.js [端口]，零依赖）。';
        p1msg.textContent = '含版本标记（tool: fuo-mock · version: 1）；「导入 JSON」可整体恢复这份定义。';
        scheduleSave();
      }

      function scheduleRegen() {
        clearTimeout(regenT);
        regenT = setTimeout(regenNow, 180);
      }

      function structuralChange() {
        buildDefBlocks();
        regenNow();
      }

      /* ---- 事件 ---- */
      portIn.addEventListener('input', function () {
        state.port = portIn.value;
        scheduleRegen();
      });

      bSample.addEventListener('click', function () {
        if (state.defs.length && !window.confirm('当前已有 ' + state.defs.length + ' 条接口定义，载入示例将替换它们。继续？')) return;
        state.defs = sampleDefs().map(coerceDef);
        structuralChange();
        miniToast('已载入 4 条示例接口');
      });

      bAdd.addEventListener('click', function () {
        state.defs.push(blankDef());
        structuralChange();
        miniToast('已新增接口，从路径开始填写吧');
      });

      bImport.addEventListener('click', function () { fileIn.click(); });
      fileIn.addEventListener('change', function () {
        var file = fileIn.files && fileIn.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var o = JSON.parse(String(reader.result));
            var defs = null;
            if (Object.prototype.toString.call(o) === '[object Array]') defs = o;
            else if (o && Object.prototype.toString.call(o.defs) === '[object Array]') {
              defs = o.defs;
              if (o.port != null) { state.port = toPort(o.port); portIn.value = String(toPort(o.port)); }
            }
            if (!defs) throw new Error('缺少 defs 数组');
            state.defs = defs.map(coerceDef);
            structuralChange();
            miniToast('已导入 ' + state.defs.length + ' 条接口定义');
          } catch (e) {
            miniToast('导入失败：' + e.message);
            var m = h('p', 'tf-msg is-err');
            m.textContent = '导入失败：' + e.message;
            defsWrap.insertBefore(m, defsWrap.firstChild);
            setTimeout(function () { if (m.parentNode) m.parentNode.removeChild(m); }, 4000);
          }
          fileIn.value = '';
        };
        reader.onerror = function () { miniToast('读取文件失败'); fileIn.value = ''; };
        reader.readAsText(file, 'utf-8');
      });

      bExport.addEventListener('click', function () {
        downloadText('fuo-mock-defs.json', genExport(state), 'application/json');
      });
      bDownJs.addEventListener('click', function () {
        downloadText('mock-server.js', scriptOut.textContent, 'text/javascript');
      });
      bDownJson.addEventListener('click', function () {
        downloadText('fuo-mock-defs.json', jsonOut.textContent, 'application/json');
      });

      simSel.addEventListener('change', buildSim);

      reqBodyTa.addEventListener('input', function () {
        var raw = reqBodyTa.value.trim();
        if (!raw) { reqBodyMsg.textContent = ''; return; }
        try {
          JSON.parse(raw);
          reqBodyMsg.className = 'tf-msg';
          reqBodyMsg.textContent = '✓ 请求体 JSON 有效（仅作调用示例，mock 按配置返回）';
        } catch (e) {
          reqBodyMsg.className = 'tf-msg is-err';
          reqBodyMsg.textContent = '✗ 请求体 JSON 语法错误：' + e.message;
        }
      });

      bCall.addEventListener('click', function () {
        var d = currentDef();
        if (!d) { miniToast('请先定义或载入接口'); return; }
        var delay = Math.max(0, Math.min(60000, Number(d.delay) || 0));
        var params = readParams();
        clearTimeout(simTimer);
        bCall.disabled = true;
        resBox.hidden = false;
        showPending(d, delay);
        updateSimPreview();
        var t0 = Date.now();
        simTimer = setTimeout(function () {
          bCall.disabled = false;
          renderSimResult(d, params, Date.now() - t0, delay);
        }, delay);
      });

      /* ---- 启动 ---- */
      selectTab(0);
      buildDefBlocks();
      rebuildSimOptions(true);
      regenNow();
    }
  };

  /* 纯函数出口（供自动化冒烟测试在 Node 下取用；页面行为不受影响） */
  window.FUO_TOOL_DEFS.mock._api = {
    genServerScript: genServerScript,
    genExport: genExport,
    sampleDefs: sampleDefs,
    normalizeDefs: normalizeDefs,
    toPort: toPort,
    sampleValue: sampleValue,
    validateDef: validateDef
  };
})();
