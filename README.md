# Fuo Tools · 部署与配置指南

分层式纯静态站点：**主页**（`/main`）+ **仪表盘**（`/drive`）+ 根路径自动分流。
后端由 Supabase 提供（数据库 / 认证 / 云同步），前端零服务器，完美适配 GitHub Pages。

**设计语言**：暗色默认 · 亮色可选（导航栏 ☀/🌙 一键切换，自动记忆）· 青色极光 · 低调但强 · v1.1 悬浮玻璃胶囊 + 渐变描边光斑卡（main / drive 全站统一）。

```
线上地址结构（Finokuo.github.io）
├── finokuo.github.io/          → 根入口：已登录跳 /drive/，未登录跳 /main/
├── finokuo.github.io/main/     → 主页（暗色落地页 + 登录/注册）
└── finokuo.github.io/drive/    → 工作台（登录后可见）
```

## 一、仓库目录结构

把两个 ZIP 解压到 **同一个** 仓库（名为 `Finokuo.github.io`）的根目录：

```
Finokuo.github.io/        ← GitHub 仓库名必须是这个（用户主页站点）
├── index.html            ← 来自 main 包（root/index.html，记得移到根目录）
├── supabase-setup.sql    ← 数据库脚本（不用部署，仅控制台执行用）
├── _headers              ← v0.9.1 新增：安全响应头（GitHub Pages 不解析，迁移 CF/Netlify 自动生效）
├── robots.txt + sitemap.xml ← v0.9.1 新增：SEO 爬虫规则与站点地图
├── assets/og-cover.png   ← v0.9.1 新增：社交分享封面图（1200×630）
├── main/
│   ├── index.html
│   ├── terms.html        ← v0.9.1 新增：服务条款
│   ├── privacy.html      ← v0.9.1 新增：隐私政策
│   └── assets/
│       ├── css/style.css
│       ├── js/{config.js, theme.js, fx.js, app.js}
│       └── vendor/supabase.min.js   ← SDK 已本地打包，不依赖 CDN！
├── aimanager/            ← v0.9 新增（v1.0.0 由 fuotool/ 更名）：AI 管理大师桌面版下载页
│   └── index.html
├── fuotool/              ← v1.0.0 新增：旧路径跳转壳（meta refresh → /aimanager/，noindex）
│   └── index.html
└── drive/
    ├── index.html
    └── assets/
        ├── css/style.css
        ├── js/{config.js, theme.js, fx.js, app.js}
        └── vendor/supabase.min.js   ← 同上
```

> ⚠️ main 包里的 `root/index.html` 解压后请**移动到仓库根目录**变成
> `Finokuo.github.io/index.html`，这样访问根域名才会自动分流。
>
> ⚠️ `assets/vendor/supabase.min.js` 是注册登录的核心依赖，**务必随仓库一起上传**，
> 缺了它会提示「SDK 未就绪」。

## 二、Supabase 配置（3 步）

1. **执行数据库脚本**：Supabase 控制台 → SQL Editor → 粘贴 `supabase-setup.sql` 全部内容 → Run ✅
2. **（推荐）关闭邮箱验证，注册即登录**：
   Authentication → Sign In / Providers → **取消勾选 Confirm email** → Save。
   - 不关也可以：注册页会提示用户去邮箱点确认链接。
   - 注意：免费档**每小时只能发少量验证邮件**，公测期建议直接关掉，避免用户被限流卡住。
3. **API Key**：两个页面的 `assets/js/config.js` 已填好 Publishable Key（可公开的那把），无需改动。
   - ⚠️ **`sb_secret_` 开头的 Secret Key 永远不要放进前端！** 它能绕过所有安全策略。
     **轮换状态：✅ 已完成（v1.0.0）**——曾在聊天中出现视为已泄露的那把已 Rotate 作废；
     日后密钥若再次出现在聊天 / 截图等场合，请再次 Rotate。步骤见「五A、安全运维清单」。

## 三、注册注意事项（重要）

- Supabase 会拒绝 `example.com`、`@finokuo.dev` 这类**不可信/一次性邮箱域名**——
  用户用 **QQ / 163 / Gmail / Outlook 等真实邮箱**注册即可正常通过。
