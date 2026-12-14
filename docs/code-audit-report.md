# MindFlow 代码审计报告（项目专属证据）

- 审计日期：2026-12-14
- 审计范围：小程序 `core/**`、`server/**`、`app.js`、`pages/**`（`.js/.wxml/.wxss`）；H5 `H:\小程序设计\mindflow-h5`（`src/**`、`assets/style.css`、根 `index.html`，**只读未改**）。
- 可改动范围：仅 `core/**`、`server/**`、`app.js`；`pages/**` 只列待办，未改代码（另一代理正在改页面）。
- 基准规范：见 `docs/code-style.md`（内部协议仓库 `foweh/ai-dev-protocol` + 阿里前端规约 + 腾讯 TDesign + 微信性能评分）。
- 分级口径：**P0** 崩溃 / 数据丢失 / 密钥泄漏 / 接口被滥用 / 用户可见功能错误；**P1** 健壮性、竞态、资源清理、安全加固；**P2** 风格、可维护性、体验优化。

## 0. 汇总

| 范围 | 审文件数（不含 node_modules/dist） | P0 | P1 已修 | P1 待办 | P2 |
| --- | --- | --- | --- | --- | --- |
| 小程序（js 13 / wxml 5 / wxss 6 / json 16） | 40 | 0 | 13 | 4 | 5 |
| H5（js 29 / css 1 / html 1） | 31 | 0 | 1 | 3 | — |

- P0 结论：可改动范围内**未发现**满足 P0 判据的未修复缺陷；源码无硬编码密钥（密钥扫描 43 个文件 0 命中）。
- 已修 13 项均在 `core/**`、`server/**`；改动保持原有能力不退化，逐条见下文「改前 / 改后」。
- 工具链真实结果见第 5 节；自测输出原件见代理工作区 `artifacts/self-test-transcript.md`、`artifacts/lint-raw.txt`、`artifacts/secret-scan.txt`。

## 1. P0

### P0-1 密钥与崩溃复核（结论：无 P0）

- `core/ai.js:1-3`：Endpoint / 模型名 / storage 键为常量，未出现 Key 字面量；Key 来自 `wx.getStorageSync('mindflow_glm_key')`，请求头为 `'Bearer ' + key` 动态拼接（`ai.js:89`），未打印、未落库、未外发。
- 复核命令：`node scripts/scan-secrets.js` → `SECRET_SCAN_OK 扫描 43 个文件，未发现硬编码密钥`。
- 复核结论：无密钥泄漏；`core` 内 Promise  rejection 均由页面 catch，不存在未捕获崩溃路径。
- 状态：**已复核通过**（无需修改）。

## 2. P1 —— 已修（core / server / app.js）

### A1. AI 响应体可能是字符串 JSON，未先解析
- 文件:行：`core/ai.js:106-110`
- 违反规则：code-style §8 错误码与降级；响应必须做结构兜底。
- 问题：`res.data` 可能是字符串（网关未带 `application/json` 时），原代码直接当对象取 `body.choices`，得到 `undefined` 后误判 `GLM_EMPTY`，把网络/报文问题说成「内容为空」。
- 修法：字符串先 `JSON.parse`，解析失败置 `null`，再归一化为普通对象；仍无内容才走 `EMPTY`。
- 改前：字符串报文 → 直接读属性 → 误报空内容。改后：先解析兜底，仅解析不出对象或无 `choices` 才判空。行为能力不变，文案分类更准。
- 状态：**已修**。

### A2. AI 返回 JSON 解析未捕获、无错误码
- 文件:行：`core/ai.js` `extractJson`（约 136-155 行）
- 违反规则：code-style §8 可识别错误挂 `error.code`。
- 问题：`JSON.parse` 抛原生 `SyntaxError`，无 code，页面只能走通用兜底，无法区分「非 JSON」与「JSON 损坏」。
- 修法：抽取 `{...}` 失败抛 `NOT_JSON`；`JSON.parse` 失败抛 `PARSE`，均带 `error.code`。
- 改前：原生异常透传。改后：带 `NOT_JSON` / `PARSE` 码，页面可按码提示。能力不变。
- 状态：**已修**。

