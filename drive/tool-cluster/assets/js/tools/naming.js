/* =====================================================
 * Fuo Tools · 命名生成器（F2 · assets/js/tools/naming.js）
 * -----------------------------------------------------
 * 输入中文含义（或英文短语）→ 最长匹配分词 → 六种命名风格。
 * 全部在浏览器本地完成，词典内嵌，无任何网络请求；
 * 唯一出网点：用户主动点击「AI 生成更多候选」（window.FUO_AI）。
 * 安全约定：用户输入 / AI 返回内容只经 textContent / value 写入 DOM，
 *          不做 innerHTML 拼接，无 eval / new Function。
 * ===================================================== */
;(function () {
  'use strict';

  /* =====================================================
   * 一、内嵌中英词典（常用开发词汇，200+ 条）
   * 值可以含空格（如 'rate limit'），使用时按空格切分为多个词。
   * ===================================================== */
  var DICT = {
    /* --- 账号 / 用户 --- */
    '用户': 'user', '账号': 'account', '登录': 'login', '注册': 'register',
    '密码': 'password', '邮箱': 'email', '手机': 'mobile', '地址': 'address',
    '用户名': 'username', '昵称': 'nickname', '头像': 'avatar', '性别': 'gender',
    '生日': 'birthday', '姓名': 'name', '身份证': 'id card', '邀请': 'invite',
    /* --- 交易 / 电商 --- */
    '订单': 'order', '支付': 'pay', '退款': 'refund', '商品': 'product',
    '购物车': 'cart', '库存': 'stock', '金额': 'amount', '价格': 'price',
    '等级': 'level', '积分': 'point', '余额': 'balance', '优惠券': 'coupon',
    '发票': 'invoice', '物流': 'logistics', '配送': 'delivery', '仓库': 'warehouse',
    '供应商': 'supplier', '客户': 'customer', '合同': 'contract', '审批': 'approval',
    '折扣': 'discount', '税': 'tax', '运费': 'shipping', '重量': 'weight',
    /* --- 消息 / 内容 --- */
    '消息': 'message', '通知': 'notification', '文件': 'file', '上传': 'upload',
    '下载': 'download', '导入': 'import', '导出': 'export', '评论': 'comment',
    '点赞': 'like', '分享': 'share', '关注': 'follow', '群组': 'group',
    '频道': 'channel', '主题': 'theme', '内容': 'content', '文章': 'article',
    '页面': 'page', '菜单': 'menu', '按钮': 'button', '输入': 'input',
    '输出': 'output', '表单': 'form', '表格': 'table', '列表': 'list',
    '详情': 'detail', '摘要': 'summary', '描述': 'description', '标题': 'title',
    '作者': 'author', '来源': 'source', '目标': 'target', '类型': 'type',
    '值': 'value', '键': 'key', '索引': 'index', '范围': 'range',
    '标签': 'tag', '分类': 'category', '收藏': 'favorite', '历史': 'history',
    '记录': 'record', '文本': 'text', '图片': 'image', '视频': 'video',
    '搜索': 'search', '过滤': 'filter', '排序': 'sort', '分页': 'pagination',
    '音频': 'audio', '链接': 'link', '富文本': 'rich text', '标识': 'identifier',
    /* --- 统计 / 状态 --- */
    '统计': 'statistics', '报表': 'report', '日志': 'log', '时间': 'time',
    '日期': 'date', '时间戳': 'timestamp', '开始': 'start', '结束': 'end',
    '状态': 'status', '结果': 'result', '错误': 'error', '成功': 'success',
    '失败': 'fail', '重试': 'retry', '超时': 'timeout', '限流': 'rate limit',
    '队列': 'queue', '任务': 'task', '调度': 'schedule', '项目': 'project',
    '团队': 'team', '成员': 'member', '角色': 'role', '权限': 'permission',
    '组织': 'organization', '部门': 'department', '总数': 'total', '平均': 'average',
    '最大': 'max', '最小': 'min', '数量': 'quantity', '计数': 'count',
    '频率': 'frequency', '周期': 'cycle', '速率': 'rate', '次数': 'count',
    /* --- 校验 / 安全 --- */
    '启用': 'enable', '禁用': 'disable', '校验': 'validate', '加密': 'encrypt',
    '解密': 'decrypt', '签名': 'sign', '令牌': 'token', '会话': 'session',
    '刷新': 'refresh', '过期': 'expire', '唯一': 'unique', '默认': 'default',
    '自定义': 'custom', '临时': 'temp', '备份': 'backup', '恢复': 'restore',
    '同步': 'sync', '密钥': 'secret key', '公钥': 'public key', '私钥': 'private key',
    '白名单': 'whitelist', '黑名单': 'blacklist', '验证码': 'captcha', '二维码': 'qrcode',
    '有效': 'valid', '无效': 'invalid', '可用': 'available', '必填': 'required',
    '可选': 'optional', '风控': 'risk control', '审核': 'review',
    /* --- 技术 / 运维 --- */
    '版本': 'version', '环境': 'environment', '生产': 'production', '测试': 'test',
    '开发': 'develop', '本地': 'local', '远程': 'remote', '在线': 'online',
    '离线': 'offline', '网络': 'network', '请求': 'request', '响应': 'response',
    '服务': 'service', '接口': 'api', '客户端': 'client', '服务器': 'server',
    '主机': 'host', '端口': 'port', '域名': 'domain', '路径': 'path',
    '参数': 'param', '查询': 'query', '数据': 'data', '信息': 'info',
    '名称': 'name', '编号': 'number', '顺序': 'order', '配置': 'config',
    '缓存': 'cache', '数据库': 'database', '字段': 'field', '依赖': 'dependency',
    '构建': 'build', '部署': 'deploy', '发布': 'release', '回滚': 'rollback',
    '监控': 'monitor', '告警': 'alert', '指标': 'metric', '链路': 'trace',
    '追踪': 'tracking', '健康检查': 'health check', '流程': 'workflow', '节点': 'node',
    '模板': 'template', '推送': 'push', '订阅': 'subscribe', '事件': 'event',
    '回调': 'callback', '钩子': 'hook', '组件': 'component', '插件': 'plugin',
    '模块': 'module', '实例': 'instance', '工厂': 'factory', '代理': 'proxy',
    '网关': 'gateway', '路由': 'route', '重定向': 'redirect', '重连': 'reconnect',
    '断开': 'disconnect', '连接': 'connection', '线程': 'thread', '进程': 'process',
    '内存': 'memory', '磁盘': 'disk', '带宽': 'bandwidth', '延迟': 'delay',
    '迁移': 'migration', '脚本': 'script', '命令': 'command', '终端': 'terminal',
    '控制台': 'console', '提醒': 'reminder', '定时器': 'timer', '间隔': 'interval',
    '截止': 'deadline', '快捷键': 'shortcut', '剪贴板': 'clipboard', '焦点': 'focus',
    '光标': 'cursor', '滚动': 'scroll', '加载': 'load', '渲染': 'render',
    '序列化': 'serialize', '反序列化': 'deserialize', '首页': 'home', '仪表盘': 'dashboard',
    '全局': 'global', '当前': 'current', '下一个': 'next', '上一个': 'previous',
    '深度': 'depth', '尺寸': 'size', '大小': 'size', '颜色': 'color', '语言': 'language',
    '国家': 'country', '省份': 'province', '城市': 'city', '地区': 'region',
    '简介': 'intro',
    /* --- 动作 --- */
    '创建': 'create', '新建': 'create', '删除': 'delete', '移除': 'remove',
    '更新': 'update', '修改': 'modify', '获取': 'get', '保存': 'save',
    '提交': 'submit', '取消': 'cancel', '确认': 'confirm', '发送': 'send',
    '接收': 'receive', '解析': 'parse', '转换': 'convert', '格式化': 'format',
    '生成': 'generate', '计算': 'calculate', '检查': 'check', '验证': 'verify',
    '批处理': 'batch', '批量': 'batch', '完成': 'finish', '应用': 'application',
    '申请': 'application', '初始化': 'init', '安装': 'install', '卸载': 'uninstall',
    '停止': 'stop', '暂停': 'pause', '继续': 'resume', '重置': 'reset',
    '清空': 'clear', '预览': 'preview', '全屏': 'fullscreen', '折叠': 'collapse',
    '展开': 'expand', '优化': 'optimize', '打印': 'print', '编辑': 'edit',
    '注销': 'logout', '登出': 'logout', '退出': 'exit',
    /* --- 程序语言词汇 --- */
    '数字': 'number', '布尔': 'boolean', '字符串': 'string', '数组': 'array',
    '对象': 'object', '函数': 'function', '变量': 'variable', '常量': 'constant',
    '类': 'class', '方法': 'method', '属性': 'property', '父': 'parent',
    '子': 'child', '行': 'row', '列': 'column', '树': 'tree',
    '图': 'graph', '层': 'layer', '池': 'pool', '现代': 'modern',
    '国际': 'international', '存在': 'exist'
  };

  /* 动词集合：用于「已」过去式与复数判断 */
  var VERBS = {
    pay: 1, register: 1, create: 1, delete: 1, remove: 1, update: 1, modify: 1,
    get: 1, save: 1, submit: 1, cancel: 1, confirm: 1, send: 1, receive: 1,
    parse: 1, convert: 1, format: 1, generate: 1, calculate: 1, check: 1,
    verify: 1, validate: 1, encrypt: 1, decrypt: 1, sign: 1, enable: 1,
    disable: 1, refresh: 1, expire: 1, upload: 1, download: 1, import: 1,
    export: 1, login: 1, logout: 1, start: 1, end: 1, stop: 1, pause: 1,
    resume: 1, retry: 1, sync: 1, build: 1, deploy: 1, release: 1, develop: 1,
    test: 1, track: 1, optimize: 1, initialize: 1, install: 1, uninstall: 1,
    finish: 1, follow: 1, apply: 1, monitor: 1, deliver: 1, approve: 1, like: 1,
    share: 1, comment: 1, push: 1, subscribe: 1, connect: 1, disconnect: 1,
    reconnect: 1, load: 1, render: 1, redirect: 1, reset: 1, clear: 1, expand: 1,
    collapse: 1, preview: 1, serialize: 1, deserialize: 1, fail: 1, edit: 1,
    review: 1, exist: 1
  };

  /* 类或类型场景需要去掉的开头动词（CRUD 类，避免「创建申请 → Application」） */
  var STRIP = {
    create: 1, get: 1, delete: 1, remove: 1, update: 1, modify: 1, save: 1,
    submit: 1, cancel: 1, confirm: 1, send: 1, receive: 1, parse: 1, convert: 1,
    generate: 1, calculate: 1, check: 1, verify: 1, validate: 1, encrypt: 1,
    decrypt: 1, sign: 1, enable: 1, disable: 1, refresh: 1, upload: 1,
    download: 1, import: 1, export: 1, register: 1, login: 1, logout: 1,
    start: 1, stop: 1, pause: 1, resume: 1, build: 1, deploy: 1, release: 1,
    develop: 1, initialize: 1, finish: 1
  };

  /* 不规则过去式 */
  var PAST_IRREG = {
    pay: 'paid', send: 'sent', build: 'built', get: 'got', run: 'ran',
    begin: 'began', go: 'went', take: 'took', write: 'wrote', find: 'found',
    buy: 'bought', sell: 'sold', meet: 'met', keep: 'kept', leave: 'left',
    lose: 'lost', sit: 'sat', stand: 'stood', tell: 'told', think: 'thought',
    spend: 'spent'
  };
  /* 规则例外（重音不在末音节 / 约定俗成） */
  var PAST_EXC = {
    edit: 'edited', develop: 'developed', login: 'loggedIn', logout: 'loggedOut',
    reset: 'reset'
  };
  /* 不规则复数 */
  var PLURAL_IRREG = {
    person: 'people', man: 'men', woman: 'women', child: 'children',
    index: 'indices', mouse: 'mice', foot: 'feet', tooth: 'teeth', goose: 'geese'
  };
  /* 不可数（不加 s） */
  var PLURAL_SKIP = { data: 1, info: 1 };

  /* 布尔含义 → 前缀 */
  var BOOL_PREFIX = { '是否': 'is', '有无': 'has', '能否': 'can' };
  /* 复数触发词（触发末尾名词复数；值为其英文，空串表示不输出词） */
  var PLURAL_MARK2 = { '全部': 'all', '所有': 'all', '多个': '' };
  /* 单字标记 */
  var MARKERS = { '的': 'skip', '已': 'past', '们': 'plural' };
  /* 常用单字映射 */
  var CHAR_MAP = { '率': 'rate', '数': 'count', '号': 'no', '码': 'code' };

  /* 命名类型 → 推荐风格 */
  var TYPES = [
    { k: 'var', label: '变量', rec: 'camelCase' },
    { k: 'fn', label: '函数', rec: 'camelCase' },
    { k: 'cls', label: '类或类型', rec: 'PascalCase' },
    { k: 'const', label: '常量', rec: 'UPPER_SNAKE_CASE' },
    { k: 'file', label: '文件名', rec: 'kebab-case' },
    { k: 'dbt', label: '数据库表', rec: 'snake_case' },
    { k: 'dbc', label: '数据库列', rec: 'snake_case' },
    { k: 'css', label: 'CSS 类名', rec: 'kebab-case' }
  ];
  var STYLE_ORDER = ['camelCase', 'snake_case', 'PascalCase', 'kebab-case', 'UPPER_SNAKE_CASE', 'UPPER-KEBAB-CASE'];

  var AI_SYSTEM = '你是资深程序员起名助手，根据中文含义生成英文命名候选。只输出一个 JSON 数组本身：不要解释、不要 markdown 代码块、不要任何其它文字。数组包含 5~8 个对象，每个对象形如 {"name":"英文标识符","style":"camelCase|snake_case|PascalCase|kebab-case|CONSTANT_CASE 之一","reason":"20 字以内的中文理由"}，name 必须是合法的英文标识符。';

  /* 提示条图标（常量字符串，非用户内容） */
  var IC_WARN = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 4.2 21 19.4H3L12 4.2Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/><path d="M12 10.2v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="16.9" r="1.05" fill="currentColor"/></svg>';
  var IC_ERR = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 7.8v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="16.2" r="1.05" fill="currentColor"/></svg>';

  /* =====================================================
   * 二、小工具函数（DOM / 剪贴板 / 提示）
   * ===================================================== */
  function h(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function btn(text, primary) {
    var b = h('button', 'tbtn' + (primary ? ' is-primary' : ''), text);
    b.type = 'button';
    b.style.minHeight = '36px'; /* 触控目标 ≥36px */
    return b;
  }

  function field(labelText, ctrl) {
    var w = h('label', 'tf');
    w.appendChild(h('span', 'tf-label mono', labelText));
    w.appendChild(ctrl);
    return w;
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

  function miniToast(text) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(miniToast._t);
    miniToast._t = setTimeout(function () { el.hidden = true; }, 1600);
  }

  function copyBtn(text) {
    var b = btn('复制');
    b.addEventListener('click', function () {
      copyText(text, function (good) {
        miniToast(good ? '已复制 ' + text : '复制失败，请手动选择');
      });
    });
    return b;
  }

  /* =====================================================
   * 三、分词与风格转换（纯本地，无网络）
   * ===================================================== */
  var DICT_KEYS = (function () {
    var a = Object.keys(DICT);
    a.sort(function (x, y) { return y.length - x.length; });
    return a;
  })();
  var DICT_MAX = DICT_KEYS[0].length;

  /* 从 rest 开头找最长词典词 */
  function matchDict(rest) {
    var top = Math.min(DICT_MAX, rest.length);
    for (var L = top; L >= 1; L--) {
      var cand = rest.substr(0, L);
      if (DICT[cand]) return cand;
    }
    return '';
  }

  function pastTense(w) {
    if (PAST_IRREG[w]) return PAST_IRREG[w];
    if (PAST_EXC[w]) return PAST_EXC[w];
    if (/e$/.test(w)) return w + 'd';                                   /* enable → enabled */
    if (/[^aeiouy]y$/.test(w)) return w.slice(0, -1) + 'ied';           /* verify → verified */
    if (/[^aeiou][aeiou][bcdfgklmnptv]$/.test(w)) return w + w.charAt(w.length - 1) + 'ed'; /* submit → submitted */
    return w + 'ed';
  }

  function pluralize(w) {
    if (PLURAL_IRREG[w]) return PLURAL_IRREG[w];
    if (PLURAL_SKIP[w]) return w;
    if (/(s|x|z|ch|sh)$/.test(w)) return w + 'es';                     /* address → addresses */
    if (/[^aeiouy]y$/.test(w)) return w.slice(0, -1) + 'ies';           /* category → categories */
    return w + 's';
  }

  /* 单块（无标点 / 空白的连续串）内的最长匹配分词 */
  function segmentBlock(block, tokens, st, typeKey) {
    if (!block) return;
    var i = 0, uBuf = '';
    function flushU() {
      if (uBuf) { tokens.push({ zh: uBuf, words: [uBuf], unknown: true }); uBuf = ''; }
    }
    while (i < block.length) {
      var rest = block.substr(i);
      var mk = matchDict(rest);
      if (mk) {
        flushU();
        tokens.push({ zh: mk, words: DICT[mk].split(' ') });
        i += mk.length;
        continue;
      }
      var two = rest.substr(0, 2);
      if (BOOL_PREFIX[two]) {
        flushU();
        st.bool = BOOL_PREFIX[two];
        st.boolZh = two;
        i += 2;
        continue;
      }
      if (PLURAL_MARK2.hasOwnProperty(two)) {
        flushU();
        st.plural = true;
        if (PLURAL_MARK2[two]) tokens.push({ zh: two, words: [PLURAL_MARK2[two]] });
        i += 2;
        continue;
      }
      var ch = block.charAt(i);
      if (ch === '化') { /* 附加到上一个英文词：standard → standardize */
        var pi = tokens.length - 1, prev = null;
        while (pi >= 0) { if (!tokens[pi].unknown) { prev = tokens[pi]; break; } pi--; }
        if (!uBuf && prev && /^[a-z]+$/i.test(prev.words[prev.words.length - 1])) {
          prev.words[prev.words.length - 1] += 'ize';
          i++;
          continue;
        }
        uBuf += ch;
        i++;
        continue;
      }
      if (MARKERS[ch]) {
        flushU();
        var kind = MARKERS[ch];
        if (kind === 'past') st.past = true;
        else if (kind === 'plural') st.plural = true;
        i++;
        continue;
      }
      if (CHAR_MAP[ch]) {
        flushU();
        tokens.push({ zh: ch, words: [CHAR_MAP[ch]] });
        i++;
        continue;
      }
      if (ch === '表') { /* 按类型决定 list / table */
        flushU();
        var tword = (typeKey === 'dbt' || typeKey === 'dbc') ? 'table' : 'list';
        tokens.push({ zh: ch, words: [tword] });
        i++;
        continue;
      }
      if (/[A-Za-z0-9]/.test(ch)) { /* 中英混输：英文段原样成词 */
        var run = rest.match(/^[A-Za-z0-9]+/)[0];
        flushU();
        tokens.push({ zh: run, words: [run.toLowerCase()] });
        i += run.length;
        continue;
      }
      uBuf += ch;
      i++;
    }
    flushU();
  }

  /* 主分析：raw 输入 + 命名类型 → 词序列 + 各类标记 */
  function analyze(raw, typeKey) {
    var isZh = /[\u4e00-\u9fff]/.test(raw);
    var tokens = [];
    var st = { bool: '', boolZh: '', past: false, plural: false };
    var i;

    if (isZh) {
      var blocks = raw.split(/[^\u4e00-\u9fffA-Za-z0-9]+/);
      for (i = 0; i < blocks.length; i++) segmentBlock(blocks[i], tokens, st, typeKey);
    } else {
      /* 英文短语：按分隔符与驼峰边界切词，跳过翻译 */
      var ws = raw.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/);
      for (i = 0; i < ws.length; i++) {
        if (ws[i]) tokens.push({ zh: ws[i], words: [ws[i].toLowerCase()] });
      }
    }

    /* 1) 「已」→ 第一个动词过去式 */
    var pastInfo = '';
    if (st.past) {
      outer1:
      for (var p1 = 0; p1 < tokens.length; p1++) {
        if (tokens[p1].unknown) continue;
        for (var q1 = 0; q1 < tokens[p1].words.length; q1++) {
          var wv = tokens[p1].words[q1];
          if (VERBS[wv]) {
            tokens[p1].words[q1] = pastTense(wv);
            pastInfo = wv + ' → ' + tokens[p1].words[q1];
            break outer1;
          }
        }
      }
    }

    /* 2) 布尔含义 → is / has / can 前缀 */
    if (st.bool) tokens.unshift({ zh: st.boolZh, words: [st.bool] });

    /* 3) 复数：们 / 多个 / 全部 / 所有 触发，数据库表总是复数 */
    var pluralInfo = '';
    if (st.plural || typeKey === 'dbt') {
      outer2:
      for (var p2 = tokens.length - 1; p2 >= 0; p2--) {
        if (tokens[p2].unknown) continue;
        for (var q2 = tokens[p2].words.length - 1; q2 >= 0; q2--) {
          var wv2 = tokens[p2].words[q2];
          if (!VERBS[wv2]) {
            tokens[p2].words[q2] = pluralize(wv2);
            pluralInfo = wv2 + ' → ' + tokens[p2].words[q2];
            break outer2;
          }
        }
      }
    }

    /* 4) 类或类型：去掉开头的动词（创建退款申请 → RefundApplication） */
    if (typeKey === 'cls') {
      while (tokens.length > 1 &&
             !tokens[0].unknown &&
             tokens[0].words.length === 1 &&
             STRIP[tokens[0].words[0]]) {
        tokens.shift();
      }
    }

    /* 5) 展平成词序列 */
    var words = [];
    for (var f1 = 0; f1 < tokens.length; f1++) {
      for (var f2 = 0; f2 < tokens[f1].words.length; f2++) {
        words.push(tokens[f1].words[f2]);
      }
    }
    return {
      words: words, tokens: tokens, isZh: isZh,
      boolPrefix: st.bool, boolZh: st.boolZh,
      pastInfo: pastInfo, pluralInfo: pluralInfo
    };
  }

  function capOne(w) {
    if (/^[a-z]/.test(w)) return w.charAt(0).toUpperCase() + w.slice(1);
    return w;
  }
  function lowOne(w) {
    if (/^[A-Z]/.test(w)) return w.charAt(0).toLowerCase() + w.slice(1);
    return w;
  }

  function toStyle(words, style) {
    var i, out;
    if (!words.length) return '';
    if (style === 'camelCase') {
      out = lowOne(words[0]);
      for (i = 1; i < words.length; i++) out += capOne(words[i]);
      return out;
    }
    if (style === 'PascalCase') {
      out = '';
      for (i = 0; i < words.length; i++) out += capOne(words[i]);
      return out;
    }
    if (style === 'snake_case') {
      out = [];
      for (i = 0; i < words.length; i++) out.push(lowOne(words[i]));
      return out.join('_');
    }
    if (style === 'kebab-case') {
      out = [];
      for (i = 0; i < words.length; i++) out.push(lowOne(words[i]));
      return out.join('-');
    }
    if (style === 'UPPER_SNAKE_CASE') {
      out = [];
      for (i = 0; i < words.length; i++) out.push(lowOne(words[i]).toUpperCase());
      return out.join('_');
    }
    if (style === 'UPPER-KEBAB-CASE') {
      out = [];
      for (i = 0; i < words.length; i++) out.push(lowOne(words[i]).toUpperCase());
      return out.join('-');
    }
    return words.join('');
  }

  /* 推荐风格排第一，其余按固定顺序 */
  function orderedStyles(rec) {
    var rest = STYLE_ORDER.slice();
    var at = rest.indexOf(rec);
    if (at > 0) {
      rest.splice(at, 1);
      rest.unshift(rec);
    }
    return rest;
  }

  function extractJsonArray(reply) {
    if (reply == null) return null;
    var s = String(reply);
    var a = s.indexOf('[');
    var b = s.lastIndexOf(']');
    if (a < 0 || b <= a) return null;
    try {
      var v = JSON.parse(s.slice(a, b + 1));
      return Array.isArray(v) ? v : null;
    } catch (e) { return null; }
  }

  /* =====================================================
   * 四、工具定义与界面渲染
   * ===================================================== */
  function render(body) {
    /* ----- 控件 ----- */
    var input = document.createElement('input');
    input.type = 'text';
    input.className = 'tf-input';
    input.placeholder = '如：用户订单列表 / 是否已启用 / user order list';
    input.setAttribute('autocomplete', 'off');

    var sel = document.createElement('select');
    sel.className = 'tf-input';
    TYPES.forEach(function (t) {
      var o = document.createElement('option');
      o.value = t.k;
      o.textContent = t.label + ' · ' + t.rec;
      sel.appendChild(o);
    });

    var extra = document.createElement('textarea');
    extra.className = 'tf-area';
    extra.rows = 2;
    extra.placeholder = '可选：业务背景 / 技术栈 / 团队约定（仅 AI 模式使用，本地生成忽略）';

    /* ----- 按钮 ----- */
    var bGen = btn('生成命名', true);
    var bAi = btn('AI 生成更多候选');
    bAi.hidden = true;
    var aiNote = h('span', 'tf-msg', '点击后会把输入内容发送给站点 AI 服务');
    aiNote.hidden = true;

    /* ----- 结果区 ----- */
    var errP = h('p', 'tf-msg is-err');
    errP.hidden = true;

    var resultBox = h('div');
    resultBox.setAttribute('aria-live', 'polite');
    resultBox.setAttribute('aria-label', '命名结果');

    var tableWrap = h('div', 'tc-table-wrap');
    tableWrap.hidden = true;
    var table = document.createElement('table');
    table.className = 'tc-table';
    var thead = document.createElement('thead');
    var htr = document.createElement('tr');
    ['风格', '命名', '操作'].forEach(function (s) {
      var th = document.createElement('th');
      th.textContent = s;
      htr.appendChild(th);
    });
    thead.appendChild(htr);
    var tbody = document.createElement('tbody');
    table.appendChild(thead);
    table.appendChild(tbody);
    tableWrap.appendChild(table);

    var kv = h('dl', 'tc-kv');
    kv.hidden = true;

    var warnBox = h('div', 'tc-alert is-warn');
    warnBox.innerHTML = IC_WARN;
    var warnTxt = h('span');
    var warnFrag = h('b');
    warnBox.appendChild(warnTxt);
    warnBox.appendChild(warnFrag);
    warnBox.hidden = true;

    resultBox.appendChild(tableWrap);
    resultBox.appendChild(kv);
    resultBox.appendChild(warnBox);

    /* ----- AI 候选区 ----- */
    var aiBox = h('div');
    aiBox.setAttribute('aria-live', 'polite');
    aiBox.setAttribute('aria-label', 'AI 候选结果');
    var aiErr = h('div', 'tc-alert is-err');
    aiErr.innerHTML = IC_ERR;
    var aiErrTxt = h('span');
    aiErr.appendChild(aiErrTxt);
    aiErr.hidden = true;
    var aiRaw = h('pre', 'tf-out mono');
    aiRaw.hidden = true;
    var aiRows = h('div', 'tc-rows');
    aiRows.hidden = true;
    aiBox.appendChild(aiErr);
    aiBox.appendChild(aiRaw);
    aiBox.appendChild(aiRows);

    /* ----- 逻辑 ----- */
    function currentType() {
      for (var i = 0; i < TYPES.length; i++) {
        if (TYPES[i].k === sel.value) return TYPES[i];
      }
      return TYPES[0];
    }

    function addStyleRow(style, value, recommended) {
      var tr = document.createElement('tr');
      var td1 = document.createElement('td');
      td1.appendChild(document.createTextNode(style));
      if (recommended) {
        td1.appendChild(document.createTextNode(' '));
        td1.appendChild(h('span', 'tc-chip is-ok', '推荐'));
      }
      var td2 = document.createElement('td');
      var code = document.createElement('code');
      code.textContent = value;
      td2.appendChild(code);
      var td3 = document.createElement('td');
      td3.appendChild(copyBtn(value));
      tr.appendChild(td1);
      tr.appendChild(td2);
      tr.appendChild(td3);
      tbody.appendChild(tr);
    }

    function generate(showEmptyErr) {
      var raw = input.value.trim();
      errP.hidden = true;
      warnBox.hidden = true;
      if (!raw) {
        tableWrap.hidden = true;
        kv.hidden = true;
        if (showEmptyErr) {
          errP.textContent = '请输入中文含义（或英文短语）后再生成。';
          errP.hidden = false;
        }
        return;
      }
      var t = currentType();
      var r = analyze(raw, t.k);
      if (!r.words.length) {
        tableWrap.hidden = true;
        kv.hidden = true;
        errP.textContent = '未能从输入中识别出内容，请换一种说法。';
        errP.hidden = false;
        return;
      }

      var styles = orderedStyles(t.rec);
      tbody.innerHTML = '';
      for (var i = 0; i < styles.length; i++) {
        addStyleRow(styles[i], toStyle(r.words, styles[i]), i === 0);
      }
      tableWrap.hidden = false;

      /* 分词信息 */
      kv.innerHTML = '';
      var segStr;
      if (r.isZh) {
        var pairs = [];
        r.tokens.forEach(function (tk) { pairs.push(tk.zh + ' → ' + tk.words.join(' ')); });
        segStr = pairs.join('，');
      } else {
        segStr = r.words.join(' · ');
      }
      kv.appendChild(h('dt', null, '分词结果'));
      kv.appendChild(h('dd', null, segStr));
      kv.appendChild(h('dt', null, '推荐风格'));
      kv.appendChild(h('dd', null, t.rec + '（' + t.label + '）'));
      if (r.boolPrefix) {
        kv.appendChild(h('dt', null, '布尔前缀'));
        kv.appendChild(h('dd', null, r.boolPrefix + '（' + r.boolZh + '）'));
      }
      if (r.pastInfo) {
        kv.appendChild(h('dt', null, '过去式'));
        kv.appendChild(h('dd', null, r.pastInfo));
      }
      if (r.pluralInfo) {
        kv.appendChild(h('dt', null, '复数'));
        kv.appendChild(h('dd', null, r.pluralInfo));
      }
      kv.hidden = false;

      var frags = [];
      r.tokens.forEach(function (tk) { if (tk.unknown) frags.push(tk.zh); });
      if (frags.length) {
        warnTxt.textContent = '以下片段未在本地词典中找到，已原样保留：';
        warnFrag.textContent = frags.join('、');
        warnBox.hidden = false;
      }
    }

    /* ----- AI ----- */
    function resetAiBtn() {
      bAi.disabled = false;
      bAi.textContent = 'AI 生成更多候选';
    }

    function aiFail(msg, reply) {
      aiErrTxt.textContent = msg;
      aiErr.hidden = false;
      if (reply != null) {
        aiRaw.textContent = reply;
        aiRaw.hidden = false;
      } else {
        aiRaw.hidden = true;
      }
      aiRows.hidden = true;
      aiRows.innerHTML = '';
    }

    function aiGenerate() {
      var raw = input.value.trim();
      if (!raw) {
        errP.textContent = '请先输入中文含义，再使用 AI 生成。';
        errP.hidden = false;
        input.focus();
        return;
      }
      var t = currentType();
      bAi.disabled = true;
      bAi.textContent = 'AI 生成中…';
      aiErr.hidden = true;
      aiRaw.hidden = true;
      aiRows.hidden = true;
      aiRows.innerHTML = '';

      var usr = '中文含义：' + raw + '\n命名类型：' + t.label + '（推荐风格：' + t.rec + '）';
      var ex = extra.value.trim();
      if (ex) usr += '\n补充说明：' + ex;

      window.FUO_AI.chat({
        system: AI_SYSTEM,
        messages: [{ role: 'user', content: usr }]
      }).then(function (reply) {
        resetAiBtn();
        var arr = extractJsonArray(reply);
        var items = [];
        var i;
        if (arr) {
          for (i = 0; i < arr.length && items.length < 8; i++) {
            var it = arr[i];
            if (it && typeof it.name === 'string' && it.name.trim()) {
              items.push({
                name: it.name.trim(),
                style: typeof it.style === 'string' ? it.style : '',
                reason: typeof it.reason === 'string' ? it.reason : ''
              });
            }
          }
        }
        if (!items.length) {
          aiFail('AI 返回格式异常', reply);
          return;
        }
        for (i = 0; i < items.length; i++) {
          (function (cand) {
            var row = h('div', 'tc-row');
            var b = h('b');
            var code = document.createElement('code');
            code.textContent = cand.name;
            b.appendChild(code);
            b.appendChild(document.createTextNode(' '));
            b.appendChild(copyBtn(cand.name));
            row.appendChild(b);
            row.appendChild(h('span', null, (cand.style ? cand.style + ' — ' : '') + cand.reason));
            aiRows.appendChild(row);
          })(items[i]);
        }
        aiRows.hidden = false;
      }, function (e) {
        resetAiBtn();
        aiFail('AI 请求失败：' + (e && e.message ? e.message : '网络异常'), null);
      });
    }

    /* ----- 事件 ----- */
    var deb = null;
    bGen.addEventListener('click', function () {
      clearTimeout(deb);
      generate(true);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(deb);
        generate(true);
      }
    });
    input.addEventListener('input', function () { /* 120ms debounce 即时生成 */
      clearTimeout(deb);
      deb = setTimeout(function () { generate(false); }, 120);
    });
    sel.addEventListener('change', function () {
      clearTimeout(deb);
      generate(false);
    });
    bAi.addEventListener('click', aiGenerate);

    /* AI 按钮默认隐藏，仅后端可用时显示（沙盒无后端 → 隐藏） */
    if (window.FUO_AI && typeof window.FUO_AI.available === 'function') {
      window.FUO_AI.available().then(function (ok) {
        if (ok) {
          bAi.hidden = false;
          aiNote.hidden = false;
        }
      }, function () { /* 探测失败保持隐藏 */ });
    }

    /* ----- 组装 ----- */
    body.appendChild(field('中文含义 / 英文短语', input));
    body.appendChild(field('命名类型', sel));
    body.appendChild(field('补充说明（可选）', extra));
    var row = h('div', 'tbtn-row');
    row.appendChild(bGen);
    row.appendChild(bAi);
    row.appendChild(aiNote);
    body.appendChild(row);
    body.appendChild(errP);
    body.appendChild(resultBox);
    body.appendChild(aiBox);
  }

  /* =====================================================
   * 五、注册（tool-page.js v9 合并 FUO_TOOL_DEFS 后调用 render）
   * ===================================================== */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.naming = {
    name: '命名生成器',
    tone: 'tone-teal',
    desc: '输入中文含义，生成 camelCase / snake_case / PascalCase 等命名，内置词典离线可用',
    svg: '<path d="M4.5 4.5h7.9l7.6 7.6-7.9 7.9-7.6-7.6V4.5Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/><circle cx="8.8" cy="8.8" r="1.3" fill="currentColor"/>',
    render: render
  };
})();
