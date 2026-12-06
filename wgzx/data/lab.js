// 虚拟实验室数据(12 实验: 物理5/化学4/生物3) + Canvas 2D 参数化渲染器
// 结构约定(由 js/views/lab.js 消费):
//   experiments[]: {id, subject, slug, chapterName, kpIds[真实uid], title, intro,
//     examNote, examForm, apparatus[{id,name}], steps[{id,text,guide,require[],wrongs{}}],
//     sim{params[{id,label,min,max,step,def,unit,fmt?}], renderer, formula},
//     dataCols[{key,label,auto?,formulaKey?}], report{aim,conclusion,errorAnalysis}}
//   renderers{}: 渲染器名 → function(canvas, exp, paramVals, calc) ; calc = {result{...}, text}
// 现象区为参数化计算: 数值间用真实公式换算, 画布随参数实时重绘, 禁写死动画。
window.WGZX_LAB = {
  version: 1,

  experiments: [
    // ---------- 物理 5 ----------
    {
      id: 'lab-phy-01', subject: '物理', slug: 'physics',
      chapterName: '电功率', kpIds: ['physics-18-3', 'physics-15-2', 'physics-16-1', 'physics-18-2'],
      title: '测量小灯泡的电功率',
      intro: '用电压表和电流表测量小灯泡在不同电压下的实际功率。',
      examNote: '课标要求: 会用伏安法测小灯泡的电功率, 会选择电表量程并正确读数。',
      examForm: '深圳中考实验操作考核 · 现场 10 分',
      apparatus: [
        { id: 'cell', name: '干电池(2节)' }, { id: 'switch', name: '开关' },
        { id: 'bulb', name: '小灯泡(2.5V)' }, { id: 'ammeter', name: '电流表' },
        { id: 'voltmeter', name: '电压表' }, { id: 'rheostat', name: '滑动变阻器' },
        { id: 'wire', name: '导线若干' },
      ],
      steps: [
        { id: 's1', text: '断开开关, 按电路图连接实物图(电流表串联、电压表并联在小灯泡两端)', guide: '连接电路时开关必须断开——防止短路烧表。', require: ['cell', 'switch', 'ammeter', 'voltmeter', 'bulb', 'wire'],
          wrongs: { 'ammeter-parallel': { why: '电流表并联在小灯泡两端, 相当于直接把电源短路, 会烧毁电流表。', fix: '电流表必须串联在被测电路中。', errKpIds: ['physics-15-2'] },
            'voltmeter-series': { why: '电压表串联在电路中, 内阻极大, 电路近似断路, 灯不亮且读数接近电源电压。', fix: '电压表必须并联在被测元件两端。', errKpIds: ['physics-16-1'] } } },
        { id: 's2', text: '滑动变阻器滑片移到阻值最大端, 保护电路', guide: '闭合开关前先把变阻器调到最大阻值, 防止电流过大。', require: ['rheostat'],
          wrongs: { 'rheostat-min': { why: '变阻器接在最小阻值就闭合开关, 起始电流过大, 可能烧坏灯泡。', fix: '闭合开关前滑片应位于接入阻值最大处。', errKpIds: ['physics-16-2'] } } },
        { id: 's3', text: '闭合开关, 移动滑片, 使小灯泡两端电压依次为低于、等于、高于额定电压(2.5V)', guide: '不要让实际电压远超额定电压, 否则灯丝会烧断。', require: ['switch', 'rheostat'],
          wrongs: { 'over-voltage': { why: '让灯泡长时间在远超额定电压下工作, 实际功率过大, 灯丝会烧断。', fix: '实际电压控制在额定值的 1.2 倍以内, 且短暂观察。', errKpIds: ['physics-18-2'] } } },
        { id: 's4', text: '分别记录三组电压表与电流表读数', guide: '读数时视线与表盘刻度垂直, 记录到分度值下一位。', require: ['ammeter', 'voltmeter'] },
        { id: 's5', text: '计算并比较三次的实际功率 P = U × I', guide: '实际功率随实际电压变化, 额定电压下才等于额定功率。', require: [] },
        { id: 's6', text: '断开开关, 整理器材', guide: '实验完毕先断开电源再拆线。', require: ['switch'] },
      ],
      sim: {
        params: [
          { id: 'U', label: '灯泡两端电压', min: 0.5, max: 3.0, step: 0.1, def: 2.5, unit: 'V' },
        ],
        renderer: 'bulb-power',
        formula: '灯丝电阻按 R = 10Ω 估算: I = U / R, P = U × I = U² / R',
      },
      dataCols: [
        { key: 'U', label: '电压 U/V' }, { key: 'I', label: '电流 I/A' }, { key: 'P', label: '功率 P/W', auto: true },
      ],
      report: {
        aim: '测量小灯泡在额定电压及附近电压下的实际功率, 验证 P = UI。',
        conclusion: '灯泡实际功率随实际电压增大而增大; 额定电压(2.5V)下发光正常, 实际功率等于额定功率。',
        errorAnalysis: '电表量程选择过大导致读数误差; 读数视线不垂直引起估读误差; 灯丝温度变化使电阻并非恒定。',
      },
    },
    {
      id: 'lab-phy-02', subject: '物理', slug: 'physics',
      chapterName: '机械效率', kpIds: ['physics-12-3', 'physics-12-1', 'physics-7-2'],
      title: '测量滑轮组的机械效率',
      intro: '用滑轮组提升重物, 测量绳端拉力并计算机械效率。',
      examNote: '课标要求: 会组装滑轮组, 会用弹簧测力计测拉力, 理解有用功、额外功与机械效率。',
      examForm: '中考实验探究题高频 · 现场操作',
      apparatus: [
        { id: 'pulley', name: '滑轮组(1动1定)' }, { id: 'hook', name: '钩码若干' },
        { id: 'spring', name: '弹簧测力计' }, { id: 'ruler', name: '刻度尺' },
        { id: 'frame', name: '铁架台' }, { id: 'string', name: '细绳' },
      ],
      steps: [
        { id: 's1', text: '按「一定一动」组装滑轮组, 由 3 段绳承担物重', guide: '动滑轮上承担物重的绳子段数 n = 3。', require: ['frame', 'pulley', 'string'] },
        { id: 's2', text: '在动滑轮下挂上钩码, 记录物重 G', guide: '钩码每个 0.5N, 按需挂取。', require: ['hook', 'spring'] },
        { id: 's3', text: '用弹簧测力计竖直匀速拉动绳端, 读出拉力 F', guide: '必须「竖直、匀速」拉动, 测力计示数才稳定等于拉力。', require: ['spring'],
          wrongs: { 'fast-pull': { why: '快速拉动时重物加速上升, 拉力偏大, 测得的机械效率偏低。', fix: '沿竖直方向缓慢匀速拉动。', errKpIds: ['physics-12-3'] } } },
        { id: 's4', text: '用刻度尺分别测出钩码上升高度 h 与绳端移动距离 s', guide: 's = n × h(n=3), 可用于互相检验。', require: ['ruler'] },
        { id: 's5', text: '计算有用功 W有 = G·h、总功 W总 = F·s 与机械效率 η = W有/W总', guide: 'η < 100%, 因为要克服动滑轮重与摩擦做额外功。', require: [] },
        { id: 's6', text: '只改变钩码个数再测两次, 比较机械效率变化', guide: '物重越大, 机械效率越高(额外功占比越小)。', require: ['hook'] },
      ],
      sim: {
        params: [
          { id: 'G', label: '钩码总重 G', min: 0.5, max: 4.0, step: 0.5, def: 1.5, unit: 'N' },
        ],
        renderer: 'pulley-eff',
        formula: '动滑轮重 G0 = 0.5N, 3 段绳: F = (G + G0)/3, η = G/(G + G0)',
      },
      dataCols: [
        { key: 'G', label: '物重 G/N' }, { key: 'F', label: '拉力 F/N', auto: true },
        { key: 'h', label: '钩码升高 h/m', auto: true }, { key: 'eta', label: '机械效率 η/%', auto: true },
      ],
      report: {
        aim: '测量滑轮组在不同物重下的机械效率, 研究物重对机械效率的影响。',
        conclusion: '同一滑轮组, 提起的物重越大, 机械效率越高; η 恒小于 100%。',
        errorAnalysis: '弹簧测力计未校零; 拉动不匀速导致 F 读数波动; 绳与滑轮摩擦使额外功增大。',
      },
    },
    {
      id: 'lab-phy-03', subject: '物理', slug: 'physics',
      chapterName: '浮力', kpIds: ['physics-10-2', 'physics-10-4', 'physics-10-1'],
      title: '探究浮力大小与哪些因素有关',
      intro: '用称重法探究浮力与浸入深度、液体密度、排开体积的关系。',
      examNote: '课标要求: 经历探究浮力影响因素的完整过程, 会控制变量并得出阿基米德原理结论。',
      examForm: '中考实验探究题高频 · 现场操作',
      apparatus: [
        { id: 'spring', name: '弹簧测力计' }, { id: 'block', name: '圆柱体物块' },
        { id: 'beaker-water', name: '烧杯(清水)' }, { id: 'beaker-salt', name: '烧杯(浓盐水)' },
        { id: 'ruler', name: '刻度尺' },
      ],
      steps: [
        { id: 's1', text: '用弹簧测力计测出物块所受重力 G', guide: '先校零, 读数时保持竖直静止。', require: ['spring', 'block'] },
        { id: 's2', text: '将物块部分浸入水中, 读出测力计示数 F示, 得 F浮 = G − F示', guide: '称重法: 浮力 = 重力 − 视重。', require: ['spring', 'beaker-water'],
          wrongs: { 'touch-bottom': { why: '物块接触杯底, 杯底给了支持力, 测得的「浮力」偏大。', fix: '物块应悬浮在液体中, 不碰杯底与杯壁。', errKpIds: ['physics-10-1'] } } },
        { id: 's3', text: '增大浸入深度(未全浸), 观察浮力变化', guide: '控制变量: 液体相同, 改变浸入深度。', require: ['beaker-water'] },
        { id: 's4', text: '物块全浸后继续下压, 观察浮力是否变化', guide: '全浸后深度增大, 排开体积不变, 浮力不变——关键对照。', require: ['beaker-water'] },
        { id: 's5', text: '换浓盐水, 保持浸入体积相同, 再测浮力', guide: '同体积下盐水密度大, 浮力更大。', require: ['beaker-salt'] },
        { id: 's6', text: '归纳: 浮力与液体密度和排开液体体积有关', guide: 'F浮 = ρ液 · g · V排。', require: [] },
      ],
      sim: {
        params: [
          { id: 'rho', label: '液体密度', min: 1.0, max: 1.4, step: 0.1, def: 1.0, unit: 'g/cm³' },
          { id: 'Vdip', label: '浸入体积比例', min: 0, max: 100, step: 10, def: 50, unit: '%' },
        ],
        renderer: 'buoyancy',
        formula: '物块 G = 1.2N, V物 = 100cm³: F浮 = ρ×g×V排, 测力计示数 = G − F浮',
      },
      dataCols: [
        { key: 'rho', label: '液体密度/g·cm⁻³' }, { key: 'Vdip', label: '浸入比例/%' },
        { key: 'Fbuoy', label: '浮力 F浮/N', auto: true }, { key: 'Fshow', label: '测力计示数/N', auto: true },
      ],
      report: {
        aim: '探究浮力大小与液体密度、物体浸入体积(排开液体体积)的关系。',
        conclusion: '浮力与液体密度成正比、与排开液体体积成正比; 与浸没后的深度无关。',
        errorAnalysis: '物块触底或贴壁; 测力计未校零; 盐水密度不均匀导致读数偏差。',
      },
    },
    {
      id: 'lab-phy-04', subject: '物理', slug: 'physics',
      chapterName: '欧姆定律', kpIds: ['physics-17-1', 'physics-17-3', 'physics-16-2', 'physics-17-2'],
      title: '探究电流与电压、电阻的关系',
      intro: '控制变量探究 I 与 U、R 的关系, 验证欧姆定律 I = U/R。',
      examNote: '课标要求: 会用控制变量法设计电路, 会用滑动变阻器保护与调节, 能得出 I=U/R。',
      examForm: '中考实验探究题高频 · 现场操作',
      apparatus: [
        { id: 'cell', name: '电源(干电池2节)' }, { id: 'switch', name: '开关' },
        { id: 'r-fixed', name: '定值电阻(3个)' }, { id: 'ammeter', name: '电流表' },
        { id: 'voltmeter', name: '电压表' }, { id: 'rheostat', name: '滑动变阻器' },
        { id: 'wire', name: '导线若干' },
      ],
      steps: [
        { id: 's1', text: '按电路图连接: 定值电阻、电流表、滑动变阻器串联, 电压表并联在定值电阻两端', guide: '开关断开时连接; 电表「正进负出」。', require: ['cell', 'switch', 'r-fixed', 'ammeter', 'voltmeter', 'rheostat', 'wire'],
          wrongs: { 'ammeter-reverse': { why: '电流表正负接线柱接反, 指针反向偏转, 会打弯指针。', fix: '电流必须从电表正接线柱流入。', errKpIds: ['physics-15-2'] } } },
        { id: 's2', text: '保持定值电阻 R 不变, 移动滑片改变两端电压 U, 记录多组 U 与 I', guide: '研究「R 一定时, I 与 U 的关系」。', require: ['rheostat', 'voltmeter', 'ammeter'] },
        { id: 's3', text: '更换不同阻值的定值电阻, 用滑片保持电阻两端电压不变, 记录 R 与 I', guide: '研究「U 一定时, I 与 R 的关系」, 需调滑片补偿。', require: ['r-fixed', 'rheostat'] },
        { id: 's4', text: '分析数据: R 一定时 I∝U; U 一定时 I∝1/R', guide: '综合得 I = U/R(欧姆定律)。', require: [] },
        { id: 's5', text: '断开开关, 整理器材', guide: '先断电后拆线。', require: ['switch'] },
      ],
      sim: {
        params: [
          { id: 'U', label: '电阻两端电压', min: 1, max: 6, step: 0.5, def: 3, unit: 'V' },
          { id: 'R', label: '定值电阻', min: 5, max: 20, step: 5, def: 10, unit: 'Ω' },
        ],
        renderer: 'i-v-r',
        formula: 'I = U / R; 电源电压 6V, 滑动变阻器自动补偿',
      },
      dataCols: [
        { key: 'U', label: '电压 U/V' }, { key: 'R', label: '电阻 R/Ω' }, { key: 'I', label: '电流 I/A', auto: true },
      ],
      report: {
        aim: '探究通过导体的电流与导体两端电压、导体电阻的关系。',
        conclusion: '电阻一定时, 电流与电压成正比; 电压一定时, 电流与电阻成反比, 即 I = U/R。',
        errorAnalysis: '电压补偿不及时导致 U 未保持恒定; 电表量程过大估读误差; 接触电阻使实际 R 偏大。',
      },
    },
    {
      id: 'lab-phy-05', subject: '物理', slug: 'physics',
      chapterName: '密度', kpIds: ['physics-6-3', 'physics-6-2'],
      title: '测量物质的密度',
      intro: '用天平测质量、量筒排水法测体积, 计算 ρ = m/V。',
      examNote: '课标要求: 会正确使用天平与量筒, 会用排水法测不规则固体体积。',
      examForm: '深圳中考实验操作考核 · 现场 10 分',
      apparatus: [
        { id: 'balance', name: '托盘天平(含砝码)' }, { id: 'beaker', name: '烧杯' },
        { id: 'cylinder', name: '量筒' }, { id: 'block-irr', name: '不规则小石块' },
        { id: 'water', name: '清水' }, { id: 'string', name: '细线' },
      ],
      steps: [
        { id: 's1', text: '天平放水平台面, 游码归零, 调节平衡螺母使指针指在分度盘中央', guide: '「左物右码」, 先调平后称量。', require: ['balance'],
          wrongs: { 'balance-mid-measure': { why: '游码未归零就调平, 相当于给称量加了初始值, 质量偏大。', fix: '测量前先把游码拨回零刻度线再调平衡螺母。', errKpIds: ['physics-6-3'] } } },
        { id: 's2', text: '用天平测出小石块的质量 m', guide: '镊子夹取砝码「先大后小」, 最后移动游码。', require: ['balance', 'block-irr'] },
        { id: 's3', text: '量筒装入适量水, 读出初始体积 V1(视线与凹液面底部相平)', guide: '量筒读数视线要与凹液面最低处相平。', require: ['cylinder', 'water'],
          wrongs: { 'read-high': { why: '俯视读数会把实际体积读大, 仰视读小, 计算体积差出错。', fix: '视线与凹液面底部最低处保持水平。', errKpIds: ['physics-6-3'] } } },
        { id: 's4', text: '用细线系住石块缓慢浸没入量筒水中, 读出总体积 V2', guide: '石块要完全浸没且不溅出水、不碰筒壁。', require: ['block-irr', 'string', 'cylinder'] },
        { id: 's5', text: '计算 V = V2 − V1 与密度 ρ = m / V', guide: '排水法测得的是不规则固体的体积。', require: [] },
      ],
      sim: {
        params: [
          { id: 'm', label: '石块质量 m', min: 20, max: 80, step: 2, def: 40, unit: 'g' },
          { id: 'V', label: '排水体积 V', min: 10, max: 40, step: 1, def: 16, unit: 'cm³' },
        ],
        renderer: 'density',
        formula: 'ρ = m / V',
      },
      dataCols: [
        { key: 'm', label: '质量 m/g' }, { key: 'V', label: '体积 V/cm³' }, { key: 'rho', label: '密度 ρ/g·cm⁻³', auto: true },
      ],
      report: {
        aim: '用天平和量筒测量不规则固体的密度。',
        conclusion: '石块密度 ρ = m/V ≈ 2.5 g/cm³ 量级, 大于水, 属于常见岩石类物质。',
        errorAnalysis: '石块沾水后称量导致 m 偏大; 先测体积后测质量使石块带水; 量筒读数视线不平带来体积误差。',
      },
    },

    // ---------- 化学 4 ----------
    {
      id: 'lab-chem-01', subject: '化学', slug: 'chemistry',
      chapterName: '氧气的实验室制取', kpIds: ['chemistry-2-3', 'chemistry-2-2'],
      title: '氧气的实验室制取与性质',
      intro: '加热高锰酸钾制取氧气并用排水法收集, 蜡烛复燃检验。',
      examNote: '课标要求: 掌握「查—装—定—点—收—离—熄」操作顺序, 会用排水法收集并验满。',
      examForm: '深圳中考实验操作考核 · 现场 10 分',
      apparatus: [
        { id: 'tube', name: '试管' }, { id: 'kmno4', name: '高锰酸钾' },
        { id: 'cotton', name: '棉花' }, { id: 'stopper', name: '带导管单孔塞' },
        { id: 'alcohol', name: '酒精灯' }, { id: 'tank', name: '水槽' },
        { id: 'bottle', name: '集气瓶' }, { id: 'match', name: '木条与蜡烛' },
      ],
      steps: [
        { id: 's1', text: '检查装置气密性(双手捂热试管, 导管口有气泡冒出则气密性良好)', guide: '「查」——先查气密性再装药品。', require: ['tube', 'stopper'],
          wrongs: { 'skip-check': { why: '不查气密性, 若漏气则收集不到氧气, 前功尽弃。', fix: '连接装置后先检验气密性。', errKpIds: ['chemistry-2-3'] } } },
        { id: 's2', text: '装入高锰酸钾并在试管口放一小团棉花', guide: '棉花防止加热时粉末进入导管。', require: ['kmno4', 'cotton', 'tube'],
          wrongs: { 'no-cotton': { why: '不放棉花, 粉末随气流进入导管使其堵塞, 气流不畅。', fix: '试管口必须放一小团棉花。', errKpIds: ['chemistry-2-3'] } } },
        { id: 's3', text: '固定试管, 管口略向下倾斜, 铁夹夹在距管口约 1/3 处', guide: '防止冷凝水回流使试管炸裂。', require: ['tube'],
          wrongs: { 'mouth-up': { why: '管口向上倾斜, 冷凝水倒流到热的管底, 试管会炸裂。', fix: '管口应略向下倾斜。', errKpIds: ['chemistry-2-3'] } } },
        { id: 's4', text: '点燃酒精灯, 先均匀预热再对准药品部位集中加热', guide: '先来回预热, 防止试管受热不均炸裂。', require: ['alcohol'] },
        { id: 's5', text: '导管口连续均匀冒气泡后开始用排水法收集', guide: '开始时的气泡是管内空气, 不能立即收集。', require: ['tank', 'bottle'],
          wrongs: { 'collect-early': { why: '一冒泡就收集, 瓶中混入大量空气, 氧气纯度低。', fix: '等气泡连续均匀冒出后再收集。', errKpIds: ['chemistry-2-3'] } } },
        { id: 's6', text: '收集满后先把导管移出水面, 再熄灭酒精灯', guide: '「离—熄」顺序不能反。', require: ['tank', 'alcohol'],
          wrongs: { 'stop-first': { why: '先熄灭酒精灯, 试管内气体冷却收缩压强减小, 水槽中的水被倒吸入热试管, 试管炸裂。', fix: '必须先把导管移出水面, 再熄灭酒精灯。', errKpIds: ['chemistry-2-3'] } } },
        { id: 's7', text: '用带火星木条/燃着蜡烛检验: 复燃则为氧气', guide: '氧气能使带火星的木条复燃。', require: ['match', 'bottle'] },
      ],
      sim: {
        params: [
          { id: 'heat', label: '加热程度', min: 0, max: 3, step: 1, def: 0, unit: '档(0未加热)' },
          { id: 'mass', label: '高锰酸钾用量', min: 1, max: 5, step: 1, def: 2, unit: 'g' },
        ],
        renderer: 'o2-make',
        formula: '气泡速率 ≈ 加热档 × 药品量; 产氧量随二者增大而增大',
      },
      dataCols: [
        { key: 'heat', label: '加热档' }, { key: 'mass', label: '药品量/g' }, { key: 'rate', label: '气泡速率(个/s)', auto: true },
      ],
      report: {
        aim: '掌握加热高锰酸钾制取氧气的装置组装、操作顺序与排水法收集。',
        conclusion: '操作口诀「查装定点收离熄」; 高锰酸钾受热分解产生氧气, 氧气使带火星木条复燃。',
        errorAnalysis: '未查气密性/未放棉花/管口朝上/先熄灯后移管是四大典型扣分点。',
      },
    },
    {
      id: 'lab-chem-02', subject: '化学', slug: 'chemistry',
      chapterName: '粗盐提纯', kpIds: ['chemistry-11-7', 'chemistry-17-1', 'chemistry-17-2', 'chemistry-9-7'],
      title: '粗盐中难溶性杂质的去除',
      intro: '溶解—过滤—蒸发三步提纯粗盐, 计算产率。',
      examNote: '课标要求: 掌握溶解、过滤(「一贴二低三靠」)、蒸发操作要点。',
      examForm: '深圳中考实验操作考核 · 现场 10 分',
      apparatus: [
        { id: 'beaker', name: '烧杯' }, { id: 'glass-rod', name: '玻璃棒' },
        { id: 'salt', name: '粗盐' }, { id: 'water', name: '清水' },
        { id: 'funnel', name: '漏斗' }, { id: 'filter-paper', name: '滤纸' },
        { id: 'evaporating', name: '蒸发皿' }, { id: 'alcohol', name: '酒精灯' },
        { id: 'tong', name: '坩埚钳' }, { id: 'balance', name: '托盘天平' },
      ],
      steps: [
        { id: 's1', text: '用托盘天平称取约 5g 粗盐', guide: '记录精确质量用于计算产率。', require: ['balance', 'salt'] },
        { id: 's2', text: '将粗盐倒入烧杯, 加适量水, 用玻璃棒搅拌加速溶解', guide: '搅拌时玻璃棒不要碰烧杯壁与底。', require: ['beaker', 'water', 'glass-rod', 'salt'] },
        { id: 's3', text: '制作过滤器: 滤纸折叠成锥形紧贴漏斗内壁, 润湿滤纸', guide: '「一贴」——滤纸紧贴漏斗壁。', require: ['funnel', 'filter-paper'],
          wrongs: { 'paper-gap': { why: '滤纸与漏斗间有气泡, 过滤速度慢且滤液易从缝隙浑浊通过。', fix: '湿润滤纸并用手指压紧, 赶尽气泡。', errKpIds: ['chemistry-17-1'] } } },
        { id: 's4', text: '过滤: 引流玻璃棒下端靠三层滤纸处, 液面低于滤纸边缘', guide: '「二低」——滤纸边缘低于漏斗边缘, 液面低于滤纸边缘。', require: ['funnel', 'glass-rod', 'beaker'],
          wrongs: { 'liquid-over': { why: '液面超过滤纸边缘, 液体直接从滤纸与漏斗间隙流下, 滤液浑浊。', fix: '过滤时液面必须始终低于滤纸边缘。', errKpIds: ['chemistry-17-1'] } } },
        { id: 's5', text: '若滤液仍浑浊, 再次过滤至澄清', guide: '浑浊滤液必须重新过滤, 不能直接蒸发。', require: ['funnel'] },
        { id: 's6', text: '将澄清滤液倒入蒸发皿, 加热并用玻璃棒不断搅拌', guide: '搅拌防止局部过热液滴飞溅。', require: ['evaporating', 'alcohol', 'glass-rod'],
          wrongs: { 'no-stir': { why: '不搅拌, 局部温度过高造成液滴飞溅, 损失食盐且易烫伤。', fix: '蒸发过程中要用玻璃棒持续搅拌。', errKpIds: ['chemistry-17-2'] } } },
        { id: 's7', text: '出现较多固体时停止加热, 用余热蒸干, 坩埚钳取下冷却', guide: '利用余热蒸干, 防止食盐飞溅。', require: ['alcohol', 'tong'] },
      ],
      sim: {
        params: [
          { id: 'settle', label: '溶解后静置时间', min: 0, max: 60, step: 5, def: 20, unit: 's' },
          { id: 'refilter', label: '过滤遍数', min: 1, max: 3, step: 1, def: 2, unit: '遍' },
        ],
        renderer: 'salt-purify',
        formula: '滤液澄清度 ≈ min(100, 40×过滤遍数 + 静置沉淀贡献)',
      },
      dataCols: [
        { key: 'settle', label: '静置时间/s' }, { key: 'refilter', label: '过滤遍数' }, { key: 'clarity', label: '滤液澄清度/%', auto: true },
      ],
      report: {
        aim: '掌握溶解、过滤、蒸发的基本操作, 去除粗盐中的难溶性杂质。',
        conclusion: '过滤「一贴二低三靠」; 蒸发「搅拌防飞溅、余热蒸干」; 产率低于 100%(可溶性杂质与操作损失)。',
        errorAnalysis: '滤纸破损或液面过高使滤液浑浊; 蒸发时溅出损失; 转移不彻底导致产率偏低。',
      },
    },
    {
      id: 'lab-chem-03', subject: '化学', slug: 'chemistry',
      chapterName: '溶液配制', kpIds: ['chemistry-9-6', 'chemistry-9-1'],
      title: '配制一定溶质质量分数的氯化钠溶液',
      intro: '计算—称量—量取—溶解—装瓶, 配制 6% 的氯化钠溶液。',
      examNote: '课标要求: 会计算并配制指定质量分数的溶液, 规范使用天平与量筒。',
      examForm: '深圳中考实验操作考核 · 现场 10 分',
      apparatus: [
        { id: 'balance', name: '托盘天平' }, { id: 'nacl', name: '氯化钠' },
        { id: 'cylinder', name: '量筒(100mL)' }, { id: 'beaker', name: '烧杯' },
        { id: 'glass-rod', name: '玻璃棒' }, { id: 'bottle', name: '试剂瓶' },
        { id: 'water', name: '蒸馏水' },
      ],
      steps: [
        { id: 's1', text: '计算: 配制 100g 质量分数 6% 的溶液需 NaCl 6g、水 94g(94mL)', guide: '溶质质量 = 溶液质量 × 质量分数。', require: [] },
        { id: 's2', text: '称量: 用天平称取 6g 氯化钠(左物右码)', guide: '镊子夹砝码, 游码最后调平。', require: ['balance', 'nacl'],
          wrongs: { 'code-left': { why: '「左码右物」放反, 实际质量 = 砝码 − 游码, 称得偏少。', fix: '必须「左物右码」。', errKpIds: ['chemistry-9-6'] } } },
        { id: 's3', text: '量取: 用 100mL 量筒量取 94mL 水, 视线与凹液面底部相平', guide: '选量筒规格略大于所需体积, 读数才准确。', require: ['cylinder', 'water'],
          wrongs: { 'look-up': { why: '仰视读数, 实际量取的水偏多, 质量分数偏小。', fix: '视线与凹液面最低处相平。', errKpIds: ['chemistry-9-6'] } } },
        { id: 's4', text: '溶解: 将氯化钠倒入烧杯, 加入所量水, 玻璃棒搅拌至完全溶解', guide: '搅拌加快溶解。', require: ['beaker', 'glass-rod', 'nacl', 'water'] },
        { id: 's5', text: '装瓶贴标签: 写明「氯化钠溶液 6%」与配制日期', guide: '标签写清名称与浓度。', require: ['bottle'] },
      ],
      sim: {
        params: [
          { id: 'm', label: '所称 NaCl 质量', min: 4, max: 8, step: 0.5, def: 6, unit: 'g' },
          { id: 'V', label: '所量水的体积', min: 88, max: 100, step: 1, def: 94, unit: 'mL' },
        ],
        renderer: 'solution',
        formula: '质量分数 = m / (m + V) × 100% (水按 1g/mL 计)',
      },
      dataCols: [
        { key: 'm', label: 'NaCl/g' }, { key: 'V', label: '水/mL' }, { key: 'pct', label: '质量分数/%', auto: true },
      ],
      report: {
        aim: '掌握配制一定溶质质量分数溶液的完整流程。',
        conclusion: '按 6g NaCl + 94mL 水配制, 所得溶液质量分数为 6%; 仰视量水或放反砝码都会导致浓度偏差。',
        errorAnalysis: '称量放反、仰视/俯视读数、转移撒落是浓度偏差三大来源。',
      },
    },
    {
      id: 'lab-chem-04', subject: '化学', slug: 'chemistry',
      chapterName: '金属活动性探究', kpIds: ['chemistry-8-3', 'chemistry-8-9'],
      title: '金属活动性顺序的探究',
      intro: '通过金属与盐溶液能否置换, 排出金属活动性顺序。',
      examNote: '课标要求: 会设计对照实验验证金属活动性顺序, 正确描述现象与结论。',
      examForm: '中考实验探究题高频 · 现场操作',
      apparatus: [
        { id: 'tube', name: '试管若干' }, { id: 'fe', name: '铁丝' },
        { id: 'cu', name: '铜丝' }, { id: 'cuso4', name: '硫酸铜溶液' },
        { id: 'agno3', name: '硝酸银溶液' }, { id: 'feso4', name: '硫酸亚铁溶液' },
        { id: 'rack', name: '试管架' },
      ],
      steps: [
        { id: 's1', text: '将铁丝浸入硫酸铜溶液, 观察现象', guide: '活泼金属能把不活泼金属从其盐溶液中置换出来。', require: ['tube', 'fe', 'cuso4'],
          wrongs: { 'dirty-metal': { why: '金属表面有氧化膜或油污, 反应不明显, 误判活动性。', fix: '实验前用砂纸将金属表面打磨光亮。', errKpIds: ['chemistry-8-9'] } } },
        { id: 's2', text: '将铜丝浸入硝酸银溶液, 观察现象', guide: '铜表面析出银白色银。', require: ['tube', 'cu', 'agno3'] },
        { id: 's3', text: '将铜丝浸入硫酸亚铁溶液, 观察是否反应', guide: '铜不如铁活泼, 无明显现象。', require: ['tube', 'cu', 'feso4'] },
        { id: 's4', text: '归纳活动性顺序: Fe > Cu > Ag', guide: '「前置后」: 活动性强的金属置换弱的。', require: [] },
      ],
      sim: {
        params: [
          { id: 'pair', label: '浸入组合', min: 1, max: 4, step: 1, def: 1, unit: '(1:Fe-硫酸铜 2:Cu-硝酸银 3:Cu-硫酸亚铁 4:Fe-硝酸银)' },
        ],
        renderer: 'metal-act',
        formula: '置换发生条件: 前金属活动性 > 后金属; 现象 = 析出/不变',
      },
      dataCols: [
        { key: 'pair', label: '组合' }, { key: 'result', label: '现象', auto: true },
      ],
      report: {
        aim: '通过金属与盐溶液的置换反应, 探究金属活动性顺序。',
        conclusion: 'Fe > Cu > Ag; 活动性强的金属能把活动性弱的金属从其盐溶液中置换出来。',
        errorAnalysis: '金属未打磨导致现象不明显; 溶液浓度过低; 描述现象时把「生成银」误说成「变银」。',
      },
    },

    // ---------- 生物 3 ----------
    {
      id: 'lab-bio-01', subject: '生物', slug: 'biology',
      chapterName: '显微镜与临时装片', kpIds: ['biology-2-1', 'biology-2-9', 'biology-2-2'],
      title: '显微镜观察洋葱表皮细胞临时装片',
      intro: '「擦—滴—撕—展—盖—染—吸」制作装片并用显微镜观察。',
      examNote: '课标要求: 会制作临时装片, 会规范使用显微镜(对光、调焦)。',
      examForm: '深圳中考实验操作考核 · 现场操作',
      apparatus: [
        { id: 'microscope', name: '显微镜' }, { id: 'slide', name: '载玻片' },
        { id: 'cover', name: '盖玻片' }, { id: 'tweezers', name: '镊子' },
        { id: 'onion', name: '洋葱鳞片叶' }, { id: 'iodine', name: '碘液' },
        { id: 'water', name: '清水' }, { id: 'paper', name: '吸水纸' },
      ],
      steps: [
        { id: 's1', text: '用洁净纱布擦拭载玻片和盖玻片', guide: '「擦」——玻片必须洁净。', require: ['slide', 'cover'] },
        { id: 's2', text: '在载玻片中央滴一滴清水', guide: '「滴」——清水保持细胞形态。', require: ['slide', 'water'] },
        { id: 's3', text: '用镊子从洋葱鳞片叶内侧撕取一小块透明表皮', guide: '「撕」——取内表皮(单层细胞, 便于观察)。', require: ['onion', 'tweezers'] },
        { id: 's4', text: '将表皮浸入水滴并展平, 不能重叠卷曲', guide: '「展」——展平避免细胞重叠。', require: ['tweezers'],
          wrongs: { 'folded': { why: '表皮卷曲重叠, 观察时细胞叠成多层, 无法看清结构。', fix: '用镊子将表皮轻轻展平。', errKpIds: ['biology-2-9'] } } },
        { id: 's5', text: '用镊子夹起盖玻片, 一侧先接触水滴再缓慢放平, 避免产生气泡', guide: '「盖」——缓慢放平赶走气泡。', require: ['cover'],
          wrongs: { 'drop-cover': { why: '盖玻片直接平放砸下, 水中气泡被压入装片, 视野里出现圆形黑边气泡。', fix: '盖玻片一侧先触水, 呈 45° 缓慢放下。', errKpIds: ['biology-2-9'] } } },
        { id: 's6', text: '在盖玻片一侧滴碘液, 另一侧用吸水纸引流染色', guide: '「染—吸」——染色更深更易观察细胞核。', require: ['iodine', 'paper'] },
        { id: 's7', text: '低倍镜观察, 再换高倍镜观察细胞壁、细胞核与液泡', guide: '先低后高; 高倍镜下只能用细准焦螺旋。', require: ['microscope'] },
      ],
      sim: {
        params: [
          { id: 'objective', label: '物镜倍数', min: 0, max: 2, step: 1, def: 0, unit: '(0:10× 1:40× 2:10×目镜组合)' },
        ],
        renderer: 'microscope',
        formula: '总放大倍数 = 物镜 × 目镜(10×); 倍数越高视野越小越暗',
      },
      dataCols: [
        { key: 'objective', label: '物镜' }, { key: 'total', label: '总放大倍数/×', auto: true }, { key: 'cells', label: '视野可见细胞约/个', auto: true },
      ],
      report: {
        aim: '制作洋葱鳞片叶表皮细胞临时装片并用显微镜观察。',
        conclusion: '观察到植物细胞具有细胞壁、细胞核、大液泡; 倍数越高视野越小、细胞越大、视野越暗。',
        errorAnalysis: '盖玻片下压入气泡; 表皮未展平导致重叠; 高倍镜误用粗准焦螺旋压碎玻片。',
      },
    },
    {
      id: 'lab-bio-02', subject: '生物', slug: 'biology',
      chapterName: '种子萌发', kpIds: ['biology-3-2'],
      title: '探究种子萌发的环境条件',
      intro: '设置水分、温度、空气三组对照, 找出种子萌发的适宜条件。',
      examNote: '课标要求: 会设计对照实验(单一变量), 会预测并解释萌发结果。',
      examForm: '中考实验探究题高频 · 现场操作',
      apparatus: [
        { id: 'seeds', name: '绿豆种子(40粒)' }, { id: 'dish', name: '培养皿(4套)' },
        { id: 'water', name: '清水' }, { id: 'cotton', name: '纱布/脱脂棉' },
        { id: 'fridge', name: '冰箱(低温)' }, { id: 'oil', name: '食用油(隔绝空气)' },
      ],
      steps: [
        { id: 's1', text: '取 4 套培养皿各放 10 粒种子, 分别编号 1~4', guide: '每组种子数量要相同且足够多, 避免偶然性。', require: ['dish', 'seeds'],
          wrongs: { 'few-seeds': { why: '每组只放 1~2 粒种子, 个别种子自身休眠就会造成误判。', fix: '每组 10 粒左右并统计萌发率。', errKpIds: ['biology-3-2'] } } },
        { id: 's2', text: '1号: 不加水; 2号: 适量水; 3号: 适量水并放冰箱; 4号: 水淹没种子并滴油封', guide: '对照组设计: 2号为对照组, 其余各改一个变量。', require: ['dish', 'water', 'fridge', 'oil'] },
        { id: 's3', text: '将 1、2、4 号置于 25℃ 环境, 3 号置于冰箱 5℃ 环境', guide: '只有温度不同。', require: ['fridge'] },
        { id: 's4', text: '连续一周观察记录各组的萌发数与萌发率', guide: '每天同一时间记录。', require: [] },
        { id: 's5', text: '分析: 只有 2 号大量萌发, 说明需要适宜水分、适宜温度与充足空气', guide: '单一变量对照法的经典应用。', require: [] },
      ],
      sim: {
        params: [
          { id: 'water', label: '水分条件', min: 0, max: 2, step: 1, def: 1, unit: '(0:无水 1:适量 2:淹没)' },
          { id: 'temp', label: '温度/℃', min: 5, max: 45, step: 10, def: 25, unit: '℃' },
        ],
        renderer: 'seed-germ',
        formula: '萌发率: 适量水(20%~60%含氧) 且 15~35℃ 时随温度接近 25℃ 达到最高',
      },
      dataCols: [
        { key: 'water', label: '水分(0/1/2)' }, { key: 'temp', label: '温度/℃' }, { key: 'germ', label: '萌发率/%', auto: true },
      ],
      report: {
        aim: '通过对照实验探究水分、温度、空气对种子萌发的影响。',
        conclusion: '种子萌发需要适宜的水分、适宜的温度和充足的空气, 缺一不可。',
        errorAnalysis: '种子数量太少; 变量控制不单一; 水淹没导致缺氧被误判为「水太多本身有害」。',
      },
    },
    {
      id: 'lab-bio-03', subject: '生物', slug: 'biology',
      chapterName: '光合作用', kpIds: ['biology-3-11', 'biology-3-7', 'biology-4-7'],
      title: '检验绿叶在光下制造淀粉',
      intro: '遮光对照—酒精脱色—碘液检验, 验证光是光合作用的条件。',
      examNote: '课标要求: 会对光实验设计、酒精隔水加热脱色、碘液变蓝判断淀粉生成。',
      examForm: '中考实验探究题高频 · 现场操作',
      apparatus: [
        { id: 'plant', name: '盆栽天竺葵' }, { id: 'foil', name: '黑纸片(遮光)' },
        { id: 'alcohol', name: '酒精' }, { id: 'beaker-small', name: '小烧杯' },
        { id: 'beaker-big', name: '大烧杯(水浴)' }, { id: 'alcohol-lamp', name: '酒精灯' },
        { id: 'iodine', name: '碘液' }, { id: 'basin', name: '培养皿' },
      ],
      steps: [
        { id: 's1', text: '实验前将天竺葵黑暗处放置一昼夜(耗尽原有淀粉)', guide: '「饥饿处理」保证检验到的淀粉是新制造的。', require: ['plant'],
          wrongs: { 'skip-dark': { why: '不做暗处理, 叶片原有淀粉会干扰结论, 遮光处也变蓝。', fix: '实验前必须黑暗处理一昼夜。', errKpIds: ['biology-3-11'] } } },
        { id: 's2', text: '用黑纸片将叶片一部分正反面遮盖, 光照 3~4 小时', guide: '设置自身对照: 遮光处与见光处同一叶片。', require: ['plant', 'foil'] },
        { id: 's3', text: '取下叶片放入盛酒精的小烧杯, 隔水加热脱色至叶片变白', guide: '叶绿素溶于酒精; 必须隔水加热, 酒精易燃。', require: ['beaker-small', 'beaker-big', 'alcohol', 'alcohol-lamp'],
          wrongs: { 'direct-heat': { why: '酒精直接加热极易燃烧, 引发危险。', fix: '酒精必须隔水(水浴)加热。', errKpIds: ['biology-3-11'] } } },
        { id: 's4', text: '清水漂洗叶片, 平铺在培养皿中滴加碘液', guide: '碘液遇淀粉变蓝。', require: 'basin', require: ['basin', 'iodine'] },
        { id: 's5', text: '观察: 见光部分变蓝, 遮光部分不变蓝', guide: '说明光是光合作用制造淀粉的必要条件。', require: [] },
      ],
      sim: {
        params: [
          { id: 'light', label: '光照时长', min: 0, max: 8, step: 1, def: 4, unit: 'h' },
        ],
        renderer: 'photosynth',
        formula: '淀粉生成量 ∝ 光照时长(0h 不变蓝); 碘液显色深度随之加深',
      },
      dataCols: [
        { key: 'light', label: '光照时长/h' }, { key: 'starch', label: '淀粉相对量/%', auto: true },
      ],
      report: {
        aim: '验证光是绿叶制造淀粉(光合作用产物)的必要条件。',
        conclusion: '见光部分遇碘变蓝、遮光部分不变蓝, 说明绿叶在光下制造淀粉。',
        errorAnalysis: '未做暗处理; 酒精未隔水加热; 漂洗不充分残留酒精影响显色。',
      },
    },

    // ================= 3D 实验台新增实验(带 3d: true) =================
    {
      id: 'lab-phy-06', subject: '物理', slug: 'physics',
      chapterName: '串并联电路规律', kpIds: ['physics-17-3', 'physics-15-2', 'physics-16-1', 'physics-15-4'],
      title: '探究串联电路中电流与电压的规律',
      intro: '把两个定值电阻串联, 用电流表、电压表分别测量各处电流与各部分电压, 归纳串联规律。',
      examNote: '课标要求: 会连接串联电路, 会正确使用电流表与电压表, 能归纳 I、U、R 的关系。',
      examForm: '中考实验操作考核 · 现场 10 分',
      '3d': true,
      apparatus: [
        { id: 'cell', name: '电池组(3V)' }, { id: 'switch', name: '开关' },
        { id: 'r1', name: '定值电阻(5Ω)' }, { id: 'r2', name: '定值电阻(10Ω)' },
        { id: 'ammeter', name: '电流表' }, { id: 'voltmeter', name: '电压表' },
        { id: 'wire', name: '导线若干' },
      ],
      steps: [
        { id: 's1', text: '断开开关, 按电路图连接: 电源、开关、R₁、R₂、电流表依次串联', guide: '连接过程中开关必须断开, 防止短路。', require: ['cell', 'switch', 'r1', 'r2', 'ammeter', 'wire'],
          wrongs: { 'switch-closed-wire': { why: '连接电路时开关是闭合的, 一旦接错容易短路烧坏电源或电表。', fix: '连接电路时必须断开开关。', errKpIds: ['physics-15-4'] } } },
        { id: 's2', text: '把电压表并联在 R₁ 两端, 闭合开关, 读出电流表 I 与电压表 U₁', guide: '电压表必须并联在被测电阻两端, 电流从正接线柱流入。', require: ['voltmeter', 'ammeter', 'r1'],
          wrongs: { 'voltmeter-series': { why: '电压表串联在电路中, 内阻极大相当于断路, 灯不亮且读数接近电源电压。', fix: '电压表必须并联在被测元件两端。', errKpIds: ['physics-16-1'] } } },
        { id: 's3', text: '保持电路不变, 把电压表改接在 R₂ 两端, 读出 U₂', guide: '改接电压表时先断开开关。', require: ['voltmeter', 'r2'] },
        { id: 's4', text: '换用不同阻值的电阻, 再测两组 I、U₁、U₂ 并记录', guide: '多次测量才能归纳普遍规律, 避免偶然性。', require: ['r1', 'r2'],
          wrongs: { 'one-group': { why: '只测一组数据就下结论, 结论具有偶然性, 不具普遍意义。', fix: '至少换用不同阻值的电阻测三组数据。', errKpIds: ['physics-17-3'] } } },
        { id: 's5', text: '归纳: 串联电路中电流处处相等, 总电压等于各部分电压之和 U = U₁ + U₂, R = R₁ + R₂', guide: '串联分压: U₁:U₂ = R₁:R₂。', require: [] },
      ],
      sim: {
        params: [
          { id: 'U', label: '电源电压', min: 1.5, max: 6, step: 0.5, def: 3, unit: 'V' },
          { id: 'R1', label: '定值电阻 R₁', min: 5, max: 20, step: 5, def: 5, unit: 'Ω' },
          { id: 'R2', label: '定值电阻 R₂', min: 5, max: 20, step: 5, def: 10, unit: 'Ω' },
        ],
        renderer: 'series-circuit',
        formula: 'I = U / (R₁ + R₂); U₁ = I·R₁; U₂ = I·R₂; U = U₁ + U₂',
      },
      dataCols: [
        { key: 'U', label: '电源电压 U/V' }, { key: 'R1', label: 'R₁/Ω' }, { key: 'R2', label: 'R₂/Ω' },
        { key: 'I', label: '电流 I/A', auto: true }, { key: 'U1', label: 'U₁/V', auto: true }, { key: 'U2', label: 'U₂/V', auto: true },
      ],
      report: {
        aim: '探究串联电路中电流与电压的规律, 验证 I 处处相等、U = U₁ + U₂。',
        conclusion: '串联电路中各处电流相等; 总电压等于各部分电路两端电压之和; 总电阻等于各电阻之和。',
        errorAnalysis: '电压表接错位置(串联); 读数视线不垂直; 接触不良导致读数偏小; 只测一组数据导致结论偶然。',
      },
    },
    {
      id: 'lab-phy-07', subject: '物理', slug: 'physics',
      chapterName: '串并联电路规律', kpIds: ['physics-17-3', 'physics-15-3', 'physics-17-5', 'physics-15-2'],
      title: '探究并联电路中电流与电压的规律',
      intro: '把两个定值电阻并联, 测干路电流与各支路电流、电压, 归纳并联电路规律。',
      examNote: '课标要求: 会识别与连接并联电路, 会用电流表测干路与支路电流, 能归纳 I = I₁ + I₂。',
      examForm: '中考实验操作考核 · 现场 10 分',
      '3d': true,
      apparatus: [
        { id: 'cell', name: '电池组(3V)' }, { id: 'switch', name: '开关' },
        { id: 'r1', name: '定值电阻(5Ω)' }, { id: 'r2', name: '定值电阻(10Ω)' },
        { id: 'ammeter', name: '电流表' }, { id: 'voltmeter', name: '电压表' },
        { id: 'wire', name: '导线若干' },
      ],
      steps: [
        { id: 's1', text: '断开开关, 按电路图连接: R₁ 与 R₂ 并联, 再与开关、电流表串联接在电源两端', guide: '并联: 两个电阻的首端连在一起、尾端连在一起, 再接入电路。', require: ['cell', 'switch', 'r1', 'r2', 'ammeter', 'wire'],
          wrongs: { 'series-node': { why: '把两个电阻首尾顺次连接, 实际接成了串联电路, 测不出并联规律。', fix: '并联应「首首相连、尾尾相连」, 再接入电源两端。', errKpIds: ['physics-15-3'] } } },
        { id: 's2', text: '把电压表并联在 R₁ 两端, 闭合开关, 读出电压 U 与干路电流 I', guide: '并联各支路两端电压相等, 都等于电源电压。', require: ['voltmeter', 'ammeter', 'r1'],
          wrongs: { 'ammeter-parallel': { why: '电流表并联在电阻两端, 相当于把该支路短路, 电流过大烧毁电流表。', fix: '电流表必须串联在被测支路中。', errKpIds: ['physics-15-2'] } } },
        { id: 's3', text: '把电流表分别串联在 R₁ 支路与 R₂ 支路, 读出 I₁ 与 I₂', guide: '测支路电流时电流表要串在该支路上。', require: ['ammeter', 'r1', 'r2'] },
        { id: 's4', text: '换用不同阻值的电阻再测两组数据', guide: '多次测量归纳普遍规律。', require: ['r1', 'r2'] },
        { id: 's5', text: '归纳: 并联电路各支路两端电压相等, 干路电流等于各支路电流之和 I = I₁ + I₂', guide: '并联分流: I₁:I₂ = R₂:R₁; 总电阻小于任一支路电阻。', require: [] },
      ],
      sim: {
        params: [
          { id: 'U', label: '电源电压', min: 1.5, max: 6, step: 0.5, def: 3, unit: 'V' },
          { id: 'R1', label: '支路电阻 R₁', min: 5, max: 20, step: 5, def: 5, unit: 'Ω' },
          { id: 'R2', label: '支路电阻 R₂', min: 5, max: 20, step: 5, def: 10, unit: 'Ω' },
        ],
        renderer: 'parallel-circuit',
        formula: 'U = U₁ = U₂; I₁ = U/R₁; I₂ = U/R₂; I = I₁ + I₂',
      },
      dataCols: [
        { key: 'U', label: '电源电压 U/V' }, { key: 'R1', label: 'R₁/Ω' }, { key: 'R2', label: 'R₂/Ω' },
        { key: 'I', label: '干路电流 I/A', auto: true }, { key: 'I1', label: '支路 I₁/A', auto: true }, { key: 'I2', label: '支路 I₂/A', auto: true },
      ],
      report: {
        aim: '探究并联电路中电流与电压的规律, 验证 U 相等、I = I₁ + I₂。',
        conclusion: '并联电路中各支路两端电压相等; 干路电流等于各支路电流之和; 总电阻的倒数等于各支路电阻倒数之和。',
        errorAnalysis: '把并联接成串联; 电流表并联在支路中; 读数视线不垂直; 接线柱接触不良。',
      },
    },
    {
      id: 'lab-phy-08', subject: '物理', slug: 'physics',
      chapterName: '电与磁', kpIds: ['physics-20-2', 'physics-16-3', 'physics-17-1'],
      title: '探究电磁铁磁性强弱与电流和匝数的关系',
      intro: '用滑动变阻器改变电流、改变线圈匝数, 通过吸起大头针的数目比较电磁铁磁性强弱。',
      examNote: '课标要求: 会用控制变量法探究电磁铁磁性强弱的影响因素, 能描述电流、匝数、铁芯的影响。',
      examForm: '中考实验操作考核 · 现场 10 分',
      '3d': true,
      apparatus: [
        { id: 'cell', name: '电池组(3V)' }, { id: 'switch', name: '开关' },
        { id: 'rheostat', name: '滑动变阻器' }, { id: 'ammeter', name: '电流表' },
        { id: 'electromagnet', name: '电磁铁(铁钉+线圈)' }, { id: 'wire', name: '导线若干' },
      ],
      steps: [
        { id: 's1', text: '断开开关, 连接电路: 电源、开关、滑动变阻器、电流表、电磁铁串联', guide: '滑动变阻器「一上一下」接入, 闭合开关前调到阻值最大端。', require: ['cell', 'switch', 'rheostat', 'ammeter', 'electromagnet', 'wire'],
          wrongs: { 'no-rheostat': { why: '不接滑动变阻器直接闭合开关, 电流过大可能烧坏线圈与电源, 也无法改变电流。', fix: '必须串联滑动变阻器, 既保护电路又能改变电流。', errKpIds: ['physics-16-3'] } } },
        { id: 's2', text: '闭合开关, 移动滑片改变电流, 观察电磁铁吸起大头针的数目', guide: '控制变量: 研究电流影响时, 必须保持线圈匝数相同。', require: ['ammeter', 'electromagnet', 'rheostat'],
          wrongs: { 'coil-too-few': { why: '研究电流对磁性的影响时同时改变了匝数, 存在两个变量, 无法得出正确结论。', fix: '控制变量: 只改变电流, 保持匝数与铁芯相同。', errKpIds: ['physics-20-2'] } } },
        { id: 's3', text: '保持电流不变, 改变线圈匝数, 再观察吸起大头针的数目', guide: '换用匝数不同的线圈时, 用滑动变阻器把电流调回原值。', require: ['ammeter', 'electromagnet', 'rheostat'] },
        { id: 's4', text: '对比有铁芯与无铁芯时电磁铁吸起大头针的数目', guide: '铁芯被磁化后磁场大大增强。', require: ['electromagnet'] },
        { id: 's5', text: '归纳: 电流越大、线圈匝数越多、插入铁芯, 电磁铁磁性越强', guide: '转换法: 用吸起大头针的数目反映磁性强弱。', require: [] },
      ],
      sim: {
        params: [
          { id: 'U', label: '电源电压', min: 1.5, max: 6, step: 0.5, def: 3, unit: 'V' },
          { id: 'Rp', label: '变阻器接入阻值', min: 0, max: 20, step: 1, def: 10, unit: 'Ω' },
          { id: 'N', label: '线圈匝数', min: 100, max: 1000, step: 100, def: 400, unit: '匝' },
          { id: 'core', label: '铁芯(1有/0无)', min: 0, max: 1, step: 1, def: 1, unit: '' },
        ],
        renderer: 'electromagnet',
        formula: 'I = U/(R + R_P); 磁性 ∝ I × 匝数 ×(铁芯 ? 1 : 0.15)',
      },
      dataCols: [
        { key: 'N', label: '匝数/匝' }, { key: 'Rp', label: '变阻器/Ω' }, { key: 'core', label: '铁芯(1/0)' },
        { key: 'I', label: '电流 I/A', auto: true }, { key: 'pins', label: '吸起大头针/枚', auto: true },
      ],
      report: {
        aim: '探究电磁铁磁性强弱与电流大小、线圈匝数、有无铁芯的关系。',
        conclusion: '线圈匝数一定时, 电流越大磁性越强; 电流一定时, 匝数越多磁性越强; 插入铁芯磁性大大增强。',
        errorAnalysis: '未控制变量(同时改变电流与匝数); 大头针数目计数不准; 电流表读数视线不垂直。',
      },
    },
    {
      id: 'lab-phy-09', subject: '物理', slug: 'physics',
      chapterName: '透镜及其应用', kpIds: ['physics-5-2', 'physics-26-9', 'physics-5-4'],
      title: '探究凸透镜成像的规律',
      intro: '在光具座上改变物距, 移动光屏找清晰的像, 归纳凸透镜成像规律(f = 10cm)。',
      examNote: '课标要求: 会组装光具座并调节共轴, 能通过实验归纳 u、v 与像性质的关系。',
      examForm: '深圳中考实验操作考核 · 现场 10 分',
      '3d': true,
      apparatus: [
        { id: 'bench', name: '光具座' }, { id: 'candle', name: '蜡烛' },
        { id: 'lens', name: '凸透镜(f=10cm)' }, { id: 'screen', name: '光屏' },
        { id: 'ruler', name: '刻度尺' },
      ],
      steps: [
        { id: 's1', text: '把蜡烛、凸透镜、光屏依次放在光具座上, 调节三者中心大致在同一高度', guide: '共轴调节: 烛焰、透镜中心、光屏中心在同一水平直线上, 像才能成在光屏中央。', require: ['bench', 'candle', 'lens', 'screen'],
          wrongs: { 'height-mismatch': { why: '三者中心不在同一高度, 像会成在光屏上方或下方, 甚至承不到像。', fix: '点燃蜡烛后调节三者中心大致在同一高度。', errKpIds: ['physics-26-9'] } } },
        { id: 's2', text: '把蜡烛移到 u > 2f 处, 移动光屏直到出现清晰的像, 记录 u 与 v', guide: 'u > 2f 时成倒立、缩小的实像, f < v < 2f。', require: ['candle', 'lens', 'screen'],
          wrongs: { 'lens-close': { why: '蜡烛移到焦点以内(u < f)还去找实像, 此时成正立放大虚像, 光屏上永远承接不到。', fix: '先确认物距范围, u < f 时用眼睛从光屏一侧观察虚像。', errKpIds: ['physics-5-2'] } } },
        { id: 's3', text: '把蜡烛移到 f 与 2f 之间, 移动光屏找到清晰的像, 记录 u 与 v', guide: 'f < u < 2f 时成倒立、放大的实像, v > 2f。', require: ['candle', 'lens', 'screen'] },
        { id: 's4', text: '把蜡烛移到 u < f 处, 光屏上承接不到像, 从光屏一侧透过透镜观察虚像', guide: 'u < f 时成正立、放大的虚像, 像与物在同侧。', require: ['candle', 'lens', 'screen'],
          wrongs: { 'screen-miss': { why: '光屏上没有像就直接断定「不成像」, 忽略了虚像要用眼睛观察。', fix: '虚像不能用光屏承接, 应从透镜另一侧用眼睛观察。', errKpIds: ['physics-5-2'] } } },
        { id: 's5', text: '记录三组物距与像距, 归纳成像规律', guide: '物近像远像变大; 实像倒立, 虚像正立。', require: ['ruler'] },
        { id: 's6', text: '整理器材, 熄灭蜡烛', guide: '实验完毕及时熄灭蜡烛。', require: ['candle'] },
      ],
      sim: {
        params: [
          { id: 'u', label: '物距 u', min: 5, max: 60, step: 1, def: 30, unit: 'cm' },
        ],
        renderer: 'lens-image',
        formula: '1/u + 1/v = 1/f (f = 10cm); u>2f 缩小实像, f<u<2f 放大实像, u<f 正立放大虚像',
      },
      dataCols: [
        { key: 'u', label: '物距 u/cm' }, { key: 'v', label: '像距 v/cm', auto: true },
        { key: 'nature', label: '像的性质', auto: true }, { key: 'm', label: '放大率 m', auto: true },
      ],
      report: {
        aim: '探究凸透镜成像时物距、像距与像性质之间的关系。',
        conclusion: 'u > 2f 成倒立缩小实像; f < u < 2f 成倒立放大实像; u < f 成正立放大虚像; 物近像远像变大。',
        errorAnalysis: '三者中心未调共轴; 光屏未移到最清晰位置就读数; 蜡烛燃烧变短使像位置上移。',
      },
    },
    {
      id: 'lab-phy-10', subject: '物理', slug: 'physics',
      chapterName: '简单机械', kpIds: ['physics-12-1', 'physics-7-2', 'physics-12-4'],
      title: '探究杠杆的平衡条件',
      intro: '调节杠杆水平平衡, 用钩码与弹簧测力计改变动力、阻力与力臂, 归纳 F₁L₁ = F₂L₂。',
      examNote: '课标要求: 会调节杠杆水平平衡, 会用实验数据归纳杠杆平衡条件。',
      examForm: '深圳中考实验操作考核 · 现场 10 分',
      '3d': true,
      apparatus: [
        { id: 'stand', name: '铁架台' }, { id: 'lever', name: '杠杆尺' },
        { id: 'hook', name: '钩码若干' }, { id: 'spring', name: '弹簧测力计' },
        { id: 'ruler', name: '刻度尺' },
      ],
      steps: [
        { id: 's1', text: '把杠杆支在铁架台上, 调节两端平衡螺母, 使杠杆在水平位置平衡', guide: '「左偏右调」: 哪端翘起就往哪端调螺母。', require: ['stand', 'lever'],
          wrongs: { 'lever-unbalanced': { why: '杠杆未调平就挂钩码, 杠杆自重会产生力矩, 测得的 F₁L₁ 与 F₂L₂ 不相等。', fix: '实验前必须调节平衡螺母使杠杆水平平衡。', errKpIds: ['physics-12-1'] } } },
        { id: 's2', text: '在杠杆左侧挂上钩码作为阻力, 用弹簧测力计在右侧竖直向下拉, 使杠杆重新水平平衡', guide: '水平平衡时力臂恰好沿杠杆, 可直接从杠杆上读出力臂。', require: ['hook', 'spring', 'lever'] },
        { id: 's3', text: '改变钩码个数与位置(动力、阻力、力臂), 再测两组数据', guide: '多次测量归纳普遍规律。', require: ['hook', 'spring', 'ruler'],
          wrongs: { 'lever-move-nut': { why: '实验过程中再移动平衡螺母, 相当于改变了杠杆自重的力矩, 数据失效。', fix: '平衡螺母只能在实验前调节, 实验中不能再动。', errKpIds: ['physics-12-1'] } } },
        { id: 's4', text: '记录动力 F₁、动力臂 L₁、阻力 F₂、阻力臂 L₂', guide: '力臂是支点到力的作用线的垂直距离, 不是支点到作用点的距离。', require: ['ruler'] },
        { id: 's5', text: '归纳: 动力×动力臂 = 阻力×阻力臂, 即 F₁L₁ = F₂L₂', guide: '省力杠杆 L₁ > L₂; 费力杠杆 L₁ < L₂。', require: [] },
      ],
      sim: {
        params: [
          { id: 'L1', label: '动力臂 L₁', min: 5, max: 25, step: 1, def: 10, unit: 'cm' },
          { id: 'F1', label: '动力 F₁', min: 0.5, max: 4, step: 0.5, def: 1, unit: 'N' },
          { id: 'L2', label: '阻力臂 L₂', min: 5, max: 25, step: 1, def: 20, unit: 'cm' },
        ],
        renderer: 'lever-balance',
        formula: 'F₁ × L₁ = F₂ × L₂',
      },
      dataCols: [
        { key: 'L1', label: '动力臂 L₁/cm' }, { key: 'F1', label: '动力 F₁/N' }, { key: 'L2', label: '阻力臂 L₂/cm' },
        { key: 'F2', label: '阻力 F₂/N', auto: true },
      ],
      report: {
        aim: '探究杠杆平衡时动力、动力臂、阻力、阻力臂之间的关系。',
        conclusion: '杠杆平衡条件: 动力×动力臂 = 阻力×阻力臂(F₁L₁ = F₂L₂)。',
        errorAnalysis: '未调平就实验; 实验中移动平衡螺母; 弹簧测力计未竖直拉导致力臂不是杠杆上的长度; 力臂概念混淆。',
      },
    },
    {
      id: 'lab-chem-05', subject: '化学', slug: 'chemistry',
      chapterName: '碳和碳的氧化物', kpIds: ['chemistry-6-3', 'chemistry-6-4', 'chemistry-17-4', 'chemistry-13-6'],
      title: '实验室制取二氧化碳并检验其性质',
      intro: '大理石与稀盐酸在锥形瓶中反应, 用向上排空气法收集 CO₂, 再用澄清石灰水与燃着木条检验。',
      examNote: '课标要求: 掌握固液不加热型制气装置的组装、气密性检查、向上排空气法收集与验满。',
      examForm: '深圳中考实验操作考核 · 现场 10 分',
      '3d': true,
      apparatus: [
        { id: 'flask', name: '锥形瓶' }, { id: 'funnel', name: '长颈漏斗' },
        { id: 'delivery', name: '带双孔塞的导管' }, { id: 'bottle', name: '集气瓶' },
        { id: 'limewater', name: '澄清石灰水' }, { id: 'hcl', name: '稀盐酸' },
        { id: 'limestone', name: '大理石' }, { id: 'match', name: '燃着木条' },
      ],
      steps: [
        { id: 's1', text: '连接装置, 检查气密性(用止水夹夹紧导管, 向长颈漏斗中注水, 形成稳定水柱则气密性良好)', guide: '「查」——先查气密性再加药品。', require: ['flask', 'funnel', 'delivery'],
          wrongs: { 'skip-check': { why: '不查气密性, 装置漏气就收集不到 CO₂, 实验失败。', fix: '连接装置后先检查气密性。', errKpIds: ['chemistry-13-6'] } } },
        { id: 's2', text: '向锥形瓶中加入大理石, 塞紧双孔塞, 使长颈漏斗下端插入液面以下形成液封', guide: '长颈漏斗下端必须插入液面下, 否则气体会从漏斗口逸出。', require: ['flask', 'limestone', 'funnel'],
          wrongs: { 'funnel-above': { why: '长颈漏斗下端在液面以上, 生成的气体会从漏斗口跑掉, 收集不到气体。', fix: '长颈漏斗下端必须插入液面以下形成液封。', errKpIds: ['chemistry-6-3'] } } },
        { id: 's3', text: '通过长颈漏斗加入稀盐酸, 观察锥形瓶中产生大量气泡', guide: '稀盐酸不能换成稀硫酸: 硫酸与大理石反应生成微溶的硫酸钙, 覆盖在固体表面使反应停止。', require: ['hcl', 'flask'],
          wrongs: { 'use-h2so4': { why: '用稀硫酸代替稀盐酸, 生成的硫酸钙微溶, 覆盖在大理石表面使反应很快停止。', fix: '实验室制 CO₂ 应选用稀盐酸。', errKpIds: ['chemistry-6-3'] } } },
        { id: 's4', text: '用向上排空气法收集二氧化碳(导管伸到集气瓶底部)', guide: 'CO₂ 密度比空气大且能溶于水, 故用向上排空气法而不用排水法。', require: ['delivery', 'bottle'],
          wrongs: { 'co2-collect-down': { why: '用向下排空气法收集, CO₂ 密度比空气大, 会沉在瓶底无法收集满。', fix: 'CO₂ 必须用向上排空气法收集, 导管伸到瓶底。', errKpIds: ['chemistry-6-3'] } } },
        { id: 's5', text: '把气体通入澄清石灰水, 观察石灰水变浑浊', guide: 'CO₂ + Ca(OH)₂ = CaCO₃↓ + H₂O, 这是检验 CO₂ 的方法。', require: ['limewater', 'delivery'],
          wrongs: { 'co2-limewater-first': { why: '不先收集气体就直接把导管插入石灰水, 无法证明收集到的气体是 CO₂。', fix: '先收集一瓶气体, 再通入澄清石灰水检验。', errKpIds: ['chemistry-6-4'] } } },
        { id: 's6', text: '用燃着的木条放在集气瓶口验满, 木条熄灭说明已收集满; 归纳 CO₂ 的性质', guide: '验满: 燃着木条放在瓶口(不能伸入瓶内); CO₂ 不燃烧也不支持燃烧。', require: ['match', 'bottle'] },
      ],
      sim: {
        params: [
          { id: 'hcl', label: '加入稀盐酸/份', min: 0, max: 5, step: 1, def: 0, unit: '份' },
          { id: 'co2', label: '通入 CO₂/份', min: 0, max: 5, step: 1, def: 0, unit: '份' },
          { id: 'flame', label: '燃着木条', min: 0, max: 2, step: 1, def: 0, unit: '(0未点 1检验 2验满)' },
        ],
        renderer: 'co2-make',
        formula: 'CaCO₃ + 2HCl = CaCl₂ + H₂O + CO₂↑; CO₂ + Ca(OH)₂ = CaCO₃↓ + H₂O',
      },
      dataCols: [
        { key: 'hcl', label: '稀盐酸/份' }, { key: 'co2', label: 'CO₂/份' },
        { key: 'rate', label: '气泡速率(个/s)', auto: true }, { key: 'turbid', label: '石灰水浑浊度/%', auto: true },
      ],
      report: {
        aim: '掌握二氧化碳的实验室制取装置、收集方法与检验方法。',
        conclusion: '固液不加热型装置; 向上排空气法收集; 使澄清石灰水变浑浊可检验 CO₂; 燃着木条熄灭可验满。',
        errorAnalysis: '未查气密性; 长颈漏斗未液封; 用稀硫酸代替稀盐酸; 用向下排空气法收集; 未验满就停止收集。',
      },
    },
    {
      id: 'lab-chem-06', subject: '化学', slug: 'chemistry',
      chapterName: '酸和碱', kpIds: ['chemistry-10-4', 'chemistry-10-1', 'chemistry-17-6', 'chemistry-10-7'],
      title: '探究酸碱中和反应(酚酞指示)',
      intro: '在氢氧化钠溶液中滴加酚酞, 再逐滴加入稀盐酸并搅拌, 由红色褪去判断恰好完全反应。',
      examNote: '课标要求: 会借助指示剂判断中和反应的终点, 能描述现象并书写方程式。',
      examForm: '深圳中考实验操作考核 · 现场 10 分',
      '3d': true,
      apparatus: [
        { id: 'beaker', name: '烧杯' }, { id: 'naoh', name: '氢氧化钠溶液' },
        { id: 'phenol', name: '酚酞试液' }, { id: 'hcl', name: '稀盐酸' },
        { id: 'dropper', name: '胶头滴管' }, { id: 'rod', name: '玻璃棒' },
      ],
      steps: [
        { id: 's1', text: '量取适量 NaOH 溶液倒入烧杯, 滴入 2~3 滴酚酞试液, 溶液变红', guide: '酚酞遇碱变红, 可指示溶液显碱性。', require: ['beaker', 'naoh', 'phenol'],
          wrongs: { 'phenol-acid': { why: '把酚酞滴入盐酸中, 溶液不变色, 无法判断反应终点。', fix: '应把酚酞滴入氢氧化钠溶液中, 变红后再逐滴加酸。', errKpIds: ['chemistry-10-1'] } } },
        { id: 's2', text: '用胶头滴管逐滴加入稀盐酸, 并用玻璃棒不断搅拌', guide: '逐滴加入、不断搅拌, 才能准确捕捉红色褪去的瞬间。', require: ['hcl', 'dropper', 'rod'],
          wrongs: { 'excess-hcl': { why: '一次倒入大量稀盐酸, 无法判断恰好中和的时刻, 盐酸过量。', fix: '必须逐滴加入并不断搅拌。', errKpIds: ['chemistry-10-4'] },
            'no-stir': { why: '不搅拌, 局部盐酸过量而其他区域仍是碱性, 红色褪去不均匀。', fix: '加酸的同时用玻璃棒不断搅拌。', errKpIds: ['chemistry-10-4'] } } },
        { id: 's3', text: '观察到红色恰好完全褪去, 说明 NaOH 与 HCl 恰好完全反应', guide: '红色褪去说明溶液不再显碱性; 此时溶质只有 NaCl。', require: ['beaker', 'rod'] },
        { id: 's4', text: '再滴入一滴 NaOH 溶液, 溶液又变红, 说明刚才盐酸没有大量过量', guide: '反滴一滴碱又变红, 说明终点判断准确。', require: ['naoh', 'phenol'] },
        { id: 's5', text: '归纳: NaOH + HCl = NaCl + H₂O, 中和反应放出热量', guide: '中和反应生成盐和水, 且放热。', require: [] },
      ],
      sim: {
        params: [
          { id: 'naoh', label: 'NaOH 溶液/份', min: 0, max: 6, step: 1, def: 3, unit: '份' },
          { id: 'hcl', label: '稀盐酸/份', min: 0, max: 6, step: 1, def: 0, unit: '份' },
          { id: 'phenol', label: '酚酞(1已加)', min: 0, max: 1, step: 1, def: 0, unit: '' },
          { id: 'stir', label: '搅拌(1是)', min: 0, max: 1, step: 1, def: 0, unit: '' },
        ],
        renderer: 'neutral',
        formula: 'NaOH + HCl = NaCl + H₂O(放热); 酚酞在碱性溶液中呈红色',
      },
      dataCols: [
        { key: 'naoh', label: 'NaOH/份' }, { key: 'hcl', label: 'HCl/份' },
        { key: 'left', label: '剩余 NaOH/份', auto: true }, { key: 'color', label: '溶液颜色', auto: true },
        { key: 'temp', label: '温度/℃', auto: true },
      ],
      report: {
        aim: '借助酚酞指示剂探究氢氧化钠与稀盐酸的中和反应。',
        conclusion: '中和反应生成盐和水并放热; 借助酚酞由红色恰好褪去可判断恰好完全反应。',
        errorAnalysis: '盐酸一次倒入过量; 不搅拌导致局部过量; 酚酞滴加过多影响观察; 温度计未校准。',
      },
    },
    {
      id: 'lab-chem-07', subject: '化学', slug: 'chemistry',
      chapterName: '金属活动性探究', kpIds: ['chemistry-8-2', 'chemistry-8-3', 'chemistry-17-7', 'chemistry-8-9'],
      title: '金属与酸、盐溶液反应的活动性探究',
      intro: '把铁丝、铜丝分别插入硫酸铜、硝酸银、硫酸亚铁溶液, 由置换反应能否发生排出活动性顺序。',
      examNote: '课标要求: 会设计对照实验验证金属活动性顺序, 正确描述现象与结论。',
      examForm: '中考实验探究题高频 · 现场操作',
      '3d': true,
      apparatus: [
        { id: 'rack', name: '试管架' }, { id: 'tube1', name: '试管(硫酸铜)' },
        { id: 'tube2', name: '试管(硝酸银)' }, { id: 'tube3', name: '试管(硫酸亚铁)' },
        { id: 'fe', name: '铁丝' }, { id: 'cu', name: '铜丝' },
        { id: 'cuso4', name: '硫酸铜溶液' }, { id: 'agno3', name: '硝酸银溶液' },
        { id: 'feso4', name: '硫酸亚铁溶液' },
      ],
      steps: [
        { id: 's1', text: '取三支试管, 分别加入适量硫酸铜、硝酸银、硫酸亚铁溶液, 编号后放在试管架上', guide: '试管要洁净, 溶液用量适中(约 1/4 管)。', require: ['rack', 'tube1', 'tube2', 'tube3', 'cuso4', 'agno3', 'feso4'] },
        { id: 's2', text: '把用砂纸打磨过的铁丝插入硫酸铜溶液, 观察现象', guide: '铁丝表面析出红色固体, 溶液由蓝色变浅绿色。', require: ['fe', 'tube1', 'cuso4'],
          wrongs: { 'metal-dirty': { why: '金属表面有氧化膜或油污, 反应不明显, 容易误判为「不反应」。', fix: '实验前用砂纸把金属表面打磨光亮。', errKpIds: ['chemistry-8-9'] } } },
        { id: 's3', text: '把打磨过的铜丝插入硝酸银溶液, 观察现象', guide: '铜丝表面析出银白色固体, 溶液逐渐变蓝。', require: ['cu', 'tube2', 'agno3'] },
        { id: 's4', text: '把铜丝插入硫酸亚铁溶液, 观察是否反应', guide: '铜不如铁活泼, 无明显现象。', require: ['cu', 'tube3', 'feso4'],
          wrongs: { 'tube-mix': { why: '把三种溶液倒入同一支试管, 离子互相干扰, 无法判断是哪一对金属发生置换。', fix: '每种组合单独用一支试管, 做对照实验。', errKpIds: ['chemistry-8-9'] } } },
        { id: 's5', text: '归纳活动性顺序: Fe > Cu > Ag, 活泼金属能把不活泼金属从其盐溶液中置换出来', guide: '「前置后」: 只有排在前面的金属才能把后面的金属置换出来。', require: [] },
      ],
      sim: {
        params: [
          { id: 'pair', label: '浸入组合', min: 1, max: 4, step: 1, def: 1, unit: '(1:Fe-硫酸铜 2:Cu-硝酸银 3:Cu-硫酸亚铁 4:Fe-硝酸银)' },
        ],
        renderer: 'metal-act2',
        formula: '置换反应发生条件: 前面的金属 + 后面金属的盐溶液 → 前面金属的盐 + 后面金属',
      },
      dataCols: [
        { key: 'pair', label: '组合' }, { key: 'result', label: '现象', auto: true },
      ],
      report: {
        aim: '通过金属与盐溶液的置换反应, 探究并验证金属活动性顺序。',
        conclusion: 'Fe > Cu > Ag; 活动性强的金属能把活动性弱的金属从其盐溶液中置换出来。',
        errorAnalysis: '金属未打磨; 溶液浓度过低; 现象描述把「生成红色固体」说成「溶液变红」。',
      },
    },
    {
      id: 'lab-chem-08', subject: '化学', slug: 'chemistry',
      chapterName: '酸和碱', kpIds: ['chemistry-10-3', 'chemistry-10-9', 'chemistry-6-4'],
      title: '探究氢氧化钠与二氧化碳的反应',
      intro: '向滴有酚酞的 NaOH 溶液中通入 CO₂, 再加稀盐酸检验是否生成碳酸钠, 证明反应发生。',
      examNote: '课标要求: 能用实验证明「无明显现象」的反应确实发生, 会检验 Na₂CO₃ 的生成。',
      examForm: '中考实验探究题高频 · 现场操作',
      '3d': true,
      apparatus: [
        { id: 'flask', name: '锥形瓶' }, { id: 'naoh', name: '氢氧化钠溶液' },
        { id: 'phenol', name: '酚酞试液' }, { id: 'co2', name: '二氧化碳' },
        { id: 'hcl', name: '稀盐酸' }, { id: 'delivery', name: '导管' },
      ],
      steps: [
        { id: 's1', text: '向锥形瓶中加入适量 NaOH 溶液, 滴入 2~3 滴酚酞, 溶液变红', guide: '先证明溶液显碱性, 作为对照。', require: ['flask', 'naoh', 'phenol'] },
        { id: 's2', text: '通过导管向溶液中通入二氧化碳, 观察无明显现象(红色不褪)', guide: 'Na₂CO₃ 水溶液也显碱性, 所以红色不会褪去。', require: ['co2', 'delivery', 'flask'],
          wrongs: { 'co2-no-check': { why: '只看到红色不褪就断定「没有发生反应」, 忽略了可用加酸检验 Na₂CO₃。', fix: '无明显现象的反应需要借助进一步实验(加酸、测压强等)证明。', errKpIds: ['chemistry-10-9'] } } },
        { id: 's3', text: '取少量反应后的溶液, 向其中滴加稀盐酸, 观察产生气泡', guide: 'Na₂CO₃ + 2HCl = 2NaCl + H₂O + CO₂↑, 有气泡说明生成了碳酸钠。', require: ['hcl', 'flask'],
          wrongs: { 'naoh-open': { why: '氢氧化钠溶液敞口久置, 已吸收空气中的 CO₂ 而变质, 实验结论不可靠。', fix: '氢氧化钠溶液必须密封保存, 实验时取用新配制的溶液。', errKpIds: ['chemistry-10-9'] } } },
        { id: 's4', text: '归纳: 2NaOH + CO₂ = Na₂CO₃ + H₂O, 该反应无明显现象, 需借助指示剂或加酸检验', guide: '这也是 NaOH 必须密封保存的原因。', require: [] },
      ],
      sim: {
        params: [
          { id: 'naoh', label: 'NaOH 溶液/份', min: 0, max: 5, step: 1, def: 3, unit: '份' },
          { id: 'co2', label: '通入 CO₂/份', min: 0, max: 5, step: 1, def: 0, unit: '份' },
          { id: 'hcl', label: '加稀盐酸/份', min: 0, max: 5, step: 1, def: 0, unit: '份' },
          { id: 'phenol', label: '酚酞(1已加)', min: 0, max: 1, step: 1, def: 0, unit: '' },
        ],
        renderer: 'naoh-co2',
        formula: '2NaOH + CO₂ = Na₂CO₃ + H₂O; Na₂CO₃ + 2HCl = 2NaCl + H₂O + CO₂↑',
      },
      dataCols: [
        { key: 'naoh', label: 'NaOH/份' }, { key: 'co2', label: 'CO₂/份' }, { key: 'hcl', label: 'HCl/份' },
        { key: 'na2co3', label: '生成 Na₂CO₃/份', auto: true },
      ],
      report: {
        aim: '探究氢氧化钠与二氧化碳的反应, 学会用实验证明无明显现象的反应。',
        conclusion: '2NaOH + CO₂ = Na₂CO₃ + H₂O; 反应无明显现象, 可通过加稀盐酸产生气泡检验生成了 Na₂CO₃。',
        errorAnalysis: 'NaOH 变质未另取新液; 通气时间不足; 加盐酸过快看不到气泡; 未做对照实验。',
      },
    },
    {
      id: 'lab-chem-09', subject: '化学', slug: 'chemistry',
      chapterName: '质量守恒定律', kpIds: ['chemistry-5-1', 'chemistry-5-6', 'chemistry-5-2'],
      title: '探究质量守恒定律',
      intro: '在密闭锥形瓶中引燃白磷, 反应前后用托盘天平称量, 验证参加反应的各物质质量总和等于生成物质量总和。',
      examNote: '课标要求: 会设计密闭体系验证质量守恒定律, 能分析敞口体系质量变化的原因。',
      examForm: '中考实验探究题高频 · 现场操作',
      '3d': true,
      apparatus: [
        { id: 'balance', name: '托盘天平' }, { id: 'flask', name: '锥形瓶' },
        { id: 'phosphorus', name: '白磷' }, { id: 'delivery', name: '带导管的单孔塞' },
        { id: 'lamp', name: '酒精灯' },
      ],
      steps: [
        { id: 's1', text: '在锥形瓶中放少量白磷, 塞紧带导管的单孔塞(导管口套上气球密封), 放在天平上称量质量 m₁', guide: '必须在密闭体系中进行, 防止气体逸出或空气进入。', require: ['balance', 'flask', 'phosphorus', 'delivery'],
          wrongs: { 'balance-open': { why: '反应容器敞口放在天平上, 气体逸出或空气进入, 反应前后质量不相等。', fix: '必须在密闭容器中进行实验。', errKpIds: ['chemistry-5-6'] } } },
        { id: 's2', text: '用酒精灯加热锥形瓶, 使白磷燃烧, 观察产生大量白烟', guide: '白磷燃烧生成五氧化二磷白色固体。', require: ['lamp', 'flask'],
          wrongs: { 'phosphorus-too-much': { why: '白磷取用过多, 燃烧放热使瓶内压强急剧增大, 可能冲开瓶塞。', fix: '白磷取少量即可, 并确保装置密闭。', errKpIds: ['chemistry-5-6'] } } },
        { id: 's3', text: '冷却至室温后, 再次把装置放在天平上称量质量 m₂, 比较 m₁ 与 m₂', guide: '必须冷却后再称量, 否则气球膨胀影响称量。', require: ['balance', 'flask'] },
        { id: 's4', text: '归纳: m₁ = m₂, 参加反应的各物质质量总和等于反应后生成的各物质质量总和', guide: '质量守恒定律的微观本质: 原子的种类、数目、质量都不变。', require: [] },
      ],
      sim: {
        params: [
          { id: 'phosphorus', label: '白磷用量/份', min: 0, max: 5, step: 1, def: 2, unit: '份' },
          { id: 'o2', label: '瓶内氧气/份', min: 0, max: 5, step: 1, def: 2, unit: '份' },
          { id: 'heat', label: '加热(2点燃)', min: 0, max: 2, step: 1, def: 0, unit: '档' },
        ],
        renderer: 'mass-conservation',
        formula: '4P + 5O₂ --点燃--> 2P₂O₅; 反应前后总质量不变',
      },
      dataCols: [
        { key: 'phosphorus', label: '白磷/份' }, { key: 'o2', label: 'O₂/份' },
        { key: 'before', label: '反应前质量/g', auto: true }, { key: 'after', label: '反应后质量/g', auto: true },
      ],
      report: {
        aim: '通过密闭体系中白磷燃烧前后质量的测定, 验证质量守恒定律。',
        conclusion: '反应前后总质量相等: 参加反应的各物质质量总和等于反应后生成的各物质质量总和。',
        errorAnalysis: '装置漏气; 未冷却就称量; 白磷量过多; 天平未调平。',
      },
    },
    {
      id: 'lab-bio-04', subject: '生物', slug: 'biology',
      chapterName: '细菌和真菌', kpIds: ['biology-8-1', 'biology-8-8', 'biology-11-3', 'biology-2-9'],
      title: '观察酵母菌和霉菌',
      intro: '制作酵母菌临时装片, 用显微镜观察其出芽生殖; 观察培养皿中霉菌的菌落形态与颜色。',
      examNote: '课标要求: 会制作临时装片并用显微镜观察酵母菌, 能描述细菌真菌菌落特征。',
      examForm: '深圳中考实验操作考核 · 现场 10 分',
      '3d': true,
      apparatus: [
        { id: 'microscope', name: '显微镜' }, { id: 'slide', name: '载玻片' },
        { id: 'cover', name: '盖玻片' }, { id: 'dropper', name: '胶头滴管' },
        { id: 'iodine', name: '碘液' }, { id: 'dish', name: '培养皿(霉菌)' },
      ],
      steps: [
        { id: 's1', text: '用滴管取一滴酵母菌培养液滴在载玻片中央, 盖上盖玻片', guide: '「擦—滴—盖—染」: 盖玻片一侧先接触液滴再缓慢放平。', require: ['slide', 'cover', 'dropper'],
          wrongs: { 'drop-cover': { why: '盖玻片水平直接按下, 液滴中气泡被压入装片, 视野中出现圆形黑边气泡。', fix: '盖玻片一侧先接触液滴, 呈 45° 缓慢放下。', errKpIds: ['biology-2-9'] } } },
        { id: 's2', text: '把装片放在低倍镜下观察, 找到酵母菌的物像', guide: '先低倍镜找像, 再换高倍镜。', require: ['microscope', 'slide'],
          wrongs: { 'objective-first': { why: '直接用高倍镜找物像, 视野小、亮度低, 很难找到物像。', fix: '必须先在低倍镜下找到物像并移到视野中央, 再换高倍镜。', errKpIds: ['biology-11-3'] } } },
        { id: 's3', text: '换用高倍镜观察酵母菌的形态与出芽生殖', guide: '高倍镜下只能用细准焦螺旋。', require: ['microscope'],
          wrongs: { 'coarse-high': { why: '高倍镜下使用粗准焦螺旋, 镜筒下降幅度大, 会压碎盖玻片。', fix: '高倍镜下只能使用细准焦螺旋。', errKpIds: ['biology-11-3'] } } },
        { id: 's4', text: '在盖玻片一侧滴加碘液, 另一侧用吸水纸引流染色, 观察细胞核与淀粉粒', guide: '碘液染色后细胞核更清晰。', require: ['iodine', 'slide'] },
        { id: 's5', text: '观察培养皿中的霉菌菌落, 记录其颜色、形态与大小', guide: '霉菌菌落较大, 常呈绒毛状、絮状, 有不同颜色。', require: ['dish'] },
      ],
      sim: {
        params: [
          { id: 'objective', label: '物镜倍数', min: 0, max: 2, step: 1, def: 0, unit: '(0:10× 1:40× 2:100×)' },
        ],
        renderer: 'microscope-yeast',
        formula: '总放大倍数 = 物镜 × 目镜(10×); 倍数越高视野越小越暗',
      },
      dataCols: [
        { key: 'objective', label: '物镜' }, { key: 'total', label: '总放大倍数/×', auto: true },
        { key: 'cells', label: '视野可见细胞约/个', auto: true },
      ],
      report: {
        aim: '制作酵母菌临时装片并用显微镜观察; 观察霉菌菌落特征。',
        conclusion: '酵母菌是单细胞真菌, 能进行出芽生殖; 霉菌菌落呈绒毛状/絮状, 颜色多样; 放大倍数越高视野越小、越暗。',
        errorAnalysis: '盖玻片产生气泡; 直接用高倍镜找像; 高倍镜用粗准焦螺旋; 染色不均匀。',
      },
    },
  ],

  // ---------- Canvas 2D 参数化渲染器(实时重绘, 无固定动画) ----------
  renderers: {
    /** 电功率: 电路+灯泡亮度+双表读数 */
    'bulb-power': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var U = p.U || 0, R = 10, I = U / R, P = U * I
      // 电路框
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.strokeRect(20, 50, W - 40, H - 110)
      // 电池符号(左侧)
      ctx.beginPath(); ctx.moveTo(20, H / 2 - 24); ctx.lineTo(20, H / 2 + 24)
      ctx.moveTo(14, H / 2 - 14); ctx.lineTo(14, H / 2 + 14); ctx.stroke()
      // 灯泡(顶部中央): 亮度随 P 变化
      var bx = W / 2, by = 50
      var bright = Math.min(1, P / 0.8)
      var glow = ctx.createRadialGradient(bx, by, 4, bx, by, 34 + 26 * bright)
      glow.addColorStop(0, 'rgba(250,204,21,' + (0.15 + 0.85 * bright) + ')')
      glow.addColorStop(1, 'rgba(250,204,21,0)')
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(bx, by, 60, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.arc(bx, by, 14, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(bx - 14, by); ctx.lineTo(bx - 8, by); ctx.moveTo(bx + 8, by); ctx.lineTo(bx + 14, by)
      ctx.moveTo(bx - 6, by + 6); ctx.quadraticCurveTo(bx, by - 10, bx + 6, by + 6); ctx.stroke()
      // 电表读数(文字)
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('电压表 U = ' + U.toFixed(1) + ' V', 34, H - 66)
      ctx.fillText('电流表 I = ' + I.toFixed(2) + ' A', 34, H - 46)
      ctx.fillStyle = '#c22920'; ctx.font = 'bold 14px sans-serif'
      ctx.fillText('实际功率 P = ' + P.toFixed(2) + ' W' + (Math.abs(U - 2.5) < 0.05 ? '(额定)' : ''), 34, H - 22)
    },
    /** 滑轮组: 定/动滑轮+绳+钩码 */
    'pulley-eff': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var G = p.G || 1.5, G0 = 0.5, n = 3
      var F = (G + G0) / n, eta = (G / (G + G0)) * 100
      // 铁架横梁
      ctx.strokeStyle = '#666'; ctx.lineWidth = 4
      ctx.beginPath(); ctx.moveTo(20, 20); ctx.lineTo(W - 20, 20); ctx.stroke()
      // 定滑轮(上)、动滑轮(下)
      function pulley(x, y) { ctx.strokeStyle = '#333'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fillStyle = '#333'; ctx.fill() }
      pulley(W / 2, 44); pulley(W / 2, 120)
      // 三段绳
      ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.6
      ctx.beginPath(); ctx.moveTo(W / 2 - 16, 44); ctx.lineTo(W / 2 - 16, 120 - 16); ctx.moveTo(W / 2 + 16, 44); ctx.lineTo(W / 2 + 16, 104); ctx.moveTo(W / 2, 44 + 16); ctx.lineTo(W / 2, 120 - 16); ctx.stroke()
      // 钩码(数量 ∝ G)
      var hooks = Math.round(G / 0.5)
      ctx.strokeStyle = '#333'; ctx.lineWidth = 1.4
      for (var i = 0; i < hooks; i++) { ctx.strokeRect(W / 2 - 14, 140 + i * 14, 28, 12) }
      // 拉力标注
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('物重 G = ' + G.toFixed(1) + ' N(钩码 ' + hooks + ' 个)', 30, H - 64)
      ctx.fillText('绳端拉力 F = (G+G0)/3 = ' + F.toFixed(2) + ' N', 30, H - 44)
      ctx.fillStyle = '#0f766e'; ctx.font = 'bold 14px sans-serif'
      ctx.fillText('机械效率 η = ' + eta.toFixed(1) + '%', 30, H - 20)
    },
    /** 浮力: 烧杯+物块+测力计 */
    'buoyancy': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var rho = p.rho || 1.0, dip = (p.Vdip || 0) / 100
      var G = 1.2, Vobj = 100 // cm3
      var Vpai = Vobj * dip
      var Fb = rho * 9.8 * (Vpai / 1000) * 1000 / 1000 // N: ρ(g/cm3)·g·V(L)=ρ*9.8*Vpai/1000
      Fb = rho * 9.8 * (Vpai / 1000)
      var Fshow = Math.max(0, G - Fb)
      // 烧杯
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(W / 2 - 70, H - 90); ctx.lineTo(W / 2 - 70, 60); ctx.lineTo(W / 2 + 70, 60); ctx.lineTo(W / 2 + 70, H - 90); ctx.stroke()
      // 液体
      ctx.fillStyle = rho > 1.05 ? 'rgba(180,200,80,0.5)' : 'rgba(120,170,230,0.45)'
      ctx.fillRect(W / 2 - 68, 64, 136, H - 156)
      // 物块(浸入深度 dip)
      var bw = 52, bh = 52, top = 90
      ctx.fillStyle = '#d97706'
      ctx.fillRect(W / 2 - bw / 2, top + bh * (1 - 1), 0, 0)
      var byTop = top - 0
      ctx.fillStyle = '#d97706'
      ctx.fillRect(W / 2 - bw / 2, top, bw, bh)
      // 浸入部分覆盖液体色
      var wet = bh * dip
      ctx.fillStyle = 'rgba(60,110,190,0.55)'
      if (rho > 1.05) ctx.fillStyle = 'rgba(140,160,60,0.55)'
      ctx.fillRect(W / 2 - bw / 2, top + bh - wet, bw, wet)
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.strokeRect(W / 2 - bw / 2, top, bw, bh)
      // 测力计读数
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('液体密度 ρ = ' + rho.toFixed(1) + ' g/cm³ ' + (rho > 1.05 ? '(盐水)' : '(清水)'), 24, H - 66)
      ctx.fillText('浸入 V排 = ' + Vpai.toFixed(0) + ' cm³', 24, H - 46)
      ctx.fillText('浮力 F浮 = ' + Fb.toFixed(2) + ' N', 24, H - 26)
      ctx.fillStyle = '#c22920'; ctx.font = 'bold 14px sans-serif'
      ctx.fillText('测力计示数 = ' + Fshow.toFixed(2) + ' N', 24, H - 6)
    },
    /** 欧姆定律: 电路+双表 */
    'i-v-r': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var U = p.U || 3, R = p.R || 10, I = U / R
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.strokeRect(20, 50, W - 40, H - 110)
      // 电池
      ctx.beginPath(); ctx.moveTo(20, H / 2 - 24); ctx.lineTo(20, H / 2 + 24); ctx.moveTo(14, H / 2 - 14); ctx.lineTo(14, H / 2 + 14); ctx.stroke()
      // 定值电阻(顶部)
      var rx = W / 2 - 34, ry = 34
      ctx.beginPath(); ctx.moveTo(rx, 50); ctx.lineTo(rx, ry); ctx.lineTo(rx + 20, ry); ctx.lineTo(rx + 22, ry - 8); ctx.lineTo(rx + 30, ry + 8); ctx.lineTo(rx + 38, ry - 8); ctx.lineTo(rx + 46, ry + 8); ctx.lineTo(rx + 48, ry); ctx.lineTo(rx + 68, ry); ctx.lineTo(rx + 68, 50); ctx.stroke()
      ctx.fillStyle = '#333'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'
      ctx.fillText('R = ' + R + ' Ω', W / 2, 26)
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('电阻两端电压 U = ' + U.toFixed(1) + ' V', 30, H - 64)
      ctx.fillText('电流表读数 I = ' + I.toFixed(2) + ' A', 30, H - 44)
      ctx.fillStyle = '#0f766e'; ctx.font = 'bold 14px sans-serif'
      ctx.fillText('验证: I = U/R = ' + U + '/' + R + ' = ' + I.toFixed(2) + ' A', 30, H - 20)
    },
    /** 密度: 天平+量筒 */
    'density': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var m = p.m || 40, V = p.V || 16, rho = m / V
      // 天平(左)
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      var lx = 90, ly = H - 60
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 110, ly); ctx.moveTo(lx + 55, ly); ctx.lineTo(lx + 55, ly - 44); ctx.moveTo(lx + 8, ly - 44); ctx.lineTo(lx + 102, ly - 44)
      ctx.moveTo(lx + 8, ly - 44); ctx.lineTo(lx + 8, ly - 56); ctx.moveTo(lx + 102, ly - 44); ctx.lineTo(lx + 102, ly - 56); ctx.stroke()
      // 石块(左盘)
      ctx.fillStyle = '#78716c'; ctx.beginPath()
      ctx.moveTo(lx + 22, ly - 56); ctx.lineTo(lx + 40, ly - 66); ctx.lineTo(lx + 56, ly - 58); ctx.lineTo(lx + 48, ly - 46); ctx.lineTo(lx + 30, ly - 48); ctx.closePath(); ctx.fill()
      // 砝码(右盘)
      ctx.fillStyle = '#444'
      ctx.fillRect(lx + 88, ly - 56, 18, 10)
      ctx.fillRect(lx + 92, ly - 66, 10, 10)
      // 量筒(右)
      var qx = W - 100, qy = 70
      ctx.strokeStyle = '#333'; ctx.strokeRect(qx, qy, 56, H - qy - 80)
      ctx.fillStyle = 'rgba(120,170,230,0.5)'
      var fillH = (H - qy - 80) * Math.min(1, V / 40 + 0.2)
      ctx.fillRect(qx + 2, H - 80 - fillH, 52, fillH)
      // 刻度
      ctx.fillStyle = '#333'; ctx.font = '10px sans-serif'
      for (var v = 10; v <= 40; v += 10) { ctx.fillRect(qx - 8, H - 80 - (H - qy - 80) * (v / 40), 8, 1) }
      ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('质量 m = ' + m.toFixed(0) + ' g', 24, 40)
      ctx.fillText('体积 V = ' + V.toFixed(0) + ' cm³', W - 190, 40)
      ctx.fillStyle = '#c22920'; ctx.font = 'bold 15px sans-serif'
      ctx.fillText('密度 ρ = m/V = ' + rho.toFixed(2) + ' g/cm³', 24, 24)
    },
    /** 氧气制取: 装置+气泡 */
    'o2-make': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var heat = p.heat || 0, mass = p.mass || 2
      var rate = heat * mass * 1.6
      // 试管(略向下倾斜)
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.save(); ctx.translate(120, 90); ctx.rotate(0.22)
      ctx.strokeRect(0, 0, 120, 34)
      ctx.fillStyle = '#7c3aed'
      ctx.fillRect(14, 10, 44 + Math.min(20, mass * 5), 18)
      ctx.restore()
      // 酒精灯火焰(加热>0 时)
      ctx.beginPath(); ctx.moveTo(160, 190); ctx.lineTo(172, 190); ctx.lineTo(166, 202); ctx.closePath()
      if (heat > 0) { ctx.fillStyle = ['#666', '#f59e0b', '#ef4444', '#f97316'][Math.min(3, heat)] } else ctx.fillStyle = '#666'
      ctx.fill()
      ctx.strokeRect(148, 202, 36, 26)
      // 导管到水槽
      ctx.beginPath(); ctx.moveTo(238, 110); ctx.lineTo(300, 110); ctx.lineTo(300, 200); ctx.lineTo(360, 200); ctx.stroke()
      // 水槽+集气瓶
      ctx.strokeStyle = '#333'
      ctx.strokeRect(320, 180, 130, 70); ctx.fillStyle = 'rgba(120,170,230,0.4)'; ctx.fillRect(322, 182, 126, 66)
      ctx.strokeRect(360, 150, 44, 62); ctx.fillStyle = 'rgba(120,170,230,0.55)'; ctx.fillRect(362, 168, 40, 44)
      // 气泡(数量 ∝ rate)
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#666'
      var n = Math.min(10, Math.round(rate))
      for (var i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(344 + (i % 5) * 12, 236 - Math.floor(i / 5) * 14, 4, 0, Math.PI * 2); ctx.stroke() }
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('加热档位: ' + heat + '(0未加热/1低/2中/3高) · 药品 ' + mass.toFixed(0) + ' g', 24, H - 40)
      ctx.fillStyle = heat > 0 ? '#c22920' : '#666'
      ctx.fillText(heat > 0 ? '气泡速率 ≈ ' + rate.toFixed(1) + ' 个/s' + (heat >= 2 && rate > 3 ? '(连续均匀, 可以收集)' : '(稀疏, 暂不收集)') : '未加热: 无气泡', 24, H - 18)
    },
    /** 过滤: 漏斗+滤纸+滤液澄清度 */
    'salt-purify': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var settle = p.settle || 20, refilter = p.refilter || 2
      var clarity = Math.min(100, Math.round(40 * refilter + settle * 0.5))
      // 漏斗
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(W / 2 - 66, 60); ctx.lineTo(W / 2 - 12, 150); ctx.lineTo(W / 2 + 12, 150); ctx.lineTo(W / 2 + 66, 60); ctx.stroke()
      // 滤纸(锥形)
      ctx.fillStyle = 'rgba(245,240,220,0.9)'
      ctx.beginPath(); ctx.moveTo(W / 2 - 58, 64); ctx.lineTo(W / 2, 142); ctx.lineTo(W / 2 + 58, 64); ctx.closePath(); ctx.fill(); ctx.stroke()
      // 滤液(烧杯): 浑浊度 ∝ (100-clarity)
      ctx.strokeRect(W / 2 - 50, 168, 100, H - 220)
      var turb = (100 - clarity) / 100
      ctx.fillStyle = 'rgba(' + Math.round(150 + 40 * turb) + ',' + Math.round(200 - 80 * turb) + ',' + Math.round(235 - 150 * turb) + ',0.7)'
      ctx.fillRect(W / 2 - 48, 172, 96, H - 226)
      // 文字
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('静置 ' + settle.toFixed(0) + ' s · 过滤 ' + refilter.toFixed(0) + ' 遍', 24, 40)
      ctx.fillStyle = clarity >= 90 ? '#0f766e' : '#af6005'
      ctx.font = 'bold 14px sans-serif'
      ctx.fillText('滤液澄清度: ' + clarity + '%' + (clarity >= 90 ? '(澄清, 可蒸发)' : '(仍浑浊, 需再过滤)'), 24, 62)
    },
    /** 溶液配制: 天平+量筒+烧杯 */
    'solution': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var m = p.m || 6, V = p.V || 94
      var pct = (m / (m + V)) * 100
      // 烧杯(中)
      var bx = W / 2 - 55, by = 80
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.strokeRect(bx, by, 110, H - by - 90)
      var liquidH = (H - by - 90) * Math.min(1, V / 100)
      ctx.fillStyle = 'rgba(160,200,240,0.55)'
      ctx.fillRect(bx + 2, H - 90 - liquidH, 106, liquidH)
      // NaCl 颗粒
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#999'
      for (var i = 0; i < Math.min(12, m); i++) { ctx.beginPath(); ctx.arc(bx + 14 + (i % 6) * 16, H - 96 - Math.floor(i / 6) * 10, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke() }
      // 数据
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('NaCl ' + m.toFixed(1) + ' g + 水 ' + V.toFixed(0) + ' mL', 24, 40)
      ctx.fillStyle = Math.abs(pct - 6) < 0.3 ? '#0f766e' : '#af6005'
      ctx.font = 'bold 15px sans-serif'
      ctx.fillText('质量分数 = ' + m + '/(' + m + '+' + V + ') = ' + pct.toFixed(2) + '%' + (Math.abs(pct - 6) < 0.3 ? '(达标 6%)' : '(偏离目标 6%)'), 24, 64)
    },
    /** 金属活动性: 试管+现象 */
    'metal-act': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var pair = p.pair || 1
      var combos = [
        { name: '铁丝 → 硫酸铜溶液', react: true, desc: '铁丝表面析出红色固体, 溶液由蓝色变浅绿', metal: 'Fe', coat: '#94a3b8', salt: 'rgba(59,130,246,0.5)', coat2: '#dc2626' },
        { name: '铜丝 → 硝酸银溶液', react: true, desc: '铜丝表面析出银白色固体', metal: 'Cu', coat: '#d97706', salt: 'rgba(200,200,220,0.6)', coat2: '#e5e7eb' },
        { name: '铜丝 → 硫酸亚铁溶液', react: false, desc: '无明显现象(铜不如铁活泼)', metal: 'Cu', coat: '#d97706', salt: 'rgba(140,190,140,0.4)', coat2: null },
        { name: '铁丝 → 硝酸银溶液', react: true, desc: '铁丝表面析出银白色固体(反应更剧烈)', metal: 'Fe', coat: '#94a3b8', salt: 'rgba(200,200,220,0.6)', coat2: '#e5e7eb' },
      ]
      var c = combos[Math.min(3, Math.max(0, pair - 1))]
      // 试管
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      var tx = W / 2 - 40
      ctx.beginPath(); ctx.moveTo(tx, 60); ctx.lineTo(tx, H - 120); ctx.quadraticCurveTo(tx + 40, H - 60, tx + 80, H - 120); ctx.lineTo(tx + 80, 60); ctx.stroke()
      // 溶液
      ctx.fillStyle = c.salt
      ctx.fillRect(tx + 4, 120, 72, H - 250)
      // 金属丝 + 析出物
      ctx.strokeStyle = c.coat; ctx.lineWidth = 5
      ctx.beginPath(); ctx.moveTo(tx + 40, 60); ctx.lineTo(tx + 40, H - 170); ctx.stroke()
      if (c.react && c.coat2) {
        ctx.fillStyle = c.coat2
        for (var i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(tx + 40 + (i % 3 - 1) * 9, 180 + i * 16, 3.5, 0, Math.PI * 2); ctx.fill() }
      }
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText(c.name, 24, 36)
      ctx.fillStyle = c.react ? '#c22920' : '#666'
      ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText('现象: ' + c.desc, 24, 58)
      if (c.react) ctx.fillText('结论: 活动性 ' + (pair === 1 ? 'Fe > Cu' : pair === 2 ? 'Cu > Ag' : 'Fe > Ag') + ', 发生置换', 24, 80)
    },
    /** 显微镜视野: 细胞随倍数放大 */
    'microscope': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var obj = [10, 40, 100][(p.objective || 0)] || 10
      var total = obj * 10
      var bright = Math.max(0.25, 1 - (obj - 10) / 130)
      // 圆形视野
      ctx.save()
      ctx.beginPath(); ctx.arc(W / 2, H / 2 - 20, Math.min(W, H) / 2 - 30, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(250,240,210,' + bright + ')'; ctx.fill(); ctx.clip()
      // 细胞(砖块状洋葱表皮): 大小 ∝ 倍数, 数量 ∝ 1/倍数²
      var cell = 14 * (obj / 10)
      for (var gx = 0; gx < 12; gx++) {
        for (var gy = 0; gy < 9; gy++) {
          var x = W / 2 - 30 - 6 * cell + gx * cell + (gy % 2) * cell / 2
          var y = H / 2 - 20 - 4 * cell + gy * cell * 0.62
          if (x > 20 && x < W - 20 && y > 20 && y < H - 60) {
            ctx.strokeStyle = '#92765a'; ctx.lineWidth = 1.4
            ctx.strokeRect(x, y, cell - 2, cell * 0.62)
            if (cell > 30) { ctx.fillStyle = '#7c4a2d'; ctx.beginPath(); ctx.arc(x + cell / 2, y + cell * 0.3, 2.5, 0, Math.PI * 2); ctx.fill() }
          }
        }
      }
      ctx.restore()
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('物镜 ' + obj + '× · 目镜 10× → 总放大 ' + total + ' 倍', 24, H - 40)
      ctx.fillStyle = bright < 0.5 ? '#af6005' : '#0f766e'
      ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText('视野亮度 ' + Math.round(bright * 100) + '%' + (bright < 0.5 ? '(高倍镜需调大光圈/反光镜)' : ''), 24, H - 18)
    },
    /** 种子萌发: 培养皿+萌发率 */
    'seed-germ': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var water = p.water || 1, temp = p.temp || 25
      var ok = water === 1 && temp >= 15 && temp <= 35
      var germ = ok ? Math.round(92 - Math.abs(25 - temp) * 1.8) : 0
      // 培养皿
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.ellipse(W / 2, H / 2 - 20, 150, 66, 0, 0, Math.PI * 2); ctx.stroke()
      // 基质(水)
      if (water > 0) { ctx.fillStyle = water === 2 ? 'rgba(59,130,246,0.55)' : 'rgba(160,200,240,0.5)'; ctx.beginPath(); ctx.ellipse(W / 2, H / 2 - 20, 142, 58, 0, 0, Math.PI * 2); ctx.fill() }
      // 种子 10 粒: 萌发的画芽
      var sprout = Math.round(germ / 10)
      for (var i = 0; i < 10; i++) {
        var ang = i * Math.PI * 0.6
        var sx = W / 2 - 60 + (i % 5) * 30, sy = H / 2 - 34 + Math.floor(i / 5) * 26
        ctx.fillStyle = '#a3a380'
        ctx.beginPath(); ctx.ellipse(sx, sy, 7, 5, 0, 0, Math.PI * 2); ctx.fill()
        if (i < sprout) {
          ctx.strokeStyle = '#16a34a'; ctx.lineWidth = 2
          ctx.beginPath(); ctx.moveTo(sx + 4, sy - 2); ctx.quadraticCurveTo(sx + 10, sy - 10, sx + 6, sy - 16); ctx.stroke()
        }
      }
      // 环境标签
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      var wl = ['干燥无水', '适量水', '水淹没(缺氧)'][water] || '?'
      ctx.fillText('水分: ' + wl + ' · 温度: ' + temp + ' ℃', 24, 36)
      ctx.fillStyle = germ > 50 ? '#0f766e' : '#af6005'
      ctx.font = 'bold 15px sans-serif'
      ctx.fillText('萌发率: ' + germ + '%' + (germ > 50 ? '(大量萌发)' : water === 2 ? '(缺氧不萌发)' : temp < 15 || temp > 35 ? '(温度不适宜)' : water === 0 ? '(缺水不萌发)' : ''), 24, 60)
    },
    /** 光合淀粉: 叶片两半显色 */
    'photosynth': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var light = p.light || 0
      var starch = Math.min(100, light * 14)
      // 叶片(遮半)
      ctx.save(); ctx.translate(W / 2, H / 2 - 30)
      ctx.beginPath(); ctx.moveTo(0, -34); ctx.quadraticCurveTo(78, -22, 86, 0); ctx.quadraticCurveTo(78, 22, 0, 34); ctx.quadraticCurveTo(-78, 22, -86, 0); ctx.quadraticCurveTo(-78, -22, 0, -34); ctx.closePath()
      ctx.fillStyle = '#84cc16'; ctx.fill(); ctx.clip()
      // 右半见光 → 蓝色深度 ∝ starch
      ctx.fillStyle = 'rgba(37,99,235,' + (starch / 160) + ')'
      ctx.fillRect(0, -40, 96, 80)
      ctx.restore()
      ctx.strokeStyle = '#3f6212'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(W / 2, H / 2 - 64); ctx.quadraticCurveTo(78, -22 + H / 2 - 30, 86 + W / 2, H / 2 - 30); ctx.quadraticCurveTo(78 + W / 2, H / 2 - 8, W / 2, H / 2 + 4); ctx.quadraticCurveTo(-78 + W / 2, H / 2 - 8, -86 + W / 2, H / 2 - 30); ctx.quadraticCurveTo(-78 + W / 2, H / 2 - 52, W / 2, H / 2 - 64); ctx.stroke()
      // 标注
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('光照 ' + light.toFixed(0) + ' h(左侧为遮光对照)', 24, 40)
      ctx.fillStyle = starch > 8 ? '#1d4ed8' : '#666'
      ctx.font = 'bold 14px sans-serif'
      ctx.fillText('见光部分遇碘' + (starch > 8 ? '变蓝(含淀粉 ' + starch + '%)' : '不变蓝(淀粉不足)') + ' · 遮光部分不变蓝', 24, 64)
    },

    // ================= 3D 实验台配套 2D 降级渲染器 =================
    /** 串联电路: 两个电阻 + 双表读数 */
    'series-circuit': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var I = p.U / (p.R1 + p.R2), U1 = I * p.R1, U2 = I * p.R2
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.strokeRect(30, 44, W - 60, H - 120)
      ctx.beginPath(); ctx.moveTo(30, H / 2 - 20); ctx.lineTo(30, H / 2 + 20)
      ctx.moveTo(24, H / 2 - 12); ctx.lineTo(24, H / 2 + 12); ctx.stroke()
      // 两个电阻(矩形)串在顶部
      function res(x, w, label) {
        ctx.beginPath(); ctx.moveTo(x, 44); ctx.lineTo(x, 22); ctx.lineTo(x + w, 22); ctx.lineTo(x + w, 44); ctx.stroke()
        ctx.fillStyle = '#333'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'
        ctx.fillText(label, x + w / 2, 14)
      }
      res(W / 2 - 100, 70, 'R₁=' + p.R1 + 'Ω')
      res(W / 2 + 30, 70, 'R₂=' + p.R2 + 'Ω')
      // 电表
      ctx.beginPath(); ctx.arc(W / 2 - 20, 78, 13, 0, Math.PI * 2); ctx.stroke()
      ctx.beginPath(); ctx.arc(W / 2 + 50, 78, 13, 0, Math.PI * 2); ctx.stroke()
      ctx.fillStyle = '#333'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'
      ctx.fillText('A', W / 2 - 20, 82); ctx.fillText('V', W / 2 + 50, 82)
      // 读数
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('I = U/(R₁+R₂) = ' + p.U + '/' + (p.R1 + p.R2) + ' = ' + I.toFixed(3) + ' A', 30, H - 66)
      ctx.fillText('U₁ = I·R₁ = ' + U1.toFixed(2) + ' V', 30, H - 46)
      ctx.fillText('U₂ = I·R₂ = ' + U2.toFixed(2) + ' V', 30, H - 26)
      ctx.fillStyle = '#c22920'; ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText('验证: U₁ + U₂ = ' + (U1 + U2).toFixed(2) + ' V ≈ U = ' + p.U + ' V', 30, H - 6)
    },
    /** 并联电路 */
    'parallel-circuit': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var I1 = p.U / p.R1, I2 = p.U / p.R2, I = I1 + I2
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.strokeRect(30, 44, W - 60, H - 120)
      ctx.beginPath(); ctx.moveTo(30, H / 2 - 20); ctx.lineTo(30, H / 2 + 20)
      ctx.moveTo(24, H / 2 - 12); ctx.lineTo(24, H / 2 + 12); ctx.stroke()
      // 两条并联支路
      function branch(y, w, label) {
        ctx.beginPath(); ctx.moveTo(W / 2 - 110, y); ctx.lineTo(W / 2 - 110, y)
        ctx.moveTo(W / 2 - 110, y); ctx.lineTo(W / 2 - 20, y); ctx.lineTo(W / 2 - 20, y - 9)
        ctx.lineTo(W / 2 + 20, y - 9); ctx.lineTo(W / 2 + 20, y); ctx.lineTo(W / 2 + 110, y); ctx.stroke()
        ctx.fillStyle = '#333'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'
        ctx.fillText(label, W / 2, y - 14)
      }
      branch(24, 0, 'R₁=' + p.R1 + 'Ω')
      branch(44, 0, 'R₂=' + p.R2 + 'Ω')
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('U = U₁ = U₂ = ' + p.U + ' V', 30, H - 66)
      ctx.fillText('I₁ = U/R₁ = ' + I1.toFixed(3) + ' A', 30, H - 46)
      ctx.fillText('I₂ = U/R₂ = ' + I2.toFixed(3) + ' A', 30, H - 26)
      ctx.fillStyle = '#c22920'; ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText('验证: I₁ + I₂ = ' + I.toFixed(3) + ' A = 干路电流 I', 30, H - 6)
    },
    /** 电磁铁: 线圈 + 吸起大头针 */
    'electromagnet': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var I = p.U / (6 + p.Rp)
      var pins = Math.min(24, Math.round((I * p.N * (p.core ? 1 : 0.15)) / 55))
      // 铁钉
      ctx.strokeStyle = '#555'; ctx.lineWidth = 8
      ctx.beginPath(); ctx.moveTo(W / 2, 50); ctx.lineTo(W / 2, 130); ctx.stroke()
      // 线圈
      ctx.strokeStyle = p.core ? '#b87333' : '#999'; ctx.lineWidth = 3
      for (var i = 0; i < 9; i++) { ctx.beginPath(); ctx.ellipse(W / 2, 62 + i * 7, 22, 6, 0, 0, Math.PI * 2); ctx.stroke() }
      // 大头针
      ctx.strokeStyle = '#666'; ctx.lineWidth = 1.6
      for (var k = 0; k < pins; k++) {
        var a = (k / 6) * Math.PI * 2
        ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * 10, 138 + Math.floor(k / 6) * 6)
        ctx.lineTo(W / 2 + Math.cos(a) * 26, 152 + Math.floor(k / 6) * 8); ctx.stroke()
      }
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('匝数 ' + p.N + ' 匝 · 铁芯 ' + (p.core ? '有' : '无') + ' · 电流 ' + I.toFixed(3) + ' A', 24, H - 46)
      ctx.fillStyle = '#c22920'; ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText('吸起大头针: ' + pins + ' 枚(磁性越强吸得越多)', 24, H - 22)
    },
    /** 凸透镜成像: 光具座 + 物像 */
    'lens-image': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var f = 10, u = p.u, v = (f * u) / (u - f)
      var real = v > 0, va = Math.abs(v)
      var scale = Math.max(0.25, Math.min(3.2, va / u))
      var ax = H - 78
      // 光轴
      ctx.strokeStyle = '#bbb'; ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(20, ax); ctx.lineTo(W - 20, ax); ctx.stroke()
      // 透镜
      var lx = W / 2
      ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(lx, ax - 46); ctx.quadraticCurveTo(lx + 16, ax, lx, ax + 46); ctx.stroke()
      // 蜡烛(物)
      var ox = lx - u * 3.2
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.strokeRect(ox - 4, ax - 34, 8, 34)
      ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.ellipse(ox, ax - 40, 5, 9, 0, 0, Math.PI * 2); ctx.fill()
      // 像
      var ix = lx + (real ? va : -va) * 3.2
      var ih = 34 * scale
      ctx.fillStyle = real ? 'rgba(194,41,32,0.45)' : 'rgba(59,130,246,0.35)'
      ctx.fillRect(ix - 5, real ? ax - ih : ax - ih, 10, ih)
      if (real) {
        ctx.strokeStyle = 'rgba(224,69,58,0.8)'; ctx.lineWidth = 1
        ctx.beginPath(); ctx.moveTo(ox, ax - 34); ctx.lineTo(lx, ax - 34); ctx.lineTo(ix, ax - ih); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(ox, ax - 34); ctx.lineTo(ix, ax - ih); ctx.stroke()
      }
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('物距 u = ' + u + ' cm, f = 10 cm', 24, 28)
      ctx.fillText('像距 v = ' + (isFinite(v) ? v.toFixed(1) : '∞') + ' cm, 放大率 m = ' + (isFinite(scale) ? scale.toFixed(2) : '—'), 24, 48)
      ctx.fillStyle = '#c22920'; ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText('像: ' + (real ? (scale > 1 ? '倒立、放大的实像' : '倒立、缩小的实像') : '正立、放大的虚像'), 24, 70)
    },
    /** 杠杆平衡 */
    'lever-balance': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var F2 = (p.F1 * p.L1) / p.L2
      var cy = 96
      // 支点
      ctx.fillStyle = '#666'
      ctx.beginPath(); ctx.moveTo(W / 2, cy + 6); ctx.lineTo(W / 2 - 16, cy + 40); ctx.lineTo(W / 2 + 16, cy + 40); ctx.closePath(); ctx.fill()
      // 杠杆
      ctx.strokeStyle = '#a9764a'; ctx.lineWidth = 7
      var tilt = Math.max(-0.06, Math.min(0.06, ((p.F1 * p.L1) - (F2 * p.L2)) / 900))
      ctx.beginPath(); ctx.moveTo(W / 2 - 170, cy + 170 * tilt); ctx.lineTo(W / 2 + 170, cy - 170 * tilt); ctx.stroke()
      // 左侧钩码
      for (var i = 0; i < Math.round(p.F1 / 0.5); i++) ctx.strokeRect(W / 2 - p.L1 * 6 - 10, cy + 8 + i * 12, 20, 10)
      // 右侧测力计
      ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 2
      ctx.strokeRect(W / 2 + p.L2 * 6 - 9, cy + 8, 18, 44)
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('F₁ = ' + p.F1 + ' N, L₁ = ' + p.L1 + ' cm;  F₂ = ' + p.F2 + ' N, L₂ = ' + p.L2 + ' cm', 24, H - 46)
      ctx.fillStyle = '#c22920'; ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText('F₁L₁ = ' + (p.F1 * p.L1).toFixed(1) + ' N·cm,  F₂L₂ = ' + (F2 * p.L2).toFixed(1) + ' N·cm(平衡)', 24, H - 22)
    },
    /** 二氧化碳制取 */
    'co2-make': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var rate = p.hcl * 1.4, turbid = Math.min(100, p.co2 * 22 + p.hcl * 8)
      // 锥形瓶
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(96, 64); ctx.lineTo(96, 110); ctx.lineTo(60, 190); ctx.lineTo(132, 190); ctx.lineTo(96, 110); ctx.stroke()
      // 液体
      ctx.fillStyle = 'rgba(232,244,255,0.7)'
      ctx.beginPath(); ctx.moveTo(72, 150); ctx.lineTo(60, 190); ctx.lineTo(132, 190); ctx.lineTo(120, 150); ctx.closePath(); ctx.fill()
      // 气泡
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.strokeStyle = '#6aa'
      var n = Math.min(14, Math.round(rate * 3))
      for (var i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(78 + (i % 5) * 9, 184 - Math.floor(i / 5) * 10, 3.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke() }
      // 导管 → 石灰水
      ctx.strokeStyle = '#333'
      ctx.beginPath(); ctx.moveTo(96, 64); ctx.lineTo(96, 44); ctx.lineTo(240, 44); ctx.lineTo(240, 120); ctx.stroke()
      ctx.strokeRect(212, 120, 56, 70)
      ctx.fillStyle = 'rgba(244,249,255,0.85)'; ctx.fillRect(214, 138, 52, 50)
      if (turbid > 30) { ctx.fillStyle = 'rgba(239,236,224,' + (turbid / 130) + ')'; ctx.fillRect(214, 138, 52, 50) }
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('稀盐酸 ' + p.hcl + ' 份 → 气泡速率 ' + rate.toFixed(1) + ' 个/s', 24, H - 46)
      ctx.fillStyle = turbid > 30 ? '#c22920' : '#666'; ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText('石灰水浑浊度 ' + turbid + '%' + (turbid > 30 ? '(变浑浊, 生成 CaCO₃)' : '(未通入 CO₂)'), 24, H - 22)
    },
    /** 中和反应 */
    'neutral': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var left = Math.max(0, p.naoh - p.hcl), red = left > 0.05
      // 烧杯
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.strokeRect(W / 2 - 62, 70, 124, H - 170)
      ctx.fillStyle = red ? 'rgba(224,69,123,0.55)' : 'rgba(242,248,244,0.7)'
      ctx.fillRect(W / 2 - 60, 74, 120, H - 178)
      // 滴管
      ctx.strokeStyle = '#666'; ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(W / 2 + 90, 40); ctx.lineTo(W / 2 + 90, 86); ctx.stroke()
      ctx.fillStyle = '#666'; ctx.beginPath(); ctx.arc(W / 2 + 90, 36, 7, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('NaOH ' + p.naoh + ' 份 + HCl ' + p.hcl + ' 份' + (p.phenol ? ' + 酚酞' : ''), 24, H - 46)
      ctx.fillStyle = red ? '#c22920' : '#0f766e'; ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText(red ? '溶液呈红色(仍显碱性, NaOH 有剩余)' : '红色恰好褪去(中和完成, 溶质只有 NaCl)', 24, H - 22)
    },
    /** 金属活动性(新版) */
    'metal-act2': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var pair = Math.min(4, Math.max(1, Math.round(p.pair)))
      var combos = [
        { name: '铁丝 → 硫酸铜溶液', react: true, desc: '铁丝表面析出红色固体, 溶液由蓝色变浅绿', salt: 'rgba(29,111,216,0.5)', metal: '#7b8794', coat: '#b87333' },
        { name: '铜丝 → 硝酸银溶液', react: true, desc: '铜丝表面析出银白色固体, 溶液变蓝', salt: 'rgba(240,240,240,0.6)', metal: '#b87333', coat: '#e5e7eb' },
        { name: '铜丝 → 硫酸亚铁溶液', react: false, desc: '无明显现象(Cu 不如 Fe 活泼)', salt: 'rgba(169,201,164,0.45)', metal: '#b87333', coat: null },
        { name: '铁丝 → 硝酸银溶液', react: true, desc: '析出银白色固体, 反应更剧烈', salt: 'rgba(240,240,240,0.6)', metal: '#7b8794', coat: '#e5e7eb' },
      ]
      var c = combos[pair - 1]
      var tx = W / 2 - 46
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(tx, 50); ctx.lineTo(tx, H - 110); ctx.quadraticCurveTo(tx + 46, H - 50, tx + 92, H - 110); ctx.lineTo(tx + 92, 50); ctx.stroke()
      ctx.fillStyle = c.salt
      ctx.beginPath(); ctx.moveTo(tx + 4, 110); ctx.lineTo(tx + 4, H - 110); ctx.quadraticCurveTo(tx + 46, H - 56, tx + 88, H - 110); ctx.lineTo(tx + 88, 110); ctx.closePath(); ctx.fill()
      ctx.strokeStyle = c.metal; ctx.lineWidth = 5
      ctx.beginPath(); ctx.moveTo(tx + 46, 50); ctx.lineTo(tx + 46, H - 150); ctx.stroke()
      if (c.react && c.coat) {
        ctx.fillStyle = c.coat
        for (var i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(tx + 46 + ((i % 3) - 1) * 10, 160 + i * 15, 3.6, 0, Math.PI * 2); ctx.fill() }
      }
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText(c.name, 24, 34)
      ctx.fillStyle = c.react ? '#c22920' : '#666'; ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText('现象: ' + c.desc, 24, 56)
      if (c.react) ctx.fillText('结论: 活动性 ' + (pair === 1 ? 'Fe > Cu' : pair === 2 ? 'Cu > Ag' : 'Fe > Ag') + ', 发生置换', 24, 78)
    },
    /** NaOH + CO2 */
    'naoh-co2': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var red = p.naoh > 0.1
      var na2co3 = p.co2 * 0.9
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(W / 2 - 20, 60); ctx.lineTo(W / 2 - 20, 104); ctx.lineTo(W / 2 - 70, 190); ctx.lineTo(W / 2 + 70, 190); ctx.lineTo(W / 2 + 20, 104); ctx.lineTo(W / 2 + 20, 60); ctx.stroke()
      ctx.fillStyle = red ? 'rgba(224,69,123,0.5)' : 'rgba(242,248,244,0.7)'
      ctx.beginPath(); ctx.moveTo(W / 2 - 58, 152); ctx.lineTo(W / 2 - 70, 190); ctx.lineTo(W / 2 + 70, 190); ctx.lineTo(W / 2 + 58, 152); ctx.closePath(); ctx.fill()
      if (p.hcl > 0.2 && na2co3 > 0.2) {
        ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.strokeStyle = '#6aa'
        for (var i = 0; i < Math.min(16, Math.round(na2co3 * 4)); i++) {
          ctx.beginPath(); ctx.arc(W / 2 - 44 + (i % 6) * 15, 186 - Math.floor(i / 6) * 12, 3.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
        }
      }
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('通入 CO₂ ' + p.co2 + ' 份 → 生成 Na₂CO₃ 约 ' + na2co3.toFixed(1) + ' 份', 24, H - 46)
      ctx.fillStyle = p.hcl > 0.2 && na2co3 > 0.2 ? '#c22920' : '#666'; ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText(p.hcl > 0.2 && na2co3 > 0.2 ? '加稀盐酸产生气泡 → 证明生成了 Na₂CO₃' : '无明显现象(需加酸检验)', 24, H - 22)
    },
    /** 质量守恒 */
    'mass-conservation': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var m = p.phosphorus * 0.5 + p.o2 * 1.2
      // 天平
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(40, H - 44); ctx.lineTo(170, H - 44)
      ctx.moveTo(105, H - 44); ctx.lineTo(105, H - 96)
      ctx.moveTo(52, H - 96); ctx.lineTo(158, H - 96); ctx.stroke()
      ctx.strokeStyle = p.heat > 0 ? '#c22920' : '#333'; ctx.lineWidth = 2.4
      ctx.beginPath(); ctx.moveTo(52, H - 96); ctx.lineTo(52, H - 116); ctx.moveTo(158, H - 96); ctx.lineTo(158, H - 116); ctx.stroke()
      // 锥形瓶(左盘)
      ctx.strokeStyle = '#333'; ctx.lineWidth = 1.6
      ctx.beginPath(); ctx.moveTo(46, H - 116); ctx.lineTo(46, H - 132); ctx.lineTo(34, H - 152); ctx.lineTo(58, H - 152); ctx.lineTo(46, H - 132); ctx.stroke()
      if (p.heat > 0) {
        ctx.fillStyle = 'rgba(243,240,232,0.85)'
        for (var i = 0; i < 10; i++) { ctx.beginPath(); ctx.arc(46 + (i % 3 - 1) * 6, H - 158 - i * 4, 3, 0, Math.PI * 2); ctx.fill() }
      }
      // 砝码(右盘)
      ctx.fillStyle = '#444'
      ctx.fillRect(146, H - 122, 12, 6); ctx.fillRect(150, H - 128, 8, 6)
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('反应前 m₁ = ' + m.toFixed(1) + ' g · 反应后 m₂ = ' + m.toFixed(1) + ' g', 24, 34)
      ctx.fillStyle = '#c22920'; ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText('m₁ = m₂: 参加反应的各物质质量总和 = 生成物质量总和(质量守恒)', 24, 56)
    },
    /** 酵母菌/霉菌 */
    'microscope-yeast': function (canvas, exp, p, calc) {
      var ctx = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      ctx.clearRect(0, 0, W, H)
      var obj = [10, 40, 100][Math.min(2, Math.max(0, p.objective))] || 10
      var bright = Math.max(0.25, 1 - (obj - 10) / 130)
      ctx.save()
      ctx.beginPath(); ctx.arc(W / 2, H / 2 - 16, Math.min(W, H) / 2 - 26, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(250,240,210,' + bright + ')'; ctx.fill(); ctx.clip()
      var cell = 13 * (obj / 10)
      for (var gx = 0; gx < 11; gx++) {
        for (var gy = 0; gy < 8; gy++) {
          var x = W / 2 - 30 - 5 * cell + gx * cell + (gy % 2) * cell / 2
          var y = H / 2 - 16 - 3.5 * cell + gy * cell * 0.78
          if (x > 18 && x < W - 18 && y > 18 && y < H - 54) {
            ctx.strokeStyle = '#9a7d5a'; ctx.lineWidth = 1.4
            ctx.beginPath(); ctx.ellipse(x, y, cell / 2, cell * 0.34, 0, 0, Math.PI * 2); ctx.stroke()
            if (cell > 26) {
              ctx.fillStyle = '#7c4a2d'; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill()
              // 出芽
              ctx.beginPath(); ctx.arc(x + cell * 0.4, y - cell * 0.18, cell * 0.16, 0, Math.PI * 2); ctx.stroke()
            }
          }
        }
      }
      ctx.restore()
      ctx.fillStyle = '#333'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('物镜 ' + obj + '× · 目镜 10× → 总放大 ' + obj * 10 + ' 倍', 24, H - 40)
      ctx.fillStyle = bright < 0.5 ? '#af6005' : '#0f766e'; ctx.font = 'bold 13.5px sans-serif'
      ctx.fillText('视野亮度 ' + Math.round(bright * 100) + '%' + (bright < 0.5 ? '(高倍镜需调大光圈)' : ''), 24, H - 18)
    },
  },
}
