/* =====================================================
 * Fuo Tools · 工具定义：CORS 预检模拟器（slug: cors）
 * -----------------------------------------------------
 * 按 Fetch 标准的 CORS 算法，在本地推演一次跨域请求
 * 会不会被浏览器拦截：同源判定 → 简单请求判定 →
 * OPTIONS 预检（状态 / ACAO / ACAM / ACAH / ACAC）→
 * 实际请求 → 响应可读性，并给出服务端修改建议。
 * 纯本地计算：无网络请求、无 AI、无外部依赖（ES5）。
 * 加载顺序：config.js → sidebar.js → ai-client.js →
 *           本文件 → tool-page.js（boot 前合并本定义）。
 * ===================================================== */
(function () {
  'use strict';

  /* ---------- 私有小工具（tool-page.js 内同名函数为私有，此处等价实现） ---------- */
  function h(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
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
        good ? ok() : fail();
      } catch (e) { fail(); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, legacy);
    } else legacy();
  }

  var toastTimer = null;
  function miniToast(text) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 1600);
  }

  function copyBtn(getText) {
    var b = h('button', 'tc-link');
    b.type = 'button';
    b.appendChild(iconSvg(ICON_COPY, 12));
    b.appendChild(document.createTextNode('复制'));
    b.addEventListener('click', function () {
      copyText(getText(), function (good) {
        miniToast(good ? '已复制到剪贴板' : '复制失败，请手动选择');
      });
    });
    return b;
  }

  function debounce(fn, ms) {
    var t = null;
    return function () {
      var self = this, args = arguments;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  /* 内置 SVG（常量，不含任何用户输入，可安全注入） */
  var ICON_OK = '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8.4 12.4l2.3 2.3 4.9-5.3" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
  var ICON_ERR = '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>';
  var ICON_WARN = '<path d="M12 4.2 21 19.6H3Z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M12 10.2v4" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="12" cy="17" r="1" fill="currentColor"/>';
  var ICON_COPY = '<rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M5 15h-.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>';

  function iconSvg(inner, size) {
    var box = document.createElement('span');
    box.style.cssText = 'display:inline-flex;flex:none';
    box.innerHTML = '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" aria-hidden="true">' + inner + '</svg>';
    return box.firstChild;
  }

  /* ---------- CORS 常量（Fetch 标准） ---------- */
  var METHOD_OPTIONS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'CONNECT', 'TRACE'];
  var SIMPLE_METHODS = ['GET', 'HEAD', 'POST'];
  var FORBIDDEN_METHODS = ['CONNECT', 'TRACE', 'TRACK']; /* fetch 禁止发送的方法 */
  var SAFE_REQ_HEADERS = ['accept', 'accept-language', 'content-language', 'content-type'];
  var SAFE_CONTENT_TYPES = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'];
  var FORBIDDEN_REQ_HEADERS = ['accept-charset', 'accept-encoding', 'access-control-request-headers', 'access-control-request-method', 'connection', 'content-length', 'cookie', 'cookie2', 'date', 'dnt', 'expect', 'host', 'keep-alive', 'origin', 'referer', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'via'];
  var DEFAULT_RES_HEADERS = 'Cache-Control、Content-Language、Content-Length、Content-Type、Expires、Last-Modified、Pragma';

  /* ---------- 头部文本解析（容错：忽略空行/# 注释；缺冒号的行报告并跳过） ---------- */
  function parseHeaderLines(text) {
    var out = { order: [], map: {}, bad: [] };
    var lines = String(text || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].trim();
      if (!t || t.charAt(0) === '#') continue;
      var idx = t.indexOf(':');
      if (idx <= 0) {
        out.bad.push('第 ' + (i + 1) + ' 行缺少冒号，已忽略：' + t);
        continue;
      }
      var name = t.slice(0, idx).trim();
      var value = t.slice(idx + 1).trim();
      if (!name) { out.bad.push('第 ' + (i + 1) + ' 行缺少头名称，已忽略。'); continue; }
      var lower = name.toLowerCase();
      out.order.push({ name: name, value: value, lower: lower });
      out.map[lower] = out.map[lower] ? out.map[lower] + ', ' + value : value; /* 同名头按 HTTP 语义合并 */
    }
    return out;
  }

  function listFrom(value) {
    return String(value || '').split(',').map(function (s) { return s.trim(); }).filter(function (s) { return !!s; });
  }

  /* ---------- 推演核心（纯本地计算） ---------- */
  function simulate(cfg) {
    var res = parseHeaderLines(cfg.resText);
    var req = parseHeaderLines(cfg.reqText);
    var steps = [], warns = [], suggs = [];
    var origin = cfg.origin, originLower = origin.toLowerCase();
    var originIsNull = originLower === 'null';
    var i, k;

    function addSugg(line, why, adv) {
      for (var j = 0; j < suggs.length; j++) if (suggs[j].line === line) return;
      suggs.push({ line: line, why: why, adv: !!adv });
    }

    /* 请求头分类：禁设头 / 安全列表头 / 需要预检放行的头 */
    var forbiddenNames = [], nonSafe = [], mimeOf = {};
    for (i = 0; i < req.order.length; i++) {
      var hd = req.order[i];
      if (FORBIDDEN_REQ_HEADERS.indexOf(hd.lower) !== -1) { forbiddenNames.push(hd.name); continue; }
      var safe = false;
      if (SAFE_REQ_HEADERS.indexOf(hd.lower) !== -1) {
        if (hd.lower === 'content-type') {
          var mime = hd.value.split(';')[0].trim().toLowerCase(); /* MIME 去掉参数后比对 */
          mimeOf[hd.lower] = mime;
          safe = SAFE_CONTENT_TYPES.indexOf(mime) !== -1;
        } else safe = true;
      }
      if (!safe) {
        var dup = false;
        for (k = 0; k < nonSafe.length; k++) if (nonSafe[k].lower === hd.lower) dup = true;
        if (!dup) nonSafe.push(hd);
      }
    }
    if (forbiddenNames.length) warns.push('以下请求头由浏览器管理，fetch 无法设置，推演时已忽略：' + forbiddenNames.join('、') + '。');
    if (FORBIDDEN_METHODS.indexOf(cfg.method) !== -1) warns.push('方法 ' + cfg.method + ' 属于 fetch 禁用方法（CONNECT/TRACE/TRACK），浏览器会直接拒绝发送。');

    /* 目标 URL（可选）：同源判定 + 混合内容 */
    var u = null;
    if (cfg.target) {
      if (typeof URL !== 'function') {
        warns.push('当前环境不支持 URL 解析，已跳过同源与混合内容检查。');
      } else {
        try { u = new URL(cfg.target); } catch (e) { u = null; }
        if (!u) warns.push('目标接口 URL 无法解析（需要完整的 scheme://host 路径），已跳过同源与混合内容检查。');
      }
    }
    var sameOrigin = false;
    if (u) {
      sameOrigin = u.origin.toLowerCase() === originLower;
      steps.push({
        name: '同源判定',
        value: u.origin,
        status: sameOrigin ? 'pass' : 'na',
        note: sameOrigin ? '目标接口与页面同源：不触发 CORS，浏览器直接放行' : '目标接口与页面跨源，继续 CORS 检查',
      });
      if (!sameOrigin && originLower.indexOf('https://') === 0 && u.protocol === 'http:') {
        warns.push('混合内容：https 页面请求 http 接口，浏览器会在 CORS 检查之前就直接拦截（active mixed content）。接口改用 https 才能继续走 CORS 流程。');
      }
    }

    /* 简单请求判定 */
    var simpleReasons = [];
    if (SIMPLE_METHODS.indexOf(cfg.method) === -1) simpleReasons.push('方法 ' + cfg.method + ' 不在 GET/HEAD/POST 之列');
    for (i = 0; i < nonSafe.length; i++) {
      if (nonSafe[i].lower === 'content-type') simpleReasons.push('Content-Type: ' + (mimeOf['content-type'] || nonSafe[i].value) + ' 不是安全值');
      else simpleReasons.push(nonSafe[i].name + ' 不在安全列表内');
    }
    var simple = simpleReasons.length === 0;

    var acao = res.map['access-control-allow-origin'];
    var acac = res.map['access-control-allow-credentials'];
    var echoed = false;
    var statusRaw = res.map['status'];
    var statusNum = 204;
    if (statusRaw != null) {
      var parsed = parseInt(statusRaw, 10);
      if (isNaN(parsed)) {
        warns.push('Status: ' + statusRaw + ' 不是数字，预检状态码按默认 204 处理。');
        statusRaw = null;
      } else statusNum = parsed;
    }

    /* ACAO 检查（预检与实际响应同规则，仅提示语不同） */
    function acaoStep(where, decisive) {
      var row = {
        name: where + ' ACAO 匹配 Origin',
        value: acao ? acao : '（未返回）',
        status: 'pass', note: '',
      };
      if (!acao) {
        row.status = 'fail';
        row.note = '响应缺少 Access-Control-Allow-Origin' + (decisive ? '，浏览器判定为不允许跨域，读取被拦截' : '，预检失败');
        addSugg('Access-Control-Allow-Origin: ' + origin, '缺失该头时浏览器一律视为不允许跨域；回显请求方 Origin（或经白名单校验后回显）。');
      } else if (acao.indexOf(',') !== -1) {
        row.status = 'fail';
        row.note = 'ACAO 只允许一个值：逗号拼接的多值（' + acao + '）不合法，浏览器会把整串当字面量比对';
        warns.push('多值 ACAO 不合法：Access-Control-Allow-Origin 只能返回一个值（具体 Origin 或 *），"A, B" 这种写法浏览器不会按列表解析。');
        addSugg('Access-Control-Allow-Origin: ' + origin, '改成回显单个 Origin；多来源请由服务端按请求头动态判断后回写一个。');
      } else if (acao === '*') {
        if (cfg.creds) {
          row.status = 'fail';
          row.note = '值为 * 且请求带凭据：Fetch 标准禁止通配符与 credentials: include 同用' + (decisive ? '，读取被拦截' : '，预检失败');
          addSugg('Access-Control-Allow-Origin: ' + origin, '带凭据时必须精确回显单个 Origin，不能使用 *。');
        } else {
          row.note = '值为 *：不带凭据时放行任意来源';
        }
      } else if (acao.toLowerCase() === originLower) {
        row.note = '与请求 Origin 完全一致，匹配通过';
        echoed = true;
      } else {
        row.status = 'fail';
        row.note = '与请求 Origin（' + origin + '）不一致' + (decisive ? '，读取被拦截' : '，预检失败');
        addSugg('Access-Control-Allow-Origin: ' + origin, '回显请求方 Origin（或经白名单校验后回显）。');
      }
      steps.push(row);
    }

    function acacStep(where) {
      if (!cfg.creds) {
        steps.push({ name: where + ' 凭据放行（ACAC）', value: '—', status: 'na', note: '未带凭据（credentials 未设为 include），无需 Access-Control-Allow-Credentials' });
        return;
      }
      var okAcac = !!(acac && acac.trim().toLowerCase() === 'true');
      steps.push({
        name: where + ' 凭据放行（ACAC）',
        value: acac ? acac : '（未返回）',
        status: okAcac ? 'pass' : 'fail',
        note: okAcac ? '带凭据请求已明确放行' : '请求带了凭据，但响应没有 Access-Control-Allow-Credentials: true' + (where === '实际响应' ? '，读取被拦截' : '，预检失败'),
      });
      if (!okAcac) addSugg('Access-Control-Allow-Credentials: true', 'fetch 带 credentials: include 时，服务端必须返回这个头（值只能是小写 true）。');
    }

    if (sameOrigin) {
      /* 同源：CORS 全流程不适用 */
      steps.push({ name: '简单请求判定', value: '—', status: 'na', note: '同源请求已直接放行，无需判定' });
      steps.push({ name: 'OPTIONS 预检 / 实际响应 CORS 检查', value: '—', status: 'na', note: '同源请求不触发 CORS，以下检查均不适用' });
    } else {
      steps.push({
        name: '简单请求判定（GET/HEAD/POST + 安全列表头）',
        value: cfg.method + (nonSafe.length ? ' + ' + nonSafe.map(function (x) { return x.name; }).join(', ') : ''),
        status: simple ? 'pass' : 'na',
        note: simple
          ? '是简单请求：浏览器直接发送，不触发预检'
          : '不是简单请求（' + simpleReasons.join('；') + '），浏览器会先发 OPTIONS 预检',
      });

      if (simple) {
        steps.push({ name: 'OPTIONS 预检', value: '不发送', status: 'na', note: '简单请求不触发预检，CORS 检查全部落在实际响应上' });
      } else {
        /* 预检状态码 */
        var stOk = statusNum >= 200 && statusNum < 300;
        steps.push({
          name: '预检响应状态码',
          value: statusRaw ? statusRaw : '未指定（默认按 204）',
          status: stOk ? 'pass' : 'fail',
          note: stOk ? '2xx 即视为预检成功的第一步（放行与否还要看下面的头）' : '预检响应必须是 2xx，' + statusNum + ' 会被浏览器当作预检失败',
        });
        if (!stOk) addSugg('OPTIONS 预检响应改为 2xx（如 204 No Content）', '浏览器只认成功的预检；同时把下面列出的 CORS 头也在 OPTIONS 响应里一并返回。');

        acaoStep('预检', false);

        /* ACAM 方法放行 */
        var acam = res.map['access-control-allow-methods'];
        var methods = listFrom(acam);
        var acamRow = { name: '预检 ACAM 放行方法', value: acam ? acam : '（未返回）', status: 'pass', note: '请求方法：' + cfg.method };
        if (!acam) {
          acamRow.status = 'fail';
          acamRow.note = '缺少 Access-Control-Allow-Methods，预检失败';
          addSugg('Access-Control-Allow-Methods: ' + cfg.method, '至少要放行请求用到的方法；常见写法是把全量方法都列上。');
        } else if (methods.indexOf(cfg.method) !== -1) {
          acamRow.note = '已包含请求方法 ' + cfg.method;
        } else if (methods.indexOf('*') !== -1 && !cfg.creds) {
          acamRow.note = '值为 *：不带凭据时放行所有方法';
        } else if (methods.indexOf('*') !== -1) {
          acamRow.status = 'fail';
          acamRow.note = '值为 * 但请求带凭据：* 不生效，需明确列出 ' + cfg.method;
          addSugg('Access-Control-Allow-Methods: ' + methods.concat([cfg.method]).join(', '), '带凭据时 * 不代表任意方法，要显式列出。');
        } else {
          acamRow.status = 'fail';
          acamRow.note = '未包含请求方法 ' + cfg.method + '，预检失败';
          addSugg('Access-Control-Allow-Methods: ' + methods.concat([cfg.method]).join(', '), '在方法列表里补上 ' + cfg.method + '。');
        }
        steps.push(acamRow);

        /* ACAH 请求头放行 */
        if (!nonSafe.length) {
          steps.push({ name: '预检 ACAH 放行请求头', value: '无自定义头', status: 'na', note: '请求头全在安全列表内，浏览器不会索取 ACAH' });
        } else {
          var acah = res.map['access-control-allow-headers'];
          var allowed = listFrom(acah).map(function (s) { return s.toLowerCase(); });
          var star = allowed.indexOf('*') !== -1;
          var missing = [];
          for (i = 0; i < nonSafe.length; i++) {
            var low = nonSafe[i].lower;
            if (allowed.indexOf(low) !== -1) continue;
            if (star && !cfg.creds) continue;                    /* * 且不带凭据：全放行 */
            if (star && low !== 'authorization') continue;       /* 任务口径：带凭据时 * 不代表 Authorization */
            missing.push(low);
          }
          var acahRow = {
            name: '预检 ACAH 放行请求头',
            value: acah ? acah : '（未返回）',
            status: 'pass',
            note: '需覆盖：' + nonSafe.map(function (x) { return x.name; }).join(', '),
          };
          if (!acah) {
            acahRow.status = 'fail';
            acahRow.note = '缺少 Access-Control-Allow-Headers，预检失败（需覆盖：' + nonSafe.map(function (x) { return x.name; }).join(', ') + '）';
            addSugg('Access-Control-Allow-Headers: ' + nonSafe.map(function (x) { return x.name; }).join(', '), '浏览器会在预检的 Access-Control-Request-Headers 里列出所有非安全列表头，服务端要逐一放行。');
          } else if (missing.length) {
            acahRow.status = 'fail';
            acahRow.note = '未放行：' + missing.join(', ') + '，预检失败';
            addSugg('Access-Control-Allow-Headers: ' + listFrom(acah).concat(missing).join(', '), '补上缺失的头（比较不区分大小写）。');
          } else {
            acahRow.note += star ? '；值为 *：已覆盖' : '；已全部覆盖';
          }
          steps.push(acahRow);
        }

        acacStep('预检');
      }

      /* 实际请求检查 */
      acaoStep('实际响应', true);
      acacStep('实际响应');
      steps.push({
        name: '实际请求与预检一致性',
        value: simple ? '—' : cfg.method,
        status: simple ? 'na' : 'pass',
        note: simple
          ? '简单请求没有预检，不存在一致性问题'
          : '本工具把同一组响应头同时用于预检与实际响应，方法/头天然一致（真实服务端若两条路由返回不同头，需自行保证一致）',
      });
    }

    /* 结论 */
    var failStep = null;
    for (i = 0; i < steps.length; i++) if (steps[i].status === 'fail') { failStep = steps[i]; break; }
    var ok = !failStep;
    var reason;
    if (sameOrigin) reason = '同源请求不经过 CORS 检查，浏览器直接放行';
    else if (failStep) reason = failStep.note;
    else if (simple) reason = '简单请求，且实际响应的 Access-Control-Allow-Origin 匹配' + (cfg.creds ? '，凭据也已放行' : '');
    else reason = '预检与实际响应的 CORS 检查全部通过' + (cfg.creds ? '（含凭据）' : '');

    /* 附加提示 */
    if (originIsNull) warns.push('Origin 为 null（不透明来源）：file://、沙盒 iframe、某些跨源重定向会发出字符串 "null"。它能被 ACAO: null 匹配，但任何沙盒页面都能产生 null，别用它当安全边界。');
    if (echoed) {
      var vary = res.map['vary'] || '';
      var varyOk = listFrom(vary).map(function (s) { return s.toLowerCase(); }).indexOf('origin') !== -1;
      if (!varyOk) {
        warns.push('缓存建议：ACAO 回显具体 Origin 时，建议同时返回 Vary: Origin，否则 CDN/代理可能把 A 来源的响应错发给 B 来源。');
        addSugg('Vary: Origin', '回显具体 Origin 的响应应让缓存按 Origin 区分，避免跨来源串缓存。', true);
      }
    }
    if (cfg.follow) {
      for (i = 0; i < req.order.length; i++) {
        if (req.order[i].lower === 'authorization') {
          warns.push('已开启「跟随重定向」：跨源 3xx 会剥离 Authorization（带凭据时 Cookie 也会被剥掉），到达目标服务器的请求可能缺鉴权头。');
          break;
        }
      }
    }

    /* 响应可读性 */
    var aceh = res.map['access-control-expose-headers'];
    var exposed = { star: false, list: [] };
    if (aceh) {
      if (aceh.trim() === '*' && !cfg.creds) exposed.star = true;
      else if (aceh.trim() === '*') exposed.list = ['*（带凭据时按字面量头名处理）'];
      else {
        var seen = {};
        exposed.list = listFrom(aceh).filter(function (s) {
          var key = s.toLowerCase();
          if (seen[key]) return false;
          seen[key] = true;
          return true;
        });
      }
    }
    var maxAge = res.map['access-control-max-age'] || '';

    /* 文本摘要 */
    var lines = [];
    var path = u ? (u.pathname === '/' ? '/' : u.pathname) + u.search : '/（未提供目标 URL）';
    lines.push('# CORS 推演摘要（Fuo Tools · 本地生成）');
    lines.push('# 结论：浏览器会' + (ok ? '放行' : '拦截') + ' —— ' + reason);
    lines.push('');
    lines.push('# 实际请求');
    lines.push(cfg.method + ' ' + path + ' HTTP/1.1');
    if (u) lines.push('Host: ' + u.host);
    lines.push('Origin: ' + origin);
    for (i = 0; i < req.order.length; i++) lines.push(req.order[i].name + ': ' + req.order[i].value);
    if (cfg.creds) lines.push('# fetch 选项：credentials: include（Cookie 会随请求发送）');
    lines.push('');
    if (sameOrigin || simple) {
      lines.push('# 预检：' + (sameOrigin ? '同源请求，无 CORS 流程' : '简单请求，无需预检'));
    } else {
      lines.push('# 预检请求（浏览器自动发送）');
      lines.push('OPTIONS ' + path + ' HTTP/1.1');
      if (u) lines.push('Host: ' + u.host);
      lines.push('Origin: ' + origin);
      lines.push('Access-Control-Request-Method: ' + cfg.method);
      if (nonSafe.length) lines.push('Access-Control-Request-Headers: ' + nonSafe.map(function (x) { return x.name; }).join(', '));
      lines.push('');
      lines.push('# 预检响应（来自你输入的响应头）');
      lines.push('HTTP/1.1 ' + (statusRaw ? statusRaw : '204') + (statusRaw ? '' : ' No Content'));
      for (i = 0; i < res.order.length; i++) if (res.order[i].lower !== 'status') lines.push(res.order[i].name + ': ' + res.order[i].value);
    }
    lines.push('');
    lines.push('# 实际响应 CORS 头（来自你输入的响应头）');
    var anyRes = false;
    for (i = 0; i < res.order.length; i++) {
      if (res.order[i].lower === 'status') continue;
      lines.push(res.order[i].name + ': ' + res.order[i].value);
      anyRes = true;
    }
    if (!anyRes) lines.push('（未填写任何响应头）');

    return {
      ok: ok, reason: reason, steps: steps, warns: warns, suggs: suggs,
      badReq: req.bad, badRes: res.bad, forbidden: forbiddenNames,
      sameOrigin: sameOrigin, simple: simple,
      exposed: exposed, maxAge: maxAge, summary: lines.join('\n'),
    };
  }

  /* ---------- 预设场景 ---------- */
  var API = 'https://api.example.com/data';
  var PRESETS = [
    { name: '① 通配符放行', origin: 'https://app.example.com', target: API, method: 'GET',
      req: 'Accept: application/json', creds: false,
      res: 'Access-Control-Allow-Origin: *\nVary: Origin' },
    { name: '② 通配符+凭据', origin: 'https://app.example.com', target: API, method: 'GET',
      req: 'Accept: application/json', creds: true,
      res: 'Access-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true' },
    { name: '③ 自定义头未放行', origin: 'https://app.example.com', target: API, method: 'GET',
      req: 'Accept: application/json\nX-Token: abc123', creds: false,
      res: 'Access-Control-Allow-Origin: *\nAccess-Control-Allow-Methods: GET, POST\nAccess-Control-Allow-Headers: Content-Type' },
    { name: '④ 方法未放行', origin: 'https://app.example.com', target: API, method: 'DELETE',
      req: 'Content-Type: application/json', creds: false,
      res: 'Access-Control-Allow-Origin: *\nAccess-Control-Allow-Methods: GET, POST\nAccess-Control-Allow-Headers: Content-Type' },
    { name: '⑤ Origin 不匹配', origin: 'https://evil.example.net', target: API, method: 'GET',
      req: 'Accept: application/json', creds: false,
      res: 'Access-Control-Allow-Origin: https://app.example.com\nVary: Origin' },
    { name: '⑥ 正确凭据配置', origin: 'https://app.example.com', target: API, method: 'POST',
      req: 'Content-Type: application/json', creds: true,
      res: 'Access-Control-Allow-Origin: https://app.example.com\nAccess-Control-Allow-Methods: POST\nAccess-Control-Allow-Headers: Content-Type\nAccess-Control-Allow-Credentials: true\nAccess-Control-Max-Age: 600\nAccess-Control-Expose-Headers: X-Request-Id\nVary: Origin' },
  ];

  /* ---------- 工具定义（tool-page.js boot 前合并） ---------- */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.cors = {
    name: 'CORS 预检模拟器',
    tone: 'tone-teal',
    desc: '输入 Origin、方法、请求头与服务器 CORS 响应头，本地推演浏览器是否放行',
    svg: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M3.5 9h17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="M8.5 13.6l2.2 2.2 4.8-4.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

    render: function (body) {
      /* ===== 输入区 ===== */
      body.appendChild(h('p', 'tf-label mono', '预设场景（一键填充）'));
      var presetRow = h('div', 'tbtn-row');
      for (var pi = 0; pi < PRESETS.length; pi++) {
        (function (p) {
          var b = h('button', 'tbtn', p.name);
          b.type = 'button';
          b.addEventListener('click', function () { applyPreset(p); compute(); });
          presetRow.appendChild(b);
        })(PRESETS[pi]);
      }
      body.appendChild(presetRow);

      var originIn = h('input', 'tf-input mono');
      originIn.type = 'text';
      originIn.value = PRESETS[0].origin;
      originIn.placeholder = 'https://app.example.com（输入 null 表示 file:// 等不透明 Origin）';
      var originField = h('label', 'tf');
      originField.appendChild(h('span', 'tf-label mono', '请求 Origin'));
      originField.appendChild(originIn);
      body.appendChild(originField);

      var targetIn = h('input', 'tf-input mono');
      targetIn.type = 'text';
      targetIn.value = PRESETS[0].target;
      targetIn.placeholder = 'https://api.example.com/v1/data（可选，用于同源/混合内容检查）';
      var targetField = h('label', 'tf');
      targetField.appendChild(h('span', 'tf-label mono', '目标接口 URL（可选）'));
      targetField.appendChild(targetIn);
      body.appendChild(targetField);

      var methodSel = h('select', 'tf-input mono');
      for (var mi = 0; mi < METHOD_OPTIONS.length; mi++) {
        var opt = h('option', null, METHOD_OPTIONS[mi]);
        opt.value = METHOD_OPTIONS[mi];
        methodSel.appendChild(opt);
      }
      var optCustom = h('option', null, '自定义…');
      optCustom.value = '__custom';
      methodSel.appendChild(optCustom);
      methodSel.value = 'GET';
      var methodField = h('label', 'tf');
      methodField.appendChild(h('span', 'tf-label mono', '请求方法'));
      methodField.appendChild(methodSel);
      body.appendChild(methodField);

      var customIn = h('input', 'tf-input mono');
      customIn.type = 'text';
      customIn.placeholder = '如 PROPFIND';
      var customField = h('label', 'tf');
      customField.appendChild(h('span', 'tf-label mono', '自定义方法'));
      customField.appendChild(customIn);
      customField.hidden = true;
      body.appendChild(customField);

      var reqTa = h('textarea', 'tf-area');
      reqTa.spellcheck = false;
      reqTa.value = PRESETS[0].req;
      reqTa.placeholder = '每行一个：Name: value\n如：X-Token: abc123\n（Accept / Accept-Language / Content-Language /\nContent-Type 为安全列表头，不会触发预检）';
      var reqField = h('label', 'tf');
      reqField.appendChild(h('span', 'tf-label mono', '请求头（每行 Name: value，可留空）'));
      reqField.appendChild(reqTa);
      body.appendChild(reqField);

      function makeToggle(labelText, options, initial, onChange) {
        var wrap = h('div');
        wrap.appendChild(h('p', 'tf-label mono', labelText));
        var tabs = h('div', 'tc-tabs');
        tabs.setAttribute('role', 'group');
        tabs.setAttribute('aria-label', labelText);
        var btns = [], val = initial;
        function paint() {
          for (var j = 0; j < btns.length; j++) btns[j].setAttribute('aria-selected', String(options[j].v === val));
        }
        for (var i2 = 0; i2 < options.length; i2++) {
          (function (o) {
            var b = h('button', null, o.t);
            b.type = 'button';
            b.addEventListener('click', function () {
              if (val === o.v) return;
              val = o.v;
              paint();
              onChange(val);
            });
            btns.push(b);
            tabs.appendChild(b);
          })(options[i2]);
        }
        paint();
        wrap.appendChild(tabs);
        wrap._get = function () { return val; };
        wrap._set = function (v) { val = v; paint(); };
        return wrap;
      }

      var credToggle = makeToggle('凭据（credentials）', [
        { v: false, t: '不带凭据（same-origin 默认）' },
        { v: true, t: 'credentials: include' },
      ], false, function () { compute(); });
      body.appendChild(credToggle);

      var followToggle = makeToggle('跟随重定向（仅提示）', [
        { v: true, t: '跟随（fetch 默认）' },
        { v: false, t: '不跟随（manual）' },
      ], true, function () { compute(); });
      body.appendChild(followToggle);

      var resTa = h('textarea', 'tf-area');
      resTa.spellcheck = false;
      resTa.value = PRESETS[0].res;
      resTa.placeholder = '每行一个：Header: value（大小写不敏感）\n如：Access-Control-Allow-Origin: *\n首行可写 Status: 403 指定预检状态码（默认 204）\n（这组头会同时用于预检与实际响应）';
      var resField = h('label', 'tf');
      resField.appendChild(h('span', 'tf-label mono', '服务器 CORS 响应头（每行 Header: value）'));
      resField.appendChild(resTa);
      body.appendChild(resField);

      var runBtn = h('button', 'tbtn is-primary', '推演');
      runBtn.type = 'button';
      runBtn.addEventListener('click', compute);
      var actionRow = h('div', 'tbtn-row');
      actionRow.appendChild(runBtn);
      body.appendChild(actionRow);

      /* ===== 输出区 ===== */
      var out = h('div');
      out.setAttribute('aria-live', 'polite');
      body.appendChild(out);

      /* ===== 逻辑 ===== */
      function applyPreset(p) {
        originIn.value = p.origin;
        targetIn.value = p.target;
        if (METHOD_OPTIONS.indexOf(p.method) !== -1) {
          methodSel.value = p.method;
        } else {
          methodSel.value = '__custom';
          customIn.value = p.method;
        }
        updateMethodUI();
        reqTa.value = p.req;
        resTa.value = p.res;
        credToggle._set(p.creds);
        followToggle._set(true);
      }

      function updateMethodUI() {
        customField.hidden = methodSel.value !== '__custom';
      }

      function compute() {
        var method = methodSel.value === '__custom' ? customIn.value.trim() : methodSel.value;
        var origin = originIn.value.trim();
        out.textContent = '';
        if (!origin) {
          out.appendChild(h('p', 'tf-msg is-err', '✗ 请先填写请求 Origin（或输入 null 表示不透明 Origin）。'));
          return;
        }
        if (!method) {
          out.appendChild(h('p', 'tf-msg is-err', '✗ 请选择请求方法，或在「自定义方法」里输入内容。'));
          return;
        }
        paint(simulate({
          origin: origin,
          target: targetIn.value.trim(),
          method: method,
          reqText: reqTa.value,
          resText: resTa.value,
          creds: credToggle._get(),
          follow: followToggle._get(),
        }));
      }

      function paint(sim) {
        /* 解析提示（容错行 / 忽略的头） */
        var bads = sim.badReq.concat(sim.badRes);
        if (bads.length) out.appendChild(h('p', 'tf-msg is-err', '✗ 解析提示：' + bads.join('；') + '。'));
        if (sim.forbidden.length) out.appendChild(h('p', 'tf-msg', 'ℹ ' + sim.forbidden.join('、') + ' 由浏览器管理，fetch 无法设置，已忽略。'));

        /* 顶部结论条 */
        var alert = h('div', 'tc-alert ' + (sim.ok ? 'is-ok' : 'is-err'));
        alert.appendChild(iconSvg(sim.ok ? ICON_OK : ICON_ERR, 15));
        alert.appendChild(h('b', null, sim.ok ? '浏览器会放行' : '浏览器会拦截'));
        alert.appendChild(document.createTextNode(' —— ' + sim.reason + '。'));
        out.appendChild(alert);

        /* 附加提示条 */
        for (var wi = 0; wi < sim.warns.length; wi++) {
          var w = h('div', 'tc-alert is-warn');
          w.appendChild(iconSvg(ICON_WARN, 15));
          w.appendChild(document.createTextNode(sim.warns[wi]));
          out.appendChild(w);
        }

        /* 分步推演表 */
        out.appendChild(h('p', 'tf-label mono', '分步推演'));
        var twrap = h('div', 'tc-table-wrap');
        var table = h('table', 'tc-table');
        var thead = h('thead');
        var htr = h('tr');
        var cols = ['检查项', '输入值', '结果', '说明'];
        for (var ci = 0; ci < cols.length; ci++) {
          var th = h('th', null, cols[ci]);
          th.setAttribute('scope', 'col');
          htr.appendChild(th);
        }
        thead.appendChild(htr);
        table.appendChild(thead);
        var tbody = h('tbody');
        for (var si = 0; si < sim.steps.length; si++) {
          var st = sim.steps[si];
          var tr = h('tr');
          tr.appendChild(h('td', null, st.name));
          var vtd = h('td');
          vtd.appendChild(h('code', null, st.value));
          tr.appendChild(vtd);
          var ctd = h('td');
          ctd.appendChild(h('span', 'tc-chip ' + (st.status === 'pass' ? 'is-ok' : st.status === 'fail' ? 'is-err' : ''), st.status === 'pass' ? '通过' : st.status === 'fail' ? '失败' : '不适用'));
          tr.appendChild(ctd);
          tr.appendChild(h('td', null, st.note));
          tbody.appendChild(tr);
        }
        table.appendChild(tbody);
        twrap.appendChild(table);
        out.appendChild(twrap);

        /* 响应可读性 */
        out.appendChild(h('p', 'tf-label mono', '响应可读性（JS 能读到的响应头）'));
        var kv = h('dl', 'tc-kv');
        if (sim.sameOrigin) {
          kv.appendChild(h('dt', null, '可读范围'));
          kv.appendChild(h('dd', null, '同源响应不受 CORS 限制，所有响应头都能读到'));
        } else {
          kv.appendChild(h('dt', null, '默认可读'));
          kv.appendChild(h('dd', null, DEFAULT_RES_HEADERS));
          kv.appendChild(h('dt', null, 'Expose-Headers 追加'));
          kv.appendChild(h('dd', null, sim.exposed.star
            ? '所有响应头（ACEH: * 且不带凭据）'
            : (sim.exposed.list.length ? sim.exposed.list.join('、') : '未设置 —— 除默认 7 个外，其余响应头 JS 都读不到')));
          kv.appendChild(h('dt', null, '预检缓存（Max-Age）'));
          kv.appendChild(h('dd', null, sim.maxAge
            ? sim.maxAge + ' 秒（浏览器各有上限：Chrome 实际最多缓存 7200 秒、Firefox 86400 秒）'
            : '未设置 —— 每次跨域请求前都会重新预检'));
        }
        out.appendChild(kv);

        /* 服务端应该怎么改 */
        out.appendChild(h('p', 'tf-label mono', '服务端应该怎么改'));
        if (!sim.suggs.length) {
          var okAlert = h('div', 'tc-alert is-ok');
          okAlert.appendChild(iconSvg(ICON_OK, 15));
          okAlert.appendChild(h('b', null, '无需修改'));
          okAlert.appendChild(document.createTextNode(' —— 当前响应头已能放行这次请求。'));
          out.appendChild(okAlert);
        } else {
          var rows = h('div', 'tc-rows');
          for (var gi = 0; gi < sim.suggs.length; gi++) {
            var sg = sim.suggs[gi];
            var row = h('div', 'tc-row');
            row.appendChild(h('b', null, (sg.adv ? '建议：' : '必须：') + sg.line));
            var span = h('span', null, sg.why + ' ');
            span.appendChild(copyBtn((function (line) {
              return function () { return line; };
            })(sg.line)));
            row.appendChild(span);
            rows.appendChild(row);
          }
          out.appendChild(rows);
          var allRow = h('div', 'tbtn-row');
          var allBtn = h('button', 'tbtn', '复制全部建议');
          allBtn.type = 'button';
          allBtn.addEventListener('click', function () {
            copyText(sim.suggs.map(function (s) { return s.line; }).join('\n'), function (good) {
              miniToast(good ? '已复制到剪贴板' : '复制失败，请手动选择');
            });
          });
          allRow.appendChild(allBtn);
          out.appendChild(allRow);
        }

        /* 摘要 */
        out.appendChild(h('p', 'tf-label mono', '本次推演摘要（预检与响应头）'));
        var copyRow = h('div', 'tbtn-row');
        var cp = h('button', 'tbtn', '复制摘要');
        cp.type = 'button';
        cp.addEventListener('click', function () {
          copyText(sim.summary, function (good) {
            miniToast(good ? '已复制到剪贴板' : '复制失败，请手动选择');
          });
        });
        copyRow.appendChild(cp);
        out.appendChild(copyRow);
        var pre = h('pre', 'tf-out mono', sim.summary);
        out.appendChild(pre);
      }

      /* ===== 事件绑定（输入即时计算，120ms debounce） ===== */
      var schedule = debounce(compute, 120);
      var inputs = [originIn, targetIn, customIn, reqTa, resTa];
      for (var ii = 0; ii < inputs.length; ii++) inputs[ii].addEventListener('input', schedule);
      methodSel.addEventListener('change', function () {
        updateMethodUI();
        if (!customField.hidden) customIn.focus();
        compute();
      });

      /* 首屏：按预设 ① 立即推演一次 */
      compute();
    },
  };
})();
