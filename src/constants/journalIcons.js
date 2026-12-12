const line = d => `<path d="${d}"/>`
const face = d => `<path class="glyph-face" d="${d}"/>`
const solid = d => `<path class="glyph-solid" d="${d}"/>`
const detail = d => `<path class="glyph-detail" d="${d}"/>`

const shapes = {
  mind: face('M6.5 21v-4.6a8 8 0 1 1 13.1-6.2l1.6 3.1a.8.8 0 0 1-.7 1.2h-1.7v2.8a1.7 1.7 0 0 1-1.7 1.7h-3.2v2Z')
    + solid('m11.6 5.7 1.2 2.8 2.7 1.2-2.7 1.2-1.2 2.8-1.2-2.8-2.7-1.2 2.7-1.2Z'),
  plugin: face('M4 9h4V7a3 3 0 1 1 6 0v2h4a1.5 1.5 0 0 1 1.5 1.5V14h-1.3a2.3 2.3 0 0 0 0 4.6h1.3V20a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2v-8.5A1.5 1.5 0 0 1 4 9Z'),

  clock: face('M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z') + detail('M12 6.8v5.5l3.5 2.2'),
  screen: face('M4.8 3.7h14.4a2 2 0 0 1 2 2v9.6a2 2 0 0 1-2 2H4.8a2 2 0 0 1-2-2V5.7a2 2 0 0 1 2-2Z')
    + line('M12 17.5v3m-4.7.2h9.4') + detail('M3.4 13.5h17.2'),
  phone: face('M8.3 2.5h7.4a2.5 2.5 0 0 1 2.5 2.5v14a2.5 2.5 0 0 1-2.5 2.5H8.3A2.5 2.5 0 0 1 5.8 19V5a2.5 2.5 0 0 1 2.5-2.5Z')
    + detail('M10 5.1h4M11 18.5h2'),
  empty: face('m3.1 13.8 3.7-8.6h10.4l3.7 8.6v4.8a1.5 1.5 0 0 1-1.5 1.5H4.6a1.5 1.5 0 0 1-1.5-1.5Z')
    + detail('M3.6 13.4h5l1.5 2.5h3.8l1.5-2.5h5'),
  bow: face('M9.8 13.2 6.6 21l5.4-2.4 5.4 2.4-3.2-7.8Z')
    + face('M10.5 9c-2.1-1.8-5-3.5-7.9-4.2v12.3c3-.6 5.7-2 7.9-3.7Zm3 0c2.1-1.8 5-3.5 7.9-4.2v12.3c-3-.6-5.7-2-7.9-3.7Z')
    + solid('M10.7 8h2.6a1 1 0 0 1 1 1v4.6a1 1 0 0 1-1 1h-2.6a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z'),

  signal: solid('M2 15.3h3.3v5H2Zm5.5-3.8h3.3v8.8H7.5ZM13 7.7h3.3v12.6H13Zm5.5-4h3.3v16.6h-3.3Z'),
  wifi: line('M2.8 8.5a14.6 14.6 0 0 1 18.4 0M6 12.4a9.4 9.4 0 0 1 12 0m-8.6 3.8a4.4 4.4 0 0 1 5.2 0')
    + solid('M13.4 19.4a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 1 1 2.8 0Z'),
  battery: line('M3.5 6.5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-14a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm18.8 3.7v3.6')
    + solid('M4 9h12v6H4Z')
}

export function journalIcon(name) { return Object.hasOwn(shapes, name) ? shapes[name] : '' }
