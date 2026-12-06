// 3D 实验台 · 器材库 / 化学反应库 / 物理项目库
// 纯数据 + 纯函数, 不依赖 THREE(供 2D 降级与自由探究台复用)
// 结构:
//   WGZX_LAB3D_EQUIPMENT: { <id>: {name, category, shape, size:{w,h,d}(cm), material,
//     liquid?:{capacityMl, color}, ports?:[{id,type,pos:[x,y,z](cm)}], heat?:{maxTemp,flamePoint},
//     marks?:'graduation'|'scale'|'', note} }
//   WGZX_LAB3D_CHEM: [{id, title, reactants[], catalyst?, condition, products[], equation,
//     phenomenon:{gas, gasColor, precipitate:{color}, colorChange:{from,to}, temp, light, sound},
//     note, kpTitle}]
//   WGZX_LAB3D_PHYS: [{id, title, setup, inputs[], compute(inputs)→{readouts[], visuals{}},
//     formula, note, kpTitle}]
;(function () {
  'use strict'

  // ---------- 器材构造助手(保持纯数据形态) ----------
  function E(name, category, shape, w, h, d, material, extra) {
    var o = { name: name, category: category, shape: shape, size: { w: w, h: h, d: d }, material: material }
    if (extra) for (var k in extra) o[k] = extra[k]
    return o
  }
  /** 试剂瓶: 统一小瓶 + 液体/固体颜色 */
  function R(name, color, extra) {
    var o = E(name, '试剂', 'reagent', 4, 9, 4, 'glass', {
      liquid: { capacityMl: 100, color: color },
      ports: [{ id: 'mouth', type: 'tube', pos: [0, 9, 0] }],
      note: '可向容器中滴加的药品',
    })
    if (extra) for (var k in extra) o[k] = extra[k]
    return o
  }

  var EQUIPMENT = {
    // ================= 玻璃容器 =================
    'test-tube': E('试管', '玻璃容器', 'test-tube', 1.6, 15, 1.6, 'glass', {
      liquid: { capacityMl: 12, color: '#e6eef2' },
      ports: [{ id: 'mouth', type: 'tube', pos: [0, 15, 0] }],
      heat: { maxTemp: 600, flamePoint: '可直火加热(液体不超过 1/3)' },
      note: '盛少量试剂, 加热时管口略向下倾斜',
    }),
    'test-tube-20': E('试管(20×200mm)', '玻璃容器', 'test-tube', 2, 20, 2, 'glass', {
      liquid: { capacityMl: 25, color: '#e6eef2' },
      ports: [{ id: 'mouth', type: 'tube', pos: [0, 20, 0] }],
      heat: { maxTemp: 600, flamePoint: '可直火加热' },
      note: '加热固体时管口略向下倾斜, 防冷凝水回流',
    }),
    'beaker-100': E('烧杯(100mL)', '玻璃容器', 'beaker', 5, 7, 5, 'glass', {
      liquid: { capacityMl: 100, color: '#e6eef2' },
      ports: [{ id: 'mouth', type: 'tube', pos: [0, 7, 0] }],
      heat: { maxTemp: 400, flamePoint: '需垫石棉网加热' },
      marks: 'graduation',
      note: '配制溶液、溶解、反应容器',
    }),
    'beaker-250': E('烧杯(250mL)', '玻璃容器', 'beaker', 7, 9.5, 7, 'glass', {
      liquid: { capacityMl: 250, color: '#e6eef2' },
      ports: [{ id: 'mouth', type: 'tube', pos: [0, 9.5, 0] }],
      heat: { maxTemp: 400, flamePoint: '需垫石棉网加热' },
      marks: 'graduation',
      note: '常用反应容器, 加热需垫石棉网',
    }),
    'flask-conical': E('锥形瓶', '玻璃容器', 'flask-conical', 8.5, 14, 8.5, 'glass', {
      liquid: { capacityMl: 150, color: '#e6eef2' },
      ports: [{ id: 'mouth', type: 'tube', pos: [0, 14, 0] }],
      heat: { maxTemp: 400, flamePoint: '需垫石棉网加热' },
      note: '滴定/振荡容器, 液体不易溅出',
    }),
    'flask-flat': E('平底烧瓶', '玻璃容器', 'flask-flat', 9, 15, 9, 'glass', {
      liquid: { capacityMl: 250, color: '#e6eef2' },
      ports: [{ id: 'mouth', type: 'tube', pos: [0, 15, 0] }],
      heat: { maxTemp: 400, flamePoint: '需垫石棉网加热' },
      note: '可作反应容器, 平底放置稳当',
    }),
    'flask-round': E('圆底烧瓶', '玻璃容器', 'flask-round', 9, 14, 9, 'glass', {
      liquid: { capacityMl: 250, color: '#e6eef2' },
      ports: [{ id: 'mouth', type: 'tube', pos: [0, 14, 0] }],
      heat: { maxTemp: 450, flamePoint: '需垫石棉网+铁圈加热' },
      note: '加热液体常用, 需铁圈承托',
    }),
    'gas-bottle': E('集气瓶', '玻璃容器', 'gas-bottle', 5.5, 10, 5.5, 'glass', {
      liquid: { capacityMl: 250, color: '#e6eef2' },
      ports: [{ id: 'mouth', type: 'tube', pos: [0, 10, 0] }],
      note: '收集气体, 瓶口磨砂配毛玻璃片',
    }),
    'cylinder-10': E('量筒(10mL)', '玻璃容器', 'cylinder', 1.6, 14, 1.6, 'glass', {
      liquid: { capacityMl: 10, color: '#e6eef2' },
      marks: 'graduation',
      note: '量取小体积液体, 只能量不能配/加热',
    }),
    'cylinder-50': E('量筒(50mL)', '玻璃容器', 'cylinder', 4, 25, 4, 'glass', {
      liquid: { capacityMl: 50, color: '#e6eef2' },
      marks: 'graduation',
      note: '量取液体体积, 视线与凹液面最低处相平',
    }),
    'cylinder-100': E('量筒(100mL)', '玻璃容器', 'cylinder', 5.5, 28, 5.5, 'glass', {
      liquid: { capacityMl: 100, color: '#e6eef2' },
      marks: 'graduation',
      note: '量取液体体积, 量程略大于所需体积',
    }),
    'evaporating-dish': E('蒸发皿', '玻璃容器', 'evaporating-dish', 8, 4, 8, 'ceramic', {
      liquid: { capacityMl: 60, color: '#e6eef2' },
      heat: { maxTemp: 800, flamePoint: '可直火加热' },
      note: '蒸发结晶, 用坩埚钳取放',
    }),
    'watch-glass': E('表面皿', '玻璃容器', 'watch-glass', 8, 1.5, 8, 'glass', { note: '盖烧杯/放少量固体观察' }),
    'petri-dish': E('培养皿', '玻璃容器', 'petri-dish', 9, 2.2, 9, 'glass', {
      liquid: { capacityMl: 40, color: '#e6eef2' },
      note: '微生物/种子培养, 平板培养',
    }),
    'dropper-bottle': E('滴瓶', '玻璃容器', 'dropper-bottle', 3, 8, 3, 'glass', {
      liquid: { capacityMl: 30, color: '#c084fc' },
      ports: [{ id: 'mouth', type: 'tube', pos: [0, 8, 0] }],
      note: '盛放指示剂等少量液体, 配胶头滴管',
    }),
    'reagent-bottle': E('试剂瓶(500mL)', '玻璃容器', 'reagent-bottle', 5.5, 13, 5.5, 'glass', {
      liquid: { capacityMl: 500, color: '#e6eef2' },
      ports: [{ id: 'mouth', type: 'tube', pos: [0, 13, 0] }],
      note: '贮存液体试剂, 标签朝向手心',
    }),
    'alcohol-lamp': E('酒精灯', '玻璃容器', 'alcohol-lamp', 7, 10, 7, 'glass', {
      heat: { maxTemp: 600, flamePoint: '外焰温度最高, 用火柴点燃' },
      ports: [{ id: 'flame', type: 'heat', pos: [0, 10, 0] }],
      note: '热源; 禁止用燃着的酒精灯引燃另一盏, 用灯帽盖灭',
    }),
    'drying-tube': E('干燥管', '玻璃容器', 'drying-tube', 1.8, 12, 1.8, 'glass', {
      note: '装干燥剂, 干燥气体',
    }),
    'u-tube': E('U形管', '玻璃容器', 'u-tube', 6, 10, 2, 'glass', {
      liquid: { capacityMl: 30, color: '#e6eef2' },
      note: '可作简易压强计/洗气装置',
    }),
    'tube-clamp': E('试管夹(木质)', '支撑夹持', 'tube-clamp', 2, 18, 2, 'wood', {
      note: '夹持试管, 从底部往上套, 夹在距管口 1/3 处',
    }),
    'glass-rod': E('玻璃棒', '玻璃容器', 'glass-rod', 0.6, 20, 0.6, 'glass', {
      note: '搅拌、引流、蘸取液体',
    }),
    'dropper': E('胶头滴管', '玻璃容器', 'dropper', 1.2, 9, 1.2, 'glass', {
      note: '滴加少量液体, 垂直悬空滴加, 不伸入容器',
    }),
    'funnel': E('漏斗', '玻璃容器', 'funnel', 8, 8, 8, 'glass', {
      ports: [{ id: 'neck', type: 'tube', pos: [0, 0, 0] }],
      note: '过滤(一贴二低三靠)或加液',
    }),
    'funnel-long': E('长颈漏斗', '玻璃容器', 'funnel-long', 7, 17, 7, 'glass', {
      ports: [{ id: 'neck', type: 'tube', pos: [0, 0, 0] }],
      note: '制气装置中随时加液, 下端须插入液面下形成液封',
    }),
    'funnel-separating': E('分液漏斗', '玻璃容器', 'funnel-separating', 7, 17, 7, 'glass', {
      liquid: { capacityMl: 100, color: '#e6eef2' },
      ports: [{ id: 'neck', type: 'tube', pos: [0, 0, 0] }],
      note: '控制加液速率, 可分液',
    }),
    'delivery-tube': E('导管(带单孔塞)', '玻璃容器', 'delivery-tube', 1.2, 14, 1.2, 'glass', {
      ports: [{ id: 'a', type: 'tube', pos: [0, 14, 0] }, { id: 'b', type: 'tube', pos: [4, 14, 0] }],
      note: '导出气体, 连接发生装置与收集装置',
    }),
    'delivery-tube-2': E('导管(带双孔塞)', '玻璃容器', 'delivery-tube-2', 1.2, 14, 1.2, 'glass', {
      ports: [{ id: 'a', type: 'tube', pos: [0, 14, 0] }, { id: 'b', type: 'tube', pos: [4, 14, 0] }],
      note: '配长颈漏斗, 用于固液不加热型制气',
    }),
    'water-trough': E('水槽', '玻璃容器', 'water-trough', 28, 11, 18, 'glass', {
      liquid: { capacityMl: 3000, color: '#e2ecf1' },
      note: '排水法收集气体',
    }),

    // ================= 支撑夹持 =================
    'stand': E('铁架台(含铁圈/铁夹)', '支撑夹持', 'stand', 20, 40, 12, 'metal', {
      ports: [{ id: 'clamp', type: 'hold', pos: [0, 30, 0] }, { id: 'ring', type: 'hold', pos: [0, 18, 0] }],
      note: '固定/承托容器, 铁夹夹在距管口 1/3 处',
    }),
    'test-tube-rack': E('试管架', '支撑夹持', 'test-tube-rack', 18, 6, 8, 'wood', { note: '放置试管, 保持竖直' }),
    'crucible-tongs': E('坩埚钳', '支撑夹持', 'crucible-tongs', 2, 20, 2, 'metal', { note: '夹取热的蒸发皿/坩埚' }),
    'tweezers': E('镊子', '支撑夹持', 'tweezers', 1.2, 12, 1.2, 'metal', { note: '夹取块状药品/盖玻片' }),
    'spatula': E('药匙', '支撑夹持', 'spatula', 1.6, 12, 1.6, 'metal', { note: '取用粉末状药品, 用后擦净' }),
    'wire-gauze': E('石棉网', '支撑夹持', 'wire-gauze', 12, 0.4, 12, 'metal', { note: '使烧杯受热均匀, 防止炸裂' }),
    'tripod': E('三脚架', '支撑夹持', 'tripod', 12, 12, 12, 'metal', { note: '承托石棉网/蒸发皿' }),
    'combustion-spoon': E('燃烧匙', '支撑夹持', 'combustion-spoon', 1.8, 18, 1.8, 'metal', {
      ports: [{ id: 'spoon', type: 'heat', pos: [0, 18, 0] }],
      note: '盛放可燃物伸入集气瓶',
    }),
    'test-tube-brush': E('试管刷', '支撑夹持', 'test-tube-brush', 1.6, 16, 1.6, 'wood', { note: '洗涤试管, 刷洗时转动' }),

    // ================= 热学与力学 =================
    'thermometer': E('温度计', '热学力学', 'thermometer', 0.9, 20, 0.9, 'glass', {
      marks: 'graduation',
      note: '测温度, 玻璃泡全部浸入液体, 不碰壁不碰底',
    }),
    'balance': E('托盘天平(含砝码)', '热学力学', 'balance', 30, 14, 16, 'metal', {
      ports: [{ id: 'pan-l', type: 'hold', pos: [-10, 14, 0] }, { id: 'pan-r', type: 'hold', pos: [10, 14, 0] }],
      note: '称质量: 放平→游码归零→调平衡螺母→左物右码',
    }),
    'spring-scale': E('弹簧测力计', '热学力学', 'spring-scale', 3, 20, 2, 'plastic', {
      marks: 'scale',
      note: '测力: 使用前校零, 拉力方向沿弹簧轴线',
    }),
    'ruler': E('刻度尺', '热学力学', 'ruler', 20, 2.5, 0.3, 'plastic', { marks: 'scale', note: '测长度, 视线与刻度垂直' }),
    'pulley': E('滑轮组', '热学力学', 'pulley', 10, 14, 4, 'metal', {
      ports: [{ id: 'hook', type: 'hold', pos: [0, 0, 0] }],
      note: '改变力的方向/省力, n 段绳承担物重',
    }),
    'hook-weight': E('钩码', '热学力学', 'hook-weight', 2, 4, 2, 'metal', { note: '每个 0.5N, 提供已知力' }),
    'lever': E('杠杆尺', '热学力学', 'lever', 50, 3, 3, 'wood', {
      ports: [{ id: 'fulcrum', type: 'hold', pos: [0, 3, 0] }],
      note: '探究杠杆平衡条件 F1L1=F2L2, 支点在中间',
    }),
    'pressure-gauge': E('压强计(U形管)', '热学力学', 'pressure-gauge', 10, 20, 4, 'glass', {
      liquid: { capacityMl: 20, color: '#ef7d7d' },
      note: '探究液体内部压强, 液面高度差表示压强大小',
    }),
    'hydrometer': E('密度计', '热学力学', 'hydrometer', 2, 18, 2, 'glass', { note: '测液体密度, 漂浮时 F浮=G' }),

    // ================= 电学 =================
    'battery': E('干电池(1.5V)', '电学', 'battery', 1.6, 5, 1.6, 'metal', {
      ports: [{ id: 'pos', type: 'terminal', pos: [0, 5, 0] }, { id: 'neg', type: 'terminal', pos: [0, 0, 0] }],
      note: '电压 1.5V, 串联可得 3V/4.5V',
    }),
    'battery-pack': E('电池组(3V)', '电学', 'battery-pack', 6, 4, 4, 'metal', {
      ports: [{ id: 'pos', type: 'terminal', pos: [2.4, 4, 0] }, { id: 'neg', type: 'terminal', pos: [-2.4, 4, 0] }],
      note: '两节干电池串联, 电压 3V',
    }),
    'switch': E('开关', '电学', 'switch', 6, 1.6, 3, 'plastic', {
      ports: [{ id: 'a', type: 'terminal', pos: [-2.4, 1.6, 0] }, { id: 'b', type: 'terminal', pos: [2.4, 1.6, 0] }],
      note: '控制电路通断, 连接时须断开',
    }),
    'bulb-25': E('小灯泡(2.5V)', '电学', 'bulb', 2.6, 5, 2.6, 'glass', {
      ports: [{ id: 'a', type: 'terminal', pos: [-1, 0, 0] }, { id: 'b', type: 'terminal', pos: [1, 0, 0] }],
      note: '额定电压 2.5V, 正常发光时约 0.3A',
    }),
    'bulb-38': E('小灯泡(3.8V)', '电学', 'bulb', 2.6, 5, 2.6, 'glass', {
      ports: [{ id: 'a', type: 'terminal', pos: [-1, 0, 0] }, { id: 'b', type: 'terminal', pos: [1, 0, 0] }],
      note: '额定电压 3.8V',
    }),
    'resistor-5': E('定值电阻(5Ω)', '电学', 'resistor', 6, 1.6, 1.6, 'ceramic', {
      ports: [{ id: 'a', type: 'terminal', pos: [-2.6, 0.8, 0] }, { id: 'b', type: 'terminal', pos: [2.6, 0.8, 0] }],
      note: '5Ω 定值电阻',
    }),
    'resistor-10': E('定值电阻(10Ω)', '电学', 'resistor', 6, 1.6, 1.6, 'ceramic', {
      ports: [{ id: 'a', type: 'terminal', pos: [-2.6, 0.8, 0] }, { id: 'b', type: 'terminal', pos: [2.6, 0.8, 0] }],
      note: '10Ω 定值电阻',
    }),
    'resistor-20': E('定值电阻(20Ω)', '电学', 'resistor', 6, 1.6, 1.6, 'ceramic', {
      ports: [{ id: 'a', type: 'terminal', pos: [-2.6, 0.8, 0] }, { id: 'b', type: 'terminal', pos: [2.6, 0.8, 0] }],
      note: '20Ω 定值电阻',
    }),
    'rheostat': E('滑动变阻器', '电学', 'rheostat', 16, 6, 6, 'metal', {
      ports: [
        { id: 'a', type: 'terminal', pos: [-6.4, 1, 0] }, { id: 'b', type: 'terminal', pos: [6.4, 1, 0] },
        { id: 'c', type: 'terminal', pos: [-6.4, 6, 0] }, { id: 'd', type: 'terminal', pos: [6.4, 6, 0] },
      ],
      note: '「一上一下」接入, 闭合开关前滑片移到阻值最大端',
    }),
    'ammeter': E('电流表', '电学', 'ammeter', 10, 12, 6, 'plastic', {
      ports: [
        { id: 'pos', type: 'terminal', pos: [-3, 1, 2] }, { id: 'neg', type: 'terminal', pos: [-1, 1, 2] },
        { id: 'neg2', type: 'terminal', pos: [1, 1, 2] },
      ],
      marks: 'scale',
      note: '串联接入, 电流正进负出, 量程 0~0.6A/0~3A',
    }),
    'voltmeter': E('电压表', '电学', 'voltmeter', 10, 12, 6, 'plastic', {
      ports: [
        { id: 'pos', type: 'terminal', pos: [-3, 1, 2] }, { id: 'neg', type: 'terminal', pos: [-1, 1, 2] },
        { id: 'neg2', type: 'terminal', pos: [1, 1, 2] },
      ],
      marks: 'scale',
      note: '并联在被测元件两端, 量程 0~3V/0~15V',
    }),
    'wire': E('导线(若干)', '电学', 'wire', 10, 0.6, 0.6, 'rubber', { note: '连接电路, 接线柱顺时针拧紧' }),
    'motor': E('小电动机', '电学', 'motor', 5, 6, 4, 'metal', {
      ports: [{ id: 'a', type: 'terminal', pos: [-1.6, 1, 0] }, { id: 'b', type: 'terminal', pos: [1.6, 1, 0] }],
      note: '通电转动, 电能→机械能',
    }),
    'electromagnet': E('电磁铁(铁钉+线圈)', '电学', 'electromagnet', 4, 10, 4, 'metal', {
      ports: [{ id: 'a', type: 'terminal', pos: [-1.4, 1, 0] }, { id: 'b', type: 'terminal', pos: [1.4, 1, 0] }],
      note: '电流越大、匝数越多, 磁性越强',
    }),
    'galvanometer': E('灵敏电流计', '电学', 'galvanometer', 10, 12, 6, 'plastic', {
      ports: [{ id: 'pos', type: 'terminal', pos: [-3, 1, 2] }, { id: 'neg', type: 'terminal', pos: [-1, 1, 2] }],
      marks: 'scale',
      note: '检测微小电流(电磁感应实验)',
    }),

    // ================= 光学 =================
    'optical-bench': E('光具座', '光学', 'optical-bench', 60, 4, 8, 'metal', {
      note: '固定蜡烛/透镜/光屏位置, 带刻度',
    }),
    'lens-convex': E('凸透镜(f=10cm)', '光学', 'lens-convex', 8, 8, 1, 'glass', {
      note: '会聚光线, 成像规律随物距变化',
    }),
    'lens-concave': E('凹透镜', '光学', 'lens-concave', 8, 8, 1, 'glass', { note: '发散光线, 只成正立缩小虚像' }),
    'plane-mirror': E('平面镜', '光学', 'plane-mirror', 8, 10, 0.6, 'glass', { note: '成像: 等大、正立、虚像、像物对称' }),
    'screen': E('光屏', '光学', 'screen', 10, 12, 1, 'wood', { note: '承接实像' }),
    'laser': E('激光笔', '光学', 'laser', 2, 14, 2, 'metal', { note: '提供一束单色光, 显示光路' }),
    'candle': E('蜡烛', '光学', 'candle', 2.6, 8, 2.6, 'plastic', {
      ports: [{ id: 'flame', type: 'heat', pos: [0, 8, 0] }],
      note: '成像实验的物体',
    }),

    // ================= 生物 =================
    'microscope': E('显微镜', '生物', 'microscope', 15, 27, 19, 'metal', {
      note: '目镜 5×/10×/16×, 物镜 10×/40×/100×; 先低倍后高倍, 高倍镜只用细准焦螺旋',
    }),
    'slide': E('载玻片', '生物', 'slide', 7.5, 0.2, 2.5, 'glass', { note: '承载标本; 拖到显微镜载物台上即可固定' }),
    'cover-glass': E('盖玻片', '生物', 'cover-glass', 1.8, 0.2, 1.8, 'glass', { note: '覆盖标本, 45° 缓慢放下防气泡; 拖到载玻片上盖上' }),
    'onion': E('洋葱鳞片叶', '生物', 'onion', 6, 6, 6, 'plastic', { note: '取内表皮制作临时装片; 拖到载玻片上取材' }),
    'plant': E('天竺葵', '生物', 'plant', 16, 24, 16, 'plastic', { note: '光合作用实验材料, 需暗处理' }),
    'black-paper': E('黑纸片', '生物', 'black-paper', 6, 6, 0.1, 'plastic', { note: '遮光对照' }),
    'seeds': E('绿豆种子', '生物', 'seeds', 6, 6, 6, 'plastic', { note: '探究萌发条件' }),
    'absorb-paper': E('吸水纸', '生物', 'absorb-paper', 8, 0.3, 8, 'wood', { note: '引流染色' }),
    'magnifier': E('放大镜', '生物', 'magnifier', 7, 7.5, 7, 'glass', { note: '放大 2~3 倍观察外形' }),
    'dissecting-needle': E('解剖针', '生物', 'dissecting-needle', 1, 15, 1, 'metal', { note: '挑取、展开标本' }),
    'razor': E('刀片', '生物', 'razor', 7, 2.6, 0.4, 'metal', { note: '切取薄片标本, 注意安全' }),
    'swab': E('牙签(消毒)', '生物', 'swab', 11, 1.2, 1.2, 'wood', { note: '轻刮口腔内侧壁取上皮细胞; 拖到载玻片上取材' }),
    'leaf': E('叶片', '生物', 'leaf', 8, 0.6, 5, 'plant', { note: '取下表皮观察气孔; 拖到载玻片上取材' }),
    'bread': E('发霉的面包', '生物', 'bread', 6.5, 3.5, 6, 'plastic', { note: '霉菌来源: 菌丝与孢子; 拖到载玻片上取材' }),

    // ================= 试剂(可添加的药品) =================
    'kmno4': R('高锰酸钾', '#7c1d3f', { note: '紫黑色固体, 加热制氧气' }),
    'h2o2': R('过氧化氢溶液', '#e6eef2', { note: '无色液体, 加二氧化锰催化分解' }),
    'mno2': R('二氧化锰', '#2b2b2b', { note: '黑色粉末, 催化剂(可回收)' }),
    'kclo3': R('氯酸钾', '#f2f2f2', { note: '白色固体, 加热分解制氧气' }),
    'limestone': R('大理石/石灰石', '#d8d2c4', { note: '主要成分 CaCO₃, 与稀盐酸反应制 CO₂' }),
    'hcl': R('稀盐酸', '#e8f4ff', { note: '无色液体, 挥发性酸' }),
    'h2so4': R('稀硫酸', '#e8f4ff', { note: '无色液体, 与活泼金属反应制氢气' }),
    'zn': R('锌粒', '#9aa3ad', { note: '银灰色固体' }),
    'fe': R('铁丝', '#7b8794', { note: '银灰色, 在氧气中剧烈燃烧' }),
    'cu': R('铜丝', '#b87333', { note: '紫红色金属' }),
    'mg': R('镁条', '#c9ced6', { note: '银白色, 燃烧发出耀眼白光' }),
    'naoh': R('氢氧化钠溶液', '#eafaf0', { note: '无色液体, 强碱, 具腐蚀性' }),
    'limewater': R('澄清石灰水', '#f4f9ff', { note: 'Ca(OH)₂ 溶液, 遇 CO₂ 变浑浊' }),
    'caoh2': R('氢氧化钙(固体)', '#f7f7f2', { note: '白色粉末, 高温分解' }),
    'phenolphthalein': R('酚酞试液', '#f7e9f2', { note: '遇碱变红, 遇酸/中性不变色' }),
    'litmus': R('石蕊试液', '#b48ce0', { note: '遇酸变红, 遇碱变蓝' }),
    'cuso4': R('硫酸铜溶液', '#1d6fd8', { note: '蓝色溶液' }),
    'feso4': R('硫酸亚铁溶液', '#a9c9a4', { note: '浅绿色溶液' }),
    'fecl3': R('氯化铁溶液', '#c98a2e', { note: '黄色溶液' }),
    'mgcl2': R('氯化镁溶液', '#eaf6ff', { note: '无色溶液' }),
    'nacl': R('氯化钠', '#f7f7f7', { note: '白色固体' }),
    'salt-raw': R('粗盐', '#e6e2d6', { note: '含泥沙等难溶性杂质' }),
    'distilled-water': R('蒸馏水', '#edf3f6', { note: '纯净物, 几乎不含杂质' }),
    'agno3': R('硝酸银溶液', '#f0f0f0', { note: '检验 Cl⁻, 生成白色沉淀' }),
    'na2co3': R('碳酸钠', '#f7f7f7', { note: '白色粉末, 水溶液显碱性' }),
    'na2so4': R('硫酸钠溶液', '#eef7ff', { note: '无色溶液, 与 Ba²⁺ 生成白色沉淀' }),
    'bacl2': R('氯化钡溶液', '#f2f8ff', { note: '无色溶液, 检验 SO₄²⁻' }),
    'iodine-tincture': R('碘酒', '#6b3a12', { note: '遇淀粉变蓝' }),
    'charcoal': R('木炭', '#2f2f2f', { note: '主要成分 C, 可燃/还原性' }),
    'sulfur': R('硫粉', '#e8d44d', { note: '淡黄色粉末, 在氧气中燃烧蓝紫色火焰' }),
    'phosphorus': R('红磷', '#b03a2e', { note: '暗红色粉末, 燃烧生成白烟 P₂O₅' }),
    'iron-nail': R('铁钉', '#7b8794', { note: '生锈条件探究' }),
    'cao': R('生石灰', '#f0efe9', { note: 'CaO, 遇水放热生成熟石灰' }),
    'ethanol': R('乙醇', '#eaf6ff', { note: 'C₂H₅OH, 可燃液体' }),
    'methane': R('甲烷', '#eaf6ff', { note: 'CH₄, 天然气主要成分' }),
    'co': R('一氧化碳', '#eaf6ff', { note: '无色无味有毒气体, 有还原性' }),
    'cuo': R('氧化铜', '#2f2a28', { note: '黑色粉末, 可被 C/H₂/CO 还原' }),
    'o2': R('氧气', '#edf3f6', { note: '无色无味气体, 支持燃烧' }),
    'h2': R('氢气', '#edf3f6', { note: '最轻气体, 可燃' }),
    'co2': R('二氧化碳', '#edf3f6', { note: '无色无味, 不燃烧不支持燃烧' }),
    'water': R('清水', '#e6eef2', { note: '常用溶剂/反应物' }),

    // ================= 生物试剂(拖到载玻片上取材/染色) =================
    'iodine-sol': R('碘液', '#6b3a12', { category: '生物试剂', note: '染色: 使细胞核/淀粉粒更清晰' }),
    'saline': R('生理盐水(0.9% NaCl)', '#edf3f6', { category: '生物试剂', note: '保持动物细胞正常形态' }),
    'yeast-bottle': R('酵母菌培养液', '#e9efe2', { category: '生物试剂', note: '单细胞真菌, 出芽生殖; 拖到载玻片上取材' }),
    'paramecium-bottle': R('草履虫培养液', '#e6f0e4', { category: '生物试剂', note: '单细胞动物, 纤毛运动; 拖到载玻片上取材' }),
    'blood-bottle': R('血液样本', '#a3262a', { category: '生物试剂', note: '人血涂片: 红细胞最多, 白细胞最大; 拖到载玻片上取材' }),
  }

  // ---------- 生物装片/标本库(自由生物台 + 显微镜观察页共用) ----------
  // spec → 显微镜观察页图像(img/slides/<spec>.jpg); kind: 'perm' 永久装片 / 'temp' 临时装片
  var SPECIMENS = {
    onion: { name: '洋葱内表皮细胞', img: 'img/slides/onion.jpg', color: '#f4e3ea', kind: 'temp', note: '植物细胞: 细胞壁、细胞核、液泡', kp: '练习使用显微镜·植物细胞临时装片' },
    cheek: { name: '人的口腔上皮细胞', img: 'img/slides/cheek.jpg', color: '#dfe8f4', kind: 'temp', note: '动物细胞: 无细胞壁, 细胞膜、细胞质、细胞核', kp: '人的口腔上皮细胞临时装片' },
    yeast: { name: '酵母菌', img: 'img/slides/yeast.jpg', color: '#eee9dc', kind: 'temp', note: '单细胞真菌, 卵圆形, 出芽生殖', kp: '酵母菌和霉菌' },
    mold: { name: '霉菌(面包霉)', img: 'img/slides/mold.jpg', color: '#e3e6dc', kind: 'temp', note: '多细胞真菌: 菌丝 + 孢子', kp: '酵母菌和霉菌' },
    leaf: { name: '叶片下表皮', img: 'img/slides/leaf.jpg', color: '#d9ecd4', kind: 'temp', note: '表皮细胞呈不规则形状, 保卫细胞围成气孔', kp: '绿色植物的生活需要水和无机盐' },
    blood: { name: '人血涂片', img: 'img/slides/blood.jpg', color: '#e8c9c9', kind: 'perm', note: '红细胞最多(无核), 白细胞最大(有核), 血小板最小', kp: '血液的成分和功能' },
    paramecium: { name: '草履虫', img: 'img/slides/paramecium.jpg', color: '#e4efe0', kind: 'temp', note: '单细胞动物: 纤毛运动, 食物泡, 伸缩泡', kp: '单细胞生物' },
    roottip: { name: '洋葱根尖细胞', img: 'img/slides/roottip.jpg', color: '#e9dfee', kind: 'perm', note: '分生区细胞小、排列紧密、核大', kp: '幼根的生长' },
  }
  /** 装片库: 点击直接生成一张已制备好的装片 */
  var BIO_SLIDES = [
    { id: 'slide-onion', spec: 'onion', name: '洋葱内表皮临时装片', stained: true },
    { id: 'slide-cheek', spec: 'cheek', name: '人的口腔上皮细胞临时装片', stained: true },
    { id: 'slide-yeast', spec: 'yeast', name: '酵母菌临时装片', stained: true },
    { id: 'slide-mold', spec: 'mold', name: '霉菌(面包霉)装片', stained: false },
    { id: 'slide-leaf', spec: 'leaf', name: '叶片下表皮临时装片', stained: false },
    { id: 'slide-paramecium', spec: 'paramecium', name: '草履虫临时装片', stained: false },
    { id: 'slide-blood', spec: 'blood', name: '人血永久涂片', stained: false },
    { id: 'slide-roottip', spec: 'roottip', name: '洋葱根尖永久装片', stained: false },
  ]
  /** 取材来源(拖到空白载玻片上制作临时装片): eq → 台面上的材料/试剂瓶 */
  var BIO_MATERIALS = [
    { id: 'onion', eq: 'onion', spec: 'onion', name: '洋葱鳞片叶内表皮' },
    { id: 'swab', eq: 'swab', spec: 'cheek', name: '口腔上皮样本(牙签刮取)' },
    { id: 'yeast-bottle', eq: 'yeast-bottle', spec: 'yeast', name: '酵母菌培养液' },
    { id: 'bread', eq: 'bread', spec: 'mold', name: '发霉的面包屑' },
    { id: 'leaf', eq: 'leaf', spec: 'leaf', name: '叶片(下表皮)' },
    { id: 'paramecium-bottle', eq: 'paramecium-bottle', spec: 'paramecium', name: '草履虫培养液' },
    { id: 'blood-bottle', eq: 'blood-bottle', spec: 'blood', name: '血液样本' },
  ]

  // ---------- 化学反应库 ----------
  var CHEM = [
    // ---- 氧气的制取 ----
    { id: 'kmno4-o2', title: '加热高锰酸钾制氧气', reactants: ['kmno4'], condition: '加热',
      products: ['o2'], equation: '2KMnO₄ --Δ--> K₂MnO₄ + MnO₂ + O₂↑',
      phenomenon: { gas: 'O₂', temp: '放热', light: '试管口常有水雾' },
      note: '试管口略向下倾斜、放棉花, 操作顺序「查装定点收离熄」', kpTitle: '氧气的实验室制取' },
    { id: 'h2o2-o2', title: '过氧化氢分解制氧气', reactants: ['h2o2'], catalyst: 'mno2', condition: '常温',
      products: ['o2'], equation: '2H₂O₂ --MnO₂--> 2H₂O + O₂↑',
      phenomenon: { gas: 'O₂', temp: '放热' }, note: 'MnO₂ 是催化剂, 反应前后质量与化学性质不变', kpTitle: '催化剂与分解反应' },
    { id: 'kclo3-o2', title: '加热氯酸钾制氧气', reactants: ['kclo3'], catalyst: 'mno2', condition: '加热',
      products: ['o2'], equation: '2KClO₃ --MnO₂/Δ--> 2KCl + 3O₂↑',
      phenomenon: { gas: 'O₂', temp: '放热' }, note: '催化剂只改变速率, 不改变生成物质量', kpTitle: '氧气的实验室制取' },
    // ---- 氧气的性质 ----
    { id: 'c-o2', title: '木炭在氧气中燃烧', reactants: ['charcoal', 'o2'], condition: '点燃',
      products: ['co2'], equation: 'C + O₂ --点燃--> CO₂',
      phenomenon: { light: '剧烈燃烧, 发白光', temp: '放热', gas: 'CO₂' }, note: '燃烧更旺说明氧气支持燃烧; 生成物使澄清石灰水变浑浊', kpTitle: '氧气的性质与燃烧现象' },
    { id: 's-o2', title: '硫在氧气中燃烧', reactants: ['sulfur', 'o2'], condition: '点燃',
      products: [], equation: 'S + O₂ --点燃--> SO₂',
      phenomenon: { light: '蓝紫色火焰', gas: 'SO₂', gasColor: '无色刺激性' }, note: '空气中淡蓝色火焰, 氧气中蓝紫色火焰; 集气瓶底留水吸收 SO₂', kpTitle: '氧气的性质与燃烧现象' },
    { id: 'p-o2', title: '红磷在氧气中燃烧', reactants: ['phosphorus', 'o2'], condition: '点燃',
      products: [], equation: '4P + 5O₂ --点燃--> 2P₂O₅',
      phenomenon: { light: '耀眼白光', precipitate: { color: '#f3f0e8' }, gasColor: '大量白烟' }, note: '生成白色固体 P₂O₅, 产生大量白烟', kpTitle: '氧气的性质与燃烧现象' },
    { id: 'fe-o2', title: '铁丝在氧气中燃烧', reactants: ['fe', 'o2'], condition: '点燃',
      products: [], equation: '3Fe + 2O₂ --点燃--> Fe₃O₄',
      phenomenon: { light: '火星四射', temp: '放热', precipitate: { color: '#2f2a28' } }, note: '剧烈燃烧、火星四射、生成黑色固体; 瓶底留水防炸裂', kpTitle: '氧气的性质与燃烧现象' },
    { id: 'mg-o2', title: '镁条在氧气中燃烧', reactants: ['mg', 'o2'], condition: '点燃',
      products: [], equation: '2Mg + O₂ --点燃--> 2MgO',
      phenomenon: { light: '耀眼白光', precipitate: { color: '#f4f2ec' } }, note: '发出耀眼白光, 生成白色固体', kpTitle: '氧气的性质与燃烧现象' },
    { id: 'candle-o2', title: '蜡烛在氧气中燃烧', reactants: ['candle', 'o2'], condition: '点燃',
      products: ['co2'], equation: '石蜡 + O₂ --点燃--> CO₂ + H₂O',
      phenomenon: { light: '白光', temp: '放热', gas: 'CO₂' }, note: '燃烧产物可使澄清石灰水变浑浊、干燥烧杯内壁有水雾', kpTitle: '蜡烛燃烧与吸入呼出气体探究' },
    // ---- 碳及其化合物 ----
    { id: 'caco3-hcl', title: '实验室制取二氧化碳', reactants: ['limestone', 'hcl'], condition: '常温',
      products: ['co2'], equation: 'CaCO₃ + 2HCl = CaCl₂ + H₂O + CO₂↑',
      phenomenon: { gas: 'CO₂', temp: '微热' }, note: '固液不加热型; 不能用稀硫酸(生成微溶的 CaSO₄ 阻隔反应); 用向上排空气法收集', kpTitle: '二氧化碳的实验室制取' },
    { id: 'co2-limewater', title: '二氧化碳使澄清石灰水变浑浊', reactants: ['co2', 'limewater'], condition: '常温',
      products: [], equation: 'CO₂ + Ca(OH)₂ = CaCO₃↓ + H₂O',
      phenomenon: { precipitate: { color: '#f7f7f2' }, colorChange: { from: '#f4f9ff', to: '#f0efe6' } }, note: '检验 CO₂ 的标准方法; 过量 CO₂ 通入又会变澄清', kpTitle: '二氧化碳的性质与用途' },
    { id: 'co2-water', title: '二氧化碳与水反应', reactants: ['co2', 'water'], condition: '常温',
      products: [], equation: 'CO₂ + H₂O = H₂CO₃',
      phenomenon: { colorChange: { from: '#b48ce0', to: '#e0574d' } }, note: '生成碳酸使紫色石蕊变红; 加热又变红(碳酸不稳定)', kpTitle: 'CO2与水反应的探究实验' },
    { id: 'co-cuo', title: '一氧化碳还原氧化铜', reactants: ['co', 'cuo'], condition: '加热',
      products: ['co2'], equation: 'CO + CuO --Δ--> Cu + CO₂',
      phenomenon: { colorChange: { from: '#2f2a28', to: '#b87333' }, gas: 'CO₂' }, note: '黑色粉末变红; 尾气必须点燃处理(CO 有毒)', kpTitle: '一氧化碳的性质' },
    { id: 'c-cuo', title: '碳还原氧化铜', reactants: ['charcoal', 'cuo'], condition: '加热',
      products: ['co2'], equation: 'C + 2CuO --高温--> 2Cu + CO₂↑',
      phenomenon: { colorChange: { from: '#2f2a28', to: '#b87333' }, light: '黑色粉末发红', gas: 'CO₂' }, note: '碳表现还原性; 高温条件', kpTitle: '碳单质的化学性质' },
    { id: 'caco3-decomp', title: '碳酸钙高温分解', reactants: ['limestone'], condition: '加热',
      products: ['co2'], equation: 'CaCO₃ --高温--> CaO + CO₂↑',
      phenomenon: { gas: 'CO₂', temp: '吸热' }, note: '工业煅烧石灰石制生石灰', kpTitle: '碳单质的化学性质' },
    // ---- 氢气与水 ----
    { id: 'zn-h2', title: '锌与稀硫酸制氢气', reactants: ['zn', 'h2so4'], condition: '常温',
      products: ['h2'], equation: 'Zn + H₂SO₄ = ZnSO₄ + H₂↑',
      phenomenon: { gas: 'H₂', temp: '放热' }, note: '固液不加热型; 点燃前必须验纯', kpTitle: '氢气的性质与验纯' },
    { id: 'h2-cuo', title: '氢气还原氧化铜', reactants: ['h2', 'cuo'], condition: '加热',
      products: [], equation: 'H₂ + CuO --Δ--> Cu + H₂O',
      phenomenon: { colorChange: { from: '#2f2a28', to: '#b87333' }, light: '黑色粉末变红' }, note: '「氢气早出晚归, 酒精灯迟到早退」防爆炸', kpTitle: '氢气还原氧化铜实验' },
    { id: 'water-electrolysis', title: '电解水', reactants: ['water'], condition: '通电',
      products: ['h2', 'o2'], equation: '2H₂O --通电--> 2H₂↑ + O₂↑',
      phenomenon: { gas: 'H₂', gasColor: '正氧负氢', light: '两极气泡' }, note: 'V(负极):V(正极) ≈ 2:1, 说明水由氢、氧元素组成', kpTitle: '电解水实验与水的组成' },
    { id: 'h2-combustion', title: '氢气燃烧', reactants: ['h2', 'o2'], condition: '点燃',
      products: [], equation: '2H₂ + O₂ --点燃--> 2H₂O',
      phenomenon: { light: '淡蓝色火焰', temp: '放热', sound: '轻微爆鸣(不纯时)' }, note: '纯净氢气安静燃烧, 混有空气点燃会爆鸣', kpTitle: '氢气的性质与验纯' },
    // ---- 金属与酸/盐 ----
    { id: 'mg-hcl', title: '镁与稀盐酸反应', reactants: ['mg', 'hcl'], condition: '常温',
      products: ['h2'], equation: 'Mg + 2HCl = MgCl₂ + H₂↑',
      phenomenon: { gas: 'H₂', temp: '放热(最剧烈)' }, note: '活动性 Mg>Zn>Fe, 与酸反应越剧烈', kpTitle: '金属的化学性质' },
    { id: 'zn-hcl', title: '锌与稀盐酸反应', reactants: ['zn', 'hcl'], condition: '常温',
      products: ['h2'], equation: 'Zn + 2HCl = ZnCl₂ + H₂↑',
      phenomenon: { gas: 'H₂', temp: '放热' }, note: '反应速率适中, 实验室制氢气的首选', kpTitle: '金属的化学性质' },
    { id: 'fe-hcl', title: '铁与稀盐酸反应', reactants: ['fe', 'hcl'], condition: '常温',
      products: ['h2'], equation: 'Fe + 2HCl = FeCl₂ + H₂↑',
      phenomenon: { gas: 'H₂', colorChange: { from: '#e8f4ff', to: '#a9c9a4' } }, note: '反应较慢, 溶液变浅绿色', kpTitle: '金属的化学性质' },
    { id: 'fe-cuso4', title: '铁与硫酸铜溶液反应', reactants: ['fe', 'cuso4'], condition: '常温',
      products: [], equation: 'Fe + CuSO₄ = FeSO₄ + Cu',
      phenomenon: { colorChange: { from: '#1d6fd8', to: '#a9c9a4' }, precipitate: { color: '#b87333' } }, note: '铁表面析出红色固体, 溶液蓝色变浅绿; 湿法炼铜原理', kpTitle: '金属活动性顺序及其应用' },
    { id: 'cu-agno3', title: '铜与硝酸银溶液反应', reactants: ['cu', 'agno3'], condition: '常温',
      products: [], equation: 'Cu + 2AgNO₃ = Cu(NO₃)₂ + 2Ag',
      phenomenon: { precipitate: { color: '#e5e7eb' }, colorChange: { from: '#f0f0f0', to: '#2f7fd1' } }, note: '铜丝表面析出银白色固体, 溶液变蓝; 活动性 Cu>Ag', kpTitle: '金属活动性顺序及其应用' },
    { id: 'fe-rust', title: '铁生锈条件的探究', reactants: ['fe', 'o2', 'water'], condition: '常温',
      products: [], equation: 'Fe + O₂ + H₂O → 铁锈(主要成分 Fe₂O₃·xH₂O)',
      phenomenon: { colorChange: { from: '#7b8794', to: '#b45309' }, temp: '缓慢氧化' }, note: '铁同时接触氧气和水才生锈; 缺一不可', kpTitle: '铁的冶炼与防锈' },
    // ---- 酸碱盐 ----
    { id: 'naoh-hcl', title: '氢氧化钠与稀盐酸中和', reactants: ['naoh', 'hcl'], condition: '常温',
      products: [], equation: 'NaOH + HCl = NaCl + H₂O',
      phenomenon: { temp: '放热', colorChange: { from: '#f7e9f2', to: '#f7f7f7' } }, note: '中和反应放热; 需借助酚酞判断恰好完全反应', kpTitle: '中和反应及其应用' },
    { id: 'naoh-co2', title: '氢氧化钠与二氧化碳反应', reactants: ['naoh', 'co2'], condition: '常温',
      products: [], equation: '2NaOH + CO₂ = Na₂CO₃ + H₂O',
      phenomenon: { colorChange: { from: '#eafaf0', to: '#e6f5ea' } }, note: '无明显现象, 需用压强差/加酸检验; NaOH 必须密封保存', kpTitle: '常见的碱' },
    { id: 'cao-h2o', title: '生石灰与水反应', reactants: ['cao', 'water'], condition: '常温',
      products: [], equation: 'CaO + H₂O = Ca(OH)₂',
      phenomenon: { temp: '剧烈放热', light: '水沸腾' }, note: '放热反应; 生石灰可作干燥剂, 不可食用', kpTitle: '常见的碱' },
    { id: 'caoh2-decomp', title: '氢氧化钙受热分解', reactants: ['caoh2'], condition: '加热',
      products: ['co2'], equation: 'Ca(OH)₂ --Δ--> CaO + H₂O',
      phenomenon: { temp: '吸热' }, note: '高温下分解, 说明碱的热稳定性差异', kpTitle: '常见的碱' },
    { id: 'na2co3-hcl', title: '碳酸钠与稀盐酸反应', reactants: ['na2co3', 'hcl'], condition: '常温',
      products: ['co2'], equation: 'Na₂CO₃ + 2HCl = 2NaCl + H₂O + CO₂↑',
      phenomenon: { gas: 'CO₂' }, note: '复分解反应; 泡沫灭火器原理', kpTitle: '复分解反应及其发生条件' },
    { id: 'na2co3-limewater', title: '碳酸钠与澄清石灰水反应', reactants: ['na2co3', 'limewater'], condition: '常温',
      products: [], equation: 'Na₂CO₃ + Ca(OH)₂ = CaCO₃↓ + 2NaOH',
      phenomenon: { precipitate: { color: '#f7f7f2' } }, note: '工业制 NaOH 的原理(苛化法)', kpTitle: '复分解反应及其发生条件' },
    { id: 'na2so4-bacl2', title: '硫酸钠与氯化钡反应', reactants: ['na2so4', 'bacl2'], condition: '常温',
      products: [], equation: 'Na₂SO₄ + BaCl₂ = BaSO₄↓ + 2NaCl',
      phenomenon: { precipitate: { color: '#ffffff' } }, note: 'BaSO₄ 白色沉淀, 不溶于稀硝酸, 用于检验 SO₄²⁻', kpTitle: '酸碱盐溶解性表与沉淀颜色' },
    { id: 'nacl-agno3', title: '氯化钠与硝酸银反应', reactants: ['nacl', 'agno3'], condition: '常温',
      products: [], equation: 'NaCl + AgNO₃ = AgCl↓ + NaNO₃',
      phenomenon: { precipitate: { color: '#ffffff' } }, note: 'AgCl 白色沉淀, 不溶于稀硝酸, 用于检验 Cl⁻', kpTitle: '酸碱盐溶解性表与沉淀颜色' },
    { id: 'fecl3-naoh', title: '氯化铁与氢氧化钠反应', reactants: ['fecl3', 'naoh'], condition: '常温',
      products: [], equation: 'FeCl₃ + 3NaOH = Fe(OH)₃↓ + 3NaCl',
      phenomenon: { precipitate: { color: '#b45309' } }, note: '红褐色沉淀 Fe(OH)₃', kpTitle: '酸碱盐溶解性表与沉淀颜色' },
    { id: 'cuso4-naoh', title: '硫酸铜与氢氧化钠反应', reactants: ['cuso4', 'naoh'], condition: '常温',
      products: [], equation: 'CuSO₄ + 2NaOH = Cu(OH)₂↓ + Na₂SO₄',
      phenomenon: { precipitate: { color: '#1e5f74' } }, note: '蓝色絮状沉淀 Cu(OH)₂', kpTitle: '酸碱盐溶解性表与沉淀颜色' },
    { id: 'mgcl2-naoh', title: '氯化镁与氢氧化钠反应', reactants: ['mgcl2', 'naoh'], condition: '常温',
      products: [], equation: 'MgCl₂ + 2NaOH = Mg(OH)₂↓ + 2NaCl',
      phenomenon: { precipitate: { color: '#f4f4f0' } }, note: '白色沉淀 Mg(OH)₂', kpTitle: '酸碱盐溶解性表与沉淀颜色' },
    // ---- 指示剂 ----
    { id: 'phenolphthalein-naoh', title: '酚酞遇氢氧化钠变红', reactants: ['phenolphthalein', 'naoh'], condition: '常温',
      products: [], equation: '酚酞 + NaOH → 变红(化学变化)',
      phenomenon: { colorChange: { from: '#f7f7f7', to: '#e0457b' } }, note: '酚酞遇碱变红, 遇酸或中性溶液不变色', kpTitle: '酸碱指示剂与pH' },
    { id: 'litmus-hcl', title: '石蕊遇稀盐酸变红', reactants: ['litmus', 'hcl'], condition: '常温',
      products: [], equation: '石蕊 + HCl → 变红',
      phenomenon: { colorChange: { from: '#b48ce0', to: '#e0574d' } }, note: '石蕊遇酸变红、遇碱变蓝', kpTitle: '酸碱指示剂与pH' },
    // ---- 燃料与定量 ----
    { id: 'ch4-o2', title: '甲烷燃烧', reactants: ['methane', 'o2'], condition: '点燃',
      products: ['co2'], equation: 'CH₄ + 2O₂ --点燃--> CO₂ + 2H₂O',
      phenomenon: { light: '蓝色火焰', temp: '放热', gas: 'CO₂' }, note: '天然气主要成分; 最简单的有机物', kpTitle: '化石燃料与新能源' },
    { id: 'ethanol-o2', title: '乙醇燃烧', reactants: ['ethanol', 'o2'], condition: '点燃',
      products: ['co2'], equation: 'C₂H₅OH + 3O₂ --点燃--> 2CO₂ + 3H₂O',
      phenomenon: { light: '蓝色火焰', temp: '放热', gas: 'CO₂' }, note: '可再生能源; 燃烧产物是 CO₂ 和 H₂O', kpTitle: '化石燃料与新能源' },
    { id: 'mass-conservation', title: '质量守恒定律的验证', reactants: ['phosphorus', 'o2'], condition: '点燃',
      products: [], equation: '4P + 5O₂ --点燃--> 2P₂O₅(反应前后总质量不变)',
      phenomenon: { light: '白烟', temp: '放热' }, note: '密闭容器中反应前后天平保持平衡; 参加反应的各物质质量总和等于生成物质量总和', kpTitle: '质量守恒定律' },
  ]

  // ---------- 物理项目库 ----------
  function round(v, n) { var m = Math.pow(10, n == null ? 2 : n); return Math.round(v * m) / m }

  var PHYS = [
    { id: 'series-circuit', title: '串联电路中电流与电压的规律', setup: 'circuit-series',
      inputs: [
        { key: 'U', label: '电源电压', unit: 'V', min: 1.5, max: 6, step: 0.5, def: 3 },
        { key: 'R1', label: '电阻 R₁', unit: 'Ω', min: 5, max: 20, step: 5, def: 5 },
        { key: 'R2', label: '电阻 R₂', unit: 'Ω', min: 5, max: 20, step: 5, def: 10 },
      ],
      compute: function (i) {
        var Rt = i.R1 + i.R2, I = i.U / Rt
        return {
          readouts: [
            { label: '电流 I', value: round(I, 3), unit: 'A' },
            { label: 'R₁ 两端电压 U₁', value: round(I * i.R1, 2), unit: 'V' },
            { label: 'R₂ 两端电压 U₂', value: round(I * i.R2, 2), unit: 'V' },
            { label: '总电阻 R', value: Rt, unit: 'Ω' },
          ],
          visuals: { needleA: I / 0.6, needleV: (I * i.R1) / 3, bulbGlow: Math.min(1, I / 0.3), U1: I * i.R1, U2: I * i.R2, I: I },
        }
      },
      formula: '串联: I 处处相等; U = U₁ + U₂; R = R₁ + R₂; 分压 U₁:U₂ = R₁:R₂',
      note: '电流只有一条路径, 各用电器互相影响', kpTitle: '串并联电路中电流、电压、电阻的规律' },

    { id: 'parallel-circuit', title: '并联电路中电流与电压的规律', setup: 'circuit-parallel',
      inputs: [
        { key: 'U', label: '电源电压', unit: 'V', min: 1.5, max: 6, step: 0.5, def: 3 },
        { key: 'R1', label: '支路 R₁', unit: 'Ω', min: 5, max: 20, step: 5, def: 5 },
        { key: 'R2', label: '支路 R₂', unit: 'Ω', min: 5, max: 20, step: 5, def: 10 },
      ],
      compute: function (i) {
        var I1 = i.U / i.R1, I2 = i.U / i.R2, I = I1 + I2
        var Rt = (i.R1 * i.R2) / (i.R1 + i.R2)
        return {
          readouts: [
            { label: '干路电流 I', value: round(I, 3), unit: 'A' },
            { label: '支路电流 I₁', value: round(I1, 3), unit: 'A' },
            { label: '支路电流 I₂', value: round(I2, 3), unit: 'A' },
            { label: '总电阻 R', value: round(Rt, 2), unit: 'Ω' },
          ],
          visuals: { needleA: I / 3, needleV: i.U / 15, bulbGlow: Math.min(1, Math.max(I1, I2) / 0.3), I: I, I1: I1, I2: I2 },
        }
      },
      formula: '并联: 各支路电压相等且等于电源电压; I = I₁ + I₂; 1/R = 1/R₁ + 1/R₂',
      note: '各支路互不影响, 总电阻小于任一支路电阻', kpTitle: '串并联电路中电流、电压、电阻的规律' },

    { id: 'ohm-law', title: '欧姆定律 I = U/R', setup: 'ohm',
      inputs: [
        { key: 'U', label: '导体两端电压', unit: 'V', min: 0.5, max: 6, step: 0.5, def: 3 },
        { key: 'R', label: '导体电阻', unit: 'Ω', min: 5, max: 20, step: 5, def: 10 },
      ],
      compute: function (i) {
        var I = i.U / i.R
        return {
          readouts: [
            { label: '电流 I', value: round(I, 3), unit: 'A' },
            { label: '电压 U', value: i.U, unit: 'V' },
            { label: '电阻 R', value: i.R, unit: 'Ω' },
          ],
          visuals: { needleA: I / 0.6, needleV: i.U / 3, bulbGlow: Math.min(1, I / 0.3), I: I, U: i.U },
        }
      },
      formula: 'I = U / R; U = IR; R = U/I(电阻与 U、I 无关)',
      note: '控制变量: R 一定时 I∝U; U 一定时 I∝1/R', kpTitle: '欧姆定律及其计算' },

    { id: 'rheostat', title: '滑动变阻器改变电路电流', setup: 'ohm',
      inputs: [
        { key: 'U', label: '电源电压', unit: 'V', min: 1.5, max: 6, step: 0.5, def: 3 },
        { key: 'R', label: '定值电阻', unit: 'Ω', min: 5, max: 20, step: 5, def: 10 },
        { key: 'Rp', label: '变阻器接入阻值', unit: 'Ω', min: 0, max: 20, step: 1, def: 10 },
      ],
      compute: function (i) {
        var Rt = i.R + i.Rp, I = i.U / Rt
        return {
          readouts: [
            { label: '电流 I', value: round(I, 3), unit: 'A' },
            { label: '定值电阻电压 U_R', value: round(I * i.R, 2), unit: 'V' },
            { label: '变阻器分压 U_P', value: round(I * i.Rp, 2), unit: 'V' },
          ],
          visuals: { needleA: I / 0.6, needleV: (I * i.R) / 3, bulbGlow: Math.min(1, I / 0.3), I: I, Rp: i.Rp },
        }
      },
      formula: 'I = U / (R + R_P); 串联分压 U_R:U_P = R:R_P',
      note: '滑片远离下端接线柱 → 接入阻值变大 → 电流变小', kpTitle: '滑动变阻器' },

    { id: 'electric-power', title: '电功率 P = UI', setup: 'power',
      inputs: [
        { key: 'U', label: '小灯泡电压', unit: 'V', min: 0.5, max: 3, step: 0.1, def: 2.5 },
        { key: 'I', label: '通过灯泡电流', unit: 'A', min: 0.1, max: 0.5, step: 0.02, def: 0.3 },
      ],
      compute: function (i) {
        var P = i.U * i.I
        return {
          readouts: [
            { label: '实际功率 P', value: round(P, 2), unit: 'W' },
            { label: '灯丝电阻 R', value: round(i.U / i.I, 1), unit: 'Ω' },
            { label: '状态', value: i.U > 2.6 ? '超过额定, 易烧断' : i.U < 2.2 ? '发光较暗' : '正常发光', unit: '' },
          ],
          visuals: { needleA: i.I / 0.6, needleV: i.U / 3, bulbGlow: Math.min(1, P / 0.75), P: P, I: i.I, U: i.U },
        }
      },
      formula: 'P = UI = U²/R = I²R; 额定电压下 P = 额定功率',
      note: '实际功率随实际电压变化, 只有额定电压下才等于额定功率', kpTitle: '电功率、额定功率与实际功率' },

    { id: 'joule-law', title: '焦耳定律 Q = I²Rt', setup: 'thermal',
      inputs: [
        { key: 'I', label: '电流', unit: 'A', min: 0.5, max: 3, step: 0.1, def: 1 },
        { key: 'R', label: '电阻', unit: 'Ω', min: 5, max: 20, step: 5, def: 10 },
        { key: 't', label: '通电时间', unit: 's', min: 10, max: 120, step: 10, def: 60 },
      ],
      compute: function (i) {
        var Q = i.I * i.I * i.R * i.t
        return {
          readouts: [
            { label: '产生热量 Q', value: round(Q, 0), unit: 'J' },
            { label: '电功率 P', value: round(i.I * i.I * i.R, 1), unit: 'W' },
            { label: '电流平方 I²', value: round(i.I * i.I, 2), unit: 'A²' },
          ],
          visuals: { needleA: i.I / 3, heat: Math.min(1, (i.I * i.I * i.R) / 60), I: i.I, Q: Q },
        }
      },
      formula: 'Q = I²Rt; 纯电阻电路 Q = W = UIt = U²t/R',
      note: '电流通过导体产生热量, 与 I²、R、t 成正比', kpTitle: '焦耳定律' },

    { id: 'electromagnet', title: '电磁铁磁性强弱与电流、匝数', setup: 'electromagnet',
      inputs: [
        { key: 'I', label: '线圈电流', unit: 'A', min: 0.2, max: 2, step: 0.1, def: 1 },
        { key: 'N', label: '线圈匝数', unit: '匝', min: 100, max: 1000, step: 100, def: 400 },
        { key: 'core', label: '有无铁芯', unit: '', min: 0, max: 1, step: 1, def: 1 },
      ],
      compute: function (i) {
        var strength = i.I * i.N * (i.core ? 1 : 0.15)
        var pins = Math.min(24, Math.round(strength / 55))
        return {
          readouts: [
            { label: '磁性强弱(相对值)', value: round(strength, 0), unit: '' },
            { label: '吸起大头针数', value: pins, unit: '枚' },
            { label: '电流 I', value: i.I, unit: 'A' },
          ],
          visuals: { needleA: i.I / 3, pins: pins, N: i.N, core: !!i.core, strength: strength },
        }
      },
      formula: '磁性: 电流越大、匝数越多磁性越强; 插入铁芯磁性大大增强',
      note: '控制变量法: 比较电流需保持匝数相同', kpTitle: '电流的磁效应与电磁铁' },

    { id: 'archimedes', title: '阿基米德原理 F浮 = ρ液gV排', setup: 'buoyancy',
      inputs: [
        { key: 'rho', label: '液体密度', unit: 'g/cm³', min: 0.8, max: 1.4, step: 0.1, def: 1 },
        { key: 'Vdip', label: '排开液体体积', unit: 'cm³', min: 0, max: 100, step: 5, def: 50 },
      ],
      compute: function (i) {
        var Fb = i.rho * 9.8 * (i.Vdip / 1000)
        var G = 1.2
        return {
          readouts: [
            { label: '浮力 F浮', value: round(Fb, 2), unit: 'N' },
            { label: '测力计示数 F示', value: round(Math.max(0, G - Fb), 2), unit: 'N' },
            { label: '排开液重 G排', value: round(Fb, 2), unit: 'N' },
          ],
          visuals: { floatDepth: i.Vdip / 100, spring: Math.max(0, G - Fb), Fb: Fb, rho: i.rho },
        }
      },
      formula: 'F浮 = G排液 = ρ液 g V排(g 取 9.8N/kg)',
      note: '浮力只与液体密度和排开体积有关, 与浸没深度无关', kpTitle: '阿基米德原理' },

    { id: 'float-sink', title: '物体的浮沉条件', setup: 'buoyancy',
      inputs: [
        { key: 'rhoL', label: '液体密度', unit: 'g/cm³', min: 0.8, max: 1.4, step: 0.05, def: 1 },
        { key: 'rhoO', label: '物体密度', unit: 'g/cm³', min: 0.3, max: 2, step: 0.05, def: 0.6 },
      ],
      compute: function (i) {
        var up = i.rhoO < i.rhoL, eq = Math.abs(i.rhoO - i.rhoL) < 1e-6
        var state = eq ? '悬浮' : up ? '上浮(最终漂浮)' : '下沉'
        return {
          readouts: [
            { label: '状态', value: state, unit: '' },
            { label: '浮力 F浮(全浸)', value: round(i.rhoL * 9.8 * 0.1, 2), unit: 'N' },
            { label: '重力 G', value: round(i.rhoO * 9.8 * 0.1, 2), unit: 'N' },
          ],
          visuals: { floatDepth: up ? 0.2 : eq ? 0.5 : 1, state: state, rho: i.rhoL, rhoO: i.rhoO },
        }
      },
      formula: '漂浮/悬浮 F浮=G; ρ物>ρ液下沉; ρ物<ρ液上浮',
      note: '比较密度即可判断浮沉: 密度小的上浮', kpTitle: '物体的浮沉条件及应用' },

    { id: 'lever', title: '杠杆平衡条件 F₁L₁ = F₂L₂', setup: 'lever',
      inputs: [
        { key: 'L1', label: '动力臂 L₁', unit: 'cm', min: 5, max: 25, step: 1, def: 10 },
        { key: 'F1', label: '动力 F₁', unit: 'N', min: 0.5, max: 4, step: 0.5, def: 1 },
        { key: 'L2', label: '阻力臂 L₂', unit: 'cm', min: 5, max: 25, step: 1, def: 20 },
      ],
      compute: function (i) {
        var F2 = (i.F1 * i.L1) / i.L2
        return {
          readouts: [
            { label: '阻力 F₂', value: round(F2, 2), unit: 'N' },
            { label: '动力×动力臂', value: round(i.F1 * i.L1, 1), unit: 'N·cm' },
            { label: '阻力×阻力臂', value: round(F2 * i.L2, 1), unit: 'N·cm' },
          ],
          visuals: { leverF1: i.F1, leverL1: i.L1, leverL2: i.L2, leverF2: F2, tilt: Math.max(-1, Math.min(1, (i.F1 * i.L1 - F2 * i.L2) / 40)) },
        }
      },
      formula: 'F₁L₁ = F₂L₂; 省力杠杆 L₁>L₂, 费力杠杆 L₁<L₂',
      note: '调节平衡螺母「左偏右调」, 实验中不能再移动螺母', kpTitle: '杠杆:五要素、平衡条件与三类杠杆' },

    { id: 'liquid-pressure', title: '液体压强 p = ρgh', setup: 'pressure',
      inputs: [
        { key: 'rho', label: '液体密度', unit: 'g/cm³', min: 0.8, max: 1.4, step: 0.05, def: 1 },
        { key: 'h', label: '深度', unit: 'cm', min: 0, max: 30, step: 1, def: 10 },
      ],
      compute: function (i) {
        var p = i.rho * 1000 * 9.8 * (i.h / 100)
        return {
          readouts: [
            { label: '液体压强 p', value: round(p, 0), unit: 'Pa' },
            { label: '深度 h', value: i.h, unit: 'cm' },
            { label: 'U形管液面差', value: round((p / 100) * 1.2, 1), unit: 'cm' },
          ],
          visuals: { gauge: Math.min(1, p / 3000), depth: i.h / 30, p: p },
        }
      },
      formula: 'p = ρgh(只与液体密度和深度有关)',
      note: '同一深度各方向压强相等; 深度越大压强越大', kpTitle: '液体压强' },

    { id: 'lens-imaging', title: '凸透镜成像规律(f = 10cm)', setup: 'lens',
      inputs: [
        { key: 'u', label: '物距 u', unit: 'cm', min: 5, max: 60, step: 1, def: 30 },
      ],
      compute: function (i) {
        var f = 10, u = i.u, v = 0, nature = '', scale = 0
        if (Math.abs(u - f) < 0.01) { nature = '不成像(u=f, 光平行射出)'; v = Infinity }
        else {
          v = (f * u) / (u - f)
          if (v > 0) {
            var m = v / u
            scale = m
            nature = (v > u ? '倒立、放大的实像' : '倒立、缩小的实像') + (u > 2 * f ? '(u>2f)' : u > f ? '(f<u<2f)' : '')
          } else {
            v = -v
            scale = v / u
            nature = '正立、放大的虚像(u<f, 虚拟像距 ' + v.toFixed(1) + 'cm)'
          }
        }
        return {
          readouts: [
            { label: '像距 v', value: isFinite(v) ? round(v, 1) : '∞', unit: 'cm' },
            { label: '像的性质', value: nature, unit: '' },
            { label: '放大率 m', value: round(scale, 2), unit: '×' },
          ],
          visuals: { objectPos: u, imagePos: isFinite(v) ? Math.abs(v) : 60, imageScale: Math.max(0.2, Math.min(4, scale)), virtual: v < 0, u: u, v: v, f: f },
        }
      },
      formula: '1/u + 1/v = 1/f; u>2f 缩小实像; f<u<2f 放大实像; u<f 正立放大虚像',
      note: '物近像远像变大; 实像倒立, 虚像正立', kpTitle: '凸透镜成像规律及应用' },

    { id: 'plane-mirror', title: '平面镜成像', setup: 'reflection',
      inputs: [
        { key: 'u', label: '物到镜距离', unit: 'cm', min: 5, max: 30, step: 1, def: 15 },
        { key: 'h', label: '物高', unit: 'cm', min: 4, max: 20, step: 1, def: 10 },
      ],
      compute: function (i) {
        return {
          readouts: [
            { label: '像距 v', value: i.u, unit: 'cm' },
            { label: '像高', value: i.h, unit: 'cm' },
            { label: '像的性质', value: '正立、等大、虚像', unit: '' },
          ],
          visuals: { mirrorU: i.u, mirrorH: i.h, imagePos: i.u },
        }
      },
      formula: '像与物关于镜面对称: 像距 = 物距, 像高 = 物高',
      note: '平面镜成虚像, 不能用光屏承接', kpTitle: '平面镜成像的特点与实验探究' },

    { id: 'refraction', title: '光的折射规律', setup: 'refraction',
      inputs: [
        { key: 'i', label: '入射角', unit: '°', min: 5, max: 80, step: 1, def: 45 },
        { key: 'n', label: '介质折射率', unit: '', min: 1, max: 2.4, step: 0.1, def: 1.33 },
      ],
      compute: function (inp) {
        var s = Math.sin((inp.i * Math.PI) / 180) / inp.n
        var r = s >= 1 ? 90 : Math.round((Math.asin(s) * 180) / Math.PI * 10) / 10
        var crit = inp.n > 1 ? Math.round((Math.asin(1 / inp.n) * 180) / Math.PI) : 90
        return {
          readouts: [
            { label: '折射角 r', value: r, unit: '°' },
            { label: '临界角', value: crit, unit: '°' },
            { label: '现象', value: inp.n > 1 ? '光从真空斜射入介质, 折射角小于入射角' : '光沿直线传播', unit: '' },
          ],
          visuals: { incAngle: inp.i, refAngle: r, n: inp.n },
        }
      },
      formula: 'n = sin i / sin r; 光从空气斜射入水/玻璃, 折射角 < 入射角',
      note: '折射时光路可逆; 垂直入射方向不变', kpTitle: '光的折射规律、色散与看不见的光' },

    { id: 'specific-heat', title: '比热容与热量 Q = cmΔt', setup: 'thermal',
      inputs: [
        { key: 'c', label: '比热容', unit: 'J/(kg·℃)', min: 900, max: 4200, step: 100, def: 4200 },
        { key: 'm', label: '质量', unit: 'kg', min: 0.5, max: 3, step: 0.1, def: 1 },
        { key: 'dt', label: '温度变化 Δt', unit: '℃', min: 5, max: 60, step: 1, def: 20 },
      ],
      compute: function (i) {
        var Q = i.c * i.m * i.dt
        return {
          readouts: [
            { label: '吸收热量 Q', value: round(Q, 0), unit: 'J' },
            { label: '比热容 c', value: i.c, unit: 'J/(kg·℃)' },
            { label: '末温(初温 20℃)', value: 20 + i.dt, unit: '℃' },
          ],
          visuals: { heat: Math.min(1, Q / 250000), temp: 20 + i.dt, Q: Q },
        }
      },
      formula: 'Q = cmΔt; 水的比热容 4.2×10³ J/(kg·℃)',
      note: '水的比热容大, 常用作冷却剂/暖气介质', kpTitle: '比热容与热量计算' },
  ]

  // ---------- 匹配助手(纯函数) ----------
  function normalize(ids) { return (ids || []).slice().sort() }
  function sameSet(a, b) {
    a = normalize(a); b = normalize(b)
    if (a.length !== b.length) return false
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
    return true
  }
  function condOk(rc, cond) {
    if (!cond || cond === 'auto') return true
    return (rc.condition || '常温') === cond
  }
  /** 精确匹配: 反应物集合完全一致(含催化剂时忽略催化剂)且条件相符 */
  function findReaction(ids, cond) {
    var sel = normalize(ids)
    var exact = [], partial = []
    for (var i = 0; i < CHEM.length; i++) {
      var rc = CHEM[i]
      var react = normalize(rc.reactants)
      if (!condOk(rc, cond)) continue
      if (sameSet(react, sel)) exact.push(rc)
      else if (react.length < sel.length) {
        var all = true
        for (var j = 0; j < react.length; j++) if (sel.indexOf(react[j]) < 0) { all = false; break }
        if (all) partial.push(rc)
      }
    }
    if (exact.length) return { reaction: exact[0], matches: exact, mode: 'exact' }
    if (partial.length) return { reaction: partial[0], matches: partial, mode: 'partial' }
    return { reaction: null, matches: [], mode: 'none' }
  }
  /** 无匹配时给出示例反应(按已选试剂相关度排序) */
  function exampleReactions(ids, cond, n) {
    var sel = ids || []
    var scored = CHEM.map(function (rc) {
      var hit = 0
      for (var i = 0; i < sel.length; i++) if (rc.reactants.indexOf(sel[i]) >= 0) hit++
      return { rc: rc, score: hit * 10 + (condOk(rc, cond) ? 1 : 0) }
    })
    scored.sort(function (a, b) { return b.score - a.score })
    var out = []
    for (var i = 0; i < scored.length && out.length < (n || 3); i++) if (scored[i].score > 0) out.push(scored[i].rc)
    if (!out.length) for (var j = 0; j < Math.min(n || 3, CHEM.length); j++) out.push(CHEM[j])
    return out
  }
  function reagentList() {
    var out = []
    for (var id in EQUIPMENT) if (EQUIPMENT[id].category === '试剂') out.push(id)
    return out
  }

  window.WGZX_LAB3D_EQUIPMENT = EQUIPMENT
  window.WGZX_LAB3D_CHEM = CHEM
  window.WGZX_LAB3D_PHYS = PHYS
  window.WGZX_LAB3D_BIO = { specimens: SPECIMENS, slides: BIO_SLIDES, materials: BIO_MATERIALS }
  window.WGZX_LAB3D_MATCH = {
    find: findReaction,
    examples: exampleReactions,
    reagents: reagentList,
    normalize: normalize,
  }
})()
