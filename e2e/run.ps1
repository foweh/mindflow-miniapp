param(
  [string]$Project = 'H:\小程序设计\mindflow-miniapp',
  [string]$Bin = 'C:\Program Files (x86)\Tencent\微信web开发者工具\wechatide.cmd',
  [string]$Client = 'Doubao',
  [string]$OutDir = '',
  [string]$Only = ''
)

$ErrorActionPreference = 'Stop'
if (-not $OutDir) { $OutDir = Join-Path $env:TEMP ('mindflow-e2e-' + (Get-Date -Format 'yyyyMMdd-HHmmss')) }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$script:Pass = 0
$script:Fail = 0
$script:Failures = @()

function Invoke-Cli {
  param([string]$Tool, [string[]]$Arguments = @())
  $raw = (& $Bin -c $Client $Tool --project $Project @Arguments 2>&1 | Out-String)
  $marker = $raw.LastIndexOf('[wechatide] skill-call')
  if ($marker -lt 0) { throw "$Tool 未返回 skill-call 标记：$raw" }
  $start = $raw.IndexOf('{', $marker)
  $end = $raw.LastIndexOf('}')
  if ($start -lt 0 -or $end -le $start) { throw "$Tool 未返回 JSON：$raw" }
  $json = $raw.Substring($start, $end - $start + 1) | ConvertFrom-Json
  if (-not $json.ok) { throw "$Tool 失败：$($json.message)" }
  return $json.result
}

function Eval {
  param([string]$Code, [object[]]$Arguments = $null)
  $cliArgs = @('--fn-source', $Code)
  if ($null -ne $Arguments) {
    $argFile = Join-Path $OutDir ('args-' + [guid]::NewGuid().ToString('N') + '.json')
    $payload = ConvertTo-Json -InputObject $Arguments -Compress -Depth 20
    Set-Content -LiteralPath $argFile -Value $payload -Encoding utf8
    $cliArgs += @('--args-file', $argFile)
  }
  $result = Invoke-Cli 'automation_evaluate' $cliArgs
  return $result.result.result
}

function Get-Route {
  return Eval 'function(){ var p = getCurrentPages(); return p.length ? p[p.length - 1].route : null }'
}

function Get-Data {
  param([string]$Path)
  $result = Invoke-Cli 'automation_page_action' @('--action', 'getData', '--data-path', $Path)
  return $result.data
}

function Get-Storage {
  param([string]$Key)
  return Eval 'function(k){ return wx.getStorageSync(k) }' @($Key)
}

function Get-DraftCount {
  return Eval 'function(){ var keys = wx.getStorageInfoSync().keys || []; return keys.filter(function(k){ return k.indexOf(''mindflow_mobile_draft_v1_'') === 0 || k.indexOf(''mindflow_pc_draft_v1_'') === 0 }).length }'
}

function Set-Storage {
  param([string]$Key, [object]$Value)
  Eval 'function(k, v){ wx.setStorageSync(k, v); return true }' @($Key, $Value) | Out-Null
}

function Set-Data {
  param([string]$Patch)
  Invoke-Cli 'automation_page_action' @('--action', 'setData', '--patch', $Patch) | Out-Null
}

function Set-PageField {
  param([string]$Name, [object]$Value)
  Eval 'function(n, v){ var p = getCurrentPages(); var patch = {}; patch[n] = v; p[p.length - 1].setData(patch); return true }' @($Name, $Value) | Out-Null
}

function Call-PageMethod {
  param([string]$Method, [object[]]$Arguments = @())
  $argFile = Join-Path $OutDir ('method-' + [guid]::NewGuid().ToString('N') + '.json')
  $payload = ConvertTo-Json -InputObject $Arguments -Compress -Depth 20
  Set-Content -LiteralPath $argFile -Value $payload -Encoding utf8
  Invoke-Cli 'automation_page_action' @('--action', 'callMethod', '--method', $Method, '--args-file', $argFile) | Out-Null
}

