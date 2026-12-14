/**
 * error-report.js —— 异常现场采集、自动上报与用户补充
 *
 * 目标：出事时留下“能复现”的现场，而不是只有一句报错。
 * - 自动记录最近 40 个操作（页面、点击、AI、支付、导出）；
 * - 记录出错页面的路由、参数与页面数据快照；
 * - 记录机型、系统、基础库、小程序版本；
 * - 配置 reportApi 时自动 POST，未配置时保存在本机；
 * - 弹窗让用户补充“刚才做了什么”，填写后当日免费次数 +3。
 */

const Ent = require('./entitlement')

const REPORT_KEY = 'mindflow_error_reports_v1'
const CRUMB_KEY = 'mindflow_breadcrumbs_v1'
const API_KEY = 'mindflow_report_api'
const MAX_REPORTS = 20
const MAX_CRUMBS = 40
const PROMPT_GAP = 60 * 1000
const SENSITIVE = /key|token|secret|password|paysign|signature|session/i

let lastPromptKey = ''
let lastPromptAt = 0
let capturing = false

function now() {
  return Date.now()
}

function read(key, fallback) {
  try {
    const value = wx.getStorageSync(key)
    return value || fallback
  } catch {
    // 本机缓存不可读时返回调用方给的默认值。
    return fallback
  }
}

function write(key, value) {
  try {
    wx.setStorageSync(key, value)
    return true
  } catch {
    // 存储失败不能影响主流程，异常记录退化为内存态。
    return false
  }
}

function getApi() {
  try {
    const stored = String(wx.getStorageSync(API_KEY) || '').trim()
    if (stored) return stored.replace(/\/$/, '')
  } catch (err) {
    // 本机未配置上报地址，继续尝试全局配置。
  }
  try {
    const app = getApp()
    return String((app && app.globalData && app.globalData.reportApi) || '').replace(/\/$/, '')
  } catch {
    // App 尚未初始化时没有全局配置，按未配置处理。
    return ''
  }
}

function safe(value, depth, seen) {
  const level = depth == null ? 0 : depth
  if (value == null) return value
  if (typeof value === 'string') return value.length > 300 ? value.slice(0, 300) + '…' : value
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (typeof value === 'function') return '[function]'
  if (level > 3) return '[max-depth]'
  if (Array.isArray(value)) {
    return value.slice(0, 30).map((item) => safe(item, level + 1, seen))
  }
  if (typeof value === 'object') {
    const chain = seen || []
    if (chain.indexOf(value) > -1) return '[circular]'
    const nextSeen = chain.concat(value)
    const out = {}
    Object.keys(value).slice(0, 40).forEach((key) => {
      out[key] = SENSITIVE.test(key) ? '[redacted]' : safe(value[key], level + 1, nextSeen)
    })
    return out
  }
  return String(value)
}

function track(action, detail) {
  const item = {
    at: now(),
    action: String(action || '').slice(0, 80),
    detail: safe(detail)
  }
  const stored = read(CRUMB_KEY, [])
  const list = (Array.isArray(stored) ? stored : []).concat(item).slice(-MAX_CRUMBS)
  write(CRUMB_KEY, list)
  return list
}

function page(route, query) {
  return track('page:' + route, { query: safe(query || {}) })
}

function currentPage() {
  try {
    const pages = getCurrentPages()
    const page = pages[pages.length - 1]
    if (!page) return null
    return {
      route: page.route || '',
      options: safe(page.options || {}),
      data: safe(page.data || {})
    }
  } catch {
    // 页面栈在启动早期或页面卸载后可能不可用。
    return null
  }
}

function deviceInfo() {
  const out = {}
  try {
    out.device = wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync()
  } catch (err) {
    // 旧基础库取不到设备信息时留空，报告里会显示为缺省。
  }
  try {
    out.window = wx.getWindowInfo ? wx.getWindowInfo() : {}
  } catch (err) {
    // 窗口信息不可用不阻塞异常上报。
  }
  try {
    out.app = wx.getAppBaseInfo ? wx.getAppBaseInfo() : {}
  } catch (err) {
    // 基础库过低时没有 getAppBaseInfo，保持空对象。
  }
  try {
    const account = wx.getAccountInfoSync ? wx.getAccountInfoSync() : null
    out.version = account && account.miniProgram ? account.miniProgram.version : ''
  } catch (err) {
    // 未登录或隐私模式下拿不到版本号，不影响现场采集。
  }
  return safe(out)
}

