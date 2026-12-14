const app = getApp()
const { styles, recentMaps, templates } = require('../../../core/mock')
const { parseOutline } = require('../../../core/outline-parser')
const { treeToBranches, saveOutlineSeed } = require('../../../core/seed')
const Settings = require('../../../core/settings')
const Reporter = require('../../../core/error-report')

Page({
  data: {
    statusBarHeight: 20,
    nickname: '',
    styles,
    recent: recentMaps[0],
    templates,
    activeStyle: 'logic',
    prompt: '',
    outlineOpen: false,
    outlineText: '',
    activeTab: 'home'
  },

  onLoad(options) {
    Reporter.page('mobile/home', options)
    this.setData({
      statusBarHeight: app.globalData.statusBarHeight || 20,
      nickname: Settings.getSettings().nickname || ''
    })
  },

  onShow() {
    this.setData({ nickname: Settings.getSettings().nickname || '' })
  },

  pickStyle(e) {
    this.setData({ activeStyle: e.currentTarget.dataset.key })
  },

  onPromptInput(e) {
    const value = String((e.detail && e.detail.value) || '')
    this.setData({ prompt: value.slice(0, 200) })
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

  toggleOutline() {
    this.setData({ outlineOpen: !this.data.outlineOpen })
  },

  onOutlineInput(e) {
    const value = String((e.detail && e.detail.value) || '')
    this.setData({ outlineText: value.slice(0, 20000) })
  },

  buildFromText(text) {
    const result = parseOutline(text, { rootText: '新建思维导图' })
    if (result.error) {
      wx.showToast({ title: result.error, icon: 'none' })
      return
    }
    const branches = treeToBranches(result.root)
    saveOutlineSeed(result.root.text, result.root.text, branches)
    wx.navigateTo({
      url: '/pages/mobile/canvas/index?title=' + encodeURIComponent(result.root.text),
      fail: () => wx.showToast({ title: '打开画布失败，请重试', icon: 'none' })
    })
  },

  generateOutline() {
    this.buildFromText(this.data.outlineText)
  },

  pasteFromClipboard() {
    wx.getClipboardData({
      success: (res) => {
        const text = (res.data || '').trim()
        if (!text) {
          wx.showToast({ title: '剪贴板为空，先复制一段大纲或笔记', icon: 'none' })
          return
        }
        this.buildFromText(text)
      },
      fail: () => wx.showToast({ title: '读取剪贴板失败，请重试', icon: 'none' })
    })
  },

  openCanvas() {    wx.navigateTo({
      url: '/pages/mobile/canvas/index?title=' + encodeURIComponent(this.data.recent.title),
      fail: () => wx.showToast({ title: '打开画布失败，请重试', icon: 'none' })
    })
  },

  openTemplate(e) {
    const title = e.currentTarget.dataset.title || '模板导图'
    const id = e.currentTarget.dataset.id
    let url = '/pages/mobile/canvas/index?title=' + encodeURIComponent(title)
    if (id) url += '&tpl=' + encodeURIComponent(id)
    wx.navigateTo({
      url,
      fail: () => wx.showToast({ title: '打开画布失败，请重试', icon: 'none' })
    })
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab
    if (tab === 'home') return
    const urlMap = {
      history: '/pages/mobile/history/index',
      templates: '/pages/mobile/templates/index',
      mine: '/pages/mobile/mine/index'
    }
    const url = urlMap[tab]
    if (!url) return
    wx.redirectTo({
      url,
      fail: () => wx.showToast({ title: '切换失败，请重试', icon: 'none' })
    })
  }
})