const Reporter = require('../../../core/error-report')

Page({
  data: {
    reports: [],
    count: 0
  },

  onShow() {
    this.load()
  },

  load() {
    const reports = Reporter.list().map((item) => Object.assign({}, item, {
      routeText: (item.page && item.page.route) ? item.page.route : '未知页面'
    }))
    this.setData({ reports, count: reports.length })
  },

  copyOne(e) {
    const id = e.currentTarget.dataset.id
    const report = this.data.reports.find((item) => item.id === id)
    if (!report) return
    wx.setClipboardData({
      data: Reporter.stringify(report),
      success: () => wx.showToast({ title: '现场已复制', icon: 'none' }),
      fail: () => wx.showToast({ title: '复制失败', icon: 'none' })
    })
  },

  copyAll() {
    if (!this.data.reports.length) return
    wx.setClipboardData({
      data: Reporter.stringify(this.data.reports),
      success: () => wx.showToast({ title: '全部现场已复制', icon: 'none' }),
      fail: () => wx.showToast({ title: '复制失败', icon: 'none' })
    })
  },

  clear() {
    if (!this.data.reports.length) return
    wx.showModal({
      title: '清空异常记录？',
      content: '清空后无法恢复，建议先把需要的现场复制出去。',
      confirmText: '清空',
      confirmColor: '#E46C45',
      success: (res) => {
        if (!res.confirm) return
        Reporter.clear()
        this.load()
        wx.showToast({ title: '已清空', icon: 'none' })
      }
    })
  },

  goBack() {
    wx.navigateBack({
      delta: 1,
      fail: () => wx.reLaunch({ url: '/pages/mobile/mine/index' })
    })
  }
})