- 如果注册报「触发频控」，是该小时邮件额度用尽（免费档限制），一小时后自动恢复；
  关闭 Confirm email 后可彻底绕开这个限制。

## 四、本地预览

```bash
# 在解压后的目录里
python3 -m http.server 8080
# 浏览器打开 http://localhost:8080/root/（体验跳转）
# 或直接 http://localhost:8080/main/、http://localhost:8080/drive/
```

## 五、部署到 GitHub Pages

```bash
git init
git add -A
git commit -m "Fuo Tools v0.3 · 亮色模式 + 弹窗修复 + 圆点静态化"
git remote add origin https://github.com/Finokuo/Finokuo.github.io.git
git push -u origin main
```

仓库 **Settings → Pages** → Source 选 `Deploy from a branch` → Branch 选 `main` / root → Save。
一两分钟后访问 https://finokuo.github.io 即可 🎉

## 五A、安全运维清单（强烈建议完成）

> v0.9.9 新增：外部安全审计（DeepSeek）跟进项逐条落地后的运维基线。

**① Secret Key 轮换（最优先，只需一次）—— ✅ v1.0.0 已完成**

- 位置：Supabase 控制台 → Settings → API Keys → `sb_secret_` 那把 → **Rotate**（旧密钥立即失效）。
- 本仓库所有文件**不包含** Secret Key 本体（仅有警示文字），无需改代码；轮换只影响你保管的那把密钥。
- 轮换后新密钥同样**只存密码管理器，不进任何文件/聊天**。
- v1.0.0 状态：**首轮 Rotate 已完成，旧密钥作废**；本节保留作为「再次泄露即再次轮换」的复检指引。

**② 登录限流：把兜底从「前端软限制」升级到「服务端硬限制」**

- 前端「连续失败 5 次锁 15 分钟」只是体验层（直接调 API 可绕过）；真正的兑底是 Supabase Auth 自带限流，默认阈值偏宽，建议显式收紧：
- 控制台 → **Authentication → Rate Limits**：调低 *Sign in / Sign up（邮箱+密码）* 与 *邮件发送类* 的每分钟/每小时允许次数（公测期每人次分钟 1~2 次已够用，具体数值按注册量微调）。
- 可选加固：Authentication → **Attack Protection** 里开启 CAPTCHA（Turnstile/hCaptcha）；开启后前端需配套 token 上报，当前版本未接，需要时再排期。

**③ 响应头与 CSP 的真实边界（v0.9.9 起全站内置 meta CSP）**

- 全站 37 个 HTML 已注入 `<meta http-equiv="Content-Security-Policy">`：脚本/样式锁 self+inline、连接仅限本域与 Supabase（aimanager 另放行 Google Fonts、wgzx 因支持自配 AI 端点连接层放开 https:）、object-src 一律 none。
- meta 形态的**能力边界**（诚实说明）：HSTS、X-Frame-Options / frame-ancestors、Report-To 无法用 meta 表达，仍缺失；迁移 Cloudflare Pages / Netlify 后 `_headers`（仓库已含）自动生效补齐这三项。
- inline 允许是现状妥协（站点大量内联脚本）；后续可逐步抽离后收严为 nonce 方案。

**④ RLS 策略审计矩阵（v0.9.9 全量复核结论）**

| 表 | select | insert | update | delete | 备注 |
|---|---|---|---|---|---|
| profiles | **自己 或 System**（v0.9.9 收紧，原为全员可读） | 仅本人 | 本人 + System（guard 触发器拦状态变更/自封禁/自改名） | 无策略=全拒 | 匿名批量读（含邮箱）拖库面清零；登录/注册预检改走 RPC |
| folders | 本人+System | 同左 | 同左 | 同左 | 四策齐备 |
| notes | 本人 + 公开(is_public∧未删) + System | 本人+System | 本人+System | 本人(非快捷)+System | 快捷笔记另有触发器全量拦删 |
| favorites | 本人+System | 同左 | 同左 | 同左 | 四策齐备 |
| note_versions | 本人 | 本人 | 本人 | 本人 | owner_all 单策略覆盖四操作 |
| office_data | 本人 | 本人 | 本人 | 本人 | owner_all 单策略覆盖四操作 |
| announcements | authenticated | System | —（无策略） | System | 前端全部以删+插实现编辑，无 update 调用，非漏洞 |
| audit_log | System | System | 无=全拒 | 无=全拒 | 只追加不可篡改 |
| feedback | System | 任何人（60 秒限流） | 无=全拒 | System | v0.9.6 已修 42P17 |

