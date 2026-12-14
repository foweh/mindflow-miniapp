const app = getApp()
const { styles, recentMaps, templates } = require('../../../core/mock')

Page({
  data: {
    styles,
    recentMaps,
    templates,
    filteredMaps: recentMaps,
    filteredTemplates: templates,
    searchQuery: '',
    searchFocus: false,
    quickExamples: ['三创赛路演', '论文开题', '本周复盘'],
    activeStyle: 'logic',
    prompt: '',
    activeNav: 'home',
    scrollTarget: '',
    stats: [
      { label: '本周新建', value: '6', unit: '张' },
      { label: '累计节点', value: '128', unit: '个' },
      { label: '协作中的图', value: '1', unit: '张' }
    ]
  },

  onLoad() {
    this.setData({ isPC: app.globalData.isPC })
  },

  onSearch(e) {
    const query = (e.detail.value || '').trim().toLowerCase()
    const filteredMaps = recentMaps.filter((item) => {
      return item.title.toLowerCase().indexOf(query) > -1 ||
        item.meta.toLowerCase().indexOf(query) > -1 ||
        item.badge.toLowerCase().indexOf(query) > -1
    })
    const filteredTemplates = templates.filter((item) => {
      return item.title.toLowerCase().indexOf(query) > -1 ||
        item.tag.toLowerCase().indexOf(query) > -1
    })
    this.setData({
      searchQuery: query,
      filteredMaps,
      filteredTemplates
    })
  },

  onSearchFocus() {
    this.setData({ searchFocus: true })
  },

  onSearchBlur() {
    this.setData({ searchFocus: false })
  },

  clearSearch() {
    this.setData({
      searchQuery: '',
      filteredMaps: recentMaps,
      filteredTemplates: templates
    })
  },

  useExample(e) {
    this.setData({ prompt: e.currentTarget.dataset.text })
  },

  showAll() {
    wx.showToast({ title: '列表页下一步接入', icon: 'none' })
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

  openRecent(e) {
    const title = e.currentTarget.dataset.title || '考研数学冲刺计划'
    wx.navigateTo({
      url: '/pages/pc/canvas/index?title=' + encodeURIComponent(title)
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
    if (nav === 'collab') {
      wx.showToast({ title: '协作空间下一步接入', icon: 'none' })
      return
    }
    const targetMap = {
      home: 'home-section',
      maps: 'recent-section',
      templates: 'template-section'
    }
    this.setData({
      activeNav: nav,
      scrollTarget: targetMap[nav] || 'home-section'
    })
  }
})