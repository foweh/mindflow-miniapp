# MindFlow 双端微信小程序

> **最后覆盖**：2026-12-14 ｜ **本次改了什么**：接入 GLM AI 生成 / 扩写与 WebSocket 房间协作；落地项目 CI、PR/Issue 模板与项目文档（规划、事件图、文件地图、验收、问题记录）；修掉手机底部遮挡与缩放控件压控件两处 UI 问题；补 AI 归一化单测（36/36）并修正 `cleanText` 误删年份、3D、小数前缀。
> **流程遵循**：[ai-dev-protocol@f44777c](https://github.com/foweh/ai-dev-protocol/tree/f44777c)（通用流程 / 模板母版的唯一来源，本仓库只放项目现场）。

同一个 AppID、一个代码包、两套页面树：手机不是把 PC 页面拉窄，PC 也不是把手机页面放大。启动时按设备信息分流到 `pages/mobile/*` 或 `pages/pc/*`。

## 开发流程

通用规则不在本仓库复述，按下面链接去协议仓库查：

- 流程六步与验收口径：[ai-dev-protocol/01-流程](https://github.com/foweh/ai-dev-protocol/tree/f44777c/01-流程)
- 代码与注释标准、lint 配置基线：[ai-dev-protocol/02-代码标准](https://github.com/foweh/ai-dev-protocol/tree/f44777c/02-代码标准)
- 工程模板母版（CI / PR / Issue / code-style 骨架）：[ai-dev-protocol/templates](https://github.com/foweh/ai-dev-protocol/tree/f44777c/templates)
- 本项目专属记录：[`docs/规划.md`](docs/规划.md)、[`docs/验收-2026-12-14.md`](docs/验收-2026-12-14.md)、[`docs/问题/`](docs/问题/)

## CI 状态

![CI](https://github.com/foweh/mindflow-miniapp/actions/workflows/ci.yml/badge.svg)

CI 步骤：安装根依赖（条件）→ lint（条件）→ `node --check` 语法检查 → 密钥扫描 → 服务端依赖与测试（条件）。任一失败即红；工具链未就位的步骤会条件跳过并说明，不直接红掉整条流程。

## 目录地图

```text
mindflow-miniapp/
├─ app.js                  # 设备识别：deviceMode = pc | tablet | mobile
├─ app.json                # 页面注册、resizable
├─ core/
│  ├─ ai.js                # GLM 请求、Key 管理、退避重试、JSON 归一化
│  ├─ collab.js            # WebSocket 客户端：连接 / 心跳 / 重连 / 回调
│  └─ mock.js              # 演示占位数据
├─ pages/
│  ├─ entry/               # 启动分流
│  ├─ mobile/home/         # 手机首页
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

## 已知问题

- 模板卡翻面背面交互延后，当前为静态缩略图卡片。
- 分享图已支持 3 套主题、2x 导出、保存相册/转发微信；PDF 导出、XMind/Markdown 导入、小程序码分享仍未接入。画布仍是 WXML 节点 + 绝对定位，未上 `canvas type="2d"`。
- 手机端「长文成图」会把二级节点摘要并入一级分支文本，PC 端保留 `subs` 子节点；两端层级模型尚未完全统一。
- 协作为「最后写入生效」的整图快照同步，未做节点级 CRDT 合并；两人同时改同一节点以后到为准。
- 底部 tab「我的导图 / 模板 / 我的」已落地为独立页面，复用共享 `components/tabbar` 组件；草稿删除可撤销，模板可一键进画布。

## 下轮待办

1. 画布评估迁移到 `canvas type="2d"`，补命中测试、框选、连线吸附与平移缩放性能。
2. 重做模板卡：独立背面层、内边距与文字溢出处理。
3. 统一手机 / PC 的二级节点模型，补 Markdown 导入与 PDF 导出；协作服务按需换 Redis 并加鉴权限流。

## 打开方式

1. 微信开发者工具 → 导入项目 → 选择 `H:\小程序设计\mindflow-miniapp`。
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

## 需要在 GitHub 网页手动开启

- Actions 权限：允许 Actions 读写 / 运行工作流（首次 push 后在仓库 Settings → Actions 确认）。
- main 分支保护：Require PR before merging、至少 1 个 Approve、状态检查（CI）通过后再合并。
- 若需要 Actions 自动开 PR：在仓库设置里允许 Actions 创建 / 评论 Pull request。
