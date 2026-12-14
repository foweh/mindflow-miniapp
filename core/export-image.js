/**
 * export-image.js —— 导图分享图渲染与导出
 *
 * 分层约定：
 * - 纯函数（下方 PURE 段）：文字测量、换行、卡片自适应、版式计算，不依赖 wx，可 Node 单测；
 * - 绘制与分享（下方 WX 段）：Canvas 2D 离屏渲染、临时文件、相册/分享降级。
 *
 * 导出规格：统一 2x 起步（scale ≥ 2），手机竖版高度自适应，PC 横版宽 ≥ 视口宽 × 2。
 */

const { resolveTheme, DEFAULT_THEME_KEY } = require('./share-themes')

const FALLBACK_TITLE = '我用 MindFlow 做了张思维导图'
const WATERMARK_TEXT = 'MindFlow · AI 思维导图'
const QR_LABEL = 'MindFlow'
const MIN_FONT_SIZE = 11
const TITLE_LINE_HEIGHT = 1.35
const CARD_LINE_HEIGHT = 1.3
const THUMB_RATIO = 5 / 4

/* -------------------------------------------------------------------------- */
/* 纯函数段：文字测量 / 换行 / 版式计算                                          */
/* -------------------------------------------------------------------------- */

/** 判断字符是否按全宽计量（CJK、全角符号） */
function isFullWidth(ch) {
  return ch.codePointAt(0) > 0x2e7f
}

/** 估算单字宽度：全角 ≈ 字号，半角 ≈ 0.56 字号 */
function charWidth(ch, fontSize) {
  return isFullWidth(ch) ? fontSize : fontSize * 0.56
}

/** 估算整段文字宽度（无 Canvas 环境下的近似值） */
function measureText(text, fontSize) {
  const chars = String(text || '').split('')
  return chars.reduce((sum, ch) => sum + charWidth(ch, fontSize), 0)
}

/**
 * 按最大宽度换行。中文逐字折行，半角词尽量不拆。
 * @returns {string[]} 每行文字
 */
function wrapText(text, maxWidth, fontSize) {
  const source = String(text || '').trim()
  if (!source) return ['']
  if (maxWidth <= 0) return [source]

  const lines = []
  let line = ''
  let lineWidth = 0

  source.split('').forEach((ch) => {
    const width = charWidth(ch, fontSize)
    if (line && lineWidth + width > maxWidth) {
      lines.push(line)
      line = ch
      lineWidth = width
    } else {
      line += ch
      lineWidth += width
    }
  })

  if (line) lines.push(line)
  return lines
}

/**
 * 卡片文字自适应：先按原字号换行，塞不下则逐级缩小字号。
 * @returns {{ lines: string[], fontSize: number, width: number, height: number }}
 */
function fitCardText(text, maxWidth, fontSize, minFontSize, lineHeight) {
  const base = Math.max(minFontSize, Number(fontSize) || 12)
  let size = base
  let lines = wrapText(text, maxWidth, size)

  while (size > minFontSize && lines.some((line) => measureText(line, size) > maxWidth)) {
    size -= 1
    lines = wrapText(text, maxWidth, size)
  }

  const textWidth = Math.max.apply(null, lines.map((line) => measureText(line, size)))
  const height = lines.length * size * lineHeight
  return { lines, fontSize: size, width: textWidth, height }
}

/** 规整页面传入的导图数据为统一模型 */
function normalizeModel(raw) {
  const source = raw || {}
  const branches = (source.branches || []).map((branch, index) => ({
    id: branch.id || 'n' + index,
    text: String(branch.text == null ? '' : branch.text).trim(),
    subs: (branch.subs || []).map((sub) => String(sub == null ? '' : sub).trim())
  }))
  return {
    title: String(source.title == null ? '' : source.title).trim(),
    root: { text: String(source.rootText == null ? '' : source.rootText).trim() },
    branches
  }
}

/** 标题兜底：无标题时使用默认文案 */
function resolveShareTitle(title) {
  const text = String(title || '').trim()
  return text || FALLBACK_TITLE
}

