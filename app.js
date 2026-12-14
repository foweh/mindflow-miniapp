const Reporter = require('./core/error-report')

function resolveDeviceMode(isPC, isTablet) {
  if (isPC) return 'pc'
  if (isTablet) return 'tablet'
  return 'mobile'
}

function deviceLabelOf(mode) {
  if (mode === 'pc') return '电脑'
  if (mode === 'tablet') return '平板'
  return '手机'
}

App({
  globalData: {
    isPC: false,
    isTablet: false,
    deviceMode: 'mobile',
    deviceLabel: '手机',
    platform: '',
    windowWidth: 375,
    windowHeight: 667,
    statusBarHeight: 20,
    payApi: '',
    reportApi: ''
  },

  onLaunch() {
    Object.assign(this.globalData, this.detect())
    Reporter.init()
  },

  onShow() {
    Reporter.track('app:show', {})
  },

  onHide() {
    Reporter.track('app:hide', {})
  },

  onError(error) {
    Reporter.capture(error, 'onError')
  },

  onUnhandledRejection(res) {
    Reporter.capture((res && (res.reason || res)) || 'UnhandledRejection', 'onUnhandledRejection')
  },

  detect() {
    let device = {}
    let win = {}

    try {
      device = wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync()
    } catch (e) {
      // 旧基础库或隐私模式下取不到设备信息，保留空对象走默认值。
    }

    try {
      win = wx.getWindowInfo ? wx.getWindowInfo() : device
    } catch (e) {
      // 窗口信息不可用时退回设备信息，再退回 375×667 默认值。
    }

    const platform = device.platform || ''
    const width = win.windowWidth || 375
    const isPC = ['windows', 'mac', 'ohos_pc'].indexOf(platform) > -1
    const isTablet = !isPC && width >= 700
    const deviceMode = resolveDeviceMode(isPC, isTablet)
    const deviceLabel = deviceLabelOf(deviceMode)

    return {
      platform,
      isPC,
      isTablet,
      deviceMode,
      deviceLabel,
      windowWidth: width,
      windowHeight: win.windowHeight || 667,
      statusBarHeight: win.statusBarHeight || 20
    }
  }
})