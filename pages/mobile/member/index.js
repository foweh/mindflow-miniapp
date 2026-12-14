const Mem = require('../../../core/membership')
const Ent = require('../../../core/entitlement')
const Payment = require('../../../core/payment')
const Reporter = require('../../../core/error-report')

function validityText(type) {
  return type === 'monthly' ? '30 天有效' : '永久有效'
}

function confirmContent(product, trial) {
  const quota = '，每天 ' + product.quota + ' 次'
  if (trial) {
    return product.name + ' ¥' + product.priceText + '，' + validityText(product.type) + quota +
      '。\n当前为内测环境，确认后立即开通，不产生扣款。'
  }
  return '将支付 ¥' + product.priceText + ' 开通' + product.name + quota +
    '。支付成功后立即生效，不自动续费。'
}

const BENEFITS = [
  {
    title: '单月 200 次 / 天',
    desc: '9.9 元开通 30 天，适合备考、赶方案这种集中用图的阶段'
  },
  {
    title: '买断 100 次 / 天',
    desc: '19.9 元永久有效，适合长期轻量使用，不自动续费'
  },
  {
    title: '分享图去水印',
    desc: '导出 PNG 不再带半透明水印，只保留右下角 MindFlow 品牌标识'
  },
  {
    title: '权益即时生效',
    desc: '开通后额度立即切换，可在「我的」页查看今日剩余'
  }
]

const FAQS = [
  {
    q: '9.9 单月和 19.9 买断怎么选？',
    a: '单月每天 200 次，适合集中用 30 天；买断每天 100 次但永久有效，适合长期用。两者都不自动续费。'
  },
  {
    q: '额度什么时候重置？',
    a: '每天 0 点按本地时间重置，当天未用完的次数不累计。'
  },
  {
    q: '免费次数不够怎么办？',
    a: '每天填一次使用调查可 +3 次；异常时补充操作描述，也可 +3 次。'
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
    quota: { remaining: 3, limit: 3, baseLimit: 3 },
    products: [],
    selectedId: 'MF-L-199',
    selectedProduct: null,
    ctaText: '¥19.9 立即买断',
    isMember: false,
    isLifetime: false,
    surveyDone: false,
    paying: false,
    successOpen: false,
    successTitle: '会员已开通',
    successDesc: '',
    benefits: BENEFITS,
    faqs: FAQS
  },

  onShow() {
    Reporter.page('mobile/member')
    this.refresh()
  },

  refresh() {
    const platform = Payment.getPlatform()
    const products = Mem.productsFor(platform)
    const planLabel = Ent.planLabel()
    const planDesc = Ent.planDesc()
    const quota = Ent.getQuota()
    const state = Ent.status()
    const isMember = Ent.isMember()
    const isLifetime = state === 'lifetime'

    let selectedId = this.data.selectedId
    if (!isLifetime && !products.some((item) => item.id === selectedId)) {
      selectedId = products.length ? products[0].id : ''
    }
    const selectedProduct = products.find((item) => item.id === selectedId) || products[0] || null

    let ctaText = '开通会员'
    if (isLifetime) {
      ctaText = '已开通 · 永久有效'
    } else if (selectedProduct && !selectedProduct.buyable) {
      ctaText = '请在安卓端开通'
    } else if (selectedProduct) {
      ctaText = '¥' + selectedProduct.priceText + ' ' + selectedProduct.cta
    }

    this.setData({
      products,
      selectedId,
      selectedProduct,
      planLabel,
      planDesc,
      quota,
      isMember,
      isLifetime,
      surveyDone: Ent.hasSurveyToday(),
      ctaText
    })
  },

  selectPlan(e) {
    if (this.data.isLifetime) return
    const id = e.currentTarget.dataset.id
    const product = this.data.products.find((item) => item.id === id)
    if (!product) return
    let ctaText = '¥' + product.priceText + ' ' + product.cta
    if (!product.buyable) ctaText = '请在安卓端开通'
    this.setData({ selectedId: id, selectedProduct: product, ctaText })
  },

  buy() {
    if (this.data.paying) return
    if (this.data.isLifetime) {
      wx.showToast({ title: '永久会员已生效', icon: 'none' })
      return
    }
    const product = this.data.selectedProduct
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

    Reporter.track('tap:buy', { productId: product.id, amount: product.amount })
    const mode = Payment.getMode()
    const trial = mode !== 'wechat'
    wx.showModal({
      title: product.type === 'monthly' ? '确认开通单月会员' : '确认买断永久会员',
      content: confirmContent(product, trial),
      confirmText: trial ? '确认开通' : '确认支付',
      cancelText: '再想想',
      success: (res) => {
        if (res.confirm) this.startPay(trial ? 'trial' : 'wechat')
      }
    })
  },

  startPay(mode) {
    const product = this.data.selectedProduct
    if (!product) return
    const created = Payment.createOrder(product.id)
    if (!created.ok) {
      wx.showToast({ title: created.error.message, icon: 'none' })
      return
    }

    Reporter.track('pay:start', { productId: product.id, mode })
    this.setData({ paying: true })
    const task = mode === 'wechat'
      ? Payment.payWithWechat(created.order)
      : Payment.activateTrial(created.order)

    task.then((result) => {
      const membership = result && result.membership
      const lifetime = membership && membership.type === 'lifetime'
      this.setData({
        paying: false,
        successOpen: true,
        successTitle: lifetime ? '永久会员已开通' : '单月会员已开通',
        successDesc: lifetime
          ? '每天 100 次 AI 生成，永久有效，导出分享图不带水印。'
          : '30 天内每天 200 次 AI 生成，导出分享图不带水印。'
      })
      this.refresh()
    }).catch((err) => {
      this.setData({ paying: false })
      Reporter.track('pay:fail', { message: err && err.message })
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

  openSurvey() {
    wx.navigateTo({
      url: '/pages/mobile/survey/index',
      fail: () => wx.showToast({ title: '打开调查失败，请重试', icon: 'none' })
    })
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