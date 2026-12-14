const test = require('node:test')
const assert = require('node:assert')

const storage = new Map()
let lastModal = null
let lastRoute = ''

global.wx = {
  getStorageSync(key) {
    return storage.has(key) ? storage.get(key) : ''
  },
  setStorageSync(key, value) {
    storage.set(key, value)
  },
  removeStorageSync(key) {
    storage.delete(key)
  },
  showModal(options) {
    lastModal = options
  },
  navigateTo(options) {
    lastRoute = options.url
  },
  showToast() {}
}

const Actions = require('../core/canvas-actions')
const Ent = require('../core/entitlement')

function makePage() {
  return {
    data: {},
    setData(patch) {
      Object.assign(this.data, patch)
    }
  }
}

test.beforeEach(() => {
  storage.clear()
  lastModal = null
  lastRoute = ''
})

test('refreshPlan 把会员态和额度写入页面', () => {
  const page = makePage()
  Actions.refreshPlan(page)
  assert.equal(page.data.isMember, false)
  assert.equal(page.data.quotaLimit, 3)
  assert.equal(page.data.quotaLeft, 3)
})

test('ensureQuota 有额度时扣减并返回 true', () => {
  const page = makePage()
  assert.equal(Actions.ensureQuota(page), true)
  assert.equal(page.data.quotaLeft, 2)
})

test('ensureQuota 用完时弹调查引导，确认后打开调查页', () => {
  const page = makePage()
  Ent.consume()
  Ent.consume()
  Ent.consume()

  assert.equal(Actions.ensureQuota(page), false)
  assert.ok(lastModal)
  assert.equal(lastModal.confirmText, '填调查 +3 次')

  lastModal.success({ confirm: true })
  assert.equal(lastRoute, '/pages/mobile/survey/index')
})

test('ensureQuota 用完时取消引导改为打开会员页', () => {
  const page = makePage()
  Ent.consume()
  Ent.consume()
  Ent.consume()

  Actions.ensureQuota(page)
  lastModal.success({ confirm: false, cancel: true })
  assert.equal(lastRoute, '/pages/mobile/member/index')
})