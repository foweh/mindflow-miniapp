# MindFlow 项目编码规范（本仓库唯一权威规则）

> 通用语言风格（ESLint + Prettier、函数 ≤40 行、不留 `console.log`、提交信息 `<类型>: <一句话>`）
> 已由流程协议仓库规定，本文不重复：
> - 仓库：`foweh/ai-dev-protocol`（https://github.com/foweh/ai-dev-protocol ）
> - `02-代码标准/编码与注释.md`：注释、函数长度、日志、命名通用约定
> - `02-代码标准/技术选型.md`：JS 工具链与技术选型
>
> 本文只写 MindFlow **项目特有**、协议仓库覆盖不到的规则。规则均可判定（允许 / 禁止）。

## 参照基准

- 流程协议：`foweh/ai-dev-protocol`（内部流程与通用编码基线）。
- 阿里巴巴前端规约（Alibaba Front-end Specification）：https://alibaba.github.io/f2e-spec/ （JS / Node.js / CSS / HTML / Git 规约分级 mandatory / recommended）。
- 腾讯 TDesign 开发规范：https://static.tdesign.tencent.com/about/tech （命名、BEM、Angular 提交信息、JSDoc 注释）。
- 微信开放文档·性能与体验评分：https://developers.weixin.qq.com/miniprogram/dev/framework/audits/performance.html （setData 数据量、WXML 节点数、并发请求数预算）。

## 1. 目录与模块边界

- 允许：页面只放在 `pages/<端>/<页面名>/`，每端目录独立，不跨端复用页面文件。
- 允许：可复用逻辑放 `core/`（`ai.js` AI 链路、`collab.js` WebSocket 客户端、`mock.js` 演示数据）。
- 允许：独立后端放 `server/`（Node + ws），与小程序代码分离。
- 禁止：页面 JS 里直接写网络协议拼装 / WebSocket 重连逻辑；这类逻辑必须下沉到 `core/`。
- 禁止：`core/` 直接读写页面 `data` 或调用 `this.setData`；`core/` 只通过回调（`onSnapshot` / `onStatus` 等）把结果交回页面。
- 禁止：`server/` 引用小程序专用 API（`wx.*`）；反之 `core/`、`pages/` 不引入 Node 内置模块。

## 2. 设备分流约定

- 允许：设备模式只由 `app.js` 的 `detect()` 产出，取值限定 `pc | tablet | mobile`，页面从 `app.globalData.deviceMode` 读取。
- 断点：`platform ∈ {windows, mac, ohos_pc}` 判 `pc`；非 PC 且宽度 `≥ 700` 判 `tablet`，其余 `mobile`。
- 禁止：页面自行用 `wx.getDeviceInfo()` 重新判定设备类型，避免多端判断口径不一致。
- 禁止：在页面里散落 magic 平台字符串；平台判断只允许出现在 `app.js`。

## 3. 状态管理（setData 约定）

- 允许：`setData` 只传本次变化的字段；对象/数组更新用不可变方式（`map` / `concat` / 展开），不直接改 `this.data` 引用。
- 允许：单节点样式变更只回写该节点路径或对应字段，禁止整棵 `branches` 树无差别回写。
- 预算：单次 `setData` 序列化后应 < 256KB；单页 WXML 节点 < 1000（参照微信性能评分）。
- 禁止：在 `setData` 回调之外直接改 `this.data.xxx` 再依赖视图刷新。
- 禁止：定时器 / 协程回调里无条件 `setData`；页面已卸载（`onUnload`）后不得再写 `data`。
- 允许：跨页面共享的只读初始值放 `globalData`；页面私有状态留在页面 `data`，不挂 `globalData`。

## 4. 页面生命周期与资源清理

- 允许：在 `onUnload` 里关闭协作客户端、清理所有 `setTimeout` / `setInterval`、注销键盘与事件监听。
- 允许：`onHide` 做草稿落盘；`onUnload` 做最终一次落盘并释放资源。
- 禁止：`core/` 客户端在 `close()` 后仍保留可触发的重试定时器或心跳定时器。
- 禁止：注册了监听 / 定时器却没有对应清理路径。

