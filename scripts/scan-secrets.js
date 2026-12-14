#!/usr/bin/env node
// 密钥硬编码扫描：在提交前拦截落库的 Token / Key。
// 只做静态正则匹配，不解析 WXML/WXSS 结构；命中即非 0 退出。
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const SKIP_DIRS = new Set(['node_modules', 'dist', 'miniapp', 'i18n', '.git'])
const SCAN_EXT = new Set(['.js', '.json', '.wxml', '.wxss', '.md', '.html'])

// 注意：这里只匹配“字面量硬编码”，动态拼接（如 'Bearer ' + key）不会命中。
const PATTERNS = [
  { name: 'GitHub Token (ghp_...)', re: /ghp_[A-Za-z0-9]{20,}/ },
  { name: 'sk- 风格密钥', re: /\bsk-[A-Za-z0-9]{16,}/ },
  { name: '智谱/GLM 风格 id.secret', re: /[0-9a-f]{32}\.[A-Za-z0-9]{8,}/ },
  { name: '硬编码 Authorization 头', re: /Authorization\s*[:=]\s*['"][^'"\s]+['"]/ }
]

function walk(dir, out) {
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch (err) {
    return
  }
  entries.forEach((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(full, out)
    } else if (SCAN_EXT.has(path.extname(entry.name))) {
      out.push(full)
    }
  })
}

function main() {
  const files = []
  walk(ROOT, files)
  const hits = []
  files.forEach((file) => {
    let text
    try {
      text = fs.readFileSync(file, 'utf8')
    } catch (err) {
      return
    }
    PATTERNS.forEach((p) => {
      const matched = text.match(p.re)
      if (matched) {
        hits.push(`${path.relative(ROOT, file)}  [${p.name}]  ${matched[0].slice(0, 6)}***`)
      }
    })
  })

  if (hits.length) {
    console.error('SECRET_SCAN_FAIL 发现疑似硬编码密钥：')
    hits.forEach((h) => console.error('  - ' + h))
    process.exit(1)
  }
  console.log(`SECRET_SCAN_OK 扫描 ${files.length} 个文件，未发现硬编码密钥`)
}

main()
