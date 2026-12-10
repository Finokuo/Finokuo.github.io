/* =====================================================
 * Fuo Tools · .gitignore 生成器（slug: gitignore）
 * 勾选技术栈 / 编辑器 / 操作系统模板 → 合并、规则去重、
 * 追加自定义规则 → 复制或下载 .gitignore。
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
      var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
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

  /* =====================================================
   * 模板库
   * 每个模板：{ id, name, group, rules: string[] }
   * 只存规则，组标题由工具统一生成，保证去重后结构干净。
   * ===================================================== */
  var GROUPS = ['语言与框架', '编辑器与 IDE', '操作系统', '通用'];

  var TEMPLATES = [
    /* ---------- 语言与框架 ---------- */
    { id: 'node', name: 'Node.js', group: '语言与框架', rules: [
      'node_modules/', 'npm-debug.log*', 'yarn-debug.log*', 'yarn-error.log*', 'pnpm-debug.log*',
      '.npm/', '.yarn/cache/', '.yarn/unplugged/', '.yarn/install-state.gz', '.pnp.*',
      '.nyc_output/', 'coverage/', '*.tsbuildinfo', '.eslintcache'
    ] },
    { id: 'python', name: 'Python', group: '语言与框架', rules: [
      '__pycache__/', '*.py[cod]', '*$py.class', '*.so', '.Python', '*.egg-info/', '.eggs/',
      'venv/', '.venv/', 'ENV/', 'env/', '.pytest_cache/', '.mypy_cache/', '.ruff_cache/',
      '.tox/', '.coverage', '.coverage.*', 'htmlcov/', '.ipynb_checkpoints/'
    ] },
    { id: 'java', name: 'Java', group: '语言与框架', rules: [
      '*.class', '*.jar', '*.war', '*.ear', 'target/', '.gradle/', 'build/', 'out/',
      '.idea/', '*.iml', '*.ipr', '*.iws', '.classpath', '.project', '.settings/'
    ] },
    { id: 'go', name: 'Go', group: '语言与框架', rules: [
      '*.exe', '*.exe~', '*.dll', '*.so', '*.dylib', '*.test', '*.out', 'vendor/', 'bin/'
    ] },
    { id: 'rust', name: 'Rust', group: '语言与框架', rules: [
      'target/', '**/*.rs.bk', '*.pdb', 'Cargo.lock'
    ] },
    { id: 'php', name: 'PHP', group: '语言与框架', rules: [
      '/vendor/', 'composer.phar', '.phpunit.result.cache', '.php-cs-fixer.cache', '.phpstan.cache'
    ] },
    { id: 'ruby', name: 'Ruby', group: '语言与框架', rules: [
      '*.gem', '*.rbc', '/.config', '/coverage/', '/pkg/', '/spec/reports/', '/tmp/',
      '.bundle/', 'vendor/bundle/', 'Gemfile.lock'
    ] },
    { id: 'cpp', name: 'C / C++', group: '语言与框架', rules: [
      '*.o', '*.obj', '*.exe', '*.out', '*.app', '*.a', '*.lib', '*.so', '*.dll', '*.dylib',
      'build/', 'cmake-build-*/', 'CMakeFiles/', 'CMakeCache.txt', 'compile_commands.json'
    ] },
    { id: 'dotnet', name: '.NET / C#', group: '语言与框架', rules: [
      '[Bb]in/', '[Oo]bj/', '*.user', '*.suo', '*.userprefs', '.vs/', 'project.lock.json',
      '*.nupkg', 'TestResults/'
    ] },
    { id: 'frontend', name: '前端构建产物', group: '语言与框架', rules: [
      'dist/', 'build/', '.next/', '.nuxt/', '.svelte-kit/', '.output/', '.vite/',
      '*.map', '.parcel-cache/', '.turbo/'
    ] },

    /* ---------- 编辑器与 IDE ---------- */
    { id: 'vscode', name: 'VS Code', group: '编辑器与 IDE', rules: [
      '.vscode/*', '!.vscode/settings.json', '!.vscode/tasks.json',
      '!.vscode/launch.json', '!.vscode/extensions.json', '*.code-workspace'
    ] },
    { id: 'jetbrains', name: 'JetBrains 全家桶', group: '编辑器与 IDE', rules: [
      '.idea/', '*.iml', '*.ipr', '*.iws', 'out/', '.fleet/'
    ] },
    { id: 'vim', name: 'Vim / Neovim', group: '编辑器与 IDE', rules: [
      '[._]*.s[a-v][a-z]', '[._]*.sw[a-p]', '[._]s[a-rt-v][a-z]', '[._]ss[a-gi-z]',
      'Session.vim', '.netrwhist', 'tags', '.nvimlog'
    ] },
    { id: 'sublime', name: 'Sublime Text', group: '编辑器与 IDE', rules: [
      '*.tmlanguage.cache', '*.tmPreferences.cache', '*.stTheme.cache',
      '*.sublime-workspace', '*.sublime-project'
    ] },

    /* ---------- 操作系统 ---------- */
    { id: 'macos', name: 'macOS', group: '操作系统', rules: [
      '.DS_Store', '.AppleDouble', '.LSOverride', 'Icon?', '._*',
      '.Spotlight-V100', '.Trashes', '.fseventsd'
    ] },
    { id: 'windows', name: 'Windows', group: '操作系统', rules: [
      'Thumbs.db', 'Thumbs.db:encryptable', 'ehthumbs.db', 'ehthumbs_vista.db',
      '[Dd]esktop.ini', '$RECYCLE.BIN/', '*.lnk'
    ] },
    { id: 'linux', name: 'Linux', group: '操作系统', rules: [
      '*~', '.fuse_hidden*', '.directory', '.Trash-*', '.nfs*'
    ] },

    /* ---------- 通用 ---------- */
    { id: 'secrets', name: '密钥与环境变量', group: '通用', rules: [
      '.env', '.env.*', '!.env.example', '*.pem', '*.key', 'id_rsa', 'id_ed25519',
      'secrets.json', '*.keystore', '*.p12'
    ] },
    { id: 'logs', name: '日志与临时文件', group: '通用', rules: [
      '*.log', '*.tmp', '*.temp', '*.swp', '*.swo', '*.bak', '.cache/', '.temp/', 'tmp/'
    ] },
    { id: 'archive', name: '压缩包与本地数据', group: '通用', rules: [
      '*.zip', '*.tar', '*.tar.gz', '*.tgz', '*.rar', '*.7z', '*.dmp', '*.sql'
    ] }
  ];

  var TPL_BY_ID = {};
  TEMPLATES.forEach(function (t) { TPL_BY_ID[t.id] = t; });

  /* =====================================================
   * 合并：按模板顺序输出，规则去重（保留首次出现）
   * ===================================================== */
  function build(selectedIds, customText) {
    var seen = {}, blocks = [], ruleCount = 0, dupCount = 0;
    var order = [];

    TEMPLATES.forEach(function (t) {
      if (selectedIds[t.id]) order.push(t);
    });

    order.forEach(function (t) {
      var lines = [], added = 0;
      t.rules.forEach(function (r) {
        var key = r.trim();
        if (!key) return;
        if (seen[key]) { dupCount++; return; }
        seen[key] = true;
        lines.push(r);
        added++;
      });
      if (!added) return;
      ruleCount += added;
      blocks.push('# ===== ' + t.name + ' =====\n' + lines.join('\n'));
    });

    /* 自定义规则：去重后追加，同样参与全局去重 */
    var custom = [];
    String(customText || '').split(/\r\n|\r|\n/).forEach(function (line) {
      var s = line.replace(/^\s+|\s+$/g, '');
      if (!s) return;
      if (s.charAt(0) === '#') { custom.push(s); return; }
      if (seen[s]) { dupCount++; return; }
      seen[s] = true;
      custom.push(s);
      ruleCount++;
    });
    if (custom.length) blocks.push('# ===== 自定义规则 =====\n' + custom.join('\n'));

    return {
      text: blocks.length ? blocks.join('\n\n') + '\n' : '',
      rules: ruleCount,
      dup: dupCount,
      groups: order.length
    };
  }

  /* =====================================================
   * 工具界面
   * ===================================================== */
  function render(body) {
    var selected = { node: true, vscode: true, macos: true, secrets: true };
    var boxes = {};

    var wrap = h('div');

    /* ---------- 模板选择 ---------- */
    GROUPS.forEach(function (g) {
      var list = TEMPLATES.filter(function (t) { return t.group === g; });
      if (!list.length) return;

      wrap.appendChild(h('span', 'tf-label mono', g));
      var row = h('div');
      row.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px 14px;margin:6px 0 14px';

      list.forEach(function (t) {
        var lab = document.createElement('label');
        lab.style.cssText = 'display:inline-flex;align-items:center;gap:6px;min-height:32px;' +
                            'font-size:13px;color:var(--text-2);cursor:pointer;white-space:nowrap';
        var box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = !!selected[t.id];
        box.addEventListener('change', function () {
          selected[t.id] = box.checked;
          regen();
        });
        lab.appendChild(box);
        lab.appendChild(document.createTextNode(t.name));
        row.appendChild(lab);
        boxes[t.id] = box;
      });
      wrap.appendChild(row);
    });

    /* ---------- 快捷操作 ---------- */
    var allBtn = makeBtn('全选');
    var noneBtn = makeBtn('清空');
    var webBtn = makeBtn('Web 前端常用');
    var pyBtn = makeBtn('Python 常用');
    var quickRow = btnRow(allBtn, noneBtn, webBtn, pyBtn);
    quickRow.style.marginBottom = '12px';

    function setSel(ids) {
      TEMPLATES.forEach(function (t) {
        selected[t.id] = false;
        if (boxes[t.id]) boxes[t.id].checked = false;
      });
      ids.forEach(function (id) {
        selected[id] = true;
        if (boxes[id]) boxes[id].checked = true;
      });
      regen();
    }

    allBtn.addEventListener('click', function () {
      setSel(TEMPLATES.map(function (t) { return t.id; }));
    });
    noneBtn.addEventListener('click', function () { setSel([]); });
    webBtn.addEventListener('click', function () {
      setSel(['node', 'frontend', 'vscode', 'macos', 'windows', 'linux', 'secrets', 'logs']);
    });
    pyBtn.addEventListener('click', function () {
      setSel(['python', 'vscode', 'macos', 'windows', 'linux', 'secrets', 'logs']);
    });

    /* ---------- 自定义规则 ---------- */
    var customLabel = h('span', 'tf-label mono', '自定义规则（每行一条）');
    var customArea = document.createElement('textarea');
    customArea.className = 'tf-area';
    customArea.spellcheck = false;
    customArea.rows = 4;
    customArea.placeholder = '.env.local\n*.local\n# 注释行会被原样保留\ndata/*.csv';
    customArea.style.marginBottom = '12px';

    /* ---------- 输出 ---------- */
    var copyBtn = makeBtn('复制内容');
    var dlBtn = makeBtn('下载 .gitignore', true);
    var out = h('pre', 'tf-out mono');
    out.setAttribute('aria-live', 'polite');
    var msg = h('p', 'tf-msg');

    function regen() {
      var r = build(selected, customArea.value);
      out.textContent = r.text;
      if (!r.text) {
        msg.textContent = '未选择任何模板，也没有自定义规则。';
        return;
      }
      var parts = [r.groups + ' 个模板', r.rules + ' 条规则'];
      if (r.dup) parts.push('已去重 ' + r.dup + ' 条');
      msg.textContent = parts.join(' · ');
    }

    copyBtn.addEventListener('click', function () {
      if (!out.textContent) { miniToast('没有可复制的内容'); return; }
      copyText(out.textContent, function (good) {
        miniToast(good ? '已复制到剪贴板' : '复制失败，请手动选择');
      });
    });
    dlBtn.addEventListener('click', function () {
      if (!out.textContent) { miniToast('没有可下载的内容'); return; }
      miniToast(downloadText('.gitignore', out.textContent) ? '已开始下载 .gitignore' : '下载失败');
    });
    customArea.addEventListener('input', regen);

    body.appendChild(wrap);
    body.appendChild(quickRow);
    body.appendChild(customLabel);
    body.appendChild(customArea);
    body.appendChild(btnRow(copyBtn, dlBtn));
    body.appendChild(out);
    body.appendChild(msg);

    regen();
  }

  /* ---------- 登记 ---------- */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.gitignore = {
    name: '.gitignore 生成器',
    tone: 'tone-teal',
    desc: '勾选技术栈与编辑器模板，合并去重生成 .gitignore',
    svg: '<circle cx="6.5" cy="6" r="2.6" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="6.5" cy="18" r="2.6" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="17.5" cy="12" r="2.6" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M6.5 8.6v6.8M9.1 7.2l6.3 3.6M9.1 16.8l6.3-3.6" stroke="currentColor" stroke-width="1.8" fill="none"/>',
    render: render
  };
})();
