# Fuo Tools · EdgeOne Pages 部署与配置文档

> 适用对象：站长本人。站点为**纯静态多页站**（本仓库根目录即站点根），部署在腾讯云
> EdgeOne Pages，后端为 Supabase（认证 / 数据库 / 云同步）。本文覆盖三件控制台侧
> 配置（A1 安全响应头、A2 Supabase 说明、A3 Git 生产分支）、CSP 全站审计结论、
> 部署后回归清单，以及 AI 功能（F1–F3）的后端参考实现。
>
> 审计基于本仓库当前代码（站文 v1.2.0），全部结论均有可复跑的 rg 命令依据（附录 A）。

---

## 0. 结论速览

| 事项 | 在哪做 | 状态 |
|---|---|---|
| **A1 安全响应头**（CSP 等 7 个头） | EdgeOne 控制台「规则引擎」逐条配置 | ⬜ 必须手动做（见第 1 节） |
| **A2 Supabase 配置** | 无需任何控制台动作（配置写死在前端 JS） | ✅ 代码侧已就绪（见第 2 节） |
| **A3 Git 生产分支** | EdgeOne「项目设置 → Git 管理」确认 | ⬜ 需核对一次（见第 3 节） |
| 仓库 `_headers` 文件 | 无效——EdgeOne Pages 不读取它 | ℹ️ 这正是 A1 要手动配置的原因 |
| 页面 meta CSP | 44/45 个 HTML 已内置（43 页基线 + fuotool 跳转壳窄化版） | ✅ 已强制生效（与响应头取交集，见 1.4） |
| AI 功能前端（F1–F3） | `drive/tool-cluster/assets/js/ai-client.js` 自动探测同源 `/api/ai/health` | ✅ 已就绪（后端可选，见第 5 节） |
| AI 功能后端 | 二选一：自托管 `server/ai-proxy.mjs` 反代 / EdgeOne 函数路由 | ⬜ 可选（见第 5 节） |

一句话：**必须做的只有 A1（规则引擎加头）和 A3（确认生产分支）；A2 不用动任何东西。**

---

## 1. A1 · 安全响应头（规则引擎）

### 1.1 CSP 审计结果

以下表格是**用 rg 对整个站点实际审计后的结论**（命令全部可复跑，见附录 A）。
全站共 45 个 HTML：44 个带 `<meta http-equiv="Content-Security-Policy">`
（43 个为基线策略 + `fuotool/index.html` 跳转壳为窄化子集），唯一没有 meta CSP 的是
`wgzx/index.html`（原因见「异常发现 ①」）。基线策略原文（rg 抽取，各页一致）：

```
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://mxvlyuteecnyencjebyt.supabase.co wss://mxvlyuteecnyencjebyt.supabase.co; object-src 'none'; base-uri 'self'; form-action 'self'
```

