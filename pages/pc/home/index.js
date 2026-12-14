const app = getApp()
const { styles, recentMaps, templates } = require('../../../core/mock')

Page({
  data: {
    styles,
    recentMaps,
    templates,
    activeStyle: 'logic',
    prompt: '',
    activeNav: 'home',
    stats: [
      { label: '本周新建', value: '6', unit: '张' },
      { label: '累计节点', value: '128', unit: '个' },
      { label: '协作中的图', value: '1', unit: '张' }
    ]
  },

  onLoad() {
    this.setData({ isPC: app.globalData.isPC })
  },

  pickStyle(e) {
    this.setData({ activeStyle: e.currentTarget.dataset.key })
  },

  onPromptInput(e) {
    this.setData({ prompt: e.detail.value })
  },

  generate() {
    const title = (this.data.prompt || '').trim() || '新建思维导图'
    wx.navigateTo({
      url: '/pages/pc/canvas/index?title=' + encodeURIComponent(title)
    })
  },

  openCanvas() {
    wx.navigateTo({
      url: '/pages/pc/canvas/index?title=' + encodeURIComponent('考研数学冲刺计划')
    })
  },

  openTemplate(e) {
    const title = e.currentTarget.dataset.title || '模板导图'
    wx.navigateTo({
      url: '/pages/pc/canvas/index?title=' + encodeURIComponent(title)
    })
  },

  switchNav(e) {
    const nav = e.currentTarget.dataset.nav
    if (nav === 'home') return
    wx.showToast({ title: '这个入口下一步接入', icon: 'none' })
  }
})