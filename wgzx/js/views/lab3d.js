// 3D 实验台视图(#/lab3d 列表 · #/lab3d/<expId> 分步实验 · #/lab3d/free-chem · #/lab3d/free-phys)
// 依赖: W.h/W.icon/W.toast/W.go/W.store/W.recordLabRun/W.addWrongQuestion/W.bumpActivity
//       WGZX_LAB / WGZX_LAB3D_EQUIPMENT / WGZX_LAB3D_CHEM / WGZX_LAB3D_PHYS / WGZX_LAB3D(引擎)
// 交互: 拖动器材移动 · 拖动中 R 旋转 · Shift+拖动升降 · 试剂瓶/容器可互倒液体并触发反应
;(function () {
  'use strict'

  var W = window.W
  if (!W.views) W.views = {}

  var EQ = window.WGZX_LAB3D_EQUIPMENT || {}
  var CHEM = window.WGZX_LAB3D_CHEM || []
  var PHYS = window.WGZX_LAB3D_PHYS || []
  var BIO = window.WGZX_LAB3D_BIO || { specimens: {}, slides: [], materials: [] }
  var MATCH = window.WGZX_LAB3D_MATCH || { find: function () { return { reaction: null } }, examples: function () { return [] } }

  function LB() { return window.WGZX_LAB || { experiments: [], renderers: {} } }
  function findExp(id) {
    var list = LB().experiments
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]
    return null
  }
  function kpTitle(uid) {
    var hit = W.data && W.data.getKP && W.data.getKP(uid)
    return hit && hit.kp ? hit.kp.title : ''
  }
  function clamp01(v) { return Math.max(0, Math.min(1, v || 0)) }
  function fmtNum(v) {
    if (typeof v !== 'number' || !isFinite(v)) return String(v)
    return Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2)
  }

  // ---------- 计算(与 2D 实验室同口径, 供 3D 读数/数据表共用) ----------
  var CALC = {
    'lab-phy-06': function (v) {
      var I = v.U / (v.R1 + v.R2)
      return { I: I, U1: I * v.R1, U2: I * v.R2, Rt: v.R1 + v.R2 }
    },
    'lab-phy-07': function (v) {
      var I1 = v.U / v.R1, I2 = v.U / v.R2
      return { I: I1 + I2, I1: I1, I2: I2, Rt: (v.R1 * v.R2) / (v.R1 + v.R2) }
    },
    'lab-phy-08': function (v) {
      var I = v.U / (v.R + v.Rp)
      var strength = I * v.N * (v.core ? 1 : 0.15)
      return { I: I, pins: Math.min(24, Math.round(strength / 55)), strength: strength }
    },
    'lab-phy-09': function (v) {
      var f = 10, u = v.u
      if (Math.abs(u - f) < 0.01) return { v: Infinity, nature: '不成像(u=f)', m: 0, real: false }
      var vv = (f * u) / (u - f)
      if (vv > 0) return { v: vv, nature: vv > u ? '倒立放大实像' : '倒立缩小实像', m: vv / u, real: true }
      return { v: -vv, nature: '正立放大虚像', m: -vv / u, real: false }
    },
    'lab-phy-10': function (v) { var F2 = (v.F1 * v.L1) / v.L2; return { F2: F2, mom1: v.F1 * v.L1, mom2: F2 * v.L2 } },
    'lab-chem-05': function (v) { return { rate: v.hcl * 1.4, turbid: Math.min(100, v.co2 * 22 + v.hcl * 8) } },
    'lab-chem-06': function (v) {
      var left = Math.max(0, v.naoh - v.hcl)
      return { left: left, color: left > 0.05 ? '红色(碱性)' : '无色(中性/酸性)', temp: 22 + v.hcl * 1.6 }
    },
    'lab-chem-07': function (v) {
      var d = ['', '析出红色固体(Fe 置换 Cu)', '析出银白色固体(Cu 置换 Ag)', '无明显现象(Cu 不如 Fe 活泼)', '剧烈析出银白色固体(Fe 置换 Ag)']
      return { result: d[Math.min(4, Math.max(1, Math.round(v.pair)))] || '' }
    },
    'lab-chem-08': function (v) { return { na2co3: v.co2 * 0.9, phenol: v.naoh > 0.1 && v.co2 < 0.95 } },
    'lab-chem-09': function (v) { return { before: m2(v), after: m2(v), delta: 0 } },
    'lab-bio-04': function (v) { var obj = [10, 40, 100][Math.min(2, Math.max(0, v.objective))] || 10; return { total: obj * 10, cells: Math.max(1, Math.round(2400 / (obj * obj))) } },
  }
  function m2(v) { return v.phosphorus * 0.5 + v.o2 * 1.2 }

  // ---------- 场景定义: 器材摆放 + 接线 ----------
  var SCENES = {
    'lab-phy-06': {
      items: [
        { app: 'cell', eq: 'battery-pack', at: [-4.6, 0, 2.2] },
        { app: 'switch', eq: 'switch', at: [-2.2, 0, 2.6] },
        { app: 'r1', eq: 'resistor-5', at: [0.3, 0, 1.1], rot: [0, 0.35, 0] },
        { app: 'r2', eq: 'resistor-10', at: [0.6, 0, -1.5], rot: [0, -0.35, 0] },
        { app: 'ammeter', eq: 'ammeter', at: [3.1, 0, 2.3], rot: [0, -0.35, 0] },
        { app: 'voltmeter', eq: 'voltmeter', at: [3.6, 0, -1.7], rot: [0, -0.35, 0] },
        { app: 'wire', eq: 'wire', at: [-4.4, 0, -0.2] },
      ],
      wires: [
        ['cell.pos', 'switch.a'], ['switch.b', 'r1.a'], ['r1.b', 'r2.a'], ['r2.b', 'ammeter.pos'],
        ['ammeter.neg', 'cell.neg'], ['voltmeter.pos', 'r1.a'], ['voltmeter.neg', 'r1.b'],
      ],
    },
    'lab-phy-07': {
      items: [
        { app: 'cell', eq: 'battery-pack', at: [-4.6, 0, 2.2] },
        { app: 'switch', eq: 'switch', at: [-2.2, 0, 2.6] },
        { app: 'r1', eq: 'resistor-5', at: [0.4, 0, 1.6], rot: [0, 0.2, 0] },
        { app: 'r2', eq: 'resistor-10', at: [0.8, 0, -1.9], rot: [0, -0.2, 0] },
        { app: 'ammeter', eq: 'ammeter', at: [3.2, 0, 2.3], rot: [0, -0.3, 0] },
        { app: 'voltmeter', eq: 'voltmeter', at: [3.7, 0, -1.7], rot: [0, -0.3, 0] },
        { app: 'wire', eq: 'wire', at: [-4.4, 0, -0.2] },
      ],
      wires: [
        ['cell.pos', 'switch.a'], ['switch.b', 'r1.a'], ['switch.b', 'r2.a'],
        ['r1.b', 'ammeter.pos'], ['r2.b', 'ammeter.pos'], ['ammeter.neg', 'cell.neg'],
        ['voltmeter.pos', 'r1.a'], ['voltmeter.neg', 'r1.b'],
      ],
    },
    'lab-phy-08': {
      items: [
        { app: 'cell', eq: 'battery-pack', at: [-4.6, 0, 2.2] },
        { app: 'switch', eq: 'switch', at: [-2.4, 0, 2.6] },
        { app: 'rheostat', eq: 'rheostat', at: [0.4, 0, 0.2] },
        { app: 'ammeter', eq: 'ammeter', at: [3.2, 0, 2.4], rot: [0, -0.3, 0] },
        { app: 'electromagnet', eq: 'electromagnet', at: [3.4, 0, -1.6] },
        { app: 'wire', eq: 'wire', at: [-4.4, 0, -0.2] },
      ],
      wires: [
        ['cell.pos', 'switch.a'], ['switch.b', 'rheostat.a'], ['rheostat.b', 'ammeter.pos'],
        ['ammeter.neg', 'electromagnet.a'], ['electromagnet.b', 'cell.neg'],
      ],
    },
    'lab-phy-09': {
      items: [
        { app: 'bench', eq: 'optical-bench', at: [0, 0, 0] },
        { app: 'candle', eq: 'candle', at: [-3, 0, 0] },
        { app: 'lens', eq: 'lens-convex', at: [0, 0, 0] },
        { app: 'screen', eq: 'screen', at: [3, 0, 0] },
        { app: 'ruler', eq: 'ruler', at: [0, 0, 2.6] },
      ],
      wires: [],
    },
    'lab-phy-10': {
      items: [
        { app: 'stand', eq: 'stand', at: [-2.5, 0, 0] },
        { app: 'lever', eq: 'lever', at: [0, 4.4, 0] },
        { app: 'hook', eq: 'hook-weight', at: [-1, 3.5, 0] },
        { app: 'spring', eq: 'spring-scale', at: [1, 3.3, 0] },
        { app: 'ruler', eq: 'ruler', at: [0, 0, 2.4] },
      ],
      wires: [],
    },
    'lab-chem-05': {
      items: [
        { app: 'flask', eq: 'flask-conical', at: [-2.2, 0, 0], liquid: { color: '#eaf6ff', ratio: 0.42 } },
        { app: 'funnel', eq: 'funnel-long', at: [-2.2, 1.42, 0] },
        { app: 'delivery', eq: 'delivery-tube-2', at: [-1.15, 1.45, 0], rot: [0, 0.5, 0] },
        { app: 'bottle', eq: 'gas-bottle', at: [2.2, 0, -0.6], liquid: { color: '#dff1ff', ratio: 0.15 } },
        { app: 'limewater', eq: 'beaker-100', at: [2.2, 0, 1.9], liquid: { color: '#f4f9ff', ratio: 0.55 } },
        { app: 'hcl', eq: 'reagent-bottle', at: [-4.6, 0, 1.6], liquid: { color: '#e8f4ff', ratio: 0.6 } },
        { app: 'limestone', eq: 'reagent-bottle', at: [-4.4, 0, -1.4], liquid: { color: '#d8d2c4', ratio: 0.55 } },
        { app: 'match', eq: 'combustion-spoon', at: [3.6, 0, 2.2] },
      ],
      wires: [],
    },
    'lab-chem-06': {
      items: [
        { app: 'beaker', eq: 'beaker-250', at: [-1.2, 0, 0], liquid: { color: '#f7f7f7', ratio: 0.55 } },
        { app: 'naoh', eq: 'reagent-bottle', at: [-4.2, 0, 1.8], liquid: { color: '#eafaf0', ratio: 0.6 } },
        { app: 'phenol', eq: 'dropper-bottle', at: [-4.2, 0, -1.2], liquid: { color: '#f7e9f2', ratio: 0.5 } },
        { app: 'hcl', eq: 'reagent-bottle', at: [1.8, 0, 2.2], liquid: { color: '#e8f4ff', ratio: 0.6 } },
        { app: 'dropper', eq: 'dropper', at: [1.4, 0, -1.6] },
        { app: 'rod', eq: 'glass-rod', at: [-0.2, 0, 1.8] },
      ],
      wires: [],
    },
    'lab-chem-07': {
      items: [
        { app: 'rack', eq: 'test-tube-rack', at: [0, 0, -1.6] },
        { app: 'tube1', eq: 'test-tube', at: [-2.2, 0, 0.4], liquid: { color: '#1d6fd8', ratio: 0.5 } },
        { app: 'tube2', eq: 'test-tube', at: [0, 0, 0.4], liquid: { color: '#f0f0f0', ratio: 0.5 } },
        { app: 'tube3', eq: 'test-tube', at: [2.2, 0, 0.4], liquid: { color: '#a9c9a4', ratio: 0.5 } },
        { app: 'fe', eq: 'iron-nail', at: [-3.6, 0, 2], rot: [0, 0, 1.2] },
        { app: 'cu', eq: 'cu', at: [-1.4, 0, 2.4], rot: [0, 0, 1.2] },
        { app: 'cuso4', eq: 'reagent-bottle', at: [3.4, 0, 2.2], liquid: { color: '#1d6fd8', ratio: 0.6 } },
        { app: 'agno3', eq: 'reagent-bottle', at: [4.6, 0, 0.6], liquid: { color: '#f0f0f0', ratio: 0.6 } },
        { app: 'feso4', eq: 'reagent-bottle', at: [-4.4, 0, -1.6], liquid: { color: '#a9c9a4', ratio: 0.6 } },
      ],
      wires: [],
    },
    'lab-chem-08': {
      items: [
        { app: 'flask', eq: 'flask-conical', at: [-1.4, 0, 0], liquid: { color: '#eafaf0', ratio: 0.45 } },
        { app: 'naoh', eq: 'reagent-bottle', at: [-4.2, 0, 1.6], liquid: { color: '#eafaf0', ratio: 0.6 } },
        { app: 'phenol', eq: 'dropper-bottle', at: [-4.2, 0, -1.2], liquid: { color: '#f7e9f2', ratio: 0.5 } },
        { app: 'co2', eq: 'gas-bottle', at: [2.2, 0, -1.2], liquid: { color: '#dff1ff', ratio: 0.2 } },
        { app: 'hcl', eq: 'reagent-bottle', at: [3.6, 0, 2], liquid: { color: '#e8f4ff', ratio: 0.6 } },
        { app: 'delivery', eq: 'delivery-tube', at: [0.8, 0, 0.2], rot: [0, -0.6, 0] },
      ],
      wires: [],
    },
    'lab-chem-09': {
      items: [
        { app: 'balance', eq: 'balance', at: [-2.6, 0, 0] },
        { app: 'flask', eq: 'flask-conical', at: [-3.6, 1.45, 0], liquid: { color: '#ffffff', ratio: 0.18 } },
        { app: 'phosphorus', eq: 'reagent-bottle', at: [2.6, 0, 1.8], liquid: { color: '#b03a2e', ratio: 0.5 } },
        { app: 'delivery', eq: 'delivery-tube', at: [-3.6, 2.9, 0] },
        { app: 'lamp', eq: 'alcohol-lamp', at: [-3.8, 0, 2.4] },
      ],
      wires: [],
    },
    'lab-bio-04': {
      items: [
        { app: 'microscope', eq: 'microscope', at: [-1.6, 0, -1] },
        { app: 'slide', eq: 'slide', at: [2, 0, 1.6] },
        { app: 'cover', eq: 'cover-glass', at: [2, 0, 0.9] },
        { app: 'dropper', eq: 'dropper', at: [0.6, 0, 2.2] },
        { app: 'iodine', eq: 'dropper-bottle', at: [3.4, 0, 1.8], liquid: { color: '#6b3a12', ratio: 0.5 } },
        { app: 'dish', eq: 'petri-dish', at: [2.4, 0, -1.6], liquid: { color: '#cfe8ff', ratio: 0.3 } },
      ],
      wires: [],
    },
  }

  // ==================== 分步实验 · 任务化操作 + 详细引导 ====================
  // 每步 = { how: [详细做法], why: '原理/为什么这样做', tasks: [任务] }
  // 任务种类: connect(点接线柱连线) / click(单击器材) / switch(闭合开关) / pour(拖动倾倒) /
  //          param(调节参数) / record(记录数据) / free(归纳确认)
  function Tc(pairs, label, extra) { var o = { k: 'connect', pairs: pairs, label: label }; if (extra) for (var k in extra) o[k] = extra[k]; return o }
  function Tk(app, label, extra) { var o = { k: 'click', app: app, label: label, count: 1 }; if (extra) for (var k in extra) o[k] = extra[k]; return o }
  function Tp(src, dst, label, extra) { var o = { k: 'pour', src: src, dst: dst, label: label }; if (extra) for (var k in extra) o[k] = extra[k]; return o }
  function Tm(key, label, extra) { var o = { k: 'param', key: key, label: label }; if (extra) for (var k in extra) o[k] = extra[k]; return o }
  function Tr(min, label, extra) { var o = { k: 'record', min: min, label: label }; if (extra) for (var k in extra) o[k] = extra[k]; return o }
  function Ts(label) { return { k: 'switch', label: label || '闭合开关读数' } }
  function Tf(label) { return { k: 'free', label: label } }
  /** 装片放到显微镜载物台上(把载玻片拖到显微镜上) */
  function Tmount(app, dst, label, extra) { var o = { k: 'mount', app: app, dst: dst, label: label }; if (extra) for (var k in extra) o[k] = extra[k]; return o }

  var OPS_DATA = {
    'lab-phy-06': [
      { how: ['① 放器材: 在右侧「①器材区」把电池组、开关、R₁、R₂、电流表、导线全部放上台面(点击器材名放置, 再点收回)。',
              '② 连线: 台面上的接线柱会亮起黄色小圆点——先单击一个接线柱(变绿表示已选中), 再单击另一个接线柱, 就连出一根导线。',
              '③ 按电流方向连 5 根: 电源正极→开关左端; 开关右端→R₁左端; R₁右端→R₂左端; R₂右端→电流表正接线柱; 电流表负接线柱→电源负极。'],
        why: '串联电路中电流只有一条路径, 各元件首尾顺次相连; 连接电路时开关必须断开, 防止接错短路烧坏电源或电表。',
        tasks: [Tc([['cell.pos', 'switch.a'], ['switch.b', 'r1.a'], ['r1.b', 'r2.a'], ['r2.b', 'ammeter.pos'], ['ammeter.neg', 'cell.neg']], '连接主电路(5 根导线)')] },
      { how: ['① 把电压表并联到 R₁ 两端: 单击电压表「正」接线柱→R₁ 左端, 再单击电压表「负」接线柱→R₁ 右端。',
              '② 单击台面上的开关(或③区「闭合开关」按钮)闭合电路, 读出电流表 I 与电压表 U₁。'],
        why: '电压表必须并联在被测元件两端; 电流要从正接线柱流入、负接线柱流出, 否则指针反偏。',
        tasks: [Tc([['voltmeter.pos', 'r1.a'], ['voltmeter.neg', 'r1.b']], '电压表并联 R₁ 两端'), Ts('闭合开关, 读出 I 与 U₁')] },
      { how: ['① 先单击开关断开电路(改接电表前必须断电)。',
              '② 把电压表两根线改接到 R₂ 两端——接对后, 原来 R₁ 上的旧线会自动拆除。',
              '③ 再闭合开关, 读出 U₂, 与 U₁ 相加验证 U = U₁ + U₂。'],
        why: '改接电路前必须断开开关; 串联电路总电压等于各部分电压之和。',
        tasks: [Tc([['voltmeter.pos', 'r2.a'], ['voltmeter.neg', 'r2.b']], '电压表改接 R₂ 两端', { remove: [['voltmeter.pos', 'r1.a'], ['voltmeter.neg', 'r1.b']] }), Ts('再次闭合开关, 读出 U₂')] },
      { how: ['① 拖动③区滑块改变 R₁ 或 R₂ 的阻值(如 5Ω→10Ω→20Ω)。',
              '② 每换一组阻值, 点「④数据记录」里的「记录一组」; 至少记录 2 组不同阻值的数据。'],
        why: '只测一组数据结论具有偶然性, 换用不同阻值多次测量才能归纳出普遍规律。',
        tasks: [Tr(2, '换阻值再测并记录 2 组数据', { distinct: ['R1', 'R2'] })] },
      { how: ['① 分析数据表: 每组都满足 I 处处相等、U₁ + U₂ = U、R₁ + R₂ = R。',
              '② 点击「执行本步」确认结论(也可直接点「生成报告」)。'],
        why: '串联分压: U₁:U₂ = R₁:R₂; 总电阻等于各电阻之和。',
        tasks: [Tf('归纳串联电路规律(点击确认)')] },
    ],
    'lab-phy-07': [
      { how: ['① 放器材: 电池组、开关、两个电阻、电流表、导线全部上台面。',
              '② 连线(共 6 根): 电源正极→开关左端; 开关右端→R₁ 左端; 开关右端→R₂ 左端(两电阻「首首相连」);',
              '③ R₁ 右端→电流表正接线柱; R₂ 右端→电流表正接线柱(「尾尾相连」); 电流表负接线柱→电源负极。'],
        why: '并联: 两个电阻首首相连、尾尾相连, 再接入电路; 电流有两条(或多条)路径。',
        tasks: [Tc([['cell.pos', 'switch.a'], ['switch.b', 'r1.a'], ['switch.b', 'r2.a'], ['r1.b', 'ammeter.pos'], ['r2.b', 'ammeter.pos'], ['ammeter.neg', 'cell.neg']], '连接并联电路(6 根导线)')] },
      { how: ['① 把电压表并联到 R₁ 两端(正接线柱→R₁ 左端, 负接线柱→R₁ 右端)。',
              '② 单击开关闭合, 读出电压 U 与干路电流 I。'],
        why: '并联各支路两端电压相等, 都等于电源电压。',
        tasks: [Tc([['voltmeter.pos', 'r1.a'], ['voltmeter.neg', 'r1.b']], '电压表并联 R₁ 两端'), Ts('闭合开关, 读出 U 与 I')] },
      { how: ['① 把电流表依次改串到两条支路: 单击电流表第 1 次→串入 R₁ 支路, 读出 I₁;',
              '② 再单击电流表第 2 次→串入 R₂ 支路, 读出 I₂; 验证 I = I₁ + I₂。'],
        why: '测支路电流时, 电流表必须串联在该支路中; 并联干路电流等于各支路电流之和。',
        tasks: [Tk('ammeter', '用电流表分别测 R₁、R₂ 支路电流(点击电流表 2 次)', { count: 2 })] },
      { how: ['① 拖动滑块改变 R₁ 或 R₂ 的阻值。', '② 每换一组记录一组数据, 至少 2 组不同阻值。'],
        why: '多次实验归纳普遍规律, 避免偶然性。',
        tasks: [Tr(2, '换阻值再测并记录 2 组数据', { distinct: ['R1', 'R2'] })] },
      { how: ['① 分析数据: 各组均满足 U 相等、I = I₁ + I₂。', '② 点击「执行本步」确认结论。'],
        why: '并联分流: I₁:I₂ = R₂:R₁; 总电阻小于任一支路电阻。',
        tasks: [Tf('归纳并联电路规律(点击确认)')] },
    ],
    'lab-phy-08': [
      { how: ['① 放器材: 电池组、开关、滑动变阻器、电流表、电磁铁、导线全部上台面。',
              '② 连线(共 5 根): 电源正极→开关左端; 开关右端→变阻器左下接线柱; 变阻器右下接线柱→电流表正接线柱;',
              '③ 电流表负接线柱→电磁铁左端; 电磁铁右端→电源负极。(变阻器「一上一下」接入)'],
        why: '滑动变阻器必须串联在电路中: 既保护电路, 又能改变线圈中的电流。',
        tasks: [Tc([['cell.pos', 'switch.a'], ['switch.b', 'rheostat.a'], ['rheostat.b', 'ammeter.pos'], ['ammeter.neg', 'electromagnet.a'], ['electromagnet.b', 'cell.neg']], '连接电磁铁电路(5 根导线)')] },
      { how: ['① 单击开关闭合。', '② 拖动③区「变阻器接入阻值」滑片(Rp), 观察电流表示数与吸起大头针数目的变化。'],
        why: '控制变量: 研究电流对磁性的影响时, 必须保持线圈匝数相同。',
        tasks: [Ts('闭合开关'), Tm('Rp', '移动滑片改变电流(拖动 Rp 滑块)', { touched: true })] },
      { how: ['① 改变线圈匝数: 拖动③区「线圈匝数」滑块(如 400 匝→800 匝)。',
              '② 电流不变(电路没变), 观察吸起大头针数目随匝数增多而增多。'],
        why: '电流一定时, 线圈匝数越多, 电磁铁磁性越强。',
        tasks: [Tm('N', '增加线圈匝数(拖动匝数滑块)', { touched: true })] },
      { how: ['① 切换「铁芯」滑块(1→0 抽出铁芯, 再 0→1 插回), 对比吸起大头针数目。'],
        why: '铁芯被磁化后磁场大大增强, 所以有铁芯的电磁铁磁性强得多。',
        tasks: [Tm('core', '抽插铁芯对比(切换铁芯 1/0)', { touched: true })] },
      { how: ['① 对比数据: 电流越大、匝数越多、有铁芯 → 吸起大头针越多。', '② 点击「执行本步」确认结论。'],
        why: '转换法: 用吸起大头针的数目反映电磁铁磁性强弱。',
        tasks: [Tf('归纳电磁铁磁性强弱的影响因素(点击确认)')] },
    ],
    'lab-phy-09': [
      { how: ['① 依次单击蜡烛、凸透镜、光屏——每单击一件就在调节它的高度, 使烛焰、透镜中心、光屏中心大致在同一高度(共轴)。',
              '② 单击蜡烛同时点燃它, 台面出现烛焰与光路。'],
        why: '共轴调节: 三者中心在同一水平直线上, 像才能成在光屏中央。',
        tasks: [Tk('candle', '点燃蜡烛并调高度(单击蜡烛)'), Tk('lens', '调节凸透镜高度(单击凸透镜)'), Tk('screen', '调节光屏高度(单击光屏)')] },
      { how: ['① 拖动蜡烛(或③区「物距 u」滑块), 把物距调到 20cm 以上(u > 2f)。',
              '② 单击光屏移动它找清晰的像, 记录 u 与 v。'],
        why: 'u > 2f 时成倒立、缩小的实像, 此时 f < v < 2f。',
        tasks: [Tm('u', '把蜡烛移到 u>2f(物距>20cm)', { test: function (v) { return v > 20 }, to: 30 }),
                Tk('screen', '移动光屏找到清晰像(单击光屏)', { guard: function (oc) { return oc.state.params.u > 20 ? null : '先把物距调到 20cm 以上(u>2f)' } })] },
      { how: ['① 把物距调到 10cm 与 20cm 之间(f < u < 2f)。', '② 单击光屏找到清晰的像, 记录 u 与 v。'],
        why: 'f < u < 2f 时成倒立、放大的实像, 此时 v > 2f(投影仪原理)。',
        tasks: [Tm('u', '把蜡烛移到 f<u<2f(10~20cm)', { test: function (v) { return v > 10 && v < 20 }, to: 15 }),
                Tk('screen', '移动光屏找到清晰像(单击光屏)', { guard: function (oc) { var u = oc.state.params.u; return u > 10 && u < 20 ? null : '先把物距调到 10~20cm 之间(f<u<2f)' } })] },
      { how: ['① 把物距调到 10cm 以内(u < f)。', '② 单击光屏——会发现光屏上接不到像; 此时从光屏一侧透过透镜看, 能看到正立放大的虚像(放大镜原理)。'],
        why: 'u < f 时成正立、放大的虚像, 虚像与物在同侧, 不能用光屏承接。',
        tasks: [Tm('u', '把蜡烛移到 u<f(物距<10cm)', { test: function (v) { return v < 10 }, to: 6 }),
                Tk('screen', '用光屏尝试承接(单击光屏)', { guard: function (oc) { return oc.state.params.u < 10 ? null : '先把物距调到 10cm 以内(u<f)' } })] },
      { how: ['① 依次在 u>2f、f<u<2f、u<f 三个区间各记录一组数据(回到对应物距后点「记录一组」), 共 3 组。'],
        why: '三个区间各测一组, 才能完整归纳凸透镜成像规律。',
        tasks: [Tr(3, '记录三组成像数据(u/v/像性质)', { distinct: ['u'] })] },
      { how: ['① 实验完毕, 单击蜡烛熄灭烛焰, 整理器材。'],
        why: '及时熄灭蜡烛, 注意安全与器材保养。',
        tasks: [Tk('candle', '熄灭蜡烛(单击蜡烛)')] },
    ],
    'lab-phy-10': [
      { how: ['① 单击杠杆——模拟调节两端平衡螺母(「左偏右调」), 使杠杆在水平位置平衡。'],
        why: '实验前必须调平: 水平平衡时杠杆自重的力矩为零, 且力臂恰好沿杠杆, 可直接读出。',
        tasks: [Tk('lever', '调节平衡螺母使杠杆水平平衡(单击杠杆)')] },
      { how: ['① 单击钩码——在杠杆左侧挂上钩码(阻力 F₂)。',
              '② 单击弹簧测力计——在右侧竖直向下拉, 使杠杆重新水平平衡(动力 F₁)。'],
        why: '水平平衡时, 力臂恰好沿杠杆, 可直接从杠杆上读出 L₁ 与 L₂。',
        tasks: [Tk('hook', '左侧挂上钩码(单击钩码)'), Tk('spring', '右侧测力计竖直向下拉(单击测力计)')] },
      { how: ['① 拖动钩码或测力计改变位置/个数(或调③区滑块), 再测 2 组不同数据并记录。'],
        why: '多次测量归纳普遍规律; 实验中不能再动平衡螺母。',
        tasks: [Tr(2, '改变钩码与位置再测 2 组', { distinct: ['L1', 'F1', 'L2'] })] },
      { how: ['① 补齐第 3 组数据并记录; 核对每组都满足 F₁ × L₁ = F₂ × L₂。'],
        why: '多组数据验证同一规律, 结论才可靠。',
        tasks: [Tr(3, '补齐第 3 组数据(共 3 组)', { distinct: ['L1', 'F1', 'L2'] })] },
      { how: ['① 分析数据: 每组 F₁L₁ 都等于 F₂L₂。', '② 点击「执行本步」确认结论。'],
        why: '杠杆平衡条件: 动力×动力臂 = 阻力×阻力臂。',
        tasks: [Tf('归纳杠杆平衡条件(点击确认)')] },
    ],
    'lab-chem-05': [
      { how: ['① 连接好装置后, 单击带导管的瓶塞——模拟「双手捂热锥形瓶」, 观察导管口是否有气泡冒出。'],
        why: '「查」: 先检查装置气密性再装药品, 漏气就收集不到气体。',
        tasks: [Tk('delivery', '检查装置气密性(单击带导管的瓶塞)', { fx: function (oc) {
          var api = oc.api(), f = oc.H.flask
          if (api && f) api.bubbles(f, 1.2)
          setTimeout(function () { if (api && f) api.killFxOf(f, 'bubbles') }, 2600)
          oc.toast('导管口有气泡冒出——装置气密性良好', 'success', 3000)
        } })] },
      { how: ['① 把「大理石」试剂瓶拖到锥形瓶上方倒入; 长颈漏斗下端要插入液面以下形成液封。'],
        why: '长颈漏斗下端必须插入液面以下(液封), 否则气体会从漏斗口逸出。',
        tasks: [Tp('limestone', 'flask', '把大理石拖到锥形瓶中')] },
      { how: ['① 把「稀盐酸」试剂瓶拖到锥形瓶上方, 逐份加入, 观察产生大量气泡。', '② 注意: 不能用稀硫酸代替(生成微溶的 CaSO₄ 使反应停止)。'],
        why: 'CaCO₃ + 2HCl = CaCl₂ + H₂O + CO₂↑, 固液不加热型。',
        tasks: [Tp('hcl', 'flask', '把稀盐酸拖到锥形瓶中', { fx: function (oc) {
          oc.state.params.hcl = Math.min(5, oc.state.params.hcl + 1); oc.apply()
          oc.toast('剧烈反应, 产生大量气泡(CO₂)', 'success', 2600)
        } })] },
      { how: ['① 单击集气瓶——把导管伸到集气瓶底部, 用向上排空气法收集 CO₂(CO₂ 密度比空气大)。'],
        why: 'CO₂ 能溶于水且密度比空气大, 所以用向上排空气法而不用排水法。',
        tasks: [Tk('bottle', '向上排空气法收集(单击集气瓶)', { fx: function (oc) {
          oc.state.params.co2 = Math.max(1, oc.state.params.co2); oc.apply()
          oc.toast('导管伸到瓶底, CO₂ 自下而上逐渐集满', 'success', 2800)
        } })] },
      { how: ['① 单击澄清石灰水烧杯——把生成的气体通入澄清石灰水, 观察变浑浊。'],
        why: 'CO₂ + Ca(OH)₂ = CaCO₃↓ + H₂O, 变浑浊是检验 CO₂ 的标准方法。',
        tasks: [Tk('limewater', '把气体通入澄清石灰水(单击石灰水烧杯)', { fx: function (oc) {
          oc.state.params.co2 = Math.min(5, oc.state.params.co2 + 2); oc.apply()
          oc.toast('澄清石灰水变浑浊——生成的气体是 CO₂', 'success', 3000)
        } })] },
      { how: ['① 单击燃烧匙点燃木条; ② 再单击集气瓶口——木条熄灭说明 CO₂ 已收集满(验满)。'],
        why: 'CO₂ 不燃烧也不支持燃烧; 验满时燃着木条要放在瓶口, 不能伸入瓶内。',
        tasks: [Tk('match', '点燃木条(单击燃烧匙)', { fx: function (oc) {
          if (oc.H.match) oc.H.match.setFlame(true, 1)
          oc.toast('木条已点燃', 'info', 1600)
        } }), Tk('bottle', '木条放到瓶口验满(单击集气瓶)', { fx: function (oc) {
          if (oc.H.match) oc.H.match.setFlame(false)
          oc.toast('木条熄灭——CO₂ 已收集满(不燃烧、不支持燃烧)', 'success', 3200)
        } })] },
    ],
    'lab-chem-06': [
      { how: ['① 把「氢氧化钠溶液」试剂瓶拖到烧杯上方倒入(烧杯中已有少量 NaOH, 再补加亦可)。',
              '② 把「酚酞试液」滴瓶拖到烧杯上滴加 2~3 滴——溶液变红。'],
        why: '酚酞遇碱变红, 先证明溶液显碱性, 作为判断终点的指示。',
        tasks: [Tp('naoh', 'beaker', '把 NaOH 溶液拖到烧杯中'),
                Tp('phenol', 'beaker', '滴加酚酞试液(把酚酞瓶拖到烧杯上)', { fx: function (oc) {
                  oc.state.params.phenol = 1; oc.apply()
                  oc.toast('溶液变红——酚酞遇碱变红', 'success', 2600)
                } })] },
      { how: ['① 把「稀盐酸」试剂瓶拖到烧杯上, 逐份加入(模拟逐滴加入)。',
              '② 单击玻璃棒搅拌——加酸的同时不断搅拌, 使反应充分、避免局部过量。'],
        why: '逐滴加入、不断搅拌, 才能准确捕捉红色褪去的瞬间。',
        tasks: [Tp('hcl', 'beaker', '逐滴加入稀盐酸(把盐酸瓶拖到烧杯上)', { fx: function (oc) {
                  oc.state.params.hcl = Math.min(6, oc.state.params.hcl + 1); oc.apply()
                  oc.toast('已加入 1 份稀盐酸(共 ' + oc.state.params.hcl + ' 份)', 'info', 1800)
                } }),
                Tk('rod', '用玻璃棒搅拌(单击玻璃棒)', { fx: function (oc) {
                  oc.state.params.stir = 1; oc.apply()
                  oc.toast('玻璃棒搅拌中……', 'info', 1600)
                } })] },
      { how: ['① 继续把盐酸瓶拖到烧杯上逐份加酸, 直到红色恰好完全褪去——即盐酸份数 = NaOH 份数(恰好完全反应)。',
              '② 若一下加多了(盐酸过量), 溶液为无色但溶质是 NaCl 和 HCl, 不再是「恰好」。'],
        why: '红色恰好褪去说明溶液不再显碱性, 此时 NaOH 与 HCl 恰好完全反应, 溶质只有 NaCl。',
        tasks: [Tm('hcl', '继续加酸至红色恰好褪去(盐酸份数=NaOH份数)', {
          test: function (v, p) { return Math.abs(v - p.naoh) < 0.01 }, to: function (oc) { return oc.state.params.naoh },
          fx: function (oc) { oc.toast('红色恰好完全褪去——恰好完全反应, 溶质只有 NaCl', 'success', 3200) } })] },
      { how: ['① 把「氢氧化钠溶液」再拖到烧杯上, 补加 1 份——溶液又变红。'],
        why: '反滴一滴碱又变红, 说明刚才盐酸没有大量过量, 终点判断准确。',
        tasks: [Tp('naoh', 'beaker', '再补加一份 NaOH 溶液(拖到烧杯上)', { fx: function (oc) {
          oc.state.params.naoh = Math.min(6, oc.state.params.naoh + 1); oc.apply()
          oc.toast('溶液又变红——说明刚才盐酸没有大量过量', 'success', 3000)
        } })] },
      { how: ['① 归纳: NaOH + HCl = NaCl + H₂O, 中和反应放出热量。', '② 点击「执行本步」确认结论。'],
        why: '中和反应生成盐和水, 且放热; 借助指示剂可判断恰好完全反应。',
        tasks: [Tf('归纳中和反应(点击确认)')] },
    ],
    'lab-chem-07': [
      { how: ['① 把「硫酸铜溶液」拖到 1 号试管(蓝色)中;', '② 「硝酸银溶液」拖到 2 号试管;', '③ 「硫酸亚铁溶液」拖到 3 号试管(浅绿)。三支试管编号后放在试管架上。'],
        why: '试管要洁净, 溶液用量约 1/4 管; 每种组合单独一支试管, 便于对照。',
        tasks: [Tp('cuso4', 'tube1', '把硫酸铜溶液拖到 1 号试管'),
                Tp('agno3', 'tube2', '把硝酸银溶液拖到 2 号试管'),
                Tp('feso4', 'tube3', '把硫酸亚铁溶液拖到 3 号试管')] },
      { how: ['① 单击铁丝——用砂纸打磨表面(除去氧化膜)。', '② 单击 1 号试管——把铁丝插入硫酸铜溶液, 观察现象。'],
        why: '活动性 Fe > Cu: 铁能把铜从其盐溶液中置换出来(湿法炼铜原理)。',
        tasks: [Tk('fe', '打磨铁丝(单击铁丝)', { fx: function (oc) { oc.toast('铁丝表面已打磨光亮', 'info', 1600) } }),
                Tk('tube1', '把铁丝插入硫酸铜溶液(单击 1 号试管)', { fx: function (oc) {
                  oc.state.params.pair = 1; oc.apply()
                  oc.toast('铁丝表面析出红色固体, 溶液由蓝色变浅绿', 'success', 3200)
                } })] },
      { how: ['① 单击铜丝打磨; ② 单击 2 号试管——把铜丝插入硝酸银溶液, 观察现象。'],
        why: '活动性 Cu > Ag: 铜表面析出银白色固体, 溶液逐渐变蓝。',
        tasks: [Tk('cu', '打磨铜丝(单击铜丝)', { fx: function (oc) { oc.toast('铜丝表面已打磨光亮', 'info', 1600) } }),
                Tk('tube2', '把铜丝插入硝酸银溶液(单击 2 号试管)', { fx: function (oc) {
                  oc.state.params.pair = 2; oc.apply()
                  oc.toast('铜丝表面析出银白色固体, 溶液变蓝', 'success', 3200)
                } })] },
      { how: ['① 单击铜丝; ② 单击 3 号试管——把铜丝插入硫酸亚铁溶液, 观察是否反应。'],
        why: '铜不如铁活泼, 无明显现象——说明活动性 Fe > Cu。',
        tasks: [Tk('cu', '取铜丝(单击铜丝)', { fx: function (oc) { oc.toast('已取打磨好的铜丝', 'info', 1400) } }),
                Tk('tube3', '把铜丝插入硫酸亚铁溶液(单击 3 号试管)', { fx: function (oc) {
                  oc.state.params.pair = 3; oc.apply()
                  oc.toast('无明显现象——Cu 不如 Fe 活泼, 不发生置换', 'info', 3200)
                } })] },
      { how: ['① 综合 3 支试管现象, 归纳活动性顺序。', '② 点击「执行本步」确认结论。'],
        why: '「前置后」: 只有排在前面的金属才能把排在后面的金属从其盐溶液中置换出来。',
        tasks: [Tf('归纳金属活动性顺序 Fe > Cu > Ag(点击确认)')] },
    ],
    'lab-chem-08': [
      { how: ['① 把「氢氧化钠溶液」拖到锥形瓶中; ② 把「酚酞试液」拖到锥形瓶上——溶液变红(证明显碱性)。'],
        why: '先滴酚酞变红, 证明溶液显碱性, 作为后续对照。',
        tasks: [Tp('naoh', 'flask', '把 NaOH 溶液拖到锥形瓶中'),
                Tp('phenol', 'flask', '滴加酚酞(把酚酞瓶拖到锥形瓶上)', { fx: function (oc) {
                  oc.state.params.phenol = 1; oc.apply()
                  oc.toast('溶液变红——NaOH 溶液显碱性', 'success', 2600)
                } })] },
      { how: ['① 单击 CO₂ 集气瓶——通过导管向溶液中通入二氧化碳, 观察「无明显现象」(红色不褪)。'],
        why: 'Na₂CO₃ 水溶液也显碱性, 所以红色不褪——不能据此判断「没有发生反应」。',
        tasks: [Tk('co2', '通入二氧化碳(单击 CO₂ 集气瓶)', { fx: function (oc) {
          oc.state.params.co2 = Math.min(5, oc.state.params.co2 + 1); oc.apply()
          oc.toast('通入 CO₂: 红色不褪——无明显现象, 需进一步检验', 'info', 3200)
        } })] },
      { how: ['① 把「稀盐酸」拖到锥形瓶上——产生气泡, 说明生成了碳酸钠(Na₂CO₃ + 2HCl = 2NaCl + H₂O + CO₂↑)。'],
        why: '无明显现象的反应, 可通过加酸产生气泡证明 Na₂CO₃ 的生成。',
        tasks: [Tp('hcl', 'flask', '滴加稀盐酸检验(把盐酸瓶拖到锥形瓶上)', { fx: function (oc) {
          oc.state.params.hcl = Math.min(5, oc.state.params.hcl + 1); oc.apply()
          oc.toast('产生气泡——说明反应生成了 Na₂CO₃', 'success', 3200)
        } })] },
      { how: ['① 归纳: 2NaOH + CO₂ = Na₂CO₃ + H₂O; 这也是 NaOH 必须密封保存的原因。', '② 点击「执行本步」确认结论。'],
        why: '无明显现象的反应需要借助指示剂或进一步实验(加酸/测压强)证明。',
        tasks: [Tf('归纳 NaOH 与 CO₂ 的反应(点击确认)')] },
    ],
    'lab-chem-09': [
      { how: ['① 单击带导管的单孔塞——塞紧瓶口, 形成密闭体系(导管口套气球密封)。',
              '② 单击天平——把整个装置放到天平上称量质量 m₁。'],
        why: '必须在密闭体系中进行, 防止气体逸出或空气进入导致质量变化。',
        tasks: [Tk('delivery', '塞紧带导管的单孔塞(单击导管)', { fx: function (oc) { oc.toast('装置已密封——密闭体系', 'info', 1800) } }),
                Tk('balance', '称量反应前总质量 m₁(单击天平)', { fx: function (oc) {
                  oc.toast('天平平衡: m₁ = ' + (80 + m2(oc.state.params) * 4).toFixed(1) + ' g', 'success', 3000)
                } })] },
      { how: ['① 单击酒精灯点燃, 加热锥形瓶——白磷燃烧, 产生大量白烟(五氧化二磷)。'],
        why: '白磷燃烧放热, 密闭瓶内压强增大, 气球先胀大; 白磷取少量即可。',
        tasks: [Tk('lamp', '点燃酒精灯加热(单击酒精灯)', { fx: function (oc) {
          oc.state.params.heat = 2; oc.apply()
          oc.toast('白磷燃烧, 产生大量白烟(P₂O₅)', 'success', 3000)
        } })] },
      { how: ['① 单击酒精灯熄灭(用灯帽盖灭), 待装置冷却至室温。',
              '② 单击天平再次称量 m₂——比较 m₁ 与 m₂。'],
        why: '必须冷却后再称量, 否则气球膨胀/热空气影响称量结果。',
        tasks: [Tk('lamp', '熄灭酒精灯, 冷却至室温(单击酒精灯)', { fx: function (oc) {
          oc.state.params.heat = 0; oc.apply()
          oc.toast('已盖灭, 装置冷却至室温', 'info', 2000)
        } }), Tk('balance', '再次称量 m₂(单击天平)', { fx: function (oc) {
          oc.toast('m₂ = m₁ = ' + (80 + m2(oc.state.params) * 4).toFixed(1) + ' g——反应前后总质量不变', 'success', 3600)
        } })] },
      { how: ['① 归纳: m₁ = m₂, 参加反应的各物质质量总和等于生成物质量总和。', '② 点击「执行本步」确认结论。'],
        why: '质量守恒定律的微观本质: 反应前后原子的种类、数目、质量都不变。',
        tasks: [Tf('归纳质量守恒定律(点击确认)')] },
    ],
    'lab-bio-04': [
      { how: ['① 单击胶头滴管——取一滴酵母菌培养液滴在载玻片中央(载玻片上出现液滴)。',
              '② 单击盖玻片——一侧先接触液滴, 呈 45° 缓慢放平, 避免产生气泡(盖玻片盖到载玻片上)。'],
        why: '「擦—滴—盖—染」: 盖玻片斜放缓慢盖下, 可以赶走气泡。',
        tasks: [Tk('dropper', '滴一滴培养液(单击胶头滴管)', { fx: function (oc) {
                  if (oc.H.slide) oc.slideSpec('yeast')
                  oc.toast('已滴一滴酵母菌培养液在载玻片中央', 'info', 1600)
                } }),
                Tk('cover', '45° 盖上盖玻片(单击盖玻片)', { fx: function (oc) {
                  oc.slideCover()
                  oc.toast('盖玻片缓慢放平, 无气泡', 'success', 2000)
                } })] },
      { how: ['① 把盖好盖玻片的载玻片拖到显微镜上——装片会固定到载物台上。',
              '② 保持物镜为 10×(低倍镜), 单击显微镜进入观察页; 转动粗准焦螺旋找到物像, 再用细准焦螺旋调清晰。',
              '③ 观察页左上角会列出当前显微镜任务, 可直接点击「完成当前任务」。'],
        why: '先用低倍镜找像: 低倍镜视野大、亮度高, 容易找到物像。',
        tasks: [Tmount('slide', 'microscope', '把装片放到载物台上(把载玻片拖到显微镜上)'),
                Tk('microscope', '低倍镜下找到物像(单击显微镜进入观察)', {
                  guard: function (oc) { return oc.state.params.objective === 0 ? null : '请先把物镜换成 10×(低倍镜)再观察' },
                  fx: function (oc) { oc.toast('低倍镜下找到酵母菌物像(单细胞卵圆形)', 'success', 3000) } })] },
      { how: ['① 在观察页点「40×」换高倍物镜(或拖动③区「物镜倍数」滑块)。',
              '② 换高倍镜后物像会轻微变模糊——只能用细准焦螺旋调焦(高倍镜下禁止用粗准焦螺旋), 观察出芽生殖。',
              '③ 观察页左上角任务卡可直接点击「完成当前任务」。'],
        why: '换高倍镜后只能用细准焦螺旋; 倍数越高, 视野越小越暗。',
        tasks: [Tm('objective', '换用高倍镜(观察页点 40× 或拖动物镜滑块)', { test: function (v) { return v >= 1 }, to: 1 }),
                Tk('microscope', '细准焦螺旋调焦并观察(单击显微镜进入观察)', { fx: function (oc) {
                  oc.toast('高倍镜下观察: 酵母菌进行出芽生殖', 'success', 3000)
                } })] },
      { how: ['① 单击碘液瓶——在盖玻片一侧滴加碘液(装片被染色); ② 单击载玻片——另一侧用吸水纸引流染色, 观察细胞核与淀粉粒。',
              '③ 再次单击显微镜进入观察页, 可看到染色后的标本。'],
        why: '碘液染色后细胞核更清晰, 便于观察。',
        tasks: [Tk('iodine', '一侧滴加碘液(单击碘液瓶)', { fx: function (oc) {
                  if (oc.H.slide && oc.H.slide.__covered) oc.slideStain()
                  oc.toast('已在盖玻片一侧滴加碘液, 装片染色', 'info', 1600)
                } }),
                Tk('slide', '用吸水纸引流染色(单击载玻片)', { fx: function (oc) { oc.toast('染色完成, 细胞核清晰可见', 'success', 2600) } })] },
      { how: ['① 单击培养皿——观察霉菌菌落, 记录颜色、形态与大小。'],
        why: '霉菌菌落较大, 常呈绒毛状、絮状, 颜色多样(青绿/黄/黑等)。',
        tasks: [Tk('dish', '观察霉菌菌落(单击培养皿)', { fx: function (oc) {
          oc.toast('霉菌菌落呈绒毛状, 颜色多样——是多细胞真菌', 'success', 3200)
        } })] },
    ],
  }

  // ---------- 加载 3D 库 ----------
  var libPromise = null
  function loadLib() {
    if (window.THREE && window.THREE.OrbitControls) return Promise.resolve()
    if (libPromise) return libPromise
    libPromise = W.loadScript('js/lab3d/vendor/three.min.js')
      .then(function () { return W.loadScript('js/lab3d/vendor/OrbitControls.js') })
      .then(function () {
        if (!window.THREE || !window.THREE.OrbitControls) throw new Error('3D 库加载失败')
      })
    return libPromise
  }

  function hasWebGL() {
    try {
      var c = document.createElement('canvas')
      return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')))
    } catch (e) { return false }
  }

  function pageHead(icon, title, sub) {
    return W.h('div', { style: { marginBottom: '16px' } },
      W.h('h1', { class: 'section-title', style: { fontSize: '22px', margin: '0' } }, W.icon(icon, 20), title),
      sub ? W.h('p', { class: 'muted', style: { fontSize: '13.5px', marginTop: '5px', marginBottom: '0' } }, sub) : null)
  }

  // ==================== 列表页 ====================
  W.views.lab3d = function (rootEl, view, ctx) {
    if (view.id === 'free-chem' || view.id === 'free-phys' || view.id === 'free-bio') return renderFree(rootEl, view.id, ctx)
    if (view.id) return renderDetail(rootEl, view.id, ctx)
    renderList(rootEl, ctx)
  }

  var autoJumped = false

  function renderList(rootEl, ctx) {
    document.title = '3D 实验台 · 温故知新'
    var exps = LB().experiments
    var webgl = hasWebGL()

    rootEl.appendChild(pageHead('layers', '3D 实验台',
      '把器材搬上台面、亲手操作、看反应发生 · ' + exps.filter(function (e) { return e['3d'] }).length + ' 个分步实验 + 化学/物理/生物自由探究台'))

    if (!webgl) {
      rootEl.appendChild(W.h('div', { class: 'card', style: { padding: '18px' } },
        W.h('div', { class: 'row', style: { gap: '10px', alignItems: 'flex-start' } },
          W.icon('alert', 22),
          W.h('div', { class: 'col', style: { gap: '8px' } },
            W.h('h3', {}, '当前设备不支持 WebGL，已切换为 2D 实验室'),
            W.h('p', { class: 'muted small' }, '3D 视口需要浏览器开启硬件加速。你仍可以使用完整的 2D 五段式实验室(器材、步骤、现象、数据、报告)。'),
            W.h('div', { class: 'row-wrap' },
              W.ui.btn('进入 2D 实验室', { variant: 'primary', icon: 'flask', onClick: function () { W.go('lab') } }),
              W.ui.btn('重试 3D 检测', { variant: 'outline', icon: 'refresh', onClick: function () { autoJumped = false; W.app.render() } }))),
          )))
      if (!autoJumped) {
        autoJumped = true
        setTimeout(function () {
          if (location.hash.indexOf('#/lab3d') < 0) return
          W.toast('当前设备不支持 WebGL，已为你切换到 2D 实验室', 'info', 3200)
          W.go('lab')
        }, 900)
      }
      return
    }

    // 统计条
    var eqCount = Object.keys(EQ).length
    rootEl.appendChild(W.h('div', { class: 'row-wrap', style: { gap: '6px', margin: '10px 0 4px' } },
      W.ui.badge('器材 ' + eqCount + ' 件', 'soft'),
      W.ui.badge('化学反应 ' + CHEM.length + ' 条', 'soft'),
      W.ui.badge('物理项目 ' + PHYS.length + ' 项', 'soft'),
      W.ui.badge('生物装片 ' + BIO.slides.length + ' 种', 'soft'),
      W.ui.badge('WebGL 已启用', 'success'),
    ))

    // ---- 分步实验 ----
    rootEl.appendChild(W.ui.sectionTitle('clipboard-list', '分步实验'))
    var listBox = W.h('div', { class: 'subject-grid mt-2' })
    var threeD = exps.filter(function (e) { return e['3d'] })
    if (!threeD.length) {
      listBox.appendChild(W.ui.emptyState('info', '暂无 3D 分步实验', '数据尚未收录'))
    }
    threeD.forEach(function (exp) {
      var prog = W.store.labProgress[exp.id]
      var best = prog && prog.bestScore ? prog.bestScore + ' 分' : ''
      listBox.appendChild(W.h('div', {
        class: 'card card-hover subject-card', role: 'link', tabindex: 0,
        onclick: function () { W.go('lab3d', { id: exp.id }) },
        onkeydown: function (e) { if (e.key === 'Enter') W.go('lab3d', { id: exp.id }) },
      },
        W.ui.subjectIcon({ icon: exp.slug === 'physics' ? 'atom' : exp.slug === 'chemistry' ? 'flask' : 'leaf', color: exp.slug === 'physics' ? '#0f766e' : exp.slug === 'chemistry' ? '#b45309' : '#12853d' }, 21),
        W.h('div', { class: 'flex-1' },
          // 标题行: 「3D」徽章置于标题前同行(与 /lab 列表一致), 不塞进 h3 内部(避免标题在徽章下方错位折行)
          W.h('div', { class: 'row-wrap', style: { gap: '6px' } },
            W.ui.badge('3D', 'primary'),
            W.h('h3', { style: { flex: '1 1 0', minWidth: '0' } }, exp.title)),
          W.h('div', { class: 'desc' }, exp.intro),
          W.h('div', { class: 'meta-row' }, W.h('span', {}, exp.subject + ' · ' + exp.chapterName + ' · ' + exp.steps.length + ' 步')),
          W.h('div', { class: 'row-wrap mt-1', style: { gap: '6px' } },
            W.ui.badge(exp.examForm, 'soft'),
            best ? W.ui.badge('最佳 ' + best, 'success') : null)),
        W.icon('chevron-right', 16)))
    })
    rootEl.appendChild(listBox)

    // ---- 自由探究台 ----
    rootEl.appendChild(W.ui.sectionTitle('sparkles', '自由探究台'))
    var freeBox = W.h('div', { class: 'subject-grid mt-2' })
    freeBox.appendChild(W.h('div', {
      class: 'card card-hover subject-card', role: 'link', tabindex: 0,
      onclick: function () { W.go('lab3d', { id: 'free-chem' }) },
      onkeydown: function (e) { if (e.key === 'Enter') W.go('lab3d', { id: 'free-chem' }) },
    },
      W.ui.subjectIcon({ icon: 'flask', color: '#b45309' }, 21),
      W.h('div', { class: 'flex-1' },
        W.h('h3', {}, '化学 · 自由配药台'),
        W.h('div', { class: 'desc' }, '任选试剂与条件(常温/加热/点燃), 匹配初中化学方程式库, 3D 呈现气泡、沉淀、变色、放热与火焰。'),
        W.h('div', { class: 'row-wrap mt-1', style: { gap: '6px' } }, W.ui.badge(CHEM.length + ' 条反应', 'soft'), W.ui.badge('试剂 ' + (MATCH.reagents ? MATCH.reagents().length : 0) + ' 种', 'soft'))),
      W.icon('chevron-right', 16)))
    freeBox.appendChild(W.h('div', {
      class: 'card card-hover subject-card', role: 'link', tabindex: 0,
      onclick: function () { W.go('lab3d', { id: 'free-phys' }) },
      onkeydown: function (e) { if (e.key === 'Enter') W.go('lab3d', { id: 'free-phys' }) },
    },
      W.ui.subjectIcon({ icon: 'atom', color: '#0f766e' }, 21),
      W.h('div', { class: 'flex-1' },
        W.h('h3', {}, '物理 · 自由调参台'),
        W.h('div', { class: 'desc' }, '选择电路/浮力/杠杆/透镜/压强等项目, 拖动滑块实时计算, 3D 读数与公式同步更新。'),
        W.h('div', { class: 'row-wrap mt-1', style: { gap: '6px' } }, W.ui.badge(PHYS.length + ' 个项目', 'soft'), W.ui.badge('实时计算', 'soft'))),
      W.icon('chevron-right', 16)))
    freeBox.appendChild(W.h('div', {
      class: 'card card-hover subject-card', role: 'link', tabindex: 0,
      onclick: function () { W.go('lab3d', { id: 'free-bio' }) },
      onkeydown: function (e) { if (e.key === 'Enter') W.go('lab3d', { id: 'free-bio' }) },
    },
      W.ui.subjectIcon({ icon: 'microscope', color: '#12853d' }, 21),
      W.h('div', { class: 'flex-1' },
        W.h('h3', {}, '生物 · 自由观察台'),
        W.h('div', { class: 'desc' }, '装片库(洋葱表皮/口腔上皮/酵母菌/霉菌/叶片/血液/草履虫/根尖) + 生物器材与试剂, 自制临时装片, 放到显微镜下进入观察页调节观察。'),
        W.h('div', { class: 'row-wrap mt-1', style: { gap: '6px' } }, W.ui.badge(BIO.slides.length + ' 种装片', 'soft'), W.ui.badge('显微镜观察', 'soft'))),
      W.icon('chevron-right', 16)))
    rootEl.appendChild(freeBox)
  }

  // ==================== 3D 视口构建 ====================
  /**
   * 创建 3D 视口容器, 返回 {wrap, ready(Promise→api), status, info(setInfo)}
   * interactCfg: {onPick, onDrop, onHover, onDragMove, onDragStart}(交给引擎的交互回调)
   */
  function makeViewport(rootEl, ctx, interactCfg) {
    var status = W.h('div', { class: 'lab3d-status', 'aria-live': 'polite' }, '正在初始化 3D 场景…')
    var wrap = W.h('div', { class: 'lab3d-viewport', role: 'img', 'aria-label': '3D 实验台视口: 拖动器材移动、拖动中按 R 旋转、Shift+拖动升降、空白处拖动旋转、滚轮缩放' })
    var hint = W.h('div', { class: 'lab3d-hint' }, '单击器材=执行操作 · 点接线柱连线 · 拖动器材可倾倒/移动 · R 键旋转 · 滚轮缩放')
    var resetBtn = W.ui.iconBtn('refresh', {
      class: 'lab3d-reset', title: '重置视角', size: 15,
      onClick: function () { if (api) api.resetView() },
    })
    // 重置实验台按钮: 恢复本视图初始状态(自由台=初始台面/分步实验=第1步), 由各构建器通过 setBenchReset 注册
    var benchResetBtn = W.ui.iconBtn('history', {
      class: 'lab3d-reset lab3d-reset-bench', title: '重置实验台(恢复初始状态)', size: 15,
      onClick: function () { if (cfg.onResetBench) { try { cfg.onResetBench() } catch (e) { /* ignore */ } } },
    })
    benchResetBtn.style.display = 'none'
    // 悬停名称标签(跟随鼠标) + 选中/操作信息条
    var tag = W.h('div', { class: 'lab3d-tag', 'aria-hidden': 'true' })
    var infoBar = W.h('div', { class: 'lab3d-pickinfo', 'aria-live': 'polite' })
    var api = null
    var infoTimer = 0
    var box = W.h('div', { class: 'lab3d-viewport-wrap' }, wrap, hint, benchResetBtn, resetBtn, tag, infoBar, status)
    rootEl.appendChild(box)

    function setInfo(html, sticky) {
      infoBar.innerHTML = ''
      clearTimeout(infoTimer)
      if (html) {
        infoBar.appendChild(html)
        infoBar.style.display = 'flex'
        if (!sticky) infoTimer = setTimeout(function () { infoBar.style.display = 'none' }, 4600)
      } else {
        infoBar.style.display = 'none'
      }
    }

    // 悬停标签跟随鼠标
    wrap.addEventListener('mousemove', function (e) {
      var r = wrap.getBoundingClientRect()
      tag.style.left = Math.min(wrap.clientWidth - 110, e.clientX - r.left + 14) + 'px'
      tag.style.top = Math.max(4, e.clientY - r.top - 26) + 'px'
    })
    // 交互配置: 保持同一对象引用传给引擎(调用方可事后填充回调),
    // 悬停处理叠加在最外层(标签 + 光标), 不覆盖调用方的 onHover
    var cfg = interactCfg || {}
    var userHover = cfg.onHover
    cfg.onHover = function (h, e) {
      if (!h || !h.def) tag.style.display = 'none'
      else {
        tag.textContent = h.def.name || h.id
        tag.style.display = 'block'
      }
      if (userHover) userHover(h, e)
    }
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    var ready = loadLib().then(function () {
      api = window.WGZX_LAB3D.create(wrap, {
        reducedMotion: reduced,
        interact: cfg,
      })
      status.textContent = '3D 场景已就绪'
      setTimeout(function () { api.resize() }, 60)
      setTimeout(function () { status.classList.add('fade'); setTimeout(function () { status.style.display = 'none' }, 400) }, 1400)
      ctx.addCleanup(function () { try { api.dispose() } catch (e) { /* ignore */ } })
      return api
    }).catch(function (e) {
      status.textContent = '3D 初始化失败: ' + (e && e.message ? e.message : e)
      wrap.appendChild(W.h('div', { class: 'lab3d-fallback' }, '3D 视口不可用, 请使用 2D 实验室'))
      throw e
    })
    return {
      wrap: wrap, status: status, ready: ready, getApi: function () { return api }, setInfo: setInfo, tag: tag,
      /** 注册重置实验台回调并显示视口内重置按钮 */
      setBenchReset: function (fn) {
        cfg.onResetBench = fn
        benchResetBtn.style.display = ''
      },
    }
  }

  /** 选中/操作信息条内容: 器材名 + 说明 + 操作提示 */
  function pickInfoEl(h, actionHint) {
    var def = h.def || {}
    return W.h('div', { class: 'row', style: { gap: '7px', alignItems: 'flex-start' } },
      W.h('b', { style: { whiteSpace: 'nowrap' } }, def.name || h.id),
      W.h('span', { class: 'muted small', style: { lineHeight: '1.5' } },
        (def.note || def.category || '') + (actionHint ? ' · ' + actionHint : '')))
  }

  // ==================== 液体/倾倒通用助手(分步实验与自由台共用) ====================
  /** 容器型器材(有液体仓): 玻璃器皿/试剂瓶等; 酒精灯除外(内装酒精不可倒入) */
  function isContainerH(h) {
    return !!(h && h.parts && h.parts.liquid && h.group && h.group.parent && h.def && h.def.shape !== 'alcohol-lamp')
  }
  function isLampH(h) { return !!(h && h.def && h.def.shape === 'alcohol-lamp') }
  function isSlideH(h) { return !!(h && h.def && h.def.shape === 'slide') }
  /** 当前液体量 0..1(液体 mesh 的 scale.y) */
  function liquidRatio(h) {
    var l = h && h.parts && h.parts.liquid
    return l && l.mesh.visible ? Math.max(0, l.mesh.scale.y || 0) : 0
  }
  function liquidHex(h) {
    var l = h && h.parts && h.parts.liquid
    if (!l) return null
    var c = l.mesh.material.color
    function q(v) { var s = Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16); return s.length < 2 ? '0' + s : s }
    return '#' + q(c.r) + q(c.g) + q(c.b)
  }
  function hexToRgb(x) {
    if (!x || typeof x !== 'string') return null
    x = x.replace('#', '')
    if (x.length === 3) x = x[0] + x[0] + x[1] + x[1] + x[2] + x[2]
    if (!/^[0-9a-fA-F]{6}$/.test(x)) return null
    return { r: parseInt(x.slice(0, 2), 16), g: parseInt(x.slice(2, 4), 16), b: parseInt(x.slice(4, 6), 16) }
  }
  /** 混色: wb 为 b 的权重 0..1 */
  function mixHex(a, b, wb) {
    var A = hexToRgb(a), B = hexToRgb(b)
    if (!A) return b || null
    if (!B) return a
    if (wb == null || !isFinite(wb)) wb = 0.5
    var wa = 1 - wb
    function q(v) { var s = Math.round(v).toString(16); return s.length < 2 ? '0' + s : s }
    return '#' + q(A.r * wa + B.r * wb) + q(A.g * wa + B.g * wb) + q(A.b * wa + B.b * wb)
  }
  /** 器材占地半径(场景单位, def.size 单位 cm) */
  function handleRadius(h) {
    var s = (h && h.def && h.def.size) || {}
    return Math.max(s.w || 4, s.d || 4) * 0.05
  }
  function dist2d(a, b) {
    var dx = a.group.position.x - b.group.position.x
    var dz = a.group.position.z - b.group.position.z
    return Math.sqrt(dx * dx + dz * dz)
  }

  /**
   * 通用倾倒动画: src 飞到 dst 口上方 → 倾斜倒出(液流+飞溅) → 回到 home。
   * opts: { color: 液流色, home: {x,y,z}(回落点, 缺省原地), onStream(dst): 液流出现时回调 }
   * 返回 abort(): 立即终止且不触发 done(用于重置台面)。
   */
  function animatePourTo(api, src, dst, opts, done) {
    opts = opts || {}
    if (!api || !src || !dst || !src.group.parent || !dst.group.parent) { if (done) done(); return null }
    var THREE = api.three
    var pos = src.group.position
    var startP = new THREE.Vector3(pos.x, pos.y, pos.z) // 出发点=当前拖放位置
    var home = opts.home ? new THREE.Vector3(opts.home.x, opts.home.y || 0, opts.home.z) : startP.clone() // 回落点
    var rim = {
      x: dst.group.position.x,
      y: (dst.def.size.h / 10) + 0.85,
      z: dst.group.position.z,
    }
    var side = rim.x >= startP.x ? -1 : 1 // 器材在目标左侧则右倾
    var D1 = api.reducedMotion ? 70 : 240, D2 = api.reducedMotion ? 220 : 620, D3 = api.reducedMotion ? 100 : 300
    var t0 = performance.now()
    var stream = null
    var color = opts.color || '#9fd4ff'
    var finished = false
    function restore() {
      if (finished) return
      finished = true
      if (stream && stream.parent) { stream.parent.remove(stream); stream.geometry.dispose(); stream.material.dispose() }
      if (src.group.parent) {
        src.group.position.copy(home)
        src.group.rotation.z = 0
      }
    }
    function finish() { restore(); if (done) done() }
    function tick(now) {
      if (!src.group.parent || !dst.group.parent) { finish(); return }
      var t = now - t0
      if (t < D1) {
        var k = t / D1
        src.group.position.set(
          startP.x + (rim.x + side * 0.65 - startP.x) * k,
          startP.y + (rim.y - startP.y) * k,
          startP.z + (rim.z - 0.35 - startP.z) * k)
        src.group.rotation.z = side * 1.55 * k
        requestAnimationFrame(tick)
      } else if (t < D1 + D2) {
        var k2 = (t - D1) / D2
        src.group.position.set(rim.x + side * 0.65, rim.y, rim.z - 0.35)
        src.group.rotation.z = side * (1.55 + 0.12 * Math.sin(k2 * Math.PI * 3))
        if (!stream) {
          var g = new THREE.CylinderGeometry(0.028, 0.04, 0.8, 8)
          var m = new THREE.MeshPhongMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.85 })
          stream = new THREE.Mesh(g, m)
          stream.position.set(rim.x - side * 0.2, rim.y - 0.5, rim.z - 0.3)
          api.scene.add(stream)
          api.splashing(dst, 10)
          if (opts.onStream) { try { opts.onStream(dst) } catch (err) { /* ignore */ } }
        }
        requestAnimationFrame(tick)
      } else if (t < D1 + D2 + D3) {
        if (stream && stream.parent) { stream.parent.remove(stream); stream.geometry.dispose(); stream.material.dispose(); stream = null }
        var k3 = (t - D1 - D2) / D3
        src.group.position.set(
          rim.x + side * 0.65 + (home.x - rim.x - side * 0.65) * k3,
          rim.y + (home.y - rim.y) * k3,
          rim.z - 0.35 + (home.z - rim.z + 0.35) * k3)
        src.group.rotation.z = side * 1.55 * (1 - k3)
        requestAnimationFrame(tick)
      } else {
        finish()
      }
    }
    requestAnimationFrame(tick)
    return restore
  }

  /** 3D 页面应用式全屏布局(视口占满页头以下全部区域; 右侧抽屉承载器材/步骤/数据面板, 可关闭) */
  function enableWide(ctx) {
    document.body.classList.add('lab3d-full')
    if (ctx && ctx.addCleanup) ctx.addCleanup(function () { document.body.classList.remove('lab3d-full') })
  }

  /**
   * 应用式外壳: 顶栏(返回 + 标题 + 面板开关) + 全屏 3D 视口 + 右侧抽屉(可关闭, 类 AI 面板)。
   * 返回 { stage, vp, drawerBody, setDrawer, drawerOpen, toggle, pendingBadge }
   */
  function appShell(rootEl, ctx, cfg, interactCfg) {
    enableWide(ctx)
    var shell = W.h('div', { class: 'lab3d-app', role: 'region', 'aria-label': cfg.title + ' 3D 实验台' })
    // ---- 顶栏(固定在站点页头之下) ----
    var titleEl = W.h('div', { class: 'lab3d-bar-title' },
      W.h('h1', { class: 'lab3d-bar-h1', title: cfg.title }, cfg.title))
    var badgeEl = W.h('span', { class: 'lab3d-drawer-badge', 'aria-label': '待办任务数' })
    var drawerBtn = W.h('button', {
      class: 'btn btn-outline btn-sm lab3d-drawer-toggle', type: 'button',
      title: '打开/关闭器材与操作面板', 'aria-expanded': 'false',
      onclick: function () { setDrawer(!open) },
    }, W.icon('layers', 14), W.h('span', { class: 'lab3d-drawer-toggle-text' }, cfg.drawerTitle || '器材与操作'), badgeEl)
    var bar = W.h('div', { class: 'lab3d-bar' },
      W.h('button', { class: 'btn btn-outline btn-sm lab3d-back', type: 'button', onclick: function () { W.go('lab3d') } },
        W.icon('arrow-left', 14), '返回 3D 实验台'),
      W.h('div', { class: 'row-wrap lab3d-badges' }, cfg.badges || []),
      titleEl,
      W.h('div', { class: 'lab3d-bar-spacer' }),
      drawerBtn)
    // ---- 全屏视口 ----
    var stage = W.h('div', { class: 'lab3d-stage' })
    var vp = makeViewport(stage, ctx, interactCfg)
    // ---- 右侧抽屉 ----
    var body = W.h('div', { class: 'lab3d-drawer-body' })
    var drawer = W.h('aside', { class: 'lab3d-drawer', role: 'dialog', 'aria-label': cfg.drawerTitle || '器材与操作面板' },
      W.h('div', { class: 'lab3d-drawer-head' },
        W.icon(cfg.drawerIcon || 'layers', 16),
        W.h('h2', { class: 'lab3d-drawer-title' }, cfg.drawerTitle || '器材与操作'),
        W.h('span', { class: 'lab3d-drawer-hint' }, '可关闭, 不遮挡 3D 台面'),
        W.h('button', { class: 'lab3d-drawer-close', type: 'button', title: '关闭面板', 'aria-label': '关闭面板', onclick: function () { setDrawer(false) } },
          W.icon('x', 15))),
      body)
    stage.appendChild(drawer)
    shell.appendChild(bar)
    shell.appendChild(stage)
    rootEl.appendChild(shell)

    var open = window.matchMedia ? window.matchMedia('(min-width: 1024px)').matches : true
    function setDrawer(v) {
      open = !!v
      drawer.classList.toggle('hidden', !open)
      stage.classList.toggle('drawer-open', open)
      drawerBtn.setAttribute('aria-expanded', open ? 'true' : 'false')
      drawerBtn.classList.toggle('on', open)
      setTimeout(function () { if (vp.getApi()) vp.getApi().resize() }, 30)
    }
    setDrawer(open)
    return {
      shell: shell, stage: stage, vp: vp, drawerBody: body, drawer: drawer, drawerBtn: drawerBtn,
      setDrawer: setDrawer,
      toggle: function () { setDrawer(!open) },
      drawerOpen: function () { return open },
      /** 抽屉关闭时在开关按钮上显示待办数, 提醒学生回到面板 */
      setPending: function (n) {
        badgeEl.textContent = n > 0 ? String(n) : ''
        badgeEl.style.display = n > 0 ? '' : 'none'
      },
      setTitle: function (t) { titleEl.firstChild.textContent = t; titleEl.firstChild.title = t },
    }
  }

  // ==================== 显微镜观察页 ====================
  // 标本纹理程序化绘制(无需外部图片; 低倍→高倍用 canvas 缩放 + 模糊 + 暗角模拟真实视野)
  function rng(seed) {
    var s = seed >>> 0 || 1
    return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 }
  }
  function fieldBase(c, w, h, tint) {
    var g = c.createRadialGradient(w / 2, h / 2, w * 0.05, w / 2, h / 2, w * 0.75)
    g.addColorStop(0, tint || '#f6f8f3')
    g.addColorStop(1, '#dfe6dc')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  }
  var SPEC_PAINTERS = {
    onion: function (c, w, h, st, r) {
      fieldBase(c, w, h, st ? '#f7eef1' : '#f3f7ef')
      var cw = w / 7, ch = h / 9
      for (var row = -1; row < 10; row++) {
        var off = (row % 2) * cw * 0.5
        for (var col = -1; col < 9; col++) {
          var x = col * cw + off + (r() - 0.5) * 6, y = row * ch + (r() - 0.5) * 6
          c.beginPath()
          var rr = 14
          c.moveTo(x + rr, y); c.lineTo(x + cw - rr, y); c.quadraticCurveTo(x + cw, y, x + cw, y + rr)
          c.lineTo(x + cw, y + ch - rr); c.quadraticCurveTo(x + cw, y + ch, x + cw - rr, y + ch)
          c.lineTo(x + rr, y + ch); c.quadraticCurveTo(x, y + ch, x, y + ch - rr)
          c.lineTo(x, y + rr); c.quadraticCurveTo(x, y, x + rr, y)
          c.fillStyle = st ? 'rgba(240,205,214,0.75)' : 'rgba(225,238,220,0.8)'
          c.fill()
          c.lineWidth = 7; c.strokeStyle = st ? '#c98aa0' : '#a9c4a2'; c.stroke()
          // 液泡(浅色区) + 细胞核
          c.beginPath(); c.ellipse(x + cw * 0.55, y + ch * 0.55, cw * 0.26, ch * 0.26, 0, 0, Math.PI * 2)
          c.fillStyle = st ? 'rgba(250,235,240,0.9)' : 'rgba(240,247,236,0.9)'; c.fill()
          c.beginPath(); c.ellipse(x + cw * 0.36 + (r() - 0.5) * 10, y + ch * 0.36 + (r() - 0.5) * 10, cw * 0.09, ch * 0.07, r() * 3, 0, Math.PI * 2)
          c.fillStyle = st ? '#a33a5b' : '#8f6f8a'; c.fill()
        }
      }
    },
    cheek: function (c, w, h, st, r) {
      fieldBase(c, w, h, st ? '#eef3fa' : '#f4f7f3')
      for (var i = 0; i < 46; i++) {
        var x = r() * w, y = r() * h, rad = 60 + r() * 60
        c.beginPath()
        for (var k = 0; k <= 10; k++) {
          var a = (k / 10) * Math.PI * 2, rr = rad * (0.7 + r() * 0.5)
          var px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.8
          if (k === 0) c.moveTo(px, py); else c.lineTo(px, py)
        }
        c.closePath()
        c.fillStyle = st ? 'rgba(190,210,238,0.55)' : 'rgba(226,236,230,0.6)'
        c.fill()
        c.lineWidth = 5; c.strokeStyle = st ? '#7f98bd' : '#a9bfb0'; c.stroke()
        c.beginPath(); c.ellipse(x, y, rad * 0.2, rad * 0.16, r() * 3, 0, Math.PI * 2)
        c.fillStyle = st ? '#3f4f8a' : '#7a6f8a'; c.fill()
      }
    },
    yeast: function (c, w, h, st, r) {
      fieldBase(c, w, h, st ? '#f6f1e6' : '#f4f7f2')
      for (var i = 0; i < 170; i++) {
        var x = r() * w, y = r() * h, rx = 16 + r() * 12, ry = rx * (1.2 + r() * 0.3)
        c.beginPath(); c.ellipse(x, y, rx, ry, r() * Math.PI, 0, Math.PI * 2)
        c.fillStyle = st ? 'rgba(190,150,95,0.7)' : 'rgba(205,214,190,0.85)'; c.fill()
        c.lineWidth = 4; c.strokeStyle = st ? '#7a4a1e' : '#7d765a'; c.stroke()
        // 出芽
        if (r() < 0.35) {
          var ba = r() * Math.PI * 2
          c.beginPath(); c.ellipse(x + Math.cos(ba) * rx * 1.05, y + Math.sin(ba) * ry * 1.05, rx * 0.45, ry * 0.45, ba, 0, Math.PI * 2)
          c.fillStyle = st ? 'rgba(196,160,110,0.55)' : 'rgba(214,222,206,0.75)'; c.fill(); c.stroke()
        }
        c.beginPath(); c.arc(x - rx * 0.2, y - ry * 0.15, rx * 0.22, 0, Math.PI * 2)
        c.fillStyle = st ? 'rgba(120,70,20,0.7)' : 'rgba(140,130,100,0.6)'; c.fill()
      }
    },
    mold: function (c, w, h, st, r) {
      fieldBase(c, w, h, '#f3f6ef')
      c.lineWidth = 9; c.lineCap = 'round'
      for (var i = 0; i < 26; i++) {
        var x = r() * w, y = r() * h, a = r() * Math.PI * 2
        c.strokeStyle = 'rgba(150,160,140,' + (0.45 + r() * 0.35) + ')'
        c.beginPath(); c.moveTo(x, y)
        for (var k = 0; k < 12; k++) {
          a += (r() - 0.5) * 0.9
          x += Math.cos(a) * 38; y += Math.sin(a) * 38
          c.lineTo(x, y)
          if (r() < 0.18) {
            // 孢子囊
            c.save(); c.stroke(); c.restore()
            c.beginPath(); c.arc(x, y, 14 + r() * 10, 0, Math.PI * 2)
            c.fillStyle = 'rgba(60,50,40,0.85)'; c.fill()
            c.beginPath(); c.moveTo(x, y); c.lineTo(x - Math.cos(a) * 30, y - Math.sin(a) * 30); c.stroke()
          }
        }
        c.stroke()
      }
    },
    leaf: function (c, w, h, st, r) {
      fieldBase(c, w, h, '#eef6ea')
      for (var i = 0; i < 40; i++) {
        var x = r() * w, y = r() * h, rad = 70 + r() * 40
        c.beginPath()
        for (var k = 0; k <= 14; k++) {
          var a = (k / 14) * Math.PI * 2, rr = rad * (0.8 + (k % 2 ? 0.22 : -0.08) + r() * 0.1)
          var px = x + Math.cos(a) * rr * 1.3, py = y + Math.sin(a) * rr
          if (k === 0) c.moveTo(px, py); else c.lineTo(px, py)
        }
        c.closePath()
        c.fillStyle = 'rgba(200,226,190,0.7)'; c.fill()
        c.lineWidth = 5; c.strokeStyle = '#6f9a5f'; c.stroke()
      }
      // 气孔: 一对肾形保卫细胞
      for (var s = 0; s < 7; s++) {
        var sx = r() * w, sy = r() * h
        c.save(); c.translate(sx, sy); c.rotate(r() * Math.PI)
        for (var side = -1; side <= 1; side += 2) {
          c.beginPath()
          c.ellipse(0, side * 18, 44, 16, 0, 0, Math.PI * 2)
          c.fillStyle = '#4f8a45'; c.fill()
          c.lineWidth = 3; c.strokeStyle = '#2f5f2a'; c.stroke()
        }
        c.beginPath(); c.ellipse(0, 0, 14, 4, 0, 0, Math.PI * 2); c.fillStyle = '#e9f3e4'; c.fill()
        c.restore()
      }
    },
    blood: function (c, w, h, st, r) {
      fieldBase(c, w, h, '#f8f3f2')
      for (var i = 0; i < 420; i++) {
        var x = r() * w, y = r() * h, rad = 13 + r() * 5
        c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2)
        c.fillStyle = 'rgba(205,70,70,0.85)'; c.fill()
        c.beginPath(); c.arc(x, y, rad * 0.45, 0, Math.PI * 2)
        c.fillStyle = 'rgba(235,150,150,0.8)'; c.fill()
      }
      for (var j = 0; j < 5; j++) {
        var wx = r() * w, wy = r() * h
        c.beginPath(); c.arc(wx, wy, 26, 0, Math.PI * 2)
        c.fillStyle = 'rgba(240,236,245,0.95)'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#9a8fae'; c.stroke()
        for (var n = 0; n < 3; n++) {
          c.beginPath(); c.arc(wx + (r() - 0.5) * 24, wy + (r() - 0.5) * 24, 8, 0, Math.PI * 2)
          c.fillStyle = '#5b4a86'; c.fill()
        }
      }
    },
    paramecium: function (c, w, h, st, r) {
      fieldBase(c, w, h, '#eef6ec')
      for (var i = 0; i < 9; i++) {
        var x = r() * w, y = r() * h, rot = r() * Math.PI * 2, L = 70 + r() * 40
        c.save(); c.translate(x, y); c.rotate(rot)
        // 纤毛
        c.strokeStyle = 'rgba(90,120,80,0.6)'; c.lineWidth = 2
        for (var k = 0; k < 26; k++) {
          var a = (k / 26) * Math.PI * 2
          var ex = Math.cos(a) * L * 0.9, ey = Math.sin(a) * L * 0.42
          c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex * 1.14, ey * 1.14); c.stroke()
        }
        c.beginPath(); c.ellipse(0, 0, L, L * 0.42, 0, 0, Math.PI * 2)
        c.fillStyle = 'rgba(170,200,160,0.75)'; c.fill()
        c.lineWidth = 4; c.strokeStyle = '#6f8f62'; c.stroke()
        c.beginPath(); c.ellipse(-L * 0.5, 0, L * 0.16, L * 0.12, 0, 0, Math.PI * 2); c.fillStyle = '#f3f7ef'; c.fill() // 口沟
        for (var v = 0; v < 4; v++) { c.beginPath(); c.arc((r() - 0.5) * L, (r() - 0.5) * L * 0.4, 5 + r() * 5, 0, Math.PI * 2); c.fillStyle = 'rgba(120,140,100,0.7)'; c.fill() }
        c.beginPath(); c.arc(L * 0.3, 0, 9, 0, Math.PI * 2); c.fillStyle = '#d9534f'; c.fill() // 伸缩泡
        c.restore()
      }
    },
    roottip: function (c, w, h, st, r) {
      fieldBase(c, w, h, '#f4eff5')
      var cw = w / 14, ch = h / 22
      for (var row = -1; row < 23; row++) {
        for (var col = -1; col < 15; col++) {
          var x = col * cw + (r() - 0.5) * 4, y = row * ch
          c.fillStyle = 'rgba(214,190,220,0.85)'; c.fillRect(x, y, cw - 3, ch - 3)
          c.lineWidth = 3; c.strokeStyle = '#9a7f9f'; c.strokeRect(x, y, cw - 3, ch - 3)
          c.beginPath(); c.ellipse(x + cw / 2, y + ch / 2, cw * 0.28, ch * 0.3, 0, 0, Math.PI * 2)
          c.fillStyle = r() < 0.2 ? '#5a2a6a' : '#7d4f86'; c.fill()
          if (r() < 0.2) { // 分裂中的染色体
            c.strokeStyle = '#3a1a48'; c.lineWidth = 4
            for (var q = 0; q < 5; q++) { c.beginPath(); c.moveTo(x + cw * 0.3 + q * 5, y + ch * 0.3); c.lineTo(x + cw * 0.3 + q * 5, y + ch * 0.7); c.stroke() }
          }
        }
      }
    },
  }
  var specCanvasCache = {}
  /** 标本纹理(离屏 canvas, 缓存): 1400px 方形, 观察页按放大倍数缩放显示 */
  function specimenCanvas(spec, stained) {
    var key = spec + (stained ? ':s' : ':p')
    if (specCanvasCache[key]) return specCanvasCache[key]
    var size = 1400
    var cv = document.createElement('canvas')
    cv.width = size; cv.height = size
    var c = cv.getContext('2d')
    if (!c) return null
    var painter = SPEC_PAINTERS[spec] || SPEC_PAINTERS.onion
    try { painter(c, size, size, stained, rng(spec.length * 7919 + spec.charCodeAt(0) * 131)) } catch (e) { /* ignore */ }
    // 纸面颗粒
    try {
      for (var i = 0; i < 2400; i++) { c.fillStyle = 'rgba(80,70,60,' + (Math.random() * 0.05) + ')'; c.fillRect(Math.random() * size, Math.random() * size, 2, 2) }
    } catch (e) { /* ignore */ }
    specCanvasCache[key] = cv
    return cv
  }

  var EYEPIECES = [5, 10, 16]
  var OBJECTIVES = [10, 40, 100]
  /**
   * 打开显微镜观察页(覆盖 3D 视口; 关闭后回到台面)。
   * cfg: { host(覆盖层挂载容器), slide:{name, spec, stained}, objective, eyepiece, reduced,
   *        tasks(): [{label, guard():string|null, complete()}], onChange(st), onClose(), micro(3D 显微镜 handle) }
   * 返回 { close(), state }
   */
  function openMicroscope(cfg) {
    var host = cfg.host
    var reduced = !!cfg.reduced
    var fixedMag = cfg.fixedMag || 0 // 固定倍率(放大镜模式): 隐藏倍率/准焦控制
    // 状态可由调用方传入并持有(关闭后重开回到上次观察状态: 倍数/准焦/玻片位置/光线)
    var st = cfg.state || { eyepiece: cfg.eyepiece == null ? 1 : cfg.eyepiece, objective: cfg.objective || 0, focus: 24, sx: 0, sy: 0, light: 1 }
    if (cfg.state) {
      if (cfg.eyepiece != null) st.eyepiece = cfg.eyepiece
      if (cfg.objective != null) st.objective = cfg.objective
    }
    var disposed = false
    // ---- DOM ----
    var field = W.h('div', { class: 'micro-field' })
    var canvas = document.createElement('canvas')
    field.appendChild(canvas)
    var magEl = W.h('div', { class: 'micro-mag', 'aria-live': 'polite' })
    var clarityEl = W.h('div', { class: 'micro-clarity', 'aria-hidden': 'true' }, W.h('div', { class: 'micro-clarity-bar' }))
    var clarityText = W.h('span', { class: 'micro-clarity-text' }, '模糊')
    var taskEl = W.h('div', { class: 'micro-task', 'aria-live': 'polite' })
    var closeBtn = W.h('button', { class: 'micro-close', type: 'button', title: '退出观察, 返回 3D 台面', onclick: function () { close('user') } }, W.icon('x', 16), W.h('span', {}, '退出观察'))
    var readoutEl = W.h('div', { class: 'micro-readout' }, magEl, clarityEl, clarityText)
    var main = W.h('div', { class: 'micro-main' }, taskEl, field, closeBtn)
    // ---- 控制区 ----
    var segEye = {}, segObj = {}
    var segEyeBox = W.h('div', { class: 'micro-seg', role: 'group', 'aria-label': '目镜' })
    EYEPIECES.forEach(function (e, i) {
      segEye[i] = W.h('button', { type: 'button', onclick: function () { st.eyepiece = i; paint() } }, e + '×')
      segEyeBox.appendChild(segEye[i])
    })
    var segObjBox = W.h('div', { class: 'micro-seg', role: 'group', 'aria-label': '物镜' })
    OBJECTIVES.forEach(function (o, i) {
      segObj[i] = W.h('button', { type: 'button', onclick: function () { setObjective(i) } }, o + '×')
      segObjBox.appendChild(segObj[i])
    })
    function knob(kind, dir, label) {
      return W.h('button', { class: 'micro-knob-btn', type: 'button', title: label, 'aria-label': label, onclick: function () { nudge(kind, dir) } },
        W.icon(dir < 0 ? 'rotate-ccw' : 'rotate-cw', 16))
    }
    // 玻片位置手动调整面板(带图像): 小地图拖动 + 方向键
    var mapEl = W.h('div', { class: 'micro-slide-map', role: 'slider', 'aria-label': '玻片位置(拖动调整)', tabindex: 0,
      'aria-valuetext': '中央' })
    var specDot = W.h('div', { class: 'micro-map-spec' })
    var fovBox = W.h('div', { class: 'micro-map-fov' })
    mapEl.appendChild(specDot); mapEl.appendChild(fovBox)
    var adjustPanel = W.h('div', { class: 'micro-adjust hidden', role: 'dialog', 'aria-label': '手动调整玻片位置' })
    var adjustBtn = W.h('button', { class: 'btn btn-outline btn-sm micro-adjust-open', type: 'button', onclick: function () { toggleAdjust(true) } },
      W.icon('move', 13), '手动调整')
    var slideGroup = W.h('div', { class: 'micro-group' }, W.h('label', {}, '玻片位置(载物台)'), mapEl, adjustBtn)
    var lightSlider = W.h('input', { type: 'range', min: '0.4', max: '1.3', step: '0.05', value: String(st.light), 'aria-label': '反光镜/光圈(亮度)' })
    lightSlider.addEventListener('input', function () { st.light = Number(lightSlider.value); paint() })
    var magGroups = W.h('div', { class: 'micro-mag-groups' },
      W.h('div', { class: 'micro-group' }, W.h('label', {}, '目镜'), segEyeBox),
      W.h('div', { class: 'micro-group' }, W.h('label', {}, '物镜(转换器)'), segObjBox),
      W.h('div', { class: 'micro-group' }, W.h('label', {}, '粗准焦螺旋'),
        W.h('div', { class: 'micro-knob' }, knob('coarse', -1, '粗准焦螺旋: 向左旋转(下降镜筒)'), knob('coarse', 1, '粗准焦螺旋: 向右旋转(上升镜筒)'))),
      W.h('div', { class: 'micro-group' }, W.h('label', {}, '细准焦螺旋'),
        W.h('div', { class: 'micro-knob' }, knob('fine', -1, '细准焦螺旋: 向左微调'), knob('fine', 1, '细准焦螺旋: 向右微调'))))
    if (fixedMag) magGroups.style.display = 'none'
    var ctrl = W.h('div', { class: 'micro-ctrl' },
      magGroups,
      slideGroup,
      W.h('div', { class: 'micro-group' }, W.h('label', {}, '反光镜(光线)'), lightSlider))
    var overlay = W.h('div', { class: 'micro-view' + (fixedMag ? ' micro-magnifier' : ''), role: 'dialog', 'aria-label': fixedMag ? '放大镜观察' : '显微镜观察' }, main, readoutEl, ctrl, adjustPanel)
    host.appendChild(overlay)

    // ---- 状态/渲染 ----
    function totalMag() { return fixedMag || EYEPIECES[st.eyepiece] * OBJECTIVES[st.objective] }
    function sharpTol() { return Math.max(1.2, 5 - st.objective * 1.8) }
    function isSharp() { return Math.abs(st.focus - 50) <= sharpTol() }
    function setObjective(i) {
      var prev = lastObj
      st.objective = Math.max(0, Math.min(2, i))
      lastObj = st.objective
      st.focus += (st.objective - prev) * 2 // 换物镜后轻微离焦(需细准焦螺旋微调)
      if (cfg.micro && cfg.micro.parts.micro) cfg.micro.parts.micro.setObjective(st.objective)
      paint()
      if (cfg.onChange) { try { cfg.onChange(st) } catch (e) { /* ignore */ } }
    }
    var lastObj = st.objective
    function nudge(kind, dir) {
      var step = kind === 'coarse' ? 7 : 1.6
      st.focus = Math.max(0, Math.min(100, st.focus + dir * step))
      if (cfg.micro && cfg.micro.parts.micro) cfg.micro.parts.micro.spinKnob(kind, dir)
      paint()
    }
    function moveSlide(dx, dy) {
      st.sx = Math.max(-1.6, Math.min(1.6, st.sx + dx))
      st.sy = Math.max(-1.6, Math.min(1.6, st.sy + dy))
      paint()
    }
    function toggleAdjust(on) {
      adjustPanel.classList.toggle('hidden', !on)
      if (on) paintAdjust()
    }
    function paintAdjust() {
      adjustPanel.innerHTML = ''
      var big = W.h('div', { class: 'micro-adjust-map' })
      var specBig = W.h('div', { class: 'micro-map-spec' })
      var fovBig = W.h('div', { class: 'micro-map-fov' })
      big.appendChild(specBig); big.appendChild(fovBig)
      var arrows = W.h('div', { class: 'micro-adjust-arrows' })
      ;[['arrow-up', 0, -1], ['arrow-left', -1, 0], ['arrow-right', 1, 0], ['arrow-down', 0, 1]].forEach(function (a) {
        arrows.appendChild(W.h('button', { class: 'micro-knob-btn', type: 'button', title: '移动玻片', onclick: function () { moveSlide(a[1] * 0.12, a[2] * 0.12); paintAdjust() } }, W.icon(a[0], 16)))
      })
      var thumb = W.h('canvas', { class: 'micro-adjust-thumb', width: '120', height: '120', 'aria-label': '标本预览图' })
      var tc = thumb.getContext('2d')
      var tex = specimenCanvas(cfg.slide.spec, cfg.slide.stained)
      if (tc && tex) { tc.save(); tc.beginPath(); tc.arc(60, 60, 58, 0, Math.PI * 2); tc.clip(); tc.drawImage(tex, 0, 0, 120, 120); tc.restore() }
      adjustPanel.appendChild(W.h('div', { class: 'micro-adjust-head' }, W.icon('move', 15), W.h('b', {}, '手动调整玻片位置'), W.h('button', { class: 'lab3d-drawer-close', type: 'button', 'aria-label': '关闭手动调整', onclick: function () { toggleAdjust(false) } }, W.icon('x', 15))))
      adjustPanel.appendChild(W.h('div', { class: 'micro-adjust-body' }, thumb, big, arrows))
      adjustPanel.appendChild(W.h('p', { class: 'micro-adjust-tip' }, '拖动右侧载玻片图中的红色视野框, 或点方向键移动玻片; 左侧为标本预览。'))
      bindMap(big, true)
      paintMap(big, fovBig, true)
    }
    function paintMap(map, fov, big) {
      var mw = map.clientWidth || (big ? 260 : 150), mh = map.clientHeight || (big ? 96 : 56)
      var cx = mw / 2 + (st.sx / 1.6) * (mw / 2), cy = mh / 2 + (st.sy / 1.6) * (mh / 2)
      var frac = 1 / (totalMag() / 100) // 视野占标本直径比例
      // 低倍(如放大镜 10×)时视野大于地图, 须夹取在地图范围内
      var fs = Math.min(Math.min(mw, mh) - 4, Math.max(big ? 14 : 8, (big ? 96 : 36) * frac))
      fov.style.left = cx + 'px'; fov.style.top = cy + 'px'; fov.style.width = fs + 'px'; fov.style.height = fs + 'px'
      fov.style.borderColor = outOfSpecimen() ? '#2f8f46' : '#c0392b'
      map.setAttribute('aria-valuetext', (Math.round(st.sx * 100) / 100) + ',' + (Math.round(st.sy * 100) / 100))
    }
    function outOfSpecimen() { return Math.hypot(st.sx, st.sy) > 1.15 }
    function bindMap(map, big) {
      var dragging = false
      function upd(e) {
        var r = map.getBoundingClientRect()
        var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height
        st.sx = Math.max(-1.6, Math.min(1.6, (px - 0.5) * 3.2))
        st.sy = Math.max(-1.6, Math.min(1.6, (py - 0.5) * 3.2))
        paint()
        if (big) paintMap(map, map.querySelector('.micro-map-fov'), true); else paintMap(mapEl, fovBox, false)
      }
      map.addEventListener('pointerdown', function (e) { dragging = true; try { map.setPointerCapture(e.pointerId) } catch (err) { /* ignore */ } upd(e) })
      map.addEventListener('pointermove', function (e) { if (dragging) upd(e) })
      map.addEventListener('pointerup', function () { dragging = false })
      map.addEventListener('pointercancel', function () { dragging = false })
    }
    bindMap(mapEl, false)
    mapEl.addEventListener('keydown', function (e) {
      var k = e.key
      if (k === 'ArrowLeft') { moveSlide(-0.12, 0); e.preventDefault() }
      else if (k === 'ArrowRight') { moveSlide(0.12, 0); e.preventDefault() }
      else if (k === 'ArrowUp') { moveSlide(0, -0.12); e.preventDefault() }
      else if (k === 'ArrowDown') { moveSlide(0, 0.12); e.preventDefault() }
    })
    function onKey(e) {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return
      var k = e.key
      if (k === '+' || k === '=') { nudge('fine', 1); e.preventDefault() }
      else if (k === '-') { nudge('fine', -1); e.preventDefault() }
      else if (k === 'Escape') close('user')
    }
    window.addEventListener('keydown', onKey)

    var raf = 0
    function draw() {
      raf = 0
      var dpr = Math.min(window.devicePixelRatio || 1, 2)
      var size = Math.floor(Math.min(field.clientWidth, field.clientHeight))
      if (size < 10) return
      if (canvas.width !== size * dpr) { canvas.width = size * dpr; canvas.height = size * dpr }
      canvas.style.width = size + 'px'; canvas.style.height = size + 'px'
      var c = canvas.getContext('2d')
      if (!c) return
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      var R = size / 2
      c.clearRect(0, 0, size, size)
      c.save()
      c.beginPath(); c.arc(R, R, R, 0, Math.PI * 2); c.clip()
      // 亮度(高倍视野更暗) × 反光镜
      var bright = [1, 0.84, 0.62][st.objective] * st.light
      var defocus = Math.abs(st.focus - 50)
      var blurPx = reduced ? 0 : Math.min(22, defocus * (0.35 + st.objective * 0.25))
      c.fillStyle = '#fbfbf6'
      c.fillRect(0, 0, size, size)
      var tex = specimenCanvas(cfg.slide.spec, cfg.slide.stained)
      if (tex && !outOfSpecimen()) {
        var scale = totalMag() / 100
        var texR = 700 // 标本半径(纹理像素)
        var drawSize = size * 1.45 * scale // 100× 时标本铺满视野; 倍数越高看到的区域越小
        var ox = (st.sx / 1.6) * texR * 0.55, oy = (st.sy / 1.6) * texR * 0.55
        if ('filter' in c) c.filter = blurPx > 0.3 ? 'blur(' + blurPx.toFixed(1) + 'px)' : 'none'
        c.drawImage(tex, R - drawSize / 2 - (ox / texR) * (drawSize / 2), R - drawSize / 2 - (oy / texR) * (drawSize / 2), drawSize, drawSize)
        if ('filter' in c) c.filter = 'none'
      } else if (tex) {
        // 移出标本: 只见空白视野(纸/液体)
        c.fillStyle = '#eef1ea'; c.fillRect(0, 0, size, size)
      }
      // 亮度压暗 + 暗角
      c.fillStyle = 'rgba(20,24,30,' + Math.max(0, Math.min(0.55, 1 - bright)) + ')'
      c.fillRect(0, 0, size, size)
      var vg = c.createRadialGradient(R, R, R * 0.45, R, R, R)
      vg.addColorStop(0, 'rgba(0,0,0,0)')
      vg.addColorStop(1, 'rgba(0,0,0,' + (0.35 + st.objective * 0.12) + ')')
      c.fillStyle = vg; c.fillRect(0, 0, size, size)
      c.restore()
      // 目镜圆环
      c.beginPath(); c.arc(R, R, R - 1, 0, Math.PI * 2); c.lineWidth = 2; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.stroke()
    }
    function paint() {
      for (var i = 0; i < 3; i++) {
        segEye[i].classList.toggle('on', i === st.eyepiece)
        segObj[i].classList.toggle('on', i === st.objective)
      }
      magEl.textContent = fixedMag
        ? '放大镜 ' + fixedMag + ' ×(固定倍率)'
        : '总放大倍数 ' + totalMag() + ' × (' + EYEPIECES[st.eyepiece] + '× 目镜 × ' + OBJECTIVES[st.objective] + '× 物镜)'
      var sharp = isSharp()
      var q = Math.max(0, 1 - Math.abs(st.focus - 50) / 50)
      clarityEl.firstChild.style.width = Math.round(q * 100) + '%'
      clarityEl.classList.toggle('sharp', sharp)
      clarityText.textContent = sharp ? '物像清晰 ✓' : (st.focus < 50 ? '模糊(镜筒偏低, 向右转螺旋)' : '模糊(镜筒偏高, 向左转螺旋)')
      paintTasks()
      paintMap(mapEl, fovBox, false)
      if (!raf) raf = requestAnimationFrame(draw)
    }
    function paintTasks() {
      taskEl.innerHTML = ''
      var tasks = cfg.tasks ? cfg.tasks() : []
      if (!tasks.length) { taskEl.style.display = 'none'; return }
      taskEl.style.display = ''
      taskEl.appendChild(W.h('div', { class: 'micro-task-head' }, W.icon('clipboard-list', 14), ' 显微镜任务'))
      var cur = null
      tasks.forEach(function (t) {
        if (t.done) { taskEl.appendChild(W.h('div', { class: 'micro-task-item ok' }, '✓ ', t.label)); return }
        if (!cur) cur = t
        taskEl.appendChild(W.h('div', { class: 'micro-task-item' + (cur === t ? ' cur' : '') }, t.label))
      })
      if (cur) {
        var msg = cur.guard ? cur.guard() : null
        if (msg) taskEl.appendChild(W.h('div', { class: 'micro-task-msg' }, msg))
        var btn = W.h('button', { class: 'btn btn-primary btn-sm micro-task-btn', type: 'button', onclick: function () { if (cur.guard && cur.guard()) return; cur.complete(); paint() } },
          W.icon('check', 13), '完成当前任务')
        if (msg) { btn.disabled = true; btn.title = msg }
        taskEl.appendChild(btn)
      }
    }
    function close(via) {
      if (disposed) return
      disposed = true
      window.removeEventListener('keydown', onKey)
      if (ro) ro.disconnect()
      if (raf) cancelAnimationFrame(raf)
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay)
      if (cfg.onClose) { try { cfg.onClose(via) } catch (e) { /* ignore */ } }
    }
    // 视口尺寸变化 → 重绘视野(不轮询)
    var ro = window.ResizeObserver ? new ResizeObserver(function () { if (!raf) raf = requestAnimationFrame(draw) }) : null
    if (ro) ro.observe(field)
    paint()
    if (cfg.micro && cfg.micro.parts.micro) cfg.micro.parts.micro.setObjective(st.objective)
    return { close: close, state: st, repaint: paint }
  }

  // ==================== 分步实验详情 ====================
  function renderDetail(rootEl, expId, ctx) {
    var exp = findExp(expId)
    if (!exp) {
      document.title = '3D 实验台 · 温故知新'
      rootEl.appendChild(W.ui.emptyState('layers', '未找到该实验', '实验编号有误或内容尚未收录',
        W.ui.btn('返回 3D 实验台', { variant: 'primary', icon: 'arrow-left', onClick: function () { W.go('lab3d') } })))
      return
    }
    document.title = exp.title + ' · 3D 实验台'
    var scene = SCENES[exp.id]
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    var pourBusy = false // 倾倒动画进行中(避免重入)
    var hasWireApp = exp.apparatus.some(function (a) { return a.id === 'wire' }) // 实验器材含「导线若干」: 须放置后才能连线

    // ---------- 状态 ----------
    var state = {
      placed: {}, stepIdx: 0, stepDone: [], stepWrongCount: [], rows: [], finished: false,
      switchOn: false, params: {}, wires: [],
    }
    exp.steps.forEach(function () { state.stepDone.push(''); state.stepWrongCount.push(0) })
    exp.sim.params.forEach(function (p) { state.params[p.id] = p.def })

    // ---------- 布局: 全屏 3D 视口 + 顶栏 + 右侧抽屉(器材/步骤/数据/报告) ----------
    var interactCfg = {}
    var shell = appShell(rootEl, ctx, {
      title: exp.title,
      drawerTitle: '器材 · 步骤 · 数据',
      drawerIcon: 'clipboard-list',
      badges: [W.ui.badge('3D', 'primary'), W.ui.badge(exp.subject, 'soft'), W.ui.badge(exp.examForm, 'soft'),
        reduced ? W.ui.badge('动效已降低', 'soft') : null],
    }, interactCfg)
    var vp = shell.vp
    var right = shell.drawerBody
    var microView = null // 显微镜观察页实例(打开时覆盖 3D 视口)
    ctx.addCleanup(function () { if (microView) { try { microView.close() } catch (e) { /* ignore */ } microView = null } })

    // 抽屉顶部: 实验简介 + 关联知识点
    right.appendChild(W.h('div', { class: 'lab3d-intro' },
      W.h('p', { class: 'small', style: { margin: '0', lineHeight: '1.7' } }, exp.intro),
      W.h('p', { class: 'muted small', style: { margin: '4px 0 0', lineHeight: '1.6' } }, '考点: ' + exp.examNote),
      W.h('div', { class: 'row-wrap', style: { marginTop: '8px' } }, exp.kpIds.map(function (uid) {
        var t = kpTitle(uid)
        return W.h('a', { href: '#/k/' + encodeURIComponent(uid), class: 'badge badge-soft', style: { textDecoration: 'none' }, title: t || '查看关联知识点' },
          W.icon('book-open', 13), t ? t.slice(0, 18) : '关联知识点')
      }))))

    // ---------- 拖拽绑定: 拖动器材可直接改实验参数 ----------
    // app 器材位 → 拖动后由位置反推参数(与滑块同步)
    var PARAM_BIND = {
      'lab-phy-09': {
        candle: { key: 'u', min: 5, max: 60, step: 1, from: function (h) { return Math.round(-h.group.position.x * 10) } },
      },
      'lab-phy-10': {
        hook: { key: 'L1', min: 5, max: 25, step: 1, from: function (h) { return Math.round(Math.abs(h.group.position.x) * 10) } },
        spring: { key: 'L2', min: 5, max: 25, step: 1, from: function (h) { return Math.round(Math.abs(h.group.position.x) * 10) } },
      },
    }
    var SLIDERS = {}

    function appOf(handle) {
      if (!scene || !handle) return null
      for (var i = 0; i < scene.items.length; i++) {
        var it = scene.items[i]
        if (H[it.app] === handle) return it.app
      }
      return null
    }
    function bindParamFrom(handle) {
      var binds = PARAM_BIND[exp.id]
      if (!binds || !scene) return
      var app = appOf(handle)
      var b = app && binds[app]
      if (!b) return
      var p = null
      exp.sim.params.forEach(function (q) { if (q.id === b.key) p = q })
      if (!p) return
      var v = Math.max(p.min, Math.min(p.max, b.from(handle)))
      v = Math.round(v / p.step) * p.step
      if (state.params[b.key] === v) return
      state.params[b.key] = v
      if (SLIDERS[b.key]) {
        SLIDERS[b.key].input.value = String(v)
        SLIDERS[b.key].out.textContent = String(v)
      }
      applyDrive()
      paintReadouts()
      evalParamTask(b.key)
    }

    var dragThrottle = 0
    var pourAbort = null
    interactCfg.onDragStart = function (h) {
      if (h) h.__dragFrom = { x: h.group.position.x, y: h.group.position.y, z: h.group.position.z }
    }
    interactCfg.onDrop = function (h, target) {
      var app = h ? appOf(h) : null
      var tApp = target && target !== h ? appOf(target) : null
      var pend = firstPending()
      // ⓪ 显微镜: 把装片拖到显微镜上 → 固定到载物台(拖离则取下)
      if (h && isSlideH(h)) {
        if (target && tApp === 'microscope') { mountSlide(h, H.microscope); return true }
        if (h.__mounted) { h.__mounted.__slide = null; h.__mounted = null; h.group.position.y = 0; return true } // 拖下载片: 回到台面高度
      }
      // ① 本步倾倒任务: 指定试剂瓶 → 指定容器(与「一键执行」等价)
      if (h && pend && pend.task.k === 'pour' && pend.task.src === app && !pourBusy) {
        var dstH = (tApp === pend.task.dst) ? target : pourTargetFor(h, pend.task.dst)
        if (dstH && appOf(dstH) === pend.task.dst) { runTaskPour(pend, h, dstH); return }
      }
      // ② 容器间自由倒液体(视觉转移, 不影响步骤判定)
      var gT = (target && target !== h && isContainerH(target)) ? target : pourTargetFor(h, null)
      if (h && gT && gT !== h && !pourBusy && isContainerH(h) && liquidRatio(h) > 0.03) {
        pourBusy = true
        var sc = liquidHex(h), dc = liquidHex(gT), sr = liquidRatio(h), dr = liquidRatio(gT)
        var dstName = gT.def.name || '另一容器'
        vp.setInfo(pickInfoEl(h, '正在把液体倒入 ' + dstName + '…'))
        pourAbort = animatePourTo(vp.getApi(), h, gT, {
          color: sc || undefined,
          home: h.__dragFrom,
          onStream: function (d) {
            var nc = dr > 0.03 && dc && sc ? mixHex(dc, sc, sr / Math.max(0.01, sr + dr)) : (sc || dc)
            d.setLiquid(nc, Math.min(0.88, dr + sr * 0.8))
          },
        }, function () {
          pourAbort = null
          h.setLiquid(sc, 0.02)
          pourBusy = false
          if (state.wires.length) rebuildWires()
          bindParamFrom(h)
          vp.setInfo(pickInfoEl(gT, '液体已倒入(自由倾倒; 步骤清单位以引导为准)'))
          W.toast('已把液体倒入' + dstName, 'info', 2200)
        })
        return
      }
      // 拖动后重建导线(器材换了位置) + 参数绑定同步
      if (state.wires.length) rebuildWires()
      bindParamFrom(h)
      if (h) vp.setInfo(pickInfoEl(h, '已移到新位置' + (state.wires.length ? ', 导线已重接' : '')))
    }
    interactCfg.onDragMove = function (h) {
      var now = performance.now()
      if (now - dragThrottle < 90) return
      dragThrottle = now
      bindParamFrom(h)
    }
    interactCfg.onPick = function (h) {
      if (!h) return
      var app = appOf(h)
      // 开关: 单击 = 闭合/断开(并判定「闭合开关」任务)
      if (app === 'switch') {
        state.switchOn = !state.switchOn
        applyDrive(); paintReadouts()
        evalSwitchTask()
        var c = calc()
        vp.setInfo(pickInfoEl(h, state.switchOn ? '已闭合——电流约 ' + fmtNum(c.I || 0) + ' A' : '已断开'))
        W.toast(state.switchOn ? '开关已闭合' : '开关已断开', 'info', 1200)
        return
      }
      // 显微镜: 载物台上有盖好的装片 → 进入观察页(任务在观察页内完成)
      if (app === 'microscope') { openMicro(h); return }
      // 本步单击任务
      var pend = firstPending()
      if (pend && pend.task.k === 'click' && pend.task.app === app) {
        if (pend.task.guard) {
          var msg = pend.task.guard(oc)
          if (msg) { W.toast(msg, 'error', 2800); return }
        }
        completeTask(pend)
        return
      }
      var binds = PARAM_BIND[exp.id]
      var bindHint = binds && app && binds[app] ? '拖动可同步改变参数' : (pend ? '按右侧任务清单操作' : '可直接拖动调整位置')
      vp.setInfo(pickInfoEl(h, bindHint))
    }
    interactCfg.onPortClick = onPortClick
    var H = {}          // apparatusId → handle
    var extraPins = []
    var extraMats = []

    // ==================== 任务化引导运行时 ====================
    var OPS = OPS_DATA[exp.id] || []
    var taskRT = exp.steps.map(function (st, i) {
      var op = OPS[i]
      return op && op.tasks ? op.tasks.map(function () { return { done: false, hits: 0 } }) : []
    })
    var pendPort = null    // 已选中的第一个接线柱 'app.port'
    var guideOn = true     // 详细引导开关
    var wrongsOpen = false // 易错操作辨析展开
    var opItemEls = []     // 当前步骤任务清单 DOM
    var execBtn = null
    var hudEl = null, markerEl = null
    var markerRec = null, markerRAF = 0
    var hiSet = []         // 当前高亮的器材
    var chipEls = {}       // 器材区 chip DOM(app → el), 供「需放置」高亮
    // 视口内的引导 HUD 与目标箭头(需在 var 声明之后创建, 避免被 var 提升重置)
    hudEl = W.h('div', { class: 'lab3d-hud', 'aria-live': 'polite' })
    markerEl = W.h('div', { class: 'lab3d-target', 'aria-hidden': 'true' })
    vp.wrap.parentNode.appendChild(hudEl)
    vp.wrap.parentNode.appendChild(markerEl)

    var oc = {
      exp: exp, state: state, H: H, reduced: reduced,
      api: function () { return vp.getApi() },
      calc: calc,
      apply: function () { applyDrive(); paintReadouts() },
      toast: function (m, t, d) { W.toast(m, t || 'info', d || 2600) },
      slideSpec: function (spec, color) { slideSpec(H.slide, spec, color) },
      slideCover: function () { slideCover(H.slide, H.cover) },
      slideStain: function () { slideStain(H.slide) },
      mountSlide: function () { mountSlide(H.slide, H.microscope) },
    }

    // ==================== 显微镜 / 装片(分步实验) ====================
    function isMicroH(h) { return !!(h && h.def && h.def.shape === 'microscope') }
    /** 载玻片上放标本(液滴/组织): 记录标本类型并显示 3D 液滴 */
    function slideSpec(slide, spec, color) {
      if (!slide) return false
      var meta = BIO.specimens[spec]
      slide.__spec = spec
      slide.__name = meta ? meta.name : (slide.__name || '装片')
      slide.setSpecimen(color || (meta && meta.color) || '#e8f4ff')
      return true
    }
    function slideCover(slide, cover) {
      if (!slide) return false
      slide.__covered = true
      slide.setCovered(true)
      if (cover) cover.setVisible(false) // 盖玻片用掉(贴合在载玻片上)
      return true
    }
    function slideStain(slide) {
      if (!slide || !slide.__spec) return false
      slide.__stained = true
      slide.setSpecimen(mixHex(slide.parts.spec ? '#' + slide.parts.spec.material.color.getHexString() : '#e8f4ff', '#6b3a12', 0.55))
      return true
    }
    /** 装片拖到显微镜上: 固定到载物台槽位 */
    function mountSlide(slide, mic) {
      if (!slide || !mic || !mic.parts.micro) return
      var api = vp.getApi()
      if (!api) return
      mic.group.updateWorldMatrix(true, true)
      var w = mic.parts.micro.slideSlot.getWorldPosition(new api.three.Vector3())
      slide.group.position.set(w.x, w.y, w.z)
      slide.group.rotation.set(0, mic.group.rotation.y, 0)
      if (slide.__mounted && slide.__mounted !== mic) slide.__mounted.__slide = null
      slide.__mounted = mic
      mic.__slide = slide
      var pend = firstPending()
      if (pend && pend.task.k === 'mount' && pend.task.app === 'slide') completeTask(pend)
      else W.toast('装片已放到载物台上 · 单击显微镜进入观察', 'info', 2200)
      vp.setInfo(pickInfoEl(mic, '装片已固定在载物台上 · 单击显微镜进入观察页'))
    }
    /** 观察页内的显微镜任务清单(当前步骤中与显微镜相关的任务) */
    function microTasks() {
      var out = []
      activeList().forEach(function (rec) {
        var t = rec.task
        var isMicro = (t.k === 'click' && t.app === 'microscope') || (t.k === 'param' && t.key === 'objective')
        if (!isMicro) return
        out.push({
          label: t.label, done: rec.rt.done,
          guard: t.k === 'click' && t.guard ? function () { return t.guard(oc) } : null,
          complete: function () {
            if (t.k === 'param') syncObjectiveFromView(t.to != null ? t.to : 1)
            completeTask(rec)
          },
        })
      })
      return out
    }
    function syncObjectiveFromView(idx) {
      idx = Math.max(0, Math.min(2, idx | 0))
      var pdef = null
      exp.sim.params.forEach(function (q) { if (q.id === 'objective') pdef = q })
      if (!pdef) return
      if (state.params.objective === idx) return
      state.params.objective = idx
      if (SLIDERS.objective) { SLIDERS.objective.input.value = String(idx); SLIDERS.objective.out.textContent = String(idx) }
      applyDrive(); paintReadouts()
      evalParamTask('objective')
    }
    /** 单击显微镜 → 进入观察页(载物台须有盖好盖玻片的装片) */
    function openMicro(mic) {
      var slide = mic.__slide
      if (!slide || !slide.group.parent) {
        mic.__slide = null
        W.toast('先把装片放到载物台上: 把载玻片拖到显微镜上', 'error', 3200)
        vp.setInfo(pickInfoEl(mic, '把盖好盖玻片的载玻片拖到显微镜上, 再单击显微镜观察'))
        return
      }
      if (!slide.__covered) {
        W.toast('先用盖玻片盖好标本(把盖玻片拖到载玻片上), 再观察', 'error', 3200)
        return
      }
      if (microView) microView.close()
      var spec = slide.__spec || 'yeast'
      var meta = BIO.specimens[spec] || {}
      // 观察状态由显微镜持有: 关闭后重开回到上次状态(准焦/倍数/玻片位置/光线)
      if (!mic.__microState) mic.__microState = { eyepiece: 1, objective: state.params.objective || 0, focus: 24, sx: 0, sy: 0, light: 1 }
      mic.__microState.objective = state.params.objective || 0 // 与实验参数(抽屉滑块)保持一致
      microView = openMicroscope({
        host: vp.wrap.parentNode,
        slide: { name: slide.__name || meta.name || '装片', spec: spec, stained: !!slide.__stained },
        state: mic.__microState,
        objective: state.params.objective || 0,
        reduced: reduced,
        micro: mic,
        tasks: microTasks,
        onChange: function (st) { syncObjectiveFromView(st.objective); if (microView) microView.repaint() },
        onClose: function (via) {
          microView = null
          hudEl.style.display = ''
          paintOps()
          if (via === 'user') W.toast('已退出观察 · 装片仍在载物台上, 单击显微镜可继续观察', 'info', 2600)
        },
      })
      hudEl.style.display = 'none'
      markerEl.style.display = 'none'
      var tip = meta.note ? ' · ' + meta.note : ''
      W.toast('正在观察: ' + (slide.__name || meta.name) + tip, 'info', 3600)
    }
    /** 重置装片/显微镜状态(重置实验时) */
    function resetBioProps() {
      if (microView) { microView.close(); microView = null }
      ;['slide'].forEach(function (k) {
        var s = H[k]
        if (!s) return
        s.__spec = null; s.__covered = false; s.__stained = false; s.__mounted = null; s.__name = null
        s.setSpecimen(null); s.setCovered(false)
      })
      if (H.microscope) {
        H.microscope.__slide = null
        H.microscope.__microState = null // 重置实验: 观察状态一并清除
        if (H.microscope.parts.micro) H.microscope.parts.micro.setObjective(0)
      }
      if (H.cover) H.cover.setVisible(true)
      hudEl.style.display = ''
    }
    function stepOp(i) { return OPS[i] || null }
    function activeList() {
      var op = stepOp(state.stepIdx)
      if (!op) return []
      var rt = taskRT[state.stepIdx]
      return op.tasks.map(function (t, i) { return { task: t, rt: rt[i], idx: i } })
    }
    function firstPending() {
      var list = activeList()
      for (var i = 0; i < list.length; i++) if (!list[i].rt.done) return list[i]
      return null
    }
    function apparatusName(app) {
      for (var i = 0; i < exp.apparatus.length; i++) if (exp.apparatus[i].id === app) return exp.apparatus[i].name
      var h = H[app]
      return (h && h.def && h.def.name) || app
    }
    function missingForStep() {
      var st = exp.steps[state.stepIdx]
      return ((st && st.require) || []).filter(function (id) { return !state.placed[id] })
    }
    // ---- 导线状态(学生亲手接出来的线) ----
    function pairKey(a, b) { return a < b ? a + '|' + b : b + '|' + a }
    function pairConnected(pr) {
      var k = pairKey(pr[0], pr[1])
      for (var i = 0; i < state.wires.length; i++) if (pairKey(state.wires[i][0], state.wires[i][1]) === k) return true
      return false
    }
    function addWirePair(a, b) {
      if (pairConnected([a, b])) return
      state.wires.push([a, b])
      rebuildWires()
      applyDrive()
    }
    function removeWirePairs(pairs) {
      var kill = {}
      pairs.forEach(function (pr) { kill[pairKey(pr[0], pr[1])] = true })
      state.wires = state.wires.filter(function (w) { return !kill[pairKey(w[0], w[1])] })
      rebuildWires()
      applyDrive()
    }
    function connectProgress(t) {
      var n = 0
      t.pairs.forEach(function (pr) { if (pairConnected(pr)) n++ })
      return n
    }
    /** 器材端口 ref('r1.a') → 求解器端子 ref('r1.1') */
    function solveRef(ref) {
      var parts = String(ref).split('.')
      var h = H[parts[0]]
      if (!h) return null
      var ps = (h.def && h.def.ports) || []
      for (var i = 0; i < ps.length; i++) if (ps[i].id === parts[1]) return parts[0] + '.' + (i + 1)
      return null
    }
    function solverWires() {
      var out = []
      state.wires.forEach(function (w) {
        var a = solveRef(w[0]), b = solveRef(w[1])
        if (a && b) out.push([a, b])
      })
      return out
    }
    // ---- 任务完成 ----
    function afterTaskDone(label) {
      paintOps()
      if (label) W.toast('已完成: ' + label, 'success', 1900)
      checkStepDone()
    }
    function completeTask(rec) {
      if (!rec || rec.rt.done) return
      var t = rec.task
      if (t.k === 'click' && (t.count || 1) > 1) {
        rec.rt.hits++
        if (t.fx) { try { t.fx(oc, rec.rt.hits - 1) } catch (e) { /* ignore */ } }
        if (rec.rt.hits < t.count) { paintOps(); return }
      } else if (t.fx) { try { t.fx(oc) } catch (e) { /* ignore */ } }
      rec.rt.done = true
      if (t.k === 'connect') t.pairs.forEach(function (pr) { if (!pairConnected(pr)) addWirePair(pr[0], pr[1]) })
      afterTaskDone(t.label)
    }
    function checkStepDone() {
      var i = state.stepIdx
      var op = stepOp(i)
      if (!op || !op.tasks.length) return
      var rt = taskRT[i]
      for (var j = 0; j < rt.length; j++) if (!rt[j].done) return
      if (state.stepDone[i] === 'ok') return
      state.stepDone[i] = 'ok'
      W.toast('第 ' + (i + 1) + ' 步完成 ✓', 'success')
      setTimeout(function () {
        var next = i + 1
        while (next < exp.steps.length && state.stepDone[next]) next++
        state.stepIdx = Math.min(next, exp.steps.length - 1)
        paintSteps()
        if (i === exp.steps.length - 1) { finish(true); W.toast('全部步骤已完成, 实验报告已更新', 'success', 3200) }
      }, 560)
    }
    function evalParamTask(key) {
      var pend = firstPending()
      if (!pend || pend.task.k !== 'param' || pend.task.key !== key) return
      var t = pend.task
      if (t.touched) { completeTask(pend); return }
      if (t.test && t.test(state.params[key], state.params)) completeTask(pend)
    }
    function evalSwitchTask() {
      var pend = firstPending()
      if (pend && pend.task.k === 'switch' && state.switchOn) completeTask(pend)
    }
    function recordDistinctOk(t) {
      if (state.rows.length < t.min) return false
      if (!t.distinct) return true
      var last = state.rows.slice(-t.min)
      for (var d = 0; d < t.distinct.length; d++) {
        var key = t.distinct[d], same = true
        for (var r = 1; r < last.length; r++) if (last[r][key] !== last[0][key]) { same = false; break }
        if (!same) return true
      }
      return false
    }
    function evalRecordTask() {
      var pend = firstPending()
      if (pend && pend.task.k === 'record' && recordDistinctOk(pend.task)) completeTask(pend)
    }
    // ---- 接线柱点选 ----
    function onPortClick(h, portId, cands) {
      var api = vp.getApi()
      var pend = firstPending()
      // 修复: 实验器材含「导线若干」时, 必须先把导线放上台面才能连线
      if (hasWireApp && !H.wire) {
        W.toast('先在「器材」面板把「导线若干」放上台面, 才能连线', 'error', 3000)
        pendPort = null
        if (api) api.setPortSel(null)
        return
      }
      if (!pend || pend.task.k !== 'connect') {
        W.toast('当前步骤不需要接线——按引导先完成其它操作', 'info', 2200)
        pendPort = null
        if (api) api.setPortSel(null)
        return
      }
      var t = pend.task
      // 同一器材多个接线柱在屏幕上重叠时: 选「待连且未连」的接线柱
      var list = (cands && cands.length) ? cands : [{ handle: h, portId: portId }]
      var best = null, bestScore = -1
      list.forEach(function (c) {
        var app2 = appOf(c.handle)
        if (!app2) return
        var id2 = app2 + '.' + c.portId
        var score = 0
        for (var i = 0; i < t.pairs.length; i++) {
          var pr = t.pairs[i]
          if (pr[0] !== id2 && pr[1] !== id2) continue
          score = pairConnected(pr) ? 1 : 2
          break
        }
        if (score > bestScore) { bestScore = score; best = { h: c.handle, id: id2, portId: c.portId } }
      })
      if (!best || bestScore <= 0) { W.toast('本步不需要连接这个接线柱', 'error'); return }
      var id = best.id
      if (!pendPort) {
        pendPort = id
        if (api) api.setPortSel(best.h, best.portId)
        vp.setInfo(pickInfoEl(best.h, '已选中接线柱——再单击另一个接线柱完成连接'))
        return
      }
      if (pendPort === id) { pendPort = null; if (api) api.setPortSel(null); return }
      var a = pendPort, b = id, hit = null
      for (var j = 0; j < t.pairs.length; j++) {
        var pr2 = t.pairs[j]
        if ((pr2[0] === a && pr2[1] === b) || (pr2[0] === b && pr2[1] === a)) { hit = pr2; break }
      }
      pendPort = null
      if (api) api.setPortSel(null)
      if (hit) {
        if (t.remove && !t._removed) { removeWirePairs(t.remove); t._removed = true; W.toast('已自动拆除电压表旧接线', 'info', 1800) }
        addWirePair(hit[0], hit[1])
        if (connectProgress(t) >= t.pairs.length) completeTask(pend)
        else { paintOps(); W.toast('已连接 ' + connectProgress(t) + '/' + t.pairs.length + ' 根', 'info', 1500) }
      } else {
        W.toast('这两点不应相连——按引导中的顺序连接', 'error')
        pendPort = b
        if (api) api.setPortSel(best.h, best.portId)
      }
    }
    function paintPorts() {
      var api = vp.getApi()
      if (!api) return
      var pend = firstPending()
      // 导线未上台面时不显示接线柱(避免「没有导线也能接线」)
      if (pend && pend.task.k === 'connect' && (!hasWireApp || H.wire)) {
        var apps = {}
        pend.task.pairs.forEach(function (pr) {
          apps[pr[0].split('.')[0]] = 1
          apps[pr[1].split('.')[0]] = 1
        })
        var hs = []
        for (var k in apps) if (H[k]) hs.push(H[k])
        api.showPorts(true, hs)
      } else {
        api.showPorts(false)
        pendPort = null
      }
    }
    // ---- 目标标记(3D 高亮 + 屏幕箭头 + HUD) ----
    function targetOfPend() {
      var pend = firstPending()
      if (!pend) return null
      var t = pend.task
      if (t.k === 'connect') {
        for (var i = 0; i < t.pairs.length; i++) {
          var pr = t.pairs[i]
          if (pairConnected(pr)) continue
          var hh = H[pr[0].split('.')[0]]
          if (hh) return { handle: hh, label: '点接线柱连线(' + connectProgress(t) + '/' + t.pairs.length + ')' }
        }
        return null
      }
      if (t.k === 'click' || t.k === 'switch') {
        var h2 = H[t.app]
        return h2 ? { handle: h2, label: '单击这里' } : null
      }
      if (t.k === 'mount') {
        var m = H[t.dst]
        return m ? { handle: m, label: '把「' + apparatusName(t.app) + '」拖到这里' } : null
      }
      if (t.k === 'pour') {
        var d = H[t.dst]
        return d ? { handle: d, label: '把「' + apparatusName(t.src) + '」拖到这里' } : null
      }
      return null
    }
    function clearHi() {
      hiSet.forEach(function (h) { try { h.setHighlight(false) } catch (e) { /* ignore */ } })
      hiSet = []
    }
    function paintMarker() {
      var tg = targetOfPend()
      clearHi()
      markerRec = tg
      if (!tg) {
        if (markerEl) markerEl.style.display = 'none'
        paintHud(null)
        return
      }
      try { tg.handle.setHighlight(true) } catch (e) { /* ignore */ }
      hiSet.push(tg.handle)
      if (markerEl) {
        markerEl.style.display = 'flex'
        markerEl.innerHTML = ''
        markerEl.appendChild(W.icon('chevron-down', 15))
        markerEl.appendChild(W.h('span', {}, tg.label))
      }
      paintHud(tg.label)
      if (!markerRAF) markerRAF = requestAnimationFrame(markerLoop)
    }
    function markerLoop() {
      markerRAF = 0
      if (!markerRec || !markerEl) return
      var api = vp.getApi()
      if (!api || !markerRec.handle.group.parent) { markerEl.style.display = 'none'; return }
      var p = markerRec.handle.group.position
      var def = markerRec.handle.def || {}
      var topY = ((def.size && def.size.h) || 8) * 0.1 + 0.55
      var s = api.project(p.x, p.y + topY, p.z)
      if (!s || !s.visible) markerEl.style.display = 'none'
      else {
        markerEl.style.display = 'flex'
        markerEl.style.left = Math.max(90, Math.min((vp.wrap.clientWidth || 320) - 90, s.x)) + 'px'
        markerEl.style.top = Math.max(34, s.y - 6) + 'px'
      }
      markerRAF = requestAnimationFrame(markerLoop)
    }
    function paintHud(taskLabel) {
      if (!hudEl) return
      hudEl.innerHTML = ''
      var st = exp.steps[state.stepIdx]
      if (!st) return
      hudEl.appendChild(W.h('span', { class: 'lab3d-hud-step' }, '第 ' + (state.stepIdx + 1) + '/' + exp.steps.length + ' 步'))
      hudEl.appendChild(W.h('span', { class: 'lab3d-hud-text' }, st.text))
      if (taskLabel) hudEl.appendChild(W.h('span', { class: 'lab3d-hud-task' }, '▶ ' + taskLabel))
    }
    /** 器材区: 本步必需但尚未放置的 chip 高亮 */
    function paintNeed() {
      var need = {}
      missingForStep().forEach(function (id) { need[id] = 1 })
      for (var app in chipEls) {
        var el = chipEls[app]
        if (el && el.classList) el.classList.toggle('need', !!need[app])
      }
    }
    function paintOps() {
      var list = activeList()
      var pend = firstPending()
      opItemEls.forEach(function (it) {
        var rec = list[it.ti]
        if (!rec || !it.el) return
        var done = rec.rt.done
        var pr = ''
        if (rec.task.k === 'connect' && !done) pr = ' (' + connectProgress(rec.task) + '/' + rec.task.pairs.length + ')'
        it.el.className = 'lab3d-task' + (done ? ' ok' : (pend && pend.idx === it.ti ? ' cur' : ''))
        it.el.textContent = (done ? '✓ ' : '○ ') + rec.task.label + pr
      })
      if (execBtn) {
        var left = list.filter(function (r) { return !r.rt.done }).length
        var missing = missingForStep()
        execBtn.disabled = !left || !!missing.length
        execBtn.innerHTML = ''
        execBtn.appendChild(W.icon('play', 13))
        execBtn.appendChild(document.createTextNode(left ? '一键执行本步(剩 ' + left + ' 项)' : '本步已完成 ✓'))
        shell.setPending(left)
      }
      paintMarker()
      paintPorts()
      paintNeed()
    }
    // ---- 一键执行(无障碍/懒人通道, 与亲手操作等价) ----
    function execStep() {
      var missing = missingForStep()
      if (missing.length) { W.toast('先放置本步所需器材: ' + missing.map(apparatusName).join('、'), 'error'); return }
      var list = activeList()
      var i = 0
      function next() {
        while (i < list.length && list[i].rt.done) i++
        if (i >= list.length) return
        execTask(list[i], function () { i++; setTimeout(next, 280) })
      }
      next()
    }
    function execTask(rec, cb) {
      var t = rec.task
      if (t.k === 'connect') {
        if (t.remove && !t._removed) { removeWirePairs(t.remove); t._removed = true }
        t.pairs.forEach(function (pr) { addWirePair(pr[0], pr[1]) })
        completeTask(rec); if (cb) cb()
      } else if (t.k === 'switch') {
        state.switchOn = true
        applyDrive(); paintReadouts()
        completeTask(rec); if (cb) cb()
      } else if (t.k === 'click') {
        var n = t.count || 1
        for (var j = 0; j < n; j++) if (t.fx) { try { t.fx(oc, j) } catch (e) { /* ignore */ } }
        rec.rt.done = true; rec.rt.hits = n
        afterTaskDone(t.label); if (cb) cb()
      } else if (t.k === 'pour') {
        var sh = H[t.src], dh = H[t.dst]
        if (sh && dh) runTaskPour(rec, sh, dh, cb)
        else { completeTask(rec); if (cb) cb() }
      } else if (t.k === 'mount') {
        var ms = H[t.app], mm = H[t.dst]
        if (ms && mm) mountSlide(ms, mm)
        completeTask(rec); if (cb) cb()
      } else if (t.k === 'param') {
        var pdef = null
        exp.sim.params.forEach(function (q) { if (q.id === t.key) pdef = q })
        var v = typeof t.to === 'function' ? t.to(oc) : t.to
        if (pdef && v != null) {
          v = Math.max(pdef.min, Math.min(pdef.max, v))
          v = Math.round(v / pdef.step) * pdef.step
          state.params[t.key] = v
          if (SLIDERS[t.key]) { SLIDERS[t.key].input.value = String(v); SLIDERS[t.key].out.textContent = String(v) }
          applyDrive(); paintReadouts()
        }
        completeTask(rec); if (cb) cb()
      } else if (t.k === 'record') {
        ensureRecord(t)
        completeTask(rec); if (cb) cb()
      } else {
        if (t.fx) { try { t.fx(oc) } catch (e) { /* ignore */ } }
        completeTask(rec); if (cb) cb()
      }
    }
    function varyDistinct(t) {
      var key = t.distinct[state.rows.length % t.distinct.length]
      var pdef = null
      exp.sim.params.forEach(function (q) { if (q.id === key) pdef = q })
      if (!pdef) return
      var stepN = Math.max(1, Math.round((pdef.max - pdef.min) / pdef.step / 3))
      var v2 = state.params[key] + pdef.step * stepN
      if (v2 > pdef.max + 1e-9) v2 = pdef.min + pdef.step
      state.params[key] = Math.round(v2 / pdef.step) * pdef.step
      if (SLIDERS[key]) { SLIDERS[key].input.value = String(state.params[key]); SLIDERS[key].out.textContent = String(state.params[key]) }
      applyDrive(); paintReadouts()
    }
    function ensureRecord(t) {
      var guard = 0
      while (guard++ < 12) {
        if (recordDistinctOk(t)) break
        if (t.distinct && state.rows.length >= 1) varyDistinct(t)
        recordRow(true)
      }
    }
    function runTaskPour(rec, srcH, dstH, done) {
      var api = vp.getApi()
      if (!api || !srcH || !dstH || !srcH.group.parent || !dstH.group.parent || pourBusy) {
        completeTask(rec)
        if (done) done()
        return
      }
      pourBusy = true
      var sc = liquidHex(srcH) || '#9fd4ff'
      var dstName = (dstH.def && dstH.def.name) || '容器'
      vp.setInfo(pickInfoEl(srcH, '正在把液体倒入 ' + dstName + '…'))
      pourAbort = animatePourTo(api, srcH, dstH, {
        color: sc,
        home: srcH.__dragFrom || null,
        onStream: function (d) {
          var dr = liquidRatio(d), dc = liquidHex(d)
          var nc = dr > 0.03 ? mixHex(dc, sc, 0.45) : sc
          d.setLiquid(nc, Math.min(0.85, Math.max(0.2, dr + 0.14)))
          api.splashing(d, 8)
        },
      }, function () {
        pourAbort = null
        pourBusy = false
        completeTask(rec)
        if (done) done()
      })
    }
    /** 落点附近的倾倒目标容器(本步目标容器优先; 避免被上方漏斗等非容器件截胡) */
    function pourTargetFor(srcH, preferApp) {
      var api = vp.getApi()
      if (!api || !srcH) return null
      var pos = srcH.group.position
      var best = null, bestScore = 1e9
      api.equipment().forEach(function (o) {
        if (o === srcH || !o.group.visible || !isContainerH(o)) return
        var dx = o.group.position.x - pos.x, dz = o.group.position.z - pos.z
        var d = Math.sqrt(dx * dx + dz * dz)
        if (d >= handleRadius(srcH) + handleRadius(o) + 0.8) return
        var score = d - (preferApp && H[preferApp] === o ? 0.35 : 0)
        if (score < bestScore) { bestScore = score; best = o }
      })
      return best
    }
    function skipStep() {
      if (state.stepIdx >= exp.steps.length - 1) return
      if (!state.stepDone[state.stepIdx]) state.stepDone[state.stepIdx] = 'skipped'
      state.stepIdx++
      paintSteps()
    }
    function resetAll() {
      if (pourAbort) { try { pourAbort() } catch (e) { /* ignore */ } pourAbort = null }
      pourBusy = false
      resetBioProps()
      state.stepDone = exp.steps.map(function () { return '' })
      state.stepWrongCount = exp.steps.map(function () { return 0 })
      state.stepIdx = 0; state.placed = {}; state.switchOn = false
      state.wires = []
      state.rows = []
      state.finished = false
      // 参数回默认值并同步滑块 UI
      exp.sim.params.forEach(function (p) {
        state.params[p.id] = p.def
        if (SLIDERS[p.id]) {
          SLIDERS[p.id].input.value = String(p.def)
          SLIDERS[p.id].out.textContent = String(p.def)
        }
      })
      taskRT.forEach(function (arr) { arr.forEach(function (r) { r.done = false; r.hits = 0 }) })
      OPS.forEach(function (op) { if (op && op.tasks) op.tasks.forEach(function (t) { t._removed = false }) })
      pendPort = null
      var api = vp.getApi()
      if (api) { try { api.resetView() } catch (e) { /* ignore */ } }
      paintApparatus(); paintSteps(); syncHandles()
      paintReadouts(); paintTable()
      finish(true, true) // 静默刷新报告为初始状态(不重复记录实验运行)
      W.toast('实验已重置为初始状态', 'success', 2400)
    }
    // 视口内「重置实验台」按钮 ↔ 面板「重置实验」按钮共用
    vp.setBenchReset(resetAll)

    function syncHandles() {
      if (!scene) return
      scene.items.forEach(function (it) {
        var on = !!state.placed[it.app]
        var h = H[it.app]
        if (on && !h) {
          h = vp.getApi() ? vp.getApi().addEquipment(it.eq, {
            position: it.at, rotation: it.rot || {}, liquid: it.liquid || null,
          }) : null
          if (h) {
            // 器材名改用本实验的器材名(避免多只试剂瓶/试管都显示「试剂瓶(500mL)」而无法区分)
            var nm = apparatusName(it.app)
            if (nm && nm !== it.app && h.def && h.def.name !== nm) h.def = Object.assign({}, h.def, { name: nm })
            if (isSlideH(h)) { h.__name = nm; h.setSpecimen(null); h.setCovered(false) }
            H[it.app] = h
            h.setHighlight(true)
            setTimeout(function () { try { h.setHighlight(false) } catch (e) { /* ignore */ } }, 1600)
          }
        } else if (!on && h) {
          if (h.__mounted) h.__mounted.__slide = null
          if (h.__slide) h.__slide.__mounted = null
          try { h.dispose() } catch (e) { /* ignore */ }
          delete H[it.app]
        }
      })
      rebuildWires()
      applyDrive()
      paintOps() // 器材上台后刷新引导标记/接线柱(放置动作发生在 paintSteps 之后)
    }

    function findPort(ref) {
      var parts = ref.split('.')
      var h = H[parts[0]]
      if (!h) return null
      var ps = h.getPorts()
      for (var i = 0; i < ps.length; i++) if (ps[i].id === parts[1]) return ps[i]
      return null
    }

    function rebuildWires() {
      var api = vp.getApi()
      if (!api || !scene) return
      api.clearWires()
      state.wires.forEach(function (pair) {
        var a = findPort(pair[0]), b = findPort(pair[1])
        if (a && b) api.connectWire(a, b)
      })
    }

    // ---------- 视觉驱动 ----------
    function calc() {
      var fn = CALC[exp.id]
      try { return fn ? fn(state.params) : {} } catch (e) { return {} }
    }

    function applyDrive() {
      var api = vp.getApi()
      if (!api || !scene) return
      var c = calc()
      var p = state.params
      switch (exp.id) {
        case 'lab-phy-06':
          driveSeries(api, H, p, c)
          break
        case 'lab-phy-07':
          driveParallel(api, H, p, c)
          break
        case 'lab-phy-08':
          driveElectromagnet(api, H, p, c)
          break
        case 'lab-phy-09':
          driveLens(api, H, p, c)
          break
        case 'lab-phy-10':
          driveLever(api, H, p, c)
          break
        case 'lab-chem-05':
          driveCO2(api, H, p, c)
          break
        case 'lab-chem-06':
          driveNeutral(api, H, p, c)
          break
        case 'lab-chem-07':
          driveMetal(api, H, p, c)
          break
        case 'lab-chem-08':
          driveNaOHCO2(api, H, p, c)
          break
        case 'lab-chem-09':
          driveConservation(api, H, p, c)
          break
        case 'lab-bio-04':
          driveMicro(api, H, p, c)
          break
        default:
          break
      }
    }

    function driveSeries(api, H, p, c) {
      var comps = [
        { id: 'cell', type: 'source', voltage: p.U },
        { id: 'switch', type: 'switch', closed: state.switchOn },
        { id: 'r1', type: 'resistor', resistance: p.R1 },
        { id: 'r2', type: 'resistor', resistance: p.R2 },
        { id: 'ammeter', type: 'ammeter' },
        { id: 'voltmeter', type: 'voltmeter' },
      ]
      // 按学生亲手接出的导线求解: 没接完/开关断开 → 无读数
      var r = api.solveCircuit(comps, solverWires())
      var I = r.ok ? r.I : 0
      if (H.ammeter) H.ammeter.setNeedle(I / 0.6)
      if (H.voltmeter) H.voltmeter.setNeedle(Math.max(r.voltages.r1 || 0, r.voltages.r2 || 0) / 3)
      if (H.switch) H.switch.setNeedle(state.switchOn ? 1 : 0)
    }

    function driveParallel(api, H, p, c) {
      var comps = [
        { id: 'cell', type: 'source', voltage: p.U },
        { id: 'switch', type: 'switch', closed: state.switchOn },
        { id: 'r1', type: 'resistor', resistance: p.R1 },
        { id: 'r2', type: 'resistor', resistance: p.R2 },
        { id: 'ammeter', type: 'ammeter' },
        { id: 'voltmeter', type: 'voltmeter' },
      ]
      var r = api.solveCircuit(comps, solverWires())
      if (H.ammeter) H.ammeter.setNeedle((r.ok ? r.I : 0) / 3)
      if (H.voltmeter) H.voltmeter.setNeedle((r.voltages.r1 || 0) / 3)
      if (H.switch) H.switch.setNeedle(state.switchOn ? 1 : 0)
    }

    function driveElectromagnet(api, H, p, c) {
      var comps = [
        { id: 'cell', type: 'source', voltage: p.U },
        { id: 'switch', type: 'switch', closed: state.switchOn },
        { id: 'rheostat', type: 'rheostat', resistance: p.Rp },
        { id: 'ammeter', type: 'ammeter' },
        { id: 'electromagnet', type: 'motor', resistance: 6 },
      ]
      var r = api.solveCircuit(comps, solverWires())
      var I = r.ok ? r.I : 0
      if (H.ammeter) H.ammeter.setNeedle(I / 3)
      if (H.switch) H.switch.setNeedle(state.switchOn ? 1 : 0)
      if (H.rheostat) H.rheostat.setNeedle((p.Rp - 10) / 10)
      var n = state.switchOn && r.ok ? Math.min(24, Math.round((I * p.N * (p.core ? 1 : 0.15)) / 55)) : 0
      spawnPins(api, H.electromagnet, n)
    }

    function spawnPins(api, handle, n) {
      var THREE = api.three
      extraPins.forEach(function (m) { api.scene.remove(m); m.geometry.dispose() })
      extraPins = []
      if (!handle || !n) return
      var mat = extraMats[0] || new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.7, roughness: 0.3 })
      if (!extraMats.length) extraMats.push(mat)
      var base = handle.group.position
      for (var i = 0; i < n; i++) {
        var g = new THREE.CylinderGeometry(0.028, 0.028, 0.2, 6)
        var m = new THREE.Mesh(g, mat)
        m.position.set(base.x + ((i % 5) - 2) * 0.13, base.y + 0.1 + Math.floor(i / 5) * 0.04, base.z + 0.38)
        m.rotation.z = (Math.random() - 0.5) * 0.5
        api.scene.add(m)
        extraPins.push(m)
      }
    }

    function driveLens(api, H, p, c) {
      api.clearPaths()
      if (H.candle) H.candle.group.position.x = -p.u * 0.1
      var v = c.v
      if (H.screen) H.screen.group.position.x = isFinite(v) && v > 0 ? Math.min(6, v * 0.1) : 6
      if (H.candle) H.candle.setFlame(true, 0.9)
      var h = 2.2
      var ox = -p.u * 0.1
      var f = 1 // 焦距 10cm → 1 个场景单位
      var ix = isFinite(v) ? Math.abs(v) * 0.1 : 6
      var imgY = isFinite(v) ? -(Math.abs(v) / p.u) * h : -h
      // 三条特殊光线: ① 平行主轴 → 过远焦点 ② 过光心直线 ③ 过近焦点 → 折射后平行主轴(修复: 原第三条与第一条重复)
      var fy = (h * f) / (ox + f) // 过近焦点光线到达透镜面的高度
      var pts1 = [[ox, h, 0], [0, h, 0], [ix, imgY, 0]]
      var pts2 = [[ox, h, 0], [0, 0, 0], [ix, imgY, 0]]
      var pts3 = [[ox, h, 0], [0, fy, 0], [ix, fy, 0]]
      api.drawPath(pts1, 0xe0453a)
      api.drawPath(pts2, 0x2f6fd1)
      api.drawPath(pts3, 0x2f8f46)
      if (!c.real && isFinite(v)) {
        api.drawPath([[0, h, 0], [-ix, imgY, 0]], 0x999999, { opacity: 0.6 })
      }
    }

    function driveLever(api, H, p, c) {
      if (!H.lever) return
      var tilt = Math.max(-0.28, Math.min(0.28, ((p.F1 * p.L1) - (c.F2 * p.L2)) / 220))
      H.lever.group.rotation.z = tilt
      if (H.hook) H.hook.group.position.x = -p.L1 * 0.1
      if (H.spring) H.spring.group.position.x = p.L2 * 0.1
    }

    function driveCO2(api, H, p, c) {
      if (H.flask) {
        if (p.hcl > 0.1) api.bubbles(H.flask, p.hcl * 1.6)
        else api.killFxOf(H.flask, 'bubbles')
      }
      if (H.limewater) {
        var k = clamp01(p.co2 / 5)
        api.colorTween(H.limewater, k > 0.35 ? '#efece0' : '#f4f9ff', reduced ? 0 : 900)
        if (k > 0.35) api.precipitate(H.limewater, '#f7f7f2', k)
      }
      if (H.match) H.match.setFlame(p.flame > 0, p.flame, p.flame > 1 ? '#74c9ff' : '#ffb050')
    }

    function driveNeutral(api, H, p, c) {
      if (!H.beaker) return
      var left = Math.max(0, p.naoh - p.hcl)
      var red = left > 0.05
      api.colorTween(H.beaker, red ? '#e0457b' : '#f2f8f4', reduced ? 0 : 800)
      H.beaker.setLiquid(null, 0.35 + (p.naoh + p.hcl) * 0.04)
      if (p.stir) api.bubbles(H.beaker, 0.8)
      else api.killFxOf(H.beaker, 'bubbles')
    }

    function driveMetal(api, H, p, c) {
      var pair = Math.round(p.pair)
      var react = pair === 1 || pair === 2 || pair === 4
      if (H.tube1) api.colorTween(H.tube1, pair === 1 ? '#a9c9a4' : '#1d6fd8', reduced ? 0 : 800)
      if (H.tube2) api.colorTween(H.tube2, pair === 2 ? '#2f7fd1' : '#f0f0f0', reduced ? 0 : 800)
      if (H.tube3) api.colorTween(H.tube3, pair === 3 ? '#f0f0f0' : '#a9c9a4', reduced ? 0 : 800)
      if (react && H.tube1) api.precipitate(H.tube1, pair === 1 ? '#b87333' : '#e5e7eb', 0.5)
      if (pair === 2 && H.tube2) api.precipitate(H.tube2, '#e5e7eb', 0.6)
    }

    function driveNaOHCO2(api, H, p, c) {
      if (!H.flask) return
      if (p.co2 > 0.1) api.bubbles(H.flask, p.co2 * 1.2)
      else api.killFxOf(H.flask, 'bubbles')
      var red = p.naoh > 0.1
      api.colorTween(H.flask, red ? '#e0457b' : '#f2f8f4', reduced ? 0 : 800)
      if (p.hcl > 0.2 && p.co2 > 0.2) api.bubbles(H.flask, 2.2)
    }

    function driveConservation(api, H, p, c) {
      if (H.lamp) H.lamp.setFlame(p.heat > 0, p.heat, p.heat > 1 ? '#74c9ff' : '#ffb050')
      if (H.flask) {
        if (p.heat > 0) {
          H.flask.setFlame(true, p.heat)
          api.smoke(H.flask, { color: '#f3f0e8' })
        } else {
          H.flask.setFlame(false)
          api.killFx('smoke')
        }
      }
      if (H.balance) H.balance.setNeedle(p.heat > 0 ? 0 : 0)
    }

    function driveMicro(api, H, p, c) {
      if (H.microscope && H.microscope.parts.micro) H.microscope.parts.micro.setObjective(p.objective | 0)
      if (H.dish) {
        var k = Math.min(2, Math.max(0.5, (p.objective + 1) * 0.8))
        H.dish.group.scale.set(k, 1, k)
        if (H.dish.parts.liquid) api.precipitate(H.dish, p.objective > 0 ? '#7c4a2d' : '#c9b79c', p.objective > 0 ? 0.8 : 0.4)
      }
    }

    // ---------- ① 器材区 ----------
    var sec1 = W.h('section', { class: 'card', 'aria-label': '器材区' })
    sec1.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px' } }, W.icon('layers', 16), '① 器材 · 勾选放置到 3D 台面'))
    var targetList = exp.apparatus.filter(function (a) {
      return exp.steps.some(function (s) { return (s.require || []).indexOf(a.id) >= 0 })
    })
    sec1.appendChild(W.h('p', { class: 'muted small' }, '目标器材 ' + targetList.length + ' 件: ' + targetList.map(function (a) { return a.name }).join(' · ')))
    var benchBox = W.h('div', { class: 'lab-bench', role: 'list', 'aria-label': '已放置器材' })
    var poolBox = W.h('div', { class: 'lab-pool', role: 'list', 'aria-label': '器材池' })
    function paintApparatus() {
      benchBox.innerHTML = ''
      poolBox.innerHTML = ''
      chipEls = {}
      var n = 0
      exp.apparatus.forEach(function (a) {
        var on = !!state.placed[a.id]
        if (on) n++
        var el = W.h('button', {
          class: 'lab-app ' + (on ? 'on' : ''), type: 'button', role: 'listitem', 'aria-pressed': on ? 'true' : 'false',
          title: on ? '收回该器材' : '放上台面',
          onclick: function () {
            state.placed[a.id] = !state.placed[a.id]
            paintApparatus(); paintSteps(); syncHandles()
          },
        }, W.icon(on ? 'check-circle' : 'plus', 14), a.name)
        chipEls[a.id] = el
        ;(on ? benchBox : poolBox).appendChild(el)
      })
      if (!n) benchBox.appendChild(W.h('span', { class: 'muted small' }, '尚未放置: 从下方器材池点选器材放上台面'))
      if (n === exp.apparatus.length) benchBox.appendChild(W.h('span', { class: 'small', style: { color: 'var(--success)' } }, '器材已备齐'))
      paintNeed()
    }
    sec1.appendChild(W.h('div', { class: 'field-label' }, '台面(已放置)'))
    sec1.appendChild(benchBox)
    sec1.appendChild(W.h('div', { class: 'field-label', style: { marginTop: '8px' } }, '器材池'))
    sec1.appendChild(poolBox)
    right.appendChild(sec1)

    // ---------- ② 步骤(任务清单 + 详细引导) ----------
    var sec2 = W.h('section', { class: 'card mt-2', 'aria-label': '操作区' })
    var guideBtn = W.h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: function () { guideOn = !guideOn; paintSteps() } },
      W.icon('lightbulb', 13), '详细引导: 开')
    sec2.appendChild(W.h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
      W.h('h2', { class: 'section-title', style: { fontSize: '16px', margin: '0' } }, W.icon('clipboard-list', 16), '② 分步操作(按任务清单动手)'),
      guideBtn))
    sec2.appendChild(W.h('p', { class: 'muted small', style: { marginTop: '4px' } },
      '在 3D 台面上亲手完成每步任务(点接线柱连线、单击器材、拖动倾倒、调滑块、记录数据); 卡住时可用「一键执行本步」'))
    var stepListBox = W.h('div', { class: 'lab-steps' })
    sec2.appendChild(stepListBox)
    sec2.appendChild(W.h('div', { class: 'row-wrap mt-2' },
      W.h('button', { class: 'btn btn-outline btn-sm', onclick: function () { if (state.stepIdx > 0) { state.stepIdx--; paintSteps() } } }, W.icon('arrow-left', 13), '上一步'),
      W.h('button', { class: 'btn btn-outline btn-sm', onclick: resetAll }, W.icon('history', 13), '重置实验'),
      W.h('button', { class: 'btn btn-primary btn-sm', onclick: function () { finish(false) } }, W.icon('check', 13), '生成报告')))
    right.appendChild(sec2)

    function paintSteps() {
      stepListBox.innerHTML = ''
      opItemEls = []
      execBtn = null
      exp.steps.forEach(function (st, i) {
        var mark = state.stepDone[i]
        stepListBox.appendChild(W.h('div', {
          class: 'lab-step' + (i === state.stepIdx ? ' cur' : '') + (mark === 'ok' ? ' ok' : mark === 'wrong' ? ' bad' : mark === 'skipped' ? ' skip' : ''),
          role: 'listitem',
        },
          W.h('span', { class: 'lab-step-no' }, mark === 'ok' ? '✓' : mark === 'wrong' ? '×' : String(i + 1)),
          W.h('div', { class: 'flex-1' },
            W.h('div', { class: 'lab-step-text' }, st.text),
            i !== state.stepIdx && st.guide ? W.h('div', { class: 'muted small', style: { marginTop: '3px' } }, '引导: ' + st.guide) : null,
            i === state.stepIdx ? renderAction(st, i) : null)))
      })
      paintOps()
      // 开关类任务: 进入该步时若开关已闭合则直接判定完成
      setTimeout(evalSwitchTask, 0)
    }

    var WRONG_LABELS = {
      'ammeter-parallel': '把电流表并联在被测元件两端', 'voltmeter-series': '把电压表串联进电路',
      'rheostat-min': '滑片放在最小阻值处就闭合开关', 'switch-closed-wire': '连接电路时闭合开关',
      'parallel-node': '把两电阻首尾顺次连接(串成了串联)', 'series-node': '把两电阻并排接在同两点(并成了并联)',
      'no-rheostat': '不用滑动变阻器直接闭合开关', 'coil-too-few': '只改变电流不控制匝数',
      'lens-close': '蜡烛移到焦点以内还找实像', 'screen-miss': '光屏不移动就断定不成像',
      'height-mismatch': '蜡烛、透镜、光屏中心不调共轴', 'one-group': '只测一组数据就下结论',
      'skip-check': '不检查装置气密性就装药品', 'funnel-above': '长颈漏斗下端在液面以上(未液封)',
      'use-h2so4': '用稀硫酸代替稀盐酸制 CO₂', 'lever-unbalanced': '没调平衡螺母就直接挂钩码', 'lever-move-nut': '实验中移动平衡螺母',
      'co2-collect-down': '用向下排空气法收集二氧化碳', 'co2-limewater-first': '先通入石灰水再收集气体',
      'phenol-acid': '向酸中滴加酚酞判断中和', 'no-stir': '中和时不搅拌', 'excess-hcl': '一次倒入大量稀盐酸',
      'metal-dirty': '金属表面不打磨直接插入溶液', 'tube-mix': '把三种溶液倒入同一支试管',
      'naoh-open': '氢氧化钠溶液敞口久置后直接使用', 'co2-no-check': '不检验气体是否为 CO₂ 就下结论',
      'balance-open': '反应容器敞口放在天平上称量', 'phosphorus-too-much': '白磷取用过多导致瓶内压强过大',
      'objective-first': '直接用高倍镜找物像', 'coarse-high': '高倍镜下使用粗准焦螺旋',
      'drop-cover': '盖玻片水平直接按下(产生气泡)',
    }

    function renderAction(st, idx) {
      var box = W.h('div', { class: 'lab-action-box' })
      var op = stepOp(idx)
      var missing = (st.require || []).filter(function (id) { return !state.placed[id] })
      if ((st.require || []).length) {
        box.appendChild(W.h('div', { class: 'small', style: { color: missing.length ? 'var(--warning)' : 'var(--success)', fontWeight: '600', margin: '6px 0' } },
          missing.length ? '还需放置(在①器材区点击): ' + missing.map(apparatusName).join(' · ') : '本步器材已备齐 ✓'))
      }
      // 详细引导: 逐条做法 + 原理
      if (guideOn && op && op.how && op.how.length) {
        var howBox = W.h('div', { class: 'lab3d-how' })
        op.how.forEach(function (s) { howBox.appendChild(W.h('div', { class: 'lab3d-how-line' }, s)) })
        box.appendChild(W.h('div', { class: 'lab3d-guide' },
          W.h('div', { class: 'lab3d-guide-head' }, W.icon('lightbulb', 14), ' 详细引导(照着做)'),
          howBox,
          op.why ? W.h('div', { class: 'lab3d-why' }, W.h('b', {}, '为什么: '), op.why) : null))
      } else if (st.guide) {
        box.appendChild(W.h('p', { class: 'muted small', style: { marginTop: '4px' } }, '引导: ' + st.guide))
      }
      if (guideBtn) {
        guideBtn.innerHTML = ''
        guideBtn.appendChild(W.icon('lightbulb', 13))
        guideBtn.appendChild(document.createTextNode(guideOn ? '详细引导: 开' : '详细引导: 关'))
      }
      if (!op || !op.tasks.length) {
        // 兜底: 无任务配置的步骤直接标记完成
        box.appendChild(W.h('button', {
          class: 'btn btn-primary btn-sm', type: 'button',
          onclick: function () { state.stepDone[idx] = 'ok'; paintSteps(); W.toast('第 ' + (idx + 1) + ' 步完成', 'success') },
        }, W.icon('check', 13), '完成本步'))
        return box
      }
      // 任务清单(实时状态)
      box.appendChild(W.h('div', { class: 'field-label', style: { marginTop: '8px' } }, '本步任务清单'))
      var listEl = W.h('div', { class: 'lab3d-tasks', role: 'list', 'aria-label': '本步任务清单' })
      op.tasks.forEach(function (t, ti) {
        var el = W.h('div', { class: 'lab3d-task', role: 'listitem' }, t.label || '')
        opItemEls.push({ el: el, ti: ti })
        listEl.appendChild(el)
      })
      box.appendChild(listEl)
      var row = W.h('div', { class: 'row-wrap', style: { marginTop: '8px' } })
      execBtn = W.h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: execStep })
      row.appendChild(execBtn)
      row.appendChild(W.h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: skipStep }, '跳过本步'))
      box.appendChild(row)
      // 易错操作辨析(可展开)
      var wrongKeys = Object.keys(st.wrongs || {})
      if (wrongKeys.length) {
        box.appendChild(W.h('button', {
          class: 'btn btn-outline btn-sm', type: 'button',
          style: { marginTop: '6px' },
          onclick: function () { wrongsOpen = !wrongsOpen; paintSteps() },
        }, W.icon('alert', 13), wrongsOpen ? '收起易错操作辨析' : '易错操作辨析(点错会怎样?)'))
        if (wrongsOpen) {
          var wRow = W.h('div', { class: 'row-wrap', style: { marginTop: '6px' } })
          wrongKeys.forEach(function (k) {
            wRow.appendChild(W.h('button', {
              class: 'btn btn-outline btn-sm lab3d-wrong-btn', type: 'button',
              onclick: function () { doWrong(st, idx, k) },
            }, WRONG_LABELS[k] || k))
          })
          box.appendChild(wRow)
        }
      }
      return box
    }

    /** 易错操作: 弹讲解 + 计错题本 */
    function doWrong(st, idx, key) {
      var wrong = st.wrongs[key]
      if (!wrong) return
      state.stepWrongCount[idx]++
      if (state.stepDone[idx] !== 'ok') state.stepDone[idx] = 'wrong'
      var kpNames = (wrong.errKpIds || []).map(function (uid) { var t = kpTitle(uid); return t ? '《' + t + '》' : '' }).filter(Boolean).join('、')
      W.modal({
        title: '操作错误 · 已记入错题本', wide: true, okText: '我知道了',
        content: W.h('div', { class: 'col', style: { gap: '10px' } },
          W.h('div', {}, W.h('b', { style: { color: 'var(--danger)' } }, '错因: '), W.h('span', {}, wrong.why)),
          W.h('div', {}, W.h('b', { style: { color: 'var(--success)' } }, '正确做法: '), W.h('span', {}, wrong.fix)),
          kpNames ? W.h('div', { class: 'small muted' }, '关联易错点: ' + kpNames) : null),
        onOk: function () { paintSteps() }, onClose: function () { paintSteps() },
      })
      W.addWrongQuestion({
        subject: exp.subject, topic: exp.title, qType: '实验操作',
        stem: '【实验操作·' + exp.title + '】' + st.text,
        answer: wrong.fix, analysis: '错因: ' + wrong.why + (kpNames ? ' | 关联: ' + kpNames : ''),
        userAnswer: '错误操作: ' + (WRONG_LABELS[key] || key), errTag: '实验操作',
      })
    }

    // ---------- ③ 操作与现象 ----------
    var sec3 = W.h('section', { class: 'card mt-2', 'aria-label': '操作与现象区' })
    sec3.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px' } }, W.icon('eye', 16), '③ 操作与现象'))
    var readout = W.h('div', { class: 'lab-readout', 'aria-live': 'polite' })
    var paramBox = W.h('div', {})
    sec3.appendChild(readout)
    sec3.appendChild(paramBox)
    var btnRow = W.h('div', { class: 'row-wrap mt-2' })
    sec3.appendChild(btnRow)
    sec3.appendChild(W.h('p', { class: 'muted small', style: { marginTop: '8px' } }, exp.sim.formula))

    exp.sim.params.forEach(function (p) {
      var out = W.h('output', { class: 'lab-param-val', 'aria-live': 'polite' }, String(p.def))
      var slider = W.h('input', {
        type: 'range', min: String(p.min), max: String(p.max), step: String(p.step), value: String(p.def),
        'aria-label': p.label + '(' + (p.unit || '') + ')',
      })
      SLIDERS[p.id] = { input: slider, out: out }
      slider.addEventListener('input', function () {
        state.params[p.id] = Number(slider.value)
        out.textContent = slider.value
        applyDrive(); paintReadouts()
        evalParamTask(p.id)
      })
      paramBox.appendChild(W.h('div', { class: 'lab-param' },
        W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
          W.h('label', { class: 'small', for: slider.id = ('l3p-' + p.id) }, W.h('b', {}, p.label)), out),
        slider,
        p.unit && p.unit.length > 2 ? W.h('p', { class: 'muted', style: { fontSize: '11.5px', margin: '2px 0 0' } }, p.unit) : null))
    })

    // 实验专属操作按钮
    var ACTIONS = {
      'lab-phy-06': [{ label: '闭合开关', icon: 'play', act: function () { state.switchOn = !state.switchOn; applyDrive(); paintReadouts() } }],
      'lab-phy-07': [{ label: '闭合开关', icon: 'play', act: function () { state.switchOn = !state.switchOn; applyDrive(); paintReadouts() } }],
      'lab-phy-08': [{ label: '闭合开关', icon: 'play', act: function () { state.switchOn = !state.switchOn; applyDrive(); paintReadouts() } }],
      'lab-chem-05': [
        { label: '加入稀盐酸', icon: 'dropper', act: function () { state.params.hcl = Math.min(5, state.params.hcl + 1); applyDrive(); paintReadouts() } },
        { label: '通入澄清石灰水', icon: 'flask', act: function () { state.params.co2 = Math.min(5, state.params.co2 + 1); applyDrive(); paintReadouts() } },
      ],
      'lab-chem-06': [
        { label: '滴加酚酞', icon: 'dropper', act: function () { state.params.phenol = 1; applyDrive(); paintReadouts() } },
        { label: '逐滴加稀盐酸', icon: 'dropper', act: function () { state.params.hcl = Math.min(6, state.params.hcl + 1); applyDrive(); paintReadouts() } },
        { label: '搅拌', icon: 'refresh', act: function () { state.params.stir = state.params.stir ? 0 : 1; applyDrive(); paintReadouts() } },
      ],
      'lab-chem-07': [{ label: '换一组金属与盐溶液', icon: 'refresh', act: function () { state.params.pair = (state.params.pair % 4) + 1; applyDrive(); paintReadouts() } }],
      'lab-chem-08': [
        { label: '滴加酚酞', icon: 'dropper', act: function () { state.params.phenol = 1; applyDrive(); paintReadouts() } },
        { label: '通入 CO₂', icon: 'flask', act: function () { state.params.co2 = Math.min(5, state.params.co2 + 1); applyDrive(); paintReadouts() } },
        { label: '加稀盐酸验证', icon: 'dropper', act: function () { state.params.hcl = Math.min(5, state.params.hcl + 1); applyDrive(); paintReadouts() } },
      ],
      'lab-chem-09': [{ label: '点燃酒精灯', icon: 'flame', act: function () { state.params.heat = state.params.heat ? 0 : 2; applyDrive(); paintReadouts() } }],
      'lab-bio-04': [{ label: '换高倍镜', icon: 'eye', act: function () { state.params.objective = (state.params.objective + 1) % 3; applyDrive(); paintReadouts() } }],
      'lab-phy-09': [],
      'lab-phy-10': [],
    }
    ;(ACTIONS[exp.id] || []).forEach(function (a) {
      btnRow.appendChild(W.ui.btn(a.label, { variant: 'outline', size: 'sm', icon: a.icon, onClick: function () {
        a.act()
        // 专属按钮与任务清单联动(如「闭合开关」满足 switch 任务、加酸满足 param 任务)
        exp.sim.params.forEach(function (p) { evalParamTask(p.id) })
        evalSwitchTask()
      } }))
    })
    if (!btnRow.childElementCount) btnRow.appendChild(W.h('span', { class: 'muted small' }, '本实验通过上方滑块直接调节参数'))

    function paintReadouts() {
      var c = calc()
      readout.innerHTML = ''
      var i = 0
      for (var k in c) {
        if (i++ >= 5) break
        var v = c[k]
        readout.appendChild(W.h('span', { class: 'lab-read-chip' }, k + ' = ' + (typeof v === 'number' ? fmtNum(v) : String(v))))
      }
    }
    right.appendChild(sec3)

    // ---------- ④ 数据记录 ----------
    var sec4 = W.h('section', { class: 'card mt-2', 'aria-label': '数据区' })
    sec4.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px' } }, W.icon('bar-chart', 16), '④ 数据记录'))
    var tableBox = W.h('div', { class: 'lab-table-wrap' })
    var dataNote = W.h('p', { class: 'muted small' })
    sec4.appendChild(tableBox)
    sec4.appendChild(dataNote)
    sec4.appendChild(W.h('div', { class: 'row-wrap mt-1' },
      W.h('button', { class: 'btn btn-primary btn-sm', onclick: function () { recordRow() } }, W.icon('plus', 13), '记录一组'),
      W.h('button', { class: 'btn btn-outline btn-sm', onclick: function () { exportCsv() } }, W.icon('download', 13), '导出 CSV'),
    ))
    right.appendChild(sec4)

    function recordRow(silent) {
      var c = calc()
      var row = {}
      exp.dataCols.forEach(function (col) {
        row[col.key] = col.key in state.params ? state.params[col.key] : (col.key in c ? c[col.key] : '')
      })
      state.rows.push(row)
      paintTable()
      if (!silent) W.toast('已记录第 ' + state.rows.length + ' 组数据', 'success')
      evalRecordTask()
    }
    function paintTable() {
      tableBox.innerHTML = ''
      if (!state.rows.length) {
        tableBox.appendChild(W.h('p', { class: 'muted small' }, '尚无记录: 调整「③操作与现象」参数后点「记录一组」'))
        dataNote.textContent = ''
        return
      }
      var cols = exp.dataCols
      var table = W.h('table', { class: 'lab-table' })
      var head = W.h('tr')
      head.appendChild(W.h('th', {}, '#'))
      cols.forEach(function (c) { head.appendChild(W.h('th', {}, c.label)) })
      head.appendChild(W.h('th', {}, ''))
      table.appendChild(head)
      var sum = {}
      state.rows.forEach(function (row, ri) {
        var tr = W.h('tr')
        tr.appendChild(W.h('td', {}, String(ri + 1)))
        cols.forEach(function (col) {
          var v = row[col.key]
          tr.appendChild(W.h('td', {}, typeof v === 'number' ? fmtNum(v) : String(v == null ? '' : v)))
          if (typeof v === 'number') sum[col.key] = (sum[col.key] || 0) + v
        })
        tr.appendChild(W.h('td', {}, W.h('button', { class: 'icon-btn', 'aria-label': '删除第 ' + (ri + 1) + ' 行', onclick: function () { state.rows.splice(ri, 1); paintTable() } }, W.icon('trash', 13))))
        table.appendChild(tr)
      })
      if (state.rows.length > 1) {
        var avg = W.h('tr', { class: 'lab-avg' })
        avg.appendChild(W.h('td', {}, '均值'))
        cols.forEach(function (col) {
          avg.appendChild(W.h('td', {}, sum[col.key] ? (sum[col.key] / state.rows.length).toFixed(2) : ''))
        })
        avg.appendChild(W.h('td', {}, ''))
        table.appendChild(avg)
      }
      tableBox.appendChild(table)
      dataNote.textContent = '共 ' + state.rows.length + ' 组' + (state.rows.length > 1 ? ' · auto 列已求平均' : ' · 再记一组可自动求平均')
    }
    function exportCsv() {
      if (!state.rows.length) { W.toast('暂无数据可导出', 'error'); return }
      var cols = exp.dataCols
      var lines = [cols.map(function (c) { return c.label }).join(',')]
      state.rows.forEach(function (row) {
        lines.push(cols.map(function (c) { var v = row[c.key]; return v == null ? '' : String(v) }).join(','))
      })
      try {
        var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
        var a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = exp.title + '-数据.csv'
        document.body.appendChild(a); a.click()
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove() }, 500)
      } catch (e) { W.toast('导出失败: ' + (e && e.message), 'error') }
    }
    paintTable()

    // ---------- ⑤ 报告 ----------
    var sec5 = W.h('section', { class: 'card mt-2', 'aria-label': '报告区' })
    sec5.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px' } }, W.icon('printer', 16), '⑤ 实验报告'))
    var reportBox = W.h('div', { class: 'lab-report' })
    sec5.appendChild(reportBox)
    sec5.appendChild(W.h('div', { class: 'row-wrap mt-2 no-print' },
      W.h('button', { class: 'btn btn-primary btn-sm', onclick: function () { finish(false) } }, W.icon('check', 13), '生成/刷新报告'),
      W.h('button', { class: 'btn btn-outline btn-sm', onclick: function () { window.print() } }, W.icon('printer', 13), '打印报告'),
    ))
    right.appendChild(sec5)

    function computeScore() {
      var lost = []
      exp.steps.forEach(function (st, i) { if (state.stepDone[i] !== 'ok') lost.push(st.id) })
      return { lost: lost, score: Math.round(((exp.steps.length - lost.length) / exp.steps.length) * 100) }
    }

    function finish(silent, skipRecord) {
      var res = computeScore()
      reportBox.innerHTML = ''
      var reportEl = W.h('div', { class: 'lab-report-body' })
      reportEl.appendChild(W.h('h3', { class: 'lab-report-title' }, '实验报告: ' + exp.title))
      reportEl.appendChild(W.h('p', {}, W.h('b', {}, '实验目的: '), exp.report.aim))
      reportEl.appendChild(W.h('p', {}, W.h('b', {}, '实验器材: '), exp.apparatus.map(function (a) { return a.name }).join('、')))
      var stepsEl = W.h('ul', { class: 'lab-report-steps' })
      exp.steps.forEach(function (st, i) {
        var m = state.stepDone[i]
        var tag = m === 'ok' ? '[完成]' : m === 'wrong' ? '[有误]' : m === 'skipped' ? '[跳过]' : '[未做]'
        stepsEl.appendChild(W.h('li', {}, tag + ' ' + st.text))
      })
      reportEl.appendChild(W.h('p', { style: { marginTop: '8px' } }, W.h('b', {}, '实验步骤: ')))
      reportEl.appendChild(stepsEl)
      reportEl.appendChild(W.h('p', { style: { marginTop: '8px' } }, W.h('b', {}, '实验数据: ')))
      if (state.rows.length) {
        var t = W.h('table', { class: 'lab-table' })
        var th = W.h('tr')
        exp.dataCols.forEach(function (c) { th.appendChild(W.h('th', {}, c.label)) })
        t.appendChild(th)
        state.rows.forEach(function (row) {
          var tr = W.h('tr')
          exp.dataCols.forEach(function (c) {
            var v = row[c.key]
            tr.appendChild(W.h('td', {}, typeof v === 'number' ? String(Math.round(v * 100) / 100) : String(v == null ? '' : v)))
          })
          t.appendChild(tr)
        })
        reportEl.appendChild(t)
      } else reportEl.appendChild(W.h('p', { class: 'muted small' }, '(未记录数据)'))
      reportEl.appendChild(W.h('p', { style: { marginTop: '8px' } }, W.h('b', {}, '实验结论: '), exp.report.conclusion))
      reportEl.appendChild(W.h('p', {}, W.h('b', {}, '误差分析: '), exp.report.errorAnalysis))
      reportEl.appendChild(W.h('p', { class: 'lab-score-line' }, W.h('b', {}, '操作评分: '), res.score + ' / 100 分(' + (exp.steps.length - res.lost.length) + '/' + exp.steps.length + ' 步骤规范完成)'))
      reportBox.appendChild(reportEl)

      if (!skipRecord) {
        W.recordLabRun(exp.id, res.score, res.lost)
        W.bumpActivity('quizzes')
      }
      state.finished = true
      if (!silent) W.toast('报告已生成 · 评分 ' + res.score + ' 分' + (res.lost.length ? '(' + res.lost.length + ' 个步骤不完整)' : '(全步骤规范)'), res.lost.length ? 'info' : 'success', 3600)
    }

    // ---------- 初始化 ----------
    paintApparatus()
    paintSteps()
    paintReadouts()
    finish(true)
    if (!scene) {
      vp.status.textContent = '该实验暂无 3D 场景配置'
    }
    vp.ready.then(function () {
      syncHandles()
      applyDrive()
      paintReadouts()
      paintOps()
      try { vp.getApi().lookAt(0, 0.9, 0.3, 9.5) } catch (e) { /* ignore */ }
    }).catch(function () { /* 已在视口内提示 */ })
  }

  // ==================== 自由探究台 ====================
  function renderFree(rootEl, id, ctx) {
    var isChem = id === 'free-chem'
    var isBio = id === 'free-bio'
    document.title = (isChem ? '化学自由配药台' : isBio ? '生物自由观察台' : '物理自由调参台') + ' · 3D 实验台'
    var interactCfg = {}
    var shell = appShell(rootEl, ctx, {
      title: isChem ? '化学 · 自由配药台' : isBio ? '生物 · 自由观察台' : '物理 · 自由调参台',
      drawerTitle: isChem ? '试剂 · 器材 · 反应' : isBio ? '装片 · 器材 · 试剂' : '项目 · 参数 · 读数',
      drawerIcon: isChem ? 'flask' : isBio ? 'microscope' : 'atom',
      badges: [W.ui.badge('自由探究', 'primary'),
        isChem ? W.ui.badge(CHEM.length + ' 条反应', 'soft')
          : isBio ? W.ui.badge(BIO.slides.length + ' 种装片', 'soft')
          : W.ui.badge(PHYS.length + ' 个项目', 'soft')],
    }, interactCfg)
    var vp = shell.vp
    var panel = shell.drawerBody
    // 面板顶部简介
    panel.appendChild(W.h('div', { class: 'lab3d-intro' },
      W.h('p', { class: 'small', style: { margin: '0', lineHeight: '1.7' } },
        isChem ? '选试剂 · 从器材库上台容器 · 把试剂瓶拖到任意容器(含别的瓶子)上倒入 · 点燃酒精灯就近加热, 匹配初中化学方程式库'
          : isBio ? '从装片库取装片(或用载玻片 + 材料 + 盖玻片自制临时装片) · 把装片拖到显微镜载物台上 · 单击显微镜进入观察页, 调节目镜/物镜/准焦螺旋/玻片位置'
          : '选择项目 → 拖动滑块或直接拖动器材 → 实时计算 + 3D 读数; 电路项目需亲手点接线柱连线、闭合开关后才有读数')))

    if (isChem) buildFreeChem(panel, vp, ctx, interactCfg)
    else if (isBio) buildFreeBio(panel, vp, ctx, interactCfg)
    else buildFreePhys(panel, vp, ctx, interactCfg)
  }

  function buildFreeChem(panel, vp, ctx, interactCfg) {
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    var sel = {}          // 试剂id → true(已上台)
    var cond = '常温'
    var H = {}            // 'r:<rid>' 试剂瓶 | 'c:<n>' 器材库上台器材 | 'vessel' 默认烧杯 | 'lamp' 自动酒精灯
    var seq = 0
    var contentsMap = {}  // handle._uid → [rid...] 额外倒入的内容物(试剂瓶自带试剂不入表)
    var pouring = false   // 倾倒动画进行中
    var pourAbort = null  // 提前终止当前倾倒(重置台面用)
    var selected = null   // 点选的试剂id(再点容器即倒入)

    var section = W.h('section', { class: 'card', style: { padding: '16px' } })
    panel.appendChild(section)
    // 状态块置顶: 各容器内容物 + 最近反应(任何窗口高度都可见)
    var contentsRow = W.h('div', { class: 'lab-readout', 'aria-live': 'polite' })
    var lastRx = W.h('div', { class: 'lab3d-equation', style: { marginTop: '8px', display: 'none' } })
    section.appendChild(contentsRow)
    section.appendChild(lastRx)

    // ---------- ① 选择试剂 ----------
    section.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px', marginTop: '14px' } }, W.icon('flask', 16), '① 选择试剂(可多选)'))
    var pool = W.h('div', { class: 'lab-pool', role: 'group', 'aria-label': '试剂选择' })
    section.appendChild(pool)
    var reagents = MATCH.reagents ? MATCH.reagents() : []
    reagents.forEach(function (rid) {
      var def = EQ[rid] || {}
      var el = W.h('button', {
        class: 'lab-app', type: 'button', 'aria-pressed': 'false',
        onclick: function () { toggleReagent(rid, el) },
      }, W.icon('plus', 14), def.name || rid)
      el.__rid = rid
      el.__on = false
      pool.appendChild(el)
    })

    function toggleReagent(rid, el) {
      sel[rid] = !sel[rid]
      var api = vp.getApi()
      if (sel[rid]) {
        if (api) spawnBottle(rid)
        el.__on = true
        el.classList.add('on')
        el.setAttribute('aria-pressed', 'true')
        el.replaceChild(W.icon('check-circle', 14), el.firstChild)
      } else {
        delete sel[rid]
        if (api && H['r:' + rid]) {
          if (H['r:' + rid]._uid != null) delete contentsMap[H['r:' + rid]._uid]
          H['r:' + rid].dispose(); delete H['r:' + rid]
        }
        if (selected === rid) selected = null
        el.__on = false
        el.classList.remove('on')
        el.setAttribute('aria-pressed', 'false')
        el.replaceChild(W.icon('plus', 14), el.firstChild)
      }
      paintBench()
    }

    /** 试剂瓶上台: 依次排在台面左侧(用试剂自身定义 → 名称/颜色正确), 多行自动铺开 */
    function spawnBottle(rid) {
      var api = vp.getApi()
      if (!api) return
      ensureVessel()
      var n = 0
      for (var k in H) if (k.indexOf('r:') === 0) n++
      var row = Math.floor(n / 6), col = n % 6
      var at = { x: -7 + col * 1.15, y: 0, z: -1.9 + row * 1.05 }
      if (at.z > 4.4) at.z = 4.4
      var h = api.addEquipment(EQ[rid] ? rid : 'reagent', {
        position: at,
        liquid: { color: (EQ[rid] && EQ[rid].liquid && EQ[rid].liquid.color) || '#eaf6ff', ratio: 0.6 },
      })
      h.__rid = rid
      h.__home = at // 倒完后回到原位, 避免瓶子堆在容器旁
      H['r:' + rid] = h
    }

    // ---------- ② 反应条件 ----------
    section.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px', marginTop: '14px' } }, W.icon('flame', 16), '② 选择反应条件'))
    var seg = W.h('div', { class: 'seg', role: 'group', 'aria-label': '反应条件' })
    var conds = ['常温', '加热', '点燃', '通电']
    var segBtns = []
    function paintSeg() { segBtns.forEach(function (b) { b.classList.toggle('active', b.__v === cond) }) }
    conds.forEach(function (c) {
      var b = W.h('button', { class: 'seg-item', type: 'button', onclick: function () { setCond(c) } }, c)
      b.__v = c; segBtns.push(b); seg.appendChild(b)
    })
    section.appendChild(seg)
    paintSeg()

    function setCond(c) {
      cond = c
      paintSeg()
      ensureLamp(c)
      // 条件改变 → 各容器内容物重新判定(例: 木炭+氧气在「点燃」下燃烧)
      vessels().forEach(function (v) {
        if (!contentsOf(v).length) return
        var res = MATCH.find(contentsOf(v), effCond(v))
        if (res.reaction) playReaction(res.reaction, v)
      })
      var touched = vessels().some(function (v) { return contentsOf(v).length > 0 })
      if (!touched) vp.setInfo(pickInfoEl(H.vessel || { def: { name: '台面' } }, '当前条件「' + cond + '」, 倒入试剂后按此条件判定'))
    }

    // ---------- ③ 器材库(点击上台) ----------
    section.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px', marginTop: '14px' } }, W.icon('layers', 16), '③ 器材库(点击上台)'))
    var LIB_CATS = ['全部', '玻璃容器', '支撑夹持', '热学力学', '电学', '光学', '生物']
    var libCat = '全部'
    var catRow = W.h('div', { class: 'lab3d-cats', role: 'group', 'aria-label': '器材分类' })
    var catBtns = []
    LIB_CATS.forEach(function (c) {
      var b = W.h('button', { class: 'lab3d-cat', type: 'button', onclick: function () { libCat = c; paintCats(); paintLib() } }, c)
      b.__v = c
      catBtns.push(b)
      catRow.appendChild(b)
    })
    function paintCats() { catBtns.forEach(function (b) { b.classList.toggle('on', b.__v === libCat) }) }
    section.appendChild(catRow)
    paintCats()
    var searchInput = W.h('input', {
      class: 'lab3d-search', type: 'search', 'aria-label': '搜索器材',
      placeholder: '搜索器材名称(如: 烧杯 / 试管 / 铁架台)…',
    })
    searchInput.addEventListener('input', paintLib)
    section.appendChild(searchInput)
    var libPool = W.h('div', { class: 'lab3d-lib', role: 'group', 'aria-label': '器材库' })
    section.appendChild(libPool)

    function paintLib() {
      libPool.innerHTML = ''
      var kw = (searchInput.value || '').trim().toLowerCase()
      var n = 0
      Object.keys(EQ).forEach(function (id) {
        var def = EQ[id]
        if (def.category === '试剂' || def.category === '生物试剂') return
        if (libCat !== '全部' && def.category !== libCat) return
        if (kw && (def.name || id).toLowerCase().indexOf(kw) < 0) return
        libPool.appendChild(W.h('button', {
          class: 'lab-app', type: 'button', title: def.note || def.name || '',
          onclick: function () { addEquip(id) },
        }, W.icon('plus', 13), def.name || id))
        n++
      })
      if (!n) libPool.appendChild(W.h('span', { class: 'muted small', style: { padding: '6px 2px' } }, '没有匹配的器材, 换个关键词试试'))
    }

    /** 台面器材清单(可逐件收回) */
    var benchBox = W.h('div', {})
    section.appendChild(benchBox)
    function benchItems() {
      var out = []
      for (var k in H) {
        if (k.indexOf('r:') === 0) continue
        if (H[k] && H[k].group && H[k].group.parent) out.push({ key: k, h: H[k] })
      }
      return out
    }
    function paintBench() {
      benchBox.innerHTML = ''
      var items = benchItems()
      benchBox.appendChild(W.h('div', { class: 'row', style: { gap: '6px', marginTop: '12px', alignItems: 'center' } },
        W.icon('move', 14), W.h('b', { style: { fontSize: '13px' } }, '台面器材(' + items.length + ')'),
        W.h('span', { class: 'muted', style: { fontSize: '11.5px' } }, '拖动摆放 · 点 × 收回')))
      if (!items.length) {
        benchBox.appendChild(W.h('div', { class: 'muted small', style: { marginTop: '6px' } }, '暂无器材 — 从上方器材库点击添加(烧杯/试管/锥形瓶/酒精灯…)'))
        return
      }
      var list = W.h('div', { class: 'lab3d-bench' })
      benchBox.appendChild(list)
      items.forEach(function (it) {
        var h = it.h
        var nm = (h.def && h.def.name) || it.key
        var metaEl = W.h('span', { class: 'lab3d-bench-meta' }, benchMeta(h))
        h.__metaEl = metaEl
        list.appendChild(W.h('div', { class: 'lab3d-bench-item' },
          W.h('span', { class: 'lab3d-bench-name', title: nm }, nm),
          metaEl,
          W.h('button', {
            class: 'lab3d-bench-x', type: 'button', title: '收回 ' + nm, 'aria-label': '收回 ' + nm,
            onclick: function () { removeEquip(it.key) },
          }, W.icon('x', 13))))
      })
    }
    function benchMeta(h) {
      if (isLampH(h)) return h.__lit ? '燃烧中' : '未点燃'
      if (h.def && h.def.shape === 'thermometer') {
        var tv = h.__t == null ? ROOM : h.__t
        return (tv >= 110 ? '≥110' : tv.toFixed(1)) + ' ℃' + (vesselOfThermo(h) ? '' : ' · 室温')
      }
      if (h.def && h.def.shape === 'balance' && h.__load) return '左盘 ' + h.__load[0] + ' 件 · 右盘 ' + h.__load[1] + ' 件'
      if (isContainerH(h)) {
        var list = contentsOf(h)
        var tvv = tempOf(h)
        return (list.length ? '内装 ' + list.length + ' 种' : '空') + (Math.abs(tvv - ROOM) >= 3 ? ' · ' + (tvv >= 110 ? '≥110' : tvv.toFixed(0)) + '℃' : '')
      }
      return (h.def && h.def.category) || ''
    }

    function addEquip(id) {
      var api = vp.getApi()
      if (!api) { W.toast('3D 场景尚未就绪', 'error'); return }
      if (benchItems().length >= 14) { W.toast('台面器材已达上限(14 件), 先收回一些', 'error'); return }
      var at = freeSpot(EQ[id] ? EQ[id].size : null)
      var h = api.addEquipment(id, { position: at })
      if (EQ[id] && EQ[id].liquid) h.setLiquid(EQ[id].liquid.color, 0)
      if (isLampH(h)) h.__lit = false
      var key = 'c:' + (++seq)
      H[key] = h
      paintBench()
      W.toast((EQ[id] && EQ[id].name) || id, 'info', 1400)
    }
    function removeEquip(key) {
      var h = H[key]
      if (!h) return
      if (h._uid != null) delete contentsMap[h._uid]
      dropThermo(h)
      try { h.dispose() } catch (e) { /* ignore */ }
      delete H[key]
      paintBench()
      paintContents()
    }

    /** 台面找空位: 前排优先, 避开左后侧试剂瓶区, 不与现有器材重叠 */
    function freeSpot(size) {
      var api = vp.getApi()
      if (!api) return { x: 1.9, y: 0, z: 0.5 }
      var r = size ? Math.max(size.w || 4, size.d || 4) * 0.05 : 0.25
      var zs = [4.2, 3.35, 2.5, 1.65, 0.8, -0.05, -0.9, -1.75, -2.6, -3.45, -4.25]
      var list = api.equipment()
      for (var i = 0; i < zs.length; i++) {
        for (var x = 6.8; x >= -6.8; x -= 0.85) {
          if (x < 0.4 && zs[i] < 0.3) continue // 让开左侧试剂瓶区
          var ok = true
          for (var k = 0; k < list.length; k++) {
            var o = list[k]
            if (!o.group.visible) continue
            var dx = o.group.position.x - x, dz = o.group.position.z - zs[i]
            var rr = r + handleRadius(o) + 0.24
            if (dx * dx + dz * dz < rr * rr) { ok = false; break }
          }
          if (ok) return { x: x, y: 0, z: zs[i] }
        }
      }
      return { x: 1.2, y: 0, z: 3.6 }
    }
    function spotFreeFor(id, at) {
      var api = vp.getApi()
      if (!api) return true
      var def = EQ[id] || {}
      var r = Math.max(def.size ? def.size.w : 4, def.size ? def.size.d : 4) * 0.05
      var list = api.equipment()
      for (var k = 0; k < list.length; k++) {
        var o = list[k]
        if (!o.group.visible) continue
        var dx = o.group.position.x - at.x, dz = o.group.position.z - at.z
        var rr = r + handleRadius(o) + 0.12
        if (dx * dx + dz * dz < rr * rr) return false
      }
      return true
    }

    // ---------- ④ 操作 ----------
    section.appendChild(W.h('div', { class: 'row-wrap', style: { marginTop: '12px' } },
      W.ui.btn('一键倒入所选', { variant: 'primary', icon: 'play', onClick: pourAll }),
      W.ui.btn('重置台面', { variant: 'outline', icon: 'history', onClick: resetBench })))

    var resultBox = W.h('div', { class: 'col', style: { gap: '10px', marginTop: '14px' } })
    section.appendChild(resultBox)

    // ---------- 容器 / 灯 ----------
    function ensureVessel() {
      var api = vp.getApi()
      if (!api || H.vessel) return
      var at = spotFreeFor('beaker-250', { x: 1.9, y: 0, z: 0.5 })
        ? { x: 1.9, y: 0, z: 0.5 }
        : freeSpot(EQ['beaker-250'] ? EQ['beaker-250'].size : null)
      H.vessel = api.addEquipment('beaker-250', { position: at, liquid: { color: '#eaf6ff', ratio: 0 } })
      paintBench()
    }
    function ensureLamp(c) {
      var api = vp.getApi()
      if (!api) return
      var need = c === '加热' || c === '点燃'
      if (need && !H.lamp) {
        var at = spotFreeFor('alcohol-lamp', { x: 1.9, y: 0, z: 2.6 })
          ? { x: 1.9, y: 0, z: 2.6 }
          : freeSpot(EQ['alcohol-lamp'] ? EQ['alcohol-lamp'].size : null)
        H.lamp = api.addEquipment('alcohol-lamp', { position: at })
        H.lamp.__lit = true
        paintBench()
      }
      if (H.lamp) { H.lamp.__lit = need; H.lamp.setFlame(need, need ? 1.2 : 0) }
    }

    // ---------- 内容物 ----------
    function vessels() {
      var api = vp.getApi()
      var out = []
      if (!api) return out
      api.equipment().forEach(function (h) { if (isContainerH(h) && h.group.visible) out.push(h) })
      return out
    }
    function contentsOf(h) {
      var base = (isBottle(h) && h.__rid) ? [h.__rid] : []
      var extra = h && h._uid != null ? (contentsMap[h._uid] || []) : []
      if (!extra.length) return base
      var out = base.slice()
      extra.forEach(function (rid) { if (out.indexOf(rid) < 0) out.push(rid) })
      return out
    }
    function setContent(h, arr) { if (h && h._uid != null) contentsMap[h._uid] = arr || [] }
    function reagentName(rid) { return (EQ[rid] && EQ[rid].name) || rid }
    function reagentColor(rid) { return (EQ[rid] && EQ[rid].liquid && EQ[rid].liquid.color) || '#9fd4ff' }

    function paintContents() {
      contentsRow.innerHTML = ''
      var chips = []
      vessels().forEach(function (v) {
        var list = contentsOf(v)
        if (isBottle(v) && list.length <= 1) return // 未被倒入的试剂瓶不刷屏
        if (!list.length && liquidRatio(v) < 0.05) return
        chips.push((v.def && v.def.name) + ': ' + (list.length ? list.map(reagentName).join('、') : '(仅有液体)'))
      })
      if (!chips.length) {
        contentsRow.appendChild(W.h('span', { class: 'lab-read-chip' },
          '台面暂无配好的液体 · 选试剂后「一键倒入所选」, 或把试剂瓶拖到任意容器上'))
        return
      }
      chips.forEach(function (c) { contentsRow.appendChild(W.h('span', { class: 'lab-read-chip' }, c)) })
    }
    function paintLastRx(r) {
      if (!r) { lastRx.style.display = 'none'; return }
      lastRx.style.display = 'block'
      lastRx.textContent = '最近反应: ' + r.equation
    }

    /** 生效条件: 显式选择优先; 常温下若容器旁(≤1.6)有燃着的酒精灯 → 按加热判定 */
    function effCond(v) {
      if (cond !== '常温') return cond
      var api = vp.getApi()
      if (!api) return cond
      var list = api.equipment()
      for (var i = 0; i < list.length; i++) {
        var o = list[i]
        if (o === v || !isLampH(o) || !o.__lit || !o.group.visible) continue
        if (dist2d(o, v) < 1.6) return '加热'
      }
      return cond
    }

    // ---------- 倒入 / 转移 / 反应 ----------
    function pourAll() {
      var ids = Object.keys(sel).filter(function (k) { return sel[k] })
      if (!ids.length) { W.toast('请先在上方选择试剂', 'error'); return }
      ensureVessel()
      pourNext(ids, 0)
    }
    function pourNext(ids, i) {
      if (i >= ids.length) return
      var dst = H.vessel
      if (!dst) { ensureVessel(); dst = H.vessel; if (!dst) return }
      if (contentsOf(dst).indexOf(ids[i]) >= 0) { pourNext(ids, i + 1); return }
      if (pouring) { setTimeout(function () { pourNext(ids, i) }, 220); return }
      var h = H['r:' + ids[i]]
      if (!h || !h.group.parent) { pourResolve(ids[i], dst); pourNext(ids, i + 1); return }
      startPour(h, dst, ids[i], function () { pourNext(ids, i + 1) })
    }

    /** 试剂瓶倾倒: 动画结束后判定反应 */
    function startPour(bottle, dst, rid, done) {
      var api = vp.getApi()
      if (!api || !bottle || !dst || !bottle.group.parent || !dst.group.parent) {
        if (dst && dst.group && dst.group.parent) pourResolve(rid, dst)
        if (done) done()
        return
      }
      pouring = true
      pourAbort = animatePourTo(api, bottle, dst, {
        color: reagentColor(rid),
        home: bottle.__home,
        onStream: function (d) {
          var cur = liquidRatio(d), curHex = liquidHex(d)
          var nc = cur > 0.03 ? mixHex(curHex, reagentColor(rid), 0.45) : reagentColor(rid)
          d.setLiquid(nc, Math.min(0.85, 0.2 + contentsOf(d).length * 0.09))
        },
      }, function () {
        pourAbort = null
        pouring = false
        pourResolve(rid, dst)
        if (done) done()
      })
    }

    /** 容器间转移: 整杯/整管倒过去, 内容物与液体全部转移 */
    function transferPour(src, dst) {
      var api = vp.getApi()
      if (!api || !src || !dst) return
      var from = (src._uid != null ? (contentsMap[src._uid] || []).slice() : [])
      var ratio = liquidRatio(src)
      var color = liquidHex(src) || '#bfe3ff'
      pouring = true
      pourAbort = animatePourTo(api, src, dst, {
        color: color,
        home: src.__dragFrom || null,
        onStream: function (d) {
          var cur = liquidRatio(d), curHex = liquidHex(d)
          var w = Math.max(0.35, ratio / Math.max(0.01, ratio + cur))
          var nc = cur > 0.03 ? mixHex(curHex, color, w) : color
          d.setLiquid(nc, Math.min(0.9, cur + ratio * 0.8))
        },
      }, function () {
        pourAbort = null
        pouring = false
        var dstList = (dst._uid != null ? (contentsMap[dst._uid] || []).slice() : [])
        from.forEach(function (rid) { if (dstList.indexOf(rid) < 0) dstList.push(rid) })
        setContent(dst, dstList)
        // 热量随液体转移: 目标温度 = 按液量加权的混合温度
        var srcT = tempOf(src), dstT = tempOf(dst)
        setTempOf(dst, (srcT * ratio + dstT * 0.3) / Math.max(0.05, ratio + 0.3))
        if (isBottle(src)) {
          src.setLiquid(null, Math.max(0.3, ratio * 0.5)) // 瓶子倒不空
        } else {
          setContent(src, [])
          src.setLiquid(null, 0)
        }
        paintContents()
        paintBench()
        judge(dst)
        vp.setInfo(pickInfoEl(dst, '液体已转入(' + (contentsOf(dst).map(reagentName).join('、') || '空') + ')'))
      })
    }

    /** 倒入后判定: 匹配反应并播放现象 */
    function pourResolve(rid, target) {
      if (!target || !target.group || !target.group.parent) return
      var list = (target._uid != null ? (contentsMap[target._uid] || []) : []).slice()
      if (list.indexOf(rid) < 0) { list.push(rid); setContent(target, list) }
      paintContents()
      paintBench()
      var res = MATCH.find(contentsOf(target), effCond(target))
      if (res.reaction) { playReaction(res.reaction, target); return }
      if (contentsOf(target).length >= 2) logNoReaction(target)
      else vp.setInfo(pickInfoEl(target, '再拖入一种试剂试试'))
    }

    /** 判定容器内容物(quiet: 无反应时不刷"无典型反应"卡) */
    function judge(v, quiet) {
      var list = contentsOf(v)
      if (!list.length) return
      var res = MATCH.find(list, effCond(v))
      if (res.reaction) { playReaction(res.reaction, v); return }
      if (!quiet && list.length >= 2) logNoReaction(v)
    }

    /** 播放反应现象 + 记录结果卡 */
    function playReaction(r, target) {
      var api = vp.getApi()
      var ph = r.phenomenon || {}
      var vName = target && target.def ? (target.def.name || '容器') : '容器'
      if (api && target) {
        if (ph.gas || ph.gasColor) api.bubbles(target, 3)
        if (ph.precipitate && ph.precipitate.color) api.precipitate(target, ph.precipitate.color, 0.8)
        if (ph.colorChange && ph.colorChange.to) api.colorTween(target, ph.colorChange.to, reduced ? 0 : 1000)
        if (ph.temp === '放热' || ph.temp === '剧烈放热') {
          // 放热白雾: 按容器独立通道, 5 秒后自动消散(不再永久停留)
          api.smoke(target, { color: '#f7f3ea', tag: 'rxsteam:' + target._uid })
          setTimeout(function () { if (vp.getApi()) vp.getApi().killFxOf(target, 'rxsteam') }, 5000)
        }
        // 反应热 → 容器温度(温度计插入即可读到: 放热 82℃ / 剧烈放热 100℃ / 微热 46℃ / 吸热 6℃)
        var tSet = tempFromPhenomena(ph)
        if (tSet != null) setTempOf(target, tSet)
        target.setLiquid(null, Math.min(0.85, 0.25 + contentsOf(target).length * 0.1))
        if (r.condition === '加热' || r.condition === '点燃') ensureLamp(r.condition)
      }
      var phen = []
      if (ph.gas) phen.push('产生气体: ' + ph.gas)
      if (ph.gasColor) phen.push('气体/烟: ' + ph.gasColor)
      if (ph.precipitate) phen.push('生成沉淀: ' + (ph.precipitate.color === '#ffffff' ? '白色' : ph.precipitate.color))
      if (ph.colorChange) phen.push('颜色变化: ' + ph.colorChange.from + ' → ' + ph.colorChange.to)
      if (ph.temp) phen.push(ph.temp)
      if (ph.light) phen.push(ph.light)
      if (ph.sound) phen.push(ph.sound)
      logCard(W.h('div', { class: 'card', style: { padding: '16px', borderColor: 'var(--success)' } },
        W.h('div', { class: 'row', style: { gap: '8px', alignItems: 'center' } },
          W.icon('check-circle', 16), W.h('b', { style: { color: 'var(--success)' } }, r.title),
          W.ui.badge(vName, 'soft')),
        W.h('div', { class: 'lab3d-equation' }, r.equation),
        W.h('p', { style: { marginTop: '8px', fontSize: '13.5px', lineHeight: '1.8' } },
          W.h('b', {}, '现象: '), phen.length ? phen.join('; ') + '。' : '无明显现象(需借助指示剂或压强差判断)。'),
        W.h('p', { class: 'small muted', style: { marginTop: '6px' } }, W.h('b', {}, '考点: '), r.note),
        W.h('p', { class: 'small', style: { marginTop: '4px' } }, W.ui.badge('知识点: ' + (r.kpTitle || ''), 'soft'))))
      paintLastRx(r)
      paintContents()
      W.toast('反应发生: ' + r.title, 'success', 3000)
      vp.setInfo(pickInfoEl(target || { def: { name: '容器' } }, r.title + ' — ' + (phen[0] || '无明显现象')))
    }

    function logNoReaction(target) {
      var ex = MATCH.examples(contentsOf(target), effCond(target), 3)
      var vName = target && target.def ? (target.def.name || '容器') : '容器'
      logCard(W.h('div', { class: 'card', style: { padding: '14px', borderColor: 'var(--warning)' } },
        W.h('div', { class: 'row', style: { gap: '8px' } }, W.icon('alert', 18), W.h('b', {}, '「' + vName + '」中当前组合没有典型反应')),
        W.h('p', { class: 'muted small', style: { marginTop: '6px' } },
          '已倒入 ' + contentsOf(target).map(reagentName).join('、') + '。可继续倒入其它试剂、调整条件, 或试试以下组合:'),
        W.h('ul', { class: 'lab-report-steps', style: { marginTop: '4px' } }, ex.map(function (e) {
          return W.h('li', {}, e.title + ' — ' + e.equation)
        }))))
    }

    function logCard(card) {
      resultBox.insertBefore(card, resultBox.firstChild)
      while (resultBox.childElementCount > 6) resultBox.removeChild(resultBox.lastChild)
    }

    function resetBench() {
      var api = vp.getApi()
      if (pourAbort) { try { pourAbort() } catch (e) { /* ignore */ } pourAbort = null }
      pouring = false
      selected = null
      seq = 0
      contentsMap = {}
      cond = '常温'
      paintSeg()
      if (api) {
        Object.keys(H).forEach(function (k) { if (H[k]) { dropThermo(H[k]); clearTempOf(H[k]); try { H[k].dispose() } catch (e) { /* ignore */ } delete H[k] } })
        api.clearPaths()
      }
      tempMap = {}
      heatFx = {}
      resultBox.innerHTML = ''
      paintLastRx(null)
      Array.prototype.forEach.call(pool.children, function (b) {
        b.__on = false
        sel[b.__rid] = false
        delete sel[b.__rid]
        b.classList.remove('on')
        b.setAttribute('aria-pressed', 'false')
        b.replaceChild(W.icon('plus', 14), b.firstChild)
      })
      ensureVessel()
      paintContents()
      paintBench()
      // 恢复初始视角
      if (api) { try { api.resetView(); api.lookAt(-0.4, 1.0, 0.3, 10.5) } catch (e) { /* ignore */ } }
      vp.setInfo(pickInfoEl(H.vessel || { def: { name: '台面' } }, '实验台已重置为初始状态(仅一只默认烧杯) · 选试剂后「一键倒入所选」'))
      W.toast('实验台已重置为初始状态', 'success', 2400)
    }
    // 视口内「重置实验台」按钮 ↔ 面板「重置台面」按钮共用
    vp.setBenchReset(resetBench)

    // ---------- 交互回调: 拖动倒入 / 点选倒入 / 点灯 ----------
    function isBottle(h) { return !!(h && h.__rid && H['r:' + h.__rid] === h) }
    function bottleOfSel() { return selected && H['r:' + selected] ? H['r:' + selected] : null }
    /** 落点近旁的容器(紧判定: 只有真正放到容器上才算, 避免整理台面时误倒) */
    function nearestContainer(src, ignore) {
      var api = vp.getApi()
      if (!api || !src) return null
      var best = null, bestD = 1e9
      api.equipment().forEach(function (o) {
        if (o === src || o === ignore || !isContainerH(o) || !o.group.visible) return
        var d = dist2d(src, o)
        if (d >= handleRadius(src) + handleRadius(o) + 0.32) return
        if (d < bestD) { bestD = d; best = o }
      })
      return best
    }
    function pickHint(h) {
      if (isLampH(h)) return '点击点燃/盖灭 · 常温组合在灯焰旁会按「加热」判定'
      if (isContainerH(h)) {
        var list = contentsOf(h)
        if (list.length) return '内装: ' + list.map(reagentName).join('、') + ' · 拖到其它容器上可转倒'
        return '空容器 · 拖试剂瓶到上方倒入, 拖它到别的容器可转倒'
      }
      return '可直接拖动调整位置 · 拖动中按 R 旋转'
    }

    interactCfg.onDragStart = function (h) {
      if (h) h.__dragFrom = { x: h.group.position.x, y: h.group.position.y, z: h.group.position.z }
    }
    interactCfg.onDrop = function (h, target) {
      if (!h || pouring) return
      // 试剂瓶 → 任意容器(含其它试剂瓶): 倒入本试剂
      if (isBottle(h)) {
        var t = (target && target !== h && isContainerH(target)) ? target : nearestContainer(h, target)
        if (t) { startPour(h, t, h.__rid); return }
        vp.setInfo(pickInfoEl(h, '拖到烧杯/试管/锥形瓶等容器正上方即可倒入'))
        return
      }
      // 容器(有液体或内容物) → 另一容器: 整体转移
      if (isContainerH(h) && (((h._uid != null && contentsMap[h._uid] && contentsMap[h._uid].length)) || liquidRatio(h) > 0.04)) {
        var t2 = (target && target !== h && isContainerH(target)) ? target : nearestContainer(h, target)
        if (t2) { transferPour(h, t2); return }
      }
      vp.setInfo(pickInfoEl(h, pickHint(h)))
    }
    interactCfg.onPick = function (h) {
      if (!h) return
      // 酒精灯: 点击点燃/盖灭(灯焰旁的容器按「加热」判定)
      if (isLampH(h)) {
        h.__lit = !h.__lit
        h.setFlame(h.__lit, h.__lit ? 1.15 : 0)
        vp.setInfo(pickInfoEl(h, h.__lit ? '已点燃 —— 把容器拖到灯焰旁(约 1.6 内), 常温组合也按「加热」判定' : '已用灯帽盖灭'))
        W.toast(h.__lit ? '酒精灯已点燃' : '酒精灯已盖灭', 'info', 1500)
        paintBench()
        return
      }
      // 试剂瓶: 点选后, 再点任意容器即倒入
      if (isBottle(h)) {
        var same = selected === h.__rid
        if (selected && H['r:' + selected]) H['r:' + selected].setHighlight(false)
        selected = same ? null : h.__rid
        if (!same) h.setHighlight(true)
        vp.setInfo(pickInfoEl(h, selected ? '已选中 · 再点一下任意容器即可倒入' : '已取消选中'))
        return
      }
      if (isContainerH(h) && selected) {
        var b = bottleOfSel()
        if (b && !pouring) {
          var rid = selected
          selected = null
          b.setHighlight(false)
          startPour(b, h, rid)
          return
        }
      }
      selected = null
      var api = vp.getApi()
      if (api) api.equipment().forEach(function (o) { if (o.setHighlight) o.setHighlight(false) })
      vp.setInfo(pickInfoEl(h, pickHint(h)))
    }

    // ---------- 热学模拟: 容器温度 / 温度计读数 / 天平称量 / 沸腾蒸发 ----------
    // 修复「器材不会变」: 温度计插入放热反应的烧杯 → 液柱上升; 靠近燃着的酒精灯 → 升温;
    // 容器被加热到 100℃ → 微气泡 + 蒸汽 + 液面缓慢下降; 离开热源后逐渐冷却回室温(22℃)
    var ROOM = 22
    var tempMap = {}             // handle._uid → 容器温度(℃)
    var heatFx = {}              // handle._uid → 'none'|'steam'|'boil'(效果状态, 仅在变化时切换)
    var thermoLabels = new Map() // 温度计 handle → 视口内浮动读数标签
    var thermalDisposed = false
    function tempOf(h) { return h && h._uid != null && tempMap[h._uid] != null ? tempMap[h._uid] : ROOM }
    function setTempOf(h, v) { if (h && h._uid != null) tempMap[h._uid] = Math.max(-10, Math.min(600, v)) }
    function clearTempOf(h) { if (h && h._uid != null) { delete tempMap[h._uid]; delete heatFx[h._uid] } }
    function dropThermo(h) {
      var el = thermoLabels.get(h)
      if (el) { if (el.parentNode) el.parentNode.removeChild(el); thermoLabels.delete(h) }
    }
    function litLamps() { return (vp.getApi() ? vp.getApi().equipment() : []).filter(function (o) { return isLampH(o) && o.__lit && o.group.visible }) }
    function vesselOfThermo(t) {
      var list = vessels()
      for (var i = 0; i < list.length; i++) {
        var v = list[i]
        if (dist2d(v, t) < handleRadius(v) + 0.3 && Math.abs(v.group.position.y - t.group.position.y) < 0.6) return v
      }
      return null
    }
    /** 反应现象中的温度描述 → 容器温度(℃); 无温度信息返回 null */
    function tempFromPhenomena(ph) {
      var s = String((ph && ph.temp) || '')
      if (/剧烈|最剧烈|沸腾/.test(s) || /沸腾/.test(String((ph && ph.light) || ''))) return 100
      if (/放热/.test(s)) return 82
      if (/微热/.test(s)) return 46
      if (/吸热/.test(s)) return 6
      if (/缓慢氧化/.test(s)) return 31
      return null
    }
    function paintThermoLabel(h) {
      var api = vp.getApi()
      var el = thermoLabels.get(h)
      if (!api || !h.group.visible || !h.group.parent) { if (el) el.style.display = 'none'; return }
      if (!el) {
        el = W.h('div', { class: 'lab3d-thermo-label', 'aria-hidden': 'true' })
        vp.wrap.appendChild(el)
        thermoLabels.set(h, el)
      }
      var p = h.group.position
      var s = api.project(p.x, p.y + 2.05, p.z)
      el.style.display = s.visible ? 'block' : 'none'
      el.style.left = s.x + 'px'
      el.style.top = s.y + 'px'
      var tv = h.__t == null ? ROOM : h.__t
      el.textContent = (tv >= 110 ? '≥110' : tv.toFixed(1)) + ' ℃'
      el.classList.toggle('hot', tv >= 60)
    }
    function paintBenchThermal() {
      var api = vp.getApi()
      if (!api) return
      api.equipment().forEach(function (h) {
        if (!h.__metaEl || !h.def) return
        var m = benchMeta(h)
        if (h.__metaEl.textContent !== m) h.__metaEl.textContent = m
      })
    }
    function stepThermal(dt) {
      if (thermalDisposed) return
      var api = vp.getApi()
      if (!api) return
      var lamps = litLamps()
      var gHeated = cond === '加热' || cond === '点燃'
      // ① 容器: 加热(就近燃着的酒精灯 或 全局条件加热/点燃) / 冷却 / 沸腾蒸发
      vessels().forEach(function (v) {
        var T = tempOf(v), ratio = liquidRatio(v)
        var heated = gHeated || lamps.some(function (l) { return dist2d(l, v) < 1.6 })
        var Tn
        if (heated) {
          var target = ratio > 0.02 ? 100 : 140
          Tn = T + (target - T) * Math.min(1, dt * 0.32)
        } else {
          Tn = T + (ROOM - T) * Math.min(1, dt / 30)
          if (Math.abs(Tn - ROOM) < 0.3) Tn = ROOM
        }
        setTempOf(v, Tn)
        var st = (Tn >= 99 && ratio > 0.02) ? 'boil' : (Tn >= 60 && ratio > 0.02) ? 'steam' : 'none'
        if ((heatFx[v._uid] || 'none') !== st) {
          heatFx[v._uid] = st
          api.killFxOf(v, 'simmer,steam')
          if (st === 'boil') { api.simmer(v, 1); api.steam(v, true); W.toast(((v.def && v.def.name) || '容器') + ' 中的液体沸腾了', 'info', 1800) }
          else if (st === 'steam') api.steam(v, true)
        }
        if (st === 'boil') v.setLiquid(null, Math.max(0, ratio - dt * 0.014))
      })
      // ② 温度计: 读所在容器温度; 靠近燃着的酒精灯按火焰温度; 否则室温(液柱有惯性, 1~2 秒跟上)
      api.equipment().forEach(function (h) {
        if (!h.def || h.def.shape !== 'thermometer' || !h.group.visible) return
        var target = ROOM, v = vesselOfThermo(h)
        if (v) target = tempOf(v)
        else if (lamps.some(function (l) { return dist2d(l, h) < 1.0 })) target = 98
        var cur = h.__t == null ? ROOM : h.__t
        cur += (target - cur) * Math.min(1, dt * 2.2)
        h.__t = cur
        h.setTemp(cur)
        paintThermoLabel(h)
      })
      // ③ 天平: 两盘上的器材(含液体量)决定横梁倾斜与指针
      api.equipment().forEach(function (b) {
        if (!b.def || b.def.shape !== 'balance' || !b.group.visible) return
        var THREE_ = api.three
        var pl = b.group.localToWorld(new THREE_.Vector3(-1.1, 0.95, 0))
        var pr = b.group.localToWorld(new THREE_.Vector3(1.1, 0.95, 0))
        var L = 0, R = 0, nL = 0, nR = 0
        var bn0 = b.__n == null ? 0 : b.__n
        api.equipment().forEach(function (o) {
          if (o === b || !o.group.visible || o.group.position.y > 1.3) return
          var p = o.group.position
          var dl = Math.hypot(p.x - pl.x, p.z - pl.z), dr = Math.hypot(p.x - pr.x, p.z - pr.z)
          var w = 0.3 + liquidRatio(o) * 0.8
          var onL = dl < 0.75 && dl <= dr, onR = !onL && dr < 0.75
          if (onL) { L += w; nL++ } else if (onR) { R += w; nR++ } else return
          // 放上托盘的器材贴合盘面高度(拖动中不打扰)
          var panTop = (9.5 + 0.25 + (onL ? bn0 : -bn0) * 1.7) * 0.1
          if (!api.isDragging(o) && p.y < panTop && p.y > -0.01) p.y += (panTop - p.y) * Math.min(1, dt * 10)
        })
        b.__load = [nL, nR]
        var cn = b.__n == null ? 0 : b.__n
        cn += (Math.max(-1, Math.min(1, (R - L) * 0.8)) - cn) * Math.min(1, dt * 4)
        b.__n = cn
        b.setNeedle(cn)
      })
      paintBenchThermal()
    }
    var thTimer = setInterval(function () { stepThermal(0.25) }, 250)
    // 标签跟随镜头(相机转动时读数位置实时刷新, 文字仅在 tick 时更新)
    ;(function labelLoop() {
      if (thermalDisposed) return
      if (thermoLabels.size) thermoLabels.forEach(function (el, h) { paintThermoLabel(h) })
      requestAnimationFrame(labelLoop)
    })()
    ctx.addCleanup(function () {
      thermalDisposed = true
      clearInterval(thTimer)
      thermoLabels.forEach(function (el) { if (el.parentNode) el.parentNode.removeChild(el) })
      thermoLabels.clear()
    })

    // 初始: 默认烧杯上台, 视角略近(试剂瓶更清晰)
    vp.ready.then(function () {
      ensureVessel()
      paintLib()
      paintBench()
      paintContents()
      try { vp.getApi().lookAt(-0.4, 1.0, 0.3, 10.5) } catch (e) { /* ignore */ }
    }).catch(function () { /* ignore */ })
  }

  function buildFreePhys(panel, vp, ctx, interactCfg) {
    var cur = PHYS[0]
    var vals = {}
    var SLID = {} // key → {input, out}(拖动器材时同步滑块)
    var wirePairs = []   // 学生亲手接出的导线 [['cell.pos','switch.a'], ...]
    var pendPort = null  // 已选中的第一个接线柱
    var switchClosed = false
    var section = W.h('section', { class: 'card' })
    panel.appendChild(section)
    section.appendChild(W.h('h2', { class: 'section-title', style: { fontSize: '16px' } }, W.icon('atom', 16), '① 选择项目'))
    var list = W.h('div', { class: 'lab-pool', role: 'group', 'aria-label': '物理项目' })
    section.appendChild(list)
    var btns = []
    function paintList() { btns.forEach(function (b) { b.classList.toggle('on', b.__id === cur.id) }) }
    PHYS.forEach(function (p) {
      var b = W.h('button', {
        class: 'lab-app', type: 'button',
        onclick: function () { cur = p; paintList(); buildControls(); buildScene(); run() },
      }, p.title)
      b.__id = p.id
      btns.push(b)
      list.appendChild(b)
    })
    paintList()

    var ctrlBox = W.h('div', {})
    section.appendChild(ctrlBox)
    var readout = W.h('div', { class: 'lab-readout', 'aria-live': 'polite' })
    section.appendChild(readout)
    var infoBox = W.h('div', { class: 'col', style: { gap: '6px', marginTop: '10px' } })
    section.appendChild(infoBox)
    // 电路接线说明(仅电路项目显示)
    var wireBox = W.h('div', { class: 'lab3d-guide', style: { marginTop: '10px' } })
    section.appendChild(wireBox)
    section.appendChild(W.h('p', { class: 'muted small', style: { marginTop: '8px' } },
      W.icon('move', 13), ' 提示: 台面器材可直接拖动调整位置(拖动中按 R 键旋转); 蜡烛/钩码/弹簧测力计拖动后同步改变参数, 浮沉块/压强计用 Shift+拖动竖直升降。'))
    section.appendChild(W.h('div', { class: 'row-wrap mt-2' },
      W.ui.btn('重置参数', { variant: 'outline', icon: 'refresh', onClick: function () { buildControls(); run() } }),
      W.ui.btn('重置台面', { variant: 'outline', icon: 'history', onClick: resetBench })))

    /** 重置为初始状态: 参数回默认值 + 台面器材回原位(导线拆除) + 视角复位 */
    function resetBench() {
      buildControls()
      buildScene()
      run()
      var api = vp.getApi()
      if (api) { try { api.resetView() } catch (e) { /* ignore */ } }
      W.toast('实验台已重置为初始状态', 'success', 2400)
    }
    vp.setBenchReset(resetBench)

    var H = {}
    var extra = []
    function isCircuit() {
      var s = cur.setup
      return s === 'circuit-series' || s === 'circuit-parallel' || s === 'ohm' || s === 'power' || s === 'electromagnet'
    }
    function circuitKeys() { return ['cell', 'switch', 'r1', 'r2', 'rheo', 'bulb', 'ammeter', 'voltmeter', 'mag'].filter(function (k) { return H[k] }) }

    function clearScene() {
      var api = vp.getApi()
      if (!api) return
      Object.keys(H).forEach(function (k) { H[k].dispose(); delete H[k] })
      extra.forEach(function (m) { api.scene.remove(m); m.geometry.dispose() })
      extra = []
      api.clearPaths()
      api.clearWires()
      api.showPorts(false)
      wirePairs = []
      pendPort = null
      switchClosed = false
    }

    function add(key, eqId, at, opts) {
      var api = vp.getApi()
      if (!api) return null
      var h = api.addEquipment(eqId, Object.assign({ position: at }, opts || {}))
      H[key] = h
      return h
    }

    function buildScene() {
      clearScene()
      var api = vp.getApi()
      if (!api) return
      var s = cur.setup
      if (isCircuit()) {
        add('cell', 'battery-pack', { x: -4.6, y: 0, z: 2.2 })
        add('switch', 'switch', { x: -2.4, y: 0, z: 2.6 })
        if (s === 'power') add('bulb', 'bulb-25', { x: 0.6, y: 0, z: 0.4 })
        else if (s === 'electromagnet') { add('rheo', 'rheostat', { x: 0.4, y: 0, z: 0.2 }); add('mag', 'electromagnet', { x: 3.4, y: 0, z: -1.6 }) }
        else if (s === 'ohm') { add('r1', 'resistor-10', { x: 0.4, y: 0, z: 1.4 }); add('rheo', 'rheostat', { x: 0.4, y: 0, z: -1.6 }) }
        else { add('r1', 'resistor-5', { x: 0.4, y: 0, z: 1.6 }); add('r2', 'resistor-10', { x: 0.8, y: 0, z: -1.9 }) }
        add('ammeter', 'ammeter', { x: 3.2, y: 0, z: 2.3 })
        add('voltmeter', 'voltmeter', { x: 3.7, y: 0, z: -1.7 })
        add('wire', 'wire', { x: -4.4, y: 0, z: -0.2 })
        H.switch.setNeedle(0)
        if (api.showPorts) api.showPorts(true, circuitKeys().map(function (k) { return H[k] }))
        try { api.lookAt(0.2, 0.8, 0.5, 8.5) } catch (e) { /* ignore */ }
      } else if (s === 'buoyancy') {
        add('beaker', 'beaker-250', { x: 0, y: 0, z: 0 }, { liquid: { color: '#e2ecf1', ratio: 0.7 } })
        add('spring', 'spring-scale', { x: 0, y: 8, z: 0 })
        add('block', 'hook-weight', { x: 0, y: 4, z: 0 })
      } else if (s === 'lever') {
        add('stand', 'stand', { x: -2.5, y: 0, z: 0 })
        add('lever', 'lever', { x: 0, y: 4.4, z: 0 })
        add('hook', 'hook-weight', { x: -1, y: 1.6, z: 0 })
        add('spring', 'spring-scale', { x: 1, y: 3.4, z: 0 })
      } else if (s === 'pressure') {
        add('trough', 'water-trough', { x: 0, y: 0, z: 0 })
        add('gauge', 'pressure-gauge', { x: 0, y: 11, z: 0 })
      } else if (s === 'lens' || s === 'reflection') {
        add('bench', 'optical-bench', { x: 0, y: 0, z: 0 })
        add('candle', 'candle', { x: -3, y: 0, z: 0 })
        add(s === 'lens' ? 'lens' : 'mirror', s === 'lens' ? 'lens-convex' : 'plane-mirror', { x: 0, y: 0, z: 0 })
        add('screen', 'screen', { x: 3, y: 0, z: 0 })
      } else if (s === 'refraction') {
        add('trough', 'water-trough', { x: 0, y: 0, z: 0 })
        add('laser', 'laser', { x: -3, y: 11, z: 0 }, { rotation: { z: -0.6 } })
      } else if (s === 'thermal') {
        add('beaker', 'beaker-250', { x: 0, y: 0, z: 0 }, { liquid: { color: '#e2ecf1', ratio: 0.6 } })
        add('thermo', 'thermometer', { x: 0, y: 0, z: 0 })
        add('lamp', 'alcohol-lamp', { x: 0, y: 0, z: 2.6 })
      }
      paintWireBox()
    }

    /** 电路项目: 面板显示接线进度与开关状态 */
    function paintWireBox() {
      wireBox.innerHTML = ''
      if (!isCircuit()) { wireBox.style.display = 'none'; return }
      wireBox.style.display = ''
      var need = needPairs().length
      wireBox.appendChild(W.h('div', { class: 'lab3d-guide-head' }, W.icon('layers', 14), ' 电路接线(亲手连)'))
      wireBox.appendChild(W.h('div', { class: 'lab3d-how-line' },
        '台面上的接线柱已亮起: 先单击一个接线柱(变绿=已选中), 再单击另一个接线柱即可连出一根导线; 再次点击同一对接线柱可拆除。已接 ' + wirePairs.length + ' 根' + (need ? '(参考 ' + need + ' 根)' : '') + '。'))
      wireBox.appendChild(W.h('div', { class: 'lab3d-how-line' }, '开关: ' + (switchClosed ? '已闭合' : '断开(单击台面上的开关闭合)') + ' · 电路接通且开关闭合后, 电表才有读数。'))
      wireBox.appendChild(W.h('div', { class: 'row-wrap', style: { marginTop: '6px' } },
        W.ui.btn(switchClosed ? '断开开关' : '闭合开关', { variant: 'outline', size: 'sm', icon: 'play', onClick: function () { toggleSwitch() } }),
        W.ui.btn('拆除全部导线', { variant: 'outline', size: 'sm', icon: 'trash', onClick: function () { wirePairs = []; rebuildWires(); run(); paintWireBox() } })))
    }

    function buildControls() {
      ctrlBox.innerHTML = ''
      SLID = {}
      cur.inputs.forEach(function (inp) {
        vals[inp.key] = inp.def
        var out = W.h('output', { class: 'lab-param-val' }, String(inp.def))
        var slider = W.h('input', {
          type: 'range', min: String(inp.min), max: String(inp.max), step: String(inp.step), value: String(inp.def),
          'aria-label': inp.label + '(' + (inp.unit || '') + ')',
        })
        slider.addEventListener('input', function () {
          vals[inp.key] = Number(slider.value)
          out.textContent = slider.value
          run()
        })
        SLID[inp.key] = { input: slider, out: out }
        ctrlBox.appendChild(W.h('div', { class: 'lab-param' },
          W.h('div', { class: 'row', style: { justifyContent: 'space-between' } },
            W.h('label', { class: 'small', for: slider.id = ('fp-' + inp.key) }, W.h('b', {}, inp.label)), out),
          slider,
          inp.unit && inp.unit.length > 2 ? W.h('p', { class: 'muted', style: { fontSize: '11.5px', margin: '2px 0 0' } }, inp.unit) : null))
      })
      infoBox.innerHTML = ''
      infoBox.appendChild(W.h('p', { class: 'small' }, W.h('b', {}, '公式: '), cur.formula))
      infoBox.appendChild(W.h('p', { class: 'muted small' }, cur.note))
      infoBox.appendChild(W.h('p', { class: 'small' }, W.ui.badge('知识点: ' + cur.kpTitle, 'soft')))
    }

    // ---------- 电路求解(按学生亲手接的导线) ----------
    function portRef(key, portId) { return key + '.' + portId }
    function findPort(key, portId) {
      var h = H[key]
      if (!h) return null
      var ps = h.getPorts()
      for (var i = 0; i < ps.length; i++) if (ps[i].id === portId) return ps[i]
      return null
    }
    function rebuildWires() {
      var api = vp.getApi()
      if (!api) return
      api.clearWires()
      wirePairs.forEach(function (pr) {
        var a = pr[0].split('.'), b = pr[1].split('.')
        var pa = findPort(a[0], a[1]), pb = findPort(b[0], b[1])
        if (pa && pb) api.connectWire(pa, pb)
      })
    }
    /** 参考接线(面板提示用) */
    function needPairs() {
      var s = cur.setup
      if (s === 'circuit-series') {
        return [['cell.pos', 'switch.a'], ['switch.b', 'r1.a'], ['r1.b', 'r2.a'], ['r2.b', 'ammeter.pos'], ['ammeter.neg', 'cell.neg'], ['voltmeter.pos', 'r1.a'], ['voltmeter.neg', 'r1.b']]
      }
      if (s === 'circuit-parallel') {
        return [['cell.pos', 'switch.a'], ['switch.b', 'r1.a'], ['switch.b', 'r2.a'], ['r1.b', 'ammeter.pos'], ['r2.b', 'ammeter.pos'], ['ammeter.neg', 'cell.neg'], ['voltmeter.pos', 'r1.a'], ['voltmeter.neg', 'r1.b']]
      }
      if (s === 'ohm') {
        return [['cell.pos', 'switch.a'], ['switch.b', 'rheo.a'], ['rheo.b', 'r1.a'], ['r1.b', 'ammeter.pos'], ['ammeter.neg', 'cell.neg'], ['voltmeter.pos', 'r1.a'], ['voltmeter.neg', 'r1.b']]
      }
      if (s === 'power') {
        return [['cell.pos', 'switch.a'], ['switch.b', 'bulb.a'], ['bulb.b', 'ammeter.pos'], ['ammeter.neg', 'cell.neg'], ['voltmeter.pos', 'bulb.a'], ['voltmeter.neg', 'bulb.b']]
      }
      if (s === 'electromagnet') {
        return [['cell.pos', 'switch.a'], ['switch.b', 'rheo.a'], ['rheo.b', 'ammeter.pos'], ['ammeter.neg', 'mag.a'], ['mag.b', 'cell.neg']]
      }
      return []
    }
    function compsFor() {
      var s = cur.setup
      var base = [
        { id: 'cell', type: 'source', voltage: vals.U != null ? vals.U : 3 },
        { id: 'switch', type: 'switch', closed: switchClosed },
        { id: 'ammeter', type: 'ammeter' },
        { id: 'voltmeter', type: 'voltmeter' },
      ]
      if (s === 'circuit-series' || s === 'circuit-parallel') {
        base.push({ id: 'r1', type: 'resistor', resistance: vals.R1 })
        base.push({ id: 'r2', type: 'resistor', resistance: vals.R2 })
      } else if (s === 'ohm') {
        base.push({ id: 'rheo', type: 'rheostat', resistance: vals.Rp != null ? vals.Rp : (cur.id === 'ohm-law' ? 0 : 10) })
        base.push({ id: 'r1', type: 'resistor', resistance: vals.R })
      } else if (s === 'power') {
        base.push({ id: 'bulb', type: 'bulb', resistance: vals.U / vals.I })
      } else if (s === 'electromagnet') {
        base.push({ id: 'rheo', type: 'rheostat', resistance: 0 })
        base.push({ id: 'mag', type: 'motor', resistance: 6 })
      }
      return base
    }
    /** 求解器端子 ref('r1.a') → 'r1.1'/'r1.2'(器材端口顺序) */
    function solveRef(ref) {
      var parts = ref.split('.')
      var h = H[parts[0]]
      if (!h) return null
      var ps = (h.def && h.def.ports) || []
      for (var i = 0; i < ps.length; i++) if (ps[i].id === parts[1]) return parts[0] + '.' + (i + 1)
      return null
    }
    function solved() {
      var api = vp.getApi()
      if (!api || !isCircuit()) return null
      var wires = []
      wirePairs.forEach(function (w) {
        var a = solveRef(w[0]), b = solveRef(w[1])
        if (a && b) wires.push([a, b])
      })
      return api.solveCircuit(compsFor(), wires)
    }
    function toggleSwitch() {
      switchClosed = !switchClosed
      if (H.switch) H.switch.setNeedle(switchClosed ? 1 : 0)
      W.toast(switchClosed ? '开关已闭合' : '开关已断开', 'info', 1200)
      paintWireBox()
      run()
    }

    function run() {
      var res
      try { res = cur.compute(vals) } catch (e) { res = { readouts: [], visuals: {} } }
      var v = Object.assign({}, res.visuals || {})
      // 电路项目: 没接通/开关断开 → 电表无读数, 灯不亮; 电流表读数取实际流过电流表的电流
      var r = solved()
      if (isCircuit()) {
        var ok = !!(r && r.ok)
        if (!ok) { v.needleA = 0; v.needleV = 0; v.bulbGlow = 0; v.pins = 0 }
        else {
          var Ia = r.currents && r.currents.ammeter
          var Uv = r.voltages && r.voltages.voltmeter
          if (Ia != null) v.needleA = Ia / (cur.setup === 'circuit-series' || cur.setup === 'ohm' ? 0.6 : 3)
          if (Uv != null) v.needleV = Uv / 3
          if (cur.id === 'electromagnet' && r.currents && r.currents.mag != null) {
            var strength = r.currents.mag * vals.N * (vals.core ? 1 : 0.15)
            v.pins = Math.min(24, Math.round(strength / 55))
          }
        }
        var anyI = ok ? (r.currents && r.currents.ammeter) || 0 : null
        var anyU = ok ? (r.voltages && r.voltages.voltmeter) || 0 : null
        res.readouts = ok
          ? (res.readouts || []).filter(function (rd) { return !/^电流|^电压|^干路电流|^支路电流|^线圈电流/.test(rd.label) })
          : [{ label: '提示', value: '先按参考接线把电路接通, 再闭合开关', unit: '' }]
        res.readouts.unshift({ label: '电流表示数', value: anyI == null ? '— 电路未接通' : round3(anyI), unit: anyI == null ? '' : 'A' })
        res.readouts.unshift({ label: '电压表示数', value: anyU == null ? '— 电路未接通' : round3(anyU), unit: anyU == null ? '' : 'V' })
      }
      readout.innerHTML = ''
      ;(res.readouts || []).forEach(function (rd) {
        readout.appendChild(W.h('span', { class: 'lab-read-chip' }, rd.label + ' = ' + (typeof rd.value === 'number' ? fmtNum(rd.value) : rd.value) + (rd.unit ? ' ' + rd.unit : '')))
      })
      var api = vp.getApi()
      if (!api) return
      if (H.ammeter) H.ammeter.setNeedle(v.needleA || 0)
      if (H.voltmeter) H.voltmeter.setNeedle(v.needleV || 0)
      if (H.bulb) H.bulb.setGlow(v.bulbGlow || 0)
      if (H.rheo) H.rheo.setNeedle(v.Rp != null ? (v.Rp - 10) / 10 : 0)
      if (H.lamp) H.lamp.setFlame(!!v.heat, 0.8 + (v.heat || 0) * 1.2)
      if (H.mag) {
        // 电磁铁吸起大头针(按实际通电电流)
        var THREE_ = api.three
        extra.forEach(function (m) { api.scene.remove(m); m.geometry.dispose() })
        extra = []
        var n = v.pins | 0
        var mat = new THREE_.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.7, roughness: 0.3 })
        var base = H.mag.group.position
        for (var i = 0; i < n; i++) {
          var g = new THREE_.CylinderGeometry(0.028, 0.028, 0.2, 6)
          var m = new THREE_.Mesh(g, mat)
          m.position.set(base.x + ((i % 5) - 2) * 0.13, base.y + 0.1 + Math.floor(i / 5) * 0.04, base.z + 0.38)
          m.rotation.z = (Math.random() - 0.5) * 0.5
          api.scene.add(m)
          extra.push(m)
        }
      }

      if (cur.setup === 'buoyancy') {
        if (H.block) H.block.group.position.y = 1.2 + (v.floatDepth || 0) * 3.4
        if (H.spring) H.spring.setNeedle((v.spring || 0) / 2.5 - 0.5)
        if (H.beaker) api.colorTween(H.beaker, v.rho > 1.05 ? '#cfe08a' : '#e2ecf1', 400)
      }
      if (cur.setup === 'lever' && H.lever) {
        H.lever.group.rotation.z = (v.tilt || 0) * 0.3
        if (H.hook) H.hook.group.position.x = -(v.leverL1 || 10) * 0.1
        if (H.spring) H.spring.group.position.x = (v.leverL2 || 20) * 0.1
      }
      if (cur.setup === 'lens' && H.candle) {
        api.clearPaths()
        H.candle.group.position.x = -(v.u || 30) * 0.1
        if (H.screen) H.screen.group.position.x = Math.min(6, (v.imagePos || 30) * 0.1)
        var uu = v.u || 30, vv = v.imagePos || 30
        var ox = -uu * 0.1, ix = Math.min(6, vv * 0.1)
        var imgY = -(vv / uu) * 2.2
        var fy = (2.2 * 1) / (ox + 1) // 过近焦点光线到达透镜的高度(焦距 10cm = 1 单位)
        api.drawPath([[ox, 2.2, 0], [0, 2.2, 0], [ix, imgY, 0]], 0xe0453a)
        api.drawPath([[ox, 2.2, 0], [0, 0, 0], [ix, imgY, 0]], 0x2f6fd1)
        api.drawPath([[ox, 2.2, 0], [0, fy, 0], [ix, fy, 0]], 0x2f8f46)
      }
      if (cur.setup === 'reflection' && H.candle) {
        api.clearPaths()
        H.candle.group.position.x = -(v.mirrorU || 15) * 0.1
        if (H.screen) H.screen.group.position.x = (v.mirrorU || 15) * 0.1
        var u = (v.mirrorU || 15) * 0.1
        api.drawPath([[-u, 2.4, 0], [0, 1.6, 0], [u, 2.4, 0]], 0xe0453a)
        api.drawPath([[-u, 2.4, 0], [u, 2.4, 0]], 0x999999, { opacity: 0.5 })
      }
      if (cur.setup === 'refraction' && H.laser) {
        api.clearPaths()
        var inc = ((v.incAngle || 45) * Math.PI) / 180
        var ref = ((v.refAngle || 30) * Math.PI) / 180
        api.drawPath([[-4, 4, 0], [0, 0.6, 0]], 0xe0453a)
        api.drawPath([[0, 0.6, 0], [Math.sin(ref) * 4, 0.6 - Math.cos(ref) * 4, 0]], 0x2f6fd1)
      }
      if (cur.setup === 'pressure' && H.gauge) {
        H.gauge.group.position.y = 11 + ((v.depth || 0) * 2)
      }
      if (cur.setup === 'thermal' && H.thermo) {
        // 温度计液柱跟随项目计算出的末温(比热容: 20+Δt; 焦耳定律: 按产热比例), ≥95℃ 时微气泡
        var tt = v.temp != null ? v.temp : 20 + (v.heat || 0) * 85
        H.thermo.setTemp(tt)
        api.colorTween(H.beaker, tt > 60 ? '#ffb08a' : '#e2ecf1', 600)
        if (tt >= 95) api.simmer(H.beaker, 1); else api.killFxOf(H.beaker, 'simmer')
      }
    }
    function round3(x) { return Math.round(x * 1000) / 1000 }

    buildControls()
    buildScene()

    // ---------- 拖拽绑定: 拖动器材直接改参数 ----------
    var DRAG_BIND = {
      lens: { candle: { key: 'u', from: function (p) { return -p.x * 10 } } },
      reflection: { candle: { key: 'u', from: function (p) { return -p.x * 10 } } },
      lever: {
        hook: { key: 'L1', from: function (p) { return Math.abs(p.x) * 10 } },
        spring: { key: 'L2', from: function (p) { return Math.abs(p.x) * 10 } },
      },
      buoyancy: { block: { key: 'Vdip', from: function (p) { return ((p.y - 1.2) / 3.4) * 100 } } },
      pressure: { gauge: { key: 'h', from: function (p) { return (p.y - 11) / 2 } } },
    }
    function keyOf(h) { for (var k in H) if (H[k] === h) return k; return null }
    function bindDrag(h) {
      var binds = DRAG_BIND[cur.setup]
      if (!binds || !h) return
      var k = keyOf(h)
      var b = k && binds[k]
      if (!b) return
      var inp = null
      cur.inputs.forEach(function (q) { if (q.key === b.key) inp = q })
      if (!inp) return
      var v2 = Math.max(inp.min, Math.min(inp.max, b.from(h.group.position)))
      v2 = Math.round(v2 / inp.step) * inp.step
      if (vals[b.key] === v2) return
      vals[b.key] = v2
      if (SLID[b.key]) { SLID[b.key].input.value = String(v2); SLID[b.key].out.textContent = String(v2) }
      run()
    }
    function bindHintOf(h) {
      if (isCircuit() && keyOf(h) === 'switch') return '单击开关闭合/断开'
      var binds = DRAG_BIND[cur.setup]
      var k = keyOf(h)
      if (binds && k && binds[k]) {
        var axis = binds[k].key === 'Vdip' || binds[k].key === 'h' ? 'Shift+拖动竖直升降可改变' : '拖动可同步改变'
        return axis + '参数'
      }
      return '可直接拖动调整位置' + (isCircuit() ? ' · 接线柱亮球可点击连线' : '')
    }
    var dragTh = 0
    interactCfg.onDragMove = function (h) {
      var now = performance.now()
      if (now - dragTh < 90) return
      dragTh = now
      bindDrag(h)
      if (isCircuit()) rebuildWires()
    }
    interactCfg.onDrop = function (h) {
      bindDrag(h)
      if (isCircuit()) rebuildWires()
      if (h) vp.setInfo(pickInfoEl(h, bindHintOf(h)))
    }
    interactCfg.onPick = function (h) {
      if (!h) return
      if (isCircuit() && keyOf(h) === 'switch') { toggleSwitch(); return }
      vp.setInfo(pickInfoEl(h, bindHintOf(h)))
    }
    // 电路: 点接线柱连线(修复「自由物理实验台无法接线」)
    interactCfg.onPortClick = function (h, portId) {
      if (!isCircuit()) return
      var api = vp.getApi()
      var key = keyOf(h)
      var ref = portRef(key, portId)
      if (!pendPort) {
        pendPort = ref
        if (api) api.setPortSel(h, portId)
        vp.setInfo(pickInfoEl(h, '已选中接线柱——再单击另一个接线柱完成连接'))
        return
      }
      if (pendPort === ref) { pendPort = null; if (api) api.setPortSel(null); return }
      var a = pendPort, b = ref
      pendPort = null
      if (api) api.setPortSel(null)
      var k1 = a < b ? a + '|' + b : b + '|' + a
      var exists = -1
      wirePairs.forEach(function (w, i) {
        var wk = w[0] < w[1] ? w[0] + '|' + w[1] : w[1] + '|' + w[0]
        if (wk === k1) exists = i
      })
      if (exists >= 0) {
        wirePairs.splice(exists, 1)
        W.toast('已拆除这根导线', 'info', 1200)
      } else {
        wirePairs.push([a, b])
        W.toast('已连接 1 根导线(共 ' + wirePairs.length + ' 根)', 'info', 1200)
      }
      rebuildWires()
      paintWireBox()
      run()
      vp.setInfo(pickInfoEl(h, exists >= 0 ? '已拆除导线' : '导线已接好 · 再点其它接线柱继续连接'))
    }

    vp.ready.then(function () { buildScene(); run() }).catch(function () { /* ignore */ })
  }

  // ==================== 自由生物观察台 ====================
  function buildFreeBio(panel, vp, ctx, interactCfg) {
    var H = {}          // key → handle('s:<n>' 装片 | 'c:<n>' 器材 | 'r:<rid>' 试剂瓶 | 'microscope')
    var seq = 0
    var microView = null
    var magState = null  // 放大镜观察状态(固定倍率)
    var timers = []
    var focusSlide = null // 最近操作的载玻片(六步进度跟踪对象)
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t }
    ctx.addCleanup(function () {
      if (microView) { try { microView.close() } catch (e) { /* ignore */ } microView = null }
      timers.forEach(function (t) { clearTimeout(t); clearInterval(t) })
      timers = []
    })
    var section = W.h('section', { class: 'card lab3d-bio' })
    panel.appendChild(section)

    // ---------- 识别助手 ----------
    var TOOL_ICON = {
      dropper: 'dropper', tweezers: 'move', razor: 'x', 'dissecting-needle': 'move',
      'absorb-paper': 'layers', magnifier: 'eye', 'petri-dish': 'atom', thermometer: 'bar-chart',
      'glass-rod': 'arrow-right', 'alcohol-lamp': 'flame', 'test-tube-rack': 'layers', 'black-paper': 'layers',
      microscope: 'microscope', slide: 'layers', 'cover-glass': 'layers', seeds: 'leaf', plant: 'leaf',
      'dropper-bottle': 'flask', 'beaker-100': 'flask', 'test-tube': 'flask', water: 'flask',
    }
    function shapeOf(h) { return (h && h.def && h.def.shape) || '' }
    function rxColor(rid) { var d = EQ[rid]; return (d && d.liquid && d.liquid.color) || '#e6eef2' }
    function rxName(rid) { return (EQ[rid] && EQ[rid].name) || rid }
    function matById(id) {
      for (var i = 0; i < BIO.materials.length; i++) if (BIO.materials[i].id === id) return BIO.materials[i]
      return null
    }
    function findByShape(sh) {
      var ks = Object.keys(H)
      for (var i = 0; i < ks.length; i++) if (H[ks[i]] && shapeOf(H[ks[i]]) === sh) return H[ks[i]]
      return null
    }
    function heatOf(c) { return c.__temp == null ? 20 : c.__temp }

    // ---------- 状态条 ----------
    var statusRow = W.h('div', { class: 'lab-readout', 'aria-live': 'polite' })
    section.appendChild(statusRow)
    function paintStatus() {
      statusRow.innerHTML = ''
      var mic = H.microscope
      var slide = mic && mic.__slide
      statusRow.appendChild(W.h('span', { class: 'lab-read-chip' }, mic ? (slide ? '载物台: ' + (slide.__name || '装片') : '载物台: 空') : '显微镜未上台'))
      if (slide && !slide.__covered) statusRow.appendChild(W.h('span', { class: 'lab-read-chip', style: { color: 'var(--warning)' } }, '装片未盖盖玻片'))
      var lamp = findByShape('alcohol-lamp')
      if (lamp && lamp.__lit) statusRow.appendChild(W.h('span', { class: 'lab-read-chip', style: { color: '#c0392b' } }, '酒精灯: 燃烧中'))
      var cul = findByShape('petri-dish')
      if (cul && cul.__culture) statusRow.appendChild(W.h('span', { class: 'lab-read-chip' },
        '培养皿: ' + (cul.__culture.grown ? ('已长出' + (cul.__culture.type === 'seed' ? '幼苗' : '菌落')) : (cul.__culture.water ? '培养中…' : '待加水'))))
    }

    // ---------- 临时装片六步进度 ----------
    section.appendChild(W.h('h2', { class: 'section-title lab3d-sec' }, W.icon('clipboard-list', 15), '临时装片六步'))
    var progRow = W.h('div', { class: 'lab3d-prog', role: 'list', 'aria-label': '装片制作进度' })
    section.appendChild(progRow)
    function trackedSlide() {
      if (focusSlide && focusSlide.group && focusSlide.group.parent && focusSlide.group.visible) return focusSlide
      var alt = null
      Object.keys(H).forEach(function (k) { if (!alt && isSlideH(H[k])) alt = H[k] })
      return alt
    }
    function slideProgress(s) {
      return [
        { k: '擦', ok: !!s, tip: '用纱布把载玻片擦拭干净(上台即完成)' },
        { k: '滴', ok: !!(s && s.__dripped), tip: '在载玻片中央滴一滴清水/生理盐水(滴管或试剂瓶拖上来)' },
        { k: '撕', ok: !!(s && s.__spec), tip: '用镊子撕取材料, 放到载玻片的水滴中' },
        { k: '展', ok: !!(s && s.__flattened), tip: '用解剖针把标本展平, 不重叠' },
        { k: '盖', ok: !!(s && s.__covered), tip: '镊子夹起盖玻片, 45° 缓慢盖下避免气泡' },
        { k: '染', ok: !!(s && s.__stained), tip: '盖玻片一侧滴碘液, 另一侧用吸水纸引流' },
      ]
    }
    function paintProgress() {
      progRow.innerHTML = ''
      var s = trackedSlide()
      var steps = slideProgress(s)
      steps.forEach(function (st) {
        progRow.appendChild(W.h('span', {
          class: 'lab3d-prog-step' + (st.ok ? ' ok' : ''), role: 'listitem',
          title: st.tip, 'aria-label': st.k + (st.ok ? ': 已完成' : ': 未完成'),
        }, st.ok ? W.icon('check', 11) : null, st.k))
      })
      if (s && steps.every(function (x) { return x.ok }) && !s.__praised) {
        s.__praised = true
        W.toast('临时装片制作完成(擦→滴→撕→展→盖→染) · 拖到显微镜上观察吧', 'success', 3600)
      }
    }

    // ---------- 分类面板: 装片库 / 器材库 / 材料与试剂 ----------
    var tabDefs = [
      { id: 'slides', name: '装片库', icon: 'microscope' },
      { id: 'tools', name: '器材库', icon: 'layers' },
      { id: 'mats', name: '材料与试剂', icon: 'flask' },
    ]
    var tabBtns = {}
    var tabBody = W.h('div', { class: 'lab3d-tabbody', role: 'tabpanel' })
    var tabBar = W.h('div', { class: 'lab3d-tabs', role: 'tablist', 'aria-label': '生物实验台物品分类' })
    tabDefs.forEach(function (t, i) {
      tabBtns[t.id] = W.h('button', {
        class: 'lab3d-tab' + (i === 0 ? ' on' : ''), type: 'button', role: 'tab',
        'aria-selected': i === 0 ? 'true' : 'false',
        onclick: function () { switchTab(t.id) },
      }, W.icon(t.icon, 14), t.name)
      tabBar.appendChild(tabBtns[t.id])
    })
    section.appendChild(tabBar)
    section.appendChild(tabBody)
    function chip(icon, name, sub, onclick, title) {
      return W.h('button', { class: 'lab3d-chip', type: 'button', title: title || '', onclick: onclick },
        W.h('span', { class: 'lab3d-chip-ic' }, W.icon(icon || 'layers', 14)),
        W.h('span', { class: 'lab3d-chip-tx' }, W.h('b', {}, name), sub ? W.h('i', {}, sub) : null),
        W.icon('plus', 12))
    }
    function switchTab(id) {
      tabDefs.forEach(function (t) {
        var on = t.id === id
        tabBtns[t.id].classList.toggle('on', on)
        tabBtns[t.id].setAttribute('aria-selected', on ? 'true' : 'false')
      })
      paintTab(id)
    }
    var BIO_LIB = ['microscope', 'slide', 'cover-glass', 'dropper', 'tweezers', 'dissecting-needle', 'razor', 'absorb-paper',
      'petri-dish', 'magnifier', 'beaker-100', 'test-tube', 'test-tube-rack', 'dropper-bottle', 'alcohol-lamp', 'thermometer',
      'glass-rod', 'seeds', 'plant', 'black-paper']
    function paintTab(id) {
      tabBody.innerHTML = ''
      if (id === 'slides') {
        tabBody.appendChild(W.h('p', { class: 'muted small lab3d-tab-tip' }, '成品装片点击即上台 · 拖到显微镜载物台上, 单击显微镜观察'))
        var g1 = W.h('div', { class: 'lab3d-lib' })
        BIO.slides.forEach(function (s) {
          var meta = BIO.specimens[s.spec] || {}
          g1.appendChild(chip('microscope', s.name, '点击上台', function () { addSlide(s) }, meta.note))
        })
        tabBody.appendChild(g1)
        return
      }
      if (id === 'tools') {
        tabBody.appendChild(W.h('p', { class: 'muted small lab3d-tab-tip' }, '工具拖到目标器材上使用(如: 滴管拖到试剂瓶吸液); 酒精灯单击点燃; 放大镜单击观察'))
        var g2 = W.h('div', { class: 'lab3d-lib' })
        BIO_LIB.forEach(function (id2) {
          var def = EQ[id2]
          if (!def) return
          g2.appendChild(chip(TOOL_ICON[id2] || 'layers', def.name, def.category, function () { addEquip(id2, null) }, def.note))
        })
        tabBody.appendChild(g2)
        return
      }
      tabBody.appendChild(W.h('p', { class: 'muted small lab3d-tab-tip' }, '材料可直接拖到载玻片上取材, 也可用镊子夹取/刀片切片; 培养皿可培养霉菌或种子'))
      var g3 = W.h('div', { class: 'lab3d-lib' })
      BIO.materials.forEach(function (m) {
        var eqDef = EQ[m.eq] || {}
        g3.appendChild(chip('leaf', m.name, eqDef.category === '生物试剂' ? '试剂瓶' : '材料', function () {
          if (eqDef.category === '生物试剂') addBottle(m.eq)
          else addEquip(m.eq, m.id)
        }, eqDef.note))
      })
      tabBody.appendChild(g3)
      tabBody.appendChild(W.h('p', { class: 'muted small lab3d-tab-tip' }, '其他试剂: 拖到载玻片滴加/染色, 拖到容器倒液体'))
      var g4 = W.h('div', { class: 'lab3d-lib' })
      ;['iodine-sol', 'saline', 'water'].forEach(function (rid) {
        var def = EQ[rid]
        if (!def) return
        g4.appendChild(chip('flask', def.name, '试剂', function () { addBottle(rid) }, def.note))
      })
      tabBody.appendChild(g4)
    }

    // ---------- 台面清单 ----------
    var benchBox = W.h('div', {})
    section.appendChild(benchBox)
    function benchItems() {
      var out = []
      for (var k in H) if (H[k] && H[k].group && H[k].group.parent && H[k].group.visible) out.push({ key: k, h: H[k] })
      return out
    }
    function benchMeta(h) {
      var sh = shapeOf(h)
      if (isSlideH(h)) {
        if (!h.__spec) return '空白载玻片' + (h.__dripped ? ' · 已滴水' : '')
        var st = []
        if (h.__dripped) st.push('已滴液')
        if (h.__flattened) st.push('已展平')
        st.push(h.__covered ? '已盖片' : '未盖片')
        if (h.__stained) st.push(h.__absorbed ? '已染色(吸水)' : '已染色')
        return (BIO.specimens[h.__spec] ? BIO.specimens[h.__spec].name : '装片') + ' · ' + st.join(' · ')
      }
      if (sh === 'microscope') return h.__slide ? '载物台有装片 · 单击观察' : '载物台空 · 拖装片上来'
      if (h.__specMat) {
        var m = matById(h.__specMat)
        return '材料' + (h.__sliced ? ' · 已切薄片' : '') + (h.__held ? ' · 镊子夹着' : '') + ' · ' + ((m && m.name) || '')
      }
      if (h.__rx) return '试剂 · 拖到载玻片' + (h.__rx === 'iodine-sol' ? '染色' : '滴加') + '或容器倒液'
      if (sh === 'dropper') return h.__dropper ? '已吸入: ' + rxName(h.__dropper.rid) + ' · 拖到目标上滴加' : '空滴管 · 拖到试剂瓶上吸液'
      if (sh === 'tweezers') return h.__hold ? ('夹着: ' + h.__hold.label + ' · 拖到载玻片上放置') : '空镊子 · 拖到材料/盖玻片上夹取'
      if (sh === 'razor') return '刀片 · 拖到材料上切取薄片'
      if (sh === 'dissecting-needle') return '解剖针 · 拖到有标本的载玻片上展平'
      if (sh === 'absorb-paper') return '吸水纸 · 拖到染色后的载玻片上引流吸水'
      if (sh === 'magnifier') return '放大镜 · 单击观察台面上的装片(10×)'
      if (sh === 'alcohol-lamp') return h.__lit ? '燃烧中 · 拖容器上来加热' : '未点燃 · 单击点燃'
      if (sh === 'petri-dish') {
        var cu = h.__culture
        if (!cu) return '空培养皿 · 放入面包屑/种子后加水培养'
        return cu.grown ? ('培养完成: ' + (cu.type === 'seed' ? '种子萌发' : '霉菌菌落')) : (cu.water ? '培养中…' : '已放材料 · 待加水')
      }
      if (h.__temp != null && h.__temp > 21) return Math.round(h.__temp) + ' ℃' + (h.__temp >= 100 ? ' · 沸腾' : '') + (h.__thermo ? '' : ' · 拖温度计来测量')
      if (sh === 'thermometer') return '温度计 · 拖到容器里测温度'
      if (sh === 'glass-rod') return '玻璃棒 · 拖到有液的容器里搅拌'
      if (sh === 'test-tube-rack') return '试管架 · 拖试管上来收纳'
      if (sh === 'seeds') return '种子 · 拖到培养皿里, 加水后萌发'
      if (sh === 'plant') return (h.__shaded ? '已遮光(光合作用实验) · ' : '') + '盆栽植物 · 可拖黑纸做遮光实验'
      if (sh === 'black-paper') return '黑纸 · 拖到植物叶片上遮光'
      return ((h.def && h.def.category) || '') + (liquidRatio(h) > 0.02 ? ' · 有液体' : '')
    }
    function paintBench() {
      benchBox.innerHTML = ''
      var items = benchItems()
      benchBox.appendChild(W.h('div', { class: 'row', style: { gap: '6px', marginTop: '12px', alignItems: 'center' } },
        W.icon('move', 14), W.h('b', { style: { fontSize: '13px' } }, '台面器材(' + items.length + ')'),
        W.h('span', { class: 'muted', style: { fontSize: '11.5px' } }, '拖动摆放 · 单击使用 · 点 × 收回')))
      if (!items.length) {
        benchBox.appendChild(W.h('div', { class: 'muted small', style: { marginTop: '6px' } }, '暂无器材 — 从上方分类面板挑选物品上台'))
        paintStatus(); paintProgress()
        return
      }
      var list = W.h('div', { class: 'lab3d-bench' })
      benchBox.appendChild(list)
      items.forEach(function (it) {
        var h = it.h
        var nm = (h.def && h.def.name) || it.key
        list.appendChild(W.h('div', { class: 'lab3d-bench-item' },
          W.h('span', { class: 'lab3d-bench-name', title: nm }, nm),
          W.h('span', { class: 'lab3d-bench-meta' }, benchMeta(h)),
          W.h('button', {
            class: 'lab3d-bench-x', type: 'button', title: '收回 ' + nm, 'aria-label': '收回 ' + nm,
            onclick: function () { removeHandle(it.key) },
          }, W.icon('x', 13))))
      })
      paintStatus()
      paintProgress()
    }

    section.appendChild(W.h('div', { class: 'row-wrap', style: { marginTop: '12px' } },
      W.ui.btn('重置台面', { variant: 'outline', icon: 'history', onClick: resetBench })))

    // ---------- 上台/收回 ----------
    function freeSpot(size) {
      var api = vp.getApi()
      if (!api) return { x: 1.9, y: 0, z: 0.5 }
      var r = size ? Math.max(size.w || 4, size.d || 4) * 0.05 : 0.25
      var zs = [4.2, 3.35, 2.5, 1.65, 0.8, -0.05, -0.9, -1.75, -2.6, -3.45, -4.25]
      var list = api.equipment()
      for (var i = 0; i < zs.length; i++) {
        for (var x = 6.8; x >= -6.8; x -= 0.85) {
          var ok = true
          for (var k = 0; k < list.length; k++) {
            var o = list[k]
            if (!o.group.visible) continue
            var dx = o.group.position.x - x, dz = o.group.position.z - zs[i]
            var rr = r + handleRadius(o) + 0.24
            if (dx * dx + dz * dz < rr * rr) { ok = false; break }
          }
          if (ok) return { x: x, y: 0, z: zs[i] }
        }
      }
      return { x: 1.2, y: 0, z: 3.6 }
    }
    function addEquip(id, matId) {
      var api = vp.getApi()
      if (!api) { W.toast('3D 场景尚未就绪', 'error'); return }
      var def = EQ[id] || {}
      var at = freeSpot(def.size)
      if (id === 'microscope') at = { x: 0.2, y: 0, z: -1.2 }
      if (id === 'slide') at = { x: 2.2, y: 0, z: 1.4 }
      var h = api.addEquipment(id, { position: at })
      if (matId) h.__specMat = matId
      if (id === 'slide') { h.__name = '空白载玻片'; h.setSpecimen(null); h.setCovered(false); focusSlide = h }
      var key = id === 'microscope' ? 'microscope' : 'c:' + (++seq)
      H[key] = h
      paintBench()
      W.toast((def.name || id) + ' 已上台 · ' + (id === 'slide' ? '可开始制作装片' : '可直接拖动/单击使用'), 'info', 1800)
    }
    function addBottle(rid) {
      var api = vp.getApi()
      if (!api) { W.toast('3D 场景尚未就绪', 'error'); return }
      if (H['r:' + rid]) { W.toast('这瓶试剂已经在台面上了', 'info', 1600); return }
      var n = 0
      for (var k in H) if (k.indexOf('r:') === 0) n++
      var row = Math.floor(n / 5), col = n % 5
      var at = { x: -6.6 + col * 1.15, y: 0, z: -3.6 + row * 1.05 }
      var h = api.addEquipment(rid, { position: at, liquid: { color: rxColor(rid), ratio: 0.6 } })
      h.__rx = rid
      H['r:' + rid] = h
      paintBench()
      W.toast(rxName(rid) + ' 已上台 · 拖到载玻片上' + (rid === 'iodine-sol' ? '染色' : '滴加') + ', 或拖到容器里倒液体', 'info', 2400)
    }
    function addSlide(s) {
      var api = vp.getApi()
      if (!api) { W.toast('3D 场景尚未就绪', 'error'); return }
      var meta = BIO.specimens[s.spec]
      var h = api.addEquipment('slide', { position: freeSpot(EQ.slide.size) })
      h.__spec = s.spec
      h.__name = s.name
      h.__covered = true
      h.__stained = !!s.stained
      h.setSpecimen(meta ? meta.color : '#e8f4ff')
      h.setCovered(true)
      H['s:' + (++seq)] = h
      paintBench()
      W.toast(s.name + ' 已上台 · 拖到显微镜上即可观察', 'info', 2200)
    }
    function removeHandle(key) {
      var h = H[key]
      if (!h) return
      if (h.__heatTimer) { clearInterval(h.__heatTimer); h.__heatTimer = null }
      if (h.__mounted) h.__mounted.__slide = null
      if (h.__slide) h.__slide.__mounted = null
      if (microView && (key === 'microscope' || h.__slide)) { microView.close(); microView = null }
      try { h.dispose() } catch (e) { /* ignore */ }
      delete H[key]
      if (focusSlide === h) focusSlide = null
      paintBench()
    }
    function resetBench() {
      var api = vp.getApi()
      if (microView) { microView.close(); microView = null }
      magState = null
      timers.forEach(function (t) { clearTimeout(t); clearInterval(t) })
      timers = []
      if (api) {
        Object.keys(H).forEach(function (k) { if (H[k]) { try { H[k].dispose() } catch (e) { /* ignore */ } delete H[k] } })
        api.clearPaths()
        api.clearWires()
        try { api.resetView(); api.lookAt(0, 1.2, -0.4, 10.5) } catch (e) { /* ignore */ }
      }
      seq = 0
      focusSlide = null
      addEquip('microscope')
      paintBench()
      W.toast('生物实验台已重置', 'success', 2000)
    }
    vp.setBenchReset(resetBench)

    // ---------- 显微镜 / 放大镜观察 ----------
    function mountSlide(slide, mic) {
      var api = vp.getApi()
      if (!api || !slide || !mic || !mic.parts.micro) return
      mic.group.updateWorldMatrix(true, true)
      var w = mic.parts.micro.slideSlot.getWorldPosition(new api.three.Vector3())
      slide.group.position.set(w.x, w.y, w.z)
      slide.group.rotation.set(0, mic.group.rotation.y, 0)
      if (slide.__mounted && slide.__mounted !== mic) slide.__mounted.__slide = null
      slide.__mounted = mic
      mic.__slide = slide
      focusSlide = slide
      W.toast('装片已放到载物台上 · 单击显微镜进入观察', 'info', 2200)
      vp.setInfo(pickInfoEl(mic, '装片已固定在载物台上 · 单击显微镜进入观察页'))
      paintBench()
    }
    function openMicro(mic) {
      var slide = mic.__slide
      if (!slide || !slide.group.parent) {
        mic.__slide = null
        W.toast('先把装片放到载物台上: 把载玻片/装片拖到显微镜上', 'error', 3200)
        paintBench()
        return
      }
      if (!slide.__covered) { W.toast('先用盖玻片盖好标本(把盖玻片拖到载玻片上), 再观察', 'error', 3200); return }
      if (microView) microView.close()
      var spec = slide.__spec || 'onion'
      var meta = BIO.specimens[spec] || {}
      // 观察状态由显微镜持有: 关闭后重开回到上次状态(准焦/倍数/玻片位置/光线)
      if (!mic.__microState) mic.__microState = { eyepiece: 1, objective: 0, focus: 24, sx: 0, sy: 0, light: 1 }
      microView = openMicroscope({
        host: vp.wrap.parentNode,
        slide: { name: slide.__name || meta.name || '装片', spec: spec, stained: !!slide.__stained },
        state: mic.__microState,
        reduced: reduced,
        micro: mic,
        tasks: null,
        onClose: function (via) {
          microView = null
          if (via === 'user') {
            paintBench()
            W.toast('已退出观察 · 装片仍在载物台上, 单击显微镜可继续观察', 'info', 2600)
          }
        },
      })
      W.toast('正在观察: ' + (slide.__name || meta.name) + (meta.note ? ' · ' + meta.note : ''), 'info', 3600)
    }
    function openMagnifier() {
      var mic = H.microscope
      var s = (mic && mic.__slide) || trackedSlide()
      if (!s || !s.__spec) { W.toast('台面上没有可观察的装片: 先制作临时装片, 或从装片库选一张', 'error', 3200); return }
      if (microView) microView.close()
      var spec = s.__spec || 'onion'
      var meta = BIO.specimens[spec] || {}
      if (!magState) magState = { eyepiece: 0, objective: 0, focus: 50, sx: 0, sy: 0, light: 1 }
      microView = openMicroscope({
        host: vp.wrap.parentNode,
        slide: { name: (s.__name || meta.name || '装片'), spec: spec, stained: !!s.__stained },
        state: magState,
        fixedMag: 10,
        reduced: reduced,
        micro: null,
        tasks: null,
        onClose: function (via) {
          microView = null
          if (via === 'user') W.toast('已退出放大镜观察', 'info', 1800)
        },
      })
      W.toast('放大镜观察(10×): ' + (s.__name || meta.name) + ' · 想看更细可用显微镜', 'info', 3000)
    }

    // ---------- 液体/加热/培养 ----------
    function addLiquidTo(c, color, ratio) {
      var cur = liquidRatio(c), curHex = liquidHex(c)
      var nc = cur > 0.03 ? mixHex(curHex, color, 0.45) : color
      c.setLiquid(nc, Math.min(0.85, cur + (ratio || 0.18)))
    }
    function pourBottleTo(bottle, dst) {
      var api = vp.getApi()
      var rid = bottle.__rx
      W.toast('正在把 ' + rxName(rid) + ' 倒入 ' + ((dst.def && dst.def.name) || '容器') + '…', 'info', 1600)
      animatePourTo(api, bottle, dst, {
        color: rxColor(rid),
        home: bottle.__dragFrom,
        onStream: function (d) { addLiquidTo(d, rxColor(rid), 0.22) },
      }, function () {
        paintBench()
        vp.setInfo(pickInfoEl(dst, '已倒入 ' + rxName(rid)))
      })
      backHome(bottle)
    }
    function transferLiquid(src, dst) {
      var api = vp.getApi()
      var ratio = liquidRatio(src)
      if (ratio < 0.03) { W.toast((src.def.name || '容器') + ' 里没有液体', 'error', 2000); backHome(src); return }
      var color = liquidHex(src) || '#bfe3ff'
      animatePourTo(api, src, dst, {
        color: color,
        home: src.__dragFrom,
        onStream: function (d) {
          var cur = liquidRatio(d)
          d.setLiquid(mixHex(liquidHex(d) || color, color, Math.max(0.35, ratio / Math.max(0.01, ratio + cur))), Math.min(0.9, cur + ratio * 0.8))
        },
      }, function () {
        src.setLiquid(null, 0)
        paintBench()
        vp.setInfo(pickInfoEl(dst, '液体已转入'))
      })
      backHome(src)
    }
    function startHeating(c) {
      if (c.__heatTimer) { W.toast((c.def.name || '容器') + ' 正在加热中…', 'info', 1600); return }
      if (liquidRatio(c) < 0.02) { W.toast('容器里没有液体, 先倒入液体再加热', 'error', 2400); return }
      var api = vp.getApi()
      c.__temp = heatOf(c)
      W.toast('开始加热 ' + (c.def.name || '容器') + '(外焰温度最高)…', 'info', 2200)
      var iv = setInterval(function () {
        if (!c.group || !c.group.parent) { clearInterval(iv); return }
        c.__temp = Math.min(103, heatOf(c) + 9)
        paintBench()
        if (c.__temp >= 100) {
          clearInterval(iv)
          c.__heatTimer = null
          try { api.bubbles(c, 1.2); api.steam(c, true) } catch (e) { /* ignore */ }
          W.toast((c.def.name || '液体') + ' 沸腾了(100℃)! 蒸汽出现', 'success', 3000)
        }
      }, 600)
      timers.push(iv)
      c.__heatTimer = iv
      paintBench()
    }
    function waterCulture(petri) {
      var cu = petri.__culture
      if (!cu) { W.toast('培养皿里还没有材料: 先放入面包屑(霉菌)或种子(萌发)', 'error', 2600); return }
      if (cu.water) { W.toast('培养皿已经加过水了, 等待培养…', 'info', 1800); return }
      cu.water = true
      petri.setLiquid('#dfe9dc', 0.1)
      W.toast('已加水 · 适温培养中(约 8 秒)…', 'info', 2200)
      later(function () {
        if (!petri.group || !petri.group.parent || !petri.__culture) return
        petri.__culture.grown = true
        var api = vp.getApi()
        if (petri.__culture.type === 'seed') {
          petri.setLiquid('#7fae6a', 0.08)
          if (api) { try { api.precipitate(petri, '#8fbf6a', 0.7) } catch (e) { /* ignore */ } }
          W.toast('种子萌发了! 胚根先突破种皮 · 可制作幼苗装片用显微镜观察', 'success', 4200)
        } else {
          petri.setLiquid('#8a9a4f', 0.12)
          if (api) { try { api.precipitate(petri, '#3a4a2a', 0.9) } catch (e) { /* ignore */ } }
          W.toast('面包霉菌落长出来了: 表面呈黑褐色绒毛状 · 可制作霉菌装片观察', 'success', 4200)
        }
        paintBench()
      }, reduced ? 3000 : 8000)
      paintBench()
    }

    // ---------- 载玻片操作 ----------
    function touchSlide(s) { focusSlide = s; paintBench() }
    function specimenFrom(slide, spec, name) {
      var meta = BIO.specimens[spec] || {}
      slide.__spec = spec
      slide.__name = name || meta.name || '临时装片'
      slide.setSpecimen(meta.color || '#e8f4ff')
      touchSlide(slide)
      W.toast('已把 ' + (name || meta.name || '材料') + ' 放到载玻片上 · 接着用解剖针展平, 再盖盖玻片', 'success', 2800)
    }
    function dripOnSlide(slide, rid) {
      if (rid === 'iodine-sol') {
        if (!slide.__spec) { W.toast('载玻片上还没有标本, 先取材再染色', 'error', 2400); return }
        slide.__stained = true
        slide.setSpecimen(mixHex('#' + (slide.parts.spec ? slide.parts.spec.material.color.getHexString() : 'e8f4ff'), '#6b3a12', 0.55))
        touchSlide(slide)
        W.toast('碘液染色完成 · 细胞核更清晰(可用吸水纸在另一侧引流)', 'success', 2600)
        return
      }
      var mm = BIO.materials.filter(function (x) { return x.eq === rid })
      if (mm.length) { specimenFrom(slide, mm[0].spec, (BIO.specimens[mm[0].spec] || {}).name || '临时装片'); return }
      slide.__dripped = true
      touchSlide(slide)
      W.toast('已滴加一滴' + rxName(rid) + '到载玻片中央', 'success', 2200)
    }
    function coverSlide(slide) {
      if (!slide.__spec && !slide.__dripped) { W.toast('载玻片上什么都没有: 先滴水/取材, 再盖盖玻片', 'error', 2400); return }
      if (slide.__covered) { W.toast('这张装片已经盖好盖玻片了', 'info', 1800); return }
      slide.__covered = true
      slide.setCovered(true)
      touchSlide(slide)
      W.toast('盖玻片已 45° 缓慢盖好, 无气泡', 'success', 2400)
    }

    // ---------- 拖放交互 ----------
    interactCfg.onDragStart = function (h) {
      if (h) h.__dragFrom = { x: h.group.position.x, y: h.group.position.y, z: h.group.position.z }
    }
    function backHome(h) {
      if (!h || !h.__dragFrom) return
      h.group.position.set(h.__dragFrom.x, h.__dragFrom.y, h.__dragFrom.z)
    }
    /** 落点近旁最近的载玻片(材料/盖玻片可能被邻近器材截胡时按此判定; 无则 null) */
    function nearestSlide(h) {
      return nearestWhere(h, function (o) { return isSlideH(o) })
    }
    /** 落点近旁最近的容器(不含酒精灯与载玻片; 无则 null) */
    function nearestContainer(h) {
      return nearestWhere(h, function (o) { return isContainerH(o) && shapeOf(o) !== 'alcohol-lamp' && !isSlideH(o) })
    }
    function nearestWhere(h, pred) {
      var best = null, bestD = 1e9
      Object.keys(H).forEach(function (k) {
        var s = H[k]
        if (!s || s === h || !s.group || !s.group.visible || !pred(s)) return
        var dx = s.group.position.x - h.group.position.x, dz = s.group.position.z - h.group.position.z
        var d = dx * dx + dz * dz
        if (d < bestD) { bestD = d; best = s }
      })
      return best && bestD <= 2 ? best : null
    }
    interactCfg.onDrop = function (h, target) {
      if (!h) return
      var sh = shapeOf(h)
      var slideT = (target && isSlideH(target) && target !== h) ? target : nearestSlide(h)
      var contT = (target && isContainerH(target) && target !== h && shapeOf(target) !== 'alcohol-lamp' && !isSlideH(target))
        ? target : (isSlideH(h) ? null : nearestContainer(h))
      // ① 装片 → 显微镜 / 从载物台取下
      if (isSlideH(h)) {
        if (target && shapeOf(target) === 'microscope') { mountSlide(h, target); return true }
        if (h.__mounted) { h.__mounted.__slide = null; h.__mounted = null; h.group.position.y = 0; paintBench(); return true }
      }
      // ② 胶头滴管: 吸液 → 滴加
      if (sh === 'dropper') {
        if (target && target.__rx) {
          h.__dropper = { rid: target.__rx }
          W.toast('滴管已吸入 ' + rxName(target.__rx) + ' · 拖到载玻片/容器上滴加', 'success', 2400)
          backHome(h); paintBench(); return true
        }
        if (!h.__dropper) {
          W.toast('空滴管: 先把它拖到试剂瓶上吸液', 'error', 2200)
          backHome(h); return true
        }
        var rid = h.__dropper.rid
        if (slideT) { dripOnSlide(slideT, rid); h.__dropper = null; backHome(h); paintBench(); return true }
        if (contT) {
          addLiquidTo(contT, rxColor(rid), 0.12)
          h.__dropper = null
          W.toast('已滴入 ' + rxName(rid) + ' · 滴管已空', 'success', 2000)
          backHome(h); paintBench(); return true
        }
        W.toast('把滴管拖到载玻片或容器上滴加', 'info', 1800)
        backHome(h); return true
      }
      // ③ 镊子: 夹材料/盖玻片 → 放置
      if (sh === 'tweezers') {
        if (target && target.__specMat && target !== h) {
          h.__hold = { mat: target, label: ((matById(target.__specMat) || {}).name || '材料') }
          target.__held = true
          W.toast('镊子已夹起 ' + h.__hold.label + ' · 拖到载玻片上放置', 'success', 2400)
          backHome(h); paintBench(); return true
        }
        if (target && shapeOf(target) === 'cover-glass') {
          h.__hold = { cover: target, label: '盖玻片' }
          target.setVisible(false)
          W.toast('镊子已夹起盖玻片 · 拖到有标本的载玻片上盖好', 'success', 2400)
          backHome(h); paintBench(); return true
        }
        if (h.__hold && h.__hold.mat && slideT) {
          var m = matById(h.__hold.mat.__specMat) || {}
          specimenFrom(slideT, m.spec || 'onion', (BIO.specimens[m.spec] || {}).name || '临时装片')
          if (h.__hold.mat.__sliced) slideT.__name = (slideT.__name || '装片') + '(切片)'
          h.__hold.mat.__held = false
          h.__hold = null
          backHome(h); paintBench(); return true
        }
        if (h.__hold && h.__hold.cover && slideT) {
          if (!slideT.__spec && !slideT.__dripped) {
            h.__hold.cover.setVisible(true)
            h.__hold.cover.group.position.set(h.group.position.x, 0, h.group.position.z)
            W.toast('载玻片上还没有标本, 先取材/滴水再盖片(盖玻片已放回台面)', 'error', 2800)
            h.__hold = null
            backHome(h); paintBench(); return true
          }
          coverSlide(slideT)
          h.__hold = null
          backHome(h); paintBench(); return true
        }
        if (h.__hold && h.__hold.cover && !slideT) {
          h.__hold.cover.setVisible(true)
          h.__hold.cover.group.position.set(h.group.position.x, 0, h.group.position.z)
          h.__hold = null
          W.toast('盖玻片已放回台面', 'info', 1800)
          backHome(h); paintBench(); return true
        }
        W.toast(h.__hold ? '把镊子拖到载玻片上放置' : '用镊子夹取材料或盖玻片: 拖到它们上面', 'info', 2000)
        backHome(h); return true
      }
      // ④ 刀片: 切薄片
      if (sh === 'razor') {
        if (target && target.__specMat) {
          target.__sliced = true
          W.toast('已用刀片切下 ' + ((matById(target.__specMat) || {}).name || '材料') + ' 薄片 · 用镊子夹取放到载玻片上', 'success', 2800)
        } else {
          W.toast('把刀片拖到材料(洋葱/叶片/面包屑)上切取薄片', 'info', 2000)
        }
        backHome(h); paintBench(); return true
      }
      // ⑤ 解剖针: 展平
      if (sh === 'dissecting-needle') {
        if (slideT && slideT.__spec) {
          slideT.__flattened = true
          touchSlide(slideT)
          W.toast('解剖针已把标本展平, 不重叠', 'success', 2200)
        } else {
          W.toast('把解剖针拖到有标本的载玻片上展平标本', 'info', 2000)
        }
        backHome(h); paintBench(); return true
      }
      // ⑥ 吸水纸: 引流吸水
      if (sh === 'absorb-paper') {
        if (slideT && (slideT.__stained || slideT.__dripped)) {
          slideT.__absorbed = true
          if (slideT.__stained) slideT.setSpecimen(mixHex('#' + (slideT.parts.spec ? slideT.parts.spec.material.color.getHexString() : 'e8f4ff'), '#f4f0e6', 0.22))
          touchSlide(slideT)
          W.toast('吸水纸引流: 多余染液被吸走, 染色均匀 · 装片可以观察了', 'success', 2600)
        } else {
          W.toast('把吸水纸拖到染色后的载玻片边缘(另一侧滴碘液, 吸水纸引流)', 'info', 2400)
        }
        backHome(h); paintBench(); return true
      }
      // ⑦ 温度计: 测温
      if (sh === 'thermometer') {
        if (contT) {
          contT.__thermo = true
          W.toast((contT.def.name || '容器') + ' 当前温度: ' + Math.round(heatOf(contT)) + ' ℃' + (heatOf(contT) >= 100 ? '(沸腾)' : ''), 'success', 2600)
          vp.setInfo(pickInfoEl(contT, '温度 ' + Math.round(heatOf(contT)) + ' ℃'))
        } else {
          W.toast('把温度计拖到盛有液体的容器上测温度', 'info', 2000)
        }
        backHome(h); paintBench(); return true
      }
      // ⑧ 玻璃棒: 搅拌
      if (sh === 'glass-rod') {
        if (contT && liquidRatio(contT) > 0.02) {
          W.toast('已用玻璃棒搅拌 ' + (contT.def.name || '容器') + ' · 混合均匀', 'success', 2200)
        } else {
          W.toast('把玻璃棒拖到有液体的容器里搅拌', 'info', 2000)
        }
        backHome(h); paintBench(); return true
      }
      // ⑨ 放大镜: 拖到装片上观察
      if (sh === 'magnifier') {
        if (slideT) { openMagnifier(); } else { W.toast('把放大镜拖到装片上, 或单击放大镜观察', 'info', 2000) }
        backHome(h); return true
      }
      // ⑩ 材料 → 载玻片(直接取材) / 培养皿
      if (h.__specMat) {
        var mm = matById(h.__specMat) || {}
        if (slideT) {
          specimenFrom(slideT, mm.spec || 'onion', (BIO.specimens[mm.spec] || {}).name || '临时装片')
          if (h.__sliced) slideT.__name = (slideT.__name || '装片') + '(切片)'
          backHome(h); paintBench(); return true
        }
        var petri = target && shapeOf(target) === 'petri-dish' ? target : null
        if (petri) {
          if (!petri.__culture) petri.__culture = { type: 'mold', water: false, grown: false }
          W.toast('材料已放入培养皿 · 再拖清水/试剂瓶到培养皿上加水, 开始培养', 'success', 3000)
          backHome(h); paintBench(); return true
        }
        W.toast('材料拖到载玻片上取材, 或拖到培养皿里培养', 'info', 2200)
        backHome(h); paintBench(); return true
      }
      // ⑪ 试剂瓶 → 载玻片 / 培养皿 / 容器
      if (h.__rx) {
        if (slideT) { dripOnSlide(slideT, h.__rx); backHome(h); paintBench(); return true }
        var petri2 = target && shapeOf(target) === 'petri-dish' ? target : null
        if (petri2) { waterCulture(petri2); backHome(h); paintBench(); return true }
        if (contT) { pourBottleTo(h, contT); return true }
        W.toast('把试剂拖到载玻片上滴加/染色, 或拖到容器里倒液体', 'info', 2200)
        backHome(h); return true
      }
      // ⑫ 容器 → 容器倒液体 / 到酒精灯上加热
      if (isContainerH(h) && sh !== 'alcohol-lamp' && !isSlideH(h)) {
        if (target && shapeOf(target) === 'alcohol-lamp') {
          if (!target.__lit) { W.toast('酒精灯还没有点燃: 先单击酒精灯点燃, 再拖容器来加热', 'error', 3000) }
          else startHeating(h)
          backHome(h); return true
        }
        if (contT) { transferLiquid(h, contT); return true }
      }
      // ⑬ 试管 → 试管架收纳
      if (sh === 'test-tube' && target && shapeOf(target) === 'test-tube-rack') {
        var slot = target.__slots || 0
        target.__slots = slot + 1
        h.group.position.set(target.group.position.x - 0.53 + (slot % 6) * 0.21, 0.06, target.group.position.z)
        h.__dragFrom = { x: h.group.position.x, y: 0.06, z: h.group.position.z }
        W.toast('试管已放入试管架', 'success', 1800)
        paintBench(); return true
      }
      // ⑭ 种子器材 → 培养皿
      if (sh === 'seeds' && target && shapeOf(target) === 'petri-dish') {
        if (!target.__culture) target.__culture = { type: 'seed', water: false, grown: false }
        W.toast('种子已放入培养皿 · 再拖清水瓶到培养皿上加水, 开始萌发实验', 'success', 3000)
        backHome(h); paintBench(); return true
      }
      // ⑮ 黑纸 → 植物遮光
      if (sh === 'black-paper' && target && shapeOf(target) === 'plant') {
        target.__shaded = true
        W.toast('已用黑纸遮住叶片一部分 · 光照数小时后脱色→滴碘液: 见光部分变蓝(淀粉), 遮光部分不变蓝', 'success', 4200)
        vp.setInfo(pickInfoEl(target, '遮光实验装置完成(检验光合作用需要光)'))
        backHome(h); paintBench(); return true
      }
      // ⑯ 盖玻片直接拖到载玻片
      if (sh === 'cover-glass' && slideT) {
        if (!slideT.__spec && !slideT.__dripped) { W.toast('先放标本/滴水再盖盖玻片', 'error', 2200); backHome(h); return true }
        if (slideT.__covered) { W.toast('这张装片已经盖好盖玻片了', 'info', 1800); backHome(h); return true }
        coverSlide(slideT)
        h.setVisible(false)
        paintBench(); return true
      }
      vp.setInfo(pickInfoEl(h, benchMeta(h)))
    }
    interactCfg.onPick = function (h) {
      if (!h) return
      var sh = shapeOf(h)
      if (sh === 'microscope') { openMicro(h); return }
      if (sh === 'magnifier') { openMagnifier(); return }
      if (sh === 'alcohol-lamp') {
        h.__lit = !h.__lit
        try { h.setFlame(h.__lit, 1) } catch (e) { /* ignore */ }
        W.toast(h.__lit ? '酒精灯已点燃(用外焰加热)' : '酒精灯已用灯帽盖灭', h.__lit ? 'success' : 'info', 2000)
        paintStatus(); paintBench()
        return
      }
      if (isSlideH(h)) focusSlide = h
      vp.setInfo(pickInfoEl(h, benchMeta(h) + ' · ' + usageOf(h)))
      paintProgress()
    }
    /** 单击器材时的用法提示(所有器材都有真实用途, 不再是摆设) */
    function usageOf(h) {
      var sh = shapeOf(h)
      var u = {
        'cover-glass': '拖到有标本的载玻片上盖片',
        dropper: '先拖到试剂瓶上吸液, 再拖到目标上滴加',
        tweezers: '拖到材料/盖玻片上夹取, 再拖到载玻片上放置',
        razor: '拖到材料上切取薄片',
        'dissecting-needle': '拖到有标本的载玻片上展平',
        'absorb-paper': '拖到染色后的载玻片上引流吸水',
        magnifier: '单击用放大镜观察装片(10×)',
        'petri-dish': '放入面包屑/种子后拖水瓶加水培养',
        'alcohol-lamp': '单击点燃/盖灭; 点燃后拖容器来加热',
        thermometer: '拖到容器上测温度',
        'glass-rod': '拖到有液体的容器里搅拌',
        'test-tube-rack': '拖试管上来收纳',
        seeds: '拖到培养皿里做萌发实验',
        plant: '拖黑纸到叶片上做遮光实验',
        'black-paper': '拖到植物叶片上遮光',
      }
      return u[sh] || (h.def && (h.def.note || h.def.category)) || '拖动摆放'
    }

    paintTab('slides')
    paintBench()
    vp.ready.then(function () {
      addEquip('microscope')
      try { vp.getApi().lookAt(0, 1.2, -0.4, 10.5) } catch (e) { /* ignore */ }
      paintBench()
    }).catch(function () { /* ignore */ })
  }
})()
