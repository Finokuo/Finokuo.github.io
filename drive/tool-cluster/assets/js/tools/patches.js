/* =====================================================
 * Fuo Tools · 已有工具补丁（v1.2.0 · E5 / E6 / F1）
 * ----------------------------------------------------
 * 本文件不改动 tool-page.js 与任何工具的 render 实现，只以「事后补丁」
 * 方式为已有工具追加能力（tool-page.js v9 在 enhanceToolPage 之后调用
 * FUO_TOOL_PATCH[slug](bodyEl, toolDef)；bodyEl 即 div#tool-body）：
 *   · E5  jwt               JWT 弱点点检（纯本地分析，不发任何请求）
 *   · E6  json / base64 / regex  工具链式操作（FUO_TOOL_GO 跳转带值）
 *   · F1  json / regex      AI 解释按钮（默认隐藏，FUO_AI.available()
 *                           为 true 时才显示；点击才发请求）
 * 本文件须在 tool-page.js 之前加载；也可为 toolDef 赋 accept(body,
 * input, handoff)（acceptHandoff 会优先调用它）。
 * 安全约定：用户内容只经 textContent / value 写入 DOM，不用 innerHTML
 * 拼接、不用 eval / new Function；除用户点击的 AI 请求外不发任何请求。
 * ===================================================== */
