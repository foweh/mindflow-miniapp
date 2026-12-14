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

function makeError(message) {
  return new Error(message)
}

function grantPaidOrder(order) {
  const paid = Mem.confirmPay(order)
  if (!paid.ok) throw makeError(paid.error.message)
  const granted = Ent.grantOrder(order)
  if (!granted.ok) throw makeError(granted.error.message)
  return { order, membership: granted.membership }
}

function getApi() {
  try {
    const stored = String(wx.getStorageSync(API_KEY) || '').trim()
    if (stored) return stored.replace(/\/$/, '')
  } catch (err) {
    // 本机未配置支付地址，继续读全局配置。
  }
  try {
    const app = getApp()
    return String((app && app.globalData && app.globalData.payApi) || '').replace(/\/$/, '')
  } catch {
    // App 尚未初始化时按未配置处理。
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
  } catch {
    // 取不到平台信息时按 Android 处理，iOS 的下单限制由服务端兜底。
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
        /** @type {any} */
        const body = res.data
        if (res.statusCode < 200 || res.statusCode >= 300 || !body || body.ok !== true) {
          reject(new Error((body && body.message) || 'PAY_ORDER_FAILED'))
          return
        }
        resolve(body)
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
          try {
            resolve(grantPaidOrder(order))
          } catch (err) {
            reject(err)
          }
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
      try {
        resolve(grantPaidOrder(order))
      } catch (err) {
        reject(err)
      }
    }, 600)
  })
}

function setApi(url) {
  try {
    wx.setStorageSync(API_KEY, String(url || '').trim())
    return true
  } catch {
    // 存储不可用时返回 false，由设置页提示“保存失败”。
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