function Tap {
  param([string]$Selector)
  Invoke-Cli 'automation_element_action' @('--action', 'tap', '--selector', $Selector) | Out-Null
  Start-Sleep -Milliseconds 350
}

function Input {
  param([string]$Selector, [string]$Value)
  Invoke-Cli 'automation_element_action' @('--action', 'input', '--selector', $Selector, '--value', $Value) | Out-Null
  Start-Sleep -Milliseconds 250
}

function Navigate {
  param([string]$Url, [string]$Action = 'navigateTo')
  Invoke-Cli 'automation_navigate' @('--action', $Action, '--url', $Url) | Out-Null
  Start-Sleep -Seconds 1
}

function Wait-Until {
  param([scriptblock]$Condition, [int]$TimeoutSec = 8, [string]$Message = '条件未满足')
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    if (& $Condition) { return }
    Start-Sleep -Milliseconds 250
  }
  throw $Message
}

function Assert-True {
  param([bool]$Condition, [string]$Message)
  if (-not $Condition) { throw $Message }
}

function Screenshot {
  param([string]$Name)
  $path = Join-Path $OutDir ($Name + '.png')
  Invoke-Cli 'simulator_screenshot' @('--path', $path) | Out-Null
  return $path
}

function Reset-App {
  Invoke-Cli 'automation_navigate' @('--action', 'reLaunch', '--url', '/pages/mobile/home/index') | Out-Null
  Start-Sleep -Seconds 1.2
  $route = Get-Route
  if ($route -ne 'pages/mobile/home/index') {
    Invoke-Cli 'automation_navigate' @('--action', 'reLaunch', '--url', '/pages/mobile/home/index') | Out-Null
    Start-Sleep -Seconds 1.2
  }
  Assert-True ((Get-Route) -eq 'pages/mobile/home/index') '未能回到首页'
}

function Restore-Mock {
  param([string]$Method)
  try {
    Invoke-Cli 'automation_wx_api' @('--action', 'restore', '--method', $Method) | Out-Null
  } catch {
    Write-Host ("  warn: restore {0} 失败：{1}" -f $Method, $_.Exception.Message)
  }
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
    $message = $_.Exception.Message
    $script:Failures += ($Name + ' :: ' + $message)
    Write-Host ("FAIL  {0}  ({1:N1}s)" -f $Name, $sw.Elapsed.TotalSeconds)
    Write-Host ("      " + $message)
    try { Write-Host ("      截图：" + (Screenshot ('fail-' + $Name))) } catch {}
  }
}

Write-Host ("MindFlow E2E  project={0}" -f $Project)
Write-Host ("证据目录：{0}" -f $OutDir)

Test-Case '首页渲染与输入上限' {
  Reset-App
  Eval 'function(){ wx.clearStorageSync(); return true }' | Out-Null
  Reset-App
  Assert-True ((Get-Route) -eq 'pages/mobile/home/index') '首页路由不对'
  Tap '#home-prompt'
  Input '#home-prompt' ('长' * 260)
  $prompt = Get-Data 'prompt'
  Assert-True ($prompt.Length -le 200) ("输入未被截断，长度=" + $prompt.Length)
  Assert-True ($prompt.Length -ge 100) '输入未生效'
}

Test-Case '大纲解析生成画布' {
  Reset-App
  Tap '#outline-toggle'
  Start-Sleep -Milliseconds 500
  Eval 'function(t){ var p = getCurrentPages(); p[p.length - 1].buildFromText(t); return true }' @("# 周计划`n- 目标`n- 风险`n- 复盘") | Out-Null
  Wait-Until { (Get-Route) -eq 'pages/mobile/canvas/index' } 8 '未进入画布'
  Start-Sleep -Milliseconds 800
  $branches = Get-Data 'branches'
  Assert-True ($branches.Count -ge 3) ("大纲分支不足：" + $branches.Count)
  $title = Get-Data 'title'
  Assert-True ($title -eq '周计划') ("标题不对：" + $title)
}

