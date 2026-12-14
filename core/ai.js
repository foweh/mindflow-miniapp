const GLM_ENDPOINT = 'https://open.bigmodel.cn/api/paas/v4/chat/completions'
const GLM_MODEL = 'glm-4.5-flash'
const KEY_STORAGE = 'mindflow_glm_key'
const REQUEST_TIMEOUT = 30000
const MAX_RETRY = 2
const RETRY_BASE_MS = 1600
const RETRY_BACKOFF_FACTOR = 3
const RETRY_BACKOFF_CAP = 8000

/** @typedef {Error & { code?: string, statusCode?: number }} AppError */

/**
 * 统一构造带业务码的错误，避免在调用点反复挂字段。
 * @param {string} message
 * @param {string} code
 * @returns {AppError}
 */
function makeError(message, code) {
  const error = /** @type {AppError} */ (new Error(message))
  error.code = code
  return error
}

function getKey() {
  try {
    return String(wx.getStorageSync(KEY_STORAGE) || '').trim()
  } catch (err) {
    return ''
  }
}

function hasKey() {
  return getKey().length > 20
}

function requestKey(reason) {
  return new Promise((resolve) => {
    wx.showModal({
      title: '连接智谱 GLM',
      content: reason || '粘贴你的智谱 API Key。Key 只保存在本机，不会写入代码仓库。',
      editable: true,
      placeholderText: '例如 191a...',
      confirmText: '保存并连接',
      cancelText: '稍后',
      success: (res) => {
        if (!res.confirm) {
          resolve('')
          return
        }
        const key = String(res.content || '').trim()
        if (key.length < 20) {
          wx.showToast({ title: 'Key 格式不完整', icon: 'none' })
          resolve('')
          return
        }
        try {
          wx.setStorageSync(KEY_STORAGE, key)
        } catch (err) {
          wx.showToast({ title: '本机存储不可用', icon: 'none' })
          resolve('')
          return
        }
        resolve(key)
      },
      fail: () => resolve('')
    })
  })
}

function ensureKey() {
  const key = getKey()
  if (key) return Promise.resolve(key)
  return requestKey().then((next) => {
    if (!next) {
      throw makeError('NO_KEY', 'NO_KEY')
    }
    return next
  })
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// 指数退避加 ±20% 抖动：避免多端同时失败后按同一节奏重试打爆接口
function backoff(attempt) {
  const base = Math.min(RETRY_BASE_MS * Math.pow(RETRY_BACKOFF_FACTOR, attempt), RETRY_BACKOFF_CAP)
  const jitter = Math.round(base * 0.2 * (Math.random() * 2 - 1))
  return Math.max(200, base + jitter)
}

function request(messages, options, attempt) {
  const retry = Number(attempt || 0)
  return ensureKey().then((key) => new Promise((resolve, reject) => {
    wx.request({
      url: GLM_ENDPOINT,
      method: 'POST',
      timeout: REQUEST_TIMEOUT,
      header: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key
      },
      data: {
        model: options && options.model ? options.model : GLM_MODEL,
        messages,
        temperature: options && options.temperature !== undefined ? options.temperature : 0.6,
        max_tokens: options && options.maxTokens ? options.maxTokens : 900,
        stream: false
      },
      success: (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          const error = makeError('GLM_HTTP_' + res.statusCode, 'HTTP')
          error.statusCode = res.statusCode
          reject(error)
          return
        }
        /** @type {any} */
        let body = res.data
        if (typeof body === 'string') {
          try {
            body = JSON.parse(body)
          } catch (err) {
            // 非 JSON 响应按空对象处理，交给下面的 GLM_EMPTY 分支报错。
            body = null
          }
        }
        body = body && typeof body === 'object' ? body : {}
        const content = body.choices && body.choices[0] &&
          body.choices[0].message && body.choices[0].message.content
        if (!content) {
          reject(makeError('GLM_EMPTY', 'EMPTY'))
          return
        }
        resolve(String(content))
      },
      fail: (err) => {
        reject(makeError(err && err.errMsg ? err.errMsg : 'GLM_NETWORK', 'NETWORK'))
      }
    })
  })).catch((err) => {
    const retryable = err && (err.code === 'NETWORK' || err.statusCode === 429 || err.statusCode >= 500)
    if (retryable && retry < MAX_RETRY) {
      return delay(backoff(retry)).then(() => request(messages, options, retry + 1))
    }
    throw err
  })
}

function extractJson(text) {
  const cleaned = String(text || '')
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) {
    throw makeError('GLM_NOT_JSON', 'NOT_JSON')
  }
  try {
    return JSON.parse(cleaned.slice(start, end + 1))
  } catch (err) {
    throw makeError('GLM_PARSE', 'PARSE')
  }
}