- RPC 面：`admin_reset_password` / `is_system` / `can_submit_feedback` / v8 三预检函数均为 security definer + 函数体内身份/参数校验 + EXECUTE 显式授予（anon 仅登录预检三函数）。

**⑤ v8 上线顺序**：先执行 `supabase-v8.sql`，紧接着上传 v0.9.9 前端（窗口内现象见 SQL 尾部注释）。

## 六、注册/登录体验流程

1. 访问 `finokuo.github.io` → 自动跳到 `/main/` 主页
2. 点击「免费注册」→ 填邮箱密码 → 注册成功进入 `/drive/`（若开了邮箱验证则先去邮箱确认）
3. 下次访问根域名 → 已登录，直接进 `/drive/`；未登录 → 进 `/main/`
4. 工作台「快捷笔记」支持**自动云同步**（防抖 900ms 保存到 Supabase）

## 七、功能总览（v1.1.1）

- **16 款本地工具**：JSON / 颜色 / 密码 / 文本统计 / 时间戳 / Base64 / UUID / Diff / 正则测试器 / 二维码 / 哈希 / URL / 图片压缩 / **JWT 解码器 / 进制转换（BigInt）/ Lorem 占位文本**
- **办公集（新工作区）**：**待办清单**（优先级/截止日/今日视图）· **习惯打卡**（GitHub 式热力图/连续天数）· **番茄钟**（专注统计/桌面通知）；本地优先 + office_data 云同步
- **云笔记增强**：**置顶** · **公开分享链接 `/n/?id=`**（任何人可读）· **单篇导出 .md / 全部导出 ZIP（零依赖自实现）** · **版本历史（约 10 分钟一版，滚动 20 版可恢复）** · 拖拽笔记到文件夹
- **主题色系统**：6 种强调色（青/橙/粉/紫/绿/金）× 亮暗模式，设置页一键切换全站生效
- **Ctrl+K 命令面板**：搜工具 / 页面 / 笔记 / 办公工具 / 操作 + **笔记全文搜索（内容命中带上下文片段）**
- **工具热度榜**：目录页「常用」置顶（仅本机记录）
- **工具配置分享**：密码生成器 / 颜色工具参数进 URL，复制链接即还原配置
- **独立回收站页**：剩余天数进度条 · 批量恢复 · 清空
- **图形化管理台** `/drive/admin/`（System 专属）：用户表格（搜索/封禁/改名）· 公告编辑器 · 审计日志时间线
- **导出账号数据**：设置页一键导出全部笔记/收藏/资料为 JSON 备份
- 公告系统 · 公开用户主页 · 修改密码/简介 · Terminal（新 `admin` 命令直达图形台）
- **PWA 可安装** · 收藏系统 · 最近使用 · 亮暗主题 · 侧栏折叠 · System 账号封禁体系
- **温故知新（v0.9.4 接入，v1.0.0 起迁独立站 `wgzx.space.zhipuaidemo.cn`）**：初中 7~9 年级九学科复习平台（243 章节 / 1414 知识点 / 73 篇必背），闪卡 SRS / 出题练习 / 错题本 / 背诵打卡 / 学习统计 / AI 答疑（可选），进度存本机 localStorage；工作台侧栏「温故知新」同标签页直达独立站（不新开标签）

