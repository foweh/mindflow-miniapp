const Survey = require('../../../core/survey')
const Ent = require('../../../core/entitlement')
const Reporter = require('../../../core/error-report')

Page({
  data: {
    statusBarHeight: 20,
    questions: Survey.QUESTIONS,
    answers: {},
    answered: 0,
    total: Survey.QUESTIONS.length,
    canSubmit: false,
    submitting: false,
    done: false,
    justEarned: false,
    note: '',
    quota: { remaining: 0, limit: 3 },
    bonusStep: Ent.BONUS_STEP
  },

  onLoad() {
    let statusBarHeight = 20
    try {
      statusBarHeight = getApp().globalData.statusBarHeight || 20
    } catch (err) {}
    const done = Ent.hasSurveyToday()
    this.setData({ statusBarHeight, done, quota: Ent.getQuota() })
    Reporter.page('mobile/survey')
  },

  pick(e) {
    if (this.data.done) return
    const qid = e.currentTarget.dataset.qid
    const value = e.currentTarget.dataset.value
    if (!qid || !value) return
    const answers = Object.assign({}, this.data.answers)
    answers[qid] = value
    this.setData({
      answers,
      answered: Survey.countAnswered(answers),
      canSubmit: Survey.isComplete(answers)
    })
  },

  onNote(e) {
    this.setData({ note: String((e.detail && e.detail.value) || '').slice(0, 200) })
  },

  submit() {
    if (this.data.done || this.data.submitting) return
    if (!this.data.canSubmit) {
      wx.showToast({ title: '还有题目没选，选完再提交', icon: 'none' })
      return
    }
    this.setData({ submitting: true })
    Reporter.track('survey:submit', {
      answered: this.data.answered,
      answers: this.data.answers
    })
    const result = Ent.completeSurvey({
      answers: this.data.answers,
      note: this.data.note
    })
    if (!result.ok) {
      this.setData({ submitting: false })
      if (result.reason === 'done') {
        this.setData({ done: true, quota: result.quota })
        wx.showToast({ title: '今天已经领过了，明天再来', icon: 'none' })
        return
      }
      wx.showToast({ title: '提交失败，请重试', icon: 'none' })
      return
    }
    this.setData({
      submitting: false,
      done: true,
      justEarned: true,
      quota: result.quota
    })
    wx.showToast({ title: '提交成功，今日 +' + Ent.BONUS_STEP + ' 次', icon: 'none' })
    setTimeout(() => {
      wx.navigateBack({
        delta: 1,
        fail: () => wx.reLaunch({ url: '/pages/mobile/mine/index' })
      })
    }, 1000)
  },

  goBack() {
    wx.navigateBack({
      delta: 1,
      fail: () => wx.reLaunch({ url: '/pages/mobile/mine/index' })
    })
  }
})