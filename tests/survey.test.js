/**
 * survey.test.js —— 使用调查题库校验
 */

const test = require('node:test')
const assert = require('node:assert/strict')
const Survey = require('../core/survey')

const FULL = {
  scene: '学习 / 备考',
  feature: 'AI 生成整图',
  like: '排版好看',
  improve: '模板数量',
  price: '19.9 元买断'
}

test('调查：5 题全部选择后才允许提交', () => {
  assert.equal(Survey.QUESTIONS.length, 5)
  assert.equal(Survey.isComplete({}), false)
  assert.equal(Survey.isComplete(Object.assign({}, FULL, { price: '' })), false)
  assert.equal(Survey.isComplete(FULL), true)
  assert.equal(Survey.countAnswered(FULL), 5)
})

test('调查：选项之外的答案不算完成', () => {
  const wrong = Object.assign({}, FULL, { scene: '随便写的' })
  assert.equal(Survey.isComplete(wrong), false)
  assert.equal(Survey.countAnswered(wrong), 4)
})