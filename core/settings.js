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
    stored = {}
  }
  return Object.assign({}, DEFAULTS, stored)
}

function saveSettings(patch) {
  const next = Object.assign({}, getSettings(), patch)
  try {
    wx.setStorageSync(SETTINGS_KEY, next)
    return true
  } catch (err) {
    return false
  }
}

function vibrate() {
  const settings = getSettings()
  if (!settings.haptic) return
  try {
    wx.vibrateShort({ type: 'light' })
  } catch (err) {}
}

module.exports = {
  SETTINGS_KEY,
  DEFAULTS,
  getSettings,
  saveSettings,
  vibrate
}
