# 参与开发

这是一个个人作品集 / 学习项目，欢迎提 Issue 和 PR，但请先保持改动小而聚焦。

## 本地检查

```bash
npm install
npm run verify
```

`verify` 会依次执行 ESLint、密钥扫描、单测和 `core/**` 覆盖率门槛。CI 使用 Node 22，本地也建议 Node 22。

微信开发者工具导入项目后，先确认 `project.config.json` 里的 AppID 是你自己的；不要把他人的 AppID 提交进仓库。

## 代码约定

- 页面只做事件、`setData`、导航和 `wx` 调用；计算逻辑放 `core/`，写成纯函数并补测试。
- 新增核心逻辑先写测试，再接页面；不要用页面实例做隐式全局状态。
- 不提交 API Key、Token、Cookie、手机号、真实姓名或本地绝对路径。
- 改动涉及会员、额度、支付、异常上报时，先读 `docs/支付接入说明.md` 和 `docs/架构说明.md`。
- PR 描述写清楚：改了什么、为什么改、怎么验证、有什么边界。

## 提交前

```bash
npm run verify
```

如果改了页面，至少用微信开发者工具跑一遍对应页面，确认 console 没有 error，并在 PR 里附截图或复现步骤。