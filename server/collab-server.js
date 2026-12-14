const http = require('http')
const { WebSocketServer } = require('ws')

const PORT = Number(process.env.PORT || 8787)
const HOST = process.env.HOST || '0.0.0.0'
const ROOM_TTL = Number(process.env.ROOM_TTL || 1000 * 60 * 30)
const HEARTBEAT_INTERVAL = 3000
const HEARTBEAT_LIMIT = 2 // 约 2.5× 心跳间隔未回 pong 才判定失联，避免误踢正常用户
const MAX_PAYLOAD_BYTES = 256 * 1024
const MAX_SNAPSHOT_BYTES = 256 * 1024

/** @type {Map<string, {clients: Map<any, any>, snapshot: any, rev: number, updatedAt: number}>} */
const rooms = new Map()

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, uptime: process.uptime() }))
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end('MindFlow collaboration server\n')
})

const wss = new WebSocketServer({ server, maxPayload: MAX_PAYLOAD_BYTES })

function roomOf(name) {
  const key = String(name || 'MF-8K2Q').trim().toUpperCase() || 'MF-8K2Q'
  if (!rooms.has(key)) {
    rooms.set(key, { clients: new Map(), snapshot: null, rev: 0, updatedAt: Date.now() })
  }
  return rooms.get(key)
}

function peerCount(room) {
  return room.clients.size
}

function send(ws, payload) {
  if (ws.readyState !== ws.OPEN) return
  try { ws.send(JSON.stringify(payload)) } catch (err) {}
}

function broadcast(room, payload, except) {
  room.clients.forEach((meta, client) => {
    if (client === except) return
    send(client, payload)
  })
}

function presence(room, key) {
  broadcast(room, { type: 'presence', room: key, peers: peerCount(room) })
}

function leave(ws) {
  const state = ws._collab
  if (!state) return
  const room = rooms.get(state.room)
  if (room) {
    room.clients.delete(ws)
    presence(room, state.room)
  }
  ws._collab = null
}

wss.on('connection', (ws) => {
  ws._alive = true
  ws._missed = 0
  ws.on('pong', () => { ws._alive = true; ws._missed = 0 })

  ws.on('message', (raw) => {
    let msg = null
    try {
      msg = JSON.parse(String(raw))
    } catch (err) {
      send(ws, { type: 'error', message: 'invalid json' })
      return
    }
    if (!msg || !msg.type) return

    if (msg.type === 'join') {
      if (ws._collab && ws._collab.room !== msg.room) leave(ws)
      const key = String(msg.room || 'MF-8K2Q').trim().toUpperCase() || 'MF-8K2Q'
      const room = roomOf(key)
      // 同一 clientId 重连时替换旧连接，避免在线人数被重复累加
      room.clients.forEach((meta, old) => {
        if (old !== ws && meta.clientId === msg.clientId) {
          room.clients.delete(old)
          try { old.terminate() } catch (err) {}
        }
      })
      ws._collab = { room: key, clientId: msg.clientId || 'unknown', name: msg.name || '协作者' }
      room.clients.set(ws, ws._collab)

      if (!room.snapshot && msg.snapshot) {
        room.snapshot = msg.snapshot
        room.rev = 1
        room.updatedAt = Date.now()
      }

      send(ws, {
        type: 'joined',
        room: key,
        rev: room.rev,
        peers: peerCount(room),
        snapshot: room.snapshot
      })
      presence(room, key)
      return
    }

    if (msg.type === 'update') {
      const state = ws._collab
      if (!state) {
        send(ws, { type: 'error', message: 'join a room first' })
        return
      }
      const room = rooms.get(state.room)
      if (!room) return
      if (!msg.snapshot) return
      if (typeof msg.snapshot !== 'object' || Array.isArray(msg.snapshot)) {
        send(ws, { type: 'error', message: 'invalid snapshot' })
        return
      }
      let snapshotSize = 0
      try { snapshotSize = JSON.stringify(msg.snapshot).length } catch (err) { snapshotSize = MAX_SNAPSHOT_BYTES + 1 }
      if (snapshotSize > MAX_SNAPSHOT_BYTES) {
        send(ws, { type: 'error', message: 'snapshot too large' })
        return
      }
      room.rev += 1
      room.snapshot = msg.snapshot
      room.updatedAt = Date.now()
      broadcast(room, {
        type: 'state',
        room: state.room,
        rev: room.rev,
        by: state.clientId,
        peers: peerCount(room),
        snapshot: room.snapshot
      }, ws)
      return
    }

    if (msg.type === 'leave') {
      leave(ws)
      return
    }

    if (msg.type === 'ping') {
      send(ws, { type: 'pong', at: Date.now() })
    }
  })

  ws.on('close', () => leave(ws))
  ws.on('error', () => leave(ws))
})

const heartbeat = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws._alive === false) {
      ws._missed = (ws._missed || 0) + 1
      if (ws._missed >= HEARTBEAT_LIMIT) {
        ws.terminate()
        return
      }
    } else {
      ws._missed = 0
    }
    ws._alive = false
    try { ws.ping() } catch (err) {}
  })
  const now = Date.now()
  rooms.forEach((room, key) => {
    if (room.clients.size === 0 && now - room.updatedAt > ROOM_TTL) rooms.delete(key)
  })
}, HEARTBEAT_INTERVAL)

wss.on('close', () => clearInterval(heartbeat))

server.listen(PORT, HOST, () => {
  console.log('MindFlow collab server listening on ws://' + HOST + ':' + PORT)
})