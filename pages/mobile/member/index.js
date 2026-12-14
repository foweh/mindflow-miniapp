const Mem = require('../../../core/membership')
const Ent = require('../../../core/entitlement')
const Payment = require('../../../core/payment')

const BENEFITS = [
  {
    title: '每日 100 次 AI 生成',
    desc: '免费版每天 3 次，会员每天 100 次生成与扩写'
  },
  {
    title: '分享图去水印',
    desc: '导出 PNG 不再带 MindFlow 水印，直接发群也干净'
  },
  {
    title: '永久有效，不自动续费',
    desc: '一次买断，不会按月扣款，也没有需要取消的订阅'
  },
  {
    title: '会员身份标识',
    desc: '「我的」页展示永久会员状态，额度实时更新'
  }
]

const FAQS = [
  {
    q: '5 元是永久吗？',
    a: '是。一次买断，永久有效，不自动续费。'
  },
  {
    q: '额度什么时候重置？',
    a: '每天 0 点按本地时间重置，当天未用完的次数不累计。'
  },
  {
    q: '会员导出的图还带水印吗？',
    a: '不带。会员导出只在右下角保留 MindFlow 品牌标识，不再叠加半透明水印文字。'
  },
  {
    q: 'iOS 为什么没有购买按钮？',
    a: '微信小程序内的虚拟权益受平台规则限制，iOS 端不展示购买入口；可在安卓设备上打开小程序完成开通。'
  }
]

Page({
  data: {
    planLabel: '免费版',
    planDesc: '',
    quota: { remaining: 3, limit: 3 },
    product: {
      id: 'MF-L-05',
      name: 'MindFlow 永久会员',
      priceText: '5',
      strikeText: '19.9',
      badge: '首发价',
      buyable: true
    },
    ctaText: '¥5 立即买断',
    isMember: false,
    paying: false,
    successOpen: false,
    benefits: BENEFITS,
    faqs: FAQS
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    const platform = Payment.getPlatform()
    const product = Mem.productsFor(platform)[0] || null
    const planLabel = Ent.planLabel()
    const planDesc = Ent.planDesc()
    const quota = Ent.getQuota()
    const isMember = Ent.isMember()
    const state = Ent.status()
    let ctaText = '¥' + (product ? product.priceText : '5') + ' 立即买断'
    if (isMember) {
      ctaText = '已开通 · 永久有效'
    } else if (!product || !product.buyable) {
      ctaText = '请在安卓端开通'
    } else if (state === 'expired') {
      ctaText = '重新开通 ¥' + product.priceText
    }
    this.setData({ product, planLabel, planDesc, quota, isMember, ctaText })
  },

  buy() {
    if (this.data.paying) return
    if (this.data.isMember) {
      wx.showToast({ title: '会员已生效', icon: 'none' })
      return
    }
    const product = this.data.product
    if (!product) {
      wx.showToast({ title: '商品加载失败，请重试', icon: 'none' })
      return
    }
    if (!product.buyable) {
      wx.showModal({
        title: '请在安卓端开通',
        content: 'iOS 端暂不展示微信内的虚拟权益购买入口。你可以在安卓设备上打开 MindFlow 完成开通。',
        showCancel: false,
        confirmText: '知道了'
      })
      return
    }

    const mode = Payment.getMode()
    const trial = mode !== 'wechat'
    wx.showModal({
      title: '确认开通永久会员',
      content: trial
        ? '首发价 ¥' + product.priceText + '，一次买断。\n当前为内测环境，确认后立即开通，不产生扣款。'
        : '将支付 ¥' + product.priceText + ' 开通永久会员。支付成功后立即生效，不自动续费。',
      confirmText: trial ? '确认开通' : '确认支付',
      cancelText: '再想想',
      success: (res) => {
        if (res.confirm) this.startPay(trial ? 'trial' : 'wechat')
      }
    })
  },

  startPay(mode) {
    const product = this.data.product
    if (!product) return
    const created = Payment.createOrder(product.id)
    if (!created.ok) {
      wx.showToast({ title: created.error.message, icon: 'none' })
      return
    }

    this.setData({ paying: true })
    const task = mode === 'wechat'
      ? Payment.payWithWechat(created.order)
      : Payment.activateTrial(created.order)

    task.then(() => {
      this.setData({ paying: false, successOpen: true })
      this.refresh()
    }).catch((err) => {
      this.setData({ paying: false })
      this.showPayError(err)
    })
  },

  showPayError(err) {
    const message = String((err && err.message) || '')
    if (/cancel/i.test(message)) {
      wx.showToast({ title: '已取消支付', icon: 'none' })
      return
    }
    wx.showModal({
      title: '支付未完成',
      content: '没有扣款。请检查网络后重试；如果仍然失败，可以稍后再试。',
      confirmText: '重试',
      cancelText: '稍后',
      success: (res) => {
        if (res.confirm) this.buy()
      }
    })
  },

  closeSuccess() {
    this.setData({ successOpen: false })
  },

  goBack() {
    this.setData({ successOpen: false })
    wx.navigateBack({
      delta: 1,
      fail: () => wx.reLaunch({ url: '/pages/mobile/mine/index' })
    })
  },

  noop() {}
})