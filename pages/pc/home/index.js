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
    deviceMode: 'pc',
    deviceClass: 'device-pc',
    stats: [
      { label: '本周新建', value: '6', unit: '张' },
      { label: '累计节点', value: '128', unit: '个' },
      { label: '协作中的图', value: '1', unit: '张' }
    ]
  },

  onLoad(options) {
    const mode = options && options.mode === 'tablet'
      ? 'tablet'
      : (app.globalData.deviceMode || 'pc')
    this.setData({
      isPC: app.globalData.isPC,
      deviceMode: mode,
      deviceClass: 'device-' + mode
    })
  },

  canvasUrl(title, prompt) {
    const params = ['title=' + encodeURIComponent(title)]
    if (prompt) params.push('prompt=' + encodeURIComponent(prompt))
    if (this.data.deviceMode === 'tablet') params.push('mode=tablet')
    return '/pages/pc/canvas/index?' + params.join('&')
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
    const prompt = (this.data.prompt || '').trim()
    const title = prompt || '新建思维导图'
    wx.navigateTo({
      url: this.canvasUrl(title, prompt)
    })
  },

  openCanvas() {
    wx.navigateTo({
      url: this.canvasUrl('考研数学冲刺计划')
    })
  },

  openRecent(e) {
    const title = e.currentTarget.dataset.title || '考研数学冲刺计划'
    wx.navigateTo({
      url: this.canvasUrl(title)
    })
  },

  openTemplate(e) {
    const title = e.currentTarget.dataset.title || '模板导图'
    wx.navigateTo({
      url: this.canvasUrl(title)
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