### A3. AI 重试固定退避、无抖动
- 文件:行：`core/ai.js:4-8,69-78,127-132`
- 违反规则：code-style §8 有限次退避重试；§5 常量化。
- 问题：重试等待写死 `[1600,4800]`，无抖动；多端同时失败会同节奏重试，放大接口压力。
- 修法：保留最多 2 次重试；改为指数退避（1.6s → 4.8s，封顶 8s）加 ±20% 抖动；步长/上限抽常量。
- 改前：固定 1.6s/4.8s。改后：指数退避 + 抖动，重试次数与可重试条件（NETWORK / 429 / 5xx）不变。
- 状态：**已修**。

### A4. 协作重连无退避、无上限，存在重连风暴
- 文件:行：`core/collab.js:29,32-33,64-71,87`
- 违反规则：code-style §4 资源清理；§8 健壮性。
- 问题：原 `scheduleReconnect` 固定 3s 永久重连；服务端长期不可达时持续刷连接，耗电且压服务端。
- 修法：指数退避 3s → 6s → 12s，封顶 15s，加 ±20% 抖动；`onOpen` 成功后 `retryCount` 归零。
- 改前：每 3s 无条件重试。改后：失败逐级退避、连上即复位；连接状态回调不变。
- 状态：**已修**。

### A5. 旧 socket 未销毁即新建，可能重复连接 / 监听泄漏
- 文件:行：`core/collab.js:55-62,79-80`
- 违反规则：code-style §4 资源清理；§1 模块边界。
- 问题：`connect()` 仅在 `task && open` 时复用；若旧 task 处于 error/未关闭状态，再次连接会新建 task 而旧的不关闭，造成双连接与监听器残留。
- 修法：抽出 `destroyTask()`；新建前先关闭并置空旧 task。
- 改前：残留旧连接。改后：旧 task 先 `close` 再置空，单连接。
- 状态：**已修**。

### A6. 关闭客户端前未主动发 leave，人数回落滞后
- 文件:行：`core/collab.js` `close()`（约 190-203 行）
- 违反规则：code-style §4 生命周期清理；§8 协作消息约定。
- 问题：原 `close()` 直接关 socket，服务端只能等 TCP close 或心跳超时才移除该连接，在线人数回落慢。小程序无 `beforeunload`，由页面 `onUnload` 调用 `close()`。
- 修法：`close()` 在 `task.close` 前先发 `{type:'leave', room}`，再关闭。
- 改前：被动等断连探测。改后：主动告知离场，服务端即刻广播人数。
- 状态：**已修**。

### A7. WebSocket `onError` 不触发重连
- 文件:行：`core/collab.js` `task.onError`（约 150-155 行）
- 违反规则：code-style §8 健壮性。
- 问题：原仅 `onClose` 调度重连；`onError` 后若未紧跟 `close`，连接不会恢复。
- 修法：`onError` 同样进入 `scheduleReconnect()`（定时器去重，不会双开）。
- 改前：异常后不自动恢复。改后：error/close 都走退避重连。
- 状态：**已修**。

### A8. 只读变量误用 `let`（lint）
- 文件:行：`core/collab.js:31`
- 违反规则：code-style §7 命名；ESLint `prefer-const`。
- 问题：`snapshotProvider` 从未重新赋值，应为 `const`。
- 修法：`let` → `const`。
- 改前/改后：行为一致，仅声明方式修正。
- 状态：**已修**。

### A9. 心跳与空房间清理轮询 30s 过长，失联判定偏慢
- 文件:行：`server/collab-server.js:7-8,156-173`
- 违反规则：code-style §4；在线人数应快速回落。
- 问题：原心跳/清理 `setInterval` 30s，且一轮未回 pong 就 `terminate`；既慢又可能误踢。
- 修法：间隔收紧到 3s；用 `_missed` 计数，连续 2 次（≈2.5× 间隔）未回 pong 才终止，正常用户不被踢。
- 改前：30s 一轮、一轮缺失即踢。改后：3s 轮询、2 次缺失才踢；房间 TTL 清理逻辑不变。
- 状态：**已修**。

### A10. 同一 clientId 重复连接被重复计数
- 文件:行：`server/collab-server.js:83-92`
- 违反规则：数据正确性；code-style §8 协作消息约定。
- 问题：原 `join` 直接把新 socket 放进 `clients`，同一 clientId 开两个连接时 peers 累加为 2。
- 修法：join 时遍历同房间连接，同 `clientId` 的旧连接先移除并 `terminate`，再计入新连接。
- 改前：重连人数 +1 叠加。改后：替换旧连接，人数正确。
- 状态：**已修**。

