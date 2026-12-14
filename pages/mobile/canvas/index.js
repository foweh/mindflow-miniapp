const app = getApp()

const START_BRANCHES = [
  { id: 'b1', text: '高等数学', x: 20, y: 25 },
  { id: 'b2', text: '线性代数', x: 80, y: 25 },
  { id: 'b3', text: '概率论', x: 22, y: 75 },
  { id: 'b4', text: '真题训练', x: 78, y: 75 }
]

Page({
  data: {
    statusBarHeight: 20,
    title: '考研数学冲刺计划',
    editing: false,
    editingNodeId: '',
    branches: START_BRANCHES,
    activeId: 'b1',
    scale: 1,
    zoomText: '100%',
    aiBusy: false
  },

  onLoad(options) {
    this.lastTap = { id: '', time: 0 }
    this.setData({
      statusBarHeight: app.globalData.statusBarHeight || 20,
      title: options.title ? decodeURIComponent(options.title) : '考研数学冲刺计划'
    })
  },

  back() {
    wx.reLaunch({ url: '/pages/mobile/home/index' })
  },

  noop() {},

  selectRoot() {
    this.setData({ activeId: 'root' })
  },

  startRename() {
    this.setData({ editing: true })
  },

  commitTitle(e) {
    const value = (e.detail.value || '').trim()
    this.setData({
      title: value || this.data.title,
      editing: false
    })
  },

  selectBranch(e) {
    const id = e.currentTarget.dataset.id
    const now = Date.now()

    if (this.lastTap.id === id && now - this.lastTap.time < 320) {
      this.setData({ editingNodeId: id, activeId: id })
    } else {
      this.setData({ activeId: id, editingNodeId: '' })
    }

    this.lastTap = { id, time: now }
  },

  commitNode(e) {
    const id = e.currentTarget.dataset.id
    const value = (e.detail.value || '').trim()
    const branches = this.data.branches.map((item) => {
      if (item.id !== id) return item
      return Object.assign({}, item, { text: value || item.text })
    })
    this.setData({ branches, editingNodeId: '' })
  },

  addNode() {
    const index = this.data.branches.length + 1
    const slots = [
      { x: 50, y: 14 },
      { x: 50, y: 86 },
      { x: 14, y: 50 },
      { x: 86, y: 50 }
    ]
    const slot = slots[(index - 1) % slots.length]
    const node = {
      id: 'b' + index,
      text: '新节点 ' + index,
      x: slot.x,
      y: slot.y
    }
    this.setData({
      branches: this.data.branches.concat(node),
      activeId: node.id
    })
    wx.showToast({ title: '已添加节点', icon: 'none' })
  },

  aiExpand() {
    if (this.data.aiBusy) return

    this.setData({ aiBusy: true })
    wx.showToast({ title: 'AI 正在扩写…', icon: 'none' })

    setTimeout(() => {
      const index = this.data.branches.length + 1
      const node = {
        id: 'ai' + index,
        text: 'AI 补充要点',
        x: 50,
        y: 88
      }
      this.setData({
        branches: this.data.branches.concat(node),
        activeId: node.id,
        aiBusy: false
      })
      wx.showToast({ title: '已扩写 1 个节点', icon: 'none' })
    }, 1400)
  },

  zoomIn() {
    const scale = Math.min(1.35, Number((this.data.scale + 0.1).toFixed(2)))
    this.setData({ scale, zoomText: Math.round(scale * 100) + '%' })
  },

  zoomOut() {
    const scale = Math.max(0.7, Number((this.data.scale - 0.1).toFixed(2)))
    this.setData({ scale, zoomText: Math.round(scale * 100) + '%' })
  },

  stylePanel() {
    wx.showToast({ title: '样式面板下一步接入', icon: 'none' })
  },

  share() {
    wx.showToast({ title: '分享面板下一步接入', icon: 'none' })
  }
})