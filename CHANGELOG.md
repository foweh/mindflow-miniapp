# 更新日志

本项目变更记录遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/) 风格；版本号语义参考语义化版本。通用流程与模板母版不在本仓库复制，见 [ai-dev-protocol](https://github.com/foweh/ai-dev-protocol)。

## [Unreleased]

### Added

- `tests/ai-normalize.test.js`：16 条单测覆盖 `extractJson / cleanText / normalizeMap / normalizeSubs`；`npm test` 全量 36/36 通过。
- `core/ai.js` 导出上述纯函数，便于单测与后续复用。

### Fixed

- `cleanText` 不再把 `2024年规划`、`3D打印`、`1.5倍增长` 开头的年份 / 数字误当列表编号删掉。
- 归一化空字段时不再把对象转成 `[object Object]`；空分支与空要点会正确跳过。
- 分支不足、要点不足补 `BRANCHES_EMPTY / SUBS_EMPTY` 错误码，便于页面分层提示。

## [4.4.0] — 2026-12-14

### Added

- 设备三端分流：`app.js` 识别 `deviceMode = pc | tablet | mobile`，`pages/entry` 据此进入手机或 PC 首页。
- AI 模块 `core/ai.js`：接入智谱 GLM（`glm-4.5-flash`），支持整图生成 `generateMap` 与分支扩写 `expandBranch`；API Key 仅存本机 storage、不进仓库；网络 / 429 / 5xx 走指数退避加抖动重试；返回文本做 JSON 抽取与结构归一化。
- 协作客户端 `core/collab.js`：WebSocket 加入 / 换房 / 离场、20 秒心跳、断线指数退避重连、快照与在线人数回调。
- 协作中继服务 `server/collab-server.js`：监听 8787，提供 `/health` 健康检查，按房间广播整图快照与在线人数；`server/smoke-test.js` 覆盖双端加入、快照、更新广播、离场人数回落冒烟。
- 手机端首页：主题输入、结构选择、最近导图、模板网格；手机画布：节点增删改、样式面板、AI 扩写、分享与邀请复制。
- 工程化落地：项目 CI（依赖 / lint / `node --check` / 密钥扫描 / 服务端测试）、PR 与 Issue 模板；项目文档（规划、事件图、文件地图、验收记录、问题记录）。
- 手机端三个底部 tab 落地为独立页面：`history`（搜索 / 筛选 / 删除撤销 / 相对时间）、`templates`（分类筛选 / 节点数 / 一键进图）、`mine`（个人资料 / 会员额度 / 统计 / 设置持久化）；共享 `components/tabbar` 组件。
- 数据层：`core/store.js`（草稿与种子合并、删除撤销、缓存清理、统计、相对时间）、`core/settings.js`（设置与触感开关持久化）、`core/templates.js`（模板定义与种子映射）、`core/seed.js`（解析树转分支、长文种子双端落草稿）。
- PC 首页：最近导图列表可展开 / 收起；协作空间面板（房间号、在线人数、复制邀请、加入房间）；快速面板「主题 / 长文大纲」双 Tab，`Ctrl+Enter` 生成。
- 长文 / 大纲入口：手机首页并列多行粘贴区与剪贴板读取；解析失败按 `EMPTY / TOO_LONG / NO_VALID / PARSE` 给中文提示。

### Changed

- 协作方式由同设备本地存储轮询，改为 WebSocket 房间快照同步（客户端 + 中继服务）。
- 导出 / 分享由占位 Toast 改为复制 Markdown 大纲、节点 JSON、协作邀请文案，并支持转发微信好友。

### Fixed

- 手机画布底部工具栏与底部弹层叠加系统安全区，不再被全面屏手势条遮挡。
- 手机画布缩放控件由右下移到右上，不再压住分支节点与提示条。

### 已知未做（不计入本版完成项）

- 核心函数自动化单元测试尚未补齐（验收 A7 列入下轮）。
- 模板卡翻面背面交互延后，当前为静态缩略图卡片。
- 尚未接入 PNG / PDF 导出、XMind / Markdown 导入、小程序码分享；画布仍为 WXML 节点 + 绝对定位，未上 `canvas type="2d"`。
- 协作为「最后写入生效」的整图同步，未做节点级 CRDT 合并。
