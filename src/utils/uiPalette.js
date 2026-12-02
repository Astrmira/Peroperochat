


// 远程 infOS 主题色板：浅色采用纯净极简白，暗色保持克制中性深灰。
export const journalThemes = {
  light: { label: '简洁浅色', page: '#ffffff', paper: '#ffffff', inset: '#f2f3f5', raised: '#ffffff', ink: '#1f2329', muted: '#646c79', line: '#e6e8ec', shelf: '#d6dbe4', accent: '#3b5ccc', tint: '#eef2ff', on: '#ffffff', secondary: '#c86b8b',
    roles: { blue: ['#3b5ccc','#edf2ff'], violet: ['#6f52a6','#f3effb'], rose: ['#a84c6c','#f7dce8'], mint: ['#2a6f5e','#e7f5f0'], amber: ['#9a5b13','#fef3de'] } },
  dark: { label: '标准暗色', page: '#16181d', paper: '#1f2229', inset: '#262a33', raised: '#2b303a', ink: '#eceff4', muted: '#98a2b3', line: '#323743', shelf: '#0d0f13', accent: '#9cb4ff', tint: '#2a334a', on: '#182033', secondary: '#e49db4',
    roles: { blue: ['#9cb4ff','#2a334a'], violet: ['#cbb0f0','#332c42'], rose: ['#eaa9be','#452d3a'], mint: ['#9cd6bc','#243934'], amber: ['#ebc083','#423629'] } },
}
export const roomThemes = {
  light: {
    label: '标准浅色', page: '#f3f6fc', paper: '#ffffff', inset: '#edf1fa', raised: '#fafbff',
    ink: '#27334f', muted: '#596781', line: '#d9e2f0', shelf: '#cbd8eb',
    accent: '#485fb0', tint: '#e7edff', on: '#ffffff', secondary: '#aa527e',
    roles: { blue: ['#3a66a3', '#e4efff'], violet: ['#7257a4', '#f0eafb'], rose: ['#9b4774', '#fce9f2'], mint: ['#276d69', '#def3ef'], amber: ['#875c26', '#fff1d8'] },
  },
  dark: {
    label: '标准暗色', page: '#161d31', paper: '#222c44', inset: '#1b243a', raised: '#29344d',
    ink: '#ecf1ff', muted: '#b2bfd8', line: '#394662', shelf: '#0f1525',
    accent: '#aabfff', tint: '#323f68', on: '#182341', secondary: '#efa3c8',
    roles: { blue: ['#adcaff', '#2b405e'], violet: ['#c9b4f3', '#3c3455'], rose: ['#efafcf', '#493149'], mint: ['#96d7ca', '#263f42'], amber: ['#ecc58a', '#443b35'] },
  },
}

/** @param {string} mode @param {typeof roomThemes} themes */
export function setThemeChrome(mode, themes) {
  const palette = mode === 'dark' ? themes.dark : themes.light
  document.documentElement.style.colorScheme = mode === 'dark' ? 'dark' : 'light'
  document.documentElement.style.setProperty('--journal-window', palette.page)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palette.page)
}
/** @param {string} mode @param {typeof roomThemes} themes */
export function themeVariables(mode, themes) {
  const p = mode === 'dark' ? themes.dark : themes.light
  const vars = Object.fromEntries(['page','paper','inset','raised','ink','muted','line','shelf'].map(key => ['--ui-neutral-' + key, p[key]]))
  for (const [role, [ink, wash]] of Object.entries(p.roles)) {
    vars['--ui-' + role] = ink
    vars['--ui-' + role + '-soft'] = wash
    vars['--ui-' + role + '-edge'] = `color-mix(in srgb, ${ink} 32%, ${p.paper})`
  }
  return { ...vars, '--ui-neutral-on-accent': p.on, '--accent': p.accent, '--accent-secondary': p.secondary, '--tint': p.tint,
    '--remote-accent': p.accent, '--remote-tint': p.tint, '--room-accent': p.accent, '--local-accent': p.accent, '--local-wash': p.tint, '--local-ink': p.ink,
  }
}
