const { recentMaps } = require('./mock')

const DRAFT_PREFIXES = ['mindflow_pc_draft_v1_', 'mindflow_mobile_draft_v1_']
const SEED_REMOVED_KEY = 'mindflow_seed_removed_v1'
const CACHE_PREFIX = 'mindflow_cache_v1_'

const SEED_OFFSETS = [2 * 3600 * 1000, 26 * 3600 * 1000, 3 * 24 * 3600 * 1000]

function listKeys() {
  try {
    const info = wx.getStorageInfoSync()
    return info.keys || []
  } catch {
    // 存储信息不可读时按空列表处理，页面显示空态。
    return []
  }
}

function readStorage(key) {
  try {
    return wx.getStorageSync(key)
  } catch (err) {
    // 单键读取失败不影响其它草稿。
    return null
  }
}

function writeStorage(key, value) {
  try {
    wx.setStorageSync(key, value)
    return true
  } catch {
    // 配额满或存储不可用时返回 false，由调用方提示。
    return false
  }
}

function removeStorage(key) {
  try {
    wx.removeStorageSync(key)
  } catch (err) {
    // 删除失败通常表示键不存在，按已删除处理。
  }
}

function draftIdFromKey(key) {
  for (const prefix of DRAFT_PREFIXES) {
    if (key.indexOf(prefix) === 0) return key.slice(prefix.length)
  }
  return ''
}

function readDrafts() {
  const records = []
  listKeys().forEach((key) => {
    const id = draftIdFromKey(key)
    if (!id) return
    const draft = readStorage(key)
    if (!draft || !draft.snapshot) return
    const snapshot = draft.snapshot
    const branches = Array.isArray(snapshot.branches) ? snapshot.branches : []
    records.push({
      id: 'draft_' + id,
      storageKey: key,
      title: snapshot.title || id.replace(/_/g, ' '),
      rootText: snapshot.rootText || snapshot.title || '',
      branches: branches.map((node) => ({ text: node.text })),
      nodeCount: branches.length + 1,
      updatedAt: draft.savedAt || Date.now(),
      badge: '本地草稿',
      color: '#EE7B5C',
      source: 'draft'
    })
  })

  // 同一张图可能同时存在 PC/手机两份草稿，按标题去重，优先手机草稿与最新版本
  const byTitle = new Map()
  records.forEach((item) => {
    const prev = byTitle.get(item.title)
    if (!prev) {
      byTitle.set(item.title, item)
      return
    }
    const itemMobile = item.storageKey.indexOf(DRAFT_PREFIXES[1]) === 0
    const prevMobile = prev.storageKey.indexOf(DRAFT_PREFIXES[1]) === 0
    if ((itemMobile && !prevMobile) || (itemMobile === prevMobile && item.updatedAt > prev.updatedAt)) {
      byTitle.set(item.title, item)
    }
  })

  return Array.from(byTitle.values()).sort((a, b) => b.updatedAt - a.updatedAt)
}

function readRemovedSeeds() {
  const value = readStorage(SEED_REMOVED_KEY)
  return Array.isArray(value) ? value : []
}

function readSeeds() {
  const removed = readRemovedSeeds()
  const now = Date.now()
  return recentMaps
    .filter((map) => removed.indexOf('seed_' + map.id) === -1)
    .map((map, index) => {
      const names = Array.isArray(map.branches) && map.branches.length
        ? map.branches
        : ['分支 A', '分支 B', '分支 C']
      return {
        id: 'seed_' + map.id,
        title: map.title,
        rootText: map.title,
        branches: names.map((text) => ({ text })),
        nodeCount: names.length + 1,
        updatedAt: now - (SEED_OFFSETS[index % SEED_OFFSETS.length]),
        badge: map.badge,
        color: '#EE7B5C',
        source: 'seed'
      }
    })
}

function getMaps() {
  const drafts = readDrafts()
  const draftTitles = drafts.map((item) => item.title)
  const seeds = readSeeds().filter((item) => draftTitles.indexOf(item.title) === -1)
  return drafts.concat(seeds).sort((a, b) => b.updatedAt - a.updatedAt)
}

function deleteMap(record) {
  if (!record) return false
  if (record.source === 'draft') {
    const id = record.id.indexOf('draft_') === 0 ? record.id.slice(6) : ''
    const backups = []
    DRAFT_PREFIXES.forEach((prefix) => {
      const key = prefix + id
      const value = readStorage(key)
      if (value) {
        backups.push({ key, value })
        removeStorage(key)
      }
    })
    return backups
  }
  const removed = readRemovedSeeds()
  if (removed.indexOf(record.id) === -1) {
    removed.push(record.id)
    writeStorage(SEED_REMOVED_KEY, removed)
  }
  return true
}

function restoreMap(record) {
  if (!record) return false
  if (record.source === 'draft') {
    const backups = record.backups || []
    backups.forEach((item) => writeStorage(item.key, item.value))
    return backups.length > 0
  }
  if (record.source === 'seed') {
    const removed = readRemovedSeeds().filter((item) => item !== record.id)
    writeStorage(SEED_REMOVED_KEY, removed)
    return true
  }
  return false
}

function clearCache() {
  let removed = 0
  listKeys().forEach((key) => {
    if (key.indexOf(CACHE_PREFIX) === 0) {
      removeStorage(key)
      removed += 1
    }
  })
  return removed
}

function getStats(maps) {
  const list = maps || getMaps()
  const nodeCount = list.reduce((sum, item) => sum + (item.nodeCount || 0), 0)
  return { mapCount: list.length, nodeCount }
}

function relativeTime(timestamp) {
  const diff = Date.now() - Number(timestamp || 0)
  if (diff < 60 * 1000) return '刚刚'
  if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + ' 分钟前'
  if (diff < 24 * 3600 * 1000) return Math.floor(diff / 3600000) + ' 小时前'
  if (diff < 7 * 24 * 3600 * 1000) return Math.floor(diff / 86400000) + ' 天前'
  return Math.floor(diff / 86400000) + ' 天前'
}

module.exports = {
  getMaps,
  deleteMap,
  restoreMap,
  clearCache,
  getStats,
  relativeTime,
  DRAFT_PREFIXES,
  CACHE_PREFIX
}
