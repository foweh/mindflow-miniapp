const Reporter = require('./core/error-report')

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
    } catch (e) {}

    try {
      win = wx.getWindowInfo ? wx.getWindowInfo() : device
    } catch (e) {}

    const platform = device.platform || ''
    const width = win.windowWidth || 375
    const isPC = ['windows', 'mac', 'ohos_pc'].indexOf(platform) > -1
    const isTablet = !isPC && width >= 700
    const deviceMode = isPC ? 'pc' : (isTablet ? 'tablet' : 'mobile')
    const deviceLabel = deviceMode === 'pc' ? '电脑' : (deviceMode === 'tablet' ? '平板' : '手机')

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