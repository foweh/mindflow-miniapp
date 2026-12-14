'use strict'

const test = require('node:test')
const assert = require('node:assert')
const Model = require('../core/canvas-model')

const branches = [
  {
    id: 'b1',
    text: '高等数学',
    x: 100,
    y: 50,
    tone: '#EE7B5C',
    subs: ['极限', '导数'],
    collapsed: false,
    size: 13,
    bold: false,
    shape: 'card'
  },
  {
    id: 'b2',
    text: '线性代数',
    x: 50,
    y: 0,
    tone: '#7B9FE0',
    subs: ['矩阵'],
    collapsed: true,
    size: 13,
    bold: false,
    shape: 'card'
  }
]

test('withMetrics：按画布尺寸计算连线的像素长度与角度', () => {
  const result = Model.withMetrics(branches, { width: 800, height: 600 })
  assert.equal(result[0].lineW, 400)
  assert.equal(result[0].lineAngle, 0)
  assert.equal(result[1].lineW, 300)
  assert.equal(result[1].lineAngle, -90)
  assert.equal(result[0].text, '高等数学')
  assert.notEqual(result[0], branches[0])
})

test('buildOutlineRows：按折叠状态生成根 / 分支 / 子节点', () => {
  const rows = Model.buildOutlineRows({
    rootText: '考研数学',
    branches,
    rootCollapsed: false,
    query: ''
  })
  assert.deepEqual(
    rows.map((row) => row.kind + ':' + row.text),
    ['root:考研数学', 'branch:高等数学', 'sub:极限', 'sub:导数', 'branch:线性代数']
  )
  assert.equal(rows[0].count, 2)
  assert.equal(rows[4].collapsed, true)
})

test('buildOutlineRows：搜索时展开命中路径，并过滤不相关分支', () => {
  const rows = Model.buildOutlineRows({
    rootText: '考研数学',
    branches,
    rootCollapsed: true,
    query: '矩阵'
  })
  assert.deepEqual(
    rows.map((row) => row.kind + ':' + row.text),
    ['root:考研数学', 'branch:线性代数', 'sub:矩阵']
  )
})

test('buildOutlineRows：根节点收起且无搜索词时只返回根', () => {
  const rows = Model.buildOutlineRows({
    rootText: '考研数学',
    branches,
    rootCollapsed: true,
    query: ''
  })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].kind, 'root')
})

test('getSub / getBranch：按约定 id 找到子节点，非法 id 返回 null', () => {
  assert.equal(Model.getBranch(branches, 'b1').text, '高等数学')
  assert.equal(Model.getBranch(branches, 'missing'), undefined)
  assert.deepEqual(Model.getSub(branches, 'b1-1'), {
    branch: branches[0],
    index: 1,
    text: '导数'
  })
  assert.equal(Model.getSub(branches, 'b1-9'), null)
  assert.equal(Model.getSub(branches, 'b2-0').text, '矩阵')
  assert.equal(Model.getSub(branches, 'b1-x'), null)
})

test('summarize / makeSnapshot：统计口径一致，快照与页面数据隔离', () => {
  const stats = Model.summarize('考研数学', branches)
  assert.equal(stats.nodeCount, 6)
  assert.equal(stats.wordCount, 18)

  const snapshot = Model.makeSnapshot({
    title: '计划',
    rootText: '考研数学',
    rootTone: '#000',
    rootSize: 20,
    rootBold: true,
    rootCollapsed: false,
    branches,
    notes: { root: '备注' },
    activeStyle: 'logic'
  })
  snapshot.branches[0].text = '被修改'
  snapshot.notes.root = '被修改'
  assert.equal(branches[0].text, '高等数学')
  assert.equal(snapshot.branches.length, 2)
})