;(function () {
  'use strict';

  var PATCH = window.FUO_TOOL_PATCH = window.FUO_TOOL_PATCH || {};

  /* ---------- 小工具函数（自足，不依赖 tool-page.js 内部变量） ---------- */
  function h(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  /* 行内操作按钮（.tc-link：tool.css 保证 min-height 32px） */
  function btn(text, onClick) {
    var b = h('button', 'tc-link', text);
    b.type = 'button';
    if (typeof onClick === 'function') b.addEventListener('click', onClick);
    return b;
  }

  function toast(text) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, 1600);
  }

  function debounce(fn, ms) {
    var t = 0;
    return function () {
      var args = arguments;
      var self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms || 120);
    };
  }

  function codeEl(text) { return h('code', null, text); }

  /* 向上找带指定 class 的祖先（等价 Element.closest，不依赖较新 API） */
  function ancestor(el, cls) {
    var cur = el;
    while (cur && cur !== document) {
      if (cur.classList && cur.classList.contains(cls)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }

  /* JWT 三段形态：header.payload.signature（签名段可为空） */
  var JWT_RE = /^eyJ[\w-]+\.[\w-]+\.[\w-]*$/;

  /* Base64URL → 字符串（UTF-8 安全；失败抛异常由调用方处理） */
  function b64urlDecode(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s);
    try { return decodeURIComponent(escape(bin)); } catch (e) { return bin; }
  }

  /* =====================================================
   * F1 · AI 解释区（json / regex 共用；默认整行隐藏）
   * 后端未接入（FUO_AI.available() 为 false）时按钮与提示文字都不显示。
   * ===================================================== */
  var AI_HINT = '点击后会把当前内容发送给站点 AI 服务（不再是纯本地处理）';

  function makeAiArea(o) {
    /* 外层只负责显隐：不写内联 display，保证 hidden 属性生效
     * （内联 display:flex 会压过 UA 样式表的 [hidden]{display:none}） */
    var row = h('div');
    row.hidden = true;
    var inner = h('div');
    inner.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px';
    row.appendChild(inner);

    var b = btn(o.label, null);
    var hint = h('span', null, AI_HINT);
    hint.style.cssText = 'font-size:12px;color:var(--faint)';
    inner.appendChild(b);
    inner.appendChild(hint);

    var out = h('pre', 'tf-out mono');
    out.style.cssText = 'white-space:pre-wrap'; /* AI 回复按纯文本展示，不解析 Markdown */
    out.setAttribute('aria-live', 'polite');
    out.hidden = true;

    /* .tc-alert 在样式表里是 display:flex，同样会压过 hidden → 用无内联样式
     * 的外层包装控制显隐 */
    var err = h('div');
    err.hidden = true;
    var errBox = h('div', 'tc-alert is-err');
    errBox.setAttribute('role', 'alert');
    err.appendChild(errBox);

    b.addEventListener('click', function () {
      if (b.disabled) return;
      var content = null;
      try { content = o.build(); } catch (e) { content = null; }
      if (content == null) return; /* build 内已做缺内容提示 */
      if (!window.FUO_AI || typeof window.FUO_AI.explain !== 'function') {
        toast('AI 服务未接入');
        return;
      }
      b.disabled = true;
      b.textContent = '生成中…';
      out.hidden = true;
      err.hidden = true;
      var label = o.label;
      window.FUO_AI.explain(o.task, content).then(function (reply) {
        out.textContent = String(reply);
        out.hidden = false;
      }, function (e) {
        errBox.textContent = 'AI 解释失败：' + (e && e.message ? e.message : String(e));
        err.hidden = false;
      }).then(function () {
        b.disabled = false;
        b.textContent = label;
      }, function () {
        b.disabled = false;
        b.textContent = label;
      });
    });

    /* 探测一次后端可用性：不可用则整行保持隐藏 */
    if (window.FUO_AI && typeof window.FUO_AI.available === 'function') {
      window.FUO_AI.available().then(function (ok) {
        if (ok) row.hidden = false;
      }, function () { /* 保持隐藏 */ });
    }

    return { row: row, out: out, err: err };
  }

  /* =====================================================
   * E5 · JWT 弱点点检（slug = jwt）
   * 读取 JWT 输入框（textarea.tf-area）→ Base64URL 解析 header /
   * payload → 在工具卡片末尾追加「弱点点检」区块（#fuo-jwt-audit，
   * 固定 id，幂等重建）。触发：输入事件（防抖 120ms）+ 观察输出
   * pre.tf-out 的文本变化（防抖），首次执行先分析一次。
   * ===================================================== */
  PATCH.jwt = function (body) {
    var ta = body.querySelector('textarea.tf-area');
    if (!ta) return;
    var card = ancestor(body, 'tc-tool-card');
    if (!card) return;

    /* 幂等：先移除旧区块再重建 */
    var old = document.getElementById('fuo-jwt-audit');
    if (old && old.parentNode) old.parentNode.removeChild(old);

    var sec = h('section');
    sec.id = 'fuo-jwt-audit';
    sec.setAttribute('aria-label', 'JWT 弱点点检');
    sec.style.marginTop = '16px';
    var ttl = h('h2', null, '弱点点检');
    ttl.style.cssText = 'margin:0 0 10px;font-size:14px;font-weight:800;letter-spacing:-0.01em';
    sec.appendChild(ttl);
    card.appendChild(sec);

    function clearBlock() {
      while (sec.lastChild && sec.lastChild !== ttl) sec.removeChild(sec.lastChild);
    }

    function alertBox(cls, text) {
      var a = h('div', 'tc-alert' + (cls ? ' ' + cls : ''));
      a.textContent = text;
      return a;
    }

    var CHIP = {
      err: ['tc-chip is-err', '严重'],
      warn: ['tc-chip is-warn', '警告'],
      info: ['tc-chip', '提示'],
      ok: ['tc-chip is-ok', '通过'],
    };

    function rowEl(level, parts) {
      var c = CHIP[level] || CHIP.info;
      var r = h('div', 'tc-row');
      r.appendChild(h('span', c[0], c[1]));
      var txt = h('span');
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (p && p.nodeType === 1) txt.appendChild(p);
        else txt.appendChild(document.createTextNode(String(p)));
      }
      r.appendChild(txt);
      return r;
    }

    /* 时长格式化（天 / 小时 / 分钟 / 秒） */
    function fmtDur(ms) {
      if (ms < 0) ms = -ms;
      var m = Math.floor(ms / 60000);
      if (m >= 1440) {
        var d = Math.floor(m / 1440);
        var dh = Math.floor((m % 1440) / 60);
        return d + ' 天' + (dh ? ' ' + dh + ' 小时' : '');
      }
      if (m >= 60) {
        var hh = Math.floor(m / 60);
        return hh + ' 小时' + (m % 60 ? ' ' + (m % 60) + ' 分钟' : '');
      }
      if (m >= 1) return m + ' 分钟';
      return Math.max(1, Math.round(ms / 1000)) + ' 秒';
    }

    /* 敏感信息扫描：键名命中关键词，或值形如邮箱 / 手机号 / 身份证 */
    var SENS_KEY_RE = /email|e[-_]mail|mail|phone|mobile|id[-_]?card|password|passwd|pwd|secret|token|身份证|手机号|邮箱/i;
    var EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
    var CN_PHONE_RE = /^(?:\+?86[\s-]?)?1[3-9]\d{9}$/;
    var CN_ID_RE = /^\d{17}[\dXx]$/;
    function scanSensitive(payload) {
      var hits = [];
      var nodes = 0;
      function walk(node, key) {
        if (nodes >= 500 || hits.length >= 5) return;
        nodes++;
        if (node && typeof node === 'object') {
          var keys = Object.keys(node);
          for (var i = 0; i < keys.length; i++) {
            if (hits.length >= 5) return;
            var k = keys[i];
            if (SENS_KEY_RE.test(k) && hits.indexOf(k.toLowerCase()) === -1) {
              hits.push(k.toLowerCase());
            }
            walk(node[k], k);
          }
        } else if (typeof node === 'string') {
          if (EMAIL_RE.test(node) || CN_PHONE_RE.test(node) || CN_ID_RE.test(node)) {
            var name = String(key || '值').toLowerCase();
            if (hits.indexOf(name) === -1) hits.push(name);
          }
        }
      }
      try { walk(payload, ''); } catch (e) { /* 超出预算即止 */ }
      return hits;
    }

    function audit() {
      clearBlock();
      var raw = ta.value.trim();
      if (!raw) {
        sec.appendChild(alertBox('', '粘贴或输入 JWT 后自动点检（本工具不校验签名真伪）。'));
        return;
      }
      var parts = raw.split('.');
      if (parts.length !== 3) {
        sec.appendChild(alertBox('is-err',
          '无法点检：JWT 应为三段（header.payload.signature），当前 ' + parts.length + ' 段。'));
        return;
      }
      var header, payload;
      try { header = JSON.parse(b64urlDecode(parts[0])); }
      catch (eH) {
        sec.appendChild(alertBox('is-err', '无法点检：Header 不是合法的 Base64URL JSON。'));
        return;
      }
      try { payload = JSON.parse(b64urlDecode(parts[1])); }
      catch (eP) {
        sec.appendChild(alertBox('is-err', '无法点检：Payload 不是合法的 Base64URL JSON。'));
        return;
      }

      var F = [];
      function push(level, list) { F.push({ level: level, parts: list }); }
      function numOf(x) { return typeof x === 'number' && isFinite(x) ? x : NaN; }
      var now = Date.now();
      var exp = numOf(payload && payload.exp);
      var iat = numOf(payload && payload.iat);
      var nbf = numOf(payload && payload.nbf);

      /* 算法 */
      var alg = header && header.alg != null ? String(header.alg) : '';
      if (!alg) {
        push('err', ['header 缺少 ', codeEl('alg'), ' 字段：算法未声明，验签行为不明确，存在伪造风险']);
      } else if (/^(none|null)$/i.test(alg)) {
        push('err', ['算法为 ', codeEl(alg), '：不产生签名，任何人可伪造令牌内容']);
      }

      /* 签名段 */
      if (!parts[2]) push('err', ['签名段为空：未签名的 JWT，内容可被任意篡改']);

      /* exp */
      if (isNaN(exp)) {
        push('warn', ['缺少 ', codeEl('exp'), ' 字段：令牌永不过期，一旦泄露长期有效']);
      } else {
        var expMs = exp * 1000;
        if (expMs <= now) {
          push('err', [codeEl('exp'), ' 已过期：', fmtDur(now - expMs), ' 前到期（' +
            new Date(expMs).toLocaleString('zh-CN') + '），应拒绝放行']);
        } else if (expMs - now > 365 * 86400000) {
          push('warn', [codeEl('exp'), ' 距到期还有 ', fmtDur(expMs - now), '：有效期超过 365 天，过长']);
        }
      }

      /* iat */
      if (isNaN(iat)) {
        push('info', ['缺少 ', codeEl('iat'), ' 字段：无法追溯签发时间']);
      } else {
        if (iat * 1000 > now + 60000) {
          push('warn', [codeEl('iat'), ' 晚于当前时间（', fmtDur(iat * 1000 - now),
            ' 后）：疑似时钟偏差或伪造']);
        }
        if (!isNaN(exp) && exp < iat) {
          push('warn', [codeEl('exp'), ' 早于 ', codeEl('iat'), '：令牌签出即过期，时间字段自相矛盾']);
        }
      }

      /* nbf */
      if (!isNaN(nbf) && nbf * 1000 > now) {
        push('warn', [codeEl('nbf'), ' 晚于当前时间（', fmtDur(nbf * 1000 - now), ' 后生效）：令牌尚未生效']);
      }

      /* iss / aud / sub */
      var missKeys = [];
      var stdKeys = ['iss', 'aud', 'sub'];
      for (var i = 0; i < stdKeys.length; i++) {
        var k = stdKeys[i];
        if (!payload || payload[k] == null || payload[k] === '') missKeys.push(k);
      }
      if (missKeys.length) {
        var mp = ['缺少 '];
        for (var j = 0; j < missKeys.length; j++) {
          if (j) mp.push('、');
          mp.push(codeEl(missKeys[j]));
        }
        mp.push('：影响校验与追溯（签发者 / 受众 / 主体）');
        push('info', mp);
      }

      /* 敏感信息 */
      var sens = scanSensitive(payload);
      if (sens.length) {
        var sp = ['payload 疑似含敏感字段（'];
        for (var s2 = 0; s2 < sens.length; s2++) {
          if (s2) sp.push('、');
          sp.push(codeEl(sens[s2]));
        }
        sp.push('）：JWT payload 仅 Base64 编码、任何人可读，不应存放敏感信息');
        push('warn', sp);
      }

      /* 汇总：顶部一行 + 明细行 */
      var nErr = 0, nWarn = 0, nInfo = 0;
      for (var f = 0; f < F.length; f++) {
        if (F[f].level === 'err') nErr++;
        else if (F[f].level === 'warn') nWarn++;
        else if (F[f].level === 'info') nInfo++;
      }
      if (nErr === 0 && nWarn === 0) {
        push('ok', ['未发现常见弱点（注意：本工具不校验签名真伪）']);
      }
      sec.appendChild(alertBox(nErr ? 'is-err' : nWarn ? 'is-warn' : 'is-ok',
        nErr + ' 个严重 · ' + nWarn + ' 个警告 · ' + nInfo + ' 个提示'));

      var rows = h('div', 'tc-rows');
      rows.setAttribute('aria-live', 'polite');
      for (var r2 = 0; r2 < F.length; r2++) rows.appendChild(rowEl(F[r2].level, F[r2].parts));
      sec.appendChild(rows);
    }

    /* 触发源 1：输入事件；触发源 2：输出 pre.tf-out 文本变化；先分析一次 */
    var schedule = debounce(audit, 120);
    ta.addEventListener('input', schedule);
    try {
      var mo = new MutationObserver(schedule);
      var outs = body.querySelectorAll('pre.tf-out');
      for (var q = 0; q < outs.length; q++) {
        mo.observe(outs[q], { childList: true, characterData: true, subtree: true });
      }
    } catch (e) { /* 无 MutationObserver 时仅靠输入事件 */ }
    audit();
  };

  /* =====================================================
   * E6 · Base64 工具补丁：解码输出识别（JSON / JWT）→ 操作条
   * 观察输出 pre.tf-out 文本变化：可解析为对象/数组 → 「识别到 JSON
   * → 一键格式化」；匹配 JWT 形态 → 「→ 用 JWT 解码器检查」。
   * 操作条插在 .tc-io-head 之后、.tc-io-body 之前（enhanceToolPage
   * 包装后才存在这些结构）；不匹配时移除。
   * ===================================================== */
  PATCH.base64 = function (body) {
    var out = body.querySelector('pre.tf-out');
    if (!out) return;
    var io = ancestor(out, 'tc-io');
    if (!io) return;
    var head = io.querySelector('.tc-io-head');
    if (!head) return;

    function update() {
      var old = document.getElementById('fuo-base64-links');
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var text = (out.textContent || '').trim();
      if (!text || text === '—') return;

      var isJwt = JWT_RE.test(text);
      var isJson = false;
      try {
        var v = JSON.parse(text);
        isJson = !!(v && typeof v === 'object');
      } catch (e) { isJson = false; }
      if (!isJwt && !isJson) return;

      var bar = h('div');
      bar.id = 'fuo-base64-links';
      bar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:4px';
      if (isJson) {
        bar.appendChild(btn('识别到 JSON → 一键格式化', function () {
          window.FUO_TOOL_GO('json', text, '已带入 Base64 解码结果');
        }));
      }
      if (isJwt) {
        bar.appendChild(btn('→ 用 JWT 解码器检查', function () {
          window.FUO_TOOL_GO('jwt', text, '已带入 Base64 解码结果');
        }));
      }
      io.insertBefore(bar, head.nextSibling);
    }

    var schedule = debounce(update, 120);
    try {
      var mo = new MutationObserver(schedule);
      mo.observe(out, { childList: true, characterData: true, subtree: true });
    } catch (e) { /* ignore */ }
    update();
  };

  /* =====================================================
   * E6 + F1 · JSON 工具补丁：链式操作条 + AI 解释
   * 输入可解析为 JSON 时递归扫描字符串值（≤2000 节点 / 最多列 5 个），
   * 形如 JWT 的每个值生成一个跳转按钮；另常驻「→ 用 Base64 解码」。
   * AI 按钮默认隐藏，FUO_AI.available() 为 true 时才显示。
   * ===================================================== */
  PATCH.json = function (body) {
    var ta = body.querySelector('textarea.tf-area');
    if (!ta) return;

    var sec = h('section');
    sec.id = 'fuo-json-chain';
    sec.setAttribute('aria-label', '链式操作与 AI 解释');
    sec.style.cssText = 'grid-column:1 / -1'; /* ≥961px 分栏时整行占位；窄屏（flex）自动忽略 */
    var ttl = h('h3', null, '链式操作');
    ttl.style.cssText = 'margin:0 0 8px;font-size:13px;font-weight:700;color:var(--text-2);letter-spacing:0.02em';
    sec.appendChild(ttl);

    var links = h('div');
    links.id = 'fuo-json-links';
    links.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:4px';
    sec.appendChild(links);

    /* 常驻：把整段输入带到 Base64 工具 */
    var b64Btn = btn('→ 用 Base64 解码', function () {
      var raw = ta.value;
      if (!raw.trim()) { toast('请先输入 JSON 内容'); return; }
      window.FUO_TOOL_GO('base64', raw, '已带入 JSON 文本');
    });

    function findJwt(v, path, hits, budget) {
      if (budget.n > 2000 || hits.length >= 5) return;
      budget.n++;
      if (typeof v === 'string') {
        if (JWT_RE.test(v)) hits.push({ path: path || '$', val: v });
        return;
      }
      if (v && typeof v === 'object') {
        if (Object.prototype.toString.call(v) === '[object Array]') {
          for (var i = 0; i < v.length; i++) findJwt(v[i], path + '[' + i + ']', hits, budget);
        } else {
          var keys = Object.keys(v);
          for (var j = 0; j < keys.length; j++) {
            findJwt(v[keys[j]], path ? path + '.' + keys[j] : keys[j], hits, budget);
          }
        }
      }
    }

    function render(hits) {
      while (links.firstChild) links.removeChild(links.firstChild);
      for (var i = 0; i < hits.length; i++) {
        (function (hit) {
          links.appendChild(btn('发现 JWT（字段路径 ' + hit.path + '）→ 用 JWT 解码器检查', function () {
            window.FUO_TOOL_GO('jwt', hit.val, '已带入 JSON 中的 token');
          }));
        })(hits[i]);
      }
      links.appendChild(b64Btn);
    }

    function scan() {
      var hits = [];
      try {
        var obj = JSON.parse(ta.value);
        findJwt(obj, '', hits, { n: 0 });
      } catch (e) { hits = []; }
      render(hits);
    }

    var ai = makeAiArea({
      label: '用 AI 解释这段 JSON 的结构',
      task: '请解释下面这段 JSON 的结构与各字段含义：',
      build: function () {
        var raw = ta.value.trim();
        if (!raw) { toast('请先输入 JSON 内容'); return null; }
        return raw;
      },
    });
    sec.appendChild(ai.row);
    sec.appendChild(ai.out);
    sec.appendChild(ai.err);

    var io = body.querySelector('section.tc-io');
    if (io && io.parentNode === body) body.insertBefore(sec, io.nextSibling);
    else body.appendChild(sec);

    ta.addEventListener('input', debounce(scan, 120));
    scan();
  };

  /* =====================================================
   * E6 + F1 · 正则工具补丁：链式操作条 + accept 带入 + AI 解释
   * 正则输入是 label.tf 里的 input.tf-input（通用 accept 只会填
   * textarea，不适用本工具，故补 toolDef.accept）。AI 同 F1。
   * ===================================================== */
  PATCH.regex = function (body, toolDef) {
    function findPat(bd) {
      var labs = bd.querySelectorAll('label.tf');
      for (var i = 0; i < labs.length; i++) {
        var lab = labs[i].querySelector('span.tf-label');
        if (lab && String(lab.textContent || '').indexOf('正则') !== -1) {
          var inp = labs[i].querySelector('input');
          if (inp) return inp;
        }
      }
      return bd.querySelector('input.tf-input');
    }

    var patIn = findPat(body);
    var ta = body.querySelector('textarea.tf-area');

    /* 其它工具带正则过来时优先自动填入正则输入框 */
    if (toolDef && typeof toolDef === 'object') {
      toolDef.accept = function (bd, input) {
        var p = findPat(bd || body);
        if (!p) return;
        p.value = input == null ? '' : String(input);
        try { p.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* ignore */ }
      };
    }

    var sec = h('section');
    sec.id = 'fuo-regex-chain';
    sec.setAttribute('aria-label', '链式操作与 AI 解释');
    var ttl = h('h3', null, '链式操作');
    ttl.style.cssText = 'margin:0 0 8px;font-size:13px;font-weight:700;color:var(--text-2);letter-spacing:0.02em';
    sec.appendChild(ttl);

    var links = h('div');
    links.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:4px';
    sec.appendChild(links);

    links.appendChild(btn('→ 用正则解释器逐段拆解', function () {
      var p = patIn || findPat(body);
      var pat = p ? String(p.value || '').trim() : '';
      if (!pat) { toast('请先输入正则表达式'); return; }
      window.FUO_TOOL_GO('regex-explain', pat, '已带入正则表达式');
    }));

    /* 当前标志位（读 .rx-flags 中勾选的 g/i/m/s/u） */
    function readFlags() {
      var s = '';
      var boxes = body.querySelectorAll('.rx-flags input[type="checkbox"]');
      for (var i = 0; i < boxes.length; i++) {
        if (!boxes[i].checked) continue;
        var lab = boxes[i].parentNode;
        var sp = lab ? lab.querySelector('span') : null;
        var t = sp ? String(sp.textContent || '').trim() : '';
        var ch = t.charAt(t.length - 1);
        if (ch && 'gimsu'.indexOf(ch) !== -1 && s.indexOf(ch) === -1) s += ch;
      }
      return s || '(无)';
    }

    var ai = makeAiArea({
      label: '用 AI 解释这个正则',
      task: '请解释下面这个正则表达式的作用，并逐段拆解：',
      build: function () {
        var p = patIn || findPat(body);
        var pat = p ? String(p.value || '') : '';
        if (!pat.trim()) { toast('请先输入正则表达式'); return null; }
        var txt = ta ? String(ta.value || '').slice(0, 2000) : '';
        return '正则：' + pat + '\n标志：' + readFlags() + '\n测试文本：' + txt;
      },
    });
    sec.appendChild(ai.row);
    sec.appendChild(ai.out);
    sec.appendChild(ai.err);

    body.appendChild(sec);
  };
})();