| CSP 指令 | 本站实际需要的来源 | 依据（rg 实测） |
|---|---|---|
| `default-src` | `'self'` | 兜底基线 |
| `script-src` | `'self' 'unsafe-inline'` | 所有 `<script src>` 去重后全部为相对路径（同源）；6 个页面含内联 `<script>`（`root/`、`aimanager/`、`fuotool/`、`drive/office/`、`drive/u/`、`drive/n/`）；`sidebar.js:46/52` 动态注入的 `palette.js`、`feedback.js` 也是同源相对路径 |
| `style-src` | `'self' 'unsafe-inline'` | 所有 `<link rel="stylesheet">` 全部相对路径（含 aimanager 本地 `assets/fonts.css`）；全站 10 处 `<style>` 内联块、36 处 `style="…"` 内联属性 |
| `img-src` | `'self' data: blob:` | 无外链图片；favicon / 噪点背景为 `data:image/svg+xml`；图片压缩工具预览用 `URL.createObjectURL(file)`（`tool-page.js:1226`）→ 需要 `blob:` |
| `font-src` | `'self' data:` | aimanager 的 Fraunces/Inter/JetBrains Mono 已全部本地化为同源 woff2（`aimanager/assets/fonts.css` + `assets/fonts/`）；全站 CSS 无任何 `url(https…)` 字体、无 `data:` 字体（`data:` 为与 meta 基线保持一致的兜底项） |
| `connect-src` | `'self'` + `https://mxvlyuteecnyencjebyt.supabase.co` + `wss://mxvlyuteecnyencjebyt.supabase.co` | 前端代码里字面 `fetch()` 全部指向同源 `/api/ai/*`（`ai-client.js:26-27`、`wgzx/js/ai.js:65/175/205/278`、`wgzx/js/views/mock.js:788`、`wgzx/js/loader.js:60` 的本地数据 HEAD 探测）；Supabase 由 `supabase.createClient(FUO_CONFIG.SUPABASE_URL,…)` 发起（`main/assets/js/app.js:220`、`drive/assets/js/app.js:782`、`feedback.js:81`）；本地打包的 `supabase.min.js` 内置 realtime WebSocket 客户端（`rg -c WebSocket` 命中 4 处），业务代码当前未订阅 channel，保留 `wss:` 为 SDK 能力兜底 |
| `worker-src` | `'self'` | 两个 Service Worker 均同源：`drive/sw.js`（`sidebar.js:61` 注册，scope `/drive/`）、`wgzx/sw-static.js`（`wgzx/js/sw-register.js:21` 注册，scope `/wgzx/`） |
| `manifest-src` | `'self'` | 39 个页面 `<link rel="manifest">` 全部指向相对路径（drive 38 页 → `manifest.json`，wgzx → `manifest.webmanifest`），均同源 |
| `frame-src` | `'none'`（显式写） | `rg '<iframe' -g '*.html'` 全站 0 命中 |
| `object-src` | `'none'` | `rg '<object|<embed' -g '*.html'` 全站 0 命中 |
| `base-uri` | `'self'` | `rg '<base' -g '*.html'` 全站 0 命中 |
| `form-action` | `'self'` | 全站唯一表单 `main/index.html:552`（auth-form）无 `action` 属性（提交回本页，且 JS 拦截 `novalidate`） |
| `frame-ancestors` | `'none'`（仅响应头可表达） | meta CSP 无法表达该指令，须由响应头补齐 |
| `upgrade-insecure-requests` | 启用（仅响应头补齐） | 全站 https 部署后防止任何 http 子资源混入 |

**审计中的异常发现（重要，决定第 1.2 节的规则拆分）：**

1. **`wgzx/index.html` 没有 meta CSP**，不是遗漏：`wgzx/js/ai.js` 支持「自定义 AI 端点」
   模式——用户可自配 OpenAI 兼容 `baseUrl`，前端会 `fetch(任意 https 域名/chat/completions)`
   （`wgzx/js/ai.js:110-115`）。若把严格的 `connect-src`（仅 'self' + Supabase）强制到
   `/wgzx/*`，这个功能会被拦死。→ **强制阶段给 `/wgzx/*` 用例外策略（策略 B，见 1.2），
   或对 `/wgzx/*` 不下发 CSP 头。** wgzx 的「站点 AI」模式本身走同源 `/api/ai/*`，不受影响。
2. **`wgzx/js/views/mock.js:460` 使用 `SpeechRecognition`**（模拟面试语音输入，本机识别不上传）。
   它依赖浏览器麦克风权限，`Permissions-Policy: microphone=()` 会让它静默失效（代码有
   优雅降级：识别不可用自动转纯打字）。→ 要保留该功能，`/wgzx/*` 规则的
   Permissions-Policy 不要带 `microphone=()`；不在乎语音输入则可全站统一。
3. 页面/JS 里出现的其它域名**均不是资源加载**：GitHub 仓库链接（6 处 `<a href>`）、
   `wgrzx.space.zhipuaidemo.cn` / `finokuo.cc.cd`（导航跳转链接）、`finokuo.github.io` 与
   `example.com` 系列（cors / regex-explain 工具页里的**教学示例字符串**）、
   docker 工具页里的 Dockerfile 健康检查示例命令文本（`tools/docker.js:720`）。
   CSP 不拦截导航跳转，示例字符串不会发起请求。**未发现任何意外的外部资源加载。**
4. **aimanager 已不再引用 Google Fonts**：全站 `rg 'googleapis|gstatic'` 0 命中，
   字体已本地化为同源 woff2，其 CSP 与其它页面基线完全一致。
5. 页面计数以实测为准：**45 个 HTML、44 个带 meta CSP**（早期 README 的「36/37 个」为
   历史口径，wgzx 并入后页面数已变化）。

### 1.2 可直接粘贴的响应头清单

在规则引擎里逐条添加（头值**原样粘贴，单引号是 CSP 语法的一部分**）：

