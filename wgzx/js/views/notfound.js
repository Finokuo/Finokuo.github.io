// 温故知新静态版 · 404 视图(未知 hash 不再静默回首页)
;(function () {
  'use strict'

  const W = window.W
  if (!W.views) W.views = {}

  W.views.notfound = function (rootEl, view) {
    document.title = '页面不存在 · 温故知新'
    rootEl.appendChild(
      W.ui.emptyState(
        'search',
        '页面不存在',
        '地址「#/' + W.esc(String(view && view.path ? view.path : '')) + '」没有对应的页面。可能链接过期或输入有误。',
        W.ui.btn('回首页', { variant: 'primary', icon: 'home', onClick: function () { W.go('home') } }),
      ),
    )
  }
})()
