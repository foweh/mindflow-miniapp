const app = getApp()
const { styles } = require('../../../core/mock')
const AI = require('../../../core/ai')
const Collab = require('../../../core/collab')
const Export = require('../../../core/export-image')
const { THEME_LIST, DEFAULT_THEME_KEY } = require('../../../core/share-themes')
const { findTemplate, buildSeed } = require('../../../core/templates')
const Ent = require('../../../core/entitlement')
const Reporter = require('../../../core/error-report')

const PALETTE = ['#EE7B5C', '#7BAE7F', '#7B9FE0', '#C58BE0', '#E0A458', '#E07B9A']
const EXPORT_HINT_DELAY = 1500
const DRAFT_PREFIX = 'mindflow_pc_draft_v1_'
const COLLAB_PREFIX = 'mindflow_collab_v1_'

const START_BRANCHES = [
  {
    id: 'b1',
    text: '高等数学',
    x: 22,
    y: 26,
    tone: '#EE7B5C',
    subs: ['极限', '导数', '积分'],
    collapsed: false,
    size: 13,
    bold: false,
    shape: 'card'
  },
  {
    id: 'b2',
    text: '线性代数',
    x: 78,
    y: 26,
    tone: '#7B9FE0',
    subs: ['矩阵', '向量', '特征值'],
    collapsed: false,
    size: 13,
    bold: false,
    shape: 'card'
  },
  {
    id: 'b3',
    text: '概率论',
    x: 22,
    y: 74,
    tone: '#7BAE7F',
    subs: ['分布', '期望', '大数定律'],
    collapsed: false,
    size: 13,
    bold: false,
    shape: 'card'
  },
  {
    id: 'b4',
    text: '真题训练',
    x: 78,
    y: 74,
    tone: '#C58BE0',
    subs: ['近十年', '错题本'],
    collapsed: false,
    size: 13,
    bold: false,
    shape: 'card'
  }
]

const LAYOUTS = {
  logic: [
    { x: 22, y: 26 },
    { x: 78, y: 26 },
    { x: 22, y: 74 },
    { x: 78, y: 74 }
  ],
  tree: [
    { x: 78, y: 18 },
    { x: 78, y: 38 },
    { x: 78, y: 62 },
    { x: 78, y: 82 }
  ],
  org: [
    { x: 22, y: 28 },
    { x: 41, y: 28 },
    { x: 59, y: 28 },
    { x: 78, y: 28 }
  ],
  flow: [
    { x: 28, y: 24 },
    { x: 72, y: 38 },
    { x: 28, y: 62 },
    { x: 72, y: 76 }
  ],
  timeline: [
    { x: 22, y: 50 },
    { x: 41, y: 30 },
    { x: 59, y: 70 },
    { x: 78, y: 50 }
  ],
  bubble: [
    { x: 28, y: 28 },
    { x: 72, y: 28 },
    { x: 28, y: 72 },
    { x: 72, y: 72 }
  ]
}