| # | 头名称 | 值 | 说明 |
|---|---|---|---|
| 1 | `Content-Security-Policy-Report-Only` | 策略 A（下方） | **第一阶段**：只观察不拦截（违规会出现在浏览器 Console 与本平台日志，若有采集配置） |
| 2 | `Content-Security-Policy` | 策略 A（下方） | **第二阶段**：切换为强制（与 #1 二选一，不要同时存在） |
| 3 | `X-Frame-Options` | `DENY` | 禁止被 iframe 嵌入（与策略 A 的 `frame-ancestors 'none'` 双保险，兼容旧浏览器） |
| 4 | `X-Content-Type-Options` | `nosniff` | 禁止浏览器 MIME 嗅探 |
| 5 | `Referrer-Policy` | `strict-origin-when-cross-origin` | 跨源跳转只携带协议+域名 |
| 6 | `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` | 审计确认主站未用摄像头/麦克风/定位/支付/USB（wgzx 语音输入例外见异常发现 ②） |
| 7 | `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | 确认全站 https、无任何 http:// 资源后再加（建议最后一步） |

**策略 A（全站除 `/wgzx/` 外的路径；即页面 meta 基线 + 补齐指令，44 个带 meta 的页面全部兼容）：**

```
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://mxvlyuteecnyencjebyt.supabase.co wss://mxvlyuteecnyencjebyt.supabase.co; worker-src 'self'; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
```

- 与页面 meta 基线相比：补上了 meta 里没有的 `worker-src 'self'`、`manifest-src 'self'`
  （显式化，便于日后审计）、`frame-src 'none'`（显式化），以及 **meta 无法表达的**
  `frame-ancestors 'none'` 和 meta 版未写的 `upgrade-insecure-requests`。
- **connect-src 为什么这么写**：`'self'` 覆盖全站前端请求（含未来的同源 `/api/ai/*`）；
  精确主机放行 Supabase。**若日后更换 Supabase 项目**，需要同步改成新项目的主机；
  想更宽松可用 `https://*.supabase.co wss://*.supabase.co`（任何 Supabase 项目都放行，
  但精确主机更安全，**推荐精确主机**）。
- **AI 网关说明**：当前设计是**前端只连同源 `/api/ai/*`、由服务端调用模型**，所以
  connect-src **无需**放行任何第三方 AI 域名。若将来改为前端直连 EdgeOne 边缘 AI
  网关域名，才需要在 connect-src **追加**该域名（两处一起改：页面 meta 与响应头）。

**策略 B（仅 `/wgzx/*` 路径，强制阶段使用；差异只有 connect-src 放开）：**

```
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https: wss:; worker-src 'self'; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
```

- 原因见异常发现 ①：wgzx 支持「自定义 AI 端点」（连接任意用户自配 https 站点）。
  wgzx 页面当前没有 meta CSP，策略 B 只是把这个「已存在的现状」固化到响应头，
  其余指令与策略 A 相同。
- `/wgzx/*` 的 Permissions-Policy 建议用
  `camera=(), geolocation=(), payment=(), usb=()`（去掉 `microphone=()`，保留语音输入）。

> 为什么不用 `Content-Security-Policy` 的 `report-uri`？——观察期主要靠浏览器 Console
> （见 1.3），没有搭建报表收集端点就不加，避免配了不生效的假动作。
> Report-Only 头本身**不会**被 meta 强制策略影响：meta 已强制的部分照常强制，
> Report-Only 只报告「新增/更严指令」的违规，正适合观察新补的指令。

### 1.3 操作步骤（观察期 → 强制 → 回滚）

控制台路径按通用入口描述（**菜单名称以官方界面为准**，见附录 B）：

1. **建规则**：EdgeOne Pages 控制台 → 站点 → **规则引擎** → 新建规则。
   - 先建 `/wgzx/*` 例外规则（匹配路径 `/wgzx/*`，添加策略 B + `/wgzx/*` 版
     Permissions-Policy）；
   - 再建全站规则（匹配所有路径 / Host 为站点域名），添加 1.2 表中的头。
   - 若规则引擎支持「排除路径」或优先级排序，确保 `/wgzx/*` 规则**优先于**全站规则
     （一般规则引擎按更具体/靠前的规则先生效，具体语义以控制台说明为准）。
   - 第一阶段：全站规则里 CSP 用 `Content-Security-Policy-Report-Only`（头 #1），
     其余头（#3 X-Frame-Options、#4 nosniff、#5 Referrer-Policy、#6 Permissions-Policy）
     可直接启用；**HSTS（#7）先不加**。
2. **保存发布**，用 curl 立即核对（示例，注意替换域名）：

   ```bash
   curl -sI https://<你的域名>/drive/ | rg -i 'content-security|x-frame|x-content-type|referrer|permissions|strict-transport'
   ```

   期望能看到刚加的每个头各一行（值与 1.2 完全一致）；`curl -sI https://<你的域名>/wgzx/`
   应命中策略 B（connect-src 带 `https: wss:`）。
3. **观察期（至少一周）**：Chrome 打开 DevTools（F12）→ Console，过滤关键词 `CSP` /
   `Content Security Policy`，依次真实使用以下页面（每处停留、正常操作、看 Console）：
   - `/`（根落地页：登录态分流）
   - `/main/`（首页 + 注册一个新账号 / 登录已有账号）
   - `/drive/`（工作台：问候卡、快捷笔记编辑保存）
   - `/drive/tool-cluster/` 目录页（24 张工具卡片）→ 逐个打开工具页，
     **重点：图片压缩（本地 blob 预览）、二维码生成、终端 Terminal**
   - 办公集三页（待办/习惯/番茄钟）、设置页、收藏页、回收站
   - `Ctrl/⌘+K` 命令面板（搜工具 / 搜笔记）
   - `/wgzx/`（温故知新：首页 → 任一学科知识点 → **3D 实验台** → 模拟面试页若用语音输入）
   - **断网后重开**已访问过的工具页（Service Worker 离线壳）
   - 期间随时核对：DevTools **Network** 面板里 `mxvlyuteecnyencjebyt.supabase.co`
     的请求应 200/201（登录、读笔记、保存）；**Application → Service Workers**
     里 `/drive/sw.js` 与 `/wgzx/sw-static.js` 显示 activated（这是 worker-src 正确的铁证）
   - **Console 全程无 CSP 违规 → 观察期通过。**（Report-Only 的违规会以
     “Refused to …”样式提示并常带 `[Report Only]` 标记）
4. **切换强制**：把全站规则里的 `Content-Security-Policy-Report-Only` 头**删除**，
   换成 `Content-Security-Policy`（值不变）；`/wgzx/*` 规则同步换成策略 B 强制版
   （Report-Only 阶段 wgzx 也可以只用策略 B 观察，二选一保持一致）。
5. **回滚**（任何时候页面白屏 / 功能异常）:直接在控制台**删除对应规则**或把
   `Content-Security-Policy` 头改回 `Content-Security-Policy-Report-Only`，
   规则引擎改动即时生效，**不需要**重新部署代码；回滚后用第 2 步的 curl 复核。
6. **最后加 HSTS**：全站 https 稳定运行一段时间（如一两周）后，把头 #7 加上。
   加之前可抽查一次 Console 是否有 http:// 混入的告警。

### 1.4 meta CSP 与响应头 CSP 的关系

- **同时存在时两者各自强制**：浏览器要求每个资源同时通过「meta 策略」和「响应头策略」，
  实际生效 = 两者的**交集（取更严的）**。所以响应头写得比 meta 松没有意义，
  写得比 meta 严则可能把现在正常的页面拦下来——**本方案让两边保持一致**（见 1.2 说明）。
- Report-Only 形态的头**不参与强制**，只报告，适合作为强制前的观察窗口。
- **meta 版的存在价值**：GitHub Pages 等无法配置响应头的托管平台兜底（本站历史宿主）。
  它表达不了 `frame-ancestors`、`report-*` 等指令，这正是 A1 用规则引擎补齐的部分。
- 以后任何 CSP 改动，**页面 meta（44 个 HTML）与 EdgeOne 响应头两边都要同步改**，
  并重跑附录 A 的审计命令确认依据仍然成立。

---

## 2. A2 · Supabase 配置

**结论：本站是纯静态站点，不读取任何平台环境变量。Supabase 地址与密钥写死在前端
JS 常量里，EdgeOne 侧无需任何配置即可工作。**

- 前端零环境变量依赖（实测：`rg 'process\.env|import\.meta\.env' -g '*.js' -g '!**/vendor/**'`
  全站 0 命中；`wgzx/server.mjs` 是可选本地 Node 服务，不属于线上前端）。
- `SUPABASE_URL` / `SUPABASE_ANON_KEY` 写死在**三处**（值已实测一致）：
  - `main/assets/js/config.js`（8–15 行）
  - `drive/assets/js/config.js`（2–6 行）
  - `drive/assets/js/feedback.js`（27–28 行，反馈挂件独立内嵌了一份）

  一致性核对命令（在仓库根执行，6 行输出里 URL 与 Key 各出现 3 次且完全相同）：

  ```bash
  rg -o "SUPABASE_URL: '[^']*'|SUPABASE_ANON_KEY: '[^']*'" main/assets/js/config.js drive/assets/js/config.js drive/assets/js/feedback.js
  ```

- `SUPABASE_ANON_KEY` 是 Supabase 的 **Publishable Key**（`sb_publishable_` 开头），
  设计上就是给前端公开使用的——数据安全由数据库 RLS 行级策略保障（策略矩阵见根
  README「五A、安全运维清单」），不是泄露。
- **在 EdgeOne「环境变量」里填 `SUPABASE_URL` / `SUPABASE_ANON_KEY` 对当前代码没有任何
  效果**（前端不读）。可以不填；若想填，仅作为未来迁移到构建期注入方案的预留，
  不会有副作用。
- **部署后验证清单**：
  - 打开 `https://<你的域名>/drive/`，页面完整加载（Supabase 请求失败时工作台仍可进入，
    但登录态与云笔记异常）；
  - DevTools Network 面板：对 `mxvlyuteecnyencjebyt.supabase.co` 的请求返回 **200/201**，
    无 CORS / CSP 拦截报错；
  - 注册新账号、登录、退出各走一遍；
  - 快捷笔记输入文字，约 0.9 秒防抖后自动保存，刷新页面内容还在。
- ⚠️ **绝对红线**：`sb_secret_` 开头的 **Secret Key 永远不要放进任何前端文件**（也不要
  放进本仓库、聊天记录、截图）。它能绕过所有 RLS 策略直操作数据库。若怀疑泄露，
  立即到 Supabase 控制台 Rotate（历史轮换记录见根 README 五A①）。

---

## 3. A3 · Git 生产分支

1. **检查**：EdgeOne Pages 控制台 → 项目设置 → **Git 管理**（或「部署设置」里的
   生产分支项）→ 确认**生产分支为 `main`**（或你的实际默认分支）。本仓库历史推送命令
   是 `git push -u origin main`，正常应为 `main`。
2. **确认部署生效**：
   - 部署列表 / 构建记录里最新一次部署对应你最近一次 push 的**提交哈希**（可与
     `git log -1 --format=%H` 对照）；
   - 浏览器打开站点，页脚应显示当前版本号 **「公测 v1.2.0」**（`/main/` 及法律页页脚；
     aimanager 页脚为 `web v1.2.0 · desktop v1.0.0`）。
3. **注意**：若生产分支被误设为其它分支（如 `master`），要么在控制台改回，要么把代码
   推到该分支；**改完务必看一眼部署记录**，确认新提交真的触发构建，而不是只推了代码。

（菜单名称与入口位置以官方界面为准，见附录 B。）

---

## 4. 部署后回归清单

部署 + A1/A3 完成后，按顺序勾一遍（约 10 分钟）：

- [ ] 1. `/main/` 首页完整打开：Hero、极光动效、亮暗切换（导航 ☀/🌙）正常；
- [ ] 2. 根域名 `/` 未登录跳 `/main/`、已登录跳 `/drive/`；
- [ ] 3. 注册新账号（真实邮箱；若已关闭邮箱验证则注册即登录）→ 自动进入工作台；
- [ ] 4. 登录已有账号、退出登录各一遍（Supabase 请求 200/201）；
- [ ] 5. 工作台 `/drive/`：问候卡、快捷笔记编辑后 ~0.9s 自动云保存，刷新内容还在；
- [ ] 6. 工具集目录 `/drive/tool-cluster/`：**24 张工具卡片**全部渲染（目录页会按
      注册表自动核对数量，数量不符会提示）；抽查 3 个工具页正常（建议：图片压缩、
      二维码、正则测试器）；
- [ ] 7. `Ctrl/⌘+K` 命令面板：能搜工具 / 页面 / 笔记；
- [ ] 8. PWA：地址栏可安装；安装后应用图标**长按 / 右键见 7 个快捷方式**
      （JSON、Base64、时间戳、UUID、二维码、图片压缩、正则）；
- [ ] 9. 断网后重开已访问过的工具页：Service Worker 离线壳兜底可打开；
- [ ] 10. `/wgzx/` 温故知新子站：首页 → 学科知识点 → **3D 实验台**正常（three.js 本地
       加载）；模拟面试页语音输入若已按 1.2 例外配置，可用麦克风听写；
- [ ] 11. **AI 功能未接入时的降级表现**：工具页的 AI 入口自动隐藏或提示不可用
       （`ai-client.js` 探测 `/api/ai/health` 失败自动降级），工具本身本地功能全部可用；
- [ ] 12. 响应头检查：`curl -sI https://<你的域名>/drive/` 能看到 1.2 表中的全部已启用的头
       （`/wgzx/` 命中策略 B）；Console 无 CSP 违规。

---

## 5. AI 功能（F1–F3）后端

**前端已全部就绪**：`drive/tool-cluster/assets/js/ai-client.js` 在页面加载时探测同源
`GET /api/ai/health`（2.5s 超时，整页缓存结果），后端**不存在时所有 AI 入口自动隐藏，
工具本地功能零影响**——所以这一节可以晚点做，不阻塞上线。

**前端契约**（与 `ai-client.js` 头注释一致）：

```
GET  /api/ai/health → 200 { ok: boolean, configured: boolean, capabilities: { chat: true } }
POST /api/ai/chat   → 200 { reply: string }
                      429 { error, quotaExhausted: true, resetAt }   额度用尽
                      5xx { error }
     请求体：{ system?: string, messages: [{ role: 'user'|'assistant', content }], context?: object }
```

前端会自动带 `system`（例如「你是代码解释助手」），**后端应优先使用请求里的 system**，
为空时才用后端默认人设。

### 方式 ①：自托管 `server/ai-proxy.mjs` + 反代（参考实现已写好）

仓库根新增 `server/ai-proxy.mjs`（**零依赖，Node 18+ / Bun 均可**，详见
`server/README.md`），把同源 `/api/ai/*` 转发到任意 OpenAI 兼容上游并做每 IP 每日限流：

```bash
AI_BASE_URL=https://api.deepseek.com/v1 \
AI_API_KEY=sk-你的密钥 \
AI_MODEL=deepseek-chat \
PORT=8787 node server/ai-proxy.mjs
```

冒烟测试（在 `server/` 目录下执行；本机实测输出，未配上游时 health 如实返回未配置）：

```bash
(PORT=3777 node ai-proxy.mjs & echo $! > /tmp/aiproxy.pid); sleep 1
curl -s http://localhost:3777/api/ai/health
# → {"ok":false,"configured":false,"capabilities":{"chat":true}}
kill $(cat /tmp/aiproxy.pid)
```

补充实测（另起两个实例：`PORT=3779` 未配置；`PORT=3778 AI_BASE_URL=http://127.0.0.1:9/v1 AI_API_KEY=sk-test-123` 假上游不可达；验完均 kill）：

```bash
curl -s -X POST http://localhost:3779/api/ai/chat -d '{"messages":[{"role":"user","content":"hi"}]}'
# → {"error":"AI 服务未配置：需要 AI_BASE_URL 与 AI_API_KEY 环境变量"}        （503）
curl -s -X POST http://localhost:3778/api/ai/chat -H 'Content-Type: application/json' \
     -d '{"system":"你是测试","messages":[{"role":"user","content":"ping"}]}'   # 假上游时
# → {"error":"AI 调用失败：fetch failed"}                                    （502）
curl -s http://localhost:3778/api/ai/other
# → {"error":"Not Found"}                                                     （404）
```

然后在 EdgeOne 侧让 `https://<你的域名>/api/ai/*` **反代到该服务的同路径**（原样透传
`/api/ai/health`、`/api/ai/chat` 即可）。服务可跑在任意 Node 18+ / Bun 主机上
（轻量云服务器、容器、云函数均可）。

### 方式 ②：按 EdgeOne 官方文档的「函数路由」实现

如果你不想维护一台服务器，按 EdgeOne Pages 官方文档的函数路由 / 边缘函数写法，
实现下面两个路由（**目录位置与平台 API 名称以官方文档为准，此处不臆造**——函数路由
通常约定仓库内某个目录下的文件路径即路由路径）：

- `GET /api/ai/health`：返回 `200 {"ok":true,"configured":true,"capabilities":{"chat":true}}`
  （未配置密钥时 `ok/configured` 为 `false`）；
- `POST /api/ai/chat`：解析请求体（`system?` / `messages` / `context?`）→ 校验后
  `fetch` 你的 OpenAI 兼容上游 `/chat/completions`（密钥放平台的环境变量 / 密钥管理，
  **不要写进仓库代码**）→ 成功返回 `200 {"reply": <choices[0].message.content>}`；
  上游失败 `502 {"error":…}`（错误文本先抹掉密钥）；限流触发
  `429 {"error":…, "quotaExhausted": true, "resetAt": …}`；
  响应均为 JSON（`application/json; charset=utf-8`）并带 `Cache-Control: no-store`。
- 实现细节（每条消息截断、只保留最近 20 条、超时、脱敏、限流）可直接参考
  `server/ai-proxy.mjs` 的 `handleHealth` / `handleChat`，翻译成函数形式即可。

### 安全注意

- **密钥只在服务端**（环境变量 / 密钥管理），绝不出现在前端静态文件——前端只连
  同源 `/api/ai/*`；
- 因此 **CSP 无需放行任何第三方 AI 域名**（`connect-src 'self'` 已覆盖 /api/ai/*）；
  若将来改为前端直连 EdgeOne 边缘 AI 网关域名，才需在 connect-src 追加该域名
  （并同步改 44 个页面的 meta CSP）；
- 反代服务**不要开启 CORS**（`Access-Control-Allow-Origin: *` 等于把你的 AI 额度
  借给任意第三方网站）；
- 保留每 IP 每日限流（参考实现默认 30 次/自然日，上游失败退还额度），防止被刷。

---

## 附录 A · 审计命令汇总

以下命令在仓库根（`fuo/`）实际执行过，结论与第 1 节一致（`-g` 限定文件类型，
`.` 指当前目录）：

```bash
# 1. 页面 meta CSP 提取与统计：45 个 HTML、44 个带 CSP、去重后 2 种策略
rg --files -g '*.html' . | wc -l                                                   # → 45
rg -l 'http-equiv="Content-Security-Policy"' -g '*.html' . | wc -l                 # → 44
rg -o 'Content-Security-Policy" content="[^"]*"' -g '*.html' --no-filename . | sort -u
# → 2 种：基线策略（43 页）+ fuotool 跳转壳窄化版（1 页，是基线子集）

# 2. script-src：所有 <script src> 全部相对路径（无外链脚本）
rg -o '<script[^>]*src="[^"]*"' -g '*.html' --no-filename . | sort -u
rg -c '<script>' -g '*.html' .            # 6 个页面有内联脚本

# 3. style-src：样式链接全相对 + 内联样式
rg -o '<link[^>]*stylesheet[^>]*>' -g '*.html' --no-filename . | sort -u
rg -o '<style' -g '*.html' --no-filename . | wc -l       # 10 处 <style> 内联块
rg -o 'style="' -g '*.html' --no-filename . | wc -l      # 36 处内联 style 属性

# 4. 外链资源清点（HTML 的 src/href 里只有 3 类导航链接，无资源加载）
rg -o '(src|href)="https?://[^"]*"' -g '*.html' --no-filename . | sort | uniq -c
# → github.com 仓库链接 ×6、wgrzx.space.zhipuaidemo.cn ×1、finokuo.github.io ×1

# 5. connect-src：网络 API 与字面请求目标（排除 vendor 与文档自身）
rg -n 'new WebSocket|EventSource\(|sendBeacon|XMLHttpRequest' -g '!**/vendor/**' -g '!*.md' .   # 0 命中
rg -c 'fetch\(' -g '!**/vendor/**' -g '!*.md' -g '!**/*.mjs' .
# → 8 个前端 JS 文件（wgzx/server.mjs 与 server/ai-proxy.mjs 为可选 Node 服务，已排除）
rg -n "fetch\(['\"][^'\"]+['\"]" -g '!**/vendor/**' -g '!*.md' -g '!**/*.mjs' .
# → 5 处，字面 URL 全部为同源 /api/ai/*、/api/quiz/*（ai-client.js 用变量传 URL，另见 1.1 表）
rg -n 'createClient' main/assets/js/app.js drive/assets/js/app.js drive/assets/js/feedback.js
rg -c 'WebSocket' drive/assets/vendor/supabase.min.js  # SDK 内置 realtime 客户端

