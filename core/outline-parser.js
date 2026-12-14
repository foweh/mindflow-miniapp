'use strict'

const MAX_CHARS = 20000
const MAX_ROOT_CHARS = 60
const MAX_NODE_CHARS = 200
const CN_NUMERALS = '一二三四五六七八九十百'
const HEADING_MARKS = 4

function isDigit(ch) {
  return ch >= '0' && ch <= '9'
}

function isSpace(ch) {
  return ch === ' ' || ch === '\t'
}

function matchHeading(line) {
  let level = 0
  while (level < HEADING_MARKS && line.charAt(level) === '#') level += 1
  if (!level || !isSpace(line.charAt(level))) return null
  const text = stripInline(line.slice(level + 1))
  if (!text) return null
  return { text, level: level - 1, kind: 'heading' }
}

function matchBullet(line) {
  if ('-*+'.indexOf(line.charAt(0)) === -1 || !isSpace(line.charAt(1))) return null
  const text = stripInline(line.slice(2))
  if (!text) return null
  return { text, level: 1, kind: 'bullet' }
}

function matchCnParen(line) {
  if (line.charAt(0) !== '（') return null
  const end = line.indexOf('）')
  if (end < 1) return null
  const inner = line.slice(1, end)
  if (!inner || inner.split('').some((ch) => CN_NUMERALS.indexOf(ch) === -1)) return null
  let start = end + 1
  while (isSpace(line.charAt(start))) start += 1
  const text = stripInline(line.slice(start))
  if (!text) return null
  return { text, level: 2, kind: 'cn-index' }
}

function matchCnDun(line) {
  let i = 0
  while (i < line.length && CN_NUMERALS.indexOf(line.charAt(i)) > -1) i += 1
  if (!i || line.charAt(i) !== '、') return null
  i += 1
  while (isSpace(line.charAt(i))) i += 1
  const text = stripInline(line.slice(i))
  if (!text) return null
  return { text, level: 1, kind: 'cn-index' }
}

function skipDigits(line, start) {
  let i = start
  while (i < line.length && isDigit(line.charAt(i))) i += 1
  return i
}

function consumeOrderedDelimiter(line, start, level) {
  const ch = line.charAt(start)
  if (level === 1) {
    if (ch !== '.' && ch !== '、' && ch !== ')') return -1
    let i = start + 1
    if (ch === '、') {
      while (isSpace(line.charAt(i))) i += 1
    } else if (!isSpace(line.charAt(i))) {
      return -1
    }
    return i
  }
  if (ch === '.' || ch === '、' || ch === ')') {
    return isSpace(line.charAt(start + 1)) ? start + 1 : -1
  }
  return isSpace(ch) ? start : -1
}

function matchOrdered(line) {
  let i = skipDigits(line, 0)
  if (!i) return null
  let level = 1
  while (line.charAt(i) === '.' && isDigit(line.charAt(i + 1))) {
    level += 1
    i = skipDigits(line, i + 2)
  }
  i = consumeOrderedDelimiter(line, i, level)
  if (i < 0) return null
  const text = stripInline(line.slice(i))
  if (!text) return null
  return { text, level, kind: 'ordered' }
}

const KIND_LABEL = {
  heading: 'markdown',
  bullet: 'bullet',
  ordered: 'ordered',
  'cn-index': 'cn-index',
  paragraph: 'paragraph'
}

function normalizeText(text) {
  return String(text == null ? '' : text)
    .replace(/\r\n?/g, '\n')
    .replace(/\u3000/g, ' ')
}