/** 导出像素尺寸：designWidth 为设计像素，scale 为像素倍率 */
function resolveExportSize({ viewportWidth, device, dpr }) {
  const scale = Math.max(2, Number(dpr) || 2)
  let designWidth = Number(viewportWidth) || 393
  if (device === 'pc') designWidth = Math.max(1440, designWidth)
  return { designWidth, scale, width: Math.round(designWidth * scale), height: 0 }
}

function measurePill(text, fontSize, pillH, padX) {
  return {
    text,
    w: Math.ceil(measureText(text, fontSize) + padX * 2),
    h: pillH
  }
}

function layoutBranch(branch, theme, maxCardW) {
  const layout = theme.layout
  const padX = 14
  const innerWidth = Math.max(48, maxCardW - padX * 2)
  const fit = fitCardText(branch.text, innerWidth, theme.fonts.branch, MIN_FONT_SIZE, CARD_LINE_HEIGHT)
  const subs = branch.subs.map((sub) => measurePill(sub, theme.fonts.sub, layout.subPillH, 10))
  const cardW = Math.min(maxCardW, Math.max(96, Math.ceil(fit.width + padX * 2)))
  const blockH = fit.height + (subs.length ? layout.rowGap + subs.length * layout.subPillH : 0)
  return { branch, fit, subs, cardW, blockH }
}

/**
 * 计算分享图版式（纯设计像素坐标）。
 * @param {object} model normalizeModel 产出的模型
 * @param {object} theme resolveTheme 产出的主题
 * @param {{ designWidth: number, showWatermark?: boolean }} options
 */
function computeShareLayout(model, theme, options) {
  const layout = theme.layout
  const designWidth = Number(options.designWidth) || 393
  const contentWidth = designWidth - layout.padding * 2

  const titleFit = fitCardText(resolveShareTitle(model.title), contentWidth, theme.fonts.title, MIN_FONT_SIZE, TITLE_LINE_HEIGHT)
  const rootFit = fitCardText(model.root.text || '中心主题', layout.rootCardW - 28, theme.fonts.root, MIN_FONT_SIZE, CARD_LINE_HEIGHT)

  const rootW = layout.rootCardW
  const rootX = designWidth / 2
  const rootLeft = rootX - rootW / 2
  const rootRight = rootX + rootW / 2
  const leftMaxW = Math.max(120, rootLeft - layout.cardGap - layout.padding)
  const rightMaxW = Math.max(120, designWidth - rootRight - layout.cardGap - layout.padding)
  const mid = Math.ceil(model.branches.length / 2)
  const leftItems = model.branches.slice(0, mid).map((branch) => layoutBranch(branch, theme, leftMaxW))
  const rightItems = model.branches.slice(mid).map((branch) => layoutBranch(branch, theme, rightMaxW))
  const sideHeight = (items) => items.reduce((sum, item) => sum + item.blockH, 0) +
    Math.max(0, items.length - 1) * layout.rowGap

  const leftH = sideHeight(leftItems)
  const rightH = sideHeight(rightItems)
  const bodyH = Math.max(rootFit.height + 20, leftH, rightH)
  const titleBlockH = titleFit.height
  const footerH = 64
  const height = Math.ceil(layout.padding + titleBlockH + layout.rowGap + bodyH + footerH)

  const rootY = layout.padding + titleBlockH + layout.rowGap + bodyH / 2
  const rootH = rootFit.height + 20

  const nodes = []
  const connectors = []

  const placeSide = (items, side) => {
    let top = layout.padding + titleBlockH + layout.rowGap + (bodyH - sideHeight(items)) / 2
    items.forEach((item) => {
      const cardX = side === 'left'
        ? rootX - rootW / 2 - layout.cardGap - item.cardW
        : rootX + rootW / 2 + layout.cardGap
      const cardY = top
      const pillTop = cardY + item.fit.height + layout.rowGap
      const subs = item.subs.map((pill, index) => ({
        text: pill.text,
        x: side === 'left' ? cardX + item.cardW - pill.w : cardX,
        y: pillTop + index * layout.subPillH,
        w: pill.w,
        h: pill.h
      }))
      nodes.push({
        id: item.branch.id,
        side,
        x: cardX,
        y: cardY,
        w: item.cardW,
        h: item.fit.height,
        lines: item.fit.lines,
        fontSize: item.fit.fontSize,
        subs
      })
      const anchorX = side === 'left' ? cardX + item.cardW : cardX
      const anchorY = cardY + item.fit.height / 2
      const rootAnchorX = side === 'left' ? rootX - rootW / 2 : rootX + rootW / 2
      connectors.push({ x1: rootAnchorX, y1: rootY, x2: anchorX, y2: anchorY, side })
      top += item.blockH + layout.rowGap
    })
  }

  placeSide(leftItems, 'left')
  placeSide(rightItems, 'right')

  const qrSize = 56
  return {
    width: designWidth,
    height,
    title: {
      lines: titleFit.lines,
      fontSize: titleFit.fontSize,
      width: contentWidth,
      x: layout.padding,
      y: layout.padding,
      lineHeight: theme.fonts.title * TITLE_LINE_HEIGHT
    },
    root: {
      x: rootX - rootW / 2,
      y: rootY - rootH / 2,
      w: rootW,
      h: rootH,
      lines: rootFit.lines,
      fontSize: rootFit.fontSize
    },
    nodes,
    connectors,
    footer: {
      watermarkX: layout.padding,
      watermarkY: height - 26,
      showWatermark: options.showWatermark !== false,
      qr: { x: designWidth - layout.padding - qrSize, y: height - layout.padding - qrSize, w: qrSize, h: qrSize }
    }
  }
}

