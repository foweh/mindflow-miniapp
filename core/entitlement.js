/**
 * entitlement.js —— 本机会员权益与每日 AI 额度
 *
 * 说明：当前版本把会员与额度保存在本机缓存；正式接入账号体系后，
 * 把 getMembership/saveMembership 换成服务端读写即可，页面无需改动。
 */

const Mem = require('./membership')

const MEMBER_KEY = 'mindflow_membership_v1'
const QUOTA_KEY = 'mindflow_quota_v1'
const BONUS_KEY = 'mindflow_bonus_v1'
const SURVEY_KEY = 'mindflow_survey_v1'
const BONUS_STEP = 3

function read(key, fallback) {
  try {
    const value = wx.getStorageSync(key)
    return value || fallback
  } catch {
    // 本机缓存不可读时回退默认值，不阻塞页面渲染。
    return fallback
  }
}

function write(key, value) {
  try {
    wx.setStorageSync(key, value)
    return true
  } catch {
    // 存储配额满或隐私模式：调用方按“未保存”处理。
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
    try {
      wx.removeStorageSync(MEMBER_KEY)
    } catch (err) {
      // 删除失败说明本来就没有可删的键，忽略。
    }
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
  if (state === 'monthly') return '单月会员'
  if (state === 'trial') return '体验会员'
  if (state === 'expired') return '会员已过期'
  return '免费版'
}

function planDesc(now) {
  const membership = getMembership()
  const state = status(now)
  if (state === 'lifetime') return '一次买断，永久有效 · 每天 100 次'
  if (state === 'monthly') {
    return '有效期至 ' + formatDate(membership.expireAt) + ' · 每天 200 次'
  }
  if (state === 'trial') {
    return '有效期至 ' + formatDate(membership.expireAt) + ' · 每天 100 次'
  }
  if (state === 'expired') return '续费后立即恢复会员额度'
  return '每天 3 次 AI 生成，填调查可再 +3 次'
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

function getBonus(now) {
  const ts = now == null ? Date.now() : now
  const date = dayKey(ts)
  const stored = read(BONUS_KEY, null)
  const sameDay = stored && stored.date === date
  return {
    date,
    survey: !!(sameDay && stored.survey),
    error: !!(sameDay && stored.error),
    count: sameDay ? Math.max(0, Number(stored.count) || 0) : 0
  }
}

function saveBonus(bonus) {
  return write(BONUS_KEY, { date: bonus.date, survey: !!bonus.survey, error: !!bonus.error, count: bonus.count || 0 })
}

/** 当日奖励次数：使用调查 / 异常描述各一次，每次 +3；仅免费档生效 */
function addBonus(kind, count, now) {
  const ts = now == null ? Date.now() : now
  const step = Math.max(1, Number(count) || BONUS_STEP)
  if (kind !== 'survey' && kind !== 'error') {
    return { ok: false, reason: 'kind', quota: getQuota(ts) }
  }
  if (isMember(ts)) {
    return { ok: false, reason: 'member', quota: getQuota(ts) }
  }
  const bonus = getBonus(ts)
  if (bonus[kind]) {
    return { ok: false, reason: 'done', quota: getQuota(ts) }
  }
  bonus[kind] = true
  bonus.count += step
  if (!saveBonus(bonus)) {
    return { ok: false, reason: 'storage', quota: getQuota(ts) }
  }
  return { ok: true, quota: getQuota(ts) }
}

function hasSurveyToday(now) {
  return getBonus(now).survey
}

function completeSurvey(payload, now) {
  const ts = now == null ? Date.now() : now
  if (isMember(ts)) {
    return { ok: false, reason: 'member', quota: getQuota(ts) }
  }
  if (hasSurveyToday(ts)) {
    return { ok: false, reason: 'done', quota: getQuota(ts) }
  }
  const data = payload || {}
  const saved = write(SURVEY_KEY, {
    date: dayKey(ts),
    at: ts,
    answers: data.answers || {},
    note: String(data.note || '').slice(0, 300)
  })
  if (!saved) {
    return { ok: false, reason: 'storage', quota: getQuota(ts) }
  }
  const added = addBonus('survey', BONUS_STEP, ts)
  return added
}

function getQuota(now) {
  const ts = now == null ? Date.now() : now
  const date = dayKey(ts)
  const stored = read(QUOTA_KEY, null)
  const used = stored && stored.date === date ? Math.max(0, Number(stored.used) || 0) : 0
  const plan = status(ts)
  const member = Mem.isActive(getMembership(), ts)
  const baseLimit = Mem.quotaFor(plan)
  const bonus = getBonus(ts)
  const extra = member ? 0 : bonus.count
  const limit = baseLimit + extra
  return {
    date,
    used,
    baseLimit,
    bonus: extra,
    limit,
    remaining: Math.max(0, limit - used),
    isMember: member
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

function getPaywallContent(now) {
  const ts = now == null ? Date.now() : now
  const quota = getQuota(ts)
  const bonus = getBonus(ts)
  if (quota.isMember) {
    return {
      title: '今日会员次数已用完',
      content: '会员每天 ' + quota.baseLimit + ' 次 AI 生成/扩写，明天 0 点自动重置。',
      confirmText: '知道了',
      cancelText: '取消',
      action: 'none',
      showCancel: false
    }
  }
  if (!bonus.survey) {
    return {
      title: '今日免费次数已用完',
      content: '免费版每天 3 次。填写 1 分钟使用调查，今日 +3 次；也可以开通会员：单月 9.9 元 / 每天 200 次，买断 19.9 元 / 每天 100 次。',
      confirmText: '填调查 +3 次',
      cancelText: '开通会员',
      action: 'survey',
      showCancel: true
    }
  }
  return {
    title: '今日免费次数已用完',
    content: '今天的调查 +3 次已经领过，明天再来；开通会员可立即继续：单月 9.9 元 / 每天 200 次，买断 19.9 元 / 每天 100 次。',
    confirmText: '开通会员',
    cancelText: '明天再来',
    action: 'member',
    showCancel: true
  }
}

module.exports = {
  MEMBER_KEY,
  QUOTA_KEY,
  BONUS_KEY,
  SURVEY_KEY,
  BONUS_STEP,
  getMembership,
  saveMembership,
  status,
  isMember,
  planLabel,
  planDesc,
  getBonus,
  addBonus,
  hasSurveyToday,
  completeSurvey,
  getQuota,
  consume,
  refund,
  grantOrder,
  getPaywallContent,
  formatDate
}