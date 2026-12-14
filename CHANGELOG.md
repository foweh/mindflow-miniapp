# 更新日志

本项目变更记录遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/) 风格；版本号语义参考语义化版本。通用流程与模板母版不在本仓库复制，见 [ai-dev-protocol](https://github.com/foweh/ai-dev-protocol)。

## [Unreleased]

### Added

- 双档会员：`MF-L-199` 19.9 元永久买断 / 每天 100 次；`MF-M-99` 9.9 元单月 / 30 天 / 每天 200 次；两档都不自动续费，单月会员可再买断。
- 使用调查：`core/survey.js` + `pages/mobile/survey`，5 题单选与选填备注，提交后今日 +3 次，每天只能领一次；奖励仅免费档生效。
- 异常上报：`core/error-report.js` + `pages/mobile/reports`，采集最近 40 条操作、页面数据、机型与错误栈；用户补充「刚才点了什么」后 +3 次；`reportApi` 为空时只存本机。会员额度固定为 200 / 100，不叠加调查或异常奖励。
- `tests/entitlement.test.js`、`tests/survey.test.js`；`npm test` 全量 73/73 通过。
- 页面级 E2E：`e2e/run.ps1` 覆盖 12 个单客户端用例，`e2e/collab.ps1` 覆盖双端同步、离场、断网重连、700ms 弱网与黑洞超时 4 个用例；`e2e/net-proxy.js` 提供延迟转发与黑洞模式。
- 黑盒回归补：卸载重装近似（清空全部存储冷启动）、并发提交调查只发一次奖励、导出相册权限拒绝、21000 字超限大纲、emoji/HTML/空白混合输入；结果见 `docs/测试-2026-12-14.md`。
- 严格审计工具链：`eslint.audit.config.js`（SonarJS + security）、`tsconfig.audit.json`（`checkJs`）、`jscpd` 重复代码阈值、`madge` 循环依赖、`npm audit` 依赖漏洞；`npm run audit` 与 `npm run verify` 已串联。
- `core/canvas-actions.js`：抽出手机/PC 共用的额度刷新、扣减、调查/会员引导；`tests/canvas-actions.test.js` 覆盖有额度、额度耗尽、调查确认与取消四条路径。
- `core/canvas-model.js`：把 PC 画布的连线几何、大纲行、节点/字数统计、快照深拷贝抽成纯函数；`tests/canvas-model.test.js` 覆盖 6 条边界。
- 工程化门禁：`npm run test:coverage` 对 `core/**` 设行 75% / 分支 70% / 函数 75% 门槛，`npm run verify` 串联 lint、密钥扫描、单测与覆盖率；CI 使用 Node 22 并执行同一门槛。
- `tests/ai-normalize.test.js`：16 条单测覆盖 `extractJson / cleanText / normalizeMap / normalizeSubs`。
- `core/ai.js` 导出上述纯函数，便于单测与后续复用。

### Changed

- 付费口径由「5 元买断」改为客户定稿的「19.9 买断 / 9.9 单月」；会员页、我的页、手机/PC 导出面板、支付说明与调研报告同步更新。
- 额度拦截改为三态：免费未填调查「填调查 +3 次 / 开通会员」；免费已填调查「开通会员 / 明天再来」；会员用完只提示「知道了」。
- 会员/额度/调查/异常报告仍存本机缓存；配置 `payApi` 后才走真实微信支付。
- 开源整理：手机/PC 首页昵称改为读取 `Settings.nickname`，默认显示「同学」；移除文档与演示页中的个人姓名、本地绝对路径；`project.private.config.json` 取消跟踪并加入 `.gitignore`。
- 新增 `LICENSE`（MIT）、`CONTRIBUTING.md`、`SECURITY.md`、`.gitattributes`，README 增加界面预览与开源状态说明。
- 审计收口：SonarJS/security 从 49 项降到 0；TypeScript `checkJs` 从 22 个错误降到 0；重复代码从 2.08% 降到 0.79%；移除未使用且带漏洞的 `miniprogram-automator`，`npm audit` 0 漏洞。
- 协作服务补房间号/客户端 ID/昵称长度限制、快照类型与体积校验、可选 `COLLAB_TOKEN` 共享密钥；协议与部署说明同步更新。

### Fixed

- 超长大纲/标题：单行 2 万字会把根标题拼进页面 URL，存在超长 URL 与渲染风险；`parseOutline` 现在根标题最多 60 字、节点文本最多 200 字，并补单测。
- 昵称输入只依赖 WXML `maxlength`，程序化输入可绕过；`onNameInput` 与 `commitName` 现在都限制 16 字。
- 协作用例重置顺序错误：先清 storage 再 `reLaunch` 会被旧页面卸载时的草稿回写污染；改为先回首页、再清 storage、再冷启动。
- 协作同步断言用节点总数，`addBranch` 与 `addSub` 增加数量不同会误报；改为对比新增节点的唯一文本。
- 「我的」页底部 tabbar 在内容较短时整体上移：页面缺少 flex 滚动容器，tabbar 作为普通流式子元素紧跟内容。内容区改为 `scroll-view`（`flex:1; height:0`），tabbar 固定在页面底部，内容超出时只在内容区滚动。
- 新建 `survey` / `reports` 页面首次打开出现空白：定位为模拟器沿用上一页滚动位置，`pageScrollTo({scrollTop:0})` 后恢复；页面本身 WXML/WXSS 编译与 console 均无错误。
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
