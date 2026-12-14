'use strict'

const test = require('node:test')
const assert = require('node:assert')
const { performance } = require('node:perf_hooks')
const { parseOutline, MAX_CHARS } = require('../core/outline-parser')

function findNode(root, text) {
  const walk = (node) => {
    if (node.text === text) return node
    for (let i = 0; i < (node.children || []).length; i += 1) {
      const hit = walk(node.children[i])
      if (hit) return hit
    }
    return null
  }
  return walk(root)
}

test('Markdown 标题：# / ## / ### / #### 推导父子层级', () => {
  const text = [
    '# 数据结构课程',
    '## 线性表',
    '### 顺序表',
    '### 链表',
    '## 树',
    '### 二叉树',
    '#### 遍历方式'
  ].join('\n')
  const result = parseOutline(text)
  assert.equal(result.error, undefined)
  assert.equal(result.root.text, '数据结构课程')
  assert.equal(result.root.children.length, 2)
  assert.equal(result.root.children[0].text, '线性表')
  assert.equal(result.root.children[0].children.length, 2)
  assert.equal(result.root.children[1].text, '树')
  assert.equal(result.root.children[1].children[0].text, '二叉树')
  assert.equal(result.stats.format, 'markdown')
  assert.ok(result.stats.depth >= 3)
})

test('无序列表：- / * / + 混用', () => {
  const text = ['- 早餐', '* 午餐', '+ 晚餐'].join('\n')
  const result = parseOutline(text)
  assert.equal(result.error, undefined)
  assert.deepEqual(
    result.root.children.map((node) => node.text),
    ['早餐', '午餐', '晚餐']
  )
  assert.equal(result.stats.format, 'bullet')
})

test('有序列表：1. / 1) / 1.1 / 1.1.1 按编号推导层级', () => {
  const text = [
    '1. 项目背景',
    '2. 需求分析',
    '2.1 用户画像',
    '2.1.1 学生群体',
    '2.2 竞品对比',
    '3) 方案设计'
  ].join('\n')
  const result = parseOutline(text)
  assert.equal(result.error, undefined)
  const root = result.root
  assert.equal(root.children[0].text, '项目背景')
  assert.equal(root.children[1].text, '需求分析')
  const sub = root.children[1].children[0]
  assert.equal(sub.text, '用户画像')
  assert.equal(sub.children[0].text, '学生群体')
  assert.equal(root.children[1].children[1].text, '竞品对比')
  assert.equal(root.children[2].text, '方案设计')
  assert.equal(result.stats.format, 'ordered')
})

test('中文序号：一、 / （一） / 二、 / 1、', () => {
  const text = [
    '一、活动目的',
    '（一）提升参与度',
    '（二）扩大宣传',
    '二、活动安排',
    '1、时间地点',
    '2、人员分工'
  ].join('\n')
  const result = parseOutline(text)
  assert.equal(result.error, undefined)
  const purpose = findNode(result.root, '活动目的')
  assert.ok(purpose)
  assert.equal(purpose.children[0].text, '提升参与度')
  assert.equal(purpose.children[1].text, '扩大宣传')
  assert.ok(findNode(result.root, '活动安排'))
  assert.ok(findNode(result.root, '时间地点'))
  assert.ok(findNode(result.root, '人员分工'))
  assert.equal(result.stats.format, 'cn-index')
})

test('缩进：Tab、2 空格、4 空格混用可归一化', () => {
  const text = [
    '总览',
    '  模块一',
    '    子项一',
    '  模块二',
    '\t子项二'
  ].join('\n')
  const result = parseOutline(text)
  assert.equal(result.error, undefined)
  const overview = result.root.children[0]
  assert.equal(overview.text, '总览')
  const moduleOne = overview.children[0]
  assert.equal(moduleOne.text, '模块一')
  assert.equal(moduleOne.children[0].text, '子项一')
  assert.ok(findNode(result.root, '模块二'))
  assert.ok(findNode(result.root, '子项二'))
})

test('空行分段；纯段落降级为节点，不丢内容', () => {
  const text = ['第一段开场白。', '', '第二段补充说明。', '第三段收尾。'].join('\n')
  const result = parseOutline(text)
  assert.equal(result.error, undefined)
  assert.equal(result.root.children.length, 3)
  assert.deepEqual(
    result.root.children.map((node) => node.text),
    ['第一段开场白。', '第二段补充说明。', '第三段收尾。']
  )
  assert.equal(result.stats.format, 'paragraph')
})

