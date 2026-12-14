/**
 * membership.js —— 会员商品、订单状态机与权益发放（纯函数，不依赖 wx）
 *
 * 口径：
 * - 免费版每天 3 次 AI 生成/扩写；永久会员每天 100 次；
 * - 商品只有一档：5 元买断永久会员（首发价，原价 19.9 元）；
 * - 订单状态：待支付 → 支付中 → 已支付 / 支付失败 / 已关闭（15 分钟未支付）；
 * - 权益发放以 orderId 幂等，同一个订单重复回调只发一次。
 */

const DAY = 24 * 60 * 60 * 1000
const MAX_DAYS = 365
const FREE_QUOTA = 3
const MEMBER_QUOTA = 100

const PRODUCTS = [
  {
    id: 'MF-L-05',
    name: 'MindFlow 永久会员',
    amount: 500,
    strikeAmount: 1990,
    days: null,
    type: 'lifetime',
    status: 'on',
    badge: '首发价'
  }
]

const ERRORS = {
  PAY_001: { message: '订单不存在', retryable: false },
  PAY_002: { message: '支付未完成，请重试', retryable: true },
  PAY_003: { message: '订单已支付', retryable: false },
  PAY_004: { message: '支付成功，权益发放中', retryable: true },
  PAY_005: { message: '订单已关闭，请重新下单', retryable: false },
  PAY_006: { message: '当前平台暂不支持在微信内购买虚拟权益', retryable: false }
}

function error(code, extra) {
  const base = ERRORS[code] || { message: '操作失败，请重试', retryable: false }
  return Object.assign({ code, message: base.message, retryable: base.retryable }, extra || {})
}

function yuan(cents) {
  const value = Number(cents) || 0
  return (value / 100).toFixed(value % 100 === 0 ? 0 : 1)
}

function createMembership(opts) {
  const o = opts || {}
  const now = o.now == null ? Date.now() : o.now
  const type = o.type || 'lifetime'
  const days = o.days == null ? 30 : o.days
  return {
    type,
    source: o.source || 'purchase',
    startedAt: now,
    expireAt: type === 'lifetime' ? null : now + days * DAY,
    orderId: o.orderId || null
  }
}

function isActive(m, now) {
  if (!m) return false
  if (m.type === 'lifetime') return true
  return m.expireAt != null && m.expireAt > (now == null ? Date.now() : now)
}

/** none / monthly / trial / lifetime / expired */
function status(m, now) {
  if (!m) return 'none'
  if (m.type === 'lifetime') return 'lifetime'
  return m.expireAt > (now == null ? Date.now() : now) ? m.type : 'expired'
}

function daysLeft(m, now) {
  if (!m || m.type === 'lifetime') return null
  const ts = now == null ? Date.now() : now
  return Math.max(0, Math.ceil((m.expireAt - ts) / DAY))
}

/** 续费：从较晚的到期时间或现在起算，总时长不超过 365 天 */
function renew(m, days, now) {
  const ts = now == null ? Date.now() : now
  if (m && m.type === 'lifetime') return m
  const base = m && m.expireAt && m.expireAt > ts ? m.expireAt : ts
  const capped = Math.min(base + days * DAY, ts + MAX_DAYS * DAY)
  if (!m) return createMembership({ type: 'monthly', days, now: ts })
  m.type = m.type === 'trial' ? 'trial' : 'monthly'
  m.expireAt = capped
  return m
}

/** 商品列表：过滤下架商品；iOS 隐藏购买能力（虚拟权益平台限制） */
function productsFor(platform) {
  const ios = platform === 'ios'
  return PRODUCTS.filter((p) => p.status !== 'off').map((p) => {
    return Object.assign({}, p, {
      buyable: !ios,
      priceText: yuan(p.amount),
      strikeText: p.strikeAmount ? yuan(p.strikeAmount) : null
    })
  })
}

function findProduct(productId) {
  return PRODUCTS.find((p) => p.id === productId) || null
}

