// 温故知新静态版 · 可选本地服务器(零依赖, Node >= 18)
// ------------------------------------------------------------------
// 作用: 1) 静态托管本目录; 2) 把 /api/ai/* 反代到你自己的 AI 服务(环境变量配置)。
// 启动(必须显式配置你自己的 AI, 本文件不含任何内置凭证):
//   AI_BASE_URL=https://api.deepseek.com/v1 AI_API_KEY=sk-你的key node server.mjs
import http from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { join, extname, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 8080)
const UP = process.env.AI_BASE_URL ? process.env.AI_BASE_URL.replace(/\/+$/, '') : ''
const KEY = process.env.AI_API_KEY || ''
const MODEL = process.env.AI_MODEL || 'deepseek-chat'

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8' }

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' })
  res.end(JSON.stringify(obj))
}

async function upstream(system, messages, temperature) {
  if (!UP || !KEY) throw new Error('未配置 AI 上游(需 AI_BASE_URL 与 AI_API_KEY 环境变量)')
  const body = { model: MODEL, messages: [{ role: 'system', content: system }, ...messages], temperature }
  const r = await fetch(UP + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw new Error('上游返回 ' + r.status)
  const d = await r.json()
  const reply = d.choices?.[0]?.message?.content || ''
  if (!reply) throw new Error('上游返回空回复')
  return reply
}

function extractJSON(text) {
  const a = String(text).match(/\[[\s\S]*\]/)
  if (a) return JSON.parse(a[0])
  const o = String(text).match(/\{[\s\S]*\}/)
  if (o) return JSON.parse(o[0])
  throw new Error('AI 未返回 JSON')
}

const CHAT_SYSTEM = '你是「温故知新」初中复习平台的 AI 学习助手「小知」,面向 7-9 年级的初中生。回答准确、简洁、易懂,默认 300 字内,鼓励学生,语气亲切。与学习无关的问题礼貌引导回学习。'

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const path = decodeURIComponent(url.pathname)

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' })
    return res.end()
  }

  // ---------- AI 反代(仅在上游已配置时可用) ----------
  if (path === '/api/ai/health') {
    return json(res, 200, { ok: !!(UP && KEY), configured: !!(UP && KEY), capabilities: { chat: true, quiz: true, teachCheck: true } })
  }

  if (req.method === 'POST' && (path === '/api/ai/chat' || path === '/api/ai/teach-check' || path === '/api/quiz/generate')) {
    try {
      const body = await new Promise((resolve, reject) => {
        let raw = ''
        req.on('data', (c) => (raw += c))
        req.on('end', () => { try { resolve(JSON.parse(raw || '{}')) } catch (e) { reject(e) } })
        req.on('error', reject)
      })

      if (path === '/api/ai/chat') {
        let system = CHAT_SYSTEM
        if (body.context?.title) system += '\\n\\n用户当前正在复习知识点《' + String(body.context.title).slice(0, 100) + '》,内容摘要: ' + String(body.context.content || '').slice(0, 300)
        const reply = await upstream(system, (body.messages || []).slice(-20), 0.6)
        return json(res, 200, { reply })
      }

      if (path === '/api/ai/teach-check') {
        const prompt = '你是一位初中老师。学生用费曼学习法讲解知识点《' + body.title + '》。\\n标准内容:\\n' + String(body.content).slice(0, 1200) + '\\n\\n学生讲解:\\n' + String(body.explanation).slice(0, 1200) + '\\n\\n只输出 JSON: {"level":"excellent|good|gaps","score":0-100整数,"strengths":["讲对的"],"gaps":["遗漏/讲错"],"suggestion":"一条建议"}'
        const out = await upstream('你是初中老师, 只输出 JSON。', [{ role: 'user', content: prompt }], 0.3)
        return json(res, 200, extractJSON(out))
      }

      if (path === '/api/quiz/generate') {
        const scope = (body.chapters?.length ? '章节: ' + body.chapters.join('、') + '。' : '') + (body.topics?.length ? '考点: ' + body.topics.join('、') + '。' : '') + (body.note ? '备注: ' + body.note + '。' : '') + (body.bigType ? '大题题型「' + body.bigType + '」。' : '')
        const prompt = '学科: ' + body.subject + '。题型: ' + body.qType + '。难度: ' + body.difficulty + '。' + scope + '出 ' + (body.count || 5) + ' 道。\\n' +
          '只输出 JSON 数组, 每项: {"topic":"知识点名","stem":"题干(仅填空题用____占位, 选择题题干完整不带占位)","options":["仅选择题4项,不含ABCD前缀"],"answer":"选择题为A-D单个字母, 填空题/大题为答案文本","analysis":"解析"}。贴合初中范围, 答案唯一正确。'
        const out = await upstream('你是初中出题专家, 只输出 JSON 数组。', [{ role: 'user', content: prompt }], 0.7)
        const arr = extractJSON(out)
        return json(res, 200, { questions: (Array.isArray(arr) ? arr : []).filter((q) => q && q.stem && q.answer).slice(0, body.count || 5) })
      }
    } catch (e) {
      return json(res, 502, { error: 'AI 调用失败: ' + (e && e.message ? e.message : e) })
    }
  }

  // ---------- 静态文件 ----------
  let file = path === '/' ? '/index.html' : path
  const abs = join(ROOT, file)
  if (abs.startsWith(ROOT) && existsSync(abs) && statSync(abs).isFile()) {
    res.writeHead(200, { 'Content-Type': MIME[extname(abs)] || 'application/octet-stream' })
    return res.end(readFileSync(abs))
  }
  const indexAbs = join(ROOT, 'index.html')
  if (existsSync(indexAbs)) {
    res.writeHead(200, { 'Content-Type': MIME['.html'] })
    return res.end(readFileSync(indexAbs))
  }
  res.writeHead(404)
  res.end('Not Found')
})

server.listen(PORT, () => {
  console.log('温故知新静态版已启动: http://localhost:' + PORT)
  console.log('AI 服务: ' + (UP && KEY ? UP + '(模型 ' + MODEL + ')' : '未配置(仅静态托管; 需 AI_BASE_URL 与 AI_API_KEY 环境变量)'))
})
