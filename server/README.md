# Fuo AI 反代（参考实现）

`ai-proxy.mjs` 是给「AI 功能（F1–F3）」用的**零依赖**后端参考实现：把前端同源请求
`/api/ai/*` 转发到任意 OpenAI 兼容上游（如 DeepSeek `https://api.deepseek.com/v1`），
并做每 IP 每日限流。只需 Node 18+ 或 Bun，无任何 npm 依赖。

详细部署方案（EdgeOne 两种落地方式）见仓库根 `EDGEONE-DEPLOY.md` 第 5 节。

## 运行

```bash
# Linux / macOS
AI_BASE_URL=https://api.deepseek.com/v1 \
AI_API_KEY=sk-你的密钥 \
AI_MODEL=deepseek-chat \
PORT=8787 \
node ai-proxy.mjs

# Bun 同样支持（环境变量写法相同）
AI_BASE_URL=https://api.deepseek.com/v1 AI_API_KEY=sk-你的密钥 bun ai-proxy.mjs
```

冒烟（不配上游也能起，health 返回未配置状态）：

```bash
(PORT=3777 node ai-proxy.mjs & echo $! > /tmp/aiproxy.pid); sleep 1
curl -s http://localhost:3777/api/ai/health
# → {"ok":false,"configured":false,"capabilities":{"chat":true}}
kill $(cat /tmp/aiproxy.pid)
```

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `AI_BASE_URL` | 无（必配） | OpenAI 兼容上游基址，如 `https://api.deepseek.com/v1`（末尾斜杠自动去掉） |
| `AI_API_KEY` | 无（必配） | 上游密钥，**只放服务端环境变量，绝不下发前端** |
| `AI_MODEL` | `deepseek-chat` | 上游模型名 |
| `PORT` | `8787` | 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址（只本机用可设 `127.0.0.1`） |
| `AI_DAILY_LIMIT` | `30` | 每 IP 每自然日**成功**次数；`0` = 不限；上游失败自动退还额度 |
| `AI_TIMEOUT_MS` | `60000` | 上游请求超时（毫秒） |
| `AI_CLIENT_IP_HEADER` | 无 | 反代场景取真实 IP 的请求头，如 `X-Forwarded-For`（不设则按直连 IP 记账，反代后所有访客会共享额度） |

## 契约（与 `drive/tool-cluster/assets/js/ai-client.js` 头注释一致）

| 路由 | 说明 |
|---|---|
| `GET /api/ai/health` | `200 { ok, configured, capabilities: { chat: true } }`（也接受 HEAD） |
| `POST /api/ai/chat` | 请求体 `{ system?, messages: [{role, content}], context? }`：`system` 优先用请求里的，空则用默认中文人设；`messages` 只保留最近 20 条、每条截 12000 字符。成功 `200 { reply }`；超额 `429 { error, quotaExhausted: true, resetAt }`；上游失败 `502 { error }`（错误文本已把密钥替换为 `***`）；未配置 `503 { error }`；请求体不合法 `400/413 { error }` |
| 其它路径 | `404 { error: "Not Found" }` |

所有响应均为 JSON（`Content-Type: application/json; charset=utf-8`）且 `Cache-Control: no-store`。
前端不感知差异：`ai-client.js` 先探测 health，再走 chat；后端不存在时所有 AI 入口自动隐藏/降级。

## EdgeOne 部署方式（概述）

1. **自托管反代**：把本文件部署到任意 Node 18+/Bun 主机，在 EdgeOne 侧让同源路径
   `/api/ai/*` 反代到它（前端始终只连同源，CSP 无需放行任何第三方 AI 域名）。
2. **EdgeOne 函数路由**：按 EdgeOne Pages 官方文档的函数路由写法，把
   `GET /api/ai/health` 与 `POST /api/ai/chat` 两个路由实现出来（请求/响应格式同上表；
   密钥放平台的环境变量/密钥管理）。

两种方式的操作细节与注意事项见根目录 `EDGEONE-DEPLOY.md` 第 5 节。

## 安全注意

- 密钥只存在服务端进程环境变量，绝不出现在前端文件、响应体或错误文本里（错误文本先脱敏再返回）。
- 本服务按**同源反代**设计，故意**未开启 CORS**——不要加 `Access-Control-Allow-Origin: *`，
  否则等于把你的 AI 额度借给任意第三方网站。
- 每 IP 每日额度是单实例内存态（重启清零、多实例各自计数）；需要精确限流时改用平台网关限流或共享存储。
- 反代部署务必设置 `AI_CLIENT_IP_HEADER`，否则所有访客按同一个 IP 共享额度。