Test-Case '会员双档与单月开通' {
  Reset-App
  Eval 'function(){ wx.clearStorageSync(); return true }' | Out-Null
  Reset-App
  Navigate '/pages/mobile/member/index'
  Wait-Until { (Get-Route) -eq 'pages/mobile/member/index' } 6 '未进入会员页'
  $products = Get-Data 'products'
  Assert-True ($products.Count -eq 2) ("档位数量不对：" + $products.Count)
  $prices = ($products | ForEach-Object { $_.priceText }) -join ','
  Assert-True ($prices -match '19.9') ('缺少 19.9 买断：' + $prices)
  Assert-True ($prices -match '9.9') ('缺少 9.9 单月：' + $prices)
  Tap '#member-plan-MF-M-99'
  $cta = Get-Data 'ctaText'
  Assert-True ($cta -match '9\.9') ('切换到单月后 CTA 不对：' + $cta)
  Invoke-Cli 'automation_wx_api' @('--action', 'mock', '--method', 'showModal', '--function-declaration', 'function(o){if(o){if(o.success){o.success({confirm:true,cancel:false});}}return{confirm:true,cancel:false};}') | Out-Null
  Tap '#member-buy'
  Wait-Until { [bool](Get-Data 'successOpen') } 6 '未出现开通成功卡'
  $planLabel = Get-Data 'planLabel'
  Assert-True ($planLabel -eq '单月会员') ('权益未切换到单月：' + $planLabel)
  $quotaData = Get-Data 'quota'
  Assert-True ($quotaData.limit -eq 200) ('单月额度不对：' + $quotaData.limit)
  Restore-Mock 'showModal'
}

Test-Case '使用调查每日一次与重复提交' {
  Reset-App
  Eval 'function(){ wx.clearStorageSync(); return true }' | Out-Null
  Reset-App
  Navigate '/pages/mobile/survey/index'
  Wait-Until { (Get-Route) -eq 'pages/mobile/survey/index' } 6 '未进入调查页'
  foreach ($q in @('scene', 'feature', 'like', 'improve', 'price')) {
    Tap ('#survey-opt-' + $q + '-0')
  }
  Input '#survey-note' ('备注' * 180)
  $note = Get-Data 'note'
  Assert-True ($note.Length -le 200) ('备注未截断：' + $note.Length)
  Tap '#survey-submit'
  try { Tap '#survey-submit' } catch { Write-Host '  第二次提交已被完成态拦截' }
  Wait-Until { [bool](Get-Data 'done') } 4 '调查未完成'
  $bonus = Get-Storage 'mindflow_bonus_v1'
  Assert-True ($bonus.survey -eq $true) '调查奖励未记录'
  Assert-True ($bonus.count -eq 3) ('奖励次数应为 3，实际 ' + $bonus.count)
  Start-Sleep -Seconds 2
  Navigate '/pages/mobile/mine/index'
  Wait-Until { (Get-Route) -eq 'pages/mobile/mine/index' } 6 '未进入我的页'
  $quotaLeft = Get-Data 'quotaLeft'
  Assert-True ($quotaLeft -eq 6) ('调查后我的页额度应为 6，实际 ' + $quotaLeft)
  Navigate '/pages/mobile/survey/index'
  Wait-Until { (Get-Route) -eq 'pages/mobile/survey/index' } 6 '二次进入调查失败'
  Start-Sleep -Seconds 1
  Assert-True ([bool](Get-Data 'done')) '当天二次进入未显示已完成'
}

