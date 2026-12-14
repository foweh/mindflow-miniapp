param(
  [string]$A = 'H:\小程序设计\mindflow-miniapp',
  [string]$B = 'C:\Users\Administrator\AppData\Local\Temp\mindflow-e2e-b',
  [string]$Bin = 'C:\Program Files (x86)\Tencent\微信web开发者工具\wechatide.cmd',
  [string]$Client = 'Doubao',
  [string]$OutDir = '',
  [string]$Only = ''
)

$ErrorActionPreference = 'Stop'
if (-not $OutDir) { $OutDir = Join-Path $env:TEMP ('mindflow-collab-' + (Get-Date -Format 'yyyyMMdd-HHmmss')) }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$script:Pass = 0
$script:Fail = 0
$script:Failures = @()
$script:TempProcesses = @()

function Invoke-Cli {
  param([string]$Project, [string]$Tool, [string[]]$Arguments = @())
  $raw = (& $Bin -c $Client $Tool --project $Project @Arguments 2>&1 | Out-String)
  $marker = $raw.LastIndexOf('[wechatide] skill-call')
  if ($marker -lt 0) { throw "$Tool 未返回 skill-call：$raw" }
  $start = $raw.IndexOf('{', $marker)
  $end = $raw.LastIndexOf('}')
  if ($start -lt 0 -or $end -le $start) { throw "$Tool 未返回 JSON：$raw" }
  $json = $raw.Substring($start, $end - $start + 1) | ConvertFrom-Json
  if (-not $json.ok) { throw "$Tool 失败：$($json.message)" }
  return $json.result
}

function Eval {
  param([string]$Project, [string]$Code, [object[]]$Arguments = $null)
  $cliArgs = @('--fn-source', $Code)
  if ($null -ne $Arguments) {
    $argFile = Join-Path $OutDir ('args-' + [guid]::NewGuid().ToString('N') + '.json')
    Set-Content -LiteralPath $argFile -Value (ConvertTo-Json -InputObject $Arguments -Compress -Depth 20) -Encoding utf8
    $cliArgs += @('--args-file', $argFile)
  }
  $result = Invoke-Cli $Project 'automation_evaluate' $cliArgs
  return $result.result.result
}

function Get-Route {
  param([string]$Project)
  return Eval $Project 'function(){ var p = getCurrentPages(); return p.length ? p[p.length - 1].route : null }'
}

function Get-Data {
  param([string]$Project, [string]$Path)
  $result = Invoke-Cli $Project 'automation_page_action' @('--action', 'getData', '--data-path', $Path)
  return $result.data
}

function Set-Storage {
  param([string]$Project, [string]$Key, [object]$Value)
  Eval $Project 'function(k, v){ wx.setStorageSync(k, v); return true }' @($Key, $Value) | Out-Null
}

function Tap {
  param([string]$Project, [string]$Selector)
  Invoke-Cli $Project 'automation_element_action' @('--action', 'tap', '--selector', $Selector) | Out-Null
  Start-Sleep -Milliseconds 300
}

function Navigate {
  param([string]$Project, [string]$Url, [string]$Action = 'navigateTo')
  Invoke-Cli $Project 'automation_navigate' @('--action', $Action, '--url', $Url) | Out-Null
  Start-Sleep -Seconds 1
}

function Wait-Until {
  param([scriptblock]$Condition, [int]$TimeoutSec = 10, [string]$Message = '条件未满足')
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    if (& $Condition) { return }
    Start-Sleep -Milliseconds 400
  }
  throw $Message
}

function Assert-True {
  param([bool]$Condition, [string]$Message)
  if (-not $Condition) { throw $Message }
}

function Test-Case {
  param([string]$Name, [scriptblock]$Body)
  if ($Only -and $Name -notlike ('*' + $Only + '*')) { return }
  $sw = [Diagnostics.Stopwatch]::StartNew()
  try {
    & $Body
    $script:Pass += 1
    Write-Host ("PASS  {0}  ({1:N1}s)" -f $Name, $sw.Elapsed.TotalSeconds)
  } catch {
    $script:Fail += 1
    $script:Failures += ($Name + ' :: ' + $_.Exception.Message)
    Write-Host ("FAIL  {0}  ({1:N1}s)" -f $Name, $sw.Elapsed.TotalSeconds)
    Write-Host ('      ' + $_.Exception.Message)
  }
}

function Reset-Client {
  param([string]$Project)
  Invoke-Cli $Project 'automation_navigate' @('--action', 'reLaunch', '--url', '/pages/mobile/home/index') | Out-Null
  Start-Sleep -Seconds 1
  Eval $Project 'function(){ wx.clearStorageSync(); return true }' | Out-Null
  Start-Sleep -Milliseconds 300
  Invoke-Cli $Project 'automation_navigate' @('--action', 'reLaunch', '--url', '/pages/mobile/home/index') | Out-Null
  Start-Sleep -Seconds 1
  Assert-True ((Get-Route $Project) -eq 'pages/mobile/home/index') ("$Project 未回到首页")
}

