/**
 * membership.test.js —— 会员商品、订单状态机与权益发放白盒测试
 * 覆盖：两档价格、额度口径、iOS 限制、订单超时、支付回调幂等、会员发放。
 */

const test = require('node:test')
const assert = require('node:assert/strict')
const Mem = require('../core/membership')

const NOON = Date.UTC(2026, 11, 14, 4, 0, 0)

test('商品：19.9 永久买断 + 9.9 单月，额度分别为 100 / 200', () => {
  const list = Mem.productsFor('android')
  assert.equal(list.length, 2)

  const lifetime = list.find((item) => item.id === 'MF-L-199')
  assert.equal(lifetime.priceText, '19.9')
  assert.equal(lifetime.type, 'lifetime')
  assert.equal(lifetime.quota, 100)
  assert.equal(lifetime.buyable, true)

  const monthly = list.find((item) => item.id === 'MF-M-99')
  assert.equal(monthly.priceText, '9.9')
  assert.equal(monthly.type, 'monthly')
  assert.equal(monthly.days, 30)
  assert.equal(monthly.quota, 200)

  const ios = Mem.productsFor('ios')
  assert.equal(ios.every((item) => item.buyable === false), true)
})

test('下单：金额 1990 / 990 分，15 分钟过期，iOS 下单 PAY_006', () => {
  const lifetime = Mem.createOrder({ productId: 'MF-L-199', now: NOON })
  assert.equal(lifetime.ok, true)
  assert.equal(lifetime.order.amount, 1990)
  assert.equal(lifetime.order.status, '待支付')
  assert.equal(lifetime.order.type, 'lifetime')
  assert.equal(lifetime.order.expireAt, NOON + 15 * 60 * 1000)

  const monthly = Mem.createOrder({ productId: 'MF-M-99', now: NOON })
  assert.equal(monthly.ok, true)
  assert.equal(monthly.order.amount, 990)
  assert.equal(monthly.order.type, 'monthly')
  assert.equal(monthly.order.days, 30)

  const ios = Mem.createOrder({ productId: 'MF-L-199', platform: 'ios', now: NOON })
  assert.equal(ios.ok, false)
  assert.equal(ios.error.code, 'PAY_006')

  const missing = Mem.createOrder({ productId: 'NOPE', now: NOON })
  assert.equal(missing.error.code, 'PAY_001')
})

test('订单超时关闭，之后不能拉起支付', () => {
  const order = Mem.createOrder({ productId: 'MF-L-199', now: NOON }).order
  assert.equal(Mem.closeIfExpired(order, NOON + 60 * 1000).closed, false)
  assert.equal(Mem.closeIfExpired(order, NOON + 16 * 60 * 1000).closed, true)
  assert.equal(order.status, '已关闭')
  assert.equal(Mem.beginPay(order, NOON + 17 * 60 * 1000).error.code, 'PAY_005')
})

test('支付状态机：待支付 → 支付中 → 已支付，重复回调幂等', () => {
  const order = Mem.createOrder({ productId: 'MF-L-199', now: NOON }).order
  assert.equal(Mem.beginPay(order, NOON).ok, true)
  assert.equal(order.status, '支付中')
  assert.equal(Mem.confirmPay(order, { now: NOON }).ok, true)
  assert.equal(order.status, '已支付')
  const again = Mem.confirmPay(order, { now: NOON + 1000 })
  assert.equal(again.duplicated, true)

  const failed = Mem.createOrder({ productId: 'MF-L-199', now: NOON }).order
  Mem.beginPay(failed, NOON)
  assert.equal(Mem.failPay(failed, NOON).ok, true)
  assert.equal(failed.status, '支付失败')
  assert.equal(Mem.confirmPay(failed, { now: NOON + 10 }).ok, true)
})

test('权益发放：永久覆盖，重复回调不重复发', () => {
  const order = Mem.createOrder({ productId: 'MF-L-199', now: NOON }).order
  Mem.beginPay(order, NOON)
  Mem.confirmPay(order, { now: NOON })
  const first = Mem.grantForOrder(order, null, NOON)
  assert.equal(first.ok, true)
  assert.equal(first.membership.type, 'lifetime')
  assert.equal(first.membership.expireAt, null)
  assert.equal(Mem.isActive(first.membership, NOON + 9999 * Mem.DAY), true)

  const dup = Mem.grantForOrder(order, first.membership, NOON + 1000)
  assert.equal(dup.duplicated, true)
  assert.equal(Mem.daysLeft(first.membership, NOON), null)
})

test('单月权益：30 天有效，额度 200', () => {
  const order = Mem.createOrder({ productId: 'MF-M-99', now: NOON }).order
  Mem.beginPay(order, NOON)
  Mem.confirmPay(order, { now: NOON })
  const grant = Mem.grantForOrder(order, null, NOON)
  assert.equal(grant.ok, true)
  assert.equal(grant.membership.type, 'monthly')
  assert.equal(grant.membership.expireAt, NOON + 30 * Mem.DAY)
  assert.equal(Mem.quotaFor(grant.membership), 200)
})

test('单月订单不把永久会员降级', () => {
  const lifetime = Mem.createMembership({ type: 'lifetime', now: NOON })
  const order = Mem.createOrder({ productId: 'MF-M-99', now: NOON }).order
  Mem.beginPay(order, NOON)
  Mem.confirmPay(order, { now: NOON })
  const grant = Mem.grantForOrder(order, lifetime, NOON)
  assert.equal(grant.membership.type, 'lifetime')
  assert.equal(grant.membership.expireAt, null)
  assert.equal(Mem.quotaFor(grant.membership), 100)
})

test('试用会员购买单月后按 monthly 200 次计算', () => {
  const trial = Mem.createMembership({ type: 'trial', days: 7, now: NOON })
  const order = Mem.createOrder({ productId: 'MF-M-99', now: NOON }).order
  Mem.beginPay(order, NOON)
  Mem.confirmPay(order, { now: NOON })
  const grant = Mem.grantForOrder(order, trial, NOON)
  assert.equal(grant.membership.type, 'monthly')
  assert.equal(Mem.quotaFor(grant.membership), 200)
})

test('未支付订单不发放权益', () => {
  const order = Mem.createOrder({ productId: 'MF-L-199', now: NOON }).order
  assert.equal(Mem.grantForOrder(order, null, NOON).error.code, 'PAY_002')
  assert.equal(Mem.grantForOrder(null, null, NOON).error.code, 'PAY_001')
})

test('额度口径：免费 3 次、买断 100 次、单月 200 次', () => {
  assert.equal(Mem.quotaFor(false), 3)
  assert.equal(Mem.quotaFor('lifetime'), 100)
  assert.equal(Mem.quotaFor('monthly'), 200)
  assert.equal(Mem.quotaFor(true), 100)
  assert.equal(Mem.FREE_QUOTA, 3)
  assert.equal(Mem.MEMBER_QUOTA, 100)
  assert.equal(Mem.MONTHLY_QUOTA, 200)
})