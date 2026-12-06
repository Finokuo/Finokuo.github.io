#!/usr/bin/env node
/* ==============================================================
 * Fuo Tools · AI 反代（参考实现）  server/ai-proxy.mjs
 * --------------------------------------------------------------
 * 零依赖（只用 node:http 与 Node 18+ 内置 fetch），Node 18+ / Bun 均可运行。
 *
 * 运行（Linux/macOS）：
 *   AI_BASE_URL=https://api.deepseek.com/v1 \
 *   AI_API_KEY=sk-你的密钥 \
 *   AI_MODEL=deepseek-chat \
 *   PORT=8787 node ai-proxy.mjs
 *   （Bun：bun ai-proxy.mjs，环境变量相同）
 *
 * 契约（与 drive/tool-cluster/assets/js/ai-client.js 头注释一致，
 * 同源 /api/ai/*；温故知新 wgzx/js/ai.js 的 site 模式也兼容）：
 *   GET  /api/ai/health（也接受 HEAD，便于存活探测）
 *        → 200 { ok: boolean, configured: boolean, capabilities: { chat: true } }
 *   POST /api/ai/chat
 *        请求体：{ system?: string, messages: [{ role, content }], context?: object }
 *          · system：优先用请求体里的；为空则用本文件默认中文助手人设
 *          · messages：只保留最近 20 条，每条内容截断 12000 字符
 *        → 200 { reply }                          成功（choices[0].message.content）
 *        → 429 { error, quotaExhausted: true, resetAt }   每 IP 每自然日超额
 *        → 502 { error }                          上游失败/超时/空回复（文本已脱敏）
 *        → 503 { error }                          未配置 AI_BASE_URL / AI_API_KEY
 *        → 400/413 { error }                      请求体不是合法 JSON / 超过 1MB
 *   其它路径一律 404 JSON。所有响应都带
 *   Content-Type: application/json; charset=utf-8 与 Cache-Control: no-store。
 *
 * 安全提醒：
 *   · 密钥只存在于本进程的环境变量里，绝不会下发给前端；任何错误文本返回前
 *     都会把密钥字样替换为 ***；
 *   · 本服务按「同源反代」形态设计（前端只连同源 /api/ai/*，符合全站 CSP
 *     connect-src 'self'），故意未开启 CORS——不要加 Access-Control-Allow-Origin: *，
 *     否则等于把你的 AI 额度借给任意第三方网站；
 *   · 每 IP 每日额度是单实例内存态：重启清零、多实例各自计数（参考实现够用；
 *     需要跨实例精确限流时请改用平台网关限流或共享存储记账）；
 *   · 反代部署时务必设置 AI_CLIENT_IP_HEADER（如 X-Forwarded-For），否则
 *     所有访客会被记成同一个 IP、共享同一份额度。
 * ============================================================== */
import http from 'node:http'

/* ---------- 配置（全部来自环境变量） ---------- */
const PORT = Number(process.env.PORT || 8787)
const HOST = process.env.HOST || '0.0.0.0'
const BASE_URL = (process.env.AI_BASE_URL || '').replace(/\/+$/, '') // 如 https://api.deepseek.com/v1
const API_KEY = process.env.AI_API_KEY || ''
const MODEL = process.env.AI_MODEL || 'deepseek-chat'
const DAILY_LIMIT = Math.max(0, toInt(process.env.AI_DAILY_LIMIT, 30)) // 每 IP 每自然日成功次数；0 = 不限
const TIMEOUT_MS = Math.max(1000, toInt(process.env.AI_TIMEOUT_MS, 60000))
const CLIENT_IP_HEADER = (process.env.AI_CLIENT_IP_HEADER || '').toLowerCase() // 如 x-forwarded-for

const CONFIGURED = !!(BASE_URL && API_KEY)
const MAX_MESSAGES = 20        // 只保留最近 20 条
const MAX_CHARS = 12000        // 每条消息截断
const MAX_BODY_BYTES = 1024 * 1024
const DEFAULT_SYSTEM =
  '你是 Fuo Tools 的内置 AI 助手，用简体中文回答。' +
  '回答要准确、简洁、分点清晰、可直接操作；涉及风险时明确标注；' +
  '与本站功能无关的问题也简短、有益地回应。'

function toInt(v, dft) {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : (v === '0' ? 0 : dft)
}

/* ---------- 每 IP 每自然日额度（内存级） ---------- */
const quota = new Map() // ip -> { day: 'YYYY-M-D', count: number }

function dayKey() {
  const d = new Date()
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()
}

function nextMidnight() {
  const d = new Date()
  d.setHours(24, 0, 0, 0)
  return d // 本地时区下一个自然日 0 点
}

/** 读真实客户端 IP（反代场景取指定头，逗号分隔时取第一段） */
function clientIp(req) {
  let ip = ''
  if (CLIENT_IP_HEADER) {
    const h = req.headers[CLIENT_IP_HEADER]
    if (typeof h === 'string' && h.trim()) ip = h.split(',')[0].trim()
  }
  if (!ip) ip = req.socket.remoteAddress || ''
  return ip.replace(/^::ffff:/, '')
}

