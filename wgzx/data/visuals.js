// 看图理解数据(15 项交互视图) + Canvas 2D 参数化渲染器
// 结构: items[] {id, subject, title, oneLiner, kpIds[真实uid], bookAnchor,
//   params[{id,label,min,max,step,def,unit?}], renderer, annotations[{id,label,def}],
//   playback?, quiz[{q,options[],answer,why,kpId}], flashcard{front,back}}
// renderers{}: function(canvas, item, paramVals, opts{annotations})
window.WGZX_VISUALS = {
  version: 1,

  items: [
    { id: 'vis-chem-h2o', subject: '化学', title: '水的电解(微观视角)',
      oneLiner: '水分子拆成氢原子与氧原子, 原子重新组合成新分子 —— 化学变化中不可再分的最小粒子是原子。',
      kpIds: ['chemistry-3-1', 'chemistry-3-6'], bookAnchor: '人教版九上 第三单元 课题1《分子和原子》',
      params: [{ id: 'n', label: '水分子个数', min: 1, max: 4, step: 1, def: 2, unit: '个' }],
      renderer: 'chem-h2o',
      annotations: [{ id: 'label', label: '原子/分子标注', def: true }, { id: 'ratio', label: '体积比 2:1', def: false }],
      quiz: [
        { q: '电解水时, 与电源正极相连的电极产生的是', options: ['氢气', '氧气'], answer: 1, why: '「正氧负氢」, 且氢气与氧气体积比约为 2:1。', kpId: 'chemistry-3-1' },
        { q: '电解水的过程中, 最小的粒子是', options: ['水分子', '氢原子和氧原子'], answer: 1, why: '化学变化中分子可分, 原子不可再分。', kpId: 'chemistry-3-1' },
      ],
      flashcard: { front: '电解水现象: 正极气体使带火星木条复燃, 负极气体可点燃且体积约为正极 2 倍', back: '正极氧气、负极氢气, V氢:V氧 ≈ 2:1; 反应 2H₂O --通电--> 2H₂↑ + O₂↑, 有新分子生成, 属化学变化' } },

    { id: 'vis-chem-mass', subject: '化学', title: '质量守恒的微观解释',
      oneLiner: '化学反应前后, 原子的种类不变、数目不变、质量不变 —— 所以参加反应的物质总质量等于生成物总质量。',
      kpIds: ['chemistry-5-1'], bookAnchor: '人教版九上 第五单元 课题1《质量守恒定律》',
      params: [{ id: 'n', label: '反应的分子对数', min: 1, max: 3, step: 1, def: 1, unit: '对' }],
      renderer: 'chem-mass',
      annotations: [{ id: 'label', label: '原子计数', def: true }, { id: 'equal', label: '天平平衡示意', def: false }],
      quiz: [
        { q: '化学反应前后一定不变的是', options: ['分子的数目', '原子的种类和数目'], answer: 1, why: '分子数目可能变(如 2H₂+O₂→2H₂O), 原子种类与数目一定不变。', kpId: 'chemistry-5-1' },
        { q: '10g 氢气与 80g 氧气完全反应, 生成水的质量是', options: ['90g', '80g'], answer: 0, why: '参加反应的物质总质量 = 生成物总质量(质量守恒)。', kpId: 'chemistry-5-1' },
      ],
      flashcard: { front: '为什么化学反应前后质量守恒', back: '反应前后原子的「三不变」: 种类不变、数目不变、质量不变; 只是原子重新组合成新分子' } },

    { id: 'vis-chem-nacl', subject: '化学', title: '氯化钠的形成',
      oneLiner: '钠原子失去 1 个电子变成钠离子, 氯原子得到 1 个电子变成氯离子, 阴阳离子互相吸引形成 NaCl。',
      kpIds: ['chemistry-3-4', 'chemistry-3-1'], bookAnchor: '人教版九上 第三单元 课题3《离子》',
      params: [{ id: 'pairs', label: '离子对数', min: 1, max: 4, step: 1, def: 2, unit: '对' }],
      renderer: 'chem-nacl',
      annotations: [{ id: 'label', label: '离子标注', def: true }, { id: 'elec', label: '电子转移箭头', def: false }],
      quiz: [
        { q: '钠原子变成钠离子时', options: ['失去 1 个电子', '得到 1 个电子'], answer: 0, why: 'Na 原子最外层 1 个电子, 易失去, 形成 Na⁺。', kpId: 'chemistry-3-4' },
        { q: '氯化钠由什么粒子构成', options: ['分子', '钠离子和氯离子'], answer: 1, why: 'NaCl 是离子化合物, 由 Na⁺ 与 Cl⁻ 构成。', kpId: 'chemistry-3-4' },
      ],
      flashcard: { front: '氯化钠的形成过程', back: 'Na 失 1 个电子 → Na⁺; Cl 得 1 个电子 → Cl⁻; 阴阳离子相互吸引(静电作用)形成 NaCl' } },

    { id: 'vis-bio-cell', subject: '生物', title: '植物细胞结构(切面对照)',
      oneLiner: '植物细胞有细胞壁、细胞膜、细胞核、细胞质与液泡, 绿色部分细胞还有叶绿体。',
      kpIds: ['biology-2-2', 'biology-2-8'], bookAnchor: '人教版七上 第二单元 第一章《细胞是生命活动的基本单位》',
      params: [{ id: 'depth', label: '切面深度(展示内部)', min: 0, max: 3, step: 1, def: 0, unit: '(0 外观 → 3 纵切)' }],
      renderer: 'bio-cell',
      annotations: [{ id: 'label', label: '结构标注', def: true }, { id: 'animal', label: '叠加动物细胞对比', def: false }],
      quiz: [
        { q: '植物细胞有而动物细胞没有的结构是', options: ['细胞核', '细胞壁和液泡'], answer: 1, why: '细胞壁起保护支持作用, 液泡含细胞液; 动物细胞没有。', kpId: 'biology-2-2' },
        { q: '「细胞的控制中心」是', options: ['细胞核', '液泡'], answer: 0, why: '细胞核内含遗传物质, 控制生命活动。', kpId: 'biology-2-2' },
      ],
      flashcard: { front: '植物细胞与动物细胞的三大区别', back: '植物细胞有细胞壁、液泡(大)、叶绿体; 动物细胞都没有(动物细胞无细胞壁、无明显大液泡、一般无叶绿体)' } },

    { id: 'vis-bio-micro', subject: '生物', title: '显微镜视野与放大倍数',
      oneLiner: '物镜倍数越大, 视野中细胞越大、数目越少、视野越暗; 目镜与物镜倍数相乘即总放大倍数。',
      kpIds: ['biology-2-1', 'biology-2-9'], bookAnchor: '人教版七上 第二单元 第一章 第一节《练习使用显微镜》',
      params: [{ id: 'obj', label: '物镜倍数档', min: 0, max: 2, step: 1, def: 0, unit: '(0:10× 1:40× 2:100×)' }],
      renderer: 'bio-micro',
      annotations: [{ id: 'label', label: '倍数与亮度读数', def: true }],
      quiz: [
        { q: '由低倍镜换高倍镜后, 视野变化是', options: ['细胞更大、数目更少、视野更暗', '细胞更小、视野更亮'], answer: 0, why: '倍数升高, 单个细胞放大, 视野范围变小、进光量减少。', kpId: 'biology-2-1' },
        { q: '目镜 10×、物镜 40×, 总放大倍数是', options: ['50 倍', '400 倍'], answer: 1, why: '总放大倍数 = 目镜倍数 × 物镜倍数。', kpId: 'biology-2-1' },
      ],
      flashcard: { front: '换高倍镜后的视野「一大两少一暗」', back: '细胞更大; 视野内细胞数目更少、进光更少(视野更暗); 应换大光圈、调反光镜, 并用细准焦螺旋调焦' } },

    { id: 'vis-bio-circ', subject: '生物', title: '血液循环路径(体循环与肺循环)',
      oneLiner: '体循环: 左心室 → 主动脉 → 全身毛细血管 → 上/下腔静脉 → 右心房; 肺循环: 右心室 → 肺动脉 → 肺 → 肺静脉 → 左心房。',
      kpIds: ['biology-5-6', 'biology-5-8'], bookAnchor: '人教版七下 第四单元 第四章《人体内物质的运输》',
      params: [{ id: 'rate', label: '心率', min: 40, max: 120, step: 10, def: 75, unit: '次/分' }],
      playback: true,
      renderer: 'bio-circ',
      annotations: [{ id: 'label', label: '血管标注', def: true }, { id: 'color', label: '动脉血红/静脉血蓝', def: true }],
      quiz: [
        { q: '体循环的起点与终点是', options: ['左心室 → 右心房', '右心室 → 左心房'], answer: 0, why: '体循环从左心室出发, 最终回到右心房。', kpId: 'biology-5-6' },
        { q: '肺循环中血液的变化是', options: ['静脉血变动脉血', '动脉血变静脉血'], answer: 0, why: '流经肺部毛细血管, 与肺泡进行气体交换, 静脉血变动脉血。', kpId: 'biology-5-8' },
      ],
      flashcard: { front: '两条循环的路径与血变化', back: '体循环: 左心室→全身→右心房, 动脉血变静脉血; 肺循环: 右心室→肺→左心房, 静脉血变动脉血' } },

    { id: 'vis-phy-lens', subject: '物理', title: '凸透镜成像光路',
      oneLiner: '一倍焦距分虚实, 二倍焦距分大小; 物距变化, 像的虚实、正倒、大小随之改变。',
      kpIds: ['physics-5-2', 'physics-5-4'], bookAnchor: '人教版八上 第五章 透镜及其应用',
      params: [
        { id: 'u', label: '物距 u/焦距倍数', min: 0.5, max: 5, step: 0.1, def: 2, unit: '×f' },
      ],
      renderer: 'phy-lens',
      annotations: [{ id: 'label', label: '三条特殊光线', def: true }, { id: 'zone', label: '分区提示(1f/2f)', def: false }],
      quiz: [
        { q: 'u > 2f 时, 凸透镜成', options: ['倒立缩小实像', '倒立放大实像'], answer: 0, why: 'u>2f 成倒立缩小的实像(照相机原理)。', kpId: 'physics-5-2' },
        { q: 'u < f 时, 凸透镜成', options: ['倒立放大实像', '正立放大虚像'], answer: 1, why: 'u<f 时成正立放大的虚像(放大镜原理)。', kpId: 'physics-5-2' },
      ],
      flashcard: { front: '凸透镜成像规律口诀', back: '一倍焦距分虚实, 二倍焦距分大小; u>2f 缩小实像(相机), f<u<2f 放大实像(投影), u<f 正立放大虚像(放大镜)' } },

    { id: 'vis-phy-mirror', subject: '物理', title: '平面镜成像光路',
      oneLiner: '平面镜成的是正立、等大的虚像; 像与物到镜面距离相等, 连线与镜面垂直。',
      kpIds: ['physics-4-3', 'physics-4-5'], bookAnchor: '人教版八上 第四章 光现象',
      params: [{ id: 'd', label: '物到镜距离', min: 1, max: 5, step: 0.5, def: 2, unit: '格' }],
      renderer: 'phy-mirror',
      annotations: [{ id: 'label', label: '像与物对称标注', def: true }],
      quiz: [
        { q: '人走近镜子 1m, 像与人之间的距离', options: ['不变', '减小 2m'], answer: 1, why: '人近 1m, 像也近 1m, 间距减小 2m。', kpId: 'physics-4-3' },
        { q: '平面镜所成的像是', options: ['等大的虚像', '等大的实像'], answer: 0, why: '虚像由反射光线的反向延长线相交而成, 不能呈现在光屏上。', kpId: 'physics-4-3' },
      ],
      flashcard: { front: '平面镜成像特点(等距、等大、垂直、虚像)', back: '正立等大的虚像; 像物到镜面距离相等, 像物连线与镜面垂直(对称); 由反射光线反向延长线相交而成' } },

    { id: 'vis-phy-magnet', subject: '物理', title: '条形磁体的磁场与磁感线',
      oneLiner: '磁感线从 N 极出发回到 S 极; 小磁针静止时 N 极指向与该点磁感线方向一致。',
      kpIds: ['physics-20-1'], bookAnchor: '人教版九下 第二十章 电与磁',
      params: [{ id: 'needle', label: '小磁针位置(度)', min: 0, max: 360, step: 15, def: 0, unit: '°' }],
      renderer: 'phy-magnet',
      annotations: [{ id: 'lines', label: '磁感线', def: true }, { id: 'needle', label: '小磁针', def: true }],
      quiz: [
        { q: '磁体外部, 磁感线的方向是', options: ['S 极 → N 极', 'N 极 → S 极'], answer: 1, why: '磁体外部磁感线由 N 极指向 S 极。', kpId: 'physics-20-1' },
        { q: '小磁针在磁场中静止时, N 极指向', options: ['与该点磁感线方向相同', '与磁感线方向相反'], answer: 0, why: '小磁针 N 极受力方向即该点磁场方向。', kpId: 'physics-20-1' },
      ],
      flashcard: { front: '条形磁体磁感线分布特点', back: '磁体外部: N 极出、S 极回; 两极磁感线最密(磁性最强), 中间最稀(磁性最弱)' } },

    { id: 'vis-phy-force', subject: '物理', title: '斜面上物体的受力分析(二力平衡)',
      oneLiner: '静止在斜面上的物体受重力、支持力与摩擦力; 重力可分解为沿斜面与垂直斜面的两个分效果。',
      kpIds: ['physics-8-2', 'physics-7-3'], bookAnchor: '人教版八下 第八章 运动和力',
      params: [{ id: 'angle', label: '斜面倾角', min: 5, max: 60, step: 5, def: 25, unit: '°' }],
      renderer: 'phy-force',
      annotations: [{ id: 'label', label: '三力标注', def: true }, { id: 'decomp', label: '重力分解', def: false }],
      quiz: [
        { q: '物体静止在斜面上, 所受的力', options: ['只有重力和支持力', '重力、支持力、摩擦力(三个力)'], answer: 1, why: '没有摩擦力物体会下滑; 静止说明三力平衡。', kpId: 'physics-8-2' },
        { q: '斜面倾角增大, 物体恰要下滑说明', options: ['摩擦力不够大了', '重力变小了'], answer: 0, why: '沿斜面向下的分力随角度增大, 超过最大静摩擦就下滑。', kpId: 'physics-8-2' },
      ],
      flashcard: { front: '斜面上静止物体的受力', back: '受重力(竖直向下)、支持力(垂直斜面)、静摩擦力(沿斜面向上)三个力; 三力合力为零, 处于平衡状态' } },

    { id: 'vis-geo-contour', subject: '地理', title: '等高线地形图判读',
      oneLiner: '等高线密集处坡陡, 稀疏处坡缓; 重叠处是陡崖, 弯曲向低处是山脊, 向高处是山谷。',
      kpIds: ['geography-3-2', 'geography-3-4'], bookAnchor: '人教版七上 第二章 陆地和海洋/地形图判读',
      params: [{ id: 'steep', label: '山峰高度', min: 400, max: 1600, step: 100, def: 800, unit: 'm' },
               { id: 'gap', label: '等高距', min: 50, max: 200, step: 50, def: 100, unit: 'm' }],
      renderer: 'geo-contour',
      annotations: [{ id: 'label', label: '地形部位标注', def: true }, { id: 'peak', label: '山峰数值', def: true }],
      quiz: [
        { q: '等高线重叠的地方是', options: ['陡崖', '山脊'], answer: 0, why: '多条等高线重叠表示近于垂直的陡崖。', kpId: 'geography-3-2' },
        { q: '等高线向海拔低处凸出的是', options: ['山脊', '山谷'], answer: 0, why: '凸高为脊、凸低为谷(等高线弯曲方向与数值关系)。', kpId: 'geography-3-2' },
      ],
      flashcard: { front: '等高线判读口诀', back: '密集陡、稀疏缓; 重叠是陡崖; 凸高为脊(分水岭)、凸低为谷(可能发育河流)' } },

    { id: 'vis-geo-earth', subject: '地理', title: '地球公转与四季更替',
      oneLiner: '地球斜着身子绕太阳公转, 太阳直射点在南北回归线间移动, 产生四季变化与昼夜长短变化。',
      kpIds: ['geography-2-1', 'geography-2-2'], bookAnchor: '人教版七上 第一章 地球的运动',
      params: [{ id: 'pos', label: '公转位置(日期档)', min: 0, max: 3, step: 1, def: 0, unit: '(0春分 1夏至 2秋分 3冬至)' }],
      playback: true,
      renderer: 'geo-earth',
      annotations: [{ id: 'label', label: '直射点与节气标注', def: true }, { id: 'light', label: '昼夜范围光照', def: true }],
      quiz: [
        { q: '夏至日(6月22日前后), 太阳直射', options: ['北回归线', '南回归线'], answer: 0, why: '夏至直射北回归线, 北半球白昼最长。', kpId: 'geography-2-2' },
        { q: '四季变化的根本原因是', options: ['地球公转且地轴倾斜', '地球自转'], answer: 0, why: '公转 + 地轴倾斜 66.5° 使直射点移动, 引起四季。', kpId: 'geography-2-1' },
      ],
      flashcard: { front: '二分二至与直射点', back: '春分(3.21)直射赤道; 夏至(6.22)直射北回归线; 秋分(9.23)直射赤道; 冬至(12.22)直射南回归线' } },

    { id: 'vis-geo-water', subject: '地理', title: '水循环示意(海陆间循环)',
      oneLiner: '海水蒸发 → 水汽输送 → 降水 → 径流归海, 循环不息; 陆地水不断得到补充更新。',
      kpIds: ['biology-3-5', 'geography-5-2'], bookAnchor: '人教版七上 第三章 多变的天气/水循环相关章节',
      params: [{ id: 'stage', label: '高亮环节', min: 0, max: 4, step: 1, def: 0, unit: '(0全部 1蒸发 2输送 3降水 4径流)' }],
      playback: true,
      renderer: 'geo-water',
      annotations: [{ id: 'label', label: '环节名称标注', def: true }],
      quiz: [
        { q: '海陆间水循环中, «水汽输送»发生的阶段是', options: ['海洋上空 → 陆地上空', '陆地 → 海洋(径流)'], answer: 0, why: '水汽被风从海洋输送到陆地上空。', kpId: 'geography-5-2' },
        { q: '陆地淡水不断得到补充主要靠', options: ['海陆间水循环', '海上内循环'], answer: 0, why: '海陆间循环让陆地水资源持续更新。', kpId: 'geography-5-2' },
      ],
      flashcard: { front: '海陆间水循环的主要环节', back: '蒸发(海洋) → 水汽输送 → 降水(陆地) → 地表/地下径流 → 回归海洋; 太阳能驱动, 重力参与' } },

    { id: 'vis-math-quadratic', subject: '数学', title: '二次函数 y = a(x−h)² + k 的图像变换',
      oneLiner: 'a 决定开口方向与大小, h 左右平移, k 上下平移; 顶点始终是 (h, k)。',
      kpIds: ['math-22-2', 'math-22-3'], bookAnchor: '人教版九上 第二十二章 二次函数',
      params: [
        { id: 'a', label: 'a(开口)', min: -3, max: 3, step: 0.5, def: 1 },
        { id: 'h', label: 'h(左右移)', min: -4, max: 4, step: 0.5, def: 0 },
        { id: 'k', label: 'k(上下移)', min: -4, max: 4, step: 0.5, def: 0 },
      ],
      renderer: 'math-quadratic',
      annotations: [{ id: 'vertex', label: '顶点与对称轴', def: true }, { id: 'base', label: '对照 y=x²', def: false }],
      quiz: [
        { q: 'y = 2(x−1)² + 3 的顶点是', options: ['(1, 3)', '(−1, 3)'], answer: 0, why: '顶点式 y=a(x−h)²+k, 顶点 (h, k)=(1,3)。', kpId: 'math-22-3' },
        { q: '抛物线 y=x² 向左平移 2 个单位得', options: ['y=(x−2)²', 'y=(x+2)²'], answer: 1, why: '「左加右减」: 向左平移 2, x 变 (x+2)。', kpId: 'math-22-3' },
      ],
      flashcard: { front: '二次函数平移口诀', back: '自变量「左加右减」, 常数项「上加下减」; y=x² → 左移 2、上移 1 得 y=(x+2)²+1' } },

    { id: 'vis-math-transform', subject: '数学', title: '图形的平移 / 轴对称 / 旋转',
      oneLiner: '平移: 沿方向移动定长; 轴对称: 翻折; 旋转: 绕定点转定角 —— 变换前后图形全等。',
      kpIds: ['math-7-2', 'math-13-1', 'math-23-1'], bookAnchor: '人教版七八年级 图形变换相关章节',
      params: [
        { id: 'mode', label: '变换类型', min: 0, max: 2, step: 1, def: 0, unit: '(0平移 1轴对称 2旋转)' },
        { id: 'amount', label: '变换量(格/度)', min: 0, max: 180, step: 15, def: 45, unit: '' },
      ],
      renderer: 'math-transform',
      annotations: [{ id: 'label', label: '变换标注', def: true }, { id: 'trail', label: '运动轨迹', def: false }],
      quiz: [
        { q: '平移改变的是图形的', options: ['位置', '形状与大小'], answer: 0, why: '平移只改变位置, 形状大小不变。', kpId: 'math-7-2' },
        { q: '旋转的基本要素是', options: ['旋转中心、旋转方向、旋转角', '方向与距离'], answer: 0, why: '旋转三要素缺一不可。', kpId: 'math-23-1' },
      ],
      flashcard: { front: '三大图形变换的共同点', back: '变换前后图形全等(形状大小都不变); 区别: 平移(定向定距)、轴对称(翻折)、旋转(定点定角)' } },
  ],

  // ---------- Canvas 2D 参数化渲染器 ----------
  renderers: {
    'chem-h2o': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var n = p.n || 1
      function water(x, y, tag) {
        c.strokeStyle = '#2563eb'; c.lineWidth = 1.6
        c.beginPath(); c.arc(x - 11, y, 9, 0, Math.PI * 2); c.arc(x + 11, y, 9, 0, Math.PI * 2); c.arc(x, y - 9, 9, 0, Math.PI * 2); c.stroke()
        if (o.annotations.label) { c.fillStyle = '#2563eb'; c.font = '11px sans-serif'; c.textAlign = 'center'; c.fillText(tag, x, y + 24) }
      }
      function atom(x, y, r, fill, tag) {
        c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill()
        if (o.annotations.label) { c.fillStyle = '#333'; c.font = '10px sans-serif'; c.textAlign = 'center'; c.fillText(tag, x, y + r + 11) }
      }
      var top = H * 0.30, bot = H * 0.74
      for (var i = 0; i < n; i++) {
        var x = W / 2 + (i - (n - 1) / 2) * 66
        water(x, top, '水分子')
        var hy = bot - 14, oy = bot + 14
        atom(x, hy - 6, 6, '#9ca3af', 'H')
        atom(x + 13, hy - 1, 6, '#9ca3af', 'H')
        atom(x, oy + 4, 8, '#dc2626', 'O')
        c.strokeStyle = '#999'; c.lineWidth = 1
        c.beginPath(); c.moveTo(x, top + 18); c.lineTo(x, hy - 18); c.stroke()
        c.beginPath(); c.moveTo(x, oy + 12); c.lineTo(x, H - 22); c.stroke()
      }
      c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
      c.fillText('电解: ' + n + ' 个水分子 → ' + n * 2 + ' 个氢原子 + ' + n + ' 个氧原子', 16, 24)
      if (o.annotations.ratio) c.fillText('最终组合: ' + n + ' H₂ + ' + (n / 2 === Math.floor(n / 2) ? n / 2 : n / 2) + ' O₂(体积比 2:1)', 16, 44)
    },
    'chem-mass': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var n = p.n || 1
      // 天平
      if (o.annotations.equal) {
        c.strokeStyle = '#666'; c.lineWidth = 2
        c.beginPath(); c.moveTo(W / 2, 40); c.lineTo(W / 2, 64); c.moveTo(W / 2 - 80, 64); c.lineTo(W / 2 + 80, 64)
        c.moveTo(W / 2 - 110, 96); c.quadraticCurveTo(W / 2 - 80, 76, W / 2 - 80, 64)
        c.moveTo(W / 2 + 110, 96); c.quadraticCurveTo(W / 2 + 80, 76, W / 2 + 80, 64); c.stroke()
      }
      function pair(x, y) {
        c.fillStyle = '#2563eb'; c.beginPath(); c.arc(x - 8, y, 7, 0, Math.PI * 2); c.fill()
        c.fillStyle = '#dc2626'; c.beginPath(); c.arc(x + 8, y, 8, 0, Math.PI * 2); c.fill()
        if (o.annotations.label) { c.fillStyle = '#333'; c.font = '10px sans-serif'; c.textAlign = 'center'; c.fillText('H', x - 8, y - 12); c.fillText('O', x + 8, y - 14) }
      }
      function h2o(x, y) {
        c.strokeStyle = '#2563eb'; c.lineWidth = 1.6
        c.beginPath(); c.arc(x - 10, y, 8, 0, Math.PI * 2); c.arc(x + 10, y, 8, 0, Math.PI * 2); c.arc(x, y - 9, 8, 0, Math.PI * 2); c.stroke()
        if (o.annotations.label) { c.fillStyle = '#2563eb'; c.font = '10px sans-serif'; c.textAlign = 'center'; c.fillText('H₂O', x, y + 22) }
      }
      for (var i = 0; i < n; i++) pair(60 + i * 44, H * 0.4)
      c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
      var hy = n * 2, oy = n
      c.fillText('反应前: ' + n * 2 + ' 个 H + ' + n + ' 个 O', 16, 26)
      c.strokeStyle = '#999'
      c.beginPath(); c.moveTo(60, H * 0.55); c.lineTo(W - 60, H * 0.55); c.stroke()
      for (var j = 0; j < hy; j += 2) {
        h2o(W * 0.62 + (j / 2) * 60, H * 0.38)
      }
      var left = Math.floor(n / 2)
      for (var k = 0; k < left; k++) {
        c.strokeStyle = '#dc2626'; c.lineWidth = 1.8
        c.beginPath(); c.arc(W * 0.62 + (n / 2) * 60 + k * 60 + 4, H * 0.38, 9, 0, Math.PI * 2); c.stroke()
        c.beginPath(); c.moveTo(W * 0.62 + (n / 2) * 60 + k * 60 - 9, H * 0.38 + 12); c.lineTo(W * 0.62 + (n / 2) * 60 + k * 60 + 17, H * 0.38 + 12); c.stroke()
      }
      c.fillStyle = '#333'
      c.fillText('反应后: ' + hy + ' 个 H 与 ' + oy + ' 个 O 全部重新组合(原子数目不变)', 16, H - 18)
    },
    'chem-nacl': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var n = p.pairs || 1
      function na(x, y) {
        c.fillStyle = '#f59e0b'; c.beginPath(); c.arc(x, y, 13, 0, Math.PI * 2); c.fill()
        c.fillStyle = '#fff'; c.font = 'bold 12px sans-serif'; c.textAlign = 'center'; c.fillText('Na', x, y + 4)
        if (o.annotations.label) { c.fillStyle = '#333'; c.font = '11px sans-serif'; c.fillText('11 质子 / 10 电子 = +1', x, y + 26) }
      }
      function cl(x, y) {
        c.fillStyle = '#16a34a'; c.beginPath(); c.arc(x, y, 15, 0, Math.PI * 2); c.fill()
        c.fillStyle = '#fff'; c.font = 'bold 12px sans-serif'; c.textAlign = 'center'; c.fillText('Cl', x, y + 4)
        if (o.annotations.label) { c.fillStyle = '#333'; c.font = '11px sans-serif'; c.fillText('17 质子 / 18 电子 = −1', x, y + 30) }
      }
      for (var i = 0; i < n; i++) {
        var x = W / 2 + (i - (n - 1) / 2) * 110
        var y = H / 2 - 10
        c.strokeStyle = '#dc2626'; c.lineWidth = 1.6
        c.beginPath(); c.moveTo(x - 14, y); c.lineTo(x + 14, y); c.stroke()
        if (o.annotations.elec) { c.fillStyle = '#dc2626'; c.font = '11px sans-serif'; c.textAlign = 'center'; c.fillText('e⁻ →', x, y - 8) }
        na(x - 46, y); cl(x + 50, y)
      }
      c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
      c.fillText('Na 失 1e⁻ → Na⁺; Cl 得 1e⁻ → Cl⁻; 阴阳离子相互吸引形成 NaCl', 16, H - 16)
    },
    'bio-cell': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var depth = p.depth || 0
      var cx = W / 2 - 70, cy = H / 2, r = Math.min(W, H) / 2 - 44
      // 植物细胞(方形轮廓)
      c.strokeStyle = '#3f6212'; c.lineWidth = 3
      c.strokeRect(cx - r, cy - r * 0.75, r * 2, r * 1.5)
      c.strokeStyle = '#84cc16'; c.lineWidth = 2
      c.strokeRect(cx - r + 6, cy - r * 0.75 + 6, r * 2 - 12, r * 1.5 - 12)
      if (depth === 0) {
        c.fillStyle = 'rgba(132,204,22,0.25)'
        c.fillRect(cx - r + 6, cy - r * 0.75 + 6, r * 2 - 12, r * 1.5 - 12)
        c.fillStyle = '#333'; c.font = '12px sans-serif'; c.textAlign = 'center'
        c.fillText('外观: 只能看到细胞壁轮廓', cx, cy + 4)
      } else {
        // 内部(深度 1~3)
        c.fillStyle = 'rgba(132,204,22,0.18)'
        c.fillRect(cx - r + 6, cy - r * 0.75 + 6, r * 2 - 12, r * 1.5 - 12)
        // 液泡
        c.fillStyle = 'rgba(59,130,246,0.30)'
        c.beginPath(); c.ellipse(cx + 10, cy + 6, r * (0.30 + depth * 0.10), r * (0.26 + depth * 0.07), 0, 0, Math.PI * 2); c.fill()
        c.strokeStyle = '#2563eb'; c.lineWidth = 1.5; c.stroke()
        // 细胞核
        c.fillStyle = '#7c3aed'; c.beginPath(); c.arc(cx - r * 0.45, cy - r * 0.25, 9, 0, Math.PI * 2); c.fill()
        // 叶绿体
        c.fillStyle = '#15803d'
        for (var i = 0; i < 3 + depth * 2; i++) {
          c.beginPath(); c.ellipse(cx - r * 0.5 + i * r * 0.38, cy + r * 0.42 - (i % 2) * 14, 8, 5, 0.4, 0, Math.PI * 2); c.fill()
        }
        if (o.annotations.label) {
          c.fillStyle = '#333'; c.font = '11.5px sans-serif'; c.textAlign = 'left'
          c.fillText('① 细胞壁(最外)', cx + r + 12, cy - r * 0.6)
          c.fillText('② 细胞膜(紧贴壁内)', cx + r + 12, cy - r * 0.35)
          c.fillText('③ 细胞核(紫色)', cx + r + 12, cy - r * 0.1)
          c.fillText('④ 液泡(蓝色)', cx + r + 12, cy + 0.15 * r)
          c.fillText('⑤ 叶绿体(绿色)', cx + r + 12, cy + 0.4 * r)
        }
      }
      // 动物细胞对比
      if (o.annotations.animal) {
        var ax = W - 76, ay = H / 2
        c.strokeStyle = '#b45309'; c.lineWidth = 2.5
        c.beginPath(); c.ellipse(ax, ay, 52, 44, 0, 0, Math.PI * 2); c.stroke()
        c.fillStyle = 'rgba(241,191,112,0.2)'; c.fill()
        c.fillStyle = '#7c3aed'; c.beginPath(); c.arc(ax, ay - 4, 8, 0, Math.PI * 2); c.fill()
        c.fillStyle = '#333'; c.font = '11.5px sans-serif'; c.textAlign = 'center'
        c.fillText('动物细胞: 无壁、无大液泡、无叶绿体', ax, ay + 62)
      }
      c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
      c.fillText(['切面档 ' + depth + ': 外观轮廓', '切面档 ' + depth + ': 内部结构', '切面档 ' + depth + ': 深层(液泡更明显)', '切面档 ' + depth + ': 纵切全览'][Math.min(3, depth)], 16, 22)
    },
    'bio-micro': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var obj = [10, 40, 100][Math.min(2, p.obj || 0)] || 10
      var total = obj * 10
      var bright = Math.max(0.25, 1 - (obj - 10) / 110)
      c.save()
      c.beginPath(); c.arc(W / 2, H / 2 - 16, Math.min(W, H) / 2 - 32, 0, Math.PI * 2)
      c.fillStyle = 'rgba(250,240,210,' + bright + ')'; c.fill(); c.clip()
      var cell = 10 + 26 * (obj / 10)
      for (var gx = 0; gx < 16; gx++) for (var gy = 0; gy < 12; gy++) {
        var x = W / 2 - 8 * cell + gx * cell + (gy % 2) * cell / 2
        var y = H / 2 - 16 - 6 * cell * 0.62 + gy * cell * 0.62
        if (x > 10 && x < W - 10 && y > 10 && y < H - 50) {
          c.strokeStyle = '#92765a'; c.lineWidth = 1.2
          c.strokeRect(x, y, cell - 2, cell * 0.62)
          if (cell > 34) { c.fillStyle = '#7c4a2d'; c.beginPath(); c.arc(x + cell / 2, y + cell * 0.3, 2.4, 0, Math.PI * 2); c.fill() }
        }
      }
      c.restore()
      c.strokeStyle = '#333'; c.lineWidth = 3
      c.beginPath(); c.arc(W / 2, H / 2 - 16, Math.min(W, H) / 2 - 32, 0, Math.PI * 2); c.stroke()
      c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
      c.fillText('物镜 ' + obj + '× × 目镜 10× = ' + total + ' 倍 · 视野亮度 ' + Math.round(bright * 100) + '%', 16, 22)
    },
    'bio-circ': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var t = o.t || 0
      var rate = p.rate || 75
      var phase = (t * (rate / 60)) % 1
      var cy = H / 2 - 10
      var lx = W * 0.34, rx = W * 0.66
      function heart(x, s, col) {
        c.fillStyle = col
        c.beginPath()
        c.moveTo(x, cy - s * 0.5)
        c.bezierCurveTo(x - s, cy - s * 1.1, x - s * 0.7, cy + s * 0.2, x, cy + s * 0.8)
        c.bezierCurveTo(x + s * 0.7, cy + s * 0.2, x + s, cy - s * 1.1, x, cy - s * 0.5)
        c.fill()
        if (o.annotations.label) { c.fillStyle = '#333'; c.font = '11.5px sans-serif'; c.textAlign = 'center'; c.fillText(x < W / 2 ? '左心' : '右心', x, cy + s + 16) }
      }
      heart(lx, 26, '#b91c1c'); heart(rx, 26, '#1d4ed8')
      // 体循环(下大弧) 与肺循环(上小弧)
      function path(pts, rev) {
        c.beginPath(); c.moveTo(pts[0][0], pts[0][1])
        for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1])
        c.stroke()
      }
      var body = [[lx, cy + 20], [lx - 130, cy + 60], [rx - 60, cy + 78], [rx, cy + 20]]
      var lung = [[rx, cy - 12], [rx + 60, cy - 70], [lx + 60, cy - 70], [lx, cy - 12]]
      c.lineWidth = 3
      c.strokeStyle = o.annotations.color ? '#b91c1c' : '#888'
      c.strokeStyle = '#b91c1c'; path(lung)   // 肺循环: 静脉血→动脉血(蓝)  简化同色区分说明
      c.strokeStyle = '#1d4ed8'; path(body)   // 体循环: 动脉血→静脉血
      // 流动粒子
      function dots(pts, n, color) {
        for (var i = 0; i < n; i++) {
          var f = (phase + i / n) % 1
          var seg = f * (pts.length - 1)
          var idx = Math.min(pts.length - 2, Math.floor(seg))
          var k = seg - idx
          var x = pts[idx][0] + (pts[idx + 1][0] - pts[idx][0]) * k
          var y = pts[idx][1] + (pts[idx + 1][1] - pts[idx][1]) * k
          c.fillStyle = color; c.beginPath(); c.arc(x, y, 3.4, 0, Math.PI * 2); c.fill()
        }
      }
      dots(lung, 6, '#e5e7eb'); dots(body, 8, '#e5e7eb')
      c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
      c.fillText('肺循环: 右心 → 肺 → 左心(静脉血变动脉血)', 16, 22)
      c.fillText('体循环: 左心 → 全身 → 右心(动脉血变静脉血) · 心率 ' + rate + ' 次/分', 16, 42)
      c.fillText('流动速度按心率实时变化', 16, H - 12)
    },
    'phy-lens': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var f = 60, u = (p.u || 2) * f
      var cx = W / 2, cy = H / 2
      var objX = cx - Math.min(u, W / 2 - 30)
      // 主光轴 + 透镜
      c.strokeStyle = '#999'; c.lineWidth = 1
      c.beginPath(); c.moveTo(10, cy); c.lineTo(W - 10, cy); c.stroke()
      c.strokeStyle = '#0f766e'; c.lineWidth = 2.5
      c.beginPath(); c.ellipse(cx, cy, 14, H / 2 - 40, 0, 0, Math.PI * 2); c.stroke()
      // 焦点标注
      c.fillStyle = '#0f766e'
      ;[cx - 2 * f, cx - f, cx + f, cx + 2 * f].forEach(function (x, i) {
        c.beginPath(); c.arc(x, cy, 3, 0, Math.PI * 2); c.fill()
        if (o.annotations.zone) { c.font = '10px sans-serif'; c.textAlign = 'center'; c.fillText(['2f', 'f', 'f', '2f'][i], x, cy - 8) }
      })
      // 物(箭头)
      c.strokeStyle = '#333'; c.lineWidth = 2
      c.beginPath(); c.moveTo(objX, cy); c.lineTo(objX, cy - 44); c.stroke()
      c.beginPath(); c.moveTo(objX - 5, cy - 36); c.lineTo(objX, cy - 44); c.lineTo(objX + 5, cy - 36); c.stroke()
      var v = u > f ? (u * f) / (u - f) : (u * f) / (f - u)
      var real = u > f
      var imgX = cx + v
      var m = real ? -(f) / (u - f) : f / (u - f)
      var imgH = 44 * Math.abs(m)
      if (imgX < W - 14 && imgX > 10) {
        var flip = real ? -1 : 1
        c.strokeStyle = real ? '#b45309' : '#7c3aed'; c.lineWidth = 2
        c.setLineDash(real ? [] : [5, 4])
        c.beginPath(); c.moveTo(imgX, cy); c.lineTo(imgX, cy + flip * Math.min(imgH, cy - 14) * Math.sign(real ? -1 : 1)); c.stroke()
        c.setLineDash([])
        if (o.annotations.label) {
          c.fillStyle = real ? '#b45309' : '#7c3aed'; c.font = '11.5px sans-serif'; c.textAlign = 'center'
          c.fillText(real ? (m < -1 ? '倒立放大实像' : '倒立缩小实像') : '正立放大虚像', Math.min(W - 60, Math.max(60, imgX)), cy + (real ? Math.min(imgH, cy - 20) + 16 : -Math.min(imgH, cy - 20) - 10))
        }
      }
      c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
      var zone = u > 2 * f ? 'u > 2f(照相机区)' : u > f ? 'f < u < 2f(投影仪区)' : 'u < f(放大镜区)'
      c.fillText('物距 u = ' + (p.u || 2).toFixed(1) + 'f · ' + zone, 16, 22)
      c.fillText(real ? '成实像(v=' + v.toFixed(0) + 'px)' : '成虚像', 16, 42)
    },
    'phy-mirror': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var d = (p.d || 2) * 34
      var mx = W / 2, cy = H / 2
      // 镜面
      c.strokeStyle = '#666'; c.lineWidth = 3
      c.beginPath(); c.moveTo(mx, 40); c.lineTo(mx, H - 40); c.stroke()
      for (var i = 0; i < 12; i++) { c.beginPath(); c.moveTo(mx + 4, 48 + i * (H - 96) / 11); c.lineTo(mx + 12, 44 + i * (H - 96) / 11); c.stroke() }
      // 物与像
      function arrow(x, color, dashed, label) {
        c.strokeStyle = color; c.lineWidth = 2
        if (dashed) c.setLineDash([5, 4])
        c.beginPath(); c.moveTo(x, cy); c.lineTo(x, cy - 52); c.stroke()
        c.beginPath(); c.moveTo(x - 5, cy - 44); c.lineTo(x, cy - 52); c.lineTo(x + 5, cy - 44); c.stroke()
        c.setLineDash([])
        if (o.annotations.label) { c.fillStyle = color; c.font = '11.5px sans-serif'; c.textAlign = 'center'; c.fillText(label, x, cy - 60) }
      }
      arrow(mx - d, '#333', false, '物')
      arrow(mx + d, '#7c3aed', true, '像(虚像)')
      // 对称连线
      c.strokeStyle = '#999'; c.setLineDash([3, 3])
      c.beginPath(); c.moveTo(mx - d, cy - 26); c.lineTo(mx + d, cy - 26); c.stroke()
      c.setLineDash([])
      c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
      c.fillText('物距镜 ' + d + 'px = 像距镜 ' + d + 'px(对称)', 16, 22)
      c.fillText('像与物大小相等, 正立, 虚像(反射光线反向延长线相交)', 16, 42)
    },
    'phy-magnet': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var cx = W / 2, cy = H / 2
      // 磁体
      var mw = 130, mh = 34
      c.fillStyle = '#dc2626'; c.fillRect(cx - mw, cy - mh / 2, mw, mh)
      c.fillStyle = '#2563eb'; c.fillRect(cx, cy - mh / 2, mw, mh)
      c.strokeStyle = '#333'; c.lineWidth = 2; c.strokeRect(cx - mw, cy - mh / 2, mw * 2, mh)
      c.fillStyle = '#fff'; c.font = 'bold 13px sans-serif'; c.textAlign = 'center'
      c.fillText('N', cx - mw / 2, cy + 5); c.fillText('S', cx + mw / 2, cy + 5)
      // 磁感线
      if (o.annotations.lines) {
        c.strokeStyle = '#7c2d12'; c.lineWidth = 1.5
        for (var ring = 1; ring <= 3; ring++) {
          c.beginPath()
          var rx = mw * (1 + ring * 0.24), ry = mh * 0.5 + ring * 26
          c.ellipse(cx, cy, mw + ring * 34, ry + 14, 0, 0, Math.PI * 2)
          c.stroke()
        }
        // 箭头方向(N→S 外部)
        c.fillStyle = '#7c2d12'
        ;[[cx, cy - ry - 14 - 14, 0], [cx - mw - 34, cy + ry - 30, -0.6], [cx + mw + 34, cy + ry - 30, 0.6]].forEach(function (a) {
          c.save(); c.translate(a[0], a[1]); c.rotate(a[2]); c.beginPath(); c.moveTo(0, 0); c.lineTo(-8, -6); c.lineTo(-8, 6); c.closePath(); c.fill(); c.restore()
        })
      }
      // 小磁针(按参数角度摆放)
      if (o.annotations.needle !== false) {
        var ang = ((p.needle || 0) * Math.PI) / 180
        var nr = Math.min(150, mw + 40 + Math.cos(ang) * 30)
        var nx = cx + Math.cos(ang - Math.PI / 2) * (mw + 44), ny = cy + Math.sin(ang - Math.PI / 2) * (mh + 34)
        nx = Math.max(30, Math.min(W - 30, nx)); ny = Math.max(30, Math.min(H - 30, ny))
        c.save(); c.translate(nx, ny)
        var dir = nx < cx ? -Math.PI / 2 : Math.PI / 2
        if (Math.abs(nx - cx) < 10) dir = ny < cy ? 0 : Math.PI
        c.rotate(dir)
        c.fillStyle = '#dc2626'; c.beginPath(); c.moveTo(16, 0); c.lineTo(-6, -5); c.lineTo(-6, 5); c.closePath(); c.fill()
        c.fillStyle = '#2563eb'; c.beginPath(); c.moveTo(-16, 0); c.lineTo(6, -5); c.lineTo(6, 5); c.closePath(); c.fill()
        c.restore()
        c.fillStyle = '#333'; c.font = '11.5px sans-serif'; c.textAlign = 'center'
        c.fillText('N 极指向与磁感线同向', nx, ny + 26)
      }
      c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
      c.fillText('小磁针位置角 ' + (p.needle || 0) + '°(旋转改变位置)', 16, 22)
    },
    'phy-force': function (canvas, item, p, o) {
      var c = canvas.width, g = null
      var cv = canvas, ctx = cv.getContext('2d')
      var W = cv.width, H = cv.height
      ctx.clearRect(0, 0, W, H)
      var ang = ((p.angle || 25) * Math.PI) / 180
      var x0 = 60, y0 = H - 56
      var len = Math.min(W - 140, 260)
      var x1 = x0 + len, y1 = y0 - len * Math.tan(ang)
      if (y1 < 60) { len = (y0 - 60) / Math.tan(ang); x1 = x0 + len; y1 = 60 }
      // 斜面
      ctx.strokeStyle = '#666'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x0, y0); ctx.closePath()
      ctx.fillStyle = 'rgba(120,110,100,0.14)'; ctx.fill(); ctx.stroke()
      // 物块(沿斜面)
      var bx = x0 + len * 0.55, by = y1 + (y0 - y1) * 0.45
      var bs = 26
      ctx.save(); ctx.translate(bx, by); ctx.rotate(-ang)
      ctx.fillStyle = '#d97706'; ctx.fillRect(-bs / 2, -bs, bs, bs)
      ctx.strokeStyle = '#333'; ctx.strokeRect(-bs / 2, -bs, bs, bs)
      if (o.annotations.label) { ctx.fillStyle = '#333'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('物块', 0, -bs - 6) }
      // 三力
      function vec(dx, dy, color, label) {
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.4
        ctx.beginPath(); ctx.moveTo(0, -bs / 2); ctx.lineTo(dx, -bs / 2 + dy); ctx.stroke()
        var a = Math.atan2(dy, dx)
        ctx.save(); ctx.translate(dx, -bs / 2 + dy); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-9, -4.5); ctx.lineTo(-9, 4.5); ctx.closePath(); ctx.fill(); ctx.restore()
        if (label) { ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, dx / 2, -bs / 2 + dy / 2 - 7) }
      }
      vec(0, 66, '#1d4ed8', 'G')                       // 重力(未旋转坐标系中向下)
      // 支持力/摩擦力在斜面坐标系
      ctx.restore()
      ctx.save(); ctx.translate(bx, by); ctx.rotate(-ang)
      vec(0, -54, '#16a34a', 'N')
      vec(56, 0, '#b45309', 'f')
      if (o.annotations.decomp) {
        var gAlong = 66 * Math.sin(ang), gNorm = 66 * Math.cos(ang)
        ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.4
        ctx.beginPath(); ctx.moveTo(0, -bs / 2); ctx.lineTo(-gAlong, -bs / 2); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(0, -bs / 2); ctx.lineTo(0, -bs / 2 - gNorm); ctx.stroke()
        ctx.setLineDash([])
      }
      ctx.restore()
      ctx.fillStyle = '#333'; ctx.font = '12.5px sans-serif'; ctx.textAlign = 'left'
      ctx.fillText('斜面倾角 ' + (p.angle || 25) + '° · 静止: G、N、f 三力平衡', 16, 22)
      if (o.annotations.decomp) ctx.fillText('灰色虚线: 重力沿斜面 / 垂直斜面的两个分效果', 16, 42)
    },
    'geo-contour': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var peak = p.steep || 800, gap = p.gap || 100
      var cx = W / 2, cy = H / 2
      var n = Math.max(2, Math.floor(peak / gap))
      c.fillStyle = '#84cc16'
      for (var i = n; i >= 1; i--) {
        var rx = (i / n) * (W / 2 - 20), ry = (i / n) * (H / 2 - 26)
        c.beginPath(); c.ellipse(cx, cy, rx, ry, 0.3, 0, Math.PI * 2)
        c.fillStyle = 'rgba(' + Math.round(132 + (i / n) * 90) + ',' + Math.round(204 - (i / n) * 60) + ',22,0.5)'
        c.fill()
        c.strokeStyle = '#3f6212'; c.lineWidth = 1.4; c.stroke()
        if (o.annotations.peak && i % 1 === 0 && rx > 26) {
          c.fillStyle = '#333'; c.font = '10.5px sans-serif'; c.textAlign = 'center'
          c.save(); c.translate(cx + rx * 0.9, cy + ry * 0.9); c.rotate(0.3); c.fillText(String(i * gap), 0, 0); c.restore()
        }
      }
      c.fillStyle = '#333'; c.beginPath(); c.moveTo(cx - 6, cy - 10); c.lineTo(cx + 6, cy - 10); c.lineTo(cx, cy); c.closePath(); c.fill()
      if (o.annotations.label) {
        c.fillStyle = '#333'; c.font = '11.5px sans-serif'; c.textAlign = 'left'
        c.fillText('山峰 ' + peak + ' m', cx + 12, cy - 4)
        c.fillText('等高距 ' + gap + ' m · 共 ' + n + ' 条线', 16, 22)
        c.fillText('中心密(陡) 外围疏(缓)', 16, 42)
      }
    },
    'geo-earth': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var pos = Math.min(3, Math.max(0, p.pos || 0))
      if (typeof o.t === 'number') pos = Math.floor(((o.t * 0.15) % 4 + 4) % 4)
      // 太阳
      var sx = 60, sy = H / 2
      c.fillStyle = '#f59e0b'; c.beginPath(); c.arc(sx, sy, 20, 0, Math.PI * 2); c.fill()
      // 轨道
      c.strokeStyle = '#ccc'; c.lineWidth = 1
      c.beginPath(); c.ellipse(W / 2 + 20, sy, (W - 130) / 2, H / 2 - 34, 0, 0, Math.PI * 2); c.stroke()
      // 地球位置(四季)
      var pts = [[W - 70, sy], [W / 2 + 20, 34], [W - 70 - (W - 140), sy], [W / 2 + 20, H - 34]]
      var info = [['春分(3.21)', '直射赤道', '全球昼夜平分'], ['夏至(6.22)', '直射北回归线', '北半球昼最长'], ['秋分(9.23)', '直射赤道', '全球昼夜平分'], ['冬至(12.22)', '直射南回归线', '北半球昼最短']]
      var ep = pts[pos]
      var ex = ep[0], ey = ep[1]
      // 直射光线
      c.strokeStyle = '#f59e0b'; c.lineWidth = 2
      var dx = ex - sx, dy = ey - sy
      var dl = Math.sqrt(dx * dx + dy * dy)
      c.beginPath(); c.moveTo(sx + (dx / dl) * 22, sy + (dy / dl) * 22); c.lineTo(ex - (dx / dl) * 16, ey - (dy / dl) * 16); c.stroke()
      // 地球(带倾斜轴与光照)
      c.save(); c.translate(ex, ey)
      var gr = c.createLinearGradient(-16, 0, 16, 0)
      gr.addColorStop(0, '#2563eb'); gr.addColorStop(0.55, '#3b82f6'); gr.addColorStop(1, '#1e3a8a')
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, 16, 0, Math.PI * 2); c.fill()
      c.strokeStyle = '#333'; c.lineWidth = 1.4
      c.beginPath(); c.moveTo(-8, -20); c.lineTo(8, 20); c.stroke()  // 地轴倾斜 66.5°
      c.restore()
      if (o.annotations.label) {
        c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
        c.fillText(info[pos][0] + ' · ' + info[pos][1] + ' · ' + info[pos][2], 16, 22)
      }
      if (o.annotations.light) {
        c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
        c.fillText('黄线: 太阳直射光线; 深色半面为夜半球', 16, H - 14)
      }
    },
    'geo-water': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var stage = Math.min(4, Math.max(0, p.stage || 0))
      var t = o.t || 0
      // 海(左) 陆(右)
      c.fillStyle = '#bfdbfe'; c.fillRect(0, H * 0.6, W * 0.42, H * 0.36)
      c.fillStyle = '#d9d2c4'; c.fillRect(W * 0.42, H * 0.72, W * 0.58, H * 0.24)
      c.fillStyle = '#2563eb'; c.font = '11.5px sans-serif'; c.textAlign = 'center'
      c.fillText('海洋', W * 0.21, H * 0.92); c.fillText('陆地', W * 0.72, H * 0.94)
      function arrow(x1, y1, x2, y2, label, on, dash) {
        c.strokeStyle = on ? '#dc2626' : '#93c5fd'; c.lineWidth = on ? 2.6 : 1.4
        if (dash) c.setLineDash([5, 4])
        c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.setLineDash([])
        var a = Math.atan2(y2 - y1, x2 - x1)
        c.fillStyle = c.strokeStyle
        c.save(); c.translate(x2, y2); c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.lineTo(-8, -4.5); c.lineTo(-8, 4.5); c.closePath(); c.fill(); c.restore()
        c.fillStyle = on ? '#b91c1c' : '#666'
        c.fillText(label, (x1 + x2) / 2, (y1 + y2) / 2 - 8)
      }
      var onAll = stage === 0
      arrow(W * 0.2, H * 0.55, W * 0.2, H * 0.42, '蒸发', onAll || stage === 1, true)
      arrow(W * 0.28, H * 0.38, W * 0.58, H * 0.33, '水汽输送', onAll || stage === 2)
      arrow(W * 0.62, H * 0.30, W * 0.62, H * 0.55, '降水', onAll || stage === 3, true)
      arrow(W * 0.66, H * 0.78, W * 0.46, H * 0.82, '径流', onAll || stage === 4)
      var drift = Math.sin(t * 1.5) * 6
      c.fillStyle = '#93c5fd'
      for (var i = 0; i < 4; i++) {
        c.beginPath(); c.arc(W * 0.32 + i * 30 + drift, H * 0.3 - i * 4, 8, 0, Math.PI * 2)
        c.fill()
      }
      c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
      c.fillText('环节 ' + stage + (onAll ? '(全部显示)' : '(红色高亮)'), 16, 22)
      c.fillText('海陆间循环: 太阳能驱动, 陆地水资源不断更新', 16, 42)
    },
    'math-quadratic': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var cx = W / 2, cy = H / 2
      var unit = Math.min(W, H) / 12
      // 坐标系
      c.strokeStyle = '#999'; c.lineWidth = 1
      c.beginPath(); c.moveTo(12, cy); c.lineTo(W - 12, cy); c.moveTo(cx, 12); c.lineTo(cx, H - 12); c.stroke()
      c.fillStyle = '#999'; c.font = '10.5px sans-serif'; c.textAlign = 'right'
      for (var g = -5; g <= 5; g++) {
        if (!g) continue
        c.beginPath(); c.arc(cx + g * unit, cy, 1.6, 0, Math.PI * 2); c.fill()
        c.fillText(String(g), cx + g * unit - 3, cy + 13)
      }
      // 对照 y=x²
      if (o.annotations.base) {
        c.strokeStyle = '#cbd5e1'; c.lineWidth = 2; c.setLineDash([5, 4])
        c.beginPath()
        for (var x = -5; x <= 5; x += 0.1) {
          var y = x * x
          if (y > 5.5) continue
          var px = cx + x * unit, py = cy - y * unit
          if (x === -5) c.moveTo(px, py)
          else c.lineTo(px, py)
        }
        c.stroke(); c.setLineDash([])
      }
      // 目标抛物线
      var a = p.a || 1, h = p.h || 0, k = p.k || 0
      c.strokeStyle = '#c22920'; c.lineWidth = 2.6
      c.beginPath()
      for (var x2 = -6; x2 <= 6; x2 += 0.08) {
        var y2 = a * (x2 - h) * (x2 - h) + k
        if (Math.abs(y2) > 6) continue
        var px2 = cx + x2 * unit, py2 = cy - y2 * unit
        if (x2 === -6) c.moveTo(px2, py2)
        else c.lineTo(px2, py2)
      }
      c.stroke()
      // 顶点与对称轴
      if (o.annotations.vertex) {
        c.fillStyle = '#c22920'; c.beginPath(); c.arc(cx + h * unit, cy - k * unit, 4, 0, Math.PI * 2); c.fill()
        c.strokeStyle = '#f59e0b'; c.setLineDash([4, 3]); c.lineWidth = 1.4
        c.beginPath(); c.moveTo(cx + h * unit, 14); c.lineTo(cx + h * unit, H - 14); c.stroke(); c.setLineDash([])
        c.fillStyle = '#333'; c.font = '12px sans-serif'; c.textAlign = 'left'
        c.fillText('顶点 (' + h + ', ' + k + ') · 对称轴 x=' + h, 16, 22)
        c.fillText('开口: ' + (a > 0 ? '向上' : '向下') + (Math.abs(Math.abs(a) - 1) < 0.01 ? '(标准)' : (Math.abs(a) > 1 ? '(更窄)' : '(更宽)')), 16, 42)
      }
      c.fillStyle = '#333'; c.font = 'bold 13px sans-serif'; c.textAlign = 'right'
      c.fillText('y = ' + a + '(x' + (h >= 0 ? '−' : '+') + Math.abs(h) + ')² ' + (k >= 0 ? '+ ' : '− ') + Math.abs(k), W - 16, 22)
    },
    'math-transform': function (canvas, item, p, o) {
      var c = canvas.getContext('2d')
      var W = canvas.width, H = canvas.height
      c.clearRect(0, 0, W, H)
      var cx = W / 2, cy = H / 2, u = Math.min(W, H) / 14
      var mode = Math.min(2, Math.max(0, p.mode || 0))
      var amount = p.amount || 45
      // 网格
      c.strokeStyle = '#eee'; c.lineWidth = 1
      for (var g = -8; g <= 8; g++) {
        c.beginPath(); c.moveTo(cx + g * u, 10); c.lineTo(cx + g * u, H - 10); c.stroke()
        c.beginPath(); c.moveTo(10, cy + g * u); c.lineTo(W - 10, cy + g * u); c.stroke()
      }
      c.strokeStyle = '#999'
      c.beginPath(); c.moveTo(12, cy); c.lineTo(W - 12, cy); c.moveTo(cx, 12); c.lineTo(cx, H - 12); c.stroke()
      // 原图形: L 形
      var shape = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3]]
      function poly(xs, color, dashed, label) {
        c.strokeStyle = color; c.fillStyle = color + '33'; c.lineWidth = 2.2
        if (dashed) c.setLineDash([5, 4])
        c.beginPath()
        for (var i = 0; i < xs.length; i++) {
          var px = cx + xs[i][0] * u, py = cy - xs[i][1] * u
          if (i) c.lineTo(px, py)
          else c.moveTo(px, py)
        }
        c.closePath(); c.fill(); c.stroke(); c.setLineDash([])
        if (label) { c.fillStyle = color; c.font = '11.5px sans-serif'; c.textAlign = 'left'; c.fillText(label, cx + xs[0][0] * u + 6, cy - xs[0][1] * u - 6) }
      }
      poly(shape, '#333', false, '原图')
      var moved
      if (mode === 0) {
        var d = (amount / 45) * 1.2
        moved = shape.map(function (pt) { return [pt[0] + d, pt[1] + d] })
      } else if (mode === 1) {
        moved = shape.map(function (pt) { return [-pt[0], pt[1]] })
      } else {
        var r = (amount * Math.PI) / 180
        moved = shape.map(function (pt) {
          return [pt[0] * Math.cos(r) - pt[1] * Math.sin(r), pt[0] * Math.sin(r) + pt[1] * Math.cos(r)]
        })
      }
      poly(moved, '#c22920', false, '变换后')
      if (o.annotations.trail) {
        c.strokeStyle = '#f59e0b'; c.setLineDash([3, 3]); c.lineWidth = 1.4
        c.beginPath(); c.moveTo(cx, cy - u * 3.4); c.lineTo(cx + moved[2][0] * u, cy - moved[2][1] * u); c.stroke(); c.setLineDash([])
      }
      c.fillStyle = '#333'; c.font = '12.5px sans-serif'; c.textAlign = 'left'
      var names = ['平移(沿 45° 方向移动 ' + amount + '° 档)', '轴对称(关于 y 轴翻折)', '旋转(绕原点旋转 ' + amount + '°)']
      c.fillText(names[mode], 16, 22)
      c.fillText('变换前后图形全等(形状大小不变)', 16, 42)
    },
  },
}
