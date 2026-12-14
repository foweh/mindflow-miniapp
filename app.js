App({
  globalData: {
    isPC: false,
    platform: '',
    windowWidth: 375,
    windowHeight: 667,
    statusBarHeight: 20
  },

  onLaunch() {
    Object.assign(this.globalData, this.detect())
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

    return {
      platform,
      isPC: ['windows', 'mac', 'ohos_pc'].indexOf(platform) > -1,
      windowWidth: win.windowWidth || 375,
      windowHeight: win.windowHeight || 667,
      statusBarHeight: win.statusBarHeight || 20
    }
  }
})