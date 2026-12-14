const WebSocket = require('ws')
const URL = process.env.URL || 'ws://127.0.0.1:8787'
const TOKEN = process.env.COLLAB_TOKEN || ''
const room = 'SMOKE-' + Date.now().toString(36)
const results = []

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function open(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL)
    ws.name = name
    ws.messages = []
    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw))
      ws.messages.push(msg)
    })
    ws.on('open', () => resolve(ws))
    ws.on('error', reject)
  })
}

async function main() {
  const a = await open('A')
  a.send(JSON.stringify({ type: 'join', room, clientId: 'A', name: '甲', token: TOKEN, snapshot: { v: 1 } }))
  await wait(200)
  const aJoined = a.messages.find((m) => m.type === 'joined')
  if (!aJoined || aJoined.peers !== 1) throw new Error('A join failed')
  results.push('A joined, peers=1')

  const b = await open('B')
  b.send(JSON.stringify({ type: 'join', room, clientId: 'B', name: '乙', token: TOKEN, snapshot: { v: 1 } }))
  await wait(300)
  const bJoined = b.messages.find((m) => m.type === 'joined')
  if (!bJoined || !bJoined.snapshot || bJoined.snapshot.v !== 1) throw new Error('B did not receive snapshot')
  if (bJoined.peers !== 2) throw new Error('B peers expected 2, got ' + bJoined.peers)
  results.push('B received snapshot v1, peers=2')

  a.send(JSON.stringify({ type: 'update', room, clientId: 'A', snapshot: { v: 2 }, baseRev: 1 }))
  await wait(300)
  const bState = b.messages.find((m) => m.type === 'state')
  if (!bState || bState.snapshot.v !== 2) throw new Error('B did not receive update')
  if (bState.by !== 'A') throw new Error('update sender mismatch')
  results.push('B received update v2 rev=' + bState.rev)

  b.close()
  await wait(300)
  const aPresence = a.messages.filter((m) => m.type === 'presence').pop()
  if (!aPresence || aPresence.peers !== 1) throw new Error('presence after leave failed')
  results.push('A saw presence peers=1 after B left')

  a.close()
  console.log(results.join('\n'))
}

main().catch((err) => {
  console.error('SMOKE_FAIL', err.message)
  process.exit(1)
})