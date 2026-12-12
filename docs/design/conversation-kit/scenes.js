const dialogue = (() => {
  const art = '../standard-themes/art/'
  const images = '../../../public/'
  const people = {
    pero: { name: '佩诺拉', shade: 'blue', src: art + 'pero-sketch.webp' },
    nana: { name: 'Nana', shade: 'iris', src: images + 'avatars/nana.jpg' },
    pudding: { name: '布丁', shade: 'honey' },
    me: { name: '你', shade: 'pink' }
  }
  const rooms = {
    living: ['sunlit-room', 'pero-night-room'],
    study: ['pero-twilight-room', 'nana-twilight-room'],
    bed: ['nana-day-room', 'moonlit-room']
  }
  const sets = {
    talk: ['main', 'side', 'living'],
    read: ['rich', 'process', 'press'],
    manage: ['threads', 'settings', 'composer'],
    house: ['rooms', 'roomInfo', 'mention'],
    motion: ['writing', 'working', 'round']
  }
  const scenes = {
    main: ['主对话', 'main'], side: ['侧对话', 'side'], living: ['据点群聊', 'living'],
    rich: ['富文本', 'rich'], process: ['思考与工具', 'side', 'expanded'], press: ['长按消息', 'main', 'popover'],
    threads: ['会话列表', 'main', 'threads'], settings: ['侧对话设置', 'side', 'settings'], composer: ['输入区菜单', 'main', 'plus'],
    rooms: ['据点总览', 'living', 'rooms'], roomInfo: ['房间设置', 'living', 'roomInfo'], mention: ['提及成员', 'living', 'mention'],
    writing: ['流式回复', 'main', 'play'], working: ['工具执行', 'side', 'play'], round: ['多人接话', 'living', 'play'],
    empty: ['空房间', 'bed'], offline: ['离线草稿', 'main', 'offline'], fail: ['部分回复失败', 'living', 'failed']
  }
  const notes = {
    talk: '点主对话头像切换话题，点右上角「…」展开操作',
    read: '点开思考、工具步骤或文件。长按气泡查看操作',
    manage: '切换话题、修改当前会话偏好，或打开输入区菜单',
    house: '可切换房间、移动成员、@ 指定角色。各房间保留独立草稿',
    motion: '点播放键重播。上滑阅读时，新消息不会抢走当前位置'
  }
  const paths = {
    menu: 'M3 6h18M3 12h14M3 18h18',
    copy: 'M9 8h10q2 0 2 2v9q0 2-2 2H10q-2 0-2-2V10q0-2 2-2M5 16a2 2 0 0 1-2-2V5q0-2 2-2h9a2 2 0 0 1 2 2',
    edit: 'm4 16 12-12q1.5-1.5 3 0l1 1q1.5 1.5 0 3L8 20l-5 1zM14 6l4 4M12 21h9',
    quote: 'M10 5 3 12l7 7v-4c6 0 9 1 11 5q0-11-11-11z',
    trash: 'M3 6h18M9 6V3h6v3M5.5 6l1 15h11l1-15M10 10v7m4-7v7',
    expand: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
    shrink: 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
    search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 5.5 5 5',
    sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
    moon: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11ZM17 3v6m-3-3h6',
    refresh: 'M20 9a8.3 8.3 0 1 0-.6 8M20 3v6h-6',
    star: 'm10 4 2.4 6.5L19 13l-6.6 2.5L10 22l-2.4-6.5L1 13l6.6-2.5ZM19 2v6m-3-3h6',
    pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    alert: 'M12 8v5m0 3v.2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
    image: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm0 14 4-4 2.5 2 4.5-5 5 5M10 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
    play: 'M6 4a1 1 0 0 1 1.5-.9l13 8a1 1 0 0 1 0 1.8l-13 8A1 1 0 0 1 6 20Z',
    pause: 'M8 5v14m8-14v14',
    stop: 'M7 5h10q2 0 2 2v10q0 2-2 2H7q-2 0-2-2V7q0-2 2-2Z',
    undo: 'M4 4v6h6M4 10a8.5 8.5 0 1 1 2 8m6-11v5l3 2',
    at: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM16 8v6a2.5 2.5 0 0 0 5 0v-2a9 9 0 1 0-4 7.5',
    fold: 'M6 9l6 6 6-6',
    code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16'
  }
  function icon(name, tone = '') {
    const svg = name === 'more' ? '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>'
      : paths[name] ? `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
        : studyIcon(name === 'document' ? 'file' : name)
    return previewGlyph(name, svg, tone)
  }
  const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  const btn = (action, inner, cls = '', label = '') => `<button type="button" data-do="${action}" class="${cls}"${label ? ` aria-label="${esc(label)}" title="${esc(label)}"` : ''}>${inner}</button>`
  const ib = (action, symbol, label, cls = '') => btn(action, icon(symbol), `icon-btn ${cls}`, label)
  const row = (action, symbol, tone, text, value = '') => btn(action, `${icon(symbol, tone)}<span class="row-title">${esc(text)}</span><span class="row-value">${esc(value)}</span>${icon('next')}`, `row ${tone === 'red' ? 'warn' : ''}`)
  const section = (title, content, aside = '') => `<section class="group"><div class="section-title"><h2>${esc(title)}</h2>${aside}</div>${content}</section>`
  const avatar = id => `<span class="face ${id}">${people[id].src ? `<img src="${people[id].src}" alt="">` : `<svg viewBox="0 0 40 40" aria-hidden="true"><path fill="#ffd6a1" d="M0 0H40V40H0Z"/><path fill="#fff4d9" d="M5 25 7 9Q8 6 15 14Q20 12 25 14Q34 4 33 11L35 25Q34 35 20 35T5 25"/><path stroke="#8e5747" d="M13 22v2m14-2v2m-10 3q3 3 6 0" stroke-linecap="round" stroke-width="2" fill="none"/></svg>`}</span>`
  const roomArt = room => {
    const pair = rooms[room.art] || rooms.living
    return `<picture class="room-art"><img class="day" alt="" src="${images}companion/${pair[0]}.png"><img class="night" alt="" src="${images}companion/${pair[1]}.png"></picture>`
  }
  const cluster = ids => `<span class="faces">${ids.map(avatar).join('')}</span>`
  const clock = () => new Date().toLocaleTimeString('zh-CN', {hour: '2-digit', minute: '2-digit', hour12: false})
  const modes = ['单聊', '极简', '聊天', '工作']
  const picks = {
    mode: modes, model: ['豆包', 'DeepSeek V4 Flash', 'Gemini 3 Pro'], effort: ['默认', '关闭', '低', '中', '高']
  }
  const modeNotes = ['直接对话，暂停扩展工具与技能', '保留基础能力，暂停技能', '日常对话，按需使用工具与技能', '适合多步任务']
  function makeThread(kind, title, options = {}) {
    return {
      kind, title, messages: [], draft: '', attachments: [], mention: '', quote: null, position: null,
      mode: '聊天', model: '豆包', effort: '默认', tools: [true, true, false], skills: [true, false],
      ...options
    }
  }
  const route = [
    ['16:00', '柳桥', '走背阴的河岸，慢慢逛。'],
    ['16:40', '旧书店', '翻翻画册，坐窗边歇一会儿。'],
    ['17:30', '河堤', '带一杯热茶，等天变成粉色。']
  ]
  const code = `const sky = ['#819DED', '#F5B4CB']\nconst evening = sky.join(', ')`
  const traceSteps = [
    ['notebook', 'iris', '读取出行偏好', '82 ms', '找到两条偏好', '喜欢安静的路线，步行不超过两小时。', 'memory_search', { query: '散步偏好' }],
    ['search', 'blue', '查询书店营业时间', '1.2 s', '没收到回应', '查询超时，已改用店铺公告。', 'web_search', { query: '柳桥旧书店 周六' }],
    ['document', 'mint', '查看店铺公告', '340 ms', '周六营业至 18:00', '最后入店时间为 17:30。', 'read_file', { name: '旧书店公告.txt' }]
  ]
  function initial() {
    return {
      main: makeThread('main', '佩诺拉', { messages: [
        { from: 'pero', text: '要不要出门透透气？今天的云好像棉花糖呀。', time: '16:08' },
        { from: 'me', text: '好啊，想找个人少的地方走走。', time: '16:09' },
        { from: 'pero', text: '那就去柳桥吧！沿着河边走，拐个弯就是你喜欢的那家旧书店。', type: 'photo', time: '16:09' }
      ] }),
      side: makeThread('side', '周末散步路线', { mode: '工作', model: 'DeepSeek V4 Flash', effort: '高', messages: [
        { from: 'me', text: '周六下午只有两小时，安排一条从柳桥出发的散步路线吧。', time: '16:12' },
        { from: 'pero', type: 'plan', trace: true, text: '两小时，沿河慢慢走', time: '16:12' }
      ] }),
      rich: makeThread('side', '晚霞配色手记', { messages: [
        { from: 'me', text: '把晚霞变成一组网页配色呢？', time: '17:28' },
        { from: 'pero', type: 'rich', text: '把傍晚的天空装进口袋', time: '17:28' }
      ] }),
      living: makeThread('room', '客厅', { team: ['pero', 'nana'], art: 'living', environment: '晴朗的午后', messages: [
        { from: 'nana', text: '窗边的光刚刚好。要不要把今天的茶会搬到阳台？', time: '15:46' },
        { from: 'me', mention: 'all', text: '好呀，你们想吃什么？', time: '15:47' },
        { from: 'pero', text: '草莓蛋糕！最大的那颗草莓要留给我喔。', time: '15:47' },
        { from: 'nana', quote: { name: '佩诺拉', text: '最大的那颗草莓要留给我喔。' }, text: '那我来泡茶，给你配一杯伯爵红茶怎么样？', time: '15:48' }
      ] }),
      study: makeThread('room', '书房', { team: ['pudding'], art: 'study', environment: '窗边有微风', messages: [
        { from: 'pudding', text: '我在书架后面找到了一张旧明信片！', time: '14:05' }
      ] }),
      bed: makeThread('room', '卧室', { team: [], art: 'bed', environment: '暖黄的床头灯' })
    }
  }
  // 摘要、步骤和原始数据分三级呈现，默认只占一行。
  function fold(key, head, content, open = false, cls = '') {
    return `<div class="fold ${cls}"><button data-do="fold:${key}" aria-expanded="${open}">${head}${icon('fold')}</button>
      <div class="fold-body" ${open ? '' : 'inert'}><div>${content}</div></div></div>`
  }
  function process(expanded = false) {
    const steps = traceSteps.map(([symbol, tone, name, cost, result, note, tool, args], i) => {
      const output = [{ matches: 2 }, { error: 'timeout' }, { lastEntry: '17:30', close: '18:00' }][i]
      const raw = `<pre>${esc(tool)}\n${esc(JSON.stringify(args, null, 2))}\n\n返回\n${esc(JSON.stringify(output, null, 2))}</pre>`
      const detail = `<div class="step-result"><strong>${result}</strong><p>${note}</p>${fold(`raw${i}`, '参数与返回', raw, false, 'raw')}</div>`
      return fold(`tool${i}`, `${icon(symbol, tone)}<span>${name}</span><time>${cost}</time>${icon(i === 1 ? 'alert' : 'check', i === 1 ? 'honey' : 'mint')}`, detail, expanded && i === 1, 'step')
    }).join('')
    const body = `<div class="steps">${fold('reason', `${icon('thought', 'iris')}<span>思考摘要</span><time>4.2 s</time>`, '<p class="reason">先留出逛书店的时间，再按两小时的上限安排步行，尽量避开热闹的主街。</p>', expanded, 'step')}${steps}</div>`
    return fold('process', `${icon('star', 'iris')}<span>思考 4.2 秒</span><b>·</b><span>3 次工具调用</span>${icon('alert', 'honey')}`, body, expanded, 'process')
  }
  function plan() {
    return `<ol class="walk">${route.map(([time, place, text]) => `<li><time>${time}</time><div><strong>${place}</strong><p>${text}</p></div></li>`).join('')}</ol>
      <blockquote>旧书店周六 <strong>18:00</strong> 打烊，记得先去书店。${btn('sheet:source', '1', 'cite', '查看来源')}</blockquote>
      ${btn('sheet:file', `${icon('document', 'blue')}<span>周六散步.md</span>${icon('next')}`, 'attachment')}`
  }
  function rich() {
    return `<p>用雾蓝做底，留一点<strong>草莓粉</strong>给最后一缕光。</p>
      <blockquote>日落前几分钟，最漂亮的是两种颜色交界的地方。</blockquote>
      <h4>两种主色</h4>
      <div class="table-scroll"><table><thead><tr><th>颜色</th><th>色值</th><th>用途</th></tr></thead><tbody>
        <tr><td><i class="sky"></i>雾蓝</td><td><code>#819DED</code></td><td>天幕</td></tr>
        <tr><td><i class="rose"></i>草莓粉</td><td><code>#F5B4CB</code></td><td>余晖</td></tr>
      </tbody></table></div>
      <h4>把它们放进 <code>sky</code></h4>
      <div class="snippet"><div>JavaScript${ib('code', 'copy', '复制代码')}</div>
      <pre><code><b>const</b> sky = [<em>'#819DED'</em>, <em>'#F5B4CB'</em>]
<b>const</b> evening = sky.<i>join</i>(<em>', '</em>)</code></pre></div>
      <ul><li>让蓝色占画面的上半部。</li><li>粉色从底边慢慢晕开。</li></ul>`
  }
  function messageText(m) {
    if (m.type === 'plan') return [m.text, ...route.map(stop => stop.join(' ')), '旧书店周六 18:00 打烊，记得先去书店。'].join('\n')
    if (m.type === 'rich') return `${m.text}\n用雾蓝做底，留一点草莓粉给最后一缕光。\n日落前几分钟，最漂亮的是两种颜色交界的地方。\n雾蓝 #819DED · 天幕\n草莓粉 #F5B4CB · 余晖\n${code}\n让蓝色占画面的上半部。\n粉色从底边慢慢晕开。`
    return [m.text, ...((m.attachments || []).map(file => file.name))].filter(Boolean).join('\n')
  }
  function fileLabel(file) {
    return `<span class="file-label"><strong>${esc(file.name)}</strong><small>${file.size}</small></span>`
  }
  function attachedFile(file, index, draft = false) {
    const thumb = file.url ? `<img src="${file.url}" alt="${esc(file.name)}">` : icon('document', 'iris')
    const photo = file.url && !draft
    return btn(`preview:${index}`, thumb + (photo ? icon('expand') : fileLabel(file)),
      photo ? 'photo' : 'file-card', `查看${file.name}`)
  }
  const quote = q => `<div class="quoted"><strong>${esc(q.name)}</strong><span>${esc(q.text)}</span></div>`
  const mentionName = id => id === 'all' ? '全体成员' : people[id]?.name || '自动选择'
  const picture = `<img src="${art}willow-bridge.webp" width="800" height="534" alt="柳树下的石桥和河畔书店">`
  const dots = '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>'
  function turn(m, i, thread, expanded = false) {
    const group = thread.kind === 'room'
    const mine = m.from === 'me'
    const author = people[m.from]
    const long = m.type === 'plan' || m.type === 'rich'
    const content = long ? `<div class="prose"><h3>${esc(m.text)}</h3>${m.type === 'plan' ? plan() : rich()}</div>`
      : `${m.quote ? quote(m.quote) : ''}<p class="words">${m.mention ? `<strong>@${mentionName(m.mention)} </strong>` : ''}${esc(m.text)}</p>
        ${m.type === 'photo' ? btn('sheet:image', picture + icon('expand'), 'photo', '放大柳桥插画') : ''}
        ${m.attachments?.map((file, index) => attachedFile(file, index)).join('') || ''}
        ${m.type === 'photo' && !mine ? `<div class="aside">${icon('bow', 'pink')}悄悄把地图摊开</div>` : ''}`
    const showTools = !mine && !group && (i >= thread.messages.length - 1 || long)
    const meta = showTools ? `<footer class="message-actions">
      ${ib(`copy:${i}`, 'copy', '复制正文')}${ib(`reroll:${i}`, 'refresh', '重新生成')}${ib(`menu:${i}`, 'more', '消息操作')}<time>${esc(m.time)}</time></footer>` : ''
    return `<article class="turn ${mine ? 'mine' : 'theirs'} ${long ? 'long' : ''}" data-id="${i}">
      ${!mine && group ? btn(`ping:${m.from}`, avatar(m.from), 'speaker', `提及${author.name}`) : ''}
      <div class="utterance">
        ${!mine && group ? `<header><b class="${author.shade}">${author.name}</b><time>${m.time}</time></header>` : ''}
        ${m.trace ? process(expanded) : ''}
        <div class="bubble" tabindex="0" aria-label="${author.name}的消息">${content}</div>
        ${meta}
      </div></article>`
  }
  const scenePage = {threads: '会话列表', settings: '会话设置', rooms: '我的据点', roomInfo: '房间设置', tools: '工具管理', skills: '技能管理'}
  const field = (key, name, value, placeholder = '', multiple = false) => `<label class="field"><span class="label-line">${esc(name)}</span><span class="control">${multiple
    ? `<textarea name="${key}" rows="4" required maxlength="8000" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`
    : `<input name="${key}" value="${esc(value)}" required maxlength="48" placeholder="${esc(placeholder)}" autocomplete="off">`}</span></label>`
  function hub(data, active, roomList) {
    const entries = Object.entries(data)
    const names = entries.filter(([, t]) => t.kind === 'room')
    const links = entries.filter(([, t]) => t.kind !== 'room')
    const label = roomList ? '房间' : '对话'
    const search = `<label class="control search">${icon('search')}<input type="search" data-find aria-label="搜索${label}" placeholder="搜索${label}" autocomplete="off"></label>`
    const add = btn(`sheet:${roomList ? 'newRoom' : 'newSide'}`, `${icon('plus')}新建${roomList ? '房间' : '侧对话'}`, 'link')
    const tabs = `<nav class="tabs dual">${['对话', '据点'].map((name, i) => `<button data-do="hub:${i}" aria-pressed="${i === Number(roomList)}">${icon(i ? 'home' : 'chat')}${name}</button>`).join('')}</nav>`
    function link([key, thread]) {
      const live = key === active
      const last = thread.messages.at(-1)
      const draft = thread.draft.trim() || thread.attachments[0]?.name
      const info = `<span class="thread-copy"><strong>${esc(thread.title)}</strong><span>${draft ? '<em>草稿</em> ' : ''}${esc(draft || last?.text || last?.attachments?.[0]?.name || '暂无消息')}</span></span>`
      const mark = thread.kind === 'room' ? roomArt(thread) : thread.kind === 'main' ? avatar('pero') : icon('branch', 'iris')
      const end = thread.kind === 'room'
        ? `<span class="presence">${cluster(thread.team)}<small>${thread.team.length ? `${thread.team.length} 人` : '空房间'}</small></span>`
        : `<small>${live ? '当前' : last?.time || ''}</small>`
      return `<button class="thread-link ${live ? 'here' : ''}" data-findable data-do="open:${key}">${mark}${info}${end}</button>`
    }
    const banner = roomList ? `<div class="house-banner">${roomArt(data.living || names[0]?.[1] || {art: 'living'})}<span><strong>星光小屋</strong><small>${names.length} 个房间 · ${names.flatMap(([, t]) => t.team).length} 位角色</small></span></div>` : ''
    return tabs + banner + search +
      (roomList ? section('房间', names.map(link).join(''), add) :
        section('主对话', links.filter(([, t]) => t.kind === 'main').map(link).join('')) +
        section('侧对话', links.filter(([, t]) => t.kind === 'side').map(link).join(''), add)) +
      '<p class="no-results" hidden>没有匹配的内容</p>' +
      (roomList ? section('据点管理', row('sheet:butler', 'settings', 'iris', '管家设置')) : '')
  }
  function subpage(view, page) {
    const t = view.t
    if (['rooms', 'threads'].includes(page)) return hub(view.data, view.active, page === 'rooms')
    if (page === 'roomInfo') {
      return `<div class="room-banner">${roomArt(t)}<strong>${esc(t.title)}</strong><span>${esc(t.environment)}</span></div>` +
        section(`房间成员 · ${t.team.length}`, `<div class="member-grid">
          ${t.team.map(id => btn(`ping:${id}`, `${avatar(id)}<span>${people[id].name}</span>`, 'member', `提及${people[id].name}`)).join('')}
          ${btn('sheet:invite', `<span class="invite">${icon('plus')}</span><span>邀请</span>`, 'member')}</div>`) +
        section('房间资料', row('sheet:rename', 'edit', 'blue', '房间名称', t.title) +
          row('sheet:env', 'sun', 'honey', '房间环境', t.environment) +
          row('sheet:command', 'send', 'iris', '管家指令')) +
        section('管理', row('sheet:deleteRoom', 'trash', 'red', '删除房间'))
    }
    if (page === 'settings') {
      const main = t.kind === 'main'
      const status = key => (t.mode === '单聊' || t.mode === '极简' && key === 'skills') ? '已暂停' : `已启用 ${t[key].filter(Boolean).length} 项`
      return `<div class="who">${avatar('pero')}<span><strong>${esc(t.title)}</strong><small>${main ? '主对话' : '侧对话 · 佩诺拉'}</small></span>${ib('sheet:rename', 'edit', '重命名')}</div>` +
        section('当前对话', row('sheet:mode', 'chat', 'pink', '对话模式', t.mode) + row('sheet:model', 'model', 'blue', '模型', t.model) +
          row('sheet:effort', 'thought', 'iris', '思考强度', t.effort)) +
        section('工具与技能', row('page:tools', 'tool', 'mint', '工具管理', status('tools')) +
          row('page:skills', 'skill', 'iris', '技能管理', status('skills'))) +
        section('记录管理', main ? row('sheet:clear', 'trash', 'red', '清空主对话') :
          row('sheet:rewind', 'undo', 'honey', '回滚到上一轮') + row('sheet:deleteSide', 'trash', 'red', '删除侧对话'))
    }
    const tools = page === 'tools'
    const list = tools ? ['查找资料', '读取文件', '设置提醒'] : ['旅行规划', '配色灵感']
    const paused = t.mode === '单聊' || (!tools && t.mode === '极简')
    return (paused ? `<div class="notice">${icon('thought', 'iris')}${t.mode}模式下已暂停，保留原选择。${btn('sheet:mode', '切换模式', 'link')}</div>` : '') +
      section('仅当前对话', list.map((name, i) => `<label class="row">${icon(tools ? 'tool' : 'skill', tools ? 'mint' : 'iris')}<span class="row-title">${name}</span><input data-switch="${i}" type="checkbox" role="switch" ${t[page][i] ? 'checked' : ''} ${paused ? 'disabled' : ''}></label>`).join(''))
  }
  return { sets, scenes, notes, initial, makeThread, people, picks, modeNotes, traceSteps, code, route, picture, scenePage, fileLabel, attachedFile,
    icon, btn, ib, row, avatar, roomArt, clock, esc, quote, mentionName, dots, turn, messageText, process, field, subpage }
})()
