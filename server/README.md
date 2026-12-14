# MindFlow 实时协作服务

小程序端通过 WebSocket 连接本服务，按房间号同步整张导图快照。服务只保存内存中的最新快照，不落库，适合快速上线和演示；生产环境建议把 `rooms` 换成 Redis，并按房间做鉴权与限流。

## 本地启动

```bash
cd server
npm install --registry=https://registry.npmmirror.com
npm start
```

默认监听 `8787`：

```text
ws://127.0.0.1:8787
```

健康检查：

```text
http://127.0.0.1:8787/health
```

## 小程序配置

在开发者工具控制台执行一次，把地址写入本机缓存：

```js
wx.setStorageSync('mindflow_collab_url', 'ws://127.0.0.1:8787')
```

真机调试时把 `127.0.0.1` 换成电脑局域网 IP，例如：

```js
wx.setStorageSync('mindflow_collab_url', 'ws://192.168.1.8:8787')
```

正式发布必须使用 `wss://`，并在小程序后台把域名加入 **socket 合法域名**。

## 协议

| 方向 | 消息 | 说明 |
| --- | --- | --- |
| 客户端 → 服务 | `{type:"join", room, clientId, name, snapshot}` | 加入房间 |
| 服务 → 客户端 | `{type:"joined", rev, peers, snapshot}` | 返回当前快照与在线数 |
| 客户端 → 服务 | `{type:"update", snapshot}` | 推送最新整图 |
| 服务 → 其他端 | `{type:"state", rev, by, peers, snapshot}` | 广播给房间内其他人 |
| 服务 → 客户端 | `{type:"presence", peers}` | 在线人数变化 |
| 心跳 | `{type:"ping"}` / `{type:"pong"}` | 20 秒一次 |

当前是“最后写入生效”的整图同步，节点级 CRDT 合并尚未实现。两个人同时改同一个节点时，以最后到达服务端的版本为准；这一限制在 README 的协作章节中明确标注，避免把它宣传成无冲突协同。

## 部署

```bash
# 使用 pm2 常驻
npm i -g pm2
pm2 start collab-server.js --name mindflow-collab
pm2 save
```

反向代理示例（Nginx）：

```nginx
location /mindflow-ws {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 3600s;
}
```

对应小程序地址为 `wss://你的域名/mindflow-ws`。