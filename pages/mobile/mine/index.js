const Settings = require('../../../core/settings')
const store = require('../../../core/store')
const Ent = require('../../../core/entitlement')
const Reporter = require('../../../core/error-report')

const THEME_OPTIONS = [
  { key: 'system', label: '跟随系统' },
  { key: 'light', label: '浅色' },
  { key: 'dark', label: '深色' }
]

const VERSION = '4.4.0'

Page({
  data: {
    statusBarHeight: 20,
    settings: {},
    stats: { mapCount: 0, nodeCount: 0 },
    themeOptions: THEME_OPTIONS,
    version: VERSION,
    quotaLeft: 3,
    planLabel: '免费版',
    planDesc: '',
    memberCta: '¥9.9 起',
    isMember: false,
    surveyDone: false,
    reportCount: 0,
    editingName: false,
    nicknameDraft: '',
    avatarText: 'M'
  },

  onLoad() {
    this.setData({
      statusBarHeight: getApp().globalData.statusBarHeight || 20
    })
    this.refresh()
  },

  onShow() {
    Reporter.page('mobile/mine')
    this.refresh()
  },

  refresh() {
    const settings = Settings.getSettings()
    const stats = store.getStats()
    const nickname = settings.nickname || ''
    const quota = Ent.getQuota()
    const isMember = Ent.isMember()
    this.setData({
      settings,
      stats,
      quotaLeft: quota.remaining,
      planLabel: Ent.planLabel(),
      planDesc: Ent.planDesc(),
      memberCta: isMember ? '查看权益' : '¥9.9 起',
      isMember,
      surveyDone: Ent.hasSurveyToday(),
      reportCount: Reporter.count(),
      nicknameDraft: nickname,
      avatarText: nickname ? nickname.slice(0, 1).toUpperCase() : 'M'
    })
  },

  openMember() {
    wx.navigateTo({
      url: '/pages/mobile/member/index',
      fail: () => wx.showToast({ title: '打开会员中心失败，请重试', icon: 'none' })
    })
  },

  openSurvey() {
    if (this.data.surveyDone) {
      wx.showToast({ title: '今天已经领过 +3 次，明天再来', icon: 'none' })
      return
    }
    wx.navigateTo({
      url: '/pages/mobile/survey/index',
      fail: () => wx.showToast({ title: '打开调查失败，请重试', icon: 'none' })
    })
  },

  openReports() {
    wx.navigateTo({
      url: '/pages/mobile/reports/index',
      fail: () => wx.showToast({ title: '打开异常记录失败，请重试', icon: 'none' })
    })
  },

  pickTheme(e) {
    const key = e.currentTarget.dataset.key
    Settings.saveSettings({ theme: key })
    Settings.vibrate()
    this.refresh()
  },

  toggleHaptic(e) {
    Settings.saveSettings({ haptic: !!e.detail.value })
    this.refresh()
    if (e.detail.value) Settings.vibrate()
  },

  tapName() {
    this.setData({ editingName: true, nicknameDraft: this.data.settings.nickname })
  },

  onNameInput(e) {
    const value = String((e.detail && e.detail.value) || '')
    this.setData({ nicknameDraft: value.slice(0, 16) })
  },

  commitName() {
    const name = (this.data.nicknameDraft || '').trim().slice(0, 16)
    Settings.saveSettings({ nickname: name })
    this.setData({ editingName: false })
    this.refresh()
  },

  chooseAvatar() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file) return
        Settings.saveSettings({ avatar: file.tempFilePath })
        this.refresh()
      },
      fail: () => wx.showToast({ title: '未选择图片', icon: 'none' })
    })
  },

  clearCache() {
    wx.showModal({
      title: '清理缓存？',
      content: '只会清除预览图与临时缓存，不会删除你保存的导图。',
      confirmText: '清理',
      confirmColor: '#EE7B5C',
      success: (res) => {
        if (!res.confirm) return
        const removed = store.clearCache()
        wx.showToast({ title: '已清理 ' + removed + ' 项缓存', icon: 'none' })
      }
    })
  },

  feedback() {
    wx.showModal({
      title: '意见反馈',
      content: '遇到问题或有建议？复制版本信息后联系我们即可。',
      confirmText: '复制',
      success: (res) => {
        if (!res.confirm) return
        wx.setClipboardData({
          data: 'MindFlow 反馈 · 版本 ' + VERSION,
          success: () => wx.showToast({ title: '已复制', icon: 'none' }),
          fail: () => wx.showToast({ title: '复制失败', icon: 'none' })
        })
      }
    })
  },

  about() {
    wx.showModal({
      title: '关于 MindFlow',
      content: '版本 ' + VERSION + '\n本地优先的思维导图工作台。',
      showCancel: false,
      confirmText: '知道了'
    })
  }
})