/* -------------------------------------------------------------------------- */
/* WX 段：Canvas 绘制 / 临时文件 / 分享与相册降级                                */
/* -------------------------------------------------------------------------- */

function roundedRectPath(ctx, x, y, w, h, radius) {
  const r = Math.min(radius, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function fillTextLines(ctx, lines, x, y, maxWidth, fontSize, lineHeight, color, align) {
  ctx.fillStyle = color
  ctx.font = fontSize + 'px sans-serif'
  ctx.textAlign = align || 'center'
  ctx.textBaseline = 'middle'
  lines.forEach((line, index) => {
    const lineY = y + index * lineHeight + lineHeight / 2
    ctx.fillText(line, x, lineY, maxWidth)
  })
}

function drawBackground(ctx, layout, theme) {
  ctx.fillStyle = theme.background
  ctx.fillRect(0, 0, layout.width, layout.height)
  ctx.strokeStyle = theme.gridLine
  ctx.lineWidth = 1
  const step = 28
  ctx.beginPath()
  for (let x = step; x < layout.width; x += step) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, layout.height)
  }
  for (let y = step; y < layout.height; y += step) {
    ctx.moveTo(0, y)
    ctx.lineTo(layout.width, y)
  }
  ctx.stroke()
}

function drawTitle(ctx, layout, theme) {
  const title = layout.title
  fillTextLines(
    ctx, title.lines, layout.width / 2, title.y, title.width,
    title.fontSize, title.lineHeight, theme.primaryText, 'center'
  )
}

function drawConnector(ctx, conn, theme) {
  ctx.strokeStyle = theme.lineColor
  ctx.lineWidth = 2
  ctx.beginPath()
  const midX = (conn.x1 + conn.x2) / 2
  ctx.moveTo(conn.x1, conn.y1)
  ctx.bezierCurveTo(midX, conn.y1, midX, conn.y2, conn.x2, conn.y2)
  ctx.stroke()
}

function drawRoot(ctx, root, theme) {
  roundedRectPath(ctx, root.x, root.y, root.w, root.h, theme.layout.cornerRadius)
  ctx.fillStyle = theme.rootFill
  ctx.fill()
  fillTextLines(
    ctx, root.lines, root.x + root.w / 2, root.y + 10, root.w - 20,
    root.fontSize, root.fontSize * CARD_LINE_HEIGHT, theme.rootText, 'center'
  )
}