function Open-Canvas {
  param([string]$Project, [string]$Title)
  if ((Get-Route $Project) -ne 'pages/mobile/home/index') {
    Invoke-Cli $Project 'automation_navigate' @('--action', 'reLaunch', '--url', '/pages/mobile/home/index') | Out-Null
    Start-Sleep -Seconds 1
  }
  $url = '/pages/pc/canvas/index?title=' + [uri]::EscapeDataString($Title)
  Navigate $Project $url
  Wait-Until { (Get-Route $Project) -eq 'pages/pc/canvas/index' } 8 ("$Project 未进入 PC 画布")
  Start-Sleep -Milliseconds 600
}

function Start-CollabServer {
  param([int]$Port, [string]$Project)
  $env:PORT = [string]$Port
  $env:HOST = '127.0.0.1'
  $log = Join-Path $OutDir ('collab-' + $Port + '.log')
  $proc = Start-Process -FilePath 'node' -ArgumentList 'server/collab-server.js' -WorkingDirectory $Project -RedirectStandardOutput $log -RedirectStandardError ($log + '.err') -PassThru
  $script:TempProcesses += $proc
  Remove-Item Env:PORT -ErrorAction SilentlyContinue
  Remove-Item Env:HOST -ErrorAction SilentlyContinue
  Wait-Until {
    try { (Invoke-RestMethod ('http://127.0.0.1:' + $Port + '/health') -TimeoutSec 1).ok -eq $true } catch { $false }
  } 10 ('协作服务 ' + $Port + ' 未启动')
  return $proc
}

function Wait-Peers {
  param([string]$Project, [int]$Peers, [int]$TimeoutSec = 12)
  Wait-Until { [int](Get-Data $Project 'collabPeers') -eq $Peers } $TimeoutSec ("$Project 在线人数未到 $Peers")
}

function Get-NodeCount {
  param([string]$Project)
  $branches = Get-Data $Project 'branches'
  $total = $branches.Count
  foreach ($branch in $branches) {
    if ($branch.subs) { $total += $branch.subs.Count }
  }
  return $total
}

function Get-NodeTexts {
  param([string]$Project)
  $texts = @()
  $branches = Get-Data $Project 'branches'
  foreach ($branch in $branches) {
    if ($branch.text) { $texts += [string]$branch.text }
    if ($branch.subs) {
      foreach ($sub in $branch.subs) { $texts += [string]$sub }
    }
  }
  return $texts
}

function Get-NewTexts {
  param([object[]]$Before, [object[]]$After)
  return @($After | Where-Object { $Before -notcontains $_ })
}

Write-Host ("MindFlow 协作 E2E  A={0}  B={1}" -f $A, $B)
Write-Host ("证据目录：{0}" -f $OutDir)

