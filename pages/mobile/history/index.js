const store = require('../../../core/store')
const { branchesToSeed, saveOutlineSeed } = require('../../../core/seed')

const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'week', label: '最近 7 天' },
  { key: 'older', label: '更早' }
]

Page({
  data: {
    statusBarHeight: 20,
    maps: [],
    filtered: [],
    count: 0,
    query: '',
    filter: 'all',
    filters: FILTERS,
    lastDeleted: null
  },

  onLoad() {
    this.setData({
      statusBarHeight: getApp().globalData.statusBarHeight || 20
    })
    this.loadMaps()
  },

  onShow() {
    this.loadMaps()
  },

  loadMaps() {
    const maps = store.getMaps().map((item) => Object.assign({}, item, {
      timeText: store.relativeTime(item.updatedAt)
    }))
    this.setData({ maps }, () => this.applyFilters())
  },

  onSearch(e) {
    this.setData({ query: (e.detail.value || '').trim() }, () => this.applyFilters())
  },

  pickFilter(e) {
    this.setData({ filter: e.currentTarget.dataset.key }, () => this.applyFilters())
  },

  applyFilters() {
    const now = Date.now()
    const week = 7 * 24 * 3600 * 1000
    const query = this.data.query.toLowerCase()
    const filtered = this.data.maps.filter((item) => {
      const matchQuery = !query || item.title.toLowerCase().indexOf(query) > -1
      let matchFilter = true
      if (this.data.filter === 'week') matchFilter = now - item.updatedAt <= week
      if (this.data.filter === 'older') matchFilter = now - item.updatedAt > week
      return matchQuery && matchFilter
    })
    this.setData({ filtered, count: filtered.length })
  },

  openMap(e) {
    const id = e.currentTarget.dataset.id
    const map = this.data.maps.filter((item) => item.id === id)[0]
    if (!map) return
    if (map.source === 'seed') {
      saveOutlineSeed(map.title, map.rootText || map.title, branchesToSeed(map.branches), { mobileOnly: true })
    }
    wx.navigateTo({
      url: '/pages/mobile/canvas/index?title=' + encodeURIComponent(map.title),
      fail: () => wx.showToast({ title: '打开画布失败，请重试', icon: 'none' })
    })
  },

  askDelete(e) {
    const id = e.currentTarget.dataset.id
    const map = this.data.maps.filter((item) => item.id === id)[0]
    if (!map) return
    wx.showModal({
      title: '删除这张导图？',
      content: '「' + map.title + '」删除后可在本次列表内撤销。',
      confirmText: '删除',
      confirmColor: '#EE7B5C',
      success: (res) => {
        if (res.confirm) this.doDelete(map)
      }
    })
  },

  doDelete(map) {
    const backups = store.deleteMap(map)
    const deleted = Object.assign({}, map, {
      backups: Array.isArray(backups) ? backups : []
    })
    this.setData({ lastDeleted: deleted }, () => this.loadMaps())
    wx.showToast({ title: '已删除', icon: 'none' })
  },

  undoDelete() {
    if (!this.data.lastDeleted) return
    store.restoreMap(this.data.lastDeleted)
    this.setData({ lastDeleted: null }, () => this.loadMaps())
  },

  goHome() {
    wx.redirectTo({
      url: '/pages/mobile/home/index',
      fail: () => wx.showToast({ title: '返回失败，请重试', icon: 'none' })
    })
  }
})
