# 提交前检查：lint + 密钥扫描 + 单测 + 核心覆盖率门槛，任一失败以非 0 退出。
Set-Location (Join-Path $PSScriptRoot '..')

Write-Host '[check-before-commit] verify: lint / test / coverage ...'
npm run verify
exit $LASTEXITCODE