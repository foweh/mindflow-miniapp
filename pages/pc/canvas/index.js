const app = getApp()
const { outline } = require('../../../core/mock')

const START_BRANCHES = [
  { id: 'b1', text: '高等数学', x: 18, y: 25, tone: '#EE7B5C' },
  { id: 'b2', text: '线性代数', x: 82, y: 25, tone: '#7B9FE0' },
  { id: 'b3', text: '概率论', x: 18, y: 75, tone: '#7BAE7F' },
  { id: 'b4', text: '真题训练', x: 82, y: 75, tone: '#C58BE0' }
]

Page({
  data: {
    title: '考研数学冲刺计划',
    editingTitle: false,
    branches: START_BRANCHES,
    outline,
    activeId: 'b1',
    activeText: '高等数学',
    editingNodeId: '',
    scale: 1,
    zoomText: '100%',
    aiBusy: false,
    activeStyle: 'logic',
    styles: [
      { key: 'logic', name: '逻辑图', color: '#EE7B5C' },
      { key: 'tree', name: '树状图', color: '#7BAE7F' },
      { key: 'org', name: '组织架构', color: '#7B9FE0' },
      { key: 'flow', name: '流程图', color: '#C58BE0' }
    ]
  },

  onLoad(options) {
    this.lastTap = { id: '', time: 0 }
    const title = options.title ? decodeURIComponent(options.title) : '考研数学冲刺计划'
    this.setData({ title, isPC: app.globalData.isPC })
  },

  back() {
    wx.reLaunch({ url: '/pages/pc/home/index' })
  },

  noop() {},

  startRenameTitle() {
    this.setData({ editingTitle: true })
  },

  commitTitle(e) {
    const value = (e.detail.value || '').trim()
    this.setData({
      title: value || this.data.title,
      editingTitle: false
    })
  },

  selectBranch(e) {
    const id = e.currentTarget.dataset.id
    const now = Date.now()
    const branch = this.data.branches.filter((item) => item.id === id)[0]

    if (this.lastTap.id === id && now - this.lastTap.time < 320) {
      this.setData({
        editingNodeId: id,
        activeId: id,
        activeText: branch ? branch.text : this.data.activeText
      })
    } else {
      this.setData({
        activeId: id,
        activeText: branch ? branch.text : this.data.activeText,
        editingNodeId: ''
      })
    }

    this.lastTap = { id, time: now }
  },

  commitNode(e) {
    const id = e.currentTarget.dataset.id
    const value = (e.detail.value || '').trim()
    let nextText = ''
    const branches = this.data.branches.map((item) => {
      if (item.id !== id) return item
      nextText = value || item.text
      return Object.assign({}, item, { text: nextText })
    })
    this.setData({
      branches,
      activeText: nextText || this.data.activeText,
      editingNodeId: ''
    })
  },

  selectOutline(e) {
    const id = e.currentTarget.dataset.id
    if (id === 'root') {
      this.setData({ activeId: 'root', activeText: this.data.title })
      return
    }
    const branch = this.data.branches.filter((item) => item.id === id)[0]
    if (branch) {
      this.setData({ activeId: id, activeText: branch.text })
    }
  },

  pickStyle(e) {
    this.setData({ activeStyle: e.currentTarget.dataset.key })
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
      y: slot.y,
      tone: '#E0A458'
    }
    this.setData({
      branches: this.data.branches.concat(node),
      activeId: node.id,
      activeText: node.text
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
        y: 88,
        tone: '#EE7B5C'
      }
      this.setData({
        branches: this.data.branches.concat(node),
        activeId: node.id,
        activeText: node.text,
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

  share() {
    wx.showToast({ title: '分享面板下一步接入', icon: 'none' })
  }
})