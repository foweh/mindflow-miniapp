/**
 * membership.test.js —— 会员商品、订单状态机与权益发放白盒测试
 * 覆盖：商品价格、iOS 限制、订单超时、支付回调幂等、永久会员发放、额度口径。
 */

const test = require('node:test')
const assert = require('node:assert/strict')
const Mem = require('../core/membership')

const NOON = Date.UTC(2026, 11, 14, 4, 0, 0)

test('商品：只有一档 5 元永久会员，iOS 不展示购买能力', () => {
  const list = Mem.productsFor('android')
  assert.equal(list.length, 1)
  assert.equal(list[0].id, 'MF-L-05')
  assert.equal(list[0].priceText, '5')
  assert.equal(list[0].strikeText, '19.9')
  assert.equal(list[0].buyable, true)
  assert.equal(list[0].type, 'lifetime')

  const ios = Mem.productsFor('ios')
  assert.equal(ios.length, 1)
  assert.equal(ios[0].buyable, false)
})

test('下单：金额 500 分、15 分钟过期，iOS 下单 PAY_006', () => {
  const result = Mem.createOrder({ productId: 'MF-L-05', now: NOON })
  assert.equal(result.ok, true)
  assert.equal(result.order.amount, 500)
  assert.equal(result.order.status, '待支付')
  assert.equal(result.order.type, 'lifetime')
  assert.equal(result.order.expireAt, NOON + 15 * 60 * 1000)

  const ios = Mem.createOrder({ productId: 'MF-L-05', platform: 'ios', now: NOON })
  assert.equal(ios.ok, false)
  assert.equal(ios.error.code, 'PAY_006')

  const missing = Mem.createOrder({ productId: 'NOPE', now: NOON })
  assert.equal(missing.error.code, 'PAY_001')
})

test('订单超时关闭，之后不能拉起支付', () => {
  const order = Mem.createOrder({ productId: 'MF-L-05', now: NOON }).order
  assert.equal(Mem.closeIfExpired(order, NOON + 60 * 1000).closed, false)
  assert.equal(Mem.closeIfExpired(order, NOON + 16 * 60 * 1000).closed, true)
  assert.equal(order.status, '已关闭')
  assert.equal(Mem.beginPay(order, NOON + 17 * 60 * 1000).error.code, 'PAY_005')
})

test('支付状态机：待支付 → 支付中 → 已支付，重复回调幂等', () => {
  const order = Mem.createOrder({ productId: 'MF-L-05', now: NOON }).order
  assert.equal(Mem.beginPay(order, NOON).ok, true)
  assert.equal(order.status, '支付中')
  assert.equal(Mem.confirmPay(order, { now: NOON }).ok, true)
  assert.equal(order.status, '已支付')
  const again = Mem.confirmPay(order, { now: NOON + 1000 })
  assert.equal(again.duplicated, true)

  const failed = Mem.createOrder({ productId: 'MF-L-05', now: NOON }).order
  Mem.beginPay(failed, NOON)
  assert.equal(Mem.failPay(failed, NOON).ok, true)
  assert.equal(failed.status, '支付失败')
  assert.equal(Mem.confirmPay(failed, { now: NOON + 10 }).ok, true)
})

test('权益发放：永久覆盖，重复回调不重复发', () => {
  const order = Mem.createOrder({ productId: 'MF-L-05', now: NOON }).order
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

test('未支付订单不发放权益', () => {
  const order = Mem.createOrder({ productId: 'MF-L-05', now: NOON }).order
  assert.equal(Mem.grantForOrder(order, null, NOON).error.code, 'PAY_002')
  assert.equal(Mem.grantForOrder(null, null, NOON).error.code, 'PAY_001')
})

test('额度口径：免费 3 次、会员 100 次', () => {
  assert.equal(Mem.quotaFor(false), 3)
  assert.equal(Mem.quotaFor(true), 100)
  assert.equal(Mem.FREE_QUOTA, 3)
  assert.equal(Mem.MEMBER_QUOTA, 100)
})