/**
 * survey.js —— 使用调查题库（纯数据，页面只负责渲染和收集）
 */

const QUESTIONS = [
  {
    id: 'scene',
    title: '你主要用 MindFlow 做什么？',
    options: ['学习 / 备考', '工作汇报', '教学 / 培训', '个人整理', '其他']
  },
  {
    id: 'feature',
    title: '你最常用哪个功能？',
    options: ['AI 生成整图', 'AI 扩写分支', '导出分享图', '协作房间', '模板']
  },
  {
    id: 'like',
    title: '这次体验最满意的是什么？',
    options: ['生成速度', '排版好看', '操作简单', '导出干净', '还没感觉']
  },
  {
    id: 'improve',
    title: '哪里最需要改进？',
    options: ['AI 内容质量', '模板数量', '导出格式', '价格与额度', '稳定性']
  },
  {
    id: 'price',
    title: '你更愿意选哪个档位？',
    options: ['9.9 元单月', '19.9 元买断', '暂不付费', '还不确定']
  }
]

function isComplete(answers) {
  const data = answers || {}
  return QUESTIONS.every((q) => q.options.indexOf(data[q.id]) > -1)
}

function countAnswered(answers) {
  const data = answers || {}
  return QUESTIONS.filter((q) => q.options.indexOf(data[q.id]) > -1).length
}

module.exports = {
  QUESTIONS,
  isComplete,
  countAnswered
}