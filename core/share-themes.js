/**
 * share-themes.js —— 分享图三套视觉主题常量
 *
 * 页面与导出逻辑只引用本文件，不在方法体内写死色值。
 * 坐标单位为设计像素，导出时由 DPR 统一放大。
 */

const APP_ACCENT = '#EE7B5C'

const THEME_LIST = [
  {
    key: 'paper',
    name: '纸感米白',
    description: '米白底 · 细网格 · 暖橙点缀',
    background: '#F7F1E7',
    gridLine: 'rgba(120, 96, 70, 0.10)',
    cardFill: '#FFFFFF',
    cardStroke: '#E8DCC9',
    cardShadow: 'rgba(120, 96, 70, 0.14)',
    primaryText: '#3A3128',
    cardText: '#3A3128',
    secondaryText: '#8A7B6B',
    lineColor: '#D9C6AC',
    rootFill: APP_ACCENT,
    rootText: '#FFFFFF',
    accent: APP_ACCENT,
    subPillFill: '#F3E9D8',
    subPillText: '#6B5B48',
    watermark: 'rgba(120, 96, 70, 0.22)',
    qrFill: '#EDE3D3',
    qrStroke: '#D9C6AC',
    qrText: '#8A7B6B',
    fonts: {
      title: 22,
      root: 17,
      branch: 13,
      sub: 11,
      watermark: 10,
      qrLabel: 9
    },
    layout: {
      padding: 28,
      cardGap: 16,
      rowGap: 12,
      rootCardW: 150,
      branchCardMaxW: 168,
      subPillH: 24,
      cornerRadius: 16
    }
  },
  {
    key: 'ink',
    name: '墨绿专业',
    description: '浅底墨绿字 · 低饱和显稳重',
    background: '#EEF2EC',
    gridLine: 'rgba(46, 78, 58, 0.08)',
    cardFill: '#FFFFFF',
    cardStroke: '#CBD9C9',
    cardShadow: 'rgba(46, 78, 58, 0.12)',
    primaryText: '#24402F',
    cardText: '#24402F',
    secondaryText: '#6C8573',
    lineColor: '#B7CBB4',
    rootFill: '#2F5D43',
    rootText: '#FFFFFF',
    accent: '#3E7A58',
    subPillFill: '#E2ECDF',
    subPillText: '#3A5A44',
    watermark: 'rgba(46, 78, 58, 0.20)',
    qrFill: '#DDE8DA',
    qrStroke: '#B7CBB4',
    qrText: '#6C8573',
    fonts: {
      title: 22,
      root: 17,
      branch: 13,
      sub: 11,
      watermark: 10,
      qrLabel: 9
    },
    layout: {
      padding: 28,
      cardGap: 16,
      rowGap: 12,
      rootCardW: 150,
      branchCardMaxW: 168,
      subPillH: 24,
      cornerRadius: 16
    }
  },
  {
    key: 'warm',
    name: '暖橙主色',
    description: '主色块 + 白字 · 与 App 主题色一致',
    background: '#FBE7DF',
    gridLine: 'rgba(217, 95, 66, 0.10)',
    cardFill: APP_ACCENT,
    cardStroke: APP_ACCENT,
    cardShadow: 'rgba(217, 95, 66, 0.26)',
    primaryText: '#5C2E22',
    cardText: '#FFFFFF',
    secondaryText: '#8A5B4D',
    lineColor: 'rgba(217, 95, 66, 0.45)',
    rootFill: '#D95F42',
    rootText: '#FFFFFF',
    accent: APP_ACCENT,
    subPillFill: 'rgba(255, 255, 255, 0.4)',
    subPillText: '#5C2E22',
    watermark: 'rgba(92, 46, 34, 0.25)',
    qrFill: 'rgba(255, 255, 255, 0.4)',
    qrStroke: 'rgba(217, 95, 66, 0.35)',
    qrText: '#8A5B4D',
    fonts: {
      title: 22,
      root: 17,
      branch: 13,
      sub: 11,
      watermark: 10,
      qrLabel: 9
    },
    layout: {
      padding: 28,
      cardGap: 16,
      rowGap: 12,
      rootCardW: 150,
      branchCardMaxW: 168,
      subPillH: 24,
      cornerRadius: 16
    }
  }
]

const THEME_MAP = THEME_LIST.reduce((acc, theme) => {
  acc[theme.key] = theme
  return acc
}, {})

const DEFAULT_THEME_KEY = 'paper'

function resolveTheme(key) {
  return THEME_MAP[key] || THEME_MAP[DEFAULT_THEME_KEY]
}

module.exports = {
  APP_ACCENT,
  THEME_LIST,
  THEME_MAP,
  DEFAULT_THEME_KEY,
  resolveTheme
}
