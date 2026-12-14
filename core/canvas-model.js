'use strict'

/**
 * 画布纯模型：只做数据计算，不碰 wx、页面实例和渲染。
 * 页面层负责取数、setData、动画和事件；这里负责可测试的几何、大纲、快照。
 */

/**
 * @typedef {Object} Branch
 * @property {string} id
 * @property {string} text
 * @property {number} x
 * @property {number} y
 * @property {string} tone
 * @property {string[]} subs
 * @property {boolean} collapsed
 * @property {number} size
 * @property {boolean} bold
 * @property {string} shape
 * @property {number} [lineW]
 * @property {number} [lineAngle]
 */

/**
 * @typedef {Object} StageRect
 * @property {number} width
 * @property {number} height
 */

function toText(value) {
  return value == null ? '' : String(value)
}

function toList(value) {
  return Array.isArray(value) ? value : []
}

/**
 * 给分支补上连线的像素长度和角度。
 * 坐标是相对画布中心的百分比：x=50 / y=50 表示正中心。
 *
 * @param {Branch[]} branches
 * @param {StageRect} [rect]
 * @returns {Branch[]}
 */
function withMetrics(branches, rect) {
  const stage = rect || { width: 800, height: 600 }
  const width = Number(stage.width) || 800
  const height = Number(stage.height) || 600
  return toList(branches).map((branch) => {
    const dx = ((Number(branch.x) - 50) / 100) * width
    const dy = ((Number(branch.y) - 50) / 100) * height
    return Object.assign({}, branch, {
      lineW: Math.round(Math.sqrt(dx * dx + dy * dy)),
      lineAngle: Math.round((Math.atan2(dy, dx) * 180) / Math.PI)
    })
  })
}

/**
 * 按当前折叠状态和搜索词生成大纲行。
 * 搜索时自动展开命中路径，不修改原始 branches。
 *
 * @param {Object} state
 * @param {string} [state.rootText]
 * @param {Branch[]} [state.branches]
 * @param {boolean} [state.rootCollapsed]
 * @param {string} [state.query]
 * @returns {Array<Object>}
 */
function buildOutlineRows(state) {
  const source = state || {}
  const query = toText(source.query).trim().toLowerCase()
  const rootText = toText(source.rootText) || '中心主题'
  const branches = toList(source.branches)
  const rows = []
  const hasQuery = !!query

  const branchMatches = (branch) => {
    if (!hasQuery) return true
    if (toText(branch.text).toLowerCase().indexOf(query) > -1) return true
    return toList(branch.subs).some((sub) => toText(sub).toLowerCase().indexOf(query) > -1)
  }

  const rootMatches =
    !hasQuery ||
    rootText.toLowerCase().indexOf(query) > -1 ||
    branches.some(branchMatches)

  if (!rootMatches) return rows

  rows.push({
    id: 'root',
    text: rootText,
    level: 0,
    kind: 'root',
    hasChildren: branches.length > 0,
    collapsed: !!source.rootCollapsed,
    count: branches.length
  })

  const showBranches = hasQuery || !source.rootCollapsed
  if (!showBranches) return rows

  branches.forEach((branch) => {
    if (!branchMatches(branch)) return
    const subs = toList(branch.subs)
    rows.push({
      id: branch.id,
      text: branch.text,
      level: 1,
      kind: 'branch',
      parentId: branch.id,
      hasChildren: subs.length > 0,
      collapsed: !!branch.collapsed,
      count: subs.length
    })

    const showSubs = hasQuery || !branch.collapsed
    if (!showSubs) return
    subs.forEach((sub, index) => {
      rows.push({
        id: branch.id + '-' + index,
        text: sub,
        level: 2,
        kind: 'sub',
        parentId: branch.id,
        hasChildren: false,
        collapsed: false
      })
    })
  })

  return rows
}

/**
 * @param {Branch[]} branches
 * @param {string} id
 * @returns {Branch|undefined}
 */
function getBranch(branches, id) {
  return toList(branches).filter((branch) => branch.id === id)[0]
}

/**
 * 子节点 id 约定为 `${branchId}-${index}`。
 *
 * @param {Branch[]} branches
 * @param {string} id
 * @returns {{branch: Branch, index: number, text: string}|null}
 */
function getSub(branches, id) {
  const parts = toText(id).split('-')
  const branchId = parts[0]
  const index = Number(parts[1])
  const branch = getBranch(branches, branchId)
  if (!branch || isNaN(index) || !toList(branch.subs)[index]) return null
  return { branch, index, text: branch.subs[index] }
}

/**
 * 统计节点数和字数，口径与画布底部状态栏一致。
 *
 * @param {string} rootText
 * @param {Branch[]} branches
 * @returns {{nodeCount: number, wordCount: number}}
 */
function summarize(rootText, branches) {
  let nodeCount = 1
  let wordCount = toText(rootText).length
  toList(branches).forEach((branch) => {
    const subs = toList(branch.subs)
    nodeCount += 1 + subs.length
    wordCount += toText(branch.text).length
    subs.forEach((sub) => {
      wordCount += toText(sub).length
    })
  })
  return { nodeCount, wordCount }
}

function clone(value) {
  if (value == null) return value
  return JSON.parse(JSON.stringify(value))
}

/**
 * 生成可持久化/可协作的快照，做一次深拷贝，避免页面后续修改污染历史。
 *
 * @param {Object} state
 * @returns {Object}
 */
function makeSnapshot(state) {
  const source = state || {}
  return {
    title: source.title,
    rootText: source.rootText,
    rootTone: source.rootTone,
    rootSize: source.rootSize,
    rootBold: source.rootBold,
    rootCollapsed: source.rootCollapsed,
    branches: clone(toList(source.branches)),
    notes: clone(source.notes || {}),
    activeStyle: source.activeStyle
  }
}

module.exports = {
  withMetrics,
  buildOutlineRows,
  getBranch,
  getSub,
  summarize,
  makeSnapshot
}