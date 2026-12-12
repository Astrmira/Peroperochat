(() => {
  const { sets, scenes, notes, initial, makeThread, people, picks, modeNotes, traceSteps, code, route, picture, scenePage, fileLabel, attachedFile,
    icon, btn, ib, row, avatar, roomArt, clock, esc, quote, mentionName, dots, turn, messageText, process, field, subpage } = dialogue
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const stage = document.querySelector('#stage')
  const attachmentLimit = 5
  function release(items) {
    for (const file of items) if (file.url) URL.revokeObjectURL(file.url)
  }
  function releaseMessages(messages) {
    for (const m of messages) if (m.attachments) release(m.attachments)
  }
  function releaseThread(thread) {
    release(thread.attachments)
    releaseMessages(thread.messages)
  }
  const titles = {
    mode: '对话模式', model: '选择模型', effort: '思考强度', plus: '对话工具', menu: '会话操作', avatar: '切换对话',
    mention: '这次想问谁？', members: '房间成员', invite: '邀请角色', rename: '重命名', env: '房间环境',
    newRoom: '新建房间', newSide: '新建侧对话', command: '管家指令', butler: '管家设置', edit: '编辑消息',
    rewind: '回滚上一轮？', clear: '清空主对话？', deleteSide: '删除侧对话？', erase: '删除这轮消息？',
    deleteRoom: '删除房间？', source: '来源', file: '周六散步.md', image: '柳桥', detail: '消息详情',
    preview: '附件详情', memberMove: '移动角色？', progress: '本轮发言'
  }
  const editKeys = ['newRoom', 'newSide', 'rename', 'env', 'edit', 'command']
  const warnings = {
    erase: '本轮发言和关联回复会一起移除。', clear: '移除当前主对话里的所有消息，保留侧对话。',
    deleteSide: '移除此侧对话及全部消息，不影响主对话。', rewind: '移除最后一轮提问和回复。',
    deleteRoom: '移除房间和聊天记录，成员可重新邀请。'
  }
  const options = (action, mark, title, sub, selected = false) =>
    btn(action, `${mark}<span>${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${selected ? icon('check', 'blue') : ''}`, `choice ${selected ? 'selected' : ''}`)
  const area = (buttons, cls = '') => `<div class="quick-actions ${cls}">${buttons.map(([action, symbol, tone, label]) => btn(action, `${icon(symbol, tone)}<span>${label}</span>`, tone === 'red' ? 'warn' : '')).join('')}</div>`
  const submit = (label, danger = false) => btn('apply', label, `primary wide ${danger ? 'destructive' : ''}`)
  const confirm = label => `<div class="samples">${btn('close', '取消', 'secondary')}${btn('apply', label, 'primary destructive')}</div>`
  function sheetBody(v, key) {
    const t = v.t
    const m = t.messages[v.target]
    const room = t.kind === 'room'
    if (picks[key]) {
      return picks[key].map((value, i) => options(`set:${i}`, key === 'mode'
        ? icon(['chat', 'thought', 'bow', 'tasks'][i], ['blue', 'iris', 'pink', 'mint'][i])
        : icon(key === 'model' ? 'model' : 'thought', key === 'model' ? 'blue' : 'iris'), value,
      key === 'mode' ? modeNotes[i] : '', value === t[key])).join('')
    }
    if (warnings[key]) {
      const idx = key === 'rewind' ? t.messages.findLastIndex(item => item.from === 'me') : v.target
      const example = ['rewind', 'erase'].includes(key) && t.messages[idx] ? quote({name: '你', text: t.messages[idx].text}) : ''
      return `${example}<p class="prompt">${warnings[key]}</p>${confirm(key === 'rewind' ? '回滚' : key === 'clear' ? '清空' : '删除')}`
    }
    if (editKeys.includes(key)) {
      const [label, value, hint] = {
        rename: [room ? '房间名称' : '对话标题', t.title], newSide: ['话题', '', '比如，周末的散步计划'],
        newRoom: ['房间名称', '', '比如，露台'], env: ['环境描述', t.environment], command: ['指令', '', '比如，打开落地灯'],
        edit: ['消息正文', m?.text]
      }[key]
      return `<form class="fields">${field('text', label, value, hint, key === 'edit')}${submit(key.startsWith('new') ? '创建' : key === 'command' ? '发送' : '保存')}${key === 'edit' && m.from === 'me' ? btn('edit-run', '保存并重新生成', 'link') : ''}</form>`
    }
    switch (key) {
      case 'plus':
        return `<div class="quick-prefs">${row('sheet:model', 'model', 'blue', '模型', t.model)}${row('sheet:effort','thought','iris','思考', t.effort)}${row('sheet:mode','chat','pink','模式',t.mode)}</div>` +
          area([['pick:image','image','blue','发图片'], ['pick:file','file','honey','发文件'], ['page:settings','tuning','iris','会话设置'], ['page:tools','tool','mint','工具'], ['sheet:newSide','branch','pink','新侧对话']], 'composer-actions') +
          '<input hidden type="file" data-pick="image" accept="image/*" multiple><input hidden type="file" data-pick="file" multiple>'
      case 'avatar':
        return Object.entries(v.data).filter(([, thread]) => thread.kind !== 'room').map(([id, thread]) =>
          options(id === v.active ? 'close' : `open:${id}`, thread.kind === 'main' ? avatar('pero') : icon('branch', 'iris'),
            thread.title, thread.kind === 'main' ? '主对话' : '侧对话', id === v.active)
        ).join('') + row('sheet:newSide','plus','mint','新建侧对话')
      case 'menu':
        return (t.kind === 'main' ? row('sheet:mode','chat','pink','对话模式',t.mode) : '') +
          row('page:settings','settings','blue','会话设置') + row('sheet:rename','edit','iris','重命名') +
          (t.kind === 'main' ? row('sheet:newSide','branch','mint','新建侧对话') : row('open:main','home','mint','回到主对话')) +
          row('hub:1','people','pink','前往据点')
      case 'mention':
      case 'members':
        return (key === 'mention' ?
          options('ping:auto', icon('star','iris'), '自动选择', '由房间里的角色接话', !t.mention) +
          options('ping:all',icon('people','mint'),'全体成员','', t.mention === 'all') : '') +
          t.team.map(id => options(`ping:${id}`, avatar(id), people[id].name, key === 'members' ? '提及这位角色' : '', t.mention === id)).join('') +
          row('sheet:invite', 'plus', 'blue', '邀请角色') +
          (key === 'members' ? row('page:roomInfo', 'settings','iris','房间设置') : '')
      case 'invite': {
        const movable = ['pero', 'nana', 'pudding'].filter(id => !t.team.includes(id))
        return movable.map(id => options(`move:${id}`, avatar(id), people[id].name, v.where(id) ? `在${v.where(id).title}` : '未加入房间')).join('') || '<p class="prompt">所有角色都在这里了。</p>'
      }
      case 'memberMove':
        return `<p class="prompt">将${people[v.moveId].name}从「${esc(v.where(v.moveId)?.title || '未分配')}」移到「${esc(t.title)}」？</p>${submit('移入房间')}`
      case 'butler':
        return `<label class="row">${icon('bell','honey')}<span class="row-title">启用据点管家</span><input type="checkbox" role="switch" data-butler ${v.butler ? 'checked' : ''}></label>`
      case 'progress':
        return v.run.ids.map((id, i) => options(`ping:${id}`, avatar(id), people[id].name, i < v.run.index ? '已完成' : i === v.run.index ? '正在回复' : '等待接话')).join('')
      case 'source':
        return `<div class="prose"><h3>旧书店 · 营业公告</h3><p>周六 10:00 到 18:00，最后入店时间为 17:30。</p></div>`
      case 'image': return `<div class="photo-view">${picture}</div>`
      case 'preview': {
        const file = v.preview
        return `<div class="photo-view">${file.url ? `<img src="${file.url}" alt="${esc(file.name)}">` : ''}</div>
          <div class="file-info">${icon(file.url ? 'image' : 'document','blue')}${fileLabel(file)}</div>`
      }
      case 'file': return `<div class="prose"><h3>沿河慢慢走</h3>${route.map(stop => `<p>${stop.join(' · ')}</p>`).join('')}</div>${btn('copyFile', `${icon('copy')}复制路线`, 'secondary')}`
      case 'detail': return `<div class="detail-line">${people[m.from].name} · ${m.time}</div>${m.trace ? process(true) : ''}<div class="detail-text">${esc(messageText(m))}</div>${btn(`copy:${v.target}`, `${icon('copy')}复制正文`, 'secondary')}`
    }
  }

  function header(v) {
    const t = v.t
    if (t.kind === 'main') {
      const name = people.pero.name
      return `<header class="bar main-bar">
        ${ib('page:threads', 'back', '返回会话列表')}
        ${btn('sheet:avatar', `${avatar('pero')}<span class="name-tag">${name}</span>`, `main-avatar${v.offline ? ' offline' : ''}`, `${name} · 切换对话`)}
        ${ib('sheet:menu', 'more', '展开会话操作')}
      </header>`
    }
    const room = t.kind === 'room'
    const current = room && v.run
    const status = current ? `${people[current.ids[current.index]].name} 接话中 · ${current.index+1}/${current.ids.length}` :
      room ? `${t.team.length} 人在场` : '侧对话 · 佩诺拉'
    const title = `<span class="identity"><strong>${esc(t.title)}</strong><small>${icon(room ? 'people' : 'branch')}${status}${icon('fold')}</small></span>`
    return `<header class="bar">
      ${ib(room ? 'page:rooms' : 'page:threads', room ? 'back' : 'menu', room ? '返回据点' : '会话列表')}
      ${btn(current ? 'sheet:progress' : room ? 'sheet:members' : 'page:threads', `${room ? roomArt(t) : avatar('pero')}${title}`, 'chat-title')}
      ${room ? ib('sheet:env','sun', t.environment, 'weather') : btn('sheet:mode', `${t.mode}${icon('fold')}`, 'mode-choice')}
      ${ib(room ? 'page:roomInfo' : 'sheet:menu', 'more', room ? '房间设置' : '会话操作')}
    </header>`
  }
  function composer(v) {
    const t = v.t
    const room = t.kind === 'room'
    if (room && !t.team.length) return `<div class="dock empty-compose"><span>房间里还没有角色</span>${btn('sheet:invite', icon('plus') + '邀请角色', 'secondary')}</div>`
    return `<div class="dock">
      <div class="extras">
        ${t.quote ? `<div>${quote(t.quote)}${ib('unquote','close','取消引用')}</div>` : ''}
        ${t.attachments.length ? `<div class="attached">${t.attachments.map((file, i) =>
          `<div>${attachedFile(file, i, true)}${ib(`remove:${i}`,'close',`移除${file.name}`)}</div>`).join('')}</div>` : ''}
        ${room && t.mention ? `<div class="recipient">${btn('sheet:mention', '@' + mentionName(t.mention), 'link')}${ib('ping:auto','close','取消提及')}</div>` : ''}
      </div>
      <div class="write">
        ${ib(room ? 'sheet:mention' : 'sheet:plus', room ? 'at' : 'plus', room ? '选择回复对象' : '对话工具')}
        <textarea rows="1" maxlength="4000" placeholder="${room ? '和大家说点什么…' : mainPlaceholder(t)}" aria-label="输入消息">${esc(t.draft)}</textarea>
        ${ib('send','send','发送消息','send')}
      </div></div>`
  }
  const mainPlaceholder = t => t.kind === 'main' ? '和佩诺拉说说话…' : '继续这个话题…'
  function container(i) {
    return `<div class="device-head">
      <label class="device-nav"><small>0${i+1}</small><span></span>${icon('down')}<select aria-label="选择场景">${Object.entries(scenes).map(([key,[label]]) => `<option value="${key}">${label}</option>`).join('')}</select></label>
      <div class="pager">${[1,2,3].map(n => btn(`show:${n-1}`,n,'',`第 ${n} 页`)).join('')}</div>
      ${ib('play','play','演示一次回复','play')}${ib('focus','expand','单页预览','focus')}
    </div>
    <div class="device">
      <div class="status" aria-hidden="true">9:41<span>${icon('signal')}${icon('wifi')}${icon('battery')}</span></div>
      <div class="screen"></div>
      <div class="popover" hidden></div><div class="overlay" hidden></div>
      <div class="toast" role="status"></div>
    </div>`
  }
  class Phone {
    constructor(index) {
      this.index = index
      this.root = document.createElement('article')
      this.root.className = 'preview'
      this.root.innerHTML = container(index)
      stage.append(this.root)
      this.el = name => this.root.querySelector(name)
      this.device = this.el('.device')
      this.screen = this.el('.screen')
      this.layer = this.el('.overlay')
      this.pop = this.el('.popover')
      this.selector = this.el('select')
      this.selector.onchange = () => this.reset(this.selector.value)
      this.root.addEventListener('click', e => {
        const b = e.target.closest('[data-do]')
        if (b) this.act(b.dataset.do, b)
        else if (e.target === this.layer) this.close()
      })
      this.root.addEventListener('input', e => this.input(e.target))
      this.layer.addEventListener('change', e => {
        if (e.target.matches('[data-pick]')) this.attach(e.target)
      })
      this.root.addEventListener('submit', e => { e.preventDefault(); this.apply() })
      this.root.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
          if (this.sheet || !this.pop.hidden) this.close()
          else if (this.page) this.back()
          else focusPhone(null)
        }
        if (e.key === 'Enter' && !e.isComposing && !e.shiftKey && e.target.matches('.write textarea') && !matchMedia('(pointer:coarse)').matches) {
          e.preventDefault()
          if (!this.run) this.send()
        }
        if (e.target.matches('.bubble') && ['Enter', 'ContextMenu'].includes(e.key)) {
          e.preventDefault()
          this.menu(Number(e.target.closest('article').dataset.id))
        }
      })
      this.bindPress()
    }
    get t() { return this.data[this.active] }
    get page() { return this.pages.at(-1) }
    get feed() { return this.el('.feed') }
    where(id) { return Object.values(this.data).find(t => t.team?.includes(id)) }
    reset(key) {
      this.close()
      this.stop(false)
      if (this.data) Object.values(this.data).forEach(releaseThread)
      this.toast('')
      const [label, active, preset] = scenes[key]
      this.selector.value = key
      this.el('.device-nav span').textContent = label
      this.root.setAttribute('aria-label', label)
      this.data = initial()
      this.active = active
      this.pages = []
      this.butler = true
      this.offline = preset === 'offline'
      this.expanded = preset === 'expanded'
      this.t.draft = this.offline ? '等一下，我想再留一会儿。' : ''
      if (preset === 'failed') {
        this.t.messages.pop()
        this.t.failed = 'nana'
      }
      if (scenePage[preset]) this.pages.push(preset)
      this.render()
      if (preset === 'popover') this.menu(1, false)
      if (['mention', 'plus'].includes(preset)) this.open(preset, false)
      if (preset === 'play') this.play()
    }
    render() {
      const t = this.t
      this.device.dataset.kind = t.kind
      this.el('.play').hidden = !!this.page || this.offline || (t.team && !t.team.length)
      if (this.page) {
        this.screen.innerHTML = `<div class="appbar">${ib('back','back','返回','back')}<h1>${scenePage[this.page]}</h1>${btn('done','完成','save')}</div>
          <div class="scroll"><div class="content subpage">${subpage(this, this.page)}</div></div>`
        return
      }
      this.screen.innerHTML = header(this) +
        (this.offline ? `<div class="connection">暂时离线，草稿已保留${btn('online','重新连接','link')}</div>` : '') +
        `<div class="conversation"><div class="feed" aria-label="聊天记录" tabindex="0">
          <div class="dayline">${t.team ? `${icon('sun')}${esc(t.environment)}` : `今天 · ${t.messages[0]?.time || clock()}`}</div>
          <div class="messages">${t.messages.map((m, i) => turn(m, i, t, this.expanded)).join('')}</div>
          <div class="tail"></div>
        </div>${btn('latest', `${icon('down')}回到最新`, 'latest')}</div><div class="composer">${composer(this)}</div>`
      this.fillTail()
      this.wrap()
      this.feed.scrollTop = t.position ?? 0
      this.feed.onscroll = () => {
        if (!this.pop.hidden) this.hideMenu()
        this.syncPosition()
      }
      this.syncPosition()
    }
    fillTail() {
      const t = this.t
      this.el('.tail').innerHTML = t.failed
        ? `<div class="retry">${icon('alert','honey')}${people[t.failed].name} 没能接上${btn('retry','重新邀请','link')}</div>`
        : t.messages.length ? '' : `<div class="empty">${icon(t.team ? 'home' : 'chat')}<strong>${t.team ? '这个房间很安静' : '从第一句话开始'}</strong><small>${t.team?.length === 0 ? '邀请一位角色来坐坐吧。' : '发条消息，开始聊天。'}</small></div>`
    }
    syncPosition() {
      if (!this.feed) return
      this.t.position = this.feed.scrollTop
      this.el('.latest').hidden = this.nearEnd()
    }
    nearEnd() { return this.feed.scrollHeight - this.feed.scrollTop - this.feed.clientHeight < 52 }
    bottom() {
      if (!this.feed) return
      this.feed.scrollTop = this.feed.scrollHeight
      this.syncPosition()
    }
    refreshDock(focus = false) {
      this.el('.composer').innerHTML = composer(this)
      this.wrap()
      if (focus) this.el('.write textarea')?.focus({preventScroll:true})
    }
    attach(input) {
      if (!input.files.length) return
      const files = Array.from(input.files)
      const photos = input.dataset.pick === 'image'
      const accepted = photos ? files.filter(file => file.type.startsWith('image/') || (!file.type && /\.(png|jpe?g|gif|webp|avif|heic)$/i.test(file.name))) : files
      const remaining = attachmentLimit - this.t.attachments.length
      for (const file of accepted.slice(0, remaining)) {
        const size = file.size < 1024 ? `${file.size} B` : file.size < 1048576
          ? `${Math.ceil(file.size / 1024)} KB` : `${(file.size / 1048576).toFixed(1)} MB`
        this.t.attachments.push({name: file.name, size, url: photos ? URL.createObjectURL(file) : null})
      }
      this.close()
      this.refreshDock()
      const strip = this.el('.attached')
      if (strip) strip.scrollLeft = strip.scrollWidth
      if (accepted.length > remaining) this.toast(`每条消息最多添加 ${attachmentLimit} 个附件`)
      else if (accepted.length < files.length) this.toast('非图片请用「发文件」添加')
    }
    wrap() {
      const input = this.el('.write textarea')
      if (!input) return
      input.style.height = '0px'
      input.style.height = `${Math.min(100, Math.max(24, input.scrollHeight))}px`
      const send = this.el('.send')
      send.disabled = this.offline || (!this.run && !this.t.draft.trim() && !this.t.attachments.length)
      send.innerHTML = icon(this.run ? 'stop' : 'send')
      send.title = this.run ? '停止演示' : '发送消息'
      send.setAttribute('aria-label', send.title)
    }
    input(node) {
      if (node.matches('.write textarea')) {
        this.t.draft = node.value
        this.wrap()
      }
      if (node.matches('[data-find]')) {
        const query = node.value.trim().toLowerCase()
        const buttons = Array.from(this.screen.querySelectorAll('[data-findable]'))
        for (const b of buttons) b.hidden = !b.textContent.toLowerCase().includes(query)
        this.el('.no-results').hidden = buttons.some(b => !b.hidden)
      }
      if (node.matches('[data-switch]')) this.t[this.page][node.dataset.switch] = node.checked
      if (node.matches('[data-butler]')) this.butler = node.checked
    }
    bindPress() {
      const cancel = () => clearTimeout(this.pressTimer)
      const origin = e => e.target.closest('.bubble')?.closest('[data-id]')
      this.screen.addEventListener('transitionend', e => {
        if (e.target.matches('.fold-body')) this.syncPosition()
      })
      this.screen.addEventListener('contextmenu', e => {
        const message = origin(e)
        if (!message) return
        e.preventDefault()
        cancel()
        this.menu(Number(message.dataset.id))
      })
      this.screen.addEventListener('pointerdown', e => {
        cancel()
        const message = origin(e)
        if (!message || e.button !== 0 || e.target.closest('button')) return
        this.startX = e.clientX
        this.startY = e.clientY
        this.pressTimer = setTimeout(() => {
          if (message.isConnected) this.menu(Number(message.dataset.id))
        }, 440)
      })
      this.screen.addEventListener('pointermove', e => {
        if (Math.hypot(e.clientX - this.startX, e.clientY - this.startY) > 9) cancel()
      })
      for (const name of ['pointerup', 'pointercancel', 'pointerleave']) this.screen.addEventListener(name, cancel)
      this.device.addEventListener('pointerdown', e => {
        if (!this.pop.hidden && !this.pop.contains(e.target)) this.hideMenu()
      })
    }
    hideMenu() {
      this.pop.hidden = true
      this.el('.target')?.classList.remove('target')
    }
    menu(i, focus = true) {
      this.hideMenu()
      const m = this.t.messages[i]
      const bubble = this.el(`[data-id="${i}"] .bubble`)
      if (!bubble || !m || bubble.closest('.pending')) return
      this.target = i
      const own = m.from === 'me'
      const actions = [['copy:' + i,'copy','blue','复制'], ['quote:' + i,'quote','mint','引用'], ['sheet:detail','thought','iris','详情']]
      if (!this.run) {
        if (!this.t.team && !m.type) actions.push(['sheet:edit','edit','blue','编辑'])
        if (!this.t.team && !own) actions.push(['reroll:' + i,'refresh','pink','重新生成'])
        if (own) actions.push(['sheet:erase','trash','red','删除本轮'])
      }
      this.pop.innerHTML = area(actions, 'compact')
      this.pop.hidden = false
      bubble.classList.add('target')
      this.positionMenu()
      if (focus) this.pop.querySelector('button').focus({preventScroll:true})
    }
    positionMenu() {
      if (this.pop.hidden) return
      const bubble = this.el(`[data-id="${this.target}"] .bubble`)
      if (!bubble) return this.hideMenu()
      const rect = bubble.getBoundingClientRect()
      const top = rect.top - this.device.getBoundingClientRect().top - this.device.clientTop
      const height = this.pop.offsetHeight
      const y = top > height + 50 ? top - height - 9 : top + rect.height + 9
      this.pop.style.top = `${Math.max(8, Math.min(y, this.device.clientHeight - height - 12))}px`
      this.pop.style.right = this.t.messages[this.target].from === 'me' ? '14px' : 'auto'
      this.pop.style.left = this.t.messages[this.target].from === 'me' ? 'auto' : '14px'
    }
    open(key, focus = true) {
      this.hideMenu()
      this.sheet = key
      this.screen.inert = true
      this.layer.innerHTML = `<section class="sheet" role="dialog" aria-label="${titles[key]}">
        <span class="handle"></span><div class="sheet-head"><h2>${titles[key]}</h2>${ib('close','close','关闭','close')}</div>
        <div class="sheet-body">${sheetBody(this, key)}</div></section>`
      this.layer.hidden = false
      if (focus) this.el('.close').focus({preventScroll:true})
    }
    close() {
      this.hideMenu()
      this.screen.inert = false
      this.layer.hidden = true
      this.layer.replaceChildren()
      this.sheet = null
    }
    toast(text) {
      clearTimeout(this.toastTimer)
      this.el('.toast').textContent = text
      if (text) this.toastTimer = setTimeout(() => this.toast(''), 1750)
    }
    go(page) {
      this.close()
      this.stop(false)
      if (page) this.pages.push(page)
      else this.pages = []
      this.render()
    }
    back() {
      this.pages.pop()
      this.close()
      this.render()
    }
    switchTo(key) {
      this.stop(false)
      this.active = key
      this.expanded = false
      this.go()
    }
    // 仅演示发送过程。保留每个房间的输入内容，不接触真实会话。
    play() {
      if (this.page || this.offline || this.t.team?.length === 0) return
      if (this.run) return this.stop(true)
      this.close()
      const t = this.t
      const start = t.messages.findIndex(m => m.demo)
      if (start !== -1 && t.messages.slice(start).every(m => m.demo)) {
        t.messages.splice(start)
        this.render()
      }
      this.send(true)
    }
    send(demo = false) {
      const t = this.t
      if (this.run) return this.stop(true)
      if (this.offline || t.team?.length === 0) return
      const sample = t.team ? '那就分工吧，谁去准备茶点？' : t.kind === 'side' ? '帮我再查一下，周六书店几点关门？' : '那我们现在就出发？'
      const text = demo ? sample : t.draft.trim()
      if (!text && !t.attachments.length) return
      const mention = demo && t.team ? 'all' : demo ? '' : t.mention
      const m = { from:'me', text, mention, time:clock(), demo, attachments: demo ? [] : t.attachments, quote: demo ? null : t.quote }
      this.append(m)
      if (!demo) Object.assign(t, {draft:'', quote:null, mention:'', attachments:[]})
      const ids = t.team ? (mention === 'all' ? [...t.team] : [mention || t.team[0]]) : ['pero']
      this.refreshDock()
      this.start(ids, {demo})
    }
    append(m) {
      const i = this.t.messages.push(m) - 1
      this.el('.messages').insertAdjacentHTML('beforeend', turn(m, i, this.t))
      this.el('.messages').lastElementChild.classList.add('incoming')
    }
    start(ids, options = {}) {
      this.t.failed = ''
      this.run = { ids, index: 0, ...options }
      this.el('.play').innerHTML = icon('stop')
      this.el('.play').title = '停止演示'
      this.el('.play').setAttribute('aria-label','停止演示')
      this.wrap()
      this.nextSpeaker()
      if (options.replace == null) this.bottom()
    }
    stop(render) {
      clearTimeout(this.tick)
      if (!this.run) return
      this.run = null
      this.el('.play').innerHTML = icon('play')
      this.el('.play').title = '演示一次回复'
      this.el('.play').setAttribute('aria-label','演示一次回复')
      if (this.sheet === 'progress') this.close()
      if (this.feed) {
        if (this.t.team) this.el('.bar').outerHTML = header(this)
        this.wrap()
      }
      if (render) {
        this.render()
        this.toast('演示已停止')
      }
    }
    // 生成中的回复直接占用最终位置。重新生成时只替换目标气泡，取消后恢复原消息。
    nextSpeaker() {
      const r = this.run, t = this.t
      const id = r.ids[r.index]
      const work = t.kind === 'side' && t.mode === '工作'
      const follow = this.nearEnd()
      if (t.team) {
        this.el('.bar').outerHTML = header(this)
        if (this.sheet === 'progress') this.open('progress', false)
      }
      const message = {from:id, text:'', time:clock(), trace:work, demo:!!r.demo}
      const index = r.replace ?? t.messages.length
      const fragment = document.createElement('template')
      fragment.innerHTML = turn(message, index, t)
      const pending = fragment.content.firstElementChild
      pending.classList.add('pending')
      pending.setAttribute('aria-busy', 'true')
      pending.inert = true
      this.el('.tail').replaceChildren()
      if (r.replace != null) this.el(`[data-id="${index}"]`).replaceWith(pending)
      else this.el('.messages').append(pending)
      const target = pending.querySelector('.words')
      const activity = work ? pending.querySelector('.process > button') : target
      activity.innerHTML = `${icon('thought', 'iris')}<span>正在思考</span>${dots}`
      activity.classList.add('typing')
      if (follow) this.bottom()
      const replies = {
        pero: '我来切蛋糕！刚好把小碟子也一起拿过来。',
        nana: '那我去烧水。你们先坐，红茶三分钟就好。',
        pudding: '好呀，我把桌上的画纸收一收。'
      }
      const answer = t.team ? replies[id] : work ? '周六下午六点关门，五点半后就不再接待新客。我们四点四十到，来得及慢慢挑书。' :
        r.replace != null ? '走吧，这次换一条路，从柳树底下绕过去。' : '好呀！等我把蝴蝶结系好。你走慢一点点，我想跟你并排走。'
      const stream = () => {
        if (work) pending.querySelector('.process').outerHTML = process()
        else target.classList.remove('typing')
        pending.classList.add('streaming')
        let n = 0
        const chunk = () => {
          const stick = this.nearEnd()
          n += motion.matches ? answer.length : 2
          target.textContent = answer.slice(0, n)
          if (stick) this.bottom()
          if (n < answer.length) this.tick = setTimeout(chunk, 72)
          else this.tick = setTimeout(() => {
            t.messages[index] = {...message, text: answer}
            pending.classList.remove('pending', 'streaming')
            pending.removeAttribute('aria-busy')
            pending.inert = false
            if (++r.index < r.ids.length) this.nextSpeaker()
            else this.stop(false)
          }, 350)
        }
        chunk()
      }
      if (work) {
        let step = 0
        const advance = () => {
          if (step === traceSteps.length) return stream()
          const [name, tone, text] = traceSteps[step++]
          activity.innerHTML = `${icon(name,tone)}<span>${text}</span>${dots}<time>${step} / ${traceSteps.length}</time>`
          this.tick = setTimeout(advance, 980)
        }
        advance()
      } else this.tick = setTimeout(stream, 1150)
    }
    reroll(i) {
      if (this.run || this.t.team) return
      if (this.offline) return this.toast('请先重新连接')
      this.close()
      const m = this.t.messages[i]
      const next = m.from === 'me' ? i + 1 : i
      const replace = this.t.messages[next]?.from === 'pero' ? next : undefined
      this.start(['pero'], {replace})
    }
    async copy(text) {
      try {
        await navigator.clipboard.writeText(text)
        this.toast('已复制')
      } catch {
        this.toast('当前浏览器未开放剪贴板')
      }
    }
    apply(regenerate = false) {
      const key = this.sheet, t = this.t
      const text = this.layer.querySelector('[name=text]')?.value.trim()
      if (editKeys.includes(key) && !text) return this.toast('先填写内容')
      if (this.run) this.stop(false)
      this.close()
      switch (key) {
        case 'newRoom':
        case 'newSide': {
          const id = `draft${++serial}`
          this.data[id] = key === 'newRoom'
            ? makeThread('room', text, { team: [], art: 'living', environment: '晴朗的午后' })
            : makeThread('side', text)
          return this.switchTo(id)
        }
        case 'rename': t.title = text; break
        case 'env': t.environment = text; break
        case 'command': return this.toast(this.butler ? '已发送示例指令' : '请先在据点启用管家')
        case 'edit':
          t.messages[this.target].text = text
          this.render()
          if (regenerate) this.reroll(this.target)
          return
        case 'memberMove': {
          const before = this.where(this.moveId)
          if (before) {
            before.team = before.team.filter(id => id !== this.moveId)
            if (before.mention === this.moveId) before.mention = ''
            if (before.failed === this.moveId) before.failed = ''
          }
          t.team.push(this.moveId)
          break
        }
        case 'clear': releaseMessages(t.messages); t.messages = []; t.quote = null; break
        case 'deleteSide':
          releaseThread(t)
          delete this.data[this.active]
          this.switchTo('main')
          return this.go('threads')
        case 'deleteRoom':
          delete this.data[this.active]
          this.switchTo(Object.keys(this.data).find(id => this.data[id].team) || 'main')
          return this.go('rooms')
        case 'erase':
        case 'rewind': {
          const i = key === 'erase' ? this.target : t.messages.findLastIndex(m => m.from === 'me')
          if (i < 0) return this.toast('还没有可回滚的对话')
          const next = t.messages.findIndex((m, j) => j > i && m.from === 'me')
          releaseMessages(t.messages.splice(i, next === -1 ? t.messages.length - i : next - i))
          t.quote = null
          if (next === -1) t.failed = ''
          break
        }
      }
      this.render()
      this.toast(key === 'memberMove' ? '已加入房间' : '已更新')
    }
    act(action, control) {
      const [type, arg] = action.split(':')
      const t = this.t
      if (control.closest('.popover')) this.hideMenu()
      switch (type) {
        case 'focus': return focusPhone(stage.hasAttribute('data-focus') ? null : this.index)
        case 'show': return show(+arg)
        case 'page': return this.go(arg)
        case 'hub':
          this.go()
          return this.go(arg === '1' ? 'rooms' : 'threads')
        case 'open': return this.switchTo(arg)
        case 'back': return this.back()
        case 'done': return this.go()
        case 'close': return this.close()
        case 'sheet': return this.open(arg)
        case 'apply': return this.apply()
        case 'edit-run': return this.apply(true)
        case 'move':
          this.moveId = arg
          return this.open('memberMove')
        case 'ping':
          if (!['auto','all'].includes(arg) && !t.team.includes(arg)) return this.toast('这位角色不在当前房间')
          t.mention = arg === 'auto' ? '' : arg
          this.close()
          if (this.page) this.go()
          return this.refreshDock(true)
        case 'set': {
          const value = picks[this.sheet][arg]
          t[this.sheet] = value
          this.close()
          if (this.page) this.render()
          else this.el('.bar').outerHTML = header(this)
          return this.toast(`已选择${value}`)
        }
        case 'fold': {
          const open = control.getAttribute('aria-expanded') === 'false'
          control.setAttribute('aria-expanded', String(open))
          control.nextElementSibling.inert = !open
          requestAnimationFrame(() => this.syncPosition())
          return
        }
        case 'menu': return this.menu(+arg)
        case 'latest': return this.bottom()
        case 'send': return this.send()
        case 'play': return this.play()
        case 'retry': return this.start([t.failed])
        case 'reroll': return this.reroll(+arg)
        case 'copy': return this.copy(messageText(t.messages[arg]))
        case 'copyFile': return this.copy(route.map(stop => stop.join(' ')).join('\n'))
        case 'code': return this.copy(code)
        case 'quote': {
          const m = t.messages[arg]
          t.quote = {name: people[m.from].name, text: m.text || m.attachments?.[0]?.name}
          return this.refreshDock(true)
        }
        case 'unquote':
          t.quote = null
          return this.refreshDock(true)
        case 'pick':
          if (t.attachments.length >= attachmentLimit) return this.toast(`每条消息最多添加 ${attachmentLimit} 个附件`)
          return this.layer.querySelector(`[data-pick="${arg}"]`).click()
        case 'preview': {
          const turn = control.closest('[data-id]')
          this.preview = (turn ? t.messages[turn.dataset.id] : t).attachments[arg]
          return this.open('preview')
        }
        case 'remove':
          release(t.attachments.splice(+arg, 1))
          return this.refreshDock()
        case 'online':
          this.offline = false
          this.render()
          return this.toast('已恢复连接')
      }
    }
  }

  let serial = 0
  const phones = [0, 1, 2].map(i => new Phone(i))
  let current = 'talk'
  function show(i) {
    phones.forEach((v, n) => {
      v.root.classList.toggle('active', n === i)
      v.root.querySelectorAll('.pager button').forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
    })
    const phone = phones[i]
    phone.wrap()
    if (phone.run) phone.bottom()
    else phone.syncPosition()
    phone.positionMenu()
  }
  function focusPhone(i) {
    stage.toggleAttribute('data-focus', i !== null)
    if (i !== null) show(i)
    for (const v of phones) {
      const control = v.el('.focus')
      control.innerHTML = icon(i === null ? 'expand' : 'shrink')
      control.title = i === null ? '单页预览' : '返回三页预览'
      control.setAttribute('aria-label',control.title)
      v.positionMenu()
    }
  }
  function display(set) {
    current = set
    document.querySelectorAll('[data-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.set === set)))
    document.querySelector('#note').textContent = notes[set]
    sets[set].forEach((key, i) => phones[i].reset(key))
    show(0)
  }
  for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon)
  for (const nav of document.querySelectorAll('[data-set]')) nav.onclick = () => display(nav.dataset.set)
  const lights = document.querySelectorAll('[data-light]')
  for (const b of lights) b.onclick = () => {
    document.documentElement.dataset.theme = b.dataset.light
    lights.forEach(light => light.setAttribute('aria-pressed', String(b === light)))
  }
  document.querySelector('#reset').onclick = () => display(current)
  display('talk')
  const resize = new ResizeObserver(() => {
    for (const v of phones) {
      if (!v.root.clientWidth) continue
      v.wrap()
      v.positionMenu()
      v.syncPosition()
    }
  })
  for (const v of phones) resize.observe(v.device)
})()