function stripInline(text) {
  return String(text)
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function measureIndent(line) {
  const expanded = line.replace(/\t/g, '  ')
  const matched = expanded.match(/^ */)
  const spaces = matched ? matched[0].length : 0
  return Math.floor(spaces / 2)
}

function parseLine(rawLine) {
  const line = rawLine.trim()
  if (!line) return null

  const indentLevel = measureIndent(rawLine)
  const match = matchHeading(line) ||
    matchCnParen(line) ||
    matchCnDun(line) ||
    matchOrdered(line) ||
    matchBullet(line)

  if (match) return Object.assign({ indentLevel }, match)

  const text = stripInline(line)
  return text ? { text, level: 1 + indentLevel, kind: 'paragraph', indentLevel } : null
}

function countNodes(root) {
  let total = 0
  const walk = (node) => {
    total += 1
    ;(node.children || []).forEach(walk)
  }
  walk(root)
  return total
}

function treeDepth(root) {
  let depth = 0
  const walk = (node, level) => {
    depth = Math.max(depth, level)
    ;(node.children || []).forEach((child) => walk(child, level + 1))
  }
  walk(root, 0)
  return depth
}

function dominantFormat(entries) {
  const tally = {}
  entries.forEach((entry) => {
    tally[entry.kind] = (tally[entry.kind] || 0) + 1
  })
  let best = 'paragraph'
  let bestCount = 0
  Object.keys(tally).forEach((kind) => {
    if (tally[kind] > bestCount) {
      best = kind
      bestCount = tally[kind]
    }
  })
  return KIND_LABEL[best] || 'paragraph'
}

function alignBulletLevels(entries) {
  let structuralLevel = -1
  entries.forEach((entry) => {
    if (entry.kind === 'heading' || entry.kind === 'ordered' || entry.kind === 'cn-index') {
      structuralLevel = entry.level
    } else if (entry.kind === 'bullet' && entry.indentLevel === 0) {
      entry.level = structuralLevel >= 0 ? structuralLevel + 1 : 1
    }
  })
}

function buildTree(entries, fallbackRoot) {
  const root = { text: fallbackRoot, children: [] }
  let cursor = 0

  if (entries.length && entries[0].kind === 'heading' && entries[0].level === 0) {
    root.text = String(entries[0].text || fallbackRoot).slice(0, MAX_ROOT_CHARS)
    cursor = 1
  }

  alignBulletLevels(entries.slice(cursor))

  const stack = [{ node: root, level: -1 }]
  for (; cursor < entries.length; cursor += 1) {
    const entry = entries[cursor]
    const level = Math.max(0, entry.level)
    while (stack.length > 1 && stack[stack.length - 1].level >= level) {
      stack.pop()
    }
    const parent = stack[stack.length - 1].node
    const child = { text: String(entry.text).slice(0, MAX_NODE_CHARS), children: [] }
    parent.children.push(child)
    stack.push({ node: child, level })
  }

  return root
}

function parseOutline(text, options) {
  const opts = options || {}
  const maxChars = Number(opts.maxChars) || MAX_CHARS
  const fallbackRoot = opts.rootText || '新建思维导图'

  try {
    const normalized = normalizeText(text)
    if (!normalized.trim()) {
      return { error: '输入内容为空，请粘贴大纲、会议记录或课程笔记', code: 'EMPTY' }
    }
    if (normalized.length > maxChars) {
      return { error: '内容超过上限 ' + maxChars + ' 字，请分段粘贴后再生成', code: 'TOO_LONG' }
    }

    const rawLines = normalized.split('\n')
    const entries = []
    rawLines.forEach((rawLine) => {
      const entry = parseLine(rawLine)
      if (entry) entries.push(entry)
    })

    if (!entries.length) {
      return { error: '没识别到可解析的内容，请检查文本后重试', code: 'NO_VALID' }
    }

    const root = buildTree(entries, fallbackRoot)
    const stats = {
      lines: entries.length,
      nodes: countNodes(root),
      depth: treeDepth(root),
      format: dominantFormat(entries)
    }
    return { root, stats }
  } catch {
    // 解析器对任意用户输入都不能抛到页面层，统一转成可展示的错误码。
    return { error: '解析失败，请检查文本后重试', code: 'PARSE' }
  }
}

module.exports = { parseOutline, MAX_CHARS }