function messageOf(error) {
  if (!error) return 'UnknownError'
  if (typeof error === 'string') return error
  if (error.message) return String(error.message)
  if (error.errMsg) return String(error.errMsg)
  if (error.reason && error.reason.message) return String(error.reason.message)
  try {
    return JSON.stringify(error).slice(0, 500)
  } catch (err) {
    return String(error)
  }
}

function stackOf(error) {
  if (!error) return ''
  const stack = error.stack || (error.reason && error.reason.stack) || ''
  return String(stack).slice(0, 4000)
}

function build(error, source) {
  return {
    id: 'e' + now().toString(36) + Math.random().toString(36).slice(2, 6),
    at: now(),
    time: new Date().toLocaleString('zh-CN'),
    source: source || 'unknown',
    message: messageOf(error),
    stack: stackOf(error),
    page: currentPage(),
    breadcrumbs: read(CRUMB_KEY, []),
    device: deviceInfo(),
    userNote: '',
    sent: false
  }
}

function save(report) {
  const stored = read(REPORT_KEY, [])
  const list = [report].concat(Array.isArray(stored) ? stored : []).slice(0, MAX_REPORTS)
  write(REPORT_KEY, list)
  return list
}

function update(report) {
  const stored = read(REPORT_KEY, [])
  const list = (Array.isArray(stored) ? stored : []).map((item) => item.id === report.id ? report : item)
  write(REPORT_KEY, list)
  return list
}

function send(report) {
  const api = getApi()
  if (!api) return Promise.resolve(false)
  return new Promise((resolve) => {
    wx.request({
      url: api + '/report/error',
      method: 'POST',
      timeout: 10000,
      header: { 'Content-Type': 'application/json' },
      data: report,
      success: (res) => resolve(res.statusCode >= 200 && res.statusCode < 300),
      fail: () => resolve(false)
    })
  })
}

function ask(report) {
  const route = report.page ? report.page.route : ''
  const key = route + '|' + report.message
  if (lastPromptKey === key && now() - lastPromptAt < PROMPT_GAP) return
  lastPromptKey = key
  lastPromptAt = now()

  try {
    wx.showModal({
      title: '刚才的操作出错了',
      content: '现场已自动记录。请描述你刚才点了什么、输入了什么，提交后今日免费次数 +3。',
      editable: true,
      placeholderText: '例如：在画布点「AI 扩写」后出现…',
      confirmText: '提交并 +3 次',
      cancelText: '暂不填写',
      success: (res) => {
        if (res.confirm) {
          report.userNote = String(res.content || '').trim().slice(0, 500)
          if (report.userNote) {
            const bonus = Ent.addBonus('error', 3)
            update(report)
            send(report)
            wx.showToast({
              title: bonus.ok ? '已记录，今日 +3 次' : '已记录，感谢反馈',
              icon: 'none'
            })
            return
          }
        }
        update(report)
        send(report)
        wx.showToast({ title: '已记录，感谢反馈', icon: 'none' })
      }
    })
  } catch (err) {
    // 弹窗被系统禁用时仍保留已保存的报告。
    update(report)
  }
}

function capture(error, source) {
  if (capturing) return null
  capturing = true
  let report = null
  try {
    report = build(error, source)
    save(report)
    send(report)
  } catch {
    // 采集本身失败时不能递归上报，返回 null 让调用方继续。
    return null
  } finally {
    capturing = false
  }
  setTimeout(() => ask(report), 300)
  return report
}

function init() {
  track('app:launch', {})
}

function list() {
  const stored = read(REPORT_KEY, [])
  return Array.isArray(stored) ? stored : []
}

function count() {
  return list().length
}

function clear() {
  try {
    wx.removeStorageSync(REPORT_KEY)
    return true
  } catch {
    // 存储不可用或键不存在，按清空失败返回。
    return false
  }
}

function stringify(report) {
  try {
    return JSON.stringify(report, null, 2)
  } catch (err) {
    // 循环引用等无法序列化时退回 String，至少保留可读信息。
    return String(report)
  }
}

function setApi(url) {
  try {
    wx.setStorageSync(API_KEY, String(url || '').trim())
    return true
  } catch {
    // 配置写入失败由调用方提示，不静默改全局状态。
    return false
  }
}

module.exports = {
  REPORT_KEY,
  CRUMB_KEY,
  API_KEY,
  track,
  page,
  capture,
  init,
  list,
  count,
  clear,
  stringify,
  setApi,
  getApi,
  build,
  safe
}