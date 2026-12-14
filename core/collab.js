const URL_STORAGE = 'mindflow_collab_url'

function getServerUrl() {
  try {
    return String(wx.getStorageSync(URL_STORAGE) || '').trim()
  } catch (err) {
    return ''
  }
}

function setServerUrl(url) {
  try {
    wx.setStorageSync(URL_STORAGE, String(url || '').trim())
    return true
  } catch (err) {
    return false
  }
}

function createClient(options) {
  const config = options || {}
  let task = null
  let open = false
  let closed = false
  let joined = false
  let room = config.room || 'MF-8K2Q'
  let retryTimer = null
  let heartbeatTimer = null
  let lastRev = 0
  let snapshotProvider = config.getSnapshot || function () { return null }

  function emitStatus(status, detail) {
    if (config.onStatus) config.onStatus(status, detail)
  }

  function send(payload) {
    if (!task || !open) return false
    try {
      task.send({ data: JSON.stringify(payload) })
      return true
    } catch (err) {
      return false
    }
  }

  function join() {
    if (!open) return
    const snapshot = snapshotProvider()
    send({ type: 'join', room, clientId: config.clientId, name: config.name || '协作者', snapshot })
  }

  function scheduleReconnect() {
    if (closed) return
    clearTimeout(retryTimer)
    retryTimer = setTimeout(() => connect(), 3000)
  }

  function connect() {
    const url = getServerUrl()
    if (!url) {
      emitStatus('local', '未配置协作服务器')
      return false
    }
    if (task && open) return true
    if (typeof wx.connectSocket !== 'function') {
      emitStatus('local', '当前环境不支持 WebSocket')
      return false
    }

    closed = false
    emitStatus('connecting', url)
    try {
      task = wx.connectSocket({ url, timeout: 8000 })
    } catch (err) {
      emitStatus('offline', '连接失败')
      scheduleReconnect()
      return false
    }
    if (!task) {
      emitStatus('offline', '连接失败')
      scheduleReconnect()
      return false
    }

    task.onOpen(() => {
      open = true
      joined = false
      join()
      clearInterval(heartbeatTimer)
      heartbeatTimer = setInterval(() => send({ type: 'ping', at: Date.now() }), 20000)
      emitStatus('online', '已连接实时协作')
    })

    task.onMessage((event) => {
      let msg = null
      try {
        msg = JSON.parse(event.data)
      } catch (err) {
        return
      }
      if (!msg) return
      if (msg.type === 'joined') {
        joined = true
        if (msg.rev) lastRev = msg.rev
        if (msg.snapshot && config.onSnapshot) {
          config.onSnapshot(msg.snapshot, msg.rev, msg.peers)
        }
        if (config.onPeers) config.onPeers(msg.peers || 1)
        return
      }
      if (msg.type === 'state') {
        if (msg.rev) lastRev = msg.rev
        if (msg.by !== config.clientId && msg.snapshot && config.onSnapshot) {
          config.onSnapshot(msg.snapshot, msg.rev, msg.peers)
        }
        if (config.onPeers) config.onPeers(msg.peers || 1)
        return
      }
      if (msg.type === 'presence') {
        if (config.onPeers) config.onPeers(msg.peers || 1)
        return
      }
      if (msg.type === 'error' && config.onStatus) {
        config.onStatus('error', msg.message || '协作服务返回错误')
      }
    })

    task.onClose(() => {
      open = false
      joined = false
      clearInterval(heartbeatTimer)
      emitStatus('offline', '协作连接已断开')
      scheduleReconnect()
    })

    task.onError(() => {
      open = false
      joined = false
      emitStatus('offline', '协作连接异常')
    })
    return true
  }

  function publish(snapshot) {
    if (!open || !joined) return false
    return send({
      type: 'update',
      room,
      clientId: config.clientId,
      snapshot,
      baseRev: lastRev
    })
  }

  function changeRoom(nextRoom, snapshot) {
    room = String(nextRoom || '').trim().toUpperCase() || 'MF-8K2Q'
    lastRev = 0
    if (open) {
      send({ type: 'leave', room })
      joined = false
      send({ type: 'join', room, clientId: config.clientId, name: config.name || '协作者', snapshot })
    } else {
      connect()
    }
  }

  function close() {
    closed = true
    clearTimeout(retryTimer)
    clearInterval(heartbeatTimer)
    if (task) {
      try { task.close({ code: 1000, reason: 'page closed' }) } catch (err) {}
    }
    task = null
    open = false
    joined = false
  }

  return {
    connect,
    publish,
    changeRoom,
    close,
    isOnline: function () { return open && joined },
    getRev: function () { return lastRev }
  }
}

module.exports = {
  getServerUrl,
  setServerUrl,
  createClient
}