function drawNode(ctx, node, theme) {
  roundedRectPath(ctx, node.x, node.y, node.w, node.h, 12)
  ctx.fillStyle = theme.cardFill
  ctx.fill()
  ctx.strokeStyle = theme.cardStroke
  ctx.lineWidth = 1
  ctx.stroke()
  fillTextLines(
    ctx, node.lines, node.x + node.w / 2, node.y + 6, node.w - 20,
    node.fontSize, node.fontSize * CARD_LINE_HEIGHT, theme.cardText, 'center'
  )
  node.subs.forEach((pill) => {
    roundedRectPath(ctx, pill.x, pill.y, pill.w, pill.h, pill.h / 2)
    ctx.fillStyle = theme.subPillFill
    ctx.fill()
    fillTextLines(
      ctx, [pill.text], pill.x + pill.w / 2, pill.y + pill.h / 2, pill.w - 12,
      theme.fonts.sub, theme.fonts.sub * CARD_LINE_HEIGHT, theme.subPillText, 'center'
    )
  })
}

function drawFooter(ctx, layout, theme) {
  const footer = layout.footer
  if (footer.showWatermark !== false) {
    ctx.fillStyle = theme.watermark
    ctx.font = theme.fonts.watermark + 'px sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(WATERMARK_TEXT, footer.watermarkX, footer.watermarkY)
  }

  const qr = footer.qr
  roundedRectPath(ctx, qr.x, qr.y, qr.w, qr.h, 12)
  ctx.fillStyle = theme.qrFill
  ctx.fill()
  ctx.strokeStyle = theme.qrStroke
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = theme.qrText
  ctx.font = theme.fonts.qrLabel + 'px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(QR_LABEL, qr.x + qr.w / 2, qr.y + qr.h / 2)
}

/** 在离屏 Canvas 上绘制整图（设计像素 × scale） */
function renderToCanvas(canvas, layout, theme, scale) {
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  drawBackground(ctx, layout, theme)
  drawTitle(ctx, layout, theme)
  layout.connectors.forEach((conn) => drawConnector(ctx, conn, theme))
  drawRoot(ctx, layout.root, theme)
  layout.nodes.forEach((node) => drawNode(ctx, node, theme))
  drawFooter(ctx, layout, theme)
}

function createOffscreenCanvas(width, height) {
  return wx.createOffscreenCanvas({ type: '2d', width, height })
}

function canvasToTempFile(canvas, width, height) {
  return new Promise((resolve, reject) => {
    wx.canvasToTempFilePath({
      canvas,
      width,
      height,
      success: (res) => resolve(res.tempFilePath),
      fail: reject
    })
  })
}

/**
 * 导出主流程：计算版式 → 离屏绘制 → 临时文件。
 * @returns {Promise<{ tempFilePath: string, layout: object, size: object, thumbPath: string }>}
 */
function exportShareImage({ model, themeKey, device, viewportWidth, dpr, showWatermark }) {
  const theme = resolveTheme(themeKey || DEFAULT_THEME_KEY)
  const normalized = normalizeModel(model)
  const size = resolveExportSize({ viewportWidth, device, dpr })
  const layout = computeShareLayout(normalized, theme, {
    designWidth: size.designWidth,
    showWatermark: showWatermark !== false
  })
  size.height = Math.round(layout.height * size.scale)

  const canvas = createOffscreenCanvas(size.width, size.height)
  renderToCanvas(canvas, layout, theme, size.scale)

  return canvasToTempFile(canvas, size.width, size.height).then((tempFilePath) => {
    return renderThumbnail({ model: normalized, theme, showWatermark: showWatermark !== false }).then((thumbPath) => ({
      tempFilePath,
      thumbPath,
      layout,
      size: { width: size.width, height: size.height }
    }))
  })
}

/**
 * 5:4 缩略图变换：画布已按 designWidth 建好，只做「高度超出则等比缩小 + 水平居中」。
 * 不能再乘 dpr / 2x，否则内容会被画布裁掉。
 */
