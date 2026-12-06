// 模拟面试题库(纯静态预置, 零 AI 消耗)
// ------------------------------------------------------------------
// 面向深圳中考的 4 类口头表达场景: 道法情境说理 / 实验步骤口述 / 英语自我介绍与问答 / 综合自述。
// 设计原则: 题目与评分点全部预置本地, 学生作答全程不上传;
// 交卷后仅发起一次 /api/ai/mock-grade 评分请求; AI 不可用时用同一套评分点做本地自评兜底。
// 4 场景 × 2 难度 × 每难度 2 套 × 每套 3 题 = 48 题。
// kpIds 为各套关联的真实知识点 uid(见对照表), 用于「加入闪卡」等联动。
window.WGZX_MOCK = {
  version: 1,
  generatedAt: 'mock-bank-seed-v1 · 2026 深圳中考口头表达训练',

  // 面试官人设: strictness 同时用于「几格填充」可视化(0.6→3 格 / 0.8→4 格 / 0.95→5 格)
  personas: {
    gentle: { id: 'gentle', name: '温和', strictness: 0.6, desc: '鼓励为主, 点到为止' },
    standard: { id: 'standard', name: '标准', strictness: 0.8, desc: '按中考标准给分' },
    stress: { id: 'stress', name: '压力', strictness: 0.95, desc: '会质疑模糊表述, 要求举例' },
  },

  scenes: [
    // ================= 1. 道法 · 情境说理 =================
    {
      id: 'mock-df',
      name: '道法·情境说理',
      desc: '给一个真实情境, 口头说清「看法＋理由＋做法」: 诚信、规则、网络生活、生命安全等中考高频情境。',
      icon: 'scale',
      subject: '道德与法治',
      levels: { '基础': ['mock-df-b1', 'mock-df-b2'], '进阶': ['mock-df-a1', 'mock-df-a2'] },
      sets: [
        {
          id: 'mock-df-b1',
          level: '基础',
          name: '诚信与规则',
          intro: '一套 3 题, 约 8 分钟',
          kpIds: ['politics-10-3', 'politics-10-1', 'politics-2-4'],
          questions: [
            {
              id: 'q1',
              q: '情境: 期中考试你发现同桌在传抄答案, 老师误以为是你。请说出你的看法和做法。',
              points: [
                '指出诚信的重要性(对人守信、对事负责, 是安身立命之本)',
                '从规则与公平角度分析传抄答案的危害',
                '给出恰当的处理方式(先与同桌沟通, 再向老师说明真相)',
                '表达有条理、语气得体, 先讲看法再讲做法',
              ],
              followups: [
                { id: 'q1-f1', q: '如果传答案的是你最好的朋友, 你还会向老师说明吗? 为什么?' },
                { id: 'q1-f2', q: '如果老师不听你解释, 坚持认为是你传的答案, 你会怎么做?' },
              ],
              wordLimit: 150,
            },
            {
              id: 'q2',
              q: '情境: 好朋友让你把周末作业借给他「参考一下」, 还说「就这一次, 不算作弊」。你会怎么回应? 说出你的理由。',
              points: [
                '表明婉拒的态度, 并说明诚信是个人安身立命之本',
                '指出抄作业既违反规则、也不利于他真正学会',
                '给出替代性帮助(讲思路、陪他一起完成)',
                '表达真诚有礼, 不伤友谊',
              ],
              followups: [
                { id: 'q2-f1', q: '他事后生气地说你「不够朋友」。你怎么看友谊与原则的关系?' },
              ],
              wordLimit: 150,
            },
            {
              id: 'q3',
              q: '情境: 班级接力赛排棒次, 实力最强的同学想让自己多跑一棒, 理由是「这样班级才能拿名次」。作为队长, 你怎么处理?',
              points: [
                '指出竞争要遵守规则、公平参与',
                '分析集体荣誉与规则意识并不矛盾',
                '给出具体做法(共同商定排棒标准、说明理由、服从安排)',
                '表达有理有据, 不生硬指责',
              ],
              followups: [
                { id: 'q3-f1', q: '如果按规则排棒次最后没拿到名次, 有同学抱怨你, 你怎么回应?' },
              ],
              wordLimit: 150,
            },
          ],
        },
        {
          id: 'mock-df-b2',
          level: '基础',
          name: '网络生活',
          intro: '一套 3 题, 约 8 分钟',
          kpIds: ['politics-9-2', 'politics-9-3', 'politics-9-4'],
          questions: [
            {
              id: 'q1',
              q: '情境: 家人微信群里常有人转发「惊天秘密」「速看马上删」之类的养生文章, 长辈还提醒你照着做。说说你会怎么看待和应对。',
              points: [
                '说明网络信息良莠不齐、谣言扰乱秩序的危害',
                '给出辨识谣言的方法(看信源、看证据、多方求证)',
                '给出得体的沟通做法(耐心提醒长辈、推荐权威渠道)',
                '表达分点清晰、不居高临下',
              ],
              followups: [
                { id: 'q1-f1', q: '如果你提醒后长辈不高兴, 觉得你「不懂事」, 你会怎么说?' },
              ],
              wordLimit: 160,
            },
            {
              id: 'q2',
              q: '情境: 同班一位同学沉迷手机游戏, 成绩下滑还常熬夜, 他的家长向你求助。说说你对「网络利与弊」的看法, 并给他两条具体建议。',
              points: [
                '辩证分析网络的两面性(便利生活、推动进步 / 陷阱与沉迷)',
                '指出沉迷网络对学习、身心与社交的危害',
                '给出可操作的建议(约定时间、找替代活动、请人监督等)',
                '表达层次分明, 看法与建议分开说',
              ],
              followups: [
                { id: 'q2-f1', q: '如果他反问你「你也天天刷短视频, 凭什么管我」, 你怎么回答?' },
              ],
              wordLimit: 160,
            },
            {
              id: 'q3',
              q: '情境: 你拍的一段同学摔倒的视频, 被人配上嘲笑文案发到班级群, 被拍的同学很难过。说说你的看法和你打算怎么做。',
              points: [
                '指出这是网络暴力, 侵犯他人人格尊严权与名誉权',
                '分析网络暴力对受害者与班集体的危害',
                '给出做法(要求删除、安慰同学、必要时报告老师)',
                '表达有同理心, 立场明确',
              ],
              followups: [
                { id: 'q3-f1', q: '发视频的同学说「只是开玩笑, 玩不起吗」。你怎么反驳?' },
              ],
              wordLimit: 160,
            },
          ],
        },
        {
          id: 'mock-df-a1',
          level: '进阶',
          name: '生命安全与自护',
          intro: '一套 3 题, 约 10 分钟',
          kpIds: ['politics-4-1', 'politics-4-2', 'politics-6-2'],
          questions: [
            {
              id: 'q1',
              q: '情境: 周末同学约你去野外水库游泳, 说「人多互相有照应, 不会有事」。说说你的看法和做法。',
              points: [
                '指出野外游泳的危险, 明确拒绝的态度',
                '用「生命至上、敬畏生命」的道理说明为什么不能去',
                '给出安全替代方案(去有救生员的正规泳池)',
                '给出智慧救援常识(大声呼救、报警、用工具, 不盲目下水)',
              ],
              followups: [
                { id: 'q1-f1', q: '如果有同学已经下水遇险, 你会怎么救援? 为什么不能手拉手施救?' },
              ],
              wordLimit: 180,
            },
            {
              id: 'q2',
              q: '情境: 地铁里有人突然晕倒, 周围有人围观拍摄却没人上前。说说你会怎么做, 并说明理由。',
              points: [
                '体现生命至上、关怀他人的价值取向',
                '给出行动顺序(判断环境安全、大声呼救、拨打 120、寻求站务人员)',
                '指出只围观拍摄而不施救的不当之处',
                '表达沉着、有条理',
              ],
              followups: [
                { id: 'q2-f1', q: '有人说「扶人有风险, 会被讹」。你怎么看待这种顾虑?' },
              ],
              wordLimit: 180,
            },
            {
              id: 'q3',
              q: '情境: 期中成绩公布, 你退步明显, 情绪低落, 还对家人发了脾气。说说你会怎样调节自己的情绪。',
              points: [
                '说明情绪需要合理表达与管理, 迁怒他人不可取',
                '至少说出两种调节方法并结合情境(深呼吸冷静、运动宣泄、向人倾诉、换个角度看问题)',
                '体现对家人的理解与主动沟通、道歉的意识',
                '表达真诚具体, 不空喊口号',
              ],
              followups: [
                { id: 'q3-f1', q: '如果你的好朋友也考砸了, 情绪比你还糟, 你会怎么开导他?' },
              ],
              wordLimit: 180,
            },
          ],
        },
        {
          id: 'mock-df-a2',
          level: '进阶',
          name: '公平正义与规则意识',
          intro: '一套 3 题, 约 10 分钟',
          kpIds: ['politics-10-1', 'politics-16-3', 'politics-25-2', 'politics-10-4'],
          questions: [
            {
              id: 'q1',
              q: '情境: 班级要修订《班级公约》, 有同学认为「规则就是用来限制自由的, 条款越少越好」。请说说你对「自由与规则」的看法。',
              points: [
                '指出社会规则划定了自由的边界, 自由不是随心所欲',
                '说明规则是享有自由的保障(如红绿灯保障通行)',
                '对班级公约修订提出合理建议(民主讨论、共同遵守)',
                '观点明确、说理有例子',
              ],
              followups: [
                { id: 'q1-f1', q: '有同学提议「迟到不用扣分, 每人每月免罚三次」。你赞同吗? 为什么?' },
              ],
              wordLimit: 180,
            },
            {
              id: 'q2',
              q: '情境: 学校只有一个市级评优名额, 班主任想直接指定, 有同学建议全班投票决定。说说你的看法。',
              points: [
                '从权利公平、机会公平、规则公平的角度分析评优该怎么定',
                '比较「直接指定」与「全班投票」各自的利弊',
                '给出更完善的方案(公开标准＋民主程序相结合)',
                '表达客观理性, 不偏袒任何一方',
              ],
              followups: [
                { id: 'q2-f1', q: '如果最终你落选了, 而且你觉得评选过程不公, 你会怎么做?' },
              ],
              wordLimit: 180,
            },
            {
              id: 'q3',
              q: '情境: 放学路上你看到有人当街拦住一位低年级同学索要零花钱, 周围没有成年人。说说你会怎么做, 并说明理由。',
              points: [
                '表明守护正义、见义「智」为的态度',
                '给出具体策略(记住特征、大声呼救、报警或找成年人)',
                '说明未成年人施救要先保证自身安全',
                '表达果敢且讲策略, 理由充分',
              ],
              followups: [
                { id: 'q3-f1', q: '有人说「多一事不如少一事, 旁观也是一种选择」。你怎么评价?' },
              ],
              wordLimit: 180,
            },
          ],
        },
      ],
    },

    // ================= 2. 实验 · 步骤口述 =================
    {
      id: 'mock-lab',
      name: '实验·步骤口述',
      desc: '像实验员一样开口说: 氧气制取、粗盐提纯、显微镜使用、电路连接——评分点即关键步骤与规范术语。',
      icon: 'flask',
      subject: '理科实验',
      levels: { '基础': ['mock-lab-b1', 'mock-lab-b2'], '进阶': ['mock-lab-a1', 'mock-lab-a2'] },
      sets: [
        {
          id: 'mock-lab-b1',
          level: '基础',
          name: '氧气的实验室制取',
          intro: '一套 3 题, 约 8 分钟',
          subject: '化学',
          kpIds: ['chemistry-17-3', 'chemistry-2-3', 'chemistry-13-1'],
          questions: [
            {
              id: 'q1',
              q: '口述: 用加热高锰酸钾的方法制取并收集一瓶氧气, 从检查装置到结束实验的完整操作流程。',
              points: [
                '按「查—装—定—点—收—离—熄」顺序口述全流程',
                '说清试管口放一团棉花、试管口略向下倾斜及各自原因',
                '说清排水法收集的操作与验满方法',
                '使用规范术语(气密性检查、预热、余热等)',
              ],
              followups: [
                { id: 'q1-f1', q: '为什么先把导管撤离水面, 再熄灭酒精灯? 说反了会怎样?' },
              ],
              wordLimit: 200,
            },
            {
              id: 'q2',
              q: '口述: 改用过氧化氢溶液和二氧化锰制取氧气, 说明发生装置的选择与操作要点。',
              points: [
                '指出选固液常温型发生装置, 并说明依据(反应物状态与反应条件)',
                '说清加药品的顺序与液封(先固体后液体、长颈漏斗下端插入液面以下)',
                '说明该方案不需加热、安全节能、便于控制速率的优点',
                '说明二氧化锰是催化剂, 反应前后质量和化学性质不变',
              ],
              followups: [
                { id: 'q2-f1', q: '如果反应太快不好收集, 你会怎么控制速率?' },
                { id: 'q2-f2', q: '怎样检验收集到的气体是氧气?' },
              ],
              wordLimit: 180,
            },
            {
              id: 'q3',
              q: '口述: 排水法与向上排空气法收集氧气各依据什么性质? 「验满」和「检验」有什么区别?',
              points: [
                '排水法依据: 氧气不易溶于水且不与水反应',
                '向上排空气法依据: 密度比空气大, 导管须伸到集气瓶底部',
                '验满(带火星木条放瓶口)与检验(木条伸入瓶内复燃)的位置区分清楚',
                '术语准确、表达流畅',
              ],
              followups: [
                { id: 'q3-f1', q: '收集到的氧气不纯, 可能是哪些操作造成的?' },
              ],
              wordLimit: 160,
            },
          ],
        },
        {
          id: 'mock-lab-b2',
          level: '基础',
          name: '粗盐提纯',
          intro: '一套 3 题, 约 8 分钟',
          subject: '化学',
          kpIds: ['chemistry-17-1', 'chemistry-11-7', 'chemistry-1-3'],
          questions: [
            {
              id: 'q1',
              q: '口述: 粗盐提纯中「溶解与过滤」两步的规范操作。',
              points: [
                '溶解: 称量粗盐、量取水、用玻璃棒搅拌加速溶解',
                '制作过滤器: 滤纸对折两次成锥形, 用水润湿使其紧贴漏斗内壁',
                '过滤按「一贴、二低、三靠」逐条说清',
                '说出玻璃棒在过滤中起引流作用',
              ],
              followups: [
                { id: 'q1-f1', q: '过滤后滤液仍然浑浊, 可能是什么原因? 下一步怎么做?' },
              ],
              wordLimit: 200,
            },
            {
              id: 'q2',
              q: '口述: 蒸发结晶的规范操作, 并说明什么时候停止加热、为什么。',
              points: [
                '把滤液倒入蒸发皿, 用酒精灯加热',
                '边加热边用玻璃棒不断搅拌, 并说明原因(防止局部温度过高液滴飞溅)',
                '当出现较多固体时停止加热, 用余热蒸干',
                '固体冷却后转移、称量, 计算产率',
              ],
              followups: [
                { id: 'q2-f1', q: '蒸发时液滴飞溅, 产率会偏高还是偏低? 还有哪类失误会导致同方向的误差?' },
              ],
              wordLimit: 180,
            },
            {
              id: 'q3',
              q: '口述: 玻璃棒在粗盐提纯的三步操作中各起什么作用? 请完整说明, 并说说产率偏低的常见原因。',
              points: [
                '溶解时搅拌, 加速溶解',
                '过滤时引流, 防止液体溅出',
                '蒸发时搅拌, 防止局部过热造成液滴飞溅',
                '产率偏低原因至少两条(溶解不充分、滤液溅出、蒸发飞溅、转移损失)',
              ],
              followups: [
                { id: 'q3-f1', q: '如果滤液浑浊就直接蒸发, 产率会偏高还是偏低? 为什么?' },
              ],
              wordLimit: 180,
            },
          ],
        },
        {
          id: 'mock-lab-a1',
          level: '进阶',
          name: '显微镜的使用',
          intro: '一套 3 题, 约 10 分钟',
          subject: '生物',
          kpIds: ['biology-2-1', 'biology-11-3'],
          questions: [
            {
              id: 'q1',
              q: '口述: 使用显微镜观察装片的完整过程(取镜安放→对光→观察→整理复原)。',
              points: [
                '对光: 低倍物镜对准通光孔、选较大光圈、调反光镜至视野白亮',
                '把装片放在载物台上, 标本正对通光孔中心',
                '下降镜筒时眼睛从侧面看物镜, 防止压碎装片',
                '先用粗准焦螺旋找到物像, 再用细准焦螺旋调清晰',
              ],
              followups: [
                { id: 'q1-f1', q: '对光时什么时候用平面镜, 什么时候用凹面镜?' },
              ],
              wordLimit: 200,
            },
            {
              id: 'q2',
              q: '口述: 从低倍镜换用高倍镜观察的规范步骤与注意事项。',
              points: [
                '先在低倍镜下找到目标, 并移到视野中央',
                '直接转动转换器换高倍物镜(不升高镜筒)',
                '换用较大光圈(或凹面反光镜)增加亮度',
                '只调细准焦螺旋, 严禁转动粗准焦螺旋',
              ],
              followups: [
                { id: 'q2-f1', q: '换高倍镜后视野有什么变化? (亮度、细胞数目、细胞体积)' },
                { id: 'q2-f2', q: '视野中物像在左前方, 应向哪个方向移动装片? 为什么?' },
              ],
              wordLimit: 180,
            },
            {
              id: 'q3',
              q: '口述: 视野中出现污点, 怎么判断它在装片上、物镜上还是目镜上? 并说明显微镜成像的特点。',
              points: [
                '转动目镜, 污点动, 说明污点在目镜上',
                '移动装片, 污点动, 说明污点在装片上',
                '两者都不动, 说明污点在物镜上',
                '说明成倒像(上下颠倒、左右相反), 放大倍数＝目镜倍数×物镜倍数',
              ],
              followups: [
                { id: 'q3-f1', q: '视野中看到的字母是「b」, 实物是什么?' },
              ],
              wordLimit: 160,
            },
          ],
        },
        {
          id: 'mock-lab-a2',
          level: '进阶',
          name: '电路的连接',
          intro: '一套 3 题, 约 10 分钟',
          subject: '物理',
          kpIds: ['physics-15-4', 'physics-15-3', 'physics-16-4'],
          questions: [
            {
              id: 'q1',
              q: '口述: 按电路图把两个小灯泡串联接入电路的连接步骤与注意事项。',
              points: [
                '连接电路时开关必须断开',
                '沿电流方向从电源正极出发依次连接各元件',
                '导线必须接在接线柱上, 导线不交叉',
                '闭合开关前检查电路, 防止电源短路',
              ],
              followups: [
                { id: 'q1-f1', q: '闭合开关后两灯都不亮, 你按什么顺序排查故障?' },
              ],
              wordLimit: 200,
            },
            {
              id: 'q2',
              q: '口述: 连接并联电路, 要求开关 S 在干路控制两灯、S1 只控制灯 L1。说说怎么连, 并说明开关位置与控制对象的关系。',
              points: [
                '判断两灯并联、S 接在干路上',
                'S1 与 L1 串联在同一条支路中',
                '先连一条支路, 再在节点处并接另一条支路, 最后接入电源与开关',
                '说清「开关与用电器串联, 控制所在支路」的规律',
              ],
              followups: [
                { id: 'q2-f1', q: '闭合 S 后 L1 亮、L2 不亮, 故障可能出在哪里? 依据是什么?' },
              ],
              wordLimit: 180,
            },
            {
              id: 'q3',
              q: '口述: 把电流表和电压表接入电路, 测通过灯 L1 的电流和它两端的电压, 要注意什么?',
              points: [
                '电流表串联在 L1 所在支路, 电压表并联在 L1 两端',
                '电流从电表正接线柱流入、负接线柱流出, 选择合适量程',
                '严禁电流表直接接在电源两端',
                '说明滑动变阻器「一上一下」接入, 闭合开关前滑到阻值最大端',
              ],
              followups: [
                { id: 'q3-f1', q: '闭合开关前为什么要把滑动变阻器调到阻值最大?' },
              ],
              wordLimit: 200,
            },
          ],
        },
      ],
    },

    // ================= 3. 英语 · 自我介绍与问答 =================
    {
      id: 'mock-eng',
      name: '英语·自我介绍与问答',
      desc: '英文口头自我介绍与常见追问: 学校生活、爱好、观点表达。请用英文作答, 语音输入请说英语。',
      icon: 'languages',
      subject: '英语',
      lang: 'en-US',
      levels: { '基础': ['mock-eng-b1', 'mock-eng-b2'], '进阶': ['mock-eng-a1', 'mock-eng-a2'] },
      sets: [
        {
          id: 'mock-eng-b1',
          level: '基础',
          name: 'Self-Introduction Basics',
          intro: '一套 3 题, 约 8 分钟',
          subject: '英语',
          kpIds: ['english-21-2', 'english-27-1', 'english-28-3'],
          questions: [
            {
              id: 'q1',
              q: 'Topic: Introduce yourself in English. Include your name, age, grade and school. (请用英文作答, 60 词左右; 中文提示: 姓名、年龄、年级、学校)',
              points: [
                '完整覆盖姓名、年龄、年级、学校四个信息',
                '句型完整正确(My name is... / I am ... years old / I study at...)',
                'be 动词与一般现在时使用正确',
                '表达自然连贯, 无明显中式硬译',
              ],
              followups: [
                { id: 'q1-f1', q: 'Follow-up: Where are you from? Do you like your school? Why? (请用英文作答)' },
                { id: 'q1-f2', q: 'Follow-up: How do you usually go to school? How long does it take? (请用英文作答)' },
              ],
              wordLimit: 60,
            },
            {
              id: 'q2',
              q: 'Topic: Introduce your family in English. Who are they? What do they do? (请用英文作答, 60 词左右; 中文提示: 家庭成员与职业)',
              points: [
                '完整介绍家庭成员(人数、身份、职业)',
                '正确使用 This is my... / There are ... people in my family',
                '职业表达与第三人称单数动词形式正确',
                '用一句家庭感受收尾(如 I love my family.)',
              ],
              followups: [
                { id: 'q2-f1', q: 'Follow-up: Who do you get along best with in your family? Why? (请用英文作答)' },
              ],
              wordLimit: 60,
            },
            {
              id: 'q3',
              q: 'Topic: Talk about your hobbies. What do you like doing in your free time? (请用英文作答, 60 词左右; 中文提示: 兴趣爱好及原因)',
              points: [
                '明确说出爱好(like doing / enjoy / be interested in)',
                '说明频率或场合(twice a week, after school...)',
                '给出喜欢的理由(because...)',
                '词数达标、表达连贯',
              ],
              followups: [
                { id: 'q3-f1', q: 'Follow-up: How long have you kept this hobby? (请用英文作答, 可用 for / since)' },
              ],
              wordLimit: 60,
            },
          ],
        },
        {
          id: 'mock-eng-b2',
          level: '基础',
          name: 'School Life Q&A',
          intro: '一套 3 题, 约 8 分钟',
          subject: '英语',
          kpIds: ['english-27-1', 'english-28-3', 'english-21-3'],
          questions: [
            {
              id: 'q1',
              q: "Topic: What's your favorite subject? Why do you like it? (请用英文作答, 80 词左右; 中文提示: 最喜欢的学科及理由)",
              points: [
                '直接回应问题, 给出学科名称',
                '用 because / so 给出至少两条理由',
                '提到相关细节(老师、课堂活动、自己的进步)',
                '表达连贯, 无长时间停顿',
              ],
              followups: [
                { id: 'q1-f1', q: 'Follow-up: Which subject do you find most difficult? What do you do about it? (请用英文作答)' },
              ],
              wordLimit: 80,
            },
            {
              id: 'q2',
              q: 'Topic: Describe your school day. When does it start? What do you usually do after class? (请用英文作答, 80—90 词; 中文提示: 学校一天的安排)',
              points: [
                '时间表达正确(at 7:30, from ... to ...)',
                '用一般现在时描述日常安排',
                '至少两句课后活动的描述',
                '句式有变化(频率副词、连词各至少一处)',
              ],
              followups: [
                { id: 'q2-f1', q: 'Follow-up: What would you like to change about your school day? Why? (请用英文作答)' },
              ],
              wordLimit: 90,
            },
            {
              id: 'q3',
              q: 'Topic: Talk about your best friend at school. What is he or she like? What do you often do together? (请用英文作答, 80 词左右; 中文提示: 好朋友的特点与共同活动)',
              points: [
                '介绍朋友的基本信息与性格',
                '正确使用形容词描述人物(friendly, helpful...)',
                '说明常一起做的活动及感受',
                '词数达标、表达自然',
              ],
              followups: [
                { id: 'q3-f1', q: 'Follow-up: What makes a good friend? Give one or two ideas. (请用英文作答)' },
              ],
              wordLimit: 80,
            },
          ],
        },
        {
          id: 'mock-eng-a1',
          level: '进阶',
          name: 'Opinions & Reasons',
          intro: '一套 3 题, 约 10 分钟',
          subject: '英语',
          kpIds: ['english-31-4', 'english-20-3'],
          questions: [
            {
              id: 'q1',
              q: 'Topic: Some students think mobile phones should be banned at school. What is your opinion? Give at least two reasons. (请用英文作答, 约 100 词; 中文提示: 表明观点＋两条理由)',
              points: [
                '明确表态(In my opinion, ... / I think ...)',
                '用连接词组织两条理由(First, ... What is more, ...)',
                '有总结句(In a word, ... / In short, ...)',
                '理由具体, 不空泛',
              ],
              followups: [
                { id: 'q1-f1', q: 'Follow-up: What would you do if your classmate used a phone in class? (请用英文作答)' },
              ],
              wordLimit: 100,
            },
            {
              id: 'q2',
              q: 'Topic: Your school is planning a study trip. Where do you suggest going in Shenzhen? Why? (请用英文作答, 约 100 词; 中文提示: 推荐一个深圳研学地点并说明理由)',
              points: [
                '明确给出推荐地点',
                '说明至少两条理由(interesting / famous / educational...)',
                '给出具体活动建议(visit, see, learn ...)',
                '表达有条理, 使用建议句型(We could ... / I suggest ...)',
              ],
              followups: [
                { id: 'q2-f1', q: 'Follow-up: What should students prepare for the trip? (请用英文作答)' },
              ],
              wordLimit: 100,
            },
            {
              id: 'q3',
              q: 'Topic: Do you prefer reading paper books or e-books? Compare the two and give your choice. (请用英文作答, 约 100 词; 中文提示: 比较两者并给出选择)',
              points: [
                '两边都有提及, 并明确做出选择',
                '使用比较表达(but / while / compared with ...)',
                '给出个人理由与具体例子',
                '观点句与总结句完整',
              ],
              followups: [
                { id: 'q3-f1', q: 'Follow-up: Recommend one book you like. What is it about? (请用英文作答)' },
              ],
              wordLimit: 100,
            },
          ],
        },
        {
          id: 'mock-eng-a2',
          level: '进阶',
          name: 'Free Talk & Future',
          intro: '一套 3 题, 约 10 分钟',
          subject: '英语',
          kpIds: ['english-28-3', 'english-31-4'],
          questions: [
            {
              id: 'q1',
              q: 'Topic: My dream. What do you want to be in the future? How will you make it come true? (请用英文作答, 约 100 词; 中文提示: 梦想职业＋实现路径)',
              points: [
                '说清梦想或目标职业',
                '给出实现路径, 至少两步(work harder, keep practicing ...)',
                '正确使用将来时或 be going to 结构',
                '有结尾展望句(I believe ...)',
              ],
              followups: [
                { id: 'q1-f1', q: 'Follow-up: Which subject will help you most? Why? (请用英文作答)' },
              ],
              wordLimit: 100,
            },
            {
              id: 'q2',
              q: 'Topic: Retell a book or a story you read recently. What is it about? What do you learn from it? (请用英文作答, 约 100 词; 中文提示: 复述一本书或故事＋收获)',
              points: [
                '说出书名或故事名, 并用一两句概括主要内容',
                '按顺序复述关键情节(First ... then ... finally ...)',
                '说明收获或感受',
                '动词过去式使用正确',
              ],
              followups: [
                { id: 'q2-f1', q: 'Follow-up: Which character do you like best? Why? (请用英文作答)' },
              ],
              wordLimit: 100,
            },
            {
              id: 'q3',
              q: 'Topic: Shenzhen is your city. Introduce one place in Shenzhen to a foreign friend. What is it and why is it special? (请用英文作答, 约 100 词; 中文提示: 向外国朋友介绍一个深圳地点)',
              points: [
                '明确介绍地点及其位置或特点',
                '说明特别之处(历史、现代、活动等)',
                '给出建议活动(you can visit / see ...)',
                '表达热情自然, 有招呼语',
              ],
              followups: [
                { id: 'q3-f1', q: 'Follow-up: What local food would you like to share with the friend? (请用英文作答)' },
              ],
              wordLimit: 100,
            },
          ],
        },
      ],
    },

    // ================= 4. 综合 · 自述 1 分钟 =================
    {
      id: 'mock-gen',
      name: '综合·自述 1 分钟',
      desc: '一分钟结构化口头自述: 介绍一本名著、一次实验经历、一个深圳地标的历史——练内容组织、细节与表达。',
      icon: 'globe',
      subject: '综合',
      levels: { '基础': ['mock-gen-b1', 'mock-gen-b2'], '进阶': ['mock-gen-a1', 'mock-gen-a2'] },
      sets: [
        {
          id: 'mock-gen-b1',
          level: '基础',
          name: '名著自述',
          intro: '一套 3 题, 约 8 分钟',
          subject: '语文',
          kpIds: ['chinese-36-2', 'chinese-36-6', 'chinese-36-7', 'chinese-38-2'],
          questions: [
            {
              id: 'q1',
              q: '一分钟自述: 向同学介绍《西游记》。要求说清作者与体裁、主要情节、一个人物形象, 并给出你的推荐理由。',
              points: [
                '交代作者与体裁(吴承恩, 长篇神魔小说)',
                '概括主要情节(大闹天宫、西天取经、九九八十一难)',
                '结合具体情节分析一个人物形象',
                '给出推荐理由, 有开场有收尾',
              ],
              followups: [
                { id: 'q1-f1', q: '如果只能推荐一个情节给没读过的同学, 你选哪个? 为什么?' },
              ],
              wordLimit: 200,
            },
            {
              id: 'q2',
              q: '一分钟自述: 介绍《水浒传》中的一位好汉。要求说清他的绰号、两个相关情节和性格特点。',
              points: [
                '说清人物姓名与绰号',
                '用两个具体情节支撑性格分析',
                '情节细节准确, 不张冠李戴',
                '表达流畅, 限时一分钟内说完',
              ],
              followups: [
                { id: 'q2-f1', q: '有人说「官逼民反」是《水浒传》的主线, 你怎么理解?' },
              ],
              wordLimit: 200,
            },
            {
              id: 'q3',
              q: '一分钟自述: 介绍《骆驼祥子》中祥子的「三起三落」, 并说说这一形象给你的启示。',
              points: [
                '按顺序说清三起三落(买车—被抢—攒钱—被敲诈—再买车—卖车葬妻)',
                '概括祥子前后的变化(勤劳坚忍变得麻木堕落)',
                '点出造成悲剧的社会原因',
                '给出自己的阅读启示',
              ],
              followups: [
                { id: 'q3-f1', q: '老舍为什么给祥子起「骆驼」这个外号? 它象征什么?' },
              ],
              wordLimit: 200,
            },
          ],
        },
        {
          id: 'mock-gen-b2',
          level: '基础',
          name: '实验经历自述',
          intro: '一套 3 题, 约 8 分钟',
          subject: '化学',
          kpIds: ['chemistry-17-3', 'chemistry-17-1', 'physics-26-5'],
          questions: [
            {
              id: 'q1',
              q: '一分钟自述: 复述你做过的一次「实验室制取氧气」实验: 目的、步骤、结果, 以及一个失误或注意点。',
              points: [
                '交代实验目的与所用药品',
                '按操作顺序复述主要步骤',
                '描述实验现象或结果',
                '说出一个注意点或失误教训',
              ],
              followups: [
                { id: 'q1-f1', q: '如果重做一次, 你会在哪一步改进? 怎么改?' },
              ],
              wordLimit: 200,
            },
            {
              id: 'q2',
              q: '一分钟自述: 复述一次「粗盐提纯」实验经历, 重点说清操作步骤与产率结果。',
              points: [
                '四步操作顺序完整(溶解—过滤—蒸发—计算产率)',
                '说出关键规范(一贴二低三靠、搅拌防飞溅等)',
                '给出产率数据或大概范围',
                '有一次误差分析',
              ],
              followups: [
                { id: 'q2-f1', q: '你们组的产率比别的组低, 最可能的原因是什么?' },
              ],
              wordLimit: 200,
            },
            {
              id: 'q3',
              q: '一分钟自述: 复述一次「用天平和量筒测固体密度」的实验经历。',
              points: [
                '说清测量思路(先测质量、再量体积、代入 ρ＝m/V)',
                '描述天平与量筒的使用要点(左物右码、读数视线)',
                '给出测量结果或表达式',
                '指出一处误差来源或改进办法',
              ],
              followups: [
                { id: 'q3-f1', q: '如果先测体积再测质量, 对结果会有什么影响? 为什么?' },
              ],
              wordLimit: 200,
            },
          ],
        },
        {
          id: 'mock-gen-a1',
          level: '进阶',
          name: '深圳地标与城市历史',
          intro: '一套 3 题, 约 10 分钟',
          subject: '历史',
          kpIds: ['history-16-7', 'history-16-3', 'politics-17-1', 'geography-21-4'],
          questions: [
            {
              id: 'q1',
              q: '一分钟自述: 向外地同学介绍深圳的一座地标建筑(如平安金融中心、地王大厦、市民中心、莲花山公园), 说清它的位置、来历和城市意义。',
              points: [
                '交代地标位置与建成年代或背景',
                '说出它与改革开放的关联(深圳速度、经济特区窗口)',
                '用一个细节或数据增强真实感',
                '有开场有收尾, 条理清晰',
              ],
              followups: [
                { id: 'q1-f1', q: '如果同学问「为什么深圳能从小渔村变成大都市」, 你会用哪三点回答?' },
              ],
              wordLimit: 200,
            },
            {
              id: 'q2',
              q: '一分钟自述: 介绍深圳「经济特区」的来历——为什么设立、什么时候设立、起了什么作用。',
              points: [
                '说清设立时间(1980 年 8 月)与改革开放背景',
                '说明特区「试验田」「窗口」的作用',
                '举出具体例证(土地拍卖第一槌、「三天一层楼」的深圳速度)',
                '落到对全国对外开放格局的意义',
              ],
              followups: [
                { id: 'q2-f1', q: '深圳经济特区与上海浦东新区有什么不同?' },
              ],
              wordLimit: 200,
            },
            {
              id: 'q3',
              q: '一分钟自述: 介绍深圳在粤港澳大湾区中的角色, 说清湾区的基本构成和深圳承担的功能。',
              points: [
                '说出湾区的基本构成(珠三角九市＋香港、澳门)',
                '点明深圳的定位(创新之城、科技产业中心)',
                '举出具体产业或企业例证',
                '表达有数据或细节支撑',
              ],
              followups: [
                { id: 'q3-f1', q: '作为深圳学生, 你觉得大湾区会给你未来的专业选择带来哪些机会?' },
              ],
              wordLimit: 200,
            },
          ],
        },
        {
          id: 'mock-gen-a2',
          level: '进阶',
          name: '综合进阶自述',
          intro: '一套 3 题, 约 10 分钟',
          subject: '语文',
          kpIds: ['chinese-38-2', 'chinese-36-6', 'geography-21-4', 'chemistry-11-7'],
          questions: [
            {
              id: 'q1',
              q: '一分钟自述: 用「总—分—总」结构介绍一本你最想推荐的名著, 要求有观点、有情节、有理由。',
              points: [
                '观点句先行, 明确推荐立场',
                '用两个具体情节或细节支撑观点',
                '结尾回扣推荐理由',
                '详略得当, 限时一分钟内完成',
              ],
              followups: [
                { id: 'q1-f1', q: '如果只给你 15 秒, 你会怎么向别人推荐这本书?' },
              ],
              wordLimit: 200,
            },
            {
              id: 'q2',
              q: '一分钟自述: 讲一次你印象最深的实验失误——发生了什么、怎么发现的、怎么解决、学到了什么。',
              points: [
                '完整叙述失误经过, 时间线清晰',
                '分析失误原因',
                '说清解决或补救的过程',
                '总结一条可迁移的经验教训',
              ],
              followups: [
                { id: 'q2-f1', q: '这次经历改变了你做实验的哪个习惯?' },
              ],
              wordLimit: 200,
            },
            {
              id: 'q3',
              q: '一分钟自述: 假如你是小导游, 要带外校同学走一条「深圳一日研学路线」。请介绍路线安排和每一站的理由。',
              points: [
                '路线安排有时间顺序, 合理可行',
                '每一站有一句理由或看点',
                '至少一处与历史、科技或文化关联',
                '有开场白和结束语, 口吻得体',
              ],
              followups: [
                { id: 'q3-f1', q: '如果当天下雨, 你的备用方案是什么?' },
              ],
              wordLimit: 200,
            },
          ],
        },
      ],
    },
  ],
}
