/* =====================================================
 * Fuo Tools · E7 Docker 配置生成器（外部工具定义）
 * 挂载：window.FUO_TOOL_DEFS.docker —— 由 tool-page.js（v9）
 * 合并进注册表后调用 render(body)，body 即 div#tool-body。
 *
 * 三个模式（.tc-tabs 切换，共用下方实时预览与「复制」）：
 *   1. docker run 命令拼装（POSIX + PowerShell + 参数逐项说明表）
 *   2. Dockerfile 生成（单阶段 / 多阶段，带中文注释）
 *   3. Compose 服务片段（services.<name> YAML）
 *
 * 约定：生成逻辑全部为纯函数（结构化配置 → 文本，见「二」「三」节）；
 * 用户输入只经 textContent / value 写入 DOM；表单变化 80ms 防抖重生成
 * 并落盘 localStorage（键 fuo-docker-form）；无网络请求、无 setInterval。
 * ===================================================== */
(function () {
  'use strict';

  /* =====================================================
   * 一、私有小工具（等价 tool-page.js 内同名私有件，避免依赖其内部实现）
   * ===================================================== */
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
    var t = document.getElementById('toast');
    if (!t) {
      t = h('div', 'toast');
      t.id = 'toast';
      t.setAttribute('role', 'status');
      document.body.appendChild(t);
    }
    t.textContent = text;
    t.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; toastTimer = null; }, 1800);
  }

  /* =====================================================
   * 二、纯函数：解析与转义
   * ===================================================== */

  /* —— shell 转义 ——
   * POSIX：值含特殊字符时用单引号包裹，内部单引号替换为 '\''；
   * PowerShell：值含特殊字符时用双引号包裹，内部双引号加倍；普通字符原样输出。 */
  var SAFE_ARG = /^[A-Za-z0-9_@%+=:,./-]+$/;
  function shQuote(v) { return "'" + String(v).replace(/'/g, "'\\''") + "'"; }
  function shMaybe(v) { v = String(v); return (v === '' || SAFE_ARG.test(v)) ? v : shQuote(v); }
  function psQuote(v) { return '"' + String(v).replace(/"/g, '""') + '"'; }
  function psMaybe(v) { v = String(v); return (v === '' || SAFE_ARG.test(v)) ? v : psQuote(v); }

  /* —— YAML 标量：仅在必要时用单引号包裹（内部单引号翻倍为 ''），
   *     并强制引用布尔 / 数字类关键词，避免被 YAML 当成 bool / number。 */
  var YAML_SAFE = /^[A-Za-z0-9_][A-Za-z0-9_=./-]*$/;
  var YAML_BOOL = { no: 1, yes: 1, 'true': 1, 'false': 1, 'null': 1, on: 1, off: 1, y: 1, n: 1 };
  function yq(v) {
    v = String(v);
    if (v === '') return "''";
    if (YAML_SAFE.test(v) && !YAML_BOOL[v.toLowerCase()] && !/^\d+(?:\.\d+)?$/.test(v)) return v;
    return "'" + v.replace(/'/g, "''") + "'";
  }
  function yamlNum(v) { return /^\d+$/.test(v) ? '"' + v + '"' : v; }

  /* —— 列表行解析 —— */
  function lines(text) {
    return String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); })
      .filter(function (l) { return l !== ''; });
  }

  /* 端口映射：主机端口:容器端口[/tcp|udp] */
  var PORT_RE = /^(\d{1,5}):(\d{1,5})(\/(tcp|udp))?$/;
  function parsePorts(text) {
    var list = [], errs = [];
    lines(text).forEach(function (l) {
      var m = PORT_RE.exec(l);
      if (m) list.push({ h: m[1], c: m[2], proto: m[4] || '' });
      else errs.push(l);
    });
    return { list: list, errs: errs };
  }

  /* 卷挂载：主机路径:容器路径[:ro|rw] */
  var VOL_RE = /^([^\s:]+):([^\s:]+)(:(ro|rw))?$/;
  function parseVols(text) {
    var list = [], errs = [];
    lines(text).forEach(function (l) {
      var m = VOL_RE.exec(l);
      if (m) list.push({ h: m[1], c: m[2], mode: m[4] || '' });
      else errs.push(l);
    });
    return { list: list, errs: errs };
  }

  /* 环境变量：KEY=value 原样透传（值里的空格 / 引号交给各产物自行转义） */
  function parseEnvs(text) {
    return { list: lines(text) };
  }

  /* COPY 对：每行「源 目标」 */
  var PAIR_RE = /^(\S+)\s+(.+)$/;
  function parsePairs(text) {
    var list = [], errs = [];
    lines(text).forEach(function (l) {
      var m = PAIR_RE.exec(l);
      if (m) list.push({ src: m[1], dst: m[2].trim() });
      else errs.push(l);
    });
    return { list: list, errs: errs };
  }

  /* exec JSON 数组：["node", "server.js"]（空 = 不输出） */
  function parseJsonArr(text) {
    var t = String(text || '').trim();
    if (t === '') return { arr: null, err: false };
    var v;
    try { v = JSON.parse(t); } catch (e) { return { arr: null, err: true }; }
    if (Object.prototype.toString.call(v) !== '[object Array]' ||
        !v.every(function (x) { return typeof x === 'string'; })) {
      return { arr: null, err: true };
    }
    return { arr: v, err: false };
  }

  /* EXPOSE：空格 / 逗号 / 换行分隔的端口 */
  function parseExpose(text) {
    return String(text || '').split(/[\s,]+/).filter(function (t) { return t !== ''; });
  }

  /* =====================================================
   * 三、纯函数：三种产物生成器（结构化配置 → 文本）
   * ===================================================== */

  /* docker run 参数序列（q 为转义函数：shMaybe / psMaybe）。
   * 长参数用 --name 等完整形式；-p / -e / -v / -i / -t / -d / -w 用惯用短形式。 */
  function runArgs(cfg, q) {
    var a = [];
    var i, p, v;
    if (cfg.detach) a.push('-d');
    if (cfg.interactive) a.push('-i');
    if (cfg.tty) a.push('-t');
    if (cfg.name) a.push('--name ' + q(cfg.name));
    for (i = 0; i < cfg.ports.length; i++) {
      p = cfg.ports[i];
      a.push('-p ' + q(p.h + ':' + p.c + (p.proto ? '/' + p.proto : '')));
    }
    for (i = 0; i < cfg.envs.length; i++) a.push('-e ' + q(cfg.envs[i]));
    for (i = 0; i < cfg.vols.length; i++) {
      v = cfg.vols[i];
      a.push('-v ' + q(v.h + ':' + v.c + (v.mode ? ':' + v.mode : '')));
    }
    if (cfg.restart) a.push('--restart ' + q(cfg.restart));
    if (cfg.network) a.push('--network ' + q(cfg.network));
    if (cfg.user) a.push('--user ' + q(cfg.user));
    if (cfg.mem) a.push('--memory ' + q(cfg.mem));
    if (cfg.cpus) a.push('--cpus ' + q(cfg.cpus));
    if (cfg.workdir) a.push('-w ' + q(cfg.workdir));
    if (cfg.extra) a.push(cfg.extra); /* 额外参数：自由文本，原样附加 */
    a.push(q(cfg.image));
    for (i = 0; i < cfg.cmdTokens.length; i++) a.push(q(cfg.cmdTokens[i]));
    return a;
  }

  /* 模式 1a：POSIX shell（\ 续行） */
  function genRunPosix(cfg) {
    return 'docker run ' + runArgs(cfg, shMaybe).join(' \\\n  ');
  }

  /* 模式 1b：PowerShell（` 续行） */
  function genRunPwsh(cfg) {
    return 'docker run ' + runArgs(cfg, psMaybe).join(' `\n  ');
  }

  /* 模式 1c：参数逐项说明表数据（[参数, 值, 说明]） */
  function runRows(cfg) {
    var rows = [];
    var i, p, v;
    function r(a, val, desc) { rows.push([a, val, desc]); }
    if (cfg.detach) r('-d', '—', '后台运行容器（--detach），日志用 docker logs 查看');
    if (cfg.interactive) r('-i', '—', '保持 STDIN 打开（--interactive），常配合管道使用');
    if (cfg.tty) r('-t', '—', '分配伪终端（--tty），交互式 shell 必备');
    if (cfg.name) r('--name', cfg.name, '指定容器名，便于 stop / logs / exec 引用');
    for (i = 0; i < cfg.ports.length; i++) {
      p = cfg.ports[i];
      r('-p', p.h + ':' + p.c + (p.proto ? '/' + p.proto : ''), '端口映射：主机端口:容器端口[/协议]');
    }
    for (i = 0; i < cfg.envs.length; i++) r('-e', cfg.envs[i], '注入环境变量（KEY=value）');
    for (i = 0; i < cfg.vols.length; i++) {
      v = cfg.vols[i];
      r('-v', v.h + ':' + v.c + (v.mode ? ':' + v.mode : ''), '卷挂载：主机路径:容器路径[:ro|rw]');
    }
    if (cfg.restart) r('--restart', cfg.restart, '重启策略：no / always / unless-stopped / on-failure');
    if (cfg.network) r('--network', cfg.network, '加入指定网络；自定义网络需先 docker network create');
    if (cfg.user) r('--user', cfg.user, '以指定用户或 UID:GID 运行，降低权限');
    if (cfg.mem) r('--memory', cfg.mem, '内存上限，如 512m / 1g');
    if (cfg.cpus) r('--cpus', cfg.cpus, '可用 CPU 数，如 1.5');
    if (cfg.workdir) r('-w', cfg.workdir, '容器内工作目录（--workdir）');
    if (cfg.extra) r('（附加）', cfg.extra, '自由参数，按原样附加在镜像名之前');
    r('（镜像）', cfg.image, '要启动的镜像；未写 tag 时默认 latest');
    if (cfg.cmdTokens.length) r('CMD', cfg.cmdTokens.join(' '), '覆盖镜像默认 CMD，逐词作为参数附加');
    return rows;
  }

  /* Dockerfile 的 KEY=value 行：值含空格 / 引号 / # 时用双引号包裹 */
  function dfKV(line) {
    var i = line.indexOf('=');
    if (i < 0) return line;
    var k = line.slice(0, i);
    var v = line.slice(i + 1);
    if (v !== '' && !/[ \t"#]/.test(v)) return k + '=' + v;
    return k + '="' + v.replace(/"/g, '\\"') + '"';
  }

  /* exec JSON 数组字符串：["node", "server.js"] */
  function jsonArrStr(arr) {
    return '[' + arr.map(function (x) { return JSON.stringify(x); }).join(', ') + ']';
  }

  /* 合并 RUN 层：多条命令 && 连接，配合续行符仍是一层 */
  function runLayer(steps) {
    return 'RUN ' + steps.join(' && \\\n    ');
  }

  /* 模式 2：Dockerfile（带中文注释；multi = true 时输出构建 / 运行两阶段） */
  function genDockerfile(d) {
    var out = ['# syntax=docker/dockerfile:1'];
    var i, c;
    if (d.multi) {
      out.push('');
      out.push('# ---- 构建阶段：安装依赖并编译产物 ----');
      out.push('FROM ' + (d.buildImg || d.base) + ' AS build');
      if (d.workdir) {
        out.push('');
        out.push('# 工作目录：后续指令的相对路径基准');
        out.push('WORKDIR ' + d.workdir);
      }
      if (d.deps.length) {
        out.push('');
        out.push('# 依赖安装：合并为单个 RUN 层，减少镜像层数与体积');
        out.push(runLayer(d.deps));
      }
      if (d.copies.length) {
        out.push('');
        out.push('# 复制构建所需文件：先复制依赖清单更易命中构建缓存');
        for (i = 0; i < d.copies.length; i++) {
          c = d.copies[i];
          out.push('COPY ' + c.src + ' ' + c.dst);
        }
      }
      if (d.buildRun.length) {
        out.push('');
        out.push('# 构建步骤：多行命令合并为一个 RUN 层');
        out.push(runLayer(d.buildRun));
      }
      out.push('');
      out.push('# ---- 运行阶段：多阶段构建只保留运行时产物，最终镜像更小 ----');
      out.push('FROM ' + (d.runImg || d.base));
      if (d.workdir) {
        out.push('');
        out.push('# 工作目录');
        out.push('WORKDIR ' + d.workdir);
      }
      if (d.arts.length) {
        out.push('');
        out.push('# 产物复制：--from=build 只拷贝构建阶段的必需文件');
        for (i = 0; i < d.arts.length; i++) {
          c = d.arts[i];
          out.push('COPY --from=build ' + c.src + ' ' + c.dst);
        }
      }
    } else {
      out.push('');
      out.push('# 基础镜像：锁定具体 tag，避免 latest 拉取漂移');
      out.push('FROM ' + d.base);
      if (d.workdir) {
        out.push('');
        out.push('# 工作目录：后续指令的相对路径基准');
        out.push('WORKDIR ' + d.workdir);
      }
      if (d.deps.length) {
        out.push('');
        out.push('# 依赖安装：合并为单个 RUN 层，减少镜像层数与体积');
        out.push(runLayer(d.deps));
      }
      if (d.copies.length) {
        out.push('');
        out.push('# 复制文件：先复制依赖清单可命中构建缓存');
        for (i = 0; i < d.copies.length; i++) {
          c = d.copies[i];
          out.push('COPY ' + c.src + ' ' + c.dst);
        }
      }
      if (d.buildRun.length) {
        out.push('');
        out.push('# 构建步骤：多行命令合并为一个 RUN 层');
        out.push(runLayer(d.buildRun));
      }
    }
    if (d.envs.length) {
      out.push('');
      out.push('# 环境变量：运行时可用 --env 覆盖');
      for (i = 0; i < d.envs.length; i++) out.push('ENV ' + dfKV(d.envs[i]));
    }
    if (d.expose.length) {
      out.push('');
      out.push('# 暴露端口：仅声明用途，实际映射在 docker run -p 指定');
      out.push('EXPOSE ' + d.expose.join(' '));
    }
    if (d.user) {
      out.push('');
      out.push('# 运行用户：最小权限原则，避免 root 运行');
      out.push('USER ' + d.user);
    }
    if (d.hcCmd) {
      out.push('');
      out.push('# 健康检查：让 Docker 感知服务状态，异常自动重启');
      out.push('HEALTHCHECK --interval=' + (d.hcInt || '30s') + ' CMD ' + d.hcCmd);
    }
    if (d.entry && d.entry.arr) {
      out.push('');
      out.push('# 入口：exec 数组形式信号直达进程，便于优雅停止');
      out.push('ENTRYPOINT ' + jsonArrStr(d.entry.arr));
    }
    if (d.cmd && d.cmd.arr) {
      out.push('');
      out.push('# 默认参数：docker run <image> 后追加的参数会覆盖本值');
      out.push('CMD ' + jsonArrStr(d.cmd.arr));
    }
    if (d.labels.length) {
      out.push('');
      out.push('# 镜像元数据：LABEL 采用 key=value');
      for (i = 0; i < d.labels.length; i++) out.push('LABEL ' + dfKV(d.labels[i]));
    }
    return out.join('\n');
  }

  /* .dockerignore 通用模板（勾选后随 Dockerfile 一起输出） */
  var DOCKERIGNORE = [
    '# 版本控制',
    '.git',
    '.gitignore',
    '.gitattributes',
    '',
    '# 依赖与构建产物（按需保留）',
    'node_modules',
    'dist',
    'build',
    'coverage',
    '',
    '# 环境与密钥：切勿打进镜像',
    '.env',
    '.env.*',
    '*.pem',
    '*.key',
    '',
    '# 编辑器与系统文件',
    '.vscode',
    '.idea',
    '.DS_Store',
    'Thumbs.db',
    '',
    '# 文档与本地图杂项',
    'README.md',
    'Dockerfile',
    'docker-compose*.yml',
    '.dockerignore',
    'logs',
    '*.log',
    'tmp'
  ].join('\n');

  /* Compose 服务名：容器名去除不安全字符，空则 app */
  function svcName(name) {
    var s = String(name || '').replace(/[^A-Za-z0-9_.-]/g, '-');
    return s || 'app';
  }

  /* 模式 3：Compose 服务片段（style = none | deploy | mem） */
  function genCompose(cfg, style) {
    var L = ['# 由「docker run」标签页的配置转换 · docker compose v2 规范写法'];
    var i, p, v;
    L.push('services:');
    L.push('  ' + svcName(cfg.name) + ':');
    L.push('    image: ' + yq(cfg.image));
    if (cfg.name) L.push('    container_name: ' + yq(cfg.name));
    if (cfg.ports.length) {
      L.push('    ports:');
      for (i = 0; i < cfg.ports.length; i++) {
        p = cfg.ports[i];
        L.push('      - "' + p.h + ':' + p.c + (p.proto ? '/' + p.proto : '') + '"');
      }
    }
    if (cfg.envs.length) {
      L.push('    environment:');
      for (i = 0; i < cfg.envs.length; i++) L.push('      - ' + yq(cfg.envs[i]));
    }
    if (cfg.vols.length) {
      L.push('    volumes:');
      for (i = 0; i < cfg.vols.length; i++) {
        v = cfg.vols[i];
        L.push('      - ' + yq(v.h + ':' + v.c + (v.mode ? ':' + v.mode : '')));
      }
    }
    if (cfg.restart) L.push('    restart: ' + yq(cfg.restart));
    if (cfg.network) {
      L.push('    networks:');
      L.push('      - ' + yq(cfg.network));
    }
    if (cfg.user) L.push('    user: ' + yq(cfg.user));
    if (cfg.workdir) L.push('    working_dir: ' + yq(cfg.workdir));
    if (cfg.interactive) L.push('    stdin_open: true');
    if (cfg.tty) L.push('    tty: true');
    if (cfg.cmdTokens.length) {
      L.push('    command:');
      for (i = 0; i < cfg.cmdTokens.length; i++) L.push('      - ' + yq(cfg.cmdTokens[i]));
    }
    if (style === 'deploy' && (cfg.mem || cfg.cpus)) {
      L.push('    # 资源限制：Compose 规范推荐写法（docker compose v2 / Swarm）');
      L.push('    deploy:');
      L.push('      resources:');
      L.push('        limits:');
      if (cfg.mem) L.push('          memory: ' + yamlNum(cfg.mem));
      if (cfg.cpus) L.push('          cpus: "' + cfg.cpus + '"');
    } else if (style === 'mem' && (cfg.mem || cfg.cpus)) {
      L.push('    # 资源限制：docker-compose v1 旧语法（规范外，Swarm 忽略）');
      if (cfg.mem) L.push('    mem_limit: ' + yamlNum(cfg.mem));
      if (cfg.cpus) L.push('    cpus: ' + cfg.cpus);
    }
    if (cfg.network) {
      L.push('');
      L.push('# 自定义网络：compose 会自动创建，容器间可用服务名互访');
      L.push('networks:');
      L.push('  ' + cfg.network + ':');
      L.push('    driver: bridge');
    }
    return L.join('\n');
  }

  /* =====================================================
   * 四、工具定义（tool-page.js v9 按 name / tone / desc / svg / render 消费）
   * ===================================================== */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.docker = {
    name: 'Docker 配置生成器',
    tone: 'tone-amber',
    desc: '表单拼装 docker run 命令、Dockerfile 与 Compose 片段，实时预览可复制',
    svg: '<path d="M12 10.2V6.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><circle cx="12" cy="4.6" r="1.5" stroke="currentColor" stroke-width="1.8" fill="none"/><rect x="4" y="10.2" width="16" height="9.3" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8.3 10.2v9.3M12 10.2v9.3M15.7 10.2v9.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
    render: function (body) {
      var STORE_KEY = 'fuo-docker-form';

      /* ---------- 控件工厂（label.tf > span.tf-label.mono + 控件） ---------- */
      function input(placeholder) {
        var i = document.createElement('input');
        i.type = 'text';
        i.className = 'tf-input mono';
        if (placeholder) i.placeholder = placeholder;
        i.spellcheck = false;
        return i;
      }

      function select(options) {
        var s = document.createElement('select');
        s.className = 'tf-input';
        options.forEach(function (o) {
          var op = document.createElement('option');
          op.value = o[0];
          op.textContent = o[1];
          s.appendChild(op);
        });
        return s;
      }

      function area(placeholder, short, grow) {
        var t = document.createElement('textarea');
        t.className = 'tf-area' + (grow ? ' grow' : '');
        t.spellcheck = false;
        if (placeholder) t.placeholder = placeholder;
        if (short) t.style.minHeight = '64px';
        return t;
      }

      function field(labelText, control, errEl) {
        var l = h('label', 'tf');
        l.appendChild(h('span', 'tf-label mono', labelText));
        l.appendChild(control);
        if (errEl) l.appendChild(errEl);
        return l;
      }

      /* 多个字段并排：grid 容器（auto-fit 自适应换行） */
      function grid2() {
        var g = h('div');
        g.style.display = 'grid';
        g.style.gridTemplateColumns = 'repeat(auto-fit, minmax(180px, 1fr))';
        g.style.gap = '12px';
        for (var i = 0; i < arguments.length; i++) g.appendChild(arguments[i]);
        return g;
      }

      /* 纵向堆叠容器（gap 12px；不用于会被 hidden 的元素本身） */
      function stack() {
        var s = h('div');
        s.style.display = 'flex';
        s.style.flexDirection = 'column';
        s.style.gap = '12px';
        for (var i = 0; i < arguments.length; i++) s.appendChild(arguments[i]);
        return s;
      }

      /* 复选行（label 包裹 input，触控目标 36px） */
      function check(text, checked) {
        var l = document.createElement('label');
        l.style.cssText = 'display:inline-flex;align-items:center;gap:8px;min-height:36px;cursor:pointer;font-size:13px;color:var(--text-2)';
        var box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = !!checked;
        box.style.width = '16px';
        box.style.height = '16px';
        l.appendChild(box);
        l.appendChild(h('span', null, text));
        return { row: l, box: box };
      }

      /* 输出块：标题 + 复制按钮 + pre.tf-out（sec 本身不加内联 display，便于 hidden 切换） */
      function outBlock(title) {
        var sec = h('section');
        var inner = h('div');
        inner.style.display = 'flex';
        inner.style.flexDirection = 'column';
        inner.style.gap = '8px';
        var head = h('div', 'tbtn-row');
        head.style.alignItems = 'center';
        head.appendChild(h('span', 'tf-label mono', title));
        var btn = makeBtn('复制');
        btn.style.marginLeft = 'auto';
        head.appendChild(btn);
        var pre = h('pre', 'tf-out mono', '');
        inner.appendChild(head);
        inner.appendChild(pre);
        sec.appendChild(inner);
        btn.addEventListener('click', function () {
          copyText(pre.textContent, function (good) {
            miniToast(good ? '已复制' : '复制失败，请手动选择');
          });
        });
        return { sec: sec, pre: pre, btn: btn };
      }

      /* 表格输出块（.tc-table-wrap > table.tc-table） */
      function tableBlock(title) {
        var sec = h('section');
        var inner = h('div');
        inner.style.display = 'flex';
        inner.style.flexDirection = 'column';
        inner.style.gap = '8px';
        var head = h('div', 'tbtn-row');
        head.style.alignItems = 'center';
        head.appendChild(h('span', 'tf-label mono', title));
        var wrap = h('div', 'tc-table-wrap');
        var table = document.createElement('table');
        table.className = 'tc-table';
        var thead = document.createElement('thead');
        var trh = document.createElement('tr');
        ['参数', '值', '说明'].forEach(function (t) {
          var th = document.createElement('th');
          th.textContent = t;
          trh.appendChild(th);
        });
        thead.appendChild(trh);
        var tbody = document.createElement('tbody');
        table.appendChild(thead);
        table.appendChild(tbody);
        wrap.appendChild(table);
        inner.appendChild(head);
        inner.appendChild(wrap);
        sec.appendChild(inner);
        return { sec: sec, tbody: tbody };
      }

      function svgWarn() {
        var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        s.setAttribute('viewBox', '0 0 24 24');
        s.setAttribute('width', '14');
        s.setAttribute('height', '14');
        s.setAttribute('aria-hidden', 'true');
        var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', 'M12 4 21 19.5H3z');
        p.setAttribute('stroke', 'currentColor');
        p.setAttribute('stroke-width', '1.8');
        p.setAttribute('stroke-linejoin', 'round');
        p.setAttribute('fill', 'none');
        s.appendChild(p);
        return s;
      }

      /* ---------- 模式 1 表单：docker run ---------- */
      var run = {};
      run.image = input('nginx:alpine');
      run.name = input('web');
      run.ports = area('每行一个：3000:3000 或 8080:80/udp', true);
      run.envs = area('每行一个 KEY=value，例如\nNODE_ENV=production', true);
      run.vols = area('每行一个：./data:/app/data 或 /data:/data:ro', true);
      run.restart = select([
        ['', '未指定（默认 no）'],
        ['no', 'no'],
        ['always', 'always'],
        ['unless-stopped', 'unless-stopped'],
        ['on-failure', 'on-failure']
      ]);
      run.network = input('app-net');
      run.user = input('1000:1000');
      run.mem = input('512m / 1g');
      run.cpus = input('1.5');
      run.workdir = input('/app');
      var dChk = check('-d 后台运行（--detach）');
      var iChk = check('-i 保持 STDIN 打开（--interactive）');
      var tChk = check('-t 分配伪终端（--tty）');
      run.detach = dChk.box;
      run.interactive = iChk.box;
      run.tty = tChk.box;
      run.extra = input('原样附加，例如 --cap-add=NET_ADMIN --privileged');
      run.cmd = input('覆盖镜像 CMD，例如 node server.js --port 3000');
      var portMsg = h('p', 'tf-msg is-err', '');
      var volMsg = h('p', 'tf-msg is-err', '');
      portMsg.hidden = true;
      volMsg.hidden = true;

      var switchRow = h('div');
      switchRow.style.display = 'flex';
      switchRow.style.flexDirection = 'column';
      switchRow.style.gap = '8px';
      switchRow.appendChild(h('span', 'tf-label mono', '运行开关'));
      var switchBoxes = h('div');
      switchBoxes.style.display = 'flex';
      switchBoxes.style.flexWrap = 'wrap';
      switchBoxes.style.gap = '6px 18px';
      switchBoxes.appendChild(dChk.row);
      switchBoxes.appendChild(iChk.row);
      switchBoxes.appendChild(tChk.row);
      switchRow.appendChild(switchBoxes);

      var formRun = h('div');
      formRun.setAttribute('role', 'tabpanel');
      formRun.setAttribute('aria-label', 'docker run 配置');
      formRun.appendChild(stack(
        grid2(
          field('镜像名（必填，如 nginx:alpine）', run.image),
          field('容器名（--name）', run.name)
        ),
        field('端口映射（每行 主机端口:容器端口[/协议]）', run.ports, portMsg),
        field('环境变量（每行 KEY=value）', run.envs),
        field('卷挂载（每行 主机路径:容器路径[:ro|rw]）', run.vols, volMsg),
        grid2(
          field('重启策略（--restart）', run.restart),
          field('网络（--network）', run.network),
          field('用户（--user）', run.user)
        ),
        grid2(
          field('内存限制（--memory，如 512m）', run.mem),
          field('CPU 数（--cpus，如 1.5）', run.cpus),
          field('工作目录（-w）', run.workdir)
        ),
        switchRow,
        grid2(
          field('额外参数（原样附加）', run.extra),
          field('容器内执行的命令与参数（覆盖镜像 CMD）', run.cmd)
        )
      ));

      /* ---------- 模式 2 表单：Dockerfile ---------- */
      var df = {};
      df.base = input('node:20-alpine');
      df.workdir = input('/app');
      var multiChk = check('开启多阶段构建（构建阶段 AS build + 运行阶段镜像）');
      df.multi = multiChk.box;
      df.buildImg = input('构建阶段镜像，如 node:20-alpine');
      df.runImg = input('运行阶段镜像，如 node:20-alpine');
      df.deps = area('每行一条命令，合并为一个 RUN 层，例如\napk add --no-cache curl');
      df.copies = area('每行 源 目标，例如\npackage.json package-lock.json ./');
      df.buildRun = area('每行一条命令，合并为一个 RUN 层，例如\nnpm run build', false, true);
      df.arts = area('多阶段：每行 构建阶段内路径 目标，例如\ndist ./dist', true);
      df.envs = area('每行 KEY=value', true);
      df.expose = input('多个用空格分隔，例如 3000 8080');
      df.user = input('node 或 1000:1000');
      df.hcCmd = input('wget -q --spider http://localhost:3000/health || exit 1');
      df.hcInt = input('30s');
      df.entry = input('["node", "server.js"]');
      df.cmd = input('["--port", "3000"]');
      df.labels = area('每行 key=value', true);
      var igChk = check('附 .dockerignore 通用模板');
      df.ignore = igChk.box;
      var copyMsg = h('p', 'tf-msg is-err', '');
      var artMsg = h('p', 'tf-msg is-err', '');
      var entryMsg = h('p', 'tf-msg is-err', '');
      var cmdMsg = h('p', 'tf-msg is-err', '');
      copyMsg.hidden = true;
      artMsg.hidden = true;
      entryMsg.hidden = true;
      cmdMsg.hidden = true;

      /* 多阶段才显示的两组字段包一层（hidden 切换不与内联 display 冲突） */
      var multiGridWrap = h('div');
      multiGridWrap.appendChild(grid2(
        field('构建阶段镜像（FROM … AS build）', df.buildImg),
        field('运行阶段镜像（FROM …）', df.runImg)
      ));
      var artsWrap = h('div');
      artsWrap.appendChild(field('运行阶段产物（COPY --from=build，每行 源 目标）', df.arts, artMsg));

      var formDf = h('div');
      formDf.setAttribute('role', 'tabpanel');
      formDf.setAttribute('aria-label', 'Dockerfile 配置');
      formDf.appendChild(stack(
        grid2(
          field('基础镜像（必填，如 node:20-alpine）', df.base),
          field('工作目录（WORKDIR）', df.workdir)
        ),
        multiChk.row,
        multiGridWrap,
        field('依赖安装 RUN 步骤（每行一条，合并为一个 RUN 层）', df.deps),
        field('COPY 列表（每行 源 目标）', df.copies, copyMsg),
        field('构建 RUN 步骤（每行一条，合并为一个 RUN 层）', df.buildRun),
        artsWrap,
        field('环境变量（每行 KEY=value）', df.envs),
        grid2(
          field('暴露端口（EXPOSE）', df.expose),
          field('运行用户（USER）', df.user)
        ),
        grid2(
          field('健康检查命令（HEALTHCHECK CMD）', df.hcCmd),
          field('健康检查间隔（如 30s）', df.hcInt)
        ),
        grid2(
          field('ENTRYPOINT（exec JSON 数组）', df.entry),
          field('CMD（exec JSON 数组）', df.cmd)
        ),
        entryMsg,
        cmdMsg,
        field('LABEL（每行 key=value）', df.labels),
        igChk.row
      ));

      /* ---------- 模式 3 表单：Compose ---------- */
      var cmp = {};
      cmp.style = select([
        ['none', '不写入片段'],
        ['deploy', 'deploy.resources.limits（Compose 规范推荐）'],
        ['mem', 'mem_limit + cpus（v1 旧语法）']
      ]);
      var cmpHint = h('div', 'tc-alert');
      cmpHint.appendChild(h('b', null, '说明：'));
      cmpHint.appendChild(h('span', null, '片段由「docker run」标签页的配置实时转换（image / 端口 / 环境变量 / 卷 / 重启 / 网络 / 用户 / 工作目录 / command）；修改这些字段请切回第一个标签。'));

      var formCmp = h('div');
      formCmp.setAttribute('role', 'tabpanel');
      formCmp.setAttribute('aria-label', 'Compose 配置');
      formCmp.appendChild(stack(
        field('资源限制写法（内存 / CPU）', cmp.style),
        cmpHint
      ));

      /* ---------- 实时预览区（三个模式共用） ---------- */
      var pv = h('section');
      pv.setAttribute('aria-live', 'polite');
      pv.setAttribute('aria-label', '实时预览');
      pv.appendChild(h('span', 'tf-label mono', '实时预览'));

      var warnBox = h('div', 'tc-alert is-warn');
      warnBox.appendChild(svgWarn());
      var warnTxt = h('span', null, '');
      warnBox.appendChild(warnTxt);
      var warnWrap = h('div');
      warnWrap.appendChild(warnBox);
      warnWrap.hidden = true;

      var posixBlk = outBlock('docker run · POSIX shell（bash / zsh）');
      var psBlk = outBlock('docker run · PowerShell（Windows）');
      var tblBlk = tableBlock('参数逐项说明');
      var outRun = h('div');
      outRun.appendChild(stack(posixBlk.sec, psBlk.sec, tblBlk.sec));

      var dfBlk = outBlock('Dockerfile');
      var igBlk = outBlock('.dockerignore 通用模板');
      igBlk.sec.hidden = true;
      var outDf = h('div');
      outDf.appendChild(stack(dfBlk.sec, igBlk.sec));

      var cmpBlk = outBlock('docker-compose.yml · services 片段');
      var cmpNote = h('div', 'tc-alert');
      var outCmp = h('div');
      outCmp.appendChild(stack(cmpBlk.sec, cmpNote));

      pv.appendChild(stack(warnWrap, outRun, outDf, outCmp));

      /* ---------- 分段切换 ---------- */
      var curMode = 0;
      var tabs = h('div', 'tc-tabs');
      tabs.setAttribute('role', 'tablist');
      var tabNames = ['docker run 命令', 'Dockerfile', 'Compose 片段'];
      var tabBtns = tabNames.map(function (n, idx) {
        var b = h('button', null, n);
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
        b.addEventListener('click', function () { setMode(idx); });
        tabs.appendChild(b);
        return b;
      });

      function setMode(i) {
        curMode = i;
        for (var k = 0; k < tabBtns.length; k++) {
          tabBtns[k].setAttribute('aria-selected', k === i ? 'true' : 'false');
        }
        formRun.hidden = i !== 0;
        formDf.hidden = i !== 1;
        formCmp.hidden = i !== 2;
        outRun.hidden = i !== 0;
        outDf.hidden = i !== 1;
        outCmp.hidden = i !== 2;
        update();
      }

      /* ---------- 表单读取 → 结构化配置 ---------- */
      function readRun() {
        var p = parsePorts(run.ports.value);
        var v = parseVols(run.vols.value);
        var cmd = run.cmd.value.trim();
        return {
          image: run.image.value.trim(),
          name: run.name.value.trim(),
          ports: p.list,
          portErrs: p.errs,
          envs: parseEnvs(run.envs.value).list,
          vols: v.list,
          volErrs: v.errs,
          restart: run.restart.value,
          network: run.network.value.trim(),
          user: run.user.value.trim(),
          mem: run.mem.value.trim(),
          cpus: run.cpus.value.trim(),
          workdir: run.workdir.value.trim(),
          detach: run.detach.checked,
          interactive: run.interactive.checked,
          tty: run.tty.checked,
          extra: run.extra.value.trim(),
          cmdTokens: cmd ? cmd.split(/\s+/) : []
        };
      }

      function readDf() {
        var cp = parsePairs(df.copies.value);
        var ar = parsePairs(df.arts.value);
        return {
          base: df.base.value.trim(),
          multi: df.multi.checked,
          buildImg: df.buildImg.value.trim(),
          runImg: df.runImg.value.trim(),
          workdir: df.workdir.value.trim(),
          deps: lines(df.deps.value),
          copies: cp.list,
          copyErrs: cp.errs,
          buildRun: lines(df.buildRun.value),
          arts: ar.list,
          artErrs: ar.errs,
          envs: lines(df.envs.value),
          expose: parseExpose(df.expose.value),
          user: df.user.value.trim(),
          hcCmd: df.hcCmd.value.trim(),
          hcInt: df.hcInt.value.trim(),
          entry: parseJsonArr(df.entry.value),
          cmd: parseJsonArr(df.cmd.value),
          labels: lines(df.labels.value),
          withIgnore: df.ignore.checked
        };
      }

      /* ---------- 生成（纯函数）+ 校验提示 ---------- */
      function setListErr(el, errs, head) {
        if (errs && errs.length) {
          el.hidden = false;
          el.textContent = '✗ ' + head + '，已忽略：' + errs.join('；');
        } else {
          el.hidden = true;
        }
      }

      function setArrErr(el, res, name) {
        if (res && res.err) {
          el.hidden = false;
          el.textContent = '✗ ' + name + ' 需为 JSON 字符串数组，例如 ["node", "server.js"]';
        } else {
          el.hidden = true;
        }
      }

      function fillRunTable(tbody, cfg) {
        while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
        runRows(cfg).forEach(function (r) {
          var tr = document.createElement('tr');
          var td1 = document.createElement('td');
          var code1 = document.createElement('code');
          code1.textContent = r[0];
          td1.appendChild(code1);
          var td2 = document.createElement('td');
          var code2 = document.createElement('code');
          code2.textContent = r[1];
          td2.appendChild(code2);
          var td3 = document.createElement('td');
          td3.textContent = r[2];
          tr.appendChild(td1);
          tr.appendChild(td2);
          tr.appendChild(td3);
          tbody.appendChild(tr);
        });
      }

      function fillCmpNote(cfg, style) {
        var b = h('b', null, '');
        var span = h('span', null, '');
        var hasLimit = !!(cfg.mem || cfg.cpus);
        if (style === 'deploy' && hasLimit) {
          b.textContent = 'deploy.resources.limits：';
          span.textContent = 'Compose 规范推荐写法，docker compose v2 与 Swarm 栈均读取；旧版 docker-compose（v1，Python 实现）不识别该字段。';
        } else if (style === 'mem' && hasLimit) {
          b.textContent = 'mem_limit + cpus：';
          span.textContent = 'docker-compose v1 时代的旧语法，docker compose v2 仍兼容；不在 Compose 规范内，Swarm 模式会忽略。';
        } else if (style === 'none' && hasLimit) {
          b.textContent = '资源限制未写入：';
          span.textContent = '当前选择「不写入片段」，docker run 表单里的内存 / CPU 限制被忽略；如需保留，请改用上面两种写法之一。';
        } else {
          b.textContent = '提示：';
          span.textContent = '镜像 / 端口 / 环境变量 / 卷等来自「docker run」标签页；容器命令以列表形式写入 command；stdin_open / tty 对应 -i / -t。';
        }
        while (cmpNote.firstChild) cmpNote.removeChild(cmpNote.firstChild);
        cmpNote.appendChild(b);
        cmpNote.appendChild(span);
      }

      function showWarn(text, modeOut) {
        warnTxt.textContent = text;
        warnWrap.hidden = false;
        modeOut.hidden = true;
      }

      function update() {
        save();
        multiGridWrap.hidden = !df.multi.checked;
        artsWrap.hidden = !df.multi.checked;

        var cfg = readRun();
        var d = readDf();

        setListErr(portMsg, cfg.portErrs, '端口映射格式应为 主机端口:容器端口[/协议]');
        setListErr(volMsg, cfg.volErrs, '卷挂载格式应为 主机路径:容器路径[:ro|rw]');
        setListErr(copyMsg, d.copyErrs, 'COPY 每行需为「源 目标」两个部分');
        setListErr(artMsg, d.multi ? d.artErrs : [], '产物每行需为「源 目标」两个部分');
        setArrErr(entryMsg, d.entry, 'ENTRYPOINT');
        setArrErr(cmdMsg, d.cmd, 'CMD');

        if (curMode === 0) {
          if (!cfg.image) { showWarn('请填写镜像名', outRun); return; }
          warnWrap.hidden = true;
          posixBlk.pre.textContent = genRunPosix(cfg);
          psBlk.pre.textContent = genRunPwsh(cfg);
          fillRunTable(tblBlk.tbody, cfg);
        } else if (curMode === 1) {
          if (!d.base) { showWarn('请填写基础镜像', outDf); return; }
          warnWrap.hidden = true;
          dfBlk.pre.textContent = genDockerfile(d);
          if (d.withIgnore) {
            igBlk.sec.hidden = false;
            igBlk.pre.textContent = DOCKERIGNORE;
          } else {
            igBlk.sec.hidden = true;
          }
        } else {
          if (!cfg.image) { showWarn('请填写镜像名', outCmp); return; }
          warnWrap.hidden = true;
          cmpBlk.pre.textContent = genCompose(cfg, cmp.style.value);
          fillCmpNote(cfg, cmp.style.value);
        }
      }

      /* ---------- 80ms 防抖（禁止 setInterval，只用一次性 setTimeout） ---------- */
      var timer = null;
      function schedule() {
        if (timer) clearTimeout(timer);
        timer = setTimeout(function () { timer = null; update(); }, 80);
      }
      function wire(el) {
        el.addEventListener('input', schedule);
        el.addEventListener('change', schedule);
      }
      [
        run.image, run.name, run.ports, run.envs, run.vols, run.restart,
        run.network, run.user, run.mem, run.cpus, run.workdir,
        run.detach, run.interactive, run.tty, run.extra, run.cmd,
        df.base, df.workdir, df.multi, df.buildImg, df.runImg,
        df.deps, df.copies, df.buildRun, df.arts, df.envs,
        df.expose, df.user, df.hcCmd, df.hcInt, df.entry, df.cmd,
        df.labels, df.ignore, cmp.style
      ].forEach(wire);

      /* ---------- localStorage：落盘 / 恢复 / 重置 ---------- */
      function save() {
        var s = {
          mode: curMode,
          run: {
            image: run.image.value, name: run.name.value,
            ports: run.ports.value, envs: run.envs.value, vols: run.vols.value,
            restart: run.restart.value, network: run.network.value,
            user: run.user.value, mem: run.mem.value, cpus: run.cpus.value,
            workdir: run.workdir.value, d: run.detach.checked,
            i: run.interactive.checked, t: run.tty.checked,
            extra: run.extra.value, cmd: run.cmd.value
          },
          df: {
            base: df.base.value, multi: df.multi.checked,
            build: df.buildImg.value, rt: df.runImg.value,
            workdir: df.workdir.value, deps: df.deps.value,
            copies: df.copies.value, buildRun: df.buildRun.value,
            arts: df.arts.value, envs: df.envs.value, expose: df.expose.value,
            user: df.user.value, hcCmd: df.hcCmd.value, hcInt: df.hcInt.value,
            entry: df.entry.value, cmd: df.cmd.value, labels: df.labels.value,
            ignore: df.ignore.checked
          },
          cmp: { style: cmp.style.value }
        };
        try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) { /* 隐私模式等场景忽略 */ }
      }

      function putText(el, v) { if (typeof v === 'string') el.value = v; }
      function putBool(el, v) { if (typeof v === 'boolean') el.checked = v; }

      function restore() {
        var s = null;
        try { s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { s = null; }
        if (!s || typeof s !== 'object') return 0;
        var r = s.run || {};
        var f = s.df || {};
        var c = s.cmp || {};
        putText(run.image, r.image);
        putText(run.name, r.name);
        putText(run.ports, r.ports);
        putText(run.envs, r.envs);
        putText(run.vols, r.vols);
        putText(run.restart, r.restart);
        putText(run.network, r.network);
        putText(run.user, r.user);
        putText(run.mem, r.mem);
        putText(run.cpus, r.cpus);
        putText(run.workdir, r.workdir);
        putBool(run.detach, r.d);
        putBool(run.interactive, r.i);
        putBool(run.tty, r.t);
        putText(run.extra, r.extra);
        putText(run.cmd, r.cmd);
        putText(df.base, f.base);
        putBool(df.multi, f.multi);
        putText(df.buildImg, f.build);
        putText(df.runImg, f.rt);
        putText(df.workdir, f.workdir);
        putText(df.deps, f.deps);
        putText(df.copies, f.copies);
        putText(df.buildRun, f.buildRun);
        putText(df.arts, f.arts);
        putText(df.envs, f.envs);
        putText(df.expose, f.expose);
        putText(df.user, f.user);
        putText(df.hcCmd, f.hcCmd);
        putText(df.hcInt, f.hcInt);
        putText(df.entry, f.entry);
        putText(df.cmd, f.cmd);
        putText(df.labels, f.labels);
        putBool(df.ignore, f.ignore);
        putText(cmp.style, c.style);
        var m = typeof s.mode === 'number' ? s.mode : 0;
        return (m >= 0 && m <= 2 && m === Math.floor(m)) ? m : 0;
      }

      /* ---------- 载入示例（代表性 Web 服务：node:20-alpine 多阶段 + 3000 + 环境变量 + 卷） ---------- */
      function loadExample() {
        run.image.value = 'node:20-alpine';
        run.name.value = 'web';
        run.ports.value = '3000:3000';
        run.envs.value = 'NODE_ENV=production\nPORT=3000';
        run.vols.value = './data:/app/data';
        run.restart.value = 'always';
        run.network.value = '';
        run.user.value = '';
        run.mem.value = '';
        run.cpus.value = '';
        run.workdir.value = '';
        run.detach.checked = true;
        run.interactive.checked = false;
        run.tty.checked = false;
        run.extra.value = '';
        run.cmd.value = '';

        df.base.value = 'node:20-alpine';
        df.multi.checked = true;
        df.buildImg.value = 'node:20-alpine';
        df.runImg.value = 'node:20-alpine';
        df.workdir.value = '/app';
        df.deps.value = 'npm ci';
        df.copies.value = 'package.json package-lock.json ./\nsrc ./src';
        df.buildRun.value = 'npm run build';
        df.arts.value = 'dist ./dist\nnode_modules ./node_modules';
        df.envs.value = 'NODE_ENV=production';
        df.expose.value = '3000';
        df.user.value = 'node';
        df.hcCmd.value = 'wget -q --spider http://localhost:3000/health || exit 1';
        df.hcInt.value = '30s';
        df.entry.value = '["node", "dist/server.js"]';
        df.cmd.value = '';
        df.labels.value = 'org.opencontainers.image.title=web';
        df.ignore.checked = true;

        cmp.style.value = 'deploy';
        save();
        update();
        miniToast('已载入示例配置');
      }

      /* ---------- 重置 ---------- */
      function resetAll() {
        [
          run.image, run.name, run.ports, run.envs, run.vols, run.network,
          run.user, run.mem, run.cpus, run.workdir, run.extra, run.cmd,
          df.base, df.buildImg, df.runImg, df.workdir, df.deps, df.copies,
          df.buildRun, df.arts, df.envs, df.expose, df.user, df.hcCmd,
          df.hcInt, df.entry, df.cmd, df.labels
        ].forEach(function (el) { el.value = ''; });
        run.restart.value = '';
        [run.detach, run.interactive, run.tty, df.multi, df.ignore].forEach(function (el) {
          el.checked = false;
        });
        cmp.style.value = 'none';
        try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
        setMode(0);
      }

      /* ---------- 组装与启动 ---------- */
      var bExample = makeBtn('载入示例', true);
      bExample.addEventListener('click', loadExample);
      var bReset = makeBtn('重置');
      bReset.addEventListener('click', function () {
        resetAll();
        miniToast('已重置表单');
      });

      body.appendChild(tabs);
      body.appendChild(btnRow(bExample, bReset));
      body.appendChild(formRun);
      body.appendChild(formDf);
      body.appendChild(formCmp);
      body.appendChild(pv);

      setMode(restore());
    }
  };
})();