Test-Case '清理缓存不删导图' {
  Reset-App
  Eval 'function(){ wx.clearStorageSync(); return true }' | Out-Null
  Reset-App
  Tap '#outline-toggle'
  Input '#outline-input' ("# 缓存测试`n- 分支一`n- 分支二")
  Tap '#outline-generate'
  Wait-Until { (Get-Route) -eq 'pages/mobile/canvas/index' } 8 '未进入画布'
  $before = Get-DraftCount
  Assert-True ($before -ge 1) ('生成后没有导图草稿：' + $before)
  Navigate '/pages/mobile/mine/index'
  Wait-Until { (Get-Route) -eq 'pages/mobile/mine/index' } 6 '未进入我的页'
  Invoke-Cli 'automation_wx_api' @('--action', 'mock', '--method', 'showModal', '--function-declaration', 'function(o){if(o){if(o.success){o.success({confirm:true,cancel:false});}}return{confirm:true,cancel:false};}') | Out-Null
  Tap '#mine-clear-cache'
  Start-Sleep -Milliseconds 800
  $after = Get-DraftCount
  Assert-True ($after -eq $before) ("清缓存后导图数量变化：" + $before + ' -> ' + $after)
  Restore-Mock 'showModal'
}

Test-Case '相册权限拒绝不崩溃' {
  Reset-App
  Navigate '/pages/mobile/mine/index'
  Wait-Until { (Get-Route) -eq 'pages/mobile/mine/index' } 6 '未进入我的页'
  $before = Get-Storage 'mindflow_settings_v1'
  Invoke-Cli 'automation_wx_api' @('--action', 'mock', '--method', 'chooseMedia', '--function-declaration', 'function(o){if(o){if(o.fail){o.fail({errMsg:''chooseMedia:fail auth deny''});}}return{errMsg:''chooseMedia:fail auth deny''};}') | Out-Null
  Tap '#mine-avatar'
  Start-Sleep -Milliseconds 600
  Assert-True ((Get-Route) -eq 'pages/mobile/mine/index') '权限拒绝后离开了我的页'
  $after = Get-Storage 'mindflow_settings_v1'
  Assert-True ($null -ne $after) '设置对象丢失'
  Restore-Mock 'chooseMedia'
}

Test-Case '卸载重装近似：清空全部存储冷启动' {
  Reset-App
  Eval 'function(){ wx.clearStorageSync(); return true }' | Out-Null
  Reset-App
  Assert-True ((Get-Route) -eq 'pages/mobile/home/index') '冷启动后未回到首页'
  $drafts = Get-DraftCount
  Assert-True ($drafts -eq 0) ('清空存储后仍有草稿：' + $drafts)
  Navigate '/pages/mobile/mine/index'
  Wait-Until { (Get-Route) -eq 'pages/mobile/mine/index' } 6 '未进入我的页'
  Assert-True ((Get-Data 'quotaLeft') -eq 3) ('冷启动免费额度不是 3：' + (Get-Data 'quotaLeft'))
  Assert-True (-not [bool](Get-Data 'isMember')) '冷启动后不应是会员'
  Navigate '/pages/mobile/canvas/index?title=%E9%87%8D%E8%A3%85%E5%86%B7%E5%90%AF%E5%8A%A8'
  Wait-Until { (Get-Route) -eq 'pages/mobile/canvas/index' } 8 '冷启动后打不开画布'
  Start-Sleep -Milliseconds 600
  $branches = Get-Data 'branches'
  Assert-True ($branches.Count -ge 3) ('冷启动画布分支不足：' + $branches.Count)
}

