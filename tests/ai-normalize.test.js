'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const {
  extractJson,
  cleanText,
  normalizeMap,
  normalizeSubs
} = require('../core/ai')

function assertErrorCode(fn, code) {
  assert.throws(fn, (err) => {
    assert.equal(err.code, code)
    return true
  })
}

test('extractJson：合法 JSON 对象原样解析', () => {
  assert.deepEqual(extractJson('{"branches":[{"text":"A"}]}'), {
    branches: [{ text: 'A' }]
  })
})

test('extractJson：剥离 Markdown json 代码围栏', () => {
  const text = ['```json', '{"a":1}', '```'].join('\n')
  assert.deepEqual(extractJson(text), { a: 1 })
})

test('extractJson：忽略 JSON 前后的解释文字', () => {
  assert.deepEqual(extractJson('下面是结果：\n{"a":{"b":2}}\n以上。'), {
    a: { b: 2 }
  })
})

test('extractJson：没有对象时抛 NOT_JSON', () => {
  assertErrorCode(() => extractJson('只有文字，没有结构'), 'NOT_JSON')
  assertErrorCode(() => extractJson(''), 'NOT_JSON')
  assertErrorCode(() => extractJson(null), 'NOT_JSON')
  assertErrorCode(() => extractJson('[1,2]'), 'NOT_JSON')
})

test('extractJson：花括号存在但内容损坏时抛 PARSE', () => {
  assertErrorCode(() => extractJson('{bad}'), 'PARSE')
})

test('cleanText：去掉列表符号、压缩空白并限制长度', () => {
  assert.equal(cleanText('  - 1. 项目 背景  ', 18), '项目 背景')
  assert.equal(cleanText('• 要点一', 20), '要点一')
  assert.equal(cleanText('  多个   空格  ', 20), '多个 空格')
  assert.equal(cleanText('1) 需求分析', 20), '需求分析')
  assert.equal(cleanText('（一）背景', 20), '背景')
  assert.equal(cleanText('一、目标', 20), '目标')
})

test('cleanText：不误删内容开头的年份、3D、1.5 倍', () => {
  assert.equal(cleanText('2024年规划', 20), '2024年规划')
  assert.equal(cleanText('3D打印', 20), '3D打印')
  assert.equal(cleanText('1.5倍增长', 20), '1.5倍增长')
})

test('cleanText：空值返回空字符串', () => {
  assert.equal(cleanText('', 18), '')
  assert.equal(cleanText(null, 18), '')
  assert.equal(cleanText(undefined, 18), '')
})

test('normalizeMap：兼容 text/name/title 与 subs/children/nodes', () => {
  const result = normalizeMap({
    branches: [
      { text: '  1. 项目 背景 ', subs: ['- 目标', ' 范围 ', '', 'a', 'b', 'c'] },
      { name: '需求分析', children: [{ text: '用户' }, '场景'] },
      { title: '方案设计', nodes: ['架构'] },
      { text: '' },
      { text: '风险', subs: 'not-array' }
    ]
  })
  assert.deepEqual(result, {
    branches: [
      { text: '项目 背景', subs: ['目标', '范围', 'a', 'b', 'c'] },
      { text: '需求分析', subs: ['用户', '场景'] },
      { text: '方案设计', subs: ['架构'] },
      { text: '风险', subs: [] }
    ]
  })
})

test('normalizeMap：直接传数组也接受字符串分支', () => {
  assert.deepEqual(normalizeMap(['背景', { text: '目标', subs: ['可量化'] }]), {
    branches: [
      { text: '背景', subs: [] },
      { text: '目标', subs: ['可量化'] }
    ]
  })
})

test('normalizeMap：分支最多 6 个、子点最多 5 个、文字按上限截断', () => {
  const branches = Array.from({ length: 8 }, () => ({
    text: '分'.repeat(30),
    subs: Array.from({ length: 8 }, () => '点'.repeat(30))
  }))
  const result = normalizeMap({ branches })
  assert.equal(result.branches.length, 6)
  assert.equal(result.branches[0].text.length, 18)
  assert.equal(result.branches[0].subs.length, 5)
  assert.equal(result.branches[0].subs[0].length, 20)
})

test('normalizeMap：有效分支不足 2 个时抛 BRANCHES_EMPTY', () => {
  assertErrorCode(() => normalizeMap({ branches: [{ text: '只有一个' }] }), 'BRANCHES_EMPTY')
  assertErrorCode(() => normalizeMap({ branches: [] }), 'BRANCHES_EMPTY')
  assertErrorCode(() => normalizeMap({ branches: [{ text: '' }, { text: '有效' }] }), 'BRANCHES_EMPTY')
  assertErrorCode(() => normalizeMap(null), 'BRANCHES_EMPTY')
})

test('normalizeSubs：过滤空项并最多保留 6 个', () => {
  assert.deepEqual(normalizeSubs({ subs: ['- 一', ' 二 ', '', '三', '四', '五', '六', '七'] }), [
    '一',
    '二',
    '三',
    '四',
    '五',
    '六'
  ])
})

test('normalizeSubs：兼容 children 与对象/字符串混用', () => {
  assert.deepEqual(normalizeSubs({ children: [{ name: '甲' }, { text: '乙' }, '丙', { name: '' }, ''] }), [
    '甲',
    '乙',
    '丙'
  ])
})

test('normalizeSubs：每个要点最多 20 个字符', () => {
  const result = normalizeSubs({ subs: ['点'.repeat(30)] })
  assert.equal(result[0].length, 20)
})

test('normalizeSubs：没有有效要点时抛 SUBS_EMPTY', () => {
  assertErrorCode(() => normalizeSubs({ subs: [] }), 'SUBS_EMPTY')
  assertErrorCode(() => normalizeSubs({}), 'SUBS_EMPTY')
  assertErrorCode(() => normalizeSubs(null), 'SUBS_EMPTY')
  assertErrorCode(() => normalizeSubs({ subs: '不是数组' }), 'SUBS_EMPTY')
})