function cleanText(value, maxLength) {
  const text = String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-*•·+]\s*/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/^\d+[)）]\s*/, '')
    .replace(/^\d+、\s*/, '')
    .replace(/^[（(]\d+[）)]\s*/, '')
    .replace(/^[（(][一二三四五六七八九十]+[）)]\s*/, '')
    .replace(/^[一二三四五六七八九十]+、\s*/, '')
    .trim()
  return text.slice(0, maxLength || 18)
}

function pickText(item, maxLength) {
  if (item === null || item === undefined) return ''
  if (typeof item === 'string' || typeof item === 'number') {
    return cleanText(item, maxLength)
  }
  return cleanText(item.text || item.name || item.title, maxLength)
}

function asArray(value) {
  return Array.isArray(value) ? value : []
}

function normalizeMap(raw) {
  const list = Array.isArray(raw && raw.branches) ? raw.branches : asArray(raw)
  const branches = []
  list.forEach((item) => {
    const text = pickText(item, 18)
    if (!text) return
    const source = item && (item.subs || item.children || item.nodes)
    const subs = (Array.isArray(source) ? source : [])
      .map((sub) => pickText(sub, 20))
      .filter(Boolean)
      .slice(0, 5)
    branches.push({ text, subs })
  })
  if (branches.length < 2) {
    throw makeError('GLM_BRANCHES_EMPTY', 'BRANCHES_EMPTY')
  }
  return { branches: branches.slice(0, 6) }
}

function normalizeSubs(raw) {
  const list = Array.isArray(raw && raw.subs) ? raw.subs : asArray(raw && raw.children)
  const subs = list
    .map((item) => pickText(item, 20))
    .filter(Boolean)
    .slice(0, 6)
  if (subs.length < 1) {
    throw makeError('GLM_SUBS_EMPTY', 'SUBS_EMPTY')
  }
  return subs
}

function generateMap(input) {
  const title = cleanText(input && input.title, 40) || '新建思维导图'
  const style = (input && input.style) || 'logic'
  const messages = [
    {
      role: 'system',
      content: [
        '你是 MindFlow 的思维导图结构助手。',
        '只输出一个合法 JSON 对象，不要 Markdown，不要解释。',
        'JSON 格式：{"branches":[{"text":"一级分支","subs":["二级要点","二级要点"]}]}',
        '要求：4-6 个一级分支，每个分支 2-5 个二级要点；中文短句；每个要点不超过 14 个字；不要重复。'
      ].join('\n')
    },
    {
      role: 'user',
      content: '主题：' + title + '\n版式：' + style + '\n请给出这件事的完整思考框架。'
    }
  ]
  return request(messages, { temperature: 0.65, maxTokens: 1000 })
    .then((text) => normalizeMap(extractJson(text)))
}

function expandBranch(input) {
  const title = cleanText(input && input.title, 40) || '思维导图'
  const root = cleanText(input && input.root, 24) || title
  const branch = cleanText(input && input.branch, 24)
  const existing = Array.isArray(input && input.subs) ? input.subs.slice(0, 8) : []
  const prompt = cleanText(input && input.prompt, 80)
  const messages = [
    {
      role: 'system',
      content: [
        '你是 MindFlow 的思维导图扩写助手。',
        '只输出一个合法 JSON 对象，不要 Markdown，不要解释。',
        'JSON 格式：{"subs":["要点一","要点二","要点三"]}',
        '要求：3-5 个二级要点；中文短句；每个不超过 14 个字；必须和当前分支直接相关；不要重复已有内容。'
      ].join('\n')
    },
    {
      role: 'user',
      content: [
        '导图主题：' + title,
        '中心主题：' + root,
        '当前分支：' + branch,
        '已有要点：' + (existing.length ? existing.join('、') : '无'),
        '额外要求：' + (prompt || '补全这个分支的关键动作和检查点')
      ].join('\n')
    }
  ]
  return request(messages, { temperature: 0.7, maxTokens: 500 })
    .then((text) => normalizeSubs(extractJson(text)))
}

function errorMessage(err, fallback) {
  if (err && err.code === 'NO_KEY') return '请先连接 AI Key'
  if (err && err.statusCode === 429) return 'AI 排队中，请稍后重试'
  return fallback || 'AI 暂不可用'
}

module.exports = {
  getKey,
  hasKey,
  requestKey,
  ensureKey,
  extractJson,
  cleanText,
  normalizeMap,
  normalizeSubs,
  generateMap,
  expandBranch,
  errorMessage
}