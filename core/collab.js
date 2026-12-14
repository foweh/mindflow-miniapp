const URL_STORAGE = 'mindflow_collab_url'
const TOKEN_STORAGE = 'mindflow_collab_token'

function getServerUrl() {
  try {
    return String(wx.getStorageSync(URL_STORAGE) || '').trim()
  } catch (err) {
    // 本地缓存不可用时按未配置处理，协作入口会提示“未配置服务器”。
    return ''
  }
}

function getToken() {
  try {
    return String(wx.getStorageSync(TOKEN_STORAGE) || '').trim()
  } catch {
    // 密钥不可读时按未配置处理；服务端未开鉴权时仍可连接。
    return ''
  }
}

function setServerUrl(url) {
  try {
    wx.setStorageSync(URL_STORAGE, String(url || '').trim())
    return true
  } catch {
    // 存储失败时保留当前内存配置，由调用方提示用户。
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
  const token = config.token || getToken()
  let retryTimer = null
  let heartbeatTimer = null
  let retryCount = 0
  let lastRev = 0
  const snapshotProvider = config.getSnapshot || function () { return null }
  const RECONNECT_BASE_MS = 3000
  const RECONNECT_CAP_MS = 15000

  function emitStatus(status, detail) {
    if (config.onStatus) config.onStatus(status, detail)
  }

  function send(payload) {
    if (!task || !open) return false
    try {
      task.send({ data: JSON.stringify(payload) })
      return true
    } catch {
      // 发送失败通常意味着连接已半关闭，交给 onClose/重连逻辑兜底。
      return false
    }
  }

  function applySnapshot(snapshot, rev, peers) {
    if (rev) lastRev = rev
    if (snapshot && config.onSnapshot) config.onSnapshot(snapshot, rev, peers)
    if (config.onPeers) config.onPeers(peers || 1)
  }

  function handleMessage(event) {
    let msg = null
    try {
      msg = JSON.parse(String(event.data))
    } catch (err) {
      // 非 JSON 帧直接丢弃，不打断后续消息。
      return
    }
    if (!msg || typeof msg !== 'object') return

    if (msg.type === 'joined') {
      joined = true
      applySnapshot(msg.snapshot, msg.rev, msg.peers)
      return
    }
    if (msg.type === 'state') {
      if (msg.rev) lastRev = msg.rev
      if (msg.by !== config.clientId) {
        applySnapshot(msg.snapshot, msg.rev, msg.peers)
      } else if (config.onPeers) {
        config.onPeers(msg.peers || 1)
      }
      return
    }
    if (msg.type === 'presence') {
      if (config.onPeers) config.onPeers(msg.peers || 1)
      return
    }
    if (msg.type === 'error' && config.onStatus) {
      config.onStatus('error', msg.message || '协作服务返回错误')
    }
  }

  function join() {
    if (!open) return
    const snapshot = snapshotProvider()
    send({
      type: 'join',
      room,
      clientId: config.clientId,
      name: config.name || '协作者',
      token: token || '',
      snapshot
    })
  }

  function destroyTask() {
    if (task) {
      try {
        task.close({ code: 1000, reason: 'reconnect' })
      } catch (err) {
        // 旧连接可能已断开，关闭失败不影响新连接。
      }
    }
    task = null
    open = false
    joined = false
  }

  function scheduleReconnect() {
    if (closed) return
    clearTimeout(retryTimer)
    retryCount += 1
    const base = Math.min(RECONNECT_BASE_MS * Math.pow(2, retryCount - 1), RECONNECT_CAP_MS)
    const jitter = Math.round(base * 0.2 * (Math.random() * 2 - 1))
    retryTimer = setTimeout(() => connect(), Math.max(1000, base + jitter))
  }

  function connect() {
    const url = getServerUrl()
    if (!url) {
      emitStatus('local', '未配置协作服务器')
      return false
    }
    if (task && open) return true
    if (task) destroyTask()
    if (typeof wx.connectSocket !== 'function') {
      emitStatus('local', '当前环境不支持 WebSocket')
      return false
    }

    closed = false
    retryCount = 0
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
      retryCount = 0
      join()
      clearInterval(heartbeatTimer)
      heartbeatTimer = setInterval(() => send({ type: 'ping', at: Date.now() }), 20000)
      emitStatus('online', '已连接实时协作')
    })

    task.onMessage(handleMessage)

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
      scheduleReconnect()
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
      send({
        type: 'join',
        room,
        clientId: config.clientId,
        name: config.name || '协作者',
        token: token || '',
        snapshot
      })
    } else {
      connect()
    }
  }

  function close() {
    closed = true
    clearTimeout(retryTimer)
    clearInterval(heartbeatTimer)
    if (task && open) {
      // 主动告知服务端离场，人数即刻回落；小程序无 beforeunload，由页面 onUnload 调用 close
      try {
        task.send({ data: JSON.stringify({ type: 'leave', room }) })
      } catch (err) {
        // 连接已断开时 leave 发不出去，服务端会在 onClose 里清理。
      }
    }
    if (task) {
      try {
        task.close({ code: 1000, reason: 'page closed' })
      } catch (err) {
        // 重复关闭是幂等的，忽略。
      }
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
  URL_STORAGE,
  TOKEN_STORAGE,
  getServerUrl,
  getToken,
  setServerUrl,
  createClient
}