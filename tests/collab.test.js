const test = require('node:test')
const assert = require('node:assert')

const storage = new Map()
let lastTask = null

function makeTask() {
  const handlers = {}
  return {
    sent: [],
    closed: false,
    send(payload) {
      this.sent.push(JSON.parse(payload.data))
    },
    close() {
      this.closed = true
    },
    onOpen(fn) {
      handlers.open = fn
    },
    onMessage(fn) {
      handlers.message = fn
    },
    onClose(fn) {
      handlers.close = fn
    },
    onError(fn) {
      handlers.error = fn
    },
    emit(name, arg) {
      if (handlers[name]) handlers[name](arg)
    }
  }
}

global.wx = {
  getStorageSync(key) {
    return storage.has(key) ? storage.get(key) : ''
  },
  setStorageSync(key, value) {
    storage.set(key, value)
  },
  connectSocket() {
    lastTask = makeTask()
    return lastTask
  }
}

const Collab = require('../core/collab')

test.beforeEach(() => {
  storage.clear()
  lastTask = null
})

test('getToken 读取本机协作 token，未配置时返回空串', () => {
  assert.equal(Collab.getToken(), '')
  storage.set(Collab.TOKEN_STORAGE, '  audit-secret  ')
  assert.equal(Collab.getToken(), 'audit-secret')
})

test('getServerUrl 读取并去除首尾空格', () => {
  storage.set(Collab.URL_STORAGE, ' ws://127.0.0.1:8787 ')
  assert.equal(Collab.getServerUrl(), 'ws://127.0.0.1:8787')
})

test('存储不可读时 getToken / getServerUrl 回退空串', () => {
  const original = global.wx.getStorageSync
  global.wx.getStorageSync = () => {
    throw new Error('storage unavailable')
  }
  assert.equal(Collab.getToken(), '')
  assert.equal(Collab.getServerUrl(), '')
  global.wx.getStorageSync = original
})

test('createClient 完成连接、加入、发布、换房与关闭', () => {
  storage.set(Collab.URL_STORAGE, 'ws://127.0.0.1:8787')
  storage.set(Collab.TOKEN_STORAGE, 'secret')
  const snapshots = []
  const peers = []
  const statuses = []
  const client = Collab.createClient({
    room: 'A',
    clientId: 'me',
    name: '我',
    getSnapshot() {
      return { v: 1 }
    },
    onSnapshot(snapshot, rev, count) {
      snapshots.push({ snapshot, rev, count })
    },
    onPeers(count) {
      peers.push(count)
    },
    onStatus(status) {
      statuses.push(status)
    }
  })

  assert.equal(client.connect(), true)
  assert.equal(statuses[0], 'connecting')
  lastTask.emit('open')
  assert.equal(lastTask.sent[0].type, 'join')
  assert.equal(lastTask.sent[0].token, 'secret')
  assert.equal(statuses[1], 'online')

  lastTask.emit('message', {
    data: JSON.stringify({ type: 'joined', rev: 1, peers: 2, snapshot: { v: 1 } })
  })
  assert.equal(snapshots.length, 1)
  assert.equal(snapshots[0].rev, 1)
  assert.equal(peers[0], 2)
  assert.equal(client.isOnline(), true)

  assert.equal(client.publish({ v: 2 }), true)
  assert.equal(lastTask.sent[1].type, 'update')
  assert.equal(lastTask.sent[1].baseRev, 1)

  client.changeRoom('b', { v: 3 })
  assert.equal(lastTask.sent[2].type, 'leave')
  assert.equal(lastTask.sent[3].type, 'join')
  assert.equal(lastTask.sent[3].room, 'B')

  client.close()
  assert.equal(lastTask.closed, true)
  assert.equal(client.isOnline(), false)
})