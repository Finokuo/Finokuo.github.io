/* Fuo Tools · AI 能力层（v1.2.0 新增，F1/F2/F3 共用）
 * ---------------------------------------------------------------
 * 设计原则（与「温故知新」静态版同一后端契约，一套后端可同时服务两个站点）：
 *   · 浏览器端不内置任何网关地址与密钥，只走同源 /api/ai/*（符合全站 CSP connect-src 'self'）；
 *   · 后端可以是 EdgeOne 边缘函数、任意 Node/Bun 反代（参考实现见包根 server/ai-proxy.mjs）；
 *   · 后端未接入时，所有 AI 入口自动隐藏或降级，工具本身的本地功能不受影响。
 *
 * 契约：
 *   GET  /api/ai/health → 200 { ok: boolean, configured: boolean, capabilities: { chat: true, ... } }
 *   POST /api/ai/chat   → 200 { reply: string }
 *                         429 { error, quotaExhausted?, resetAt? }   额度限制
 *                         5xx { error }
 *     请求体：{ system?: string, messages: [{ role: 'user'|'assistant', content }], context?: object }
 *     （system 由调用方给出，例如「你是代码解释助手」；后端应优先使用请求里的 system，
 *        没有时才用后端默认人设——与温故知新 /api/ai/chat 的旧契约保持兼容）
 *
 * 用法：
 *   FUO_AI.available().then(function (ok) { ... })        // 探测一次并缓存结果
 *   FUO_AI.chat({ system: '...', messages: [{ role: 'user', content: '...' }] }).then(reply => ...)
 *   FUO_AI.state   // { checked: boolean, ok: boolean }
 *   事件：探测完成后在 document 上派发 'fuo-ai-state'（detail: { ok }），页面可据此显示/隐藏 AI 入口
 */
;(function () {
  'use strict'

  var HEALTH_URL = '/api/ai/health'
  var CHAT_URL = '/api/ai/chat'
  var state = { checked: false, ok: false }
  var pending = null

  function withTimeout(ms) {
    try { return AbortSignal.timeout(ms); } catch (e) { return undefined; }
  }

  function probe() {
    return fetch(HEALTH_URL, { method: 'GET', cache: 'no-store', credentials: 'same-origin', signal: withTimeout(2500) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return !!(j && (j.ok || j.configured)); })
      .catch(function () { return false; })
  }

  /** 探测 AI 后端是否可用（整页只探测一次，结果复用） */
  function available() {
    if (!pending) {
      pending = probe().then(function (ok) {
        state.ok = ok
        state.checked = true
        try { document.dispatchEvent(new CustomEvent('fuo-ai-state', { detail: { ok: ok } })) } catch (e) { /* ignore */ }
        return ok
      })
    }
    return pending
  }

  /** 发起一次对话；opts = { system, messages, context, timeout } */
  function chat(opts) {
    opts = opts || {}
    var messages = (opts.messages || []).map(function (m) {
      return { role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 12000) }
    })
    return available().then(function (ok) {
      if (!ok) throw new Error('AI 服务未接入（站点尚未部署 /api/ai 后端）')
      return fetch(CHAT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ system: opts.system || '', messages: messages, context: opts.context || undefined }),
        signal: withTimeout(opts.timeout || 45000),
      }).then(function (r) {
        return r.json().then(function (j) {
          if (!r.ok) throw new Error(j && j.error ? j.error : '请求失败(' + r.status + ')')
          if (!j || !j.reply) throw new Error('AI 返回了空回复')
          return String(j.reply)
        })
      })
    })
  }

  /** 便捷：把渲染类任务交给 AI，结果要求为 Markdown 纯文本 */
  function explain(task, content, extra) {
    return chat({
      system: '你是 Fuo Tools 的内置助手，面向开发者回答问题。' +
        '只输出 Markdown 正文，不要寒暄；解释要准确、分层、可操作；涉及风险时明确标注。',
      messages: [{ role: 'user', content: task + '\n\n' + String(content || '').slice(0, 8000) + (extra ? '\n\n补充：' + extra : '') }],
    })
  }

  window.FUO_AI = { available: available, chat: chat, explain: explain, state: state }
})();