function computeThumbTransform(layout, designWidth, designHeight) {
  const width = Number(designWidth) || 1000
  const height = Number(designHeight) || 800
  const fit = Math.min(1, height / Math.max(1, layout.height))
  return {
    fit,
    offsetX: Math.max(0, (width - layout.width * fit) / 2),
    offsetY: 0
  }
}

/** 5:4 转发缩略图（避免转发卡片用白底大图） */
function renderThumbnail({ model, theme, showWatermark }) {
  const normalized = normalizeModel(model)
  const designWidth = 1000
  const designHeight = Math.round(designWidth / THUMB_RATIO)
  const layout = computeShareLayout(normalized, theme, {
    designWidth,
    showWatermark: showWatermark !== false
  })
  const { fit, offsetX, offsetY } = computeThumbTransform(layout, designWidth, designHeight)
  const canvas = createOffscreenCanvas(designWidth, designHeight)
  const ctx = canvas.getContext('2d')

  // 背景先铺满整张缩略图，再按 fit 画内容，避免缩小后右侧留白。
  drawBackground(ctx, { width: designWidth, height: designHeight }, theme)
  ctx.save()
  ctx.translate(offsetX, offsetY)
  ctx.scale(fit, fit)
  drawTitle(ctx, layout, theme)
  layout.connectors.forEach((conn) => drawConnector(ctx, conn, theme))
  drawRoot(ctx, layout.root, theme)
  layout.nodes.forEach((node) => drawNode(ctx, node, theme))
  drawFooter(ctx, layout, theme)
  ctx.restore()
  return canvasToTempFile(canvas, designWidth, designHeight)
}

/* ------------------------------ 分享与相册降级 ------------------------------ */

function guideOpenSetting() {
  return new Promise((resolve) => {
    wx.showModal({
      title: '需要保存到相册的权限',
      content: '前往设置打开「保存到相册」后，即可再次导出分享图。',
      confirmText: '去设置',
      cancelText: '暂不',
      success: (res) => {
        if (res.confirm) {
          wx.openSetting({})
        }
        resolve({ status: 'setting' })
      },
      fail: () => resolve({ status: 'setting' })
    })
  })
}

function saveToAlbum(filePath) {
  return new Promise((resolve) => {
    wx.getSetting({
      success: (setting) => {
        const denied = setting.authSetting['scope.writePhotosAlbum'] === false
        if (denied) {
          guideOpenSetting().then(resolve)
          return
        }
        wx.authorize({
          scope: 'scope.writePhotosAlbum',
          success: () => doSave(filePath, resolve),
          fail: () => guideOpenSetting().then(resolve)
        })
      },
      fail: () => doSave(filePath, resolve)
    })
  })
}

function doSave(filePath, resolve) {
  wx.saveImageToPhotosAlbum({
    filePath,
    success: () => resolve({ status: 'saved' }),
    fail: (err) => {
      const denied = String((err && err.errMsg) || '').indexOf('auth') > -1
      if (denied) {
        guideOpenSetting().then(resolve)
      } else {
        resolve({ status: 'error', message: '保存失败，请稍后重试' })
      }
    }
  })
}

/**
 * 优先微信分享菜单；失败降级保存相册；相册权限拒绝引导去设置。
 * @returns {Promise<{ status: 'shared'|'saved'|'setting'|'error', message?: string }>}
 */
function shareOrSave(tempFilePath) {
  return new Promise((resolve) => {
    if (typeof wx.showShareImageMenu !== 'function') {
      saveToAlbum(tempFilePath).then(resolve)
      return
    }
    wx.showShareImageMenu({
      path: tempFilePath,
      success: () => resolve({ status: 'shared' }),
      fail: () => saveToAlbum(tempFilePath).then(resolve)
    })
  })
}

module.exports = {
  FALLBACK_TITLE,
  resolveShareTitle,
  normalizeModel,
  wrapText,
  measureText,
  fitCardText,
  resolveExportSize,
  computeShareLayout,
  exportShareImage,
  computeThumbTransform,
  shareOrSave,
  saveToAlbum,
  renderToCanvas,
  createOffscreenCanvas
}
