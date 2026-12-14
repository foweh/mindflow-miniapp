const { CATEGORIES, TEMPLATES, findTemplate } = require('../../../core/templates')

Page({
  data: {
    statusBarHeight: 20,
    categories: CATEGORIES,
    activeCategory: '全部',
    list: [],
    count: 0
  },

  onLoad() {
    this.setData({
      statusBarHeight: getApp().globalData.statusBarHeight || 20
    })
    this.applyCategory()
  },

  pickCategory(e) {
    this.setData({ activeCategory: e.currentTarget.dataset.key }, () => this.applyCategory())
  },

  applyCategory() {
    const matched = TEMPLATES.filter((item) => {
      return this.data.activeCategory === '全部' || item.category === this.data.activeCategory
    }).map((item) => Object.assign({}, item, {
      nodeCount: item.branches.length + 1
    }))
    this.setData({ list: matched, count: matched.length })
  },

  useTemplate(e) {
    const id = e.currentTarget.dataset.id
    const tpl = findTemplate(id)
    if (!tpl) return
    wx.navigateTo({
      url: '/pages/mobile/canvas/index?title=' + encodeURIComponent(tpl.title) +
        '&tpl=' + encodeURIComponent(tpl.id),
      fail: () => wx.showToast({ title: '打开画布失败，请重试', icon: 'none' })
    })
  }
})
