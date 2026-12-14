# MindFlow 双端微信小程序

> **最后覆盖**：2026-12-14 ｜ **本次改了什么**：补齐页面级 E2E 与黑盒回归——单客户端 12 个用例、双客户端协作/弱网/断网/超时 4 个用例全部通过；新增超长标题与节点截断、昵称长度 guard；单测补到 73/73，`npm run verify` 全绿（覆盖率 76.11/73.43/77.60，依赖漏洞 0）。
> **流程遵循**：[ai-dev-protocol@f44777c](https://github.com/foweh/ai-dev-protocol/tree/f44777c)（通用流程 / 模板母版的唯一来源，本仓库只放项目现场）。

同一个 AppID、一个代码包、两套页面树：手机不是把 PC 页面拉窄，PC 也不是把手机页面放大。启动时按设备信息分流到 `pages/mobile/*` 或 `pages/pc/*`。

## 界面预览

| 手机首页 | 我的 | 使用调查 |
| --- | --- | --- |
| <img src="docs/assets/首页-2026-12-14.png" width="220" /> | <img src="docs/assets/我的-永久会员-2026-12-14.png" width="220" /> | <img src="docs/assets/使用调查-2026-12-14.png" width="220" /> |

更多验收截图见 [`docs/验收-2026-12-14.md`](docs/验收-2026-12-14.md) 第 7 节。

## 开发流程

通用规则不在本仓库复述，按下面链接去协议仓库查：

- 流程六步与验收口径：[ai-dev-protocol/01-流程](https://github.com/foweh/ai-dev-protocol/tree/f44777c/01-流程)
- 代码与注释标准、lint 配置基线：[ai-dev-protocol/02-代码标准](https://github.com/foweh/ai-dev-protocol/tree/f44777c/02-代码标准)
- 工程模板母版（CI / PR / Issue / code-style 骨架）：[ai-dev-protocol/templates](https://github.com/foweh/ai-dev-protocol/tree/f44777c/templates)
- 本项目专属记录：[`docs/规划.md`](docs/规划.md)、[`docs/架构说明.md`](docs/架构说明.md)、[`docs/作品集说明.md`](docs/作品集说明.md)、[`docs/用户调研-2026-11.md`](docs/用户调研-2026-11.md)（v3.0 客户定稿版）、[`docs/验收-2026-12-14.md`](docs/验收-2026-12-14.md)、[`docs/代码审计-2026-12-14.md`](docs/代码审计-2026-12-14.md)、[`docs/问题/`](docs/问题/)

## CI 状态

![CI](https://github.com/foweh/mindflow-miniapp/actions/workflows/ci.yml/badge.svg)

CI 步骤：安装根依赖（条件）→ lint（条件）→ 单测与核心覆盖率（`core/**` 行 75% / 分支 70% / 函数 75% 门槛）→ 严格静态审计（SonarJS + security + TypeScript `checkJs`）→ 循环依赖 → 重复代码阈值 → 依赖漏洞 → `node --check` 语法检查 → 密钥扫描 → 服务端依赖与测试（条件）。任一失败即红；工具链未就位的步骤会条件跳过并说明，不直接红掉整条流程。

本地提交前跑 `npm run verify`，与 CI 的口径一致；只跑 `npm test` 不检查覆盖率。

## 页面级 E2E

除了单元测试，仓库带两套可重复执行的页面级脚本：

```powershell
pwsh -NoProfile -File .\e2e\run.ps1     # 单客户端 12 个用例
pwsh -NoProfile -File .\e2e\collab.ps1  # 双客户端 + 弱网 / 断网 / 超时 4 个用例
```

覆盖首页输入、长文成图、会员双档、调查幂等、清缓存、卸载重装近似、相册权限拒绝、极端输入、并发提交、AI 失败退款与重复点击；协作侧覆盖双端同步、离场、断网重连、700ms 延迟弱网和黑洞超时。

完整结果、证据目录和边界说明见 [`docs/测试-2026-12-14.md`](docs/测试-2026-12-14.md)。

## 目录地图

```text
mindflow-miniapp/
├─ app.js                  # 设备识别：deviceMode = pc | tablet | mobile
├─ app.json                # 页面注册、resizable
├─ core/
│  ├─ ai.js                # GLM 请求、Key 管理、退避重试、JSON 归一化
│  ├─ canvas-model.js      # 画布纯模型：连线几何、大纲、统计、快照
│  ├─ canvas-actions.js    # 双端共用：额度刷新/扣减、调查与会员引导
│  ├─ collab.js            # WebSocket 客户端：连接 / 心跳 / 重连 / 回调
│  ├─ membership.js        # 会员商品（19.9 买断 / 9.9 单月）、订单状态机、权益发放（纯函数）
│  ├─ entitlement.js       # 本机会员状态、每日额度、调查/异常奖励、去水印判断
│  ├─ survey.js            # 使用调查 5 题题库与完整性校验
│  ├─ error-report.js      # 异常现场采集、脱敏、本机留存/上报、补充描述奖励
│  ├─ payment.js           # 支付适配：内测开通 / wx.requestPayment
│  └─ mock.js              # 演示数据：结构选项、最近导图、模板
├─ pages/
│  ├─ entry/               # 启动分流
│  ├─ mobile/home/         # 手机首页
│  ├─ mobile/mine/         # 我的：会员入口、额度、设置
│  ├─ mobile/member/       # 会员中心：19.9 买断 / 9.9 单月、订单与开通
│  ├─ mobile/survey/       # 使用调查：5 题，提交后今日 +3 次
│  ├─ mobile/reports/      # 异常记录：查看/复制/清空本机异常现场
│  ├─ mobile/canvas/      # 手机画布
│  ├─ pc/home/            # PC 工作台首页
│  └─ pc/canvas/          # PC 画布
├─ server/                 # 协作中继（ws 8787、/health、冒烟脚本）
├─ docs/                   # 规划、验收、事件图、文件地图、问题记录
└─ .github/                # CI 工作流、PR / Issue 模板（母版副本）
```

完整职责见 [`docs/state/文件地图.md`](docs/state/文件地图.md)。

## 主链路事件图

输入主题 → AI 生成 → 画布编辑 → 导出 / 分享 → 协作，时序见 [`docs/state/事件图.md`](docs/state/事件图.md)。

```mermaid
flowchart LR
    A[输入主题] --> B[AI 生成整图]
    B --> C[画布编辑]
    C --> D[导出 / 分享]
    C --> E[房间协作同步]
```

## 会员与支付

- 免费版每天 3 次 AI 生成/扩写，导出分享图带水印。
- 19.9 元永久买断：每天 100 次，永久有效，一次买断，不自动续费。
- 9.9 元单月：30 天内每天 200 次，到期自动回到免费档，不自动续费。
- 免费用户每天填一次使用调查可 +3 次；软件异常时自动记录现场，用户补充「刚才点了什么」再 +3 次；两种奖励可叠加。
- 会员入口：手机「我的」页会员卡、PC 首页左下角用户区、手机/PC 导出面板的「会员导出免水印」。
- 未配置支付服务时走内测开通，确认弹窗明示不扣款；配置 `payApi` 后走真实 `wx.requestPayment`。接入细节与接口契约见 [`docs/支付接入说明.md`](docs/支付接入说明.md)。

| 会员中心（双档） | 买断确认 | 单月已开通 |
|---|---|---|
| ![会员中心](docs/assets/会员中心-双档-2026-12-14.png) | ![买断确认](docs/assets/会员确认-买断-2026-12-14.png) | ![单月开通](docs/assets/会员-单月已开通-2026-12-14.png) |

| 买断已开通 | 使用调查 | 调查每日一次 |
|---|---|---|
| ![买断开通](docs/assets/会员-买断已开通-2026-12-14.png) | ![使用调查](docs/assets/使用调查-2026-12-14.png) | ![调查每日一次](docs/assets/调查每日一次-2026-12-14.png) |

异常现场记录页：[`docs/assets/异常记录-2026-12-14.png`](docs/assets/异常记录-2026-12-14.png)。

## 已知问题

- 模板卡翻面背面交互延后，当前为静态缩略图卡片。
- 分享图已支持 3 套主题、2x 导出、保存相册/转发微信；PDF 导出、XMind/Markdown 导入、小程序码分享仍未接入。画布仍是 WXML 节点 + 绝对定位，未上 `canvas type="2d"`。
- 会员、额度、调查答案与异常报告当前保存在本机缓存；正式账号体系接入后需改成服务端读写，换设备才能同步。
- 真实微信支付需要商户号、商户私钥与支付回调服务端；未配置时只做内测开通，不产生扣款。
- 手机端「长文成图」会把二级节点摘要并入一级分支文本，PC 端保留 `subs` 子节点；两端层级模型尚未完全统一。
- 协作为「最后写入生效」的整图快照同步，未做节点级 CRDT 合并；两人同时改同一节点以后到为准。
- 底部 tab「我的导图 / 模板 / 我的」已落地为独立页面，复用共享 `components/tabbar` 组件；草稿删除可撤销，模板可一键进画布。

## 下轮待办

1. 画布评估迁移到 `canvas type="2d"`，补命中测试、框选、连线吸附与平移缩放性能。
2. 重做模板卡：独立背面层、内边距与文字溢出处理。
3. 统一手机 / PC 的二级节点模型，补 Markdown 导入与 PDF 导出；协作服务按需换 Redis 并加鉴权限流。

## 打开方式

1. 微信开发者工具 → 导入项目 → 选择 `mindflow-miniapp`。
2. AppID 已填 `wx60a5c23d24e10401`；基础库 3.6.0+（键盘事件 `wx.onKeyDown` 需要 3.6.0+）。
3. 手机预览：模拟器选 iPhone / Android，默认进入 `pages/mobile/home/index`。
4. PC 预览：开发者工具打开 `pages/pc/canvas/index`，或工具栏预览 → PC 端。
5. 宽屏验收：模拟器选 iPad Pro 13（1032 宽），或把 PC 微信窗口拉到 1000px 以上；900px 以下会隐藏大纲和属性面板。

## 本地服务端

```bash
cd server
npm install --registry=https://registry.npmmirror.com
npm start
```

默认 `ws://127.0.0.1:8787`，健康检查 `http://127.0.0.1:8787/health`；协议与部署细节见 [`server/README.md`](server/README.md)。

## 项目状态（开源版）

- 可运行：手机 / PC 双端页面、画布编辑、导出分享图、本地草稿、会员与额度、使用调查、异常记录都已打通。
- 未接生产：真实微信支付、异常上报服务端、账号体系、云端同步仍是空配置，默认只走本地模拟 / 内测开通。
- 合规边界：个人主体小程序不能开“深度合成”类目，AI 生成能力不要直接作为线上服务上线；开源版定位是作品集与本地演示。

## 开源协议

[MIT](LICENSE)。欢迎提 Issue / PR，改动前先看 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [SECURITY.md](SECURITY.md)。

## 需要在 GitHub 网页手动开启

- Actions 权限：允许 Actions 读写 / 运行工作流（首次 push 后在仓库 Settings → Actions 确认）。
- main 分支保护：Require PR before merging、至少 1 个 Approve、状态检查（CI）通过后再合并。
- 若需要 Actions 自动开 PR：在仓库设置里允许 Actions 创建 / 评论 Pull request。