# 6. worker-src：Service Worker 注册（两个 SW 均同源，各一处注册）
rg -n 'serviceWorker|new Worker' -g '!**/vendor/**' -g '!*.md' .
# → drive/assets/js/sidebar.js:61（注册 sw.js，scope /drive/）、wgzx/js/sw-register.js:21（注册 sw-static.js，scope /wgzx/）

# 7. manifest-src：manifest 链接全相对路径
rg -n 'rel="manifest"' -g '*.html' .

# 8. frame/object/base：全 0 命中（frame-src 'none' / object-src 'none' / base-uri 'self'）
rg -n '<iframe|<object|<embed|<base' -g '*.html' .        # 无输出

# 9. form-action：唯一表单（auth-form）无 action 属性
rg -n '<form' -g '*.html' .

# 10. 字体：无 Google Fonts、无外链字体、aimanager 字体已本地化
rg -n 'googleapis|gstatic' -g '!*.md' .                  # 无输出（0 命中）
rg -n 'url\(["\']?https?://' -g '*.css' .                 # 无输出（0 命中）
rg -n 'font' aimanager/assets/fonts.css                    # @font-face → 同目录 woff2

# 11. Permissions-Policy：摄像头/定位/支付/USB 未用；麦克风仅 wgzx 语音输入
rg -n 'getUserMedia|geolocation|PaymentRequest|navigator\.usb|SpeechRecognition' -g '!**/vendor/**' -g '!*.md' .
# → 仅 wgzx/js/views/mock.js:460 SpeechRecognition（语音输入，另有 5 行注释）；
#    _headers 第 8 行为旧的响应头示例文本（本站主域未用这些能力）

