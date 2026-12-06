// 站点配置(单一事实源): 中考信息由配置派生, 避免多处硬编码年份
// 上线批次更新此文件时请同步 bump version, sw-static.js 缓存清单随之失效
window.WGZX_SITE_CONFIG = {
  version: 'v2.19',   // 版本号: 与 sw-static.js 的 VERSION(wg-static-v2.19)同步递增 → SW 缓存自动换新
  exam: {
    city: '深圳',
    yearBase: 2026,      // 基准年份(仅作展示默认值; 实际倒计时按月日自动滚动)
    month: 6,            // 6 月
    day: 26,             // 26 日(文化课考试首日)
    span: '6月26日—28日',
    label: '深圳中考倒计时',
    totalScore: 630,
  },
  features: {
    lab: true,    // 虚拟实验室
    view: true,   // 看图理解
    mock: true,   // 模拟面试
    lab3d: true,  // 3D 实验台(WebGL 不可用时自动回退 2D 实验室)
    more: true,   // 全部功能页(顶栏入口)
  },
}
