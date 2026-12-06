// 3D 实验台 · 引擎(依赖 window.THREE, 仅在 create()/init 时引用, 文件顶层不触碰 THREE)
// 对外: window.WGZX_LAB3D = { create(container, {reducedMotion}), solveCircuit(components, wires) }
// 交互: 拖动器材=移动 · 拖动中按 R=旋转 45° · Shift+拖动=竖直升降 · 空白拖动=转视角
// 场景 API:
//   addEquipment(id, {position, rotation, liquid, fillRatio}) → handle
//   handle.setLiquid(color, ratio) / setGlow(i) / setNeedle(v) / setFlame(on, level, color) /
//         setTemp(c) / setHighlight(on) / getPosition() / getPorts() / setVisible(v) / dispose()
//   connectWire(portA, portB) → {remove}; drawPath(points, color, opts) → {remove}
//   效果: bubbles / precipitate / flame / glowLamp / smoke / colorTween / splashing
//         simmer(沸腾微气泡, 独立通道) / steam(蒸汽, 独立通道) —— 均可用 killFxOf(h, 'simmer,steam') 停止
//   resize() / dispose() / resetView() / lookAt(x,y,z) / project(x,y,z)
//   showPorts(on, handles) / setPortSel(handle, portId) —— 接线柱点选连线(配 interact.onPortClick)
;(function () {
  'use strict'

  var EQ = (typeof window !== 'undefined' && window.WGZX_LAB3D_EQUIPMENT) || {}
  var CM = 0.1 // 1cm = 0.1 场景单位
  var DEG = Math.PI / 180

  // ============================================================
  // 电路求解器(纯函数, 不依赖 THREE)
  // components: [{id, type:'source'|'resistor'|'bulb'|'rheostat'|'ammeter'|'voltmeter'|'switch'|'motor',
  //               resistance?, voltage?, closed?}]
  // wires: [{from:'id.1', to:'id.2'}] 或 ['a.1','b.1'] 或 [handlePortA, handlePortB]
  // 返回 {ok, Req, I, U, currents{}, voltages{}, powers{}, notes[]}
  // ============================================================
  function solveCircuit(components, wires) {
    var comps = (components || []).slice()
    var out = { ok: false, Req: Infinity, I: 0, U: 0, currents: {}, voltages: {}, powers: {}, notes: [] }
    if (!comps.length) return out

    var parent = {}
    function ensure(x) { if (!(x in parent)) parent[x] = x; return x }
    function find(x) { ensure(x); while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x] } return x }
    function union(a, b) { var ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb }

    var edges = []
    var src = null
    for (var i = 0; i < comps.length; i++) {
      var c = comps[i]
      var t1 = c.id + '.1', t2 = c.id + '.2'
      ensure(t1); ensure(t2)
      var type = c.type || 'resistor'
      var R = c.resistance
      if (R == null) {
        R = type === 'bulb' ? 8 : type === 'ammeter' ? 0.001 : type === 'switch' ? 0.001 : type === 'voltmeter' ? 1e6 : type === 'motor' ? 6 : 1
      }
      if (type === 'source') {
        if (!src) src = { id: c.id, n1: t1, n2: t2, U: c.voltage || 0 }
        continue
      }
      if (type === 'switch' && c.closed === false) { out.notes.push('开关 ' + c.id + ' 断开'); continue }
      edges.push({ id: c.id, type: type, n1: t1, n2: t2, R: Math.max(1e-6, R), leaf: true })
    }
    if (!src) { out.notes.push('缺少电源'); return out }

    // 导线 → 合并节点
    var list = wires || []
    for (var w = 0; w < list.length; w++) {
      var it = list[w]
      var a, b
      if (Array.isArray(it)) { a = it[0]; b = it[1] }
      else { a = it.from; b = it.to }
      if (a && b) { ensure(a); ensure(b); union(a, b) }
    }

    var A = find(src.n1), B = find(src.n2)
    if (A === B) { out.notes.push('电源被导线短接'); return out }

    // ---- 串并联化简(带归约树) ----
    var es = edges.map(function (e) { return { n1: find(e.n1), n2: find(e.n2), R: e.R, leaf: e.leaf, id: e.id, children: null } })
    var guard = 0
    while (guard++ < 400) {
      // 串联: 非端点节点恰好连 2 条边
      var deg = {}, node = null
      for (var k = 0; k < es.length; k++) { deg[es[k].n1] = (deg[es[k].n1] || 0) + 1; deg[es[k].n2] = (deg[es[k].n2] || 0) + 1 }
      var keys = Object.keys(deg)
      for (var q = 0; q < keys.length; q++) {
        if (keys[q] !== A && keys[q] !== B && deg[keys[q]] === 2) { node = keys[q]; break }
      }
      if (node) {
        var inc = []
        for (var k2 = 0; k2 < es.length; k2++) if (es[k2].n1 === node || es[k2].n2 === node) inc.push(es[k2])
        if (inc.length === 2) {
          var e1 = inc[0], e2 = inc[1]
          var o1 = e1.n1 === node ? e1.n2 : e1.n1
          var o2 = e2.n1 === node ? e2.n2 : e2.n1
          var ne = { n1: o1, n2: o2, R: e1.R + e2.R, leaf: false, children: [{ e: e1, kind: 'series' }, { e: e2, kind: 'series' }] }
          es = es.filter(function (x) { return x !== e1 && x !== e2 })
          es.push(ne)
          continue
        }
      }
      // 并联: 同一对节点
      var done = false
      for (var m = 0; m < es.length && !done; m++) {
        for (var n = m + 1; n < es.length; n++) {
          var x1 = es[m], x2 = es[n]
          var same = (x1.n1 === x2.n1 && x1.n2 === x2.n2) || (x1.n1 === x2.n2 && x1.n2 === x2.n1)
          if (same) {
            var Rp = 1 / (1 / x1.R + 1 / x2.R)
            var np = { n1: x1.n1, n2: x1.n2, R: Rp, leaf: false, children: [{ e: x1, kind: 'parallel' }, { e: x2, kind: 'parallel' }] }
            es = es.filter(function (x) { return x !== x1 && x !== x2 })
            es.push(np)
            done = true
            break
          }
        }
      }
      if (done) continue
      break
    }

    var finalEdge = null
    for (var f = 0; f < es.length; f++) {
      if ((es[f].n1 === A && es[f].n2 === B) || (es[f].n1 === B && es[f].n2 === A)) { finalEdge = es[f]; break }
    }
    if (!finalEdge || es.length > 1) {
      // 未能完全化简(悬空支路等): 取 A-B 间等效电阻, 其余支路忽略
      if (!finalEdge) { out.notes.push('电路未形成回路'); return out }
      out.notes.push('存在未连通支路, 已按主回路计算')
    }
    var Req = finalEdge.R
    if (!isFinite(Req) || Req <= 1e-6) { out.notes.push('短路: 电阻近似为 0'); Req = 1e-6 }
    var U = src.U
    var I = U / Req
    out.ok = true; out.Req = Req; out.I = I; out.U = U

    function distribute(node, cur, vol) {
      if (!node) return
      if (node.leaf) {
        out.currents[node.id] = cur
        out.voltages[node.id] = vol
        out.powers[node.id] = cur * vol
        return
      }
      var kind = node.children[0].kind
      for (var c2 = 0; c2 < node.children.length; c2++) {
        var ch = node.children[c2]
        if (kind === 'series') distribute(ch.e, cur, cur * ch.e.R)
        else distribute(ch.e, vol / ch.e.R, vol)
      }
    }
    distribute(finalEdge, I, U)
    out.currents[src.id] = I
    out.voltages[src.id] = U
    out.powers[src.id] = U * I
    return out
  }

  // ============================================================
  // 3D 场景
  // ============================================================
  function create(container, options) {
    options = options || {}
    var THREE = window.THREE
    if (!THREE) throw new Error('THREE 未加载')
    var reduced = !!options.reducedMotion

    var scene = new THREE.Scene()
    scene.background = new THREE.Color(0xf2ece1)
    scene.fog = new THREE.Fog(0xf2ece1, 26, 60)

    var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200)
    camera.position.set(7.5, 6.2, 10.5)

    var renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    } catch (e) {
      throw new Error('WebGL 初始化失败: ' + (e && e.message))
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    if (THREE.sRGBEncoding && 'outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.setAttribute('aria-label', '3D 实验台视口')
    container.appendChild(renderer.domElement)

    // ---------- 拾取/拖拽事件(先于 OrbitControls 注册: 按住器材时抢占该次按下, 不转镜头) ----------
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointermove', onPointerMove)
    renderer.domElement.addEventListener('pointerup', onPointerUp)
    renderer.domElement.addEventListener('pointercancel', onPointerCancel)

    var controls = new THREE.OrbitControls(camera, renderer.domElement)
    controls.target.set(0, 1.15, 0)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.minDistance = 3.2
    controls.maxDistance = 32
    controls.minPolarAngle = 0.12
    controls.maxPolarAngle = Math.PI * 0.495 // 不允许钻到桌面以下
    controls.screenSpacePanning = false
    controls.update()

    // ---------- 材质库 ----------
    function phong(o) { return new THREE.MeshPhongMaterial(o) }
    function std(o) { return new THREE.MeshStandardMaterial(o) }
    var MAT = {
      // 玻璃: 白色透明(中性白, 不再带蓝), 更薄更通透 → 器材内部液体颜色能透出来
      glass: phong({ color: 0xf4f7f8, transparent: true, opacity: 0.2, shininess: 130, specular: 0xffffff, side: THREE.DoubleSide, depthWrite: false }),
      glassSolid: phong({ color: 0xf0f4f5, transparent: true, opacity: 0.38, shininess: 120, specular: 0xffffff, side: THREE.DoubleSide, depthWrite: false }),
      metal: std({ color: 0x9aa3ad, metalness: 0.65, roughness: 0.34 }),
      metalDark: std({ color: 0x4b515a, metalness: 0.6, roughness: 0.42 }),
      wood: std({ color: 0xa9764a, roughness: 0.78 }),
      woodDark: std({ color: 0x7c5330, roughness: 0.82 }),
      ceramic: std({ color: 0xf2efe8, roughness: 0.55 }),
      plastic: std({ color: 0x3b3f46, roughness: 0.5 }),
      plasticWhite: std({ color: 0xf4f4f0, roughness: 0.6 }),
      rubber: std({ color: 0x2b2b2b, roughness: 0.92 }),
      brass: std({ color: 0xc8a24a, metalness: 0.8, roughness: 0.3 }),
      copper: std({ color: 0xb87333, metalness: 0.7, roughness: 0.35 }),
      mirror: std({ color: 0xdfe9f2, metalness: 1, roughness: 0.05 }),
      white: std({ color: 0xfafaf7, roughness: 0.85 }),
      black: std({ color: 0x23262b, roughness: 0.6 }),
      red: std({ color: 0xc0392b, roughness: 0.5 }),
      green: std({ color: 0x2f8f46, roughness: 0.6 }),
      blue: std({ color: 0x2f6fd1, roughness: 0.55 }),
      yellow: std({ color: 0xd8a520, roughness: 0.6 }),
      plant: std({ color: 0x4f8f3a, roughness: 0.85 }),
      wax: std({ color: 0xf6f0dc, roughness: 0.7 }),
      wireRed: std({ color: 0xc0392b, roughness: 0.6 }),
      wireBlack: std({ color: 0x22252a, roughness: 0.6 }),
    }

    // ---------- 基础几何助手(尺寸单位: cm) ----------
    function put(mesh, x, y, z) { mesh.position.set((x || 0) * CM, (y || 0) * CM, (z || 0) * CM); return mesh }
    function box(w, h, d, m) { return new THREE.Mesh(new THREE.BoxGeometry(w * CM, h * CM, d * CM), m || MAT.metal) }
    function cyl(rt, rb, h, m, seg) { return new THREE.Mesh(new THREE.CylinderGeometry(rt * CM, rb * CM, h * CM, seg || 16), m || MAT.metal) }
    function sph(r, m, seg) { return new THREE.Mesh(new THREE.SphereGeometry(r * CM, seg || 16, Math.max(8, Math.round((seg || 16) / 2))), m || MAT.metal) }
    function tor(r, tube, m, seg) { return new THREE.Mesh(new THREE.TorusGeometry(r * CM, tube * CM, 8, seg || 20), m || MAT.metal) }
    function lathe(pts, m, seg) {
      var v = []
      for (var i = 0; i < pts.length; i++) v.push(new THREE.Vector2(Math.max(0, pts[i][0]) * CM, pts[i][1] * CM))
      var g = new THREE.LatheGeometry(v, seg || 26)
      var mesh = new THREE.Mesh(g, m || MAT.glass)
      mesh.renderOrder = 2
      return mesh
    }
    function shadow(mesh) { mesh.castShadow = true; mesh.receiveShadow = true; return mesh }
    // 液体: 低高光(深色 specular)避免灯光把颜色洗白, 透明度略高 → 元素颜色可辨
    function liquidMesh(r, h, baseY, color) {
      var g = new THREE.CylinderGeometry(r * CM, r * CM, h * CM, 20)
      var m = phong({ color: new THREE.Color(color || '#e6eef2'), transparent: true, opacity: 0.9, shininess: 22, specular: 0x1c1c1c })
      var mesh = new THREE.Mesh(g, m)
      mesh.position.y = (baseY + h / 2) * CM
      mesh.renderOrder = 1
      return mesh
    }
    function marks(r, y0, y1, n) {
      var pos = []
      for (var i = 0; i < (n || 6); i++) {
        var y = y0 + ((y1 - y0) * i) / ((n || 6) - 1)
        var len = i % 2 === 0 ? 0.9 : 0.55
        pos.push((r - len) * CM, y * CM, 0, r * CM, y * CM, 0)
      }
      var g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x6b625a, transparent: true, opacity: 0.65 }))
    }

    // ---------- 场景: 实验台 + 背景墙 + 灯光 ----------
    var bench = new THREE.Group()
    scene.add(bench)

    var table = box(160, 5, 100, MAT.wood)
    table.position.y = -2.5 * CM
    table.receiveShadow = true
    scene.add(table)
    var tableEdge = box(160, 2.2, 100, MAT.woodDark)
    tableEdge.position.y = -6.2 * CM
    scene.add(tableEdge)
    // 桌沿高光
    var strip = box(160, 0.35, 0.5, MAT.brass)
    strip.position.set(0, 0.05 * CM, 50 * CM)
    scene.add(strip)

    var wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 18), std({ color: 0xe7dfd0, roughness: 0.95 }))
    wall.position.set(0, 7, -7)
    wall.receiveShadow = true
    scene.add(wall)
    var shelf = box(140, 1.6, 6, MAT.woodDark)
    shelf.position.set(0, 62 * CM, -66 * CM)
    scene.add(shelf)
    // 墙面横线装饰
    var line = box(140, 0.25, 0.2, MAT.brass)
    line.position.set(0, 42 * CM, -69 * CM)
    scene.add(line)

    // 灯光: 环境光/半球光压低, 主光保留 → 玻璃器材不再被照成一片白, 内部颜色(液体/沉淀)层次可辨
    scene.add(new THREE.AmbientLight(0xffffff, 0.4))
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8a74, 0.2))
    var sun = new THREE.DirectionalLight(0xfff4e6, 0.78)
    sun.position.set(8, 14, 9)
    sun.castShadow = true
    // 阴影质量(修复「影子错位」): 器材是厘米级, 1024 贴图会把温度计/玻璃棒等细件的影子糊成与本体脱节的断线;
    // 桌面 4096 / 移动 2048, 视锥收紧到台面(±11), normalBias 消除桌面自阴影条纹且让影子紧贴器材底部
    var isSmall = (window.innerWidth || 1280) < 900 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '')
    var shadowRes = Math.min(isSmall ? 2048 : 4096, (renderer.capabilities && renderer.capabilities.maxTextureSize) || 2048)
    sun.shadow.mapSize.set(shadowRes, shadowRes)
    sun.shadow.camera.left = -11; sun.shadow.camera.right = 11
    sun.shadow.camera.top = 11; sun.shadow.camera.bottom = -11
    sun.shadow.camera.near = 2; sun.shadow.camera.far = 40
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.bias = -0.0002
    sun.shadow.normalBias = 0.012
    scene.add(sun)
    var warm = new THREE.PointLight(0xffd9a8, 0.3, 34)
    warm.position.set(-7, 8, 6)
    scene.add(warm)

    // ---------- 器材建模 ----------
    var handleList = []
    var uidSeq = 0
    var portObjs = []

    function defPorts(def, group) {
      var arr = []
      var ps = def.ports || []
      for (var i = 0; i < ps.length; i++) {
        var p = ps[i]
        var local = new THREE.Vector3(p.pos[0] * CM, p.pos[1] * CM, p.pos[2] * CM)
        var obj = {
          id: p.id, type: p.type, local: local, group: group,
          world: function () { this.group.updateWorldMatrix(true, false); return this.group.localToWorld(this.local.clone()) },
        }
        arr.push(obj)
      }
      return arr
    }

    // 各 shape 建模: 返回 {group, liquid:{mesh,r,h,baseY}|null, needle, glow, flame, ports, size}
    var BUILD = {
      'test-tube': function (def) {
        var r = def.size.w / 2, h = def.size.h
        var g = new THREE.Group()
        g.add(lathe([[0, 0.05], [r * 0.5, 0.12], [r, 0.62], [r, h], [r - 0.18, h], [r - 0.18, 0.75], [r * 0.45, 0.3], [0, 0.3]], MAT.glass))
        var liq = liquidMesh(r - 0.24, h - 1.1, 0.62, def.liquid && def.liquid.color)
        g.add(liq)
        g.add(marks(r - 0.1, h * 0.35, h * 0.9, 5))
        return finish(g, liq, r - 0.24, h - 1.1, 0.62, def)
      },
      'beaker': function (def) {
        var r = def.size.w / 2, h = def.size.h
        var g = new THREE.Group()
        g.add(lathe([[0, 0.18], [r * 0.86, 0.2], [r, 0.6], [r, h], [r - 0.22, h], [r - 0.22, 0.78], [r * 0.8, 0.62], [0, 0.6]], MAT.glass))
        var liq = liquidMesh(r - 0.28, h - 1.0, 0.66, def.liquid && def.liquid.color)
        g.add(liq)
        g.add(marks(r - 0.05, h * 0.22, h * 0.88, 7))
        return finish(g, liq, r - 0.28, h - 1.0, 0.66, def)
      },
      'flask-conical': function (def) {
        var r = def.size.w / 2, h = def.size.h, nr = 1.25
        var g = new THREE.Group()
        g.add(lathe([[0, 0.2], [r * 0.8, 0.24], [r, 0.95], [r * 0.92, 2.1], [nr, h * 0.58], [nr, h], [nr - 0.2, h], [nr - 0.2, h * 0.58], [r * 0.82, 2.1], [r * 0.72, 1.0], [0, 0.8]], MAT.glass))
        var liq = liquidMesh(r * 0.78, h * 0.42, 0.9, def.liquid && def.liquid.color)
        g.add(liq)
        return finish(g, liq, r * 0.78, h * 0.42, 0.9, def)
      },
      'flask-flat': function (def) {
        var r = def.size.w / 2, h = def.size.h, nr = 1.35
        var g = new THREE.Group()
        g.add(lathe([[0, 0.2], [r * 0.82, 0.24], [r, 1.3], [r, h * 0.46], [nr, h * 0.66], [nr, h], [nr - 0.2, h], [nr - 0.2, h * 0.66], [r * 0.86, h * 0.46], [r * 0.84, 1.3], [0, 0.8]], MAT.glass))
        var liq = liquidMesh(r * 0.8, h * 0.38, 1.0, def.liquid && def.liquid.color)
        g.add(liq)
        return finish(g, liq, r * 0.8, h * 0.38, 1.0, def)
      },
      'flask-round': function (def) {
        var r = def.size.w / 2, h = def.size.h, nr = 1.35
        var g = new THREE.Group()
        var body = sph(r, MAT.glass, 24)
        body.scale.y = 0.92
        body.position.y = r * 0.95 * CM
        body.renderOrder = 2
        g.add(body)
        g.add(put(cyl(nr, nr, h - r * 1.5, MAT.glass), 0, r * 1.5 + (h - r * 1.5) / 2, 0))
        var liq = liquidMesh(r * 0.78, r * 0.6, 0.35, def.liquid && def.liquid.color)
        g.add(liq)
        return finish(g, liq, r * 0.78, r * 0.6, 0.35, def)
      },
      'gas-bottle': function (def) {
        var r = def.size.w / 2, h = def.size.h
        var g = new THREE.Group()
        g.add(lathe([[0, 0.2], [r * 0.92, 0.22], [r, 0.5], [r, h], [r - 0.22, h], [r - 0.22, 0.75], [r * 0.86, 0.6], [0, 0.6]], MAT.glass))
        var liq = liquidMesh(r - 0.26, h - 1.2, 0.7, def.liquid && def.liquid.color)
        g.add(liq)
        return finish(g, liq, r - 0.26, h - 1.2, 0.7, def)
      },
      'cylinder': function (def) {
        var r = def.size.w / 2, h = def.size.h
        var g = new THREE.Group()
        g.add(lathe([[0, 0.16], [r * 1.55, 0.18], [r * 1.55, 0.55], [r * 1.05, 0.75], [r, 1.0], [r, h], [r - 0.16, h], [r - 0.16, 1.1], [r * 0.8, 0.85], [0, 0.8]], MAT.glass))
        var liq = liquidMesh(r - 0.2, h - 1.3, 1.1, def.liquid && def.liquid.color)
        g.add(liq)
        g.add(marks(r + 0.05, h * 0.18, h * 0.94, 10))
        return finish(g, liq, r - 0.2, h - 1.3, 1.1, def)
      },
      'evaporating-dish': function (def) {
        var r = def.size.w / 2, h = def.size.h
        var g = new THREE.Group()
        g.add(lathe([[0, 0.15], [r * 0.7, 0.2], [r, h * 0.55], [r, h], [r - 0.28, h], [r * 0.62, h * 0.5], [0, h * 0.42]], MAT.ceramic))
        var liq = liquidMesh(r * 0.8, h * 0.4, h * 0.3, def.liquid && def.liquid.color)
        g.add(liq)
        return finish(g, liq, r * 0.8, h * 0.4, h * 0.3, def)
      },
      'watch-glass': function (def) {
        var r = def.size.w / 2
        var g = new THREE.Group()
        var m = sph(r, MAT.glassSolid, 20)
        m.scale.y = 0.16
        m.position.y = 0.3 * CM
        g.add(m)
        return finish(g, null, 0, 0, 0, def)
      },
      'petri-dish': function (def) {
        var r = def.size.w / 2, h = def.size.h
        var g = new THREE.Group()
        g.add(put(cyl(r, r, h * 0.55, MAT.glass), 0, h * 0.28, 0))
        g.add(put(cyl(r * 0.97, r * 0.97, h * 0.18, MAT.glassSolid), 0, h * 0.68, 0))
        var liq = liquidMesh(r * 0.86, h * 0.28, h * 0.06, def.liquid && def.liquid.color)
        g.add(liq)
        return finish(g, liq, r * 0.86, h * 0.28, h * 0.06, def)
      },
      'dropper-bottle': function (def) {
        var r = def.size.w / 2, h = def.size.h
        var g = new THREE.Group()
        g.add(lathe([[0, 0.15], [r, 0.2], [r, h * 0.55], [r * 0.55, h * 0.72], [r * 0.55, h], [r * 0.4, h], [r * 0.4, h * 0.7], [r * 0.82, h * 0.5], [0, h * 0.4]], MAT.glass))
        g.add(put(cyl(r * 0.62, r * 0.62, 1.6, MAT.plastic), 0, h * 1.04, 0))
        var liq = liquidMesh(r * 0.78, h * 0.4, 0.5, def.liquid && def.liquid.color)
        g.add(liq)
        return finish(g, liq, r * 0.78, h * 0.4, 0.5, def)
      },
      'reagent-bottle': function (def) {
        var r = def.size.w / 2, h = def.size.h
        var g = new THREE.Group()
        g.add(lathe([[0, 0.2], [r * 0.92, 0.24], [r, 0.7], [r, h * 0.7], [r * 0.55, h * 0.85], [r * 0.55, h], [r * 0.38, h], [r * 0.38, h * 0.83], [r * 0.84, h * 0.66], [r * 0.84, 0.8], [0, 0.7]], MAT.glass))
        g.add(put(cyl(r * 0.62, r * 0.62, 1.3, MAT.plastic), 0, h * 1.03, 0))
        var liq = liquidMesh(r * 0.82, h * 0.55, 0.9, def.liquid && def.liquid.color)
        g.add(liq)
        return finish(g, liq, r * 0.82, h * 0.55, 0.9, def)
      },
      'reagent': function (def) {
        var g = new THREE.Group()
        g.add(lathe([[0, 0.18], [1.6, 0.2], [1.9, 0.55], [1.9, 6.4], [1.2, 7.4], [1.2, 8.6], [0.95, 8.6], [0.95, 7.4], [1.62, 6.3], [1.62, 0.7], [0, 0.6]], MAT.glass))
        g.add(put(cyl(1.35, 1.35, 1.1, MAT.plastic), 0, 9.1, 0))
        var liq = liquidMesh(1.62, 5.2, 0.7, def.liquid && def.liquid.color)
        g.add(liq)
        return finish(g, liq, 1.62, 5.2, 0.7, def)
      },
      'alcohol-lamp': function (def) {
        var r = def.size.w / 2, h = def.size.h
        var g = new THREE.Group()
        g.add(lathe([[0, 0.2], [r * 0.9, 0.24], [r, 0.7], [r * 0.98, h * 0.55], [r * 0.42, h * 0.72], [r * 0.42, h * 0.86], [r * 0.3, h * 0.86], [r * 0.3, h * 0.7], [r * 0.82, h * 0.5], [r * 0.84, 0.8], [0, 0.7]], MAT.glass))
        g.add(put(cyl(r * 0.34, r * 0.34, 1.2, MAT.plastic), 0, h * 0.92, 0))
        var liq = liquidMesh(r * 0.8, h * 0.42, 0.8, def.liquid && def.liquid.color)
        g.add(liq)
        var flame = makeFlame(g, 0, h + 0.9, 0)
        return finish(g, liq, r * 0.8, h * 0.42, 0.8, def, { flame: flame })
      },
      'drying-tube': function (def) {
        var g = new THREE.Group()
        var t = tor(3, 0.85, MAT.glass, 18)
        t.rotation.z = Math.PI
        t.position.y = 6 * CM
        g.add(t)
        g.add(put(cyl(0.85, 0.85, 5, MAT.glass), -3, 3.5, 0))
        g.add(put(cyl(0.85, 0.85, 5, MAT.glass), 3, 3.5, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'u-tube': function (def) {
        var g = new THREE.Group()
        var t = tor(2.4, 0.75, MAT.glass, 18)
        t.rotation.z = Math.PI
        t.position.y = 2.4 * CM
        g.add(t)
        g.add(put(cyl(0.75, 0.75, 7.5, MAT.glass), -2.4, 6, 0))
        g.add(put(cyl(0.75, 0.75, 7.5, MAT.glass), 2.4, 6, 0))
        var liq = liquidMesh(0.62, 3.6, 2.4, def.liquid && def.liquid.color)
        g.add(liq)
        return finish(g, liq, 0.62, 3.6, 2.4, def)
      },
      'tube-clamp': function (def) {
        var g = new THREE.Group()
        g.add(put(box(2.2, 12, 1.6, MAT.wood), 0, 6, 0))
        g.add(put(box(4.6, 1.4, 1.6, MAT.wood), 0, 12.6, 0))
        g.add(put(box(1.2, 5.4, 1.4, MAT.wood), -2.6, 15, 0))
        g.add(put(box(1.2, 5.4, 1.4, MAT.wood), 2.6, 15, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'glass-rod': function (def) {
        var g = new THREE.Group()
        var m = put(cyl(0.32, 0.32, def.size.h, MAT.glassSolid), 0, def.size.h / 2, 0)
        m.rotation.z = 0
        g.add(m)
        return finish(g, null, 0, 0, 0, def)
      },
      'dropper': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(0.35, 0.28, 8, MAT.glassSolid), 0, 4, 0))
        g.add(put(sph(0.9, MAT.rubber), 0, 8.6, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'funnel': function (def) {
        var g = new THREE.Group()
        var cone = new THREE.Mesh(new THREE.CylinderGeometry(4 * CM, 0.55 * CM, 6.4 * CM, 20, 1, true), MAT.glass)
        cone.position.y = 9.4 * CM; cone.renderOrder = 2
        g.add(cone)
        g.add(put(cyl(0.5, 0.5, 7, MAT.glass), 0, 3.5, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'funnel-long': function (def) {
        var g = new THREE.Group()
        var cone = new THREE.Mesh(new THREE.CylinderGeometry(3.4 * CM, 0.6 * CM, 5 * CM, 20, 1, true), MAT.glass)
        cone.position.y = 14.4 * CM; cone.renderOrder = 2
        g.add(cone)
        g.add(put(cyl(0.55, 0.55, 13, MAT.glass), 0, 6, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'funnel-separating': function (def) {
        var g = new THREE.Group()
        var cone = new THREE.Mesh(new THREE.CylinderGeometry(3.4 * CM, 1.4 * CM, 8 * CM, 20, 1, true), MAT.glass)
        cone.position.y = 12 * CM; cone.renderOrder = 2
        g.add(cone)
        g.add(put(cyl(0.6, 0.6, 9, MAT.glass), 0, 4, 0))
        g.add(put(cyl(1.1, 1.1, 1.2, MAT.plastic), 0, 8, 0))
        var liq = liquidMesh(2.2, 2.6, 9.6, def.liquid && def.liquid.color)
        g.add(liq)
        return finish(g, liq, 2.2, 2.6, 9.6, def)
      },
      'delivery-tube': function (def) {
        var g = new THREE.Group()
        var elbow = tor(1.6, 0.42, MAT.glass, 14)
        elbow.rotation.z = Math.PI / 2
        elbow.position.set(0, 11 * CM, 0)
        g.add(elbow)
        g.add(put(cyl(0.42, 0.42, 8, MAT.glass), -1.6, 7, 0))
        g.add(put(cyl(0.42, 0.42, 5, MAT.glass), 2.6, 11, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'water-trough': function (def) {
        var w = def.size.w, h = def.size.h, d = def.size.d
        var g = new THREE.Group()
        g.add(put(box(w, 0.6, d, MAT.glass), 0, 0.3, 0))
        g.add(put(box(w, h, 0.6, MAT.glass), 0, h / 2, -d / 2))
        g.add(put(box(w, h, 0.6, MAT.glass), 0, h / 2, d / 2))
        g.add(put(box(0.6, h, d, MAT.glass), -w / 2, h / 2, 0))
        g.add(put(box(0.6, h, d, MAT.glass), w / 2, h / 2, 0))
        var liq = liquidMesh(w * 0.44, h * 0.72, 0.7, def.liquid && def.liquid.color)
        liq.scale.z = 0.72
        liq.geometry = new THREE.BoxGeometry(w * 0.88 * CM, h * 0.72 * CM, d * 0.88 * CM)
        liq.position.y = (0.7 + (h * 0.72) / 2) * CM
        g.add(liq)
        return finish(g, { mesh: liq, r: w * 0.44, h: h * 0.72, baseY: 0.7 }, w * 0.44, h * 0.72, 0.7, def)
      },
      'stand': function (def) {
        var g = new THREE.Group()
        g.add(put(box(20, 1.6, 12, MAT.metalDark), 0, 0.8, 0))
        g.add(put(cyl(0.9, 0.9, 38, MAT.metal), -6, 20, 0))
        var ring = tor(4.4, 0.45, MAT.metal, 20)
        ring.rotation.x = Math.PI / 2
        ring.position.set(-6 * CM, 18 * CM, 0)
        g.add(ring)
        g.add(put(box(14, 1.1, 1.1, MAT.metal), 1, 30, 0))
        g.add(put(box(1.6, 4.2, 4.2, MAT.metalDark), 7.5, 28.5, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'test-tube-rack': function (def) {
        var g = new THREE.Group()
        g.add(put(box(18, 1.2, 8, MAT.wood), 0, 0.6, 0))
        g.add(put(box(18, 1.2, 8, MAT.wood), 0, 5.4, 0))
        g.add(put(box(1.2, 5, 8, MAT.wood), -8.4, 2.6, 0))
        g.add(put(box(1.2, 5, 8, MAT.wood), 8.4, 2.6, 0))
        for (var i = -2; i <= 2; i++) g.add(put(cyl(0.85, 0.85, 1.4, MAT.woodDark), i * 3.2, 5.6, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'crucible-tongs': function (def) {
        var g = new THREE.Group()
        g.add(put(box(1.2, 16, 1.2, MAT.metal), 0, 8, 0))
        var a = box(1, 7, 1, MAT.metal); a.position.set(0, 17 * CM, 0); a.rotation.z = 0.32; g.add(a)
        var b = box(1, 7, 1, MAT.metal); b.position.set(0, 17 * CM, 0); b.rotation.z = -0.32; g.add(b)
        return finish(g, null, 0, 0, 0, def)
      },
      'tweezers': function (def) {
        var g = new THREE.Group()
        var a = box(0.5, 11, 0.9, MAT.metal); a.position.set(0, 5.5 * CM, 0); a.rotation.z = 0.1; g.add(a)
        var b = box(0.5, 11, 0.9, MAT.metal); b.position.set(0, 5.5 * CM, 0); b.rotation.z = -0.1; g.add(b)
        return finish(g, null, 0, 0, 0, def)
      },
      'spatula': function (def) {
        var g = new THREE.Group()
        g.add(put(box(1.4, 11, 0.35, MAT.metal), 0, 5.5, 0))
        var s = sph(1.1, MAT.metal, 12); s.scale.y = 0.32; s.position.y = 11.4 * CM; g.add(s)
        return finish(g, null, 0, 0, 0, def)
      },
      'wire-gauze': function (def) {
        var g = new THREE.Group()
        g.add(put(box(12, 0.22, 12, MAT.metal), 0, 0.11, 0))
        g.add(put(box(12, 0.3, 0.35, MAT.metalDark), 0, 0.15, -6))
        g.add(put(box(12, 0.3, 0.35, MAT.metalDark), 0, 0.15, 6))
        return finish(g, null, 0, 0, 0, def)
      },
      'tripod': function (def) {
        var g = new THREE.Group()
        var ring = tor(6, 0.35, MAT.metalDark, 20)
        ring.rotation.x = Math.PI / 2
        ring.position.y = 11.6 * CM
        g.add(ring)
        for (var i = 0; i < 3; i++) {
          var ang = (i * Math.PI * 2) / 3
          var leg = cyl(0.35, 0.35, 12, MAT.metalDark)
          leg.position.set(Math.cos(ang) * 5.6 * CM, 5.8 * CM, Math.sin(ang) * 5.6 * CM)
          g.add(leg)
        }
        return finish(g, null, 0, 0, 0, def)
      },
      'combustion-spoon': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(0.28, 0.28, 16, MAT.metal), 0, 8, 0))
        var sp = sph(1.3, MAT.metal, 12); sp.scale.y = 0.42; sp.position.y = 16 * CM; g.add(sp)
        var flame = makeFlame(g, 0, 17.4, 0)
        return finish(g, null, 0, 0, 0, def, { flame: flame })
      },
      'test-tube-brush': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(0.3, 0.3, 12, MAT.wood), 0, 6, 0))
        g.add(put(cyl(1.2, 1.2, 4, MAT.plasticWhite), 0, 14, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'thermometer': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(0.42, 0.42, 18, MAT.glassSolid), 0, 9, 0))
        // 红色感温泡(不透明 → 投太阳影, 温度计落地不「飘」)
        g.add(put(sph(0.75, MAT.red), 0, 0.6, 0))
        // 红色液柱: 底部为原点, setTemp(℃) 时 scale.y 从底部升降; 量程 0~110℃ ↔ 1.2cm~15.6cm
        var colH = 14.4, colBase = 1.2
        var red = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * CM, 0.2 * CM, colH * CM, 12), MAT.red)
        red.geometry.translate(0, (colH * CM) / 2, 0)
        red.position.y = colBase * CM
        red.scale.y = 0.35
        g.add(red)
        g.add(marks(0.55, 4, 16, 10))
        return finish(g, null, 0, 0, 0, def, { thermo: { mesh: red, h: colH, base: colBase, minC: 0, maxC: 110 } })
      },
      'balance': function (def) {
        var g = new THREE.Group()
        g.add(put(box(30, 2, 16, MAT.metalDark), 0, 1, 0))
        g.add(put(box(3, 12, 3, MAT.metal), 0, 7, 0))
        var beam = box(24, 0.9, 1.6, MAT.brass); beam.position.y = 13 * CM; g.add(beam)
        var panL = put(cyl(4, 4, 0.5, MAT.metal), -11, 9.5, 0)
        var panR = put(cyl(4, 4, 0.5, MAT.metal), 11, 9.5, 0)
        g.add(panL); g.add(panR)
        var needle = box(0.4, 5, 0.4, MAT.red)
        needle.position.set(0, 15.4 * CM, 0)
        needle.geometry.translate(0, -2.5 * CM, 0)
        g.add(needle)
        g.add(put(box(6, 5, 0.6, MAT.plasticWhite), 0, 16.5, -0.6))
        // 横梁 + 两盘引用: setNeedle(v) 时横梁倾斜、两盘一升一降(天平真的「动」)
        return finish(g, null, 0, 0, 0, def, { needle: needle, beam: beam, pans: [panL, panR], panY: 9.5 })
      },
      'spring-scale': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(1.5, 1.5, 14, MAT.plastic), 0, 8, 0))
        g.add(put(cyl(1.5, 1.5, 1, MAT.metal), 0, 15.4, 0))
        g.add(put(tor(0.9, 0.18, MAT.metal, 12), 0, 16.4, 0))
        g.add(put(tor(0.9, 0.18, MAT.metal, 12), 0, 0.4, 0))
        var spring = put(cyl(1.05, 1.05, 10, MAT.metal), 0, 6, 0)
        g.add(spring)
        var needle = box(3.6, 0.35, 0.3, MAT.red)
        needle.position.set(0, 0, 1.55 * CM)
        g.add(needle)
        g.add(marks(1.55, 3, 13, 9))
        return finish(g, null, 0, 0, 0, def, { needle: needle, spring: spring })
      },
      'ruler': function (def) {
        var g = new THREE.Group()
        g.add(put(box(20, 0.25, 2.6, MAT.plasticWhite), 0, 0.12, 0))
        for (var i = 0; i <= 20; i++) g.add(put(box(0.1, 0.05, i % 5 === 0 ? 1.2 : 0.7, MAT.black), -10 + i, 0.28, -1.3 + (i % 5 === 0 ? 0.6 : 0.35)))
        return finish(g, null, 0, 0, 0, def)
      },
      'pulley': function (def) {
        var g = new THREE.Group()
        g.add(put(box(1, 14, 1, MAT.metalDark), 0, 7, 0))
        var w1 = cyl(3.6, 3.6, 1.2, MAT.metal); w1.rotation.x = Math.PI / 2; w1.position.y = 12 * CM; g.add(w1)
        var w2 = cyl(3.6, 3.6, 1.2, MAT.metal); w2.rotation.x = Math.PI / 2; w2.position.y = 3 * CM; g.add(w2)
        g.add(put(box(4, 1, 1, MAT.metalDark), 0, 15, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'hook-weight': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(1, 1, 3.4, MAT.metalDark), 0, 1.7, 0))
        g.add(put(tor(0.5, 0.14, MAT.metal, 10), 0, 3.8, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'lever': function (def) {
        var g = new THREE.Group()
        var bar = box(50, 1.2, 1.2, MAT.wood); bar.position.y = 6 * CM; g.add(bar)
        var tri = new THREE.Mesh(new THREE.ConeGeometry(2.4 * CM, 5 * CM, 4), MAT.metalDark)
        tri.position.y = 2.5 * CM; g.add(tri)
        for (var i = -5; i <= 5; i++) g.add(put(box(0.12, 0.12, 1.3, MAT.black), i * 5, 6, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'pressure-gauge': function (def) {
        var g = new THREE.Group()
        var t = tor(2.6, 0.6, MAT.glass, 18); t.rotation.z = Math.PI; t.position.y = 2.6 * CM; g.add(t)
        g.add(put(cyl(0.6, 0.6, 12, MAT.glass), -2.6, 8, 0))
        g.add(put(cyl(0.6, 0.6, 12, MAT.glass), 2.6, 8, 0))
        var liq = liquidMesh(0.5, 6, 2.6, def.liquid && def.liquid.color)
        g.add(liq)
        g.add(put(box(1, 14, 0.4, MAT.plasticWhite), 0, 7, -2.4))
        return finish(g, liq, 0.5, 6, 2.6, def)
      },
      'hydrometer': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(0.45, 0.45, 14, MAT.glass), 0, 9, 0))
        var b = sph(1.3, MAT.glass, 14); b.scale.y = 1.5; b.position.y = 2.4 * CM; g.add(b)
        return finish(g, null, 0, 0, 0, def)
      },
      'battery': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(0.8, 0.8, 4.6, MAT.metal), 0, 2.3, 0))
        g.add(put(cyl(0.82, 0.82, 2.2, MAT.black), 0, 2.2, 0))
        g.add(put(cyl(0.3, 0.3, 0.5, MAT.brass), 0, 4.85, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'battery-pack': function (def) {
        var g = new THREE.Group()
        g.add(put(box(6, 3.6, 4, MAT.black), 0, 1.8, 0))
        g.add(put(cyl(0.35, 0.35, 0.7, MAT.brass), 2.2, 3.95, 0))
        g.add(put(cyl(0.35, 0.35, 0.7, MAT.brass), -2.2, 3.95, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'switch': function (def) {
        var g = new THREE.Group()
        g.add(put(box(6, 0.9, 3, MAT.plastic), 0, 0.45, 0))
        g.add(put(cyl(0.32, 0.32, 0.9, MAT.brass), -2.4, 1.1, 0))
        g.add(put(cyl(0.32, 0.32, 0.9, MAT.brass), 2.4, 1.1, 0))
        var blade = box(4.6, 0.28, 0.7, MAT.metal)
        blade.position.set(-0.2 * CM, 1.6 * CM, 0)
        g.add(blade)
        return finish(g, null, 0, 0, 0, def, { blade: blade })
      },
      'bulb': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(1.05, 1.05, 1.8, MAT.brass), 0, 0.9, 0))
        var glass = sph(1.9, MAT.glassSolid, 20)
        glass.position.y = 3.2 * CM; glass.renderOrder = 2
        g.add(glass)
        var filament = box(1.2, 1.2, 0.15, MAT.black)
        filament.position.y = 3.1 * CM
        g.add(filament)
        var glowMat = new THREE.MeshBasicMaterial({ color: 0xffd97a, transparent: true, opacity: 0 })
        var glow = sph(2.3, glowMat, 16)
        glow.position.y = 3.2 * CM
        glow.visible = false
        g.add(glow)
        var light = new THREE.PointLight(0xffd27a, 0, 6, 2)
        light.position.set(0, 3.2 * CM, 0)
        g.add(light)
        return finish(g, null, 0, 0, 0, def, { glow: glow, light: light, filament: filament })
      },
      'resistor': function (def) {
        var g = new THREE.Group()
        var body = put(cyl(0.75, 0.75, 4.6, MAT.ceramic), 0, 0.85, 0)
        body.rotation.z = Math.PI / 2
        g.add(body)
        for (var i = 0; i < 3; i++) {
          var band = cyl(0.77, 0.77, 0.42, i === 0 ? MAT.red : i === 1 ? MAT.yellow : MAT.blue)
          band.rotation.z = Math.PI / 2
          band.position.set((-1.2 + i * 1.2) * CM, 0.85 * CM, 0)
          g.add(band)
        }
        g.add(put(cyl(0.22, 0.22, 1.6, MAT.metal), -3, 0.85, 0))
        g.add(put(cyl(0.22, 0.22, 1.6, MAT.metal), 3, 0.85, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'rheostat': function (def) {
        var g = new THREE.Group()
        g.add(put(box(16, 1.1, 6, MAT.ceramic), 0, 0.55, 0))
        var coil = cyl(2.2, 2.2, 13, MAT.copper, 18)
        coil.rotation.z = Math.PI / 2
        coil.position.y = 3 * CM
        g.add(coil)
        for (var i = -5; i <= 5; i++) {
          var ring = tor(2.25, 0.12, MAT.metalDark, 14)
          ring.rotation.y = Math.PI / 2
          ring.position.set(i * 1.2 * CM, 3 * CM, 0)
          g.add(ring)
        }
        g.add(put(box(15, 0.5, 0.5, MAT.metal), 0, 5.9, 0))
        var slider = box(1.6, 2.4, 2.6, MAT.black)
        slider.position.set(0, 4.6 * CM, 0)
        g.add(slider)
        g.add(put(box(0.8, 3.4, 0.8, MAT.metal), 0, 4.6, 1.6))
        return finish(g, null, 0, 0, 0, def, { slider: slider })
      },
      'ammeter': function (def) { return meter(def, 'A') },
      'voltmeter': function (def) { return meter(def, 'V') },
      'galvanometer': function (def) { return meter(def, 'G') },
      'wire': function (def) {
        var g = new THREE.Group()
        for (var i = 0; i < 4; i++) {
          var t = tor(1.6, 0.16, MAT.wireRed, 16)
          t.rotation.x = Math.PI / 2
          t.position.set(0, (0.25 + i * 0.28) * CM, 0)
          g.add(t)
        }
        return finish(g, null, 0, 0, 0, def)
      },
      'motor': function (def) {
        var g = new THREE.Group()
        var body = cyl(2.2, 2.2, 4.6, MAT.metal, 18)
        body.rotation.z = Math.PI / 2
        body.position.y = 2.4 * CM
        g.add(body)
        var shaft = cyl(0.35, 0.35, 2.6, MAT.brass, 10)
        shaft.rotation.z = Math.PI / 2
        shaft.position.set(3.2 * CM, 2.4 * CM, 0)
        g.add(shaft)
        g.add(put(box(3.4, 0.7, 3.4, MAT.metalDark), 0, 0.35, 0))
        return finish(g, null, 0, 0, 0, def, { rotor: shaft })
      },
      'electromagnet': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(0.55, 0.55, 10, MAT.metalDark), 0, 5, 0))
        for (var i = 0; i < 7; i++) {
          var c = tor(1.25, 0.3, MAT.copper, 16)
          c.rotation.x = Math.PI / 2
          c.position.y = (2.2 + i * 0.75) * CM
          g.add(c)
        }
        g.add(put(cyl(0.2, 0.2, 2.2, MAT.brass), -1.5, 1.1, 0))
        g.add(put(cyl(0.2, 0.2, 2.2, MAT.brass), 1.5, 1.1, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'optical-bench': function (def) {
        var g = new THREE.Group()
        g.add(put(box(60, 1.6, 8, MAT.metalDark), 0, 0.8, 0))
        g.add(put(box(60, 0.5, 2.2, MAT.metal), 0, 1.85, 0))
        for (var i = -6; i <= 6; i++) g.add(put(box(0.14, 0.14, 2, MAT.white), i * 5, 1.9, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'lens-convex': function (def) {
        var g = new THREE.Group()
        var lens = sph(4, MAT.glassSolid, 24)
        lens.scale.z = 0.22
        lens.position.y = 4 * CM
        lens.renderOrder = 2
        g.add(lens)
        g.add(put(box(0.6, 8, 0.6, MAT.metalDark), 0, 4, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'lens-concave': function (def) {
        var g = new THREE.Group()
        var lens = lathe([[0, 0.6], [1.4, 0.9], [2.6, 2.2], [4, 4], [2.6, 5.8], [1.4, 7.1], [0, 7.4]], MAT.glassSolid)
        lens.rotation.z = Math.PI / 2
        lens.scale.z = 0.18
        g.add(lens)
        g.add(put(box(0.6, 8, 0.6, MAT.metalDark), 0, 4, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'plane-mirror': function (def) {
        var g = new THREE.Group()
        g.add(put(box(8, 10, 0.5, MAT.mirror), 0, 5, 0))
        g.add(put(box(8.6, 10.6, 0.35, MAT.woodDark), 0, 5, -0.5))
        g.add(put(box(10, 1, 3, MAT.metalDark), 0, 0.5, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'screen': function (def) {
        var g = new THREE.Group()
        g.add(put(box(10, 11, 0.35, MAT.white), 0, 6, 0))
        g.add(put(box(10.6, 0.6, 1.6, MAT.woodDark), 0, 0.3, 0))
        g.add(put(box(0.5, 5, 0.5, MAT.metalDark), 0, 2.6, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'laser': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(0.7, 0.7, 12, MAT.metal), 0, 6, 0))
        g.add(put(cyl(0.75, 0.75, 1.2, MAT.red), 0, 12.4, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'candle': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(1.25, 1.3, 7.4, MAT.wax, 16), 0, 3.7, 0))
        g.add(put(cyl(0.12, 0.12, 1.1, MAT.black), 0, 7.9, 0))
        var flame = makeFlame(g, 0, 9, 0)
        return finish(g, null, 0, 0, 0, def, { flame: flame })
      },
      'microscope': function (def) {
        // 显微镜: 底座 + 弯臂 + 载物台(含通光孔与玻片槽) + 物镜转换器(3 个物镜, 可转动) + 镜筒/目镜 + 粗/细准焦螺旋 + 反光镜
        var g = new THREE.Group()
        g.add(put(box(15, 2.2, 19, MAT.metalDark), 0, 1.1, 0))
        g.add(put(box(12, 1, 15, MAT.black), 0, 2.6, 1))
        // 弯臂(后倾)
        var arm = box(5.5, 17, 7, MAT.metal)
        arm.position.set(0, 10.5 * CM, -5.2 * CM)
        arm.rotation.x = -0.12
        g.add(arm)
        // 载物台
        var stage = put(box(11, 0.9, 11, MAT.metalDark), 0, 8.6, 0.8)
        g.add(stage)
        g.add(put(cyl(1.1, 1.1, 0.2, MAT.black, 16), 0, 9.15, 0.8)) // 通光孔
        // 玻片槽(载玻片放置位, 由视图层把 slide handle 对齐到这里)
        var slideSlot = new THREE.Group()
        slideSlot.position.set(0, 9.3 * CM, 0.8 * CM)
        g.add(slideSlot)
        // 片簧压片夹
        g.add(put(box(3.2, 0.25, 1.1, MAT.metal), 0, 9.4, -0.3))
        // 物镜转换器 + 3 个物镜
        var turret = new THREE.Group()
        turret.position.set(0, 12.4 * CM, 0.6 * CM)
        g.add(turret)
        turret.add(put(cyl(2.4, 2.4, 1.2, MAT.metalDark, 18), 0, 0.3, 0))
        var objectives = []
        for (var oi = 0; oi < 3; oi++) {
          var ang = (oi * Math.PI * 2) / 3
          var obj = new THREE.Group()
          obj.position.set(Math.cos(ang) * 1.9 * CM, 0, Math.sin(ang) * 1.9 * CM)
          var objLen = [3.2, 4.4, 5.6][oi]
          var barrel = cyl(0.55, 0.7, objLen, oi === 1 ? MAT.blue : oi === 2 ? MAT.white : MAT.red, 12)
          barrel.position.y = -(objLen / 2 + 0.5) * CM
          obj.add(barrel)
          obj.add(put(tor(0.62, 0.08, MAT.brass, 12), 0, -0.7, 0))
          objectives.push(obj)
          turret.add(obj)
        }
        turret.rotation.y = 0
        // 镜筒 + 目镜
        var tube = cyl(1.7, 1.7, 10.5, MAT.metal, 16)
        tube.position.set(0, 17.8 * CM, 0.2 * CM)
        tube.rotation.x = 0.06
        g.add(tube)
        g.add(put(cyl(1.25, 1.25, 3.4, MAT.black, 14), 0, 24.6, 0.55))
        g.add(put(cyl(1.45, 1.45, 0.7, MAT.brass, 14), 0, 22.9, 0.45))
        // 粗/细准焦螺旋(两侧大/小旋钮, 调焦时旋转)
        var coarseKnob = cyl(1.9, 1.9, 1.4, MAT.black, 16)
        coarseKnob.rotation.z = Math.PI / 2
        coarseKnob.position.set(-3.4 * CM, 14.5 * CM, -4.6 * CM)
        g.add(coarseKnob)
        var coarseKnob2 = coarseKnob.clone()
        coarseKnob2.position.x = 3.4 * CM
        g.add(coarseKnob2)
        var fineKnob = cyl(1.15, 1.15, 1.1, MAT.brass, 14)
        fineKnob.rotation.z = Math.PI / 2
        fineKnob.position.set(-4.4 * CM, 14.5 * CM, -4.6 * CM)
        g.add(fineKnob)
        var fineKnob2 = fineKnob.clone()
        fineKnob2.position.x = 4.4 * CM
        g.add(fineKnob2)
        // 反光镜
        var mirror = cyl(2.2, 2.2, 0.3, MAT.mirror, 18)
        mirror.rotation.x = Math.PI / 2 - 0.5
        mirror.position.set(0, 3.4 * CM, 1.6 * CM)
        g.add(mirror)
        var micro = {
          turret: turret, objectives: objectives, slideSlot: slideSlot,
          coarseKnob: coarseKnob, coarseKnob2: coarseKnob2, fineKnob: fineKnob, fineKnob2: fineKnob2,
          objectiveIdx: 0,
          /** 切换物镜: 0=10× 1=40× 2=100×(转换器转动到对应物镜朝下) */
          setObjective: function (idx) {
            micro.objectiveIdx = Math.max(0, Math.min(2, idx | 0))
            turret.rotation.y = -micro.objectiveIdx * ((Math.PI * 2) / 3)
          },
          /** 准焦螺旋动画: kind='coarse'|'fine' */
          spinKnob: function (kind, dir) {
            var ks = kind === 'coarse' ? [coarseKnob, coarseKnob2] : [fineKnob, fineKnob2]
            ks[0].rotation.x += (dir || 1) * 0.6
            ks[1].rotation.x += (dir || 1) * 0.6
          },
        }
        micro.setObjective(0)
        return finish(g, null, 0, 0, 0, def, { micro: micro })
      },
      'slide': function (def) {
        var g = new THREE.Group()
        g.add(put(box(7.5, 0.2, 2.5, MAT.glassSolid), 0, 0.1, 0))
        // 标本(液滴/组织), 默认隐藏; setSpecimen(color) 显示
        var spec = put(cyl(0.75, 0.75, 0.12, new THREE.MeshPhongMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.95, shininess: 60 }), 16), 0, 0.26, 0)
        spec.visible = false
        g.add(spec)
        // 盖玻片(盖好后显示)
        var cover = put(box(1.8, 0.12, 1.8, MAT.glassSolid), 0, 0.34, 0)
        cover.visible = false
        g.add(cover)
        return finish(g, null, 0, 0, 0, def, { spec: spec, cover: cover })
      },
      'cover-glass': function (def) {
        var g = new THREE.Group()
        g.add(put(box(1.8, 0.16, 1.8, MAT.glassSolid), 0, 0.08, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'onion': function (def) {
        var g = new THREE.Group()
        var o = sph(2.6, std({ color: 0xd9b48f, roughness: 0.85 }), 14)
        o.scale.y = 0.85
        o.position.y = 2.2 * CM
        g.add(o)
        g.add(put(cyl(0.3, 0.5, 1.6, MAT.plant), 0, 5, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'plant': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(2.6, 2.2, 3.4, MAT.ceramic, 14), 0, 1.7, 0))
        g.add(put(cyl(0.28, 0.34, 10, MAT.plant), 0, 8, 0))
        for (var i = 0; i < 5; i++) {
          var leaf = sph(2.4, MAT.plant, 10)
          leaf.scale.set(1, 0.35, 0.7)
          leaf.position.set(Math.cos(i * 1.3) * 2.2 * CM, (10 + i * 1.6) * CM, Math.sin(i * 1.3) * 2.2 * CM)
          leaf.rotation.z = Math.cos(i) * 0.5
          g.add(leaf)
        }
        return finish(g, null, 0, 0, 0, def)
      },
      'black-paper': function (def) {
        var g = new THREE.Group()
        g.add(put(box(6, 6, 0.1, MAT.black), 0, 3, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'seeds': function (def) {
        var g = new THREE.Group()
        for (var i = 0; i < 9; i++) {
          var s = sph(0.42, std({ color: 0x9aa36b, roughness: 0.8 }), 8)
          s.scale.y = 0.7
          s.position.set(((i % 3) - 1) * 1.5 * CM, 0.4 * CM, (Math.floor(i / 3) - 1) * 1.5 * CM)
          g.add(s)
        }
        return finish(g, null, 0, 0, 0, def)
      },
      'absorb-paper': function (def) {
        var g = new THREE.Group()
        g.add(put(box(8, 0.3, 8, MAT.white), 0, 0.15, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      // ---- 生物器材 ----
      'magnifier': function (def) {
        var g = new THREE.Group()
        var ring = tor(3.2, 0.35, MAT.metalDark, 20)
        ring.rotation.x = Math.PI / 2
        ring.position.y = 3.6 * CM
        g.add(ring)
        var lens = cyl(3, 3, 0.25, MAT.glassSolid, 20)
        lens.position.y = 3.6 * CM
        g.add(lens)
        var handle = put(cyl(0.55, 0.7, 8, MAT.wood, 10), 0, -0.6, 0)
        handle.rotation.z = 0
        g.add(handle)
        return finish(g, null, 0, 0, 0, def)
      },
      'dissecting-needle': function (def) {
        var g = new THREE.Group()
        g.add(put(cyl(0.5, 0.6, 9, MAT.wood, 10), 0, 4.5, 0))
        var needle = cyl(0.08, 0.16, 6, MAT.metal, 8)
        needle.position.y = 12 * CM
        g.add(needle)
        return finish(g, null, 0, 0, 0, def)
      },
      'razor': function (def) {
        var g = new THREE.Group()
        g.add(put(box(7, 1.6, 0.25, MAT.metal), 0, 0.8, 0))
        g.add(put(box(7, 0.5, 0.3, MAT.metalDark), 0, 1.9, 0))
        g.add(put(box(2.2, 0.5, 0.32, MAT.black), 0, 2.4, 0))
        return finish(g, null, 0, 0, 0, def)
      },
      'swab': function (def) {
        var g = new THREE.Group()
        var stick = cyl(0.22, 0.22, 11, MAT.wood, 8)
        stick.rotation.z = Math.PI / 2
        stick.position.y = 0.6 * CM
        g.add(stick)
        var t1 = sph(0.62, MAT.white, 10); t1.position.set(-5.4 * CM, 0.6 * CM, 0); g.add(t1)
        var t2 = sph(0.62, MAT.white, 10); t2.position.set(5.4 * CM, 0.6 * CM, 0); g.add(t2)
        return finish(g, null, 0, 0, 0, def)
      },
      'leaf': function (def) {
        var g = new THREE.Group()
        var leaf = sph(3.2, MAT.plant, 14)
        leaf.scale.set(1.2, 0.12, 0.75)
        leaf.position.y = 0.45 * CM
        g.add(leaf)
        var vein = box(6.5, 0.08, 0.18, std({ color: 0x2f6b2a, roughness: 0.9 }))
        vein.position.y = 0.55 * CM
        g.add(vein)
        return finish(g, null, 0, 0, 0, def)
      },
      'bread': function (def) {
        var g = new THREE.Group()
        var b = sph(3, std({ color: 0xd9c3a0, roughness: 0.95 }), 14)
        b.scale.set(1.1, 0.6, 1)
        b.position.y = 1.8 * CM
        g.add(b)
        for (var i = 0; i < 7; i++) {
          var spot = sph(0.32 + Math.random() * 0.2, std({ color: i % 2 ? 0x4f7a3a : 0x2b2b2b, roughness: 0.95 }), 8)
          spot.position.set((Math.random() - 0.5) * 4.5 * CM, (3 + Math.random() * 0.4) * CM, (Math.random() - 0.5) * 3.4 * CM)
          g.add(spot)
        }
        return finish(g, null, 0, 0, 0, def)
      },
      box: function (def) {
        var g = new THREE.Group()
        g.add(put(box(def.size.w, def.size.h, def.size.d, MAT.metal), 0, def.size.h / 2, 0))
        return finish(g, null, 0, 0, 0, def)
      },
    }

    function meter(def, label) {
      var g = new THREE.Group()
      g.add(put(box(10, 12, 5, MAT.plastic), 0, 6, 0))
      var face = new THREE.Mesh(new THREE.CircleGeometry(4.2 * CM, 24), MAT.plasticWhite)
      face.position.set(0, 7.4 * CM, 2.55 * CM)
      g.add(face)
      var rim = tor(4.25, 0.18, MAT.metalDark, 24)
      rim.position.set(0, 7.4 * CM, 2.55 * CM)
      g.add(rim)
      for (var i = 0; i <= 8; i++) {
        var a = (-0.9 + (i / 8) * 1.8) * Math.PI
        var tick = box(0.12, 0.55, 0.05, MAT.black)
        tick.position.set(Math.sin(a) * 3.5 * CM, (7.4 - Math.cos(a) * 3.5) * CM, 2.58 * CM)
        tick.rotation.z = -a
        g.add(tick)
      }
      var needle = box(0.16, 3.6, 0.1, MAT.red)
      needle.geometry.translate(0, 1.8 * CM, 0)
      needle.position.set(0, 7.4 * CM, 2.62 * CM)
      g.add(needle)
      var lab = new THREE.Mesh(new THREE.PlaneGeometry(1.5 * CM, 1.5 * CM), new THREE.MeshBasicMaterial({ color: label === 'V' ? 0x2f6fd1 : label === 'G' ? 0x2f8f46 : 0xc0392b }))
      lab.position.set(0, 5.2 * CM, 2.6 * CM)
      g.add(lab)
      g.add(put(cyl(0.28, 0.28, 1, MAT.brass), -3, 0.6, 2.2))
      g.add(put(cyl(0.28, 0.28, 1, MAT.brass), -1, 0.6, 2.2))
      g.add(put(cyl(0.28, 0.28, 1, MAT.brass), 1, 0.6, 2.2))
      return finish(g, null, 0, 0, 0, def, { needle: needle, label: label })
    }

    function makeFlame(group, x, y, z) {
      var mat = new THREE.MeshBasicMaterial({ color: 0x74c9ff, transparent: true, opacity: 0.9 })
      var outer = new THREE.Mesh(new THREE.ConeGeometry(0.75 * CM, 2.6 * CM, 12), mat)
      outer.position.set(x * CM, (y + 1.2) * CM, z * CM)
      outer.visible = false
      var innerMat = new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.95 })
      var inner = new THREE.Mesh(new THREE.ConeGeometry(0.4 * CM, 1.5 * CM, 10), innerMat)
      inner.position.set(x * CM, (y + 0.7) * CM, z * CM)
      inner.visible = false
      var light = new THREE.PointLight(0xffb050, 0, 8, 2)
      light.position.set(x * CM, (y + 1.4) * CM, z * CM)
      group.add(outer); group.add(inner); group.add(light)
      return { outer: outer, inner: inner, light: light, baseY: y }
    }

    function finish(group, liquid, lr, lh, lbase, def, extra) {
      var parts = { liquid: null, needle: null, glow: null, light: null, flame: null, slider: null, blade: null }
      if (liquid) {
        var lm = liquid.isMesh ? liquid : liquid.mesh
        if (lm) parts.liquid = { mesh: lm, r: lr, h: lh, baseY: lbase }
      }
      if (extra) for (var k in extra) parts[k] = extra[k]
      // 阴影
      group.traverse(function (o) { if (o.isMesh && o.material && o.material.opacity >= 1) { o.castShadow = true; o.receiveShadow = true } })
      return { group: group, parts: parts }
    }

    // ---------- addEquipment ----------
    function addEquipment(id, opts) {
      opts = opts || {}
      var def = EQ[id] || { name: id, category: '其他', shape: 'box', size: { w: 4, h: 4, d: 4 }, material: 'metal' }
      var builder = BUILD[def.shape] || BUILD.box
      var built
      try {
        built = builder(def)
      } catch (e) {
        built = { group: box(4, 4, 4, MAT.metal), parts: {} }
      }
      var g = built.group
      var parts = built.parts || {}
      parts.ports = defPorts(def, g)

      var pos = opts.position || { x: 0, y: 0, z: 0 }
      if (Array.isArray(pos)) pos = { x: pos[0], y: pos[1], z: pos[2] }
      g.position.set(pos.x || 0, pos.y || 0, pos.z || 0)
      var rot = opts.rotation || {}
      if (Array.isArray(rot)) rot = { x: rot[0], y: rot[1], z: rot[2] }
      g.rotation.set(rot.x || 0, rot.y || 0, rot.z || 0)
      bench.add(g)

      var handle = {
        id: id,
        def: def,
        group: g,
        parts: parts,
        reduced: reduced,
        // ---- 液体 ----
        setLiquid: function (color, ratio) {
          var l = parts.liquid
          if (!l) return
          if (color) l.mesh.material.color.set(color)
          if (ratio != null) {
            ratio = Math.max(0, Math.min(1, ratio))
            l.mesh.visible = ratio > 0.008
            l.mesh.scale.y = Math.max(0.001, ratio)
            l.mesh.position.y = (l.baseY + (l.h * ratio) / 2) * CM
          }
        },
        // ---- 灯泡发光 ----
        setGlow: function (v) {
          v = Math.max(0, Math.min(1, v || 0))
          if (parts.glow) {
            parts.glow.visible = v > 0.02
            parts.glow.material.opacity = 0.85 * v
            parts.glow.scale.setScalar(1 + v * 0.35)
          }
          if (parts.light) parts.light.intensity = v * 1.35
          if (parts.filament) {
            if (!parts.filament.material.emissive) parts.filament.material = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xffb050, emissiveIntensity: 0 })
            parts.filament.material.emissiveIntensity = v * 2.4
          }
        },
        // ---- 指针(归一化 -1..1); 天平: 横梁倾斜 + 两盘升降 ----
        setNeedle: function (v) {
          if (!parts.needle) return
          if (typeof v === 'object' && v) v = v.value
          v = Math.max(-1, Math.min(1, Number(v) || 0))
          parts.needle.rotation.z = -v * 0.85
          if (parts.beam) parts.beam.rotation.z = -v * 0.14
          if (parts.pans) {
            parts.pans[0].position.y = (parts.panY + v * 1.7) * CM
            parts.pans[1].position.y = (parts.panY - v * 1.7) * CM
          }
          if (parts.slider) parts.slider.position.x = v * 5.5 * CM
          if (parts.blade) parts.blade.rotation.z = v * 0.5
        },
        // ---- 温度(℃): 温度计液柱升降(0~110℃), 并记录到 handle._temp 供读数 ----
        setTemp: function (c) {
          var t = parts.thermo
          if (!t) return
          c = Math.max(t.minC, Math.min(t.maxC, Number(c) || 0))
          handle._temp = c
          var k = (c - t.minC) / (t.maxC - t.minC)
          t.mesh.scale.y = Math.max(0.02, k)
          t.mesh.position.y = t.base * CM
        },
        // ---- 火焰 ----
        setFlame: function (on, level, color) {
          var f = parts.flame
          if (!f) return
          level = level == null ? 1 : level
          var vis = !!on && level > 0
          f.outer.visible = vis
          f.inner.visible = vis
          f.light.intensity = vis ? level * 1.6 : 0
          if (vis) {
            f.outer.scale.set(0.8 + level * 0.5, 0.55 + level * 0.9, 0.8 + level * 0.5)
            f.inner.scale.set(0.9 + level * 0.4, 0.6 + level * 0.8, 0.9 + level * 0.4)
            if (color) f.outer.material.color.set(color)
            else f.outer.material.color.set(0x74c9ff)
          }
        },
        // ---- 高亮环 ----
        setHighlight: function (on) {
          if (!handle._ring) {
            var rg = new THREE.RingGeometry(0.42, 0.56, 28)
            var rm = new THREE.MeshBasicMaterial({ color: 0xffc24b, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
            var ring = new THREE.Mesh(rg, rm)
            ring.rotation.x = -Math.PI / 2
            ring.position.y = 0.03
            ring.renderOrder = 5
            var s = Math.max(def.size.w, def.size.d) / 2 + 1.6
            ring.scale.setScalar(s * CM * 1.6)
            handle.group.add(ring)
            handle._ring = ring
          }
          handle._ring.visible = !!on
        },
        setVisible: function (v) { handle.group.visible = !!v },
        // ---- 载玻片标本/盖玻片(生物) ----
        setSpecimen: function (color) {
          if (!parts.spec) return
          parts.spec.visible = !!color
          if (color) parts.spec.material.color.set(color)
        },
        setCovered: function (on) { if (parts.cover) parts.cover.visible = !!on },
        getPosition: function () { return { x: g.position.x, y: g.position.y, z: g.position.z } },
        getPorts: function () {
          var out = []
          for (var i = 0; i < parts.ports.length; i++) {
            var p = parts.ports[i]
            var w = p.world()
            out.push({ id: p.id, type: p.type, pos: { x: w.x, y: w.y, z: w.z }, equipment: id })
          }
          return out
        },
        dispose: function () { remove(handle) },
        // 拖拽: 默认全部器材可拖动(opts.drag === false 可禁用)
        draggable: opts.drag !== false,
      }
      handle._uid = ++uidSeq
      g.userData.handle = handle
      // 贴地软影: 玻璃等透明件不投太阳影, 用径向渐变贴地软影补足「落地感」; 拖起时淡出(见 loop)
      try {
        blobAssets()
        var bsz = def.size || { w: 4, h: 4, d: 4 }
        var bw = Math.max(1.5, (bsz.w || 4) * 0.5) * CM * 1.7
        var bd = Math.max(1.5, (bsz.d || 4) * 0.5) * CM * 1.7
        var blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.5, depthWrite: false }))
        blob.rotation.x = -Math.PI / 2
        blob.scale.set(bw, bd, 1)
        blob.userData.s = [bw, bd]
        blob.renderOrder = 0.5
        blob.position.set(g.position.x, 0.006, g.position.z)
        scene.add(blob)
        handle._blob = blob
      } catch (e) { /* ignore */ }
      // 拾取代理: 比实体略大的隐形盒 → 小件器材(试剂瓶/试管)更容易被拖拽点中
      try {
        var ps = def.size || { w: 4, h: 4, d: 4 }
        var pw = Math.max(2.6, ps.w * 1.3) * CM, ph = Math.max(2.2, ps.h * 1.15) * CM, pd = Math.max(2.6, ps.d * 1.3) * CM
        var proxy = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), new THREE.MeshBasicMaterial({ visible: false }))
        proxy.position.y = ph / 2
        proxy.userData.pickProxy = true
        g.add(proxy)
      } catch (e) { /* ignore */ }
      // 初始液体
      var lc = opts.liquid
      if (lc && typeof lc === 'object') handle.setLiquid(lc.color, lc.ratio == null ? 0.6 : lc.ratio)
      else if (typeof lc === 'string') handle.setLiquid(lc, opts.fillRatio == null ? 0.6 : opts.fillRatio)
      else if (opts.fillRatio != null) handle.setLiquid(null, opts.fillRatio)
      handleList.push(handle)
      return handle
    }

    // 共享材质: 移除单个器材时不释放(整个场景 dispose 时统一释放)
    var SHARED = {}
    for (var sk in MAT) SHARED[MAT[sk]] = true
    // 贴地软影共享资源(几何 + 径向渐变贴图, 全场复用)
    var blobTex = null, blobGeo = null
    function blobAssets() {
      if (blobTex) return
      var cv = document.createElement('canvas')
      cv.width = cv.height = 128
      var c2 = cv.getContext('2d')
      var gr = c2.createRadialGradient(64, 64, 4, 64, 64, 62)
      gr.addColorStop(0, 'rgba(32,24,16,0.62)')
      gr.addColorStop(0.5, 'rgba(32,24,16,0.26)')
      gr.addColorStop(1, 'rgba(32,24,16,0)')
      c2.fillStyle = gr
      c2.fillRect(0, 0, 128, 128)
      blobTex = new THREE.CanvasTexture(cv)
      blobGeo = new THREE.PlaneGeometry(1, 1)
    }
    function disposeDeep(root) {
      root.traverse(function (o) {
        if (o.geometry) o.geometry.dispose()
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(function (m) { if (!SHARED[m]) m.dispose() })
          else if (!SHARED[o.material]) o.material.dispose()
        }
      })
    }

    function remove(handle) {
      if (!handle) return
      var i = handleList.indexOf(handle)
      if (i >= 0) handleList.splice(i, 1)
      // 挂在该器材上的特效/缓动一并清理(修复: 移除器材后旧特效残留泄漏)
      if (handle._uid != null) {
        killFx('bubbles:' + handle._uid)
        killFx('precip:' + handle._uid)
        killTweens('settle:' + handle._uid)
      }
      if (dragRec && dragRec.handle === handle) cancelDrag()
      if (hoverRec === handle) hoverRec = null
      if (handle._blob) { scene.remove(handle._blob); handle._blob.material.dispose(); handle._blob = null }
      bench.remove(handle.group)
      disposeDeep(handle.group)
    }

    // ---------- 导线 ----------
    var wires = []
    function connectWire(a, b, opts) {
      opts = opts || {}
      var pa = a && a.pos ? a.pos : a
      var pb = b && b.pos ? b.pos : b
      if (!pa || !pb) return null
      var va = new THREE.Vector3(pa.x, pa.y, pa.z)
      var vb = new THREE.Vector3(pb.x, pb.y, pb.z)
      var mid = va.clone().add(vb).multiplyScalar(0.5)
      var dist = va.distanceTo(vb)
      mid.y = Math.max(va.y, vb.y) + Math.min(1.1, dist * 0.12)
      var curve = new THREE.CatmullRomCurve3([va, mid, vb])
      var geo = new THREE.TubeGeometry(curve, 24, 0.032, 6, false)
      var mat = new THREE.MeshStandardMaterial({ color: opts.color || 0xc0392b, roughness: 0.55 })
      var mesh = new THREE.Mesh(geo, mat)
      mesh.castShadow = true
      scene.add(mesh)
      var capA = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mat)
      capA.position.copy(va); scene.add(capA)
      var capB = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mat)
      capB.position.copy(vb); scene.add(capB)
      var rec = {
        mesh: mesh, capA: capA, capB: capB,
        remove: function () {
          scene.remove(mesh); scene.remove(capA); scene.remove(capB)
          geo.dispose(); capA.geometry.dispose(); capB.geometry.dispose(); mat.dispose()
          var i = wires.indexOf(rec); if (i >= 0) wires.splice(i, 1)
        },
      }
      wires.push(rec)
      return rec
    }
    function clearWires() { while (wires.length) wires[0].remove() }

    // ---------- 光路 ----------
    var paths = []
    function drawPath(points, color, opts) {
      opts = opts || {}
      var v = []
      for (var i = 0; i < points.length; i++) {
        var p = points[i]
        v.push(Array.isArray(p) ? new THREE.Vector3(p[0], p[1], p[2]) : new THREE.Vector3(p.x, p.y, p.z))
      }
      if (v.length < 2) return null
      var geo = new THREE.BufferGeometry().setFromPoints(v)
      var mat = new THREE.LineBasicMaterial({ color: color == null ? 0xe0453a : color, transparent: true, opacity: opts.opacity == null ? 0.95 : opts.opacity })
      var line = new THREE.Line(geo, mat)
      line.renderOrder = 4
      scene.add(line)
      var rec = { line: line, remove: function () { scene.remove(line); geo.dispose(); mat.dispose(); var i = paths.indexOf(rec); if (i >= 0) paths.splice(i, 1) } }
      paths.push(rec)
      return rec
    }
    function clearPaths() { while (paths.length) paths[0].remove() }

    // ---------- 效果系统 ----------
    var fx = []
    var tweens = []
    function addFx(o) { fx.push(o); return o }
    function killFx(tag) {
      for (var i = fx.length - 1; i >= 0; i--) if (fx[i].tag === tag) { if (fx[i].dispose) fx[i].dispose(); fx.splice(i, 1) }
    }
    // 缓动记录可携带 tag, 便于按器材清理
    function removeTween(rec) { var i = tweens.indexOf(rec); if (i >= 0) tweens.splice(i, 1) }
    function killTweens(tag) {
      for (var i = tweens.length - 1; i >= 0; i--) if (tweens[i].tag === tag) tweens.splice(i, 1)
    }
    function killAllFx() {
      for (var i = 0; i < fx.length; i++) if (fx[i].dispose) fx[i].dispose()
      fx = []
      for (var j = 0; j < tweens.length; j++) if (tweens[j].dispose) tweens[j].dispose()
      tweens = []
    }

    function bubbleMaterial() {
      return new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, shininess: 90, specular: 0xffffff })
    }

    /** 气泡: rate 个/秒; reduced 时静态展示。 opts.tag 自定义通道(默认 bubbles), opts.small 为细小气泡(沸腾用) */
    function bubbles(handle, rate, opts) {
      opts = opts || {}
      var l = handle && handle.parts && handle.parts.liquid
      if (!l) return null
      var tag = (opts.tag || 'bubbles') + ':' + (handle._uid != null ? handle._uid : handle.id)
      killFx(tag)
      var n = reduced ? Math.min(10, Math.max(2, Math.round(rate * 1.6))) : Math.min(26, Math.max(3, Math.round(rate * 3)))
      var mat = bubbleMaterial()
      var items = []
      var group = new THREE.Group()
      handle.group.add(group)
      var baseY = (l.baseY + 0.1) * CM
      var topY = (l.baseY + l.h * 0.96) * CM
      for (var i = 0; i < n; i++) {
        var r = opts.small ? 0.018 + Math.random() * 0.026 : 0.035 + Math.random() * 0.045
        var m = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 5), mat)
        var ang = Math.random() * Math.PI * 2
        var rad = Math.random() * (l.r - 0.25) * CM
        m.position.set(Math.cos(ang) * rad, baseY + Math.random() * (topY - baseY), Math.sin(ang) * rad)
        group.add(m)
        items.push({ mesh: m, speed: (opts.small ? 0.5 : 0.25) + Math.random() * 0.45, r: r })
      }
      var rec = {
        tag: tag,
        update: function (dt) {
          if (reduced) return
          for (var i = 0; i < items.length; i++) {
            var it = items[i]
            it.mesh.position.y += it.speed * dt
            if (it.mesh.position.y > topY) {
              it.mesh.position.y = baseY
              var ang = Math.random() * Math.PI * 2
              var rad = Math.random() * (l.r - 0.25) * CM
              it.mesh.position.x = Math.cos(ang) * rad
              it.mesh.position.z = Math.sin(ang) * rad
            }
          }
        },
        dispose: function () {
          handle.group.remove(group)
          group.traverse(function (o) { if (o.geometry) o.geometry.dispose() })
          mat.dispose()
        },
      }
      return addFx(rec)
    }

    /** 沸腾微气泡(独立于反应气泡通道): level 0..1, 0 = 停止 */
    function simmer(handle, level) {
      var key = 'simmer:' + (handle && handle._uid != null ? handle._uid : (handle && handle.id))
      if (!handle || !(level > 0)) { killFx(key); return null }
      return bubbles(handle, 0.6 + level * 2.2, { tag: 'simmer', small: true })
    }

    /** 蒸汽(加热/沸腾时容器口升起的水汽, 独立通道, 按器材开关) */
    function steam(handle, on) {
      var key = 'steam:' + (handle && handle._uid != null ? handle._uid : (handle && handle.id))
      if (!handle || !on) { killFx(key); return null }
      for (var q = 0; q < fx.length; q++) if (fx[q].tag === key) return fx[q]
      var l = handle.parts && handle.parts.liquid
      var base = handle.group.position
      var topY = base.y + (l ? (l.baseY + l.h * 0.9) * CM : 1)
      var mat = new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false })
      var items = []
      var group = new THREE.Group()
      scene.add(group)
      for (var i = 0; i < (reduced ? 4 : 10); i++) {
        var m = new THREE.Mesh(new THREE.SphereGeometry(0.05 + Math.random() * 0.07, 6, 5), mat)
        m.position.set(base.x + (Math.random() - 0.5) * 0.12, topY + Math.random() * 0.7, base.z + (Math.random() - 0.5) * 0.12)
        group.add(m)
        items.push({ mesh: m, sp: 0.28 + Math.random() * 0.3, x0: m.position.x, z0: m.position.z })
      }
      var rec = {
        tag: key,
        update: function (dt) {
          if (reduced) return
          for (var i = 0; i < items.length; i++) {
            var it = items[i]
            it.mesh.position.y += it.sp * dt
            it.mesh.position.x += (Math.random() - 0.5) * 0.05 * dt
            it.mesh.scale.multiplyScalar(1 + 0.3 * dt)
            if (it.mesh.position.y > topY + 1.6) {
              it.mesh.position.y = topY
              it.mesh.position.x = it.x0
              it.mesh.position.z = it.z0
              it.mesh.scale.setScalar(1)
            }
          }
        },
        dispose: function () {
          scene.remove(group)
          group.traverse(function (o) { if (o.geometry) o.geometry.dispose() })
          mat.dispose()
        },
      }
      return addFx(rec)
    }

    /** 沉淀: 容器底部出现带色颗粒 */
    function precipitate(handle, color, amount) {
      var l = handle && handle.parts && handle.parts.liquid
      if (!l) return null
      killFx('precip:' + (handle._uid != null ? handle._uid : handle.id))
      var n = reduced ? 10 : Math.min(30, Math.max(6, Math.round((amount || 0.6) * 26)))
      var mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color || '#ffffff'), roughness: 0.9 })
      var group = new THREE.Group()
      handle.group.add(group)
      for (var i = 0; i < n; i++) {
        var s = 0.03 + Math.random() * 0.05
        var m = new THREE.Mesh(new THREE.SphereGeometry(s, 5, 4), mat)
        var ang = Math.random() * Math.PI * 2
        var rad = Math.random() * (l.r - 0.3) * CM
        m.position.set(Math.cos(ang) * rad, (l.baseY + 0.08) * CM + Math.random() * 0.03, Math.sin(ang) * rad)
        group.add(m)
      }
      var rec = {
        tag: 'precip:' + (handle._uid != null ? handle._uid : handle.id),
        update: function () {},
        dispose: function () {
          handle.group.remove(group)
          group.traverse(function (o) { if (o.geometry) o.geometry.dispose() })
          mat.dispose()
        },
      }
      return addFx(rec)
    }

    /** 烟/白烟 */
    function smoke(handle, opts) {
      opts = opts || {}
      var base = handle && handle.group ? handle.group.position : { x: 0, y: 1, z: 0 }
      var anchor = opts.anchor || { x: base.x, y: base.y + 1.2, z: base.z }
      var n = reduced ? 6 : 16
      // 同通道替换(不叠加): 反复调用只保留最新一团烟, 避免粒子组无限累积
      killFx(opts.tag || 'smoke')
      var mat = new THREE.MeshPhongMaterial({ color: new THREE.Color(opts.color || '#e8e4dc'), transparent: true, opacity: 0.42, depthWrite: false })
      var items = []
      var group = new THREE.Group()
      scene.add(group)
      for (var i = 0; i < n; i++) {
        var m = new THREE.Mesh(new THREE.SphereGeometry(0.08 + Math.random() * 0.1, 6, 5), mat)
        m.position.set(anchor.x + (Math.random() - 0.5) * 0.2, anchor.y + Math.random() * 0.6, anchor.z + (Math.random() - 0.5) * 0.2)
        group.add(m)
        items.push({ mesh: m, sp: 0.2 + Math.random() * 0.3 })
      }
      var rec = {
        tag: opts.tag || 'smoke',
        update: function (dt) {
          if (reduced) return
          for (var i = 0; i < items.length; i++) {
            var it = items[i]
            it.mesh.position.y += it.sp * dt
            it.mesh.position.x += (Math.random() - 0.5) * 0.06 * dt
            // 逐渐扩散(上限 2.6 倍), 升到顶后回到锚点并重置大小
            // 修复: 旧实现只重置位置不重置缩放 → 粒子按 e^(0.25t) 无限膨胀, 放热反应几十秒后把整个视口糊成白色
            it.mesh.scale.setScalar(Math.min(2.6, it.mesh.scale.x * (1 + 0.25 * dt)))
            if (it.mesh.position.y > anchor.y + 2.2) { it.mesh.position.y = anchor.y; it.mesh.scale.setScalar(1) }
          }
        },
        dispose: function () {
          scene.remove(group)
          group.traverse(function (o) { if (o.geometry) o.geometry.dispose() })
          mat.dispose()
        },
      }
      return addFx(rec)
    }

    /** 液体颜色渐变 */
    function colorTween(handle, toColor, ms) {
      var l = handle && handle.parts && handle.parts.liquid
      if (!l) return
      var from = l.mesh.material.color.clone()
      var to = new THREE.Color(toColor)
      if (reduced || !ms) { l.mesh.material.color.copy(to); return }
      var t = 0
      var rec = {
        update: function (dt) {
          t += dt * 1000
          var k = Math.min(1, t / ms)
          l.mesh.material.color.copy(from).lerp(to, k)
          if (k >= 1) removeTween(rec)
        },
      }
      tweens.push(rec)
    }

    /** 飞溅 */
    function splashing(handle, count) {
      var l = handle && handle.parts && handle.parts.liquid
      if (!l) return null
      var n = reduced ? 6 : Math.min(24, (count || 12))
      var mat = bubbleMaterial()
      var items = []
      var group = new THREE.Group()
      scene.add(group)
      var p = handle.group.position
      for (var i = 0; i < n; i++) {
        var m = new THREE.Mesh(new THREE.SphereGeometry(0.035 + Math.random() * 0.03, 5, 4), mat)
        m.position.set(p.x + (Math.random() - 0.5) * 0.3, p.y + (l.baseY + l.h * 0.9) * CM, p.z + (Math.random() - 0.5) * 0.3)
        group.add(m)
        items.push({ mesh: m, v: 0.5 + Math.random() * 0.8, vx: (Math.random() - 0.5) * 0.7, vz: (Math.random() - 0.5) * 0.7 })
      }
      var rec = {
        tag: 'splash',
        update: function (dt) {
          if (reduced) return
          for (var i = 0; i < items.length; i++) {
            var it = items[i]
            it.v -= 2.2 * dt
            it.mesh.position.y += it.v * dt
            it.mesh.position.x += it.vx * dt
            it.mesh.position.z += it.vz * dt
            if (it.mesh.position.y < p.y + 0.05) { it.mesh.position.y = p.y + (l.baseY + l.h * 0.9) * CM; it.v = 0.5 + Math.random() * 0.8 }
          }
        },
        dispose: function () {
          scene.remove(group)
          group.traverse(function (o) { if (o.geometry) o.geometry.dispose() })
          mat.dispose()
        },
      }
      return addFx(rec)
    }

    /** 所有发光器材统一调光 */
    function glowLamp(intensity) {
      for (var i = 0; i < handleList.length; i++) if (handleList[i].parts.glow) handleList[i].setGlow(intensity)
    }

    // ---------- 拾取 / 拖拽 / 交互 ----------
    // 所有器材默认可拖动: 按住器材水平拖 = 移动; Shift+按住 = 竖直升降;
    // 空白处拖动 = 旋转视角(OrbitControls)。拖动释放时靠近另一器材 → onDrop(拖动者, 目标);
    // 未拖动的点按 → onPick(器材); 悬停(鼠标) → onHover(器材|null)。
    // interactCfg 由调用方持有(可事后填充/替换), 引擎逐事件读取。
    var interactCfg = options.interact || {}
    var interactEnabled = true
    var ray = new THREE.Raycaster()
    var ndc = new THREE.Vector2()
    var dragRec = null
    var hoverRec = null
    var LIFT = 0.55 // 水平拖拽时抬升高度

    function setNDC(e) {
      var r = renderer.domElement.getBoundingClientRect()
      ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1
      ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1
    }
    /** 命中台面上的器材(忽略不可见对象); 连线模式下接线柱优先命中(独立射线, 不被拾取代理遮挡) */
    function rayHit(e) {
      setNDC(e)
      ray.setFromCamera(ndc, camera)
      if (portMode) {
        var portMeshes = []
        for (var pi = 0; pi < handleList.length; pi++) {
          var hm = handleList[pi]._portMarks
          if (!hm) continue
          for (var pj = 0; pj < hm.length; pj++) if (hm[pj].visible) portMeshes.push(hm[pj])
        }
        var ph = ray.intersectObjects(portMeshes, false)
        if (ph.length) {
          // 多个接线柱亮球在屏幕上重叠时(如电流表三个接线柱仅相距 2cm): 取球心离光标最近者
          var best = ph[0], bestD = Infinity, cw = new THREE.Vector3()
          for (var pk = 0; pk < ph.length; pk++) {
            ph[pk].object.getWorldPosition(cw)
            var dd = ray.ray.distanceToPoint(cw)
            if (dd < bestD) { bestD = dd; best = ph[pk] }
          }
          var ports = []
          for (var pk2 = 0; pk2 < ph.length; pk2++) ports.push(ph[pk2].object.userData.portMark)
          return { handle: best.object.userData.portMark.handle, port: best.object.userData.portMark, ports: ports, point: best.point }
        }
      }
      var hits = ray.intersectObjects(bench.children, true)
      // 拾取顺序: 真实网格命中优先 → 仅拾取代理命中时取「屏幕中心离光标最近」的器材
      // (修复: 大代理盒遮挡身后小件器材, 例如试剂瓶被前方锥形瓶挡住点不到)
      var proxies = []
      for (var i = 0; i < hits.length; i++) {
        var o = hits[i].object, h = null, isProxy = !!(o.userData && o.userData.pickProxy)
        var cur = o
        while (cur) {
          if (cur.userData && cur.userData.handle) { h = cur.userData.handle; break }
          if (cur.userData && cur.userData.portMark) { h = cur.userData.handle; break }
          cur = cur.parent
        }
        if (!h || !h.group.visible) continue
        if (isProxy) { proxies.push(h); continue }
        return { handle: h, point: hits[i].point }
      }
      if (proxies.length) {
        if (proxies.length === 1) return { handle: proxies[0], point: hits[0].point }
        var bestH = null, bestD = 1e9, v = new THREE.Vector3()
        for (var j = 0; j < proxies.length; j++) {
          var hh = proxies[j]
          var sh = (hh.def && hh.def.size) || { h: 8 }
          v.copy(hh.group.position)
          v.y += (sh.h || 8) * CM * 0.5
          v.project(camera)
          var ddx = v.x - ndc.x, ddy = v.y - ndc.y
          var d2 = ddx * ddx + ddy * ddy
          if (d2 < bestD) { bestD = d2; bestH = hh }
        }
        return { handle: bestH, point: hits[0].point }
      }
      return null
    }
    function handleR(h) {
      var s = (h.def && h.def.size) || {}
      return ((Math.max(s.w || 4, s.d || 4)) / 2) * CM
    }
    /** 释放时的落点目标: 与另一件器材足够近即视为"放到它上面" */
    function dropTarget(h) {
      var pos = h.group.position, best = null, bestD = 1e9
      for (var i = 0; i < handleList.length; i++) {
        var o = handleList[i]
        if (o === h || !o.group.visible || !o.draggable) continue
        var dx = o.group.position.x - pos.x, dz = o.group.position.z - pos.z
        var d = Math.sqrt(dx * dx + dz * dz)
        if (d < handleR(h) + handleR(o) + 0.55 && d < bestD) { bestD = d; best = o }
      }
      return best
    }
    function wiresVisible(v) {
      for (var i = 0; i < wires.length; i++) { wires[i].mesh.visible = v; wires[i].capA.visible = v; wires[i].capB.visible = v }
    }
    function settleY(h, toY) {
      killTweens('settle:' + h._uid)
      var from = h.group.position.y, t = 0
      var rec = {
        tag: 'settle:' + h._uid,
        update: function (dt) {
          t += dt
          var k = Math.min(1, t / 0.16)
          h.group.position.y = from + (toY - from) * (k * (2 - k))
          if (k >= 1) removeTween(rec)
        },
      }
      tweens.push(rec)
    }

    // ---------- 接线柱标记(点选连线用) ----------
    var portMode = false // true 时点击器材端口的亮球 → onPortClick, 不触发拖拽
    var portSelRec = null // {handle, portId} 当前选中的接线柱(由视图层通过 setPortSel 设置)
    function ensurePortMarks(h) {
      if (h._portMarks) return
      h._portMarks = []
      var ps = (h.def && h.def.ports) || []
      for (var i = 0; i < ps.length; i++) {
        var p = ps[i]
        var m = new THREE.Mesh(
          new THREE.SphereGeometry(0.21, 12, 10),
          new THREE.MeshBasicMaterial({ color: 0xffc24b, transparent: true, opacity: 0.95, depthWrite: false }))
        m.position.set((p.pos && p.pos[0] || 0) * CM, (p.pos && p.pos[1] || 0) * CM, (p.pos && p.pos[2] || 0) * CM)
        m.renderOrder = 6
        m.visible = false
        m.userData.portMark = { handle: h, portId: p.id, idx: i }
        h.group.add(m)
        h._portMarks.push(m)
      }
    }
    function paintPortSel() {
      for (var i = 0; i < handleList.length; i++) {
        var h = handleList[i]
        if (!h._portMarks) continue
        for (var j = 0; j < h._portMarks.length; j++) {
          var m = h._portMarks[j]
          var on = !!(portSelRec && portSelRec.handle === h && portSelRec.portId === m.userData.portMark.portId)
          m.scale.setScalar(on ? 1.55 : 1)
          m.material.color.set(on ? 0x2f8f46 : 0xffc24b)
        }
      }
    }
    function showPorts(on, handles) {
      portMode = !!on
      if (!on) portSelRec = null
      for (var i = 0; i < handleList.length; i++) {
        var h = handleList[i]
        var allowed = !handles || handles.indexOf(h) >= 0
        if (on && allowed) ensurePortMarks(h)
        if (!h._portMarks) continue
        for (var j = 0; j < h._portMarks.length; j++) h._portMarks[j].visible = !!on && allowed && h.group.visible
      }
      paintPortSel()
    }

    function onPointerDown(e) {
      if (!interactEnabled) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      var hit = rayHit(e)
      // 接线柱点选: 优先于拖拽(仅在连线模式)
      if (hit && hit.port && portMode) {
        if (e.stopImmediatePropagation) e.stopImmediatePropagation()
        if (interactCfg.onPortClick) {
          try {
            interactCfg.onPortClick(hit.port.handle, hit.port.portId,
              (hit.ports || [hit.port]).map(function (p) { return { handle: p.handle, portId: p.portId } }))
          } catch (err) { /* ignore */ }
        }
        return
      }
      if (!hit || !hit.handle.draggable) return
      var h = hit.handle
      var vertical = !!e.shiftKey
      var plane
      if (vertical) {
        var dir = new THREE.Vector3()
        camera.getWorldDirection(dir)
        dir.y = 0
        if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1)
        dir.normalize().negate()
        plane = new THREE.Plane().setFromNormalAndCoplanarPoint(dir, h.group.position)
      } else {
        plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(h.group.position.y + LIFT))
      }
      var grab = new THREE.Vector3()
      ray.ray.intersectPlane(plane, grab)
      dragRec = {
        handle: h, vertical: vertical, plane: plane,
        baseY: h.group.position.y,
        offX: grab.x - h.group.position.x, offZ: grab.z - h.group.position.z, offY: grab.y - h.group.position.y,
        lx: e.clientX, ly: e.clientY, moved: 0, t0: performance.now(),
      }
      // 抢在 OrbitControls 之前: 本次按下不转镜头
      if (e.stopImmediatePropagation) e.stopImmediatePropagation()
      controls.enabled = false
      wiresVisible(false)
      try { renderer.domElement.setPointerCapture(e.pointerId) } catch (err) { /* ignore */ }
      renderer.domElement.style.cursor = 'grabbing'
      if (interactCfg.onDragStart) { try { interactCfg.onDragStart(h) } catch (err) { /* ignore */ } }
    }

    function onPointerMove(e) {
      if (dragRec) {
        dragRec.moved += Math.abs(e.clientX - dragRec.lx) + Math.abs(e.clientY - dragRec.ly)
        dragRec.lx = e.clientX; dragRec.ly = e.clientY
        var h = dragRec.handle
        setNDC(e)
        ray.setFromCamera(ndc, camera)
        var p = new THREE.Vector3()
        if (!ray.ray.intersectPlane(dragRec.plane, p)) return
        if (dragRec.vertical) {
          h.group.position.y = Math.max(0.1, Math.min(9, p.y - dragRec.offY))
        } else {
          h.group.position.x = Math.max(-7.5, Math.min(7.5, p.x - dragRec.offX))
          h.group.position.z = Math.max(-4.5, Math.min(4.5, p.z - dragRec.offZ))
          h.group.position.y = dragRec.baseY + LIFT * 0.9
        }
        if (interactCfg.onDragMove) { try { interactCfg.onDragMove(h) } catch (err) { /* ignore */ } }
        return
      }
      if (!interactEnabled || e.pointerType !== 'mouse') return
      var hit = rayHit(e)
      var nh = hit ? hit.handle : null
      var onPort = !!(hit && hit.port && portMode)
      var curCursor = onPort ? 'crosshair' : nh ? (nh.draggable ? 'grab' : 'pointer') : ''
      if (nh !== hoverRec || renderer.domElement.style.cursor !== curCursor) {
        hoverRec = nh
        renderer.domElement.style.cursor = curCursor
        if (interactCfg.onHover) { try { interactCfg.onHover(nh, e) } catch (err) { /* ignore */ } }
      }
    }

    function onPointerUp(e) {
      if (!dragRec) return
      var d = dragRec
      dragRec = null
      var h = d.handle
      try { renderer.domElement.releasePointerCapture(e.pointerId) } catch (err) { /* ignore */ }
      controls.enabled = true
      wiresVisible(true)
      renderer.domElement.style.cursor = hoverRec ? 'grab' : ''
      var isClick = d.moved < 8 && performance.now() - d.t0 < 600
      if (isClick) {
        if (!d.vertical) settleY(h, d.baseY)
        if (interactCfg.onPick) { try { interactCfg.onPick(h) } catch (err) { /* ignore */ } }
        return
      }
      // 先通知视图层处理落点; 返回 true 表示已自行定位(如装片固定到载物台), 跳过回落动画,
      // 否则回落动画会把已固定到载物台的器材拉回台面高度(表现为"沉到显微镜下面")。
      var handled = false
      if (interactCfg.onDrop) {
        try { handled = interactCfg.onDrop(h, dropTarget(h), { vertical: d.vertical }) === true } catch (err) { /* ignore */ }
      }
      if (!d.vertical && !handled) settleY(h, d.baseY)
    }

    function cancelDrag() {
      if (!dragRec) return
      var d = dragRec
      dragRec = null
      controls.enabled = true
      wiresVisible(true)
      renderer.domElement.style.cursor = ''
      if (!d.vertical) settleY(d.handle, d.baseY)
    }

    function onPointerCancel(e) {
      try { renderer.domElement.releasePointerCapture(e.pointerId) } catch (err) { /* ignore */ }
      cancelDrag()
    }

    // 拖动中按 R 旋转器材(每次 +45°, 仿实体教具转向手感); 平时按键不干扰页面快捷键
    function onDragKey(e) {
      if (!dragRec || e.repeat) return
      if ((e.key || '').toLowerCase() !== 'r') return
      dragRec.handle.group.rotation.y += Math.PI / 4
      e.preventDefault()
    }
    window.addEventListener('keydown', onDragKey)

    // ---------- 循环 ----------
    var raf = 0
    var last = 0
    var running = false
    var clock = (THREE.Clock ? new THREE.Clock() : null)
    function loop() {
      raf = requestAnimationFrame(loop)
      var dt = clock ? Math.min(0.05, clock.getDelta()) : 0.016
      for (var i = 0; i < fx.length; i++) if (fx[i].update) fx[i].update(dt)
      for (var j = tweens.length - 1; j >= 0; j--) if (tweens[j].update) tweens[j].update(dt)
      // 贴地软影跟随器材(水平位置 + 朝向), 拖起/抬高时淡出并微微扩散
      for (var b = 0; b < handleList.length; b++) {
        var hb = handleList[b], bl = hb._blob
        if (!bl) continue
        var gy = hb.group.position.y
        var vis = hb.group.visible && gy < 2.4
        bl.visible = vis
        if (!vis) continue
        bl.position.x = hb.group.position.x
        bl.position.z = hb.group.position.z
        bl.rotation.z = -hb.group.rotation.y
        var kk = 1 - gy / 2.4
        bl.material.opacity = 0.5 * kk
        var sc = 1 + (1 - kk) * 0.5
        bl.scale.set(bl.userData.s[0] * sc, bl.userData.s[1] * sc, 1)
      }
      controls.update()
      renderer.render(scene, camera)
    }
    function start() { if (running) return; running = true; last = performance.now(); loop() }
    function stop() { running = false; cancelAnimationFrame(raf); raf = 0 }

    // ---------- 尺寸 ----------
    function resize() {
      var w = container.clientWidth || 320
      var h = container.clientHeight || 300
      camera.aspect = w / h
      // 宽屏(全屏视口常 > 2:1)时适当拉远, 保证台面上下方向也完整可见
      camera.zoom = w / h > 1.7 ? Math.max(0.55, 1.7 / (w / h)) : 1
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
      if (!running) renderer.render(scene, camera)
    }
    var ro = null
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { resize() })
      ro.observe(container)
    }
    function onWinResize() { resize() }
    window.addEventListener('resize', onWinResize)
    resize()

    // ---------- 视角 ----------
    var HOME = { pos: new THREE.Vector3(7.5, 6.2, 10.5), target: new THREE.Vector3(0, 1.15, 0) }
    function resetView() {
      // 先清空 OrbitControls 阻尼惯性(修复: 重置视角后镜头仍被残留动量带偏)
      controls.enabled = true
      var hadDamping = controls.enableDamping
      controls.enableDamping = false
      controls.update()
      controls.enableDamping = hadDamping
      camera.position.copy(HOME.pos)
      controls.target.copy(HOME.target)
      controls.update()
    }
    function lookAt(x, y, z, dist) {
      var d = dist || 9
      controls.target.set(x, y, z)
      camera.position.set(x + d * 0.62, y + d * 0.5, z + d * 0.72)
      controls.update()
    }

    // ---------- 释放 ----------
    var disposed = false
    function dispose() {
      if (disposed) return
      disposed = true
      stop()
      dragRec = null
      hoverRec = null
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel)
      window.removeEventListener('keydown', onDragKey)
      killAllFx()
      clearWires()
      clearPaths()
      while (handleList.length) remove(handleList[0])
      if (ro) ro.disconnect()
      window.removeEventListener('resize', onWinResize)
      controls.dispose()
      disposeDeep(scene)
      try { renderer.dispose() } catch (e) { /* ignore */ }
      // 主动释放 WebGL 上下文, 避免多次进入 3D 页面后耗尽浏览器上下文上限
      try { if (renderer.forceContextLoss) renderer.forceContextLoss() } catch (e) { /* ignore */ }
      if (renderer.domElement && renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement)
      for (var k in MAT) MAT[k].dispose()
      if (blobTex) { blobTex.dispose(); blobTex = null }
      if (blobGeo) { blobGeo.dispose(); blobGeo = null }
      if (window.WGZX_LAB3D_LAST === api) window.WGZX_LAB3D_LAST = null
    }

    start()

    var api = {
      scene: scene,
      camera: camera,
      renderer: renderer,
      controls: controls,
      three: THREE,
      reducedMotion: reduced,
      addEquipment: addEquipment,
      remove: remove,
      connectWire: connectWire,
      clearWires: clearWires,
      drawPath: drawPath,
      clearPaths: clearPaths,
      bubbles: bubbles,
      simmer: simmer,
      steam: steam,
      precipitate: precipitate,
      smoke: smoke,
      colorTween: colorTween,
      splashing: splashing,
      glowLamp: glowLamp,
      killFx: killFx,
      killFxOf: function (h, kinds) {
        if (!h || h._uid == null) return
        var ks = String(kinds || '').split(',')
        for (var i = 0; i < ks.length; i++) killFx(ks[i].trim() + ':' + h._uid)
      },
      setInteract: function (cfg, opts) {
        if (cfg) interactCfg = cfg
        if (opts && 'enabled' in opts) interactEnabled = !!opts.enabled
      },
      // 接线柱点选连线: 亮球显示/选中高亮/清除
      showPorts: showPorts,
      setPortSel: function (h, portId) {
        portSelRec = h && portId ? { handle: h, portId: portId } : null
        paintPortSel()
      },
      // 世界坐标 → 视口内像素坐标(供引导箭头定位)
      project: function (x, y, z) {
        var v = new THREE.Vector3(x, y, z).project(camera)
        return { x: (v.x * 0.5 + 0.5) * container.clientWidth, y: (-v.y * 0.5 + 0.5) * container.clientHeight, visible: v.z < 1 && v.z > -1 }
      },
      resize: resize,
      dispose: dispose,
      resetView: resetView,
      lookAt: lookAt,
      solveCircuit: solveCircuit,
      equipment: function () { return handleList.slice() },
      isDragging: function (h) { return !!(dragRec && dragRec.handle === h) },
    }
    // 便于控制台/自动化调试: 最近创建的场景实例(dispose 时置 null)
    window.WGZX_LAB3D_LAST = api
    return api
  }

  window.WGZX_LAB3D = { create: create, solveCircuit: solveCircuit, version: 5 }
})()
