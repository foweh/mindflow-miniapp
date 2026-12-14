const styles = [
  { key: 'logic', name: '逻辑图', color: '#EE7B5C' },
  { key: 'tree', name: '树状图', color: '#7BAE7F' },
  { key: 'org', name: '组织架构', color: '#7B9FE0' },
  { key: 'flow', name: '流程图', color: '#C58BE0' },
  { key: 'timeline', name: '时间轴', color: '#E0A458' },
  { key: 'bubble', name: '气泡图', color: '#E07B9A' }
]

const recentMaps = [
  {
    id: 'math',
    title: '考研数学冲刺计划',
    meta: '16 个节点 · 2 小时前',
    badge: '最近编辑',
    progress: 68,
    branches: ['高等数学', '线性代数', '概率论', '真题训练']
  },
  {
    id: 'intern',
    title: '暑期实习项目复盘',
    meta: '18 个节点 · 昨天',
    badge: '工作',
    progress: 82,
    branches: ['实习目标', '项目内容', '复盘收获', '下一步计划']
  },
  {
    id: 'contest',
    title: '三创赛路演结构',
    meta: '9 个节点 · 12 月 11 日',
    badge: '竞赛',
    progress: 45,
    branches: ['项目背景', '核心痛点', '产品方案', '商业模式']
  }
]

const templates = [
  { id: 't1', title: '论文开题', tag: '学习', color: '#FFE4D9' },
  { id: 't2', title: '需求分析', tag: '软件工程', color: '#E4EEFF' },
  { id: 't3', title: '答辩提纲', tag: '竞赛', color: '#E8F3E4' },
  { id: 't4', title: '活动策划', tag: '工作', color: '#F6E8FF' }
]

const outline = [
  { id: 'root', text: '考研数学', level: 0 },
  { id: 'b1', text: '高等数学', level: 1 },
  { id: 'b2', text: '线性代数', level: 1 },
  { id: 'b3', text: '概率论', level: 1 },
  { id: 'b4', text: '真题训练', level: 1 }
]

module.exports = {
  styles,
  recentMaps,
  templates,
  outline
}