/** 防止 Map 无限增长：顺手清掉过期日期的条目 */
function pruneQuota(day) {
  if (quota.size < 4096) return
  for (const [k, v] of quota) if (v.day !== day) quota.delete(k)
}

/* ---------- 工具 ---------- */
function send(res, code, obj) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  const body = JSON.stringify(obj)
  if (res.req && res.req.method === 'HEAD') return res.end() // HEAD 只发头
  res.end(body)
}

/** 错误文本脱敏：任何位置出现的密钥都替换为 *** */
function sanitize(text) {
  let out = String(text)
  if (API_KEY && out.indexOf(API_KEY) !== -1) out = out.split(API_KEY).join('***')
  return out
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > limit) {
        const err = new Error('请求体超过 ' + limit + ' 字节上限')
        err.status = 413
        reject(err)
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/* ---------- 上游调用（OpenAI 兼容 /chat/completions） ---------- */
async function upstream(system, messages) {
  const r = await fetch(BASE_URL + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + API_KEY,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: 'system', content: system }, ...messages],
      temperature: 0.6,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!r.ok) {
    let detail = ''
    try { detail = (await r.text()).slice(0, 200) } catch (e) { /* ignore */ }
    throw new Error('上游返回 ' + r.status + (detail ? '：' + detail : ''))
  }
  const data = await r.json()
  const reply =
    data && data.choices && data.choices[0] &&
    data.choices[0].message && data.choices[0].message.content
  if (!reply) throw new Error('上游返回空回复')
  return String(reply)
}

/* ---------- 路由 ---------- */
function handleHealth(req, res) {
  send(res, 200, { ok: CONFIGURED, configured: CONFIGURED, capabilities: { chat: true } })
}

async function handleChat(req, res) {
  if (!CONFIGURED) {
    return send(res, 503, { error: 'AI 服务未配置：需要 AI_BASE_URL 与 AI_API_KEY 环境变量' })
  }

  let body
  try {
    const raw = await readBody(req, MAX_BODY_BYTES)
    body = JSON.parse(raw || '{}')
  } catch (e) {
    return send(res, e.status === 413 ? 413 : 400, {
      error: '请求体不合法：' + (e && e.message ? e.message : String(e)),
    })
  }

  // system：优先请求体；为空用默认中文人设
  const system =
    typeof body.system === 'string' && body.system.trim() ? body.system : DEFAULT_SYSTEM

  // messages：只留最近 20 条，每条截 12000 字符；角色只认 user/assistant
  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .slice(-MAX_MESSAGES)
    .map((m) => ({
      role: m && m.role === 'assistant' ? 'assistant' : 'user',
      content: String((m && m.content) || '').slice(0, MAX_CHARS),
    }))
    .filter((m) => m.content)
  if (!messages.length) return send(res, 400, { error: 'messages 不能为空' })

  // 每 IP 每自然日额度
  const ip = clientIp(req)
  const day = dayKey()
  let used = quota.get(ip)
  if (!used || used.day !== day) used = { day: day, count: 0 }
  if (DAILY_LIMIT > 0 && used.count >= DAILY_LIMIT) {
    return send(res, 429, {
      error: '今日 AI 额度已用完（每 IP ' + DAILY_LIMIT + ' 次/自然日）',
      quotaExhausted: true,
      resetAt: nextMidnight().toISOString(),
    })
  }
  used.count++ // 先占额度，上游失败再退还
  quota.set(ip, used)
  pruneQuota(day)

  try {
    const reply = await upstream(system, messages)
    send(res, 200, { reply: reply })
  } catch (e) {
    used.count = Math.max(0, used.count - 1) // 上游失败：退还本次额度
    const msg = sanitize('AI 调用失败：' + (e && e.message ? e.message : String(e)))
    console.error('[' + new Date().toISOString() + '] ' + msg)
    send(res, 502, { error: msg })
  }
}

/* ---------- HTTP 服务 ---------- */
const server = http.createServer((req, res) => {
  let path = '/'
  try {
    path = new URL(req.url, 'http://localhost').pathname
  } catch (e) { /* 保底 404 */ }

  if ((req.method === 'GET' || req.method === 'HEAD') && path === '/api/ai/health') {
    return handleHealth(req, res)
  }
  if (req.method === 'POST' && path === '/api/ai/chat') {
    handleChat(req, res).catch((e) => {
      if (!res.headersSent) send(res, 500, { error: '服务内部错误' })
    })
    return
  }
  return send(res, 404, { error: 'Not Found' })
})

server.listen(PORT, HOST, () => {
  console.log('Fuo AI 反代已启动: http://' + HOST + ':' + PORT)
  console.log('  上游: ' + (CONFIGURED ? BASE_URL + '（模型 ' + MODEL + '）' : '未配置（需要 AI_BASE_URL 与 AI_API_KEY）'))
  console.log('  限额: ' + (DAILY_LIMIT > 0 ? '每 IP ' + DAILY_LIMIT + ' 次/自然日' : '不限') +
    '；超时 ' + TIMEOUT_MS + 'ms' +
    (CLIENT_IP_HEADER ? '；真实 IP 头 ' + CLIENT_IP_HEADER : '（未设 AI_CLIENT_IP_HEADER，按直连 IP 记账）'))
})

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => server.close(() => process.exit(0)))
}