> v0.8.0 修复：进入工作台侧栏先显示邮箱再切用户名的闪烁（现在直接展示用户名）
>
> **v1.1.1 全站视觉统一（v1.1.0 主页改版收官）+ Hero 面板后仰加大：**
>
> - **Hero 展示面板后仰加大**：悬停后仰 6°→10°、点击深仰倍率 ×1.8→×2.2（按住最大 22°），松开后 0.9s 缓回不变；触屏无悬浮 / 系统减少动效 / 设置关闭光斑时仍不启用（main fx.js v5→v6，浏览器实测悬停 ±9.7°、按住 -19.8°）
> - **法律页并入新风格**：privacy / terms 换悬浮胶囊导航（brand-tag + 主题切换 + 进入工作台）、极光光斑、阅读进度条、渐变标题 + 68ch 阅读栏 + 章节强调条、v12 多列页脚 + 巨型描边字标；正文按章节分区并补 `aria-labelledby`
> - **drive 工作台全站统一**（核心 `drive/assets/css/style.css` v9→v10，30 个 HTML 共享，工具页 / 办公集 / 设置 / 收藏 / 回收站 / 公开页零改动自动继承）：悬浮玻璃胶囊顶栏（sticky 12px + blur 18px + 胶囊投影）、桌面侧栏改浮层胶囊（22px 圆角；选中项品牌渐变胶囊 + 内描边环；迷你列 72→84px）、主区双色相极光（Teal + Violet，token 驱动暗/亮自适应）、问候卡顶部玻璃渐变 + 静态渐变描边环、卡片 / 磁贴渐变描边光斑环（`::before` + mask-composite，复用 fx.js 的 `--mx/--my`）、主按钮改纵向渐变实心键（暗白 / 亮墨）+ 悬停辉光、弹层 / 命令面板 20px 圆角 + 弹性缓出、入场动效 0.26s→0.5s ease-out；≤960 侧栏为胶囊横条，≤560 抽屉右侧 22px 圆角
> - **Hero 截图重制**：`main/assets/drive-shot.png` 换为新版工作台（1200×662 同尺寸替换），展示面板与真实工作台一致
> - **横向溢出修复 2 处**：首页 `.aurora-b` 变换原点改右缘（原 `scale(1.05)` 推出 8px）；drive 极光伪元素宽度 `min(…,100%)` + 原点锚定右缘 + 位移只向内（原 390px 视口溢出 76–100px）——首页 / 法律页 / 工作台在 1440 与 390 视口均 `scrollWidth = clientWidth`
> - **版本矩阵**：站本文案 v1.1.0→v1.1.1（main 徽标 / 法律页页脚 / aimanager 页脚 web 版本号 / README 总览）；main fx.js v5→v6；drive style.css v9→v10（30 HTML 引用）、sidebar.js 内 SW 注册参数 v7→v8、SW 缓存 fuo-shell-v13→v14（样式变更，老访客强制刷新）；**aimanager 页面样式按要求未改**；SQL 无新增
>
> **v1.0.0 结构（fuotool 更名 aimanager + 温故知新迁独立站 + Secret Key 轮换闭环）：**
>
> - **`/fuotool/` 更名 `/aimanager/`**：目录名与产品名（AI 管理大师）对齐；工作台工具入口、办公集引导卡、Ctrl+K 面板项同步改指新路径（内部标识同步更名 PATHS.AIMANAGER / data-aimanager-link）；**旧路径 `/fuotool/` 保留极简跳转壳**（meta refresh + JS replace 同标签页、noindex），老书签零断链
> - **温故知新迁独立站**：工作台侧栏「温故知新」改为跳转 `https://wgzx.space.zhipuaidemo.cn`（**同标签页导航，不新开标签**）；仓库 `wgzx/` 目录保留归档、不再作为入口；sitemap 同步收录独立站地址
> - **Secret Key 轮换闭环**：用户已在 Supabase 控制台完成 Rotate（五A① 落地），README 警示改为「已完成轮换」+「再次泄露即再次轮换」复检提醒
> - **版本矩阵**：站本文案 v0.9.9→v1.0.0（main 徽标 / aimanager 页脚 / README 总览）；drive config.js v6→v7、sidebar.js v10→v11（29 HTML）、app.js v7→v8、palette.js v6→v7、SW 注册参数 v6→v7；SW 缓存 fuo-shell-v12→v13（config/sidebar/palette 内容变更，老访客强制刷新）；SQL 无新增
>
> **v0.9.9 安全（DeepSeek 审计跟进）+ 根路径落地页：**
>
> - **profiles 匿名读收紧（supabase-v8.sql，本轮唯一真隐患）**：原 profiles_select_all=using(true)——拿 anon key 即可整表拖走全部账号的用户名+邮箱；收紧为「自己或 System」，匿名拖库面清零。登录/注册预检改走三个 security definer RPC（lookup_login_email / check_username_free / check_email_free，精确匹配单行）；/u/ 公开主页与 /n/ 公开笔记页作者显示改查脱敏视图 profiles_public（无 email 列）；封禁检查/设置页/侧栏等读自己行不受影响，System 管理面照常。**上线顺序：先跑 v8 → 紧接上传新前端**（过渡期现象见 SQL 尾注）
> - **全站 meta CSP（36 个 HTML）**：脚本/样式锁 self+inline、连接仅限本域+Supabase（fuotool 放行 Google Fonts；wgzx 因支持自配 AI 端点连接层放开 https:）、object-src none / base-uri self；诚实边界：HSTS / frame-ancestors meta 表达不了，迁 CF/Netlify 后 _headers 自动补齐
> - **RLS 全量审计矩阵（9 表 × 4 操作）**入 README「五A、安全运维清单」：写侧全部完备；announcements 无 update 策略系前端删+插实现，非漏洞；audit_log 只追加不可篡改
> - **根路径升级真落地页**：从纯 JS 重定向改为品牌落地页（h1+描述+双按钮静态可索引、无 JS 可点、meta refresh 兑底 3 秒），JS 正常时依旧按登录态秒级分流零闪烁
> - **运维基线入 README 五A**：Secret Key 轮换步骤（仓库文件无密钥本体，已全项目扫描确认）；Supabase Auth Rate Limits 收紧建议 + 可选 CAPTCHA；前端「5 次锁 15 分钟」明确定性为体验层
> - **版本矩阵**：main app.js v3→v4；sidebar.js v9→v10（29 HTML）；SW 缓存 fuo-shell-v11→v12 + 注册参数 v5→v6（drive HTML 本轮全量注入 CSP，老访客强制刷新缓存）；站本文案 v0.9.8→v0.9.9（main 徽标 / fuotool 页脚 / README 总览）；SQL 新增 supabase-v8.sql（SQL 总数 8→9）
>
> **v0.9.8 体验（主页仪表盘再放大 + 点击深仰缓回）+ 温故知新更新：**
>
> - **仪表盘再放大**：全站容器 1200→1280px，Hero 双列比 0.88:1.12→0.80:1.20、列间距 48→36px，工作台仪表盘展示宽约 627→727px（再 +16%，累计较初版约 +45%）；≤960px 单列下展示上限 640→720px；961~1217px 视口段标题字号 5vw→4.6vw 换取展示空间，≥1218px 仍封顶 56px——全段标题无折行（node 数值验算最窄余量 ≥15px）
> - **点击深仰缓回**：按下仪表盘时后仰角 ×1.8 快速加深（最多 10.8°），松开后约 0.9s 缓慢恢复到悬停角/归位（释放窗口内专用慢插值 0.05，明显慢于常规跟随）；pointerdown preventDefault + setPointerCapture 防截图拖拽丢事件；系统减少动效 / 触屏无悬浮不启用
> - **温故知新更新**：同步用户自更版 wgzx（style.css / core.js / header.js / study.js / subject-history.js / README 六文件）
> - **版本矩阵**：main style.css v10→v11、fx.js v4→v5；站本文案 v0.9.7→v0.9.8（main 徽标 / fuotool 页脚 / README 总览）；drive SW 缓存不变（fuo-shell-v11，scope 不含 main/wgzx）
>
> **v0.9.7 体验（主页 Hero 仪表盘展示放大 + 悬停 3D 后仰）：**
>
> - **展示主角化**：全站容器 1120→1200px（导航/分区同步保持对齐），Hero 双列比 1.04:0.96→0.88:1.12，工作台仪表盘展示宽约 500→600px（约 +20%，高同比），≤960px 单列下展示上限 500→640px——标题在 961~1150px 视口段无折行风险（字号随 5vw 缩放验证）
> - **悬停 3D 后仰**：鼠标悬停仪表盘时，指针所在位置轻微向后仰（最大 6°，recede 手法：顶后仰=正 rotateX、右后仰=正 rotateY），rAF + lerp 平滑跟随、离开平滑复位并清内联 transform；系统减少动效 / 触屏无悬浮不启用，与光斑同挂 fxSpot 开关；纯 transform 不加 hover 阴影（遵守光预算治理）
> - **版本矩阵**：main style.css v9→v10、fx.js v3→v4；站本文案 v0.9.6→v0.9.7（main 徽标 / fuotool 页脚 / README 总览）
>
> **v0.9.6 修复（反馈 SQL 无限递归）：**
>
> - **`supabase-feedback.sql` 关键修复**：旧版插入策略把 60 秒限流写成「在 feedback 自己的 WITH CHECK 里 `not exists` 查 feedback 本表」——PostgreSQL 行级安全不允许策略引用所在表自身，所有登录用户提交反馈都会报 `infinite recursion detected in policy for relation "feedback"`（42P17）
> - **修法（Supabase 官方同表检查模式）**：新增 `security definer` 辅助函数 `is_system()`（System 判断，同时断开对 profiles RLS 的求值链依赖）与 `can_submit_feedback()`（60 秒限流，以表所有者身份绕过 feedback 自身 RLS）；三条策略全部改为调用函数，并用 `(select fn())` 写法单次求值（RLS 性能规范）
> - **幂等保数据**：表 / 约束 / 索引不动，旧库整段重跑即修复（策略 drop 重建），已有反馈不受影响；游客与管理台读删路径本就正常，无需任何前端配合改动
> - **前端提示**：feedback.js 错误映射 42P17（明确提示重跑最新 SQL）；feedback.js 引用参数统一 v3、SW 缓存 fuo-shell-v11、注册参数 v5
>
> **v0.9.5 更新（《界面与布局优化方案》20 条执行项全量落地）：**
>
> - **尺度系统**：字号收敛 8 档（最小 12px）、间距 8 档（4px 网格）、圆角 5 档，新增 --fs-*/--sp-*/--r-* 令牌；断点统一 560/960/961；触控目标移动 44px / 桌面 32px
> - **色彩与图标**：图标色相 5 tone 收敛清零（gold 并入 amber、收藏页 8 色本地调色板并入 --ic 包络、办公页硬编码金修复，亮色对白底全部 ≥3:1）；密码强度条改 Teal 三阶；描边双层补完（亮色输入框边界 4.71:1）
> - **品牌统一**：/fuotool/ 主色回归 Teal（橙仅存「立即下载」CTA 与关键数据）、中文字体全站无衬线、favicon 恢复全站标准版
> - **主页 Hero 升级**：真实工作台截图替换抽象 mock + 关键数据统计带（17 工具 / 4 办公 / 9 学科 / 100% 本地）
> - **工作台信息架构**：新手引导改首次访问浮层；工具磁贴 16→8 高频 + 最近使用排序 + 「全部工具」入口；侧栏收藏计数徽标；统计「—/0」语义统一；面包屑全面汉化
> - **过渡与动效**：105 处 transition 收敛三档（120/180/260ms）+ 统一缓动；正文行长 68/72ch；drive 弹窗入场动画修复
> - **微交互打磨**：卡片微光统一 alpha 0.06；复制反馈统一 toast 1.6s；⌘/Ctrl+Enter 执行主操作（9 工具 + 平台感知提示）；收藏/笔记骨架屏；三处空态视觉统一
> - **资源版本矩阵**：style.css v9 / tool.css v7 / tool-page.js v8 / app.js v7 / sidebar.js v9 / SW fuo-shell-v10
>
> **v0.9.4 更新（温故知新接入 + 预览全站化 + 主题切换修复 + 布局 P0）：**
>
> - **`/wgzx/` 温故知新**：全新独立子站整体并入（红色独立设计语言，与主站互不影响）；侧栏「办公集」与「收藏」之间新增导航项，sitemap 已收录
> - **预览模式全站化**：`?preview=1` 一次进入即记忆（localStorage `fuo-preview`），工作台全部子页面免登录自由漫游（设置 / 收藏 / 回收站 / 办公集 / 管理台 / Terminal / 全部工具页 / wgzx），侧栏底部「退出预览」一键退出，`?preview=0` 显式清除
> - **亮暗切换三连修复**：切换后背景恒黑（View Transitions 层级显式声明 old=1/new=2 + skipTransition 三重兜底）；亮切暗闪白（双向统一「目标主题从点击处扩散」）；侧栏折叠/展开无动效（grid 轨道 0.3s 过渡 + padding 同步）；首帧画布按主题着色防加载白闪
> - **布局 P0**：消除工作台横向溢出（装饰层越界根因修复 + overflow-x 兜底）；≤560px 侧栏改离屏抽屉（汉堡按钮 + 遮罩 + Esc + 焦点管理）；工具页画布 780→1080 加宽居中、JSON/Base64/哈希/URL/Diff/UUID/密码 7 工具输出区统一（状态徽标 + 独立复制 + 状态行）；文字对比度全组达标复核
> - **资源版本全线 bump**：style.css v8 / theme.js v5 / sidebar.js v8 / config.js v6 / tool-page.js v7，SW 缓存 fuo-shell-v9——部署后强刷自动生效
>
> **v0.9.3 视觉升级（配色 v1.1「高级化升级」全站落地）：**
>
> - **光预算治理**：teal 光晕 28 处收拢到 4 处（Hero 极光 ×2 / 品牌标志微光 / 键盘焦点环，alpha 累计 7.54→1.39）；移除所有 hover 投影 / 装饰高光线 / 文字辉光 / 徽章辉光，hover 改用中性描边提亮 + 底色 ΔL≥3%，画面安静下来
> - **色预算治理**：图标色相 8→5 统一包络（cyan→teal · fuchsia→violet · orange→amber · emerald→green H142°；暗色 L72%/S60%、亮色 L32%/S62%），最小色相间距 13°→30°，不再「花」
> - **灰精度**：文字五档重建（--text/--text-2/--muted/--faint/--disabled），暗 faint 3.20→5.34:1 AA、亮 faint 3.00→5.04:1 AA，小字终于能读；面层明度阶梯重新分布（卡片 #0F1216 / hover #14191F / 弹层 #1A1F26）
> - **质感细节**：阴影换冷调墨色 rgba(2,8,12)；渐变文字三段彩虹→两端收敛；噪点 0.05→0.035；网格线改中性；焦点环提实（α 0.85）；选中底收住；**卡片上缘内高光**（inset 0 1px 0）让深色卡片有厚度
>
> **v0.9.1 修复与增强（依据《改进方案》17 项清单）：**
>
> - **P0 安全**：密码最低 8 位 + 实时强度条 + 密码≠用户名 + 连续失败 5 次锁 15 分钟；忘记密码闭环（邮件重置→自动进「设置新密码」模式）；服务条款与隐私政策页（注册强制勾选）；`_headers` 安全响应头
> - **P1 体验**：游客免登录试用 JSON / Base64（结果仅存本机，登录后同步）；登录后精准回跳原页面（`next` 参数贯通全站）；新用户工作台三步上手引导卡；主页/侧栏/页脚工具数全部统一为「17 款」
> - **P2 SEO**：OG/Twitter 分享卡（含 1200×630 封面图）；JSON-LD 结构化数据；sitemap.xml + robots.txt；主页关键词段落
> - **P3 打磨**：全站 35 个页面资源版本号统一 v=5；GitHub 链接修正为 Finokuo/Finokuo.github.io；注册弹窗邮箱 label 按模式切换
>
> **v0.9.0 新增：**
> - **`/fuotool/` 桌面版下载页**：暗色编辑排版设计（流体粒子背景 + 衬线大标题），含 AI 管理大师控制台自动演示、PC / iPhone / Android 设备扫描交互演示、下载卡与 FAQ；下载按钮预留 `DOWNLOAD_URL` 常量，exe 发布后填入直链即全局生效
> - **AI 管理大师网页端入口**：办公集金色引导卡 + 工作台办公集卡入口 + Ctrl+K 面板「Fuo Tool 桌面版」页面项，均指向 `/fuotool/`（完整功能在桌面版 exe 中提供）
>
> **v0.9.0 修复：**
> - 管理台 `System` 误判：原版把「档案查询出错」（如未执行 supabase-admin.sql 导致 status 列缺失）也当成「非 System」拒之门外；现拆成 查询出错 / 无档案行（回退注册名判定）/ 用户名不符（显示实际用户名）三分支，提示可自查
> - 点击头像直达个人展示页：工作台与全部子页面侧栏头像均可点击（含键盘 Enter/Space），跳转 `/drive/u/?u=<用户名>`

