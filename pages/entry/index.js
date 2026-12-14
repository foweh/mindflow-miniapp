const app = getApp()

Page({
  onLoad() {
    const info = app.globalData && app.globalData.platform !== undefined
      ? app.globalData
      : app.detect()

    setTimeout(() => {
      wx.reLaunch({
        url: info.isPC
          ? '/pages/pc/home/index'
          : '/pages/mobile/home/index'
      })
    }, 260)
  }
})