Test-Case '极端输入与超长文本不崩溃' {
  Reset-App
  Eval 'function(){ wx.clearStorageSync(); return true }' | Out-Null
  Reset-App
  $evil = '<script>alert(1)</script>' + ('😀' * 5000)
  $promptLen = Eval 'function(t){ var p = getCurrentPages(); var page = p[p.length - 1]; page.onPromptInput({ detail: { value: t } }); return page.data.prompt.length }' @($evil)
  Assert-True ($promptLen -le 200) ('恶意超长提示词未截断：' + $promptLen)
  Tap '#outline-toggle'
  $tooLong = '# 超长' + "`n- " + ('字' * 21000)
  Eval 'function(t){ var p = getCurrentPages(); p[p.length - 1].buildFromText(t); return true }' @($tooLong) | Out-Null
  Start-Sleep -Milliseconds 600
  Assert-True ((Get-Route) -eq 'pages/mobile/home/index') '超限大纲未被拦截'
  $huge = '# ' + ('标' * 120) + "`n- " + ('点' * 500) + "`n- 😀<b>粗体</b>`n- `t "
  Eval 'function(t){ var p = getCurrentPages(); p[p.length - 1].buildFromText(t); return true }' @($huge) | Out-Null
  Wait-Until { (Get-Route) -eq 'pages/mobile/canvas/index' } 8 '极端输入未进入画布'
  Start-Sleep -Milliseconds 600
  $title = [string](Get-Data 'title')
  Assert-True ($title.Length -le 60) ('画布标题未截断：' + $title.Length)
  $branches = Get-Data 'branches'
  Assert-True ($branches.Count -ge 2) ('极端输入分支不足：' + $branches.Count)
  Assert-True ((([string]$branches[0].text).Length -le 200)) '分支文本未截断'
}

Test-Case '并发提交调查只发一次奖励' {
  Reset-App
  Eval 'function(){ wx.clearStorageSync(); return true }' | Out-Null
  Reset-App
  Navigate '/pages/mobile/survey/index'
  Wait-Until { (Get-Route) -eq 'pages/mobile/survey/index' } 6 '未进入调查页'
  Eval 'function(){ var p = getCurrentPages(); var page = p[p.length - 1]; page.setData({ answers: { scene: 0, feature: 0, like: 0, improve: 0, price: 0 }, answered: 5, canSubmit: true }); page.submit(); page.submit(); return true }' | Out-Null
  Wait-Until { [bool](Get-Data 'done') } 5 '并发提交后未完成'
  $bonus = Get-Storage 'mindflow_bonus_v1'
  Assert-True ($bonus.count -eq 3) ('并发提交奖励次数不对：' + $bonus.count)
  $survey = Get-Storage 'mindflow_survey_v1'
  Assert-True ($null -ne $survey.date) '调查记录未写入'
}

Test-Case '导出相册权限拒绝不崩溃' {
  Reset-App
  Navigate '/pages/mobile/canvas/index?title=%E5%AF%BC%E5%87%BA%E6%9D%83%E9%99%90'
  Wait-Until { (Get-Route) -eq 'pages/mobile/canvas/index' } 8 '未进入画布'
  Start-Sleep -Milliseconds 600
  Set-PageField 'exportOpen' $true
  Set-PageField 'exportResult' @{ tempFilePath = '/tmp/e2e-export.png'; thumbPath = '' }
  Invoke-Cli 'automation_wx_api' @('--action', 'mock', '--method', 'showShareImageMenu', '--function-declaration', 'function(o){if(o){if(o.fail){o.fail({errMsg:''showShareImageMenu:fail''});}}return{errMsg:''showShareImageMenu:fail''};}') | Out-Null
  Invoke-Cli 'automation_wx_api' @('--action', 'mock', '--method', 'getSetting', '--function-declaration', 'function(o){if(o){if(o.fail){o.fail({errMsg:''getSetting:fail''});}}return{errMsg:''getSetting:fail''};}') | Out-Null
  Invoke-Cli 'automation_wx_api' @('--action', 'mock', '--method', 'saveImageToPhotosAlbum', '--function-declaration', 'function(o){if(o){if(o.fail){o.fail({errMsg:''saveImageToPhotosAlbum:fail auth deny''});}}return{errMsg:''saveImageToPhotosAlbum:fail auth deny''};}') | Out-Null
  Invoke-Cli 'automation_wx_api' @('--action', 'mock', '--method', 'showModal', '--function-declaration', 'function(o){if(o){if(o.success){o.success({confirm:true,cancel:false});}}return{confirm:true,cancel:false};}') | Out-Null
  Invoke-Cli 'automation_wx_api' @('--action', 'mock', '--method', 'openSetting', '--function-declaration', 'function(o){if(o){if(o.success){o.success({authSetting:{}});}}return{authSetting:{}};}') | Out-Null
  try {
    Tap '#canvas-save-export'
    Start-Sleep -Milliseconds 900
    Assert-True ((Get-Route) -eq 'pages/mobile/canvas/index') '权限拒绝后离开了画布'
    $result = Get-Data 'exportResult'
    Assert-True ($null -ne $result) '权限拒绝后导出结果丢失'
  } finally {
    foreach ($method in @('showShareImageMenu', 'getSetting', 'saveImageToPhotosAlbum', 'showModal', 'openSetting')) {
      Restore-Mock $method
    }
  }
}

