const app = getApp()

Page({
  onLoad() {
    const info = app.globalData && app.globalData.platform !== undefined
      ? app.globalData
      : app.detect()

    setTimeout(() => {
      const isWide = info.deviceMode === 'pc' || info.deviceMode === 'tablet'
      const suffix = info.deviceMode === 'tablet' ? '?mode=tablet' : ''
      wx.reLaunch({
        url: isWide
          ? '/pages/pc/home/index' + suffix
          : '/pages/mobile/home/index'
      })
    }, 260)
  }
})