try {
  Test-Case '双客户端同房间实时同步' {
    Reset-Client $A
    Reset-Client $B
    Set-Storage $A 'mindflow_collab_url' 'ws://127.0.0.1:18887'
    Set-Storage $B 'mindflow_collab_url' 'ws://127.0.0.1:18887'
    Open-Canvas $A 'E2E协作A'
    Open-Canvas $B 'E2E协作B'
    Wait-Peers $A 2 15
    Wait-Peers $B 2 15
    $status = Get-Data $A 'collabStatus'
    Assert-True ($status -match '2 人在线') ('A 端状态不对：' + $status)

    $beforeA = Get-NodeTexts $A
    Tap $A '#pc-insert'
    Start-Sleep -Milliseconds 400
    Tap $A '#pc-add-child'
    Start-Sleep -Milliseconds 600
    $afterA = Get-NodeTexts $A
    $newA = @(Get-NewTexts $beforeA $afterA)
    Assert-True ($newA.Count -ge 1) 'A 端没有新增节点'
    $targetA = [string]$newA[0]
    Wait-Until { @(Get-NodeTexts $B) -contains $targetA } 10 ('A 端新增未同步到 B：' + $targetA)

    $beforeB = Get-NodeTexts $B
    Tap $B '#pc-insert'
    Start-Sleep -Milliseconds 400
    Tap $B '#pc-add-child'
    Start-Sleep -Milliseconds 600
    $afterB = Get-NodeTexts $B
    $newB = @(Get-NewTexts $beforeB $afterB)
    Assert-True ($newB.Count -ge 1) 'B 端没有新增节点'
    $targetB = [string]$newB[0]
    Wait-Until { @(Get-NodeTexts $A) -contains $targetB } 10 ('B 端新增未同步到 A：' + $targetB)

    Navigate $B '/pages/mobile/home/index' 'navigateBack'
    Wait-Until { [int](Get-Data $A 'collabPeers') -eq 1 } 10 'B 离场后 A 仍显示 2 人'
    $status = Get-Data $A 'collabStatus'
    Assert-True ($status -match '等待他人加入|已连接') ('离场后状态不对：' + $status)
  }

  Test-Case '断网离线与自动重连' {
    Start-CollabServer 18890 $A | Out-Null
    Set-Storage $A 'mindflow_collab_url' 'ws://127.0.0.1:18890'
    Open-Canvas $A '断网重连'
    Wait-Peers $A 1 12
    $onlineStatus = Get-Data $A 'collabStatus'
    Assert-True ($onlineStatus -match '已连接|等待他人加入') ('联网状态不对：' + $onlineStatus)

    $port = 18890
    $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listener) { Stop-Process -Id $listener.OwningProcess -Force -ErrorAction SilentlyContinue }
    Wait-Until { (Get-Data $A 'collabStatus') -match '离线|同设备|正在连接' } 15 '停服后未降级'
    $offlineStatus = Get-Data $A 'collabStatus'
    Assert-True ($offlineStatus -notmatch '人在线') ('断网后仍显示在线：' + $offlineStatus)

    $env:PORT = '18890'
    $env:HOST = '127.0.0.1'
    $log = Join-Path $OutDir 'collab-18890-restart.log'
    $proc = Start-Process -FilePath 'node' -ArgumentList 'server/collab-server.js' -WorkingDirectory $A -RedirectStandardOutput $log -RedirectStandardError ($log + '.err') -PassThru
    $script:TempProcesses += $proc
    Remove-Item Env:PORT -ErrorAction SilentlyContinue
    Remove-Item Env:HOST -ErrorAction SilentlyContinue
    Wait-Until {
      try { (Invoke-RestMethod 'http://127.0.0.1:18890/health' -TimeoutSec 1).ok -eq $true } catch { $false }
    } 10 '18890 服务未启动'
    Wait-Until { (Get-Data $A 'collabStatus') -match '已连接|等待他人加入' } 20 '服务恢复后未自动重连'
  }

  Test-Case '弱网延迟下仍可同步' {
    $health = $false
    try { $health = [bool](Invoke-RestMethod 'http://127.0.0.1:18890/health' -TimeoutSec 1).ok } catch {}
    if (-not $health) { Start-CollabServer 18890 $A | Out-Null }
    $env:PORT = '18888'
    $env:TARGET_PORT = '18890'
    $env:DELAY_MS = '700'
    $env:MODE = 'proxy'
    $log = Join-Path $OutDir 'weak-proxy.log'
    $proxy = Start-Process -FilePath 'node' -ArgumentList 'e2e/net-proxy.js' -WorkingDirectory $A -RedirectStandardOutput $log -RedirectStandardError ($log + '.err') -PassThru
    $script:TempProcesses += $proxy
    Remove-Item Env:PORT, Env:TARGET_PORT, Env:DELAY_MS, Env:MODE -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 800

    Set-Storage $A 'mindflow_collab_url' 'ws://127.0.0.1:18888'
    Set-Storage $B 'mindflow_collab_url' 'ws://127.0.0.1:18888'
    Open-Canvas $A '弱网延迟A'
    Open-Canvas $B '弱网延迟B'
    Wait-Peers $A 2 20
    Wait-Peers $B 2 20
    $before = @(Get-NodeTexts $A)
    Tap $A '#pc-insert'
    Tap $A '#pc-add-child'
    Wait-Until { @(Get-NodeTexts $A).Count -ge ($before.Count + 1) } 6 '弱网下本地新增未生效'
    $after = @(Get-NodeTexts $A)
    $new = @(Get-NewTexts $before $after)
    Assert-True ($new.Count -ge 1) '弱网下未产生新节点'
    $target = [string]$new[0]
    Wait-Until { @(Get-NodeTexts $B) -contains $target } 20 ('弱网下新增未同步到对端：' + $target)
  }

  Test-Case '连接超时降级不崩溃' {
    $env:PORT = '18889'
    $env:MODE = 'blackhole'
    $log = Join-Path $OutDir 'blackhole.log'
    $hole = Start-Process -FilePath 'node' -ArgumentList 'e2e/net-proxy.js' -WorkingDirectory $A -RedirectStandardOutput $log -RedirectStandardError ($log + '.err') -PassThru
    $script:TempProcesses += $hole
    Remove-Item Env:PORT, Env:MODE -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 800

    Set-Storage $A 'mindflow_collab_url' 'ws://127.0.0.1:18889'
    Open-Canvas $A '连接超时'
    Wait-Until { (Get-Data $A 'collabStatus') -match '离线|同设备|等待' } 14 '超时后状态未降级'
    Start-Sleep -Seconds 2
    $status = Get-Data $A 'collabStatus'
    Assert-True ($status -match '离线|同设备|等待') ('超时后状态不对：' + $status)
    $route = Get-Route $A
    Assert-True ($route -eq 'pages/pc/canvas/index') '超时后页面崩溃或跳走'
  }
} finally {
  foreach ($proc in $script:TempProcesses) {
    if ($proc -and -not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
  }
}

Write-Host ''
Write-Host ("结果：PASS {0} / FAIL {1}" -f $script:Pass, $script:Fail)
if ($script:Fail -gt 0) {
  $script:Failures | ForEach-Object { Write-Host (' - ' + $_) }
  exit 1
}
exit 0