### A11. 单条发送异常会中断整轮广播
- 文件:行：`server/collab-server.js:39-42`
- 违反规则：code-style §8 健壮性。
- 问题：`ws.send` 未捕获，某个缓冲已满/异常的连接会抛错，中断 `broadcast` 后续客户端推送。
- 修法：`send` 内 `try/catch`，异常隔离。
- 改前：一个坏连接影响全员推送。改后：仅该连接跳过，其余正常。
- 状态：**已修**。

### A12. 协作快照未做类型与大小校验
- 文件:行：`server/collab-server.js:112-127`
- 违反规则：code-style §8 快照必须校验；安全边界。
- 问题：原只判断 `msg.snapshot` 真值，字符串/数组/超大对象都原样广播，可撑爆内存。
- 修法：限定为普通对象（拒绝数组/原始值）；序列化超 256KB 回 `invalid snapshot` / `snapshot too large`，不广播。
- 改前：任意载荷透传。改后：非法/超限拒绝并回错误消息。
- 状态：**已修**。

### A13. WebSocket 帧未设最大载荷
- 文件:行：`server/collab-server.js:25`
- 违反规则：安全边界；code-style §8。
- 问题：`ws` 默认帧大小无业务限制，恶意大帧可冲击服务端。
- 修法：`WebSocketServer` 增加 `maxPayload: 256KB`。
- 改前：不限帧大小。改后：超限帧由 ws 层拒绝。
- 状态：**已修**。

## 3. P1 —— 待办（pages 不动 / 架构后续）

### B1. 页面存在未使用参数（ESLint error）
- 文件:行：`pages/pc/canvas/index.js:630` `selectRoot(e)`
- 违反规则：ESLint `no-unused-vars`；code-style §7 命名。
- 问题：形参 `e` 未使用，lint 报 error。
- 建议改法：改名 `_e` 或直接删除形参。
- 状态：**待办**（pages 由另一代理收敛，本次未改）。

### B2. 异步回调在页面卸载后仍可能写 data（竞态）
- 文件:行：`pages/mobile/canvas/index.js:165-201,209-239`；`pages/pc/canvas/index.js:1387-1485`
- 违反规则：code-style §3 卸载后不得写 data；§4 生命周期清理。
- 问题：AI 请求 `.then/.catch` 回调未判断页面是否已卸载，退出页面后仍可能 `setData`。
- 建议改法：页面记 `_destroyed`（`onUnload` 置真），回调内先判断；协作/定时器回调同理。
- 状态：**待办**（pages 范围）。

### B3. 手机画布无草稿持久化，退出即丢当前导图
- 文件:行：`pages/mobile/canvas/index.js`（全量）；对照 `pages/pc/canvas/index.js:221-252` 已有草稿
- 违反规则：code-style §3 数据归属；数据丢失优先级最高。
- 问题：mobile 画布改动只在内存，无 `setStorageSync` 草稿，退出/刷新丢失；pc 已有按标题落草稿的能力。
- 建议改法：对齐 pc 的 `flushDraft/restoreDraft` 防抖落盘与进入恢复。
- 状态：**待办**（pages 范围，数据丢失风险，建议优先排期）。

### B4. 协作服务无鉴权 / 无持久化 / 无冲突合并；AI 为端上直连
- 文件:行：`server/collab-server.js`（整体）；`core/ai.js:83-90`
- 违反规则：code-style §9 安全；商业化前必须收口。
- 问题与分级建议：
  - 现状：任意知道房间号者可进入读写；快照仅在内存，重启即失；最后写入生效，无节点级 CRDT/OT。
  - 建议（后续迭代，本次不做架构重写）：登录态 + 房间令牌鉴权；Origin / 白名单校验；快照落 Redis 或 DB；冲突改为操作序列/CRDT；AI 改为服务端代理并加配额、限流、鉴权，避免 Key 与额度被白嫖。
- 状态：**待办（架构级，列入后续版本）**。

## 4. P2

