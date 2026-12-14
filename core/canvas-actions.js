const Ent = require('./entitlement')

function refreshPlan(page) {
  const quota = Ent.getQuota()
  page.setData({
    isMember: Ent.isMember(),
    quotaLeft: quota.remaining,
    quotaLimit: quota.limit
  })
}

function openMember() {
  wx.navigateTo({
    url: '/pages/mobile/member/index',
    fail: () => wx.showToast({ title: '打开会员中心失败，请重试', icon: 'none' })
  })
}

function openSurvey() {
  wx.navigateTo({
    url: '/pages/mobile/survey/index',
    fail: () => wx.showToast({ title: '打开调查失败，请重试', icon: 'none' })
  })
}

function ensureQuota(page) {
  const result = Ent.consume()
  if (result.ok) {
    page.setData({ quotaLeft: result.quota.remaining })
    return true
  }
  const paywall = Ent.getPaywallContent()
  wx.showModal({
    title: paywall.title,
    content: paywall.content,
    showCancel: paywall.showCancel,
    confirmText: paywall.confirmText,
    cancelText: paywall.cancelText,
    success: (res) => {
      if (res.confirm) {
        if (paywall.action === 'survey') openSurvey()
        else if (paywall.action === 'member') openMember()
      } else if (res.cancel && paywall.action === 'survey') {
        openMember()
      }
    }
  })
  refreshPlan(page)
  return false
}

module.exports = { refreshPlan, ensureQuota, openMember, openSurvey }