Test-Case 'AI 请求失败退款' {
  Reset-App
  Eval 'function(){ wx.clearStorageSync(); return true }' | Out-Null
  Set-Storage 'mindflow_glm_key' 'e2e-fake-key-12345678901234567890'
  Reset-App
  Navigate '/pages/mobile/canvas/index?title=AI%E5%A4%B1%E8%B4%A5%E9%80%80%E6%AC%BE'
  Wait-Until { (Get-Route) -eq 'pages/mobile/canvas/index' } 8 '未进入画布'
  Start-Sleep -Milliseconds 800
  $before = Get-Data 'quotaLeft'
  Assert-True ($before -eq 3) ('初始额度不对：' + $before)
  Invoke-Cli 'automation_wx_api' @('--action', 'mock', '--method', 'request', '--function-declaration', 'function(o){setTimeout(function(){if(o){if(o.fail){o.fail({errMsg:''request:fail timeout''});}}},900);return{errMsg:''request:fail timeout''};}') | Out-Null
  Tap '#canvas-ai'
  Start-Sleep -Milliseconds 500
  $during = Get-Data 'quotaLeft'
  Assert-True ($during -eq 2) ('AI 请求中应扣 1 次，实际剩余 ' + $during)
  Wait-Until {
    $q = Get-Data 'quotaLeft'
    return ($q -eq 3)
  } 12 'AI 失败后额度未退回'
  $busy = Get-Data 'aiBusy'
  Assert-True ($busy -eq $false) 'AI 失败后仍处于忙碌状态'
  Restore-Mock 'request'
}

Test-Case 'AI 重复点击只扣一次' {
  Reset-App
  Eval 'function(){ wx.clearStorageSync(); return true }' | Out-Null
  Set-Storage 'mindflow_glm_key' 'e2e-fake-key-12345678901234567890'
  Reset-App
  Navigate '/pages/mobile/canvas/index?title=AI%E9%98%B2%E9%87%8D'
  Wait-Until { (Get-Route) -eq 'pages/mobile/canvas/index' } 8 '未进入画布'
  Start-Sleep -Milliseconds 800
  Invoke-Cli 'automation_wx_api' @('--action', 'mock', '--method', 'request', '--function-declaration', 'function(o){setTimeout(function(){if(o){if(o.fail){o.fail({errMsg:''request:fail timeout''});}}},2500);return{errMsg:''request:fail timeout''};}') | Out-Null
  Tap '#canvas-ai'
  Tap '#canvas-ai'
  Start-Sleep -Milliseconds 300
  $quota = Get-Data 'quotaLeft'
  Assert-True ($quota -eq 2) ('重复点击后额度不对：' + $quota)
  $busy = Get-Data 'aiBusy'
  Assert-True ($busy -eq $true) '重复点击后应仍处于忙碌状态'
  Wait-Until {
    $q = Get-Data 'quotaLeft'
    return ($q -eq 3)
  } 12 '重复点击后未退款'
  Restore-Mock 'request'
}

Write-Host ''
Write-Host ("结果：PASS {0} / FAIL {1}" -f $script:Pass, $script:Fail)
if ($script:Fail -gt 0) {
  Write-Host '失败明细：'
  $script:Failures | ForEach-Object { Write-Host (' - ' + $_) }
  exit 1
}
exit 0

