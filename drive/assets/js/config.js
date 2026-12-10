/* Fuo Tools · 仪表盘配置（与 main 共用同一份 Supabase 项目） */
window.FUO_CONFIG = {
  SUPABASE_URL: 'https://mxvlyuteecnyencjebyt.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_wfnd9vfQ-_7BsyG56p20Ew_9L_j02oA',
  SUPABASE_REF: 'mxvlyuteecnyencjebyt',
};

/**
 * v1.2.1：站点始终部署在域名根路径（/main/ /drive/），不再有子目录前缀。
 * 原先的「沙盒预览（挂在 /fuo/ 下）自动带前缀」逻辑已移除——它服务于上一任
 * 开发环境的预览需求，线上永不命中，留着只会在将来路径意外含 /fuo/ 时静默
 * 改错全站导航。变量保留（大量路径拼接依赖它），取值固定。
 */
window.FUO_BASE = '';

window.FUO_SUFFIX = '/';

window.FUO_PATHS = {
  MAIN: window.FUO_BASE + '/main' + window.FUO_SUFFIX,
  DRIVE: window.FUO_BASE + '/drive' + window.FUO_SUFFIX,
  // 开发集目录页：/drive/tool-cluster/（各工具在其下的独立子目录）
  TOOL_CLUSTER: window.FUO_BASE + '/drive/tool-cluster' + window.FUO_SUFFIX,
  // 云笔记（开发集成员之一）：/drive/tool-cluster/notes/
  NOTES: window.FUO_BASE + '/drive/tool-cluster/notes' + window.FUO_SUFFIX,
  // 收藏 / 设置
  FAVORITES: window.FUO_BASE + '/drive/favorites' + window.FUO_SUFFIX,
  SETTINGS: window.FUO_BASE + '/drive/settings' + window.FUO_SUFFIX,
  // v0.8：办公集 / 回收站 / 公开笔记页 / 公开主页
  OFFICE: window.FUO_BASE + '/drive/office' + window.FUO_SUFFIX,
  // v1.1.2 温故知新：优先指向同包内的 /wgzx/index.html（静态版随包部署，同标签页跳转），
  // 由 assets/js/wgzx-nav.js 后台探测；包内不存在（站长未并入）时自动改跳独立站 WGZX_FALLBACK
  WGZX: window.FUO_BASE + '/wgzx/index.html',
  // ⚠ 独立站域名唯一事实源：改这一行即可（wgzx-nav.js / sidebar.js 都会读它）。
  //   当前线上：wgrzx.space.zhipuaidemo.cn（新站）
  //   历史：wgzx.space.zhipuaidemo.cn（旧站，已过期返回 410）
  //   规划：wgzx.cc.cd（免费三级域名，待 EdgeOne 部署完成后可整体切到此处）
  WGZX_FALLBACK: 'https://wgrzx.space.zhipuaidemo.cn/',
  RECYCLE: window.FUO_BASE + '/drive/recycle' + window.FUO_SUFFIX,
  N: window.FUO_BASE + '/drive/n' + window.FUO_SUFFIX,
  U: window.FUO_BASE + '/drive/u' + window.FUO_SUFFIX,
};

/**
 * 开发集内跳转：slug → /drive/tool-cluster/<slug>/
 */
window.FUO_TOOL_URL = function (slug) {
  return window.FUO_BASE + '/drive/tool-cluster/' + encodeURIComponent(slug) + window.FUO_SUFFIX;
};

/**
 * v0.8：办公集内跳转：slug → /drive/office/<slug>/
 */
window.FUO_OFFICE_URL = function (slug) {
  return window.FUO_BASE + '/drive/office/' + encodeURIComponent(slug) + window.FUO_SUFFIX;
};

/**
 * v0.9.1 免登录试用白名单：这些工具未登录也可直接使用，
 * 结果仅保存在本机（tool-page.js / sidebar.js 守卫放行 + 试用横幅）。
 */
window.FUO_TRIAL_TOOLS = { json: 1, base64: 1 };

/**
 * v1.2.0 站点口径（B2：版本号与工具数量的单一事实源）
 *  · toolsLocal = 开发集本地工具数（= tool-page.js 注册表条目数，目录页会自动核对）
 *  · toolsCloud = 云端工具数（云笔记 1 款）
 *  首页文案、侧栏徽标、命令面板、manifest 描述、README 均以此为准。
 */
window.FUO_SITE = { version: 'v1.4.0', toolsLocal: 32, toolsCloud: 1 };

/* B2：站内工具数量文案与 FUO_SITE 同步。各页静态 HTML 已写好正确数值（无 JS 也正确），
 * 这里只在运行时按单一口径纠偏，避免日后改了 FUO_SITE 却漏改某处文案。
 * 用法：<span data-site-count="local">24</span>（本地工具数）/ data-site-count="total"（含云笔记的总数） */
document.addEventListener('DOMContentLoaded', function () {
  var site = window.FUO_SITE;
  if (!site) return;
  var els = document.querySelectorAll('[data-site-count]');
  for (var i = 0; i < els.length; i++) {
    var kind = els[i].getAttribute('data-site-count');
    els[i].textContent = String(kind === 'total' ? (site.toolsLocal + site.toolsCloud) : site.toolsLocal);
  }
});

/**
 * v0.9.4 预览模式（全站自由访问）：
 *  · 入口：任意页 URL 带 ?preview=1 → 记忆到 localStorage(fuo-preview)，
 *    此后整站免登录漫游，不再被守卫送回主页（旧版只认当前 URL，故只能进两页）；
 *  · 退出：URL 带 ?preview=0，或点侧栏用户卡上的「退出预览」→ 清除并恢复登录守卫；
 *  · 各页守卫统一读 window.FUO_PREVIEW（含 URL 与记忆两种来源）。
 *  本脚本先于各页守卫脚本加载，保证 FUO_PREVIEW 就绪。
 */
window.FUO_PREVIEW = (function () {
  try {
    var q = window.location.search;
    if (q.indexOf('preview=0') !== -1) {
      localStorage.removeItem('fuo-preview');
      return false;
    }
    if (q.indexOf('preview=1') !== -1) {
      localStorage.setItem('fuo-preview', '1');
      return true;
    }
    return localStorage.getItem('fuo-preview') === '1';
  } catch (e) { return false; }
})();
