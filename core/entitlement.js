/**
 * entitlement.js —— 本机会员权益与每日 AI 额度
 *
 * 说明：当前版本把会员与额度保存在本机缓存；正式接入账号体系后，
 * 把 getMembership/saveMembership 换成服务端读写即可，页面无需改动。
 */

const Mem = require('./membership')

const MEMBER_KEY = 'mindflow_membership_v1'
const QUOTA_KEY = 'mindflow_quota_v1'

function read(key, fallback) {
  try {
    const value = wx.getStorageSync(key)
    return value || fallback
  } catch (err) {
    return fallback
  }
}

function write(key, value) {
  try {
    wx.setStorageSync(key, value)
    return true
  } catch (err) {
    return false
  }
}

function getMembership() {
  const stored = read(MEMBER_KEY, null)
  if (!stored || typeof stored !== 'object') return null
  return stored
}

function saveMembership(membership) {
  if (!membership) {
    try { wx.removeStorageSync(MEMBER_KEY) } catch (err) {}
    return false
  }
  return write(MEMBER_KEY, membership)
}

function status(now) {
  return Mem.status(getMembership(), now)
}

function isMember(now) {
  return Mem.isActive(getMembership(), now)
}

function planLabel(now) {
  const state = status(now)
  if (state === 'lifetime') return '永久会员'
  if (state === 'monthly') return '会员'
  if (state === 'trial') return '体验会员'
  if (state === 'expired') return '会员已过期'
  return '免费版'
}

function planDesc(now) {
  const membership = getMembership()
  const state = status(now)
  if (state === 'lifetime') return '一次买断，永久有效'
  if (state === 'monthly' || state === 'trial') {
    return '有效期至 ' + formatDate(membership.expireAt)
  }
  if (state === 'expired') return '续费后立即恢复会员额度'
  return '每天 3 次 AI 生成，导出带水印'
}

function formatDate(ts) {
  const date = new Date(ts)
  if (isNaN(date.getTime())) return ''
  const month = date.getMonth() + 1
  const day = date.getDate()
  return date.getFullYear() + '-' + (month < 10 ? '0' + month : month) + '-' + (day < 10 ? '0' + day : day)
}

function dayKey(now) {
  return formatDate(now == null ? Date.now() : now)
}

function getQuota(now) {
  const ts = now == null ? Date.now() : now
  const date = dayKey(ts)
  const stored = read(QUOTA_KEY, null)
  const used = stored && stored.date === date ? Math.max(0, Number(stored.used) || 0) : 0
  const limit = Mem.quotaFor(isMember(ts))
  return {
    date,
    used,
    limit,
    remaining: Math.max(0, limit - used),
    isMember: isMember(ts)
  }
}

function saveQuota(quota) {
  return write(QUOTA_KEY, { date: quota.date, used: quota.used })
}

/** 扣一次 AI 生成/扩写额度；返回 { ok, quota } */
function consume(count, now) {
  const step = Math.max(1, Number(count) || 1)
  const quota = getQuota(now)
  if (quota.remaining < step) {
    return { ok: false, quota }
  }
  quota.used += step
  quota.remaining = Math.max(0, quota.limit - quota.used)
  saveQuota(quota)
  return { ok: true, quota }
}

/** 退款：AI 请求失败时把次数加回去，避免用户白扣 */
function refund(count, now) {
  const step = Math.max(1, Number(count) || 1)
  const quota = getQuota(now)
  quota.used = Math.max(0, quota.used - step)
  quota.remaining = Math.max(0, quota.limit - quota.used)
  saveQuota(quota)
  return quota
}

/** 支付成功后发放权益；幂等由订单上的 membershipGranted 保证 */
function grantOrder(order, now) {
  const ts = now == null ? Date.now() : now
  const result = Mem.grantForOrder(order, getMembership(), ts)
  if (result.ok && result.membership) {
    if (!saveMembership(result.membership)) {
      if (order) order.membershipGranted = false
      return { ok: false, error: Mem.error('PAY_004') }
    }
  }
  return result
}

function getPaywallContent() {
  const quota = getQuota()
  if (quota.isMember) {
    return {
      title: '今日会员次数已用完',
      content: '会员每天 ' + quota.limit + ' 次 AI 生成/扩写，明天 0 点自动重置。',
      confirmText: '知道了',
      cancelText: '取消',
      upgrade: false
    }
  }
  return {
    title: '今日免费次数已用完',
    content: '免费版每天 ' + quota.limit + ' 次 AI 生成/扩写。开通永久会员，每天 100 次，导出分享图不带水印。',
    confirmText: '¥5 开通',
    cancelText: '明天再来',
    upgrade: true
  }
}

module.exports = {
  MEMBER_KEY,
  QUOTA_KEY,
  getMembership,
  saveMembership,
  status,
  isMember,
  planLabel,
  planDesc,
  getQuota,
  consume,
  refund,
  grantOrder,
  getPaywallContent,
  formatDate
}