## 附：文件说明

| 文件 | 作用 |
|------|------|
| `root/index.html` | 根路径秒级分流（读 localStorage 判断登录态） |
| `main/index.html` | 主页：Hero / 功能 / 工具一览 / 三步开始 / CTA / 登录注册弹窗 |
| `drive/index.html` | 工作台：问候、快捷笔记（云同步）、工具入口（16+3）、办公三件套卡 |
| `assets/js/config.js` | Supabase 地址 + Publishable Key + 路径配置（预览环境自动适配） |
| `assets/js/theme.js` | 亮/暗主题 + 主题色（v0.8）切换与记忆 |
| `assets/css/accent.css` | 6 种主题色变量覆盖层（v0.8 新增） |
| `assets/vendor/supabase.min.js` | Supabase JS SDK（UMD 本地打包，约 220KB，无 CDN 依赖） |
| `drive/office/` | 办公集：目录页 + 待办清单 + 习惯打卡 + 番茄钟 + 共享数据层 |
| `drive/recycle/` | 独立回收站页（v0.8） |
| `drive/n/index.html` | 公开笔记分享页（`/n/?id=<笔记ID>`，匿名可读） |
| `drive/admin/` | 图形化管理台（System 专属，v0.8） |
| `aimanager/index.html` | **v0.9 新增（v1.0.0 由 `fuotool/` 更名）**：AI 管理大师桌面版下载页（单文件自包含） |
| `fuotool/index.html` | **v1.0.0 新增**：旧路径跳转壳（meta refresh → `/aimanager/`，noindex，老书签零断链） |
| `wgzx/` | **v0.9.4 接入**：温故知新（初中全科复习，双击 index.html 亦可独立使用；`server.mjs` 为可选本地 AI 反代）；**v1.0.0 起入口迁至独立站 wgzx.space.zhipuaidemo.cn，本目录保留归档** |
| `main/terms.html` + `main/privacy.html` | **v0.9.1 新增**：服务条款 / 隐私政策（注册强制勾选） |
| `_headers` / `robots.txt` / `sitemap.xml` | **v0.9.1 新增**：安全响应头 + SEO 爬虫规则 |
| `assets/og-cover.png` | **v0.9.1 新增**：社交分享封面图（1200×630） |
| `supabase-setup.sql` | 建表 + RLS 策略 + 触发器（全量，幂等可重复执行） |
| `supabase-notes.sql` | 云笔记增表（notes/folders/notes collections） |
| `supabase-admin.sql` | System 管理员增量（profiles.status + 触发器） |
| `supabase-v5.sql` | v0.7 增量：回收站软删除 / 公告表 / 操作日志 / 用户简介（幂等） |
| `supabase-v6.sql` | **v0.8 增量**：笔记置顶 / 公开分享 / 版本历史 / 办公集云同步（幂等） |
| `supabase-tester-password.sql` | **设置类**：Tester 统一密码——用户名含 tester 的账号按注册顺序重置为 123456T1 / 123456T2…（幂等可重跑，踢旧会话 + audit 留痕） |
| `supabase-v7.sql` | **v0.9.2 增量**：System 改密 RPC `admin_reset_password`（Terminal `passwd` 命令 + 管理台「改密」按钮共用；bcrypt 入库、强制下线、审计留痕、仅 authenticated 可调用） |
| `supabase-v8.sql` | **v0.9.9 增量**：profiles 匿名读收紧——三预检 RPC（登录反查/重名/重邮箱）+ 脱敏视图 profiles_public + select 策略收为「自己或 System」；**必须先执行再上传 v0.9.9 前端** |
| `drive/manifest.json` + `drive/sw.js` | PWA：安装清单 + 离线缓存壳（仅 https 生效） |
| `drive/u/index.html` | 公开用户主页（`/u/?u=用户名`，未登录可看） |
