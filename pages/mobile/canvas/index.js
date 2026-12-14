const app = getApp()
const AI = require('../../../core/ai')
const Export = require('../../../core/export-image')
const { THEME_LIST, DEFAULT_THEME_KEY } = require('../../../core/share-themes')
const { findTemplate, buildSeed } = require('../../../core/templates')
const Ent = require('../../../core/entitlement')
const Reporter = require('../../../core/error-report')

const DRAFT_PREFIX = 'mindflow_mobile_draft_v1_'
const TONES = ['#EE7B5C', '#7BAE7F', '#7B9FE0', '#C58BE0', '#E0A458', '#E07B9A']
const EXPORT_HINT_DELAY = 1500

const START_BRANCHES = [
  { id: 'b1', text: '高等数学', x: 20, y: 25, tone: '#EE7B5C', shape: 'card', size: 12, bold: false },
  { id: 'b2', text: '线性代数', x: 80, y: 25, tone: '#7B9FE0', shape: 'card', size: 12, bold: false },
  { id: 'b3', text: '概率论', x: 22, y: 75, tone: '#7BAE7F', shape: 'card', size: 12, bold: false },
  { id: 'b4', text: '真题训练', x: 78, y: 75, tone: '#C58BE0', shape: 'card', size: 12, bold: false }
]

