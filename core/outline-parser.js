'use strict'

const MAX_CHARS = 20000

const HEADING_RE = /^(#{1,4})\s+(.+)$/
const BULLET_RE = /^[-*+]\s+(.+)$/
const ORDERED_DOTTED_RE = /^(\d+(?:\.\d+)+)[.、)]?\s+(.+)$/
const ORDERED_SIMPLE_RE = /^(\d+)[.、)]\s+(.+)$/
const CN_PAREN_RE = /^（[一二三四五六七八九十百]+）\s*(.+)$/
const CN_DUN_RE = /^[一二三四五六七八九十百]+、\s*(.+)$/
const CN_DIGIT_DUN_RE = /^\d+、\s*(.+)$/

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

function parseOrderedSegments(prefix) {
  const segments = String(prefix).split('.')
  return Math.max(1, segments.length)
}

function parseLine(rawLine) {
  const line = rawLine.trim()
  if (!line) return null

  const indentLevel = measureIndent(rawLine)
  const heading = line.match(HEADING_RE)
  if (heading) {
    return { text: stripInline(heading[2]), level: heading[1].length - 1, kind: 'heading', indentLevel }
  }

  const cnParen = line.match(CN_PAREN_RE)
  if (cnParen) {
    return { text: stripInline(cnParen[1]), level: 2, kind: 'cn-index', indentLevel }
  }

  const cnDun = line.match(CN_DUN_RE)
  if (cnDun) {
    return { text: stripInline(cnDun[1]), level: 1, kind: 'cn-index', indentLevel }
  }

  const orderedDotted = line.match(ORDERED_DOTTED_RE)
  if (orderedDotted) {
    return {
      text: stripInline(orderedDotted[2]),
      level: parseOrderedSegments(orderedDotted[1]),
      kind: 'ordered',
      indentLevel
    }
  }

  const orderedSimple = line.match(ORDERED_SIMPLE_RE)
  if (orderedSimple) {
    return { text: stripInline(orderedSimple[2]), level: 1, kind: 'ordered', indentLevel }
  }

  const digitDun = line.match(CN_DIGIT_DUN_RE)
  if (digitDun) {
    return { text: stripInline(digitDun[1]), level: 1, kind: 'ordered', indentLevel }
  }

  const bullet = line.match(BULLET_RE)
  if (bullet) {
    return { text: stripInline(bullet[1]), level: 1 + indentLevel, kind: 'bullet', indentLevel }
  }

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
    root.text = entries[0].text || fallbackRoot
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
    const child = { text: entry.text, children: [] }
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
  } catch (err) {
    return { error: '解析失败，请检查文本后重试', code: 'PARSE' }
  }
}

module.exports = { parseOutline, MAX_CHARS }
