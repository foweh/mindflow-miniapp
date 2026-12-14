'use strict'

/* global process */

/**
 * E2E 网络模拟器（仅测试用，不进入小程序包）
 *
 * MODE=proxy      TCP 延迟转发，模拟弱网
 * MODE=blackhole 接受连接但永不握手，模拟请求超时
 *
 * 用法：
 *   MODE=proxy PORT=18888 TARGET_PORT=18887 DELAY_MS=700 node e2e/net-proxy.js
 *   MODE=blackhole PORT=18889 node e2e/net-proxy.js
 */

const net = require('net')

const mode = process.env.MODE || 'proxy'
const port = Number(process.env.PORT || 18888)
const targetPort = Number(process.env.TARGET_PORT || 18887)
const delayMs = Math.max(0, Number(process.env.DELAY_MS || 700))

function log(message) {
  process.stdout.write('[net-proxy] ' + message + '\n')
}

function pipeWithDelay(from, to) {
  let queue = Promise.resolve()
  from.on('data', (chunk) => {
    queue = queue.then(() => new Promise((resolve) => {
      setTimeout(() => {
        if (!to.destroyed) to.write(chunk)
        resolve()
      }, delayMs)
    }))
  })
  from.on('end', () => {
    queue.then(() => {
      if (!to.destroyed) to.end()
    })
  })
  from.on('error', () => to.destroy())
}

const server = net.createServer((socket) => {
  socket.on('error', () => {})
  if (mode === 'blackhole') {
    log('accept and hold ' + socket.remoteAddress)
    return
  }

  const upstream = net.connect(targetPort, '127.0.0.1')
  upstream.on('error', () => socket.destroy())
  socket.on('close', () => upstream.destroy())
  upstream.on('close', () => socket.destroy())
  pipeWithDelay(socket, upstream)
  pipeWithDelay(upstream, socket)
})

server.listen(port, '127.0.0.1', () => {
  log('mode=' + mode + ' port=' + port + ' target=' + targetPort + ' delay=' + delayMs + 'ms')
})

process.on('SIGTERM', () => server.close(() => process.exit(0)))
process.on('SIGINT', () => server.close(() => process.exit(0)))