Page({
  data: {
    statusBarHeight: 20,
    title: '考研数学冲刺计划',
    rootText: '考研数学',
    editing: false,
    editingNodeId: '',
    branches: START_BRANCHES,
    activeId: 'b1',
    scale: 1,
    zoomText: '100%',
    aiBusy: false,
    aiReady: false,
    palette: TONES,
    rootTone: '#EE7B5C',
    rootSize: 15,
    rootBold: true,
    activeTone: '#EE7B5C',
    activeShape: 'card',
    activeSize: 12,
    activeBold: false,
    styleOpen: false,
    shareOpen: false,
    exportOpen: false,
    exportBusy: false,
    exportStatus: '',
    exportError: '',
    exportTheme: DEFAULT_THEME_KEY,
    exportThemes: THEME_LIST,
    exportPreviewPath: '',
    exportResult: null,
    isMember: false,
    quotaLeft: 3,
    quotaLimit: 3,
    collabCode: 'MF-8K2Q'
  },

  onLoad(options) {
    Reporter.page('mobile/canvas', options)
    this.lastTap = { id: '', time: 0 }
    const title = options.title ? decodeURIComponent(options.title) : '考研数学冲刺计划'
    const rootText = title.length > 10 ? title.slice(0, 10) + '…' : title
    this._seedPrompt = options.prompt ? decodeURIComponent(options.prompt) : ''
    const room = options.room ? decodeURIComponent(options.room) : 'MF-8K2Q'
    const seed = options.tpl ? buildSeed(findTemplate(decodeURIComponent(options.tpl))) : null
    this._draftKey = DRAFT_PREFIX + title.replace(/\s+/g, '_')
    this.setData({
      statusBarHeight: app.globalData.statusBarHeight || 20,
      title,
      rootText,
      collabCode: room,
      aiReady: AI.hasKey()
    }, () => {
      this.syncActiveStyle(this.data.activeId)
      if (seed) {
        this.setData({ branches: seed.branches, rootText: seed.rootText })
      } else if (this._seedPrompt) {
        this.aiGenerateMap(this._seedPrompt)
      } else {
        this.restoreDraft()
      }
    })
  },

  onShow() {
    this.refreshPlan()
  },

  onHide() {
    this.flushDraft()
  },

  onUnload() {
    if (this._exportHintTimer) clearTimeout(this._exportHintTimer)
    this.flushDraft()
  },

  restoreDraft() {
    if (!this._draftKey) return
    try {
      const draft = wx.getStorageSync(this._draftKey)
      if (draft && draft.snapshot && Array.isArray(draft.snapshot.branches)) {
        this.setData({
          title: draft.snapshot.title || this.data.title,
          rootText: draft.snapshot.rootText || this.data.rootText,
          branches: draft.snapshot.branches
        })
      }
    } catch (err) {}
  },

  flushDraft() {
    if (!this._draftKey) return
    try {
      wx.setStorageSync(this._draftKey, {
        snapshot: {
          title: this.data.title,
          rootText: this.data.rootText,
          branches: this.data.branches
        },
        savedAt: Date.now()
      })
    } catch (err) {}
  },

  back() {
    wx.reLaunch({
      url: '/pages/mobile/home/index',
      fail: () => wx.showToast({ title: '返回失败，请重试', icon: 'none' })
    })
  },

  noop() {},

  selectRoot() {
    this.setData({ activeId: 'root' })
    this.syncActiveStyle('root')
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
    this.syncActiveStyle(id)
  },

  syncActiveStyle(id) {
    if (!id || id === 'root') {
      this.setData({
        activeTone: this.data.rootTone,
        activeShape: 'card',
        activeSize: this.data.rootSize,
        activeBold: this.data.rootBold
      })
      return
    }
    const node = this.data.branches.filter((item) => item.id === id)[0]
    if (!node) return
    this.setData({
      activeTone: node.tone || TONES[0],
      activeShape: node.shape || 'card',
      activeSize: node.size || 12,
      activeBold: !!node.bold
    })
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
      y: slot.y,
      tone: TONES[(index - 1) % TONES.length],
      shape: 'card',
      size: 12,
      bold: false
    }
    this.setData({
      branches: this.data.branches.concat(node),
      activeId: node.id
    })
    this.syncActiveStyle(node.id)
    wx.showToast({ title: '已添加节点', icon: 'none' })
  },

  refreshPlan() {
    const quota = Ent.getQuota()
    this.setData({
      isMember: Ent.isMember(),
      quotaLeft: quota.remaining,
      quotaLimit: quota.limit
    })
  },

  ensureQuota() {
    const result = Ent.consume()
    if (result.ok) {
      this.setData({ quotaLeft: result.quota.remaining })
      return true
    }
    const paywall = Ent.getPaywallContent()
    wx.showModal({
      title: paywall.title,
      content: paywall.content,
      showCancel: paywall.showCancel,
      confirmText: paywall.confirmText,
      cancelText: paywall.cancelText,
      success: (res) => {
        if (res.confirm) {
          if (paywall.action === 'survey') this.openSurvey()
          else if (paywall.action === 'member') this.openMember()
        } else if (res.cancel && paywall.action === 'survey') {
          this.openMember()
        }
      }
    })
    this.refreshPlan()
    return false
  },

  openMember() {
    wx.navigateTo({
      url: '/pages/mobile/member/index',
      fail: () => wx.showToast({ title: '打开会员中心失败，请重试', icon: 'none' })
    })
  },

  openSurvey() {
    wx.navigateTo({
      url: '/pages/mobile/survey/index',
      fail: () => wx.showToast({ title: '打开调查失败，请重试', icon: 'none' })
    })
  },

  aiExpand() {
    if (this.data.aiBusy) return
    const active = this.data.branches.filter((item) => item.id === this.data.activeId)[0] ||
      this.data.branches[0]
    if (!active) return
    Reporter.track('ai:expand', { branch: active.text, branchId: active.id })
    if (!this.ensureQuota()) return

    this.setData({ aiBusy: true, aiReady: AI.hasKey() })
    wx.showToast({ title: 'AI 正在扩写…', icon: 'none' })

    AI.expandBranch({
      title: this.data.title,
      root: this.data.rootText,
      branch: active.text,
      subs: []
    }).then((subs) => {
      const slots = [
        { x: 50, y: 14 },
        { x: 50, y: 86 },
        { x: 14, y: 50 },
        { x: 86, y: 50 },
        { x: 30, y: 90 },
        { x: 70, y: 90 }
      ]
      let index = this.data.branches.length
      const nodes = subs.map((text) => {
        const slot = slots[index % slots.length]
        index += 1
        return {
          id: 'ai' + Date.now().toString(36) + index,
          text,
          x: slot.x,
          y: slot.y,
          tone: TONES[index % TONES.length],
          shape: 'card',
          size: 12,
          bold: false
        }
      })
      this.setData({
        branches: this.data.branches.concat(nodes),
        activeId: nodes.length ? nodes[0].id : this.data.activeId,
        aiBusy: false,
        aiReady: true
      })
      wx.showToast({ title: 'AI 已补充 ' + nodes.length + ' 个节点', icon: 'none' })
    }).catch((err) => {
      Ent.refund()
      this.refreshPlan()
      this.setData({ aiBusy: false, aiReady: AI.hasKey() })
      const message = err && err.code === 'NO_KEY' ? '请先连接 AI Key' :
        (err && err.statusCode === 429 ? 'AI 排队中，请稍后重试' : 'AI 暂不可用')
      wx.showToast({ title: message, icon: 'none' })
    })
  },

  aiGenerateMap(prompt) {
    if (this.data.aiBusy) return
    const topic = String(prompt || this.data.title || '').trim()
    if (!topic) return
    Reporter.track('ai:generate', { topic })
    if (!this.ensureQuota()) return
    this.setData({ aiBusy: true, aiReady: AI.hasKey() })
    AI.generateMap({ title: topic }).then((result) => {
      const slots = [
        { x: 22, y: 24 },
        { x: 78, y: 24 },
        { x: 22, y: 76 },
        { x: 78, y: 76 }
      ]
      const branches = result.branches.slice(0, 4).map((item, index) => ({
        id: 'ai' + Date.now().toString(36) + index,
        text: item.text,
        x: slots[index].x,
        y: slots[index].y,
        tone: TONES[index % TONES.length],
        shape: 'card',
        size: 12,
        bold: false
      }))
      this.setData({
        branches,
        rootText: topic.length > 12 ? topic.slice(0, 12) : topic,
        title: topic,
        activeId: branches.length ? branches[0].id : '',
        aiBusy: false,
        aiReady: true
      })
      wx.showToast({ title: 'AI 已生成导图', icon: 'none' })
    }).catch((err) => {
      Ent.refund()
      this.refreshPlan()
      this.setData({ aiBusy: false, aiReady: AI.hasKey() })
      const message = err && err.code === 'NO_KEY' ? '请先连接 AI Key' : 'AI 生成失败，保留示例'
      wx.showToast({ title: message, icon: 'none' })
    })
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
    this.syncActiveStyle(this.data.activeId)
    this.setData({ styleOpen: true })
  },

  closeStyle() {
    this.setData({ styleOpen: false })
  },

  setTone(e) {
    const tone = e.currentTarget.dataset.tone
    if (!tone) return
    if (this.data.activeId === 'root') {
      this.setData({ rootTone: tone, activeTone: tone })
      return
    }
    const branches = this.data.branches.map((item) => {
      if (item.id !== this.data.activeId) return item
      return Object.assign({}, item, { tone })
    })
    this.setData({ branches, activeTone: tone })
  },

  setShape(e) {
    const shape = e.currentTarget.dataset.shape
    if (!shape || this.data.activeId === 'root') return
    const branches = this.data.branches.map((item) => {
      if (item.id !== this.data.activeId) return item
      return Object.assign({}, item, { shape })
    })
    this.setData({ branches, activeShape: shape })
  },

  fontPlus() {
    this.changeFont(1)
  },

  fontMinus() {
    this.changeFont(-1)
  },

  changeFont(delta) {
    const size = Math.max(10, Math.min(20, Number(this.data.activeSize) + delta))
    if (this.data.activeId === 'root') {
      this.setData({ rootSize: size, activeSize: size })
      return
    }
    const branches = this.data.branches.map((item) => {
      if (item.id !== this.data.activeId) return item
      return Object.assign({}, item, { size })
    })
    this.setData({ branches, activeSize: size })
  },

  toggleBold() {
    if (this.data.activeId === 'root') {
      const next = !this.data.rootBold
      this.setData({ rootBold: next, activeBold: next })
      return
    }
    const branches = this.data.branches.map((item) => {
      if (item.id !== this.data.activeId) return item
      return Object.assign({}, item, { bold: !item.bold })
    })
    const current = branches.filter((item) => item.id === this.data.activeId)[0]
    this.setData({ branches, activeBold: current ? !!current.bold : false })
  },

  deleteActive() {
    if (this.data.activeId === 'root') {
      wx.showToast({ title: '中心主题不可删除', icon: 'none' })
      return
    }
    const branches = this.data.branches.filter((item) => item.id !== this.data.activeId)
    const next = branches[0] ? branches[0].id : 'root'
    this.setData({ branches, activeId: next, styleOpen: false })
    this.syncActiveStyle(next)
    wx.showToast({ title: '已删除节点', icon: 'none' })
  },

  openShare() {
    this.setData({ shareOpen: true })
  },

  closeShare() {
    this.setData({ shareOpen: false })
  },

  copyInvite() {
    const text = '【MindFlow 协作邀请】\n导图：' + this.data.title + '\n房间号：' + this.data.collabCode + '\n在电脑端 MindFlow 输入房间号，即可一起编辑这张导图。'
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '邀请已复制', icon: 'none' }),
      fail: () => wx.showToast({ title: '复制失败', icon: 'none' })
    })
  },

  copyMarkdown() {
    const lines = ['# ' + this.data.title, '', '- ' + this.data.rootText]
    this.data.branches.forEach((item) => lines.push('  - ' + item.text))
    wx.setClipboardData({
      data: lines.join('\n'),
      success: () => wx.showToast({ title: 'Markdown 已复制', icon: 'none' }),
      fail: () => wx.showToast({ title: '复制失败', icon: 'none' })
    })
  },

  buildExportModel() {
    return {
      title: this.data.title,
      rootText: this.data.rootText,
      branches: this.data.branches.map((item) => ({
        id: item.id,
        text: item.text,
        subs: (item.subs || []).slice()
      }))
    }
  },

  openExport() {
    Reporter.track('export:open', { theme: this.data.exportTheme })
    this.setData({ shareOpen: false, exportOpen: true, exportError: '' })
    this.prepareExport(this.data.exportTheme)
  },

  closeExport() {
    if (this._exportHintTimer) clearTimeout(this._exportHintTimer)
    this.setData({ exportOpen: false, exportBusy: false, exportStatus: '' })
  },

  selectExportTheme(e) {
    const themeKey = e.currentTarget.dataset.key
    if (!themeKey || themeKey === this.data.exportTheme) return
    this.setData({ exportTheme: themeKey })
    this.prepareExport(themeKey)
  },

  prepareExport(themeKey) {
    if (this.data.exportBusy) return
    this.setData({ exportBusy: true, exportStatus: '正在生成高清图…', exportError: '' })
    this._exportHintTimer = setTimeout(() => {
      this.setData({ exportStatus: '正在生成高清图，请稍候…' })
    }, EXPORT_HINT_DELAY)

    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    Export.exportShareImage({
      model: this.buildExportModel(),
      themeKey,
      device: 'mobile',
      viewportWidth: info.windowWidth,
      dpr: info.pixelRatio || 2,
      showWatermark: !this.data.isMember
    }).then((result) => {
      if (this._exportHintTimer) clearTimeout(this._exportHintTimer)
      this.setData({
        exportBusy: false,
        exportStatus: '已生成',
        exportPreviewPath: result.tempFilePath,
        exportResult: result
      })
    }).catch(() => {
      if (this._exportHintTimer) clearTimeout(this._exportHintTimer)
      this.setData({
        exportBusy: false,
        exportStatus: '',
        exportError: '生成失败，请点击重试'
      })
    })
  },

  saveExport() {
    const result = this.data.exportResult
    if (!result) return
    Export.shareOrSave(result.tempFilePath).then((res) => {
      if (res.status === 'saved') {
        wx.showToast({ title: '已保存到相册', icon: 'none' })
      } else if (res.status === 'error') {
        this.setData({ exportError: res.message || '保存失败，请重试' })
      }
    })
  },

  shareExport() {
    const result = this.data.exportResult
    if (!result) return
    Export.shareOrSave(result.tempFilePath).then((res) => {
      if (res.status === 'setting') {
        wx.showToast({ title: '已引导前往设置', icon: 'none' })
      } else if (res.status === 'error') {
        this.setData({ exportError: res.message || '分享失败，请重试' })
      }
    })
  },

  retryExport() {
    this.prepareExport(this.data.exportTheme)
  },

  onShareAppMessage() {
    const title = Export.resolveShareTitle(this.data.title)
    const result = this.data.exportResult
    return {
      title,
      imageUrl: result ? result.thumbPath : '',
      path: '/pages/mobile/canvas/index?title=' + encodeURIComponent(title) + '&room=' + this.data.collabCode
    }
  },

  share() {
    this.openShare()
  }
})