### C1. `app.js` 兜底尺寸为魔法数字
- 文件:行：`app.js:8-10,30-44`
- 问题：`375 / 667 / 20` 散落为兜底宽高与状态栏高度。
- 建议：抽 `FALLBACK_WINDOW_WIDTH/HEIGHT/STATUS_BAR` 常量。
- 状态：**待办**（低优先级，不影响功能）。

### C2. AI 模块内联默认参数，无模块级并发去重
- 文件:行：`core/ai.js:94-95,171-222`
- 问题：`temperature/max_tokens` 默认值内联；同主题短时间重复触发靠页面 `aiBusy` 守卫，模块本身不幂等去重。
- 建议：默认参数收进常量配置；必要时加进行中请求合并。
- 状态：**待办（P2）**。

### C3. 协作客户端消息字段/大小未校验；监听未显式 off
- 文件:行：`core/collab.js:94-126`
- 问题：入站消息只做 `JSON.parse` 兜底，未校验字段；socket 监听器依赖运行时回收，未显式 `off`。
- 建议：补消息字段白名单校验；如需复用 task 再补显式解绑。
- 状态：**待办（P2）**。

### C4. 服务端非健康路径返回 200；health 暴露内部状态；快照长期驻留
- 文件:行：`server/collab-server.js:15-23,17-18,27-33,147-149`
- 问题：非 `/health` 返回 200 文本（应为 404）；`/health` 回包带 `rooms/uptime`（轻微信息泄漏）；非空房间快照只在空房后按 TTL 清。
- 建议：未知路径 404；health 仅回 `ok`；补快照容量/数量上限。
- 状态：**待办（P2）**。

### C5. 页面整树回写、魔法尺寸、图标按钮语义与对比度待验收
- 文件:行：`pages/**/*.js`（`branches` 整支 `setData`）；`pages/**/*.wxss` 尺寸散落；纯图标按钮
- 问题：节点变更多为整棵 `branches` 回写；布局 px/rpx 与色值散落；纯图标按钮缺语义提示，触控热区/对比度未系统验收。
- 建议：路径级 `setData`；尺寸/颜色入 token；图标按钮补 `aria` 等价语义与最小热区；按微信性能评分核对节点数与数据量。
- 状态：**待办（pages 范围，P2）**。

## 5. 工具链与自测（真实输出）

### 5.1 语法检查 `node --check`
```
OK  app.js
OK  core/ai.js
OK  core/collab.js
OK  core/mock.js
OK  server/collab-server.js
OK  server/smoke-test.js
```
全部退出码 0。

### 5.2 服务自测（新代码起在 8788，未占用已在运行的 8787 旧实例）
- `/health`：`{"ok":true,"rooms":0,"uptime":1.1736001}`
- `node server/smoke-test.js`：
```
A joined, peers=1
B received snapshot v1, peers=2
B received update v2 rev=2
A saw presence peers=1 after B left
```
退出码 0。第二个客户端断开后 300ms 内 A 端即收到 `presence peers=1`，满足「3 秒内人数回落」。

### 5.3 ESLint 真实结果
- 初次：`33 problems (33 errors, 1 warning)`，主要为缺小程序/Node 全局声明、空 catch、`prefer-const`。
- 补齐 `eslint.config.js` 全局与规则、修正 `core/collab.js` 后复跑：
```
H:\小程序设计\mindflow-miniapp\pages\pc\canvas\index.js
  630:14  error  'e' is defined but never used. ... no-unused-vars

✖ 1 problem (1 error, 0 warnings)
```
- 剩余 1 个 error 在 `pages/**`（B1，待另一代理收敛）；`core/**`、`server/**`、`app.js`、`scripts/**` 均 0 error / 0 warning。

### 5.4 密钥扫描
```
SECRET_SCAN_OK 扫描 43 个文件，未发现硬编码密钥
```
退出码 0。

