/**
 * payment.js —— 支付适配层
 *
 * 两种模式：
 * - wechat：配置了 payApi（服务端下单接口）时，走 wx.requestPayment 真实支付；
 * - trial：未配置商户号 / 支付服务时，内测开通，不扣款，用于开发与演示。
 *
 * 真实支付服务端契约见 docs/支付接入说明.md。
 */

const Mem = require('./membership')
const Ent = require('./entitlement')

const API_KEY = 'mindflow_pay_api'

function getApi() {
  try {
    const stored = String(wx.getStorageSync(API_KEY) || '').trim()
    if (stored) return stored.replace(/\/$/, '')
  } catch (err) {}
  try {
    const app = getApp()
    return String((app && app.globalData && app.globalData.payApi) || '').replace(/\/$/, '')
  } catch (err) {
    return ''
  }
}

function getMode() {
  return getApi() ? 'wechat' : 'trial'
}

function getPlatform() {
  try {
    const info = wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync()
    const platform = String((info && info.platform) || '').toLowerCase()
    // 开发者工具里 platform 是 devtools，system 可能写 iOS；不能按 system 判 iOS，
    // 否则模拟器会被误伤成「不可购买」。真机 iOS 的 platform 才是 ios。
    if (platform === 'ios') return 'ios'
    return 'android'
  } catch (err) {
    return 'android'
  }
}

function createOrder(productId) {
  return Mem.createOrder({ productId, platform: getPlatform() })
}

function request(path, data) {
  const api = getApi()
  return new Promise((resolve, reject) => {
    if (!api) {
      reject(new Error('PAY_NOT_CONFIGURED'))
      return
    }
    wx.request({
      url: api + path,
      method: 'POST',
      timeout: 15000,
      header: { 'Content-Type': 'application/json' },
      data,
      success: (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300 || !res.data || res.data.ok !== true) {
          reject(new Error((res.data && res.data.message) || 'PAY_ORDER_FAILED'))
          return
        }
        resolve(res.data)
      },
      fail: (err) => reject(new Error((err && err.errMsg) || 'PAY_NETWORK'))
    })
  })
}

/** 真实微信支付：服务端下单 → wx.requestPayment → 本机发权益 */
function payWithWechat(order) {
  const begun = Mem.beginPay(order)
  if (!begun.ok) return Promise.reject(new Error(begun.error.message))
  return request('/pay/order', {
    orderId: order.orderId,
    productId: order.productId,
    amount: order.amount
  }).then((data) => {
    const params = data.payParams
    if (!params || !params.package || !params.paySign) {
      throw new Error('PAY_PARAMS_MISSING')
    }
    return new Promise((resolve, reject) => {
      wx.requestPayment({
        timeStamp: params.timeStamp,
        nonceStr: params.nonceStr,
        package: params.package,
        signType: params.signType || 'RSA',
        paySign: params.paySign,
        success: () => {
          const paid = Mem.confirmPay(order)
          if (!paid.ok) {
            reject(new Error(paid.error.message))
            return
          }
          const granted = Ent.grantOrder(order)
          if (!granted.ok) {
            reject(new Error(granted.error.message))
            return
          }
          resolve({ order, membership: granted.membership })
        },
        fail: (err) => {
          Mem.failPay(order)
          reject(new Error((err && err.errMsg) || 'PAY_CANCEL'))
        }
      })
    })
  }).catch((err) => {
    // 下单 / 拉起支付失败后允许重试；已支付订单不会被 failPay 改状态
    Mem.failPay(order)
    throw err
  })
}

/** 内测开通：不扣款，走完整订单状态机后发权益 */
function activateTrial(order) {
  return new Promise((resolve, reject) => {
    const begun = Mem.beginPay(order)
    if (!begun.ok) {
      reject(new Error(begun.error.message))
      return
    }
    setTimeout(() => {
      const paid = Mem.confirmPay(order)
      if (!paid.ok) {
        reject(new Error(paid.error.message))
        return
      }
      const granted = Ent.grantOrder(order)
      if (!granted.ok) {
        reject(new Error(granted.error.message))
        return
      }
      resolve({ order, membership: granted.membership })
    }, 600)
  })
}

function setApi(url) {
  try {
    wx.setStorageSync(API_KEY, String(url || '').trim())
    return true
  } catch (err) {
    return false
  }
}

module.exports = {
  API_KEY,
  getApi,
  getMode,
  getPlatform,
  createOrder,
  payWithWechat,
  activateTrial,
  setApi
}