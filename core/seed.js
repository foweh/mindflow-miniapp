const { TONE_POOL, SLOTS } = require('./templates')

const MOBILE_DRAFT_PREFIX = 'mindflow_mobile_draft_v1_'
const PC_DRAFT_PREFIX = 'mindflow_pc_draft_v1_'

function branchText(node) {
  const subs = (node.children || []).map((child) => child.text)
  return subs.length ? node.text + '（' + subs.join('、') + '）' : node.text
}

function treeToBranches(root) {
  const children = (root && root.children) || []
  return children.map((node, index) => {
    const slot = SLOTS[index % SLOTS.length]
    return {
      id: 'ol' + index,
      text: branchText(node),
      x: slot.x,
      y: slot.y,
      tone: TONE_POOL[index % TONE_POOL.length],
      shape: 'card',
      size: 12,
      bold: false
    }
  })
}

function slug(title) {
  return String(title || '新建思维导图').replace(/\s+/g, '_')
}

function saveOutlineSeed(title, rootText, branches) {
  const snapshot = { title, rootText, branches }
  const payload = { snapshot, savedAt: Date.now() }
  const keys = [MOBILE_DRAFT_PREFIX + slug(title), PC_DRAFT_PREFIX + slug(title)]
  keys.forEach((key) => {
    try {
      wx.setStorageSync(key, payload)
    } catch (err) {}
  })
  return keys
}

module.exports = {
  treeToBranches,
  saveOutlineSeed,
  MOBILE_DRAFT_PREFIX,
  PC_DRAFT_PREFIX
}