## 5. 布局尺寸与常量管理

- 允许：可复用的尺寸、颜色、超时时长、退避步长集中到模块顶部常量（大写蛇形，如 `HEARTBEAT_INTERVAL`）。
- 允许：手机端用 `rpx`，PC 端用 `px`（见 README 关键约束），不混用时序单位。
- 禁止：在方法体内散落未命名的布局 px / 秒数魔法数字；同一数值出现第二次即应抽常量。
- 禁止：为个别节点硬编码与主题色重复的色值，颜色走样式 token / 常量。

## 6. WXML / WXSS 命名

- 允许：样式类名用小写连字符（BEM 倾向），如 `.canvas-node`、`.node-sub`。
- 允许：`data-*` 传 id / 类型，取值在 JS 端用 `dataset` 读取。
- 禁止：行内 `style` 堆叠多段布局尺寸；可复用样式必须落到 WXSS 类。
- 禁止：在 WXML 里写复杂表达式 / 分支计算，展示所需派生值在 JS 侧算好再进 `data`。

## 7. 命名细则

- 变量 / 方法 / 参数用 lowerCamelCase；常量大写蛇形（`REQUEST_TIMEOUT`）；页面 data 字段用 lowerCamelCase。
- 文件名与其默认职责一致：`ai.js` 只导出 AI 相关能力，`collab.js` 只导出协作客户端。
- 事件 / 消息类型用小写蛇形字符串字面量（`join` / `update` / `presence` / `state`），集中在收发两侧对齐。
- 私有内部变量加 `_` 前缀（如 `_collab`、`_seedPrompt`），不通过模块出口暴露。
- 禁止：拼音缩写、单字母泛用名（循环下标除外）、与小程序全局重名的变量。

## 8. AI 与协作模块错误码、降级约定

- 允许：可识别错误挂 `error.code`（如 `NO_KEY` / `NETWORK` / `HTTP` / `EMPTY` / `NOT_JSON` / `PARSE`），页面按 code 选文案。
- 允许：网络类 / 429 / 5xx 走有限次退避重试，其它（4xx、无 Key、空内容）不重试，直接降级提示。
- 允许：AI / 协作不可用时回退到本地草稿 / 本地结构，不阻断用户继续编辑。
- 禁止：把原始异常对象 / 接口报文直接弹给用户；界面只展示约定文案。
- 禁止：协作文本 / 快照未经结构与大小校验就广播。

## 9. 安全与密钥管理

- 允许：GLM Key 由用户运行时写入本机 storage（键 `mindflow_glm_key`），仅在请求头动态拼接。
- 禁止：源码、配置、文档、注释、日志中出现任何字面量 Token / Key（`ghp_`、`sk-`、`id.secret` 等）。
- 禁止：`console.log` 打印 Key、完整请求头或 storage 敏感值。
- 禁止：把本机 storage 的 Key 随分享 / 导出 / 协作消息外发。
- 密钥扫描由 `scripts/scan-secrets.js` 在提交前执行（见根 `package.json` 的 `lint`）。

## 10. 无障碍（可访问性）基线

- 允许：纯图标按钮补充语义文案 / `aria-label` 等价提示，触控热区不小于约 44px。
- 允许：正文与背景对比度满足可读要求，字号不小于基础可读尺寸。
- 禁止：只靠颜色传递状态（需同时有文字 / 图标形态区分）。

## 11. 提交信息与工具链

- 提交信息格式沿用协议仓库：`<类型>: <一句话>`，类型取 `feat / fix / docs / style / refactor / test / chore`。
- 工具链配置固定在仓库根：`eslint.config.js`（ESLint 9 flat）、`.prettierrc`、`.editorconfig`、`scripts/`。
- 允许：`npm run lint` 跑 ESLint + 密钥扫描；`npm run lint:fix` 只修可自动修复项。
- 禁止：为本项目引入会解析 WXML / WXSS 的 lint 规则或解析器；工具链只处理 `.js`。
- 函数 ≤40 行为书面约定，暂不做成 lint error（避免大面积误伤存量代码），新代码应遵守。
