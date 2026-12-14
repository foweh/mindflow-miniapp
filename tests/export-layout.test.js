/**
 * export-layout.test.js —— 分享图版式纯函数白盒测试
 * 覆盖：长标题换行、超长节点收缩、10+ 子节点、空导图、单节点、导出尺寸与标题兜底。
 * 运行：node --test tests/export-layout.test.js
 */

const test = require('node:test')
const assert = require('node:assert/strict')
const Export = require('../core/export-image')
const { resolveTheme, DEFAULT_THEME_KEY } = require('../core/share-themes')

const THEME = resolveTheme(DEFAULT_THEME_KEY)

function layout(model, designWidth) {
  return Export.computeShareLayout(Export.normalizeModel(model), THEME, { designWidth })
}

function assertNoTruncation(placed, original) {
  const joined = placed.lines.join('')
  assert.equal(joined, original, '节点文字不得被裁剪或丢弃')
}

test('会员导出可关闭水印，免费版默认保留', () => {
  const model = { title: '水印', rootText: '水印', branches: [{ id: 'b1', text: '分支', subs: [] }] }
  const free = layout(model, 393)
  assert.equal(free.footer.showWatermark, true)

  const member = Export.computeShareLayout(Export.normalizeModel(model), THEME, {
    designWidth: 393,
    showWatermark: false
  })
  assert.equal(member.footer.showWatermark, false)
})

test('长标题按宽度自动换行，且逐字保留不截断', () => {
  const longTitle = '2026 年春季学期软件工程专业课程设计与三创赛备赛整体推进计划安排'
  const result = layout({ title: longTitle, rootText: '备赛计划', branches: [] }, 393)

  assert.ok(result.title.lines.length >= 2, '长标题应折成至少两行')
  const joined = result.title.lines.join('')
  assert.equal(joined, longTitle, '标题逐字保留，无截断')
  const lineWidth = result.title.lines.map((line) => Export.measureText(line, result.title.fontSize))
  assert.ok(lineWidth.every((w) => w <= result.title.width), '每行宽度不得超出内容区')
  assert.ok(result.height > 0)
})

test('超长节点文字收缩字号并换行，卡片内文字完整', () => {
  const longNode = '围绕用户调研原型迭代需求分析竞品对比技术选型与排期落地的完整链路复盘'
  const result = layout({ title: '复盘', rootText: '复盘', branches: [{ id: 'n1', text: longNode, subs: [] }] }, 393)

  assert.equal(result.nodes.length, 1)
  const node = result.nodes[0]
  assertNoTruncation(node, longNode)
  assert.ok(node.fontSize <= THEME.fonts.branch, '塞不下时字号应收缩')
  assert.ok(node.w <= THEME.layout.branchCardMaxW, '卡片宽度不得超过上限')
  assert.ok(node.h > 0)
})

test('10+ 子节点分支全部入图，连线数与节点数一致', () => {
  const branches = Array.from({ length: 12 }, (_, index) => ({
    id: 'b' + index,
    text: '分支主题 ' + (index + 1),
    subs: ['要点 ' + (index + 1)]
  }))
  const result = layout({ title: '十二分支', rootText: '十二分支', branches }, 393)

  assert.equal(result.nodes.length, 12)
  assert.equal(result.connectors.length, 12)
  assert.ok(result.height > 393, '节点多时高度应自适应增长')
  result.nodes.forEach((node, index) => {
    assertNoTruncation(node, branches[index].text)
    assert.equal(node.subs.length, 1)
  })
})

test('空导图只保留标题与根节点，版式不崩', () => {
  const result = layout({ title: '空白导图', rootText: '', branches: [] }, 393)

  assert.equal(result.nodes.length, 0)
  assert.equal(result.connectors.length, 0)
  assert.ok(result.height > 0)
  assert.ok(result.root.lines.join('').length > 0, '根节点应有兜底文案')
})

test('单节点导图：根节点 + 一个分支卡片', () => {
  const result = layout({ title: '单节点', rootText: '中心主题', branches: [{ id: 'b1', text: '唯一分支', subs: [] }] }, 393)

  assert.equal(result.nodes.length, 1)
  assert.equal(result.connectors.length, 1)
  assertNoTruncation(result.nodes[0], '唯一分支')
})

test('标题兜底：空标题使用默认分享文案', () => {
  assert.equal(Export.resolveShareTitle(''), Export.FALLBACK_TITLE)
  assert.equal(Export.resolveShareTitle('   '), Export.FALLBACK_TITLE)
  assert.equal(Export.resolveShareTitle('我的导图'), '我的导图')
})

test('导出尺寸：手机宽 ≥ 视口 ×2，PC 宽 ≥ 2880，倍率 ≥ 2', () => {
  const mobile = Export.resolveExportSize({ viewportWidth: 393, device: 'mobile', dpr: 2 })
  assert.equal(mobile.designWidth, 393)
  assert.ok(mobile.scale >= 2)
  assert.ok(mobile.width >= 393 * 2, '手机导出像素宽 ≥ 786')

  const pc = Export.resolveExportSize({ viewportWidth: 1440, device: 'pc', dpr: 2 })
  assert.ok(pc.scale >= 2)
  assert.ok(pc.width >= 2880, 'PC 导出像素宽 ≥ 2880')

  const pcNarrow = Export.resolveExportSize({ viewportWidth: 800, device: 'pc', dpr: 2 })
  assert.ok(pcNarrow.width >= 2880, 'PC 窄视口也按最低 1440 设计宽导出')
})

test('normalizeModel 规整缺失字段，subs 缺省为空数组', () => {
  const model = Export.normalizeModel({ title: '  规整  ', rootText: '  根  ', branches: [{ id: 'x', text: '  节点 ' }] })
  assert.equal(model.title, '规整')
  assert.equal(model.root.text, '根')
  assert.equal(model.branches[0].text, '节点')
  assert.deepEqual(model.branches[0].subs, [])
})

test('缩略图变换：内容高度不足时原尺寸铺满，不放大', () => {
  const short = layout({ title: '短图', rootText: '中心', branches: [{ id: 'b1', text: '一个分支', subs: [] }] }, 1000)
  const transform = Export.computeThumbTransform(short, 1000, 1250)
  assert.equal(transform.fit, 1, '内容比 5:4 画布矮时不应放大')
  assert.equal(transform.offsetX, 0)
})

test('缩略图变换：内容超高时等比缩小，宽度不超出画布', () => {
  const branches = Array.from({ length: 40 }, (_, index) => ({
    id: 'b' + index,
    text: '分支 ' + (index + 1) + ' 的完整标题',
    subs: ['要点 A', '要点 B', '要点 C']
  }))
  const tall = layout({ title: '长图', rootText: '中心主题', branches }, 1000)
  const transform = Export.computeThumbTransform(tall, 1000, 1250)
  assert.ok(transform.fit < 1, '超高内容必须缩小')
  assert.ok(tall.height * transform.fit <= 1250 + 0.5, '缩小后高度不得超出画布')
  assert.ok(tall.width * transform.fit <= 1000, '缩小后宽度不得超出画布')
  assert.ok(transform.offsetX >= 0, '水平偏移不能为负')
})
