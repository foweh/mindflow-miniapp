# 提交前检查：ESLint + 密钥扫描，任一失败以非 0 退出，阻止提交。
Set-Location (Join-Path $PSScriptRoot '..')

Write-Host '[check-before-commit] eslint ...'
npm run lint
if ($LASTEXITCODE -ne 0) {
  Write-Error "[check-before-commit] 未通过，请先修复上述问题"
  exit $LASTEXITCODE
}

Write-Host '[check-before-commit] secret scan ...'
node scripts/scan-secrets.js
exit $LASTEXITCODE
