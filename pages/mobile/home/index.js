const app = getApp()
const { styles, recentMaps, templates } = require('../../../core/mock')

Page({
  data: {
    statusBarHeight: 20,
    styles,
    recent: recentMaps[0],
    templates,
    activeStyle: 'logic',
    prompt: '',
    activeTab: 'home'
  },

  onLoad() {
    this.setData({
      statusBarHeight: app.globalData.statusBarHeight || 20
    })
  },

  pickStyle(e) {
    this.setData({ activeStyle: e.currentTarget.dataset.key })
  },

  onPromptInput(e) {
    this.setData({ prompt: e.detail.value })
  },

  generate() {
    const prompt = (this.data.prompt || '').trim()
    const title = prompt || '新建思维导图'
    wx.navigateTo({
      url: '/pages/mobile/canvas/index?title=' + encodeURIComponent(title) +
        (prompt ? '&prompt=' + encodeURIComponent(prompt) : ''),
      fail: () => wx.showToast({ title: '打开画布失败，请重试', icon: 'none' })
    })
  },

  openCanvas() {
    wx.navigateTo({
      url: '/pages/mobile/canvas/index?title=' + encodeURIComponent(this.data.recent.title),
      fail: () => wx.showToast({ title: '打开画布失败，请重试', icon: 'none' })
    })
  },

  openTemplate(e) {
    const title = e.currentTarget.dataset.title || '模板导图'
    wx.navigateTo({
      url: '/pages/mobile/canvas/index?title=' + encodeURIComponent(title),
      fail: () => wx.showToast({ title: '打开画布失败，请重试', icon: 'none' })
    })
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab
    if (tab === 'home') return
    wx.showToast({ title: '这个入口下一步接入', icon: 'none' })
  }
})