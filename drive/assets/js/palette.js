/* =====================================================
 * Fuo Tools · Ctrl/⌘+K 全局命令面板（全站 · D1 升级）
 *
 * 唤起：Ctrl/⌘+K、/（焦点不在输入框/文本域且面板未开时），
 *   或点击任意 [data-palette-trigger] 入口按钮（document 级事件委托，
 *   含 #pal-open）；工作台顶栏没有入口时自动注入 button.pal-trigger。
 * 数据源：
 *   · 页面（工作台 / 工具集 / 办公集 / 云笔记 / 回收站 / 收藏 / 设置 / 桌面版）
 *   · 24 款工具（TOOLS_META）+ 办公集 3 款（OFFICE_META）
 *   · 操作（新建笔记 / 切换主题 / 折叠侧栏[仅含侧栏页面]）
 *   · 笔记标题异步搜索（登录后可用，防抖 220ms）
 * 模糊搜索（D1）：查询按空白拆词，所有词都要命中才算匹配；
 *   单词命中强度：完全相等 > 前缀 > 连续子串（越靠前分越高）> 子序列；
 *   label 与 kw（含 slug）都参与打分，label 权重更高；
 *   组内置顶在前，其余按分数降序、同分保持原顺序。
 * 置顶（D1）：localStorage(fuo-pinned-tools)（slug 数组，最多 8 个）。
 *   空查询分组：置顶 → 最近使用 → 常用 → 页面 → 操作 → 全部工具（不截断）；
 *   有关键词时已置顶的排在同分组前面；图钉按钮 / Shift+↵ 切换。
 * 键盘：↑↓ 选择 · Enter 打开 · Shift+↵ 置顶 · Esc 关闭
 * 预览模式（?preview=1）：工具/页面可跳（自动带 preview=1），
 *   笔记搜索与写操作以 toast 提示代替。
 * 新增样式（图钉 / 顶栏触发按钮）通过 <style id="fuo-palette-css">
 *   注入（与 drive/assets/css/palette.css 的追加段保持一致，
 *   便于主控日后并入 style.css）。
 * ===================================================== */
