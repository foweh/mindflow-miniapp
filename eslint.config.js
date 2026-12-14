// ESLint 9 flat config（工具链配置随仓库走，可直接 `npm run lint`）
// 通用 JS 规则对齐 ai-dev-protocol 协议仓库；小程序全局变量在此补齐，避免 no-undef 误报。
const js = require('@eslint/js')
const globals = require('globals')

// 小程序运行时与 CommonJS 模块全局
const miniappGlobals = {
  wx: 'readonly',
  App: 'readonly',
  Page: 'readonly',
  Component: 'readonly',
  Behavior: 'readonly',
  getApp: 'readonly',
  getCurrentPages: 'readonly',
  requirePlugin: 'readonly',
  require: 'readonly',
  module: 'readonly',
  exports: 'readonly',
  __dirname: 'readonly',
  __filename: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  setInterval: 'readonly',
  clearInterval: 'readonly',
  console: 'readonly'
}

module.exports = [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'miniapp/**',
      'i18n/**',
      'server/node_modules/**',
      'preview.html'
    ]
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: miniappGlobals
    },
    rules: {
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', caughtErrors: 'none' }
      ],
      'no-undef': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'error',
      // 允许空 catch（业务上刻意兜底静默），但不允许其它空块
      'no-empty': ['error', { allowEmptyCatch: true }],
      // 小程序端禁止遗留 console.log；server 端在下一规则里放开
      'no-console': ['warn', { allow: ['warn', 'error'] }]
    }
  },
  {
    files: ['scripts/**/*.js'],
    languageOptions: {
      globals: { ...globals.node }
    },
    rules: {
      'no-console': 'off'
    }
  },
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      globals: { ...globals.node }
    },
    rules: {
      'no-console': 'off'
    }
  },
  {
    files: ['server/**/*.js'],
    languageOptions: {
      globals: { ...globals.node }
    },
    rules: {
      'no-console': 'off'
    }
  }
]
