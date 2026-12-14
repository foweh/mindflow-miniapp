/**
 * entitlement.test.js —— 本机额度、调查奖励与 paywall 文案
 */

const test = require('node:test')
const assert = require('node:assert/strict')

const storage = {}
global.wx = {
  getStorageSync(key) {
    return storage[key]
  },
  setStorageSync(key, value) {
    storage[key] = value
  },
  removeStorageSync(key) {
    delete storage[key]
  }
}

const Ent = require('../core/entitlement')

const NOON = Date.UTC(2026, 11, 14, 4, 0, 0)

function reset() {
  Object.keys(storage).forEach((key) => delete storage[key])
}

test('免费额度：基础 3 次，调查 +3 次，每日只能领一次', () => {
  reset()
  assert.equal(Ent.getQuota(NOON).limit, 3)

  const first = Ent.addBonus('survey', 3, NOON)
  assert.equal(first.ok, true)
  assert.equal(first.quota.limit, 6)
  assert.equal(first.quota.remaining, 6)

  const second = Ent.addBonus('survey', 3, NOON)
  assert.equal(second.ok, false)
  assert.equal(second.reason, 'done')
  assert.equal(second.quota.limit, 6)
})

test('异常描述奖励：+3 次，每日只能领一次，可与调查叠加', () => {
  reset()
  Ent.addBonus('survey', 3, NOON)
  const error = Ent.addBonus('error', 3, NOON)
  assert.equal(error.ok, true)
  assert.equal(error.quota.limit, 9)
  assert.equal(Ent.addBonus('error', 3, NOON).ok, false)
})

test('调查提交：写入答案并发放奖励，重复提交不重复发', () => {
  reset()
  const answers = {
    scene: '学习 / 备考',
    feature: 'AI 生成整图',
    like: '排版好看',
    improve: '模板数量',
    price: '19.9 元买断'
  }
  const first = Ent.completeSurvey({ answers, note: '希望多些答辩模板' }, NOON)
  assert.equal(first.ok, true)
  assert.equal(first.quota.limit, 6)
  assert.equal(storage.mindflow_survey_v1.answers.price, '19.9 元买断')

  const second = Ent.completeSurvey({ answers }, NOON)
  assert.equal(second.ok, false)
  assert.equal(second.reason, 'done')
})

test('会员额度：单月 200 次，永久 100 次', () => {
  reset()
  storage.mindflow_membership_v1 = {
    type: 'monthly',
    startedAt: NOON,
    expireAt: NOON + 30 * 24 * 60 * 60 * 1000
  }
  assert.equal(Ent.getQuota(NOON).limit, 200)
  assert.equal(Ent.planLabel(NOON), '单月会员')

  storage.mindflow_membership_v1 = {
    type: 'lifetime',
    startedAt: NOON,
    expireAt: null
  }
  assert.equal(Ent.getQuota(NOON).limit, 100)
  assert.equal(Ent.planLabel(NOON), '永久会员')
})

test('会员不叠加调查/异常奖励，额度仍为 200 / 100', () => {
  reset()
  storage.mindflow_membership_v1 = {
    type: 'monthly',
    startedAt: NOON,
    expireAt: NOON + 30 * 24 * 60 * 60 * 1000
  }
  assert.equal(Ent.addBonus('survey', 3, NOON).reason, 'member')
  assert.equal(Ent.addBonus('error', 3, NOON).reason, 'member')
  assert.equal(Ent.getQuota(NOON).limit, 200)
  assert.equal(Ent.getQuota(NOON).bonus, 0)

  storage.mindflow_membership_v1 = { type: 'lifetime', startedAt: NOON, expireAt: null }
  assert.equal(Ent.getQuota(NOON).limit, 100)
})

test('paywall：免费先推调查，领过后推会员，会员用完只提示重置', () => {
  reset()
  const free = Ent.getPaywallContent(NOON)
  assert.equal(free.action, 'survey')
  assert.equal(free.confirmText, '填调查 +3 次')

  Ent.addBonus('survey', 3, NOON)
  const afterSurvey = Ent.getPaywallContent(NOON)
  assert.equal(afterSurvey.action, 'member')
  assert.equal(afterSurvey.confirmText, '开通会员')

  storage.mindflow_membership_v1 = { type: 'lifetime', startedAt: NOON, expireAt: null }
  storage.mindflow_quota_v1 = { date: Ent.formatDate(NOON), used: 100 }
  const member = Ent.getPaywallContent()
  assert.equal(member.action, 'none')
  assert.equal(member.showCancel, false)
})