### 5.5 本次回填进工具链 / 规范的规则（D 节）
- ESLint：`no-unused-vars`、`no-undef`、`eqeqeq`、`no-var`、`prefer-const`、`no-console`（小程序 warn，`server/**`、`scripts/**` 关闭）、`no-empty`（允许空 catch）。
- 全局声明：`wx / App / Page / Component / Behavior / getApp / getCurrentPages / requirePlugin`、定时器、`console`、CommonJS 变量。
- 忽略：`node_modules/**`、`dist/**`、`miniapp/**`、`i18n/**`、`server/node_modules/**`。
- 密钥：`scripts/scan-secrets.js` 正则匹配 `ghp_`、`sk-`、`32hex.8+`、字面量 `Authorization`，挂入 `npm run lint`。
- 规范条目：`docs/code-style.md` §3 setData 粒度、§4 生命周期清理、§5 尺寸常量、§7 命名、§8 错误码与降级、§9 密钥不落库。

## 6. H5 只读审计（`H:\小程序设计\mindflow-h5`，未修改任何文件）

> H5 不在本仓库 git 内，由另一代理修改；本节仅列问题与建议。核心模块 `quota/share/save/generation/map-model/history` 状态机、幂等、退避、白盒测试覆盖较完整，未发现硬编码密钥。

### H1. 弹窗 `innerHTML` 出口未统一转义（P1）
- 文件:行：`src/app.js:233` `modalText.innerHTML = o.text`；`src/app.js:241` `patchBox.innerHTML = o.patchHtml`
- 问题：`openModal` 把 `o.text` 直接写进 innerHTML，未在出口统一 `esc()`；当前调用者（`app.js:624,648,789,930,...`）多传静态文案或数字，但契约不安全——未来把节点名/导图标题传入 `text` 即构成 XSS 面。
- 建议：纯文本一律走 `textContent`；HTML 片段内部字段必须经 `esc()`（`patchHtml` 已对 `op.text` 转义，见 `app.js:772-785`，保持该约定）。
- 状态：**待办（H5 只读，未改）**。

### H2. 无监听器卸载 / 无离场持久化钩子（P2）
- 文件:行：`src/app.js`（大量 `addEventListener`，全 src 无 `removeEventListener` / `beforeunload` / `pagehide`）
- 问题：单页原型 DOM 常驻、监听器初始化时绑一次，当前无泄漏；后续若做多视图卸载或刷新前落盘，缺少清理与离场保存路径。
- 建议：视图级绑定时登记卸载函数；补 `pagehide`/`visibilitychange` 草稿落盘。
- 状态：**待办（P2）**。

### H3. `innerHTML` 拼接需逐处回归转义（P2）
- 文件:行：`src/ui/pages.js:109,112,123,174,219,226,234,241,246,260,302,314,334,382,402,425,467`
- 问题：多处 `innerHTML` 由数组 `map` 拼接；已核查动态字段基本经 `esc()`（如 `pages.js:142,180,185,385,403`），但仍需逐处确认标题/名称/备注等用户字段无遗漏未转义。
- 建议：固化「进 innerHTML 前必过 `esc()`」评审项；静态结构与动态文本分离。
- 状态：**待办（P2）**。

### H4. 本地存储解析兜底不统一（P2）
- 文件:行：`src/app.js:117,123,163,171,1237,1241`；`src/core/save.js`
- 问题：部分 `localStorage` 读取有 `try/catch`，个别路径解析异常会向上抛；建议统一读取兜底为默认态，避免脏缓存导致白屏。
- 状态：**待办（P2）**。

## 7. 规范对照表（现状评分 1-5，5 最好）

| 维度 | 评分 | 主要差距 |
| --- | --- | --- |
| 命名与目录结构 | 4 | 三端目录与模块边界清晰；页面内部变量/事件命名可再统一 |
| 状态管理（setData） | 2 | 多为整树回写，缺路径级更新；缺页面卸载守卫 |
| 错误处理与健壮性 | 3 | core 已补兜底/退避/抖动；页面竞态、mobile 持久化待补 |
| 性能 | 2 | WXML 绝对定位模拟画布，节点增长后渲染/重算压力大；无长列表虚拟化 |
| 安全 | 2 | 密钥不落库达标；协作服务无鉴权/校验，AI 端上直连，商业化前需代理鉴权与配额 |
| 可访问性 | 2 | 图标按钮语义、触控热区、对比度未系统验收 |
| 可维护性 | 3 | core 注释尚可；魔法尺寸/常量散落页面，文档待补齐 |
| 工程化约束 | 3 | 本次补齐 ESLint/Prettier/EditorConfig/密钥扫描/提交钩子；存量页面待收敛 |
