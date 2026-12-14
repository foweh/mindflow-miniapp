const app = getApp()
const { styles, recentMaps, templates } = require('../../../core/mock')
const { parseOutline } = require('../../../core/outline-parser')
const { treeToBranches, saveOutlineSeed } = require('../../../core/seed')
const Ent = require('../../../core/entitlement')
const Reporter = require('../../../core/error-report')
const Settings = require('../../../core/settings')

Page({
  data: {
    styles,
    recentMaps,
    templates,
    filteredMaps: recentMaps,
    visibleMaps: recentMaps.slice(0, 3),
    mapsExpanded: false,
    filteredTemplates: templates,
    searchQuery: '',
    searchFocus: false,
    quickExamples: ['三创赛路演', '论文开题', '本周复盘'],
    activeStyle: 'logic',
    prompt: '',
    inputMode: 'topic',
    outlineText: '',
    activeNav: 'home',
    scrollTarget: '',
    deviceMode: 'pc',
    deviceClass: 'device-pc',
    nickname: '',
    collabOpen: false,
    roomCode: 'MF-8K2Q',
    onlineCount: 3,
    roomInput: '',
    planText: '免费版 · 3/3',
    stats: [
      { label: '本周新建', value: '6', unit: '张' },
      { label: '累计节点', value: '128', unit: '个' },
      { label: '协作中的图', value: '1', unit: '张' }
    ]
  },

  onLoad(options) {
    Reporter.page('pc/home', options)
    const mode = options && options.mode === 'tablet'
      ? 'tablet'
      : (app.globalData.deviceMode || 'pc')
    this.setData({
      isPC: app.globalData.isPC,
      deviceMode: mode,
      deviceClass: 'device-' + mode,
      nickname: Settings.getSettings().nickname || ''
    })
    this.refreshPlan()
  },

  onShow() {
    this.setData({ nickname: Settings.getSettings().nickname || '' })
    this.refreshPlan()
  },

  refreshPlan() {
    const quota = Ent.getQuota()
    this.setData({
      planText: Ent.planLabel() + ' · ' + quota.remaining + '/' + quota.limit
    })
  },

  openMember() {
    wx.navigateTo({
      url: '/pages/mobile/member/index',
      fail: () => wx.showToast({ title: '打开会员中心失败，请重试', icon: 'none' })
    })
  },

  canvasUrl(title, prompt) {    const params = ['title=' + encodeURIComponent(title)]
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
    }, () => this.applyVisibleMaps())
  },

  noop() {},

  onSearchFocus() {
    this.setData({ searchFocus: true })
  },

  onSearchBlur() {
    this.setData({ searchFocus: false })
  },

  clearSearch() {    this.setData({
      searchQuery: '',
      filteredMaps: recentMaps,
      filteredTemplates: templates
    }, () => this.applyVisibleMaps())
  },

  applyVisibleMaps() {
    const visibleMaps = this.data.mapsExpanded
      ? this.data.filteredMaps
      : this.data.filteredMaps.slice(0, 3)
    this.setData({ visibleMaps })
  },

  showAll() {
    this.setData({ mapsExpanded: !this.data.mapsExpanded }, () => this.applyVisibleMaps())
  },

  useExample(e) {
    this.setData({ prompt: e.currentTarget.dataset.text })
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

  switchInputMode(e) {
    this.setData({ inputMode: e.currentTarget.dataset.mode })
  },

  onOutlineInput(e) {
    this.setData({ outlineText: e.detail.value })
  },

  generateOutline() {
    const result = parseOutline(this.data.outlineText, { rootText: '新建思维导图' })
    if (result.error) {
      wx.showToast({ title: result.error, icon: 'none' })
      return
    }
    const branches = treeToBranches(result.root)
    saveOutlineSeed(result.root.text, result.root.text, branches)
    wx.navigateTo({
      url: this.canvasUrl(result.root.text),
      fail: () => wx.showToast({ title: '打开画布失败，请重试', icon: 'none' })
    })
  },

  onQuickKeyDown(e) {
    const detail = e.detail || {}
    if (detail.key === 'Enter' && (detail.ctrlKey || detail.metaKey)) {
      if (this.data.inputMode === 'outline') {
        this.generateOutline()
      } else {
        this.generate()
      }
    }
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
    const id = e.currentTarget.dataset.id
    let url = this.canvasUrl(title)
    if (id) url += '&tpl=' + encodeURIComponent(id)
    wx.navigateTo({
      url,
      fail: () => wx.showToast({ title: '打开画布失败，请重试', icon: 'none' })
    })
  },

  switchNav(e) {
    const nav = e.currentTarget.dataset.nav
    if (nav === 'collab') {
      this.setData({ activeNav: 'collab', collabOpen: true })
      return
    }
    const targetMap = {
      home: 'home-section',
      maps: 'recent-section',
      templates: 'template-section'
    }
    this.setData({
      activeNav: nav,
      collabOpen: false,
      scrollTarget: targetMap[nav] || 'home-section'
    })
  },

  closeCollab() {
    this.setData({ collabOpen: false, activeNav: 'home' })
  },

  onRoomInput(e) {
    this.setData({ roomInput: (e.detail.value || '').trim() })
  },

  copyInvite() {
    const text = '【MindFlow 协作邀请】房间号：' + this.data.roomCode + '，在电脑端 MindFlow 输入房间号即可一起编辑。'
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '邀请已复制', icon: 'none' }),
      fail: () => wx.showToast({ title: '复制失败，请重试', icon: 'none' })
    })
  },

  joinRoom() {
    const room = (this.data.roomInput || '').trim()
    if (!room) {
      wx.showToast({ title: '房间号不能为空', icon: 'none' })
      return
    }
    wx.navigateTo({
      url: this.canvasUrl('协作导图') + '&room=' + encodeURIComponent(room),
      fail: () => wx.showToast({ title: '进入房间失败，请重试', icon: 'none' })
    })
  },

  enterCurrentRoom() {
    wx.navigateTo({
      url: this.canvasUrl('协作导图') + '&room=' + encodeURIComponent(this.data.roomCode),
      fail: () => wx.showToast({ title: '进入画布失败，请重试', icon: 'none' })
    })
  }
})