function createOrder(opts) {
  const o = opts || {}
  const now = o.now == null ? Date.now() : o.now
  const product = findProduct(o.productId)
  if (!product || product.status === 'off') return { ok: false, error: error('PAY_001') }
  if (o.platform === 'ios') return { ok: false, error: error('PAY_006') }
  return {
    ok: true,
    order: {
      orderId: 'o' + now.toString(36) + Math.random().toString(36).slice(2, 6),
      userId: o.userId || 'local',
      productId: product.id,
      productName: product.name,
      amount: product.amount,
      type: product.type,
      days: product.days,
      status: '待支付',
      createdAt: now,
      expireAt: now + 15 * 60 * 1000,
      paidAt: null,
      membershipGranted: false
    }
  }
}

function isExpired(order, now) {
  return !!order && order.status === '待支付' && order.expireAt <= (now == null ? Date.now() : now)
}

function beginPay(order, now) {
  const ts = now == null ? Date.now() : now
  if (!order) return { ok: false, error: error('PAY_001') }
  if (order.status === '已支付') return { ok: false, error: error('PAY_003') }
  if (order.status === '已关闭') return { ok: false, error: error('PAY_005') }
  if (isExpired(order, ts)) {
    order.status = '已关闭'
    return { ok: false, error: error('PAY_005', { message: '订单已超时关闭，请重新下单' }) }
  }
  if (order.status !== '待支付' && order.status !== '支付失败') {
    return { ok: false, error: error('PAY_002') }
  }
  order.status = '支付中'
  return { ok: true, order }
}

/** 支付回调：已支付订单再次回调返回 duplicated，不重复发权益 */
function confirmPay(order, opts) {
  const o = opts || {}
  const now = o.now == null ? Date.now() : o.now
  if (!order) return { ok: false, error: error('PAY_001') }
  if (order.status === '已支付') return { ok: true, order, duplicated: true }
  if (order.status === '已关闭') return { ok: false, error: error('PAY_005') }
  order.status = '已支付'
  order.paidAt = now
  return { ok: true, order }
}

function failPay(order, now) {
  if (!order) return { ok: false, error: error('PAY_001') }
  if (order.status === '已支付') return { ok: false, error: error('PAY_003') }
  order.status = '支付失败'
  order.failedAt = now == null ? Date.now() : now
  return { ok: true, order }
}

function closeIfExpired(order, now) {
  if (isExpired(order, now)) {
    order.status = '已关闭'
    return { closed: true, order }
  }
  return { closed: false, order }
}

function grantForOrder(order, membership, now) {
  const ts = now == null ? Date.now() : now
  if (!order) return { ok: false, error: error('PAY_001') }
  if (order.membershipGranted) return { ok: true, membership, duplicated: true }
  if (order.status !== '已支付') return { ok: false, error: error('PAY_002') }

  let next
  if (order.type === 'lifetime') {
    next = { type: 'lifetime', source: 'purchase', startedAt: ts, expireAt: null, orderId: order.orderId }
  } else {
    next = renew(membership, order.days || 30, ts)
    if (!next || next.type === 'lifetime') {
      next = createMembership({ type: 'monthly', days: order.days || 30, now: ts, orderId: order.orderId })
    }
  }
  order.membershipGranted = true
  return { ok: true, membership: next }
}

function quotaFor(isMember) {
  return isMember ? MEMBER_QUOTA : FREE_QUOTA
}

module.exports = {
  DAY,
  MAX_DAYS,
  FREE_QUOTA,
  MEMBER_QUOTA,
  PRODUCTS,
  ERRORS,
  error,
  yuan,
  createMembership,
  isActive,
  status,
  daysLeft,
  renew,
  productsFor,
  findProduct,
  createOrder,
  isExpired,
  beginPay,
  confirmPay,
  failPay,
  closeIfExpired,
  grantForOrder,
  quotaFor
}