Page({
  data: {
    title: '考研数学冲刺计划',
    rootText: '考研数学',
    rootTone: '#ee7b5c',
    rootSize: 20,
    rootBold: true,
    rootCollapsed: false,
    editingTitle: false,
    editingRoot: false,
    editingNodeId: '',
    branches: START_BRANCHES,
    activeId: 'b1',
    activeKind: 'branch',
    activeKindLabel: '分支主题',
    activeParentId: 'b1',
    activeText: '高等数学',
    activePath: '中心主题 / 高等数学',
    activeTone: '#EE7B5C',
    activeSize: 13,
    activeBold: false,
    activeShape: 'card',
    activeNote: '',
    notes: {},
    noteFocus: false,
    inspectorTab: 'node',
    inspectorOpen: true,
    outlineRows: [],
    outlineQuery: '',
    nodeCount: 12,
    wordCount: 0,
    scale: 1,
    panX: 0,
    panY: 0,
    zoomText: '100%',
    zoomValue: 100,
    toolMode: 'select',
    activeStyle: 'logic',
    styles,
    aiBusy: false,
    aiReady: false,
    aiPrompt: '',
    aiSuggestions: ['错题复盘', '每周模考', '时间分配'],
    aiLastResult: '还没有 AI 扩写记录',
    deviceMode: 'pc',
    deviceClass: 'device-pc',
    insertOpen: false,
    contextMenu: {
      visible: false,
      x: 0,
      y: 0,
      id: '',
      text: ''
    },
    palette: PALETTE,
    canUndo: false,
    canRedo: false,
    saveState: '已保存到本地草稿',
    collabCode: 'MF-8K2Q',
    collabPeers: 1,
    collabStatus: '同设备多窗口待连接',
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
    quotaLimit: 3
  },

  onLoad(options) {
    Reporter.page('pc/canvas', options)
    const rawTitle = options && options.title ? decodeURIComponent(options.title) : '考研数学冲刺计划'
    const rootText = rawTitle.indexOf('考研') > -1 ? '考研数学' : rawTitle
    const mode = options && options.mode === 'tablet'
      ? 'tablet'
      : (app.globalData.deviceMode || 'pc')
    this._seedPrompt = options && options.prompt ? decodeURIComponent(options.prompt) : ''
    this._lastTap = { id: '', time: 0 }
    this._drag = null
    this._pan = null
    this._suppressTap = false
    this._lastWheel = 0
    this.history = []
    this.historyIndex = -1
    this._draftKey = DRAFT_PREFIX + rawTitle.replace(/\s+/g, '_')
    this._clientId = 'client_' + Math.random().toString(36).slice(2, 9)
    this._lastRemoteRev = 0
    this._lastServerRev = 0
    this._collabRoom = options && options.room ? decodeURIComponent(options.room) : 'MF-8K2Q'
    this._seed = options && options.tpl ? buildSeed(findTemplate(decodeURIComponent(options.tpl))) : null

    this.setData({
      title: rawTitle,
      rootText,
      deviceMode: mode,
      deviceClass: 'device-' + mode,
      aiReady: AI.hasKey(),
      collabCode: this._collabRoom
    }, () => {
      this.syncDerived()
      this.record(true)
      if (this._seed) {
        this.setData({
          title: this._seed.title,
          rootText: this._seed.rootText,
          branches: this.withMetrics(this._seed.branches)
        }, () => this.syncDerived())
      } else if (!this._seedPrompt) {
        this.restoreDraft()
      }
      this.startCollab()
      this.bindKeyboard()
      if (this._seedPrompt && !this._seed) this.aiGenerateMap(this._seedPrompt)
    })
  },

  onReady() {
    this.measureStage()
  },

  onResize() {
    this.measureStage()
  },

  onShow() {
    this.refreshPlan()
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

  onHide() {
    this.flushDraft()
  },

  onUnload() {
    if (this._collab) this._collab.close()
    clearTimeout(this._recordTimer)
    clearTimeout(this._suppressTimer)
    clearTimeout(this._exportHintTimer)
    clearInterval(this._collabTimer)
    if (wx.offKeyDown && this._keyHandler) wx.offKeyDown(this._keyHandler)
    this.flushDraft(false)
  },

  restoreDraft() {
    if (!this._draftKey) return false
    try {
      const draft = wx.getStorageSync(this._draftKey)
      if (!draft || !draft.snapshot) return false
      this.restore(draft.snapshot)
      this.setData({ saveState: '已恢复本地草稿' })
      return true
    } catch (err) {
      // Local draft is best-effort; keep the default map when storage is unavailable.
      return false
    }
  },

  scheduleSave() {
    clearTimeout(this._recordTimer)
    this._recordTimer = setTimeout(() => this.flushDraft(), 600)
  },

  flushDraft(notify) {
    if (!this._draftKey) return
    clearTimeout(this._recordTimer)
    try {
      wx.setStorageSync(this._draftKey, {
        snapshot: this.getSnapshot(),
        savedAt: Date.now()
      })
      if (notify !== false) this.setData({ saveState: '已保存到本地草稿' })
    } catch (err) {
      if (notify !== false) this.setData({ saveState: '本地保存失败' })
    }
  },

  startCollab() {
    clearInterval(this._collabTimer)
    this.pullCollab()
    this._collabTimer = setInterval(() => this.pullCollab(), 2000)
    if (!this._collab) {
      this._collab = Collab.createClient({
        room: this._collabRoom,
        clientId: this._clientId,
        name: 'MindFlow 用户',
        getSnapshot: () => this.getSnapshot(),
        onSnapshot: (snapshot, rev, peers) => this.applyRemote(snapshot, rev, peers),
        onPeers: (peers) => {
          this.setData({
            collabPeers: peers,
            collabStatus: peers > 1
              ? '实时协作 · ' + peers + ' 人在线'
              : (this._collab && this._collab.isOnline() ? '实时协作已连接 · 等待他人加入' : '同设备多窗口待连接')
          })
        },
        onStatus: (status, detail) => {
          if (status === 'online') {
            this.setData({ collabStatus: '实时协作已连接' })
          } else if (status === 'connecting') {
            this.setData({ collabStatus: '正在连接协作服务' })
          } else if (status === 'offline') {
            this.setData({ collabStatus: '协作服务离线，已切回本地同步' })
          } else if (status === 'local') {
            this.setData({ collabStatus: '同设备多窗口待连接' })
          } else if (status === 'error') {
            this.setData({ collabStatus: detail || '协作服务异常' })
          }
        }
      })
    }
    this._collab.connect()
  },

  bindKeyboard() {
    if (!wx.onKeyDown) return
    this._keyHandler = (event) => this.handleKey(event)
    wx.onKeyDown(this._keyHandler)
  },

  handleKey(event) {
    const key = String(event.key || '').toLowerCase()
    if (key === 'z') {
      if (event.shiftKey) this.redo()
      else this.undo()
      return
    }
    if (key === 'y') {
      this.redo()
      return
    }
    if (key === 's') {
      this.flushDraft()
      return
    }
    if (key === 'v') {
      this.applyToolMode('select')
      return
    }
    if (key === 'h') {
      this.applyToolMode('hand')
      return
    }
    if (key === 'tab') {
      this.addChild()
      return
    }
    if (key === 'enter') {
      this.addSibling()
      return
    }
    if (key === 'n') {
      this.focusNote()
      return
    }
    if (key === 'delete' || key === 'backspace') {
      this.deleteActive()
      return
    }
    if (key === 'escape') {
      this.setData({
        insertOpen: false,
        contextMenu: { visible: false, x: 0, y: 0, id: '', text: '' }
      })
      return
    }
    if (key === '+' || key === '=') {
      this.zoomIn()
      return
    }
    if (key === '-') {
      this.zoomOut()
      return
    }
    if (key === '0') {
      this.fitCanvas()
    }
  },

  applyToolMode(toolMode) {
    this.setData({
      toolMode,
      insertOpen: false,
      contextMenu: { visible: false, x: 0, y: 0, id: '', text: '' }
    })
  },

  collabKey() {
    return COLLAB_PREFIX + this._collabRoom
  },

  broadcastCollab() {
    if (this._applyingRemote) return
    try {
      const payload = {
        clientId: this._clientId,
        rev: Date.now(),
        at: Date.now(),
        snapshot: this.getSnapshot()
      }
      wx.setStorageSync(this.collabKey(), payload)
      this._lastRemoteRev = payload.rev
      if (this._collab) this._collab.publish(payload.snapshot)
    } catch (err) {
      // Collaboration is an enhancement; keep editing if storage is unavailable.
    }
  },

  pullCollab() {
    if (!this._collabRoom) return
    if (this._collab && this._collab.isOnline()) return
    try {
      const room = wx.getStorageSync(this.collabKey())
      if (!room || !room.snapshot || room.clientId === this._clientId) {
        this.setData({ collabPeers: 1, collabStatus: '同设备多窗口待连接' })
        return
      }
      const fresh = Date.now() - Number(room.at || 0) < 6000
      this.setData({
        collabPeers: fresh ? 2 : 1,
        collabStatus: fresh ? '同设备多窗口已同步' : '同设备多窗口待连接'
      })
      if (room.rev <= this._lastRemoteRev) return
      this._lastRemoteRev = room.rev
      this.applyRemote(room.snapshot)
    } catch (err) {
      this.setData({ collabPeers: 1, collabStatus: '同设备多窗口待连接' })
    }
  },

  applyRemote(snapshot, rev, peers) {
    if (!snapshot) return
    if (rev && rev <= this._lastServerRev) return
    if (rev) this._lastServerRev = rev
    this._applyingRemote = true
    const patch = {
      title: snapshot.title || this.data.title,
      rootText: snapshot.rootText || this.data.rootText,
      rootTone: snapshot.rootTone || this.data.rootTone,
      rootSize: snapshot.rootSize || this.data.rootSize,
      rootBold: !!snapshot.rootBold,
      rootCollapsed: !!snapshot.rootCollapsed,
      branches: this.withMetrics(snapshot.branches || this.data.branches),
      notes: snapshot.notes || {},
      activeStyle: snapshot.activeStyle || this.data.activeStyle
    }
    if (peers) patch.collabPeers = peers
    this.setData(patch, () => {
      this.syncDerived()
      this._applyingRemote = false
    })
  },

  measureStage(callback) {
    wx.createSelectorQuery()
      .in(this)
      .select('.stage')
      .boundingClientRect((rect) => {
        if (rect) this.stageRect = rect
        this.refreshConnectors(callback)
      })
      .exec()
  },

  withMetrics(branches) {
    const rect = this.stageRect || { width: 800, height: 600 }
    return branches.map((branch) => {
      const dx = ((branch.x - 50) / 100) * rect.width
      const dy = ((branch.y - 50) / 100) * rect.height
      return Object.assign({}, branch, {
        lineW: Math.round(Math.sqrt(dx * dx + dy * dy)),
        lineAngle: Math.round((Math.atan2(dy, dx) * 180) / Math.PI)
      })
    })
  },

  refreshConnectors(callback) {
    this.setData({ branches: this.withMetrics(this.data.branches) }, callback)
  },

  syncDerived() {
    const rows = this.buildOutlineRows()
    let count = 1
    let words = String(this.data.rootText || '').length
    this.data.branches.forEach((branch) => {
      count += 1 + branch.subs.length
      words += String(branch.text || '').length
      branch.subs.forEach((sub) => {
        words += String(sub || '').length
      })
    })

    const patch = {
      outlineRows: rows,
      nodeCount: count,
      wordCount: words
    }

    if (this.data.activeKind === 'branch') {
      const active = this.getBranch(this.data.activeId)
      if (active) {
        patch.activeText = active.text
        patch.activePath = '中心主题 / ' + active.text
      }
    } else if (this.data.activeKind === 'root') {
      patch.activeText = this.data.rootText
      patch.activePath = '中心主题'
      patch.activeNote = this.data.notes.root || ''
    } else if (this.data.activeKind === 'sub') {
      const found = this.getSub(this.data.activeId)
      if (found) {
        patch.activePath = '中心主题 / ' + found.branch.text + ' / ' + found.text
        patch.activeNote = this.data.notes[this.data.activeId] || ''
      }
    }

    this.setData(patch)
  },

  buildOutlineRows() {
    const query = (this.data.outlineQuery || '').trim().toLowerCase()
    const rows = []
    const rootText = this.data.rootText || '中心主题'
    const hasQuery = !!query

    const branchMatches = (branch) => {
      if (!hasQuery) return true
      if (branch.text.toLowerCase().indexOf(query) > -1) return true
      return branch.subs.some((sub) => sub.toLowerCase().indexOf(query) > -1)
    }

    const rootMatches = !hasQuery ||
      rootText.toLowerCase().indexOf(query) > -1 ||
      this.data.branches.some(branchMatches)

    if (!rootMatches) return rows

    rows.push({
      id: 'root',
      text: rootText,
      level: 0,
      kind: 'root',
      hasChildren: this.data.branches.length > 0,
      collapsed: this.data.rootCollapsed,
      count: this.data.branches.length
    })

    const showBranches = hasQuery || !this.data.rootCollapsed
    if (!showBranches) return rows

    this.data.branches.forEach((branch) => {
      if (!branchMatches(branch)) return
      rows.push({
        id: branch.id,
        text: branch.text,
        level: 1,
        kind: 'branch',
        parentId: branch.id,
        hasChildren: branch.subs.length > 0,
        collapsed: branch.collapsed,
        count: branch.subs.length
      })

      const showSubs = hasQuery || !branch.collapsed
      if (!showSubs) return
      branch.subs.forEach((sub, index) => {
        rows.push({
          id: branch.id + '-' + index,
          text: sub,
          level: 2,
          kind: 'sub',
          parentId: branch.id,
          hasChildren: false,
          collapsed: false
        })
      })
    })

    return rows
  },

  getBranch(id) {
    return this.data.branches.filter((branch) => branch.id === id)[0]
  },

  getSub(id) {
    const parts = String(id).split('-')
    const branchId = parts[0]
    const index = Number(parts[1])
    const branch = this.getBranch(branchId)
    if (!branch || isNaN(index) || !branch.subs[index]) return null
    return { branch, index, text: branch.subs[index] }
  },

  setActiveBranch(branch, startEdit) {
    if (!branch) return
    this.setData({
      activeId: branch.id,
      activeKind: 'branch',
      activeKindLabel: '分支主题',
      activeParentId: branch.id,
      activeText: branch.text,
      activePath: '中心主题 / ' + branch.text,
      activeTone: branch.tone,
      activeSize: branch.size,
      activeBold: branch.bold,
      activeShape: branch.shape,
      activeNote: this.data.notes[branch.id] || '',
      editingNodeId: startEdit ? branch.id : '',
      editingRoot: false,
      contextMenu: { visible: false, x: 0, y: 0, id: '', text: '' }
    })
  },

  setActiveRoot(startEdit) {
    this.setData({
      activeId: 'root',
      activeKind: 'root',
      activeKindLabel: '中心主题',
      activeParentId: 'root',
      activeText: this.data.rootText,
      activePath: '中心主题',
      activeTone: this.data.rootTone,
      activeSize: this.data.rootSize,
      activeBold: this.data.rootBold,
      activeShape: 'root',
      activeNote: this.data.notes.root || '',
      editingRoot: !!startEdit,
      editingNodeId: '',
      contextMenu: { visible: false, x: 0, y: 0, id: '', text: '' }
    })
  },

  setActiveSub(found) {
    if (!found) return
    this.setData({
      activeId: found.branch.id + '-' + found.index,
      activeKind: 'sub',
      activeKindLabel: '子主题',
      activeParentId: found.branch.id,
      activeText: found.text,
      activePath: '中心主题 / ' + found.branch.text + ' / ' + found.text,
      activeTone: found.branch.tone,
      activeSize: found.branch.size,
      activeBold: found.branch.bold,
      activeShape: found.branch.shape,
      activeNote: this.data.notes[found.branch.id + '-' + found.index] || '',
      editingNodeId: '',
      editingRoot: false,
      contextMenu: { visible: false, x: 0, y: 0, id: '', text: '' }
    })
  },

  selectRoot() {
    if (this.suppressTap()) return
    const now = Date.now()
    const isDouble = this._lastTap.id === 'root' && now - this._lastTap.time < 320
    this._lastTap = { id: 'root', time: now }
    this.setActiveRoot(isDouble)
  },

  selectBranch(e) {
    if (this.suppressTap()) return
    const id = e.currentTarget.dataset.id
    const branch = this.getBranch(id)
    if (!branch) return
    const now = Date.now()
    const isDouble = this._lastTap.id === id && now - this._lastTap.time < 320
    this._lastTap = { id, time: now }
    this.setActiveBranch(branch, isDouble)
  },

  selectOutline(e) {
    const id = e.currentTarget.dataset.id
    if (id === 'root') {
      this.setActiveRoot(false)
      return
    }
    const branch = this.getBranch(id)
    if (branch) {
      this.setActiveBranch(branch, false)
      return
    }
    const found = this.getSub(id)
    if (found) this.setActiveSub(found)
  },

  startRenameTitle() {
    this.setData({ editingTitle: true })
  },

  commitTitle(e) {
    const value = (e.detail.value || '').trim()
    this.setData({ title: value || this.data.title, editingTitle: false }, () => {
      this.record()
    })
  },

  startRenameRoot() {
    this.setData({ editingRoot: true, activeKind: 'root', activeId: 'root' })
  },

  commitRoot(e) {
    const value = (e.detail.value || '').trim()
    this.setData({
      rootText: value || this.data.rootText,
      editingRoot: false,
      activeText: value || this.data.rootText
    }, () => {
      this.syncDerived()
      this.record()
    })
  },

  commitNode(e) {
    const id = e.currentTarget.dataset.id
    const value = (e.detail.value || '').trim()
    const branch = this.getBranch(id)
    if (!branch) return
    const branches = this.data.branches.map((item) => {
      if (item.id !== id) return item
      return Object.assign({}, item, { text: value || item.text })
    })
    this.setData({
      branches,
      editingNodeId: '',
      activeText: value || branch.text
    }, () => {
      this.syncDerived()
      this.record()
    })
  },

  onNodeTextInput(e) {
    const value = e.detail.value
    if (this.data.activeKind === 'none') return
    if (this.data.activeKind === 'root') {
      this.setData({ rootText: value, activeText: value })
      return
    }
    if (this.data.activeKind === 'branch') {
      const id = this.data.activeId
      const branches = this.data.branches.map((branch) => {
        if (branch.id !== id) return branch
        return Object.assign({}, branch, { text: value })
      })
      this.setData({ branches, activeText: value })
      return
    }
    const found = this.getSub(this.data.activeId)
    if (!found) return
    const branches = this.data.branches.map((branch) => {
      if (branch.id !== found.branch.id) return branch
      const subs = branch.subs.slice()
      subs[found.index] = value
      return Object.assign({}, branch, { subs })
    })
    this.setData({ branches, activeText: value })
  },

  commitActiveText() {
    this.syncDerived()
    this.record()
  },

  onNoteInput(e) {
    const value = e.detail.value
    const notes = Object.assign({}, this.data.notes)
    if (this.data.activeId) notes[this.data.activeId] = value
    this.setData({ notes, activeNote: value })
  },

  commitNote() {
    this.setData({ noteFocus: false })
    this.record()
  },

  focusNote() {
    if (this.data.activeKind === 'none') {
      wx.showToast({ title: '先选中一个节点', icon: 'none' })
      return
    }
    this.setData({ inspectorTab: 'node', inspectorOpen: true, noteFocus: true, insertOpen: false })
  },

  pickColor(e) {
    const color = e.currentTarget.dataset.color
    if (this.data.activeKind === 'none') return
    if (this.data.activeKind === 'root') {
      this.setData({ rootTone: color, activeTone: color }, () => this.record())
      return
    }
    const branchId = this.data.activeKind === 'branch' ? this.data.activeId : this.data.activeParentId
    const branches = this.data.branches.map((branch) => {
      if (branch.id !== branchId) return branch
      return Object.assign({}, branch, { tone: color })
    })
    this.setData({ branches, activeTone: color }, () => this.record())
  },

  onSizeChange(e) {
    const size = Number(e.detail.value)
    if (this.data.activeKind === 'root') {
      this.setData({ rootSize: size, activeSize: size }, () => this.record())
      return
    }
    const branchId = this.data.activeKind === 'branch' ? this.data.activeId : this.data.activeParentId
    if (!branchId) return
    const branches = this.data.branches.map((branch) => {
      if (branch.id !== branchId) return branch
      return Object.assign({}, branch, { size })
    })
    this.setData({ branches, activeSize: size }, () => this.record())
  },

  toggleBold() {
    if (this.data.activeKind === 'none') return
    if (this.data.activeKind === 'root') {
      const rootBold = !this.data.rootBold
      this.setData({ rootBold, activeBold: rootBold }, () => this.record())
      return
    }
    const branchId = this.data.activeKind === 'branch' ? this.data.activeId : this.data.activeParentId
    const branch = this.getBranch(branchId)
    if (!branch) return
    const bold = !branch.bold
    const branches = this.data.branches.map((item) => {
      if (item.id !== branchId) return item
      return Object.assign({}, item, { bold })
    })
    this.setData({ branches, activeBold: bold }, () => this.record())
  },

  pickShape(e) {
    const shape = e.currentTarget.dataset.shape
    if (this.data.activeKind === 'none' || this.data.activeKind === 'root') return
    const branchId = this.data.activeKind === 'branch' ? this.data.activeId : this.data.activeParentId
    const branches = this.data.branches.map((branch) => {
      if (branch.id !== branchId) return branch
      return Object.assign({}, branch, { shape })
    })
    this.setData({ branches, activeShape: shape }, () => this.record())
  },

  switchInspector(e) {
    this.setData({ inspectorTab: e.currentTarget.dataset.tab, inspectorOpen: true })
  },

  toggleInspector() {
    this.setData({ inspectorOpen: !this.data.inspectorOpen })
  },

  setTool(e) {
    const toolMode = e.currentTarget.dataset.mode
    this.applyToolMode(toolMode)
  },

  toggleInsert() {
    this.setData({ insertOpen: !this.data.insertOpen })
  },

  onOutlineSearch(e) {
    this.setData({ outlineQuery: e.detail.value }, () => this.syncDerived())
  },

  clearOutlineSearch() {
    this.setData({ outlineQuery: '' }, () => this.syncDerived())
  },

  toggleCollapse(e) {
    const id = e.currentTarget.dataset.id
    if (id === 'root') {
      this.setData({ rootCollapsed: !this.data.rootCollapsed }, () => {
        this.syncDerived()
        this.record()
      })
      return
    }
    const branch = this.getBranch(id)
    if (!branch) return
    const branches = this.data.branches.map((item) => {
      if (item.id !== id) return item
      return Object.assign({}, item, { collapsed: !item.collapsed })
    })
    this.setData({ branches }, () => {
      this.syncDerived()
      this.record()
    })
  },

  expandAll() {
    const branches = this.data.branches.map((branch) => Object.assign({}, branch, { collapsed: false }))
    this.setData({ rootCollapsed: false, branches }, () => {
      this.syncDerived()
      this.record()
    })
  },

  addBranch() {
    const positions = LAYOUTS[this.data.activeStyle] || LAYOUTS.logic
    const index = this.data.branches.length
    const slot = positions[index % positions.length]
    const round = Math.floor(index / positions.length)
    const node = {
      id: 'b' + Date.now(),
      text: '新分支 ' + (index + 1),
      x: Math.max(8, Math.min(92, slot.x + round * 3)),
      y: Math.max(8, Math.min(92, slot.y + round * 3)),
      tone: PALETTE[index % PALETTE.length],
      subs: ['要点 1'],
      collapsed: false,
      size: 13,
      bold: false,
      shape: 'card'
    }
    const branches = this.withMetrics(this.data.branches.concat(node))
    this.setData({
      branches,
      activeId: node.id,
      activeKind: 'branch',
      activeKindLabel: '分支主题',
      activeParentId: node.id,
      activeText: node.text,
      activePath: '中心主题 / ' + node.text,
      activeTone: node.tone,
      activeSize: node.size,
      activeBold: false,
      activeShape: 'card',
      activeNote: '',
      inspectorTab: 'node',
      inspectorOpen: true
    }, () => {
      this.syncDerived()
      this.record()
    })
  },

  addSub(parentId) {
    const branch = this.getBranch(parentId)
    if (!branch) return
    const index = branch.subs.length
    const text = '新子主题 ' + (index + 1)
    const branches = this.data.branches.map((item) => {
      if (item.id !== parentId) return item
      return Object.assign({}, item, { subs: item.subs.concat(text), collapsed: false })
    })
    this.setData({
      branches,
      activeId: parentId + '-' + index,
      activeKind: 'sub',
      activeKindLabel: '子主题',
      activeParentId: parentId,
      activeText: text,
      activePath: '中心主题 / ' + branch.text + ' / ' + text,
      activeTone: branch.tone,
      activeSize: branch.size,
      activeBold: branch.bold,
      activeShape: branch.shape,
      activeNote: '',
      inspectorTab: 'node',
      inspectorOpen: true
    }, () => {
      this.syncDerived()
      this.record()
    })
  },

  addChild() {
    const kind = this.data.activeKind
    if (kind === 'branch') {
      this.addSub(this.data.activeId)
    } else if (kind === 'sub') {
      this.addSub(this.data.activeParentId)
    } else {
      this.addBranch()
    }
    this.setData({ insertOpen: false })
  },

  addSibling() {
    if (this.data.activeKind === 'sub') {
      this.addSub(this.data.activeParentId)
    } else {
      this.addBranch()
    }
    this.setData({ insertOpen: false })
  },

  addChildTo(id) {
    const branch = this.getBranch(id)
    if (!branch) return
    this.setActiveBranch(branch, false)
    this.addSub(id)
  },

  quickAddChild(e) {
    this.addChildTo(e.currentTarget.dataset.id)
  },

  quickEdit(e) {
    const id = e.currentTarget.dataset.id
    const branch = this.getBranch(id)
    if (!branch) return
    this.setActiveBranch(branch, true)
  },

  quickDelete(e) {
    const id = e.currentTarget.dataset.id
    const branch = this.getBranch(id)
    if (!branch) return
    this.setActiveBranch(branch, false)
    this.deleteActive()
  },

  deleteActive() {
    const kind = this.data.activeKind
    if (kind === 'none') return
    if (kind === 'root') {
      wx.showToast({ title: '中心主题不能删除', icon: 'none' })
      return
    }
    if (kind === 'branch') {
      const id = this.data.activeId
      const branches = this.data.branches.filter((branch) => branch.id !== id)
      this.setData({
        branches: this.withMetrics(branches),
        activeId: 'root',
        activeKind: 'root',
        activeKindLabel: '中心主题',
        activeParentId: 'root',
        activeText: this.data.rootText,
        activePath: '中心主题',
        activeTone: this.data.rootTone,
        activeSize: this.data.rootSize,
        activeBold: this.data.rootBold,
        activeShape: 'root',
        activeNote: this.data.notes.root || ''
      }, () => {
        this.syncDerived()
        this.record()
      })
      return
    }
    const found = this.getSub(this.data.activeId)
    if (!found) return
    const branches = this.data.branches.map((branch) => {
      if (branch.id !== found.branch.id) return branch
      const subs = branch.subs.filter((item, index) => index !== found.index)
      return Object.assign({}, branch, { subs })
    })
    this.setData({
      branches,
      activeId: found.branch.id,
      activeKind: 'branch',
      activeKindLabel: '分支主题',
      activeParentId: found.branch.id,
      activeText: found.branch.text,
      activePath: '中心主题 / ' + found.branch.text,
      activeTone: found.branch.tone,
      activeSize: found.branch.size,
      activeBold: found.branch.bold,
      activeShape: found.branch.shape,
      activeNote: this.data.notes[found.branch.id] || ''
    }, () => {
      this.syncDerived()
      this.record()
    })
  },

  ctxAddChild() {
    this.closeContext()
    this.addChild()
  },

  ctxAddSibling() {
    this.closeContext()
    this.addSibling()
  },

  ctxRename() {
    this.closeContext()
    if (this.data.activeKind === 'root') {
      this.startRenameRoot()
    } else if (this.data.activeKind === 'branch') {
      this.setData({ editingNodeId: this.data.activeId })
    } else {
      this.setData({ inspectorTab: 'node', inspectorOpen: true })
      wx.showToast({ title: '在右侧修改子主题文字', icon: 'none' })
    }
  },

  ctxCopy() {
    this.closeContext()
    if (this.data.activeKind === 'branch') {
      const branch = this.getBranch(this.data.activeId)
      if (!branch) return
      const copy = Object.assign({}, branch, {
        id: 'b' + Date.now(),
        text: branch.text + ' 副本',
        x: Math.max(8, Math.min(92, branch.x + 4)),
        y: Math.max(8, Math.min(92, branch.y + 4))
      })
      this.setData({ branches: this.withMetrics(this.data.branches.concat(copy)) }, () => {
        this.setActiveBranch(copy, false)
        this.syncDerived()
        this.record()
      })
    } else if (this.data.activeKind === 'sub') {
      const found = this.getSub(this.data.activeId)
      if (!found) return
      this.addSub(found.branch.id)
    }
  },

  ctxDelete() {
    this.closeContext()
    this.deleteActive()
  },

  closeContext() {
    this.setData({ contextMenu: { visible: false, x: 0, y: 0, id: '', text: '' } })
  },

  pickStyle(e) {
    const key = e.currentTarget.dataset.key
    const positions = LAYOUTS[key] || LAYOUTS.logic
    const branches = this.data.branches.map((branch, index) => {
      const slot = positions[index % positions.length]
      return Object.assign({}, branch, {
        x: slot.x,
        y: slot.y
      })
    })
    this.setData({ activeStyle: key, branches: this.withMetrics(branches) }, () => {
      this.record()
    })
  },

  getPoint(e) {
    const touch = (e.touches && e.touches[0]) ||
      (e.changedTouches && e.changedTouches[0]) ||
      e
    const x = touch.clientX !== undefined ? touch.clientX : (touch.pageX || 0)
    const y = touch.clientY !== undefined ? touch.clientY : (touch.pageY || 0)
    return { x, y }
  },

  onNodeTouchStart(e) {
    this.beginNodeDrag(e)
  },

  onNodeMouseDown(e) {
    if (e.button === 2) return
    this.beginNodeDrag(e)
  },

  beginNodeDrag(e) {
    if (this.data.toolMode === 'hand') {
      this.startPan(e)
      return
    }
    const id = e.currentTarget.dataset.id
    if (id === 'root') {
      const point = this.getPoint(e)
      this._pan = {
        startX: point.x,
        startY: point.y,
        panX: this.data.panX,
        panY: this.data.panY,
        moved: false
      }
      return
    }
    const branch = this.getBranch(id)
    if (!branch) return
    const point = this.getPoint(e)
    this._drag = {
      id,
      startX: point.x,
      startY: point.y,
      x: branch.x,
      y: branch.y,
      moved: false
    }
    this._suppressTap = false
    this.setActiveBranch(branch, false)
  },

  onStageTouchStart(e) {
    this.startPan(e)
  },

  onStageMouseDown(e) {
    if (e.button === 2) return
    this.startPan(e)
  },

  startPan(e) {
    if (this.data.contextMenu.visible || this.data.insertOpen) {
      this.setData({ contextMenu: { visible: false, x: 0, y: 0, id: '', text: '' }, insertOpen: false })
    }
    const point = this.getPoint(e)
    this._pan = {
      startX: point.x,
      startY: point.y,
      panX: this.data.panX,
      panY: this.data.panY,
      moved: false
    }
  },

  onStageTouchMove(e) {
    this.handleMove(e)
  },

  onStageMouseMove(e) {
    this.handleMove(e)
  },

  handleMove(e) {
    const point = this.getPoint(e)
    if (this._drag) {
      const rect = this.stageRect || { width: 800, height: 600 }
      const scale = this.data.scale || 1
      const dx = ((point.x - this._drag.startX) / (rect.width * scale)) * 100
      const dy = ((point.y - this._drag.startY) / (rect.height * scale)) * 100
      if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) this._drag.moved = true
      const x = Math.max(7, Math.min(93, this._drag.x + dx))
      const y = Math.max(7, Math.min(93, this._drag.y + dy))
      const branches = this.data.branches.map((branch) => {
        if (branch.id !== this._drag.id) return branch
        return Object.assign({}, branch, { x, y })
      })
      this.setData({ branches: this.withMetrics(branches) })
      return
    }

    if (this._pan) {
      const dx = point.x - this._pan.startX
      const dy = point.y - this._pan.startY
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this._pan.moved = true
      this.setData({
        panX: this._pan.panX + dx,
        panY: this._pan.panY + dy
      })
    }
  },

  onStageTouchEnd() {
    this.finishPointer()
  },

  onStageMouseUp() {
    this.finishPointer()
  },

  finishPointer() {
    if (this._drag) {
      if (this._drag.moved) {
        this._suppressTap = true
        this.record()
      }
      this._drag = null
    }
    if (this._pan) {
      if (this._pan.moved) {
        this._suppressTap = true
        clearTimeout(this._suppressTimer)
        this._suppressTimer = setTimeout(() => {
          this._suppressTap = false
        }, 90)
      }
      this._pan = null
    }
  },

  suppressTap() {
    if (!this._suppressTap) return false
    this._suppressTap = false
    return true
  },

  onStageTap() {
    if (this.suppressTap()) return
    if (this.data.contextMenu.visible) {
      this.closeContext()
      return
    }
    if (this.data.insertOpen) {
      this.setData({ insertOpen: false })
      return
    }
    this.setData({
      activeId: '',
      activeKind: 'none',
      activeKindLabel: '未选择',
      activeParentId: '',
      activeText: '未选择节点',
      activePath: '点击画布中的主题查看属性',
      activeNote: '',
      editingNodeId: '',
      editingRoot: false
    })
  },

  onStageWheel(e) {
    const now = Date.now()
    if (now - this._lastWheel < 45) return
    this._lastWheel = now
    const delta = (e.detail && e.detail.deltaY) || e.deltaY || 0
    if (!delta) return
    const point = this.getPoint(e)
    const rect = this.stageRect || { width: 800, height: 600 }
    const anchorX = point.x - (rect.left || 0)
    const anchorY = point.y - (rect.top || 0)
    this.applyScale(this.data.scale + (delta > 0 ? -0.08 : 0.08), anchorX, anchorY)
  },

  zoomIn() {
    const rect = this.stageRect || { width: 800, height: 600 }
    this.applyScale(this.data.scale + 0.1, rect.width / 2, rect.height / 2)
  },

  zoomOut() {
    const rect = this.stageRect || { width: 800, height: 600 }
    this.applyScale(this.data.scale - 0.1, rect.width / 2, rect.height / 2)
  },

  onZoomSlider(e) {
    const value = Number(e.detail.value)
    const rect = this.stageRect || { width: 800, height: 600 }
    this.applyScale(value / 100, rect.width / 2, rect.height / 2)
  },

  applyScale(next, anchorX, anchorY) {
    const rect = this.stageRect || { width: 800, height: 600 }
    const oldScale = this.data.scale || 1
    const scale = Math.max(0.5, Math.min(1.8, Number(next.toFixed(2))))
    if (Math.abs(scale - oldScale) < 0.001) return
    const ax = anchorX === undefined ? rect.width / 2 : anchorX
    const ay = anchorY === undefined ? rect.height / 2 : anchorY
    const ratio = scale / oldScale
    const panX = ax - (ax - this.data.panX) * ratio
    const panY = ay - (ay - this.data.panY) * ratio
    this.setData({
      scale,
      panX,
      panY,
      zoomText: Math.round(scale * 100) + '%',
      zoomValue: Math.round(scale * 100)
    })
  },

  fitCanvas() {
    this.setData({
      scale: 1,
      panX: 0,
      panY: 0,
      zoomText: '100%',
      zoomValue: 100
    })
  },

  openContextMenu(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    if (id === 'root') {
      this.setActiveRoot(false)
    } else {
      const branch = this.getBranch(id)
      if (!branch) return
      this.setActiveBranch(branch, false)
    }
    const point = this.getPoint(e)
    const rect = this.stageRect || { width: 800, height: 600 }
    const x = Math.max(8, Math.min(point.x - (rect.left || 0) + 6, rect.width - 190))
    const y = Math.max(8, Math.min(point.y - (rect.top || 0) + 6, rect.height - 250))
    this.setData({
      contextMenu: {
        visible: true,
        x,
        y,
        id,
        text: id === 'root' ? this.data.rootText : this.data.activeText
      }
    })
  },

  onAiPromptInput(e) {
    this.setData({ aiPrompt: e.detail.value })
  },

  applySuggestion(e) {
    this.setData({ aiPrompt: '补充「' + e.currentTarget.dataset.text + '」' })
  },

  aiExpand() {
    if (this.data.aiBusy) return
    const targetId = this.data.activeKind === 'branch'
      ? this.data.activeId
      : this.data.activeKind === 'sub'
        ? this.data.activeParentId
        : (this.data.branches[0] && this.data.branches[0].id)
    if (!targetId) return
    const branch = this.getBranch(targetId)
    if (!branch) return
    Reporter.track('ai:expand', { branch: branch.text, branchId: branch.id })
    if (!this.ensureQuota()) return

    this.setData({ aiBusy: true, aiReady: AI.hasKey() })
    wx.showToast({ title: 'AI 正在扩写…', icon: 'none' })

    AI.expandBranch({
      title: this.data.title,
      root: this.data.rootText,
      branch: branch.text,
      subs: branch.subs,
      prompt: this.data.aiPrompt
    }).then((subs) => {
      const merged = branch.subs.slice()
      subs.forEach((text) => {
        if (merged.indexOf(text) === -1) merged.push(text)
      })
      const branches = this.data.branches.map((item) => {
        if (item.id !== targetId) return item
        return Object.assign({}, item, { subs: merged, collapsed: false })
      })
      this.setData({
        branches: this.withMetrics(branches),
        aiBusy: false,
        aiReady: true,
        aiPrompt: '',
        aiSuggestions: subs.slice(0, 3),
        aiLastResult: '已为「' + branch.text + '」补充 ' + subs.length + ' 个子主题',
        activeKind: 'branch',
        activeId: branch.id,
        activeParentId: branch.id,
        activeText: branch.text,
        activePath: '中心主题 / ' + branch.text,
        activeTone: branch.tone,
        activeSize: branch.size,
        activeBold: branch.bold,
        activeShape: branch.shape
      }, () => {
        this.syncDerived()
        this.record()
        wx.showToast({ title: 'AI 已补充 ' + subs.length + ' 个要点', icon: 'none' })
      })
    }).catch((err) => {
      Ent.refund()
      this.refreshPlan()
      this.setData({ aiBusy: false, aiReady: AI.hasKey() })
      const message = err && err.code === 'NO_KEY' ? '请先连接 AI Key' : (err && err.statusCode === 429 ? 'AI 排队中，请稍后重试' : 'AI 暂不可用，请稍后再试')
      wx.showToast({ title: message, icon: 'none' })
    })
  },

  connectAi() {
    AI.requestKey('连接后，AI 会用你的主题生成分支，或扩写当前节点。Key 仅保存在本机。')
      .then((key) => {
        this.setData({ aiReady: !!key })
        if (key) wx.showToast({ title: 'AI 已连接', icon: 'none' })
      })
  },

  aiGenerateMap(prompt) {
    if (this.data.aiBusy) return
    const topic = String(prompt || this.data.title || '').trim()
    if (!topic) return
    Reporter.track('ai:generate', { topic })
    if (!this.ensureQuota()) return
    this.setData({ aiBusy: true, saveState: 'AI 正在搭建结构…', aiReady: AI.hasKey() })

    AI.generateMap({ title: topic, style: this.data.activeStyle }).then((result) => {
      const positions = LAYOUTS[this.data.activeStyle] || LAYOUTS.logic
      const branches = result.branches.map((item, index) => {
        const slot = positions[index % positions.length]
        return {
          id: 'ai' + Date.now().toString(36) + index,
          text: item.text,
          x: slot.x,
          y: slot.y,
          tone: PALETTE[index % PALETTE.length],
          subs: item.subs,
          collapsed: false,
          size: 13,
          bold: false,
          shape: 'card'
        }
      })
      this.setData({
        branches: this.withMetrics(branches),
        rootText: topic,
        aiBusy: false,
        aiReady: true,
        saveState: '已保存 · AI 已生成',
        aiLastResult: 'AI 已按「' + topic + '」生成 ' + branches.length + ' 个分支',
        aiSuggestions: branches.slice(0, 3).map((item) => item.text),
        activeId: 'root',
        activeKind: 'root',
        activeKindLabel: '中心主题',
        activeParentId: 'root',
        activeText: topic,
        activePath: '中心主题'
      }, () => {
        this.syncDerived()
        this.record(true)
        this.fitCanvas()
        wx.showToast({ title: 'AI 已生成导图', icon: 'none' })
      })
    }).catch((err) => {
      Ent.refund()
      this.refreshPlan()
      this.setData({ aiBusy: false, aiReady: AI.hasKey(), saveState: '已保存到本地草稿' })
      const message = err && err.code === 'NO_KEY' ? '请先连接 AI Key' : (err && err.statusCode === 429 ? 'AI 排队中，请稍后重试' : 'AI 生成失败，保留示例结构')
      wx.showToast({ title: message, icon: 'none' })
    })
  },

  share() {
    const room = this.data.collabCode || 'MF-LOCAL'
    const text = '【MindFlow 协作邀请】\n导图：' + this.data.title + '\n房间号：' + room + '\n打开 MindFlow 小程序，进入协作房间即可实时同步编辑。'
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '邀请信息已复制', icon: 'none' }),
      fail: () => wx.showToast({ title: '复制失败，请重试', icon: 'none' })
    })
  },

  joinRoom() {
    wx.showModal({
      title: '加入协作房间',
      editable: true,
      placeholderText: '输入房间号，例如 MF-8K2Q',
      content: this.data.collabCode,
      success: (res) => {
        if (!res.confirm) return
        const room = String(res.content || '').trim().toUpperCase()
        if (!room) {
          wx.showToast({ title: '房间号不能为空', icon: 'none' })
          return
        }
        this._collabRoom = room
        this._lastRemoteRev = 0
        this._lastServerRev = 0
        this.setData({ collabCode: room, collabPeers: 1, collabStatus: '正在进入 ' + room })
        if (this._collab) {
          this._collab.changeRoom(room, this.getSnapshot())
        } else {
          this.startCollab()
        }
        wx.showToast({ title: '已加入 ' + room, icon: 'none' })
      }
    })
  },

  configCollabServer() {
    const current = Collab.getServerUrl()
    wx.showModal({
      title: '协作服务器地址',
      editable: true,
      content: current,
      placeholderText: 'ws://127.0.0.1:8787 或 wss://你的域名',
      success: (res) => {
        if (!res.confirm) return
        const url = String(res.content || '').trim()
        Collab.setServerUrl(url)
        if (this._collab) this._collab.close()
        this._collab = null
        this.startCollab()
        wx.showToast({ title: url ? '已保存，正在连接' : '已清空，使用本地同步', icon: 'none' })
      }
    })
  },

  buildMarkdown() {
    const lines = ['# ' + this.data.title, '', '- ' + this.data.rootText]
    this.data.branches.forEach((branch) => {
      lines.push('  - ' + branch.text)
      branch.subs.forEach((sub) => {
        lines.push('    - ' + sub)
      })
    })
    const notes = this.data.notes || {}
    const noteLines = Object.keys(notes)
      .filter((key) => String(notes[key] || '').trim())
      .map((key) => '- ' + key + '：' + String(notes[key]).trim())
    if (noteLines.length) {
      lines.push('', '## 备注', ...noteLines)
    }
    return lines.join('\n')
  },

  buildExportModel() {
    return {
      title: this.data.title,
      rootText: this.data.rootText,
      branches: this.data.branches.map((branch) => ({
        id: branch.id,
        text: branch.text,
        subs: (branch.subs || []).slice()
      }))
    }
  },

  openExport() {
    Reporter.track('export:open', { theme: this.data.exportTheme })
    this.closeContext()
    this.setData({ exportOpen: true, exportError: '' })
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
      device: 'pc',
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
        wx.showToast({ title: '已保存到本地', icon: 'none' })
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

  ctxExport() {
    this.closeContext()
    this.openExport()
  },

  onShareAppMessage() {
    const title = Export.resolveShareTitle(this.data.title)
    const result = this.data.exportResult
    return {
      title,
      imageUrl: result ? result.thumbPath : '',
      path: '/pages/pc/canvas/index?title=' + encodeURIComponent(title) + '&room=' + this.data.collabCode
    }
  },

  exportMap() {
    wx.showActionSheet({
      itemList: ['复制 Markdown 大纲', '复制节点 JSON', '复制分享文案'],
      success: (res) => {
        let data = ''
        if (res.tapIndex === 0) data = this.buildMarkdown()
        if (res.tapIndex === 1) data = JSON.stringify(this.getSnapshot(), null, 2)
        if (res.tapIndex === 2) data = '我在 MindFlow 画了一张《' + this.data.title + '》，共 ' + this.data.nodeCount + ' 个节点。'
        wx.setClipboardData({
          data,
          success: () => wx.showToast({ title: '已复制到剪贴板', icon: 'none' }),
          fail: () => wx.showToast({ title: '复制失败，请重试', icon: 'none' })
        })
      }
    })
  },

  showMore() {
    wx.showActionSheet({
      itemList: ['重命名导图', '复制导图 JSON', '复制 Markdown', '删除本地草稿'],
      success: (res) => {
        if (res.tapIndex === 0) {
          this.startRenameTitle()
          return
        }
        if (res.tapIndex === 1 || res.tapIndex === 2) {
          const data = res.tapIndex === 1
            ? JSON.stringify(this.getSnapshot(), null, 2)
            : this.buildMarkdown()
          wx.setClipboardData({
            data,
            success: () => wx.showToast({ title: '已复制到剪贴板', icon: 'none' })
          })
          return
        }
        wx.showModal({
          title: '删除本地草稿？',
          content: '只删除这台设备上的自动保存，不会影响当前画布。',
          confirmColor: '#D45B43',
          success: (modal) => {
            if (!modal.confirm) return
            try {
              wx.removeStorageSync(this._draftKey)
              wx.showToast({ title: '本地草稿已删除', icon: 'none' })
            } catch (err) {
              wx.showToast({ title: '删除失败', icon: 'none' })
            }
          }
        })
      }
    })
  },

  noop() {},

  back() {
    const suffix = this.data.deviceMode === 'tablet' ? '?mode=tablet' : ''
    wx.reLaunch({ url: '/pages/pc/home/index' + suffix })
  },

  getSnapshot() {
    return {
      title: this.data.title,
      rootText: this.data.rootText,
      rootTone: this.data.rootTone,
      rootSize: this.data.rootSize,
      rootBold: this.data.rootBold,
      rootCollapsed: this.data.rootCollapsed,
      branches: JSON.parse(JSON.stringify(this.data.branches)),
      notes: JSON.parse(JSON.stringify(this.data.notes)),
      activeStyle: this.data.activeStyle
    }
  },

  record(force) {
    const snapshot = this.getSnapshot()
    const last = this.history[this.historyIndex]
    if (!force && last && JSON.stringify(last) === JSON.stringify(snapshot)) return
    this.history = this.history.slice(0, this.historyIndex + 1)
    this.history.push(snapshot)
    this.historyIndex = this.history.length - 1
    if (this.history.length > 50) {
      this.history.shift()
      this.historyIndex -= 1
    }
    this.setData({
      canUndo: this.historyIndex > 0,
      canRedo: this.historyIndex < this.history.length - 1
    })
    this.scheduleSave()
    this.broadcastCollab()
  },

  restore(snapshot) {
    if (!snapshot) return
    this.setData({
      title: snapshot.title,
      rootText: snapshot.rootText,
      rootTone: snapshot.rootTone,
      rootSize: snapshot.rootSize,
      rootBold: snapshot.rootBold,
      rootCollapsed: snapshot.rootCollapsed,
      branches: this.withMetrics(snapshot.branches),
      notes: snapshot.notes,
      activeStyle: snapshot.activeStyle,
      activeId: 'root',
      activeKind: 'root',
      activeKindLabel: '中心主题',
      activeParentId: 'root',
      activeText: snapshot.rootText,
      activePath: '中心主题',
      activeNote: snapshot.notes.root || '',
      editingNodeId: '',
      editingRoot: false
    }, () => {
      this.syncDerived()
      this.setData({
        canUndo: this.historyIndex > 0,
        canRedo: this.historyIndex < this.history.length - 1
      })
    })
  },

  undo() {
    if (this.historyIndex <= 0) return
    this.historyIndex -= 1
    this.restore(this.history[this.historyIndex])
  },

  redo() {
    if (this.historyIndex >= this.history.length - 1) return
    this.historyIndex += 1
    this.restore(this.history[this.historyIndex])
  }
})