# 12. 前端零环境变量依赖（A2 依据）
rg -n 'process\.env|import\.meta\.env' -g '*.js' -g '!**/vendor/**' .   # 无输出

# 13. A2 三处 Supabase 常量一致性
rg -o "SUPABASE_URL: '[^']*'|SUPABASE_ANON_KEY: '[^']*'" \
   main/assets/js/config.js drive/assets/js/config.js drive/assets/js/feedback.js

# 14. 外部域名全量清点（排除 vendor/文档/服务端/SQL/HTML 后逐条核对：均为命名空间/导航/教学示例字符串）
rg -o 'https?://[a-zA-Z0-9.-]+/' -g '!*.md' -g '!supabase-*.sql' \
   -g '!**/vendor/**' -g '!**/server/**' -g '!sitemap.xml' -g '!*.html' --no-filename . | sort | uniq -c
# → 实测输出：w3.org（SVG 命名空间）×10、wgrzx.space.zhipuaidemo.cn ×6、finokuo.github.io ×2、
#    api.example.com ×2、api.deepseek.com ×2（wgzx/server.mjs 注释示例）、
#    fuo.example.com / finokuo.cc.cd / example.com / test.org 各 ×1 ——
#    除 wgrzx.space.zhipuaidemo.cn / finokuo.cc.cd / finokuo.github.io 为导航链接外，其余均为教学示例字符串
```

## 附录 B · 未能在此环境核对的项（以官方界面 / 文档为准）

编写本文档时无法登录 EdgeOne 控制台实测，以下内容按通用做法描述，**实际操作时以
官方界面与文档为准**：

1. **控制台菜单的确切名称与层级**：「规则引擎」「项目设置 → Git 管理」「环境变量」
   等入口的实际名称、位置可能不同（如「站点加速 / 规则引擎」拆分在多个产品线里）。
2. **规则引擎的能力细节**：是否支持「排除路径」条件、多条规则同时命中时的合并 /
   优先级语义、单条头值的长度上限、是否支持批量导入。本文按「先建 `/wgzx/*` 具体
   规则、再建全站规则、必要时用排除条件」的通用做法编排。
3. **EdgeOne Pages 是否提供源站反代 / 回源配置**（方式 ①需要把 `/api/ai/*` 反代到自托管
   服务）：若 Pages 产品线不直接支持，可用「边缘函数做转发」或换方式 ② 实现。
4. **函数路由的确切写法**：目录约定、运行时 API、部署产物命名（方式 ②只描述了路由
   与请求/响应格式，未编造平台 API 名称）。
5. **HSTS 是否可由平台预置**、以及平台自带的限流 / WAF 能力（若有，可替代部分手工头）。
6. **EdgeOne Pages 对 `_headers` 文件的处理**：按本站既定结论（不读取），若官方文档
   将来宣布支持，A1 可改为维护 `_headers` 后按平台说明导入。
7. `Permissions-Policy` 中 `SpeechRecognition` 与 `microphone` 的策略关联在个别浏览器
   实现上可能有差异（本文按 Chromium 行为：`microphone=()` 会禁用语音输入）。

---

*文档基于站文 v1.2.0 代码审计生成；配套文件：`server/ai-proxy.mjs`、`server/README.md`。*
