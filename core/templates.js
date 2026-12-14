const CATEGORIES = ['全部', '学习', '工作', '生活', '创作']

const TONE_POOL = ['#EE7B5C', '#7BAE7F', '#7B9FE0', '#C58BE0', '#E0A458', '#E07B9A']

const SLOTS = [
  { x: 20, y: 25 },
  { x: 80, y: 25 },
  { x: 22, y: 75 },
  { x: 78, y: 75 },
  { x: 50, y: 14 },
  { x: 50, y: 86 },
  { x: 14, y: 50 },
  { x: 86, y: 50 }
]

const TEMPLATES = [
  {
    id: 't1',
    title: '论文开题',
    category: '学习',
    tag: '学术写作',
    color: '#FFE4D9',
    rootText: '论文开题',
    branches: ['选题背景', '研究现状', '研究方法', '预期成果']
  },
  {
    id: 't2',
    title: '需求分析',
    category: '工作',
    tag: '软件工程',
    color: '#E4EEFF',
    rootText: '需求分析',
    branches: ['用户角色', '功能清单', '业务流程', '约束条件']
  },
  {
    id: 't3',
    title: '答辩提纲',
    category: '学习',
    tag: '竞赛答辩',
    color: '#E8F3E4',
    rootText: '答辩提纲',
    branches: ['项目背景', '核心方案', '创新点', '成果数据', '总结展望']
  },
  {
    id: 't4',
    title: '活动策划',
    category: '工作',
    tag: '校园活动',
    color: '#F6E8FF',
    rootText: '活动策划',
    branches: ['活动目标', '流程安排', '物料预算', '宣传渠道']
  },
  {
    id: 't5',
    title: '旅行攻略',
    category: '生活',
    tag: '出行计划',
    color: '#FFF3D9',
    rootText: '旅行攻略',
    branches: ['行程安排', '交通住宿', '景点清单', '预算清单']
  },
  {
    id: 't6',
    title: '读书笔记',
    category: '学习',
    tag: '阅读整理',
    color: '#FFE9EC',
    rootText: '读书笔记',
    branches: ['核心观点', '精彩摘录', '个人感悟', '行动清单']
  },
  {
    id: 't7',
    title: '故事大纲',
    category: '创作',
    tag: '写作构思',
    color: '#E9F1FF',
    rootText: '故事大纲',
    branches: ['人物设定', '背景世界观', '情节主线', '冲突高潮']
  },
  {
    id: 't8',
    title: '月度预算',
    category: '生活',
    tag: '理财记账',
    color: '#EAF6EC',
    rootText: '月度预算',
    branches: ['固定支出', '可变支出', '储蓄目标', '记账复盘']
  }
]

function findTemplate(id) {
  return TEMPLATES.filter((item) => item.id === id)[0] || null
}

function buildSeed(tpl) {
  if (!tpl) return null
  const branches = tpl.branches.map((text, index) => {
    const slot = SLOTS[index % SLOTS.length]
    return {
      id: 'tpl' + tpl.id + '-' + index,
      text,
      x: slot.x,
      y: slot.y,
      tone: TONE_POOL[index % TONE_POOL.length],
      shape: 'card',
      size: 12,
      bold: false
    }
  })
  return {
    title: tpl.title,
    rootText: tpl.rootText || tpl.title,
    branches
  }
}

module.exports = {
  CATEGORIES,
  TEMPLATES,
  TONE_POOL,
  SLOTS,
  findTemplate,
  buildSeed
}
