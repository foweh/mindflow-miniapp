# 安装本地 pre-commit 钩子（钩子文件本身不入库；本脚本入库）。
# 不依赖 husky，避免额外依赖与 Windows 兼容问题。
$repo = Resolve-Path (Join-Path $PSScriptRoot '..')
$hookDir = Join-Path $repo '.git\hooks'
New-Item -ItemType Directory -Force -Path $hookDir | Out-Null

$hook = Join-Path $hookDir 'pre-commit'
$content = @'
#!/bin/sh
npm run lint
'@
Set-Content -Path $hook -Value $content -Encoding ascii

Write-Host "pre-commit 钩子已安装：$hook"
