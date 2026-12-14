Component({
  properties: {
    active: {
      type: String,
      value: 'home'
    }
  },

  data: {
    tabs: [
      { key: 'home', label: '首页', icon: '⌂', url: '/pages/mobile/home/index' },
      { key: 'history', label: '我的导图', icon: '◷', url: '/pages/mobile/history/index' },
      { key: 'templates', label: '模板', icon: '▦', url: '/pages/mobile/templates/index' },
      { key: 'mine', label: '我的', icon: '☺', url: '/pages/mobile/mine/index' }
    ]
  },

  methods: {
    switchTab(e) {
      const key = e.currentTarget.dataset.key
      if (key === this.properties.active) return
      const tab = this.data.tabs.filter((item) => item.key === key)[0]
      if (!tab) return
      wx.redirectTo({
        url: tab.url,
        fail: () => wx.showToast({ title: '切换失败，请重试', icon: 'none' })
      })
    }
  }
})
