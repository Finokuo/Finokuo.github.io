/* =====================================================
 * Fuo Tools · 全局配置
 * 说明：SUPABASE_ANON_KEY（Publishable Key）本就是设计给
 * 前端公开使用的，配合数据库 RLS 行级安全策略可安全暴露。
 * ⚠️ 千万不要把 sb_secret_ 开头的 Secret Key 放进任何前端文件！
 * ===================================================== */
window.FUO_CONFIG = {
  // Supabase 项目地址（来自你的项目 ref：mxvlyuteecnyencjebyt）
  SUPABASE_URL: 'https://mxvlyuteecnyencjebyt.supabase.co',

  // Publishable Key（可公开，仅此一把！）
  SUPABASE_ANON_KEY: 'sb_publishable_wfnd9vfQ-_7BsyG56p20Ew_9L_j02oA',

  // Supabase 项目 ref（根路径跳转判断登录态用）
  SUPABASE_REF: 'mxvlyuteecnyencjebyt',
};

/**
 * 计算站点基础路径。
 * v1.2.1：站点始终部署在域名根路径，路径为 /main/ /drive/。
 * 原先的「沙盒预览（挂在 /fuo/ 之下）自动带前缀」逻辑已移除，理由同 drive 侧 config.js。
 */
window.FUO_BASE = '';

window.FUO_SUFFIX = '/';

window.FUO_PATHS = {
  MAIN: window.FUO_BASE + '/main' + window.FUO_SUFFIX,
  DRIVE: window.FUO_BASE + '/drive' + window.FUO_SUFFIX,
  // 开发集目录页：/drive/tool-cluster/（各工具在其下的独立子目录）
  TOOL_CLUSTER: window.FUO_BASE + '/drive/tool-cluster' + window.FUO_SUFFIX,
};

/**
 * 开发集内跳转：slug → /drive/tool-cluster/<slug>/
 */
window.FUO_TOOL_URL = function (slug) {
  return window.FUO_BASE + '/drive/tool-cluster/' + encodeURIComponent(slug) + window.FUO_SUFFIX;
};

/**
 * v0.9.1 免登录试用白名单：这些工具未登录也可直接使用，
 * 结果仅保存在本机（tool-page.js / sidebar.js 守卫放行 + 试用横幅）。
 */
window.FUO_TRIAL_TOOLS = { json: 1, base64: 1 };
