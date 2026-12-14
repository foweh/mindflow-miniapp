// 严格审计配置：在仓库基线规则上叠加 SonarJS 与 security 规则。
// 只用于 `npm run audit:static`，避免历史债务阻塞日常 lint。
const base = require('./eslint.config')
const sonarjs = require('eslint-plugin-sonarjs')
const security = require('eslint-plugin-security')

module.exports = [
  ...base,
  sonarjs.configs.recommended,
  security.configs.recommended,
  {
    files: ['**/*.js'],
    rules: {
      // 大厂门禁更关注可维护性与认知负担，阈值先按 20 起步。
      'sonarjs/cognitive-complexity': ['error', 20],
      'sonarjs/no-identical-functions': 'error',
      'sonarjs/no-duplicate-string': ['error', { threshold: 6 }],
      'sonarjs/no-nested-template-literals': 'warn',
      'security/detect-object-injection': 'off'
    }
  },
  {
    // 扫描器本身就要遍历用户给定目录，非字面量路径是预期行为。
    files: ['scripts/scan-secrets.js'],
    rules: {
      'security/detect-non-literal-fs-filename': 'off'
    }
  }
]