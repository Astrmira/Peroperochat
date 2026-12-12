// 两种模式共用操作图标，角色标识、心流和装饰仍使用原创图形。
import { journalIcon } from './journalIcons'
import { keylineIcon } from './keylineIcons'

const paths = {
  'tool-lock': '<rect class="icon-wash" x="4" y="10" width="16" height="12" rx="4"/><rect x="4" y="10" width="16" height="12" rx="4"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v3"/>',
  'tool-off': '<circle class="icon-wash" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
  archive: '<rect class="icon-wash" x="3" y="4" width="18" height="5" rx="2"/><path d="M5 9v11h14V9"/><rect x="3" y="4" width="18" height="5" rx="2"/><path d="M10 13h4m-4 4h4"/>',
  restore: '<path class="icon-wash" d="M5 11h14v10H5Z"/><path d="M5 11v10h14V11M12 15V3m-4 4 4-4 4 4M8 17h8"/>',
  audio: '<path class="icon-wash" d="m10 4-5 4H2v8h3l5 4Z"/><path d="m10 4-5 4H2v8h3l5 4Zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  queue: '<rect class="icon-wash" x="3" y="8" width="18" height="13" rx="3"/><rect x="3" y="8" width="18" height="13" rx="3"/><path d="M5 5h14M7 2h10m-10 11h6m-6 4h4m5-5 3 3-3 3"/>',
  star: '<path class="icon-wash" d="m12 2 2.8 6.2 6.7.8-5 4.8 1.4 6.7-5.9-3.3-5.9 3.3 1.4-6.7-5-4.8 6.7-.8Z"/><path d="m12 2 2.8 6.2 6.7.8-5 4.8 1.4 6.7-5.9-3.3-5.9 3.3 1.4-6.7-5-4.8 6.7-.8Z"/>',
}
const aliases = {
  palette: 'theme', files: 'library', folder: 'library', brain: 'mind', tools: 'tool', remote: 'connection',
  diary: 'notebook', gear: 'settings', group: 'people', 'model-chip': 'model', 'model-thought': 'thought',
  'reply-length': 'document', 'context-window': 'model', sampling: 'sun', filter: 'tuning', sliders: 'tuning',
  arrow: 'next', voice: 'mic', volume: 'audio', pulse: 'stream', collapse: 'shrink', skills: 'skill',
}
export function softIcon(name) {
  const key = Object.hasOwn(aliases, name) ? aliases[name] : name
  return keylineIcon(key) || journalIcon(key) || (Object.hasOwn(paths, key) ? paths[key] : '')
}