(function () {
  'use strict';

  /* 去重：本脚本用 __FUO_PALETTE_LOADED__ 自防（防止被注入两份）；
   * 同时置位 __FUO_PALETTE__ 兼容 sidebar.js 的「已注入」标记。 */
  if (window.__FUO_PALETTE_LOADED__) return;
  window.__FUO_PALETTE_LOADED__ = true;
  window.__FUO_PALETTE__ = true;

  var CFG = window.FUO_CONFIG;
  var PATHS = window.FUO_PATHS || {};
  var PREVIEW = !!(window.FUO_PREVIEW || window.location.search.indexOf('preview=1') !== -1); // v0.9.4：读全局记忆，整站漫游

  var IS_MAC = /Mac|iPhone|iPad/i.test(navigator.platform || '');
  var KBD_TEXT = IS_MAC ? '\u2318K' : 'Ctrl K'; // ⌘K / Ctrl K（与 tool-page.js 的 IS_MAC 判断同款）

  /* 工具元数据（与 tool-page.js 注册表保持一致；独立携带避免加载顺序依赖） */
  var TOOLS_META = [
    { slug: 'json',      name: 'JSON 格式化', kw: 'json format 校验 压缩' },
    { slug: 'color',     name: '颜色工具',    kw: 'color hex rgb hsl 取色' },
    { slug: 'password',  name: '密码生成器',  kw: 'password 随机 强度' },
    { slug: 'textstats', name: '文本统计',    kw: 'text 字数 词数 阅读' },
    { slug: 'timestamp', name: '时间戳转换',  kw: 'timestamp unix 日期' },
    { slug: 'base64',    name: 'Base64 编解码', kw: 'base64 编码 解码' },
    { slug: 'uuid',      name: 'UUID 生成器', kw: 'uuid v4 随机 id' },
    { slug: 'diff',      name: '文本 Diff',   kw: 'diff 对比 比较' },
    { slug: 'regex',     name: '正则测试器',  kw: 'regex regexp 正则 匹配 替换' },
    { slug: 'qrcode',    name: '二维码生成',  kw: 'qrcode 二维码 qr' },
    { slug: 'hash',      name: '哈希计算',    kw: 'hash sha256 sha1 摘要 文件' },
    { slug: 'url',       name: 'URL 编解码',  kw: 'url encode decode 链接 参数' },
    { slug: 'imgcom',    name: '图片压缩',    kw: 'image 图片 压缩 webp jpeg' },
    { slug: 'jwt',       name: 'JWT 解码器',  kw: 'jwt token 令牌 过期 exp' },
    { slug: 'radix',     name: '进制转换',    kw: 'radix 进制 二进制 十六进制 bigint' },
    { slug: 'lorem',     name: 'Lorem 占位文本', kw: 'lorem 占位 假文 placeholder' },
    /* D1 新增 8 款（页面由同事创建，此处补元数据） */
    { slug: 'cors',          name: 'CORS 预检模拟器', kw: 'cors 跨域 预检 allow-origin 同源' },
    { slug: 'tokens',        name: 'Token 估算与上下文预算', kw: 'token 估算 上下文 预算 context 窗口 费用' },
    { slug: 'regex-explain', name: '正则解释器', kw: 'regex 正则 解释 拆解 说明 regexp' },
    { slug: 'docker',        name: 'Docker 配置生成器', kw: 'docker 容器 dockerfile compose 镜像 run' },
    { slug: 'mdtable',       name: 'Markdown 表格生成器', kw: 'markdown 表格 table csv tsv md' },
    { slug: 'minify',        name: 'CSS / JS 压缩与美化', kw: 'css js 压缩 美化 格式化 minify beautify' },
    { slug: 'mock',          name: 'API Mock 生成器', kw: 'mock api 假数据 模拟 接口 fake' },
    { slug: 'naming',        name: '命名生成器', kw: '命名 变量名 函数名 name camel snake 翻译' },
  ];

  /* v0.8：办公集工具（drive/office/） */
  var OFFICE_META = [
    { slug: 'todo',     name: '待办清单', kw: 'todo 待办 任务 清单 事项' },
    { slug: 'habit',    name: '习惯打卡', kw: 'habit 习惯 打卡 热力图 坚持' },
    { slug: 'pomodoro', name: '番茄钟',   kw: 'pomodoro 番茄 专注 计时 25' },
  ];

  /* slug 索引（工具 + 办公）：置顶 / 最近使用 / 常用 分组共用 */
  var SLUG_INDEX = {};
  TOOLS_META.forEach(function (t) { SLUG_INDEX[t.slug] = { kind: 'tool', slug: t.slug, name: t.name }; });
  OFFICE_META.forEach(function (t) { SLUG_INDEX[t.slug] = { kind: 'office', slug: t.slug, name: t.name }; });

  var PAGES = [
    { label: '工作台', hint: 'drive',   url: PATHS.DRIVE,        kw: 'home 仪表盘 欢迎回来', previewable: true },
    { label: '工具集', hint: 'tools',   url: PATHS.TOOL_CLUSTER, kw: 'tools 全部工具 目录', previewable: true },
    { label: '办公集', hint: 'office',  url: PATHS.OFFICE,       kw: 'office 办公 待办 习惯 番茄', previewable: true },
    { label: '云笔记', hint: 'notes',   url: PATHS.NOTES,        kw: 'notes 笔记 markdown 编辑', previewable: true },
    { label: '回收站', hint: 'recycle', url: PATHS.RECYCLE,      kw: 'recycle 回收站 恢复 删除 bin', previewable: true },
    { label: '收藏',   hint: 'favorites', url: PATHS.FAVORITES,  kw: 'favorites star 收藏夹', previewable: false },
    { label: '设置',   hint: 'settings',  url: PATHS.SETTINGS,   kw: 'settings 设置 密码 开关 主题色', previewable: false },
    // v0.9：桌面版下载页（AI 管理大师引导；v1.0.0 由 /fuotool/ 更名 /aimanager/）
    { label: 'Fuo Tool 桌面版', hint: 'aimanager', url: PATHS.AIMANAGER,
      kw: 'aimanager fuotool desktop 桌面 下载 exe AI管理大师 扫描 智能体', previewable: false },
  ];

  var SEARCH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="m16 16 4.5 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var PIN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M12 12.76V19.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  /* ---------- 工具函数 ---------- */
  function withPreview(url) {
    if (!PREVIEW || !url) return url;
    return url + (url.indexOf('?') === -1 ? '?' : '&') + 'preview=1';
  }
  function toolUrl(slug) {
    var base = window.FUO_TOOL_URL
      ? window.FUO_TOOL_URL(slug)
      : (PATHS.TOOL_CLUSTER || '') + slug + '/';
    return withPreview(base);
  }
  function officeUrl(slug) {
    var base = window.FUO_OFFICE_URL
      ? window.FUO_OFFICE_URL(slug)
      : (PATHS.OFFICE || '') + slug + '/';
    return withPreview(base);
  }
  function notesUrl(extra) {
    var base = PATHS.NOTES || '';
    if (!extra) return withPreview(base);
    return base + (base.indexOf('?') === -1 ? '?' : '&') + extra;
  }
  function makeGo(meta) { // 按类别生成跳转（工具 / 办公）
    return function () { go(meta.kind === 'office' ? officeUrl(meta.slug) : toolUrl(meta.slug)); };
  }

  /* ---------- 置顶（localStorage fuo-pinned-tools：slug 数组，最多 8 个） ---------- */
  var PIN_KEY = 'fuo-pinned-tools';
  var PIN_MAX = 8;
  function getPins() {
    try {
      var v = JSON.parse(localStorage.getItem(PIN_KEY) || '[]');
      return Array.isArray(v) ? v.filter(function (s) { return typeof s === 'string' && SLUG_INDEX[s]; }) : [];
    } catch (e) { return []; }
  }
  function isPinned(slug) { return getPins().indexOf(slug) !== -1; }
  function togglePin(slug) { // 返回切换后的状态；新置顶的排最前，超限淘汰最早的
    var pins = getPins();
    var i = pins.indexOf(slug);
    if (i === -1) { pins.unshift(slug); setPins(pins); return true; }
    pins.splice(i, 1); setPins(pins); return false;
  }
  function setPins(arr) {
    try { localStorage.setItem(PIN_KEY, JSON.stringify(arr.slice(0, PIN_MAX))); } catch (e) { /* ignore */ }
  }
  function getHeat() {
    try {
      var hm = JSON.parse(localStorage.getItem('fuo-tool-heat') || '{}');
      return hm && typeof hm === 'object' ? hm : {};
    } catch (e) { return {}; }
  }

  /* ---------- 模糊搜索评分（D1） ----------
   * 查询按空白拆词；每个词都要命中（label 或 kw 任一）才算匹配。
   * 单词命中强度：完全相等(1000) > 前缀(700) > 连续子串(500-位置惩罚)
   * > 子序列(150)；label 得分 ×3，kw 得分 ×1（kw 拼接 slug 后参与）。 */
  function isSubseq(word, text) { // 字符按顺序出现即可（如 dckr → docker）
    var i = 0, j = 0;
    while (i < word.length && j < text.length) {
      if (word.charCodeAt(i) === text.charCodeAt(j)) i++;
      j++;
    }
    return i === word.length;
  }
  function wordScore(word, text) {
    if (!word) return 0;
    if (text === word) return 1000;
    var idx = text.indexOf(word);
    if (idx === 0) return 700;                       // 前缀
    if (idx > 0) return 500 - Math.min(idx, 30) * 8; // 连续子串：越靠前分越高
    if (isSubseq(word, text)) return 150;            // 子序列
    return 0;
  }
  function scoreEntry(words, label, kw) { // 任一词未命中 → -1
    var total = 0;
    for (var i = 0; i < words.length; i++) {
      var ls = wordScore(words[i], label);
      var ks = wordScore(words[i], kw);
      if (!ls && !ks) return -1;
      total += ls * 3 + ks;
    }
    return total;
  }
  function splitWords(q) {
    var raw = String(q || '').trim().toLowerCase().split(/\s+/);
    var out = [];
    for (var i = 0; i < raw.length; i++) if (raw[i]) out.push(raw[i]);
    return out;
  }
  /* 组内排序：已置顶在前 → 分数降序 → 同分保持原顺序（_i 兜底） */
  function rankScored(res) {
    res.sort(function (a, b) {
      var pa = a.pin ? 0 : 1, pb = b.pin ? 0 : 1;
      if (pa !== pb) return pa - pb;
      if (b.score !== a.score) return b.score - a.score;
      return a._i - b._i;
    });
    return res;
  }

  /* ---------- DOM（首次打开时才构建） ---------- */
  var root = null, input = null, listEl = null, footEl = null;
  var items = [];        // 当前可选项 [{group,label,hint,icon,run,slug}]
  var activeIdx = -1;

  function build() {
    if (root) return;
    root = document.createElement('div');
    root.className = 'pal';
    root.id = 'fuo-palette';
    root.hidden = true;
    root.innerHTML =
      '<div class="pal-mask" data-pal-close></div>' +
      '<div class="pal-panel" role="dialog" aria-modal="true" aria-label="全局搜索">' +
        '<div class="pal-input-row">' +
          SEARCH_SVG +
          '<input id="pal-q" type="text" placeholder="搜索工具、页面或操作…" autocomplete="off" spellcheck="false" aria-label="搜索" />' +
          '<kbd class="mono">ESC</kbd>' +
        '</div>' +
        '<div class="pal-list" id="pal-list" role="listbox" aria-label="结果"></div>' +
        '<div class="pal-foot mono">' +
          '<span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>' +
          '<span><kbd>↵</kbd> 打开</span>' +
          '<span><kbd>Shift</kbd>+<kbd>↵</kbd> 置顶</span>' +
          '<span class="pal-foot-brand">FUO PALETTE</span>' +
        '</div>' +
      '</div>';
    document.body.appendChild(root);
    input = root.querySelector('#pal-q');
    listEl = root.querySelector('#pal-list');

    input.addEventListener('input', function () { onQuery(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) togglePinItem(items[activeIdx]); // Shift+↵：置顶/取消置顶
        else runActive();
      }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    root.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-pal-close]')) { close(); return; }
      var pin = e.target.closest && e.target.closest('.pal-item-pin');
      if (pin) { // 图钉：只切换置顶，不触发跳转
        var pi = parseInt(pin.getAttribute('data-pal-pin'), 10);
        togglePinItem(items[pi]);
        return;
      }
      var item = e.target.closest && e.target.closest('[data-pal-idx]');
      if (item) {
        activeIdx = parseInt(item.getAttribute('data-pal-idx'), 10);
        runActive();
      }
    });
    listEl.addEventListener('mousemove', function (e) {
      var item = e.target.closest && e.target.closest('[data-pal-idx]');
      if (item) {
        var idx = parseInt(item.getAttribute('data-pal-idx'), 10);
        if (idx !== activeIdx) { setActive(idx); }
      }
    });
  }

  /* ---------- 开 / 关 ---------- */
  function open() {
    build();
    root.hidden = false;
    document.body.style.overflow = 'hidden';
    input.value = '';
    onQuery('');
    setTimeout(function () { input.focus(); }, 30);
  }
  function close() {
    if (!root) return;
    root.hidden = true;
    document.body.style.overflow = '';
    noteAbort(); // 取消在途笔记搜索
  }
  function isOpen() { return !!root && !root.hidden; }

  /* ---------- 渲染 ---------- */
  function iconSvg(kind) {
    var inner = '';
    if (kind === 'page') {
      inner = '<rect x="4" y="4" width="7" height="7" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><rect x="13" y="4" width="7" height="7" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><rect x="4" y="13" width="7" height="7" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><rect x="13" y="13" width="7" height="7" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/>';
    } else if (kind === 'tool') {
      inner = '<path d="M14.7 6.3a4.5 4.5 0 0 0-6.09 5.9L3 17.8V21h3.2l5.6-5.61a4.5 4.5 0 0 0 5.9-6.09l-2.8 2.8-2.11-.7-.7-2.11 2.61-2.99Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>';
    } else if (kind === 'note') {
      inner = '<path d="M6 4h9l4 4v12a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V5.5A1.5 1.5 0 0 1 6.5 4H6Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/><path d="M14.5 4v4.5H19M8.5 13h7M8.5 16.5h4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>';
    } else if (kind === 'act') {
      inner = '<path d="M13.5 4.5 19 10l-5.5 5.5M19 10H8.5A5.5 5.5 0 0 0 3 15.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
    } else if (kind === 'recent') {
      inner = '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 7.5V12l3 2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
    }
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>';
  }

  function pushItem(arr, group, label, hint, iconKind, run, slug) {
    arr.push({ group: group, label: label, hint: hint, icon: iconSvg(iconKind), run: run, slug: slug || '' });
  }

  function go(url) { window.location.href = url; }
  function toast(text) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2200);
  }

  /* ---------- 操作（页面适配） ---------- */
  function actNewNote() {
    if (PREVIEW) { toast('预览模式：登录后即可创建笔记'); return; }
    go(notesUrl('note=new'));
  }
  function actTheme() { // 优先主题模块的圆形扩散切换，否则点页面上的切换按钮（如首页）
    if (window.FUO_THEME && typeof window.FUO_THEME.toggle === 'function') {
      window.FUO_THEME.toggle(window.innerWidth / 2, 90);
      return;
    }
    var b = document.querySelector('[data-theme-toggle]');
    if (b) b.click(); else toast('当前页面没有主题切换按钮');
  }
  function actSidebar() {
    var b = document.querySelector('.side-collapse');
    if (b) b.click(); else toast('当前页面没有可折叠的侧栏');
  }
  function hasSidebar() { // 仅含侧栏的页面才提供「折叠/展开侧栏」
    return !!(document.querySelector('.side-collapse') || document.getElementById('sidebar'));
  }

  function relativeTime(at) {
    var diff = Date.now() - (at || 0);
    if (diff < 3600000) return '刚刚';
    if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
    return Math.floor(diff / 86400000) + ' 天前';
  }

  function collectStatic(q) {
    var out = [];
    var words = splitWords(q);

    /* ===== 空查询：置顶 → 最近使用 → 常用 → 页面 → 操作 → 全部工具 ===== */
    if (!words.length) {
      var heat = getHeat();
      var pins = getPins();

      /* 置顶 */
      pins.forEach(function (slug) {
        var m = SLUG_INDEX[slug];
        if (m) pushItem(out, '置顶', m.name, m.kind === 'office' ? 'office' : m.slug, 'tool', makeGo(m), m.slug);
      });

      /* 最近使用（排除已置顶，最多 5） */
      var recent = [];
      try {
        var r = JSON.parse(localStorage.getItem('fuo-recent-tools') || '[]');
        if (Array.isArray(r)) recent = r;
      } catch (e) { /* ignore */ }
      var seen = {}, shown = 0;
      recent.forEach(function (rec) {
        if (shown >= 5) return;
        var m = SLUG_INDEX[rec && rec.id];
        if (!m || pins.indexOf(m.slug) !== -1 || seen[m.slug]) return;
        seen[m.slug] = true;
        shown++;
        pushItem(out, '最近使用', m.name, relativeTime(rec.at) + (heat[m.slug] ? ' ×' + heat[m.slug] : ''), 'recent', makeGo(m), m.slug);
      });

      /* 常用：使用热度前 4，且不在置顶/最近使用里 */
      var hot = [];
      TOOLS_META.forEach(function (t) {
        var c = Number(heat[t.slug]) || 0;
        if (c > 0 && pins.indexOf(t.slug) === -1 && !seen[t.slug]) hot.push({ t: t, c: c });
      });
      hot.sort(function (a, b) { return b.c - a.c; });
      hot.slice(0, 4).forEach(function (h) {
        pushItem(out, '常用', h.t.name, '× ' + h.c, 'tool', makeGo(SLUG_INDEX[h.t.slug]), h.t.slug);
      });

      /* 页面 */
      PAGES.forEach(function (p) {
        pushItem(out, '页面', p.label, p.hint, 'page', function () {
          if (PREVIEW && !p.previewable) { toast('预览模式：登录后可用「' + p.label + '」'); return; }
          go(withPreview(p.url));
        });
      });

      /* 操作 */
      pushItem(out, '操作', '新建笔记', 'notes', 'act', actNewNote);
      pushItem(out, '操作', '切换主题（亮 / 暗）', 'theme', 'act', actTheme);
      if (hasSidebar()) pushItem(out, '操作', '折叠 / 展开侧栏', 'sidebar', 'act', actSidebar);

      /* 全部工具（完整目录，列表可滚动，不截断） */
      TOOLS_META.forEach(function (t) {
        pushItem(out, '全部工具', t.name, t.slug, 'tool', makeGo(SLUG_INDEX[t.slug]), t.slug);
      });
      return out;
    }

    /* ===== 有关键词：页面 → 工具 → 办公 → 操作（组内：置顶在前，分数降序） ===== */
    var pageEntries = [];
    PAGES.forEach(function (p) {
      pageEntries.push({ p: p, pin: false, label: p.label.toLowerCase(), kw: (p.kw || '').toLowerCase() });
    });
    rankScored(matchEntries(words, pageEntries)).forEach(function (r) {
      var p = r.e.p;
      pushItem(out, '页面', p.label, p.hint, 'page', function () {
        if (PREVIEW && !p.previewable) { toast('预览模式：登录后可用「' + p.label + '」'); return; }
        go(withPreview(p.url));
      });
    });

    var toolEntries = [];
    TOOLS_META.forEach(function (t) {
      toolEntries.push({ t: t, pin: isPinned(t.slug), label: t.name.toLowerCase(), kw: (t.kw + ' ' + t.slug).toLowerCase() });
    });
    rankScored(matchEntries(words, toolEntries)).forEach(function (r) {
      var t = r.e.t;
      pushItem(out, '工具', t.name, t.slug, 'tool', makeGo(SLUG_INDEX[t.slug]), t.slug);
    });

    var officeEntries = [];
    OFFICE_META.forEach(function (t) {
      officeEntries.push({ t: t, pin: isPinned(t.slug), label: t.name.toLowerCase(), kw: (t.kw + ' ' + t.slug).toLowerCase() });
    });
    rankScored(matchEntries(words, officeEntries)).forEach(function (r) {
      var t = r.e.t;
      pushItem(out, '办公', t.name, t.slug, 'act', makeGo(SLUG_INDEX[t.slug]), t.slug);
    });

    var actEntries = [
      { name: '新建笔记', hint: 'notes', run: actNewNote, pin: false, label: '新建笔记', kw: 'new note 创建 笔记' },
      { name: '切换主题（亮 / 暗）', hint: 'theme', run: actTheme, pin: false, label: '切换主题', kw: 'theme dark light 主题' },
    ];
    if (hasSidebar()) {
      actEntries.push({ name: '折叠 / 展开侧栏', hint: 'sidebar', run: actSidebar, pin: false, label: '折叠侧栏', kw: 'sidebar mini 侧栏 展开' });
    }
    rankScored(matchEntries(words, actEntries)).forEach(function (r) {
      pushItem(out, '操作', r.e.name, r.e.hint, 'act', r.e.run);
    });

    return out.slice(0, 14);
  }

  /* entries: [{label, kw, pin, ...}] → 匹配且带分的列表（保持原顺序） */
  function matchEntries(words, entries) {
    var res = [];
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      var s = scoreEntry(words, e.label, e.kw);
      if (s < 0) continue;
      res.push({ _i: i, score: s, pin: !!e.pin, e: e });
    }
    return res;
  }

  function render(rows, noteRows) {
    items = [];
    listEl.innerHTML = '';
    var all = rows.concat(noteRows || []);

    if (!all.length) {
      var empty = document.createElement('div');
      empty.className = 'pal-empty mono';
      empty.textContent = '// 没有匹配的结果';
      listEl.appendChild(empty);
      return;
    }

    var lastGroup = null;
    all.forEach(function (it) {
      var idx = items.length;
      items.push(it);
      if (it.group !== lastGroup) {
        lastGroup = it.group;
        var g = document.createElement('div');
        g.className = 'pal-group mono';
        g.textContent = it.group;
        listEl.appendChild(g);
      }
      var pinned = !!(it.slug && isPinned(it.slug));
      var row = document.createElement('div');
      row.className = pinned ? 'pal-item is-pinned' : 'pal-item';
      row.setAttribute('data-pal-idx', String(idx));
      row.setAttribute('role', 'option');
      var pinBtn = '';
      if (it.slug && SLUG_INDEX[it.slug]) { // 工具/办公条目带图钉按钮
        var pinLabel = pinned ? '取消置顶' : '置顶';
        pinBtn = '<button class="pal-item-pin" type="button" data-pal-pin="' + idx +
          '" aria-label="' + pinLabel + '" title="' + pinLabel + '">' + PIN_SVG + '</button>';
      }
      row.innerHTML = '<i class="pal-ic" aria-hidden="true">' + it.icon + '</i>' +
        '<span class="pal-label">' + escapeHtml(it.label) + '</span>' +
        '<span class="pal-hint mono">' + escapeHtml(it.hint || '') + '</span>' + pinBtn;
      listEl.appendChild(row);
    });
    setActive(all.length ? 0 : -1);
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function setActive(idx) {
    activeIdx = idx;
    var rows = listEl.querySelectorAll('.pal-item');
    for (var i = 0; i < rows.length; i++) rows[i].classList.remove('is-active');
    var el = listEl.querySelector('.pal-item[data-pal-idx="' + idx + '"]');
    if (el) {
      el.classList.add('is-active');
      if (el.scrollIntoView) {
        try { el.scrollIntoView({ block: 'nearest' }); } catch (e) { /* 旧浏览器 */ }
      }
    }
  }
  function move(dir) {
    if (!items.length) return;
    var next = activeIdx + dir;
    if (next < 0) next = items.length - 1;
    if (next >= items.length) next = 0;
    setActive(next);
  }
  function runActive() {
    var it = items[activeIdx];
    if (!it) return;
    close();
    try { it.run(); } catch (e) { /* ignore */ }
  }

  /* ---------- 置顶交互：切换后立即重渲染，保持焦点 / 查询 / 活动条目 ---------- */
  function itemKey(it) {
    if (!it) return null;
    return it.slug ? 'slug:' + it.slug : it.group + '|' + it.label;
  }
  function togglePinItem(it) {
    if (!it || !it.slug || !SLUG_INDEX[it.slug]) return;
    var name = SLUG_INDEX[it.slug].name;
    var nowPinned = togglePin(it.slug);
    toast(nowPinned ? '已置顶：' + name : '已取消置顶：' + name);
    var key = itemKey(items[activeIdx]);
    onQuery(input ? input.value : ''); // 按当前查询重渲染
    if (key) {
      for (var i = 0; i < items.length; i++) {
        if (itemKey(items[i]) === key) { setActive(i); break; }
      }
    }
    if (input) { try { input.focus(); } catch (e) { /* ignore */ } }
  }

  /* ---------- 笔记异步搜索（登录后） ---------- */
  var sb = null;
  var sessionState = 'unknown'; // unknown | yes | no
  var binColOk = null;          // deleted_at 列是否可用（null=未探测）
  var noteTimer = null;
  var noteSeq = 0;

  function noteClient() {
    if (sb) return sb;
    if (window.supabase && CFG && CFG.SUPABASE_URL) {
      try { sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY); } catch (e) { /* ignore */ }
    }
    return sb;
  }
  function noteAbort() {
    if (noteTimer) { clearTimeout(noteTimer); noteTimer = null; }
    noteSeq++;
  }

  function searchNotes(q, cb) {
    var c = noteClient();
    if (!c) return;
    if (sessionState === 'no') return cb([]);
    if (sessionState === 'unknown') {
      c.auth.getSession().then(function (_a) {
        var s = _a.data && _a.data.session;
        sessionState = s ? 'yes' : 'no';
        if (s) doSearch(c, s.user, q, cb);
        else cb([]);
      });
      return;
    }
    doSearch(c, null, q, cb);
  }

  function doSearch(c, user, q, cb) {
    var seq = ++noteSeq;
    var like = '%' + q.replace(/[%_"]/g, '') + '%';
    var ql = q.toLowerCase();
    // PostgREST or() 语法：值用双引号包裹，避免查询词里的逗号破坏解析
    var orCond = 'title.ilike."' + like + '",content.ilike."' + like + '"';

    function buildReq(cols) {
      return c.from('notes').select(cols).limit(6);
    }
    function baseReq(cols) {
      var req = buildReq(cols).or(orCond);
      if (binColOk !== false) req = req.is('deleted_at', null);
      return req;
    }

    baseReq('id,title,content')
      .then(function (_a) {
        if (seq !== noteSeq) return; // 已被更新的输入取代
        var err = _a.error;
        if (err && (err.code === 'PGRST204' || err.code === '42703' || /could not find the column|does not exist/i.test(err.message || '')) && binColOk !== false) {
          // 旧表没有 deleted_at 列：标记后不带该过滤重查
          binColOk = false;
          buildReq('id,title,content').or(orCond)
            .then(function (_b) {
              if (seq !== noteSeq) return;
              cb((_b.error || !_b.data) ? [] : _b.data);
            });
          return;
        }
        if (binColOk === null && !err) binColOk = true;
        if (err || !_a.data) return cb([]);

        // v0.8：全文搜索 —— 标题命中优先，内容命中带上下文片段
        var rows = _a.data;
        rows.forEach(function (n) {
          var t = (n.title || '').toLowerCase();
          var body = (n.content || '');
          var bl = body.toLowerCase();
          var idx = bl.indexOf(ql);
          if (idx === -1) {
            n._snippet = (t.indexOf(ql) !== -1 && body) ? body.replace(/\s+/g, ' ').slice(0, 42) : '';
          } else {
            var start = Math.max(0, idx - 14);
            var frag = body.slice(start, idx + ql.length + 28).replace(/\s+/g, ' ');
            n._snippet = (start > 0 ? '…' : '') + frag + '…';
          }
        });
        // 标题命中的排前面
        rows.sort(function (a, b) {
          var at = (a.title || '').toLowerCase().indexOf(ql) !== -1 ? 0 : 1;
          var bt = (b.title || '').toLowerCase().indexOf(ql) !== -1 ? 0 : 1;
          return at - bt;
        });
        cb(rows.slice(0, 6));
      });
  }

  /* ---------- 查询入口 ---------- */
  function onQuery(q) {
    var rows = collectStatic(q);
    var ql = q.trim().toLowerCase();

    if (!ql || PREVIEW || ql.length < 1 || sessionState === 'no') {
      render(rows, []);
      return;
    }
    // 先渲染静态结果，再异步补笔记
    render(rows, []);
    noteAbort();
    noteTimer = setTimeout(function () {
      searchNotes(ql, function (notes) {
        if (!notes || !notes.length || !isOpen()) return;
        var noteRows = [];
        notes.forEach(function (n) {
          pushItem(noteRows, '笔记', n.title || '未命名笔记', n._snippet || 'note', 'note', function () {
            go(notesUrl('note=' + encodeURIComponent(n.id)));
          });
        });
        // 与当前静态结果合并重新渲染
        var merged = collectStatic(input ? input.value : q);
        render(merged.slice(0, 8), noteRows);
      });
    }, 220);
  }

  /* ---------- 新增样式注入（style.css 未并入前，工作台页面靠这段补齐） ---------- */
  /* 与 drive/assets/css/palette.css 的「D1 追加」段保持一致 */
  var EXTRA_CSS = [
    '/* D1 命令面板：置顶图钉 + 顶栏触发按钮（与 palette.css 追加段一致） */',
    '.pal-item-pin{flex:none;width:26px;height:26px;min-width:26px;min-height:26px;border:none;background:transparent;color:var(--faint);border-radius:8px;display:grid;place-items:center;cursor:pointer;opacity:0;pointer-events:none;transition:color .12s var(--ease),background .12s var(--ease),opacity .12s var(--ease);}',
    '.pal-item .pal-item-pin svg{width:14px;height:14px;}',
    '.pal-item:hover .pal-item-pin,.pal-item.is-active .pal-item-pin,.pal-item.is-pinned .pal-item-pin{opacity:1;pointer-events:auto;}',
    '.pal-item-pin:hover{color:var(--accent-bright);background:var(--hover-soft);}',
    '.pal-item.is-pinned .pal-item-pin{color:var(--warn);}',
    '@media (hover:none){.pal-item-pin{opacity:1;pointer-events:auto;}}',
    '.pal-trigger,.nav-pal-trigger{flex:none;width:auto;height:38px;min-width:38px;padding:0 12px;border-radius:12px;border:1px solid var(--border);background:transparent;color:var(--muted);display:inline-flex;align-items:center;cursor:pointer;font:inherit;font-size:var(--fs-3);font-weight:500;line-height:1;transition:background .12s var(--ease),color .12s var(--ease),border-color .12s var(--ease);}',
    '.pal-trigger:hover,.nav-pal-trigger:hover{color:var(--text);border-color:var(--border-2);background:var(--hover-soft);}',
    '.pal-trigger svg,.nav-pal-trigger svg{width:16px;height:16px;flex:none;margin-right:8px;}',
    '.pal-trigger kbd,.nav-pal-trigger kbd{font-family:var(--mono);font-size:11px;opacity:.6;margin-left:8px;border:1px solid currentColor;border-radius:6px;padding:1px 5px;}',
    '@media (max-width:560px){.pal-trigger,.nav-pal-trigger{width:38px;min-width:44px;min-height:44px;padding:0;justify-content:center;}.pal-trigger span,.nav-pal-trigger span,.pal-trigger kbd,.nav-pal-trigger kbd{display:none;}.pal-trigger svg,.nav-pal-trigger svg{margin-right:0;}}'
  ].join('\n');

  function injectExtraCss() {
    if (document.getElementById('fuo-palette-css')) return;
    var st = document.createElement('style');
    st.id = 'fuo-palette-css';
    st.textContent = EXTRA_CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  /* ---------- 全局快捷键 ---------- */
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      if (isOpen()) close(); else open();
    } else if (e.key === 'Escape' && isOpen()) {
      close();
    } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isOpen()) {
      // 「/」呼出：焦点在输入框/文本域/可编辑区时不拦截，避免影响输入
      var el = document.activeElement;
      var tag = el ? String(el.tagName || '').toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (el && el.isContentEditable)) return;
      e.preventDefault();
      open();
    }
  });

  /* ---------- 顶栏 / 导航入口按钮 ---------- */
  /* document 级事件委托：任意 [data-palette-trigger]（含 #pal-open）点击即打开 */
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-palette-trigger], #pal-open') : null;
    if (t) { e.preventDefault(); open(); }
  });

  /* 把入口按钮里的 kbd 按平台改写为 ⌘K / Ctrl K */
  function rewriteTriggerKbd() {
    var kbds = document.querySelectorAll('[data-palette-trigger] kbd, .pal-trigger kbd, .nav-pal-trigger kbd');
    for (var i = 0; i < kbds.length; i++) kbds[i].textContent = KBD_TEXT;
  }

  function initTrigger() {
    if (!document.querySelector('[data-palette-trigger], #pal-open')) {
      /* 页面没有入口按钮：工作台顶栏（.topbar-actions）最前面注入一个 */
      var box = document.querySelector('.topbar-actions');
      if (box) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pal-trigger';
        btn.setAttribute('data-palette-trigger', '');
        btn.title = '搜索（Ctrl/⌘ + K）';
        btn.setAttribute('aria-label', '打开命令面板');
        btn.innerHTML = SEARCH_SVG + '<span>搜索</span><kbd class="mono">' + KBD_TEXT + '</kbd>';
        box.insertBefore(btn, box.firstChild);
      }
    }
    rewriteTriggerKbd();
  }

  /* ---------- 启动 ---------- */
  injectExtraCss();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTrigger);
  } else {
    initTrigger();
  }
})();
