const SETTINGS_KEY = 'mindflow_settings_v1'

const DEFAULTS = {
  theme: 'system',
  haptic: true,
  nickname: '',
  avatar: ''
  // 会员与额度在 core/entitlement.js，不再写进设置，避免两个真源。
}

function getSettings() {
  let stored = {}
  try {
    stored = wx.getStorageSync(SETTINGS_KEY) || {}
  } catch (err) {
    // 本机缓存不可读时回退默认设置，不阻塞启动。
    stored = {}
  }
  return Object.assign({}, DEFAULTS, stored)
}

function saveSettings(patch) {
  const next = Object.assign({}, getSettings(), patch)
  try {
    wx.setStorageSync(SETTINGS_KEY, next)
    return true
  } catch {
    // 配额满或存储不可用时由调用方提示保存失败。
    return false
  }
}

function vibrate() {
  const settings = getSettings()
  if (!settings.haptic) return
  try {
    wx.vibrateShort({ type: 'light' })
  } catch {
    // 部分机型不支持短震动，静默跳过。
  }
}

module.exports = {
  SETTINGS_KEY,
  DEFAULTS,
  getSettings,
  saveSettings,
  vibrate
}
