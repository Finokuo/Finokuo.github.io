/* =====================================================
 * Fuo Tools · HTTP 状态码速查（slug: httpstatus）
 * 1xx-5xx 全部标准状态码：含义、RFC 依据、缓存与重试语义。
 * 纯静态数据 + 本地搜索过滤：无网络请求、无依赖、无 eval。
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

  function makeInput(placeholder, width) {
    var el = document.createElement('input');
    el.type = 'text';
    el.className = 'tf-input';
    el.spellcheck = false;
    if (placeholder) el.placeholder = placeholder;
    if (width) el.style.width = width;
    return el;
  }

  /* =====================================================
   * 数据：code / name / cn / rfc / desc / cache / retry / scene
   * cache: 可缓存 | 不可缓存 | 视情况
   * retry: 可重试 | 不可重试 | 需退避 | 视情况
   * ===================================================== */
  var CODES = [
    /* ---------- 1xx 信息 ---------- */
    { code: 100, name: 'Continue', cn: '继续', rfc: 'RFC 9110',
      desc: '服务器已收到请求头，客户端可以继续发送请求体。通常由客户端在发送大请求体前用 Expect: 100-continue 探测，避免被服务器提前拒绝。',
      cache: '不可缓存', retry: '不适用', scene: ['expect', '握手', '大请求体', '探测'] },
    { code: 101, name: 'Switching Protocols', cn: '切换协议', rfc: 'RFC 9110',
      desc: '服务器同意按客户端请求切换协议，最常见于 WebSocket 握手（Upgrade: websocket）。响应后连接不再走 HTTP 语义。',
      cache: '不可缓存', retry: '不可重试', scene: ['websocket', 'upgrade', '协议升级', '握手'] },
    { code: 102, name: 'Processing', cn: '处理中', rfc: 'RFC 2518',
      desc: 'WebDAV 扩展：服务器已接受请求但仍在处理，用于避免客户端超时。实际使用较少。',
      cache: '不可缓存', retry: '不可重试', scene: ['webdav', '长任务', '异步'] },
    { code: 103, name: 'Early Hints', cn: '早期提示', rfc: 'RFC 8297',
      desc: '在正式响应前提前下发 Link 头，让浏览器预加载关键资源（CSS、字体），以缩短首屏时间。常与 HTTP/2 推送配合使用。',
      cache: '不可缓存', retry: '不适用', scene: ['预加载', 'preload', '性能', '首屏', 'link'] },

    /* ---------- 2xx 成功 ---------- */
    { code: 200, name: 'OK', cn: '成功', rfc: 'RFC 9110',
      desc: '请求成功，响应体包含结果。GET 返回资源、POST 返回处理结果、PUT 返回更新后的资源。是否缓存取决于响应头而非状态码本身。',
      cache: '视情况', retry: '不可重试', scene: ['成功', '正常', 'get', 'post'] },
    { code: 201, name: 'Created', cn: '已创建', rfc: 'RFC 9110',
      desc: '请求成功且服务器创建了新资源，通常在 Location 头给出新资源地址。POST 创建资源、PUT 上传新文件时使用。',
      cache: '不可缓存', retry: '不可重试', scene: ['创建', '新建', 'post', 'location', '资源'] },
    { code: 202, name: 'Accepted', cn: '已接受', rfc: 'RFC 9110',
      desc: '请求已接受但尚未处理完成，属于异步语义。服务器不承诺最终一定成功，客户端应通过状态查询接口或回调跟进结果。',
      cache: '不可缓存', retry: '不可重试', scene: ['异步', '队列', '任务', '后台处理'] },
    { code: 203, name: 'Non-Authoritative Information', cn: '非权威信息', rfc: 'RFC 9110',
      desc: '响应内容来自转换代理（如缓存或压缩网关）而非源站，源站返回的元数据可能被修改。实际很少使用。',
      cache: '视情况', retry: '不可重试', scene: ['代理', '网关', '转换'] },
    { code: 204, name: 'No Content', cn: '无内容', rfc: 'RFC 9110',
      desc: '请求成功但没有响应体。常见于 DELETE 删除成功、PUT 更新成功、或仅需状态确认的接口。响应不得包含消息体。',
      cache: '不可缓存', retry: '不可重试', scene: ['删除', 'delete', '更新', '无响应体', '静默'] },
    { code: 205, name: 'Reset Content', cn: '重置内容', rfc: 'RFC 9110',
      desc: '请求成功，且服务器要求客户端重置发起请求的文档视图（如清空表单）。同样不得包含消息体。',
      cache: '不可缓存', retry: '不可重试', scene: ['表单', '重置', '清空'] },
    { code: 206, name: 'Partial Content', cn: '部分内容', rfc: 'RFC 9110',
      desc: '响应 Range 请求，返回资源的指定字节区间。响应头需带 Content-Range 说明实际范围，用于断点续传、视频拖动、分片下载。',
      cache: '可缓存', retry: '可重试', scene: ['range', '断点续传', '分片', '视频', '下载', 'content-range'] },
    { code: 207, name: 'Multi-Status', cn: '多状态', rfc: 'RFC 4918',
      desc: 'WebDAV 扩展：响应体包含多个独立子操作的状态（XML 格式），用于批量操作中部分成功、部分失败的场景。',
      cache: '不可缓存', retry: '不可重试', scene: ['webdav', '批量', '部分成功', 'xml'] },
    { code: 208, name: 'Already Reported', cn: '已报告', rfc: 'RFC 5842',
      desc: 'WebDAV 扩展：绑定成员已在同一响应的其他部分列举过，避免重复列出。',
      cache: '不可缓存', retry: '不可重试', scene: ['webdav', '去重', '绑定'] },
    { code: 226, name: 'IM Used', cn: '已使用实例操作', rfc: 'RFC 3229',
      desc: '服务器对当前实例应用了实例操作（Instance Manipulation），响应体是操作后的结果。极少使用。',
      cache: '视情况', retry: '不可重试', scene: ['delta', '增量', '实例操作'] },

    /* ---------- 3xx 重定向 ---------- */
    { code: 300, name: 'Multiple Choices', cn: '多种选择', rfc: 'RFC 9110',
      desc: '请求的资源有多个可选表示，客户端需自行选择（响应体通常列出各选项及地址）。实际很少使用，多数场景改用 302 或直接返回列表。',
      cache: '可缓存', retry: '不适用', scene: ['多选', '备选', '内容协商'] },
    { code: 301, name: 'Moved Permanently', cn: '永久移动', rfc: 'RFC 9110',
      desc: '资源已永久迁到新地址（Location 头）。浏览器与中间代理会缓存该映射，后续请求直接走新地址。SEO 上会传递页面权重，是域名迁移、HTTP 升 HTTPS 的标准做法。',
      cache: '可缓存', retry: '不适用', scene: ['永久重定向', 'seo', '域名迁移', 'https', '权重', 'location'] },
    { code: 302, name: 'Found', cn: '找到（临时移动）', rfc: 'RFC 9110',
      desc: '资源临时位于另一地址，客户端本次应访问 Location，但后续仍请求原地址。默认不缓存。历史上常被误用为「重定向到登录页」，该场景应改用 303 或 307。',
      cache: '不可缓存', retry: '不适用', scene: ['临时重定向', '登录跳转', 'location', 'seo'] },
    { code: 303, name: 'See Other', cn: '参见其他', rfc: 'RFC 9110',
      desc: '响应可在另一地址找到，且客户端应使用 GET 获取。典型用法是 POST 提交后重定向到结果页（Post/Redirect/Get 模式），避免用户刷新时重复提交。',
      cache: '不可缓存', retry: '不适用', scene: ['prg', 'post', '提交后跳转', '防止重复提交', 'get'] },
    { code: 304, name: 'Not Modified', cn: '未修改', rfc: 'RFC 9110',
      desc: '协商缓存命中：资源自上次访问以来未变化，客户端应使用本地缓存副本。响应不含消息体，配合 ETag / If-None-Match 或 Last-Modified / If-Modified-Since 使用。',
      cache: '可缓存', retry: '不适用', scene: ['缓存', 'etag', '协商缓存', 'last-modified', '条件请求', '性能'] },
    { code: 305, name: 'Use Proxy', cn: '使用代理', rfc: 'RFC 9110（已废弃）',
      desc: '要求客户端通过指定代理访问资源。因存在安全隐患已被 RFC 9110 废弃，现代客户端会忽略该响应。',
      cache: '不可缓存', retry: '不适用', scene: ['代理', '废弃', 'proxy'] },
    { code: 307, name: 'Temporary Redirect', cn: '临时重定向', rfc: 'RFC 9110',
      desc: '与 302 类似但严格保留请求方法与请求体：POST 重定向后仍是 POST。用于临时维护页、灰度分流等需要保持方法语义的场景。',
      cache: '不可缓存', retry: '不适用', scene: ['临时重定向', '保持方法', 'post', '维护页', '灰度'] },
    { code: 308, name: 'Permanent Redirect', cn: '永久重定向', rfc: 'RFC 7538',
      desc: '与 301 类似但严格保留请求方法与请求体：POST 重定向后仍是 POST。用于 API 接口地址永久变更，避免 301 把 POST 降级为 GET。',
      cache: '可缓存', retry: '不适用', scene: ['永久重定向', '保持方法', 'api', 'post', '接口迁移'] },

    /* ---------- 4xx 客户端错误 ---------- */
    { code: 400, name: 'Bad Request', cn: '错误请求', rfc: 'RFC 9110',
      desc: '服务器无法理解请求：JSON 格式错误、参数类型不符、缺少必填字段等。属于客户端问题，重试同样请求仍会失败，应先修正请求内容。',
      cache: '不可缓存', retry: '不可重试', scene: ['参数错误', 'json', '格式错误', '校验失败', '客户端错误'] },
    { code: 401, name: 'Unauthorized', cn: '未授权', rfc: 'RFC 9110',
      desc: '请求缺少有效的身份凭据（未登录、Token 过期或无效）。响应应带 WWW-Authenticate 说明认证方式。名称有误导性，实际含义是「未认证」而非「无权限」。',
      cache: '不可缓存', retry: '不可重试', scene: ['登录', 'token', '认证', 'jwt', '过期', '未登录', 'www-authenticate'] },
    { code: 402, name: 'Payment Required', cn: '需要付费', rfc: 'RFC 9110',
      desc: '为未来的支付场景预留，标准未定义具体语义。实践中部分 API 用它表示配额耗尽或订阅到期，但更推荐用 429 或 403。',
      cache: '不可缓存', retry: '不可重试', scene: ['付费', '订阅', '配额', '预留'] },
    { code: 403, name: 'Forbidden', cn: '禁止访问', rfc: 'RFC 9110',
      desc: '服务器已理解请求且身份有效，但拒绝执行——通常是权限不足。与 401 的区别：401 是「你没证明你是谁」，403 是「我知道你是谁，但你不能做这件事」。',
      cache: '不可缓存', retry: '不可重试', scene: ['权限', '禁止', 'rbac', '无权限', 'acl'] },
    { code: 404, name: 'Not Found', cn: '未找到', rfc: 'RFC 9110',
      desc: '服务器找不到请求的资源。可能是地址拼错、资源已删除且无跳转、或服务端出于安全考虑隐瞒资源存在。',
      cache: '可缓存', retry: '不可重试', scene: ['不存在', '找不到', '地址错误', '已删除', '404'] },
    { code: 405, name: 'Method Not Allowed', cn: '方法不允许', rfc: 'RFC 9110',
      desc: '资源存在但不支持该 HTTP 方法，例如对只读接口发 POST。响应必须带 Allow 头列出支持的方法。',
      cache: '不可缓存', retry: '不可重试', scene: ['方法', 'allow', 'get', 'post', 'put', 'delete', 'rest'] },
    { code: 406, name: 'Not Acceptable', cn: '不可接受', rfc: 'RFC 9110',
      desc: '服务器无法生成符合客户端 Accept 头要求的内容类型或编码（内容协商失败）。多数 API 直接返回 406 而非降级处理。',
      cache: '不可缓存', retry: '不可重试', scene: ['内容协商', 'accept', 'content-type', '编码'] },
    { code: 407, name: 'Proxy Authentication Required', cn: '需要代理认证', rfc: 'RFC 9110',
      desc: '客户端必须先向中间代理完成认证。响应带 Proxy-Authenticate 头。常见于企业内网的出口代理。',
      cache: '不可缓存', retry: '不可重试', scene: ['代理', '认证', 'proxy', '企业网络'] },
    { code: 408, name: 'Request Timeout', cn: '请求超时', rfc: 'RFC 9110',
      desc: '服务器在等待完整请求时超时（客户端发送过慢或连接空闲过久）。属于客户端侧问题，可重试。',
      cache: '不可缓存', retry: '可重试', scene: ['超时', '慢', '连接', 'timeout'] },
    { code: 409, name: 'Conflict', cn: '冲突', rfc: 'RFC 9110',
      desc: '请求与资源当前状态冲突：重复创建同名资源、版本号不匹配（乐观锁失败）、删除仍被引用的对象等。响应体通常说明冲突原因。',
      cache: '不可缓存', retry: '视情况', scene: ['冲突', '重复', '乐观锁', '版本', 'etag', '并发'] },
    { code: 410, name: 'Gone', cn: '已移除', rfc: 'RFC 9110',
      desc: '资源已被永久删除且不会恢复，比 404 更明确。搜索引擎会更快清除收录。适用于活动结束、接口下线等场景。',
      cache: '可缓存', retry: '不可重试', scene: ['永久删除', '下线', 'seo', '已移除'] },
    { code: 411, name: 'Length Required', cn: '需要长度', rfc: 'RFC 9110',
      desc: '服务器要求请求必须带 Content-Length 头，常见于拒绝 chunked 传输的接口。',
      cache: '不可缓存', retry: '不可重试', scene: ['content-length', '长度', 'chunked'] },
    { code: 412, name: 'Precondition Failed', cn: '前置条件失败', rfc: 'RFC 9110',
      desc: '请求头中的条件（If-Match、If-Unmodified-Since 等）不成立，用于乐观并发控制：更新前确认资源未被他人修改。',
      cache: '不可缓存', retry: '视情况', scene: ['条件请求', '乐观锁', 'if-match', 'etag', '并发'] },
    { code: 413, name: 'Content Too Large', cn: '内容过大', rfc: 'RFC 9110',
      desc: '请求体超过服务器限制（上传文件过大、JSON 过长）。响应可带 Retry-After 表示临时性限制。旧名 Payload Too Large。',
      cache: '不可缓存', retry: '不可重试', scene: ['上传', '文件过大', 'body', '限制', 'payload'] },
    { code: 414, name: 'URI Too Long', cn: 'URI 过长', rfc: 'RFC 9110',
      desc: '请求的 URL 超过服务器能处理的长度，常见于把大量数据塞进查询参数。应改用 POST 请求体。',
      cache: '不可缓存', retry: '不可重试', scene: ['url', '过长', '查询参数', 'get'] },
    { code: 415, name: 'Unsupported Media Type', cn: '不支持的媒体类型', rfc: 'RFC 9110',
      desc: '请求体的 Content-Type 不被服务器接受，例如向只收 JSON 的接口提交 form-data 或 XML。响应应带 Accept-Post 说明支持的类型。',
      cache: '不可缓存', retry: '不可重试', scene: ['content-type', 'json', 'xml', '表单', '媒体类型'] },
    { code: 416, name: 'Range Not Satisfiable', cn: '范围不满足', rfc: 'RFC 9110',
      desc: 'Range 头请求的区间超出资源实际大小，响应应带 Content-Range 指明实际长度。断点续传时文件被截断会出现此错误。',
      cache: '不可缓存', retry: '不可重试', scene: ['range', '断点续传', '区间', '下载'] },
    { code: 417, name: 'Expectation Failed', cn: '期望失败', rfc: 'RFC 9110',
      desc: 'Expect 头声明的期望无法被服务器满足，例如服务器不支持 100-continue。',
      cache: '不可缓存', retry: '不可重试', scene: ['expect', '100-continue'] },
    { code: 418, name: "I'm a teapot", cn: '我是茶壶', rfc: 'RFC 2324（愚人节）',
      desc: '1998 年愚人节 RFC 定义的彩蛋状态码：服务器拒绝用茶壶冲咖啡。现实中部分站点用作反爬或限流的玩笑式响应，自动化脚本不应依赖它。',
      cache: '不可缓存', retry: '不可重试', scene: ['彩蛋', '玩笑', 'teapot', '反爬'] },
    { code: 421, name: 'Misdirected Request', cn: '请求方向错误', rfc: 'RFC 9110',
      desc: '请求被发到了无法处理该资源的服务器，常见于 HTTP/2 连接复用时多个域名共用同一 TLS 证书。客户端应改用新连接重试。',
      cache: '不可缓存', retry: '可重试', scene: ['http2', '连接复用', 'sni', '证书'] },
    { code: 422, name: 'Unprocessable Content', cn: '无法处理的内容', rfc: 'RFC 9110',
      desc: '请求格式正确、类型正确，但语义上无法处理：字段值不符合业务规则。与 400 的区别是 400 偏格式错误、422 偏语义校验失败。',
      cache: '不可缓存', retry: '不可重试', scene: ['校验', '语义错误', '业务规则', '表单', '400'] },
    { code: 423, name: 'Locked', cn: '已锁定', rfc: 'RFC 4918',
      desc: 'WebDAV 扩展：目标资源被锁定，无法修改。',
      cache: '不可缓存', retry: '可重试', scene: ['webdav', '锁定', 'lock'] },
    { code: 424, name: 'Failed Dependency', cn: '依赖失败', rfc: 'RFC 4918',
      desc: 'WebDAV 扩展：请求依赖的另一个操作失败，导致本请求无法完成。批量操作中常见。',
      cache: '不可缓存', retry: '不可重试', scene: ['webdav', '依赖', '批量'] },
    { code: 425, name: 'Too Early', cn: '过早', rfc: 'RFC 8470',
      desc: '服务器拒绝处理可能被重放的早期数据（TLS 1.3 的 0-RTT），以防重放攻击。客户端应不带 early data 重新请求。',
      cache: '不可缓存', retry: '可重试', scene: ['tls', '0-rtt', '重放', 'early-data'] },
    { code: 426, name: 'Upgrade Required', cn: '需要升级', rfc: 'RFC 9110',
      desc: '服务器要求客户端切换协议（如升级到 TLS 或 HTTP/2）才能继续。响应带 Upgrade 与 Connection 头。',
      cache: '不可缓存', retry: '可重试', scene: ['升级', 'upgrade', 'tls', 'http2'] },
    { code: 428, name: 'Precondition Required', cn: '需要前置条件', rfc: 'RFC 6585',
      desc: '服务器要求请求必须带条件头（If-Match 等），用于强制乐观并发控制，防止「丢失更新」问题。',
      cache: '不可缓存', retry: '不可重试', scene: ['条件请求', 'if-match', '并发', '乐观锁'] },
    { code: 429, name: 'Too Many Requests', cn: '请求过多', rfc: 'RFC 6585',
      desc: '客户端在短时间内请求过多，触发限流。响应通常带 Retry-After 指定等待秒数。应按该值或指数退避延迟后重试，立刻重试会加剧限流。',
      cache: '不可缓存', retry: '需退避', scene: ['限流', 'rate-limit', 'retry-after', '退避', '爬虫', '429'] },
    { code: 431, name: 'Request Header Fields Too Large', cn: '请求头过大', rfc: 'RFC 6585',
      desc: '请求头（单个或总体）超过服务器限制，常见于 Cookie 过多或 JWT 过长。可精简头部或改用请求体传参。',
      cache: '不可缓存', retry: '不可重试', scene: ['请求头', 'cookie', '过大', 'jwt'] },
    { code: 451, name: 'Unavailable For Legal Reasons', cn: '因法律原因不可用', rfc: 'RFC 7725',
      desc: '资源因法律法规要求被屏蔽（版权、地区限制、监管要求）。响应应带 Link 头说明法律依据。名称取自小说《华氏451度》。',
      cache: '不可缓存', retry: '不可重试', scene: ['法律', '版权', '地区限制', '审查', '屏蔽'] },

    /* ---------- 5xx 服务端错误 ---------- */
    { code: 500, name: 'Internal Server Error', cn: '服务器内部错误', rfc: 'RFC 9110',
      desc: '服务器处理请求时发生未预期异常。属于服务端问题，客户端无法通过修改请求解决，应查看服务端日志定位真实原因。',
      cache: '不可缓存', retry: '视情况', scene: ['异常', '崩溃', 'bug', '服务端错误', '日志'] },
    { code: 501, name: 'Not Implemented', cn: '未实现', rfc: 'RFC 9110',
      desc: '服务器不支持该请求方法或功能（与 405 不同：405 是资源不支持该方法，501 是服务器整体不识别）。',
      cache: '不可缓存', retry: '不可重试', scene: ['未实现', '不支持', '方法', '405'] },
    { code: 502, name: 'Bad Gateway', cn: '网关错误', rfc: 'RFC 9110',
      desc: '网关或代理从上游服务器收到了无效响应：上游进程崩溃、连接被拒、返回了非法数据。排查方向是网关之后的业务进程，而非客户端。',
      cache: '不可缓存', retry: '可重试', scene: ['网关', 'nginx', '反向代理', '上游', '崩溃', '502'] },
    { code: 503, name: 'Service Unavailable', cn: '服务不可用', rfc: 'RFC 9110',
      desc: '服务暂时无法处理请求：过载、维护中、依赖服务不可用。应带 Retry-After 告知恢复时间。客户端可按该时间重试。',
      cache: '不可缓存', retry: '需退避', scene: ['过载', '维护', '限流', 'retry-after', '不可用', '503'] },
    { code: 504, name: 'Gateway Timeout', cn: '网关超时', rfc: 'RFC 9110',
      desc: '网关等待上游服务器响应超时，通常是上游处理过慢或网络阻塞。应检查上游接口耗时与网关超时配置。',
      cache: '不可缓存', retry: '可重试', scene: ['超时', '网关', '慢查询', 'nginx', '504'] },
    { code: 505, name: 'HTTP Version Not Supported', cn: '不支持的 HTTP 版本', rfc: 'RFC 9110',
      desc: '服务器不支持请求使用的 HTTP 协议版本。',
      cache: '不可缓存', retry: '不可重试', scene: ['协议版本', 'http1', 'http2', 'http3'] },
    { code: 506, name: 'Variant Also Negotiates', cn: '变体也在协商', rfc: 'RFC 2295',
      desc: '内容协商配置错误：服务器为请求的变体又配置了进一步的协商，导致循环。属于服务端配置问题。',
      cache: '不可缓存', retry: '不可重试', scene: ['内容协商', '配置错误', '循环'] },
    { code: 507, name: 'Insufficient Storage', cn: '存储空间不足', rfc: 'RFC 4918',
      desc: 'WebDAV 扩展：服务器无法存储请求的内容（磁盘满、对象存储配额耗尽）。',
      cache: '不可缓存', retry: '不可重试', scene: ['webdav', '磁盘', '存储', '配额'] },
    { code: 508, name: 'Loop Detected', cn: '检测到循环', rfc: 'RFC 5842',
      desc: 'WebDAV 扩展：服务器在处理请求时检测到无限循环（如符号链接成环）。',
      cache: '不可缓存', retry: '不可重试', scene: ['webdav', '循环', '死循环', '符号链接'] },
    { code: 510, name: 'Not Extended', cn: '未扩展', rfc: 'RFC 2774',
      desc: '请求要求的扩展策略服务器不支持。该 RFC 已废弃，实践中几乎不会出现。',
      cache: '不可缓存', retry: '不可重试', scene: ['扩展', '废弃'] },
    { code: 511, name: 'Network Authentication Required', cn: '需要网络认证', rfc: 'RFC 6585',
      desc: '客户端需要先完成网络层认证才能访问，典型场景是酒店、机场的强制门户（Captive Portal）。浏览器会据此弹出登录页。',
      cache: '不可缓存', retry: '不可重试', scene: ['强制门户', 'captive-portal', 'wifi', '酒店', '认证'] }
  ];

  var CATS = [
    { key: '',     label: '全部',  tone: '' },
    { key: '1',    label: '1xx 信息', tone: 'tone-teal' },
    { key: '2',    label: '2xx 成功', tone: 'tone-green' },
    { key: '3',    label: '3xx 重定向', tone: 'tone-amber' },
    { key: '4',    label: '4xx 客户端', tone: 'tone-rose' },
    { key: '5',    label: '5xx 服务端', tone: 'tone-violet' }
  ];

  function catOf(code) { return String(code).charAt(0); }
  function toneOf(code) {
    var c = catOf(code);
    for (var i = 0; i < CATS.length; i++) if (CATS[i].key === c) return CATS[i].tone;
    return '';
  }

  /* 搜索：
   * · 纯数字 → 只按状态码匹配（3 位及以上精确匹配，避免命中描述里出现的数字；
   *   1-2 位按前缀匹配，等价于按类别筛选）
   * · 其余 → 匹配英文名 / 中文名 / 说明 / RFC / 场景关键词
   *   （不搜 cache / retry 字段值，否则搜「缓存」「重试」会命中几乎全部条目） */
  function matches(item, q) {
    if (!q) return true;
    if (/^\d+$/.test(q)) {
      return q.length >= 3 ? String(item.code) === q : String(item.code).indexOf(q) === 0;
    }
    var hay = item.code + ' ' + item.name + ' ' + item.cn + ' ' + item.desc + ' ' + item.rfc + ' ' +
              item.scene.join(' ');
    return hay.toLowerCase().indexOf(q) !== -1;
  }

  /* =====================================================
   * 工具界面
   * ===================================================== */
  function render(body) {
    var cat = '';
    var kw = '';

    var searchIn = makeInput('搜索状态码 / 英文名 / 中文名 / 场景，例如 缓存、限流、etag、429', '100%');
    searchIn.setAttribute('aria-label', '搜索状态码');

    var catRow = h('div', 'tc-tabs');
    catRow.setAttribute('role', 'tablist');
    catRow.setAttribute('aria-label', '按类别筛选');
    var catBtns = {};
    CATS.forEach(function (c) {
      var b = h('button', null, c.label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', c.key === cat ? 'true' : 'false');
      b.addEventListener('click', function () { setCat(c.key); });
      catRow.appendChild(b);
      catBtns[c.key] = b;
    });

    var msg = h('p', 'tf-msg');
    var list = h('div');
    list.setAttribute('aria-live', 'polite');

    function regen() {
      while (list.firstChild) list.removeChild(list.firstChild);
      var q = kw.toLowerCase();
      var shown = 0, total = 0;

      CATS.forEach(function (c) {
        if (!c.key) return;
        if (cat && cat !== c.key) return;
        var items = CODES.filter(function (it) { return catOf(it.code) === c.key && matches(it, q); });
        if (!items.length) return;
        total += items.length;

        var head = h('div', 'tf-label mono', c.label + '（' + items.length + '）');
        head.style.cssText = 'margin:14px 0 6px;color:var(--text-2)';
        list.appendChild(head);

        items.forEach(function (it) {
          var d = h('details');
          d.style.cssText = 'border:1px solid var(--border-2);border-radius:10px;padding:8px 12px;margin-bottom:6px';

          var s = h('summary');
          s.style.cssText = 'cursor:pointer;display:flex;flex-wrap:wrap;align-items:baseline;gap:8px;list-style:none';
          var badge = h('span', 'mono ' + toneOf(it.code), String(it.code));
          badge.style.cssText = 'font-weight:700;font-size:14px;padding:2px 8px;border-radius:6px;' +
                                'color:var(--ic);background:var(--ic-soft);border:1px solid var(--ic-line)';
          s.appendChild(badge);
          s.appendChild(h('b', null, it.name));
          s.appendChild(h('span', null, it.cn));
          var rfc = h('span', 'mono', it.rfc);
          rfc.style.cssText = 'margin-left:auto;font-size:11px;color:var(--text-3)';
          s.appendChild(rfc);
          d.appendChild(s);

          var bodyBox = h('div');
          bodyBox.style.cssText = 'padding:8px 0 2px;font-size:13px;line-height:1.7;color:var(--text-2)';
          bodyBox.appendChild(h('p', null, it.desc));

          var kv = h('div', 'tc-kv');
          kv.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:8px;font-size:12px';
          ['缓存：' + it.cache, '重试：' + it.retry].forEach(function (t) {
            var span = h('span', 'mono', t);
            span.style.color = 'var(--text-3)';
            kv.appendChild(span);
          });
          bodyBox.appendChild(kv);

          if (it.scene && it.scene.length) {
            var chips = h('div');
            chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px';
            it.scene.forEach(function (sc) {
              var chip = h('span', 'tc-chip mono', sc);
              chip.style.cssText = 'font-size:11px;padding:1px 7px;border-radius:999px;' +
                                   'border:1px solid var(--border-2);color:var(--text-3)';
              chips.appendChild(chip);
            });
            bodyBox.appendChild(chips);
          }

          d.appendChild(bodyBox);
          list.appendChild(d);
          shown++;
        });
      });

      if (!shown) {
        msg.textContent = '没有匹配的状态码，换个关键词试试。';
      } else {
        msg.textContent = '显示 ' + shown + ' 个状态码' + (kw ? '（关键词：' + kw + '）' : '') +
                          (cat ? ' · 已筛选类别' : '');
      }
    }

    function setCat(k) {
      cat = k;
      for (var key in catBtns) {
        if (Object.prototype.hasOwnProperty.call(catBtns, key)) {
          catBtns[key].setAttribute('aria-selected', key === k ? 'true' : 'false');
        }
      }
      regen();
    }

    var onSearch = function () { kw = searchIn.value.replace(/^\s+|\s+$/g, ''); regen(); };
    var t = 0;
    searchIn.addEventListener('input', function () {
      clearTimeout(t);
      t = setTimeout(onSearch, 120);
    });

    var clearBtn = makeBtn('清空搜索');
    clearBtn.addEventListener('click', function () {
      searchIn.value = '';
      kw = '';
      setCat('');
      searchIn.focus();
    });

    var clearRow = h('div', 'tbtn-row');
    clearRow.appendChild(clearBtn);
    body.appendChild(searchIn);
    body.appendChild(catRow);
    body.appendChild(clearRow);
    body.appendChild(msg);
    body.appendChild(list);

    regen();
  }

  /* ---------- 登记 ---------- */
  window.FUO_TOOL_DEFS = window.FUO_TOOL_DEFS || {};
  window.FUO_TOOL_DEFS.httpstatus = {
    name: 'HTTP 状态码速查',
    tone: 'tone-rose',
    desc: '完整 HTTP 状态码查询：含义、RFC 依据、缓存与重试语义',
    svg: '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M3.6 12h16.8M12 3.6c2.2 2.3 3.3 5.2 3.3 8.4s-1.1 6.1-3.3 8.4c-2.2-2.3-3.3-5.2-3.3-8.4S9.8 5.9 12 3.6Z" stroke="currentColor" stroke-width="1.8" fill="none"/>',
    render: render
  };
})();