test('混合输入：标题 + 列表 + 有序编号 + 缩进共存', () => {
  const text = [
    '# 三创赛路演',
    '## 项目介绍',
    '- 痛点：手动排版累',
    '- 方案：粘贴大纲一键成图',
    '1. 市场分析',
    '  1.1 目标用户',
    '  1.2 竞品差异',
    '## 团队分工',
    '（一）产品设计',
    '（二）技术开发'
  ].join('\n')
  const result = parseOutline(text)
  assert.equal(result.error, undefined)
  assert.equal(result.root.text, '三创赛路演')
  const intro = result.root.children[0]
  assert.equal(intro.text, '项目介绍')
  assert.equal(intro.children.length, 2)
  const market = result.root.children[1]
  assert.equal(market.text, '市场分析')
  assert.equal(market.children[0].text, '目标用户')
  assert.equal(result.root.children[2].text, '团队分工')
  const team = result.root.children[2]
  assert.equal(team.children[0].text, '产品设计')
  assert.ok(result.stats.nodes >= 10)
})

test('空输入返回 EMPTY，不抛异常', () => {
  const cases = ['', '   ', '\n\n', null, undefined]
  cases.forEach((value) => {
    const result = parseOutline(value)
    assert.equal(result.code, 'EMPTY')
    assert.ok(result.error.indexOf('空') > -1)
  })
})

test('超长输入返回 TOO_LONG 并给出中文提示', () => {
  const longText = '要点一。'.repeat(Math.floor(MAX_CHARS / 3) + 10)
  const result = parseOutline(longText)
  assert.equal(result.code, 'TOO_LONG')
  assert.ok(result.error.indexOf('上限') > -1)
})

test('超长标题与节点文本被截断到可渲染长度', () => {
  const result = parseOutline('# ' + '题'.repeat(120) + '\n- ' + '点'.repeat(500))
  assert.equal(result.error, undefined)
  assert.equal(result.root.text.length, 60)
  assert.equal(result.root.children[0].text.length, 200)
})

test('全角空格、CRLF、行首尾空格、加粗与行内代码被清理', () => {
  const text = '　# **课程笔记**　\r\n\r\n  - `队列` 先进先出  \r\n  - **栈** 后进先出\r\n'
  const result = parseOutline(text)
  assert.equal(result.error, undefined)
  assert.equal(result.root.text, '课程笔记')
  assert.equal(result.root.children[0].text, '队列 先进先出')
  assert.equal(result.root.children[1].text, '栈 后进先出')
})

test('真实课程笔记样例（约 500 字）解析为多层树', () => {
  const note = [
    '# 数据结构课程笔记（第七周）',
    '## 一、树与二叉树',
    '- 树是一种分层的非线性结构，由根节点、子树和边组成。',
    '- 二叉树每个节点最多有两个孩子，分别称为左子树和右子树。',
    '## 二、二叉树遍历',
    '1. 前序遍历：根 → 左 → 右，适合复制树结构。',
    '2. 中序遍历：左 → 根 → 右，二叉搜索树可得有序序列。',
    '3. 后序遍历：左 → 右 → 根，适合释放整棵树。',
    '3.1 递归实现思路',
    '  3.1.1 先递归处理左子树',
    '  3.1.2 再递归处理右子树',
    '## 三、课堂练习',
    '（一）给出一棵二叉树，写出三种遍历序列。',
    '（二）根据前序与中序序列，还原整棵二叉树。',
    '## 四、课后作业',
    '1、完成课本第 42 页习题 1 到 5。',
    '2、整理本周笔记，准备下周小测。'
  ].join('\n')
  const result = parseOutline(note)
  assert.equal(result.error, undefined)
  assert.equal(result.root.text, '数据结构课程笔记（第七周）')
  assert.ok(result.root.children.length >= 4)
  const recursion = findNode(result.root, '递归实现思路')
  assert.ok(recursion)
  assert.equal(recursion.children.length, 2)
  assert.ok(result.stats.depth >= 3)
  assert.ok(result.stats.lines >= 12)
})

test('性能：500–2000 字文本解析耗时低于 100ms', () => {
  const parts = []
  for (let i = 1; i <= 40; i += 1) {
    parts.push(i + '. 章节要点 ' + i)
    parts.push('  1.' + i + ' 细节说明 ' + i)
  }
  const text = parts.join('\n')
  assert.ok(text.length >= 500 && text.length <= 2000, '样例字数应在 500–2000 之间')

  const rounds = 20
  const start = performance.now()
  for (let i = 0; i < rounds; i += 1) {
    parseOutline(text)
  }
  const average = (performance.now() - start) / rounds
  const first = parseOutline(text)
  assert.equal(first.error, undefined)
  assert.ok(average < 100, '平均解析耗时应低于 100ms，实测 ' + average.toFixed(2) + 'ms')
})

test('恶意长串不会触发表格式回溯卡死', () => {
  const samples = [
    '1.'.repeat(8000),
    '（一）'.repeat(4000),
    '一、'.repeat(6000)
  ]
  samples.forEach((text) => {
    const start = performance.now()
    const result = parseOutline(text)
    const elapsed = performance.now() - start
    assert.ok(result, '解析器必须返回结果')
    assert.ok(elapsed < 200, '恶意输入解析耗时应低于 200ms，实测 ' + elapsed.toFixed(2) + 'ms')
  })
})
